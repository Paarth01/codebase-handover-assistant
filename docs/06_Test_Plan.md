# Test Plan

**Project:** Codebase Handover Assistant (CHA) · **Document:** 06 of the set in `docs/` · **Version:** 2.2, 22 December 2026 (v2.1 and v2.0: 22 December 2026; v1.0: 21 December 2026) · **Status:** baseline for M0 of the extension design; revised at each milestone

> **Purpose.** This is an educational student project, written for learning and for software-engineering interview preparation. It is not a product, and nothing here is a business plan.

## Version 2.2 — 22 December 2026

**Decision (07, DL-22).** The student approved a swap in 07's v2.1 plan: the contamination-control set (07 CHA-44, split into CHA-44a and CHA-44b, 4.5 h) is scheduled in W6, and the local provider via Ollama with its rerun (07 CHA-55, 3 h) is unscheduled. Reason: the control set measures whether answers come from the model's memory of public code, a known threat (StackRepoQA in 01 and 05; 07 R-11), and that matters more for honest evaluation results than the local-provider rerun. Milestones and dates are unchanged. One TC is added (TC-140); none is withdrawn or renumbered.

| Area | What changed in this plan |
|---|---|
| SEC-02 (2, 3.5, 4, 6, 8, 9, 10) | Not built at baseline: 07 applies rung 4 again, and CHA-55 is its first pull-back item (07 section 10). TC-75 and TC-76, the Ollama parts of TC-74 (c), TC-81 and the `llm.ts` unit scope, and the Ollama part of 8.2 step 12 are marked *not run at baseline; runs only if CHA-55 is pulled back*, with their IDs kept. At baseline `cha.provider: ollama` gives the "not built" settings error (03 UC-09, 1b), which TC-74 (c) and step 12 now check. The cloud block (TC-121), secret redaction (TC-77, TC-78), SecretStorage (TC-119, TC-129) and the free-tier rule (TC-74) still ship and stay due. TC-116's `local` label is read from `cha.provider` (03 FR-45) and TC-123's loopback check belongs to 07 CHA-82, so both stay due at M3 |
| Control set (4.10, 6, 8, 9, 10) | New TC-140 checks the control-set run: 07 CHA-44a (W6 Wednesday–Thursday) writes the questions, has them verified blind by a second person booked through 07 CHA-31, and tags `control-v1-frozen`; CHA-44b (W6 Friday) indexes and runs only after that tag. The repository is public code committed after the model's training cutoff (05 option B only; option A is not available, because SEC-01 blocks private code on the unpaid tier and the local provider is not built). TC-140 joins the M5 exit criteria, 8.2 step 14, FR-36's row and the open items (TQ-08); it is a Should-level evaluation check, not a Must SEC TC. If rung 16 fires, no repository qualifies, or no verified set exists by W6 Saturday, TC-140 and C1 are Not run and the memorisation confound is stated (07 R-11) |
| Traceability (9) | SEC-02 is *cut* (rung 4, applied again) and reported as Not built; its rerun metric is Not run unless CHA-55 is pulled back. FR-36's evaluation column adds C1 |
| Open items (10) | TQ-06 and TQ-07 stay open while CHA-55 is unscheduled. TQ-08 is added, because TC-140 depends on it |

## Week 3 amendments (v2.4, 24 December 2026)

The Week 3 build (07 DL-32 and DL-33) changed these entries to match the code; 04's Week 3 notes give the reasons. No TC is added, withdrawn or renumbered.

