# Project plan and roadmap

**Project:** Codebase Handover Assistant (CHA) · **Document:** 07 of the set in `docs/` · **Version:** 2.2, 22 December 2026 (v2.1 and v2.0: 22 December 2026; v1.0: 21 December 2026) · **Status:** baseline for M0 of the extension design; re-planned at every milestone gate

> **Purpose.** This is an educational student project, written for learning and for software-engineering interview preparation. It is not a product, and nothing here is a business plan.

## Version 2.2 — 22 December 2026

**Decision (DL-22).** The student approved a swap in the v2.1 plan: CHA-44, the contamination-control set (4.5 h), is scheduled, and CHA-55, the local provider via Ollama and its rerun (3 h), is unscheduled. The extra 1.5 h come from the W6 Saturday buffer, so the buffer falls from 8 h to 6.5 h (proposed). Reason: the control set measures whether answers come from the model's memory of public code, a known threat (StackRepoQA's post-cutoff drop in 01 and 05; R-11), and that matters more for honest evaluation results than the local-provider rerun.

| Area | What changed in this document |
|---|---|
| Capacity and buffer (4.2) | 196 h planned of 202.5 h. The buffer is 6.5 h: 0.5 h in W1, 3 h in W2 and 3 h on W6 Saturday (was 4.5 h). The 1.5 h come from W6 Saturday because W3–W5 have no slack and the W1–W2 hours are the M2 cushion. Everything now fits only up to a velocity factor of about 1.03 (was 1.04) |
| Backlog (6) | CHA-44 is split, as its row required, into CHA-44a (training cutoff, public repository, 15 questions, second-person verification, `control-v1-frozen`; 3.5 h) and CHA-44b (index, `cha` and `no_retrieval`, blind grading, results; 1 h), both in the M5 table. CHA-55 is cut at baseline again (rung 4). CHA-31 also books a control-set verifier. No other ID or estimate changes |
| Timeline (5, 7) | CHA-44a takes CHA-55's W6 Wednesday–Thursday slot; CHA-44b runs on Friday, after the freeze. Milestones and dates are unchanged |
| SEC-02 and G6 | Not built at baseline: `cha.provider: ollama` keeps its "not built" settings error, `llm.ts` keeps the provider switch point, and G6's local-model mitigation is design-only. The report states SEC-02 as Not built. The cloud-block setting, secret redaction, SecretStorage and the free-tier rule (no private code to Gemini's unpaid tier) still ship |
| Control repository | Option B only (05, section 2.3): public code committed after the generation model's documented training cutoff (TQ-08), or 05, section 2.3's release-date fallback (proposed). Option A, an unpublished project, is not available: SEC-01 blocks private code on the unpaid tier, and there is no local provider |
| Scope-cut ladder (10) | Rung 4 is applied again. New rung 16 (CHA-44) takes rung 4's place in the fire order. CHA-55 is the first pull-back item if buffer remains after W5, unless rung 16 has fired |
| Risks (9) | R-18's likelihood returns to L, because Ollama does not run at baseline. R-20 adds the control-set verifier to W6's helper load. R-01, R-05, R-11, R-12 and R-14 are updated for the smaller buffer and the control set |
| Deliverables (12) | The control set and its `control-v1-frozen` tag are planned evaluation assets; the report states SEC-02 as Not built |

## Version 2.1 — 22 December 2026

**Decision (DL-21).** The student added a sixth build week, W6, which resolves DL-19 with its option 2. The timeline is now W0–W6, and M5 falls at the end of W6 (example Sat 20 February 2027). Milestone content is unchanged. The added 30 h go to the student's priorities, in this order: (1) return to 4.5 h days if the arithmetic fits; it does not, so the plan stays at 5 h a day (4.2); (2) fully fund the G3/G4 features and their metrics; (3) restore four items that v2.0 cut at baseline (rungs 3, 4, 6 and 8) and schedule one unscheduled item (CHA-64, new rung 14); (4) keep a buffer of at least 1 day (proposed).

| Area | What changed in this document |
|---|---|
| Timeline (sections 4, 5, 7) | W0–W6. M0–M2 keep their dates. M3 stays at about Wed 3 Feb, because W3 cannot hold M3's 41.5 h. M4 moves to Fri 12 Feb, after the G3/G4 build in W5. M5 moves to Sat 20 Feb, the end of W6. A Week 6 plan is added |
| Capacity (2.1, 4.2) | 4.5 h a day was tried first (R-14) and does not fit: 182 h against 185 h of Must, protected and fully funded G3/G4 work, before any buffer. The plan stays at 5 h a day: 202.5 h of capacity, 194.5 h planned, and an 8 h buffer |
| Backlog (6) | No ID or estimate changes. G3/G4 (CHA-38 to CHA-41, CHA-88, CHA-89) is funded in W5. Its metrics are scheduled in W6: CHA-62 (T12), CHA-66 (T13) and CHA-51 (T17, T18). Restored: CHA-78 (FR-44), CHA-37 (FR-15), CHA-55 (SEC-02), CHA-63 (FR-38) and CHA-64. CHA-31 also books the pack reviewers. Rows moved to the milestone that delivers them |
| Scope-cut ladder (10) | Rungs 3, 4, 6 and 8 are restored; rungs 1, 2, 5 and 7 stay applied. New rungs 14 (repeat runs) and 15 (G3/G4 metrics). A fire order now sets the cut sequence, and the trigger thresholds are recomputed |
| Risks (9) | R-01's impact is lowered to M. R-14 stays H/H, now over seven weeks. R-17 and R-18 have their likelihood raised to M, because the judge and Ollama now run. The fallback hours in R-05, R-21 and R-26 come from the buffer |
| Deliverables (12) | The sample handover pack and the packs-and-freshness demo scene are now planned, not optional |

## Version 2.0 — 22 December 2026

**Decision (DL-13).** CHA is now an all-in-one VS Code extension written in TypeScript, plus a headless Node CLI (`cha`) over the same core modules for the M2 cut, evaluation and CI. The student chose this on 22 December 2026 over the recommended thin-client option (a TypeScript extension over the existing Python backend). Version 1.0 planned a Python CLI, FastAPI and PostgreSQL with pgvector in Docker; none of that remains. The extension replaces the old stretch UI and becomes the main interface after the M2 CLI cut. Week 5 is required, and there is no optional buffer. *(Timeline superseded by v2.1, DL-21: W0–W6, M5 at the end of W6; DL-19 resolved with option 2.)*

| Area | What changed in this document |
|---|---|
| Timeline (sections 4, 5, 7) | Six milestones, M0–M5, over W0–W5. M3 is extension v1, M4 adds packs in the editor and the HEAD-change recheck, and M5 (end of W5) is required. v1's split of W5 into reserved and optional days (DL-08) is superseded (DL-14) |
| Capacity (2.1, 4.2) | Planned at 5 h a day, the R-14 ceiling, instead of 4.5 h (DL-15). The load check shows that Must work plus the protected evaluation fill all but 7.5 h of the six weeks, so the G3/G4 Should features are funded only from that cushion. The student decides this before W0 Day 1, and option 1 applies if no choice is recorded (DL-19) |
| Backlog (6) | CHA-01 to CHA-67 keep their IDs. CHA-05 (Docker), CHA-46 (REST API) and CHA-59 (Next.js UI) are Withdrawn (v2). Most other issues are re-scoped for TypeScript. New issues CHA-68 to CHA-92 cover the three W0 spikes, extension scaffolding and tests, a minimal Index command, the Ask view and its CSP, the trees, the status bar, SecretStorage, trust gating, settings, packaging and release, git hardening, the HEAD-change hook, packs in the editor and the qualitative IDE comparison |
| Scope-cut ladder (10) | Protects the M2 CLI cut, the Ask view and the evaluation. Rungs 1–8 (CodeLens and decorations, COBOL, the judge, the local-provider rerun, then four Should features) are applied at baseline (DL-16). Rungs 9–13 fire on a velocity rule |
| Risks (9) | New R-21 to R-27: `node:sqlite` and FTS5 in the extension host, secretlint bundling, VS Code API churn, webview complexity, TypeScript 7 against the typescript-eslint pin, synchronous SQLite blocking the host, and VS Code setup for peer-study participants. R-06 is re-scoped to web-tree-sitter ABI, R-15 is Withdrawn (v2), and R-01 and R-14 are raised |
| Practices and deliverables (8, 11, 12) | A Day-1 checklist for Node 24 LTS, VS Code 1.150 or later, git, `npm ci` and F5, with no Docker. The DoD and the PR checklist name the TypeScript tooling. Deliverables add the VSIX attached to a GitHub release and a demo recorded in VS Code |
| Sources | TypeScript, VS Code and library facts come from the 22 December 2026 research notes on the extension pivot. Python-stack links were removed together with the work that used them |

**What this document does.** It turns the requirements in [03_Software_Requirements_Specification.md](03_Software_Requirements_Specification.md) into a dated plan for one developer: Week 0 (discovery, setup and three technical spikes), then six build-and-evaluate weeks (W1–W6, since v2.1) ending at the required M5. It is the authoritative source for milestones, dates and the scope-cut ladder; 03, section 7 defers to it. Gap IDs G1–G9 come from [01_Prior_Art_and_Gap_Analysis.md](01_Prior_Art_and_Gap_Analysis.md). Metric definitions and targets belong to [05_Evaluation_Plan.md](05_Evaluation_Plan.md), test cases to [06_Test_Plan.md](06_Test_Plan.md), and design decisions (ADRs) to [04_Architecture_and_Design.md](04_Architecture_and_Design.md).

**Numbers.** Every estimate, capacity, date, threshold and size chosen in this plan is *proposed* or *assumed*. None is a fact.

**How to use it.**

| When | Do this |
|---|---|
| Before Week 0 | Send recruitment messages and ask the faculty guide the ethics question (CHA-01); share the W6 decision (DL-21, 4.2) with the faculty guide; read RepoEviAgent (CHA-10) |
| W0, Day 1 | Work the Day-1 checklist (11.0); create milestones M0–M5, the scheduled issues of section 6, and one tracking issue for the unscheduled list |
| Every day | Work the day plan (section 7); log hours per issue (11.8) |
| Every Saturday | Write the weekly progress log (Appendix B); compute the velocity factor and the buffer left |
| Each milestone | Check the exit criteria (4.1); record a short demo; apply the trigger rule in section 10 |

---

## 1. Objectives and success criteria

### 1.1 Objectives

| ID | Objective |
|---|---|
| O1 | Test the problem framing with 3–5 discovery interviews before writing feature code ([02_Discovery_Interview_Guide.md](02_Discovery_Interview_Guide.md)). |
| O2 | Deliver the **M2 minimum viable cut** by the end of W2: CLI Q&A with validated citations and explicit refusal, an ownership and knowledge-island report, and first numbers on 30 development questions. |
| O3 | Deliver the G2–G4 features at prototype scope: truck factor at M3; handover packs with review and approve and the HEAD-change recheck at M4, funded in W5 (4.2, DL-21); their metrics T12, T13, T17 and T18 at M5. *(Changed in v2.1.)* |
| O4 | Evaluate CHA honestly against baselines, following 05, and publish failures as plainly as successes. |
| O5 | Practise the full engineering loop that a software-engineer interview probes: requirements, design, spikes, tests, CI, evaluation and reflection, including a technology decision with a measured cost. |
| O6 | Deliver **extension v1** at M3: the Ask view with clickable verified citations and refusals, the Knowledge Risk tree, provider status, SecretStorage, trust gating and a VSIX built in CI. Attach the final VSIX to a GitHub release at M5. *(New in v2.)* |

### 1.2 Success criteria for the project

These judge the *project*. Whether CHA meets its *product* targets is an evaluation result, and a stated miss still counts as done (03, section 7).

| ID | Criterion | How it is checked | When |
|---|---|---|---|
| SC-1 | The M2 cut is delivered: all 43 Musts with milestone M0–M2 pass their CLI, core and inspection acceptance criteria; their Ext test parts pass at M3 (06, section 6). | CI run on `main`; inspection notes in the PR | M2, with at most 1 working day of slip (proposed) |
| SC-2 | The evaluation is complete. Every 05 target is reported by name as Met, Missed or Not run (05, section 9.2), and every requirement cut by the ladder is listed as a stated miss. | Evaluation report | M5 |
| SC-3 | The work is reproducible: `ci.yml` passes with no API key and builds the VSIX, two replay runs give identical metrics (NFR-05), and the README reaches a first answer in at most 5 steps after installing the VSIX (NFR-09, proposed). | CI; a fresh install | M2 (CLI parts), M3 (VSIX), re-checked at M5 |
| SC-4 | Discovery happened first: the M0 summary exists, with at least 3 interviews or rule D1 applied, decision rules D1–D17 are applied, and the three W0 spikes have recorded outcomes. | Summary in 02, section 10; decision log | M0 |
| SC-5 | Everything is traceable: every requirement maps to at least one issue and to test or evaluation evidence, or to a stated cut (section 10), and every PR names its CHA issue. | 03 section 9, 06 mapping, PR list | M5 |
| SC-6 | Interview readiness: a demo video of about 4 minutes (proposed) recorded in VS Code, a one-page project summary, and the ability to explain every module without notes. | Self-check against section 13 | M5 |
| SC-7 | Integrity: AI assistance is disclosed, no data or result is invented, and interview notes are handled and deleted as 02 requires. | README statement; checklist in 11.7 | M5 and project end |
| SC-8 | Extension v1 is delivered: all 18 M3 Musts pass (03, section 7), and CI publishes the VSIX. *(New in v2.)* | CI run with extension tests; VSIX artifact | M3 |

---

## 2. Assumptions and constraints

### 2.1 Plan assumptions

| ID | Assumption | If wrong |
|---|---|---|
| PA-01 | One developer (the student) does all the work. A faculty guide is available for short gate reviews, and peers are available for the study and as helpers (verifier, second grader, pilot participant). | Gate feedback comes later; recruit peers earlier (R-10, R-20) |
| PA-02 | **Five focused hours a day, six days a week, with one full rest day (assumption, DL-15; kept by DL-21).** Capacity is 30 h per full week and 22.5 h for Week 0, so 202.5 h over W0–W6. Five hours is R-14's ceiling, so no day is planned above it. v2.1 tried 4.5 h a day first, and it does not fit (4.2). | At 4.5 h a day W0–W6 hold 182 h, below the 185 h of Must, protected and funded G3/G4 work (4.2). Move to 4.5 h days only by firing rungs in the section 10 fire order (R-14) |
| PA-03 | Coursework and exams leave the example dates free. | Shift every date with the start date; check the academic calendar first |
| PA-04 | A Windows 11 laptop that runs VS Code with an Extension Development Host, Node 24 LTS and git, plus a JDK and Maven once in W3. No Docker. No Ollama model at baseline: CHA-55 is unscheduled (rung 4 applied again, DL-22), and a small Ollama model is needed only if CHA-55 is pulled back (03, A-08). | CHA-55 is not pulled back, and SEC-02 stays a stated miss, reported as Not built |
| PA-05 | The estimates in section 6 are first guesses by someone new to several of the libraries and to the VS Code extension APIs. | Re-estimate at M1 and M2 with the measured velocity factor (11.8; section 10 trigger rule) |
| PA-06 | The example start date is **Monday 4 January 2027**. Every date in this document is relative to it and adjustable. | Move the whole plan; keep the week structure |
| PA-07 | The three W0 spikes pass, or their documented fallbacks are acceptable (03, A-09). *(New.)* | Spike 1: MiniSearch costs about 3 h (proposed), taken from the buffer (4.2). Spike 2: line windows only, with FR-03 reported as a miss. Spike 3: the regex fallback for SEC-03 |
| PA-08 | Peer-study sessions run in person on one prepared machine (R-27). *(New.)* | Prepare a second machine from the same VSIX and checklist; report lost sessions with n |

### 2.2 Constraints

