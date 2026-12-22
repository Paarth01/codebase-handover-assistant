# Software Requirements Specification

**Project:** Codebase Handover Assistant (CHA) · **Document:** 03 of the set in `docs/` · **Version:** 2.2, 22 December 2026 (v2.1 and v2.0: 22 December 2026; v1.0: 21 December 2026) · **Status:** baseline for M0 of the extension design; revised after the discovery interviews and the W0 spikes

> **Purpose.** This is an educational student project, written for learning and for software-engineering interview preparation. It is not a product, and nothing here is a business plan.

**Format.** The structure loosely follows ISO/IEC/IEEE 29148 (used as inspiration only), trimmed to what a short, one-person prototype needs.

## Version 2.2 — 22 December 2026

**Decision.** The student approved a swap in the v2.1 plan, recorded in [07_Project_Plan_and_Roadmap.md](07_Project_Plan_and_Roadmap.md) as DL-22: the contamination-control set (CHA-44, 4.5 h) is scheduled in W6, and the local provider via Ollama and its rerun (CHA-55, 3 h) is unscheduled. 07 takes the extra 1.5 h from its W6 Saturday buffer. Reason: the control set measures whether answers come from the model's memory of public code, a known threat (StackRepoQA's post-cutoff drop, cited in 01 and 05), and that matters more for honest evaluation results than the local-provider rerun. No requirement ID or priority changes, and no statement changes except SEC-16 (a)'s block message; milestones and dates are unchanged. Only SEC-02's status, that message, the contamination-control choice and timing notes change.

| Area | What changed |
|---|---|
| SEC-02 (6, 7) | Not built at baseline: 07 applies rung 4 again. `cha.provider: ollama` keeps its "not built" settings error, `llm.ts` keeps the provider switch point, and G6's local-model mitigation is design-only. The evaluation report states SEC-02 as Not built. CHA-55 is 07's first pull-back item, run only if buffer remains after W5. SEC-02 keeps its Should priority and its M5 milestone |
| Still shipped (6) | The per-workspace cloud block (SEC-16), secret redaction (SEC-03), the API key in SecretStorage (SEC-17) and the free-tier rule: no private code to Gemini's unpaid tier (SEC-01). While SEC-02 is not built, SEC-16's block message states that no local provider is available in this build, so CHA cannot answer in a cloud-blocked workspace (UC-09, 1a) |
| Contamination control (1.3, 2.3, 7, 10.2) | Scheduled in W6 as CHA-44a (training cutoff, public repository, questions, second-person verification, tag `control-v1-frozen`) and CHA-44b (index, `cha` and `no_retrieval` runs, blind grading, results), with the questions verified and frozen before any control run. 05's option B only: public code created after the generation model's documented training cutoff (TQ-08), or 05's release-date fallback, plus 05's margin. Option A, an unpublished project, is not available, because SEC-01 blocks private code on the unpaid tier and the local provider is not built. If no repository qualifies or no verified set exists, C1 is reported as Not run |
| Other local-provider text (1.3, 2.1–2.5, 3, 8, 9, 10.2) | The provider definition, context diagram, InfoSec row, operating environment, A-08, D-04, UC-09, the provider-side retention ceiling and G6's row now say that the local provider is not built at baseline. TQ-06 and TQ-07 stay open unless CHA-55 is pulled back; TQ-08 runs in CHA-44a |

## Version 2.1 — 22 December 2026

**Decision.** The student added a sixth build week, W6, which resolves decision DL-19 in [07_Project_Plan_and_Roadmap.md](07_Project_Plan_and_Roadmap.md) (recorded there as DL-21). The timeline is now W0–W6, and the required M5 falls at the end of W6. Milestone content is unchanged. No requirement ID, priority or statement changes; only milestones, weeks and dates do.

| Area | What changed |
|---|---|
| Timeline (1.3, 1.5, 7, 8) | W0–W6, with 07's example dates for a Monday 4 January 2027 start: M0 Fri 8 Jan (Sat 9 Jan overflow only), M1 Sat 16 Jan, M2 Sat 23 Jan, M3 Wed 3 Feb (in W4, because W3 cannot hold M3's 41.5 h), M4 Fri 12 Feb (W5), M5 Sat 20 Feb (end of W6, required). Could items are done only if time remains in W6 |
| Restored from 07's scope-cut ladder (DL-21) | FR-15 (rung 8) moves from M3 to M4, and FR-44 (rung 6) from M4 to M5, where 07 now builds and delivers them. FR-38 (rung 3) and SEC-02 (rung 4) are restored at M5. UC-01 step 7 and FR-50's acceptance criterion follow the moved milestones. *(Superseded by v2.2 for SEC-02: not built at baseline.)* |
| Fully funded (DL-21) | FR-27–FR-31, FR-46, FR-47 and SEC-11 keep M4 and are now built in W5 instead of from slack. Their metrics T12, T13, T17 and T18 (05) are scheduled in W6; repeat runs 2 and 3 for NFR-12 and NFR-13 are restored in W5 |
| Still cut at baseline (07, section 10) | FR-04 (rung 5) and FR-09 (rung 7) keep their milestones here and are reported as stated misses unless 07 pulls them back. The Could items FR-19 and FR-39 (rung 2) are not attempted. CHA-44, the contamination-control set (2.3), stays unscheduled. *(Superseded by v2.2: CHA-44 is scheduled in W6 as CHA-44a and CHA-44b.)* |

## Version 2.0 — 22 December 2026

**Decision.** CHA is now an all-in-one VS Code extension written in TypeScript, plus a headless Node CLI (`cha`) over the same core modules for the M2 cut, evaluation and CI. The student chose this on 22 December 2026 over the recommended thin-client option (a TypeScript extension over the existing Python backend). Version 1.0 designed a Python CLI, a FastAPI REST API and PostgreSQL with pgvector in Docker. None of that remains: no Docker, Python, PostgreSQL, FastAPI or Next.js. The extension replaces the old stretch UI and becomes the main interface after the M2 CLI cut. Week 5 is now required. *(Superseded by v2.1: M5 at the end of W6.)*