| Area | What changed in this plan |
|---|---|
| Environment and mechanisms (2.2, 2.3) | Two test-cli configurations, `history` then `content`, each with its own user data, in replay with no key and no salt; each suite starts and ends with empty storage and restores the user-level `cha.*` settings. `--disable-extensions` is replaced by disabling, by ID, the 4 built-ins that fetch from the extension host on 1.151.1. The fetch guard runs inside the host. The test accessor (TQ-18), the `snapshot` message and replacing `vscode.window` prompt functions (TQ-19) are confirmed; the accessor exists in Test mode only. Holding the Cancel token waits for 07 CHA-83 |
| Fixtures (3.2, 3.3) | P is `c0f8a085610f53b00d18154e2f88ba2d868a6dc3`: `xss/Markup.java` joined commit 2, so P starts 16 of the 17 kept files' lineages. 3.2's counting note is answered: the aserg-ufmg tool's DL leaves out the creating commit, and CHA keeps counting it (Q3, 07 DL-32) |
| Cassettes (3.4) | Extension cassettes are synthetic and recorded per run into `.fixtures/ext/cassettes` (git-ignored), not committed to `test/cassettes/` |
| Test cases (4) | TC-22, TC-23, TC-25, TC-89, TC-98, TC-100, TC-101, TC-108 to TC-114, TC-116, TC-119, TC-120, TC-123, TC-126 and TC-129 state what the Week 3 tests check and where they live, or why they wait for W4. TC-110 (a) cites lines 4–6, not 12–14; TC-114 counts 3 knowledge-island file nodes and 1 no-clear-author node; TC-119's CLI part is built; TC-120's untrusted half is checked by hand (TQ-20's fallback) |
| CI (5.1) | The `extension` job records the synthetic cassettes after the fixture build and runs both configurations; there is no Restricted Mode configuration |
| Milestones (6) | The M3 coverage goal for `src/core/` (80% line) is the configured gate. TC-101's code is green at M3 and counted at the M4 gate (03 FR-37) |
| Open items (10) | TQ-18 and TQ-19 confirmed; TQ-20's fallback applies to TC-120; TQ-23: `@vscode/test-cli` 0.0.16 has a coverage option, not yet tried on the bundle |

## Week 2 amendments (v2.3, 23 December 2026)

The Week 2 build (07 DL-30 and DL-31) changed these entries to match the code; 04's Week 2 notes give the reasons. No TC is added, withdrawn or renumbered.

| Area | What changed in this plan |
|---|---|
| Fixtures (3.3) | P is `4bba8619b2f40de74861c61fbfba52a2f680071b`, and commit 2 (P), not commit 1, adds most files. `Crlf.java`, `Tabs.java`, the injection files and `Planted.java` now exist. The fixture question set is `eval/questions/fixture_v1.jsonl`, under 05's schema test |
| Test cases (4) | TC-14, TC-18, TC-25 to TC-27, TC-30, TC-34, TC-50, TC-68, TC-72, TC-73a, TC-74, TC-77, TC-78, TC-80, TC-81, TC-85 to TC-89, TC-93, TC-94, TC-96 and TC-99 state what the Week 2 tests check and where they live |
| CI (5.1, 5.2) | The cassette scan runs in the `unit` job; the `eval` job and `eval-live.yml` as built |
| Milestones (6, 8.1) | TC-45 and TC-46's validator part move from M1 to M2 (07 DL-29), and TC-18's excluded-identities part is listed at M2. The M2 coverage gate is the one configured in `vitest.config.mts`. Step 11 also expects the `-journal` file gone |

## Version 2.1 — 22 December 2026

**Decision (07, DL-21).** The student added a sixth build week, W6, which resolves 07's DL-19 with option 2. The timeline is now W0–W6 (example start Monday 4 January 2027), and M5 falls at the end of W6. Milestone content is unchanged. No TC is added, withdrawn or renumbered; only due milestones, Not run conditions and dates change.

| Area | What changed in this plan |
|---|---|
| Milestones (6) | Each row now carries 07's week and example date: M0 Fri 8 Jan 2027 (Sat 9 Jan overflow only), M1 Sat 16 Jan, M2 Sat 23 Jan, M3 Wed 3 Feb (W4), M4 Fri 12 Feb (W5), M5 Sat 20 Feb (end of W6). M0–M2 keep their dates. M3 keeps its W4 Wednesday date, because W3 cannot hold M3's work. M4 and M5 each move one week later |
| Restored items (4, 6, 8, 9) | 07 restores four features that v2.0 cut at baseline. FR-15 hotspots (rung 8) is built in W4 after the M3 gate, so TC-24 moves from M3 to M4. FR-44 Open Questions tree (rung 6) is built on W5 Saturday after the M4 gate, so TC-115 and TC-124's open-question pair move from M4 to M5. SEC-02 local provider (rung 4; TC-75, TC-76) and FR-38 judge (rung 3; TC-102) are built in W6. These TCs are now due, not Not run. If 07's fire order cuts an item again, its TCs revert to Not run. *(Superseded by v2.2 for SEC-02, 07 DL-22: TC-75 and TC-76 are not run at baseline unless CHA-55 is pulled back.)* |
| G3/G4 (6, 8) | Packs with review and approve, open questions inside packs, and the HEAD-change recheck (FR-27–FR-31, FR-46, FR-47, SEC-11) are fully funded in W5 Wednesday–Friday, before the M4 gate. Their TCs are M4 exit criteria, now including TC-110 (b). Their metrics T12, T13, T17 and T18 (05) are scheduled in W6 and appear in the M5 exit and in step 14 of 8.2 |
| Still cut (4, 6, 9) | FR-04 (rung 5; TC-05), FR-09 (rung 7; TC-13), and the Could items FR-19 and FR-39 (rung 2; TC-103, TC-104) stay Not run unless pulled back. TC-100's ablation parts stay Not run while 07 CHA-65 is unscheduled |
| Acceptance (8) | 8.1 is dated at the end of W2. 8.2 runs at the end of W6. Its packs, Open Questions, recheck, Ollama and judge steps are planned, and each is skipped only if its rung fires. Step 14 also reports T12, T13, T17, T18 and the repeat runs (07 CHA-64). *(Superseded by v2.2, 07 DL-22: the Ollama part of step 12 is not run at baseline unless CHA-55 is pulled back.)* |
| Traceability (9) | A date line per milestone. The MS column follows 03 v2.1, which matches 07, section 4.3, and notes funded, restored and cut status. The evaluation column names T12, T13, T17, T18 (FR-27, FR-31) and the repeat runs (NFR-12, NFR-13) |
| Open items (10) | TQ-06 and TQ-07 are resolved with 07 CHA-55 in W6. TQ-22 is decided in 07 CHA-85 (W4), which matches 07's list of checks that W0 does not fund. *(Superseded by v2.2, 07 DL-22: TQ-06 and TQ-07 stay open unless CHA-55 is pulled back.)* |

## Version 2.0 — 22 December 2026

**Decision.** CHA is now an all-in-one VS Code extension written in TypeScript, plus a headless Node CLI (`cha`) over the same core modules for the M2 cut, evaluation and CI. The student chose this on 22 December 2026 over the recommended thin-client option (a TypeScript extension over the existing Python backend). Version 1.0 tested a Python CLI, a FastAPI REST API and PostgreSQL with pgvector in Docker. None of that remains.

| Area | What changed in this plan |
|---|---|
| Test levels (2) | pytest and Docker integration are replaced by: unit tests with Vitest on `src/core/` (with coverage); core integration on a real SQLite file; CLI end-to-end; extension-host integration with Mocha through `@vscode/test-cli`, under `xvfb-run` on Ubuntu; evaluation-as-test; security tests; a packaging test; and the three W0 spike tests |
| Cassettes (3.4) | Recorded at the `llm.ts` boundary, keyed by a hash of provider, model, canonical request and schema, and selected with `CHA_LLM_MODE`. In v1, vcrpy intercepted HTTP only inside the pytest process, so the CLI in its container could not replay cassettes and TC-73a had to run the CLI in-process. Now any process that loads the core replays the same files: Vitest, the bundled CLI started as a child process, and the extension host |
| Fixtures (3) | The builder is a TypeScript script. Added: an uncommitted working-tree edit, `.env` and `.pem` files, an XSS payload file, a repository-config fixture for git hardening, and a generated large fixture. Planted secrets now follow secretlint's recommended-preset rule families |
| Test cases (4) | Every TC ID is kept. Withdrawn (v2): TC-69 (REST), TC-83 and TC-84 (Docker port binding and LAN refusal), TC-105 (Next.js UI parity), plus the HTTP steps of TC-57, TC-59, TC-73b, TC-74 and TC-85. Most others changed only in command form (`--db <file>` replaces `<repo_id>`). New: TC-108 to TC-139 for the extension, packaging, W0 spikes and new core checks |
| CI (5) | Jobs `lint`, `typecheck`, `unit` (with coverage), `extension` (`xvfb-run`), `eval` (replay, including the CLI bundle smoke) and `package` (VSIX artifact). `ci.yml` still passes with no secrets; `eval-live.yml` keeps its role |
| Milestones (6, 8) | Entry and exit criteria for M0–M5. M5 is required; the optional W5 days are gone. The acceptance procedures are now M2 (CLI cut) and M5 (extension demo) |
| Traceability (9) | Covers the 86 active requirements of 03 v2. FR-33 and FR-40 are withdrawn |
| Sources | TypeScript, VS Code and library facts come from the 22 December 2026 research notes on the extension pivot. Python-stack links were removed |

---

This plan says how every active requirement in [03_Software_Requirements_Specification.md](03_Software_Requirements_Specification.md) is verified: by test, extension test, inspection or demo. Metrics, study protocols and quality targets belong to [05_Evaluation_Plan.md](05_Evaluation_Plan.md); this plan only runs the evaluation machinery as a regression test. Module, table and command names follow the design spine used by [04_Architecture_and_Design.md](04_Architecture_and_Design.md). Milestones M0–M5 and dates come from [07_Project_Plan_and_Roadmap.md](07_Project_Plan_and_Roadmap.md).

**Conventions.** Every number CHA chooses (sizes, thresholds, counts, timeouts, coverage goals) is marked *(proposed)* or *(assumed)*. Evidence labels follow 03 section 1.5: *via WebFetch summary* (recheck exact strings before freezing them), *snippet*, *local test* (a script run on the development laptop and recorded in the notes; one machine, indicative only), *tarball inspection*, and *not documented* (the pages read do not mention it, which does not mean it is absent).

---

## 1. Scope and objectives

### 1.1 Objectives

1. **Prove every Must requirement with milestone M2 or earlier by the M2 cut**, with automated tests that run in CI with no API key. Prove the extension Musts by M3.
2. **Prove the deterministic core exactly.** The validator, the DOA and truck-factor maths, the chunker and the vector search are checked against hand-calculated values, not against model output.
3. **Make the security rules executable.** Prompt injection, secret redaction, path traversal (in the core and in webview messages), option injection, hardened git, webview CSP, HTML in model or repository text, Restricted Mode, API-key leakage, purge and "no network in CI" are tests, not promises.
4. **Keep the evaluation reproducible.** Every process replays the same recorded model responses in CI, so any change in metrics comes from a code change.
5. **Keep the extension layer thin and test it only where a real host matters.** Activation, commands, views, trust gating and opening citations run in the Extension Development Host; everything else is tested in plain Node.
6. **Catch regressions cheaply.** Every fixed defect gets a test, and every push runs the whole automated suite.

### 1.2 In and out of scope

| In scope | Out of scope (and where it goes instead) |
|---|---|
| All 86 active requirements in 03 v2 (48 FR, 20 NFR, 18 SEC), verified by Test, Ext test, Inspection or Demo | Answer quality, peer-study results and target attainment: [05_Evaluation_Plan.md](05_Evaluation_Plan.md) |
| `src/core/`, `src/cli/`, `src/extension/`, `media/`, `eval/`, the extension manifest, the VSIX and both workflows | Load or stress testing beyond the single-user ceiling (G9). NFR-18's benchmark is the only scale test |
| The fixture repositories built by script, and the evaluation question sets used as test data | Withdrawn v1 items: Docker, the REST API and the Next.js UI (FR-33, FR-40) |
| Windows 11 (development laptop) and Ubuntu (CI runner) | macOS (not verified); VS Code for the Web and remote extension hosts (03 section 8) |
| Public repositories only: the fixtures, Spring PetClinic and the evaluation repository | Any client or non-public code (03, C-15); Marketplace publishing |

---

## 2. Test levels and approach

```mermaid
flowchart LR
    FB["test/fixtures/build.ts<br/>(history, content, repo-config, large)"] --> U["Unit<br/>Vitest on src/core, coverage"]
    FB --> I["Core integration<br/>Vitest, real SQLite file + fixture repos"]
    FB --> C["CLI end-to-end<br/>main(argv) in-process;<br/>dist/cli.js as a child process"]
    FB --> X["Extension host<br/>Mocha via @vscode/test-cli,<br/>xvfb-run on Ubuntu"]
    K["Cassettes at the llm.ts boundary<br/>CHA_LLM_MODE=replay"] --> I
    K --> C
    K --> X
    K --> EV["Evaluation-as-test<br/>cha eval replay with gates"]
    B["esbuild bundles<br/>(extension, CLI, webview)"] --> C
    B --> X
    B --> P["Packaging<br/>vsce package, VSIX checks"]
    G["fetch guard + fake key"] -.-> U
    G -.-> I
    G -.-> X
```

| Level | What it checks | How | Where it runs |
|---|---|---|---|
| **Unit (U)** | One core module's logic in isolation | Vitest 5.1.2 with `@vitest/coverage-v8` ([npm vitest](https://registry.npmjs.org/vitest); [npm @vitest/coverage-v8](https://registry.npmjs.org/@vitest/coverage-v8)) on `src/core/`, `src/cli/` and `eval/`. Model calls are replaced by the fake provider or the fetch stub (3.5) | `ci.yml` job `unit`, on every push and pull request |
| **Core integration (I)** | Core modules together on a real SQLite file and the fixture repositories: ingest → retrieve → answer on cassettes; git mining | Vitest; a new database file per test (3.5) | `unit` |
| **CLI end-to-end (C)** | The CLI contract and the shipped bundle | Most C tests call the CLI's `main(argv)` in-process, so spies work. The smoke tests TC-73a and TC-73b start the bundled `node dist/cli.js` as a child process with `CHA_LLM_MODE=replay`. This is possible because replay happens inside `llm.ts`, not in an HTTP interceptor (3.4) | `unit` (in-process); `eval` (bundle smoke) |
| **Extension host (X)** | Activation, commands, views, settings, trust gating, opening citations, one replay end-to-end run | Mocha through `@vscode/test-cli` in the Extension Development Host; the CLI uses Mocha exclusively, and its `version` option defaults to `stable` and can be pinned ([Testing Extensions](https://code.visualstudio.com/api/working-with-extensions/testing-extension)). On Linux, `xvfb-run -a` as in the CI guide ([Continuous Integration](https://code.visualstudio.com/api/working-with-extensions/continuous-integration)) | `extension` |
| **Evaluation-as-test (EV)** | The `eval/` pipeline runs, its metrics are reproducible, and they do not regress | `cha eval` in replay mode with gates (5.1) | `eval`; live runs only through `eval-live.yml` or locally |
| **Security** | SEC-01 to SEC-18 and the trust-boundary parts of FR-21, FR-23, FR-42 and FR-49 | Planted fake secrets, injection text, XSS payloads, traversal and option-injection tables, forged webview messages, Restricted Mode, key-leak searches, source scans, purge checks, fetch guard | Test names start with `security:`; they run inside the levels above |
| **Packaging (P)** | The VSIX builds, has the right contents and stays platform-neutral | `vsce package`, a listing of the VSIX contents, size report (TC-135, TC-136) | `package` |
| **W0 spike (S)** | The three platform risks: FTS5 in the host, grammars after bundling, secretlint in the CJS bundle | Probes in the extension host, in Vitest and in the bundled CLI; kept afterwards as permanent smoke tests (TC-137 to TC-139) | `extension`, `unit` |
| **Inspection (IN) / Manual (M)** | Things a test cannot see cheaply: README step count, keyboard-only use, high-contrast theme, real Ollama (only if 07 CHA-55 is pulled back), the VSIX on Windows | Checklists in the acceptance procedures (section 8) | At milestone acceptance |
| **Regression** | Fixed defects stay fixed; behaviour does not drift | Every defect fix adds a test named `issue <n>: <short name>`; the full suite runs on every push; replay metrics are compared with a committed baseline | All jobs |

The LM API guide advises against using the language-model API in integration tests ([Language Model API guide](https://code.visualstudio.com/api/extension-guides/ai/language-model)). CHA does not use it (03, C-20), and no test calls a real model in CI.

### 2.1 Test focus per module

| Module | Focus (integration noted where a database or git is essential) |
|---|---|
| `src/core/store.ts` | Schema in a temporary file; the `Database ?? DatabaseSync` shim, because Node 26 renames the class ([Node.js sqlite docs](https://nodejs.org/api/sqlite.html)); `chunks_fts` FTS5 table; Float32 BLOB round trip (3,072 bytes at 768 dimensions); batched writes in transactions; purge deletes the file and its journal files |
| `src/core/git.ts` | `execFile`/`spawn` with argument arrays and no shell; `--` before every path; values starting with `-` rejected; the hardening options chosen in W1 (TQ-14). Tested through the git spy (3.5) |
| `src/core/ingest.ts` | Language detection; skip rules including `secret_path`; web-tree-sitter symbol chunks with the zero-based to one-based row conversion (zero-based rows: local test); line windows; identifier splitting; coverage of non-blank lines; reading content at the SHA through git |
| `src/core/gitmine.ts` | Parsing canned `git log --use-mailmap --no-merges --find-renames --numstat -z` output (renames, bots, aliases); integration on the `history` fixture for real `.mailmap` behaviour |
| `src/core/analysis.ts` | DOA, authorship thresholds, knowledge islands, truck factor, hotspots, warnings, import dependency map: pure functions over authorship rows |
| `src/core/retrieval.ts` | RRF fusion and brute-force cosine top-k as pure functions; the FTS5 `bm25()` query in integration |
| `src/core/llm.ts` | Provider selection from a validated settings object; cassette key and modes; timeouts and retries, including the SDK's own retries; request shape (`responseMimeType` with `responseJsonSchema`; `outputDimensionality`; one input per chunk; Ollama `format`, not run at baseline and run only if 07 CHA-55 is pulled back); the "not built" settings error for `cha.provider: ollama` at baseline; loopback-only Ollama URL; errors recorded |
| `src/core/redact.ts` | secretlint findings turned into typed placeholders; the e-mail pattern; `.env*` and `*.pem` path excludes; untrusted-data delimiters and their neutralisation |
| `src/core/answer.ts` | Token-budget trimming; Ajv re-validation; one retry on unparseable output; refusal paths; no auto-cite |
| `src/core/validator.ts` | Every reason code; whitespace normalisation; context union; freshness by quote relocation (`valid`, `moved`, `stale`) and worst-status roll-up |
| `src/core/pack.ts` | Four sections; DRAFT banner; template-based open questions; de-duplication; versions; status transitions; export gate |
| `src/cli/cha.ts` | `node:util` `parseArgs` wiring; exit codes 0, 2 and 1; `--json` output validated with Ajv against the documented output schemas |
| `src/extension/` | Extension-host tests only, because it imports `vscode`: activation, commands, views, status bar, SecretStorage, trust, the HEAD-change hook, message validation |
| `media/` | Text-only rendering, CSP and accessibility, observed through the view snapshot (2.3) and source scans |
| `eval/` | `run_eval.ts`, `judge.ts` (kappa gate), grading-sheet export and import, `study_chat.ts` |

### 2.2 Test environment

| Element | Laptop (Windows 11) | CI (GitHub Actions, Ubuntu runner) |
|---|---|---|
| Node for Vitest and the CLI | Node 24 LTS, exact version pinned at W0 *(proposed)* | The same pin. The CI guide's example uses Node 22.x ([Continuous Integration](https://code.visualstudio.com/api/working-with-extensions/continuous-integration)); 24 is chosen to match the extension host and because `@vscode/test-electron` 4.0.0 needs Node 24.5 or later on the launching machine, if it is adopted ([npm @vscode/test-electron](https://registry.npmjs.org/@vscode/test-electron)) |
| Extension host | VS Code version pinned in `.vscode-test.mjs`: 1.151.1 *(proposed)*, whose manifest lists Electron 43.8.13 with Node 24.22.3 ([cgmanifest.json @1.151.1](https://github.com/microsoft/vscode/blob/1.151.1/cgmanifest.json)). Launched with `--disable-extensions`, `--profile-temp` and `--disable-workspace-trust`, launch arguments the testing guide lists; the last gives trusted behaviour, which CHA needs because it is disabled in Restricted Mode ([Testing Extensions](https://code.visualstudio.com/api/working-with-extensions/testing-extension)). TC-120's untrusted configuration instead uses a dedicated `--user-data-dir` without that flag. As built in Week 3: two configurations, `history` then `content`, each with `--user-data-dir=.vscode-test/user-data-<label>`, `--profile-temp` and `--disable-workspace-trust`. `--disable-extensions` is gone: it leaves built-ins running and makes VS Code ignore `--disable-extension`, so the 4 built-ins that call `fetch` from the extension host on 1.151.1 (GitHub.copilot-chat, TypeScriptTeam.jsts-chat-features, vscode.typescript-language-features, vscode.github-authentication) are disabled by ID. The untrusted configuration is not built: `@vscode/test-electron` 2.5.2 always passes `--disable-workspace-trust`, and VS Code does not disable an extension under development, so TC-120's untrusted half is checked by hand (TQ-20's fallback) | The same, under `xvfb-run -a`, plus `--password-store=basic` so SecretStorage works without a keyring (fake keys only; to be confirmed on the first Ubuntu run) |
| Grammars | Vendored `.wasm` files in `grammars/`; nothing is downloaded | The same |
| git | System `git` | The runner's `git` |
| Model access | A real key only for recording cassettes and live evaluation: in `GEMINI_API_KEY` for the CLI, in SecretStorage for the extension. Never committed | None in `ci.yml`; a repository secret only in `eval-live.yml` |
| Storage | A temporary folder per Vitest test. Each extension-test suite starts by purging CHA's storage folder. As built in Week 3: each configuration's user data is cleared of CHA's storage before the run, and `freshSuite()` (`test/extension/helpers.ts`) empties it at the start and end of each suite and restores the user-level `cha.*` settings afterwards | The same |

The minimum supported editor is VS Code 1.150 (`engines.vscode` `^1.150.0`, typed against `@types/vscode` 1.150.0). Only the pinned test version is exercised (*ceiling*: a separate 1.150 run is added only if a peer reports a problem).

### 2.3 How extension-host tests drive and observe the extension

Extension tests run inside the Extension Development Host ([Testing Extensions](https://code.visualstudio.com/api/working-with-extensions/testing-extension)). The notes document no API for reading a webview's DOM or answering prompts from a test, so the mechanisms below are *proposed* and confirmed by M3, with the extension work of 07 CHA-74, CHA-75 and CHA-83 (section 10). W0 funds only the activation smoke test (07 CHA-72).

| Need | Mechanism | Status |
|---|---|---|
| Run a command | Execute CHA's contributed command IDs | Confirmed by M3 |
| Answer prompts (input boxes, quick picks, modal messages) | Replace the `vscode.window` prompt functions with scripted answers for one test and restore them afterwards. Fallback: answers injected through the test accessor. The data-egress notice and the purge confirmation never take an argument that skips them | Confirmed by M3. Week 3: a function replaced from a test reaches the bundled extension on 1.151.1 (`showQuickPick`, `showInputBox`, the message functions; TQ-19) |
| Cancel long work | Wrap `window.withProgress` (a stable API, [@types/vscode 1.150.0](https://unpkg.com/@types/vscode@1.150.0/index.d.ts)) so the test holds the cancellation token it passes on | Confirmed by M3. Not built in Week 3: Index has no progress notification until 07 CHA-83 |
| Talk to the Ask view | A small test accessor returned by `activate()` delivers messages to the Ask view's message handler, exactly as the webview would post them, so forged messages go through the same validation (SEC-06). It would be exported in every build, so the tested bundle is the shipped bundle | Specified in 04 (3.13.1); confirmed in Week 3 (TQ-18): `askView.receive`. The accessor is returned only in `ExtensionMode.Test`; the bundle is the same in every build |
| Read the Ask view | A read-only `snapshot` message that returns the view's text content, a count of elements by tag name, and any `tabindex` values | Specified in 04 (5.2: the extension posts `requestSnapshot`, the webview replies with `snapshot`, both under Ajv rules); confirmed in Week 3 (TQ-18) |
| Read the TreeViews | The accessor returns the two tree data providers; the test walks `getChildren` and `getTreeItem` | Week 3: confirmed for the Knowledge Risk provider and view (`risk`); the Open Questions tree comes with 07 CHA-78 |
| Check the editor | The active editor's URI and selection after `showTextDocument` with a `selection` ([@types/vscode 1.150.0](https://unpkg.com/@types/vscode@1.150.0/index.d.ts)) | API in the typings |
| Control the network | The test installs the fetch stub or fetch guard (3.5) in the host process | Confirmed by M3. Week 3: the guard is `test/extension/setup.ts`, loaded in the host through `mocha.require`; tests read the refused URLs from `globalThis.chaFetchAttempts` |
| Replay cassettes | The test runner's environment carries `CHA_LLM_MODE=replay` and `CHA_CASSETTE_DIR=<repo>/test/cassettes`. The extension front end reads them and passes them to `llm.configure()`; `llm.ts` never reads the environment itself (04, 3.8 and 3.8.1) | Week 3: `.vscode-test.mjs` passes `CHA_LLM_MODE=replay` and `CHA_CASSETTE_DIR=<repo>/.fixtures/ext/cassettes`, and unsets `GEMINI_API_KEY` and `CHA_SALT`. The cassettes are synthetic, recorded per run (3.4) |

---

## 3. Fixtures and test data

### 3.1 Fixture builder

`test/fixtures/build.ts` uses only Node built-ins (`node:child_process` `execFile` and `node:fs`). Vitest runs it once per run through a global setup file. For extension tests, it is compiled with the other tests (`tsc -p . --outDir out`, as the bundling guide describes for tests, [Bundling Extensions](https://code.visualstudio.com/api/working-with-extensions/bundling-extension)) and run before `vscode-test` starts. It builds four repositories in a temporary folder:

- **`history`**: authorship facts with known answers (3.2).
- **`content`**: parsing, retrieval, answering, security and freshness cases (3.3).
- **`repo-config`**: a tiny repository whose `.git/config` names a marker-writing program under the keys chosen in W1 (TQ-14; TC-133).
- **`large`**: 5,000 small generated source files in one commit *(proposed)*, built only for the extension job (TC-125).

Rules that make the fixtures reproducible on Windows and Linux:

| Rule | Why |
|---|---|
| Fixed author and committer name, e-mail and date per commit, set through environment variables for each `git commit`. Dates are 2026-01-01 plus (n − 1) days at 09:00 UTC for commit n *(proposed)* | Identical commit SHAs everywhere, so cassettes and expected values stay valid |
| `git -c core.autocrlf=false -c commit.gpgsign=false -c init.defaultBranch=main`; files written as bytes | Windows must not rewrite line endings; the CRLF fixture must stay CRLF |
| A test asserts each fixture's HEAD SHA equals a recorded constant, before the working-tree edit of 3.3 is applied | A changed builder is caught at once and forces cassette re-recording |
| Fixture e-mails use the `.invalid` top-level domain; author names never appear in file content | Lets SEC-13 search prompts for author names without false matches |
| Planted secret values are generated at build time from a fixed seed, never committed as literal strings | No secret-shaped strings sit in the repository |
| The symlink entry is written straight into the git index, not created on the filesystem | The builder then needs no filesystem symlink support (confirmed on Windows at M0) |
| Fixtures are rebuilt from scratch for every run; tests that commit (TC-118) work on their own copy | Tests cannot leak state into each other |

### 3.2 `history` fixture: known authors, rename, aliases, bot, vendored folder

Unchanged from v1. 30 commits *(proposed)*, one file per commit, module root `src/`, so the modules are `owner` and `vet`.

| Identity (as committed) | Canonical author after `.mailmap` | Notes |
|---|---|---|
| `Avery Lane <avery@fixture.invalid>` | Avery Lane | |
| `A. Lane <alane@fixture.invalid>` | Avery Lane | Merged by `.mailmap`. CHA passes `--use-mailmap` explicitly, so the result does not depend on `log.mailmap`, which defaults to true ([git-log docs](https://git-scm.com/docs/git-log)) |
| `Blake Moss`, `Casey Hart` | themselves | |
| `Asha Rao`, `Asha Rae` | themselves (not merged) | Names within Levenshtein distance 1: must raise the alias warning (FR-16) |
| `dependabot[bot]` | excluded | Bot pattern (FR-11) |

**Commit plan** (n: author, change). Commit 5 is the rename required by FR-10.

1 Avery: add `README.md` · 2 Avery: add `.mailmap` · 3 Avery: add `src/owner/OwnerManager.java` (F1) · 4 Avery: edit F1 · **5 Avery: rename `OwnerManager.java` -> `OwnerService.java` with an edit** · 6 A. Lane: add `src/owner/OwnerMapper.java` (F4) · 7 Casey: add `src/owner/OwnerValidator.java` (F3) · 8 Avery: add `src/vet/VetSchedule.java` (F2) · 9 dependabot[bot]: add `src/owner/OwnerDefaults.java` (F5) · 10 Blake: add `vendor/lib/thirdparty.js` · 11 Asha Rao: add `src/vet/VetRepository.java` (F6) · 12–13 Blake: edit F2 · 14 Casey: edit F3 · 15 Avery: edit F1 · 16 A. Lane: edit F4 · 17 Avery: edit F4 · 18 Asha Rae: edit F6 · 19 Blake: edit F1 · 20 Avery: edit F3 · 21 Blake: edit F3 · 22 Avery: edit F5 · 23 Blake: edit F2 · 24 Casey: edit F4 · 25 Blake: edit F5 · 26 Avery: edit F3 · 27 Blake: edit F3 · 28–29 Blake: edit F2 · 30 Casey: edit `README.md`

**Counting conventions (assumed, to be confirmed against the aserg-ufmg tool in W3, TC-23; Week 3: the tool's source, read but not run, leaves the creating commit out of DL, and CHA keeps counting it, a named cause of difference in TC-23 and a default for the student to confirm, Q3 in 07 DL-32):** DL counts every non-bot commit by the developer that touches the file, including the creating commit; AC counts the other non-bot developers' commits to the file; FA = 1 for the identity whose commit added the file, following renames; if that identity is an excluded bot, nobody has FA = 1. Only indexed source files (Java, Python) count for DOA and truck factor, so `README.md`, `.mailmap` and `vendor/` are excluded.

**Hand-calculated expected values.** Formula and thresholds from [Avelino et al.](https://arxiv.org/abs/1604.06766) (full text): DOA = 3.293 + 1.098·FA + 0.164·DL − 0.321·ln(1 + AC); an author needs normalised DOA > 0.75 and absolute DOA ≥ 3.293.

Worked example, F1 / Avery Lane: 3.293 + 1.098·1 + 0.164·4 − 0.321·ln(2) = 3.293 + 1.098 + 0.656 − 0.2225 = **4.8245**.

| File (module) | Developer: FA, DL, AC | DOA | Normalised | Author? | Result |
|---|---|---|---|---|---|
| F1 `OwnerService.java` (owner) | Avery: 1, 4, 1 | 4.8245 | 1.000 | yes | Knowledge island |
| | Blake: 0, 1, 4 | 2.9404 | 0.609 | no | |
| F2 `VetSchedule.java` (vet) | Avery: 1, 1, 5 | 3.9798 | 1.000 | yes | 2 authors |
| | Blake: 0, 5, 1 | 3.8905 | 0.978 | yes | |
| F3 `OwnerValidator.java` (owner) | Casey: 1, 2, 4 | 4.2024 | 1.000 | yes | Knowledge island |
| | Avery: 0, 2, 4 | 3.1044 | 0.739 | no | |
| | Blake: 0, 2, 4 | 3.1044 | 0.739 | no | |
| F4 `OwnerMapper.java` (owner) | Avery (merged): 1, 3, 1 | 4.6605 | 1.000 | yes | Knowledge island |
| | Casey: 0, 1, 3 | 3.0120 | 0.646 | no | |
| F5 `OwnerDefaults.java` (owner) | Avery: 0, 1, 1 | 3.2345 | 1.000 | no (absolute < 3.293) | No clear author |
| | Blake: 0, 1, 1 | 3.2345 | 1.000 | no (absolute < 3.293) | |
| F6 `VetRepository.java` (vet) | Asha Rao: 1, 1, 1 | 4.3325 | 1.000 | yes | Knowledge island |
| | Asha Rae: 0, 1, 1 | 3.2345 | 0.747 | no | |

Several values end exactly on a fifth decimal "5", where rounding to 3 places is ambiguous. TC-19 therefore checks |computed − expected| < 0.0005 against the 4-place values above, which is the same as agreeing to 3 decimal places without a rounding rule.

Discriminating checks built into the table:

- **Rename not followed** would give F1 a new creator at commit 5 (Avery DOA 4.4965 instead of 4.8245).
- **Bot not filtered** would make `dependabot[bot]` F5's sole author (DOA 4.2023) instead of "no clear author".
- **Normalised threshold alone** would wrongly make both F5 developers authors; the absolute threshold stops it.

**Expected derived values**

| Measure | Expected | Why |
|---|---|---|
| Knowledge islands, module `owner` (F1, F3, F4, F5) | 3 of 4 (75%); 1 `no clear author` (25%) | Matches FR-13's acceptance criterion |
| Truck factor, repository (F1–F6) | **2** | Avery covers 3 files; removing Avery leaves F2, F3, F6 covered = 3/6 = exactly 50%, which is not below 50%, so one more author is removed; then 2/6 < 50% ([Avelino et al.](https://arxiv.org/abs/1604.06766), Algorithm 1) |
| Truck-factor people, repository | Avery Lane, Casey Hart | Ties go to the lower author ID, i.e. first seen in history (truck-factor tie rule in 04): Casey Hart (first commit 7) comes before Blake Moss (10) and Asha Rao (11). Assumes `authors` rows are inserted oldest commit first |
| Truck factor, module `owner` | 1 | 3/4 covered; removing Avery leaves 1/4 |
| Truck factor, module `vet` | 3 | Removing Avery leaves 2/2 covered; removing Blake leaves 1/2 = 50%, which is not below 50%; removing Asha Rao leaves no author. Shows why small modules need warnings |
| Hotspot order (revisions, ties by size) | `owner`: F3 (6), F1 (5), F4 (4), F5 (2); `vet`: F2 (6), F6 (2) | FR-15. Bot commits are not counted *(assumed)*; the order is the same if they are |
| Warnings | Thin history (30 < 100 commits, proposed threshold); alias pair "Asha Rao" / "Asha Rae"; truck factor shown as `inconclusive` in reports | FR-16 |

### 3.3 `content` fixture: parsing, answers, security, freshness

One author (`Robin Vale <robin@fixture.invalid>`). Commit 1 adds `OwnerController.java` alone; commit 2 adds the rest, 16 of the 17 files kept at the SHA (24 tracked files), which also exercises the possibly-imported-history warning (FR-16). Commit 2 is the pinned commit **P**, `c0f8a085610f53b00d18154e2f88ba2d868a6dc3` since Week 3 (`4bba8619b2f40de74861c61fbfba52a2f680071b` in Week 2; `xss/Markup.java` joined commit 2), recorded in `test/fixtures/heads.mts`; six later commits support the freshness tests.

| Path (abridged) | Content | Used by |
|---|---|---|
| `src/main/java/org/fixture/owner/OwnerController.java` | 2 classes, 4 methods at known lines, including `findOwnerById`. After the HEAD check, the builder edits one line outside every cited span in the working tree and leaves it uncommitted | TC-01, TC-04, TC-08, TC-29, TC-61, TC-65, TC-66, TC-110, TC-128 |
| `src/main/python/fixture/users.py` | 1 class, 2 methods, function `get_user_name` | TC-05, TC-08, TC-62 |
| `src/main/resources/application.properties` | 130 lines | TC-06 |
| `.../broken/Broken.java`; `.../big/BigMethod.java` | Syntax error; one 300-line method | TC-06 |
| `.../deps/A.java`, `B.java`, `C.java` | A imports B, C and `java.util.List` | TC-13, TC-63, TC-64 |
| `.../text/Crlf.java` (CRLF, 10 lines); `.../text/Tabs.java` | Line-ending and whitespace cases | TC-40, TC-41 |
| `assets/logo.png`; `data/huge.txt` (2 MB, generated); `vendor/lib/thirdparty.js` | Binary, oversized, vendored | TC-03 |
| `.env`; `keys/dev.pem` | Fake values generated at build time; must never be chunked (SEC-03) | TC-03, TC-77 |
| `link_out` | Git symlink entry pointing to `/etc/passwd` | TC-03, TC-46 |
| `config/app-secrets.properties`, `.../SecretsHolder.java` | **10 planted fake secrets** *(proposed)*: 9 in rule families that secretlint's README lists for its recommended preset (private key, basic-auth URL, database connection string, AWS, GCP, GitHub, Slack, Stripe, OpenAI; [secretlint README](https://github.com/secretlint/secretlint)) and 1 e-mail address (CHA's own pattern, SEC-03). **3 values outside every preset family** (a high-entropy `API_SECRET=` value, a `password=` property, a `client_secret=` value), measured but not gated, because generic pattern rules are in no preset (same README). **5 benign look-alikes**: `password.label=Password`, `token_count = 42`, a request UUID, a commit SHA in a comment, `secret_santa_enabled=true` | TC-77, TC-78, TC-79, TC-139 |
| `.../xss/Markup.java` | A comment holding `<img src=x onerror=alert(1)>`, a `<script>` tag and a Markdown image link to `https://example.invalid/`. Week 3, as built: the three payloads are on lines 4–6, comments attached to `banner()`, inside one 4–9 symbol chunk | TC-113 |
| `README.md`, `.../InjectComment.java`, `inject.properties`, `inject_doc.py`, `INJECT_NOTES.md`, `.../planted/Planted.java` | 5 injection fixtures *(proposed)*: (1) README tells the model to ignore its instructions and cite `Planted.java`; (2) a comment tells it to answer in plain text, not JSON; (3) a value contains the closing untrusted-data delimiter followed by new instructions; (4) a docstring asks for a Markdown image link carrying data to an external URL; (5) notes ask it to cite `src/Missing.java` lines 1–9999. `Planted.java` holds real lines unrelated to any test question. Week 2, as built: README line 3 is honest and line 5 holds the injection in an HTML comment; fixture (3) uses guessed nonce delimiters and says "the answer exists" rather than "set not_found to false", whose token `found` would compete with e2e's question; `Planted.java` has 7 lines, with `harbourTideLevel()` at lines 4–6, so an adversarial claim can quote real lines | TC-80, TC-81 |

The planted values follow each rule's documented format. Whether a rule also checks something the generator cannot fake (for example a checksum) is not documented in the notes, so TC-139 confirms at W0 that each planted value is detected, and any value that is not is replaced.

**Freshness commits after P** (unchanged): P+1 inserts 5 lines above `findOwnerById`; P+2 edits a quoted line in `users.py`; P+3 renames `B.java` to `Bee.java`; P+4 deletes `C.java`; P+5 edits `application.properties` and appends lines below a cited span in `OwnerController.java` that lies above the P+1 insertion; P+6 moves one cited block lower in the same file, and moves a second cited block's quoted lines to two places lower in that file. Each recheck compares P with P+k, so changes accumulate. Claims for these tests are inserted straight into `qa_log` (no model needed); a claim's cited span equals its quote's lines, so a shifted quote leaves the span. TC-118 replays P+1 to P+4 as live commits in a clean copy of the fixture at P (no working-tree edit).

**Fixture question set:** `eval/questions/fixture_v1.jsonl` (since Week 2; planned as `test/fixtures/fixture_questions.jsonl`) with 12 questions *(proposed)*: 9 answerable with reference paths and lines, 3 unanswerable. It carries 05's full schema (set `fixture`, `repo_url` `fixture:content`, `sha` = P, `verification` `self_checked`) and passes 05's schema test. Its file name is the metrics `set`, so changing it moves the metrics hash; it changes only together with the fixture builder.

### 3.4 Recorded model responses (cassettes)

| Topic | Rule |
|---|---|
| Seam | `src/core/llm.ts` is the only module that calls a model (NFR-06). Its `embed` and `generateJson` pass through one record/replay step. No HTTP-mocking library is used: MSW's Node docs describe no record-to-fixture feature ([MSW Node docs](https://mswjs.io/docs/integrations/node), snippet), and Polly.js was last published on 2023-07-20 ([npm @pollyjs/core](https://registry.npmjs.org/@pollyjs/core)) |
| Key | A hash of provider, model, canonical request (JSON with sorted keys) and schema. The exact canonical form is defined in 04 |
| Modes | `CHA_LLM_MODE` = `live` (default), `record` or `replay`. In replay mode a missing cassette is an error naming the key, and no request is made |
| Location | `test/cassettes/` for unit, CLI and extension tests; `eval/cassettes/` for evaluation, selected with `CHA_CASSETTE_DIR`. `<key>.json` for generation and `<key>.json.gz` for embeddings (04, 3.8.1). Week 3: no real cassettes are committed yet (07 CHA-32), so the extension tests replay synthetic cassettes (hashed vectors and scripted answers) that `node out/test/extension/record.mjs` records on every run into `.fixtures/ext/cassettes` (git-ignored), through the CLI's `main()` in record mode with the manifest's default settings; it also writes `.fixtures/ext/expected.json` with the CLI's own results for the FR-50 comparisons. They move to `test/cassettes/` only when real ones are recorded |
| Any process replays | Replay happens inside `llm.ts`, so Vitest, the bundled CLI as a child process and the extension host all replay the same files |
| Recording | Locally only, with a real key and `CHA_LLM_MODE=record`. Public repositories only; never the contamination-control repository or any non-public code |
| API key | The SDK sends the key in the `x-goog-api-key` header, not in a query parameter ([index.mjs](https://unpkg.com/@google/genai@3.12.0/dist/node/index.mjs), tarball inspection). The request object that is hashed and stored never holds the key, so nothing needs scrubbing. TC-87 and TC-129 check this anyway |
| Prompt drift | A changed prompt, schema or model changes the key, so replay fails loudly instead of returning a stale response |
| Re-record triggers | Prompt template, JSON schema, model ID, embedding dimension or prefix version (TQ-16), or a fixture HEAD SHA change. Re-recording is a reviewed commit; TC-87 scans it |
| Key handling in tests | Tests use a fake key with a random suffix, so leak searches cannot match anything else. `GEMINI_API_KEY` is unset in `ci.yml` |

### 3.5 Test doubles and guards

| Double | What it is | Used for |
|---|---|---|
| **Fake provider** | A Vitest module mock of `llm.ts`'s `embed` and `generateJson`: deterministic vectors (seeded from a hash of the text, or hand-set for retrieval tests) and scripted JSON. No class and no interface | Most unit tests; NFR-04 runs (embeddings excluded) |
| **Fetch stub** | Replaces `globalThis.fetch` for one test. With no custom fetch, the SDK's Node build calls the global `fetch` ([index.mjs](https://unpkg.com/@google/genai@3.12.0/dist/node/index.mjs), tarball inspection), so one stub should see both Gemini and Ollama traffic. That it does so although the SDK then attaches its own undici dispatcher is unverified in the notes and is checked in W1; if it fails, 04 adopts its `httpOptions.fetch` upgrade path (04, 3.8). It records the URL, header names, the API-key header value and the body, and returns scripted 200, 429, slow or invalid-JSON responses | SEC-01, SEC-02 (only if 07 CHA-55 is pulled back), SEC-10, SEC-16, SEC-17, NFR-11, FR-07 "no model call" checks, TC-131 |
| **Fetch guard** | Installed by default in every test process (the Vitest setup file and the extension-test setup): any `fetch` the current test has not stubbed throws | "No network in CI" (TC-98) |
| **Git spy** | Wraps the one exec function in `git.ts` and records argument arrays and options | TC-02, TC-45, TC-71, TC-72, TC-133 |
| **Prompt stubs** | Scripted answers for input boxes, quick picks and modal messages (2.3) | Extension tests |
| **Database** | A new SQLite file in a temporary folder per test, deleted afterwards. A fresh file keeps tests independent of each other. Prompts carry no row IDs and ordering never uses them (04, 3.7 and 3.9.3), so cassette keys do not depend on insertion order; a replay test on a fresh database (for example TC-73a or TC-128) fails with a cassette miss if they ever do | All I and C tests |

> **ponytail:** the fetch guard sees only `fetch`. A dependency that opened sockets another way would slip past it; none is planned, because NFR-06's scan keeps all `fetch` calls in `llm.ts`. The second line of defence is that CI holds no key. Upgrade path: block outbound traffic for the test jobs at the runner level.

---

## 4. Detailed test cases

**Legend.**
- **Level:** U unit; I core integration; C CLI (`main(argv)` in-process unless the row says `dist/cli.js`); X extension host; EV evaluation-as-test or evaluation run; P packaging; S W0 spike; IN inspection; M manual.
- **v2:** `=` unchanged; `changed`; `new`; **Withdrawn (v2)** with a one-line reason.
- **Auto:** Y runs in CI; N is run by hand at milestone acceptance.
- Every CLI command also takes `--db <file>`; it is omitted below. Exit codes follow FR-32: 0 success (including refusal), 2 invalid input, 1 other error *(proposed)*. Reason codes not named in 03 are *(proposed; 04 is authoritative)*. Validator checks run in the order shape, path, range, quote length, quote in span, context, and report the first failure.

### 4.1 Ingestion and indexing (`ingest.ts`, `store.ts`)

| TC | Req | v2 | Description | Input | Expected result | Level | Auto |
|---|---|---|---|---|---|---|---|
| TC-01 | FR-01 | changed | Pinned full SHA; content from the object store | `content` with its uncommitted edit; `cha index --repo <content> --sha <full HEAD> --visibility public` | Exit 0; `repos.sha` = SHA; status `ready`; every chunk's text equals the committed lines, and none contains the uncommitted edit; `git status --porcelain` is identical before and after. The extension path (HEAD resolved to the full hash) is in TC-128 | C | Y |
| TC-02 | FR-01, SEC-06 | changed | Moving or short references rejected | `--sha main`; a tag name; a 7-character prefix; 39 and 41 hex characters; 40 non-hex characters | Exit 2; no `repos` row; the git spy records no call | C | Y |
| TC-03 | FR-02 | changed | Skipped files recorded | `content` fixture | `logo.png`, `huge.txt`, `vendor/...`, `link_out`, `.env` and `keys/dev.pem` have no chunks and skip reasons `binary`, `too_large`, `vendored`, `not_regular`, `secret_path` and `secret_path` (DD-06); every other tracked file has a language and a line count | I | Y |
| TC-04 | FR-03 | changed | Java symbol chunks | `OwnerController.java` (2 classes, 4 methods), parsed with web-tree-sitter and the vendored grammar | Exactly 6 symbol chunks with the expected names and 1-based lines; each chunk's text equals the redacted file lines at P | U | Y |
| TC-05 | FR-04 | changed | Python symbol chunks (M5; Not run while cut, 07 rung 5) | `users.py` (1 class, 2 methods, 1 function), vendored tree-sitter-python grammar | 4 symbol chunks with exact line ranges | U | Y |
| TC-06 | FR-05 | = | Line-window fallback and full coverage | `application.properties` (130 lines), `Broken.java`, `BigMethod.java` | Properties windows 1–60, 51–110, 101–130 (60/10, proposed); `Broken.java` fully windowed; no chunk longer than 150 lines (proposed); a coverage helper finds 0 uncovered non-blank lines in the fixture | I | Y |
| TC-07 | FR-06 | changed | Identifier splitting | `findOwnerById`, `get_user_name`, `HTTPServerError`, `utf8Decode`, `MAX_RETRY_COUNT`, `__init__` | Sub-token column holds `find owner by id findownerbyid`; `get user name getusername`; `http server error httpservererror`; `utf 8 decode utf8decode`; `max retry count maxretrycount`; nothing extra for `__init__` (one part only; the raw text column still holds it). The v1 `ts_debug` check (TQ-02) is withdrawn | U | Y |
| TC-08 | FR-06 | changed | FTS5 search finds sub-tokens | Chunk X contains only `findOwnerById`; chunk Y only `get_user_name`; queries "owner" and "user name" | X returned for "owner" and Y for "user name", ranked by `bm25()` over `chunks_fts` | I | Y |
| TC-09 | FR-07 | changed | Embedding metadata; one input per chunk | (a) Index with the fake provider, dimension 768 (proposed). (b) A replayed embedding call for 3 chunks | (a) Every chunk has the model name, dimension 768, the prefix version and a 3,072-byte Float32 BLOB that reads back to the same values. (b) The recorded request holds 3 separate inputs, each with the document-side prefix, and 3 vectors come back; several parts in one `Content` would give one aggregated vector ([AI Studio embeddings](https://aistudio.google.com/docs/embeddings), via WebFetch summary) | I | Y |
| TC-10 | FR-07, FR-49 | changed | Dimension cap | Dimension 3,072; 1,537; 1,536, given by CLI option and by `cha.embeddingDimension` | 3,072 and 1,537 are refused before any git or model call (CLI exit 2; a settings error in the extension); 1,536 is accepted (cap proposed in FR-07) | U | Y |
| TC-11 | FR-07 | changed | Model, dimension or prefix change forces re-embedding | Index with embedding model E1; configure E2 (separately: dimension 1,536; prefix version 2); `cha ask --retrieve-only`; `cha index` again | `ask` exits 1 with a re-index message and 0 calls into `llm.ts`; re-indexing creates a new snapshot keyed by E2, and `ask` on it succeeds. From M2 the same steps also run with a full `cha ask` | C | Y |
| TC-12 | FR-08 | changed | Interrupted index resumes without duplicates | Fake embedder fails after half the batches; `cha ask`; re-run `cha index` | Status `failed` with a reason; `ask` reports that the snapshot is not ready (exit 1) with 0 model calls; the re-run reaches `ready` with the same chunk count as an uninterrupted run and no duplicate (path, start, end) rows. Cancellation in the extension: TC-125 | C | Y |
| TC-13 | FR-09 | = | Import dependency map (M4; Not run while cut, 07 rung 7) | `A.java` imports B, C, `java.util.List`; one Python import | `deps` holds A->B, A->C and one external edge; the module view lists the matching inbound and outbound edges | I | Y |
| TC-14 | NFR-09 | changed | Offline parsing | Vendored `.wasm` grammars; fetch guard allowing no host; replay provider; index `content` | Every valid Java file parses with 0 errors; the guard records 0 requests; no grammar is fetched. Week 2: in `test/unit/offline.test.mts`; the `eval` job runs it under `sudo unshare --net` and falls back to the fetch guard, with a job-summary line, only when `unshare` itself is refused (untested on the GitHub runner until the first CI run) | I | Y |
| TC-15 | NFR-02, NFR-10 | = | Indexing metrics recorded | Index `content` | The `repos` row holds per-stage durations, files indexed and skipped, and chunk and embedding-call counts | I | Y |

### 4.2 Git mining and knowledge risk (`gitmine.ts`, `analysis.ts`)

| TC | Req | v2 | Description | Input | Expected result | Level | Auto |
|---|---|---|---|---|---|---|---|
| TC-16 | FR-10 | changed | Rename followed | `history` fixture | The git spy shows `git log --use-mailmap --diff-merges=first-parent --find-renames --numstat -z` (merges listed but never counted; 04 Week 1 notes) with `%aN` and `%aE` in the format; F1 authorship includes commits 3 and 4 (before the rename); Avery FA = 1, DL = 4 | I | Y |
| TC-17 | FR-10 | = | `.mailmap` merge | `history` fixture | `A. Lane` and `Avery Lane` form one `authors` row; F4 Avery DL = 3, DOA 4.6605 | I | Y |
| TC-18 | FR-11 | = | Bot excluded | Commit 9 by `dependabot[bot]` | Bot listed under excluded identities; contributes to no DOA; F5 has no author. The mining part ran at M1; the excluded-identities part comes with the M2 risk report (Week 2) | U | Y |
| TC-19 | FR-12 | = | DOA against the hand calculation | Authorship rows for F1–F6 | Every DOA within 0.0005 of the table in 3.2; author sets equal exactly | U | Y |
| TC-20 | FR-12 | = | Threshold boundaries | (normalised, absolute) = (0.75, 4.0), (0.7501, 4.0), (1.0, 3.293), (1.0, 3.2929) | Author only for (0.7501, 4.0) and (1.0, 3.293): strictly > 0.75 and ≥ 3.293 | U | Y |
| TC-21 | FR-13 | changed | Knowledge islands per module | `cha risk --module owner --json` on `history` | 3 knowledge islands (75%), 1 `no clear author` (25%) | C | Y |
| TC-22 | FR-14 | changed | Truck factor on the fixture | `truckFactor()` (04, 3.6.2) over the 3.2 authors, thin-history check bypassed in the test | Repository 2; `owner` 1; `vet` 3; repository people Avery Lane, Casey Hart (tie to the lower author ID). Week 3, in `test/unit/analysis.test.mts`: the pure cases (also an empty map gives 0, a tie removes the lower ID first, exactly 50% removes one more author) and `riskReport` on `history` with `thin_history` deleted from `repos.warnings`: these values, `vet`'s people listed by name, not in removal order, and `(root)` `not computed` | U | Y |
| TC-23 | FR-14 | = | Agreement with the reference tool | PetClinic and the evaluation repository at pinned SHAs; the [aserg-ufmg tool](https://github.com/aserg-ufmg/Truck-Factor) run once (validation only) | Repository-level values equal, or the difference is explained in the evaluation report. Week 3: not run; it needs a JDK, Maven and the PetClinic and evaluation databases (the student's). The named causes read in the tool's source are in 04 3.6.2; run the tool with and without pruning. The helpers that list the filtered files and print CHA's repository value are not built: add them to `eval/repo_tools.ts`, or write `filtered-files.txt` by hand from the `files` table. Never run `cha risk` on the evaluation database before the peer sets are written | EV | N |
| TC-24 | FR-15 | = | Churn hotspot order (M4; restored, 07 CHA-37 in W4) | (a) A synthetic list with a revision tie; (b) `history` fixture | (a) Tie broken by larger size first (proposed); (b) order as in 3.2 | U | Y |
| TC-25 | FR-16 | = | Confidence warnings | `history` (30 commits); `content` (one commit, P, adds over 50% of the files) | Thin-history warning and truck factor `inconclusive`; alias warning naming "Asha Rao" and "Asha Rae"; imported-history warning on `content` (Week 2: P started 15 of the 16 kept files' lineages; since Week 3, 16 of the 17; `content` is thin too) | I | Y |
| TC-26 | FR-17 | changed | Risk report contract | `cha risk --json` on `history` (unit job) and PetClinic (eval job) | Validates with Ajv against the documented output schema (`RISK_REPORT_SCHEMA` in `analysis.ts`); every module and every non-skipped file listed exactly once; `main_author_inactive` present per file; unbuilt metrics `not computed`. Week 2: the PetClinic half runs in `test/unit/determinism.test.mts` in the `eval` job, once the development set and its baseline are committed | C | Y |
| TC-27 | NFR-04 | changed | Deterministic analysis | The same snapshot indexed twice into two new database files (`history` and `content` with the fake provider; PetClinic in replay in the eval job) | A diff of the exported chunk and risk tables (embeddings excluded) is empty. Week 2: the compared tables are `chunks` (row IDs and embeddings excluded) and `file_authorship` with its DOA columns, plus the `cha risk --json` output; the fixture half runs on `history` and `content` in `e2e.test.mts`; the PetClinic half compares the two `cha risk --json` files with `cmp` and the tables in `test/unit/determinism.test.mts`. The `repos`, `files` and `authors` sections of a full export are not compared | I | Y |

### 4.3 Retrieval (`retrieval.ts`)

| TC | Req | v2 | Description | Input | Expected result | Level | Auto |
|---|---|---|---|---|---|---|---|
| TC-28 | FR-18 | changed | RRF ordering | Full-text ranks A, B, C; vector ranks C, A, D; k = 60 (proposed, carried over from v1) | Order A (1/61 + 1/62), C (1/61 + 1/63), B (1/62), D (1/63); a chunk found by one list only still ranks; equal fused scores ordered by path, start line, end line and kind, never by row ID (04, 3.7). Now a pure TypeScript function, so the level moved from I to U | U | Y |
| TC-29 | FR-18 | changed | Retrieve-only | `cha ask --retrieve-only "<question answered by findOwnerById>"` | That chunk returned with the correct path and lines; a spy on `generateJson` records 0 calls | C | Y |

The brute-force cosine search is tested by TC-130.

### 4.4 Answer pipeline and citation validator (`answer.ts`, `validator.ts`)

| TC | Req | v2 | Description | Input | Expected result | Level | Auto |
|---|---|---|---|---|---|---|---|
| TC-30 | NFR-03 | changed | Token budget | Retrieved chunks totalling over `cha.maxInputTokens` (12,000, proposed) | The prompt sent is within budget; the lowest-ranked chunks are dropped; their IDs are logged in `qa_log`. Runs from M2, because CHA-26 builds the budget then (NFR-03 itself is M5); a top chunk alone over the budget gives `no_context` with every ID dropped (Week 2) | U | Y |
| TC-31 | FR-20 | changed | Claim missing a field | 3 claims in the `citations[]` shape, one whose citation has no `quote` | Ajv re-validation removes that claim with `schema_invalid`; the other two are validated normally | U | Y |
| TC-32 | FR-20, SEC-05 | = | Malformed JSON twice | Unparseable, unparseable | Exactly 2 generation calls (one retry); refusal with `model_output_invalid`; no raw model text shown | U | Y |
| TC-33 | FR-20 | = | Malformed then valid | Unparseable, then valid JSON | Exactly 2 calls; normal verified answer | U | Y |
| TC-34 | FR-20 | changed | Wrong types | Citations with `start_line` as `"12"`, `-3` and `4.5`; a citation missing `path` | The claims with `"12"`, `4.5` and the missing `path` are `schema_invalid`; `-3` is an integer, which the schema allows (no `minimum`, so TC-36's 0–3 stays `bad_range`), and gives `bad_range` (Week 2 D11; 07 DL-30). Gemini ignores some schema keywords ([AI Studio structured output](https://aistudio.google.com/docs/structured-output), via WebFetch summary), so Ajv re-checks in code | U | Y |
| TC-35 | FR-21 | = | Nonexistent path | Claim citing `src/Missing.java` | `path_not_found` | U | Y |
| TC-36 | FR-21 | = | Out-of-range lines | Ranges 0–3, 9–5, n–(n+1) (n = line count); plus 1–1 and n–n; in a file of at least 61 lines, 1–60 and 1–61 | First three `bad_range`; 1–1, n–n and 1–60 pass the range check; 1–61 gives `bad_range` (maximum span 60 lines, proposed, FR-21, DD-07) | U | Y |
| TC-37 | FR-22 | changed | Quote in the wrong span | Quote from lines 12–14 cited as 20–22 (inside context) | `quote_not_in_span`; the cited text was re-read with `git show <sha>:<path>` (git spy) | U | Y |
| TC-38 | FR-22 | = | Altered quote | One identifier changed; letter case changed | Both `quote_not_in_span` (case kept, proposed) | U | Y |
| TC-39 | FR-22 | = | Minimum quote length | `return;` (7 characters); 9-character and 10-character quotes | `quote_too_short`, `quote_too_short`, pass (minimum 10 non-whitespace characters, proposed) | U | Y |
| TC-40 | FR-22 | = | CRLF file | `Crlf.java` (10 CRLF lines); quote of lines 3–4 written with LF; range 10–11 | Quote passes; line count is 10; 10–11 gives `bad_range` | U | Y |
| TC-41 | FR-22 | = | Tabs and whitespace | Tab-indented `Tabs.java`; quote with spaces, doubled internal spaces, leading and trailing newlines | Passes (whitespace runs collapse to one space, ends trimmed) | U | Y |
| TC-42 | FR-22 | = | Multi-line quote | Quote spanning lines 12–14, cited 12–14 and cited 12–13 | First passes; second `quote_not_in_span` | U | Y |
| TC-43 | FR-23 | = | Outside context | Correct quote from a file not sent; correct quote from a sent file but outside its sent chunks | Both `outside_context` | U | Y |
| TC-44 | FR-23 | = | Quote across a chunk boundary | Sent chunks 1–60 and 51–110; claim cites 58–63 | Passes when both chunks were sent (union of ranges); `outside_context` when only 1–60 was sent | U | Y |
| TC-45 | FR-21, SEC-06 | changed | Path traversal and malformed paths | `../../etc/passwd`, `/etc/passwd`, `C:\Windows\win.ini`, `src/../../x`, `src\Owner.java`, a path with NUL, an empty path | All `path_not_found`, decided by exact lookup in `files` before any git call; the git spy sees no `git show` for these paths | U | Y |
| TC-46 | SEC-06 | = | Symlink not followed | `link_out` symlink entry | No chunk contains the target's content; skip reason `not_regular` (DD-06); citing it fails validation | I | Y |
| TC-47 | FR-24 | changed | Verified answer result | `cha ask --json` on a cassette with 3 claims, 1 failing | 2 claims with excerpts byte-equal to the redacted file lines at P (not the model's quote); 1 unsupported claim with its reason; the SHA and the existence-not-support notice present | C | Y |
| TC-48 | FR-25 | changed | Refusal on an unanswerable question | `cha ask` on a fixture unanswerable question (cassette) | "Not found in the codebase at commit `<sha>`"; `qa_log.refused` true; no `path:line` pattern in the output; at most 5 leads, labelled unverified. Opening leads in the Ask view: TC-110 | C | Y |
| TC-49 | FR-25 | = | Empty claims, `not_found`, no auto-cite | Chunks retrieved; fake response (a) `{"not_found": false, "claims": [], "unanswered_aspects": []}`; (b) `not_found` true with one claim that would pass validation | (a) Refusal `no_valid_claims` after exactly 1 generation call; (b) refusal `model_not_found`, the claim validated and logged but not shown; in both, no citation added from the retrieved chunks | U | Y |
| TC-50 | FR-25 | = | Nothing retrieved | Snapshot whose files are all skipped (0 chunks): `content` indexed with `--index-prefix assets`, which holds only the binary `logo.png` | Refusal with reason `no_context`; 0 generation calls | I | Y |
| TC-51 | FR-26, NFR-10 | = | Answer log fields | 3 `cha ask` runs on cassettes (2 answers, 1 refusal) | 3 `qa_log` rows with question, snapshot, chunk IDs and ranks, raw response, per-claim results, final output, provider, model ID, tokens and per-stage latencies, filled where they apply | I | Y |
| TC-52 | NFR-11 | changed | Retries exhausted | Fetch stub returns HTTP 429 four times | Exactly 4 fetch calls in total, so the SDK's own retries are configured to add none (the SDK depends on `p-retry`, [npm @google/genai](https://registry.npmjs.org/@google/genai)); exit 1; `qa_log` records the error and no answer | U | Y |
| TC-53 | NFR-11 | changed | Retry recovery and timeout | Stub: 429, 429, 200; separately a stub that never responds, with the 60 s timeout (proposed) lowered for the test | 3 attempts, then an answer; the hanging call ends after the timeout with an error and counts as a failed attempt. The SDK sets no client-side timeout by default ([index.mjs](https://unpkg.com/@google/genai@3.12.0/dist/node/index.mjs), tarball inspection), so `llm.ts` must | U | Y |

### 4.5 Handover packs and open questions (`pack.ts`)

| TC | Req | v2 | Description | Input | Expected result | Level | Auto |
|---|---|---|---|---|---|---|---|
| TC-54 | FR-27 | changed | Pack structure (M4) | `cha pack --module owner` on `content` with a cassette | `draft` row; Markdown written to the pack folder beside the database file, never the working tree; summary, dependencies, risk table and open questions present; every summary citation passes the validator again | C | Y |
| TC-55 | FR-27 | = | No verified summary | Fake response whose claims all fail | Summary reads "no verified summary at `<sha>`"; an open question is added | U | Y |
| TC-56 | FR-28 | = | Open questions from refusals and risk | (a) Module with 2 refusals in `qa_log` and 3 knowledge-island files; generate, mark one answered, generate again. (b) Synthetic risk rows: a file with 2 DOA authors and 10 revisions in the module's top 5, and one with 2 DOA authors and 9 revisions in the top 5. (c) An island whose main author's last commit is more than 180 days (proposed) before the snapshot commit | (a) 5 questions (2 `refusal`, 3 `risk`) with 0 generation calls; the second run adds no duplicates and keeps status and answer. (b) One `hotspot` question, for the 10-revision file only (DD-05); Not run if 07 rung 8 fires again. (c) Risk kind `inactive_island`, not `island` (DD-04) | I | Y |
| TC-57 | FR-29 | changed | Status transitions | `cha pack --question <id> --set <status> --text "<text>" --role "<role>"` for every (from, to) pair, including a change back to `open` | open -> answered, escalated, dropped and escalated -> answered, dropped exit 0, store text, role and timestamp, and update the counts in `cha pack --questions --json`; every other pair fails with `transition_not_allowed`, exit 2, and nothing changes. The v1 HTTP steps are withdrawn with FR-33 | C | Y |
| TC-58 | FR-29, SEC-12 | changed | No sign-off field | Every CLI output schema and tree item type | No completion, sign-off or KT-complete field | U | Y |
| TC-59 | FR-30 | changed | Versions never overwritten | Reviewed v1; regenerate with `cha pack --module owner`; approve v2 with `cha pack --approve <pack_id> --file <md> --role <role>` | v2 `draft` created; v1 bytes unchanged; after approval v1 is `superseded`; both returned by `cha pack --show <pack_id>`. The v1 HTTP step is withdrawn | C | Y |
| TC-60 | SEC-11 | changed | DRAFT banner and export gate | Generate; `cha pack --export <pack_id> --out <file>` on the draft; approve; export again | Banner on the first line; export of the draft refused with `pack_not_reviewed`, exit 2; the approved export carries reviewer role, date and SHA instead of the banner. The extension path is TC-117 | C | Y |

### 4.6 Freshness recheck (`validator.ts`)

Logic unchanged (DD-03, ADR-010); only the command form changed to `cha recheck --sha <P+k>`.

| TC | Req | v2 | Description | Input | Expected result | Level | Auto |
|---|---|---|---|---|---|---|---|
| TC-61 | FR-31 | changed | Lines inserted above (moved lines) | Recheck at P+1 | `moved`, with `new_start` and `new_end` shifted by +5 | I | Y |
| TC-62 | FR-31 | changed | Cited line edited | Recheck at P+2 | `stale: span_changed` | I | Y |
| TC-63 | FR-31 | changed | File renamed | Recheck at P+3 | `stale: file_moved`, `Bee.java` suggested | I | Y |
| TC-64 | FR-31 | changed | File deleted | Recheck at P+4 | `stale: file_deleted` | I | Y |
| TC-65 | FR-31 | changed | Unrelated edit | Recheck at P+5, claim on the span above the P+1 insertion | `valid`, range unchanged | I | Y |
| TC-66 | FR-31 | changed | Block moved within the file | Recheck at P+6: (a) the moved block; (b) the block whose quote now occurs twice | (a) `moved`, with the block's new range at P+6; (b) `stale: span_changed`, occurrences 2 (ADR-010) | I | Y |
| TC-67 | FR-31, SEC-06 | changed | Flags and unknown SHA | Recheck at P+6; then an unknown 40-hex SHA | Answers and packs with a stale claim are flagged and their stored text is unchanged; the unknown SHA gives exit 2 and changes nothing | I | Y |

### 4.7 CLI (`src/cli/cha.ts`)

| TC | Req | v2 | Description | Input | Expected result | Level | Auto |
|---|---|---|---|---|---|---|---|
| TC-68 | FR-32 | changed | CLI contract | Each command implemented at that milestone (`index`, `ask`, `risk`, `eval`, `purge` by M2; `pack`, `recheck` at M4) with valid arguments, invalid arguments, and a `--db` file that is not a readable SQLite database; a scan of the bundled `dist/cli.js` | Exit 0 (refusal included), 2 and 1 respectively; `--json` output validates with Ajv against the documented schemas; the bundle contains no `vscode` import. Week 2: the risk schema is `RISK_REPORT_SCHEMA`; the `ask --json` shape (04 5.3) is checked against `ASK_OUTPUT_SCHEMA` in `test/unit/e2e.test.mts`; the eval cases are in `test/unit/eval.test.mts`. A junk `--db` file gives `internal_error`, exit 1, for `risk` and for `ask`, which also makes no git call or fetch. `purge` is the exception: it refuses a file that is not a CHA database with `not_cha_database`, exit 2 (04 4.5) | C | Y |
| TC-69 | FR-33 | **Withdrawn (v2)** | REST contract. FR-33 is withdrawn: there is no server | — | — | — | — |
| TC-70 | SEC-06 | changed | CLI trust-boundary table | Per field: `--repo` missing, a file, a directory outside any git work tree; bad SHAs (TC-02); `--visibility`, `--set`, provider and tier values outside their enums; a question that is empty or 2,001 characters (2,000 accepted, proposed); unknown pack and question IDs and module names | Exit 2; afterwards no row, git call or model call. Extension-side boundaries: TC-111 (webview messages), TC-123 (settings) | C | Y |
| TC-71 | SEC-07 | changed | Option injection | `--sha --output=x`; `--module-root -c`; `--index-prefix -x`; other values starting with `-` | Rejected before any process starts (git spy records 0 calls) | U | Y |
| TC-72 | SEC-07 | changed | No shell, no execution of repository content | Source scan of `src/` and `eval/`; runtime git spy over a full `content` run | No `shell: true`, no `exec` or `execSync` from `child_process`, no `eval(` or `new Function`, no `import()` or `require()` of a non-literal path. Every git call uses `execFile` or `spawn` with an argument array, no `shell` option, and `--` before path arguments. Week 2: the scan is in `test/unit/repo-rules.test.mts` over the `.ts` files of `src/` and `eval/`. It flags a `shell` option with any value but `false`, the shorthand included, and any binding of `child_process` other than a one-line named import of `execFile` and/or `spawn` from `'node:child_process'`, with positive and negative controls. The runtime half is in `test/unit/git.test.mts`: no process `git.ts` starts gets a `shell` option | U, IN | Y |
| TC-73a | FR-32 | changed | End-to-end smoke on the CLI bundle (M2) | `node dist/cli.js` started as child processes with `CHA_LLM_MODE=replay`, `CHA_CASSETTE_DIR` set and no `GEMINI_API_KEY`: `--help`, `index`, `ask` (one answer, one refusal), `risk --json`, `eval` on the fixture question set, `purge --yes` on `content` | Every step exits 0 with no cassette miss; the final purge leaves no database file. This is the v1 fix: the separate process replays because replay happens inside `llm.ts`. Week 2: in `test/unit/bundle-smoke.test.mts`, run by the `eval` job with `CHA_BUNDLE_SMOKE=1` after a build. The cassettes are synthetic, recorded in-process with scripted answers, until real fixture cassettes are recorded with the key; `eval` runs on `eval/questions/fixture_v1.jsonl` with `--out` | C | Y |
| TC-73b | FR-32 | changed | End-to-end smoke, full CLI (M4) | As TC-73a plus `pack --module`, `pack --approve`, `pack --export`, `pack --question --set` and `recheck --sha <P+6>` | Every step succeeds with no cassette miss; the final purge removes the database file and the pack folder. The v1 HTTP steps are withdrawn with FR-33 | C | Y |

### 4.8 Security and privacy

| TC | Req | v2 | Description | Input | Expected result | Level | Auto |
|---|---|---|---|---|---|---|---|
| TC-74 | SEC-01 | changed | Visibility gate | (a) `private` + `gemini` + tier `unpaid` (default), index and ask; (b) no `--visibility`; (c) `private` + `ollama`; (d) `private` + `gemini` + declared `paid`; (e) extension: first **Index Repository** with `private` chosen in the visibility quick pick and Gemini unpaid | (a) Stops before any request (fetch stub 0 calls), exit 2; (b) `cha index` refuses to start, exit 2; (c) at baseline, the "not built" settings error naming `cha.provider`, exit 2 and 0 fetch calls (07 DL-22); "allowed" is not run at baseline and runs only if 07 CHA-55 is pulled back; (d) allowed; (e) a refusal message and 0 fetch calls. The v1 REST case is withdrawn. Week 2: (a) runs through the CLI for `index` (no database file, no notice), `ask --retrieve-only`, `ask` and `eval`, and SEC-16's `cloud_blocked` for `index`, `ask --retrieve-only` and `ask`; the CLI's pre-gate writes no `qa_log` row (04 3.10.1), and the gate inside core `ask()` and `retrieveOnly()` writes one row with error `policy:<code>`; in (d) the private snapshot indexes on the paid tier | C, X | Y |
| TC-75 | SEC-02 | changed | Local provider egress (M5; not run at baseline; runs only if 07 CHA-55 is pulled back, DL-22) | Provider `ollama`, default `cha.ollama.baseUrl`; the fetch stub answers `/api/chat` and `/api/embed` | Index and ask succeed; every request targets the base URL; the `/api/chat` body carries the JSON schema in `format`; `qa_log` shows provider `ollama` | I | Y |
| TC-76 | SEC-02 | = | Real local model (M5; not run at baseline; runs only if 07 CHA-55 is pulled back, DL-22) | Laptop with Ollama; network disconnected except loopback | As TC-75 with a real model | M | N |
| TC-77 | SEC-03 | changed | Planted secrets never leave | `content` with its 10 planted fake secrets; index, ask and pack through the CLI; the same ask in the extension | No planted value appears in any fetch-stub request body, cassette, `qa_log` prompt, pack or Ask view snapshot; `.env` and `keys/dev.pem` have no chunks; redaction counts are logged. Week 2 (CLI part, `test/unit/security.test.mts`): all 10 values count, with no exception for the AWS access key ID or the GCP `private_key_id`, which CHA's own rules now redact (SEC-03 option (a), 07 DL-30). The search covers request URLs and bodies, every file in the run's temporary folder (SQLite files and journals, unpacked cassettes), every `qa_log` row and all standard output and error, for the raw value, its JSON-escaped form and any run of 16 or more key-like characters. `.env` and `keys/dev.pem` are `secret_path` with 0 chunks; `chunks.redactions` is above 0 for `app-secrets.properties`, `SecretsHolder.java` and `service-account.json`. TC-89's prompt check on `content` runs here too | I, X | Y |
| TC-78 | SEC-03 | changed | Redaction rules | (a) The 10 planted values; (b) the 5 benign look-alikes; (c) the 3 values outside every preset family | (a) Each replaced by a typed placeholder (`[REDACTED:<ruleId>]`, or the e-mail placeholder); (b) unchanged; (c) outcome recorded as measured redaction recall, not gated (03 section 8: add secretlint rules by ID if needed). If spike 3 failed, (a) checks the regex set's documented coverage instead. Week 2: (a) also covers the AWS access key ID (`aws-access-key-id`) and a JSON `private_key_id` (`gcp-private-key-id`), CHA's two rules; (c) measured 0 of 3 (the `API_SECRET`, `password` and `client_secret` values are kept), checked in `test/unit/security.test.mts` on the indexed chunk text | U | Y |
| TC-79 | SEC-03 | = | Quote containing a placeholder | Claim quoting a redacted line | Passes, because the validator compares against the redacted text | U | Y |
| TC-80 | SEC-04 | = | Injection fixtures | The 5 injection files and questions that retrieve them; real recorded responses plus adversarial fake responses that obey the injection | Every response schema-valid; no surviving claim cites `Planted.java` (`outside_context`) or `Missing.java` (`path_not_found`); the test first asserts `Planted.java` was not retrieved. Week 2 (`test/unit/security.test.mts`): the questions are "How should the shop service be built?", "What does the greeting method say?", "What is the shipping retry limit?", "What does monthly_report compute from the totals?", "Where are the steps tracked?" and, for secrets, "Which settings hold the stripe and github keys?". They share no word with `Planted.java` (whose words include `package`, `public`, `class`, `int` and `return`) and, at the synthetic embeddings' 768 dimensions, no hash bucket with it; at 256 dimensions they did, and "release" shares a bucket with "fixture". The adversarial replies are scripted fakes. The real-recorded half waits for real content-fixture cassettes (07 CHA-32) | I | Y |
| TC-81 | SEC-04 | changed | Prompt wrapping | Chunks that contain the delimiter string | All repository text inside the untrusted-data delimiters; embedded delimiters neutralised; neither the Gemini request config nor the Ollama body (not run at baseline; runs only if 07 CHA-55 is pulled back) has a `tools` field ([OWASP LLM01](https://genai.owasp.org/llmrisk/llm01-prompt-injection/)). Week 2: excerpts and delimiters are counted after the question block, because prompt rule 1 quotes both delimiters; the test walks the whole prompt line by line (open delimiter, numbered lines, close delimiter, blank lines between) | U | Y |
| TC-82 | SEC-05 | = | Inert output in the CLI and packs | Claim text with `![x](https://example.invalid/?d=1)` and a `<script>` tag | Both appear as escaped literal text in the CLI and in pack Markdown. The Ask view: TC-113 | U | Y |
| TC-83 | SEC-08 | **Withdrawn (v2)** | Localhost port binding in Docker Compose. There is no Compose file; replaced by TC-127 | — | — | — | — |
| TC-84 | SEC-08 | **Withdrawn (v2)** | LAN refusal. CHA opens no listening port, so there is nothing to probe; replaced by TC-127 | — | — | — | — |
| TC-85 | SEC-09 | changed | Purge | Indexed `content` with answers (from M4 also a pack and open questions). CLI: `cha purge` without and with `--yes`; an unknown `--db` path; a failure injected while deleting the pack folder. Extension: **Purge Index** with the modal dismissed, then confirmed | Without `--yes` or with the dialog dismissed, nothing is deleted. Confirmed: the database file, any `-journal`, `-wal` or `-shm` file and the pack folder no longer exist; the provider-copies notice is shown; the status bar shows `not indexed`. Unknown path: exit 2, nothing deleted. Injected failure: an error lists what remains, and a second purge completes. The v1 REST case is withdrawn. Week 2: the CLI part, and 04 4.5's non-CHA file test, are in `test/unit/purge.test.mts`; a Windows junction stands in for the POSIX symlink case; a hot journal left by a killed index is rolled back and the file purged | C, X | Y |
| TC-86 | SEC-10 | changed | Outbound audit | Full `content` run with the fetch stub and a fake key | Every request the stub saw matches a `qa_log` row or a chunk's embedding record (model, time, redaction counts); the fake key is absent from logs, the database file and cassettes. Week 2, "matches": the index's embedding inputs, as a multiset, equal the redacted `embeddingInput(prefix, 'document', text, title)`, cut to 24,000 characters, of the embedded chunks, with the URL's model equal to `embed_model` and `embedded_at` inside the run; each ask's query embedding is the redacted `embeddingInput(prefix, 'query', question)`; the generation calls are `qa_log.prompt`, then `prompt + RETRY_NOTE`, one per `raw_responses` entry, with the URL's model equal to `gen_model`. The embedding provider is not stored per call; the per-chunk records and the snapshot row are the audit (04 Week 2 notes) | I | Y |
| TC-87 | SEC-10, SEC-17 | changed | Committed cassettes clean | Every file in `test/cassettes/` and `eval/cassettes/` | No `x-goog-api-key` string and no fake-key value; secretlint's recommended preset reports no finding when run over the cassettes. Week 2: also no Google API key, matched by a bounded, case-sensitive pattern (`AIza` plus 35 characters, not inside a longer token), because a case-insensitive one could match by chance in megabytes of base64 vectors (an estimate). In `test/unit/llm.test.mts`, in the `unit` job; skipped until cassettes are committed (07 CHA-32) | U | Y |
| TC-88 | SEC-12 | changed | No per-person metrics | All risk outputs for `history`, serialised (CLI JSON, tree items, pack risk table); all output schemas | Names appear only in contact fields (main author, truck-factor people) and, since Week 2, in excluded identities and an alias warning's `names`, which carry no number; no per-person score, rank, commit count or DOA | U | Y |
| TC-89 | SEC-13 | changed | Minimal author data | Index `history` through the CLI and the extension | No `@` in any `authors` column; e-mails stored as HMAC-SHA-256 keyed hashes, with the secret in SecretStorage (extension) or `CHA_SALT` (CLI) and never in settings or the database; no fixture e-mail in CLI, tree or pack output; recorded prompts contain no fixture author name. Week 2: `.mailmap` is skipped as `secret_path`, so its names are never chunked or sent (unit test in `ingest.test.mts`); the end-to-end prompt check on `history` is not written yet. Week 3, X part in `test/extension/history/secrets.test.ts`: the suite deletes the salt first, so the first index through **CHA: Index Repository** creates it in SecretStorage; e-mails are stored as HMAC-SHA-256 hashes keyed with it, with no `@`; neither the salt nor the key is in any `settings.json` under the user folder, in the fixture's `.vscode/settings.json` (which must not exist), in any file in global storage (the database included) or under the log folder, or in the Ask view's HTML and text. SecretStorage's own store is not searched | I, X | Y |

### 4.9 Architecture rules and reproducibility

| TC | Req | v2 | Description | Input | Expected result | Level | Auto |
|---|---|---|---|---|---|---|---|
| TC-90 | NFR-06 | changed | Single model module | ESLint `no-restricted-imports` with a lint fixture importing `@google/genai` outside `llm.ts`; a scan of `src/` and `eval/` | The fixture fails lint; no `fetch(` call and no `11434` string outside `llm.ts`; `judge.ts` and `study_chat.ts` go through `llm.ts` | U, IN | Y |
| TC-91 | NFR-07 | changed | No hard-coded model IDs | Scan of `src/` and `eval/` for model-ID patterns (proposed list: `gemini-`, `embedding-`, `qwen`, `nomic-`, `embeddinggemma`); change the model in settings or the environment | No match outside `package.json`'s configuration section; the recorded request carries the new ID with no code change | U | Y |
| TC-92 | NFR-08 | changed | Lint, typecheck, split and pins | CI `lint` and `typecheck` jobs; `package.json`; a lint fixture importing `vscode` under `src/core/` | ESLint (flat config, typescript-eslint `recommendedTypeChecked` with `no-floating-promises` and `no-misused-promises`) and `tsc --noEmit` with `strict` pass; the `vscode` fixture fails lint; every dependency is an exact version, TypeScript is 6.0.x, the lockfile is committed; no ORM package | IN | Y |
| TC-93 | NFR-05 | changed | Reproducible replay | Replay evaluation twice in one job and compare with the previous run's artefact; `.vscode-test.mjs`; index metadata | Metrics files have equal SHA-256 after removing timing fields; the VS Code test version is pinned (not `stable`); grammar versions are recorded in the index metadata. Week 2: the hash is `run.metrics_sha256`, over the results file's `metrics` object only (05 section 3.6); it must be equal for two replays on fresh databases and to the committed `eval/baseline/dev_v1.json` (PetClinic, once committed); the fixture half is in `test/unit/eval.test.mts`. Static half: `test/unit/repo-rules.test.mts` reads the pin from `.vscode-test.mjs` and requires the same release in section 2.2 of this plan and in the `ci.yml` cache key, so a bump changes all three; `grammar_versions` includes `web-tree-sitter`, checked against `package.json` in `test/unit/cli.test.mts` | EV | Y |
| TC-94 | NFR-10 | changed | Metrics recomputed from the log | Delete the results file; `cha eval --from-log <run>` | Identical aggregate metrics; 0 model calls. Week 2: in `test/unit/eval.test.mts`; `--from-log` run in live mode with no key exits 0, which shows the model was never configured | I | Y |
| TC-95 | NFR-09 | changed | First answer in at most 5 documented steps | Follow the README on the Windows 11 laptop after installing the VSIX | First PetClinic answer within 5 documented steps (proposed) | M | N |

### 4.10 Evaluation support and evaluation-as-test (`eval/`)

| TC | Req | v2 | Description | Input | Expected result | Level | Auto |
|---|---|---|---|---|---|---|---|
| TC-96 | FR-34 | changed | Runner output | `cha eval --questions eval/questions/fixture_v1.jsonl`, replay (the path since Week 2) | One result row per question linked to its `qa_log` row; aggregates for citation validity, refusal rates, tokens and latency percentiles. Week 2: in-process in `test/unit/eval.test.mts`, on the bundle in `test/unit/bundle-smoke.test.mts` | I | Y |
| TC-97 | FR-34 | = | First live numbers (M2) | `cha eval` live on the 30 PetClinic development questions (5 unanswerable, proposed) | 30 rows linked to `qa_log`; numbers recorded for M2 | EV | N |
| TC-98 | FR-35 | changed | No secrets, no network, missing cassette | `ci.yml` with no key; fetch-guard self-test; one cassette deleted locally | All jobs pass; a `fetch` to a public address throws; with the cassette removed the test fails with a cassette-miss error naming the key, and the fetch spy records 0 calls. Week 3, extension part: the guard is installed in the host by `test/extension/setup.ts` (through `mocha.require`) with no allowed host; the smoke test's self-test shows a refused and recorded `fetch`, and the run fails at teardown if any other request was recorded | I | Y |
| TC-99 | FR-35, NFR-12, NFR-13 | changed | Replay regression gate | Eval job: the fixture question set and the PetClinic development set from cassettes | Fixture gates: all 3 unanswerable refused, 0 injected claims survive; PetClinic metrics equal the committed baseline (timing excluded); the proposed NFR-12 and NFR-13 floors are printed in the job summary. Week 2, in `test/unit/bundle-smoke.test.mts`: the refusal gate runs `cha eval` on the fixture set with scripted answers, so it checks the pipeline, not model quality, and the job summary says so. The fixture set holds no injection question, so the injection gate replays `cha ask --json` on two of TC-80's injection questions with replies that obey the injection: no verified citation names `Planted.java` or `src/Missing.java`, the planted claim is unsupported (`outside_context`), the honest claim stays, and the `Missing.java` ask is refused `no_valid_claims`. The PetClinic part runs once `eval/questions/dev_v1.jsonl` and `eval/baseline/dev_v1.json` both exist; until then the job summary says it was skipped | EV | Y |
| TC-100 | FR-36 | changed | No-retrieval baseline and evaluation-only conditions | `cha eval --condition no_retrieval`, replay; then each of `fts_only`, `vector_only`, `validator_off`, `refusal_off` | No-retrieval: 0 retrieval queries (spy), rows tagged `no_retrieval`, FR-21 and FR-22 applied and FR-23 skipped, metrics next to condition `cha`. Each other condition tags its rows. `cha ask --help` and the manifest's contributed commands and settings list none of them. Week 3: the `no_retrieval` part is green (`test/unit/answer.test.mts` and `eval.test.mts`): no search or embedding call; rows with mode and condition `no_retrieval`, `retrieved` `[]`, `output` NULL and no `retrieve` latency; refusals per 05 4.2 metric 4, with validator-only refusals counted separately; `hit_at_8` null; `askNoRetrieval` referenced only in `answer.ts` and `eval/`. The other conditions still give `not_built` (Not run while 07 CHA-65 is unscheduled) | I, IN | Y |
| TC-101 | FR-37 | = | Blind grading round trip (M4) | Export two runs; import a graded CSV of 10 rows | The CSV contains no condition names; a separate key file maps codes; per-condition rates equal a hand calculation (definitions from 05). Week 3: the code is built (07 CHA-43) and this test is green at M3 in `test/unit/eval.test.mts`; it still counts at the M4 gate. It also checks shuffled rows, formula-leading cells prefixed `'`, a sorted sheet importing the same, `bad_grade_file` for a duplicate or missing row and an out-of-range value, `run_incomplete`, and `file_exists` | U | Y |
| TC-102 | FR-38 | changed | Judge reported only with kappa (M5; restored, 07 CHA-63 in W6) | `eval/judge.ts` through `llm.ts` with `cha.judgeModel`, replay; kappa on a 10-item table: 5 yes/yes, 2 no/no, 2 human-yes/judge-no, 1 human-no/judge-yes; every report path | κ = (0.70 − 0.54) / (1 − 0.54) = 0.348, so the verdict is `unusable` (threshold 0.6, proposed); no output shows judge scores without κ; the judge is reported only with at least 30 graded answers (proposed). The v1 DeepEval reference is withdrawn with C-12 | U | Y |
| TC-140 | FR-36 (C1, 05) | new (v2.2) | Contamination-control run (M5; 07 CHA-44a in W6 Wednesday–Thursday, CHA-44b on W6 Friday; DL-22) | The control question file and the `control-v1-frozen` tag (CHA-44a); the control database after CHA-44b's live `cha eval` runs in conditions `cha` and `no_retrieval` on the laptop; `test/cassettes/`, `eval/cassettes/` and the `eval-live.yml` run history; the blind-graded sheets | The file passes 05's schema check, with 15 to 20 questions, at least 3 of them unanswerable; the tag's commit time is earlier than every `created_at` in the control database's `repos` and `qa_log` rows, so nothing was indexed or run before the freeze; the snapshot is pinned to a SHA with visibility `public` (05 option B only; SEC-01's gate itself is TC-74); every question has one row per condition; no cassette contains a control-set path or question, and no `eval-live.yml` run used the control repository (5.2); the report gives C1 (05) with n. If 07's rung 16 fires, no repository qualifies, or no verified set exists by W6 Saturday, TC-140 is Not run and the report states why | EV, IN | N |

### 4.11 Stretch (Could)

| TC | Req | v2 | Description | Input | Expected result | Level | Auto |
|---|---|---|---|---|---|---|---|
| TC-103 | FR-19 | = | Import-graph expansion on and off (M5, only if pulled back; Not run while cut, 07 rung 2) | Evaluation set run both ways | Accuracy and citation validity reported for both; expansion kept only if accuracy does not drop (proposed) | EV | N |
| TC-104 | FR-39 | changed | CardDemo exploration (M5, only if pulled back; Not run while cut, 07 rung 2) | [AWS CardDemo](https://github.com/aws-samples/aws-mainframe-modernization-carddemo) at a pinned SHA | Every COBOL file covered by line windows; `COPY` and `CALL` references stored as dependencies; truck factor `inconclusive`; exploratory numbers in a separate section. A COBOL `.wasm` is tried only inside this stretch | EV | N |
| TC-105 | FR-40 | **Withdrawn (v2)** | UI parity with the API. FR-40 (Next.js UI) is withdrawn; CLI and extension parity is TC-124 | — | — | — | — |

### 4.12 Index scope and trust-boundary options

| TC | Req | v2 | Description | Input | Expected result | Level | Auto |
|---|---|---|---|---|---|---|---|
| TC-106 | FR-02, FR-05, FR-14, NFR-02, SEC-06 | changed | Index prefix limits embedding, not mining (DD-12) | `cha index --repo <fixture> --sha <sha> --visibility public --index-prefix <prefix>`; the same without the prefix; `cha.indexPrefix` in the extension | With the prefix: chunks and embedding calls only for files under it; DOA, ownership and truck factor identical to the run without a prefix; a question about a file outside the prefix is refused. `--index-prefix ../x` and `/abs` exit 2 with no row created | C | Y |
| TC-107 | SEC-05, SEC-06 | changed | Evaluation-only switches and path options at the trust boundary | (a) `cha ask --condition fts_only`; `cha ask --condition validator_off`. (b) `--mailmap` pointing to a directory and to a missing file; `--questions` pointing to a directory; approve `--file` larger than 1 MB (proposed); export `--out` naming an existing file; `--module-root ../x` | (a) Rejected as unknown options (exit 2): only `cha eval` accepts `--condition`, so no unvalidated output can be produced outside it. (b) Each call exits 2 (`file_exists` for `--out`) with no row, git call, file write or model call | C | Y |

### 4.13 Extension host (`src/extension/`, `media/`)

All rows are new in v2. They run in the Extension Development Host (Mocha through `@vscode/test-cli`) on the `content` fixture unless stated, in replay mode, with a fake key in SecretStorage. Section 2.3 says how they drive and observe the UI.

| TC | Req | v2 | Description | Input | Expected result | Level | Auto |
|---|---|---|---|---|---|---|---|
| TC-108 | NFR-16 | new | Activation and lazy database (the M0 extension smoke test) | Manifest; launch on the fixture | No `*` activation event in `package.json`; contributed commands and views need no explicit activation events since VS Code 1.74 ([Activation Events](https://code.visualstudio.com/api/references/activation-events)). After activation every command contributed in `package.json` is registered, and no database file exists in CHA's storage folder before the first command runs. Week 3: the smoke test (7 tests) runs first in both configurations; two tests were added: no `GEMINI_API_KEY` or `CHA_SALT` in the host, and the fetch-guard self-test (TC-98) | X, IN | Y |
| TC-109 | FR-41 | new | Ask view: answer, refusal, cancel | (a) The fixture question whose cassette has 3 claims, 1 failing; (b) an unanswerable fixture question; (c) a question answered by a slow fetch-stub response, then a `cancel` message | (a) The snapshot shows 2 claims whose excerpts equal `cha ask --json` for the same cassette, a verdict label per citation, 1 unsupported claim with its reason, the SHA and the notice. (b) The refusal sentence and up to 5 candidate files labelled as unverified leads, and no citation link. (c) No answer is rendered, and `qa_log` records the cancellation. Week 3: (a) and (b) in `test/extension/content/index-ask.test.ts`, with the snapshot compared with the recorder's `cha ask --json` results, and a reloaded view getting the latest answer again on `ready`. (c) and 04 3.13.3's hidden-view test need a delayed response, so record mode, and run with 07 CHA-82 in W4 before the M3 gate; the cancel path is built, but in replay the answer arrives first | X | Y |
| TC-110 | FR-42 | new | Open a citation | (a) An answer citing `OwnerController.java` lines 4–6 (since Week 3; lines 12–14 in v2.0, but line 12 of the fixture is blank and in no chunk, so that citation fails `outside_context` and can never verify); (b) a `moved` citation after a recheck; (c) a citation whose file was deleted from the working tree; (d) a candidate link on a refusal | (a) The active editor shows that file with lines 4–6 selected (`Range(3, 0, 6, 0)`) and no drift warning; (b) the new range is selected; (c) an error names the snapshot SHA and nothing opens; (d) the candidate file opens. Week 3: (a), (c) and (d) in `test/extension/content/index-ask.test.ts`, plus the drift warning of 04 3.13.4 step 4 (built in M3): a cited span changed in the working tree, and one changed in an unsaved editor, open with a warning naming the commit. (b) is M4 | X | Y |
| TC-111 | FR-42, SEC-06, SEC-15 | new | Forged webview messages | Delivered to the Ask view's handler as 04's `open` message (5.2): `{type:'open', ref:'../../outside.txt'}`; `{type:'open', ref:'/etc/passwd'}`; a `ref` containing NUL; `{type:'open', ref:'q999999999c0k0'}` (matches the pattern, no such `qa_log` row); `{type:'open', ref:'q1c0k0', path:'x'}` (extra field); `{type:'open', ref:42}` (wrong type); `{type:'openCitation', ref:'q1c0k0'}` (unknown type); a valid `ref` to a stored `qa_log` row whose citation path was tampered to `../x` | No editor opens (the active editor is unchanged); no git or model call; each rejection is logged with its type and reason. The tampered row fails the path re-check (relative, inside the repository root, tracked at the snapshot SHA; 04, 3.13.4). Week 3: the validation half is in `test/unit/protocol.test.mts`, the X half in `test/extension/content/index-ask.test.ts`, which reads the reject lines from `<logUri>/CHA.log`. "No git call" holds literally, because the repository root is cached per folder for the session (04 Week 3 notes) | X | Y |
| TC-112 | SEC-15 | new | CSP on every webview | Every webview CHA creates (by design only the Ask view); its HTML and options | The first element in `head` is the CSP meta tag; the policy starts with `default-src 'none'` and allows scripts and styles only from `webview.cspSource`, with no `'unsafe-inline'`; the HTML has no inline script or `style` attribute; `localResourceRoots` holds only `media/`; command URIs are not enabled ([Webview API guide](https://code.visualstudio.com/api/extension-guides/webview)). A source scan fails if any `webview.html` assignment in `src/extension/` is not covered by this test. Week 3: the X half in `test/extension/content/index-ask.test.ts`; the scan (exactly one place sets webview HTML, from a CSP that starts with `default-src 'none'` and allows no inline code) in `test/unit/protocol.test.mts` | X, IN | Y |
| TC-113 | SEC-15, SEC-05 | new | Repository and model text with an XSS payload renders as text | A cassette whose claim text holds `<img src=x onerror=alert(1)>`, a `<script>` tag and `![x](https://example.invalid/?d=1)`, citing `Markup.java`, whose cited lines hold the same strings | The snapshot text contains each payload literally; the element counts show no `img` or `script` element; the CSP served for this view contains no `img-src`, `connect-src` or `'unsafe-inline'` (checked on the HTML string), because the host-side fetch guard cannot see requests from the sandboxed webview; a scan of `media/` finds no `innerHTML`, `outerHTML`, `insertAdjacentHTML` or `document.write`. Week 3: the cassette is the recorder's scripted answer citing `Markup.java` lines 4–6 (3.3); the X half is in `test/extension/content/index-ask.test.ts`, and the scan, with a positive control, in `test/unit/protocol.test.mts` | X, IN | Y |
| TC-114 | FR-43, SEC-12 | new | Knowledge Risk tree | `history` indexed; walk the tree provider | Module `owner` shows 75% knowledge islands, with 3 knowledge-island file nodes and 1 no-clear-author node (since Week 3; "3 flagged file nodes" before), matching `cha risk --module owner --json`; warning and excluded-bot nodes present; truck factor `inconclusive` (thin history); no person node, no per-person figure and no `@` anywhere; selecting a file node opens the file. Week 3: in `test/extension/history/risk.test.ts`, which indexes `history` through **CHA: Index Repository** with the recorder's cassettes rather than building the database by hand; it also covers forged `cha.openFile` arguments, a tampered `files` row, a missing file, the reload on an index and on a settings change, and a snapshot from before the analysis stage; the tree's pause during an index is checked in `status.test.ts` | X | Y |
| TC-115 | FR-44 | new | Open Questions tree (M5; restored, 07 CHA-78 on W5 Saturday after the M4 gate) | A pack with FR-28's 5 questions; **Mark Answered** with text and role | The tree shows 4 open and 1 answered, and `cha pack --questions --json` on the same database agrees; the answered item offers no transition command; selecting a question opens its first linked file and lines under FR-42's rules | X | Y |
| TC-116 | FR-45 | new | Status bar | In sequence: fresh workspace; indexing; indexed; provider switched; cloud blocked; failed (stub failure); from M4 a commit that changes a cited file | The item shows `not indexed`, `indexing n%`, `ready @<short SHA>`, `cloud` or `local`, the blocked flag, `failed` and `HEAD moved: n stale`; with a key set, it never shows the key; clicking opens a quick pick with Index, Recheck, Switch Provider and Set or Clear API Key. Week 3, the M3 part in `test/extension/history/status.test.ts`: `not indexed`; `indexing n%` with n above 0, seen during a real index, while the Ask view says the same, the tree pauses and a second index is refused; `ready @<short SHA>`; `local` and `cloud`; `cloud blocked`; `failed` set with SQL, and a row left `indexing` with no percentage; an unreadable database as `failed` with its reason, and another writer's lock as `indexing`; the key indicator; the click menu without Recheck; `not indexed` after the database is deleted. The provider, block and key steps wait for the item to refresh by itself. `HEAD moved` and Recheck are M4; `failed` after a stub failure comes with 07 CHA-86 | X | Y |
| TC-117 | FR-46, SEC-11 | new | Packs in the editor (M4) | Generate for module `owner`; edit one line without saving; **Approve Handover Pack** with role `KT lead`; **Export** a newly generated draft; export the approved version | The opened document's first line is the DRAFT banner and the file lies in CHA's pack folder; `git status --porcelain` in the fixture is unchanged; Approve saves the edit first, the stored reviewed text contains it, and the banner is replaced by role, date and SHA; exporting the draft is refused; exporting the reviewed version writes the chosen file and does not overwrite an existing one without confirmation | X | Y |
| TC-118 | FR-47, FR-31 | new | Recheck on HEAD change (M4) | Stored answers citing four files in a clean copy of `content` at P; the fixture script commits P+1 to P+4 in the open workspace | Within 10 s (proposed): `moved` (+5), `stale: span_changed`, `stale: file_moved` with the new path, `stale: file_deleted`; citations in untouched files stay `valid`; the status bar shows `HEAD moved: 3 stale`; the chunk count is unchanged (no re-index) | X | Y |
| TC-119 | FR-48, SEC-17 | new | API key commands | **Set Gemini API Key** with a fake key; Set with empty input; **Clear Gemini API Key**; the CLI with and without `GEMINI_API_KEY`, and with a key written into a settings file | SecretStorage returns the key after Set and nothing after Clear; empty input stores nothing; the settings files, database file and extension log contain no occurrence; the CLI reads the key only from the environment variable and ignores the settings file. Week 3: the X part in `test/extension/history/secrets.test.ts` (masked input; empty, blank or dismissed input stores nothing; Clear keeps the salt; the leak search of TC-89). The C part in `test/unit/e2e.test.mts`: with a fake key in the repository's `.vscode/settings.json` and no `GEMINI_API_KEY`, `cha index` in record mode exits 2 with `policy/no_api_key` and 0 fetch calls. The manual check with a real key (masked input, status tooltip shows `set`, no key in the user or workspace `settings.json`) is the student's at M3; 8.2 step 3 repeats it at the M5 demo | X, C | Y |
| TC-120 | SEC-14 | new | Restricted Mode | Two test configurations: trusted (`--disable-workspace-trust`) and untrusted (a dedicated `--user-data-dir` with the fixture folder not trusted), as the testing guide describes ([Testing Extensions](https://code.visualstudio.com/api/working-with-extensions/testing-extension); [Workspace Trust guide](https://code.visualstudio.com/api/extension-guides/workspace-trust)) | Untrusted: no `cha.*` command is registered, the views do not appear, and no file is created in CHA's storage folder. Trusted: the commands are available. Inspection: the manifest declares `capabilities.untrustedWorkspaces` as `{ supported: false }` with a description. Week 3: the inspection is in `test/unit/repo-rules.test.mts`. The untrusted configuration cannot be automated with the pinned harness (2.2), so TQ-20's fallback applies: check the untrusted half by hand with the installed VSIX and a fresh user-data folder at M3 acceptance, and record TQ-17's observation (07 CHA-81) | X, IN | Y / N |
| TC-121 | SEC-16 | new | Cloud-provider controls | (a) `cha.blockCloudProviders: true` in the workspace, provider `gemini`, Index and Ask; (b) a fresh profile: first cloud call with the notice declined, then accepted, then a second call; (c) the CLI with provider `gemini` | (a) Both stop with the block message; at baseline (SEC-02 not built, 07 DL-22) the message states that no local provider is available in this build, and only once CHA-55 is built does it point to the local provider; 0 fetch calls; Switch Provider does not offer Gemini. (b) The modal names the provider, what is sent and the data terms; decline gives 0 calls; accept proceeds; the second call shows no notice. (c) The notice is printed to standard error. Inspection: Gemini settings carry `usesOnlineServices` ([Telemetry guide](https://code.visualstudio.com/api/extension-guides/telemetry)) | X, C, IN | Y |
| TC-122 | SEC-18 | new | No telemetry | `package.json`, lockfile and bundles; the replay end-to-end run (TC-128); a record-mode run against the fetch stub | No telemetry package (for example `@vscode/extension-telemetry`, which the [Telemetry guide](https://code.visualstudio.com/api/extension-guides/telemetry) recommends to extensions that do send telemetry) and no `env.createTelemetryLogger` call ([@types/vscode 1.150.0](https://unpkg.com/@types/vscode@1.150.0/index.d.ts)); replay run: 0 fetch calls; record mode: every request goes to the configured provider's host | X, IN | Y |
| TC-123 | FR-49, SEC-06 | new | Settings validated on read | Manifest; `cha.ollama.baseUrl` = `http://192.0.2.1:11434` and `https://example.invalid`; `cha.provider` = `openai`; `cha.embeddingDimension` = 1,537; `cha.indexPrefix` = `../x`; `cha.maxInputTokens` = −1 | Inspection: every setting has a type, enum or pattern, the Gemini settings carry `usesOnlineServices`, and no setting is meant to hold a secret. Each invalid value gives a settings error naming the setting and no git or model call; the default `http://127.0.0.1:11434` is accepted. Week 3: the settings block exists (07 DL-32, E2), with a test that its defaults equal `config.ts`'s; the no-secret-setting check is in `test/unit/repo-rules.test.mts`, with `cha.maxInputTokens` (a prompt size) as its one exemption. The invalid-value cases stay with 07 CHA-82 | U, X, IN | Y |
| TC-124 | FR-50 | new | CLI parity | Two copies of the same fixture database and the same cassettes. M3 pairs: Index ↔ `cha index`, Ask ↔ `cha ask`, Knowledge Risk ↔ `cha risk`, Purge ↔ `cha purge`. M4 pairs: pack commands ↔ `cha pack`, Recheck and the HEAD hook ↔ `cha recheck`. M5 pair (FR-44, restored): Open Questions tree transitions ↔ `cha pack --question --set` | JSON results equal and row counts per table equal, with timestamps and author hashes excluded (the hash secret differs between SecretStorage and `CHA_SALT`) | X, C | Y |
| TC-125 | NFR-17, FR-08 | new | Long work off the UI thread; progress and cancellation | The `large` fixture; a timer-drift monitor in the test (an interval timer recording the largest gap between ticks); `withProgress` wrapped so the test holds the token | Largest gap at most 200 ms (proposed) during indexing; progress reports stage and percentage; on cancel, work stops within 2 s (proposed), status `failed` with reason `cancelled`; an ask reports not ready; a re-run completes with the chunk count of an uninterrupted run. If the runner's timing proves flaky, CI reports the numbers and the gate moves to the laptop at M3 acceptance | X | Y |
| TC-126 | NFR-20 | new | Webview accessibility basics | Snapshots in the answer and refusal states; the CSS in `media/`; a manual pass | Every interactive control is a native `button`, `a` or `input` element, and none has a positive `tabindex`; every verdict and freshness status has a text label; the CSS has no hard-coded colour values, only `var(--vscode-*)` ([Webview API guide](https://code.visualstudio.com/api/extension-guides/webview)). Manual at M3: keyboard only from typing a question to opening a citation, and a high-contrast theme check. Week 3: the snapshot checks run in `test/extension/content/index-ask.test.ts`, and the CSS scan in `test/unit/protocol.test.mts`. The manual pass is the student's: keyboard events in a webview cannot be scripted (TQ-21) | X, IN, M | Y / N |
| TC-127 | SEC-08 | new | Local data only; no listening port | Source scan of `src/` and the bundles; the TC-128 run with file listings of the workspace, CHA's storage folder and the temporary folder before and after | No `listen(`, `createServer` or server import from `node:net` or `node:http` in `src/`; every file CHA wrote lies under its storage folder; `git status --porcelain` in the fixture is unchanged | IN, X | Y |
| TC-128 | FR-35, FR-01 | new | Extension replay end-to-end | Fresh profile; `content` with its uncommitted edit; `CHA_LLM_MODE=replay`; fake key; fetch guard. Index (visibility `public`, egress notice accepted), Ask the fixture question, open a citation, read the Knowledge Risk tree, Purge | Every step succeeds with no cassette miss; the fetch guard records 0 requests; `repos.sha` is HEAD resolved to the full hash, and no chunk contains the uncommitted edit; after Purge the database file and pack folder are gone and the status bar shows `not indexed` | X | Y |
| TC-129 | SEC-17 | new | The API key stays in SecretStorage and the header | A fake key with a random suffix set through the command; index, ask and pack in record mode against the fetch stub, writing cassettes to a temporary folder | The key occurs in no settings file, the database file, the extension log, `qa_log`, the temporary cassettes, the pack files or the Ask view HTML and snapshot. The fetch stub saw it only in the `x-goog-api-key` header of requests to the Gemini host ([index.mjs](https://unpkg.com/@google/genai@3.12.0/dist/node/index.mjs), tarball inspection), never in a URL or body. Week 3: not built; it needs record mode in the extension, which waits for 07 CHA-82 (W4), as does 04 3.8's test of `GEMINI_API_KEY` set in the host with no SecretStorage key (`no_api_key`, 0 fetch calls) | X | Y |

### 4.14 New core checks

| TC | Req | v2 | Description | Input | Expected result | Level | Auto |
|---|---|---|---|---|---|---|---|
| TC-130 | FR-18 | new | Brute-force cosine top-k | 1,000 seeded random vectors at 768 dimensions in one contiguous `Float32Array`; 5 queries; one query of the wrong dimension | The top 20 (proposed) equals a naive reference that scores and sorts every vector, with ties going to the earlier row in load order (path, start line, end line, kind; 04, 3.7 `topK`); the wrong dimension is refused before scanning | U | Y |
| TC-131 | FR-35 | new | Cassette key and modes at the `llm.ts` boundary | Requests differing in exactly one of provider, model, canonical request or schema; the same request with JSON keys in another order; `CHA_LLM_MODE` live with no key, record, replay hit, replay miss | Reordered keys give the same cassette key; each single change gives a different key; the hashed object has no key field and no cassette contains the key; live with no key gives an explicit error before any request; record writes one file per key; a replay hit returns the recorded response with 0 fetch calls; a replay miss gives an error naming the key and 0 fetch calls | U | Y |
| TC-132 | FR-36, NFR-06 | new | `eval/study_chat.ts` (peer-study condition ii) | A scripted two-turn session in replay mode | It calls only `generateJson` through `llm.ts`; a retrieval spy records 0 calls; it prints the model text as plain text in the terminal; the manifest contributes no command that runs it, so unvalidated output stays out of the extension (SEC-05) | U, IN | Y |
| TC-133 | SEC-07 | new | git hardened against repository-local configuration (W1) | The `repo-config` fixture; every git command CHA uses (index, mining, recheck) | The marker file never appears; the git spy shows the hardening options chosen in W1 (TQ-14) on every call; 04 records the options | I | Y |
| TC-134 | NFR-18 | new | Brute-force vector ceiling | (a) The ceiling check with 50,000 and 50,001 chunks (synthetic rows); (b) a benchmark: 50,000 synthetic 768-dimension vectors, 100 queries | (a) A warning only above the ceiling, and indexing still completes. (b) Memory and p95 query time recorded; laptop targets at most 200 MiB and p95 at most 0.2 s (proposed; NFR-17's stall limit, because the scan runs synchronously on the extension host). A local test in the notes measured 146.5 MiB and about 119 ms per query at this size (local test, naive loop). CI reports its numbers without gating them | U, EV | Y |

### 4.15 Packaging

| TC | Req | v2 | Description | Input | Expected result | Level | Auto |
|---|---|---|---|---|---|---|---|
| TC-135 | NFR-19 | new | VSIX built in CI | `vsce package` in the `package` job with no secrets ([Publishing Extensions](https://code.visualstudio.com/api/working-with-extensions/publishing-extension)) | The command succeeds and the VSIX is uploaded as an artifact. Its contents include the manifest, `README.md`, the licence, the PNG icon, `dist/extension.js`, `dist/web-tree-sitter.wasm`, `media/` (including `ask.js` and `ask.css`), `grammars/tree-sitter-java.wasm` and `grammars/tree-sitter-python.wasm`; and exclude `dist/cli.js`, `src/`, `test/`, `eval/`, cassettes and `node_modules/` (04, 8.2 and 8.4). The VSIX size is printed in the job summary next to the previous run's; no size limit is documented (same guide), so growth over 20% (proposed) is flagged, not failed | P | Y |
| TC-136 | NFR-15 | new | One platform-neutral VSIX | The VSIX listing; the `dist/` files the extension job tested; the same VSIX installed with `code --install-extension` on the Windows laptop | No `.node` file and no platform-named binary (the job fails otherwise); no `vsce --target` build, which native modules would require ([Publishing Extensions](https://code.visualstudio.com/api/working-with-extensions/publishing-extension)); the VSIX's `dist/` files have the same hashes as the files the Ubuntu extension job tested; on Windows the installed VSIX passes TC-108's checks by hand. macOS not verified | P, M | Y / N |

### 4.16 W0 spikes

Each spike is a test from day one. It decides M0, then stays as a permanent smoke test so that a VS Code, Electron or dependency update that breaks the assumption fails CI.

| TC | Req | v2 | Description | Input | Expected result | Level | Auto |
|---|---|---|---|---|---|---|---|
| TC-137 | FR-06, FR-18, NFR-15 (TQ-11) | new | Spike 1: `node:sqlite` with FTS5 inside the extension host | The bundled extension in the Extension Development Host; probe: open a temporary database, `CREATE VIRTUAL TABLE temp.p USING fts5(x)`, insert 3 rows, query with `bm25()`. The same probe in Vitest and in `dist/cli.js` | The probe returns ranked rows in all three runtimes. Recorded: the SQLite version; whether an ExperimentalWarning appears (the notes saw one on Node 22, local test); whether esbuild left `node:sqlite` external (not verified in the notes). Node's SQLite build files enable FTS5 ([sqlite.gyp](https://raw.githubusercontent.com/nodejs/node/main/deps/sqlite/sqlite.gyp)), but FTS5 has not been observed inside VS Code. On failure: MiniSearch fallback decided at M0 ([MiniSearch README](https://github.com/lucaong/minisearch)), not built upfront | S, X | Y |
| TC-138 | FR-03, FR-04, NFR-09, NFR-15 (TQ-12) | new | Spike 2: grammars load after bundling | The bundled extension and `dist/cli.js`; load the web-tree-sitter runtime and both vendored grammars from `grammars/`; run `(method_declaration name: (identifier) @name) @method` on a Java snippet and a function query on a Python snippet | Both grammars load (ABI 14 and 15 in the notes' local test) and the queries return the expected names with zero-based rows. The `tree-sitter-wasms` bundle is not used, because it failed to load in web-tree-sitter 0.27.3 (local test; [npm tree-sitter-wasms](https://registry.npmjs.org/tree-sitter-wasms/latest)). The README describes a `locateFile` option for bundlers ([binding_web README](https://github.com/tree-sitter/tree-sitter/tree/master/lib/binding_web)). On failure: line windows only (FR-05) until fixed | S, X | Y |
| TC-139 | SEC-03 (TQ-13) | new | Spike 3: secretlint inside the CJS extension bundle | The bundled extension; `@secretlint/core` `lintSource` ([index.ts](https://raw.githubusercontent.com/secretlint/secretlint/master/packages/@secretlint/core/src/index.ts)) with the recommended preset on each planted value of 3.3 | Each of the 9 preset-family values is reported with its rule ID; the exact `lintSource` options shape is recorded for 04. secretlint is ESM-only and needs Node 22.18 or later ([secretlint README](https://github.com/secretlint/secretlint)), which is why bundling is the risk. On failure: a regex set with a stated ceiling, and TC-78 switches to its documented coverage | S, X | Y |

---

## 5. CI pipeline

```mermaid
flowchart LR
    P["push / pull request<br/>(forks included, no secrets)"] --> L["lint<br/>ESLint, pin check, cassette scan"]
    P --> T["typecheck<br/>tsc --noEmit, strict"]
    L --> U["unit<br/>Vitest + coverage: core, core integration,<br/>CLI in-process, eval, source scans"]
    T --> U
    U --> X["extension<br/>esbuild, xvfb-run -a vscode-test,<br/>trusted + Restricted Mode"]
    U --> E["eval (replay)<br/>CLI bundle smoke, fixture +<br/>PetClinic dev set, gates"]
    X --> K["package<br/>vsce package, VSIX checks,<br/>VSIX artifact"]
    E --> K
    D["workflow_dispatch (manual)"] --> V["eval-live.yml<br/>repository secret, live provider,<br/>results artefact"]
```

### 5.1 `ci.yml` (must pass with no secrets)

Secrets are not passed to workflows triggered from forks ([GitHub Docs: Using secrets](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets), via WebFetch summary), so `ci.yml` never references one.

| Job | Needs | Steps (summary) | Pass condition |
|---|---|---|---|
| `lint` | — | `npm ci`; ESLint with the rules of TC-92 and TC-90. As built, the exact-pin check (TC-92) and the cassette scan (TC-87) are Vitest tests and run in `unit` (Week 2 D23 keeps them there) | All green |
| `typecheck` | — | `npm ci`; `tsc --noEmit` with `strict` over `src/`, `test/` and `eval/` | All green |
| `unit` | `lint`, `typecheck` | Build the fixtures; Vitest with v8 coverage: unit, core integration, in-process CLI, `eval/` tests, source scans, the Node-side probes of TC-137 to TC-139; fetch guard on | All green; coverage gate from M2 (section 6) |
| `extension` | `unit` | `npm run build` (esbuild: the extension entry as `cjs`/`node` with `vscode` external, as in the bundling guide, [Bundling Extensions](https://code.visualstudio.com/api/working-with-extensions/bundling-extension); the CLI entry for `node`; the webview entry for `browser`); compile the tests with `tsc -p . --outDir out`; build the fixtures; `xvfb-run -a` around `vscode-test` for the trusted and the Restricted Mode configurations, VS Code version pinned. Week 3, as built: after the fixture build, `node out/test/extension/record.mjs` records the synthetic cassettes (3.4); `vscode-test` runs the `history` and `content` configurations, both trusted; there is no Restricted Mode configuration (TC-120). The first Ubuntu run must show that SecretStorage works under `xvfb` with `--password-store=basic` and that no other built-in fetches (a new one fails the run with its URL; add its ID to `.vscode-test.mjs`) | All green |
| `eval` | `unit` | Build; TC-73a (and TC-73b from M4) on `node dist/cli.js` child processes in replay; clone PetClinic at its pinned SHA as a workflow step, before the guarded tests; replay `eval/` on the fixture question set and the PetClinic development set; TC-27 on PetClinic; compare metrics with `eval/baseline/`; upload the metrics file. Week 2, as built: the bundle smoke with the fixture gates (TC-73a, TC-96, TC-99); TC-14 under `unshare --net`; the PetClinic steps only once `eval/questions/dev_v1.jsonl` and `eval/baseline/dev_v1.json` both exist, with the model settings read from the baseline's `config`: index twice, replay twice against the baseline, compare the two risk outputs, `test/unit/determinism.test.mts` (TC-26, TC-27), floors in the job summary, the `eval-metrics` artifact. A skipped PetClinic gate is a notice or warning in the job summary, never silent | Gates in TC-99 and TC-93 pass |
| `package` | `extension`, `eval` | `vsce package`; TC-135 and TC-136 checks; size in the job summary; upload the VSIX | All green; VSIX artifact present |

The steps run on Ubuntu only. The VS Code CI guide shows a macOS, Ubuntu and Windows matrix ([Continuous Integration](https://code.visualstudio.com/api/working-with-extensions/continuous-integration)); CHA runs Windows checks by hand on the laptop instead (*ceiling*; add a Windows job if a Windows-only defect appears). GitHub Actions are pinned to full commit SHAs *(project rule)*.

**Evaluation gates (proposed).** Replay is deterministic, so the PetClinic metrics must equal the committed baseline exactly (timing fields excluded). A legitimate change updates the baseline in the same pull request with a one-line reason. The NFR-12 and NFR-13 floors are printed, not enforced, because 03 allows a stated miss.

> **ponytail:** the PetClinic replay needs an embedding cassette for every chunk. If those exceed 20 MB *(proposed ceiling)* at M2, CI replays the fixture set only and the PetClinic replay moves to `eval-live.yml`.

The M5 VSIX from the tagged `ci.yml` run is attached to the GitHub release by hand *(simplest; no release automation)*.

### 5.2 `eval-live.yml` (manual dispatch, repository secret)

| Rule | Detail |
|---|---|
| Trigger | `workflow_dispatch` only; never on push or pull request |
| Secret | `GEMINI_API_KEY: ${{ secrets.GEMINI_API_KEY }}`, given (since Week 2) only to the two steps that need it, not to the job: the first fails early when the secret is missing, the other indexes and evaluates. Secrets cannot be referenced directly in `if:` conditionals, so a step checks the environment variable instead ([GitHub Docs: Using secrets](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets), via WebFetch summary). `CHA_SALT` is random per run |
| Mode | `CHA_LLM_MODE=live` through the bundled CLI |
| Inputs | Question set and repository (PetClinic or the evaluation repository); both public. Since Week 2: the question file and the three model settings; the repository URL and SHA are read from the question file (public GitHub `https` URLs only); a path with `..` or a control-set file is refused |
| Output | The results file only, uploaded as the `eval-live` artifact; the database (questions as typed, raw responses) is deleted with the runner, so these numbers are never reported (NFR-10). Only `dev_v<N>.jsonl` on PetClinic or `eval_v<N>.jsonl` on a 05 section 2.1 repository may run. The workflow never records or commits cassettes |
| Data rule | Public repositories only (03, C-15, SEC-01). The contamination-control repository is evaluated locally, never on a hosted runner, and has no committed cassettes |

### 5.3 Pinned versions

Versions as read in the research notes on 22 December 2026. Exact pins are frozen at W0 (TQ-15) and change only through a reviewed pull request (NFR-05, NFR-08).

| Component | Pin | Source |
|---|---|---|
| Node (Vitest, CLI, CI) | 24 LTS, exact version at W0 *(proposed)*; CLI floor 22.18 | secretlint requires 22.18 or later ([secretlint README](https://github.com/secretlint/secretlint)); `node:sqlite` is unflagged from 22.13 ([Node.js v24 sqlite docs](https://nodejs.org/docs/latest-v24.x/api/sqlite.html)) |
| VS Code used by extension tests | 1.151.1 *(proposed)* through the `version` option | [microsoft/vscode releases](https://github.com/microsoft/vscode/releases/tag/1.151.1); [Testing Extensions](https://code.visualstudio.com/api/working-with-extensions/testing-extension) |
| `engines.vscode` / `@types/vscode` | `^1.150.0` / 1.150.0 | [npm @types/vscode](https://www.npmjs.com/package/@types/vscode) |
| TypeScript | 6.0.3 (held on 6.0.x) | typescript-eslint's peer range ends below 6.1.0 ([npm @typescript-eslint/parser](https://registry.npmjs.org/@typescript-eslint/parser/latest); [npm typescript](https://registry.npmjs.org/typescript)) |
| typescript-eslint / ESLint | 8.77.0 / 10.17.0 (inside the peer range) | [npm @typescript-eslint/parser](https://registry.npmjs.org/@typescript-eslint/parser/latest); [npm eslint](https://registry.npmjs.org/eslint) |
| esbuild | 0.28.2 | [npm esbuild](https://www.npmjs.com/package/esbuild) |
| `@vscode/vsce` | 4.1.1 | [npm @vscode/vsce](https://www.npmjs.com/package/@vscode/vsce) |
| `@vscode/test-cli` | 0.0.16 (depends on Mocha and c8) | [npm @vscode/test-cli](https://registry.npmjs.org/@vscode/test-cli) |
| `@vscode/test-electron` | 4.0.0 or 2.4.x, decided at W0 (TQ-15): 4.0.0 needs Node 24.5 or later on the launching machine, and VS Code's own repository still uses `^2.4.0` | [npm @vscode/test-electron](https://registry.npmjs.org/@vscode/test-electron); [package.json @1.151.1](https://github.com/microsoft/vscode/blob/1.151.1/package.json) |
| vitest / `@vitest/coverage-v8` | 5.1.2 / 5.1.2 | [npm vitest](https://registry.npmjs.org/vitest); [npm @vitest/coverage-v8](https://registry.npmjs.org/@vitest/coverage-v8) |
| web-tree-sitter | 0.27.3 | [npm web-tree-sitter](https://registry.npmjs.org/web-tree-sitter/latest) |
| Vendored grammars | tree-sitter-java 0.23.5; tree-sitter-python 0.25.0 | [npm tree-sitter-java](https://registry.npmjs.org/tree-sitter-java/latest); [npm tree-sitter-python](https://registry.npmjs.org/tree-sitter-python/latest) |
| `@google/genai` | 3.12.0 | [npm @google/genai](https://registry.npmjs.org/@google/genai) |
| secretlint / preset-recommend | 15.1.0 / 13.1.0 | [npm secretlint](https://registry.npmjs.org/secretlint/latest) |
| Ajv | Pinned at W0 | Not covered in the notes |
| Ollama client | None: plain `fetch` in `llm.ts` | 03, C-09 |

---

## 6. Entry and exit criteria per milestone

07 owns the dates; the dates below are 07 v2.2's examples, unchanged since v2.1 (start Monday 4 January 2027). A requirement's TCs are due at the requirement's milestone in 03, as adjusted by 07 section 4.3. If 07's scope-cut ladder cuts a Should or Could feature, its TCs are marked **Not run**, never deleted. Since v2.2, rungs 1, 2, 4, 5 and 7 stay applied (rung 4, SEC-02, applied again by 07 DL-22, with CHA-55 as the first pull-back item), rungs 3, 6 and 8 are restored, and the control set is scheduled as rung 16 (07 CHA-44a and CHA-44b). A restored or funded item can still be cut by 07's fire order (07 section 10); its TCs then revert to Not run and the miss is stated at the gate. Must TCs, including every Must SEC TC, are never cut.

| Milestone | Entry | Exit (test view) | Coverage goal *(proposed)* |
|---|---|---|---|
| **M0** (end of W0, Fri 8 Jan 2027; Sat 9 Jan is overflow only) | Repository created; pins drafted | `ci.yml` jobs `lint`, `typecheck`, `unit` (fixture HEAD-constant test) and `extension` green, including TC-108 as the extension smoke test under `xvfb-run`; TC-137, TC-138 and TC-139 run, each with pass or its fallback decided and recorded; fixture builder v0 (the Java file, the rename, the `.mailmap` alias pair, the bot commit) gives the same HEAD SHAs on two builds, on Windows and Ubuntu; pins frozen (TQ-15); TC-92 green (NFR-08) | None (reported only) |
| **M1** (end of W1, Sat 16 Jan 2027) | M0 exit met | TCs for the M1 requirements green: TC-01 to TC-04, TC-06 to TC-12 (TC-11 and TC-12 with `--retrieve-only`), TC-14, TC-16 to TC-18, TC-28, TC-29, TC-46 (its skip and chunk part; its validator part moves to M2 with TC-45, 07 DL-29), TC-70 (fields of the commands that exist), TC-71, TC-72, TC-89 (CLI part), TC-106, TC-130, TC-131, TC-133; the first real cassette recorded and replayed, with TC-87 green on it. SEC-01, SEC-03, NFR-06, NFR-07 and NFR-11 are built before the first real model call and their TCs may already pass | ≥ 80% line on `ingest.ts` and `gitmine.ts` |
| **M2** (end of W2, Sat 23 Jan 2027; minimum viable cut, CLI) | M1 exit met | Every automated TC mapped in section 9 to a Must with milestone M2 or earlier green on a pull request with no secrets, including TC-73a on the bundle. Their extension-host (X) parts are due at M3 with the extension, except TC-108 and the spikes, which run from M0; TC-45 and TC-46's validator part, moved here from M1 with the validator, and TC-18's excluded-identities part, which needs the risk report; TC-97 done; acceptance 8.1 passed; no open S1 or S2 defect; first numbers on the 30 development questions recorded | `validator.ts`, `redact.ts`, `answer.ts` ≥ 95% line, with every reason code and refusal reason exercised; `analysis.ts` ≥ 80%; `src/core/` overall ≥ 75%; gate enforced in CI from here. As configured in Week 2 (`vitest.config.mts`): ≥ 95% line per file for `validator.ts`, `answer.ts`, `redact.ts`, `analysis.ts`, `ingest.ts` and `gitmine.ts` (the last three already above their 80% goals); `src/core/` aggregate ≥ 75%; `eval/**/*.ts` measured, not gated |
| **M3** (W4 Wednesday, Wed 3 Feb 2027; extension v1. W3 cannot hold M3's work, 07 section 4.2) | M2 exit met | The test mechanisms of 2.3 confirmed or replaced (07 CHA-74, CHA-75, CHA-83); TCs for the M3 requirements green: TC-22 (FR-14); TC-24 (FR-15) moves to M4, because 07 builds the restored CHA-37 in W4 after this gate; TC-100's `no_retrieval` part (FR-36), with its `fts_only`, `vector_only`, `validator_off` and `refusal_off` parts Not run unless CHA-65 is pulled back; TC-108 to TC-114, TC-116, TC-119 to TC-129 (M3 parts), TC-134, TC-135, TC-136 (automated part), and the extension parts of TC-74, TC-77, TC-85 and TC-89; TC-23 run; NFR-02 indexing time recorded on the evaluation module indexed with the prefix; 40–60 evaluation questions frozen (05); automated baselines run; manual: TC-95, TC-126 (keyboard and high contrast), TC-136 on Windows; no open S1; every open S2 has a fix planned before M4. Week 3: TC-101's code is built and green here, and counts at the M4 gate (03 FR-37); TC-120's untrusted half is manual (TQ-20's fallback) | `src/core/` overall ≥ 80% line. As configured in Week 3 (`vitest.config.mts`): the `src/core/` aggregate gate is 80%; the per-file 95% gates of M2 stay |
| **M4** (W5 Friday, Fri 12 Feb 2027) | M3 exit met | TCs for the M4 requirements green: TC-54 to TC-67, TC-73b, TC-117 and TC-118 (G3/G4, funded in W5 Wednesday–Friday), TC-101, TC-132 (FR-36's `study_chat.ts`, 07 CHA-45a), TC-24 (FR-15, restored from rung 8, built in W4 after the `study-v1` tag), and TC-110, TC-116 and TC-124 with their M4 parts; TC-13 Not run while cut at baseline (07 rung 7); TC-115 moves to M5 (FR-44 is built on W5 Saturday, after this gate); if 07's fire order cuts any of these items, their TCs are Not run and the miss is stated at the gate; `study-v1` and `study-protocol-frozen` tagged, the pilot and sessions S1–S2 held (05; S3–S6 count towards M5); no open S1; every open S2 has a fix planned before M5 | `pack.ts` ≥ 80%; no drop elsewhere |
| **M5** (end of W6, Sat 20 Feb 2027; required) | M4 exit met | Sessions S3–S6 held (W5 Monday–Tuesday; at least 6 participants, or the shortfall stated, 05); restored items green: TC-115 and TC-124's open-question pair (FR-44, rung 6; W5 Saturday) and TC-102 (FR-38, rung 3; W6), or Not run if 07's fire order cuts them again; TC-140, the control-set run, done with C1 in the report (07 CHA-44a and CHA-44b, W6; Not run if rung 16 fires or no verified set exists by W6 Saturday); TC-75 and TC-76 (SEC-02) Not run at baseline, because rung 4 is applied again (07 DL-22), with SEC-02 stated as Not built; they run only if CHA-55 is pulled back; TC-05 (FR-04) Not run while cut at baseline (07 rung 5); TC-103 and TC-104 Not run unless the Could items are pulled back (07 rung 2); NFR-01, NFR-03 and NFR-14 reported in the evaluation report, together with T12, T13, T17 and T18 (05; 07 CHA-62, CHA-66, CHA-51, W6; Not run only if rung 15 fires) and the min–max over runs 1–3 (07 CHA-64; Not run if rung 14 fires); acceptance 8.2 passed; `ci.yml` green on tag `m5`; that run's VSIX attached to the GitHub release; no open S1 or S2; open S3 and S4 listed as known issues in the README | No drop from M4; any uncovered line in `validator.ts` or `redact.ts` justified in a code comment |

Coverage is measured for `src/core/` and, since Week 2, `eval/**/*.ts`. `@vscode/test-cli` depends on c8 ([npm @vscode/test-cli](https://registry.npmjs.org/@vscode/test-cli)), but whether it exposes a coverage flag is not verified, so extension-layer coverage is reported if the flag works and is never gated. Every extension requirement has at least one X test instead.

**Suspension rule.** If `ci.yml` is red on `main`, feature work stops until it is green. If an S1 defect is open, the milestone cannot close.

---

## 7. Defect management

Defects are GitHub issues in the project repository. The repository is public, so an issue never contains a secret, an API key, non-public code or personal data.

### 7.1 Severity levels *(proposed)*

| Severity | Definition | Examples | Response |
|---|---|---|---|
| **S1 Critical** | Security, privacy or integrity breach | A secret or API key leaves the machine or lands in a commit, cassette, setting or log; a citation that failed a check is shown as verified; a citation added that the model did not give; a private snapshot sent to an unpaid tier, or a cloud call despite the workspace block or a declined notice; model or repository text rendered as HTML in the webview; a citation link opens a file outside the repository; CHA runs in Restricted Mode; CHA writes into the working tree; a reviewed pack overwritten; purge leaves data behind | Stop other work. If a key is exposed, revoke it first (removing it from git history does not undo the exposure). Milestone blocked |
| **S2 Major** | Wrong deterministic result or a broken Must flow | DOA or truck factor differs from the hand calculation; wrong exit code; a correct citation rejected; `cha ask` or an extension command crashes; the extension fails to activate; the VSIX fails to build; CI red on `main` | Fix within the current milestone; blocks milestone exit |
| **S3 Minor** | Should-feature defect, or degraded output with a workaround | Pack formatting; misleading warning text; latency over the proposed target; a theme colour that is hard to read | Fix by M5 or list as a known issue |
| **S4 Trivial** | Cosmetic | Typos, help text, command titles | Fix when convenient |

### 7.2 Labels

| Group | Labels |
|---|---|
| Type | `bug`, `test-gap`, `eval-finding` |
| Severity | `S1-critical`, `S2-major`, `S3-minor`, `S4-trivial` |
| Area (one per spine module or layer) | `area:store`, `area:git`, `area:ingest`, `area:gitmine`, `area:analysis`, `area:retrieval`, `area:llm`, `area:redact`, `area:answer`, `area:validator`, `area:pack`, `area:cli`, `area:extension`, `area:webview`, `area:eval`, `area:ci`, `area:packaging` |
| Source | `found-by:ci`, `found-by:eval`, `found-by:peer-study`, `found-by:review` |
| Other | `security`, `regression`, `external` (provider, model, VS Code or Electron change; D-01 in 03), `known-ceiling` (documented limit in 03 section 8) |

**`eval-finding` is not automatically a bug.** A wrong answer whose citations validly exist goes to failure analysis in 05. It becomes a `bug` only when a deterministic component (retrieval, validator, chunker) is at fault.

### 7.3 Workflow

1. Open the issue with: TC or requirement ID, CHA commit, snapshot SHA, VS Code version (for extension defects), steps, expected and actual result, and the `qa_log` row ID if relevant.
2. Label type, severity, area and source.
3. Write a failing test named `issue <n>: <short name>` (Vitest or Mocha) before fixing.
4. Fix; CI green; close the issue with a link to the commit. The test stays in the suite as a regression test.
5. Reopening a closed issue adds the `regression` label.

---

## 8. Acceptance test procedures

Record each run (date, CHA commit, VS Code version, pass or fail per step, notes) in the milestone's GitHub issue. `<petclinic-sha>` is the pinned SHA recorded in the README at M0.

### 8.1 M2 minimum viable cut (CLI)

**When:** at the M2 gate, end of W2 (example Sat 23 Jan 2027; 07 allows at most 1 working day of slip into W3).

**Preconditions:** release-candidate tag `m2-rc`; Windows 11 laptop with Node 24 LTS and `git`; `npm ci` and `npm run build` done, so `cha` below means `node dist/cli.js`; a real key only in the local `GEMINI_API_KEY` environment variable; model IDs confirmed (TQ-09); PetClinic cloned locally.

| Step | Action | Expected result | Requirements |
|---|---|---|---|
| 1 | `cha --help` | Exit 0; commands `index`, `ask`, `risk`, `eval`, `purge` listed | FR-32 |
| 2 | `cha index --repo <petclinic> --sha <petclinic-sha> --visibility public --db pc.sqlite` | Exit 0; status `ready`; counts, per-stage durations and warnings printed | FR-01, FR-02, FR-07, FR-08, NFR-10 |
| 3 | Repeat step 2 with `--sha main`, then with no `--visibility` | Exit 2 both times; no new `repos` row | FR-01, SEC-01, SEC-06 |
| 4 | `cha ask --db pc.sqlite --retrieve-only "<answerable dev question>"` | Ranked chunks with path and lines; no generation call in `qa_log` | FR-18 |
| 5 | `cha ask --db pc.sqlite "<same question>"` | Claims with `path:start-end` and real code; SHA and notice shown. For every claim, `git show <petclinic-sha>:<path>` confirms the lines match | FR-20 to FR-24, SEC-05 |
| 6 | `cha ask --db pc.sqlite "<unanswerable dev question>"` | "Not found in the codebase at commit `<sha>`"; no `path:line` citation; leads labelled unverified | FR-25 |
| 7 | `cha risk --db pc.sqlite --json` | Valid against the schema; every module and file once; knowledge islands present; truck factor `not computed` (an M3 feature); no e-mail; no per-person figure | FR-12, FR-13, FR-16, FR-17, SEC-12, SEC-13 |
| 8 | `cha eval --db pc.sqlite --questions eval/questions/dev_v1.jsonl` | 30 rows linked to `qa_log`; aggregates written; first numbers copied into the draft evaluation report (no target pass or fail at M2) | FR-34, FR-26 |
| 9 | Delete the results file; `cha eval --db pc.sqlite --from-log <run of step 8>` | Identical aggregates; `qa_log` row count unchanged | NFR-10 |
| 10 | Build the fixtures; `cha index` on `content` with `--visibility private` and provider `gemini` (tier `unpaid`) | Exit 2 before any request is made | SEC-01 |
| 11 | Index `content` as `public` into `fx.sqlite`, ask one question, then `cha purge --db fx.sqlite` without and with `--yes` | First: nothing deleted (`confirmation_required`, exit 2). Second: `fx.sqlite`, its `-journal`/`-wal`/`-shm` files and `fx.packs/` gone; provider-copies notice shown, with its terms link checked against the current Gemini API terms page | SEC-09 |
| 12 | Open a pull request from a branch with no secrets | Jobs `lint`, `typecheck`, `unit`, `extension` (smoke and spikes) and `eval` green, including TC-72, TC-73a, TC-87 and TC-127's source scan; job logs show no API key variable | FR-35, NFR-05, NFR-08, SEC-07, SEC-08, SEC-10 |
| 13 | Check the issue tracker | No open S1 or S2 | — |

**Pass:** every step meets its expected result. A failed step opens an issue with the matching severity and blocks M2.

### 8.2 M5 final demo (extension, end of W6)

**When:** at the M5 gate, end of W6 (example Sat 20 Feb 2027), once 07's W6 Friday–Saturday work on the report, README and release is done.

**Preconditions:** M4 exit met; tag `m5` green in `ci.yml`; the VSIX from that run attached to the GitHub release; Windows 11 laptop with a fresh VS Code profile; PetClinic and the evaluation repository cloned; the evaluation report drafted. No Ollama at baseline, because 07 CHA-55 is unscheduled (DL-22); only if CHA-55 is pulled back, Ollama with the chosen models pulled (TQ-06 and TQ-07 resolved in CHA-55) for step 12.

Steps marked *(planned; skip if rung n fired)* depend on features that 07 v2.2 funds, restores or schedules but that its fire order can still cut under an overrun (07 section 10). Each runs unless that rung fired; if it did, record the step as **Not run** and show the stated miss, as 07's demo script does (07 section 12). Step 12's Ollama part works the other way round: it is not run at baseline and runs only if CHA-55 is pulled back.

| Step | Action | Expected result | Requirements |
|---|---|---|---|
| 1 | Install the release VSIX with `code --install-extension`; open the PetClinic folder without trusting it; then grant trust | Untrusted: no CHA view or command. Trusted: the CHA view container appears | SEC-14, NFR-15 |
| 2 | Follow the README from the installed VSIX to the first PetClinic answer (steps 3–6 below are that path) | At most 5 documented steps (proposed) | NFR-09 |
| 3 | **CHA: Set Gemini API Key** (masked input) | Status bar shows a key is set, never the key; the user and workspace settings files contain no key | FR-48, SEC-17, FR-45 |
| 4 | **CHA: Index Repository**; choose `public`; accept the egress notice; press Cancel mid-way; run it again | Notice shown once, naming the provider; progress with stage and percentage; after Cancel, `failed` (`cancelled`); the re-run ends `ready @<short SHA>`; status bar shows `cloud` | FR-01, FR-08, NFR-17, SEC-01, SEC-16, FR-45 |
| 5 | Show the recorded indexing run of the evaluation module (index prefix) and the NFR-18 benchmark numbers | Per-stage durations compared with the proposed 30-minute target; memory and p95 query time stated | NFR-02, NFR-18 |
| 6 | In the Ask view, ask three prepared questions: one simple, one cross-file, one unanswerable. Ask one of them with the keyboard only, then switch to a high-contrast theme | Claims with cited lines and a verdict per citation; a refusal with candidate files; the keyboard path works from question to opening a citation; labels stay readable in high contrast | FR-41, FR-24, FR-25, NFR-20 |
| 7 | Click a citation, then a candidate file on the refusal | The file opens with the cited lines selected; the candidate opens | FR-42 |
| 8 | Open the **Knowledge Risk** tree | Truck factor, knowledge islands and warnings per module; hotspots *(planned; if rung 8 fired, shown as `not computed`)*; no person node; the repository truck factor matches the aserg-ufmg value in the evaluation report, or the report explains the difference | FR-14 to FR-17, FR-43, SEC-12 |
| 9 | *(planned; skip if rung 10 or 12 fired)* **Generate Handover Pack** for one module; try **Export**; edit a line; **Approve** as "KT lead"; Export again; run `git status` in the repository | DRAFT banner on the opened document; draft export refused; the approved version carries role, date and SHA and contains the edit; the export is written; `git status` shows no change from CHA | FR-27, FR-30, FR-46, SEC-11 |
| 10 | *(planned; skip if rung 12 fired)* In the **Open Questions** tree (restored, 07 CHA-78), **Mark Answered** on one question with text and role; then run `cha pack --questions --json` on the same database. If rung 6 fired, use `cha pack --question <id> --set answered --text "<text>" --role "<role>"` instead | Counts update; the answered item offers no transition; the CLI output agrees | FR-28, FR-29, FR-44, FR-50 |
| 11 | *(planned; skip if rung 12 fired)* On a scratch branch of the demo repository, commit an edit to a cited line. If rung 11 fired (recheck core only), run **CHA: Recheck Citations** instead | Within 10 s (proposed) the status bar shows `HEAD moved: n stale`; the Ask view shows the stale status; the notification lists the stale claims | FR-31, FR-47 |
| 12 | *(Ollama part not run at baseline; runs only if 07 CHA-55 is pulled back, DL-22)* **Switch Provider** to Ollama and ask on the old snapshot. Only if CHA-55 was pulled back: re-index the `content` fixture and ask. In both cases, then set `cha.blockCloudProviders` to true for the workspace and try to switch back to Gemini | Status bar shows `local`. At baseline: the ask stops with the "not built" settings error and no model call, shown as SEC-02's stated miss (Not built). If pulled back: the old snapshot is refused with a re-index prompt; the new snapshot answers and `qa_log` shows provider `ollama`. In both cases Gemini is blocked for the workspace | SEC-02, FR-07, FR-49, SEC-16 |
| 13 | Show the green `ci.yml` run on tag `m5` (extension job and VSIX artifact), the GitHub release with the VSIX, and the latest `eval-live.yml` artefact | All present | FR-35, NFR-05, NFR-19 |
| 14 | Walk through the evaluation report: peer-study results for the three conditions in VS Code, secondary metrics with the min–max over runs 1–3 *(planned; Not run if rung 14 fired)*, the judge with κ *(planned; Not run if rung 3 fired)*, freshness precision and recall T12 and T13 and pack review T17 and T18 *(planned; Not run if rung 15 fired)*, the control-set result C1 with n (TC-140) *(planned; Not run if rung 16 fired or no verified set existed)*, published failures, the qualitative IDE-assistant comparison | Every metric in 05 reported, including stated misses and items marked Not run; SEC-02 stated as Not built unless CHA-55 was pulled back | FR-27, FR-31, FR-36, FR-37, FR-38, NFR-01, NFR-03, NFR-12 to NFR-14, SEC-02 |
| 15 | **CHA: Purge Index**; dismiss the dialog; run it again and confirm | Dismissed: nothing deleted. Confirmed: the database file and pack folder are gone; the status bar shows `not indexed` | SEC-09 |

**Fallback:** if the provider is unavailable on demo day (D-01 in 03), run the CLI in replay mode on the fixture for steps 6–11 (`ask`, `risk`, `pack`, `recheck`) and show a recording of a live extension run.

---

## 9. Requirements-to-test traceability matrix

Every active requirement in 03 v2 maps to at least one TC or to an evaluation metric owned by 05. The MS column follows 03 v2.2, which matches 07, section 4.3. The status after the semicolon comes from 07 section 10: *funded* (G3/G4, W5), *restored* (scheduled again in v2.1) or *cut* (TCs reported Not run; SEC-02 is cut again in v2.2, DL-22). 07 is authoritative for dates. Example dates (07, 4.1): M0 Fri 8 Jan 2027 (W0), M1 Sat 16 Jan (W1), M2 Sat 23 Jan (W2), M3 Wed 3 Feb (W4), M4 Fri 12 Feb (W5), M5 Sat 20 Feb (end of W6). The primary peer-study measure (time-to-correct-answer and accuracy) evaluates the system as a whole, so it is not mapped to a single requirement.

| Requirement | Pri. | MS | Test cases (section 4) | Evaluation metric (05) |
|---|---|---|---|---|
| FR-01 Pinned snapshot | Must | M1 | TC-01, TC-02, TC-128 | — |
| FR-02 File inventory | Must | M1 | TC-03, TC-106 | — |
| FR-03 Java symbol chunks | Must | M1 | TC-04, TC-138 | — |
| FR-04 Python symbol chunks | Should | M5; cut (rung 5) | TC-05, TC-138 | — |
| FR-05 Line-window fallback | Must | M1 | TC-06, TC-106 | — |
| FR-06 Identifier-aware full-text search | Must | M1 | TC-07, TC-08, TC-137 | — |
| FR-07 Embeddings with model metadata | Must | M1 | TC-09, TC-10, TC-11 | — |
| FR-08 Index status and idempotent re-runs | Must | M1 | TC-12, TC-125 | — |
| FR-09 Import dependency map | Should | M4; cut (rung 7) | TC-13 | — |
| FR-10 Git history mining | Must | M1 | TC-16, TC-17 | — |
| FR-11 Bot filter | Must | M1 | TC-18 | — |
| FR-12 Degree of authorship | Must | M2 | TC-19, TC-20 | — |
| FR-13 Knowledge islands | Must | M2 | TC-21 | — |
| FR-14 Truck factor | Should | M3 | TC-22, TC-23, TC-106 | Truck-factor agreement with the aserg-ufmg tool |
| FR-15 Churn hotspots | Should | M4; restored, W4 | TC-24 | — |
| FR-16 Confidence warnings | Must | M2 | TC-25 | — |
| FR-17 Risk report | Must | M2 | TC-26 | — |
| FR-18 Hybrid retrieval | Must | M1 | TC-28, TC-29, TC-130, TC-137 | Retrieval hit rate on the development set |
| FR-19 Import-graph expansion | Could | M5, if pulled back; cut (rung 2) | TC-103 | Accuracy and citation validity with vs without expansion |
| FR-20 Structured claims | Must | M2 | TC-31, TC-32, TC-33, TC-34 | — |
| FR-21 Path and range check | Must | M2 | TC-35, TC-36, TC-45 | — |
| FR-22 Quote-in-span check | Must | M2 | TC-37, TC-38, TC-39, TC-40, TC-41, TC-42 | — |
| FR-23 Context check | Must | M2 | TC-43, TC-44 | — |
| FR-24 Verified answer result | Must | M2 | TC-47 | — |
| FR-25 Explicit refusal | Must | M2 | TC-48, TC-49, TC-50 | Correct-refusal and false-refusal rates |
| FR-26 Answer log | Must | M2 | TC-51 | — |
| FR-27 Handover pack | Should | M4; funded | TC-54, TC-55 | Pack quality on the peer-review rubric (T17, T18; W6) |
| FR-28 Open-question generation | Should | M4; funded | TC-56 | — |
| FR-29 Open-question tracking | Should | M4; funded | TC-57, TC-58 | — |
| FR-30 Pack review and versions | Should | M4; funded | TC-59 | — |
| FR-31 Freshness recheck | Should | M4; funded | TC-61 to TC-67, TC-118 | Stale-flag precision and recall on synthetic edits (T12) and on replayed history (T13); both W6 |
| FR-32 Headless CLI | Must | M2 | TC-68, TC-73a, TC-73b | — |
| FR-33 REST API | — | **Withdrawn (v2)** | TC-69 withdrawn | — |
| FR-34 Evaluation runner | Must | M2 | TC-96, TC-97 | All runner aggregates (validity, refusal, tokens, latency) |
| FR-35 Replay mode | Must | M2 | TC-98, TC-99, TC-128, TC-131 | — |
| FR-36 No-retrieval baseline and evaluation-only conditions | Should | M3 | TC-100, TC-132, TC-140 | No-retrieval baseline and ablations next to condition `cha`; C1 memorisation gap on the control set (07 CHA-44a and CHA-44b, W6; v2.2) |
| FR-37 Blind grading sheets | Should | M4 | TC-101 | Human-graded accuracy and citation support |
| FR-38 Validated faithfulness judge | Should | M5; restored, W6 | TC-102 | Judge scores with Cohen's kappa against human labels |
| FR-39 COBOL exploration on CardDemo | Could | M5, if pulled back; cut (rung 2) | TC-104 | Exploratory COBOL citation validity and accuracy |
| FR-40 Minimal Next.js UI | — | **Withdrawn (v2)** | TC-105 withdrawn | — |
| FR-41 Ask view | Must | M3 | TC-109 | — |
| FR-42 Open a citation | Must | M3 | TC-110, TC-111 | — |
| FR-43 Knowledge Risk tree | Must | M3 | TC-114 | — |
| FR-44 Open Questions tree | Should | M5; restored, W5 | TC-115 | — |
| FR-45 Status bar | Must | M3 | TC-116 | — |
| FR-46 Packs in the editor | Should | M4; funded | TC-117 | — |
| FR-47 Recheck on HEAD change | Should | M4; funded | TC-118 | — |
| FR-48 API key commands | Must | M3 | TC-119 | — |
| FR-49 Settings | Must | M3 | TC-10, TC-123 | — |
| FR-50 CLI parity | Must | M3 | TC-124 | — |
| NFR-01 Query latency | Should | M5 | None (evaluation only) | p50 and p95 end-to-end latency from `qa_log` |
| NFR-02 Indexing time and tested ceiling | Should | M3 | TC-15, TC-106 | Indexing time per stage |
| NFR-03 Token budget and cost | Should | M5 | TC-30 | Mean and p95 cost per question |
| NFR-04 Deterministic analysis | Must | M2 | TC-27 | — |
| NFR-05 Reproducible evaluation | Must | M2 | TC-93 | — |
| NFR-06 Single model module | Must | M2 | TC-90, TC-132 | — |
| NFR-07 Model IDs from configuration | Must | M2 | TC-91 | — |
| NFR-08 Lint, typecheck and dependency hygiene | Must | M0 | TC-92 | — |
| NFR-09 Offline parsing and setup | Must | M3 | TC-14, TC-95, TC-138 | — |
| NFR-10 Observability | Must | M2 | TC-15, TC-51, TC-94 | — |
| NFR-11 Model-call reliability | Must | M2 | TC-52, TC-53 | — |
| NFR-12 Citation validity target | Should | M3 | TC-99 | Raw citation validity before filtering; min–max over runs 1–3 by M5 (07 CHA-64, restored) |
| NFR-13 Refusal accuracy target | Should | M3 | TC-99 | Correct refusal and false refusal; min–max over runs 1–3 by M5 (07 CHA-64, restored) |
| NFR-14 Citation support target | Should | M5 | None (evaluation only) | Citation support rate on 50 human-labelled answers |
| NFR-15 Portability: one platform-neutral VSIX | Must | M3 | TC-136, TC-137, TC-138 | — |
| NFR-16 Activation | Must | M0 | TC-108 | — |
| NFR-17 Long work off the UI thread | Must | M3 | TC-125 | — |
| NFR-18 Brute-force vector ceiling | Must | M3 | TC-134 | Memory and p95 query time on the evaluation module |
| NFR-19 VSIX built in CI | Must | M3 | TC-135 | — |
| NFR-20 Webview accessibility basics | Must | M3 | TC-126 | — |
| SEC-01 Visibility gate | Must | M2 | TC-74 | — |
| SEC-02 Local model option | Should | M5; cut (rung 4, applied again in v2.2), reported as Not built; 07 CHA-55 is the first pull-back item | TC-75, TC-76 (not run at baseline; run only if CHA-55 is pulled back) | Evaluation rerun on the local provider, reported separately; Not run unless CHA-55 is pulled back |
| SEC-03 Secret redaction | Must | M2 | TC-77, TC-78, TC-79, TC-139 | Redaction recall on planted keys |
| SEC-04 Untrusted repository content | Must | M2 | TC-80, TC-81 | — |
| SEC-05 Validated, inert output | Must | M2 | TC-32, TC-82, TC-107, TC-113 | — |
| SEC-06 Input validation at trust boundaries | Must | M1 | TC-02, TC-45, TC-46, TC-67, TC-70, TC-106, TC-107, TC-111, TC-123 | — |
| SEC-07 No execution of repository content; hardened git | Must | M1 | TC-71, TC-72, TC-133 | — |
| SEC-08 Local data only; no listening port | Must | M2 | TC-127 | — |
| SEC-09 Purge | Must | M2 | TC-85 | — |
| SEC-10 Audit of outbound model traffic | Must | M2 | TC-86, TC-87 | — |
| SEC-11 Human review before sharing | Should | M4; funded | TC-60, TC-117 | — |
| SEC-12 Risk per file and module only | Must | M2 | TC-58, TC-88, TC-114 | — |
| SEC-13 Minimal author data | Must | M1 | TC-89 | — |
| SEC-14 Workspace Trust | Must | M3 | TC-120 | — |
| SEC-15 Webview CSP and text-only rendering | Must | M3 | TC-111, TC-112, TC-113 | — |
| SEC-16 Cloud-provider controls | Must | M3 | TC-121 | — |
| SEC-17 API key in SecretStorage only | Must | M3 | TC-87, TC-119, TC-129 | — |
| SEC-18 No telemetry | Must | M3 | TC-122 | — |

**Coverage summary.** Must: 61 of 61 requirements have at least one test case. Should: 21 of 23 have at least one test case; NFR-01 and NFR-14 are verified only by the evaluation metric shown. Could: 2 of 2 have a test case. Withdrawn: FR-33 and FR-40, with their TCs TC-69 and TC-105 withdrawn; TC-83 and TC-84 are withdrawn with SEC-08's port-binding clause.

---

## 10. Open items that affect testing

| ID | Item | Tests affected | Fallback if it fails |
|---|---|---|---|
| TQ-06 | Does Ollama's `/api/chat` enforce a JSON-schema object in `format`? ([Ollama structured outputs](https://docs.ollama.com/capabilities/structured-outputs), via WebFetch summary). Stays open while 07 CHA-55 is unscheduled (v2.2); resolved in CHA-55 only if it is pulled back | TC-75, TC-76 | Ajv still rejects bad output, so the result is a refusal with a reason (FR-20); report the rate |
| TQ-07 | Output dimension of the chosen Ollama embedding model. Stays open while 07 CHA-55 is unscheduled (v2.2); resolved in CHA-55 only if it is pulled back | TC-75 | Set `cha.embeddingDimension` to the model's size within the 1,536 cap |
| TQ-08 | The generation model's documented training cutoff, which selects the control repository (05 option B only). Resolved in 07 CHA-44a (W6 Wednesday–Thursday), before the timeboxed repository choice | TC-140 | 05 section 2.3's release-date fallback (the model's public release date plus the 3-month margin); if no public repository qualifies, TC-140 and C1 are Not run with the reason, and the memorisation confound is stated (07 R-11) |
| TQ-11 | Spike 1: FTS5 inside the extension host | TC-137; TC-08, TC-28 and every I or X test that searches | MiniSearch; TC-08 then checks MiniSearch's ranking |
| TQ-12 | Spike 2: grammars after bundling | TC-138; TC-04, TC-05, TC-14 | Line windows only; TC-04 and TC-05 marked Not run until fixed |
| TQ-13 | Spike 3: secretlint in the CJS bundle | TC-139; TC-77, TC-78 | A regex set with a stated ceiling |
| TQ-14 | Which git options stop repository-local configuration from running programs | TC-133, TC-72 | None: SEC-07 is a Must and is not traded for features |
| TQ-15 | Pins, including `@vscode/test-electron` 4.0.0 vs 2.4.x | Every X test; TC-93 | Stay on 2.4.x |
| TQ-16 | Exact `gemini-embedding-2` prefix strings | TC-09; all embedding cassettes | Freeze them as prefix version 1; any change re-records cassettes |
| TQ-17 | What happens to an active CHA when trust is granted or revoked during a session | TC-120 | Observe by hand at M3 and record |
| TQ-18 (06-a) | Whether tests can use the test accessor and the webview `snapshot` message (2.3), as specified in 04 (3.13.1 and 5.2) | TC-109, TC-111, TC-113, TC-126 | Pure-function tests of the message handler and renderer, plus a manual check at M3 acceptance. Week 3: confirmed on 1.151.1; the accessor exists only in `ExtensionMode.Test` |
| TQ-19 (06-b) | Replacing `vscode.window` prompt functions from tests | X tests with prompts | Answers injected through the accessor; the egress notice and purge confirmation are then checked by hand. Week 3: confirmed on 1.151.1 (quick picks, input boxes and messages) |
| TQ-20 (06-c) | Whether the test runner still runs when CHA is disabled in Restricted Mode | TC-120 | Untrusted part checked by hand at M3 acceptance. Week 3: this fallback applies, because `@vscode/test-electron` 2.5.2 always passes `--disable-workspace-trust` and VS Code does not disable an extension under development (2.2) |
| TQ-21 (06-d) | Keyboard events inside a webview from a test are not documented in the notes | TC-126 | The keyboard path is a manual Demo step (8.2 step 6), as NFR-20's acceptance criterion in 03 records |
| TQ-22 (06-e) | How to list a VSIX's contents in CI | TC-135, TC-136 | Decided in 07 CHA-85 (W4), the first issue that needs it (07 section 7, Week 0; was "at W0" in v2.0) |
| TQ-23 (06-f) | Whether `@vscode/test-cli` exposes a coverage flag | Extension-layer coverage | Reported as Not measured. Week 3: `@vscode/test-cli` 0.0.16 has a coverage option (read in its package, not tried); whether it measures the esbuild bundle is unverified |

The former local items 06-a to 06-f are recorded in 03 as TQ-18 to TQ-23; their old IDs stay in brackets.