| ID | Constraint | Source |
|---|---|---|
| PC-01 | **Free Gemini tier only, and only for public open-source code.** The pricing page lists a free tier for the Flash and Flash-Lite models but not for Pro ([AI Studio pricing](https://aistudio.google.com/docs/pricing), via WebFetch summary). On the unpaid tier, Google may use inputs to improve its products and human reviewers may read them; the terms say not to submit confidential information ([Gemini API terms](https://aistudio.google.com/docs/terms)). | 03, C-10 and C-15 |
| PC-02 | Free-tier rate limits apply per project, not per key, and are counted as requests per minute, tokens per minute and requests per day. The docs page publishes no numeric free-tier values, so CHA-07 records what the AI Studio dashboard shows ([AI Studio rate limits](https://aistudio.google.com/docs/rate-limits), via WebFetch summary). | 03, A-06 |
| PC-03 | Engineering rules from the design spine: one datastore (one SQLite file per repository through `node:sqlite`), one model module (`src/core/llm.ts`), plain SQL with no ORM, no native modules, no agent framework, no plugin systems or single-implementation interfaces, and zero `vscode` imports under `src/core/`. *(Changed.)* | 03, C-14 and C-19 |
| PC-04 | Out of scope: code modification, multiple repositories, fine-tuning, Slack/Jira/Confluence ingestion, authentication and multi-tenancy, production deployment, a chat participant, `vscode.lm` in the core, line blame and heatmaps, and Marketplace publishing. *(Changed.)* | 03, section 8 |
| PC-05 | CI must pass with no API key, because workflows triggered from forks receive no secrets ([GitHub Docs](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets), via WebFetch summary). | 03, FR-35 |
| PC-06 | Discovery interviews follow 02's consent and anonymisation rules; notes never go into an LLM service or the repository. | 02, section 3 |
| PC-07 | Security requirements (SEC), input validation at trust boundaries and data-loss protection are never traded for schedule. That includes Workspace Trust, the webview CSP and text-only rendering, SecretStorage for the key, secret redaction and git without a shell. | 03, section 7 |
| PC-08 | Runtime: VS Code 1.150 or later (`engines.vscode` `^1.150.0`); the 1.151.1 manifest lists Electron 43.8.13 with Node 24.22.3 ([cgmanifest.json @1.151.1](https://github.com/microsoft/vscode/blob/1.151.1/cgmanifest.json)). The CLI runs on Node 24 LTS; `node:sqlite` runs unflagged from Node 22.13 ([Node.js v24 sqlite docs](https://nodejs.org/docs/latest-v24.x/api/sqlite.html)); the effective CLI floor is Node 22.18, because secretlint 15.1.0 requires it ([secretlint README](https://github.com/secretlint/secretlint)). *(New.)* | 03, section 2.3 and C-16 |

---

## 3. Phases aligned to project-based learning

```mermaid
flowchart LR
    D["Discovery (pre-W0, W0)<br/>interviews, gap check"] --> S["Design and spikes (W0)<br/>03 to 06, ADRs, three spikes"]
    S --> P["Prototype (W1 to W6)<br/>M1 core, M2 CLI cut,<br/>M3 extension v1, M4 packs and recheck"]
    P --> T["Testing<br/>every PR: unit, extension tests, replay"]
    T --> P
    T --> E["Evaluation (W3 to W6)<br/>baselines, pilot, peer study, report"]
    E --> R["Refinement<br/>only if time is pulled back (CHA-60)"]
    R -.->|"only with evidence"| S
    D -.->|"decision rules D1 to D17"| S
```

| Phase | When | Question it answers | Main activities | Outputs | Gate and feedback |
|---|---|---|---|---|---|
| Discovery | Pre-W0 and W0 | Is the problem real for the people named in 03, and which hypotheses fail? | Recruit, interview, synthesise; apply D1–D17 | Discovery summary; open questions in 03 | M0; faculty guide reads the summary |
| Design and spikes | W0 | Does the chosen stack run inside the VS Code extension host? | Three timeboxed spikes (TQ-11 to TQ-13); fixture design; dev questions | Spike log and decisions in Appendix A; updated 04 | M0 |
| Prototype | W1 to W6 | Does the pipeline work end to end, headless first and then in the editor? | Small PRs; test-first for the validator and DOA | M1 core; M2 CLI cut; M3 extension v1; M4 G3/G4 items; restored items in W4–W6 | M1–M4 demos |
| Testing | Continuous | Does each acceptance criterion pass, and keep passing? | Vitest on `src/core/`; extension tests under `xvfb-run`; cassette replay | Green `ci.yml`; VSIX artifact; 06 mapping kept current | Every PR (DoD, section 8) |
| Evaluation | W3 to W6 | Does CHA help people reach correct answers faster than the baselines, and where does it fail? | Question sets, baselines, pilot, peer study in VS Code, blind grading, support labels, IDE comparison | Evaluation report | M3 (run 1), M4 (pilot), M5 (report) |
| Refinement | Only if time is pulled back | Which failures are worth fixing, and did the fix help? | Fix top failure categories; rerun replay and live evaluation | Before/after numbers | Not scheduled (CHA-60) |

---

## 4. Milestones

### 4.1 Exit criteria and demos

| Milestone | Date (example) | Exit criteria (all must hold) | Demoable output |
|---|---|---|---|
| **M0** discovery, spikes, skeleton | Fri 8 Jan 2027 (Sat 9 Jan is overflow only) | Discovery summary filled in (3–5 interviews, or D1 applied); decision rules applied and recorded in 03 and Appendix A; TQ-01 outcome recorded (CHA-10, pre-W0); the three spikes decided, with pass or fallback recorded (TQ-11 to TQ-13); skeleton pushed; `ci.yml` green on `main` with lint, typecheck, unit tests and the extension smoke test under `xvfb-run`; F5 opens the Extension Development Host with the CHA container; model IDs, prefixes and the free-tier embedding check recorded (CHA-07); PetClinic SHA pinned; 15 development questions drafted; the buffer re-counted if a spike fallback added hours (PA-07, DL-21). | Green CI with the extension smoke test; the spike log; the one-page discovery summary |
| **M1** headless ingest, store, retrieval, git mining | Sat 16 Jan | The fixture and PetClinic index to `ready` at a pinned SHA through `cha index`; `cha ask --retrieve-only` returns ranked chunks with `path:start-end`; `authors` and `file_authorship` filled, with renames, `.mailmap` and bots handled and no `@` stored; git hardening chosen and tested (TQ-14); tests for FR-01–FR-03, FR-05–FR-08, FR-10, FR-11, FR-18, SEC-06, SEC-07 and SEC-13 pass; no model call happens before redaction and the visibility gate; the first cassette replays in CI with no key. | Index PetClinic; retrieve-only for a "where is X" question; the `authors` table with no e-mail addresses |
| **M2** minimum viable cut (CLI) | Sat 23 Jan | All 43 Musts with milestone M0–M2 pass their CLI, core and inspection acceptance criteria (03, section 7); their Ext test parts pass at M3 (06, section 6); `cha ask` shows verified claims or a refusal naming the SHA; `cha risk` shows ownership, knowledge islands and warnings with no per-person figures; `cha eval` has produced first citation-validity and refusal numbers on the 30 development questions; `ci.yml` runs lint, typecheck, unit tests, the extension smoke test and evaluation replay with no key; README CLI quickstart drafted. | An answerable and an unanswerable question in the terminal; risk report; metrics file; CI run without the secret |
| **M3** extension v1 | **Wed 3 Feb** at the section 6 estimates. W3 cannot hold M3's 41.5 h, so the v2.0 spine date of Sat 30 Jan is not used (DL-21) | Extension: all 18 M3 Musts pass (FR-41–FR-43, FR-45, FR-48–FR-50; NFR-09, NFR-15, NFR-17–NFR-20; SEC-14–SEC-18). So the Ask view shows clickable verified citations and refusals, the Knowledge Risk tree and provider status work, the key sits in SecretStorage, CHA is disabled in Restricted Mode, and CI builds the VSIX. Evaluation: module chosen with 05's section 2.2 script and indexed with the index prefix, durations recorded; truck factor compared with the aserg-ufmg tool on PetClinic and the evaluation repository; 40 evaluation questions (range 40–60) verified by two people and `eval-v1-frozen` tagged before run 1; run 1 of `cha` and `no_retrieval` done, with the development-set retrieval baselines. | Ask view on PetClinic: a verified answer, a click to the cited lines, a refusal; the Knowledge Risk tree; baseline and CHA numbers side by side |
| **M4** packs, recheck, pilot, first sessions | **Fri 12 Feb** (W5) | Peer sets A–C verified; `study-v1` tagged (a commit and its VSIX); pilot run and `study-protocol-frozen` tagged; sessions S1–S2 run (W4 Saturday); blind grading of run 1 started. G3/G4 items from the spine: handover packs in the editor with review and approve, with the open questions inside each pack (FR-27–FR-30, FR-46, SEC-11), and recheck on HEAD change (FR-31, FR-47). They are funded in W5 Wednesday–Friday (4.2, DL-21), after sessions S3–S6 keep their booked Monday–Tuesday slots; those sessions count towards M5. If a rung fires, the missing item is stated at the gate. | Pilot notes; two sessions; a pack generated, edited and approved in the editor; a commit that turns a citation stale, shown in the status bar |
| **M5** report, demo, release (required) | **Sat 20 Feb** (end of W6) | Sessions S3–S6 run (at least 6 participants, or the shortfall stated and RQ1 reported as Incomplete); blind grading with the second grader's kappa (T19); support labels on 50 answers (NFR-14); final metrics (NFR-01–NFR-03); qualitative IDE comparison recorded; final evaluation report with every 05 target marked Met, Missed or Not run (including T12, T13, T17, T18, the v2.1 restored items and the control set, C1, from CHA-44a and CHA-44b) and every cut stated, with SEC-02 as Not built (DL-22); README complete; demo video recorded in VS Code; one-page summary; VSIX attached to a GitHub release (CHA-90). | The demo video (script in section 12); the release page |

### 4.2 Capacity versus planned load

| Period | Dates (example) | Capacity at 5 h/day (DL-15, DL-21) | At 4.5 h/day (for comparison) | Must and protected work planned | Should work planned (v2.2) | Buffer |
|---|---|---|---|---|---|---|
| Pre-W0 | Mon 28 Dec – Sat 2 Jan | n/a | n/a | 2.5 h (CHA-01, CHA-10) | — | — |
| W0 | Mon 4 – Thu 7 Jan, plus a Fri 8 half-day (DL-09) | 22.5 h | 20 h | 22.5 h | 0 | 0 (Sat 9 is M0 overflow) |
| W1 | Mon 11 – Sat 16 Jan | 30 h | 27 h | 29.5 h | 0 | 0.5 h |
| W2 | Mon 18 – Sat 23 Jan | 30 h | 27 h | 27 h | 0 | 3 h (M2 cushion) |
| W3 | Mon 25 – Sat 30 Jan | 30 h | 27 h | 30 h of M3's 41.5 h | 0 | 0 |
| W4 | Mon 1 – Sat 6 Feb | 30 h | 27 h | 29 h: 11.5 h of M3 spill, 17.5 h of study preparation, pilot and S1–S2 | 1 h: CHA-37 (restored) | 0 |
| W5 | Mon 8 – Sat 13 Feb | 30 h | 27 h | 13 h: S3–S6 (9), CHA-48a (1), CHA-49 (2.5), M4 gate (0.5) | 17 h: G3/G4 (14), CHA-78 (2.5), CHA-64 (0.5) | 0 |
| W6 | Mon 15 – Sat 20 Feb | 30 h | 27 h | 14 h: CHA-48b (4), CHA-50 (1.5), CHA-91 (1.5), CHA-52 (3), CHA-53 (3), CHA-90 (0.5), M5 gate (0.5) | 13 h: CHA-62 (1.5), CHA-66 (3), CHA-51 (1.5), CHA-63 (2.5), CHA-44a (3.5), CHA-44b (1) | 3 h (Saturday, before the M5 gate; 4.5 h in v2.1, DL-22) |
| **W0–W6** | | **202.5 h** | **182 h** | **165 h** | **31 h** | **6.5 h** |

**How to read this table.**

- **The extension costs about 39 h.** The new extension and spike issues CHA-68 to CHA-90 and CHA-92 add about 39 h at the section 6 estimates. Only a few hours of Docker and Python work go away.
- **4.5 h a day was tried first, and it does not fit (DL-21).** At 4.5 h a day, W0–W6 hold 182 h (184.5 h even if W0's Friday became a full day). Must work plus the protected evaluation (05, section 11; the IDE comparison) comes to 165 h. Fully funded G3/G4 adds 14 h of features and 6 h of their metrics, so the total is 185 h before any buffer, and 189.5 h with a 1-day buffer of 4.5 h. Even the features without their metrics (179 h) would leave only 3 h of buffer. The plan therefore stays at 5 h a day (DL-15), which is R-14's ceiling, so no day may go above it. W6 buys scope and buffer, not shorter days.
- **What the added 30 h fund, in the student's priority order (v2.1 allocation; v2.2 changes it in the next bullet).** First, the G3/G4 features, 14 h in W5: CHA-38 to CHA-41, CHA-88 and CHA-89. Next, their metrics, 6 h in W6: T12 (CHA-62), T13 (CHA-66), and T17 and T18 (CHA-51). Then the restored items, 9.5 h, in this order: CHA-78 (FR-44), CHA-37 (FR-15), CHA-55 (SEC-02), CHA-63 (FR-38) and CHA-64 (repeat runs 2 and 3). The last 0.5 h joins v2.0's 7.5 h of slack as the buffer.
- **The v2.2 swap (DL-22).** CHA-55 (3 h) leaves the plan and CHA-44 (4.5 h, as CHA-44a and CHA-44b) enters it, in CHA-55's W6 slot plus Friday. The restored items are now 6.5 h. The extra 1.5 h come from the W6 Saturday buffer, which drops from 4.5 h to 3 h: W3–W5 have no slack, and taking them from W1 or W2 would shrink the M2 cushion.
- **Planned load: 196 h of 202.5 h, so the buffer is 6.5 h (proposed), 1.3 days at 5 h.** It sits in three places: 0.5 h in W1, 3 h in W2 (the M2 cushion), and 3 h on W6 Saturday before the M5 gate. Together that meets the rule of at least 1 day; the W6 part alone is 2 h short of a day. If W1 and W2 run to estimate, their unused hours start W3 work early (DL-06), and the W6 buffer grows by the same amount. The spike-1 fallback (PA-07, R-21) and the worker-thread fallback (R-26) are paid from this buffer.
- **Still cut at baseline: rungs 1, 2, 4, 5 and 7.** These are CodeLens and decorations, the Could items (FR-19, FR-39), the SEC-02 local provider and its rerun (applied again in v2.2, DL-22), FR-04 Python chunks and the FR-09 dependency map: 7.5 core hours plus 6.5 h of Could work. CHA-56, CHA-60, CHA-61, CHA-65 and CHA-67 stay unscheduled (about 23.5 h).
- **Everything fits only if actual hours run at most about 1.03 times the estimates** (202.5 ÷ 196). Between about 1.03 and 1.09 (202.5 ÷ 185), only restored items and the control set are lost. Must and protected work still fits up to about 1.23 (202.5 ÷ 165). First estimates on unfamiliar libraries usually run over (R-01), so expect the section 10 fire order to cut some restored items or the control set.
- **M3 still lands about Wed 3 Feb.** W6 adds hours at the end of the plan. W3 cannot hold M3's 41.5 h, because it also holds the protected evaluation work that the spine places at M3. That date is now the planned M3 date (DL-21). 05, section 11 and 06, section 6 defer to this plan for dates.
- **M4 moves to Fri 12 Feb.** The pilot and S1–S2 stay on W4 Friday and Saturday. S3–S6 keep their W5 Monday–Tuesday slots, and G3/G4 is built from W5 Wednesday to Friday.
- **W3, W4 and W5 have no slack.** Recover time with the ladder, never with longer days. Do not plan days above 5 h (R-14).

**Decision recorded (DL-19, resolved by DL-21).** v2.0 deviated from the design spine in two ways: (a) M3 completes about Wed 3 Feb, two working days after the spine's end of W3, and (b) G3/G4 was funded only from the cushion. It asked the student to choose one of two options before W0 Day 1. On 22 December 2026 the student chose option 2.

1. **Baseline.** Accept both deviations, and build G3/G4 only from the cushion. *Not chosen.*
2. **Add a sixth build week (W6).** *Chosen (DL-21).* It funds G3/G4 and its metrics, restores four items that v2.0 cut at baseline (rungs 3, 4, 6 and 8), schedules one unscheduled item (CHA-64, new rung 14) and adds a buffer. It does not restore the spine's M3 date, because the added week comes after M3. The dates in every document move with it.

### 4.3 Changes to 03's milestone mapping

03, section 7 gives the v2 mapping. This plan follows it except where capacity forces a change. All Musts keep their milestone; only Should items move or are cut. Each change is logged in Appendix A.

| Requirement | 03 (v2.0) | This plan | Why |
|---|---|---|---|
| M3 Musts (FR-41–FR-43, FR-45, FR-48–FR-50; NFR-09, NFR-15, NFR-17–NFR-20; SEC-14–SEC-18) | M3 | Started in W3 and complete about Wed 3 Feb (W4) at the estimates | W3 also holds the protected evaluation work (4.2) |
| FR-15 | M3 | Restored (v2.1, rung 8): built in W4 after the M3 gate (CHA-37), delivered by M4 and ready for CHA-39; 03 v2.1 adopts M4 | W6 capacity (DL-21); W3 is full |
| FR-09 | M4 | Cut at baseline (rung 7) | Capacity (DL-16) |
| FR-44 | M4 | Restored (v2.1, rung 6): built in W5 after the M4 gate (CHA-78), delivered by M5; 03 v2.1 adopts M5 | W6 capacity (DL-21); M4 content is unchanged |
| FR-27–FR-31, FR-46, FR-47, SEC-11 | M4 | Funded (v2.1): built in W5 Wednesday–Friday; M4 gate Fri 12 Feb | W6 capacity (4.2, DL-21) |
| FR-36 | M3 | `no_retrieval` at M3 (CHA-43); `eval/study_chat.ts` at M4 (CHA-45a); the evaluation-only conditions are unscheduled (CHA-65) | The study tooling is needed only before the pilot. 03 lets the evaluation-only conditions be cut first |
| FR-37 | M4 | Code at M3 (CHA-43); grading at M4–M5 | Run 1 grading needs the sheets |
| FR-04 | M5 | Cut at baseline (rung 5) | Capacity (DL-16) |
| FR-38, SEC-02 | M5 | FR-38 restored (v2.1, rung 3): built in W6 (CHA-63). SEC-02 restored in v2.1 (rung 4), then not built at baseline in v2.2: rung 4 is applied again, CHA-55 is the first pull-back item, and SEC-02 is reported as Not built | W6 capacity (DL-21); CHA-44 swapped in for CHA-55 (DL-22) |
| NFR-09 | M3 | Offline-parse test at M2 (CHA-33); five-step check at M3 (CHA-85) | Tested once the pipeline exists |
| SEC-01, SEC-03, NFR-06, NFR-07, NFR-11 | Built at M1, tested at M2 | Same | No model call may precede them |

---

## 5. Gantt chart

Example start date **Monday 4 January 2027**. Sundays are rest days and are excluded. Shift the start date and every bar moves with it. Bars show where work happens, not hours.

```mermaid
gantt
    title CHA v2.2 plan (example start Monday 4 January 2027, adjustable)
    dateFormat YYYY-MM-DD
    axisFormat %d %b
    excludes sunday

    section Pre-work
    Recruitment, ethics question, RepoEviAgent (CHA-01, CHA-10) :pre, 2026-12-28, 6d

    section W0 Discovery, setup, spikes
    Interviews P1 to P4 (CHA-02)                          :w0a, 2027-01-04, 3d
    Skeleton, scaffolding, CI, smoke test (CHA-04, 06, 71, 72) :w0b, 2027-01-04, 3d
    Spikes 1 to 3 (CHA-68 to CHA-70)                      :w0c, 2027-01-06, 1d
    Tech checks, synthesis, fixture v0 (CHA-07, 03, 08)   :w0d, 2027-01-07, 2d
    Dev questions and M0 gate (CHA-09)                    :w0e, 2027-01-08, 1d
    M0 discovery, spikes, skeleton, CI                    :milestone, m0, 2027-01-08, 0d

    section W1 Headless core
    Store, snapshot, git hardening (CHA-11, 12, 73)       :w1a, 2027-01-11, 2d
    Inventory, Java chunks, line windows (CHA-13 to 15)   :w1b, 2027-01-12, 2d
    FTS5 search and invitations (CHA-16, CHA-31)          :w1c, 2027-01-13, 2d
    Redaction, llm.ts and cassettes (CHA-17, CHA-18)      :w1d, 2027-01-14, 2d
    Embedding stage, hybrid retrieval (CHA-19, CHA-20)    :w1e, 2027-01-15, 2d
    Git mining (CHA-21)                                   :w1f, 2027-01-16, 1d
    M1 ingest, store, retrieval, git mining               :milestone, m1, 2027-01-16, 0d

    section W2 Minimum viable cut (CLI)
    Degree of authorship (CHA-22)                         :w2a, 2027-01-18, 1d
    Citation validator (CHA-25)                           :w2b, 2027-01-18, 2d
    Answer pipeline (CHA-26)                              :w2c, 2027-01-19, 1d
    Verified answer, refusal, islands (CHA-27, CHA-23)    :w2d, 2027-01-20, 2d
    Risk report and eval runner (CHA-24, CHA-28)          :w2e, 2027-01-21, 2d
    Security tests and purge (CHA-29, CHA-30)             :w2f, 2027-01-22, 1d
    Dev set and CI completion (CHA-32, CHA-33)            :w2g, 2027-01-22, 2d
    M2 minimum viable cut                                 :milestone, m2, 2027-01-23, 0d

    section W3 Extension v1 and evaluation questions
    Choose and index evaluation module (CHA-34)           :w3a, 2027-01-25, 1d
    Evaluation questions 1 to 40 (CHA-42a, CHA-42b)       :w3b, 2027-01-25, 3d
    Index command, webview shell, Ask view (CHA-92, 74, 75) :w3c, 2027-01-25, 3d
    Citations, risk tree, status bar, key (CHA-76, 77, 79, 80) :w3d, 2027-01-28, 3d
    Freeze, truck factor, run 1 (CHA-42b, CHA-35, CHA-43) :w3e, 2027-01-28, 3d

    section W4 M3 completion, study preparation
    Remaining M3 Musts (CHA-81 to CHA-87)                 :w4a, 2027-02-01, 3d
    Peer sets (CHA-42c)                                   :w4b, 2027-02-01, 3d
    M3 extension v1 at the section 6 estimates            :milestone, m3, 2027-02-03, 0d
    Study tooling and study-v1, then hotspots (CHA-45a, CHA-37) :w4c, 2027-02-04, 1d
    Pilot and protocol freeze (CHA-45b)                   :w4d, 2027-02-05, 1d
    Sessions S1 and S2 (CHA-47)                           :w4e, 2027-02-06, 1d
    Blind grading of run 1, start (CHA-48a)               :w4f, 2027-02-04, 3d

    section W5 Last sessions, packs and recheck
    Sessions S3 to S6, grading of run 1 (CHA-47, CHA-48a) :w5a, 2027-02-08, 2d
    Recheck core, packs, open questions (CHA-41, 38, 40, 39) :w5b, 2027-02-10, 2d
    HEAD-change hook, packs in the editor (CHA-88, CHA-89) :w5c, 2027-02-11, 2d
    M4 packs, recheck, pilot, first sessions              :milestone, m4, 2027-02-12, 0d
    Live runs 2 and 3, restored (CHA-64)                  :w5d, 2027-02-12, 2d
    Support labels, Open Questions tree (CHA-49, CHA-78)  :w5e, 2027-02-13, 1d

    section W6 Analysis, G3 and G4 metrics, control set, report, release (required)
    Grading, analysis, final metrics (CHA-48b, CHA-50)    :w6a, 2027-02-15, 2d
    IDE comparison (CHA-91)                               :w6b, 2027-02-16, 1d
    Freshness metrics T12 and T13 (CHA-62, CHA-66)        :w6c, 2027-02-15, 4d
    Pack review, judge (CHA-51, CHA-63)                   :w6d, 2027-02-17, 2d
    Control questions, verification, freeze (CHA-44a)     :w6g, 2027-02-17, 2d
    Control runs and blind grading (CHA-44b)              :w6h, 2027-02-19, 1d
    Report, README, demo video, release (CHA-52, 53, 90)  :w6e, 2027-02-18, 2d
    Buffer, 3 h (proposed)                                :crit, w6f, 2027-02-20, 1d
    M5 required end of project                            :milestone, m5, 2027-02-20, 0d
```

---

## 6. Product backlog (GitHub issues)

On W0 Day 1, create one GitHub issue per scheduled row, with the milestone set and the requirement IDs in the body, plus one tracking issue for the unscheduled list. Estimates are **proposed** hours of focused work, including tests and documentation. "Should (protected)" marks evaluation work that the ladder never cuts (section 10). Acceptance criteria are those in 03 for each requirement ID; test cases are in 06. The **v2** column says whether an issue is kept, re-scoped, new, withdrawn, cut at baseline or unscheduled, and, since v2.1, whether it is funded, restored or scheduled by DL-21. v2.1 changes no ID and no estimate; rows that DL-21 schedules sit in the table of the milestone that delivers them. v2.2 (DL-22) splits CHA-44 into CHA-44a (3.5 h) and CHA-44b (1 h), the same 4.5 h, places them in the M5 table, and marks CHA-55 unscheduled; no other ID or estimate changes.

### M0: discovery, spikes and skeleton (pre-W0 and Week 0)

| ID | Title | Description and done-when | Req. IDs | Est. h | MS | Pri. | Deps | v2 |
|---|---|---|---|---|---|---|---|---|
| CHA-01 | Recruit interviewees; ask the faculty guide | Send 6–8 one-to-one messages with 02's template (proposed count, aiming for 3–5 interviews). Ask the faculty guide about ethics approval for the interviews and the peer study (if required, submit in W0 with 05's section 8.3–8.4 texts; R-19), AI-assistance disclosure, commit-author metadata (TQ-10), and tell them about the W6 decision (DL-21, 4.2). Done when slots are booked and the answers are in Appendix A. | DQ-01–DQ-11; SEC-13 (TQ-10) | 1 | M0 (pre-W0) | Must | — | Kept |
| CHA-02 | Run discovery interviews | 3–5 interviews of 30 minutes with 02's script and consent. Four slots (P1–P4, Days 1–3); a fifth only replaces a cancelled slot. Notes cleaned the same day under P-codes and kept outside the repository. | DQ-01–DQ-11; H1–H13 (02) | 4.5 | M0 | Must | CHA-01 | Kept |
| CHA-03 | Discovery synthesis and decisions | Affinity map; evidence per hypothesis; apply D1–D17; fill 02's one-page summary; copy open questions into 03, section 10; record priority changes in 03 and Appendix A. | A-03; DQ-01–DQ-11 | 2.5 | M0 | Must | CHA-02 | Kept |
| CHA-04 | Repository skeleton and backlog | Planned layout with empty `src/core/`, `src/extension/`, `src/cli/`, `media/`, `grammars/`, `eval/` and `test/`. `package.json` with exact pins and a committed lockfile (03, C-21; TypeScript `6.0.3` exact, C-18), re-verified first (TQ-15: read the `@vscode/test-electron` 4.0.0 changelog or stay on 2.4.x; pin Ajv), and the scripts `build`, `lint`, `typecheck`, `test:unit` (Vitest) and `test:ext` (`vscode-test`). Strict `tsconfig.json`. `eslint.config.mjs` with typescript-eslint `recommendedTypeChecked`, `no-floating-promises`, `no-misused-promises`, and `no-restricted-imports` rules (no `vscode` under `src/core/`, no `@google/genai` outside `llm.ts`). `esbuild.mjs` with three entries, a Vitest config, `.gitignore`, a README stub, a `LICENSE` (MIT or Apache-2.0) and a placeholder 128×128 PNG icon (04, 5.1.1). Create the milestones and issues. Done when `npm ci`, `npm run lint` and `npm run typecheck` pass. | NFR-05, NFR-06, NFR-08 | 2.5 | M0 | Must | — | Re-scoped |
| CHA-05 | Dockerfile and Compose | **Withdrawn (v2):** there is no Docker; the extension and CLI run on the host. | — | — | — | — | — | Withdrawn (v2) |
| CHA-06 | CI skeleton | `ci.yml` on an Ubuntu runner: `npm ci`, lint, typecheck, Vitest with coverage, one unit smoke test. No secrets and no service containers. Also add `eval-live.yml` (manual dispatch only; uses the API-key secret; never runs on pull requests). Done when `ci.yml` is green on `main`. | NFR-08, FR-35 | 1.5 | M0 | Must | CHA-04 | Re-scoped |
| CHA-07 | Week-0 technical checks | TQ-09 (confirm the candidate model IDs on the models page); TQ-16 (exact embedding prefix strings, which become prefix version 1); one embedding request with the configured model at 768 dimensions (proposed) on the free tier, recording the limits the AI Studio dashboard shows (R-05). TQ-08 moves to CHA-44 (DL-17; CHA-44a since v2.2). Done when the results are in Appendix A. | FR-07, NFR-07; A-06 | 1.5 | M0 | Must | CHA-04 | Re-scoped |
| CHA-08 | Fixture-repository builder v0 | A Node script in `test/fixtures/` that builds a git repository through `execFile`, with fixed authors and dates: a Java file with 2 classes and 4 methods, a rename, a `.mailmap` alias pair and a bot commit. Later issues extend it (seeded secrets, `.env`, `.pem`, injection text, symlink, binary, oversized and vendored files). Done when two builds give the same HEAD SHA. | FR-03, FR-10, FR-11 (test data); NFR-04 | 1.5 | M0 | Must | CHA-04 | Re-scoped |
| CHA-09 | Pin PetClinic; draft development questions | Record PetClinic's full SHA; draft 15 of 30 development questions in `eval/questions/` (JSONL), at least 3 unanswerable (proposed), typed locate, trace, explain or impact. | FR-34 | 1.5 | M0 | Must | — | Kept |
| CHA-10 | Read RepoEviAgent (TQ-01) | Read [arXiv 2611.31873](https://arxiv.org/pdf/2611.31873) (so far a snippet-level lead). If it already checks quotes inside cited spans, narrow the G1 wording in 01 and the README. Moved to pre-W0 (DL-17). Done when Appendix A states the outcome. | A-07; G1 | 1.5 | M0 (pre-W0) | Must | — | Kept, moved |
| CHA-68 | W0 spike 1: `node:sqlite` with FTS5 in the Extension Development Host (TQ-11) | A temporary command in the bundled extension opens a database file under `globalStorageUri` with `Database ?? DatabaseSync`, runs 04's section 4.2 DDL, creates a temporary FTS5 table and runs `bm25()`. Record the SQLite version, any ExperimentalWarning, and whether esbuild leaves `node:sqlite` external. Run the same probe from the CLI bundle on Node 24. Timebox 1 h (proposed). Done when TC-137 passes in the bundled Extension Development Host, Vitest and `dist/cli.js`; on failure, record the MiniSearch fallback in Appendix A and do not build it yet. | C-04, FR-06, FR-18; A-09 | 1 | M0 | Must | CHA-71 | New |
| CHA-69 | W0 spike 2: web-tree-sitter and grammars after bundling (TQ-12) | Vendor `tree-sitter-java.wasm` 0.23.5 and `tree-sitter-python.wasm` 0.25.0 into `grammars/`. `esbuild.mjs` copies `web-tree-sitter.wasm` from `node_modules` into `dist/` (04, section 8.2), and `locateFile` resolves it there. Load the runtime and both grammars in the extension host, resolved from the extension's folder. Run one query and check the zero-based rows. Add the CI load-and-query smoke test. Timebox 1.5 h. Done when TC-138 passes in both bundles; on failure, record line windows only (FR-05) in Appendix A and use them until fixed. | FR-03, FR-04, NFR-09, NFR-15; A-09 | 1.5 | M0 | Must | CHA-71 | New |
| CHA-70 | W0 spike 3: secretlint in the CJS bundle (TQ-13) | Bundle `@secretlint/core` with the recommended preset into the extension and the CLI. The fixture's planted secrets arrive only with CHA-17 (CHA-08 v0 has none), so write the 9 preset-family values of 06, section 3.3 inline as a small test-data module, one per rule family in its documented format; CHA-17 later plants the same values. Call `lintSource` on them and record the exact options shape. Timebox 1 h. Done when TC-139 detects all 9 inline values from the CJS bundle, with any undetected value replaced (06, 3.3); on failure, record the regex fallback with a stated ceiling (SEC-03) in Appendix A. | SEC-03; A-09 | 1 | M0 | Must | CHA-71 | New |
| CHA-71 | Extension scaffolding | Manifest: `engines.vscode` `^1.150.0` with `@types/vscode` 1.150.0; `main` pointing at the bundle; no `*` activation; `capabilities.untrustedWorkspaces` `{supported: false}` with a description; an activity-bar container `CHA` holding Ask (webview), Knowledge Risk and Open Questions views as placeholders; the `CHA:` commands as stubs. `activate()` only registers; the database opens lazily. Add `.vscodeignore` and an F5 launch configuration. Done when F5 opens an Extension Development Host showing the empty CHA container. | NFR-16, NFR-15, SEC-14 (declaration) | 2 | M0 | Must | CHA-04 | New |
| CHA-72 | Extension test harness and smoke test | A `.vscode-test.mjs` config for `@vscode/test-cli` with a pinned VS Code version. One Mocha test checks that CHA activates, that every contributed command is registered, and that no database file exists. Add an `xvfb-run -a` step to `ci.yml`. Done when CI runs it green. | NFR-16, NFR-05 | 1 | M0 | Must | CHA-06, CHA-71 | New |

### M1: headless ingest, store, retrieval, git mining (Week 1)

| ID | Title | Description and done-when | Req. IDs | Est. h | MS | Pri. | Deps | v2 |
|---|---|---|---|---|---|---|---|---|
| CHA-11 | Store and configuration | `src/core/store.ts`: one SQLite file per repository through `node:sqlite` (shim `Database ?? DatabaseSync`), plain SQL, the nine tables plus `chunks_fts` (FTS5), and a batched-transaction helper. CLI configuration from flags and environment; refuse an embedding dimension above 1,536. | FR-07, FR-08, NFR-07, NFR-08 | 2.5 | M1 | Must | CHA-68, CHA-07 | Re-scoped |
| CHA-12 | Validated pinned snapshot and `cha index` | `src/cli/cha.ts` with `node:util` `parseArgs`: `cha index --repo <path> --sha <full-sha> --visibility <public or private> [--module-root] [--index-prefix] --db <file>`. Validate a full hexadecimal SHA and the enums. Reject values that start with `-`, and paths with `..`, NUL or a leading `/` (exit 2). `git.ts` runs git with `execFile` and argument arrays, with `--` before paths. Create the `repos` row. | FR-01, FR-02, FR-32, SEC-01, SEC-06, SEC-07 | 3 | M1 | Must | CHA-11, CHA-08 | Re-scoped |
| CHA-73 | Git hardening against repository-local configuration (TQ-14) | Confirm against git documentation which repository configuration can make git run programs. Choose the options or environment for CHA's git calls. Build a fixture whose `.git/config` names a program, and test that CHA never runs it. Record the decision in 04 and Appendix A. | SEC-07, SEC-14 | 1.5 | M1 | Must | CHA-12 | New |
| CHA-13 | File inventory | List the files tracked at the SHA from the git tree; language by extension; line counts; skip reasons `binary`, `too_large`, `vendored`, `not_regular` and `secret_path`. Apply the index prefix at chunking only (03, FR-02): files outside it keep their `files` row and count for git mining. Add these cases to the fixture. | FR-02, SEC-03 | 2 | M1 | Must | CHA-12 | Re-scoped |
| CHA-14 | Java symbol chunks | `ingest.ts` with web-tree-sitter and the vendored Java grammar; query captures for types, fields, methods and constructors; add 1 to the zero-based rows. Chunk text equals the redacted file lines read at the SHA. The fixture test expects 6 chunks. | FR-03 | 3 | M1 | Must | CHA-13, CHA-69 | Re-scoped |
| CHA-15 | Line-window fallback | Windows of 60 lines with 10 of overlap (proposed) for unsupported files, parse errors, symbols over 150 lines and uncovered lines. A coverage check reports zero uncovered non-blank lines. | FR-05 | 1.5 | M1 | Must | CHA-14 | Kept |
| CHA-16 | Identifier-aware full-text search | `chunks_fts` over the chunk text plus a column of identifier sub-tokens (camelCase, PascalCase, snake_case and digit boundaries); a `bm25()` ranking query in `store.ts`. | FR-06 | 2 | M1 | Must | CHA-11, CHA-14 | Re-scoped |
| CHA-17 | Secret redaction and untrusted wrapping | `redact.ts`: secretlint `lintSource` with the recommended preset plus an e-mail pattern (or the spike-3 fallback); typed placeholders `[REDACTED:<ruleId>]`; path excludes for `.env*` and `*.pem`; 10 seeded fake secrets in the fixture (proposed): CHA-70's 9 values plus the e-mail address, with the rest of 06's section 3.3 secret cases, and every planted value checked (TC-78, TC-139 re-run on the planted file); counts returned. Also the untrusted-content wrapper, which neutralises delimiters inside content. | SEC-03, SEC-04 | 2 | M1 | Must | CHA-08, CHA-70 | Re-scoped |
| CHA-18 | Model module with cassettes | `llm.ts` only. `embed(texts)` uses `ai.models.embedContent` with one Content per chunk, `outputDimensionality` 768 (proposed) and the CHA-07 prefixes. `generateJson(prompt, schema)` uses `ai.models.generateContent` with `responseMimeType` `application/json` and `responseJsonSchema`. Timeout 60 s and at most 4 attempts, counting the SDK's own retries (NFR-11). `CHA_LLM_MODE` (live, record or replay) with cassettes keyed by a hash of provider, model, canonical request and schema. The caller passes the key, so it never enters the request object. With `cha.provider: ollama`, stop with the "not built" settings error naming `cha.provider` before any request (04, section 5.4: an `invalid` error, exit 2; SEC-02 is not built at baseline, DL-22); unit test, plus 06 TC-74 (c). Record the first cassette. | FR-07, FR-35, NFR-06, NFR-07, NFR-11, SEC-10, SEC-17, SEC-02 (not-built error only) | 3.5 | M1 | Must | CHA-11 | Re-scoped |
| CHA-19 | Embedding stage and index status | Redact, apply the visibility gate, and embed in batches inside transactions. Store a Float32 BLOB with the model name, dimension and prefix version. Status `indexing`, `ready` or `failed` with a reason; idempotent resume; per-stage timings and counts. | FR-07, FR-08, NFR-10, SEC-01, SEC-03 | 2.5 | M1 | Must | CHA-15, CHA-17, CHA-18 | Re-scoped |
| CHA-20 | Hybrid retrieval | `retrieval.ts`: FTS5 `bm25()` top 20 plus a brute-force cosine top 20 over one contiguous `Float32Array`, fused by RRF with k = 60, returning the top 8 (all proposed). `cha ask --retrieve-only` prints `path:start-end`. Report the hit rate on the questions drafted so far. | FR-18, FR-32 | 2.5 | M1 | Must | CHA-16, CHA-19 | Re-scoped |
| CHA-21 | Git history mining | `gitmine.ts`: `git log --use-mailmap --no-merges --find-renames --numstat -z` with `%aN` and `%aE`; parse the NUL-separated output; bot filter; HMAC-SHA-256 e-mail hashes (`CHA_SALT` in the CLI); `authors` and `file_authorship` rows; fixture tests for the rename and the alias. | FR-10, FR-11, SEC-13 | 3 | M1 | Must | CHA-12, CHA-73 | Re-scoped |
| CHA-31 | Recruit peer-study participants and helpers | Once the ethics answer allows (CHA-01), invite about 12 peers (proposed) who have never seen the evaluation repository, share 05's consent text, and collect availability for W4 Saturday and W5 Monday–Tuesday. Book the helpers, none of whom may be a participant: the verifier (W3 Thu–Fri, W4 Mon–Wed for the peer sets), the pilot participant (W4 Fri), the second grader (W6 Mon–Tue, for CHA-48b and CHA-49's 20% sample) and two pack reviewers for CHA-51 (W6 Mon–Wed). Since v2.2, also book a control-set verifier for CHA-44a (W6 Wed–Thu; the evaluation-set verifier if available, proposed). Name one spare (R-20). | 05 (primary measure) | 0.5 | M1 | Should (protected) | CHA-03 | Re-scoped |

### M2: minimum viable cut, CLI only (Week 2)

| ID | Title | Description and done-when | Req. IDs | Est. h | MS | Pri. | Deps | v2 |
|---|---|---|---|---|---|---|---|---|
| CHA-22 | Degree of authorship | Read the DOA section of [Avelino et al.](https://arxiv.org/abs/1604.06766) first; implement the formula and thresholds stated in 03; hand-compute 5 fixture files in a test written before the code. | FR-12 | 3 | M2 | Must | CHA-21 | Kept |
| CHA-23 | Modules, knowledge islands, warnings | Module as a directory prefix (03, 1.3); islands and `no clear author` per module; thin-history, imported-history and alias warnings; truck factor `inconclusive` under thin history. | FR-13, FR-16 | 2.5 | M2 | Must | CHA-22 | Kept |
| CHA-24 | Risk report | `analysis.ts` returns one result object, which `cha risk` prints as Markdown or as `--json` against a documented schema; the Knowledge Risk tree (CHA-77) renders the same object. Every module and file appears exactly once; `not computed` for metrics not built; names only in contact fields. | FR-17, FR-32, SEC-12 | 2 | M2 | Must | CHA-23 | Re-scoped |
| CHA-25 | Citation validator | `validator.ts`: path tracked at the SHA (relative, no `..` or NUL); range valid; normalised quote inside the span, compared with the bytes re-read through `git show <sha>:<path>` after the same redaction; `quote_too_short`; inside the retrieved context. Table-driven tests written by hand first, one per failure reason. | FR-21, FR-22, FR-23, SEC-06 | 3 | M2 | Must | CHA-12, CHA-17 | Re-scoped |
| CHA-26 | Answer pipeline | `answer.ts`: prompt with untrusted-data delimiters; token budget of 12,000 (proposed) with dropped chunk IDs logged; JSON schema; Ajv re-validation per claim; one retry, then refusal `model_output_invalid`. | FR-20, SEC-04, NFR-03 | 3 | M2 | Must | CHA-20, CHA-25 | Re-scoped |
| CHA-27 | Verified answer, refusal and log | CLI output with the real cited lines, unsupported claims with reasons, the SHA and the existence-not-support notice; refusal naming the SHA, with candidate files; model text escaped; a `qa_log` row with timings, tokens, validator outcomes and the redacted prompt. | FR-24, FR-25, FR-26, FR-32, SEC-05, SEC-10, NFR-10 | 2.5 | M2 | Must | CHA-26 | Re-scoped |
| CHA-28 | Evaluation runner | `cha eval` and `eval/run_eval.ts`, live and replay; a results file with validity, refusal, tokens and latency; rows linked to `qa_log`; `--from-log` recomputes with no model call. | FR-34, FR-35, NFR-05, NFR-10 | 3 | M2 | Must | CHA-27 | Re-scoped |
| CHA-29 | Security tests end to end | Visibility gate with zero fetch calls; 5 injection fixtures (proposed); seeded secrets absent from requests, `qa_log` and output; a search of logs, the database and cassettes for the test key value and for `x-goog-api-key`. | SEC-01, SEC-03, SEC-04, SEC-10, SEC-17 | 2 | M2 | Must | CHA-27 | Re-scoped |
| CHA-30 | Purge | `cha purge --db <file> --yes`: close the database; delete the file, its `-wal` and `-shm` files and the pack folder; print the provider-copies notice. Nothing is deleted without `--yes`. | SEC-09 | 0.5 | M2 | Must | CHA-21, CHA-27 | Re-scoped |
| CHA-32 | Development set and first numbers | Add the JSONL schema test first (05, section 3.5); finish 30 PetClinic questions (5 unanswerable, proposed) with answers checked against the code; one live run; commit the cassettes; record the first validity and refusal numbers and the M2 demo. | FR-34, NFR-12, NFR-13 | 3 | M2 | Must | CHA-28, CHA-09 | Kept |
| CHA-33 | CI completion and inspections | Evaluation-replay job; NFR-04 double-index diff; NFR-05 metrics hash; source scans for `fetch(` or the Ollama port outside `llm.ts`, model-ID patterns outside the manifest, `shell: true`, `exec` and `execSync`, and `listen(` or `createServer`; an offline parse with the network disabled (NFR-09); a cassette grep for the key; a README CLI quickstart draft. | FR-35, NFR-04, NFR-05, NFR-06, NFR-07, NFR-09, SEC-07, SEC-08 | 2.5 | M2 | Must | CHA-32 | Re-scoped |

### M3: extension v1 and evaluation set (Week 3, completing about W4 Wednesday)

| ID | Title | Description and done-when | Req. IDs | Est. h | MS | Pri. | Deps | v2 |
|---|---|---|---|---|---|---|---|---|
| CHA-92 | Index Repository command, minimal | Split from CHA-83 so that W3's extension work has a snapshot: only Index creates the database file, and every other path shows `not indexed` (04, 3.13.1). **CHA: Index Repository** with the visibility quick pick resolves HEAD to the full SHA and calls `ingest.indexSnapshot`, which creates `<globalStorageUri>/<repoKey>.sqlite`. Until CHA-82 adds SEC-16's block and data-egress notice, it runs only with `CHA_LLM_MODE=replay` and otherwise stops before any model call. Progress, Cancel and the stall test stay in CHA-83. Ext test in replay on the `content` fixture: the visibility prompt is answered by the test, the database file is created and the snapshot is `ready`. | FR-01, FR-50, SEC-01 | 0.5 | M3 | Must | CHA-19, CHA-72 | New (split from CHA-83) |
| CHA-74 | Webview shell: CSP and text-only rendering | The Ask view's HTML begins its `head` with a CSP meta tag: `default-src 'none'`, scripts and styles only from `webview.cspSource`, no inline script or style. `localResourceRoots` is limited to `media/`, and command URIs stay off. A small renderer inserts all repository- and model-derived text with `textContent`. An allow-list validates webview message types and field types. Ext test with a cassette whose claim text and cited file contain an `img` with `onerror`, a `script` tag and a Markdown image link: only text nodes appear. Inspection finds no `innerHTML` in `media/`. | SEC-15, SEC-06 | 2 | M3 | Must | CHA-71, CHA-27, CHA-92 | New |
| CHA-75 | Ask view | A question box (Enter submits, Cancel aborts) that calls the same core function as `cha ask`. Each surviving claim is shown with one `path:start-end` link per citation, the cited lines read at the SHA, and the verdict per citation. Unsupported claims appear with reasons, then the SHA and the existence-not-support notice. Refusals list up to 5 candidate files labelled as unverified leads. Keyboard-operable with a visible focus; colours and fonts from `--vscode-*` theme variables; verdicts as text labels. Ext test: the view's text equals `cha ask --json` on the same cassette, and Cancel during a delayed stub shows no answer and logs a cancellation. | FR-41, NFR-20 | 3.5 | M3 | Must | CHA-74 | New |
| CHA-76 | Open a citation | The webview posts only the message type and the citation ID. The extension validates it, looks up the stored path and range, and re-checks that the path is relative, has no `..` or NUL, resolves inside the repository root and is tracked at the SHA. Only then does it call `showTextDocument` with the lines selected (the new range for `moved`). Ext tests: lines 12–14 selected; forged messages (`../../outside.txt`, an absolute path, an unknown ID, an extra field) open nothing and are logged. | FR-42, SEC-06 | 2 | M3 | Must | CHA-75 | New |
| CHA-77 | Knowledge Risk tree | A TreeView over the same core result as `cha risk`. Modules are ordered by risk, with truck factor and knowledge-island share. Files show the DOA author count, the island or `no clear author` flag, the main author's display name and last activity, and `main_author_inactive`. Warnings and excluded bots are separate nodes. Metrics not built show `not computed`, including hotspot rank until CHA-37 lands in W4. Selecting a file opens it. Ext test against `cha risk --module M --json`; a walk of all items finds no person node and no `@`. | FR-43, SEC-12 | 2.5 | M3 | Must | CHA-24, CHA-92 | New |
| CHA-79 | Status bar | One item showing `not indexed`, `indexing n%`, `ready @<short SHA>` or `failed` (plus `HEAD moved: n stale` once CHA-88 exists), the provider as `cloud` or `local`, and whether cloud providers are blocked. A click opens a quick pick with Index, Recheck, Switch Provider, and Set or Clear API Key. One ext test per state; the key is never shown. | FR-45 | 1.5 | M3 | Must | CHA-92 | New |
| CHA-80 | SecretStorage for the key and the installation secret | **CHA: Set Gemini API Key** (masked input) and **CHA: Clear Gemini API Key**, stored only in SecretStorage. `llm.ts` gets the key from its caller: SecretStorage in the extension, `GEMINI_API_KEY` in the CLI. The per-installation HMAC secret for author hashes also lives in SecretStorage (SEC-13). Ext test: a fake key with a random suffix is absent from settings, the database, logs and the webview HTML. | FR-48, SEC-17, SEC-13 | 1.5 | M3 | Must | CHA-18, CHA-71 | New |
| CHA-81 | Workspace Trust gating | Show that with `{supported: false}` the CHA commands are unavailable and no git process starts in an untrusted folder (a dedicated user-data directory, as the testing guide describes), and that they are available once trust is granted. Observe and record what happens when trust is granted or revoked during a session (TQ-17). | SEC-14 | 1 | M3 | Must | CHA-71, CHA-72 | New |
| CHA-82 | Settings and cloud-provider controls | Contribute the FR-49 settings and validate them on read: `cha.provider`, `cha.gemini.tier`, the model IDs, `cha.embeddingDimension` (at most 1,536), a loopback-only `cha.ollama.baseUrl`, `cha.blockCloudProviders`, `cha.moduleRoot`, `cha.indexPrefix` and `cha.maxInputTokens`. Tag the Gemini settings `usesOnlineServices`. Add the per-workspace block, the one-time modal data-egress notice per repository, and the CLI's stderr notice. **CHA: Switch Provider** writes `cha.provider` at user level and asks for the generation model, embedding model and dimension, pre-filled with the current values (04, 3.13.6; UC-09). No telemetry package. Ext tests for the block, for the notice (declining makes zero calls), for Switch Provider, and for an Ollama URL of `http://192.0.2.1:11434`. | FR-49, FR-45, SEC-16, SEC-18, SEC-06 | 2.5 | M3 | Must | CHA-71, CHA-19 | New |
| CHA-83 | Index Repository command: progress, cancellation, responsiveness | Wrap CHA-92's **CHA: Index Repository** in `withProgress` (stage, percentage, Cancel). Cancel takes effect at the next batch boundary and leaves a resumable snapshot. Core batches yield the event loop between transactions (04, ADR-022); a worker thread only if the stall test fails (R-26). Ext test on a generated 5,000-file fixture (proposed): no event-loop stall over 200 ms (proposed), Cancel within 2 s, and a re-run completes the snapshot. | NFR-17, FR-08 | 2 | M3 | Must | CHA-92 | New; 0.5 h moved to CHA-92 |
| CHA-84 | CLI parity checks and Purge Index | **CHA: Purge Index**: a modal that names the repository and the database file, then the core purge of CHA-30, then the status bar shows `not indexed` (UC-10; the extension part of TC-85). For each command pair in FR-50, run the extension command in an ext test and its CLI counterpart on a copy of the same fixture database and cassette. Compare JSON results and row counts, excluding timestamps and author hashes. Pairs for Should features join when those are built. Switch Provider (CHA-82) and Purge Index are thin wrappers over existing core functions, so neither estimate is raised (proposed); an overrun shows in the velocity factor. | FR-50, SEC-09 | 1.5 | M3 | Must | CHA-75, CHA-77, CHA-83 | New |
| CHA-85 | VSIX packaging in CI | `vsce package` in `ci.yml` with no secrets, uploading the VSIX as an artifact. A content check fails on `src/`, `test/`, `eval/`, cassettes, any `.node` file or a platform-named binary. Install the CI-built VSIX on the Windows laptop and follow the draft README to a first PetClinic answer in at most 5 steps (proposed). | NFR-15, NFR-19, NFR-09 | 1.5 | M3 | Must | CHA-71, CHA-75 | New |
| CHA-86 | Extension end-to-end and accessibility tests | One replay end-to-end ext test from Index to Ask to opening a citation, with no API key and a fetch spy that records zero requests. A keyboard-only walk through the Ask view. A smoke test of the installed VSIX on the Ubuntu runner. | FR-35, NFR-15, NFR-20, SEC-18 | 1.5 | M3 | Must | CHA-76, CHA-85 | New |
| CHA-87 | Vector ceiling benchmark | A benchmark on 50,000 synthetic 768-dimension vectors records memory and p95 query time (proposed targets: at most 200 MiB and 0.5 s). A unit test shows the warning above the ceiling. Results go to the README. | NFR-18 | 1 | M3 | Must | CHA-20 | New |
| CHA-34 | Choose and index the evaluation module | On W3 Day 1, run 05's section 2.2 selection script on candidate directories of [OpenMRS core](https://github.com/openmrs/openmrs-core) and [Apache OFBiz](https://github.com/apache/ofbiz-framework). Pick one module and pin the SHA. Run `cha index --index-prefix <module>`, so that only the module is chunked and embedded while git mining covers the whole repository (03, FR-02). Record durations and counts. No answers are read (05, section 3.7). | NFR-02, FR-16 | 2 | M3 | Should (protected) | CHA-33 | Kept |
| CHA-35 | Truck factor and oracle comparison | Greedy algorithm per repository and per module. Build the [aserg-ufmg tool](https://github.com/aserg-ufmg/Truck-Factor) once with a JDK and Maven (its README shows `java –jar` with an en dash, so type `-jar` by hand). Compare on PetClinic and the evaluation repository at the same SHAs, and explain any difference. Module-level output stays unread until the peer sets are written (W4 Mon–Wed; 05 section 3.7 rule 3, which is stricter than the earlier "until `eval-v1-frozen`"; DL-32). | FR-14 | 3.5 | M3 | Should (protected) | CHA-23, CHA-34 | Kept |
| CHA-42a | Evaluation questions, part 1 | Questions 1–20 of `eval_v1` with 05 section 3's rules, gold facts, key facts and evidence spans (about 10 minutes each, assumed). Written in VS Code with CHA disabled, before any CHA output for the module is read. | FR-34; 05 | 4 | M3 | Should (protected) | CHA-34 | Kept |
| CHA-42b | Evaluation questions, part 2, and freeze | Questions 21–40 (40 is the floor of 05's 40–60; about 10 unanswerable in total, at least 5 from recent commits). Resolve the verifier's blind answers (05, section 3.4; verifier booked W3 Thu–Fri). Write `eval/questions/CHANGELOG.md`. Tag `eval-v1-frozen` with CHA-43's rubric before run 1. Done when the set passes the schema test. | FR-34; 05 | 4 | M3 | Should (protected) | CHA-42a, CHA-32 | Kept |
| CHA-43 | No-retrieval baseline and evaluation run 1 | Draft `eval/rubric.md` (05, section 5.10) before the freeze. Add `cha eval --condition no_retrieval`, a CSV export with coded conditions and a separate key, and grade import (FR-37). Make live run 1 of `cha` and `no_retrieval` on the evaluation set. Measure the retrieve-only hit rate at 8 on the development set for the full-text, vector and fused lists (05, section 4.1). After run 1, answer-path code in `src/core/` changes only as a logged deviation (05, section 3.7). | FR-18, FR-36, FR-37, NFR-12, NFR-13 | 3 | M3 | Should (protected) | CHA-28, CHA-42b | Re-scoped |

### M4: packs, recheck, pilot and first sessions (Weeks 4–5; gate Friday of W5)

| ID | Title | Description and done-when | Req. IDs | Est. h | MS | Pri. | Deps | v2 |
|---|---|---|---|---|---|---|---|---|
| CHA-42c | Peer question sets | Sets A, B and C, 6 questions each from three sub-areas (05, section 5.3), difficulty-matched on the verifier's solve times. Never run through CHA before the study. | 05 | 3.5 | M4 | Should (protected) | CHA-34 | Kept, moved from W3 |
| CHA-45a | Study tooling and the study build | `eval/study_chat.ts` for condition (ii): an LLM without retrieval, called through `llm.ts` and run in the integrated terminal, so unvalidated output never enters the extension. A session timer script. A facilitator script, three cheat sheets and practice questions (05, section 5.6). A printed information sheet and consent form (05, sections 8.3–8.4, or the faculty-approved versions). Latin-square assignment with a recorded seed. Prepare the session machine (R-27): pinned VS Code version, the study VSIX, a pre-built snapshot, a launch for condition (i) with CHA disabled, and a reset checklist. Tag `study-v1` (a commit and its CI-built VSIX) after M3. | FR-36; 05 | 4 | M4 | Should (protected) | CHA-31, CHA-86 | Re-scoped |
| CHA-45b | Pilot and protocol freeze | One full-protocol pilot on sequence S1 from `study-v1` (05, section 5.9), including the machine reset between conditions. Apply its adjustment rules, and have wording fixes re-verified. Write the analysis script (paired differences, medians, bootstrap, kappa) and test it on dummy data. Tag `study-protocol-frozen` before S1. | 05 | 4 | M4 | Should (protected) | CHA-42c, CHA-43, CHA-45a | Kept |
| CHA-47 | Peer-study sessions | 6 participants (participants 7–10 are CHA-67), counterbalanced and timed as 05 specifies, from `study-v1` on the prepared machine. At most two sessions a day: S1–S2 on W4 Saturday, S3–S6 on W5 Monday and Tuesday. About 2.25 h of developer time per session, including the reset (assumed). | 05 | 13.5 | M4–M5 | Should (protected) | CHA-45b | Re-scoped |
| CHA-48a | Blind grading of automated answers | 0/1/2 rubric on run 1 of `cha` and `no_retrieval`, from coded sheets (05, section 5.10). | FR-37; 05 | 2.5 | M4–M5 | Should (protected) | CHA-43 | Kept |
| CHA-41 | Freshness recheck | `cha recheck --sha <newer>` and **CHA: Recheck Citations**, per 04's ADR-010: `valid`; `moved`, with the new range stored; or `stale` with `span_changed`, `file_moved` or `file_deleted`. Each claim takes its worst status. Fixture commits P+1 to P+6 (06, section 3.3). | FR-31 | 2.5 | M4 | Should | CHA-27 | Re-scoped; funded in v2.1 (DL-21), W5 (rung 12 if fired) |
| CHA-38 | Handover pack generator | `pack.ts` and `cha pack --module <m>` produce a `draft` with a DRAFT banner: a validated cited summary, the dependency section (`not computed` while CHA-36 is cut), the risk table and the open questions. Excerpts are redacted and escaped. The Markdown is written to CHA's storage folder, never the working tree. | FR-27, SEC-03, SEC-05, SEC-11 | 3 | M4 | Should | CHA-24, CHA-27 | Re-scoped; funded in v2.1 (DL-21), W5 (rung 12 if fired) |
| CHA-40 | Pack review and versions | `cha pack --approve <pack_id> --file <md> --role <role>` moves `draft` to `reviewed` with the role and date. A reviewed version is never overwritten, and a newer approval supersedes the old one. `--export` handles reviewed versions only. | FR-30, SEC-11 | 1.5 | M4 | Should | CHA-38 | Kept; funded in v2.1 (DL-21), W5 (rungs 9, 12 if fired) |
| CHA-39 | Open questions | Template questions, with no model call, from refusals and from knowledge-island and `no clear author` files, plus hotspots from CHA-37 (restored in v2.1; skipped if rung 8 fires). De-duplication never resets a status or an answer. Transitions go through `cha pack --question <id> --set <status>`. Per-module counts carry no sign-off field. | FR-28, FR-29 | 2 | M4 | Should | CHA-38 | Re-scoped; funded in v2.1 (DL-21), W5 (rung 12 if fired) |
| CHA-88 | Recheck on HEAD change | Detect HEAD changes by polling `git rev-parse --verify HEAD^{commit}` every 5 s (proposed; 04, 3.13.8); the VS Code Git API is only the upgrade path. Debounce 2 s (proposed). List with git the files changed between each snapshot SHA and the new HEAD, and run the FR-31 check only for citations in those files. Update the Ask view and the status bar, and offer a notification that lists stale claims. Ext test: the four fixture edits give `moved`, `stale: span_changed`, `stale: file_moved` and `stale: file_deleted` within 10 s (proposed). | FR-47, FR-45 | 2.5 | M4 | Should | CHA-41, CHA-79 | New; funded in v2.1 (DL-21), W5 (rung 11 if fired) |
| CHA-89 | Packs in the editor | **Generate Handover Pack** writes the draft Markdown, DRAFT banner first, to CHA's storage folder and opens it. **Approve** saves unsaved edits, asks for the reviewer role, stores the text as `reviewed`, and replaces the banner with the role, date and SHA. **Export** copies reviewed versions only and never overwrites without confirmation. Ext test: `git status` is unchanged, an edit survives approval, and exporting a draft is refused. | FR-46, FR-30, SEC-11 | 2.5 | M4 | Should | CHA-40, CHA-71 | New; funded in v2.1 (DL-21), W5 (rung 10 if fired) |
| CHA-37 | Churn hotspots | Rank files by revisions, with ties broken by size; fixture test. Built in W4 after the `study-v1` tag, so the study build is unchanged. | FR-15 | 1 | M4 | Should | CHA-21 | Restored in v2.1 (rung 8; DL-21), W4 |
| CHA-36 | Import dependency map | Java imports from the parse tree into `deps`, with internal and external edges, plus an inbound and outbound view per module. | FR-09 | 3 | M4 | Should | CHA-14 | Cut at baseline (rung 7) |

### M5: study completion, report, demo, release (Weeks 5–6, required)

| ID | Title | Description and done-when | Req. IDs | Est. h | MS | Pri. | Deps | v2 |
|---|---|---|---|---|---|---|---|---|
| CHA-48b | Peer-study grading and analysis | Blind grading of session answers. The second grader grades a stratified sample of at least 20% of rows, and kappa is computed before discussion (T19). If kappa is below 05's threshold, everything is regraded first (section 10). Then paired differences, medians and bootstrap intervals with the frozen script, with every participant's data shown. | FR-37; 05 | 4 | M5 | Should (protected) | CHA-47, CHA-48a | Kept |
| CHA-49 | Support labels | Label citation support on the stratified 50-answer sample of `cha` run 1 (05, section 4.2, metric 3). The student labels the full 50-answer sample on W5 Saturday; the second grader labels the 20% sample during the W6 Monday–Tuesday booking (CHA-31), and NFR-14's kappa is computed by W6 Tuesday, before CHA-63. | NFR-14 | 2.5 | M5 | Should (protected) | CHA-43 | Kept |
| CHA-50 | Final system metrics | From `qa_log`: p50 and p95 latency, cost per question, indexing durations, and validity and refusal rates on the evaluation set. | NFR-01, NFR-02, NFR-03, NFR-12, NFR-13 | 1.5 | M5 | Should (protected) | CHA-43 | Kept |
| CHA-91 | Qualitative IDE-assistant comparison | 30–60 minutes in VS Code on 5–10 frozen evaluation questions, using freely available assistants. One example is Gemini Code Assist, which its Marketplace listing shows as free ([Marketplace: Gemini Code Assist](https://marketplace.visualstudio.com/items?itemName=Google.geminicodeassist)). Copilot or Claude Code are included only if the student already has access; Claude Code's VS Code docs require a paid plan or a Console account ([Claude Code docs: VS Code](https://code.claude.com/docs/en/vs-code)). Use public evaluation code only. Record observed behaviour only (evidence shown, line references, refusal), with no scores. | 05 (qualitative); G1 wording in 01 | 1.5 | M5 | Should (evaluation) | CHA-43 | New |
| CHA-52 | Evaluation report | Every 05 target marked Met, Missed or Not run (05, section 9.2); the failure analysis; threats to validity; the IDE-comparison observations; every requirement cut by the ladder listed as a stated miss, including SEC-02 as Not built (DL-22). | G5; all evaluation-verified requirements | 3 | M5 | Should (protected) | CHA-48b, CHA-49, CHA-50, CHA-91; CHA-44b, CHA-51, CHA-62, CHA-63, CHA-64, CHA-66 (or their Not run status if a rung fired) | Re-scoped |
| CHA-53 | README, demo video, one-page summary | Complete the README: VSIX install, a quickstart in at most 5 steps, settings, the tested ceilings, limits and the AI-assistance statement. Record the demo in VS Code from the section 12 script, and write the one-page summary. | NFR-09 | 3 | M5 | Should (protected) | CHA-52 | Re-scoped |
| CHA-90 | GitHub release with the VSIX | Attach the CI-built VSIX of the final tagged commit to a GitHub release, with notes that list the known ceilings and stated misses. Install it from the release on the Windows laptop as a last check. No Marketplace publishing. | NFR-19 | 0.5 | M5 | Must | CHA-85, CHA-53 | New |
| CHA-54 | Python symbol chunks | Apply FR-03 to Python with the vendored grammar; the fixture test expects 4 chunks. | FR-04 | 1.5 | M5 | Should | CHA-14 | Cut at baseline (rung 5) |
| CHA-55 | Local provider and rerun | Ollama through plain `fetch` inside `llm.ts` (`/api/chat` with the schema in `format`, and `/api/embed`), with a loopback-only base URL. Resolve TQ-06 (whether a schema object is enforced; [Ollama structured outputs](https://docs.ollama.com/capabilities/structured-outputs), via WebFetch summary) and TQ-07 (embedding dimension). Add an egress test with a fetch spy and run a separate local evaluation rerun. Until this is built, `cha.provider: ollama` stops with a "not built" settings error, and `llm.ts` keeps only the provider switch point. | SEC-02 | 3 | M5 | Should | CHA-18, CHA-43 | Re-scoped; restored in v2.1 (rung 4; DL-21); cut at baseline again in v2.2 (rung 4 applied again; DL-22), the first pull-back item (section 10) |
| CHA-63 | Judge validation | `eval/judge.ts` through `llm.ts` with `cha.judgeModel`: per-claim and per-citation verdicts (`supported`, `partial`, `unsupported`) with reasons, recorded as cassettes. Compute Cohen's kappa against CHA-49's labels on at least 30 answers; the judge is usable only at kappa of at least 0.6 (proposed; 05, section 4.3). | FR-38 | 2.5 | M5 | Should | CHA-49 | Re-scoped; restored in v2.1 (rung 3; DL-21), W6 |
| CHA-78 | Open Questions tree | Modules, then status groups with counts, then questions in risk order. **Mark Answered**, **Escalate** and **Drop** call the same core transition as the CLI, and only allowed transitions are offered. | FR-44 | 2.5 | M5 | Should | CHA-39 | New; restored in v2.1 (rung 6; DL-21), W5 after the M4 gate |
| CHA-64 | Live runs 2 and 3 | Repeat `cha` and `no_retrieval` on the evaluation set twice, spread over days for free-tier limits; report run 1 plus the min–max over 3 runs (05, section 4.1). | NFR-12, NFR-13 | 0.5 | M5 | Should | CHA-43 | Restored in v2.1 (DL-21), W5 (rung 14 if fired) |
| CHA-62 | Synthetic-edit freshness measurement (T12) | At least 60 stored claims; one scripted edit per claim on a local branch of a scratch clone, about 10 per edit type, never pushed; precision, recall and reason accuracy (05, section 4.5, part (a)). | FR-31; 05 | 1.5 | M5 | Should | CHA-41, CHA-43 | Scheduled in v2.1 (DL-21), W6 (rung 15 if fired) |
| CHA-66 | Freshness on replayed history (T13) | Index the module at an older commit, rerun the questions answerable then, recheck at the pinned SHA, and label every flagged claim plus a sample of unflagged ones (05, section 4.5, part (b)). | FR-31; 05 | 3 | M5 | Could | CHA-41, CHA-43 | Scheduled in v2.1 (DL-21), W6, although Could, because the student named T13 (rung 15 if fired) |
| CHA-51 | Pack peer review | Two draft packs from the evaluation repository, each scored independently by 2 non-participant peers with 05's section 4.8 rubric; report T17, T18 and reviewer kappa. | FR-27 | 1.5 | M5 | Should | CHA-40 | Scheduled in v2.1 (DL-21), W6; reviewers booked by CHA-31 (rung 15 if fired) |
| CHA-44a | Contamination-control set: cutoff, repository, questions and freeze | Confirm the generation model's documented training cutoff (TQ-08), or apply 05, section 2.3's release-date fallback (proposed). Choose a public repository under 05's option B only (section 2.3): code committed after that date, with 05's margin and a permissive licence. Option A, an unpublished project, is not available: SEC-01 blocks private code on the unpaid tier, and the local provider (CHA-55) is not built. Timebox this step at 0.5 h (proposed); if no repository qualifies, stop, report C1 as Not run with the reason, and return the remaining hours to the buffer. Then write 15 questions (the floor of 05's 15–20, sections 2.3 and 3.8), at least 3 unanswerable, in VS Code with CHA disabled; nothing indexes or runs CHA on the repository before the freeze (05, section 3.7). The control-set verifier booked by CHA-31 answers them blind (05, section 3.4); resolve the differences and tag `control-v1-frozen` (05, section 6.1). Done when the tag exists and the set passes the schema test. | SEC-01; 05 | 3.5 | M5 | Should | CHA-07, CHA-31, CHA-43 | Split from CHA-44 and scheduled in v2.2 (DL-22), W6 Wed–Thu (rung 16 if fired) |
| CHA-44b | Contamination-control set: index, runs and grading | Only after `control-v1-frozen`: index the control repository at a pinned SHA with visibility `public`, run `cha` and `no_retrieval` on the control set, and grade blind from coded sheets with the frozen rubric (05, section 5.10). Report C1 next to the evaluation-set results, with n and the memorisation caveat. Done when the results file and the report section exist. | SEC-01; 05 | 1 | M5 | Should | CHA-44a | Split from CHA-44 and scheduled in v2.2 (DL-22), W6 Friday (rung 16 if fired) |

### Withdrawn (v2) and unscheduled at baseline

Unscheduled items run only if the trigger rule frees time, in the pull-back order of section 10; otherwise they are reported as Not run. They are tracked in one issue until pulled back.

| ID | Title | Description and done-when | Req. IDs | Est. h | MS | Pri. | Deps | v2 |
|---|---|---|---|---|---|---|---|---|
| CHA-46 | REST API | **Withdrawn (v2):** FR-33 is withdrawn; the extension calls the core in process and the CLI serves scripting. | — | — | — | — | — | Withdrawn (v2) |
| CHA-56 | Fact recall on a public benchmark subset | Convert a small SWE-QA or DeepCodeBench subset to the JSONL format, stating which release was used, because SWE-QA's reported size differs by source ([arXiv 2509.14635](https://arxiv.org/abs/2509.14635); [ACL Anthology](https://aclanthology.org/2026.findings-acl.402/)); report fact recall for `cha` and `no_retrieval`. | FR-34; 05 | 2.5 | — | Should | CHA-43 | Unscheduled |
| CHA-57 | Import-graph expansion | Add neighbours of retrieved files; keep it enabled only if accuracy does not drop (03). | FR-19 | 2.5 | — | Could | CHA-36 | Cut at baseline (rung 2) |
| CHA-58 | COBOL exploration on CardDemo | Line windows only; `COPY` and `CALL` edges; truck factor `inconclusive`. A COBOL `.wasm` built from yutaro-sakamoto/tree-sitter-cobol may be tried, since none is published ([releases](https://api.github.com/repos/yutaro-sakamoto/tree-sitter-cobol/releases); [npm tree-sitter-cobol](https://registry.npmjs.org/tree-sitter-cobol)). Exploratory results go in a separate section. | FR-39 | 4 | — | Could | CHA-15 | Re-scoped; cut at baseline (rung 2) |
| CHA-59 | Minimal UI | **Withdrawn (v2):** FR-40 is withdrawn; the extension's views and commands replace the Next.js UI. | — | — | — | — | — | Withdrawn (v2) |
| CHA-60 | Refinement from failure analysis | Fix the top failure categories named in the report; rerun replay and live evaluation; report before and after. No new features. Split into one issue per category when it starts. | per report | 6 | — | Could | CHA-52 | Unscheduled |
| CHA-61 | Manual DOA check (T10) | 20 random module files (fixed seed); FA, DL and AC by hand from `git log --follow --numstat`; compare author sets and knowledge-island flags with CHA (05, section 4.4). | FR-12; 05 | 3 | — | Should | CHA-35 | Unscheduled |
| CHA-65 | Ablations and evaluation-only conditions | `fts_only`, `vector_only`, `validator_off` and `refusal_off` on the evaluation set through `cha eval` only (05, section 4.1; SEC-05). Dropped first under 05, section 11. | FR-36; 05 | 3 | — | Could | CHA-43 | Unscheduled |
| CHA-67 | Peer sessions for participants 7–10 | Same protocol and `study-v1` build as CHA-47; about 2.25 h each (assumed). | 05 | up to 9 | — | Should | CHA-47 | Unscheduled |

**Totals (proposed, v2.2).** Pre-W0 2.5 h · M0 22 h + 0.5 h gate · M1 29.5 h · M2 27 h · M3 41 h + 0.5 h gate (30 h in W3, 11.5 h in W4) · M4 17.5 h of study work + 14 h of G3/G4 + 0.5 h gate · M5 26 h + 0.5 h gate. Must and protected work in W0–W6: 165 h (167.5 h including pre-W0). Funded Should work: 31 h, made up of G3/G4 (14 h), its metrics CHA-51, CHA-62 and CHA-66 (6 h), the restored CHA-78, CHA-37, CHA-63 and CHA-64 (6.5 h), and the control set CHA-44a and CHA-44b (4.5 h; DL-22). Planned: 196 h in W0–W6 against 202.5 h of capacity, a 6.5 h buffer (4.2). Still cut at baseline: 7.5 core hours (rungs 4, 5 and 7) plus 6.5 h of Could work (rung 2). Unscheduled: about 23.5 h. There are 92 IDs (CHA-01 to CHA-92, with CHA-42, CHA-44, CHA-45 and CHA-48 split into lettered issues), of which 3 are withdrawn. Four exceed the 4 h Ready limit because each is a series of separate sittings or must be split before it starts: CHA-02, CHA-47, CHA-67 and CHA-60.

**Coverage check.**

- **Musts.** All 43 Musts with milestone M0–M2 are covered by M0–M2 issues; their extension parts come with the M3 issues (for example SEC-09's **CHA: Purge Index** in CHA-84). All 18 M3 Musts are covered by CHA-74 to CHA-87 and CHA-92, with CHA-33 adding NFR-09's offline-parse test and CHA-90 completing NFR-19's release step.
- **Should items** each have an issue in one of four states:
  - *Scheduled:* FR-14, FR-36, FR-37, NFR-01, NFR-02, NFR-03, NFR-12, NFR-13 and NFR-14.
  - *Funded in v2.1 (DL-21):* FR-27 to FR-31, FR-46, FR-47 and SEC-11.
  - *Restored in v2.1 (DL-21):* FR-15, FR-38 and FR-44. SEC-02 was restored too, then unscheduled again in v2.2 (DL-22).
  - *Cut at baseline:* FR-04, FR-09 and, since v2.2, SEC-02 (rung 4; reported as Not built).
- **Could items.** FR-19 and FR-39 are cut at baseline (rung 2).
- **05 tasks that no requirement names** have issues too. Pack review, synthetic and replayed freshness, and repetitions (CHA-51, CHA-62, CHA-66, CHA-64) are scheduled in v2.1, and the control set (CHA-44a, CHA-44b) in v2.2. The manual DOA check, ablations, benchmark subsets and extra participants (CHA-61, CHA-65, CHA-56, CHA-67) stay unscheduled. Each is reported as Not run if it does not happen.

---

## 7. Day-by-day plan (W0–W2) and week-level plan (W3–W6)

Hours are proposed. Each day totals at most 5 h (R-14). Days are labelled "Day 1" to "Day 6" so that they are not confused with 02's decision rules D1–D17. The "end-of-day check" is the smallest observable proof that the day's work is done. If a check fails, the first hour of the next day goes to it before anything new.

### Week 0: discovery, setup and spikes (Mon 4 – Thu 7 January 2027, plus the Friday 8 half-day)

| Day | Issues (hours) | End-of-day check |
|---|---|---|
| Day 1 Mon 4 Jan | CHA-04 skeleton and backlog (2.5); 10-minute dry run, interview P1 and notes (1.5); CHA-71 scaffolding, start (1) | Repository pushed; milestones and scheduled issues exist; `npm ci`, lint and typecheck pass; P1 notes clean |
| Day 2 Tue 5 Jan | CHA-71 finish (1); CHA-06 CI (1.5); interviews P2–P3 and notes (2); CHA-72 smoke test, start (0.5) | F5 opens an Extension Development Host with the empty CHA container; `ci.yml` green on `main` |
| Day 3 Wed 6 Jan | CHA-72 finish (0.5); spikes CHA-68 (1), CHA-69 (1.5) and CHA-70 (1), each timeboxed; interview P4 and notes (1) | CI runs the extension smoke test under `xvfb-run`; each spike's pass or fallback is recorded in Appendix A |
| Day 4 Thu 7 Jan | CHA-07 checks (1.5); CHA-03 synthesis (2.5); CHA-08 fixture v0, start (1) | Model IDs, prefixes and the free-tier embedding check in Appendix A; discovery summary drafted; decisions recorded in 03 and Appendix A |
| Fri 8 Jan (half day) | CHA-08 finish (0.5); CHA-09 PetClinic SHA and 15 questions (1.5); M0 gate review, re-counting the buffer if a spike fallback added hours (0.5) | Two fixture builds give the same HEAD SHA; **M0 exit criteria met**; first progress log written |

Interviews fall on Days 1–3 and synthesis on Day 4, as in 02's section 9. P5 happens only in place of a cancelled slot, which stays within 02's 3–5 interviews and its limit of two a day. Saturday 9 January is unplanned and is used only if a spike fallback needs more time before the gate.

If decision rule D2 fires (H1 and H4 both contradicted), stop and re-plan with the faculty guide before any W1 coding (02, section 8). If spikes 1 and 2 both fail, re-plan at M0 too (R-21, R-06).

**Early checks that W0 does not fund.** W0 has no slack (4.2). It funds the three spikes, CHA-07's model checks, the pins (TQ-15, in CHA-04) and, of the extension-test mechanisms, only the activation smoke test (CHA-72; 06, section 2.3). 03 (TQ-18, TQ-19, TQ-22) and 04 (section 8.8) now give the same issue weeks as the table below; only the `CHA_LLM_MODE` check stays in W0. This plan owns the dates, so each check runs inside the estimate of the first issue that needs it; where 03 or 06 names a fallback, it applies if the check fails:

| Check | Runs in |
|---|---|
| `CHA_LLM_MODE` reaches the Extension Development Host from the test runner (04, 8.8) | CHA-72 (W0): one assertion in the smoke test |
| `@google/genai` explicit-key constructor option, `temperature`, response `text`, usage-metadata fields, `httpOptions.retryOptions` shape, Node build resolved by esbuild (04, 8.8) | CHA-18 (W1) |
| Replacing the `vscode.window` prompt functions from tests (TQ-19, 06-b) | CHA-92 (W3): its visibility quick pick is the first prompt an ext test answers |
| Webview options: the `enableScripts` default and delivery to a hidden view (04, 8.8); the test accessor and `snapshot` message (TQ-18, 06-a) | CHA-74 (W3) |
| DD-16: reading a setting's user-level value only (04, 8.8) | CHA-82 (W4) |
| Listing a VSIX's contents in CI (TQ-22, 06-e) | CHA-85 (W4) |

### Week 1: headless ingest, store, retrieval, git mining (Mon 11 – Sat 16 January 2027)

| Day | Issues (hours) | End-of-day check |
|---|---|---|
| Day 1 Mon 11 Jan | CHA-11 store and configuration (2.5); CHA-12 snapshot and `cha index`, start (2.5) | A new database file holds the nine tables and `chunks_fts`; configuration refuses dimension 3,072 |
| Day 2 Tue 12 Jan | CHA-12 finish (0.5); CHA-73 git hardening (1.5); CHA-13 inventory (2); CHA-14 Java chunks, start (1) | `cha index` exits 2 on `main`, a 7-character SHA, a `--sha` of `--output=x` and an `--index-prefix` containing `..`; the fixture's `.git/config` program never runs; skip reasons recorded |
| Day 3 Wed 13 Jan | CHA-14 finish (2); CHA-15 line windows (1.5); CHA-31 invitations (0.5); CHA-16 full-text search, start (1) | The fixture gives 6 symbol chunks with 1-based lines; the coverage check finds no uncovered line; invitations sent |
| Day 4 Thu 14 Jan | CHA-16 finish (1); CHA-17 redaction (2); CHA-18 `llm.ts`, start (2) | "owner" finds `findOwnerById` through `bm25()`; seeded secrets are replaced in a unit test; `.env` and `.pem` have no chunks |
| Day 5 Fri 15 Jan | CHA-18 finish (1.5); CHA-19 embedding stage (2.5); CHA-20 retrieval, start (1) | First cassette recorded, then replayed with no key; the cassette grep finds no key; PetClinic is `ready` |
| Day 6 Sat 16 Jan | CHA-20 finish (1.5); CHA-21 git mining (3) | **M1 exit criteria met**; velocity factor computed and the section 10 trigger rule applied |

### Week 2: minimum viable cut, CLI only (Mon 18 – Sat 23 January 2027)

Each day is planned at 4.5 h, leaving 0.5 h a day (3 h in the week) as the M2 cushion for W1 and W2 overruns. If M2 work runs to estimate, the unused cushion starts W3 work early, beginning with CHA-34's selection step (DL-06), and the W6 buffer grows by the same hours (4.2).

| Day | Issues (hours) | End-of-day check |
|---|---|---|
| Day 1 Mon 18 Jan | CHA-22 DOA (3); CHA-25 validator, start (1.5) | 5 hand-computed DOA values match to 3 decimal places |
| Day 2 Tue 19 Jan | CHA-25 finish (1.5); CHA-26 answer pipeline (3) | One table-driven test per validator failure reason passes; a schema-invalid claim is removed |
| Day 3 Wed 20 Jan | CHA-27 answer display, refusal, log (2.5); CHA-23 islands and warnings (2) | `cha ask` shows verified claims or a refusal naming the SHA; one `qa_log` row per run |
| Day 4 Thu 21 Jan | CHA-23 finish (0.5); CHA-24 risk report (2); CHA-28 eval runner, start (2) | `cha risk --json` validates against its schema and has no per-person fields |
| Day 5 Fri 22 Jan | CHA-28 finish (1); CHA-29 security tests (2); CHA-30 purge (0.5); CHA-32 schema test (1) | Zero fetch calls under the gate; injection fixtures fail validation; purge leaves no file; the schema test passes on the draft set |
| Day 6 Sat 23 Jan | CHA-32 development set and first numbers (2); CHA-33 CI completion (2.5) | **M2 exit criteria met**: `ci.yml` green with no key; first numbers in the results file; M2 demo recorded |

CI completion lands on the last day because it needs the cassettes from CHA-32. If M2 is not met on Saturday, Monday 25 January is the overflow, paid for as section 10 describes. Sunday stays a rest day.

### Week 3: extension v1 and evaluation questions (Mon 25 – Sat 30 January 2027)

No CHA output for the evaluation module is read until `eval-v1-frozen`: answers, the Ask view, the Knowledge Risk tree and module-level truck factor are all covered (05, section 3.7). Extension work this week runs on PetClinic and the fixtures.

| Days | Focus | Issues (hours) | Checkpoint |
|---|---|---|---|
| Mon–Wed | Choose and index the module; write the evaluation questions with CHA disabled; minimal Index command, webview shell and Ask view | CHA-34 (2; indexing runs in the background), CHA-42a (4), CHA-42b questions 21–40 (3), CHA-92 (0.5), CHA-74 (2), CHA-75 (3.5) | Wednesday: 40 questions with the verifier; the Ask view renders a replayed PetClinic answer with verdicts |
| Thu–Sat | Freeze and run 1; truck factor; citations, tree, status bar, key | CHA-42b verifier fixes and freeze (1), CHA-76 (2), CHA-77 (2.5), CHA-79 (1.5), CHA-80 (1.5), CHA-35 (3.5), CHA-43 (3) | Saturday: `eval-v1-frozen` tagged before run 1; run 1 of `cha` and `no_retrieval` done; a click on a citation selects the cited lines |

**This is the tightest week.** It is planned at the full 30 h, and the verifier has only Thursday and Friday. If the verifier's answers arrive late, the freeze and run 1 move to W4 Monday, and CHA-81 to CHA-87 shift by the same hours.

### Week 4: M3 completion, study preparation, pilot, first sessions (Mon 1 – Sat 6 February 2027)

| Days | Focus | Issues (hours) | Checkpoint |
|---|---|---|---|
| Mon–Wed | Remaining M3 Musts; peer sets | CHA-81 (1), CHA-82 (2.5), CHA-83 (2), CHA-84 (1.5), CHA-85 (1.5), CHA-86 (1.5), CHA-87 (1), M3 gate (0.5), CHA-42c (3.5, interleaved so that the verifier can solve the sets by Wednesday) | Wednesday: **M3 exit criteria met** (at the section 6 estimates); VSIX artifact from CI; peer sets with the verifier's solve times |
| Thu–Sat | Study build, pilot, first sessions; hotspots | CHA-45a with the `study-v1` tag (4), then CHA-37 (1, restored), CHA-45b pilot and freeze (4), CHA-48a start (1.5), sessions S1–S2 (4.5) | Friday: `study-protocol-frozen` after the pilot; Saturday: S1–S2 run. The M4 gate moves to W5 Friday (DL-21) |

**Study build.** The pilot and every peer session run from `study-v1`: a tagged commit and its CI-built VSIX, installed on the prepared machine. Later merges to `main` (G3/G4 items, restored items such as CHA-37, fixes, evaluation tooling) do not change it. Any fix that would change the study build is logged as a deviation and triggers the reruns that 05, section 3.7 requires.

### Week 5: last sessions, packs and recheck, support labels (Mon 8 – Sat 13 February 2027)

| Days | Focus | Issues (hours) | Checkpoint |
|---|---|---|---|
| Mon–Tue | Last sessions | Sessions S3–S6 (9), CHA-48a finish (1) | Tuesday: 6 participants, or the shortfall stated |
| Wed–Fri | G3/G4: recheck core, packs with review and approve, open questions, HEAD-change hook, packs in the editor | CHA-41 (2.5), CHA-38 (3), CHA-40 (1.5), CHA-39 (2), CHA-88 (2.5), CHA-89 (2.5), M4 gate (0.5), CHA-64 run 2 started (0.5 for both runs, restored) | Friday: **M4 exit criteria met**: a pack generated, edited and approved in the editor with `git status` unchanged; the four fixture edits flagged within 10 s |
| Sat | Support labels; Open Questions tree | CHA-49 (2.5), CHA-78 (2.5, restored); CHA-64 run 3 when the free-tier quota allows | Saturday: the 50-answer sample labelled by the student (the second grader's 20% follows in W6); the Open Questions tree passes its ext tests |

Sessions S3–S6 keep the Monday–Tuesday slots that CHA-31 booked, so the G3/G4 build follows them. Sessions that cannot be booked on Monday or Tuesday move later in W5 or to W6 Monday; the displaced hours come from the buffer first and then from the section 10 fire order. Under an overrun, the fire order gives up restored items and the control set first, then the G3/G4 metrics, then G3/G4 features, before any protected item.

### Week 6: grading, G3/G4 metrics, restored items, control set, report, release (Mon 15 – Sat 20 February 2027, required)

| Days | Focus | Issues (hours) | Checkpoint |
|---|---|---|---|
| Mon–Tue | Grading and analysis; final metrics; IDE comparison; synthetic-edit freshness | CHA-48b (4; second grader booked Monday–Tuesday), CHA-50 (1.5), CHA-91 (1.5), CHA-62 (1.5), CHA-66 start (1.5) | Tuesday: T19 kappa computed before discussion; support-label kappa computed (CHA-49); analysis done with the frozen script; final metrics and IDE observations recorded; T12 measured |
| Wed–Thu | Replayed-history freshness; pack review; control-set questions and freeze; judge | CHA-66 finish (1.5), CHA-51 (1.5; two pack reviewers booked Monday–Wednesday), CHA-44a (3.5; control-set verifier booked Wednesday–Thursday), CHA-63 (2.5), CHA-52 start (1) | Thursday: T13 labelled; T17, T18 and reviewer kappa; `control-v1-frozen` tagged after verification, before any control run; judge kappa on at least 30 answers |
| Fri–Sat | Control-set runs; report, README, demo, release; buffer | CHA-44b (1), CHA-52 finish (2), CHA-53 (3), CHA-90 (0.5), M5 gate (0.5); buffer (3) | Friday: control-set results (C1) in the report; Saturday: **M5 exit criteria met**; release page with the VSIX; demo recorded |

Protected items (CHA-48b, CHA-50, CHA-91) come first in the week, ahead of the G3/G4 metrics, the restored items and the control set. The 3 h buffer (proposed; 4.5 h in v2.1, less the 1.5 h that CHA-44 needs beyond CHA-55's 3 h, DL-22) is held on Saturday before the M5 gate and is spent only on overruns of planned work. Together with the 3.5 h in W1–W2, it makes the 6.5 h buffer of 4.2.

**Control set (v2.2, DL-22).** CHA-44a takes CHA-55's Wednesday–Thursday slot. It starts with the training cutoff (TQ-08) and the public repository (option B only), timeboxed, then the questions, written with CHA disabled. The control-set verifier booked by CHA-31 answers them blind, and `control-v1-frozen` is tagged on Thursday. Nothing indexes or runs CHA on the control repository until that tag exists, so no CHA output on it can be read before the freeze; CHA-44b follows on Friday. If the verifier's answers arrive late, CHA-44b moves to Saturday and is paid from the buffer; with no verified set by Saturday, C1 is reported as Not run. CHA-55 is not scheduled: `cha.provider: ollama` keeps its "not built" settings error. It runs only as the first pull-back item (section 10).

---

## 8. Definition of Ready and Definition of Done

### 8.1 Definition of Ready (an issue may enter "In progress")

1. It names its requirement IDs (or is marked `process`), and the acceptance criterion from 03 (or the test case from 06) is quoted or linked.
2. Its estimate is at most 4 h (proposed). Larger issues are split first.
3. Its dependencies are Done, including any W0 spike it relies on, and any fixture data it needs exists or is part of the issue.
4. No open technical question blocks it; if one did, the answer is in Appendix A.
5. The data it touches is fixture data or a public repository.
6. The test approach is named: unit (Vitest), extension test (Mocha in the Extension Development Host), evaluation or inspection, with the test file.

### 8.2 Definition of Done (an issue may be closed)

| Area | Done means |
|---|---|
| Code | Merged into `main` through a PR that names the CHA issue. `ci.yml` is green: ESLint, `tsc --noEmit`, Vitest with coverage, extension tests under `xvfb-run`, evaluation replay and `vsce package` |
| Tests | Each Test- or Ext-test-verified acceptance criterion is automated. Each new test was seen to fail once when the logic was deliberately broken. No test reaches the network: tests run in replay mode, and a missing cassette fails |
| Security | No `shell: true`, `exec` or `execSync`. No `@google/genai` import or `fetch(` outside `llm.ts`, and no `vscode` import under `src/core/`. No model-ID literal outside the manifest's configuration section, and no `innerHTML` in `media/`. No secret in code, settings, logs or cassettes. Inputs are validated at the boundary: CLI arguments, settings and webview messages |
| Docs | CLI `--help`, command titles and the README updated for user-visible changes; 04 updated or an ADR added if the design changed; an Appendix A entry if plan or scope changed |
| Traceability | The PR lists the requirement IDs and the test names that verify them; 06's mapping is updated if a test was added or renamed; the issue is closed with a link to the evidence |
| Review | The self-review checklist (11.3) is ticked in the PR, including the AI-assistance line |
| Time | Actual hours logged against the issue |
| Evaluation items | The result, including any stated miss, is recorded in the evaluation report (03, section 7) |

**Milestone Done:** every exit criterion in 4.1 holds (or, for an item cut by a ladder rung, is stated as missing), a short screen recording of the demo exists, and the weekly progress log is written.

---

## 9. Risk register

Likelihood (L) and impact (I) are judgements: H high, M medium, L low. R-21 to R-27 are new in v2. R-01, R-14, R-17 and R-18 are re-rated or updated in v2.1 (DL-21). R-01, R-05, R-11, R-12, R-14, R-18 and R-20 are updated in v2.2 (DL-22); only R-18's rating changes.

| ID | Risk | L | I | Trigger | Mitigation | Contingency |
|---|---|---|---|---|---|---|
| R-01 | **Time overrun** *(impact lowered in v2.1; buffer updated in v2.2)*. Planned work fills 196 h of the 202.5 h in W0–W6 at 5 h a day, leaving a 6.5 h buffer (4.2). First estimates on new libraries and on the VS Code extension APIs are optimistic. Impact is now M: an overrun of up to about 9% costs only restored items and the control set, and Must and protected work still fits up to about 23%. | H | M | Velocity factor above 1.03 at M1 or M2; any exit criterion missed on its date | Issues of at most 4 h; daily time log; spikes before feature code; re-estimate at M1 and M2; test-first on the validator and DOA; the W6 buffer | Section 10 trigger rule in its fire order: restored items and the control set, then the G3/G4 metrics, then G3/G4 features; rung 13 (re-plan with the faculty guide) |
| R-02 | **Scope creep**, such as CodeLens and decorations, a Language Model Tool or MCP server, Marketplace publishing, more languages or extra metrics. | M | H | Work started on anything not scheduled in section 6 | Backlog frozen at M0; new ideas get a `parking-lot` label; rule D13: a new pain point becomes an open question and future work, never new scope; the pull-back order is the only way in | Park the branch; log the idea for 13.2 |
| R-03 | **Gemini model ID churn.** The models page lists `gemini-2.5-flash` and `gemini-2.5-pro` as deprecated and rerouted, and two 2.0 models and two 3.x preview models as shut down ([AI Studio models](https://aistudio.google.com/docs/models), snippet via WebFetch summary). The SDK's own doc-comment example still uses `text-embedding-004`, which the models page does not list ([node.d.ts](https://unpkg.com/@google/genai@3.12.0/dist/node/node.d.ts), tarball inspection). | H | M | Deprecation notice; "model not found" in a live run | Model IDs only from settings and flags (NFR-07); model ID stored in `qa_log`; TQ-09 at W0 and again before the final live runs; CI on cassettes | Switch the setting; rerun the affected live numbers and report the change. A new embedding model means re-embedding, because embedding spaces are incompatible ([AI Studio embeddings](https://aistudio.google.com/docs/embeddings), via WebFetch summary) |
| R-04 | **SDK API changes.** The `@google/genai` 3.12.0 README calls the Interactions API the recommended way to build, and says `generateContent` remains fully supported ([README](https://unpkg.com/@google/genai@3.12.0/README.md)). The Node build sets no client-side timeout by default ([index.mjs](https://unpkg.com/@google/genai@3.12.0/dist/node/index.mjs), tarball inspection). | M | M | Deprecation warnings; tests fail after an upgrade | Exact pin; only `llm.ts` imports the SDK (NFR-06, ESLint rule); CHA's own timeout (NFR-11); no upgrades after M3 | Stay on the pin. If forced, change `llm.ts` only and re-record cassettes |
| R-05 | **Free-tier limits.** No numeric free-tier limits are published; limits apply per project, and the daily count resets at midnight Pacific ([AI Studio rate limits](https://aistudio.google.com/docs/rate-limits), via WebFetch summary). | M | H | HTTP 429 during indexing or evaluation; the W0 embedding check (CHA-07) fails | CHA-07 checks the configured embedding model on the free tier in W0; embed once and resume idempotently (FR-08); retries with backoff (NFR-11); token budget (NFR-03); a modest module; cassettes for repeat runs; live runs spread over days | If the W0 check fails, re-plan at M0: a smaller module, live runs split across days, or CHA-55's Ollama embedding path (unscheduled since v2.2) pulled forward and paid from the buffer. No paid tier (PC-01) |
| R-06 | **web-tree-sitter grammar loading and ABI** *(re-scoped in v2)*. web-tree-sitter 0.25 and later support parser ABI 13–15, and the README warns that some prebuilt `.wasm` files use an older format that newer versions cannot load ([binding_web README](https://github.com/tree-sitter/tree-sitter/tree/master/lib/binding_web)). `tree-sitter-wasms` failed to load in 0.27.3 (local test; [npm tree-sitter-wasms](https://registry.npmjs.org/tree-sitter-wasms/latest)). | M | H | Spike 2 fails; high parse-error rate on PetClinic; the CI load-and-query test fails after a bump | Vendored, pinned grammars (Java 0.23.5 at ABI 14 and Python 0.25.0 at ABI 15 loaded in a local test); `locateFile`; CI smoke test; no web-tree-sitter bump after M3 | Rebuild the grammar `.wasm` with a current CLI, as the README advises; worst case, line windows everywhere (FR-05), with FR-03 reported as a miss (03, A-09) |
| R-07 | **COBOL parsing** *(re-scoped)*. yutaro-sakamoto/tree-sitter-cobol publishes no `.wasm` in its releases or npm package ([releases](https://api.github.com/repos/yutaro-sakamoto/tree-sitter-cobol/releases); [npm tree-sitter-cobol](https://registry.npmjs.org/tree-sitter-cobol)); building one was not tested. | H | L | FR-39 attempted | Could; cut at baseline (rung 2); line windows only | Report it as not attempted |
| R-08 | **Git history quality.** Thin, squashed or imported history, aliases and bots. OFBiz's GitHub repository dates from 2017, so its history may include an imported log (an inference in the notes). CardDemo has about 32 commits ([CardDemo](https://github.com/aws-samples/aws-mainframe-modernization-carddemo)). Avelino's algorithm matched developer-confirmed values for only 30% of the middle truck-factor group ([Ferreira et al.](https://homepages.dcc.ufmg.br/~mtov/pub/2017-icpc.pdf)). | M | M | FR-16 warnings fire on the evaluation repository; many `no clear author` files | History check before choosing the module (CHA-34); `.mailmap`; bot filter; warnings next to every number | Report `inconclusive`; choose the other evaluation repository; rely on the oracle comparison |
| R-09 | **Discovery invalidates the framing** (rule D2), or fewer than 3 interviews happen (rule D1). | L | H | H1 and H4 both contradicted; fewer than 3 interviews by M0 | Recruit before W0; rules fixed in advance (02, section 8) | D2: re-scope with the faculty guide before W1. D1: build as designed and mark roles unvalidated |
| R-10 | **Peer-study recruitment.** 6–10 participants are needed who have never seen the repository and are free on W4 Saturday or W5 Monday–Tuesday. | M | H | Fewer than 6 confirmed by the end of W3 | Invite about 12 in W1 (CHA-31); 2-hour slots (05, section 5.6); ask the faculty guide to circulate the invitation | Run with those available, label the result a pilot, and state n. Never invent or pad data |
| R-11 | **Memorisation inflates scores.** StackRepoQA scores dropped for questions posted after the training cutoff ([StackRepoQA](https://arxiv.org/html/2603.26567v1), via automated reader). PetClinic is probably memorised (an inference in the notes; [PetClinic](https://github.com/spring-projects/spring-petclinic) is small and well known). | H | M | The no-retrieval baseline is close to CHA | Less famous evaluation module; no-retrieval baseline (FR-36); questions from recent commits; since v2.2, the control set on public post-cutoff code (CHA-44a, CHA-44b, W6) measures the no-retrieval floor | Headline results only from the evaluation module; if the control set does not run (rung 16, no qualifying repository, or no verifier), state the confound |
| R-12 | **Data privacy.** Unpaid-tier inputs may be used to improve products and read by human reviewers ([Gemini API terms](https://aistudio.google.com/docs/terms)). The paid tier keeps prompts for 55 days for abuse monitoring ([usage policies](https://aistudio.google.com/docs/usage-policies)). Interview notes and commit metadata contain personal data. | L | H | Any non-public code considered; any name in notes or prompts | Public repositories only (PC-01), including the control set (option B only, because the local provider is not built; DL-22); visibility gate (SEC-01); per-workspace cloud block and egress notice (SEC-16); redaction (SEC-03); minimal author data (SEC-13); no telemetry (SEC-18); interview notes local and anonymised | Purge the snapshot (SEC-09); delete the notes; tell the faculty guide |
| R-13 | **API key leak** into the repository, settings, a log or a cassette. | L | H | The key-value search test fails; a key appears in a diff | Key only in SecretStorage, the shell environment or the `eval-live.yml` secret (SEC-17); the SDK sends it in the `x-goog-api-key` header ([index.mjs](https://unpkg.com/@google/genai@3.12.0/dist/node/index.mjs), tarball inspection); cassettes are keyed on a request object that never holds it (FR-35); CI grep | Treat the key as compromised: revoke it at the provider, create a new one, and remove it from history |
| R-14 | **Burnout** *(raised in v2; unchanged in v2.1; buffer updated in v2.2)*. Solo work at 5 h a day alongside final-year coursework and placement preparation, now for seven weeks instead of six. v2.1 tried to return to 4.5 h a day and could not: 4.5 h a day holds 182 h against 185 h of Must, protected and funded G3/G4 work (4.2). The buffer (8 h in v2.1, 6.5 h since v2.2) is the only new relief. | H | H | Three or more days under 3 h or over 5 h; skipped rest days; dread at the start of a session | One rest day a week; no day planned above 5 h; the buffer is spent on overruns, never refilled with longer days; demos at each milestone; weekly retro and buffer count in the progress log | Move to 4.5 h days from the next Monday, paid for by firing rungs in the section 10 fire order. From W3, the restored items and the control set (11 h) plus 1 h of the buffer cover the 12 h lost. Talk to the faculty guide |
| R-15 | **Withdrawn (v2):** pgvector, FastAPI and httpx2 behaviour changes no longer apply. npm and VS Code churn are now R-23 and R-25. | — | — | — | — | — |
| R-16 | **AI-generated code defects and integrity.** Users with an AI assistant wrote less secure code and were more confident in it ([Perry et al.](https://arxiv.org/abs/2211.03622)). | M | H | The developer cannot explain a module; tests written alongside the code all pass on the first run | Self-review checklist (11.3); hand-written tests for the validator, DOA and security; disclosure (11.7) | Rewrite the module by hand; note it in the disclosure |
| R-17 | **Unreliable LLM judge** *(likelihood raised in v2.1, because the judge now runs)*. | M | L | Kappa below 05's threshold in CHA-63 (W6) | The judge runs in W6 (CHA-63, rung 3 restored); judge scores are never shown without kappa (FR-38) | Report human labels only (NFR-14) |
| R-18 | **Laptop resources** *(re-scoped; likelihood raised to M in v2.1, because Ollama was to run, and lowered back to L in v2.2, because CHA-55 is unscheduled)*: VS Code, an Extension Development Host, the test instance and the in-memory vectors (about 150 MiB at 50,000 × 768 in a local test). The notes do not document RAM needs per Ollama model. | L | L | Out-of-memory errors or swapping | Ollama runs only if CHA-55 is pulled back (the first pull-back item), with a small model; close the test instance between runs and while any local rerun runs | Measure, and state the ceiling in the README; if the model cannot run, the local rerun is reported as Not run |
| R-19 | **Ethics approval required or slow.** 05, section 8.1 warns that approval may take longer than planned; it would block CHA-31, CHA-45b and CHA-47. 02's rule 7 notes that the W0 interviews may also need approval or a written consent form. | M | H | CHA-01's answer says approval is needed, or there is no answer by M0 | Ask before W0 (CHA-01) about both the interviews and the peer study; if needed, submit in W0 with the 05 section 8.3–8.4 texts and 02's consent script | Peer study: automated evaluation only, with RQ1 reported as Incomplete (05, section 9.2). Interviews: hold them only once approved; until then keep every role in 03 marked unvalidated |
| R-20 | **Helper unavailable** *(load raised in v2.2)*. The verifier, pilot participant, second grader, a pack reviewer (CHA-51) or the control-set verifier (CHA-44a) drops out; none may be a participant. The verifier's W3 window is only two days. Since v2.2, W6 needs four helpers: the second grader (Mon–Tue), two pack reviewers (Mon–Wed) and the control-set verifier (Wed–Thu), so one spare covers less. | M | M | A booked helper cancels | CHA-31 books every helper in W1, including the control-set verifier (the evaluation-set verifier if available, proposed), and names one spare | Substitute a peer; if none is available, the affected agreement statistic is reported as Not computed. The control set is never frozen unverified: with no verifier, C1 is reported as Not run |
| R-21 | **`node:sqlite` and FTS5 in the extension host.** Node's SQLite build files enable FTS5 ([sqlite.gyp](https://raw.githubusercontent.com/nodejs/node/main/deps/sqlite/sqlite.gyp)), a local test ran `bm25()` on Node 22.23.1, and VS Code's built-in Copilot extension imports `node:sqlite` ([microsoft/vscode extensions/copilot](https://github.com/microsoft/vscode/tree/main/extensions/copilot)). But FTS5 has not been observed inside VS Code, whether Node 24 prints an ExperimentalWarning is unverified, and the Node 26 docs rename `DatabaseSync` to `Database` ([Node.js sqlite docs](https://nodejs.org/api/sqlite.html)). | M | H | Spike 1 fails; the startup FTS5 probe fails on another VS Code version | Spike 1 in W0; the `Database ?? DatabaseSync` shim; a startup probe; spike 1 checks that esbuild leaves `node:sqlite` external | MiniSearch, a pure-JS BM25+ index ([MiniSearch](https://github.com/lucaong/minisearch)), about 3 h (proposed) from the buffer (4.2) |
| R-22 | **secretlint ESM bundling.** secretlint 15.1.0 is ESM-only and needs Node 22.18 or later ([secretlint README](https://github.com/secretlint/secretlint)). Bundling it into the CJS extension and the exact `lintSource` options were not tested. | M | M | Spike 3 fails or breaks the bundle | Spike 3, timeboxed; one call site in `redact.ts` | A regex rule set with a stated ceiling (03, SEC-03); measure redaction recall on the seeded keys |
| R-23 | **VS Code API churn.** The docs now mark chat participants as deprecated ([Chat Participant API guide](https://code.visualstudio.com/api/extension-guides/ai/chat)). The Language Model guide warns that specific models may not stay supported ([Language Model API guide](https://code.visualstudio.com/api/extension-guides/ai/language-model)). `@types/vscode` 1.150.0 already trails the 1.151 stable release ([npm @types/vscode](https://www.npmjs.com/package/@types/vscode); [VS Code Updates](https://code.visualstudio.com/updates)). | M | M | A deprecation warning, or an extension test failing after a VS Code update | Only stable APIs present in `@types/vscode` 1.150.0 (TreeView, WebviewView, status bar, SecretStorage, `showTextDocument`, `withProgress`); no proposed APIs, chat participant or `vscode.lm`; extension tests on a pinned VS Code version ([Testing Extensions](https://code.visualstudio.com/api/working-with-extensions/testing-extension)); logic kept in `src/core/` | Keep the pinned test version; fix in `src/extension/` only |
| R-24 | **Webview complexity.** The webview guide advises using webviews only where native APIs fall short, requires a strict CSP and sanitised input, and notes that `retainContextWhenHidden` has high memory overhead ([Webview API guide](https://code.visualstudio.com/api/extension-guides/webview)). The Ask view is both Must and protected. | M | H | CHA-74 or CHA-75 runs more than 50% over its estimate (proposed); the CSP or keyboard tests fail | One webview only; plain TypeScript with DOM `textContent` and no UI framework; `getState` and `setState` instead of `retainContextWhenHidden`; trees, the status bar and Markdown editors everywhere else; CSP and injection tests first (CHA-74) | Simplify the layout to a plain list, but never the CSP, text-only rendering or keyboard access; the CLI still delivers M2's capability |
| R-25 | **TypeScript 7 against the typescript-eslint pin, and other toolchain pins.** typescript-eslint 8.77.0 supports TypeScript below 6.1.0, while npm's latest TypeScript is 7.1.2 ([npm @typescript-eslint/parser](https://registry.npmjs.org/@typescript-eslint/parser/latest); [npm typescript](https://registry.npmjs.org/typescript)). `@vscode/test-electron` 4.0.0 is a new major that needs Node 24.5 or later, while VS Code's own repository uses `^2.4.0` ([npm @vscode/test-electron](https://registry.npmjs.org/@vscode/test-electron); [package.json @1.151.1](https://github.com/microsoft/vscode/blob/1.151.1/package.json)). | M | M | An install pulls TypeScript 7; peer warnings; test-electron failures | Exact pins, a committed lockfile and `npm ci`; TypeScript `6.0.3` exact; TQ-15 at W0; no upgrades after M3 | Biome plus `tsc --noEmit`, noting that Biome's floating-promise check catches about 75% of typescript-eslint's cases (vendor claim, [Biome v2](https://biomejs.dev/blog/biome-v2/)); `@vscode/test-electron` 2.4.x |
| R-26 | **Synchronous SQLite blocks the extension host.** The `node:sqlite` API is synchronous ([Node.js v24 sqlite docs](https://nodejs.org/docs/latest-v24.x/api/sqlite.html)). That a blocked host stalls every other extension is an inference in the notes; no VS Code doc was found. | M | M | NFR-17's event-loop delay test fails; VS Code feels frozen during indexing | Batches inside transactions; yield between batches; vectors loaded once per session into a contiguous `Float32Array`; progress and Cancel (CHA-83) | Move indexing into a `worker_threads` worker (about 2 h, proposed, from the buffer), or index large repositories with the CLI |
| R-27 | **VS Code setup for peer-study participants.** Peer laptops differ in OS, VS Code version and installed AI extensions. Condition (i) needs CHA disabled and no other assistant; condition (iii) needs the study VSIX and a pre-built snapshot. | M | H | The pilot (CHA-45b) finds a setup problem; a session starts late | All sessions in person on one prepared machine with the pinned VS Code version. Condition (i) uses the testing guide's `--disable-extensions` launch option if the pilot shows built-in search still works ([Testing Extensions](https://code.visualstudio.com/api/working-with-extensions/testing-extension)). A reset checklist; the 2.25 h per session includes the reset (assumed) | A second machine prepared from the same VSIX and checklist; a lost session is reported with n |

---

## 10. Scope-cut ladder

The ladder protects three things, in this order: **the M2 CLI cut, the Ask view, and the evaluation.** Each rung that is applied is logged in Appendix A with the hours it saves, and is stated in the README and the evaluation report as a miss or a simplification.

**Never cut:**

- Must requirements, the M2 cut and the Ask view (FR-41, FR-42, SEC-15, NFR-20).
- Security, input validation and data-loss protection: FR-08, SEC-06, SEC-09, FR-28's no-reset rule, FR-30's no-overwrite rule and FR-46's save-before-approve rule, whenever those features are built.
- The protected evaluation (05, section 11): the evaluation set with `cha` and `no_retrieval` and its grading; the peer sets, the pilot and at least 6 participants; the support sample; truck-factor agreement; plus the qualitative IDE comparison from the v2 evaluation design.
- Honest reporting of misses.

The only allowed simplifications inside a Must are the fallbacks 03 already names (A-09), each with its known ceiling.

| Rung | Cut or simplify | Saves (h, proposed) | Effect and known ceiling | Reported as | When |
|---|---|---|---|---|---|
| 1 | CodeLens and editor decorations for cited ranges (an idea in the notes; no requirement in 03) | 0 (never scheduled) | Freshness is shown only in the Ask view and the status bar. Upgrade path: 13.2 | — | Applied at baseline (DL-16); still cut |
| 2 | Could items: COBOL on CardDemo (FR-39, CHA-58) and import-graph expansion (FR-19, CHA-57) | 6.5 (not core) | No G7 exploratory result; no expansion experiment | Not attempted | Applied at baseline; still cut |
| 3 | FR-38 judge (CHA-63) | 2.5 | Citation support rests on human labels only (NFR-14) | Not run | Restored in v2.1 (DL-21); trigger rule, fires 2nd |
| 4 | SEC-02 local provider and its rerun (CHA-55) | 3 | G6's local-model mitigation is design-only: `llm.ts` keeps the provider switch point, and `cha.provider: ollama` reports "not built". The cloud-block setting, secret redaction, SecretStorage and the free-tier rule still ship | Stated miss: Not built | Restored in v2.1 (DL-21); applied again in v2.2 (DL-22); the first pull-back item |
| 5 | FR-04 Python symbol chunks (CHA-54) | 1.5 | Python files get line windows | Stated miss | Applied at baseline; still cut |
| 6 | FR-44 Open Questions tree (CHA-78) | 2.5 | Open questions are tracked through `cha pack` and listed in the pack | Stated miss | Restored in v2.1 (DL-21); trigger rule, fires 5th |
| 7 | FR-09 import dependency map (CHA-36) | 3 | The pack's dependency section reads `not computed` | Stated miss | Applied at baseline; still cut |
| 8 | FR-15 churn hotspots (CHA-37) | 1 | Open questions come from islands and refusals only; no hotspot rank in the tree | Stated miss | Restored in v2.1 (DL-21); trigger rule, fires 4th |
| 9 | Pack versions: one per module, with regeneration refused once a reviewed version exists (CHA-40) | 1 | Keeps the no-overwrite rule with less code. Ceiling: no version history; upgrade path: FR-30 as written | Simplification noted in 04 | Trigger rule, fires 7th |
| 10 | FR-46 packs in the editor (CHA-89): `cha pack` writes the Markdown, the user opens it, and approval goes through the CLI | 2.5 | Review happens outside the extension's commands | Stated miss | Trigger rule, fires 8th |
| 11 | FR-47 recheck on HEAD change (CHA-88): **CHA: Recheck Citations** and `cha recheck` only | 2.5 | G4 needs a manual step | Stated miss | Trigger rule, fires 9th |
| 12 | Remaining G3/G4, in this order: open questions (CHA-39), packs (CHA-38, CHA-40), recheck core (CHA-41) | 2 + 3.5 + 2.5 | G3, then G4, shown by design and fixture tests only, or not at all | Stated misses | Trigger rule, fires 10th |
| 13 | Re-plan with the faculty guide | — | Dates move, or protected scope shrinks (for example RQ1 reported as Incomplete) | Dates and scope updated here | Trigger rule, last |
| 14 | CHA-64 live runs 2 and 3 *(new in v2.1)* | 0.5 | Run 1 stands alone; no min–max over 3 runs (05, section 4.1) | Not run | Trigger rule, fires 1st |
| 15 | G3/G4 metrics, in this order: T13 (CHA-66), T12 (CHA-62), T17 and T18 (CHA-51) *(new in v2.1)* | 3 + 1.5 + 1.5 | G3 and G4 are shown by fixture tests only, with no measured recheck precision and recall or reviewer scores | Not run | Trigger rule, fires 6th |
| 16 | CHA-44 contamination-control set (CHA-44a, CHA-44b) *(new in v2.2)* | 4.5 | No memorisation floor measured on post-cutoff code (C1); the confound is stated (R-11) | Not run | Scheduled in v2.2 (DL-22); trigger rule, fires 3rd, in rung 4's former place |

**Fire order (v2.2, DL-22).** Rungs 1, 2, 4, 5 and 7 stay applied. Under the trigger rule, the other rungs fire in this order, which reverses the student's priority: 14, 3, 16, 8, 6, 15, 9, 10, 11, 12, then 13. Rung 16 takes rung 4's former place (proposed, DL-22). Rung numbers are IDs and are never renumbered, so the fire order, not the table order, decides what goes first. A rung whose item is already built saves nothing and is skipped.

**Trigger rule (proposed, DL-16).** At M1 and M2, and at any Saturday log that shows an overrun:

1. Compute the velocity factor *v* (actual ÷ estimated hours on closed issues).
2. Apply the fewest further rungs for which *v* × (remaining planned hours) ≤ remaining capacity.

As an example, at the M2 gate W3–W6 hold 120 h. Planned work there is 117 h (v2.2): 86 h of Must and protected work, 14 h of G3/G4, 6 h of G3/G4 metrics, 6.5 h of restored items and 4.5 h of the control set. The approximate thresholds are then:

| *v* at M2 | Action |
|---|---|
| ≤ 1.03 | Build everything planned, including the restored items and the control set |
| 1.03–1.13 | Fire rungs 14, 3, 16, 8 and 6, in that order, as few as needed |
| 1.13–1.20 | Also fire rung 15 (the G3/G4 metrics) |
| 1.20–1.40 | Also fire rungs 9–12, as few as needed; Must and protected work still fits |
| > 1.40 | Fire rung 13 now |

**If M2 itself is at risk.** M2 may slip by up to 1 working day (5 h, proposed) into W3. The 3 h W2 cushion absorbs the first part. The rest (up to 2 h) comes out of the W6 buffer (3 h since v2.2). Beyond 1 day, fire rung 13. Inside M2, no Must is cut. The only allowed simplifications are those 03 already lists with a known ceiling, such as the regex redaction fallback and heuristic identifier splitting.

**Pull-back order.** If the buffer or a good velocity frees time, spend it in this order. It is the ladder in reverse, except that CHA-55 comes first unless rung 16 has fired (DL-22). If 02's rule D7 or D17 fires at M0, CHA-55 is instead scheduled at the M0 re-plan, funded from the buffer (6.5 h down to 3.5 h, proposed), with a new decision-log entry.

1. **First, if T19 fails:** regrade everything (CHA-48b). This is protected, so it comes before any pull-back item.
2. **The first pull-back item (v2.2, DL-22), provided rung 16 has not fired: rung 4, CHA-55** (3 h), if buffer remains after W5: the W5 Saturday log shows at least 6 h of buffer left (proposed: CHA-55's 3 h plus the 3 h kept for W6). It runs in W6 from that buffer, after the protected work and CHA-44b. It is the only way SEC-02 gets built. If rung 16 has fired, restore it first (CHA-44a and CHA-44b, 4.5 h), then CHA-55, so the local rerun never displaces the control set; rung 16 is then skipped in step 3.
3. Any rung that has fired, in reverse fire order: rungs 12 back to 9 (CHA-41 recheck core; CHA-38 and CHA-40 packs with versions simplified; CHA-39 open questions; CHA-88 HEAD-change hook; CHA-89 packs in the editor; CHA-40 full versions), then 15, 6, 8, 16, 3 and 14.
4. Rung 7: CHA-36.
5. The unscheduled evaluation items, in v1's order: CHA-61, CHA-67, then 05's drop-first items CHA-65 and CHA-56.
6. Rungs 5 and 2: CHA-54, CHA-57, CHA-58.
7. CHA-60 refinement.

v2.1 restores rungs 3 and 4 (CHA-63, CHA-55) and CHA-64 ahead of CHA-44, CHA-61 and CHA-67, which v2.0's pull-back order ranked first. This follows the student's v2.1 priority (DL-21). v2.2 schedules CHA-44 (rung 16) and makes CHA-55 the first pull-back item, unless rung 16 has fired (DL-22).

---

## 11. Working practices

### 11.0 Day-1 environment checklist (CHA-04, CHA-71)

Do these in order on W0, Day 1. Each step has one check. Exact versions are pinned at M0 (03, C-21; 04). Copy the list into the README at M2 (CHA-33).

| # | Step | Check |
|---|---|---|
| 1 | Install **Node 24 LTS**. The CLI should match the extension host's Node 24 ([cgmanifest.json @1.151.1](https://github.com/microsoft/vscode/blob/1.151.1/cgmanifest.json)); `@vscode/test-electron` 4.0.0 also needs Node 24.5 or later on the machine that launches tests ([npm @vscode/test-electron](https://registry.npmjs.org/@vscode/test-electron)) | `node -v` prints v24.x |
| 2 | Install **VS Code 1.150 or later**; 1.151 is the current stable release ([VS Code Updates](https://code.visualstudio.com/updates)) | `code --version` prints 1.150 or later |
| 3 | Install **git** | `git --version` prints a version |
| 4 | Clone, into a folder whose path has **no spaces** and is **not cloud-synced** (DL-26), with `git clone -c core.autocrlf=false <url>`, matching the `core.autocrlf=false` setting of 06, section 3.1 | `git config core.autocrlf` prints `false` and `git status` is clean |
| 5 | Run **`npm ci`**, which installs the exact pins from the committed lockfile | `npm run lint`, `npm run typecheck` and `npm run test:unit` pass |
| 6 | Run `npm run build`, then press **F5** with the launch configuration from CHA-71 to start the **Extension Development Host**; open a folder there and trust it (CHA is disabled in Restricted Mode) | The CHA icon and its three views appear in the activity bar |
| 7 | Run the extension tests locally with `npm run test:ext` | The smoke test passes |
| 8 | For the CLI, set `GEMINI_API_KEY` and `CHA_SALT` in the shell session only. In the extension, use **CHA: Set Gemini API Key** (from M3). Never write the key to a file in the repository | `git status` lists no file containing the key |
| 9 | Add the API key as a repository secret read only by `eval-live.yml` (11.1) | `ci.yml` stays green without it |
| 10 | Install a **JDK and Maven**, needed once in W3 to build the [aserg-ufmg tool](https://github.com/aserg-ufmg/Truck-Factor) (CHA-35; versions per its README) | `java -version` and `mvn -v` print versions |
| 11 | **No Docker.** Nothing in the repository needs it | No Dockerfile or Compose file exists |
| 12 | Record in Appendix A the VS Code version used for question writing and for the peer study; the session machine uses the same version (R-27) | One version recorded |

After `npm run build`, `cha` in this plan means `node dist/cli.js` (04, section 8.2).

### 11.1 Repository setup

- One public GitHub repository with the planned layout: `package.json`, `src/core/`, `src/extension/`, `src/cli/`, `media/`, `grammars/`, `eval/`, `test/`, `docs/`, `esbuild.mjs`, `tsconfig.json`, `eslint.config.mjs`, `.vscodeignore`, `.github/workflows/ci.yml` and `.github/workflows/eval-live.yml`.
- Milestones M0–M5, matching section 4. Labels: `must`, `should`, `could`, `protected`, `at-risk`, `process`, `eval`, `parking-lot`.
- `.gitignore` covers `node_modules/`, `dist/`, `out/`, `*.vsix`, any `.env` file and any local notes folder.
- The API key lives only in SecretStorage (extension), the shell environment (CLI) and a repository secret read by `eval-live.yml`.
- Check the licence of any example code before copying it, and record the source in a comment.

### 11.2 Trunk-based development with small PRs

- `main` is always green and runnable.
- One short-lived branch per issue, named like `cha-25-validator`, merged within a day where possible.
- One PR per issue, at most about 300 changed lines (proposed); split larger work into more issues.
- Merge only when `ci.yml` is green and the self-review checklist is ticked; squash-merge with the issue ID in the title.
- No long-lived feature branches. Commands for Should features appear when they are ready, so no feature flags are needed.

### 11.3 Self-review checklist (copy into every PR description)

```markdown
- [ ] Linked issue CHA-xx; requirement IDs listed; acceptance criterion passes
- [ ] I can explain every line without notes, including AI-generated lines
- [ ] Library calls checked against the pinned version's docs or typings (not memory or AI output):
      @google/genai, web-tree-sitter, node:sqlite, secretlint, Ajv, @types/vscode 1.150.0
- [ ] Tests: written or reviewed by me; each new test fails when the logic is broken; replay only, no network
- [ ] Trust boundaries: CLI args, settings and webview messages validated; git via execFile with an
      argument array and `--` before paths; no shell
- [ ] Model calls only via src/core/llm.ts; no model-ID literals; untrusted text wrapped
- [ ] Webview: text inserted with textContent only; CSP unchanged; no innerHTML
- [ ] No vscode import under src/core/
- [ ] No secret, e-mail address or interview content in code, settings, logs, prompts or cassettes
- [ ] No unrequested abstraction (single-implementation interface, factory, plugin hook);
      dead code deleted; deliberate simplifications marked with ceiling and upgrade path
- [ ] Docs, command titles, CLI help, 06 mapping and Appendix A updated where affected
- [ ] AI assistance: none / <tool> used for <what>; how I checked it: <...>
- [ ] Hours logged
```

### 11.4 Commit conventions

```text
<type>(<module>): <imperative summary> (CHA-xx)

<why, in one or two lines>

Refs: FR-22, SEC-06
AI-assisted: <tool>, <what it drafted>     # only when applicable
```

Types: `feat`, `fix`, `test`, `docs`, `refactor`, `ci`, `eval`, `chore`. The module is the source file or area, for example `store`, `git`, `ingest`, `gitmine`, `analysis`, `retrieval`, `llm`, `redact`, `answer`, `validator`, `pack`, `extension`, `webview`, `cli`, `eval` or `ci`. Commit small and often. Never commit a key, unfiltered cassettes or interview material.

### 11.5 Weekly progress log template (append to Appendix B every Saturday)

```markdown
### Week N (dates) — status: on track / at risk / slipped
- Milestone: Mx exit criteria met? yes/no (which not)
- Done: CHA-.., CHA-..        Carried over: CHA-..
- Hours: planned .. / actual .. ; velocity factor (actual ÷ estimate, closed issues) ..
- Buffer left (h): .. ; ladder rungs fired: none / rung n (hours saved ..)
- Decisions this week: DL-.. (Appendix A)
- What I learned (technical): ..
- What went wrong and why (root cause, not symptom): ..
- AI assistance this week: tools, tasks, what I rejected or rewrote
- Rest days taken: .. ; energy (1-5): ..
- Next week's top 3: ..
```

### 11.6 Decision log

Project and scope decisions go in Appendix A; architecture decisions go in 04 as ADRs, and the log links to them. Each entry states the decision, the reason, what it affects, and what would reverse it. Log a decision when it changes scope, a milestone, a requirement's priority, a repository choice, a spike or technical-question outcome, or a ladder rung.

### 11.7 Responsible use and disclosure of AI assistance

AI coding assistants (for example Claude Code) may speed up this project, but the work must stay yours, and an interviewer will test whether you understand it.

| Allowed, with review | Not allowed |
|---|---|
| Drafting code and tests that you then review line by line | Inventing or "filling in" data, interview content, participant results, grades or citations |
| Explaining an API, checked against the pinned version's docs | Grading peer-study answers with an AI tool (grading is blind and human; the LLM judge is a separate, validated measurement, FR-38) |
| Drafting documents, including this document set, which was drafted with AI assistance | Pasting interview notes, personal data or any non-public code into an AI tool |
| Reviewing a diff for bugs | Letting a tool decide what to report or omit from the evaluation |

**Disclosure.** The README has an "AI assistance" section listing the tools used, what they were used for, and how outputs were checked; PRs and commits carry the `AI-assisted` line. Follow the university's academic-integrity rules and any rules the faculty guide gives (asked in CHA-01); where those are stricter than this section, they win.

### 11.8 Time tracking

- Log start and stop per issue in the progress log (a simple table is enough).
- **Velocity factor** = actual hours ÷ estimated hours over closed issues. Compute it each Saturday, and apply the section 10 trigger rule at M1 and M2.
- Measure, do not feel. In METR's 2025 study, experienced developers took 19% longer with early-2025 AI tools on repositories they knew well, yet believed afterwards that they had been faster ([METR](https://metr.org/blog/2025-07-10-early-2025-ai-experienced-os-dev-study/)). The page now says a February 2026 update supersedes it, and the study was not about unfamiliar code. The perception gap is still a reason to trust the log over impressions.

---

## 12. Deliverables checklist

- [ ] **Repository**: public; `npm ci` then build and test; CI green with no key, publishing the VSIX artifact on every push; `eval-live.yml` documented.
- [ ] **VSIX attached to a GitHub release** (CHA-90), installable with `code --install-extension` or *Install from VSIX* ([Publishing Extensions](https://code.visualstudio.com/api/working-with-extensions/publishing-extension)); release notes list the known ceilings and stated misses. Not published to the Marketplace.
- [ ] **Documents**: 01–07 consistent with what was built; Appendix A and B complete; 03 traceability and 06 mapping final; ADRs in 04.
- [ ] **Evaluation assets** in `eval/`: question sets (development, evaluation, peer-study and contamination-control sets; the control set is planned since v2.2, CHA-44a); `CHANGELOG.md`, `rubric.md`, `run_eval.ts`, `study_chat.ts` and the session script; filtered cassettes; results files; pack-review sheets (CHA-51); the `eval-v1-frozen`, `control-v1-frozen`, `study-protocol-frozen` and `study-v1` tags; the grading key kept separate from graded sheets.
- [ ] **Evaluation report**: every 05 target marked Met, Missed or Not run; every ladder cut stated, including SEC-02 as Not built (DL-22); the control-set result (C1) or the reason it did not run; failures, threats to validity and sample sizes; the IDE-comparison observations.
- [ ] **Sample handover pack** (CHA-38, CHA-40, CHA-89; funded in v2.1): one pack from the evaluation module, with its open questions, approved to `reviewed` in the editor. If a rung cut packs, the README states it.
- [ ] **Demo video** (about 4 minutes, proposed), **recorded in VS Code** from the script below.
- [ ] **One-page project summary for interviews**: problem with its best evidence and limits, design in one diagram, results with n, two failures, the pivot decision and its measured cost, and what you would do next. This is separate from the M0 discovery summary.
- [ ] **AI-assistance statement** in the README.
- [ ] **Clean-up**: raw interview notes, any recording and the P-code mapping deleted as 02 requires; test databases purged; API key rotated after the final live run.

**Demo video script (proposed timings).** Record in VS Code on PetClinic or the evaluation module. Use a clean profile, and never show the key, settings JSON or terminal history.

| Time | Scene | What to show |
|---|---|---|
| 0:00–0:20 | Problem | One evidence line with its limit, from 00_Industry_Problem_and_Solution.md |
| 0:20–0:50 | Index | **CHA: Index Repository**: the visibility quick pick, progress with Cancel, then the status bar showing `ready @<sha>` and `cloud` |
| 0:50–1:40 | Verified answer | The Ask view: claims with real cited lines and verdicts; a click opens the file with the lines selected; one unsupported claim removed; the existence-not-support notice |
| 1:40–2:10 | Refusal | An unanswerable question refused at the SHA, with candidate files labelled as unverified leads |
| 2:10–2:50 | Knowledge risk | The Knowledge Risk tree: knowledge islands, truck factor and warnings, with no per-person scores |
| 2:50–3:20 | Packs and freshness | A draft pack opened, edited and approved in the editor; then a commit that turns a citation stale, with the status bar showing `HEAD moved: n stale`. If a rung cut either, say so in one line |
| 3:20–3:50 | Results | Time to correct answer against both baselines, with n; citation validity; one failure |
| 3:50–4:10 | Engineering | CI green without a key and the VSIX artifact; Restricted Mode disabling CHA; one limit; what is next |

---

## 13. After the project

### 13.1 Presenting it in Capgemini interviews

Start from the engineering problem and its best evidence, with its limits (section 4 of [00_Industry_Problem_and_Solution.md](00_Industry_Problem_and_Solution.md)). Explain one design decision in depth, give measured results with n, and name what failed. Mention the services-industry context in at most one sentence, labelled as your inference, and do not discuss pricing, contracts or margins. Prepare four short stories from your own logs:

1. a bug traced to its root cause;
2. a scope decision made with the ladder;
3. an evaluation result that disappointed you, and what you changed;
4. the all-in-one extension decision, its measured cost in hours, and what it displaced.

Re-verify every external figure before quoting it.

### 13.2 Extensions to consider only if the evaluation justifies them

| Extension | Pursue only if the evaluation shows | Starting point |
|---|---|---|
| Cross-encoder reranking | Retrieval misses dominate the failure analysis | 03, section 8 (retrieval simplification) |
| Agentic grep-and-read baseline | Trace and impact questions fail where index retrieval cannot reach | Index-based search beat deep agentic search on read-only QA in one study ([arXiv 2608.01507](https://arxiv.org/abs/2608.01507)), so treat this as a baseline, not a default |
| Import-graph expansion (FR-19) | Trace questions fail because related files are not retrieved | 03, FR-19; needs CHA-36 |
| Local model as the default provider | Rule D7 fired, or InfoSec feedback requires it | CHA-55 (not built at baseline since v2.2) |
| CHA as a Language Model Tool or MCP server | Peers want CHA's verified retrieval inside an agent chat | 03, section 8 (Could, after W6); [Language Model Tools](https://code.visualstudio.com/api/extension-guides/ai/tools); [MCP in VS Code](https://code.visualstudio.com/api/extension-guides/ai/mcp#mcp-apps) |
| CodeLens or gutter decorations for freshness | Users miss stale citations outside the Ask view | Ladder rung 1 |
| ANN vector index | Corpora beyond about 100,000 chunks (proposed), or latency above NFR-01 | NFR-18's upgrade path; sqlite-vec is pre-v1 and native, so it would need per-platform VSIX packages ([sqlite-vec README](https://github.com/asg017/sqlite-vec)) |
| Practitioner replication | The peer study shows a consistent effect | Same protocol with engineers who have done KT; the GILT design ([Nam et al.](https://arxiv.org/html/2307.08177v3)) |
| CSV export of open questions | Discovery shows KT trackers would take it (DQ-10) | 03, section 10 |
| Multi-repository snapshots | Discovery shows most handovers span several repositories (H10) | One SQLite file per repository already |
| Semantic-drift detection | Recheck misses stale answers whose cited lines did not change | 03, section 8 ceiling |

Not on this list, whatever the evaluation shows, without a new problem statement: fine-tuning, a separate vector database, Slack/Jira/Confluence ingestion, authentication for shared deployment, and Marketplace publishing.

---

## Appendix A: Decision log

| ID | Date | Decision | Reason | Affects | Reverse if | v2 status |
|---|---|---|---|---|---|---|
| DL-01 | 21 Dec 2026 | Plan capacity at 4.5 h a day, six days a week, one rest day (assumption) | Midpoint of the 4–5 h assumption; rest protects against burnout (R-14) | Section 4.2, all dates | Velocity factor at M1 | Superseded by DL-15 |
| DL-02 | 21 Dec 2026 | FR-12 and FR-13 move from M1 to M2; still Must | W1 capacity | CHA-22, CHA-23 | — | Kept (03 v2 maps them to M2) |
| DL-03 | 21 Dec 2026 | FR-33 REST API moves to M4, then to W5 by default | Capacity; no evaluation impact | CHA-46 | — | Withdrawn (v2): FR-33 withdrawn |
| DL-04 | 21 Dec 2026 | SEC-02 local rerun moves to W5 by default | Capacity | CHA-55 | Rule D7 fires at M0 | Superseded by DL-16 (rung 4); restored to W6 by DL-21; unscheduled again by DL-22 |
| DL-05 | 21 Dec 2026 | TQ-01 read in W0; TQ-10 raised before W0; TQ-04 and TQ-05 resolved in W1; TQ-06 and TQ-07 with CHA-55 | Each question is answered just before the work that depends on it | CHA-01, CHA-10, CHA-18, CHA-55 | — | Partly superseded by DL-17; TQ-04 and TQ-05 are withdrawn in 03 v2; TQ-06 and TQ-07 stay open while CHA-55 is unscheduled (DL-22) |
| DL-06 | 21 Dec 2026 | The evaluation module is chosen on W3, Day 1, with 05's section 2.2 script, and questions are written before any CHA output for it is read | OFBiz may have imported history (inference in the notes); W2 holds only Must work | CHA-34, CHA-42a–c | W2 finishes early: run CHA-34's selection step at once | Kept |
| DL-07 | 21 Dec 2026 | Git CLI rather than a library: see the ADR in 04 | Architecture decision, owned by 04 | CHA-21 | ADR changes | Kept in substance: git CLI through `execFile` (03, C-06) |
| DL-08 | 21 Dec 2026 | Evaluation re-estimate; unprotected items moved to W5's optional days; W5 Mon–Thu reserved for M3 and M4 overflow | The M3 features plus 05's protected items exceeded W3–W4 | Sections 4–7, 10 | Velocity at M1 of 0.8 or lower | Superseded by DL-14 and DL-16 |
| DL-09 | 21 Dec 2026 | Week 0 is 4 days plus a Friday half-day for the gate; four interview slots, a fifth only replacing a cancelled one | The gate needs the half-day; 02's limit of two interviews a day | Section 7, CHA-02 | Fewer than four interviews booked | Kept; the half-day now holds CHA-09 and the gate, since CHA-10 moved to pre-W0 (DL-17) |
| DL-10 | 21 Dec 2026 | CHA-31 moves to W1 and books the helpers; the JSONL schema test joins CHA-32; the rubric is drafted in CHA-43 before `eval-v1-frozen`; study tooling is CHA-45a | Each item is placed just before the step that needs it | CHA-31, CHA-32, CHA-43, CHA-45a | — | Kept; helper windows updated (CHA-31) |
| DL-11 | 21 Dec 2026 | FR-02's index prefix and the module root are built in W1 (CHA-12, CHA-13) and used by CHA-34 | Otherwise CHA-34 would embed the whole evaluation repository | CHA-12, CHA-13, CHA-34 | — | Kept |
| DL-12 | 21 Dec 2026 | Ladder steps 1–3 are one 3 h cushion with a fixed precedence | Several passages promised the same hours | Sections 4.2, 7, 9, 10 | — | Superseded by DL-16 (trigger rule) |
| DL-13 | 22 Dec 2026 | **Pivot: CHA becomes an all-in-one VS Code extension in TypeScript, plus a headless Node CLI over the same core.** No Docker, Python, PostgreSQL/pgvector, FastAPI REST API or Next.js UI. The extension replaces the stretch UI and is the main interface after the M2 CLI cut. Chosen by the student over the recommended thin-client option | The student's choice for a single runtime and an in-editor experience. Cost at the section 6 estimates: about 39 h of new extension and spike issues (4.2) | Whole plan; CHA-05, CHA-46 and CHA-59 withdrawn; CHA-68 to CHA-91 added; ADRs in 04 | Spikes 1 and 2 both fail with no acceptable fallback: re-plan with the faculty guide at M0 | New |
| DL-14 | 22 Dec 2026 | Milestones M0–M5 over W0–W5, with M5 (end of W5) required and no optional buffer. v1's deferred items become unscheduled, with a pull-back order | Design spine v2 | Sections 4, 5, 7, 10 | — | New; timeline superseded by DL-21 (W0–W6) |
| DL-15 | 22 Dec 2026 | Plan capacity at 5 h a day (R-14's ceiling), six days a week, one rest day | Must and protected work (165 h) exceeds the 155 h available at 4.5 h a day | Sections 2.1, 4.2, 7 | 5 h days prove unsustainable (R-14 trigger): rung 13 | New; kept by DL-21 after 4.5 h was re-tested and did not fit |
| DL-16 | 22 Dec 2026 | Ladder rungs 1–8 applied at baseline (CodeLens and decorations, Could items, judge, local provider, Python chunks, Open Questions tree, dependency map, hotspots); rungs 9–13 fire by the section 10 trigger rule | Fit the baseline to capacity while protecting the M2 cut, the Ask view and the evaluation | Sections 4.3, 6, 10 | Velocity at M2 of 0.90 or lower: pull back in the section 10 order | New; rungs 3, 4, 6 and 8 restored by DL-21; rung 4 applied again by DL-22 |
| DL-17 | 22 Dec 2026 | CHA-10 (TQ-01) moves to pre-W0; TQ-08 moves from CHA-07 to CHA-44; TQ-16 joins CHA-07; TQ-15 joins CHA-04 | W0 capacity; each question is answered just before the work that needs it | CHA-04, CHA-07, CHA-10, CHA-44 | — | New; TQ-08 runs in CHA-44a in W6 since DL-22 |
| DL-18 | 22 Dec 2026 | The peer study runs in VS Code on one prepared machine with a pinned version. Condition (i) runs with CHA disabled; condition (ii) uses `eval/study_chat.ts` in the integrated terminal; `study-v1` is a tagged commit plus its CI-built VSIX | Removes setup variance between participants (R-27) and replaces v1's Docker image | CHA-45a, CHA-45b, CHA-47 | The pilot shows the machine setup cannot be reset reliably | New |
| DL-19 | 22 Dec 2026 | **To decide before W0 Day 1 (option 1 applies if no choice is recorded):** accept both deviations from the design spine, or add a W6 for both: (a) M3 completes about Wed 3 Feb, two working days after the spine's end of W3; (b) the M4 G3/G4 items (packs in the editor, recheck on HEAD change) are funded only from cushion and are likely to be partly cut. 05, section 11 and 06, section 6 defer to this plan for dates. The M0 gate revisits the choice only if a spike fallback adds hours | The load check (4.2) puts M3 at about Wed 3 Feb and leaves 7.5 h of slack against 14 h of minimal G3/G4 | M3 and M4 exit criteria; sections 4, 10 | The student and faculty guide choose option 2 in 4.2 | Resolved by DL-21: option 2 (W6) chosen |
| DL-20 | 22 Dec 2026 | A minimal **CHA: Index Repository** (CHA-92, 0.5 h, replay only until CHA-82) is split from CHA-83 into W3; CHA-83 keeps progress, Cancel and the stall test (2 h). Checks that 03 and 04 label W0 but W0 does not fund run in the first issue that needs them (section 7, Week 0). CHA-70 inlines its 9 test values; CHA-17 plants them | Only Index creates a database file (04, 3.13.1), so W3's Ask view, tree and status bar had no snapshot; W0 has no slack | CHA-17, CHA-70, CHA-74, CHA-77, CHA-79, CHA-83, CHA-92; 4.2 (W3 30 h, W4 29.5 h; v2.0 figures; in v2.1, 4.2 shows W4 at 29 h of Must and protected work plus 1 h of restored CHA-37) | — | New |
| DL-21 | 22 Dec 2026 | **Add Week 6 (W6), resolving DL-19 with option 2.** The timeline becomes W0–W6, and M5 moves to the end of W6 (example Sat 20 Feb 2027); milestone content is unchanged. Capacity stays at 5 h a day (DL-15). The added 30 h fund, in the student's priority order: the G3/G4 features (CHA-38 to CHA-41, CHA-88, CHA-89; 14 h) and their metrics T12, T13, T17 and T18 (CHA-62, CHA-66, CHA-51; 6 h); then rungs 6, 8, 4 and 3 (CHA-78, CHA-37, CHA-55, CHA-63) and CHA-64 (9.5 h); then the buffer. Rungs 1, 2, 5 and 7 stay applied. New rungs 14 and 15, and a fire order (section 10) | The student's choice on 22 December 2026. Under v2.0, G3/G4 had 7.5 h of slack against 14 h of need, so M4's packs and recheck would most likely have been partly cut. 4.5 h a day was tried first for R-14: it gives 182 h against the 185 h of Must, protected and fully funded G3/G4 work, with no room for a 1-day buffer, so it does not fit | Dates: M3 stays at about Wed 3 Feb, because W3 cannot hold M3's 41.5 h; M4 moves to Fri 12 Feb and M5 to Sat 20 Feb. Load: 194.5 h planned of 202.5 h, with an 8 h buffer (4.2). Restored items precede CHA-44, CHA-61 and CHA-67, reversing v2.0's pull-back ranking. CHA-31 books the second grader for W6 and two pack reviewers. Plan sections 1–7, 9, 10 and 12; DL-14, DL-15, DL-16 and DL-19; the dates in 03, 05 and 06, which defer to this plan | A velocity factor above about 1.04 at M2: fire rungs in the fire order. 5 h days prove unsustainable (R-14): move to 4.5 h days, paid for by the restored items | New (v2.1); CHA-55's restoration reversed by DL-22 |
| DL-22 | 22 Dec 2026 | **Swap CHA-55 for CHA-44.** Schedule the contamination-control set (CHA-44, 4.5 h), split as its row required into CHA-44a (cutoff, public repository, 15 questions, second-person verification, `control-v1-frozen`; 3.5 h, W6 Wed–Thu) and CHA-44b (index, `cha` and `no_retrieval`, blind grading, results; 1 h, W6 Fri). Unschedule the local provider and its rerun (CHA-55, 3 h). The extra 1.5 h come from the W6 Saturday buffer (4.5 h to 3 h), so the buffer falls from 8 h to 6.5 h (proposed). Rung 4 is applied again; new rung 16 (CHA-44) takes its place in the fire order; CHA-55 becomes the first pull-back item. The control repository uses 05's option B only | Approved by the student on 22 December 2026. The control set measures whether answers come from the model's memory of public code (R-11; StackRepoQA's post-cutoff drop in 01 and 05), which matters more for honest evaluation results than the local rerun. The 1.5 h come from W6 Saturday because W3–W5 have no slack and the W1–W2 hours are the M2 cushion | SEC-02 is Not built: `cha.provider: ollama` keeps its "not built" error, `llm.ts` keeps the provider switch point, G6's local-model mitigation is design-only, and TQ-06 and TQ-07 stay open. The cloud-block setting, secret redaction, SecretStorage and the free-tier rule still ship. Option A (an unpublished project) is unavailable without the local provider (SEC-01). CHA-31 books a control-set verifier for W6 Wed–Thu. Load: 196 h planned of 202.5 h; fit threshold about 1.03. Plan sections 2.1, 4, 5, 6, 7, 9, 10 and 12; R-01, R-05, R-11, R-12, R-14, R-18 and R-20; DL-04, DL-05, DL-16, DL-17 and DL-21 | No public repository qualifies under option B, or no verifier is available: C1 is reported as Not run and the unused hours return to the buffer. At least 6 h of buffer left at the W5 Saturday log: pull CHA-55 back first, unless rung 16 has fired (then restore rung 16 first) | New (v2.2) |
| DL-23 | 22 Dec 2026 | **Spike 1 (TQ-11, CHA-68) passed; no fallback.** `node:sqlite` with FTS5, `bm25()` ranking and the full 04 section 4.2 DDL ran in Vitest and in `dist/cli.js` (Node 22.23.1, SQLite 3.51.3, with an ExperimentalWarning) and inside the bundled extension host of VS Code 1.151.1 (Node 24.22.3, SQLite 3.54.1). The bundle keeps `require("node:sqlite")` external. Run ahead of W0 when the scaffold was built | TC-137 passed in all three runtimes | MiniSearch stays an unbuilt fallback; TC-137 stays a permanent smoke test in the `unit` and `extension` jobs and in the CLI step | A VS Code or Node update makes TC-137 fail in CI | New |
| DL-24 | 22 Dec 2026 | **Spike 2 (TQ-12, CHA-69) passed after one build fix.** With an `import` statement esbuild bundles web-tree-sitter's ESM build, whose `createRequire(import.meta.url)` throws inside a CJS bundle; `esbuild.mjs` now aliases `web-tree-sitter` to its `.cjs` build. Java (ABI 14) and Python (ABI 15) grammars load and the queries return the expected names with zero-based rows in Vitest, `dist/cli.js` and the extension host. Grammars vendored with `npm pack` (no install scripts), SHA-256 in `grammars/README.md` | TC-138 passed in all three runtimes | `esbuild.mjs` (04 section 8.2); line windows stay the unbuilt fallback | The alias stops resolving after a web-tree-sitter upgrade | New |
| DL-25 | 22 Dec 2026 | **Spike 3 (TQ-13, CHA-70) passed after three fixes.** (a) Since secretlint 14 the recommended preset is built into `@secretlint/core` (`presetRecommend` from `@secretlint/core/builtin`); the separate preset package is deprecated on npm and dropped. (b) Options shape: `lintSource({ source: { content, filePath, ext, contentType: 'text' }, options: { config: { rules: [{ id: '@secretlint/secretlint-rule-preset-recommend', rule: presetRecommend }] } } })`. secretlint does not derive `ext` from `filePath`, and the GCP rule checks only `.json` sources, so `redact.ts` passes `ext` itself. (c) Planted values must follow each rule's format: private-key bodies start with the ASN.1 magic `MI`, and classic GitHub tokens carry a valid CRC32 checksum. All 9 preset families are detected from the CJS bundle in Vitest, `dist/cli.js` and the extension host. tsconfig uses `Node16`/`Node16`, with ESM-only secretlint loaded through dynamic `import()` | TC-139 passed in all three runtimes | 03 C-21 and 04 section 8.7 (no preset package); 04 section 3.9.2 (options shape, `ext`); 04 section 8.3; CHA-17 plants values in the same formats | secretlint changes the builtin export | New |
| DL-26 | 22 Dec 2026 | **TQ-15 pins and W0 environment findings.** `@vscode/test-electron` 2.5.2 (needs Node 16 or later; 4.0.0 needs Node 24.5 or later); `@types/node` 24.19.5 and `@types/mocha` 10.0.10 pinned; TypeScript 6 no longer loads `@types/*` automatically, so `tsconfig.json` lists `"types": ["node", "mocha"]`; CI Node 24.24.0; `actions/checkout` v6.1.0 and `actions/setup-node` v6.5.0 pinned by commit SHA; `@google/genai` and Ajv are installed in W1 when first used. Environment: the extension tests cannot launch VS Code on Windows when the repository path contains a space (the user-data path is split; observed under a user folder whose name contains a space, and passing from the space-free 8.3 path), so clone the repository to a path without spaces and outside any cloud-synced folder; npm 12 blocks install scripts by default (esbuild's postinstall is not needed); Node's MODULE_TYPELESS_PACKAGE_JSON warning for the fixture builder was removed by renaming it `test/fixtures/build.mts` (DL-27) | Pins verified on the npm registry on 22 Dec 2026; the extension tests passed only from a space-free path | `package.json`, `tsconfig.json`, `.github/workflows/ci.yml`; Day-1 checklist step 4 (section 11.0) | A pinned package needs an upgrade: through a reviewed PR | New |
| DL-27 | 22 Dec 2026 | **Scaffold review changes (two-lens review, 20 findings, all applied).** (a) The extension imports core lazily inside commands, so activation loads only `node:path` (checked by loading the bundle; NFR-16). (b) ESLint also bans forbidden modules in dynamic `import()` through `no-restricted-syntax`, and `@google/genai` subpaths, with tests. (c) Packaging uses an allowlist (`files` in `package.json`) instead of 04 section 8.4's `.vscodeignore`, so local notes and logs cannot leak into the VSIX; `npm run package` always builds for production and passes `--no-rewrite-relative-links`, because no repository URL exists yet; `dist/THIRD_PARTY_NOTICES.txt` carries the licences of the 10 bundled packages. (d) `.vscode-test.mjs` purges CHA's test storage before each run (06 section 2.2); the spike writes `spike/probe.db`. (e) `pretest:ext` rebuilds, cleans `out/`, compiles and builds the fixtures; CI runs those steps without the dev build so the production bundle is tested, caches the pinned VS Code download and sets job timeouts. (f) `eval-live.yml` gives the API key only to the two steps that need it and runs `npm ci --ignore-scripts`. (g) TC-139 now requires each sample's own rule to fire; CRC32 comes from `node:zlib`; parser, tree and query are freed in `finally`; the schema version is written once | Independent review of the scaffold against 03, 04, 06 and 07 | 04 sections 8.1, 8.2 and 8.4 (packaging and scripts); 06 section 5.1 (extension job steps) | A future vsce release rejects `files` | New |
| DL-28 | 22 Dec 2026 | **Week 1 coding started before the M0 discovery gate**, at the student's request. M0's code and CI exits are met (DL-23 to DL-27), but the interviews, the discovery summary, CHA-07 and CHA-09 are still open | The Week 1 headless core (store, git, ingest, retrieval, mining) does not depend on interview outcomes; starting early uses the time before W0 | Sections 4.1 and 7; SC-4 | Rule D2 fires at the M0 summary: stop feature work and re-scope with the faculty guide before continuing past M1 | New |
| DL-29 | 22 Dec 2026 | **Week 1 built on branch `week-1` (CHA-11 to CHA-21, CHA-73), pending review and merge.** 398 unit tests pass (1 skipped until real cassettes exist) with lint, typecheck, build, the CLI spike and the 5 extension tests green. TQ-14 decided; embedding stage in `embed.ts`; the deviations from 04 are listed in 04's Week 1 notes. Not done, because it needs the student's API key: real cassettes and the PetClinic index (M1 exit), after CHA-07 confirms the model IDs and the TQ-16 prefix strings | Built by a staged agent workflow with independent review (21 findings, 18 applied with mutation-checked tests) | 04 (Week 1 notes); 06: TC-45 has no Week 1 issue and moves to M2 with the validator | A reviewed fix changes the TQ-14 options or the store schema | New |
| DL-30 | 23 Dec 2026 | **Week 2 coding started before the M1 gate**, at the student's request, as DL-28 did for M0. The M1 exit still needs the student's key: real cassettes and the PetClinic index. CHA-07 and CHA-09 are open. The build decisions D1–D23, as built (04 Week 2 notes): **D1** Ajv 8.20.0, exact, imported as `import { Ajv } from 'ajv'`. **D2** one content-fixture change (the CRLF, tab, injection and planted files), so P moved once, to `4bba8619b2f40de74861c61fbfba52a2f680071b`; the HEADs live in `test/fixtures/heads.mts`. **D3** `escapeMd` in `redact.ts`; `cleanText` keeps tab; `jsonLine()` escapes DEL and C1 in every JSON print; ask's text form folds model text onto one line so it cannot forge a citation line. **D4** SEC-03 option (a): CHA rules `aws-access-key-id` and `gcp-private-key-id`. **D5** `qa_log.question` stored as typed; every outbound copy redacted; M4 packs must redact it. **D6** new error codes `bad_question_file`, `unknown_eval_run`, `baseline_mismatch`, `confirmation_required`, `purge_incomplete`. **D7** truck factor is a status only at M2 (`inconclusive` under thin history, else `not computed`). **D8** the risk report lists every non-skipped file, is snake_case with structured warnings, merges no aliases (edit distance ≤ 1 warns), does not build `no_history`, and finds imported history from lineage births. **D9** `path_not_found` = not an indexed file. **D10** the context check uses the chunks sent. **D11** TC-34's `-3` gives `bad_range`. **D12** the quote cap (400) is in the validator, the claim-text cap (500) in `answer.ts`. **D13** `qa_log.validation` entries carry path, lines and verdict. **D14** a top chunk alone over the budget is refused `no_context`; `CHARS_PER_TOKEN = 4`. **D15** `unanswered_aspects` are logged, not shown. **D16** `cha ask --retrieve-only` writes a `qa_log` row. **D17** policy refusals stay a CLI pre-gate with no row. **D18** `cha ask --repo`, with the commit checked before any model call. **D19** `search()` returns the query's redaction counts. **D20** results file `{ run, metrics, timing, qa_ids, complete }`, with the hash and baseline over `metrics`; `evalRunRows`, `purgePlan` and `purge` in `store.ts`; `eval/run_eval.ts` bundled into `dist/cli.js`. **D21** purge order and `lstat` checks. **D22** the question-set schema test; gold spans of at most 40 lines; the development set, live run, cassettes and numbers are the student's. **D23** source scans over `.ts` in `src/` and `eval/` with recorded exemptions; the cassette scan in `unit` with the `AIza` pattern; NFR-09 under `unshare --net`; TC-93 as two replays plus the baseline; coverage gates added last; actions pinned by SHA, including `actions/upload-artifact` v7.0.2. CHA-29 uses synthetic vectors and scripted generation only. **Two defaults were chosen without the student and are for the student to confirm:** (1) the SEC-03 scope, option (a): CHA rules for the AWS access key ID and the JSON `private_key_id` (D4); (2) `verification: self_checked` for the `dev` and `fixture` question sets (D22) | Same as DL-28: the M2 core (analysis, validator, answer, evaluation, purge) can be built and tested on the generated fixtures without the key or PetClinic, so starting early uses the time before W0. The specs conflicted in places, and each decision picks one option so parallel stages could build against one contract | 04 (Week 2 notes and corrected sections); 06 (Week 2 amendments); 03 FR-21, C-21; 05 sections 3.5, 3.6, 4.2, 4.7; CHA-22 to CHA-30, CHA-32, CHA-33 | The student rejects a default: (1) drop the two rules and count only the secret parts as planted values (TC-77), which changes stored chunk text, so re-index; (2) book a verifier for the development set and use `agreed` or `revised`. CHA-07 finds other model IDs or prefix strings: fix them before recording any cassette | New |
| DL-31 | 23 Dec 2026 | **Week 2 built on branch `week-2` (CHA-22 to CHA-30, CHA-32's shippable parts, CHA-33), uncommitted, pending the student's review and commit.** Built: the analysis stage and `cha risk`; the citation validator; the answer pipeline and `cha ask` with validation and refusal; `cha eval` with `--from-log` and `--baseline`; `cha purge`; the CHA-29 security tests; the question schema, the fixture question set and the development-set README; the `eval` CI job, the `eval-live.yml` rewrite, source scans, coverage gates and a DRAFT README CLI quickstart. Verified: lint and typecheck clean; 843 unit tests pass and 7 skip (823 before the PR #88 review fixes; TC-87 until real cassettes are committed; 4 bundle-smoke and 2 determinism tests gated by environment variables, which CI sets); the bundle smoke passes 4 of 4 on the production bundle; the 5 extension tests pass; the production build is clean. Not done, because it needs the student's key or PetClinic: CHA-09's PetClinic pin and 30 development questions; CHA-32's live record run, cassettes, baseline and first numbers (TC-97); the PetClinic halves of TC-26 and TC-27; the M2 demo (06 section 8.1); real content-fixture cassettes for TC-80's real-response half and for TC-87 | Built by a staged agent workflow (foundation; analysis and validator in parallel; answer; evaluation and purge; security tests; CI and the question sets) with an independent five-way review: 25 findings, 19 confirmed by verifiers (5 medium, 14 low), all 19 fixed with tests written to fail first. After the review, the evaluation's question loader refuses NUL and unpaired surrogates, a git spy checks that no git process gets a shell option (with a positive control), and Vitest's hook timeout is 60 s | 04 (Week 2 notes); 06 (Week 2 amendments, M2 exit); README (CLI quickstart, DRAFT until the PetClinic run). Databases indexed with Week 1 code must be purged and re-indexed (`reindex_needed`) | A reviewed fix changes the `qa_log` format, the results file or the metrics hash: re-record the cassettes and the baseline | New |
| DL-32 | 24 Dec 2026 | **Week 3 coding started before the M2 gate**, at the student's request, as DL-28 and DL-30 did for M0 and M1. The M2 exit still needs the student's key and PetClinic: CHA-09's PetClinic pin and development questions, and CHA-32's live record run, cassettes, baseline and first numbers. CHA-07 is open. The build decisions E1–E14, as built (04 Week 3 notes): **E1** `indexSnapshot(req, policy, onProgress?, signal?)` moves from `cha.ts` into `ingest.ts`, `pickSnapshot` and `requireAnalysed` into `store.ts`, `policyFor` into `redact.ts`, and the provider-copies notice into `store.ts`; the CLI's behaviour and output are unchanged. **E2** the 13 FR-49 settings are contributed in W3, with defaults equal to `config.ts`; CHA-82 keeps Switch Provider, the egress notice, the block UI and the DD-16 verification. **E3** until CHA-82 the extension runs only with `CHA_LLM_MODE=replay`; its cassette folder defaults to `<globalStorageUri>/cassettes`. **E4** extension cassettes are synthetic and recorded per run through the CLI's `main()` by a compiled Node script (`test/extension/record.mts`); two test-cli configurations, `history` then `content`; the 4 built-ins that fetch from the extension host are disabled by ID instead of `--disable-extensions`. **E5** `xss/Markup.java` joins the content fixture's commit 2, so P moved once, to `c0f8a085610f53b00d18154e2f88ba2d868a6dc3`. **E6** the extension opens and closes the database per command, a ceiling against 04 section 3.2; no vector cache. **E7** the webview: CSP first in `head`; a closed Ajv schema for every message; text only; the latest result re-posted on `ready`; counter-based request ids; no `unanswered` field; a citation opens only after the stored-row, indexed-path and `realpath` containment checks, with a drift warning. **E8** a Test-mode accessor; CLI command names shown as command titles. **E9** the status bar reads the raw `cha.provider` and the newest snapshot row, never inside `activate()`; Recheck joins with CHA-41. **E10** `riskTree` in `analysis.ts`: Repository, Warnings, the modules and one excluded-bots node; no person node. **E11** the key and the per-installation salt in SecretStorage; the extension ignores `GEMINI_API_KEY` and `CHA_SALT`. **E12** CHA-35's greedy truck factor per repository and per module, with the people sorted by name. **E13** CHA-43's code: `askNoRetrieval`, `cha eval --condition no_retrieval`, the grading-sheet export and import, per-list hit@8 and `eval/rubric.md` as a DRAFT; `qa_log.retrieved` keeps the fused top 8 plus each list's top 8, not the full fused list, because the full list broke TC-80's precondition. **E14** CHA-34's `eval/repo_tools.ts select` for 05 section 2.2's measurable criteria, tested on the fixtures only. Built ahead of plan: the stage-level `onProgress` behind the status bar's `indexing n%` (CHA-83 keeps the notification and Cancel). **Defaults chosen without the student, for the student to confirm:** (1) the manifest's default model IDs `gemini-3.8-flash` and `gemini-embedding-2`, TQ-09's candidates (CHA-07); (2) the `no_retrieval` prompt names the question file's `repo_url` (Q1); (3) CHA's DL convention, which counts the creating commit, unlike the aserg-ufmg tool (Q3); (4) no people to consult under `thin_history` (Q4); (5) TC-110 (a) on `OwnerController.java` lines 4–6, because lines 12–14 cannot verify on the fixture (K6); (6) the drift warning built in M3, without the Recheck hint until CHA-41 (K7). **Open decisions for the student, before `eval-v1-frozen`:** (Q5) run 1's timing: once on the `study-v1` commit, or on W3 Saturday and again on `study-v1` (05 section 4.1); (Q2) the module root of the evaluation index, bound at its first index; (Q6) where graded sheets and keys are committed (`eval/grades/`, proposed), the two sheet markers and their scores, and the marker leak found in review (spec-core/core-4): `[no usable answer]` comes only from `no_retrieval`, so one such row reveals that run's code (05 section 5.10 gives the two options) | Same as DL-28 and DL-30: extension v1 and the evaluation code can be built and tested on the generated fixtures with synthetic cassettes, without the key, PetClinic or an evaluation repository, so starting early uses the time before W0. The four specs conflicted in places; each decision picks one option, so parallel stages could build against one contract. The specs put CHA-92's prerequisites (core moves, licence fallback, settings block, host, test harness) at about 2–3 h against its 0.5 h estimate (assumed): count the overrun at the W3 log | 04 (Week 3 notes and corrected sections); 06 (Week 3 amendments); 03 FR-36, FR-42; 05 sections 3.6, 4.1, 4.2, 4.4 and 5.10; CHA-35's reading rule (section 6); CHA-92, CHA-74 to CHA-77, CHA-79, CHA-80, CHA-35, CHA-43, CHA-34; CHA-82 to CHA-84 build on E2, E3 and E6 | The student rejects a default: (1) CHA-07 finds other model IDs: change the manifest defaults before recording any cassette (the recorder follows them); (2) drop `repo_url` from the prompt before `eval-v1-frozen`; (3) align DL with the tool: TC-19's table and every DOA value change, and every snapshot is re-indexed; (4) list the greedy people next to `inconclusive`; (5) or (6) change TC-110 (a), or move the drift warning to M4. The student wants E13 literally: store the full fused list and make TC-80's precondition read `retrieved.slice(0, 8)` | New |
| DL-33 | 24 Dec 2026 | **Week 3 built on branch `week-3` (CHA-92, CHA-74 to CHA-77, CHA-79, CHA-80, CHA-35, CHA-43's code, CHA-34's selection script), uncommitted, pending the student's review and commit.** Built: the FR-50 core moves (`indexSnapshot` in `ingest.ts`; `pickSnapshot` and `requireAnalysed` in `store.ts`; `policyFor` in `redact.ts`); the FR-49 settings block; the extension host (`host.ts`, `state.ts`); **CHA: Index Repository**; the Ask view's webview shell and the Ask view; opening a citation; the Knowledge Risk tree; the status bar; the API key commands and the salt in SecretStorage; the truck factor; `askNoRetrieval` and the `no_retrieval` condition; the grading-sheet export with coded conditions and a separate key, and the grade import; per-list hit@8; `eval/rubric.md` (DRAFT); `eval/repo_tools.ts select`; the extension test harness (synthetic cassettes recorded per run, two test-cli configurations, a fetch guard in the host). Verified: lint and typecheck clean; 1019 unit tests pass and 7 skip (843 and 7 at the end of Week 2; the skips as in DL-31); extension tests `history` 31 and `content` 35 passing; production build clean. Not done, because it needs the student, data or W4: CHA-34's module choice (Q2), clone, index and stage timings (TC-15); CHA-42a and CHA-42b's evaluation questions, their verifier and `eval-v1-frozen`; CHA-43's live run 1 (Q5), grading and the second grader; CHA-35's comparison with the aserg-ufmg tool, which needs a JDK and Maven (TC-23; its two helper modes are not built); TC-126's manual keyboard-only and high-contrast pass; TC-109 (c) and the hidden-view test, with CHA-82 in W4; the W4 Musts CHA-81 to CHA-87; the first Ubuntu CI run, which must show SecretStorage working under `xvfb` with `--password-store=basic` and no other built-in fetching | Built by a staged agent workflow (foundation; extension Index and Ask in parallel with the core truck factor and evaluation code; extension UI; review; fixes; documentation) with an independent five-way review (extension spec, core spec, security, robustness, tests and CI): 26 findings, 25 confirmed by verifiers (3 medium, 22 low; four pairs describe one defect each), 24 fixed with tests written to fail first where a test can show the defect. The medium fixes: the drift check reads the editor's unsaved text; a second Index, or an Ask with other embedding settings, can no longer reconfigure `llm.ts` under a running index; tests now show the status bar and the tree refreshing on their own. Spec-core/core-4, the marker leak, is left for the student's Q6 decision before `eval-v1-frozen` | 04 (Week 3 notes); 06 (Week 3 amendments, M3 exit); 03 FR-36, FR-42; 05 sections 3.6, 4.1, 4.2, 4.4 and 5.10; README (status, developing). Results files written before Week 3 are rebuilt with `--from-log`, because their per-list hit@8 undercounts | A reviewed fix changes the `qa_log` format, the results file or the metrics hash: re-record the cassettes and the baseline. The first Ubuntu run fails the extension job: add the fetching built-in's ID to `.vscode-test.mjs`, or fix SecretStorage on the runner | New |
| DL-34 | — | *(next entry)* | | | | |

## Appendix B: Weekly progress log

*Entries are appended here each Saturday, using the template in 11.5. The first entry is due on Friday 8 January 2027 at the M0 gate.*