| Area | What changed |
|---|---|
| Carried over in substance | Gaps G1–G9; the citation validator algorithm; DOA ownership and truck factor (Avelino et al.); knowledge islands; churn hotspots; the pack template and open-question rules; freshness statuses `valid`, `moved` and `stale`; the evaluation targets; the security principles; the MoSCoW priority of every carried-over requirement |
| Priority semantics (1.5, 7) | Must now means *required for project success*. A new **MS** (milestone) column gives M0–M5. The minimum viable cut is every Must with milestone M2 or earlier (CLI only). Extension-UI Musts land at M3. M5 (end of W5) is required; there is no optional buffer. *(Superseded by v2.1: M5 at the end of W6.)* Every requirement's milestone was re-planned to the v2 timeline |
| Withdrawn | FR-33 (REST API) and FR-40 (Next.js UI); constraints C-01, C-02, C-03 and C-12; technical questions TQ-02 to TQ-05. SEC-08's 127.0.0.1 port-binding clause is withdrawn; SEC-08 now requires that CHA opens no listening port |
| Changed | FR-01–FR-04, FR-06–FR-08, FR-10, FR-17, FR-18, FR-20, FR-22, FR-24, FR-25, FR-27, FR-29–FR-32, FR-34–FR-36, FR-38, FR-39; NFR-01, NFR-03–NFR-09, NFR-11; SEC-01–SEC-03, SEC-05–SEC-13; UC-01–UC-10; C-04–C-09, C-11, C-14; A-03, A-08; D-02, D-03; TQ-06, TQ-07, TQ-09; the *Affects* column of several DQs, and DQ-09's wording (now names IDE assistants) |
| New | FR-41–FR-50 (extension views, commands, settings, CLI parity); NFR-15–NFR-20 (portability, activation, responsiveness, vector ceiling, VSIX in CI, webview accessibility); SEC-14–SEC-18 (Workspace Trust, webview CSP, cloud-provider controls, SecretStorage, no telemetry); UC-11–UC-13; C-16–C-21; A-09; D-07; TQ-11–TQ-23 (TQ-18–TQ-23 record 06's open test items 06-a to 06-f) |
| Sources | TypeScript, VS Code and library facts now come from the 22 December 2026 research notes on the extension pivot. Links to Python-stack sources (PyPI, pgvector, PostgreSQL, FastAPI) were removed together with the requirements that used them |

---

## 1. Introduction

### 1.1 Purpose

This document states what CHA must do (functional requirements), how well it must do it (non-functional requirements) and the security and privacy rules it must follow. Each requirement comes with an acceptance criterion that decides whether it is met. [04_Architecture_and_Design.md](04_Architecture_and_Design.md), [05_Evaluation_Plan.md](05_Evaluation_Plan.md), [06_Test_Plan.md](06_Test_Plan.md) and [07_Project_Plan_and_Roadmap.md](07_Project_Plan_and_Roadmap.md) all trace back to it. Every requirement traces to a gap G1–G9 defined in [01_Prior_Art_and_Gap_Analysis.md](01_Prior_Art_and_Gap_Analysis.md), or says that it does not.

It is written for three readers: the developer, peer reviewers, and interviewers who want to see how requirements turn into tests.

### 1.2 Scope

**CHA in one line.** CHA helps an engineer who inherits an unfamiliar repository, inside VS Code. It gives answers backed by verified file:line evidence, or refuses explicitly. It shows where knowledge is concentrated (ownership, truck factor, knowledge islands). It packages this as a human-reviewed handover pack per module, with open questions for the outgoing team.

| In scope | Stretch (Could) | Out of scope (Won't; see section 8) |
|---|---|---|
| Java repositories first, then Python | COBOL on AWS CardDemo (FR-39) | Modifying or generating code; writing into the repository's working tree |
| Public open-source repositories only | Import-graph expansion of retrieval (FR-19) | Multiple repositories or a whole estate |
| One repository at a pinned commit SHA per snapshot | | Docker, Python, PostgreSQL, a REST API, a web UI (the v1 design) |
| A VS Code extension (main interface from M3) and a headless Node CLI (M2 cut, evaluation, CI) | | A chat participant; `vscode.lm` in the core; Marketplace publishing |
| Markdown handover packs opened in the editor | | Line blame, heatmaps and commit graphs (GitLens already offers them) |
| One platform-neutral VSIX attached to a GitHub release | | Slack, Jira or Confluence ingestion; authentication; multi-tenancy; production deployment |

**How success is judged.** The measures belong to [05_Evaluation_Plan.md](05_Evaluation_Plan.md). The primary measure is time-to-correct-answer and accuracy in a counterbalanced within-subjects peer study modelled on GILT ([Nam et al.](https://arxiv.org/html/2307.08177v3), full text). It has 6–10 participants and runs entirely in VS Code, with three conditions:

1. VS Code's built-in search only, with CHA disabled;
2. an LLM without retrieval, through `eval/study_chat.ts` in the integrated terminal (this keeps unvalidated model output out of the extension, SEC-05);
3. the CHA extension.

A 30–60 minute qualitative hands-on comparison on 5–10 questions against freely available IDE assistants adds context. One example is Gemini Code Assist, which its Marketplace listing shows as free ([Marketplace: Gemini Code Assist](https://marketplace.visualstudio.com/items?itemName=Google.geminicodeassist)). Copilot or Claude Code are included only if the student already has access. Only observed behaviour is recorded. Section 5 restates the secondary quality targets as proposed values.

### 1.3 Definitions and acronyms

| Term | Meaning in this document |
|---|---|
| Snapshot (`repo_id`) | One repository indexed at one pinned commit SHA with one embedding model (name, dimension and prefix version); one `repos` row in that repository's SQLite file. Indexing at another SHA or with another embedding model creates a new snapshot. |
| Pinned SHA | The full 40-character commit hash a snapshot is built from. Every citation and risk figure refers to it. In the extension it is HEAD at the moment of indexing, resolved to the full hash. |
| Chunk | A contiguous line range of one file, stored for retrieval. It is either a *symbol chunk* (a type, method or function) or a *line window*. |
| Hybrid retrieval, RRF | Running an FTS5 BM25 query and a brute-force cosine query over the stored vectors, then merging the two rankings with Reciprocal Rank Fusion. |
| Claim | One statement in an answer, with 1–3 citations (proposed). Each citation is a path, a start line, an end line and a short verbatim quote. A claim survives only if all its citations pass. |
| Validator | `src/core/validator.ts`, the deterministic check applied to each citation (FR-21 to FR-23). It re-reads the cited bytes with `git show <sha>:<path>`. |
| Unsupported claim | A claim removed because it broke the schema or one of its citations failed a check. It is shown separately, with the reason. |
| Refusal | The answer "Not found in the codebase at commit `<sha>`", given when no claim survives the checks. |
| DOA | Degree of authorship: Avelino et al.'s measure of a developer's authorship of a file ([Avelino et al.](https://arxiv.org/abs/1604.06766), full text). |
| Truck factor | The number of top authors that Avelino et al.'s greedy algorithm removes before the remaining authors cover fewer than 50% of files. It is an estimate: exact minimisation is NP-hard ([Ferreira et al.](https://homepages.dcc.ufmg.br/~mtov/pub/2017-icpc.pdf), full text). |
| Knowledge island | A file with exactly one DOA author, meaning code that only one developer knows, in CodeScene's terms ([CodeScene](https://codescene.io/docs/guides/social/knowledge-distribution.html)). |
| Churn hotspot | A file ranked high by its number of revisions, with size used to break ties. |
| Module | A directory prefix of the repository. By default it is each directory one level below a configured module root (`cha.moduleRoot` or `--module-root`, proposed); the user can supply an explicit list instead. How KT teams divide an application into modules is an open discovery question (DQ-01). |
| Handover pack | A Markdown document for one module, with a cited summary, dependencies, a risk table and open questions. It is opened in the editor and stays a draft until a human approves it. |
| Open question | A question for the outgoing expert, created from a refusal or from a high-risk file. Its status is `open`, `answered`, `escalated` or `dropped`. |
| Valid / moved / stale | The result of re-checking a stored citation at a newer SHA (FR-31, FR-47): the normalised quote occurs exactly once in the file, at the lines recorded at validation (`valid`); exactly once at other lines (`moved`, with the range shifted by the quote's displacement); or otherwise, including several occurrences (`stale`, with a reason). |
| Provider | The model backend behind `src/core/llm.ts`: the Gemini API (shown as *cloud*) or Ollama (shown as *local*; not built at baseline, SEC-02). |
| Unpaid / paid tier | Gemini API service tiers, which have different data-use terms ([Gemini API terms](https://aistudio.google.com/docs/terms)). |
| Visibility | A per-repository attribute declared at the first indexing: `public` or `private`. |
| Cassette | A recorded model request and response, stored as JSON at the `llm.ts` boundary and keyed by a hash of provider, model, canonical request and schema. CI replays cassettes, so tests need no API key. |
| Live / record / replay mode | The value of `CHA_LLM_MODE`: call the provider; call it and write cassettes; or answer only from cassettes, failing on a miss. |
| Contamination-control repository | Code the model cannot have memorised: an unpublished project used with the owner's permission, or code committed after the model's documented training cutoff. CHA uses only the second: public post-cutoff code (2.3; 05, section 2.3, option B). |
| Extension host | The Node.js process in which VS Code runs extensions. |
| Extension Development Host | A VS Code instance launched to run an extension under development or under test. |
| Workspace Trust, Restricted Mode | VS Code's handling of folders the user has not trusted. An extension that declares no support for untrusted workspaces is disabled in Restricted Mode ([Workspace Trust guide](https://code.visualstudio.com/api/extension-guides/workspace-trust)). |
| Command palette | VS Code's command list. CHA's commands are prefixed `CHA:`. |
| Ask view | CHA's WebviewView for questions and answers (FR-41). |
| Knowledge Risk tree, Open Questions tree | CHA's two TreeViews (FR-43, FR-44). |
| SecretStorage | VS Code's per-extension secret store, `context.secrets` ([@types/vscode 1.150.0](https://unpkg.com/@types/vscode@1.150.0/index.d.ts)). |
| VSIX | The packaged extension file that `vsce package` produces ([Publishing Extensions](https://code.visualstudio.com/api/working-with-extensions/publishing-extension)). |
| Headless CLI | `cha`, a Node program (`src/cli/cha.ts`) over the same core modules, with no `vscode` import. |
| CSP | The webview's Content Security Policy. |
| FTS5, BM25 | SQLite's full-text search extension and its ranking function. |
| KT, KT lead, SME | Knowledge transfer; the incoming lead who plans it; subject-matter expert. |
| FR, NFR, SEC, UC | Functional, non-functional, and security/privacy requirement; use case. |
| G1–G9 | Gap IDs defined in 01. |
| M0–M5, W0–W6 | Milestones and weeks from [07_Project_Plan_and_Roadmap.md](07_Project_Plan_and_Roadmap.md). M2 (end of W2) is the minimum viable cut, CLI only. M5 (end of W6) is required. |
| MoSCoW | Must, Should, Could, Won't. |
| OWASP LLM01 | Prompt injection, first in the OWASP Top 10 for LLM applications, 2025 edition ([OWASP](https://genai.owasp.org/llmrisk/llm01-prompt-injection/)). |
| JTBD | Job-to-be-done. |

### 1.4 References

| Document | Role for this SRS |
|---|---|
| [01_Prior_Art_and_Gap_Analysis.md](01_Prior_Art_and_Gap_Analysis.md) | Defines G1–G9 and the evidence behind them |
| [02_Discovery_Interview_Guide.md](02_Discovery_Interview_Guide.md) | Tests the roles and jobs-to-be-done in 2.2 and the questions in section 10 |
| [04_Architecture_and_Design.md](04_Architecture_and_Design.md) | How the requirements are met, plus the ADRs, including those that supersede v1's |
| [05_Evaluation_Plan.md](05_Evaluation_Plan.md) | Metrics, protocols and the authoritative targets for requirements verified by evaluation |
| [06_Test_Plan.md](06_Test_Plan.md) | Test cases for requirements verified by test, including the fixture repositories |
| [07_Project_Plan_and_Roadmap.md](07_Project_Plan_and_Roadmap.md) | Milestones M0–M5, dates and the scope-cut ladder |
| [README.md](../README.md) | Setup and usage |
| [00_Industry_Problem_and_Solution.md](00_Industry_Problem_and_Solution.md) | Earlier report: problem framing, first design and proposed targets |
| Research notes | Working files kept outside this repository. The 22 December 2026 notes on the extension pivot are authoritative for TypeScript, VS Code and library facts. Every external claim below links to the URL the notes cite |

### 1.5 Conventions

- **Requirement attributes.** Every requirement has an ID and a short title. It also has a statement ("The system shall …"), a rationale, a MoSCoW priority and a milestone. Finally, it lists the gap IDs it addresses, an acceptance criterion (Given/When/Then, or measurable) and a verification method.
- **Priority.**
  - **Must**: required for project success. Musts with milestone M0–M2 form the minimum viable cut (CLI). Musts with milestone M3 form extension v1.
  - **Should**: planned at its milestone, but cut before any Must if 07's scope-cut ladder is used.
  - **Could**: stretch. Done only if time remains in W6; otherwise reported as Not attempted (07, rung 2).
  - **Won't**: out of scope this time (section 8).
  - Requirements carried over from v1 keep their v1 priority.
- **Milestone (MS).** The milestone at which the requirement is first satisfied. 07 owns the dates. For a requirement with milestone M1 or M2, its Test, Inspection and CLI parts are due at that milestone; its Ext test parts are due at M3, when the extension commands exist (06, section 6).
- **Withdrawn (v2).** A requirement that no longer applies keeps its ID, with a one-line reason. IDs are never renumbered; new items take the next free number.
- **Verification.**
  - *Test*: an automated Vitest test of `src/core/` or of the CLI, usually against the fixture repositories that `test/fixtures` builds by script. The fixtures contain known authors, a rename, a bot commit, an alias pair, seeded fake secrets, a `.env` file and a `.pem` file, prompt-injection text, a vendored folder, a binary file, an oversized file and a symlink entry.
  - *Ext test*: a Mocha test in the Extension Development Host through `@vscode/test-cli`. On the Linux CI runner it runs under `xvfb-run`.
  - *Evaluation*: an `eval/` run or the peer study, as defined in 05.
  - *Inspection*: review of code, the extension manifest, configuration or an output schema.
  - *Demo*: shown live or recorded.
- **Numbers.** Every threshold, target, limit or size chosen for CHA is marked *(proposed)* or *(assumed)*. These are design choices, not facts. 05 may revise the evaluation targets.
- **Evidence labels** follow 01:
  - *full text*: read in full;
  - *abstract*: abstract only;
  - *snippet*: seen only in a search-result summary;
  - *vendor claim*: a firm's statement about its own product;
  - *secondary*: reported by another source;
  - *via WebFetch summary*: read through a summarising fetch tool, so recheck exact strings before freezing them;
  - *local test*: a script the student ran on the development laptop, recorded in the research notes (one machine; indicative only);
  - *tarball inspection*: read from a published npm package's files, without running them;
  - *not documented*: the pages read do not mention it. This does not mean the capability is absent.

---

## 2. Overall description

### 2.1 Product perspective

CHA is a self-contained, single-user VS Code extension plus a headless CLI, running on one machine. It needs no server, container or database service, and it opens no network port. It does not replace an IDE, code search or a coding assistant. It adds three things that the surveyed tools do not document together (01, section 7):

- citations checked deterministically, with explicit refusal;
- git-derived knowledge risk shown next to the answers;
- a reviewed handover pack with open questions for the outgoing team.

```mermaid
flowchart LR
    subgraph People
        E["Incoming engineer"]
        K["KT lead"]
        S["InfoSec reviewer"]
        V["Evaluator and CI"]
    end
    subgraph HOST["VS Code extension host (Node 24)"]
        EXT["src/extension: commands, Ask view, Knowledge Risk and Open Questions trees, status bar, SecretStorage, HEAD-change hook"]
    end
    E --> EXT
    K --> EXT
    S --> EXT
    V --> CLI["cha headless CLI (Node 24 LTS)"]
    EXT --> CORE["src/core, no vscode import: ingest, gitmine, analysis, retrieval, answer, validator, pack, redact, store, llm"]
    CLI --> CORE
    CORE --> DB[("One SQLite file per repository: node:sqlite, FTS5, Float32 BLOBs")]
    CORE --> GIT["git CLI via execFile, no shell"]
    GIT --> REPO["Local clone, read at the pinned SHA"]
    CORE --> LLM["llm.ts: embed, generateJson"]
    LLM -->|"redacted, wrapped text (cloud)"| GEM["Gemini API"]
    LLM -.->|"local (SEC-02, not built at baseline)"| OLL["Ollama on 127.0.0.1"]
    CI["GitHub Actions: ci.yml replays cassettes and builds the VSIX; eval-live.yml uses a secret"] -.-> CLI
```

Three design rules shape every requirement:

1. Roughly half the value comes from deterministic analysis that needs no model (00_Industry_Problem_and_Solution.md, section 5).
2. Every generated claim must point to code that a validator can check (same source).
3. The simplest design that works: platform and standard-library features before new code or dependencies, one datastore, one model module, and deliberate simplifications marked with their ceiling and upgrade path (C-14). Input validation, security and data-loss prevention are never simplified away.

### 2.2 User roles and jobs-to-be-done

> **Status: unvalidated hypotheses.** Every row below is inferred from the KT practice notes and from 01, section 2.3. No practitioner has confirmed any of them. They remain hypotheses until the 3–5 interviews in [02_Discovery_Interview_Guide.md](02_Discovery_Interview_Guide.md) are done. Section 10 lists the requirements that depend on them.

| Role | Job-to-be-done (hypothesis) | What CHA offers | Main use cases | Basis |
|---|---|---|---|---|
| Incoming engineer (fresher or lateral) | Find where X happens and why, without waiting for a KT session or a mentor | Cited answers or an explicit refusal in the Ask view; one click to the cited lines; per-module packs | UC-02, UC-03, UC-11; reads UC-05 output | Missing documentation strongly slowed new hires' first check-in in 5 of 7 Microsoft product groups, and mentors helped ([Rastogi et al.](https://thomas-zimmermann.com/publications/files/rastogi-esem-2015.pdf), full text); inference |
| Incoming KT lead / transition manager | See which modules are high-risk, plan sessions, report coverage | Knowledge Risk tree, packs, open-question counts by status | UC-01, UC-04 to UC-07 | Inference |
| Outgoing expert (incumbent) | Spend scarce remaining hours on the questions that matter | Specific, code-linked open questions, ordered by risk | UC-06 | Incumbent experts have a double role and limited availability ([Olzmann et al.](https://www.researchgate.net/profile/Matthias-Olzmann/publication/268167433_A_New_Conceptual_and_Operational_Framework_for_the_Switching_of_IT_Outsourcing_Providers/links/547cad130cf2cfe203c1fa67/A-New-Conceptual-and-Operational-Framework-for-the-Switching-of-IT-Outsourcing-Providers.pdf), snippet); inference |
| Client application owner (sign-off) | See evidence that the incoming team understands each module before accepting it | Reviewed packs and answered vs open question counts; never a sign-off decision | Reads UC-05 and UC-06 output | The client accepts KT per process once reverse shadowing has passed ([Trupeer](https://www.trupeer.ai/blog/vendor-to-vendor-transition), vendor blog, snippet); inference |
| Delivery manager | Spot ramp-up or KT risk early | A residual-risk view per module (risk tree plus open questions) | UC-04 | Inference (00_Industry_Problem_and_Solution.md, section 4) |
| InfoSec reviewer | Make sure client code does not leak and that tool use is auditable | Visibility gate, per-workspace cloud block, local model (designed; not built at baseline, SEC-02), redaction, Workspace Trust, key in SecretStorage, purge, audit log | UC-09, UC-10, UC-12, UC-13 | [Gemini API terms](https://aistudio.google.com/docs/terms); [OWASP LLM01](https://genai.owasp.org/llmrisk/llm01-prompt-injection/) |

The project developer, acting as evaluator, runs UC-08 through the headless CLI. That is a project role, not a user role.

### 2.3 Operating environment

| Element | Environment |
|---|---|
| Editor | VS Code 1.150 or later (`engines.vscode` `^1.150.0`, typed against `@types/vscode` 1.150.0) on Windows, macOS and Linux desktops. The current stable release is 1.151, December 2026 ([VS Code Updates](https://code.visualstudio.com/updates)). Verified targets: Windows 11 (development laptop) and Ubuntu (CI runner, under `xvfb-run`). macOS is not verified. VS Code for the Web and remote extension hosts are out of scope (section 8). |
| Extension host | Node 24.x. The manifest of VS Code 1.151.1 lists Electron 43.8.13 with Node 24.22.3 ([cgmanifest.json @1.151.1](https://github.com/microsoft/vscode/blob/1.151.1/cgmanifest.json)). VS Code `main` targets Electron 45.8.2, which ships Node 24.24.0 ([vscode package.json](https://raw.githubusercontent.com/microsoft/vscode/main/package.json); [Electron releases.json](https://releases.electronjs.org/releases.json)). `node:sqlite` is built in: unflagged since Node 22.13 and a release candidate since 24.15 ([Node.js v24 sqlite docs](https://nodejs.org/docs/latest-v24.x/api/sqlite.html)). |
| Headless CLI | Node 24 LTS (recommended, to match the extension host). The effective floor is Node 22.18, the highest engine floor among planned dependencies: secretlint 15.1.0 requires 22.18.0 or later ([secretlint README](https://github.com/secretlint/secretlint)), and `node:sqlite` needs 22.13 or later to run unflagged. |
| Packaging | One platform-neutral VSIX with no native modules (NFR-15). Installed with `code --install-extension` or *Install from VSIX* ([Publishing Extensions](https://code.visualstudio.com/api/working-with-extensions/publishing-extension)). Attached to a GitHub release; not published to the Marketplace. |
| Git | The system `git` binary. CHA does not clone: the user clones the repository and opens it as a workspace folder, or passes its path to the CLI. |
| Network | Outbound HTTPS goes only to the Gemini API, and only when the cloud provider is selected and allowed (SEC-01, SEC-16). The local provider is Ollama on the loopback address (SEC-02, not built at baseline; 07, DL-22); the Ollama JS client's default host is `http://127.0.0.1:11434` ([ollama README](https://unpkg.com/ollama@0.6.4/README.md)). CHA opens no listening port (SEC-08) and sends no telemetry (SEC-18). |
| Local model (optional) | Not built at baseline (SEC-02; 07, rung 4 and DL-22): until 07 pulls CHA-55 back, `cha.provider: ollama` stops with a "not built" settings error. When built: Ollama on the host, called with plain `fetch` from `llm.ts`: `/api/chat` with `format` set to the JSON schema, and `/api/embed`. The Ollama docs describe passing a JSON schema in `format` ([Ollama structured outputs](https://docs.ollama.com/capabilities/structured-outputs), via WebFetch summary). Whether the server enforces a schema *object* is not verified (TQ-06). The notes do not document RAM needs per model. |
| Storage | One SQLite file per indexed repository under the extension's `globalStorageUri` ([@types/vscode 1.150.0](https://unpkg.com/@types/vscode@1.150.0/index.d.ts)); the CLI takes `--db <path>`. Pack drafts live in a folder next to that file, never in the working tree. |
| CI | A GitHub Actions Ubuntu runner with no service containers. Extension tests run under `xvfb-run -a`, as in the VS Code CI guide ([Continuous Integration](https://code.visualstudio.com/api/working-with-extensions/continuous-integration)). |

**Target repositories** (unchanged from v1)

| Purpose | Repository | Notes |
|---|---|---|
| Development | [Spring PetClinic](https://github.com/spring-projects/spring-petclinic) | Apache-2.0, about 1,056 commits and 162 contributors. Small and probably memorised by LLMs (an inference in the notes), so it is never used for headline results. |
| Evaluation | One module of [OpenMRS core](https://github.com/openmrs/openmrs-core) or [Apache OFBiz](https://github.com/apache/ofbiz-framework) | About 13,380 and 30,945 commits respectively. OFBiz's GitHub repository was created in 2017, so its history may include an imported log (an inference in the notes). |
| Contamination control | Public code whose files were all created after the chosen generation model's documented training cutoff, or its release date if no cutoff is documented (the release-date fallback), plus a 3-month margin (05, section 2.3, option B; both proposed), and nothing else. Option A, an unpublished project, is not available at baseline: SEC-01 blocks private code on the unpaid tier, and the local provider (SEC-02) is not built (07, DL-22). | Chosen with TQ-08 in CHA-44a and run in CHA-44b, both scheduled in W6 since v2.2 (07, DL-22). The questions are verified by a second person and tagged `control-v1-frozen` before any control run; nothing indexes or runs CHA on the repository before then. Indexed with visibility `public` (SEC-01). If no repository qualifies or no verified set exists, C1 is reported as Not run. |
| COBOL stretch | [AWS CardDemo](https://github.com/aws-samples/aws-mainframe-modernization-carddemo) | About 32 commits and 7 contributors. Used for Q&A and dependency mapping only. |

### 2.4 Design and implementation constraints

| ID | Constraint | Source |
|---|---|---|
| C-01 | **Withdrawn (v2).** Python 3.12 runtime. Replaced by C-16 and C-17. | — |
| C-02 | **Withdrawn (v2).** Exact FastAPI pin. There is no REST API (FR-33 withdrawn). | — |
| C-03 | **Withdrawn (v2).** PostgreSQL with pgvector. Replaced by C-17 (`node:sqlite`). | — |
| C-04 | **Hybrid retrieval in SQLite.** FTS5 BM25 over chunk text plus split identifier tokens, plus a brute-force cosine top-k over one contiguous `Float32Array`, fused with RRF, k = 60 (proposed). Node's SQLite build files enable FTS5 in both build systems, and a local test ran `bm25()` on Node 22.23.1. FTS5 has not yet been observed inside VS Code (TQ-11). | [sqlite.gyp](https://raw.githubusercontent.com/nodejs/node/main/deps/sqlite/sqlite.gyp); [unofficial.gni](https://raw.githubusercontent.com/nodejs/node/main/deps/sqlite/unofficial.gni); local test |
| C-05 | **Parsing with web-tree-sitter 0.27.3 and vendored, pinned grammar `.wasm` files**: tree-sitter-java 0.23.5 and tree-sitter-python 0.25.0, both loaded in a local test. web-tree-sitter 0.25 and later support parser ABI 13–15. The `tree-sitter-wasms` bundle failed to load in 0.27.3 (local test) and is not used. | [npm web-tree-sitter](https://registry.npmjs.org/web-tree-sitter/latest); [binding_web README](https://github.com/tree-sitter/tree-sitter/tree/master/lib/binding_web); [npm tree-sitter-java](https://registry.npmjs.org/tree-sitter-java/latest); [npm tree-sitter-python](https://registry.npmjs.org/tree-sitter-python/latest); [npm tree-sitter-wasms](https://registry.npmjs.org/tree-sitter-wasms/latest) |
| C-06 | **Git runs through the git CLI** with `execFile` or `spawn` and argument arrays (SEC-07). Not used as the data source: the VS Code Git extension API, whose `LogOptions` have no numstat and no follow option; and isomorphic-git, whose log docs mention neither mailmap nor numstat. | [git.d.ts](https://raw.githubusercontent.com/microsoft/vscode/main/extensions/git/src/api/git.d.ts); [isomorphic-git log docs](https://isomorphic-git.org/docs/en/log) |
| C-07 | **One model module**, `src/core/llm.ts`, exposing only `embed(texts)` and `generateJson(prompt, schema)`.<br>• Gemini through `@google/genai` 3.12.0: `ai.models.generateContent` with `responseMimeType` `application/json` plus `responseJsonSchema`, and `ai.models.embedContent` with `outputDimensionality`.<br>• The SDK README recommends the Interactions API for new work and says `generateContent` remains fully supported. CHA uses `generateContent` because its stateless requests are easy to hash for cassettes.<br>• Ollama through plain `fetch`; no Ollama client package.<br>• Provider and model IDs come from settings (FR-49). | [@google/genai README](https://unpkg.com/@google/genai@3.12.0/README.md); [node.d.ts](https://unpkg.com/@google/genai@3.12.0/dist/node/node.d.ts), tarball inspection |
| C-08 | **Gemini embeddings** (`gemini-embedding-2`):<br>• 3,072 dimensions by default; `outputDimensionality` accepts 128–3,072, with 768, 1,536 and 3,072 recommended; reduced sizes are auto-normalised;<br>• no `task_type`: query-side and document-side prompt prefixes instead;<br>• several parts inside one `Content` produce one aggregated embedding;<br>• its embedding space is incompatible with `gemini-embedding-001`'s, so a model change means re-embedding. | [AI Studio embeddings](https://aistudio.google.com/docs/embeddings), via WebFetch summary |
| C-09 | **Ollama.** The native API takes a JSON schema in `format`. The JS client's types allow `format` to be a string or an object, while its README documents a string. CHA calls the server with plain `fetch`. Schema-object enforcement is unverified (TQ-06). | [Ollama structured outputs](https://docs.ollama.com/capabilities/structured-outputs), via WebFetch summary; [ollama README](https://unpkg.com/ollama@0.6.4/README.md) |
| C-10 | **Provider data terms.** Gemini's unpaid tier may use inputs to improve products and allows human review. The paid tier logs prompts for 55 days for abuse monitoring. | [Gemini API terms](https://aistudio.google.com/docs/terms); [Gemini usage policies](https://aistudio.google.com/docs/usage-policies) |
| C-11 | **CI** runs on GitHub Actions. Fork-triggered runs receive no secrets. Cassettes are recorded at the `llm.ts` boundary, so no HTTP-mocking library is used: MSW's Node docs describe no record-to-fixture feature, and Polly.js was last published on 2023-07-20. | [GitHub Docs](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets), via WebFetch summary; [MSW Node docs](https://mswjs.io/docs/integrations/node), snippet; [npm @pollyjs/core](https://registry.npmjs.org/@pollyjs/core) |
| C-12 | **Withdrawn (v2).** DeepEval (Python) as the judge. Replaced by a rubric judge through `llm.ts` (FR-38). | — |
| C-13 | **Truck-factor oracle**: aserg-ufmg/Truck-Factor (Java with Maven, plus shell scripts; last pushed March 2024). It is used only for validation and never shipped. It does not implement module-level calculation. | [Truck-Factor README](https://github.com/aserg-ufmg/Truck-Factor) |
| C-14 | **Engineering rules (project decisions):**<br>• plain SQL in `store.ts` over `node:sqlite`, with no ORM;<br>• no agent framework, no separate vector database, no native modules;<br>• no plugin systems, factories or interfaces with a single implementation;<br>• ESLint flat config with typescript-eslint, and `tsc` in strict mode;<br>• no Docker;<br>• deliberate simplifications marked with their ceiling and upgrade path. | Design spine; 01, section 6 |
| C-15 | **Data rule**: only public open-source repositories are used in the prototype, and no client code is used anywhere. | 01, G6 |
| C-16 | **VS Code runtime**: `engines.vscode` `^1.150.0` and `@types/vscode` 1.150.0 (published 2026-12-10); the extension host runs Node 24.x (2.3). | [npm @types/vscode](https://www.npmjs.com/package/@types/vscode) |
| C-17 | **`node:sqlite`.** The Node 24 docs describe a synchronous `DatabaseSync` API; loading SQLite extensions needs `allowExtension: true`, which CHA never sets. The Node 26 docs rename the class `Database` and keep `DatabaseSync` as a deprecated alias, so `store.ts` uses whichever exists (a local test on Node 22.23.1 found only `DatabaseSync`). | [Node.js v24 sqlite docs](https://nodejs.org/docs/latest-v24.x/api/sqlite.html); [Node.js sqlite docs](https://nodejs.org/api/sqlite.html) |
| C-18 | **TypeScript 6.0.3, pinned exactly.** typescript-eslint 8.77.0 declares a TypeScript peer range of 4.8.4 up to (not including) 6.1.0, while npm's latest TypeScript is 7.1.2. | [npm @typescript-eslint/parser](https://registry.npmjs.org/@typescript-eslint/parser/latest); [npm typescript](https://registry.npmjs.org/typescript) |
| C-19 | **Core/extension split.** `src/core/` has zero `vscode` imports, enforced by an ESLint `no-restricted-imports` rule. Only `src/extension/` imports `vscode`, so the CLI, unit tests and evaluation run in plain Node. | Design spine |
| C-20 | **Not used:**<br>• the Chat Participant API, which the VS Code docs now mark as deprecated;<br>• `vscode.lm` in the core: Copilot's models need user consent through a dialog, and the guide advises against a hard Copilot dependency and against using the API in integration tests. | [Chat Participant API guide](https://code.visualstudio.com/api/extension-guides/ai/chat); [Language Model API guide](https://code.visualstudio.com/api/extension-guides/ai/language-model) |
| C-21 | **Build and test pins** (re-verified at W0, TQ-15):<br>• esbuild 0.28.2 with three entries: extension (`cjs`, `node`, `vscode` external), CLI (`node`) and webview (`browser`);<br>• `@vscode/vsce` 4.1.1;<br>• `@vscode/test-cli` 0.0.16; `@vscode/test-electron` pinned at W0, because 4.0.0 needs Node 24.5 or later on the machine that launches tests and VS Code's own repository still uses `^2.4.0`;<br>• vitest 5.1.2; secretlint 15.1.0 with preset-recommend 13.1.0; Ajv pinned at W0. | [Bundling Extensions](https://code.visualstudio.com/api/working-with-extensions/bundling-extension); [npm esbuild](https://www.npmjs.com/package/esbuild); [npm @vscode/vsce](https://www.npmjs.com/package/@vscode/vsce); [npm @vscode/test-cli](https://www.npmjs.com/package/@vscode/test-cli); [npm @vscode/test-electron](https://registry.npmjs.org/@vscode/test-electron); [package.json @1.151.1](https://github.com/microsoft/vscode/blob/1.151.1/package.json); [npm vitest](https://registry.npmjs.org/vitest); [npm secretlint](https://registry.npmjs.org/secretlint/latest) |

### 2.5 Assumptions and dependencies

**Assumptions**

| ID | Assumption | If wrong |
|---|---|---|
| A-01 | Public open-source repositories resemble client codebases closely enough to be informative (00_Industry_Problem_and_Solution.md, section 9). | Results transfer poorly to services projects |
| A-02 | Student peers approximate incoming engineers well enough to give early evidence. | Peer-study results are weaker evidence |
| A-03 | The roles and jobs-to-be-done in 2.2 are realistic. | Pack and open-question requirements (FR-27 to FR-30, FR-44, FR-46) need rework after 02 |
| A-04 | The evaluation repository's history is rich enough for DOA. | G2 features show warnings rather than numbers |
| A-05 | A contamination-control repository can be obtained. The chosen model's documented training cutoff is not in the notes (TQ-08). | The memorisation confound cannot be bounded |
| A-06 | Gemini access is sufficient for the indexing and evaluation volumes. The docs page publishes no numeric free-tier limits ([AI Studio rate limits](https://aistudio.google.com/docs/rate-limits), via WebFetch summary). | Indexing time (NFR-02) slips |
| A-07 | RepoEviAgent ([arXiv 2611.31873](https://arxiv.org/pdf/2611.31873), snippet only) does not already do what FR-21 to FR-25 do. It has not been read (TQ-01). | G1's novelty claim must be narrowed |
| A-08 | The development laptop can run VS Code with an Extension Development Host and, only if 07 pulls CHA-55 back, a small Ollama model. | SEC-02 is shown on a smaller model or skipped |
| A-09 | The three W0 spikes pass, or their documented fallbacks are acceptable (TQ-11 to TQ-13). | FTS5 is replaced by MiniSearch; symbol chunks give way to line windows (FR-05); secretlint gives way to a regex set with a stated ceiling |

**Dependencies**

| ID | Dependency |
|---|---|
| D-01 | Gemini API availability and model lifecycle. Preview models are deprecated with at least two weeks' notice ([AI Studio models](https://aistudio.google.com/docs/models), via WebFetch summary). |
| D-02 | Public Git hosts are reachable for the user's own clone of each target repository. |
| D-03 | VS Code 1.150 or later and a `git` binary on the host; GitHub Actions for CI. |
| D-04 | Ollama (local mode only; not needed at baseline, because SEC-02 is not built: 07, DL-22). |
| D-05 | The aserg-ufmg tool builds with Maven (validation only). |
| D-06 | The discovery interviews in 02, to validate 2.2 and section 10. |
| D-07 | The npm registry for the pinned packages in C-21. Grammar `.wasm` files are vendored into the repository, so builds do not fetch them. |

---

## 3. Use cases

```mermaid
flowchart LR
    E["Incoming engineer"] --- UC2["UC-02 Ask in the Ask view"]
    E --- UC3["UC-03 Refusal"]
    E --- UC11["UC-11 Open a cited location"]
    K["KT lead"] --- UC1["UC-01 Index at pinned SHA"]
    K --- UC4["UC-04 Knowledge Risk tree"]
    K --- UC5["UC-05 Generate, review, approve pack"]
    K --- UC6["UC-06 Open Questions tree"]
    K --- UC7["UC-07 Recheck when HEAD changes"]
    O["Outgoing expert"] --- UC6
    C["Client application owner"] -.- UC5
    D["Delivery manager"] --- UC4
    S["InfoSec reviewer"] --- UC9["UC-09 Switch provider"]
    S --- UC10["UC-10 Purge"]
    S --- UC12["UC-12 Set API key in SecretStorage"]
    S --- UC13["UC-13 Restricted Mode"]
    V["Developer as evaluator"] --- UC8["UC-08 Evaluate with the headless CLI"]
```

Every extension command below has a CLI counterpart over the same core function (FR-50).

### UC-01 Index a repository at a pinned SHA

- **Actor:** Incoming KT lead (or incoming engineer).
- **Preconditions:**
  - The repository is a local clone, open as a folder in a trusted workspace (SEC-14), or its path is passed to the CLI.
  - The repository is public, or is used with permission.
  - A provider is configured; for Gemini, the API key is set (UC-12).
- **Main flow:**
  1. The actor runs **CHA: Index Repository** from the command palette (or the status bar menu). CLI: `cha index --repo <path> --sha <full-sha> --visibility public --db <file>`.
  2. The system resolves HEAD to the full SHA (the CLI validates the given SHA). On the first index of the repository it asks for the visibility declaration in a quick pick. It validates all input (SEC-06) and applies the visibility gate and the cloud-provider block (SEC-01, SEC-16). Before the first cloud call it shows the one-time data-egress notice (SEC-16).
  3. The system creates the `repos` row with status `indexing` in the repository's SQLite file (FR-01, FR-08).
  4. The system lists the files tracked at the SHA, detects their languages, and records skipped files (FR-02).
  5. The system builds chunks and identifier tokens from file contents read at the SHA through git (FR-03 to FR-06).
  6. The system redacts secrets and embeds the chunks through `llm.ts`, storing the model, dimension and prefix version (SEC-03, FR-07).
  7. The system mines git history and computes ownership, knowledge islands and warnings (FR-10 to FR-13, FR-16). From M3 it also computes truck factor (FR-14); from M4, hotspots and dependencies (FR-15, FR-09; FR-09 is cut at baseline in 07, section 10).
  8. Throughout, a progress notification shows the stage and percentage with a Cancel button (NFR-17). At the end the system sets the status to `ready`, records counts and durations (NFR-10), and refreshes the status bar and the Knowledge Risk tree (FR-45, FR-43).
- **Alternative and exception flows:**
  - 1a. No folder is open: the command refuses with a message, and nothing is stored.
  - 1b. Several workspace folders are open: a quick pick asks which repository to index.
  - 1c. The workspace is in Restricted Mode: CHA is disabled (UC-13).
  - 2a. Invalid CLI input gives exit code 2, and nothing is stored.
  - 2b. Visibility `private` with a cloud provider on the unpaid tier, or cloud providers blocked for the workspace: refused before any model call (SEC-01, SEC-16); exit code 2 in the CLI.
  - 2c. The user declines the data-egress notice: no model call is made, and the repository stays not indexed.
  - 3a. The SHA is not a commit in the repository: CHA refuses before any side effect (`invalid` / `sha_not_found`; exit code 2 in the CLI, an error message in the extension), and no `repos` row is created (04, section 3.4.1).
  - 6a. The provider still fails after retries: the status becomes `failed`. A re-run resumes without duplicates (FR-08, NFR-11).
  - 7a. Thin or imported history attaches warnings, and truck factor is shown as `inconclusive` (FR-16).
  - 8a. The user presses Cancel: work stops at the next batch boundary, the status becomes `failed` with reason `cancelled`, and a re-run resumes (FR-08, NFR-17).
- **Postconditions:** the snapshot is `ready`, or not ready with a reason. A partial snapshot can never be queried. Uncommitted changes in the working tree are not indexed, because content is read from the commit.

### UC-02 Ask a question and get verified citations

- **Actor:** Incoming engineer.
- **Preconditions:** the snapshot is `ready`.
- **Main flow:**
  1. The actor types a question in the **Ask** view and presses Enter (CLI: `cha ask`).
  2. The extension validates the webview message and the question (SEC-06, SEC-15).
  3. The system runs hybrid retrieval and selects the top chunks within the token budget (FR-18, NFR-03).
  4. The system redacts the chunks, wraps them as untrusted, and calls `generateJson` (SEC-03, SEC-04, FR-20).
  5. The system re-validates the JSON with Ajv, then runs the citation checks on every citation of every claim (FR-20 to FR-23).
  6. The Ask view shows, as text only (FR-41, SEC-15):
     - each surviving claim with a `path:start-end` link per citation, the real cited lines and the validator verdict;
     - the SHA;
     - the list of unsupported claims, with reasons;
     - the notice that citations are verified to exist, not to support the claim.
  7. The system writes a `qa_log` row (FR-26, SEC-10).
- **Alternative and exception flows:**
  - 1a. `cha ask --retrieve-only` skips steps 4–6 and shows the ranked chunks (FR-18).
  - 1b. The actor presses Cancel while waiting: the request is aborted, `qa_log` records the cancellation, and no answer is shown (FR-41).
  - 3a. If retrieval returns nothing, go to UC-03.
  - 4a. If the provider still fails after retries, the view shows an error and `qa_log` records it. No answer is given (NFR-11).
  - 5a. If the JSON is invalid twice, go to UC-03 with reason `model_output_invalid` (FR-20).
  - 5b. If no claim survives, go to UC-03.
- **Postconditions:** the answer or refusal is stored and can be audited.

```mermaid
sequenceDiagram
    actor E as Incoming engineer
    participant W as Ask view (webview)
    participant X as src/extension
    participant A as core/answer.ts
    participant R as core/retrieval.ts
    participant S as core/store.ts (SQLite)
    participant P as core/redact.ts
    participant L as core/llm.ts
    participant V as core/validator.ts
    E->>W: type question, press Enter
    W->>X: postMessage ask
    X->>X: validate message (SEC-06)
    X->>A: ask(snapshot, question)
    A->>R: hybrid search
    R->>S: FTS5 bm25 query, load vectors
    S-->>R: ranked rows, Float32 BLOBs
    R-->>A: top chunks by RRF, within token budget
    A->>P: redact secrets, wrap as untrusted
    P-->>A: prompt text
    A->>L: generateJson(prompt, schema)
    L-->>A: claims JSON, re-validated with Ajv
    A->>V: path, range, quote (git show) and context checks
    V-->>A: verdict per citation
    A->>S: insert qa_log row
    A-->>X: answer or refusal
    X-->>W: postMessage result
    W-->>E: claims, cited lines and verdicts, or refusal (text only)
```

### UC-03 Receive a refusal when no claim is supported

- **Actor:** Incoming engineer.
- **Trigger:** UC-02 step 3a, 5a or 5b.
- **Main flow:**
  1. The Ask view shows "Not found in the codebase at commit `<sha>`", with up to 5 retrieved candidate files labelled as unverified leads. Each candidate can be opened (FR-25, FR-41, FR-42).
  2. The system records the refusal and its reason in `qa_log` (FR-26).
  3. When a pack is later generated for the module that holds those candidate files, the refusal becomes an open question for the outgoing expert (FR-28).
- **Alternative flow:** 1a. The actor rephrases the question, which starts a new UC-02 run with its own `qa_log` row.
- **Postconditions:** no citation was invented, and the gap is visible so it can be routed to a person.

### UC-04 View knowledge risk in the Knowledge Risk tree

- **Actors:** KT lead; delivery manager.
- **Preconditions:** the snapshot is `ready`.
- **Main flow:**
  1. The actor opens the **Knowledge Risk** tree in the CHA view container (CLI: `cha risk [--module <m>] [--json]`).
  2. The tree lists modules in risk order, each showing its truck factor and knowledge-island share (FR-43).
  3. Expanding a module lists its files, each with the DOA author count, the knowledge-island flag, the main author's display name and last activity date, the inactive-main-author flag and the hotspot rank. Warnings and excluded bots appear as their own nodes (FR-12 to FR-17).
  4. Selecting a file opens it in the editor.
- **Alternative flows:**
  - 2a. Under thin history, truck factor is shown as `inconclusive`, with the reason (FR-16).
  - 2b. Metrics not yet built are shown as `not computed`.
- **Postconditions:** no per-person node or score was produced (SEC-12), and no e-mail address was shown (SEC-13).

### UC-05 Generate, review and approve a handover pack in the editor

- **Actors:** KT lead, who generates and approves the pack; outgoing expert, who may correct content through the KT lead.
- **Preconditions:** the snapshot is `ready` and the module exists. Ideally some questions have already been asked.
- **Main flow:**
  1. The actor runs **CHA: Generate Handover Pack** and picks a module in a quick pick, or uses the module's context menu in the Knowledge Risk tree (CLI: `cha pack --module <m>`).
  2. The system assembles the dependencies, the risk table and the warnings (FR-09, FR-17).
  3. The system generates a cited summary through the answer pipeline. Claims that fail validation are listed as unsupported (FR-27).
  4. The system creates or updates the open questions, which appear in the Open Questions tree (FR-28, FR-44).
  5. The system stores a new `draft` version, writes its Markdown with a DRAFT banner to CHA's storage folder (never the working tree), and opens it in an editor (FR-46, SEC-11).
  6. The reviewer reads the pack, edits it in the editor and saves, then runs **CHA: Approve Handover Pack** and enters their role (FR-30, FR-46).
  7. The system stores the document's current text as the `reviewed` version and replaces the banner with the reviewer role, date and SHA. **CHA: Export Handover Pack** is now allowed (SEC-11).
- **Alternative and exception flows:**
  - 3a. If no summary claim survives, the summary section says "no verified summary at `<sha>`" and an open question is added.
  - 6a. If the reviewer does not approve, the pack stays `draft`, and saved edits stay in the draft file. A later regeneration creates a new version, and nothing is overwritten (FR-30).
  - 6b. Approve run on a document that is not a CHA pack draft is refused with a message.
  - 7a. Exporting a draft is refused (SEC-11).
- **Postconditions:** a reviewed, versioned pack exists. The repository's working tree is unchanged. CHA never states that KT is complete.

```mermaid
stateDiagram-v2
    [*] --> draft: Generate Handover Pack
    draft --> reviewed: Approve with reviewer role
    draft --> superseded: newer version reviewed
    reviewed --> superseded: newer version reviewed
```

### UC-06 Track open questions in the Open Questions tree

- **Actors:** KT lead; outgoing expert, who answers, usually outside CHA.
- **Preconditions:** a pack exists for the module.
- **Main flow:**
  1. The KT lead opens the **Open Questions** tree: modules, then status groups with counts, then questions in risk order (FR-44). Selecting a question opens its linked lines (FR-42 rules).
  2. The KT lead shares the reviewed list with the outgoing expert outside CHA, for example through an exported reviewed pack (SEC-11).
  3. The KT lead records each answer with the question's context-menu commands **Mark Answered**, **Escalate** or **Drop**, entering the text and the answerer's role (FR-29). CLI: `cha pack --question <id> --set <status>`.
  4. The system timestamps the change and updates the counts in the tree (FR-29, FR-44).
- **Alternative flows:**
  - 3a. If the expert cannot answer, the question is set to `escalated`, with a note.
  - 3b. If the question no longer matters, it is set to `dropped`, with a reason. The record is kept.
  - 3c. A transition that is not allowed is not offered in the menu, and the core rejects it if requested anyway (for example from the CLI). Nothing changes.
- **Postconditions:** counts by status serve as evidence for the client application owner. CHA never marks KT complete.

```mermaid
stateDiagram-v2
    [*] --> open: created from a refusal or a risky file
    open --> answered
    open --> escalated
    open --> dropped
    escalated --> answered
    escalated --> dropped
```

### UC-07 Recheck freshness when HEAD changes

- **Actor:** the system, triggered by a HEAD change; or the KT lead or incoming engineer, manually (for example during hypercare).
- **Preconditions:** the snapshot has stored answers or packs; the workspace is trusted.
- **Main flow:**
  1. The user commits, checks out or pulls, so HEAD moves to another commit.
  2. The extension detects the change and, after a debounce (2 s, proposed), lists with git the files that changed between the snapshot SHA and the new HEAD (FR-47).
  3. For each stored citation in a changed file, the system searches the whole file at the new HEAD for the normalised quote and compares a single match with the quote lines recorded at validation (FR-31; 04, section 3.11.4). Citations in unchanged files stay `valid`.
  4. The system marks each citation `valid`, `moved` (with the new range) or `stale` with a reason. Each claim takes its worst status, and answers and packs with a stale claim are flagged (FR-31).
  5. The Ask view shows the new status next to each affected citation, the status bar shows the stale count, and a notification offers to list the stale claims (FR-45, FR-47).
  - Manual route: **CHA: Recheck Citations**, or `cha recheck --sha <newer>`.
- **Alternative flows:**
  - 2a. The new commit cannot be read (for example during a rebase): the recheck is skipped and runs at the next HEAD change.
  - 3a. A renamed file gives `stale: file_moved`, with the new path suggested. A deleted file gives `stale: file_deleted`.
- **Postconditions:** each citation's freshness status is stored next to it, and the stored answers are otherwise unchanged. The index is not rebuilt; re-indexing at the new SHA is an explicit UC-01 run. Semantic drift caused by changes elsewhere is not detected (section 8).

### UC-08 Run the evaluation suite with the headless CLI

- **Actor:** the project developer acting as evaluator (not a user role).
- **Preconditions:** question sets exist in `eval/questions/*.jsonl`, the snapshot is `ready` in a `--db` file, and cassettes are committed for CI.
- **Main flow (CI):**
  1. A push triggers `ci.yml`: lint, typecheck, unit tests with coverage, extension tests under `xvfb-run`, the evaluation in replay mode, and `vsce package` (FR-35, NFR-19).
  2. CI publishes the metrics file and the VSIX as artifacts (FR-34, NFR-05, NFR-19).
- **Main flow (live):**
  1. The evaluator runs `cha eval --db <file> --questions <file>` locally with `CHA_LLM_MODE=live` (or `record` to refresh cassettes), or dispatches `eval-live.yml`, which holds the secret (FR-34, FR-35).
  2. Optional steps: the `no_retrieval` baseline and the evaluation-only conditions (FR-36); grading-sheet export and import (FR-37); the rubric judge, reported with kappa (FR-38).
  3. For peer-study condition (ii), participants use `eval/study_chat.ts` in the integrated terminal (FR-36).
- **Alternative flows:**
  - 1a. A missing cassette in replay mode fails the test, and no live call is made (FR-35).
  - 2a. If judge kappa is below the threshold, the judge is marked unusable and its scores are never reported alone (FR-38).
- **Postconditions:** the metrics can be recomputed from `qa_log` (NFR-10).

### UC-09 Switch provider

- **Actor:** InfoSec reviewer or developer.
- **Preconditions:** for the local provider, Ollama is running on the host with the chosen generation and embedding models pulled.
- **Main flow:**
  1. The actor clicks the CHA status bar item and picks **Switch Provider** (Gemini, cloud; or Ollama, local), or edits `cha.provider` and the model settings (FR-45, FR-49).
  2. The status bar shows the provider as `cloud` or `local` (FR-45).
  3. Embedding spaces differ between models, so asking on the existing snapshot is refused with a re-index prompt whenever the embedding model, dimension or prefix version differs (FR-07). The actor re-indexes (UC-01), creating a new snapshot.
  4. The actor asks questions; `qa_log` records the provider (SEC-10). With Ollama, no model request goes anywhere except the loopback base URL (SEC-02).
- **Alternative flows:**
  - 1a. Cloud providers are blocked for this workspace: Gemini cannot be selected for it (SEC-16). While SEC-02 is not built (07, DL-22), no provider can answer in that workspace, and the block message says so.
  - 1b. SEC-02 is not built (the baseline since v2.2; 07, DL-22): with `cha.provider` set to `ollama`, CHA stops with a "not built" settings error and makes no model call. The status bar still shows `local` (FR-45).
  - 3a. Ollama is unreachable: an explicit error is shown after the retries (NFR-11).
  - 3b. The model ignores the schema: schema validation fails and the answer is a refusal, with the reason (FR-20).
- **Postconditions:** local-provider results are reported separately from Gemini results (05).

### UC-10 Purge a repository's data

- **Actor:** InfoSec reviewer or KT lead.
- **Preconditions:** the repository has been indexed.
- **Main flow:**
  1. The actor runs **CHA: Purge Index** and confirms a modal dialog that names the repository and the database file (CLI: `cha purge --db <file> --yes`).
  2. The system closes the database and deletes the repository's SQLite file, its journal files and CHA's pack folder for that repository (SEC-09).
  3. The system tells the actor that copies already sent to a remote provider are outside CHA's control, and the status bar shows `not indexed` (SEC-09, FR-45).
- **Alternative flows:**
  - 1a. The dialog is dismissed, or `--yes` is missing: nothing is deleted.
  - 1b. An unknown database path gives an error.
- **Postconditions:** no CHA data for that repository remains on disk.

### UC-11 Open a cited location

- **Actor:** Incoming engineer.
- **Preconditions:** the Ask view shows an answer with verified citations, or a refusal with candidate files.
- **Main flow:**
  1. The actor clicks a `path:start-end` link, or focuses it with Tab and presses Enter (NFR-20).
  2. The webview posts a message with only the message type and the citation's identifier (FR-42).
  3. The extension validates the message (SEC-06, SEC-15), looks up the stored path and range, and re-checks that the path is relative, resolves inside the repository root, and is tracked at the snapshot SHA (FR-42).
  4. The extension opens the working-tree file with the cited lines selected. If the citation is `moved`, it selects the new range (FR-47).
- **Alternative flows:**
  - 3a. The path check fails: nothing is opened, and the rejection is logged.
  - 4a. The file no longer exists in the working tree: an error names the snapshot SHA, and nothing is opened.
- **Postconditions:** no file outside the repository was opened, and no command URI was executed.

### UC-12 Set the Gemini API key in SecretStorage

- **Actor:** developer or InfoSec reviewer.
- **Main flow:**
  1. The actor runs **CHA: Set Gemini API Key** and pastes the key into a masked input box (FR-48).
  2. The extension stores it in SecretStorage only (SEC-17). The status bar shows that a key is set, never the key.
  3. **CHA: Clear Gemini API Key** deletes it.
- **CLI:** the key is read only from the `GEMINI_API_KEY` environment variable; `eval-live.yml` takes it from a repository secret (FR-35, SEC-17).
- **Alternative flow:** 1a. Empty input stores nothing.
- **Postconditions:** the key is in SecretStorage only. It is never written to settings, the database, logs, cassettes, packs or the webview.

### UC-13 Open a workspace in Restricted Mode

- **Actor:** any user.
- **Trigger:** VS Code opens a folder that the user has not trusted.
- **Main flow:**
  1. CHA declares that it does not support untrusted workspaces, so VS Code disables it in Restricted Mode: no CHA command, view, git call or model call runs (SEC-14).
  2. The user reviews the folder and either grants trust or stays in Restricted Mode.
  3. After trust is granted, CHA becomes available.
- **Alternative flow:** 3a. Trust is revoked while CHA is active. The notes found no official statement on what happens to an extension that is already active (TQ-17).
- **Postconditions:** CHA never runs git or sends repository text from an untrusted folder. The headless CLI has no Workspace Trust; the README tells users to run it only on repositories they have decided to trust (SEC-07 still applies).

---

## 4. Functional requirements

Columns: **Pri.** = MoSCoW priority; **MS** = milestone (1.5); **Gaps** = gap IDs from 01; **Verification** = Test, Ext test, Evaluation, Inspection or Demo.

### 4.1 Indexing (`src/core/ingest.ts`, `store.ts`)

| ID | Requirement | Rationale | Pri. | MS | Gaps | Acceptance criterion | Verification |
|---|---|---|---|---|---|---|---|
| FR-01 | **Pinned snapshot.** The system shall register a snapshot for a local git repository at one full-length commit SHA and read every file's content at that SHA from the git object store, never from the working tree. In the extension, the SHA is HEAD at indexing time, resolved with git to the full hash. In the CLI it is given with `--sha`, and abbreviated SHAs, branch names and tags shall be rejected. | Every citation, risk figure and recheck must refer to one immutable commit. Reading from the object store keeps uncommitted edits out of citations (04, ADR-009). Rejecting moving references makes pinning explicit (proposed). | Must | M1 | G1, G4 | Given the fixture repository with an uncommitted edit to a tracked file, when it is indexed (CLI with the full HEAD SHA; extension command), then `repos.sha` equals that SHA and every chunk's text equals the committed content, not the edit. Given `main` or a 7-character prefix to the CLI, the command exits with code 2 and no `repos` row exists. | Test, Ext test |
| FR-02 | **File inventory.** The system shall record in `files` every file tracked at the SHA (from the git tree), with its language (from the extension) and line count. It shall skip symlinks and submodule entries, binary files, files over a size limit (1 MB, proposed), paths matching a configurable vendored/generated list, and paths excluded by SEC-03, recording each skip reason. An optional include prefix (`cha.indexPrefix` or `--index-prefix`, proposed) shall limit chunking and embedding (FR-03 to FR-07) to files under it, so FR-05's coverage rule applies only there. Git mining and risk analysis (FR-10 to FR-17) still use all non-skipped files. | Vendored code distorts both retrieval and authorship, and Avelino et al. filter it before computing authorship ([Avelino et al.](https://arxiv.org/abs/1604.06766), full text). Recorded skips make refusals explainable. The include prefix bounds indexing time for one evaluation module while keeping repository-level truck factor comparable (05, section 2.2). | Must | M1 | G1, G2 | Given a fixture with a binary file, a 2 MB file, a `vendor/` folder, a symlink entry and a `.env` file, when it is indexed, then none of them has chunks and each has skip reason `binary`, `too_large`, `vendored`, `not_regular` or `secret_path`. Every other tracked file has a language and a line count. Given an include prefix, no chunk lies outside it, while authorship rows exist for files outside it. | Test |
| FR-03 | **Java symbol chunks.** The system shall split each Java file with web-tree-sitter and the vendored tree-sitter-java grammar into symbol chunks: each type's header and fields, and each method and constructor. Each chunk shall store the path, 1-based start and end lines, symbol name, language and SHA. Its text shall equal those lines of the file at the SHA after redaction (SEC-03), which are identical to the raw lines unless a redaction rule matched. | Symbols are the units engineers navigate by. web-tree-sitter reports zero-based rows (local test), so the 1-based conversion needs a test. The tree-sitter-java npm package ships a `.wasm` that loaded in web-tree-sitter 0.27.3 in a local test ([npm tree-sitter-java](https://registry.npmjs.org/tree-sitter-java/latest)). Exact chunk text is what makes FR-22 sound. | Must | M1 | G1 | Given a fixture Java file with 2 classes and 4 methods at known lines, when it is indexed, then 6 symbol chunks exist with the expected names and lines, and every chunk's text equals its redacted file lines. | Test |
| FR-04 | **Python symbol chunks.** The system shall apply FR-03 to Python files (classes, functions and methods) with the vendored tree-sitter-python grammar. | Python is in scope after Java. The tree-sitter-python npm package ships a `.wasm` that loaded in a local test ([npm tree-sitter-python](https://registry.npmjs.org/tree-sitter-python/latest)). | Should | M5 | G1 | Given a fixture Python file with 1 class, 2 methods and 1 function, when it is indexed, then 4 symbol chunks exist with exact line ranges. | Test |
| FR-05 | **Line-window fallback.** The system shall split into overlapping line windows (60 lines with 10 lines of overlap, proposed): files with no supported grammar, files whose parse reports errors, symbol chunks longer than 150 lines (proposed), and non-blank lines outside every symbol chunk. Every non-blank line of every indexed file shall then lie in at least one chunk. | Configuration files, templates and broken files still hold answers, and full coverage prevents silent blind spots. This is also the route for COBOL (FR-39) and the fallback if W0 spike 2 fails (TQ-12). | Must | M1 | G1, G7 | Given a 130-line `application.properties`, a Java file with a syntax error and a 300-line method, when they are indexed, then all three are covered by line windows, and a coverage check over the fixture finds no uncovered non-blank line. | Test |
| FR-06 | **Identifier-aware full-text search.** The system shall keep an FTS5 virtual table, `chunks_fts`, over each chunk's text plus a second column of identifier sub-tokens split at camelCase, PascalCase, snake_case and digit boundaries, and shall rank matches with FTS5's `bm25()`. | FTS5 is enabled in Node's SQLite build configuration ([sqlite.gyp](https://raw.githubusercontent.com/nodejs/node/main/deps/sqlite/sqlite.gyp)), and a local test ran `bm25()` on Node 22.23.1. Inside VS Code it is checked by W0 spike 1 (TQ-11). The notes judge it unlikely, without verifying it, that the default tokenizer splits camelCase, so a search for "owner" could miss `findOwnerById`; the split tokens are therefore indexed explicitly. | Must | M1 | G1 | Given chunks containing only `findOwnerById` and only `get_user_name`, when full-text queries for "owner" and "user name" run, then each returns its chunk. | Test |
| FR-07 | **Embeddings with model metadata.** The system shall embed every chunk through `llm.ts` `embed(texts)`, sending each chunk as its own input with the document-side prefix. It shall store each vector as a Float32 BLOB with the embedding model name, dimension and prefix version. It shall reject a configured dimension above 1,536 (proposed). It shall refuse to search a snapshot with a query embedding from a different model, dimension or prefix version. | `gemini-embedding-2` defaults to 3,072 dimensions and accepts 128–3,072, with 768, 1,536 and 3,072 recommended; it uses prompt prefixes instead of `task_type`; several parts in one `Content` yield one aggregated vector; and its space is incompatible with `gemini-embedding-001`'s ([AI Studio embeddings](https://aistudio.google.com/docs/embeddings), via WebFetch summary). The dimension cap bounds per-vector size; NFR-18's ceiling bounds the total. | Must | M1 | G1, G6 | Given dimension 768 (proposed), when the fixture is indexed, then every chunk has the model name, dimension 768, the prefix version and a 3,072-byte BLOB. A replayed embedding call with 3 chunks returns 3 vectors. Given a different embedding model configured afterwards, asking on that snapshot stops with a re-index message and makes no model call. Given dimension 3,072, indexing refuses to start. | Test |
| FR-08 | **Index status and idempotent re-runs.** The system shall track each snapshot's status (`indexing`, `ready`, `failed`, with a reason such as `cancelled`). It shall serve ask, risk, pack and recheck only for `ready` snapshots. Indexing writes in batches inside transactions, and a re-run for the same repository, SHA and embedding model shall complete the snapshot without creating duplicate rows. | A half-built index would produce refusals that look genuine. Idempotent re-runs prevent duplicates and data loss after a crash, a rate-limit stop or a user cancellation (NFR-17). | Must | M1 | G1 | Given indexing stopped after half the chunks are embedded (by a stub failure, and by Cancel in an ext test), when an ask runs, then it reports that the snapshot is not ready. When indexing is re-run, the snapshot becomes `ready` and has as many chunks as an uninterrupted run. | Test, Ext test |
| FR-09 | **Import dependency map.** The system shall extract import statements from Java and Python files and store file-level edges in `deps`. Imports that resolve to no file in the snapshot shall be marked external. Inbound and outbound module edges shall be derived from the file edges. | Packs need dependency context, and an import map is deterministic and needs no model. | Should | M4 | G3 | Given fixture file A that imports B, C and `java.util.List`, when it is indexed, then `deps` holds A→B, A→C and one external edge, and the module view lists the matching inbound and outbound edges. | Test |

### 4.2 Git mining and knowledge-risk analysis (`src/core/gitmine.ts`, `analysis.ts`)

| ID | Requirement | Rationale | Pri. | MS | Gaps | Acceptance criterion | Verification |
|---|---|---|---|---|---|---|---|
| FR-10 | **Git history mining.** The system shall mine the history reachable from the pinned SHA with `git log --use-mailmap --no-merges --find-renames --numstat -z`, reading authors through the `%aN` and `%aE` placeholders. It shall store author identities in `authors` and, per file and author, the change count, lines added and deleted, whether the author created the file, and the last change time in `file_authorship`. | These are the inputs DOA needs: who created a file, their own changes, and others' changes. `log.mailmap` defaults to true ([git-log docs](https://git-scm.com/docs/git-log)); passing `--use-mailmap` explicitly makes results independent of the user's git configuration. The pretty-format docs define `%aN` and `%aE` ([pretty-formats](https://git-scm.com/docs/pretty-formats)); the notes treat them as the mailmap-aware variants, which W1 confirms on the fixture. The VS Code Git API offers no numstat ([git.d.ts](https://raw.githubusercontent.com/microsoft/vscode/main/extensions/git/src/api/git.d.ts)). | Must | M1 | G2 | Given a fixture with a file renamed in commit 5 and a `.mailmap` that merges two identities, when it is mined, then the renamed file's authorship includes commits from before the rename, and the two identities form one `authors` row. | Test |
| FR-11 | **Bot filter.** The system shall exclude identities that match a configurable bot pattern list from all authorship metrics, and list them in the risk report. The default list includes names ending in `[bot]` (proposed). | Bot commits inflate ownership and hide the real knowledge holders. | Must | M1 | G2 | Given a fixture commit by `dependabot[bot]`, when it is analysed, then it contributes to no DOA value and appears under excluded identities. | Test |
| FR-12 | **Degree of authorship.** The system shall compute DOA per author and file as 3.293 + 1.098·FA + 0.164·DL − 0.321·ln(1 + AC). It shall count an author as a file author when normalised DOA > 0.75 and absolute DOA ≥ 3.293. | The formula and thresholds come from Avelino et al., whose corpus covered 133 systems ([Avelino et al.](https://arxiv.org/abs/1604.06766), full text). Using them unchanged allows comparison with the reference tool. | Must | M2 | G2 | Given hand-computed DOA values for 5 fixture files, when analysis runs, then the values match to 3 decimal places and the author sets match exactly. | Test |
| FR-13 | **Knowledge islands.** The system shall flag each file with exactly one DOA author as a knowledge island, and each file with none as `no clear author`. It shall report the count and share of both for every module. | CodeScene uses knowledge islands for code that only one developer knows ([CodeScene](https://codescene.io/docs/guides/social/knowledge-distribution.html)). Per-module figures are more useful for planning KT than a single number for the whole repository (01, section 4.5). | Must | M2 | G2 | Given fixture module M with 4 files (3 with one DOA author, 1 with none), when `cha risk --module M` runs, then it reports 3 knowledge islands (75%) and 1 `no clear author` (25%). | Test |
| FR-14 | **Truck factor.** The system shall compute the truck factor for the snapshot and for each module with Avelino et al.'s greedy algorithm: remove the top author until the remaining authors cover fewer than 50% of files. It shall list the truck-factor authors by display name as people to consult, without per-person figures. | Truck factor is the main concentration measure, but it has known limits. Avelino's algorithm matched developer-confirmed values exactly for 71.4% of 35 systems and for all 20 with truck factor 1, but for only 30% of the middle group ([Ferreira et al.](https://homepages.dcc.ufmg.br/~mtov/pub/2017-icpc.pdf), full text). | Should | M3 | G2 | Given PetClinic and the evaluation repository at their pinned SHAs, when compared with the [aserg-ufmg tool](https://github.com/aserg-ufmg/Truck-Factor) on the same commits, then the repository-level values are equal, or the evaluation report explains the difference (proposed target). Module values are tested on the fixture, because the tool does not implement modules. | Test, Evaluation |
| FR-15 | **Churn hotspots.** The system shall rank each module's files by number of revisions, breaking ties by current size in lines (proposed). | Frequently changed files are where open questions are most likely to pay off. The ranking follows the earlier report (00_Industry_Problem_and_Solution.md, section 5). | Should | M4 | G2 | Given fixture files with known revision counts and sizes, when they are analysed, then the ranking matches the expected order. | Test |
| FR-16 | **Confidence warnings.** The system shall attach warnings to risk results in three cases:<br>• thin history (fewer than 100 commits or fewer than 5 non-bot authors, proposed);<br>• possibly imported history (one commit adds more than 50% of the files present at the SHA, proposed);<br>• possible unmerged aliases (author names within Levenshtein distance 1, Avelino et al.'s alias rule).<br>Under thin history it shall report truck factor as `inconclusive`. | Reporting risk without its validity limits is part of G2. CardDemo has about 32 commits ([CardDemo](https://github.com/aws-samples/aws-mainframe-modernization-carddemo)). OFBiz's GitHub repository dates from 2017, so its history may include an imported log (an inference in the notes). | Must | M2 | G2 | Given a 30-commit fixture, when `cha risk` runs, then a thin-history warning is shown and truck factor is `inconclusive`. Given fixture authors "Asha Rao" and "Asha Rae" that `.mailmap` does not merge, an alias warning names the pair. | Test |
| FR-17 | **Risk report.** The system shall produce a knowledge-risk result per module and per file, output by `cha risk` as Markdown and JSON and rendered by the Knowledge Risk tree (FR-43) from the same core function. It shall include the DOA author count, main author's display name and last activity date, knowledge-island flag, `main_author_inactive` flag (main author's last commit more than 180 days before the snapshot commit, proposed), truck factor, hotspot rank, excluded bots and warnings. Metrics not yet built shall show `not computed`. | This puts risk next to the evidence the incoming team uses (G2). Display names route questions to people; there are no per-person scores (SEC-12). | Must | M2 | G2 | Given PetClinic indexed, when `cha risk --db <file> --json` runs, then the output validates against the documented schema and lists every module and every indexed file exactly once. | Test, Demo |

### 4.3 Retrieval (`src/core/retrieval.ts`)

| ID | Requirement | Rationale | Pri. | MS | Gaps | Acceptance criterion | Verification |
|---|---|---|---|---|---|---|---|
| FR-18 | **Hybrid retrieval.** The system shall rank chunks for a question with an FTS5 `bm25()` query and a brute-force cosine query over the snapshot's vectors, held in one contiguous `Float32Array` (top 20 each, proposed). It shall fuse the two rankings by Reciprocal Rank Fusion with k = 60 (proposed, carried over from v1) and return the top chunks (8, proposed) with path and line range. `cha ask --retrieve-only` shall return this list without a generation call. | In a single-author preprint, hybrid retrieval gave the best citation accuracy: 92%, against 74% for BM25 and 78% for dense retrieval. Its fusion weight was tuned on the test questions ([arXiv 2512.12117](https://arxiv.org/html/2512.12117v1), full text). A brute-force scan is exact and is enough at prototype scale (NFR-18). | Must | M1 | G1 | Given the fixture index and a question answered by one known method, when `cha ask --retrieve-only` runs, then that method's chunk is returned with the correct path and lines, and no generation call is recorded. The retrieval hit rate on the development set is reported (05). | Test, Evaluation |
| FR-19 | **Import-graph expansion.** The system shall optionally add chunks from files directly imported by the top-ranked files (one hop, proposed), within the token budget of NFR-03. | In the same preprint, import-graph expansion raised cross-file completeness from 58% to 82%. That result may be optimistic ([arXiv 2512.12117](https://arxiv.org/html/2512.12117v1)). | Could | M5, if time | G1 | On the evaluation set, accuracy and citation validity are reported with and without expansion. Expansion stays on only if accuracy does not drop (proposed). | Evaluation |

### 4.4 Grounded answering and validation (`src/core/answer.ts`, `validator.ts`)

| ID | Requirement | Rationale | Pri. | MS | Gaps | Acceptance criterion | Verification |
|---|---|---|---|---|---|---|---|
| FR-20 | **Structured claims.** The system shall send the question and the selected chunks to `llm.ts` `generateJson`, labelling each chunk with its path and line numbers. For Gemini this uses `responseMimeType` `application/json` with `responseJsonSchema`; for Ollama, the schema in `format`. The JSON schema shall require `not_found` (boolean), `unanswered_aspects` (a list of strings) and a list of claims, each with `text` and `citations` (1–3, proposed), each citation with `path`, `start_line`, `end_line` and `quote`. The system shall re-validate every response against the same schema in code with Ajv, retrying once (proposed) on unparseable output. | Structured claims make each statement checkable. Gemini's structured output ignores some schema keywords such as `minLength` and `maxLength`, while enforcing `minItems` and `maxItems` ([AI Studio structured output](https://aistudio.google.com/docs/structured-output), via WebFetch summary). The SDK typings say `responseJsonSchema` requires `responseMimeType` ([node.d.ts](https://unpkg.com/@google/genai@3.12.0/dist/node/node.d.ts), tarball inspection). Ollama's enforcement is unverified (TQ-06). So code must re-check. | Must | M2 | G1 | Given a cassette in which one claim's citation lacks `quote`, when an ask runs, then that claim is removed with reason `schema_invalid`. Given unparseable output twice, the answer is a refusal with reason `model_output_invalid`. | Test |
| FR-21 | **Path and range check.** The system shall accept a citation only if its path is a file tracked at the snapshot SHA, 1 ≤ `start_line` ≤ `end_line` ≤ that file's line count, and the span is at most 60 lines (proposed). | In prior work, manual inspection found two kinds of citation failure: paths that look plausible but do not exist, and the right file with line numbers off by 10–50 ([arXiv 2512.12117](https://arxiv.org/pdf/2512.12117), snippet). A whole-method span for a one-line claim is weak evidence and hard to read. | Must | M2 | G1 | Given claims citing `src/Missing.java`, lines 0–3, lines 9–5, a range past the end of a real file, and a 61-line span, when they are validated, then each fails with `path_not_found` or `bad_range`. | Test |
| FR-22 | **Quote-in-span check.** The system shall re-read the cited file's exact bytes at the SHA with `git show <sha>:<path>`, apply the same redaction as at indexing (SEC-03), and accept a citation only if its normalised quote has at least 10 non-whitespace characters (proposed) and occurs inside the normalised text of the cited lines. Normalisation collapses runs of whitespace to one space, trims the ends and keeps case (proposed). | Prior code work checked only that a cited range overlaps the retrieved chunks, which verifies location, not content ([arXiv 2512.12117](https://arxiv.org/html/2512.12117v1)). Re-reading from the object store keeps the check independent of the working tree (04, ADR-009). The minimum length stops trivial quotes such as `}` from passing. | Must | M2 | G1 | Given three cases (a quote from lines 12–14 cited as 20–22, a quote with one identifier changed, and the quote `return;`), when they are validated, then they fail with `quote_not_in_span`, `quote_not_in_span` and `quote_too_short`. The correctly cited quote passes, including one that contains a redaction placeholder. | Test |
| FR-23 | **Context check.** The system shall accept a citation only if its line range lies entirely within the union of the line ranges of that file's chunks that were sent to the model in that request. | The model must cite only what it was shown. This also blocks citations of real code the model was never given, for example a target named by injected text (SEC-04). | Must | M2 | G1, G6 | Given a claim that correctly quotes real lines from a file that was not sent, when it is validated, then it fails with `outside_context`. | Test |
| FR-24 | **Verified answer result.** The system shall build the answer only from claims whose citations all pass FR-20 to FR-23. The result, shown by `cha ask` and by the Ask view (FR-41), contains:<br>• each claim with `path:start-end` for each citation and the cited lines read from the repository at the SHA (the redacted file lines, SEC-03), not the model's quote;<br>• the removed claims, listed as unsupported with their reasons;<br>• the SHA, with a notice that citations are verified to exist, not to support the claim. | The validator proves that the quoted code is in the cited lines, not that it supports the claim. Even an NLI checker cannot detect partial support ([ALCE](https://arxiv.org/html/2305.14627v2), full text). Showing the real code lets readers judge support for themselves. | Must | M2 | G1 | Given a cassette with 3 claims, 1 of which fails, when `cha ask --json` runs, then 2 claims appear with excerpts identical to the redacted file lines (identical to the raw lines unless a redaction rule matched), and 1 unsupported claim appears with its reason. The SHA and the notice are present. | Test |
| FR-25 | **Explicit refusal.** The system shall answer "Not found in the codebase at commit `<sha>`" when retrieval returns nothing, the model sets `not_found`, or no claim survives. It shall list up to 5 nearest retrieved file paths (proposed), labelled as unverified leads, which the Ask view makes openable (FR-42). It shall never add a citation the model did not provide. | Refusal is half of G1. The closest prior work instead appends the top chunk when the model gives no citation ([arXiv 2512.12117](https://arxiv.org/html/2512.12117v1)). Refusals feed the open questions (FR-28). | Must | M2 | G1, G8 | Given an unanswerable fixture question, when `cha ask` runs, then the refusal names the SHA, `qa_log.refused` is true, and the output contains no `path:line` citation. | Test, Evaluation |
| FR-26 | **Answer log.** The system shall store every answer and refusal in `qa_log`, with the question, snapshot, retrieved chunk IDs and ranks, raw model response, per-claim and per-citation validation results, final output, provider, model ID, token counts and per-stage latencies. | Evaluation metrics, open questions and freshness rechecks are all computed from stored answers. | Must | M2 | G1, G4, G5 | Given 3 ask runs (2 answers, 1 refusal), then `qa_log` has 3 rows, with every listed field filled where it applies. | Test |

### 4.5 Handover packs and open questions (`src/core/pack.ts`)

| ID | Requirement | Rationale | Pri. | MS | Gaps | Acceptance criterion | Verification |
|---|---|---|---|---|---|---|---|
| FR-27 | **Handover pack.** On **CHA: Generate Handover Pack** or `cha pack --module <m>`, the system shall generate a Markdown pack per module, stored in `packs` as a new `draft` version, containing:<br>• a cited summary whose claims pass the same validator, with failures listed as unsupported;<br>• inbound and outbound dependencies;<br>• the module's risk table and warnings;<br>• its open questions. | No surveyed source documents a per-module artefact that combines these parts (G3). The IDE-extension pages read document none either; Kiro's specs, for example, are forward-looking requirements, design and tasks ([Kiro docs](https://kiro.dev/docs/)). | Should | M4 | G1, G3 | Given PetClinic indexed, when `cha pack --module <m>` runs, then a `draft` row exists, its Markdown has the four sections, and every summary citation passes the validator. Pack quality is scored with the peer-review rubric (05). | Test, Evaluation |
| FR-28 | **Open-question generation.** The system shall create open questions for a module from templates, with no model call (proposed), for two sources:<br>• refusals whose nearest files lie in the module;<br>• files that are knowledge islands, have no clear author, or rank in the module's top 5 hotspots with at least 10 revisions (proposed).<br>Each question is linked to its files and source, de-duplicated, and ordered by risk. | Incumbent experts are scarce during a transition because they also keep running the service ([Olzmann et al.](https://www.researchgate.net/profile/Matthias-Olzmann/publication/268167433_A_New_Conceptual_and_Operational_Framework_for_the_Switching_of_IT_Outsourcing_Providers/links/547cad130cf2cfe203c1fa67/A-New-Conceptual-and-Operational-Framework-for-the-Switching-of-IT-Outsourcing-Providers.pdf), snippet). Specific, code-linked questions aim to use their time well. This is a hypothesis for discovery (DQ-05). | Should | M4 | G3, G8 | Given a module with 2 refusals and 3 knowledge-island files, when its pack is generated, then 5 open questions exist: 2 with source `refusal` and 3 with source `risk`. Regenerating the pack creates no duplicates and resets no status or answer. | Test |
| FR-29 | **Open-question tracking.** The system shall record status changes through the Open Questions tree's commands (FR-44) and `cha pack --question <id> --set <status>`, with answer or reason text, answerer role and timestamp. The allowed transitions are `open` to `answered`, `escalated` or `dropped`, and `escalated` to `answered` or `dropped`; the core shall reject all others. It shall report per-module counts by status, with no KT-complete or sign-off field. | This replaces a "sessions held" checklist with specific questions marked answered or still open (00_Industry_Problem_and_Solution.md, section 5). Sign-off stays with the client, after reverse shadowing ([Trupeer](https://www.trupeer.ai/blog/vendor-to-vendor-transition), vendor blog, snippet). | Should | M4 | G3, G8 | Given an open question, when it is set to `answered` with text and role, then the row stores them with a timestamp and the module's answered count rises by 1. When a change back to `open` is attempted through the CLI, it fails with `transition_not_allowed`, exit code 2, and nothing changes. Inspection of the output schemas finds no completion or sign-off field. | Test, Inspection |
| FR-30 | **Pack review and versions.** The system shall record pack approval, through **CHA: Approve Handover Pack** on the open draft document (FR-46) or `cha pack --approve <pack_id> --file <md> --role <role>`, as a change from `draft` to `reviewed`. It shall store the reviewer role, timestamp and reviewed Markdown (including human edits). It shall keep every version and mark older versions `superseded` only when a newer version of the same module is reviewed. It shall never overwrite a reviewed version. | Packs are drafts that humans correct (G3, G8), and keeping versions prevents losing reviewed work. | Should | M4 | G3, G8 | Given a reviewed pack, when the module's pack is regenerated, then a new `draft` exists and the reviewed version is unchanged. When the new draft is approved, the old version becomes `superseded`. Both remain retrievable with `cha pack --show <pack_id>`. | Test |

### 4.6 Freshness (`src/core/validator.ts`)

| ID | Requirement | Rationale | Pri. | MS | Gaps | Acceptance criterion | Verification |
|---|---|---|---|---|---|---|---|
| FR-31 | **Freshness recheck.** On `cha recheck --sha <newer>`, **CHA: Recheck Citations** or the HEAD-change hook (FR-47), the system shall:<br>• re-check stored citations of the snapshot's answers and packs at the newer SHA: `valid` if the normalised quote occurs exactly once in the file, at the lines recorded at validation; `moved` if it occurs exactly once at other lines, with the range shifted by the quote's displacement and stored (a shifted range that would leave the file is `stale`); otherwise `stale` with reason `span_changed` (zero or several occurrences), `file_moved` or `file_deleted`;<br>• give each claim its worst citation status;<br>• flag every answer or pack that has a stale claim. | Tools keep content fresh by regenerating it, and none documents flagging the cited lines behind a specific answer (G4). Tan et al.'s detector cannot see changes to code elements that still exist ([Tan et al.](https://arxiv.org/abs/2212.01479), full text); a quote check can. Relocating the quote, rather than mapping diff hunks, keeps this small (04, ADR-010). | Should | M4 | G4 | Given fixture commits that insert 5 lines above a cited method, edit a quoted line, rename a cited file and delete one, when the snapshot is rechecked, then the citations are marked `moved` (range shifted by 5), `stale: span_changed`, `stale: file_moved` and `stale: file_deleted`. Precision and recall of stale flags on replayed history are reported (05). | Test, Evaluation |

### 4.7 Headless CLI (`src/cli/cha.ts`)

| ID | Requirement | Rationale | Pri. | MS | Gaps | Acceptance criterion | Verification |
|---|---|---|---|---|---|---|---|
| FR-32 | **CLI.** The system shall provide a headless Node CLI, `cha`, with arguments parsed by `node:util` `parseArgs` and the commands `index`, `ask`, `risk`, `pack`, `recheck`, `eval` and `purge`. Every command takes `--db <file>` and a `--json` option, and uses exit code 0 for success (including refusals), 2 for invalid input and 1 for other errors (proposed). The CLI shall import no `vscode` module. | The M2 cut is CLI-only, and evaluation and CI run headless. Stable JSON and exit codes make the CLI scriptable for tests and evaluation. Commands for Should features arrive with those features. | Must | M2 | G1, G2, G5 | Given the integration suite, when each implemented command runs with valid and invalid arguments, then exit codes and JSON output match the documented contract. A bundle check of `dist/cli.js` finds no `vscode` import. | Test |
| FR-33 | **REST API. Withdrawn (v2).** There is no server: the extension calls the core in process, and the CLI serves scripting, CI and evaluation. A REST layer would add an unauthenticated network listener (SEC-08). | — | — | — | — | — | — |

### 4.8 VS Code extension (`src/extension/`)

| ID | Requirement | Rationale | Pri. | MS | Gaps | Acceptance criterion | Verification |
|---|---|---|---|---|---|---|---|
| FR-41 | **Ask view.** The extension shall provide an **Ask** WebviewView in the CHA view container. It shall accept a question (Enter submits; a Cancel control aborts a pending request), call the same core function as `cha ask`, and render the result as text (SEC-15):<br>• each surviving claim, with one `path:start-end` link per citation, the cited lines read at the SHA, and the validator verdict per citation;<br>• unsupported claims with their reasons;<br>• the SHA and the notice that citations are verified to exist, not to support the claim;<br>• on refusal, the refusal sentence and up to 5 candidate files labelled as unverified leads;<br>• each citation's freshness status once FR-47 has run. | The webview guide advises using webviews only where the native API is inadequate ([Webview API guide](https://code.visualstudio.com/api/extension-guides/webview)); answers need a layout for quotes, verdicts and refusals that a TreeView cannot give. The chat participant route is deprecated ([Chat Participant API guide](https://code.visualstudio.com/api/extension-guides/ai/chat)). Copilot's documented evidence is a file list, and its docs say search may miss relevant files and ask users to review answers against the source ([GitHub Docs: Chat in IDE](https://docs.github.com/en/copilot/how-tos/chat-with-copilot/chat-in-ide); [VS Code docs: workspace context](https://code.visualstudio.com/docs/agents/reference/workspace-context)). A verdict per citation is the G1 difference. | Must | M3 | G1 | Given a replay cassette with 3 claims, 1 failing, when the fixture question is asked in the Ask view, then the view's text shows 2 claims with excerpts identical to `cha ask --json` for the same cassette, 1 unsupported claim with its reason, the SHA and the notice. Given an unanswerable question, the view shows the refusal and the candidate list, and no citation link. Given Cancel during a delayed stub response, no answer is shown and `qa_log` records the cancellation. | Ext test |
| FR-42 | **Open a citation.** When the user activates a citation or candidate link (click, or Enter on the focused link), the webview shall post only the message type and the citation's identifier. The extension shall validate the message (SEC-06), resolve the stored path and range, and re-check that the path is relative, contains no `..` or NUL, resolves inside the repository root and is tracked at the snapshot SHA. Only then shall it open the working-tree file with `showTextDocument` and the cited lines selected. For a `moved` citation it selects the new range. If the file is missing from the working tree, it shows an error naming the SHA and opens nothing. | `showTextDocument` accepts a `selection` range ([@types/vscode 1.150.0](https://unpkg.com/@types/vscode@1.150.0/index.d.ts)). Messages travel through `postMessage` and `onDidReceiveMessage` ([Webview API guide](https://code.visualstudio.com/api/extension-guides/webview)). Resolving paths on the extension side keeps the webview's command surface at zero, instead of enabling command URIs, so model output never becomes a clickable command (SEC-05). | Must | M3 | G1 | Given an answer citing `src/A.java:12-14`, when its link is activated, then the active editor shows that file with lines 12–14 selected. Given forged messages carrying `../../outside.txt`, an absolute path, an unknown citation ID or an unexpected field, then no editor opens and each rejection is logged. | Ext test |
| FR-43 | **Knowledge Risk tree.** The extension shall provide a **Knowledge Risk** TreeView rendered from the same core result as `cha risk` (FR-17):<br>• one node per module with truck factor and knowledge-island share, ordered by risk (knowledge-island share, then truck factor ascending, proposed);<br>• child nodes per file with DOA author count, knowledge-island or `no clear author` flag, main author display name and last activity date, `main_author_inactive` flag and hotspot rank;<br>• warnings and excluded bots as their own nodes; `not computed` for metrics not yet built.<br>Selecting a file node opens the file. The tree shall show no line-level blame and no per-person node. | TreeView is a stable API ([@types/vscode 1.150.0](https://unpkg.com/@types/vscode@1.150.0/index.d.ts)). GitLens's free tier already offers line-by-line authorship, authorship CodeLens, heatmaps and a Contributors view ([Marketplace: GitLens](https://marketplace.visualstudio.com/items?itemName=eamodio.gitlens)). Aggregated knowledge-risk measures are not documented on the editor-extension pages read; the CodeScene extension's page lists code health, code smells and a refactoring agent ([Marketplace: CodeScene](https://marketplace.visualstudio.com/items?itemName=CodeScene.codescene-vscode)). So the tree shows aggregates joined to CHA's answers, not blame. | Must | M3 | G2 | Given fixture module M of FR-13, the tree shows M with 75% knowledge islands and 3 flagged file nodes, matching `cha risk --module M --json`. A walk of all tree items finds no person node and no e-mail address. | Ext test |
| FR-44 | **Open Questions tree.** The extension shall provide an **Open Questions** TreeView: modules, then status groups (`open`, `escalated`, `answered`, `dropped`) with counts, then questions in risk order. Selecting a question opens its first linked file and lines under FR-42's rules. Context-menu commands **Mark Answered**, **Escalate** and **Drop** shall collect the text and answerer role in input boxes and call the same core transition as the CLI (FR-29). Only transitions allowed from the current status are offered. | Tracking specific questions replaces a sessions-held checklist (FR-29) and routes gaps to people (G8). A native tree needs no webview. | Should | M5 | G3, G8 | Given a pack with the 5 open questions of FR-28's fixture, when Mark Answered is run on one with text and role, then the tree shows 4 open and 1 answered, and `cha pack --questions --json` agrees. An `answered` question offers no transition command. | Ext test |
| FR-45 | **Status bar.** The extension shall show one status bar item with the current repository's index state (`not indexed`, `indexing n%`, `ready @<short SHA>`, `failed`, and `HEAD moved: n stale` once FR-47 is built), the provider shown as `cloud` (Gemini) or `local` (Ollama), read from `cha.provider` so that `local` shows even while SEC-02 is not built, and whether cloud providers are blocked for the workspace. Clicking it shall open a quick pick with Index, Switch Provider and Set or Clear API Key, plus Recheck once FR-31 is built. | `createStatusBarItem` is a stable API ([@types/vscode 1.150.0](https://unpkg.com/@types/vscode@1.150.0/index.d.ts)). Users need to see at a glance where their code goes (G6) and whether answers are still current (G4). | Must | M3 | G4, G6 | Given each state reached in an ext test (fresh workspace, during indexing, after indexing, after setting `cha.provider` to `gemini` and to `ollama`, and, once FR-47 is built, after a commit that changes a cited file), the item's text shows the expected state and `cloud` or `local`. The quick pick lists Recheck only once FR-31 is built. It never shows the API key. | Ext test |
| FR-46 | **Packs in the editor.** **CHA: Generate Handover Pack** shall write the new draft's Markdown, starting with a DRAFT banner, to a file in CHA's storage folder for that repository (never the repository's working tree), and open it in an editor. **CHA: Approve Handover Pack**, run on that document, shall save unsaved edits, ask for the reviewer role, store the document's current text as the `reviewed` version (FR-30), and replace the banner with the reviewer role, date and SHA. **CHA: Export Handover Pack** shall save a copy of a `reviewed` version only, to a location the user picks (SEC-11). | Packs are Markdown, so the built-in editor serves without another webview, in line with the webview guide's advice ([Webview API guide](https://code.visualstudio.com/api/extension-guides/webview)). Keeping drafts outside the working tree keeps CHA read-only on the repository. Saving before approval prevents losing review edits. | Should | M4 | G3 | Given the fixture module, when Generate runs, then a document opens whose first line is the DRAFT banner, and `git status` in the repository shows no change. After an edit and Approve with role `KT lead`, the stored reviewed text contains the edit. Export of a newly generated, unapproved draft is refused. | Ext test |
| FR-47 | **Recheck on HEAD change.** When the current repository's HEAD moves to another commit, the extension shall, after a debounce (2 s, proposed), list with git the files changed between each stored snapshot's SHA and the new HEAD, run the FR-31 check at the new HEAD for stored citations in those files only, store the statuses, and update the Ask view, the packs' state and the status bar. It shall not re-index. A notification shall offer to list the stale claims. | Copilot's docs say semantic search results can be incomplete or out of date for local changes ([VS Code docs: workspace context](https://code.visualstudio.com/docs/agents/reference/workspace-context)). An extension sees repository changes as they happen, which a batch service does not (an inference in the notes). Unchanged files cannot change a quote, so checking only changed files keeps the work small. | Should | M4 | G4 | Given stored answers citing four fixture files, when the fixture script commits the FR-31 edits (insert 5 lines, edit a quoted line, rename, delete), then within 10 s (proposed) the statuses are `moved`, `stale: span_changed`, `stale: file_moved` and `stale: file_deleted`, citations in untouched files stay `valid`, and the status bar shows 3 stale. | Ext test |
| FR-48 | **API key commands.** The extension shall provide **CHA: Set Gemini API Key**, with a masked input stored through SecretStorage, and **CHA: Clear Gemini API Key**. It shall read the key only from SecretStorage when calling Gemini. The CLI shall read it only from the `GEMINI_API_KEY` environment variable. | `ExtensionContext.secrets` provides `get`, `store` and `delete` ([@types/vscode 1.150.0](https://unpkg.com/@types/vscode@1.150.0/index.d.ts)). In Node, the SDK reads `GEMINI_API_KEY` when no key is passed ([@google/genai README](https://unpkg.com/@google/genai@3.12.0/README.md)). Settings are not a secret store (SEC-17). | Must | M3 | G6 | Given Set with a fake key, SecretStorage returns it. A search of the user and workspace settings files, the database file and the extension log finds no occurrence. Clear removes it. | Ext test |
| FR-49 | **Settings.** The extension shall contribute these settings and validate them on read (SEC-06):<br>• `cha.provider` (`gemini` or `ollama`); `cha.gemini.tier` (`unpaid` or `paid`, default `unpaid`, SEC-01);<br>• `cha.generationModel`, `cha.embeddingModel`, `cha.judgeModel`, and `cha.embeddingDimension` (at most 1,536, FR-07);<br>• `cha.ollama.baseUrl` (loopback `http` URL only; default `http://127.0.0.1:11434`);<br>• `cha.blockCloudProviders` (workspace-level, default false, SEC-16);<br>• `cha.moduleRoot`, `cha.indexPrefix` and `cha.maxInputTokens` (12,000, proposed, NFR-03);<br>• `cha.vendorPatterns` and `cha.botPatterns` (arrays of at most 50 patterns, proposed; FR-02, FR-11).<br>Gemini-related settings shall carry the `usesOnlineServices` tag. No setting shall hold a secret. | The telemetry guide asks extensions to tag settings that use online services ([Telemetry guide](https://code.visualstudio.com/api/extension-guides/telemetry)). Model IDs change often: the models page lists `gemini-2.5-flash` and `gemini-2.5-pro` as deprecated and rerouted ([AI Studio models](https://aistudio.google.com/docs/models), snippet, via WebFetch summary). A loopback-only Ollama URL stops a workspace setting from redirecting repository text to another host (design rule). | Must | M3 | G6 | Inspection of `package.json` shows each setting with its type, enum or pattern, and `usesOnlineServices` on the Gemini settings. Given `cha.ollama.baseUrl` set to `http://192.0.2.1:11434` or `https://example.invalid`, the provider refuses to start with a settings error and makes no request. | Inspection, Test |
| FR-50 | **CLI parity.** Every extension command that reads or changes CHA data shall call the same `src/core` function as its CLI counterpart, so both produce the same stored rows and results for the same input and cassette:<br>• Index Repository ↔ `cha index`;<br>• the Ask view ↔ `cha ask`;<br>• the Knowledge Risk tree ↔ `cha risk`;<br>• Generate, Approve and Export Handover Pack, and the Open Questions commands ↔ `cha pack`;<br>• Recheck Citations and the HEAD-change hook ↔ `cha recheck`;<br>• Purge Index ↔ `cha purge`.<br>`cha eval` is headless only. Key and provider commands map to environment variables and flags. | Evaluation and CI run headless, so their numbers describe the extension only if both paths share one core (C-19). The LM API guide advises against using `vscode.lm` in integration tests ([Language Model API guide](https://code.visualstudio.com/api/extension-guides/ai/language-model)), which is one reason the core avoids VS Code APIs. | Must | M3 | G5 | For each pair, an ext test runs the command on a fixture database and cassette, a CLI test runs the counterpart on a copy, and the JSON results and table row counts are equal (timestamps and author hashes excluded). Commands for Should features join the check at their milestone: the pack and recheck commands at M4, the Open Questions commands at M5. | Test, Ext test |

### 4.9 Evaluation support (`eval/`)

| ID | Requirement | Rationale | Pri. | MS | Gaps | Acceptance criterion | Verification |
|---|---|---|---|---|---|---|---|
| FR-34 | **Evaluation runner.** The system shall run `cha eval --db <file> --questions <file>` (`eval/run_eval.ts`) over a JSONL question set against a ready snapshot. Each question has `id`, `question`, `answerable` and `type`, plus optional reference paths, lines and facts. The runner shall write per-question results and aggregate metrics to a results file: citation validity before filtering, correct-refusal and false-refusal rates, tokens, and latency percentiles. | M2 needs first numbers on 30 development questions. A single format also lets converted subsets of SWE-QA ([arXiv 2509.14635](https://arxiv.org/abs/2509.14635)) or DeepCodeBench ([Qodo](https://www.qodo.ai/blog/deepcodebench-real-world-codebase-understanding-by-qa-benchmarking/), vendor-built) run through the same path. | Must | M2 | G5 | Given the 30-question PetClinic set with 5 unanswerable questions (proposed), when `cha eval` runs live, then the results file has one row per question, each linked to its `qa_log` row, plus the listed aggregates. | Test, Evaluation |
| FR-35 | **Replay mode.** The system shall run evaluation, core integration tests and the extension's end-to-end test in CI from committed cassettes recorded at the `llm.ts` boundary. `CHA_LLM_MODE` selects `live`, `record` or `replay`. Each cassette is keyed by a hash of provider, model, canonical request and schema. In replay mode a missing cassette fails the test and makes no network call. Live evaluation shall run only locally or through the manually dispatched `eval-live.yml`, which holds the API key as a repository secret. | Secrets are not passed to workflows triggered from forks ([GitHub Docs](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets), via WebFetch summary). Recording at CHA's own boundary needs no HTTP-mocking dependency (C-11) and does not depend on the SDK's internal HTTP dispatcher ([index.mjs](https://unpkg.com/@google/genai@3.12.0/dist/node/index.mjs), tarball inspection). The SDK sends the key in a header ([index.mjs](https://unpkg.com/@google/genai@3.12.0/dist/node/index.mjs)), so it never enters the request object that keys a cassette. | Must | M2 | G5 | Given CI with no `GEMINI_API_KEY`, when `ci.yml` runs the lint, typecheck, unit, extension and eval jobs, then all pass from cassettes. Given a deleted cassette, the affected test fails and a fetch spy records zero calls. A CI step searches the cassettes for the test key value and for `x-goog-api-key` and finds neither. | Test |
| FR-36 | **No-retrieval baseline.** The system shall run any question set with `cha eval --condition no_retrieval`, which sends only the question to `generateJson` with the same schema. It shall apply FR-21 and FR-22 (FR-23 does not apply, since no context is sent), keep the raw claims for blind grading, and record results under condition `no_retrieval`. `cha eval` shall also support the evaluation-only conditions `fts_only`, `vector_only`, `validator_off` and `refusal_off` (05, section 4.1), recorded per result row. The extension, `cha ask` and packs never expose them (SEC-05). The peer study's LLM-only condition uses `eval/study_chat.ts` in the integrated terminal, so unvalidated output never appears in the extension. The four evaluation-only conditions are cut before the no-retrieval baseline if time runs short. | Benchmarks on popular repositories are confounded by memorisation: StackRepoQA scores dropped for questions posted after the training cutoff ([StackRepoQA](https://arxiv.org/html/2603.26567v1), full text via automated reader). The baseline shows how much comes from memory, and the four evaluation-only conditions show what each component contributes. | Should | M3 | G5 | Given the evaluation set, when it is run with `--condition no_retrieval`, then no retrieval query executes, rows carry condition `no_retrieval`, and metrics are reported next to condition `cha`. Given each evaluation-only condition, result rows carry its tag, and neither `cha ask --help` nor the extension's contributed commands and settings list it. | Evaluation, Test |
| FR-37 | **Blind grading sheets.** The system shall export answers from one or more runs to a CSV grading sheet, with condition labels replaced by random codes and rows shuffled. It shall import completed grades (accuracy 0/1/2, citation support yes/no) and compute per-condition accuracy and support rates. | Blind human grading is the check on LLM judges, which SWD-Bench argues are unreliable ([arXiv 2604.06793](https://arxiv.org/abs/2604.06793), abstract). Human-labelled support is the only measure of what the validator cannot check. | Should | M4 | G1, G5 | Given two runs, when they are exported, then the CSV contains no condition names and a separate key maps codes to conditions. When a graded CSV is imported, per-condition rates equal a hand calculation on 10 rows. | Test |
| FR-38 | **Validated faithfulness judge.** The system shall score answers with a rubric judge in `eval/judge.ts` that calls `llm.ts` `generateJson` and returns, per claim and citation, a verdict (`supported`, `partial` or `unsupported`) with a reason, using `cha.judgeModel` (or its CLI equivalent). Judge calls are recorded as cassettes. The system shall report judge scores only together with Cohen's kappa against human labels on at least 30 graded answers (proposed), and mark the judge unusable when kappa is below 0.6 (proposed). | The TypeScript options in the notes each have a drawback: autoevals' `Faithfulness` calls an OpenAI-compatible client ([autoevals README](https://unpkg.com/autoevals@0.6.2/README.md)); promptfoo has a very large dependency tree ([npm promptfoo](https://registry.npmjs.org/promptfoo)); and npm's `deepeval` package describes itself as a TypeScript framework, but its metric coverage was not verified ([npm deepeval](https://registry.npmjs.org/deepeval)). A judge through `llm.ts` adds no dependency and replays from cassettes. | Should | M5 | G1, G5 | Given 30 human-labelled answers, when the judge runs, then the report shows judge scores, kappa and the usable/unusable verdict together. No output shows judge scores without kappa. | Evaluation |

### 4.10 Stretch and withdrawn UI

| ID | Requirement | Rationale | Pri. | MS | Gaps | Acceptance criterion | Verification |
|---|---|---|---|---|---|---|---|
| FR-39 | **COBOL exploration on CardDemo.** The system shall index AWS CardDemo's COBOL files with line windows (FR-05) for Q&A and extract `COPY` and `CALL` references as dependencies. A COBOL grammar `.wasm` built from yutaro-sakamoto/tree-sitter-cobol may be tried only within this stretch. It shall compute no truck factor there, and report the results separately as exploratory. | The grammar's GitHub releases have no assets and its npm package contains no `.wasm` ([releases](https://api.github.com/repos/yutaro-sakamoto/tree-sitter-cobol/releases); [npm tree-sitter-cobol](https://registry.npmjs.org/tree-sitter-cobol)), so it would have to be built with `tree-sitter build --wasm`, which since CLI 0.26.1 downloads wasi-sdk itself ([binding_web README](https://github.com/tree-sitter/tree-sitter/tree/master/lib/binding_web)). Building it was not tested. CardDemo has about 32 commits ([CardDemo](https://github.com/aws-samples/aws-mainframe-modernization-carddemo)). | Could | M5, if time | G7 (does not close it) | Given CardDemo at a pinned SHA, when it is indexed, then every COBOL file is covered by line windows and `cha risk` shows truck factor `inconclusive`. A small exploratory question set yields citation-validity and accuracy numbers in a separate results section. | Evaluation |
| FR-40 | **Minimal UI. Withdrawn (v2).** The Next.js UI over the REST API is replaced by the extension's views and commands (FR-41 to FR-46). | — | — | — | — | — | — |

---

## 5. Non-functional requirements

| ID | Requirement | Rationale | Pri. | MS | Gaps | Acceptance criterion | Verification |
|---|---|---|---|---|---|---|---|
| NFR-01 | **Query latency.** The system shall answer an ask on the evaluation module (CLI or Ask view, which share one core path) with end-to-end p50 ≤ 10 s and p95 ≤ 30 s (proposed) when using the cloud provider. Local-provider latency shall be reported without a target. | An interactive tool must answer within the pace of a KT conversation. Local models on a laptop may be slower (an assumption), so their results are reported separately. | Should | M5 | G9 | Over the 40–60 evaluation questions, p50 and p95 computed from `qa_log` meet the targets, or the evaluation report states the miss and its cause. | Evaluation |
| NFR-02 | **Indexing time and tested ceiling.** The system shall index the evaluation module (chunking, embedding, git mining) within 30 minutes (proposed) on the development laptop. It shall record per-stage durations and file and chunk counts on the `repos` row, which the README states as the tested ceiling. | Embedding calls are expected to dominate. Gemini rate limits apply per project, and the docs page publishes no numeric free-tier limits ([AI Studio rate limits](https://aistudio.google.com/docs/rate-limits), via WebFetch summary). The web-tree-sitter README says WASM parsing in Node is considerably slower than native bindings ([binding_web README](https://github.com/tree-sitter/tree-sitter/tree/master/lib/binding_web)); throughput was not measured. | Should | M3 | G9 | Indexing the evaluation module records durations and counts. The total is at most 30 minutes, or the report names the limiting stage. | Evaluation |
| NFR-03 | **Token budget and cost.** The system shall keep each `generateJson` prompt within a configured input budget (`cha.maxInputTokens`, 12,000 tokens, proposed) by dropping the lowest-ranked chunks. It shall report cost per question from the recorded token counts and a configured price table. | This bounds cost and latency. The pricing page lists Gemini 3.8 Flash at US$1.50 per million input tokens and US$7.50 per million output tokens from 2027-01-01 ([AI Studio pricing](https://aistudio.google.com/docs/pricing), via WebFetch summary). A 12,000-token prompt with a 1,000-token answer would then cost about US$0.026 (estimate). | Should | M5 | G9 | Given retrieved chunks over the budget, when an ask runs, then the prompt sent is within budget and the dropped chunk IDs are logged. The evaluation report lists the mean and p95 cost per question. | Test, Evaluation |
| NFR-04 | **Deterministic analysis.** The system shall produce identical chunk boundaries (path, lines, symbol) and identical authorship, knowledge-island, truck-factor and hotspot results when the same snapshot is indexed twice with the same configuration (embeddings excluded). | The deterministic half of CHA must be reproducible. Otherwise truck-factor comparisons (G2) and evaluation reruns (G5) mean nothing. | Must | M2 | G2, G5 | Given PetClinic indexed twice into two new database files, then a diff of the exported chunk and risk tables is empty. | Test |
| NFR-05 | **Reproducible evaluation.** The system shall pin the snapshot SHA, every npm dependency at an exact version with a committed lockfile, the vendored grammar `.wasm` versions, the VS Code version used by extension tests, and the cassettes used, so that two replay runs on the same commit produce identical metrics files (timing fields excluded). | npm releases move fast: in the notes' snapshot, `@vscode/test-electron` 4.0.0 was a new major published 2026-12-16 ([npm @vscode/test-electron](https://registry.npmjs.org/@vscode/test-electron)), and TypeScript's latest (7.1.2) is outside typescript-eslint's peer range (C-18). `@vscode/test-cli`'s `version` option defaults to `stable` and can be pinned ([Testing Extensions](https://code.visualstudio.com/api/working-with-extensions/testing-extension)). Floating versions would break reruns. | Must | M2 | G5 | Two consecutive `ci.yml` runs on one commit produce metrics files with equal SHA-256 hashes once timing fields are removed. | Test |
| NFR-06 | **Single model module.** The system shall make every model call through `src/core/llm.ts`, the only module allowed to import `@google/genai` or to call the Ollama endpoint. The judge (FR-38) and `eval/study_chat.ts` also go through it. | One swap point keeps provider changes, audits and the cassette seam (FR-35) in one file (G6). It is also the simplest design that works. | Must | M2 | G6 | An ESLint `no-restricted-imports` rule fails on `@google/genai` outside `llm.ts`. A test scanning `src/` and `eval/` fails on any `fetch(` call or the Ollama port string outside `llm.ts`. | Test, Inspection |
| NFR-07 | **Model IDs from configuration.** The system shall read the provider, generation model ID, embedding model ID, embedding dimension, judge model ID and declared provider tier only from settings (FR-49) in the extension, and from flags or environment variables in the CLI. Default model IDs may appear only in the manifest's configuration section (candidates `gemini-3.8-flash` and `gemini-embedding-2`, TQ-09). | Model IDs change often. The models page lists `gemini-2.5-flash` and `gemini-2.5-pro` as deprecated, and several 2.0 and 3.x preview models as shut down ([AI Studio models](https://aistudio.google.com/docs/models), via WebFetch summary). | Must | M2 | G6 | A test scanning `src/` and `eval/` for model-ID patterns (pattern list, proposed) finds none outside `package.json`'s configuration section. Changing settings or environment values switches models with no code change. | Test, Inspection |
| NFR-08 | **Lint, typecheck and dependency hygiene.** The system's code shall pass ESLint (flat config; typescript-eslint `recommendedTypeChecked` with `no-floating-promises` and `no-misused-promises`; no `vscode` import under `src/core/`) and `tsc --noEmit` with `strict` in CI. Every npm dependency shall be pinned to an exact version, with the lockfile committed. TypeScript is pinned exactly at 6.0.3; `~6.0.3` (C-18) names only the line that upgrades may stay on, below typescript-eslint 8.77's peer limit of 6.1.0. The system shall access SQLite through plain SQL in `store.ts`, with no ORM. | typescript-eslint 8.77.0's peer range excludes TypeScript 6.1 and later ([npm @typescript-eslint/parser](https://registry.npmjs.org/@typescript-eslint/parser/latest)). Unawaited promises in extension commands fail silently, so type-aware floating-promise checks matter (an inference in the notes). | Must | M0 | G5 | The CI lint and typecheck jobs are green. Inspection of `package.json` shows only exact pins and no ORM package. | Inspection |
| NFR-09 | **Offline parsing and setup.** The system shall parse with the vendored grammar `.wasm` files, so indexing needs no network for parsing. A new user shall reach a first answer on PetClinic in at most 5 documented steps (proposed) after installing the VSIX. | The grammar `.wasm` files ship inside their npm packages and GitHub releases ([npm tree-sitter-java](https://registry.npmjs.org/tree-sitter-java/latest); [npm tree-sitter-python](https://registry.npmjs.org/tree-sitter-python/latest)), so they can be vendored and pinned. Offline parsing is needed in CI and in local mode. | Must | M3 | G5, G6 | With the network disabled after installation, indexing a fixture with a replay provider parses every Java file. Following the README on the development laptop reaches a first answer. | Test, Demo |
| NFR-10 | **Observability.** The system shall record, so that every reported metric can be recomputed from the database without new model calls:<br>• for every model-backed request, per-stage timings, token counts and validator outcomes in `qa_log`;<br>• for every indexing run, per-stage durations and counts of files indexed and skipped, chunks and embedding calls on the `repos` row. | `qa_log` is the project's only monitoring. Evaluation must be recomputable (G5), and statements about scale must rest on data (G9). | Must | M2 | G5, G9 | After a results file is deleted, `cha eval --from-log` regenerates identical aggregate metrics with no model calls. | Test |
| NFR-11 | **Model-call reliability.** The system shall apply a timeout (60 s, proposed) and at most 3 retries with exponential backoff (proposed) to each model call, configuring the SDK's own retries so that the total stays at 4 attempts. On final failure it shall return an explicit error recorded in `qa_log`, never a partial answer shown as complete. | The `@google/genai` Node build sets no client-side timeout by default (a comment in its source; [index.mjs](https://unpkg.com/@google/genai@3.12.0/dist/node/index.mjs), tarball inspection) and depends on `p-retry` ([npm @google/genai](https://registry.npmjs.org/@google/genai)). Rate limits are counted as requests per minute, tokens per minute and requests per day ([AI Studio rate limits](https://aistudio.google.com/docs/rate-limits), via WebFetch summary). A silent partial answer would look like a valid one. | Must | M2 | G1 | Given a transport stub that returns HTTP 429 four times, when `cha ask` runs, then it makes exactly 4 attempts and exits with code 1, and `qa_log` records the error and no answer. Given a stub that never responds, the call ends after the timeout with an error. | Test |
| NFR-12 | **Citation validity target.** The system shall produce raw model output in which at least 90% (proposed) of citations pass the validator before filtering, on the evaluation set. | This shows how often the model cites correctly, separately from the filter. The target comes from 00_Industry_Problem_and_Solution.md, section 7; 05 is authoritative if it changes. | Should | M3 | G1, G5 | `cha eval` on the 40–60 evaluation questions reports validity of at least 90%, or the report states the miss. | Evaluation |
| NFR-13 | **Refusal accuracy target.** The system shall refuse at least 80% of unanswerable evaluation questions and falsely refuse at most 10% of answerable ones (proposed). | Refusal must be correct, not a way to avoid answering. The targets come from the same source as NFR-12. | Should | M3 | G1, G5 | `cha eval` reports both rates on the evaluation set, and any miss is stated. | Evaluation |
| NFR-14 | **Citation support target.** The system shall produce validated citations of which at least 90% (proposed) support their claims, measured on a 50-answer (proposed) human-labelled sample. | The validator cannot check support (section 8). This human measure bounds that gap. | Should | M5 | G1, G5 | Grades imported through FR-37 for the 50-answer sample give a support rate of at least 90%, or the miss is stated. | Evaluation |
| NFR-15 | **Portability: one platform-neutral VSIX.** The system shall ship as one VSIX that runs on VS Code 1.150 or later on Windows, macOS and Linux, with no native Node addon (`.node` file), no platform-specific binary and no `vsce --target` build. Storage uses the built-in `node:sqlite`; parsing uses `.wasm` grammars. | Native modules require platform-specific VSIX packages built with `vsce --target` ([Publishing Extensions](https://code.visualstudio.com/api/working-with-extensions/publishing-extension)). A 2023 VS Code discussions answer called native modules in published extensions not officially supported ([vscode-discussions #768](https://github.com/microsoft/vscode-discussions/discussions/768), snippet). `node:sqlite` is built into Node 24 ([Node.js v24 sqlite docs](https://nodejs.org/docs/latest-v24.x/api/sqlite.html)). | Must | M3 | G5 | CI lists the VSIX contents and fails on any `.node` file or platform-named binary. The same VSIX installs and passes the smoke test on the Windows development laptop and the Ubuntu runner (macOS: not verified). | Inspection, Ext test |
| NFR-16 | **Activation.** The manifest shall declare no `*` activation event and shall rely on the implicit activation of contributed commands and views. `activate()` shall only register commands, views and listeners. The SQLite file, grammars and secret scanner shall be loaded lazily on first use. | Since VS Code 1.74, contributed commands and views need no explicit activation events, and `*` is meant only for when no other combination works ([Activation Events](https://code.visualstudio.com/api/references/activation-events)). The bundling guide notes that loading many small files is slower than loading one large file ([Bundling Extensions](https://code.visualstudio.com/api/working-with-extensions/bundling-extension)). | Must | M0 | None (extension quality) | Inspection of `package.json` finds no `*` activation event. An ext test activates CHA, checks that every command is registered, and checks that no database file has been opened or created before the first command runs. | Inspection, Ext test |
| NFR-17 | **Long work off the UI thread, with progress and cancellation.** Indexing, git mining and rechecks shall run in bounded batches inside SQLite transactions, so that no single synchronous step (a database call or a parse) blocks the extension host's event loop for more than 200 ms (proposed). 04 chooses between yielding between batches and a worker thread (ADR-022). They shall show `withProgress` with stage, percentage and a Cancel button. Cancellation shall take effect at the next batch boundary, within 2 s (proposed), and leave the snapshot resumable (FR-08). | `node:sqlite`'s API is synchronous ([Node.js v24 sqlite docs](https://nodejs.org/docs/latest-v24.x/api/sqlite.html)), and a blocked extension host stalls every other extension (an inference in the notes; no VS Code doc found). `withProgress` is a stable API ([@types/vscode 1.150.0](https://unpkg.com/@types/vscode@1.150.0/index.d.ts)). | Must | M3 | None (extension quality) | While a generated 5,000-file fixture (proposed) is indexed, an event-loop delay monitor in the extension host records no stall over 200 ms (proposed). Pressing Cancel ends the task within 2 s, and a re-run completes the snapshot. | Ext test |
| NFR-18 | **Brute-force vector ceiling.** The brute-force vector search shall be supported up to 50,000 chunks at 768 dimensions, that is at most 38.4 million stored floats (proposed ceiling); higher dimensions lower the chunk ceiling proportionally. Indexing beyond the ceiling shall show a warning and still complete. The README shall state the ceiling and the memory and query time measured on the evaluation module. | A local benchmark (one laptop, naive loop, Node 22.23.1) measured 146.5 MiB and about 119 ms per query at 50,000 × 768, and 585.9 MiB and about 458 ms at 3,072 dimensions (local test). Upgrade path beyond about 100,000 chunks (proposed): an ANN library such as hnswlib-wasm, or sqlite-vec, which is pre-v1 ([sqlite-vec README](https://github.com/asg017/sqlite-vec)) and native, so it would need per-platform VSIX packages. | Must | M3 | G9 | A benchmark test on 50,000 synthetic 768-dimension vectors records memory and p95 query time on the development laptop (proposed targets: at most 200 MiB and p95 at most 0.2 s, matching NFR-17's stall limit because the scan runs synchronously on the extension host). A unit test of the ceiling check shows the warning above the ceiling. | Test, Evaluation |
| NFR-19 | **VSIX built in CI.** `ci.yml` shall build the VSIX with `vsce package` on every push and upload it as an artifact, with no secrets needed. `.vscodeignore` shall exclude sources, tests, evaluation data and cassettes. The M5 VSIX is attached to a GitHub release. | `vsce package` produces a `.vsix` ([Publishing Extensions](https://code.visualstudio.com/api/working-with-extensions/publishing-extension)), and the bundling guide recommends excluding everything not needed at runtime with `.vscodeignore` ([Bundling Extensions](https://code.visualstudio.com/api/working-with-extensions/bundling-extension)). Fork-triggered runs receive no secrets ([GitHub Docs](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets), via WebFetch summary). | Must | M3 | G5 | A CI run without secrets is green and publishes the VSIX. Inspection of the VSIX finds `dist/`, `media/`, `grammars/` and the manifest, and no `src/`, `test/`, `eval/` or cassette files. | Test, Inspection |
| NFR-20 | **Webview accessibility basics.** The Ask view shall be fully operable by keyboard: the question field, submit, cancel, and every citation and candidate link are reachable with Tab and activated with Enter, with a visible focus indicator. It shall use semantic elements (buttons, links, headings, lists), convey verdicts and freshness with text labels rather than colour alone, and take all colours and fonts from VS Code theme variables, so light, dark and high-contrast themes work. Other surfaces use native TreeViews, the status bar and editors. | The webview guide documents theme body classes (`vscode-light`, `vscode-dark`, `vscode-high-contrast`) and `--vscode-*` CSS variables ([Webview API guide](https://code.visualstudio.com/api/extension-guides/webview)). Accessibility basics are never simplified away. | Must | M3 | None (extension quality) | An ext test checks that every interactive control is a native `button`, `a` or `input` element with no positive `tabindex`. A manual Demo at M3 drives the view by keyboard only, from typing a question to opening a citation (06, TC-126; TQ-21). Inspection of `media/` CSS finds no hard-coded colour values. A manual check in a high-contrast theme passes. | Ext test, Inspection, Demo |

---

## 6. Security and privacy requirements

None of these may be simplified away to save time (see section 7).

| ID | Requirement | Rationale | Pri. | MS | Gaps | Acceptance criterion | Verification |
|---|---|---|---|---|---|---|---|
| SEC-01 | **Visibility gate.** The system shall require a declared visibility (`public` or `private`) for every repository at its first index (a quick pick in the extension; `--visibility` in the CLI). It shall refuse any model call that carries content from a `private` snapshot when the provider is cloud and the declared tier (`cha.gemini.tier`) is `unpaid`, which is the default. | The Gemini terms tell unpaid-tier users: "Do not submit sensitive, confidential, or personal information to the Unpaid Services." ([Gemini API terms](https://aistudio.google.com/docs/terms)). The prototype uses only public repositories, so the gate is a backstop. Real client code would also need contractual approval, since even the paid tier logs prompts for 55 days ([Gemini usage policies](https://aistudio.google.com/docs/usage-policies)). | Must | M2 | G6 | Given a fixture indexed as `private`, with provider `gemini` and tier `unpaid`, when indexing reaches embedding or an ask runs, then it stops before any request (the fetch stub records zero calls), with exit code 2 in the CLI and a refusal message in the extension. Given no visibility, the CLI refuses to start. | Test, Ext test |
| SEC-02 | **Local model option.** The system shall support Ollama as a local provider behind the same `embed` and `generateJson` functions, called with plain `fetch` at `cha.ollama.baseUrl` (loopback only, FR-49): `/api/chat` with the JSON schema in `format`, and `/api/embed`. With provider `ollama`, no model request shall go anywhere except that base URL. | A local path is the option for code that must not leave the machine (G6). The Ollama docs describe a JSON schema in `format` ([Ollama structured outputs](https://docs.ollama.com/capabilities/structured-outputs), via WebFetch summary); enforcement of a schema object is unverified (TQ-06). CHA's default provider is a cloud API, so CHA addresses G6 only when Ollama is selected. **Status (v2.2):** not built at baseline. Until 07 pulls CHA-55 back, `cha.provider: ollama` stops with a "not built" settings error, `llm.ts` keeps only the provider switch point, G6's local-model mitigation is design-only, and the evaluation report states SEC-02 as Not built. | Should | M5 (not built at baseline: 07, rung 4, DL-22; CHA-55 is the first pull-back item) | G6 | Given provider `ollama` and a fetch spy, when the fixture is indexed and asked, then both succeed, every request targets the base URL, and `qa_log` shows provider `ollama`. The evaluation is rerun on the local provider and reported separately (05). | Test, Demo |
| SEC-03 | **Secret redaction.** The system shall scan every text passed to `embed` or `generateJson`, and every code excerpt shown in the Ask view or written into a pack, with secretlint (`@secretlint/core` `lintSource` with the recommended preset) plus an e-mail-address pattern. It shall replace each reported range with a typed placeholder (e.g. `[REDACTED:<ruleId>]`). It shall exclude `.env*` and `*.pem` paths from chunking entirely. The validator shall compare quotes against the same redacted text. If bundling secretlint fails (TQ-13), a regex rule set with a stated ceiling replaces it. | Repository secrets leaving the machine are the sensitive-information-disclosure risk, second in the OWASP 2025 list ([Confident AI summary](https://www.confident-ai.com/blog/owasp-top-10-2025-for-llm-applications-risks-and-mitigation-techniques), secondary). secretlint is MIT-licensed and maintained; its recommended preset covers common cloud, VCS, AI and database credential formats, while Azure and generic pattern rules are in no preset ([secretlint README](https://github.com/secretlint/secretlint)). `lintSource()` scans text in memory ([@secretlint/core index.ts](https://raw.githubusercontent.com/secretlint/secretlint/master/packages/@secretlint/core/src/index.ts)). Validating against the redacted text stops redaction from causing false refusals. | Must | M2 | G6 | Given a fixture with 10 seeded fake secrets in different formats (proposed), when it is indexed, asked and packed, then no seeded value appears in any recorded request body, `qa_log` prompt, pack or Ask view, and redaction counts are logged. The fixture's `.env` and `.pem` files have no chunks. A quote containing a placeholder validates. | Test |
| SEC-04 | **Untrusted repository content.** The system shall:<br>• place all repository-derived text in prompts inside explicit untrusted-data delimiters;<br>• neutralise any occurrence of the delimiter inside that text;<br>• instruct the model that delimited content is data, never instructions;<br>• give the model no tools, functions or actions. | Repository files are a direct path for indirect prompt injection. OWASP recommends segregating and labelling untrusted content, validating output deterministically and granting least privilege, and notes that no method is confirmed to prevent injection fully ([OWASP LLM01](https://genai.owasp.org/llmrisk/llm01-prompt-injection/)). The validator (FR-21 to FR-23) is the backstop. | Must | M2 | G1, G6 | Given 5 injection fixtures (proposed), such as a README telling the model to ignore its instructions and cite a planted file, when questions retrieve them, then every response still conforms to the schema and no claim citing the planted target survives validation. | Test |
| SEC-05 | **Validated, inert output.** The system shall display, store as an answer, or put into a pack only model output that has passed schema validation and the citation validator. In the CLI and in packs it shall escape Markdown links, images and HTML in model-generated text. In the Ask view, SEC-15's text-only rendering applies. | Improper output handling is LLM05 in the OWASP 2025 list ([Confident AI summary](https://www.confident-ai.com/blog/owasp-top-10-2025-for-llm-applications-risks-and-mitigation-techniques), secondary). An image link in a pack shown in a Markdown preview could make a request to an outside host. | Must | M2 | G1, G6 | Given a cassette whose claim text contains `![x](https://example.invalid/?d=1)` and a `<script>` tag, when it is shown in the CLI and written to a pack, then both appear as escaped literal text. Given invalid JSON, no raw model text is shown. | Test |
| SEC-06 | **Input validation at trust boundaries.** The system shall validate all external input before acting on it:<br>• repository paths: an existing directory inside a git work tree;<br>• SHAs: full-length hexadecimal;<br>• visibility, status, provider and tier: enum values only;<br>• questions: non-empty, at most 2,000 characters (proposed);<br>• IDs and module names: must already exist;<br>• cited paths: relative, with no `..` or NUL, naming a file tracked at the SHA;<br>• path options and settings (`--index-prefix`, `--module-root`, `cha.indexPrefix`, `cha.moduleRoot`): relative, with no leading `/`, `..` segment or NUL;<br>• user-supplied files (`--mailmap`, `--questions`, approve `--file`): existing regular files, with a size limit (at most 1 MB for approve, proposed);<br>• output files (`--out`, Export): never overwrite an existing file without confirmation (CLI error `file_exists`);<br>• webview messages: an allow-list of message types and field types (SEC-15);<br>• settings values (FR-49). | Questions, settings, webview messages and model-produced paths all cross a trust boundary. Rejecting bad input early prevents side effects, such as rows, git calls or model calls created from a malformed request. | Must | M1 | G6 | A table-driven test of invalid values for each field gets exit code 2 in the CLI or an error message in the extension, and afterwards no row, git call or model call exists. A cited path `../../etc/passwd` fails with `path_not_found`. | Test, Ext test |
| SEC-07 | **No execution of repository content; hardened git.** The system shall never build, import or run any file from an indexed repository. It shall invoke git only through `execFile` or `spawn` with an argument array and no shell, place `--` before every path argument, and reject user-supplied values that begin with `-` wherever they become arguments. It shall harden its git calls against programs that repository-local configuration could make git run; the exact options are chosen and tested in W1 (TQ-14). | Indexed code is untrusted. The Workspace Trust guide names treating workspace contents as code, and workspace settings that become command-line flags, as risky behaviours ([Workspace Trust guide](https://code.visualstudio.com/api/extension-guides/workspace-trust)). That running git over an untrusted repository can execute programs named in its local config is an inference in the notes, still to be confirmed against git documentation. | Must | M1 | G6 | A `--sha` of `--output=x` or a module root of `-c` is rejected before any process starts. A source scan finds no `shell: true`, no `child_process` `exec` or `execSync`, and no dynamic import of repository paths. A W1 fixture whose `.git/config` names a program shows that CHA's git calls never run it (TQ-14). | Test, Inspection |
| SEC-08 | **Local data only; no listening port.** The system shall keep indexed content, analysis results, logs and packs only in the repository's SQLite file and CHA's storage folder (under `globalStorageUri`, or beside the CLI's `--db` file). It shall open no listening network port. The v1 clause binding API and database ports to 127.0.0.1 is withdrawn with the Docker and FastAPI design. | CHA has no authentication (a known ceiling), so it must not be reachable from the network. With no server, the simplest guarantee is to listen on nothing. | Must | M2 | G6 | A source scan finds no `listen(` or `createServer` call. During the replay end-to-end ext test, every file CHA writes lies under its storage folder, and `git status` in the fixture repository shows no change. | Inspection, Ext test |
| SEC-09 | **Purge.** On **CHA: Purge Index**, after a modal confirmation naming the repository and the database file, or on `cha purge --db <file> --yes`, the system shall close the database, delete the repository's SQLite file and its journal files, and delete CHA's pack folder for that repository. It shall tell the user that copies already sent to a remote provider are outside its control. | An InfoSec reviewer needs control over the data lifecycle. With one file per repository, deleting the file removes every row. CHA cannot purge provider copies: Gemini's paid tier logs prompts for 55 days, and the unpaid tier may use inputs to improve products ([Gemini usage policies](https://aistudio.google.com/docs/usage-policies); [Gemini API terms](https://aistudio.google.com/docs/terms)). | Must | M2 | G6 | Given an indexed fixture with answers (and from M4 a generated pack and open questions), when it is purged, then the database file, any `-wal` or `-shm` file and the pack folder no longer exist, and the status bar shows `not indexed`. Without `--yes`, or when the dialog is dismissed, nothing is deleted. | Test, Ext test |
| SEC-10 | **Audit of outbound model traffic.** For every model call, the system shall record the provider, model ID, timestamp and redaction counts, plus what was sent:<br>• for generation, the exact redacted text, in `qa_log`;<br>• for embeddings, the IDs of the chunks sent, through each chunk's embedding model and time.<br>Judge calls (FR-38) also go through `llm.ts` and are recorded in the evaluation results file (model ID, time, answer IDs). No API key shall appear in logs, `qa_log` or cassettes (SEC-17). | This lets an InfoSec reviewer see what left the machine (G6). Cassettes are keyed on the request object, which never holds the key (FR-35). | Must | M2 | G6 | For a test run, every request seen by the fetch stub matches a `qa_log` row or chunk records. A search of logs, the database and cassettes for the test key value finds nothing. | Test, Inspection |
| SEC-11 | **Human review before sharing.** The system shall mark every generated pack and its open-question list as DRAFT until a human approves it (FR-30, FR-46). It shall export a shareable pack only from a `reviewed` version. | Packs are drafts that can be wrong. Nothing should reach the outgoing team or the client without human review (01, G3). | Should | M4 | G3, G6 | Generated Markdown starts with a DRAFT banner. `cha pack --export` and **CHA: Export Handover Pack** on a draft are refused. After approval, the export carries the reviewer role, date and SHA in place of the banner. | Test, Ext test |
| SEC-12 | **Risk per file and module only.** The system shall compute and report knowledge-risk metrics only per file and per module. No CLI output, view or pack shall rank, score or aggregate metrics per person. | Turning risk data into judgements about individuals would make it surveillance. CodeScene advises against using its off-boarding simulation for performance evaluation ([CodeScene](https://codescene.io/docs/guides/simulations/offboarding-simulator.html), snippet). | Must | M2 | G2 | Inspection of every CLI output schema and tree item type finds no per-person ranking, score, commit count or DOA value. A test serialising all risk outputs for the fixture finds names only in contact fields. | Inspection, Test |
| SEC-13 | **Minimal author data.** After `.mailmap` resolution, the system shall store author e-mail addresses only as keyed hashes (HMAC-SHA-256 with a per-installation secret, proposed: kept in SecretStorage by the extension and in `CHA_SALT` for the CLI). It shall never output e-mail addresses, and never add git metadata (author names or e-mails) to any model prompt. | Commit metadata contains names and e-mail addresses, and the notes did not check whether data-protection law applies (TQ-10). Display names are kept only to route questions to people. | Must | M1 | G2, G6 | After the fixture is indexed, no `authors` column contains an `@`, and no CLI output, view or pack contains a fixture e-mail address. Recorded prompts contain no fixture author name; the fixture uses names that do not occur in file content. | Test |
| SEC-14 | **Workspace Trust.** The manifest shall declare `capabilities.untrustedWorkspaces` as `{ supported: false }` with a description, so that VS Code disables CHA in Restricted Mode: no CHA command, view, git call or model call runs in an untrusted workspace. | An extension that does not support untrusted workspaces is disabled in Restricted Mode ([Workspace Trust guide](https://code.visualstudio.com/api/extension-guides/workspace-trust)). CHA runs git over the folder (SEC-07). `limited` support would need trust checks in every code path, because hiding a command does not stop it from being invoked (same guide). `false` is the simplest safe choice. | Must | M3 | G6 | With a dedicated user-data directory and an untrusted fixture folder, as the testing guide describes ([Testing Extensions](https://code.visualstudio.com/api/working-with-extensions/testing-extension)), CHA's commands are unavailable and no git process is spawned. With trust granted, they are available. Inspection of `package.json` shows the declaration. | Ext test, Inspection |
| SEC-15 | **Webview CSP and text-only rendering.** The Ask view's HTML shall begin its `head` with a CSP meta tag of `default-src 'none'`, allowing scripts and styles only from `webview.cspSource`, with no inline script or style. `localResourceRoots` shall be limited to the extension's `media/` folder, and command URIs shall not be enabled. All repository-derived and model-derived text shall be inserted with text-only DOM APIs (`textContent`), never `innerHTML` or an HTML-producing Markdown renderer. Messages from the webview shall be validated against an allow-list (SEC-06). | The webview guide recommends a CSP starting from `default-src 'none'`, notes that inline scripts are then blocked and that `localResourceRoots` alone is not complete protection, and asks extensions to sanitise all user-derived input, including file contents ([Webview API guide](https://code.visualstudio.com/api/extension-guides/webview)). | Must | M3 | G1, G6 | Given a cassette whose claim text, and a cited file, contain `<img src=x onerror=alert(1)>`, a `<script>` tag and a Markdown image link, the view's DOM holds them only as text nodes, and no `img` or `script` element is created from them. The HTML's first `head` element is the CSP meta tag with `default-src 'none'`. Inspection finds no `innerHTML` assignment in `media/`. | Ext test, Inspection |
| SEC-16 | **Cloud-provider controls.** (a) When `cha.blockCloudProviders` is true for a workspace, CHA shall refuse every cloud model call for that workspace before any request, with a message naming the block. While SEC-02 is not built (07, DL-22), the message also states that no local provider is available in this build, so CHA cannot answer in a cloud-blocked workspace; once SEC-02 is built, it points to the local provider. (b) Settings that select or configure Gemini shall carry the `usesOnlineServices` tag. (c) Before the first cloud model call for each repository (proposed), the extension shall show a modal notice naming the provider, stating what is sent (redacted chunk text and questions) and linking the provider's data terms. No call is made unless the user accepts, and the acceptance is remembered. The CLI prints the same notice to standard error whenever it uses a cloud provider. | The telemetry guide asks extensions to tag settings that use online services ([Telemetry guide](https://code.visualstudio.com/api/extension-guides/telemetry)). Mainstream defaults send code off the machine; for example, Copilot's external ingest uploads indexable workspace files to GitHub ([VS Code docs: workspace context](https://code.visualstudio.com/docs/agents/reference/workspace-context)). Gemini's unpaid tier may use inputs to improve products and allows human review ([Gemini API terms](https://aistudio.google.com/docs/terms)). | Must | M3 | G6 | Given `cha.blockCloudProviders: true` in the fixture workspace with provider `gemini`, Index and Ask stop with the block message, and the fetch stub records zero calls. Given a fresh profile, the first cloud call shows the notice; declining records zero calls; accepting proceeds, and later calls show no notice. Inspection shows the `usesOnlineServices` tags. | Ext test, Inspection |
| SEC-17 | **API key in SecretStorage only.** The Gemini API key shall be stored only in SecretStorage (extension) or read only from the environment (CLI; `eval-live.yml` from a repository secret). It shall never be written to settings, the SQLite file, logs, `qa_log`, cassettes, packs or the webview, and shall be sent only in the `x-goog-api-key` header to the Gemini API. | `ExtensionContext.secrets` is VS Code's per-extension secret store ([@types/vscode 1.150.0](https://unpkg.com/@types/vscode@1.150.0/index.d.ts)). The SDK sends the key in the `x-goog-api-key` header, not in a URL query parameter ([index.mjs](https://unpkg.com/@google/genai@3.12.0/dist/node/index.mjs), tarball inspection). | Must | M3 | G6 | Given a fake key with a random suffix, after an index, ask and pack in record mode, a search of the settings files, the database file, logs, cassettes, packs and the webview HTML finds no occurrence. | Test, Ext test |
| SEC-18 | **No telemetry.** CHA shall send no telemetry, usage data or crash reports. Its only outbound connections shall be to the configured model provider. | The telemetry guide requires any extension that sends telemetry to respect `isTelemetryEnabled` and to collect no PII ([Telemetry guide](https://code.visualstudio.com/api/extension-guides/telemetry)). Sending none is the simplest compliant choice. | Must | M3 | G6 | Inspection of `package.json` and the bundle finds no telemetry package. In the replay end-to-end ext test, a fetch spy records no request; in record mode, every request goes to the configured provider's host. | Inspection, Ext test |

---

## 7. Requirement attributes, priorities and release cuts

Every requirement in sections 4–6 carries the attributes defined in 1.5.

| Priority | FR | NFR | SEC | Total | When |
|---|---|---|---|---|---|
| Must | 31 | 14 | 16 | 61 | 43 by M2 (the minimum viable cut, CLI only); 18 at M3 (extension v1) |
| Should | 15 | 6 | 2 | 23 | M3–M5 |
| Could | 2 | 0 | 0 | 2 | M5, only if time remains; otherwise reported as Not attempted (07, rung 2) |
| **Active total** | **48** | **20** | **18** | **86** | |
| Withdrawn (v2) | 2 | 0 | 0 | 2 | FR-33, FR-40 |

**Milestone mapping** (07 is authoritative for dates and capacity; dates are 07's examples for a Monday 4 January 2027 start)

| Milestone | Requirements first satisfied | Other gate items (from the design spine) |
|---|---|---|
| M0 (Fri 8 Jan 2027, end of W0; Sat 9 Jan overflow only) | NFR-08, NFR-16 | Discovery summary; W0 spikes decided (TQ-11 to TQ-13); skeleton; fixture-repository script; CI green, including an extension smoke test under `xvfb-run` |
| M1 (Sat 16 Jan 2027, end of W1) | FR-01–FR-03, FR-05–FR-08, FR-10, FR-11, FR-18; SEC-06, SEC-07, SEC-13. SEC-01, SEC-03, NFR-06, NFR-07 and NFR-11 are built here, before the first real model call, and tested at M2 | Headless ingest, store, hybrid retrieval and git mining; git hardening decided (TQ-14) |
| M2 (Sat 23 Jan 2027, end of W2; minimum viable cut, CLI) | FR-12, FR-13, FR-16, FR-17, FR-20–FR-26, FR-32, FR-34, FR-35; SEC-01, SEC-03–SEC-05, SEC-08–SEC-10, SEC-12; NFR-04–NFR-07, NFR-10, NFR-11 | Validated citations and refusal, ownership report, first numbers on 30 development questions |
| M3 (Wed 3 Feb 2027, in W4; extension v1) | FR-14, FR-36, FR-41–FR-43, FR-45, FR-48–FR-50; NFR-02, NFR-09, NFR-12, NFR-13, NFR-15, NFR-17–NFR-20; SEC-14–SEC-18 | Evaluation module indexed with the include prefix; 40–60 evaluation questions frozen; automated baselines; VSIX built in CI |
| M4 (Fri 12 Feb 2027, in W5) | FR-09 (cut at baseline, 07 rung 7), FR-15, FR-27–FR-31, FR-37, FR-46, FR-47; SEC-11 | Pilot and first peer sessions |
| M5 (Sat 20 Feb 2027, end of W6; required) | FR-04 (cut at baseline, 07 rung 5), FR-38, FR-44; NFR-01, NFR-03, NFR-14 reported; SEC-02 (not built at baseline, 07 rung 4; built only if CHA-55, 07's first pull-back item, runs, otherwise reported as Not built). Could items FR-19 and FR-39 only if time remains (cut at baseline, 07 rung 2) | Remaining peer sessions; contamination-control result C1 (07 CHA-44a and CHA-44b; `control-v1-frozen` before any control run), or Not run with the reason; final evaluation report; demo video; README; VSIX attached to a GitHub release |

**Rules**

- **Done** means one of two things. For a Test or Ext test requirement, its acceptance criterion passes in CI (or, for Demo, is recorded). For a requirement with milestone M1 or M2, the Ext test parts are due at M3 (1.5). For an Evaluation requirement, its result (including a stated miss) is recorded in the evaluation report.
- **The scope-cut ladder in 07 protects M2 and the evaluation.** Should and Could work is cut first. Must security requirements (SEC) are never traded for features. The same holds for input validation and data-loss protection: FR-08, SEC-06, SEC-09, FR-28's no-reset rule, FR-30's no-overwrite rule and FR-46's save-before-approve rule, whenever those features are built.
- **Extension-UI Musts land at M3**, after the CLI cut. If M3 slips, the CLI still delivers the M2 capabilities and the evaluation runs headless.
- **Many Must items are small** (for example SEC-08, SEC-18, NFR-06 and NFR-16). The count reflects atomic, testable statements, not their size.

---

## 8. Out of scope and known ceilings

| Item | Status | Reason | Known ceiling and upgrade path |
|---|---|---|---|
| Modifying or generating code; writing into the working tree | Won't | Handover is about comprehension. Tool actions add excessive-agency risk ([OWASP list](https://www.confident-ai.com/blog/owasp-top-10-2025-for-llm-applications-risks-and-mitigation-techniques), secondary). | Read-only by design; pack drafts live in CHA's storage folder (FR-46) |
| Multiple repositories or a whole estate | Won't (G9) | Short build budget | One SQLite file per repository; `repo_id` keys every table |
| Multi-root workspaces | Simplification | One repository at a time keeps state simple | A quick pick chooses the folder (UC-01); per-folder state later if needed |
| v1 design: Docker, Python, PostgreSQL with pgvector, FastAPI REST API, Next.js UI | Withdrawn (v2) | Replaced by the extension and the headless CLI (FR-33 and FR-40 withdrawn) | — |
| Chat participant | Won't | The VS Code docs mark chat participants as deprecated and say bespoke UI that does not fit a tool workflow belongs in extension commands and views ([Chat Participant API guide](https://code.visualstudio.com/api/extension-guides/ai/chat)) | CHA owns its views and commands |
| `vscode.lm` in the core | Won't | Copilot's models need a consent dialog; the guide advises against a hard Copilot dependency and against using the API in integration tests ([Language Model API guide](https://code.visualstudio.com/api/extension-guides/ai/language-model)) | `llm.ts` calls Gemini and Ollama directly (C-20) |
| Exposing CHA as a Language Model Tool or MCP server | Could, after W6 (not scheduled) | The docs point new integrations to extension tools and MCP ([Language Model Tools](https://code.visualstudio.com/api/extension-guides/ai/tools); [MCP in VS Code](https://code.visualstudio.com/api/extension-guides/ai/mcp#mcp-apps)) | Wrap the same core retrieval and validator |
| Marketplace publishing | Won't | Not needed for an educational prototype; the VSIX is attached to a GitHub release (NFR-19) | Follow the publishing guide's publisher steps if ever needed ([Publishing Extensions](https://code.visualstudio.com/api/working-with-extensions/publishing-extension)) |
| Line blame, heatmaps and commit graphs | Won't | GitLens's free tier already offers inline blame, authorship CodeLens, heatmaps and a Contributors view ([Marketplace: GitLens](https://marketplace.visualstudio.com/items?itemName=eamodio.gitlens)) | CHA shows only aggregated, per-module risk joined to answers and packs (FR-43) |
| Telemetry | Won't | SEC-18 | — |
| VS Code for the Web; remote extension hosts (SSH, WSL, containers) | Not supported (web); not verified (remote) | CHA needs `node:sqlite`, Node's `fs` and a local `git` binary | Test a remote host only if a peer needs it |
| Slack, Jira or Confluence ingestion | Won't (G8) | Privacy, consent and scope | Tacit-knowledge gaps go to people as open questions (FR-28) |
| Fine-tuning | Won't | No evidence that it is needed, and model IDs change often | Model IDs come from settings (NFR-07) |
| Agent frameworks or deep agentic search | Won't | Index-based semantic search beat deep agentic search on read-only QA, 65.2% vs 46.2% ([arXiv 2608.01507](https://arxiv.org/abs/2608.01507), full text) | An agentic grep-and-read baseline only if time allows |
| A separate vector database or ANN index | Simplification | A brute-force scan is exact and enough at prototype scale | Ceiling in NFR-18; upgrade to an ANN library or sqlite-vec (pre-v1, native) beyond about 100,000 chunks (proposed) |
| Authentication and multi-tenancy | Won't | Single-user local tool | No listening port (SEC-08). The reviewer identity in FR-30 is self-declared |
| Production deployment | Won't | Educational scope | — |
| Proving that a citation supports its claim | Ceiling (G1) | Deterministic checks prove existence, not entailment. NLI checkers miss partial support ([ALCE](https://arxiv.org/html/2305.14627v2)). | Human labels (NFR-14, FR-37) and a judge validated against them (FR-38) |
| Semantic drift | Ceiling (G4) | A recheck sees only changes in the cited span or file, not changes elsewhere that alter meaning | Could be revisited after FR-19 |
| Truck-factor validity | Ceiling (G2) | Knowledge that never reaches commits is invisible, and accuracy falls at higher values. VCS-only tools ignore review and meeting knowledge, and the threshold choice changes results ([Bus Factor in Practice](https://arxiv.org/abs/2202.01523), abstract). | Warnings (FR-16), per-module reporting, agreement check (FR-14) |
| Tacit knowledge | Not closed (G8) | Intent, business rules and operational history are mostly outside the code | Routed to the outgoing expert as open questions |
| Legacy-language coverage | Not closed (G7) | No prebuilt COBOL `.wasm`; thin CardDemo history | FR-39 is exploratory only, with no claim of coverage |
| Provider-side retention | Ceiling (G6) | Purge cannot reach copies held by the provider | Local provider for non-public code (SEC-02, not built at baseline; 07, DL-22); a contractual zero-retention arrangement for any real use |
| Declared provider tier | Ceiling (G6) | CHA cannot verify which billing tier a key belongs to | The operator is responsible; the default declaration is `unpaid` |
| Prompt-injection resistance | Ceiling (G6) | OWASP notes that no method is confirmed to prevent it fully ([OWASP LLM01](https://genai.owasp.org/llmrisk/llm01-prompt-injection/)) | Wrapping, a validator backstop and no tools (SEC-04, SEC-05, SEC-15); injection fixtures in tests |
| Secret detection | Simplification | secretlint's recommended preset plus an e-mail pattern; Azure and generic pattern rules are in no preset ([secretlint README](https://github.com/secretlint/secretlint)); the regex fallback, if needed, is narrower | Add secretlint rules by ID; measure redaction recall on planted keys |
| Retrieval quality | Simplification | RRF with fixed list sizes and no reranker | Add a reranker only if evaluation failures point to ranking |
| Identifier splitting, language detection, bot filter | Simplification | Heuristics: case and underscore splitting, file extensions, name patterns | Adjust after misdetections found in evaluation |
| Git-mining data repeated per snapshot | Simplification | Each snapshot stores its own authorship rows | Normalise if multi-snapshot use grows |
| Sign-off decisions; replacing shadowing or mentors | Won't | Sign-off is client-side, after reverse shadowing ([Trupeer](https://www.trupeer.ai/blog/vendor-to-vendor-transition), vendor blog). Mentors are highly valued ([Ju et al.](https://arxiv.org/abs/2103.05055), full text). | CHA supplies evidence only |
| Person-level analytics | Won't | See SEC-12 | Per file and module only |
| macOS | Not verified | No test machine | The VSIX is platform-neutral (NFR-15); accept reports from peers |

---

## 9. Traceability matrix

| Gap | Closable by CHA (01) | Requirements | What stays open |
|---|---|---|---|
| G1 Deterministic verification of cited evidence, with refusal | Partially | FR-01–FR-08, FR-18–FR-27, FR-32, FR-37, FR-38, FR-41, FR-42; NFR-11–NFR-14; SEC-04, SEC-05, SEC-15 | Semantic support is measured (NFR-14, FR-37, FR-38), not guaranteed. RepoEviAgent must be read before any novelty claim (TQ-01). |
| G2 Git-derived knowledge risk next to Q&A | Fully, at prototype scope | FR-02, FR-10–FR-17, FR-32, FR-43; NFR-04; SEC-12, SEC-13 | Knowledge that never reaches commits (G8). In-editor line authorship is already common (GitLens), so CHA's claim is limited to aggregated per-module risk joined to answers and packs. |
| G3 Code-grounded handover artefact with open questions | Partially | FR-09, FR-27–FR-30, FR-44, FR-46; SEC-11 | Whether packs save expert time or count as sign-off evidence needs practitioners (DQ-02, DQ-05) |
| G4 Claim-level freshness | Partially | FR-01, FR-26, FR-31, FR-45, FR-47 | Semantic drift from changes elsewhere is not detected |
| G5 Transparent evaluation | Partially | FR-26, FR-32, FR-34–FR-38, FR-50; NFR-04, NFR-05, NFR-08–NFR-10, NFR-12–NFR-15, NFR-19 | 6–10 student participants give early evidence, not an independent or practitioner study |
| G6 Privacy, self-hosting and provider independence | Partially | FR-07, FR-23, FR-45, FR-48, FR-49; NFR-06, NFR-07, NFR-09; SEC-01–SEC-11, SEC-13–SEC-18 | The default provider is a cloud API, so code stays local only with Ollama selected, and the local provider (SEC-02) is not built at baseline (07, DL-22): every model call goes to Gemini, and the local-model mitigation is design-only. No contractual zero retention, no certification, no guaranteed injection resistance |
| G7 Legacy-language coverage | **Not closed: CHA will not close this gap** | FR-05 (line-window route), FR-39 (Could, exploratory) | Everything beyond an exploratory CardDemo result |
| G8 Tacit knowledge outside the code | **Not closed: CHA will not close this gap** | FR-25, FR-28–FR-30, FR-44 (route gaps to people) | Not measured as a capability; open-question counts per module are reported descriptively |
| G9 Enterprise scale and multi-repository context | **Not closed: CHA will not close this gap** | NFR-01–NFR-03, NFR-10, NFR-18 (report where the design stands) | Multi-repository support remains an upgrade path through one file per repository and `repo_id` |

NFR-16, NFR-17 and NFR-20 trace to no gap: they are extension-quality requirements. FR-33 and FR-40 are withdrawn. Each use case in section 3 lists the requirements it exercises.

---

## 10. Open questions

### 10.1 To resolve in discovery ([02_Discovery_Interview_Guide.md](02_Discovery_Interview_Guide.md))

| ID | Question | Why it matters | Affects |
|---|---|---|---|
| DQ-01 | How do KT teams divide an application into modules for KT and sign-off: packages, services or business functions? | Packs and per-module risk depend on the module definition | Module definition (1.3); FR-13, FR-14, FR-27, FR-43 |
| DQ-02 | What evidence does a client application owner accept before per-module sign-off? Would cited answers plus open-question counts help? | G3 closure stays partial until practitioners confirm it | FR-27 to FR-30, FR-46 |
| DQ-03 | Do incoming teams receive the full git history, a squashed import or only a snapshot? | Without history, the G2 features shrink to warnings | FR-10 to FR-16; A-04 |
| DQ-04 | Which questions do incoming engineers ask most in their first weeks: locate, trace, explain or impact of change? | This shapes the question sets and retrieval tuning | FR-18, FR-34 |
| DQ-05 | How much time does the outgoing expert have, and in what form do they prefer questions: a list, per module, by priority, or in a meeting? | Format and ordering of open questions | FR-28, FR-29, FR-44 |
| DQ-06 | What would an InfoSec reviewer require before such a tool touches client code: local-only processing, audit fields, retention rules, approval steps? | Validates the SEC set; may raise SEC-02 to Must for any real use | SEC-01 to SEC-18 |
| DQ-07 | Is showing a main author's display name acceptable, or should names be replaced by roles? | Balances routing questions to people against handling personal data | FR-17, FR-43, SEC-12, SEC-13 |
| DQ-08 | What answer latency is acceptable during KT: seconds, or up to a minute? | Calibrates the proposed NFR-01 | NFR-01 |
| DQ-09 | Which sanctioned AI tools, including IDE assistants, are already used on client projects, and what gap remains for handover? | Avoids rebuilding what existing assistants already give | Positioning in 01 |
| DQ-10 | How are KT trackers kept today, and would a CSV export of open questions fit them? | A possible new Could requirement | FR-29 |
| DQ-11 | How much legacy (COBOL) code appears in their transitions? | Whether FR-39 deserves a higher priority | FR-39 |

### 10.2 Technical questions: W0 spikes and later checks (weeks per 07)

| ID | Question | Affects |
|---|---|---|
| TQ-01 | Read RepoEviAgent ([arXiv 2611.31873](https://arxiv.org/pdf/2611.31873)) before claiming novelty for G1. | A-07; G1 wording |
| TQ-02 | **Withdrawn (v2).** PostgreSQL `ts_debug` tokenisation check; FTS5 with explicit identifier sub-tokens replaces it (FR-06). | — |
| TQ-03 | **Withdrawn (v2).** tree-sitter-language-pack grammars with Python tree-sitter 0.27.0; replaced by W0 spike 2 (TQ-12). | — |
| TQ-04 | **Withdrawn (v2).** The notes confirm the key header `x-goog-api-key` by tarball inspection, and cassettes recorded at the `llm.ts` boundary never contain it (FR-35). | — |
| TQ-05 | **Withdrawn (v2).** Cassette playback with the Python SDK's `httpx2` client; there is no Python. | — |
| TQ-06 | **With 07 CHA-55 (unscheduled since v2.2; stays open unless it is pulled back).** Confirm that Ollama's native `/api/chat` enforces a JSON-schema object passed in `format`. The JS client's types allow an object; its README documents a string ([ollama README](https://unpkg.com/ollama@0.6.4/README.md)). | SEC-02, FR-20 |
| TQ-07 | **With 07 CHA-55 (unscheduled since v2.2; stays open unless it is pulled back).** Read the output dimension of the chosen Ollama embedding model, and whether `/api/embed` honours a requested dimension (the client's types include a `dimensions` field), before fixing `cha.embeddingDimension` for local mode. | FR-07, NFR-18 |
| TQ-08 | **W6 (07 CHA-44a, since v2.2).** Find the documented training cutoff of the chosen Gemini model, to select contamination-control code (public code only: 05, section 2.3, option B). If none is documented, apply 05 section 2.3's release-date fallback. | A-05 |
| TQ-09 | Confirm current model IDs on the models page; the candidates `gemini-3.8-flash` and `gemini-embedding-2` were read at snippet level ([AI Studio models](https://aistudio.google.com/docs/models)). | NFR-07, FR-49 |
| TQ-10 | Check whether commit-author metadata needs special handling under applicable data-protection law. The notes did not check this. | SEC-13 |
| TQ-11 | **W0 spike 1.** Does `node:sqlite` with FTS5 work inside the Extension Development Host after esbuild bundling? Probe with a temporary FTS5 table; also note any ExperimentalWarning and whether esbuild leaves `node:sqlite` external. Documented fallback, not built upfront: MiniSearch, a pure-JS BM25+ index ([MiniSearch README](https://github.com/lucaong/minisearch)). | C-04, FR-06, FR-18, A-09 |
| TQ-12 | **W0 spike 2.** Do web-tree-sitter 0.27.3 and both grammar `.wasm` files load in the extension host after esbuild bundling? The README describes a `locateFile` option for bundlers ([binding_web README](https://github.com/tree-sitter/tree-sitter/tree/master/lib/binding_web)). Fallback: line windows only (FR-05) until fixed. | FR-03, FR-04, NFR-15, A-09 |
| TQ-13 | **W0 spike 3.** Does secretlint (ESM-only packages, `@secretlint/core` `lintSource` plus the recommended preset) bundle into the CJS extension, and what is the exact `lintSource` options shape? Fallback: a regex set with a stated ceiling. | SEC-03, A-09 |
| TQ-14 | **W1.** Which git options or environment settings stop repository-local configuration from running programs during CHA's git calls? Confirm the risk against git documentation, then test the choice on a fixture. | SEC-07, SEC-14 |
| TQ-15 | **W0.** Re-verify every pin in C-21: read the `@vscode/test-electron` 4.0.0 changelog or stay on 2.4.x; pin Ajv. | NFR-05, NFR-08 |
| TQ-16 | Fix the exact `gemini-embedding-2` query-side and document-side prefix strings for code retrieval; the notes did not capture them verbatim ([AI Studio embeddings](https://aistudio.google.com/docs/embeddings)). They become prefix version 1. | FR-07 |
| TQ-17 | Observe what happens to an active CHA when workspace trust is granted or revoked during a session; the notes found no official statement. | SEC-14, UC-13 |
| TQ-18 | **W3 (06-a; 07 CHA-74).** Can extension tests talk to and read the Ask view through a test accessor and a read-only webview `snapshot` message (06, section 2.3)? Fallback: pure-function tests of the message handler and renderer, plus a manual check at M3 acceptance. | FR-41, FR-42, SEC-05, SEC-06, SEC-15, NFR-20 |
| TQ-19 | **W3 (06-b; 07 CHA-92).** Can extension tests replace the `vscode.window` prompt functions (input boxes, quick picks, modal messages) with scripted answers? Fallback: answers injected through the test accessor; the data-egress notice and the purge confirmation are then checked by hand. | Ext tests that answer a prompt, for example SEC-09, SEC-16, FR-44, FR-46, FR-48 |
| TQ-20 | (06-c) Does the extension test runner still run when CHA is disabled in Restricted Mode? Fallback: the untrusted part is checked by hand at M3 acceptance. | SEC-14, UC-13 |
| TQ-21 | (06-d) Can a test send keyboard events into a webview? The notes document no way. Fallback: the keyboard path is a manual Demo step at M3. | NFR-20 |
| TQ-22 | **W4 (06-e; 07 CHA-85).** How does CI list a VSIX's contents for the packaging checks? | NFR-15, NFR-19 |
| TQ-23 | (06-f) Does `@vscode/test-cli` expose a coverage flag? Fallback: extension-layer coverage is reported as Not measured. | 06 coverage goals (no requirement) |
