# Codebase Handover Assistant (CHA)

A VS Code extension and command-line tool that answers questions about an inherited codebase with file:line citations checked against git, and refuses when it cannot back an answer.

CHA is an educational capstone and research project. It is not a product.

## At a glance

- **What it is:** a VS Code extension and a headless Node CLI for an engineer who inherits an unfamiliar repository. It answers questions with cited evidence, shows where knowledge is concentrated in git history, and drafts a handover pack per module that a person must review before it can be exported.
- **Stack:** strict TypeScript, the VS Code extension API, Node's built-in SQLite (`node:sqlite`: full-text search and stored vectors in one file), the tree-sitter code parser (web-tree-sitter), and the Gemini API through `@google/genai`.
- **How answers are verified:** a deterministic validator re-reads every cited line range from git at a pinned commit. A claim whose quote is not in its cited lines is dropped. If no claim survives, CHA refuses. The check proves that the quoted code exists, not that it supports the claim.
- **Quality evidence:** 1,450 unit tests and 185 extension tests in a pinned VS Code pass in CI with no API key. Line coverage is 98.88% over `src/core` and `eval` only. The tests use generated fixture repositories and scripted model replies.
- **Status:** built and tested on fixtures. Not yet run live on a real repository, and not yet evaluated.

## Status

- **Built:** the CLI core, the VS Code extension, handover packs, the freshness recheck, churn hotspots and the evaluation tooling. They were built between 22 and 25 December 2026 and merged to `main` through 11 pull requests, ahead of the plan's January 2027 start. The `study-v1` tag marks the planned peer-study build: `main` after Week 4 (extension v1 and the study tools). Packs, the recheck, hotspots and the Week 6 evaluation tools were merged after it.
- **Tested:** on generated fixture repositories, with recorded or scripted model replies and no API key. CI is green on `main` at `7079e35`. These tests check the pipeline, not the quality of answers.
- **Not done yet:** no live run on a real repository with an API key, no development question set, no peer study. **No evaluation results exist.** Every target in the evaluation plan is a proposed target.

## The problem

Engineers who inherit a codebase spend much of their time understanding code before they can change it. A field study of 78 professional developers at two Chinese IT companies found that program comprehension took 57.62% of their logged active time, and 66.37% for the least experienced quarter ("Measuring Program Comprehension", IEEE TSE 2018). In Stack Overflow's 2024 Developer Survey, only 49.9% of professional developers said they have tools to understand any area of their company's code. These are general research findings, not handover-specific data and not CHA results; the project documents note that nobody has quantified this cost in rupees or hours for Indian services firms. Sources and their limits are in [docs/00](docs/00_Industry_Problem_and_Solution.md) and [docs/01](docs/01_Prior_Art_and_Gap_Analysis.md).

## What it does

