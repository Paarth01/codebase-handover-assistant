# Codebase Handover Assistant (CHA): developer guide

The project overview is in the [README](../README.md). This guide keeps the full status history, the document index, the repository layout and every setup, CLI and evaluation command.

> **Educational student project.** It is built for learning and for software-engineering interview preparation. It is not a product, and nothing here is a business plan. **Version 2.2, 22 December 2026** (v2.1 and v2.0: 22 December 2026; v1.0: 21 December 2026).

## Versions 2.2, 2.1 and 2.0 — 22 December 2026

| Area | What changed in this README |
|---|---|
| **v2.2:** status, M5 row, gap table, tech stack | CHA-44 and CHA-55 swapped ([07](07_Project_Plan_and_Roadmap.md) DL-22): the contamination-control set is scheduled in W6, and the local Ollama provider (SEC-02) is not built at baseline; CHA-55 is the first pull-back item. Buffer 6.5 h (was 8 h); fit threshold about 1.03 (was 1.04) |
| **v2.1:** status, milestones, gap table | Week 6 added ([07](07_Project_Plan_and_Roadmap.md) DL-21, resolving DL-19): W0–W6, M4 on Fri 12 Feb and M5 at the end of W6; G3/G4 and its metrics funded; four items cut at baseline restored (FR-15, FR-38, FR-44, SEC-02) and live runs 2–3 (CHA-64) scheduled; labels follow 07 v2.1 |
| Status, milestones | Records the 22 December 2026 pivot to an all-in-one TypeScript VS Code extension; six milestones M0–M5, with M5 required ([07](07_Project_Plan_and_Roadmap.md) DL-13, DL-14) |
| Day 1, layout, quickstart, tech stack | Rewritten for the extension plus a headless Node CLI. No Docker, Python, PostgreSQL/pgvector, FastAPI or Next.js. Pins come from [04](04_Architecture_and_Design.md) section 8.7 |
| Gap table | Module names are now `src/core/*.ts` and extension views. v1's "W5 optional" label is replaced by 07's "unscheduled" and "cut at baseline" (07 section 10) |
| Unchanged | The earlier report (docs/00), gaps G1–G9, targets T1–T19, the AI-assistance rules and the licence choice |

## What CHA is and why

CHA is a VS Code extension, with a headless CLI, for an engineer who inherits a repository they do not know. In its **Ask** view it answers questions with file:line evidence that a deterministic validator has checked at a pinned commit SHA; a click opens the cited lines. If no claim survives that check, it refuses explicitly.
It mines git history to show where knowledge is concentrated (DOA ownership, truck factor and knowledge islands) in a **Knowledge Risk** tree, per file and per module and never scored per person.
It packages both into a per-module **handover pack**, opened in the editor as a draft that a human reviews and approves, with open questions for the outgoing team.
None of these capabilities is new on its own. GitLens's free tier already shows line authorship in the editor ([Marketplace: GitLens](https://marketplace.visualstudio.com/items?itemName=eamodio.gitlens)), so CHA claims only aggregated risk next to its answers. The contribution CHA aims for is the combination, plus an evaluation that anyone can rerun ([01](01_Prior_Art_and_Gap_Analysis.md), sections 1, 3.10 and 7).
Scope: public open-source Java (first) and Python repositories, one repository at a pinned SHA, one platform-neutral VSIX attached to a GitHub release (no Marketplace publishing), and Markdown packs.

## Status

Current status: see the [README](../README.md); the entries below are the build history.