Only built features are listed. What is not built is under [Limitations](#limitations).

| Feature | What the user gets | Where it lives |
|---|---|---|
| Cited answers (Ask view, `ask`) | Claims with 1-3 file:line citations each. Excerpts shown are read from git, not copied from the model. | [answer.ts](src/core/answer.ts), [askView.ts](src/extension/askView.ts) |
| Citation validator and refusal | Failed claims listed with a reason code. With no valid claim: "Not found in the codebase at commit `<sha>`." plus up to 5 unverified leads. | [validator.ts](src/core/validator.ts) |
| Hybrid retrieval | Full-text (BM25 over split identifiers) and vector search, fused with Reciprocal Rank Fusion. | [retrieval.ts](src/core/retrieval.ts), [ingest.ts](src/core/ingest.ts) |
| Knowledge risk (tree view, `risk`) | Ownership, knowledge islands and churn hotspots per file, and a truck factor (how many top authors would have to leave before more than half the files had no clear author) per module and for the repository. No figure is ever shown about a person, and warnings appear when history is thin. | [analysis.ts](src/core/analysis.ts), [gitmine.ts](src/core/gitmine.ts) |
| Freshness recheck (`recheck`, HEAD poll) | When HEAD moves, each stored citation is marked valid, moved or stale, with no re-index and no model call. | [validator.ts](src/core/validator.ts), [recheck.ts](src/extension/recheck.ts) |
| Handover packs (`pack`) | A per-module Markdown draft with a DRAFT banner. Approval records a reviewer role, not a name. Only reviewed versions export. | [pack.ts](src/core/pack.ts), [packs.ts](src/extension/packs.ts) |
| Open questions | Template-generated questions for the outgoing team, tracked as open, answered, escalated or dropped. | [pack.ts](src/core/pack.ts), [questionsView.ts](src/extension/questionsView.ts) |
| Privacy controls | Visibility gate, secret redaction, cloud block, egress notice, key in SecretStorage only, purge. | [redact.ts](src/core/redact.ts), [host.ts](src/extension/host.ts) |
| Headless CLI | `index`, `ask`, `risk`, `pack`, `recheck`, `eval`, `purge` and `spike`, with `--json` and fixed exit codes. | [cha.ts](src/cli/cha.ts) |

## How it works

```mermaid
flowchart LR
    A["Repository at a pinned commit"] --> B["Index: files, symbol chunks, embeddings"]
    A --> GM["Mine git history"]
    B --> C["One SQLite file"]
    GM --> C
    C --> K["Knowledge risk: ownership, truck factor, hotspots"]
    Q["Question"] --> R["Retrieve: full-text + vector, fused"]
    C --> R
    R --> G["Redact, then ask Gemini for JSON claims"]
    G --> V{"Quote found in the cited lines?"}
    V -->|claims survive| S["Show answer with citations"]
    V -->|none survive| N["Refuse: not found at this commit"]
    M["HEAD moves"] --> F["Recheck stored citations: valid, moved, stale"]
    C --> F
```

Indexing reads files from git's object store at a full commit SHA, never from the working tree. Java files are split into symbol chunks with tree-sitter; other files use line windows. Git history is mined in one streamed `git log`, and author e-mails are stored only as salted HMAC hashes. Every text bound for the model passes one redaction and policy gate first. The model must return JSON claims; the validator re-reads each cited range with `git show` and drops any claim it cannot confirm. Risk analysis, validation, freshness checks and open questions make no model call.

## Engineering highlights

- **A deterministic validator instead of trusting the model.** After a schema check, each citation must pass five checks in order: the path exists at the commit, the range is valid (at most 60 lines), the quote is long enough, the quote is inside the span, and the span was in the context sent to the model. CHA never adds a citation the model did not give, and every answer states that existence is not support. Evidence: [validator.ts](src/core/validator.ts), [answer.ts](src/core/answer.ts).
- **One core, two front ends, boundaries enforced by lint.** The extension and the CLI call the same `src/core` functions. ESLint rules, including on dynamic `import()`, confine `vscode` to `src/extension/` and let only one module each touch the Gemini SDK, `child_process`, `node:sqlite` and secretlint. Parity tests compare the database output of both front ends row by row. Evidence: [eslint.config.mjs](eslint.config.mjs), [parity.test.ts](test/extension/content/parity.test.ts).
- **Security at trust boundaries.** Secrets are redacted before any model call through one choke point, which also enforces the cloud block, the egress notice and a refusal of private repositories on the unpaid tier. In the extension the API key lives only in VS Code SecretStorage (the CLI reads it from the shell session), and CHA is disabled in Restricted Mode. Git runs read-only, with argument arrays, no shell and a hardened environment, chosen after a test fixture showed plain git running a program named in repository config. Nonce-delimited prompts mitigate prompt injection; they do not prevent it. Evidence: [redact.ts](src/core/redact.ts), [git.ts](src/core/git.ts), [security.test.mts](test/unit/security.test.mts).
- **Hybrid retrieval inside one SQLite file.** FTS5 BM25 and a brute-force cosine scan over Float32 vectors are fused with Reciprocal Rank Fusion (k = 60); the full-text index and the vectors share one SQLite file through Node's built-in `node:sqlite`, and the scan runs in TypeScript. No native modules and no separate vector database. The trade-off and its measured ceiling are recorded as ADRs. Evidence: [retrieval.ts](src/core/retrieval.ts), [docs/04](docs/04_Architecture_and_Design.md).
- **Keyless, reproducible tests.** Model calls are recorded and replayed as cassettes keyed by a SHA-256 of the canonical request, at the single `llm.ts` boundary. A replay miss fails without a network request, and tests stub `fetch`. One CI test runs with networking disabled (`unshare --net`); where a runner refuses that, it runs under the `fetch` guard alone, which does not block other network APIs, and CI warns. CI references no secret, so it also passes on forks. Evidence: [llm.ts](src/core/llm.ts), [ci.yml](.github/workflows/ci.yml).
- **Performance work and an open bound.** A 5,000-file stall test inside VS Code traced extension-host stalls of up to about 350 ms to synchronous SQLite commits, which led to WAL mode. The proposed 200 ms bound still fails intermittently (a 636 ms gap on the latest `main` run), so CI now prints the stall figures without failing the build (decision DL-40); whether the bound can be met is still open. Evidence: [store.ts](src/core/store.ts), [large.test.ts](test/extension/content/large.test.ts), [docs/07](docs/07_Project_Plan_and_Roadmap.md).
- **Packaging checked in CI.** CI packages one platform-neutral VSIX from the bundle its tests ran on, checks it against a 16-file allowlist, reports its size and SHA-256, then installs and smoke-tests it. Evidence: [ci.yml](.github/workflows/ci.yml), [vsix-files.txt](test/vsix-files.txt).
- **Review findings fixed as named commits.** Automated CodeRabbit review findings were handled in 14 commits named after the pull request they address. One example, [`1e96303`](../../commit/1e96303), made the database lock atomic with a safe stale-lock takeover and tests that force each interleaving. Internal reviews are recorded in the decision log in [docs/07](docs/07_Project_Plan_and_Roadmap.md).

## Quality in numbers

All figures are from the CI run on `main` at `20e7d0c` unless stated. Tests run on generated fixture repositories with scripted or recorded model replies.

| Metric | Value | Scope and source |
|---|---|---|
| Unit tests | 1,450 passed, 14 skipped | Vitest, [CI](../../actions) |
| Extension-host tests | 185 passed (73 + 75 + 21 + 12, plus 4 on the installed VSIX) | Mocha inside VS Code 1.151.1 |
| Line coverage | 98.88% (branches 91.19%) | `src/core` and `eval` only; extension, CLI and webview code is tested but not counted ([vitest.config.mts](vitest.config.mts)) |
| Coverage gates | 95% lines per file for the validator, answers, redaction, analysis, ingest and git mining | The build fails below them |
| CI pipeline | 5 jobs, about 3 minutes, no secrets | [ci.yml](.github/workflows/ci.yml) |
| Traceability | 141 planned test cases (4 of them withdrawn); each of the 86 active requirements maps to at least one test case or evaluation metric (2 more are withdrawn) | [docs/06](docs/06_Test_Plan.md), section 9 |
| Code size | 8,143 lines of TypeScript in `src`, 17,763 in tests | `git ls-files` at `20e7d0c` |

## Evaluation design (planned)

The evaluation is pre-registered in [docs/05](docs/05_Evaluation_Plan.md). None of it has run.

- **Freeze before data.** Five git tags freeze the questions, metrics, targets, rubric, judge prompt and study build before the data they cover exists. Later decisions are labelled post hoc. Only `study-v1` exists so far.
- **Ground truth written blind.** Questions are written from the code with CHA disabled. A second person verifies each one using only VS Code search, grep and git. Gold answers are atomic facts with evidence spans of at most 40 lines (proposed) at a pinned commit.
- **Validity is not accuracy.** Citation validity (the quote exists) and citation support (the lines establish the claim) are measured separately, and support uses human labels.
- **A gated LLM judge.** A judge may be used only if its Cohen's kappa against human labels is at least 0.6 on at least 30 answers (proposed thresholds). Its prompt is frozen before validation, and the gate is coded in [judge.ts](eval/judge.ts).
- **A within-subjects peer study.** 6-10 student peers each use three setups in VS Code (built-in search, an LLM chat without retrieval, CHA) in counterbalanced Latin-square order. One primary comparison is reported with a 95% bootstrap interval and no p-values.
- **Rules fixed in advance.** An under-sized study is reported as Incomplete, never as a success, and a failure is stated in the first line of the report's summary and in this README's results.
- **Targets are proposals.** All 19 targets (for example, at least 25% faster to a correct answer than built-in search) are proposed design choices, not expected results.

No results exist yet. Next come the development question set and the first live run, then the study.

## Tech stack

| Area | Choice |
|---|---|
| Language | TypeScript 6.0.3 (strict) |
| Runtime | Node >= 22.18 (CI pins 24.24.0); VS Code ^1.150.0 (tests pin 1.151.1) |
| Storage and search | `node:sqlite` with FTS5, built into Node; brute-force Float32 vectors |
| Parsing | web-tree-sitter 0.27.3 with vendored Java and Python grammars (only Java is used for symbol chunking) |
| Model provider | Gemini through `@google/genai` 3.12.0 |
| Safety | `@secretlint/core` 15.1.0 for redaction; `ajv` 8.20.0 for schema checks |
| Build and package | esbuild 0.28.2; `@vscode/vsce` 4.1.1 |
| Tests | Vitest 5.1.2 with v8 coverage; Mocha through `@vscode/test-cli` 0.0.16 |
| Lint | ESLint 10.17.0 with typescript-eslint 8.77.0 type-checked rules |
| CI | GitHub Actions on Ubuntu, actions pinned to commit SHAs |

Every dependency is pinned to an exact version, and a test fails the build if one is not.

## Try it

You need Node 22.18 or later, git, and VS Code 1.150 or later on Windows 11 or Ubuntu. Clone into a path with no spaces that is not cloud-synced. The [developer guide](docs/DEVELOPMENT.md) explains every command below.

```bash
git clone -c core.autocrlf=false <this repository's URL> cha
cd cha
npm ci                 # exact versions from the lockfile
npm run build          # bundles the extension, the CLI and the webview script
npm run test:unit      # Vitest, no API key needed
npm run test:ext       # downloads VS Code 1.151.1 once; runs the extension tests in replay mode
```

**Extension.** Press F5 in VS Code to open the Extension Development Host on a generated fixture repository (the unit tests generate it). The host runs live, so even there Index and Ask show the data-egress notice and need a Gemini API key. Or download the `cha-vsix` artifact (a zip holding `cha-0.0.1.vsix`) from a push run on `main` in [Actions](../../actions), unzip it, and install it with `code --install-extension cha-0.0.1.vsix`.

**CLI.** Run `node dist/cli.js --help` (or `npm run cha -- --help`). There is no global `cha` command.

**API key.** Indexing a real repository needs a Gemini API key, because indexing always ends with an embedding call. In VS Code, store the key with **CHA: Set Gemini API Key**; it goes into SecretStorage. For the CLI, export it in your shell session. Never put the key in a file. The CLI also needs `CHA_SALT`, `CHA_GENERATION_MODEL` and `CHA_EMBEDDING_MODEL`. This live path is built but has not yet been run on a real repository.

```bash
export CHA_SALT=<private value> CHA_GENERATION_MODEL=<model id> CHA_EMBEDDING_MODEL=<model id>
export GEMINI_API_KEY=<your key>   # shell session only
node dist/cli.js index --repo <path> --sha <full 40-character sha> --visibility public --db repo.sqlite
node dist/cli.js ask "<your question>" --db repo.sqlite
```

## Project documents

| Document | What it covers | Size |
|---|---|---|
| [00 Problem and solution](docs/00_Industry_Problem_and_Solution.md) | The problem, its evidence and limits; its early design sketch is superseded by 04 | 440 lines, about 6,800 words |
| [01 Prior art and gaps](docs/01_Prior_Art_and_Gap_Analysis.md) | 24 tools and 12 IDE extensions reviewed from their documentation; the gaps CHA targets | 1,199 lines, about 17,500 words |
| [02 Discovery interview guide](docs/02_Discovery_Interview_Guide.md) | Planned interviews to test the user roles (not yet run) | 536 lines, about 7,500 words |
| [03 Requirements (SRS)](docs/03_Software_Requirements_Specification.md) | 86 active requirements, each with priority, milestone and acceptance criterion | 883 lines, about 29,600 words |
| [04 Architecture and design](docs/04_Architecture_and_Design.md) | Modules, data model, security design, ADRs and known ceilings | 2,488 lines, about 63,800 words |
| [05 Evaluation plan](docs/05_Evaluation_Plan.md) | The pre-registered evaluation: questions, metrics, study, proposed targets | 1,459 lines, about 30,800 words |
| [06 Test plan](docs/06_Test_Plan.md) | 141 test cases (4 withdrawn), the traceability matrix and CI gates | 914 lines, about 34,500 words |
| [07 Project plan and roadmap](docs/07_Project_Plan_and_Roadmap.md) | Milestones, a 27-entry risk register and a 40-entry decision log | 906 lines, about 38,600 words |
| [Developer guide](docs/DEVELOPMENT.md) | Build, test, every CLI command and setting | about 350 lines, 7,200 words |

## Limitations

- **Gemini only.** Every model call goes to the Gemini API, with redacted text. A local Ollama provider is designed but not built; selecting it returns "not built".
- **Java only for symbol chunking.** Python and other files use line windows. The dependency map is cut, so packs show "Not computed".
- **Windows 11 and Ubuntu only.** VS Code for the Web is not supported; macOS and remote hosts are not verified. CI runs on Ubuntu; Windows checks are manual.
- **Responsiveness is open.** The proposed 200 ms extension-host stall bound (NFR-17) is not established and is report-only on CI.
- **Vector scan missed its target.** At 50,000 vectors of 768 dimensions, memory met its target (146.7 MiB against 200 MiB) but the scan p95 did not (225.9 ms against 200 ms), measured on a loaded laptop with an idle re-run pending.
- **Citations prove existence, not support.** The validator cannot tell whether cited code actually backs a claim.
- **Redaction is not complete.** It uses secretlint's recommended preset plus custom rules, and its recall has been measured only on planted fake keys.
- **The novelty claim is provisional.** The prior-art review is based on documentation, where "not documented" does not mean absent, and one related paper is still to be read.
- **User roles are unvalidated.** The six user roles are hypotheses until the discovery interviews run.
- **Default model IDs are unconfirmed.** The manifest's defaults are candidate IDs still to be checked; the CLI has no defaults.

## Roadmap

In order, following [docs/07](docs/07_Project_Plan_and_Roadmap.md):

1. **Development question set:** 30 questions on a pinned Spring PetClinic commit, written by the student.
2. **First live run:** confirm the model IDs, record and replay the development set with a real key, and commit the cassettes and baseline so CI's determinism check runs.
3. **Evaluation set and M3 gate:** 40 evaluation questions verified by two people and frozen with `eval-v1-frozen`, run 1 of `cha` and `no_retrieval` on that set, and the student's acceptance of extension v1, including the manual checks and the decision on the 200 ms bound; then the M4 gate for packs and recheck.
4. **Peer study:** question sets, a pilot, the `study-protocol-frozen` tag, sessions on the `study-v1` build and blind grading.
5. **Evaluation report and release:** every target marked Met, Missed or Not run, then the VSIX attached to a GitHub release.

The plan's example timeline runs from January to February 2027. Its dates are planned and adjustable.

## AI assistance

This section follows section 11.7 of [docs/07](docs/07_Project_Plan_and_Roadmap.md).

- **Tools.** The code, the tests and the document set were built with Claude Code (Anthropic) through staged agent workflows: build, multi-area review with adversarial verification, then fixes. CodeRabbit, an AI code-review service, also reviewed the pull requests.
- **Who decided.** The student set the scope and made the decisions recorded as theirs in the decision log (docs/07, Appendix A). Many defaults there are still proposals awaiting the student's confirmation, and the student's review of the AI-drafted documents is not yet recorded.
- **How it is disclosed.** Every non-merge commit (49 of 49 at `20e7d0c`) carries a `Co-Authored-By` trailer naming Claude. The first 8 also carry the `AI-assisted:` line that section 11.7 describes; later commits rely on the trailer alone. Every pull request description states that it was generated with Claude Code.
- **How output was checked.** Lint, type checks, unit tests with per-file coverage gates, and extension tests in a pinned VS Code run on every pull request. Internal review findings were verified before they were fixed, many with tests written to fail first (decision log).
- **What AI does not do.** The student writes the evaluation questions and gold answers from the code with CHA disabled, and nobody else writes them; a peer verifies each one using only VS Code search, grep and git, with no CHA and no LLM, and a disagreement settled against the code can revise a gold answer ([docs/05](docs/05_Evaluation_Plan.md) sections 3.2 and 3.4; [eval/questions/README.md](eval/questions/README.md)). Peer-study grading is blind and human, and the LLM judge is a separate measurement used only if it passes its kappa gate. The project rules (docs/07 section 11.7) forbid using AI tools to invent data, results, grades or citations, or to decide what is reported.

## License

MIT. See [LICENSE](LICENSE). The vendored tree-sitter grammars keep their own licenses in [grammars/](grammars/).