- **Week 5 built ahead of schedule (25 December 2026): handover packs, open questions and the freshness recheck** (07 DL-36, DL-37), merged into `main` after the student tagged `study-v1` on Week 4's merge (`f897301`), so the peer study runs on Week 4's build. `cha recheck` and **CHA: Recheck Citations** re-check stored citations at a newer commit, and the extension does so by itself when HEAD moves (status bar `HEAD moved: n stale`, labels in the Ask view); `cha pack` and **CHA: Generate / Approve / Export Handover Pack** make a draft pack per module that a person reviews in the editor; the **Open Questions** tree tracks the pack's questions. They pass on the generated fixtures with no API key (1271 unit tests; extension suites of 69, 74, 19 and 12 tests in VS Code 1.151.1). Not done, because they need the student: the M4 gate, one live pack run with a key, the manual checks (07 DL-37), confirming the proposed defaults (07 DL-36), the remaining peer sessions, labels and live runs. Churn hotspots (CHA-37) are built after the `study-v1` tag, on branch `cha-37` (07 DL-38): each module's files ranked by revisions, then size, then path, shown in `cha risk`, the Knowledge Risk tree and the pack.
- **Week 4 built ahead of schedule (24 December 2026): the rest of extension v1 and the peer-study tools' code** (07 DL-34, DL-35), on branch `week-4`, pending the student's review and commit. The data-egress notice and the cloud block (the extension now runs live, record and replay), Switch Provider, Index progress with Cancel, Purge Index, CLI parity tests, VSIX packaging and an installed-VSIX smoke test in CI, an extension end-to-end test, the vector benchmark, and the study chat, timer and analysis tools. They pass on the generated fixtures with no API key (1123 unit tests; extension suites of 40, 65 and 12 tests in VS Code 1.151.1), except TC-125's responsiveness check, which still fails in some runs on the development laptop (07 R-26). Not done, because they need the student: the M3 gate and that check's fix, the first CI run on GitHub, the manual checks (installing the VSIX, Restricted Mode, keyboard and high contrast), a live run with a key, an idle benchmark re-run, confirming the proposed defaults (07 DL-34), and the study materials, pilot and tags.
- **Week 3 built ahead of schedule (24 December 2026): extension v1 and the evaluation code** (07 DL-32, DL-33), on branch `week-3`, merged in PR #89. CHA: Index Repository, the Ask view with verified citations that open in the editor, the Knowledge Risk tree, the status bar, the API key commands with SecretStorage, the truck factor, the `no_retrieval` baseline and blind grading sheets. They pass on the generated fixtures with synthetic recorded responses and no API key (1019 unit tests; extension suites of 31 and 35 tests in VS Code 1.151.1). Until CHA-82 added the data-egress notice (Week 4), the extension ran only with `CHA_LLM_MODE=replay`. Not done, because they need the student: the evaluation module, questions and freeze, run 1, grading, the truck-factor comparison with the reference tool, and the manual accessibility pass. Switch Provider and Purge were stubs until Week 4.
- **Weeks 1 and 2 built ahead of schedule (22–23 December 2026), CLI only.** Indexing, retrieval and git mining (07 DL-28, DL-29) and the M2 cut: `cha risk`, `cha ask` with verified citations and refusals, `cha eval`, `cha purge` and their security tests (07 DL-30, DL-31). They pass on the generated fixtures with no API key. Not done, because they need the student's key or PetClinic: real cassettes, the PetClinic SHA and the 30 development questions, the first live numbers and the M2 demo. Packs and recheck are still a plan.
- **Week 0 scaffold built (22 December 2026).** The manifest, build, lint, CI workflows, fixture builder v0, the three W0 spikes and the extension smoke test exist and pass locally: lint, typecheck, 7 unit tests and 5 extension tests in VS Code 1.151.1. All three spikes passed, two of them after small fixes (07 DL-23 to DL-26). Not done, because they are the student's: the interviews, the model checks with an API key (CHA-07), the PetClinic SHA and development questions (CHA-09), and GitHub milestones and issues.
- **The pivot.** On 22 December 2026 the student chose an all-in-one TypeScript extension, plus a headless Node CLI over the same core, over the recommended thin client (a TypeScript extension over the v1 Python backend). The extension becomes the main interface after the M2 CLI cut (07 DL-13; 04 ADR-011). 07 section 4.2 estimates its cost at about 39 h of new extension and spike issues.
- **Three W0 spikes gate M0** (03 TQ-11 to TQ-13): `node:sqlite` with FTS5 in the Extension Development Host; web-tree-sitter and both grammar `.wasm` files after bundling; secretlint in the CJS bundle. Documented fallbacks, not built upfront: MiniSearch, line windows only, and a regex set with a stated ceiling.
- **Week 6 added (v2.1).** On 22 December 2026 the student added a sixth build week (07 DL-21, resolving DL-19): the plan runs W0–W6, and M5, still required, moves to the end of W6. 4.5 h days do not fit, so the plan stays at 5 h a day: 202.5 h of capacity, 196 h planned (165 h of Must and protected work, 14 h of G3/G4 features, 6 h of their metrics, 6.5 h of restored items, 4.5 h of the contamination-control set) and a 6.5 h buffer (all proposed; v2.2 figures, 8 h of buffer in v2.1). This fits only if actual hours stay within about 1.03 times the estimates; beyond that, 07 section 10's fire order cuts the restored items and the control set first. M3 still lands about Wed 3 Feb (07 section 4.2).
- **CHA-44 and CHA-55 swapped (v2.2).** On 22 December 2026 the student approved scheduling the contamination-control set (CHA-44a and CHA-44b, 4.5 h in W6) and unscheduling the local Ollama provider and its rerun (CHA-55, 3 h); the extra 1.5 h come from the W6 Saturday buffer, now 3 h (07 DL-22). The control set uses only public code committed after the generation model's documented training cutoff, and its questions are verified by a second person and frozen (`control-v1-frozen`) before any control run. **The local provider is not built at baseline:** `cha.provider: ollama` reports "not built", and SEC-02 is reported as Not built unless CHA-55, the first pull-back item, is pulled back. The cloud block, secret redaction, SecretStorage and the rule that keeps private code off Gemini's unpaid tier still ship.
- The discovery interviews have not been run, so the user roles in [03](03_Software_Requirements_Specification.md) section 2.2 are unvalidated hypotheses. The G1 novelty claim stays provisional until RepoEviAgent ([arXiv 2611.31873](https://arxiv.org/pdf/2611.31873); seen only as a search snippet) is read before W0 (TQ-01, CHA-10). The PetClinic SHA is pinned at M0 (CHA-09) and recorded here.

| Milestone | Example date (start assumed Mon 4 Jan 2027) | Exit in one line (07 section 4.1 is authoritative) |
|---|---|---|
| M0 | Fri 8 Jan 2027 | Discovery summary, three spikes decided, skeleton, CI green including an extension smoke test under `xvfb-run` |
| M1 | Sat 16 Jan | Headless ingest, store, hybrid retrieval, git mining |
| M2 | Sat 23 Jan | **Minimum viable cut (CLI):** validated citations and refusal, ownership report, first numbers on 30 development questions |
| M3 | Wed 3 Feb (W4; W3 cannot hold M3's 41.5 h, DL-21) | **Extension v1:** Ask view with clickable verified citations and refusals, Knowledge Risk tree, provider status, SecretStorage, trust gating, VSIX built in CI; evaluation module indexed; truck factor; 40 evaluation questions (range 40–60) frozen; automated baselines |
| M4 | Fri 12 Feb (W5) | Pilot and first peer sessions; handover packs in the editor with review and approve, including open questions, and the HEAD-change freshness recheck (funded in W5 Wednesday–Friday since v2.1) |
| M5 | Sat 20 Feb, end of W6 (**required**; no optional buffer week after it) | Remaining peer sessions, blind grading, final evaluation report (including T12, T13, T17, T18, the restored items and the control set, C1, with SEC-02 stated as Not built unless CHA-55 is pulled back), demo video, README, VSIX attached to a GitHub release |

## Document index

| Document | Purpose |
|---|---|
| [01_Prior_Art_and_Gap_Analysis.md](01_Prior_Art_and_Gap_Analysis.md) | Commercial, open-source, research and (new in v2) IDE-extension prior art. Defines gaps G1–G9 (G2 narrowed in v2) and what CHA will not attempt |
| [02_Discovery_Interview_Guide.md](02_Discovery_Interview_Guide.md) | 30-minute interview script, consent rules, hypotheses H1–H13, decision rules D1–D17 and the one-page M0 discovery summary template |
| [03_Software_Requirements_Specification.md](03_Software_Requirements_Specification.md) | 86 active requirements (48 FR, 20 NFR, 18 SEC; 61 Must), each with a MoSCoW priority, a milestone and an acceptance criterion. Use cases UC-01 to UC-13; traceability to the gaps |
| [04_Architecture_and_Design.md](04_Architecture_and_Design.md) | Context and container diagrams, core modules and the thin VS Code layer, SQLite DDL, manifest, webview protocol and CLI contracts, sequence diagrams, ADR-011 to ADR-022 (v1 ADR statuses in 10.1), pins, known ceilings |
| [05_Evaluation_Plan.md](05_Evaluation_Plan.md) | RQ1–RQ7, datasets, question-set guide, metric formulas, the GILT-style peer study in VS Code, the IDE-assistant comparison (C2), analysis plan, proposed targets T1–T19, consent texts, report template |
| [06_Test_Plan.md](06_Test_Plan.md) | Test levels (Vitest on core, Mocha in the Extension Development Host), fixtures, cassettes, test cases including extension, packaging and spike tests, CI, entry and exit criteria for M0–M5, acceptance procedures, requirement-to-test matrix |
| [07_Project_Plan_and_Roadmap.md](07_Project_Plan_and_Roadmap.md) | Milestones, Gantt chart, backlog CHA-01 to CHA-92, day plans, risk register, scope-cut ladder, Day-1 checklist, decision log |
| [00_Industry_Problem_and_Solution.md](00_Industry_Problem_and_Solution.md) | The earlier report (the 21 December 2026 version, unchanged and kept here so links survive a public push). It explains why inherited-code comprehension was chosen, with evidence and caveats, and gives the first design and success measures |

## Recommended reading order, and day 1

1. **Why:** the earlier report, sections 1 and 4–5. Then 01, sections 3.10 and 5–7 (IDE extensions, the gaps, and the gap → feature → measurement table).
2. **When:** 07, the "How to use it" table and sections 4, 7, 10 and 11.0.
3. **First, before Week 0:** read 02, send the recruitment messages and ask the faculty guide the ethics question (CHA-01), and read RepoEviAgent (CHA-10). Interviews happen before any feature code.
4. **What:** 03, sections 1–2 and 7 (the Musts with milestone M0–M2 form the M2 cut). **How:** 04, sections 0–3, 8 and 10.
5. **Proof:** 06, sections 5 and 8, then 05, sections 1, 4 and 9.

**Day 1 (W0, Mon 4 Jan 2027, from 07 sections 7 and 11.0; hours proposed).**
- Environment: Node 24 LTS, VS Code 1.150 or later, git; clone with `core.autocrlf=false`; `npm ci`. **No Docker.**
- CHA-04 (2.5 h): skeleton in the planned layout, with exact pins and a committed lockfile; create milestones M0–M5, the scheduled issues of 07 section 6 and one tracking issue for the unscheduled list.
- Interview P1 after a 10-minute dry run (1.5 h); notes cleaned the same day under P-codes and kept outside the repository. Start CHA-71, the extension scaffolding (1 h).
- End-of-day check: repository pushed; milestones and issues exist; `npm ci`, lint and typecheck pass; P1 notes clean.

## Gap → feature → metric

Gaps come from 01, features and requirements from 03, and metrics from 05. **Every target is proposed, not a fact**; 05 section 9 is the authoritative version. Since v2.1 (Week 6), G3/G4 and its metrics are scheduled and three requirements cut at baseline are restored (FR-15, FR-38, FR-44); SEC-02, restored in v2.1, is not built at baseline since v2.2, when the contamination-control set took its place (07 DL-22). Under an overrun, 07 section 10's fire order cuts the restored items and the control set first, then the G3/G4 metrics, and each cut is reported as Not run or a stated miss. Items still marked **unscheduled** or **cut at baseline** run only if time is pulled back; otherwise they are reported the same way.

| Gap (01) | Closable | CHA feature (03) | Measured by (05) |
|---|---|---|---|
| G1 No deterministic check of cited evidence combined with refusal | Partially | `src/core/validator.ts` checks path, line range, quote in span and context; refusal in `answer.ts`; Ask view with clickable verified citations (FR-20–FR-26, FR-41, FR-42) | Raw citation validity ≥ 90% (T4); human-labelled support ≥ 90% (T5); correct refusal ≥ 80% (T7); false refusal ≤ 10% (T8) |
| G2 Git-derived knowledge risk kept apart from Q&A (narrowed in v2) | Fully, at prototype scope | `gitmine.ts`, `analysis.ts`: DOA, knowledge islands, truck factor, warnings; Knowledge Risk tree and `cha risk` over one result (FR-10–FR-17, FR-43). Churn hotspots (FR-15) restored in v2.1, built after `study-v1` (CHA-37) | Truck factor equal to the [aserg-ufmg tool](https://github.com/aserg-ufmg/Truck-Factor) or the difference explained (T9); manual DOA check ≥ 90% (T10; unscheduled, CHA-61) |
| G3 No code-grounded handover artefact with open questions | Partially | `pack.ts`: per-module pack, open questions, packs in the editor with a DRAFT banner and Approve (FR-27–FR-30, FR-46, SEC-11; funded in W5 since v2.1); Open Questions tree (FR-44; restored in v2.1) | Pack claims rated correct ≥ 80% (T17); open questions rated specific and worth asking ≥ 70% (T18); both scheduled in W6 (CHA-51) |
| G4 Freshness by regeneration, not per claim | Partially | Recheck of stored citations at a newer SHA, `cha recheck`, and a recheck when HEAD changes (FR-31, FR-47; funded in W5 since v2.1) | Synthetic edits 100% (T12; CHA-62, W6); precision ≥ 80% on replayed history (T13; CHA-66, W6, the first G3/G4 metric cut under rung 15) |
| G5 Opaque or LLM-only evaluation | Partially | `eval/` with cassettes at the `llm.ts` boundary, a no-retrieval baseline and blind grading (FR-34–FR-38); a contamination-control set of public code committed after the model's training cutoff (CHA-44a, CHA-44b; scheduled in W6 since v2.2) | Peer study in VS Code: time to correct answer ≥ 25% lower than built-in search (T1), accuracy non-inferior (T2), confident-wrong rate (T3); judge kappa ≥ 0.6 (T6; judge restored in v2.1, W6); memorisation control, no target (C1; Not run if rung 16 fires or no qualifying repository or verified set exists); IDE-assistant comparison, no target (C2) |
| G6 Privacy and provider constraints on client code | Partially | `llm.ts` as the single model module (provider from settings), `redact.ts`, SecretStorage, cloud block and egress notice, Workspace Trust, webview CSP, no telemetry, purge, `qa_log` (SEC-01, SEC-03–SEC-11, SEC-13–SEC-18). The local Ollama provider (SEC-02) is designed but not built at baseline since v2.2: `cha.provider: ollama` reports "not built" | Security tests in 06 (seeded secrets, injection fixtures, CSP, trust gating, purge); local-provider rerun only if CHA-55, the first pull-back item, is pulled back; otherwise SEC-02 is a stated miss, Not built (07 DL-22) |
| G7 Legacy-language coverage | Not closed | Stretch only: CardDemo with line windows (FR-39; still cut at baseline) | Exploratory, no target |
| G8 Tacit knowledge outside the code | Not closed | Refusals and risky files become open questions for the outgoing expert (FR-28) | Descriptive counts only |
| G9 Enterprise and multi-repository scale | Not closed | One repository at a pinned SHA; one SQLite file; brute-force vector ceiling (NFR-18) | Latency p50 ≤ 10 s and p95 ≤ 30 s (T14); indexing ≤ 30 min (T15); vector-scan footprint, no target |

## Repository layout (W0 files exist; the rest is planned)

```text
README.md
docs/                     00 (earlier report), 01–07 (the planning set) and DEVELOPMENT.md (this guide)
package.json              extension manifest: commands; activity-bar container "CHA" with the Ask webview view and the
                          Knowledge Risk and Open Questions tree views; settings; untrustedWorkspaces {supported: false};
                          no "*" activation; no telemetry; exact pins and npm scripts
esbuild.mjs               entries: extension (cjs, node, vscode external), cli (node), webview (browser), study tools (node)
tsconfig.json             strict
eslint.config.mjs         typescript-eslint recommendedTypeChecked; no 'vscode' import under src/core/
.vscode-test.mjs, .vscode/launch.json (F5); no .vscodeignore: package.json "files" lists what ships (test/vsix-files.txt)
src/core/                 all domain logic, zero 'vscode' imports (config.ts holds validated settings, 04 section 3.1)
  store.ts                node:sqlite; one DB file per repository; FTS5 (BM25); Float32 BLOB embeddings with model, dims, prefix
  git.ts                  git CLI via execFile/spawn with argument arrays, no shell, '--' before paths
  ingest.ts               files read at the pinned SHA via git; web-tree-sitter symbol chunks; line windows; embeddings
  gitmine.ts              git log --use-mailmap --no-merges --find-renames --numstat -z; bot filter
  analysis.ts             DOA ownership, truck factor, knowledge islands, churn hotspots, import dependency map
  retrieval.ts            FTS5 bm25 plus brute-force cosine top-k, fused with reciprocal rank fusion (k = 60)
  llm.ts                  the only model caller: embed(texts), generateJson(prompt, schema); record/replay cassettes
  redact.ts               secretlint before any text leaves the machine; .env*/*.pem excluded; untrusted-content wrapping
  answer.ts, validator.ts prompt, schema, Ajv re-validation, citation validator (git show <sha>:<path>), refusal, freshness
  pack.ts                 handover pack Markdown and open questions
src/extension/            thin layer: lazy activation, commands, Ask view, trees, status bar, SecretStorage, HEAD-change hook
src/webview/ask.ts        webview script source, bundled to media/
src/cli/cha.ts            headless CLI (node:util parseArgs): index | ask | risk | pack | recheck | eval | purge
media/                    webview script and CSS
grammars/                 vendored tree-sitter-java 0.23.5 and tree-sitter-python 0.25.0 .wasm
eval/                     questions/*.jsonl, run_eval.ts, rubric.md, cassettes/, judge.ts, study_chat.ts, study_session.ts,
                          study_analysis.ts, study_protocol.ts, study/ (data/ and private/ are git-ignored)
test/                     unit/ (Vitest), extension/ (Mocha via @vscode/test-cli), fixtures/ (fixture-repository builder)
.github/workflows/        ci.yml (lint, typecheck, unit, extension under xvfb-run with the VSIX package, check, artifact and
                          installed smoke, eval replay; no secrets)
                          eval-live.yml (manual dispatch with the API key secret)
```

## Developing (works now)

Clone into a folder whose path has **no spaces** and is **not cloud-synced**: VS Code's test launcher fails on paths with spaces, and `node_modules` should not sync (07 DL-26). Node 22.18 or later works locally; CI uses Node 24.24.0.

```bash
npm ci                        # exact pins from the committed lockfile
npm run build                 # dist/extension.js, dist/cli.js, media/ask.js, dist/web-tree-sitter.wasm, dist/study_*.js
node test/fixtures/build.mts  # deterministic fixture repositories in .fixtures/
npm run lint && npm run typecheck
npm run test:unit             # Vitest: repository rules, fixture HEADs, Node-side spikes
npm run test:ext              # downloads VS Code 1.151.1 once, records synthetic cassettes, then the history, content, fresh and multi suites
node dist/cli.js spike        # the three W0 spikes from the CLI bundle
npm run package               # production build, then cha-0.0.1.vsix (16 files; allowlist in package.json "files")
unzip -Z1 cha-0.0.1.vsix | LC_ALL=C sort | diff test/vsix-files.txt -  # CI's content check (TQ-22): exactly these files ship
CHA_VSIX=$PWD/cha-0.0.1.vsix npm run test:ext  # the suites above, then installs the VSIX in the test VS Code and smoke-tests it
CHA_BENCH=1 npx vitest run test/unit/retrieval.test.mts --reporter=default --silent=false  # vector ceiling benchmark (TC-134 b), prints a table
```

CI's extension job packages the VSIX after its tests, from the production bundle they ran against (vsce without a rebuild, no `--target`). It checks the listing against `test/vsix-files.txt` and that `extension.vsixmanifest` names no `TargetPlatform`, writes the size (next to the previous run's) and the SHA-256 to the job summary, uploads the `cha-vsix` artifact (a zip holding `cha-0.0.1.vsix`), then installs that file and runs its smoke test. A study or release VSIX comes only from the push run on `main` for the tagged commit, never from a pull_request run, which builds GitHub's merge commit. Record the SHA-256 of the downloaded file: the zip is not byte-reproducible.

The benchmark is not run in CI. It builds a synthetic 50,000 × 768 database in the temporary folder (about 150 MiB, removed afterwards); `CHA_BENCH_DB=<file.sqlite>` measures that database's newest ready snapshot instead, read-only, and prints only counts and timings. `--reporter=default --silent=false` keeps the table visible. Without them, the table did not print when a coding agent ran Vitest.

Press **F5** to open the Extension Development Host on `.fixtures/history`: the CHA icon shows the Ask view, the Knowledge Risk tree and the Open Questions tree. Index Repository (with a progress notification and Cancel), Switch Provider, Purge Index and the API key commands work. Since Week 5: **CHA: Generate Handover Pack** asks for a module and opens a draft whose first line is a DRAFT banner, stored in CHA's storage folder, never in the repository; edit and save it, then **CHA: Approve Handover Pack** (also the check button in the draft's editor title) asks for your role, a role rather than a name, and replaces the banner with the role, date and commit. **CHA: Export Handover Pack** copies an approved version to a file you choose; drafts are never offered, and it asks before replacing a file. The Open Questions tree lists each module's questions by status; right-click a question to Mark Answered, Escalate or Drop it. **CHA: Recheck Citations** re-checks stored answers and packs at the current HEAD, and while a repository is indexed CHA checks HEAD every 5 seconds and does the same after a commit, checkout or pull, showing `HEAD moved: n stale` in the status bar, a label per citation in the Ask view, and, when citations went stale, a notification whose **List Stale Claims** button lists them. Purge Index deletes the drafts and approved packs in CHA's storage, but not copies you exported; a pack tab left open after Purge can write its file back when saved, so close pack tabs before purging (the next Index and Purge remove such a file). Purge Index deletes the repository's index after a modal that names the repository and the database file and lists every path it removes (SEC-09); the Gemini API key and the author-hash salt stay. `.vscode/launch.json` sets no `CHA_LLM_MODE`, so the Extension Development Host runs live: the first Index or Ask of a repository shows the data-egress notice (accepted once per repository's index), then needs a key set with CHA: Set Gemini API Key (the host's `GEMINI_API_KEY` is never read), unless `cha.blockCloudProviders` refuses every cloud call first. `CHA_LLM_MODE=replay` with recorded responses in `CHA_CASSETTE_DIR` (an absolute folder; default `<globalStorageUri>/cassettes`) needs no key and shows no notice. `CHA_LLM_MODE=record` is a developer mode: it writes the redacted request text (chunks and questions) to the cassette folder, which Purge Index does not delete; delete it by hand.

**Peer-study tools** (05 sections 5–6; 07 CHA-45a, CHA-45b). `npm run build` also bundles `dist/study_chat.js` (the LN chat), `dist/study_session.js` (the session timer) and `dist/study_analysis.js` (`assign`, `sheet`, `sample`, `kappa`, `asks`, `analyse`); run them with `node <cha>/dist/study_<tool>.js --help`. They are never packaged in the VSIX. The chat refuses `CHA_LLM_MODE=record`, runs live in sessions, and prints the data-egress notice to standard error before its first call. Session files, sheets and keys go to `eval/study/data/` and peer sets to `eval/study/private/`, both git-ignored; only the text-free `analyse --out` JSON may be committed. Their defaults are proposed, for the student to confirm (07 DL-34).

## Quickstart (planned: works from M1 to M3)

The CLI indexes and retrieves from M1 and gives verified answers, `risk`, `eval` and `purge` from M2; the extension arrives at M3. The target is a first PetClinic answer in at most 5 steps after installing the VSIX (NFR-09, proposed). Prerequisites: 07 section 11.0.

```bash
git clone -c core.autocrlf=false <this-repo-url> cha && cd cha
npm ci                                    # exact pins from the committed lockfile
npm run build                             # dist/extension.js, dist/cli.js, media/ask.js
# Development: press F5 in VS Code to open the Extension Development Host, then open and trust a folder.
# Or package and install the extension (or take cha-<version>.vsix from the cha-vsix artifact of a ci.yml push run):
npm run package                           # production build, then cha-<version>.vsix
code --install-extension cha-<version>.vsix
```

**In VS Code (planned, M3):** (1) clone [Spring PetClinic](https://github.com/spring-projects/spring-petclinic), open it and trust the folder (CHA is disabled in Restricted Mode); (2) **CHA: Set Gemini API Key**, stored only in SecretStorage; (3) **CHA: Index Repository**, declare `public` and accept the one-time data-egress notice; (4) ask in the **Ask** view and click a citation.

### CLI quickstart (DRAFT: M2, CLI only)

> **Draft.** The commands and output shapes below match the Week 2 code and its tests on the generated fixtures. No real
> output is shown yet: the PetClinic run (CHA-09 pins the SHA, CHA-32 records with the API key) has not happened, so the
> SHA, counts, answers and numbers are placeholders. Replace each `<...>` with real output from that run before M2.

Run the CLI only on repositories you have decided to trust: it runs git over them, and on a cloud provider it sends
redacted code excerpts to the model (04 section 3.14).

1. **Prerequisites** (07 section 11.0): Node 24 (22.18 at least) and git; this repository cloned with
   `git clone -c core.autocrlf=false` into a path with no spaces that is not cloud-synced; `npm ci`; `npm run build`.
   `cha` below means `node dist/cli.js`. PetClinic: `git clone -c core.autocrlf=false https://github.com/spring-projects/spring-petclinic <pc>`,
   pinned at `<full 40-character SHA, recorded here at CHA-09>`.
2. **Environment** (04 section 5.3), set in the shell session only, never in a file:

   ```bash
   export CHA_SALT=<private value>              # required by cha index (author e-mail hashes, SEC-13)
   export CHA_GENERATION_MODEL=<model id> CHA_EMBEDDING_MODEL=<model id> CHA_EMBEDDING_DIMENSION=768
   export GEMINI_API_KEY=<key>                  # live and record modes only; replay needs no key
   # CHA_LLM_MODE=live|record|replay (default live); CHA_CASSETTE_DIR (default eval/cassettes)
   ```

3. **Commands.** Exit codes for all of them: `0` success (a refusal is a success), `1` a provider, conflict (such as
   `not_ready` or `reindex_needed`) or internal failure, and an incomplete or baseline-mismatched `eval` run, `2` invalid
   input, not found or policy. `--json` prints one JSON line;
   errors then come as `{"error":{"kind","code","message"}}` on stdout plus one line on stderr.

   ```bash
   cha index --repo <pc> --sha <sha> --visibility public --db pc.sqlite
   #   snapshot 1 ready at <sha>, then its stats and warnings. Declaring the visibility is required; private needs the paid tier (SEC-01).
   cha ask "<question>" --retrieve-only --db pc.sqlite
   #   snapshot 1 at <sha>, then up to 8 ranked chunks: "1. <path>:<start>-<end> <symbol> (full-text rank n, vector rank m)"
   cha ask "<question>" --db pc.sqlite
   #   answer at commit <sha> (snapshot 1); each claim with "<path>:<start>-<end> verified at <short sha>" and the verified
   #   lines; unsupported claims with their reason codes; then the notice "Citations are verified to exist at this commit,
   #   not to support the claim." A refusal prints "Not found in the codebase at commit <sha>." and up to 5 unverified leads.
   cha risk --db pc.sqlite [--module <name>] [--json]
   #   "# Knowledge risk" in Markdown: truck factor status, warnings, then knowledge islands per module and per file.
   mkdir -p eval/results   # not in a fresh checkout, and cha eval refuses an --out whose folder is missing
   cha eval --db pc.sqlite --questions eval/questions/dev_v1.jsonl --out eval/results/<name>.json
   #   eval run <id>: <n> questions, then citation validity, correct and false refusal (counts next to rates), tokens,
   #   latency p50/p95 and the results file. Add --baseline eval/baseline/dev_v1.json to compare the metrics.
   cha eval --db pc.sqlite --questions eval/questions/dev_v1.jsonl --from-log <eval run id> --out <file.json>
   #   rebuilds the same metrics from qa_log alone, with no model call (NFR-10)
   cha eval --db <eval.sqlite> --questions <set.jsonl> --key <key.csv> --labels <labels.csv> [--labels <second.csv>]
   #   CHA-49's claim-level labels (columns row, claim, support = supports|partial|no) joined through the FR-37 key:
   #   citation support (05 metric 3) with its counts, and with a second file the graders' kappa (NFR-14). No model call.
   CHA_LLM_MODE=record CHA_JUDGE_MODEL=<judge model id> \
     cha eval --judge --db <eval.sqlite> --questions <set.jsonl> --key <key.csv> --labels <labels.csv> [--out <file.json>]
   #   the FR-38 judge on the cha answers the key names: kappa against the labels at t = 0.5 and 0.7, then usable or
   #   unusable, and faithfulness (metric 8) only when usable; writes eval/results/<labels stem>.judge.json (never
   #   overwritten). Record or replay only (live is refused); the judge model must differ from the generation model;
   #   CHA_LLM_MODE=replay, with the same CHA_JUDGE_MODEL and another --out, regenerates it from the cassettes with no
   #   key. Exit 1 when the judge run is incomplete.
   cha pack --module <module> --db pc.sqlite
   #   pack <id> v1 draft for module <module> at <short sha>, then the draft's file (in pc.packs/, beside the database),
   #   the summary's verified and unsupported claim counts and the module's open-question counts. Keep --db outside
   #   the repository: generating refuses a pack folder inside the working tree. Live and record print the egress notice.
   cha pack --show <id> --db pc.sqlite                              # any version, its Markdown
   cha pack --approve <id> --file <edited draft.md> --role "KT lead" --db pc.sqlite
   #   stores the edited text as reviewed (the role, date and commit replace the DRAFT banner); older versions superseded
   cha pack --export <id> --out handover.md --db pc.sqlite          # reviewed versions only; never overwrites
   cha pack --questions [--module <module>] --db pc.sqlite          # open questions and counts per module
   cha pack --question <id> --set answered --text "<answer>" --role "<role>" --db pc.sqlite
   #   allowed: open -> answered, escalated or dropped; escalated -> answered or dropped
   cha recheck --sha <newer full sha> --db pc.sqlite [--repo <pc>] [--json]
   #   re-checks every stored answer's and pack's citations at that commit: valid, moved to new lines, or stale
   #   (span_changed, file_moved, file_deleted); exit 0 even when citations are stale. No model call and no key.
   cha purge --db pc.sqlite --yes
   #   "removed <path>" for the database, its journal files and its packs folder; refuses without --yes
   ```

4. **Purge** deletes only local files. Copies of redacted excerpts and questions already sent to the Gemini API are
   outside CHA's control, and `cha purge` says so every time (SEC-09).
5. **Replay needs no key.** CI replays committed cassettes (`CHA_LLM_MODE=replay`). Writing the PetClinic development
   set, recording it and refreshing the baseline are described in [eval/questions/README.md](../eval/questions/README.md);
   the baseline is the `metrics` object of a results file:
   `node -e "process.stdout.write(JSON.stringify(require(require('path').resolve(process.argv[1])).metrics,null,2)+'\n')" eval/results/<run>.json > eval/baseline/dev_v1.json`.

`pack` and `recheck` were built in Week 5 and run on the generated fixtures; their output above is described, not real output.
`eval --judge` and `eval --labels` were built in Week 6 (07 CHA-63) and have run only on test fixtures: no labels, judge
model or judge result exist yet, and the labels format and the judge's constants are proposed (07 DL-39).

**Evaluation scripts (Week 6; 07 CHA-50, CHA-62; DL-39).** Two one-off scripts are not in `npm run build` or the VSIX.
Bundle each, then run it; both read the database read-only, make no model call and need no key. Neither has produced a
real result yet: they are for the student's runs after `eval-v1-frozen`.

```bash
# Final system metrics (05 sections 4.1, 4.2, 4.6, 9.2): run 1 plus the min-max per condition, bootstrap intervals and
# paired differences, cost per question, T16 per reply, indexing (Table 19), and T4, T7, T8, T14-T16 marked met,
# missed or not run. Markdown on stdout; --out also writes the JSON (never overwritten, refused inside the evaluation
# repository).
npx esbuild eval/final_metrics.ts --bundle --platform=node --format=cjs --outfile=<tmp>/final_metrics.js
node <tmp>/final_metrics.js --db <eval.sqlite> --questions eval/questions/eval_v1.jsonl \
  --from-log <cha run 1> --from-log <cha run 2> --from-log <no_retrieval run 1> ... \
  --seed <n> [--prices <prices.json>] [--index <other.sqlite>]... [--out <summary.json>]
#   prices.json is written on the day from the pricing page (none is committed):
#   {"effective": "YYYY-MM-DD", "source": "...", "read_on": "YYYY-MM-DD", "currency": "...",
#    "models": {"<generation model id as in qa_log>": {"input_per_million": <n>, "output_per_million": <n>}}}

# Synthetic-edit freshness, T12 (05 section 4.5 (a)). The bundle must be in dist/ (git-ignored). Make the scratch
# clone outside this checkout and the evaluation working tree, and run git -C <clone> remote remove origin first.
npx esbuild eval/freshness.ts --bundle --platform=node --format=cjs --external:node:sqlite \
  --alias:web-tree-sitter=./node_modules/web-tree-sitter/web-tree-sitter.cjs --outfile=dist/freshness.js
node dist/freshness.js plan --db <index.sqlite> --sha <s0> --clone <scratch clone> --out <folder> [--seed 1] [--per-type 10]
git -C <scratch clone> fast-import --quiet --date-format=raw < <folder>/edits.fi   # in plan's shell: cmd.exe or Git Bash, never PowerShell
#   plan refuses a shell that sets GIT_DIR, GIT_COMMON_DIR or GIT_OBJECT_DIRECTORY: the import would follow them.
node dist/freshness.js score --db <index.sqlite> --clone <scratch clone> --out <folder>
#   prints the T12 line, the confusion matrices and any bugs; writes results.json. Delete the clone and edits.fi
#   (it holds repository code) afterwards. Exit 0 whether T12 is met or missed.
```

Still planned: `index --mailmap`. Development: `npm run lint`, `npm run typecheck`,
`npm run test:ext`, and `npm run test:unit` (Vitest).

## Tech stack

Pins as read on 22 December 2026 and used in 04 section 8.7. They are re-verified at W0 (TQ-15), frozen at M0, and change only through a reviewed PR.

| Component | Pin | Source |
|---|---|---|
| VS Code target | `engines.vscode` `^1.150.0`; 1.151 is the current stable release (December 2026) | [VS Code Updates](https://code.visualstudio.com/updates) |
| Extension host Node | 24.22.3 in VS Code 1.151.1 (Electron 43.8.13) | [cgmanifest.json @1.151.1](https://github.com/microsoft/vscode/blob/1.151.1/cgmanifest.json) |
| CLI and CI Node | 24 LTS (recommended); floors 22.18 (secretlint) and 22.13 (`node:sqlite` unflagged) | [secretlint README](https://github.com/secretlint/secretlint); [Node.js v24 sqlite docs](https://nodejs.org/docs/latest-v24.x/api/sqlite.html) |
| Storage | `node:sqlite`, built in, no native module. FTS5 observed inside VS Code 1.151.1's extension host (Node 24.22.3, SQLite 3.54.1; W0 spike 1, 07 DL-23) | [Node.js v24 sqlite docs](https://nodejs.org/docs/latest-v24.x/api/sqlite.html); [sqlite.gyp](https://raw.githubusercontent.com/nodejs/node/main/deps/sqlite/sqlite.gyp) |
| `@types/vscode` | 1.150.0 | [npm @types/vscode](https://www.npmjs.com/package/@types/vscode) |
| `typescript` / `typescript-eslint` / `eslint` | `6.0.3` (exact) / 8.77.0 / 10.17.0. typescript-eslint 8.77.0 accepts TypeScript below 6.1.0, while npm's latest TypeScript is 7.1.2 | [npm typescript](https://registry.npmjs.org/typescript); [npm @typescript-eslint/parser](https://registry.npmjs.org/@typescript-eslint/parser/latest); [npm eslint](https://registry.npmjs.org/eslint) |
| `esbuild` / `@vscode/vsce` | 0.28.2 / 4.1.1 | [npm esbuild](https://www.npmjs.com/package/esbuild); [npm @vscode/vsce](https://www.npmjs.com/package/@vscode/vsce) |
| `@vscode/test-cli` / `@vscode/test-electron` | 0.0.16 (runs Mocha) / 2.5.2, decided at W0 (TQ-15): the newest 2.x needs only Node 16 or later, while 4.0.0 needs Node 24.5 or later on the machine that launches tests; VS Code 1.151.1's own `package.json` uses `^2.4.0` | [npm @vscode/test-cli](https://registry.npmjs.org/@vscode/test-cli); [npm @vscode/test-electron](https://registry.npmjs.org/@vscode/test-electron); [package.json @1.151.1](https://github.com/microsoft/vscode/blob/1.151.1/package.json) |
| `vitest`, `@vitest/coverage-v8` | 5.1.2 | [npm vitest](https://registry.npmjs.org/vitest); [npm @vitest/coverage-v8](https://registry.npmjs.org/@vitest/coverage-v8) |
| `web-tree-sitter` and grammars | 0.27.3; vendored tree-sitter-java 0.23.5 and tree-sitter-python 0.25.0, which loaded with ABI 14 and 15 in a local test. Not `tree-sitter-wasms`, whose files failed to load in 0.27.3 (same local test) | [npm web-tree-sitter](https://registry.npmjs.org/web-tree-sitter/latest); [tree-sitter-java](https://registry.npmjs.org/tree-sitter-java/latest); [tree-sitter-python](https://registry.npmjs.org/tree-sitter-python/latest); [tree-sitter-wasms](https://registry.npmjs.org/tree-sitter-wasms/latest) |
| `@google/genai` (only in `llm.ts`) | 3.12.0 (Node 22 or later). `ai.models.generateContent` with `responseJsonSchema`; `embedContent` at 768 dimensions (proposed); key sent in the `x-goog-api-key` header (tarball inspection) | [npm @google/genai](https://registry.npmjs.org/@google/genai); [node.d.ts](https://unpkg.com/@google/genai@3.12.0/dist/node/node.d.ts); [index.mjs](https://unpkg.com/@google/genai@3.12.0/dist/node/index.mjs) |
| Model IDs | Settings only (`cha.generationModel`, `cha.embeddingModel`); candidates `gemini-3.8-flash` and `gemini-embedding-2`, re-checked at W0 (TQ-09) | [AI Studio models](https://aistudio.google.com/docs/models) (snippet, via WebFetch summary) |
| secretlint | `@secretlint/core` 15.1.0. Since secretlint 14 the recommended preset is built into core (`presetRecommend` from `@secretlint/core/builtin`), so the separate `@secretlint/secretlint-rule-preset-recommend` package is not used; npm marks it deprecated (W0 spike 3) | [npm secretlint](https://registry.npmjs.org/secretlint/latest) |
| Ollama; Ajv; git | Ollama through plain `fetch` in `llm.ts`, no npm client (ADR-020; designed but not built at baseline since v2.2, built only if CHA-55 is pulled back). Ajv 8.20.0, exact (pinned in Week 2, 07 DL-30). The system git CLI | — |

Deliberately not used: the Chat Participant API, which the VS Code docs mark as deprecated ([Chat Participant API guide](https://code.visualstudio.com/api/extension-guides/ai/chat)); `vscode.lm` in the core; sql.js (no FTS5 in its default build, local test); better-sqlite3, sqlite-vec and LanceDB, because native modules need platform-specific VSIX packages ([Publishing Extensions](https://code.visualstudio.com/api/working-with-extensions/publishing-extension)); isomorphic-git and the VS Code Git API as the data source; MSW and Polly.js; telemetry packages; an ORM, an agent framework and a vector database (04 section 8.7, ADR-012 to ADR-020).

**Known ceilings.** CHA is a single-user local tool that opens no listening port (SEC-08). The validator proves that a cited quote exists in the cited lines, not that it supports the claim. Brute-force vectors are supported up to about 50,000 chunks at 768 dimensions, 38.4 million stored floats (proposed, NFR-18); above that, indexing warns and still completes. The measured memory and query time are under Results, Tested ceilings. Synchronous SQLite and WASM parsing share the extension-host thread, so indexing yields between batches and writes the index in SQLite's WAL mode (ADR-022); on the development laptop some steps still exceed NFR-17's 200 ms (07 R-26, open). Purge Index sees only this window's index and Ask: another window or a `cha` process holding the file is not detected, and on Windows the delete then fails and asks you to run it again. VS Code for the Web is unsupported, and remote hosts and macOS are not verified. HEAD changes are found by polling every 5 seconds, only once CHA has started in the window, and only the latest recheck is kept. Pack writes take no cross-process lock: Purge Index refuses while this window runs a pack command, but a `cha purge` in another process during a pack write is not detected. See 04 section 11 for the rest, each with an upgrade path.

## Results

None yet. At M5 this section will summarise `eval/report.md`: every 05 target marked Met, Missed or Not run, with n, and every requirement cut by 07's ladder listed as a stated miss. Any failure is stated in the first line (05 section 9.3). The tested ceilings are recorded here too: indexing time (NFR-02) and the vector benchmark (NFR-18, CHA-87). The final metrics, T12 and the judge come from the Week 6 commands under CLI quickstart (`eval/final_metrics.ts`, `eval/freshness.ts`, `cha eval --judge` and `--labels`), which have not been run on the evaluation set yet.

### Tested ceilings

- **Vector benchmark (NFR-18, 06 TC-134 b, CHA-87).** Latest run on 24 Dec 2026, on the development
  laptop (Windows 11, Intel Core i5-1135G7 with 4 cores and 8 threads, 16 GB) under Node 22.23.1 (Vitest's Node, not the
  extension host's 24.22.3), with `loadVectors` reading in keyset pages (07 DL-35). Input: a synthetic database of
  50,000 × 768 vectors (38,400,000 floats, exactly the ceiling) and 100 random top-20 query vectors. **Another agent's
  builds and tests were running on the same machine** (29 node processes; CPU load not captured), so the timings are noisy
  upper bounds. Pending a re-run on an idle machine at the M3 gate:
  - **Memory: Met.** One load holds 146.7 MiB after a forced GC (target ≤ 200 MiB); the matrix itself is 146.5 MiB. A load
    allocates about 225 MiB before garbage collection.
  - **Scan time: Missed.** p50 / p95 / max were 162.8 / 225.9 / 299.8 ms (target p95 ≤ 200 ms).
  - **Loading the vectors.** With no vector cache, `loadVectors` reads the vectors from SQLite on every Ask. Its median /
    max over 5 loads was 688.4 / 789.5 ms, under the 1 s rule for adding a cache (Week 3 E6). Two runs earlier that day,
    before keyset paging and also on a busy machine (CPU load 26% before and 51% after the later one), gave medians of
    1,609.5 and 1,813.6 ms. The cache decision is the student's after the idle re-run.
  - **Longest synchronous step: Missed.** The longest step during the loads was 309.6 ms against NFR-17's 200 ms: one
    5,000-row page, with its per-row copy and garbage collection. This is the event-loop delay maximum, which reads up to
    one timer tick (about 16 ms on Windows) above the real step.
  - **Evaluation module (05 metric 17): not measured yet.** The student measures it after `eval-v1-frozen` with
    `CHA_BENCH_DB=<file.sqlite>`. That run times random query vectors, not the evaluation questions.
- **Indexing responsiveness (NFR-17, 06 TC-125).** On the generated 5,000-file fixture, on the same laptop: Cancel took
  effect in 73–332 ms (target ≤ 2 s) and the re-run matched the CLI's counts. The 200 ms stall bound failed in 2 of 7 runs
  at the last check (324 and 326 ms), after WAL cut the failures from 6 of 8 runs. The fix is open (07 R-26).

## AI assistance

- The planning documents in `docs/` (v1.0 to v2.2) and this guide (the root README until it moved here) were drafted with an AI assistant (Claude Code), including AI-run research and review passes. The student must read and correct them before relying on them, and record that review here.
- External claims link to their sources, with evidence labels. Re-verify every figure and version before quoting it.
- During implementation, each PR and commit records an `AI-assisted:` line saying what was drafted and how it was checked (07 sections 11.3, 11.4 and 11.7). This section will list the tools used.
- AI tools are never used to invent data, interview content or results; to grade peer-study answers; or to process interview notes or non-public code.
- The university's academic-integrity rules, and any rules from the faculty guide, take precedence.

## Licence

**MIT** (`LICENSE`), set as a placeholder when the Week 0 scaffold was created; switch to Apache-2.0 before the first public push if preferred. The licence covers CHA's own code only; the vendored grammars keep their MIT licences (`grammars/`). Indexed repositories keep their own licences (see 05 section 2.6). Check the licence of any example code before copying it, and record the source in a comment (07 section 11.1).
