# Evaluation plan

**Project:** Codebase Handover Assistant (CHA) · **Document:** 05 of the set in `docs/` · **Version:** 2.2, 22 December 2026 (v2.1: 22 December 2026; v2.0: 22 December 2026; v1.0: 21 December 2026) · **Status:** baseline for the extension design. The targets (section 9) and the analysis plan (section 6) are frozen by tagged commits (6.1): `eval-v1-frozen` before the first evaluation-set run, and `study-protocol-frozen` after the pilot and before the first peer-study session.

> **Purpose.** This is an educational student project, written for learning and for software-engineering interview preparation. It is not a product, and nothing here is a business or market analysis.

## Version 2.2 — 22 December 2026

**Decision (07 DL-22).** The student approved a swap in 07's v2.1 plan ([07_Project_Plan_and_Roadmap.md](07_Project_Plan_and_Roadmap.md), Version 2.2). The contamination-control set for C1 (07 CHA-44, 4.5 h, split into CHA-44a and CHA-44b) is scheduled in W6, and the local provider via Ollama with its rerun (07 CHA-55, 3 h) is unscheduled. Reason: the control set measures whether answers come from the model's memory of public code (StackRepoQA's post-cutoff drop, 2.3 and section 7), which matters more for honest results than the local rerun. Milestones, dates, RQ1–RQ7, the metric definitions and targets T1–T19 are unchanged.

| Area | What changed |
|---|---|
| Control repository (2.1, 2.3) | Option B only: public code created after the generation model's documented training cutoff (TQ-08), or after its release date if no cutoff is documented (the release-date fallback, proposed), plus the 3-month margin. Option A, an unpublished project, is withdrawn: it needed the local provider or a paid tier, and SEC-01 blocks private code on the unpaid tier |
| Control set scheduled (2.3, 3.7, 3.8, 5.10, 6.1, section 11) | 07 CHA-44a, W6 Wed–Thu 17–18 Feb: the cutoff and the repository (timeboxed at 0.5 h), 15 questions (at least 3 unanswerable) written with CHA disabled, blind answers from a control-set verifier booked by 07 CHA-31, and `control-v1-frozen` on Thu 18 Feb. 07 CHA-44b, Fri 19 Feb, only after the tag: index, run `cha` and `no_retrieval`, grade blind, and put C1 in the report. Nothing indexes or runs CHA on the control repository before the freeze |
| C1 reading rules (9.1, 9.2, section 10) | C1 still has no target and never changes the overall outcome. 9.2 now fixes in advance how *M* and *B_r* are read. The report template adds the control repository, its SHA and the cutoff source, or the reason C1 did not run |
| Local provider (1, 4.1, 4.6, 6.7, 9.1, section 10) | SEC-02 is not built at baseline (07 rung 4, applied again): `cha.provider: ollama` keeps its "not built" settings error. The `cha_local` rerun is reported as Not run, and SEC-02 as Not built, unless 07 pulls CHA-55 back as its first pull-back item |
| Threats (section 7) | Memorisation is now measured on post-cutoff code (C1), not only mitigated. A new row covers the control comparison's own limits |
| Cut and pull-back order (section 11) | The control-set and local-provider rows swap status. 07's fire order becomes 14, 3, 16, 8, 6, 15, 9–12, 13 (rung 16 is the control set, in rung 4's former place). CHA-55 is 07's first pull-back item. Everything fits only up to a velocity factor of about 1.03 (was 1.04), and 07's W6 buffer is 3 h (was 4.5 h) |

## Version 2.1 — 22 December 2026

**Decision (07 DL-21).** The student added a sixth build week, W6 ([07_Project_Plan_and_Roadmap.md](07_Project_Plan_and_Roadmap.md), Version 2.1), which resolves 07's DL-19. The timeline is now W0–W6 with the example start Monday 4 January 2027, and M5 falls at the end of W6 (Sat 20 February 2027). Milestone content is unchanged. In this plan, what is measured, how, and the targets T1–T19 are unchanged. What changes is when each evaluation task runs, and which tasks are scheduled instead of being reported as Not run. All dates are 07's example dates and move with its start date.

| Area | What changed |
|---|---|
| Unchanged | RQ1–RQ7, C1 and C2 with their hypotheses; metric definitions 1–17; targets T1–T19 and the decision rules (section 9); the question schema, writing and leakage rules; the peer-study design; grading, censoring and exclusion rules; the ethics texts; the protected items (section 11) |
| Schedule (section 11) | Rewritten to 07 v2.1: M3 about Wed 3 Feb (W4); the pilot on W4 Fri 5 Feb; sessions S1–S2 on W4 Sat 6 Feb and S3–S6 on W5 Mon–Tue 8–9 Feb; M4 on Fri 12 Feb; grading, analysis, final metrics and the IDE comparison on W6 Mon–Tue; the report on W6 Thu–Fri; M5 on Sat 20 Feb. v2.0's single W5 row is split into W5 and W6 |
| Now scheduled (restored or funded by 07 DL-21) | Live runs 2–3 (CHA-64, W5 Fri–Sat; 4.1); judge validation, T6 (CHA-63, W6; 4.3), so `judge-v1-frozen` is now planned (6.1); the local-provider rerun for SEC-02 (CHA-55, W6; 4.6); synthetic-edit freshness, T12 (CHA-62, W6; 4.5); replayed-history freshness, T13 (CHA-66, W6, although it is a Could; 4.5); pack review, T17 and T18 (CHA-51, W6; 4.8). Each keeps a fallback: if 07's fire order cuts it, it is reported as Not run with its rung *(Superseded by v2.2, 07 DL-22: CHA-55 is cut at baseline again and CHA-44 is scheduled as CHA-44a and CHA-44b.)* |
| Still not scheduled | The control set for C1 (CHA-44); the manual DOA check, T10 (CHA-61); participants 7–10 (CHA-67); ablations and evaluation-only conditions (CHA-65); the benchmark subsets (CHA-56); CardDemo and the expansion experiment (CHA-58, CHA-57; rung 2). Each is reported as Not run unless pulled back *(Superseded by v2.2, 07 DL-22: CHA-55 is cut at baseline again and CHA-44 is scheduled as CHA-44a and CHA-44b.)* |
| Cut and pull-back order (section 11) | v2.0's cut order is replaced by a status table that follows 07 v2.1: scheduled items are cut in 07's fire order, and unscheduled items return only in 07's pull-back order. The judge, the local rerun, the repeat runs and the G3/G4 metrics now come before CHA-44, CHA-61 and CHA-67, which reverses v2.0's ranking (07 DL-21). CHA-66 leaves the drop-first list *(Superseded by v2.2, 07 DL-22: CHA-55 is cut at baseline again and CHA-44 is scheduled as CHA-44a and CHA-44b.)* |
| Other schedule mentions | 2.2, 2.4, 2.5, 3.7, 3.8, 4.1, 4.3, 4.4, 4.5, 4.6, 4.8, 4.9, 5.2, 5.5, 5.6, 5.9, 5.10, 6.1, 6.7 and 8.1 now give 07's weeks and dates. 4.8 also states that pack dependency rows are not reviewed while CHA-36 stays cut (07, rung 7) |

## Version 2.0 — 22 December 2026

**Decision.** CHA is now an all-in-one VS Code extension written in TypeScript, plus a headless Node CLI (`cha`) over the same core modules for the M2 cut, evaluation and CI ([03_Software_Requirements_Specification.md](03_Software_Requirements_Specification.md), Version 2.0). Version 1.0 of this plan assumed a Python CLI, a FastAPI REST API and PostgreSQL with pgvector in Docker. This version moves the evaluation tooling to TypeScript and the peer study into VS Code. What is measured, how, and the targets are unchanged unless a row below says otherwise.

| Area | What changed |
|---|---|
| Unchanged in substance | RQ1–RQ7 and C1 with their hypotheses; metric definitions 1–16 and their formulas; targets T1–T19 and the decision rules (section 9); the question schema (`schema_version` 1), writing rules and leakage rules; the counterbalanced GILT-style design with 6 sequences; grading, censoring and exclusion rules; the ethics texts, apart from the description of the setups |
| Tooling (sections 3–4) | `eval/run_eval.ts` behind `cha eval`, over `src/core`. Cassettes are recorded at the `llm.ts` boundary, with `CHA_LLM_MODE` set to `live`, `record` or `replay`. Vitest replaces pytest. Question files are checked with Ajv. Statistics are plain TypeScript, and figures become tables (no plotting dependency) |
| Judge (4.3) | DeepEval and RAGAS are removed. A rubric judge, `eval/judge.ts`, runs through `llm.ts` and is used only if Cohen's kappa against human labels passes (T6). DeepEval now has a TypeScript package ([npm deepeval](https://registry.npmjs.org/deepeval)); it is not adopted. promptfoo or autoevals may be run as optional external cross-checks only, never as dependencies. New freeze tag `judge-v1-frozen` (6.1) |
| Peer study (section 5) | Runs entirely in VS Code: (i) built-in search, with CHA disabled; (ii) an LLM without retrieval through `eval/study_chat.ts` in the integrated terminal; (iii) the CHA extension. New participant setup: a fixed VS Code version, a VSIX install, study settings, the same machine where possible, and an environment reset between sessions. The condition codes IG, LN and CHA are kept, so formulas and targets do not change |
| New | C2: a 30–60 minute qualitative hands-on comparison with freely available IDE assistants on 5–10 questions, recording observed behaviour only (4.9). Metric 17, the vector-scan footprint (NFR-18). Threats to validity for the UI novelty effect, VS Code familiarity, the terminal chat and carry-over through the environment. A VS Code familiarity band in the background questionnaire |
| Schedule (section 11) | The v2 timeline: automated baselines at M3, the pilot and first sessions at M4, the remaining sessions and the report at M5. There is no optional buffer week; the cut order follows 07's scope-cut ladder and pull-back order (07, section 10). *Superseded by v2.1 (W0–W6).* |
| Removed | The REST API; the Docker `api` container and v1's open issue about getting results files out of it (closed: results are local files); pytest-recording; matplotlib; running SWE-QA's Python judge script |
| Requirement references | Updated to 03 v2, including FR-41 to FR-43 and FR-47 (extension), FR-50 (CLI parity) and NFR-18 (vector ceiling). FR-33 and FR-40 are withdrawn in 03 and are no longer referenced |

---

**What this plan decides.** How CHA will be judged, on which data, with which formulas, and what counts as success, partial success or failure. It is the authoritative source for the evaluation targets that [03_Software_Requirements_Specification.md](03_Software_Requirements_Specification.md) defers to (FR-14, FR-19, FR-27, FR-31, FR-34 to FR-38, NFR-01 to NFR-03, NFR-12 to NFR-14, NFR-18). Functional, extension and security acceptance tests are in [06_Test_Plan.md](06_Test_Plan.md). The week plan is in [07_Project_Plan_and_Roadmap.md](07_Project_Plan_and_Roadmap.md); section 11 lists only the evaluation tasks.

**Design in brief.** The primary measure is time to a *correct* answer, plus accuracy, in a counterbalanced within-subjects peer study adapted from GILT ([Nam et al., ICSE 2024](https://arxiv.org/html/2307.08177v3), full text). GILT's in-IDE LLM helped participants complete more sub-tasks, but it did not measurably improve understanding or completion time. That is why this plan counts only correct answers. The study runs entirely in VS Code and compares VS Code's built-in search, an LLM without retrieval, and the CHA extension. The secondary measures are automated or human-labelled:

- citation validity and citation support;
- correct and false refusal;
- fact recall;
- a rubric faithfulness judge, used only when it agrees with human labels;
- truck-factor agreement with a reference tool;
- freshness-recheck precision and recall;
- cost, latency, indexing time and the vector-scan footprint.

A short qualitative comparison with freely available IDE assistants (C2) adds context and records observed behaviour only.

Every number this plan chooses is labelled *proposed* or *assumed*. Evidence labels follow 01 and 03 (section 1.5): *full text*, *abstract*, *snippet*, *vendor claim*, *secondary*, *via WebFetch summary*, *tarball inspection*, *local test* and *not documented* (the pages read do not mention it, which does not mean it is absent).

```mermaid
flowchart LR
    Q["eval/questions/*.jsonl<br/>versioned, two-person verified"] --> R["cha eval (eval/run_eval.ts)<br/>cha, no_retrieval, fts_only,<br/>vector_only, ablations"]
    C[("eval/cassettes<br/>llm.ts boundary")] -.->|"replay in CI"| R
    R --> L[("qa_log in the<br/>repository's SQLite file")]
    L --> M["Automated metrics<br/>validity, refusal, hit rate,<br/>latency, tokens, cost"]
    L --> G["Blind grading sheets (FR-37)"]
    P["Peer study in VS Code<br/>IG, LN, CHA x sets A-C"] --> S["Session files<br/>times, answers, confidence"]
    S --> G
    G --> H["Human grades<br/>accuracy, citation support"]
    H --> K["eval/judge.ts vs human kappa (FR-38)"]
    A["cha risk vs aserg-ufmg tool"] --> T["Truck-factor agreement"]
    F["Synthetic edits and replayed history<br/>cha recheck"] --> FR["Freshness precision and recall"]
    M --> REP["Final evaluation report (section 10)"]
    H --> REP
    K --> REP
    T --> REP
    FR --> REP
    I["IDE-assistant comparison (C2)<br/>observed behaviour only"] --> REP
```

---

## 1. Evaluation questions and hypotheses

Hypotheses are expectations written down before any data exists. They are not results. Section 9 attaches a proposed threshold to each one.

In this plan, **IG** is condition (i): VS Code's built-in search with CHA disabled, plus `grep` and read-only `git` in the integrated terminal, which every condition has (5.2). **LN** is condition (ii), the LLM without retrieval, and **CHA** is condition (iii), the extension.

| RQ | Question | Hypotheses (expectations) | Main measures | Gaps (01) | Requirements (03) |
|---|---|---|---|---|---|
| **RQ1 Speed and accuracy (primary)** | Do newcomers reach correct answers about an unfamiliar module faster with the CHA extension than with VS Code's built-in search (IG), without losing accuracy? How does CHA compare with an LLM that has no retrieval? | **H1a:** median time to a correct answer is lower with CHA than with IG.<br>**H1b:** accuracy is not worse.<br>**H1c:** confident-wrong answers are not more frequent.<br>CHA vs the LLM without retrieval is a secondary comparison. | Peer study: time to correct answer, 0/1/2 accuracy, confidence. Automated: graded accuracy of `cha` vs `no_retrieval` | G1, G2, G5 | FR-17, FR-18, FR-20 to FR-25, FR-34, FR-36, FR-37, FR-41 to FR-43 |
| **RQ2 Citation validity and support** | How often do the model's raw citations pass the validator, and how often does a validated citation actually support its claim? | **H2a:** most raw citations pass.<br>**H2b:** most validated citations support their claim. The gap between validity and support is measurable and reported. | Raw citation validity with failure reasons; human-labelled citation support; rubric judge with kappa | G1, G5 | FR-20 to FR-24, FR-26, FR-37, FR-38; NFR-12, NFR-14 |
| **RQ3 Refusal** | Does CHA refuse unanswerable questions without refusing answerable ones? | **H3:** correct refusal is high and false refusal low. The no-retrieval baseline and the refusal-off ablation answer unanswerable questions more often. | Correct-refusal rate, false-refusal rate, graded refusal correctness | G1, G8 | FR-25, FR-28 (refusals become open questions), FR-36; NFR-13 |
| **RQ4 Knowledge-risk correctness** | Are ownership, knowledge-island and truck-factor results correct, and do they help a newcomer decide whom to ask? | **H4a:** repository-level truck factor matches the reference tool, or every difference has a named cause.<br>**H4b:** file-level DOA author sets match a manual computation.<br>**H4c:** "whom to ask" accuracy is higher with CHA than with IG (which includes `git` in the terminal). | Truck-factor agreement, author-set overlap, manual DOA check, warning counts, ownership-question accuracy in the peer study | G2 | FR-10 to FR-17, FR-43; NFR-04; SEC-12 |
| **RQ5 Freshness recheck** | Does recheck flag the stored claims whose cited code changed, and only those? | **H5a:** on synthetic edits, flags are exactly right (the check is deterministic).<br>**H5b:** on replayed real history, most stale flags are genuine. Recall against human judgement is limited by semantic drift, a known ceiling. | Precision, recall, reason accuracy | G4 | FR-01, FR-26, FR-31, FR-47 |
| **RQ6 Cost and latency** | How long does an answer take, what does it cost, how long does indexing take, and what does the vector scan cost in memory and time? | **H6:** with the cloud provider, latency and indexing time stay within the proposed NFR targets. Local-provider results, which exist only if 07 CHA-55 is pulled back, are slower and are reported without a target. | p50/p95 latency per stage; tokens and cost per question; indexing time per stage; vector-scan memory and query time | G9, G6 | NFR-01 to NFR-03, NFR-10, NFR-18; SEC-02 |
| **RQ7 Handover-pack usefulness** | Are pack summaries correct, and are the open questions specific enough to be worth the outgoing expert's time? | **H7:** most summary claims are rated correct, and most open questions are rated specific and worth asking. | Pack review rubric (4.8); open-question counts per module (descriptive, G8) | G3, G8 | FR-09, FR-27 to FR-30, FR-44, FR-46; SEC-11 |
| **C1 Memorisation control** | How much of the measured accuracy comes from the model having memorised the repository? | **C1:** the no-retrieval baseline scores lower on the contamination-control repository than on the evaluation repository, and CHA's advantage over it is larger there. | Accuracy and fact recall of `cha` and `no_retrieval` on both repositories | G5 | FR-36 |
| **C2 IDE-assistant context** | What evidence and refusal behaviour do freely available IDE assistants show on the same questions? | None. Descriptive only: observed behaviour on 5–10 questions, with no claim beyond it (4.9) | Per answer: form of evidence shown, whether cited locations exist at the SHA, refusal behaviour on unanswerable questions | G1, G2 | None (context for 01's G1 wording) |

**Not evaluated here.**

- Security and privacy requirements SEC-01 and SEC-03 to SEC-18 are verified by tests in 06. SEC-02 is not built at baseline (07 DL-22), so its local-provider rerun is reported under RQ6 (4.6) as Not run unless 07 CHA-55 is pulled back.
- Extension-quality requirements NFR-15 to NFR-17, NFR-19 and NFR-20 are verified by tests and inspection in 06. NFR-18's synthetic benchmark is a test in 06; its measurement on the evaluation module is reported here (metric 17).
- G7 (legacy languages) is exploratory only: FR-39, section 2.5.
- G8 (tacit knowledge) is reported only as descriptive open-question counts.

---

## 2. Datasets and repositories

### 2.1 Repositories

GitHub figures are approximate default-branch counts from the GitHub API, as recorded in the research notes on 21 December 2026. Language sizes are bytes reported by GitHub, not lines of code. Each repository is linked in the table.

| Role | Repository | Licence | History and size | Why | Caveats |
|---|---|---|---|---|---|
| Development and tuning | [Spring PetClinic](https://github.com/spring-projects/spring-petclinic) | Apache-2.0 | ~1,056 commits, ~162 contributors; Java ~142 KB | Small and clean; fast iteration | Very likely memorised by LLMs (an inference in the notes). Its numbers are never headline results |
| Evaluation (one module) | [OpenMRS core](https://github.com/openmrs/openmrs-core) **or** [Apache OFBiz](https://github.com/apache/ofbiz-framework) | OpenMRS: MPL-2.0 (GitHub shows NOASSERTION; the LICENSE file begins with MPL 2.0). OFBiz: Apache-2.0 | OpenMRS: ~13,380 commits, ~517 contributors, Java ~10.9 MB. OFBiz: ~30,945 commits, ~137 contributors, Java ~10.5 MB | Deep multi-author history for DOA and truck factor; less famous than PetClinic | Both are large, so only one module is used. OFBiz's GitHub repository was created in 2017, so its history may include an imported log (an inference in the notes). OpenMRS's Healthcare Disclaimer addendum to MPL-2.0 was not read; read it before use |
| Contamination control | Public code only (option B, 2.3), chosen together with TQ-08 in W6 under 07 CHA-44a, scheduled since v2.2 (03, section 2.3; 07 DL-17, DL-22). Its questions are written after the evaluation set (section 11) | Must permit analysis | Enough code for 15–20 questions (proposed) | Bounds the memorisation confound | The chosen model's documented training cutoff is not yet known (TQ-08 in 03); if none is documented, the release-date fallback applies (2.3) |
| Benchmark subset | [SWE-QA](https://github.com/peng-weihan/SWE-QA-Bench) | Repository Apache-2.0; paper CC BY 4.0 ([arXiv](https://arxiv.org/abs/2509.14635)) | 15 pinned Python repositories | Comparability with published work | Section 2.4 |
| Benchmark subset | [DeepCodeBench](https://huggingface.co/datasets/Qodo/deep_code_bench) | apache-2.0 (Hugging Face card) | 1,144 PR-derived questions over 8 repositories ([Qodo](https://www.qodo.ai/blog/deepcodebench-real-world-codebase-understanding-by-qa-benchmarking/)) | Gold answers come with atomic facts | Vendor-built; section 2.4 |
| COBOL stretch | [AWS CardDemo](https://github.com/aws-samples/aws-mainframe-modernization-carddemo) | Apache-2.0 | ~32 commits, ~7 contributors; 44 `.cbl` files among ~329 | Legacy COBOL Q&A and dependency mapping | Truck factor is meaningless on this history; exploratory only |

### 2.2 Choosing the evaluation module

The module is chosen once, on W3, Day 1 (Mon 25 January 2027, example date; 07 CHA-34), at the start of M3. A short throwaway script reads `git log` statistics for candidate directories in both repositories; it reuses `src/core/gitmine.ts` rather than new parsing code (proposed). Evaluation and peer questions are written only after this choice (3.7, rule 3), so W3 carries the evaluation-set questions alongside extension v1, and the peer sets follow in W4 (section 11). All thresholds are proposed.

| Criterion | Rule | Why |
|---|---|---|
| Bounded | One directory subtree with 50–300 Java source files | Big enough for three peer sets plus 40–60 evaluation questions; small enough to index within NFR-02 |
| History depth | At least 200 commits touching the module, and at least 5 non-bot authors | FR-16's thin-history warning must not fire, or RQ4 has nothing to check |
| Native history | FR-16's imported-history check does not fire for the module | An imported log distorts DOA |
| Recent activity | Commits in the 6 months before the pinned SHA | Needed for recent-commit questions and for freshness replay (RQ5) |
| Readable without running | Domain logic mostly in Java, not generated code or templates | Questions must be answerable by reading code |
| Three sub-areas | At least three packages of broadly similar size | One peer-study set per sub-area (5.3) |

**Tie-break:** prefer the candidate that passes the imported-history check by the widest margin. If they are still tied, prefer the smaller module, because it is cheaper to index.

**Indexing scope (proposed).**

- Git mining and risk analysis run on the **whole repository**. DOA and truck factor cover every non-skipped source file at the SHA, whatever the index scope, so the repository-level truck factor can be compared with the reference tool (FR-14, T9). These steps make no model calls.
- Chunking and embedding are **restricted to the module**, which keeps indexing time bounded. This uses the index prefix defined in 04 (DD-12): `cha index --index-prefix <dir>` in the CLI and the `cha.indexPrefix` setting in the extension (03 FR-02). It limits chunking and embedding only, never git mining. 06 TC-106 tests it.
- FR-02's configurable vendored/generated path list must **not** be used for this. Files that match it are skipped as `vendored`, and skipped files leave DOA scope (04), so the truck factor would shrink to the module and T9 would be invalid.
- Consequently, gold evidence for evaluation questions must lie inside the module.

### 2.3 Contamination-control repository

| Option | What | Constraint | Recommendation |
|---|---|---|---|
| **B (the only option since v2.2)** | Public code whose files were all created after the chosen generation model's documented training cutoff, plus a margin (3 months, proposed). **Release-date fallback (proposed):** if no cutoff is documented, the model's public release date stands in for it, with the same margin | Needs the cutoff date (TQ-08) or the release date. Any public repository with a permissive licence qualifies | **Use B.** It keeps C-15 (public repositories only) intact and allows the same cloud model as the main evaluation |
| A (not available) | An unpublished project used with its owner's written permission | This is non-public code. C-15 forbids non-public code in the prototype, and SEC-01 blocks it on the unpaid Gemini tier. Using it would need an amendment to C-15, visibility `private`, and either the local Ollama provider (SEC-02) or the paid tier with the owner's consent. Even the paid tier logs prompts for 55 days ([Gemini usage policies](https://aistudio.google.com/docs/usage-policies)) | Withdrawn in v2.2 (07 DL-22): the local provider is not built (07 CHA-55 is unscheduled) and the plan uses no paid tier. If no public repository qualifies under B, C1 is reported as Not run |

This section is the definition of the release-date fallback. 04 (model selection rules), 06 (TQ-08) and 07 (CHA-44a) cite it here.

**Why it matters.** StackRepoQA's scores dropped for questions posted after the models' training cutoff: Claude 6.59 to 5.44 (p=0.0009) and GPT-4o 6.97 to 5.97 (p=0.0024). Retrieval augmentation raised the post-cutoff scores only from 5.44 to 5.68 ([StackRepoQA](https://arxiv.org/html/2603.26567v1), full text via an automated reader).

**How it is used (scheduled since v2.2: 07 CHA-44a in W6 Wed–Thu 17–18 Feb, CHA-44b on Fri 19 Feb).**

1. **Cutoff and repository (CHA-44a).** Confirm the documented training cutoff (TQ-08), or apply the release-date fallback, and choose a repository under option B. This step is timeboxed at 0.5 h (proposed in 07). If no repository qualifies, C1 is reported as Not run with the reason.
2. **Questions (CHA-44a).** 15 questions (the floor of 15–20, proposed; 3.8), at least 3 of them unanswerable, written with the rules in section 3, in VS Code with CHA disabled.
3. **Verification and freeze (CHA-44a).** The control-set verifier booked by 07 CHA-31 (the evaluation-set verifier if available, proposed) answers them blind (3.4). Differences are resolved, and `control-v1-frozen` is tagged on Thu 18 Feb (6.1). The set is never frozen unverified.
4. **Runs and grading (CHA-44b), only after the tag.** Index the repository at a pinned SHA with visibility `public`, run conditions `cha` and `no_retrieval` once, live, and grade blind from coded sheets with the frozen rubric (5.10). C1 goes in the report next to the evaluation-set results, read with the rules in 9.2.

- **No CHA output before the freeze.** Nothing indexes or runs CHA on the control repository before `control-v1-frozen` (3.7, rule 3).
- **Late or missing verifier.** If the verifier's answers arrive late, step 4 moves to Sat 20 Feb and is paid from 07's buffer. With no verified set by Saturday, C1 is reported as Not run (07 R-20).
- Some questions may still be answerable from general framework knowledge. The no-retrieval score on this repository measures that floor.

### 2.4 Benchmark subsets (secondary and optional; unscheduled in 07 as CHA-56, run only if pulled back, and last among the unscheduled evaluation items in section 11 (only the rung-2 items CHA-57 and CHA-58 come after it))

**SWE-QA**

- **Size differs by source.**
  - The arXiv abstract says 576 QA pairs from 11 repositories ([arXiv](https://arxiv.org/abs/2509.14635)).
  - The ACL Anthology abstract says 720 pairs built from 77,100 issues of 12 repositories ([ACL Anthology](https://aclanthology.org/2026.findings-acl.402/)).
  - The repository pins 15 repositories ([SWE-QA-Bench](https://github.com/peng-weihan/SWE-QA-Bench)).
  - A snippet of the v2 HTML gives 48 pairs per repository ([arXiv HTML v2](https://arxiv.org/html/2509.14635v2), snippet).
  - The report must state the benchmark commit, the release and the repositories used.
- **Plan.** Use 1–2 of the pinned repositories, choosing the smallest so indexing stays within NFR-02. Take up to 30 questions per repository (proposed).
- **Python support.** FR-04 (Python symbol chunks) is a Should at M5, cut at baseline (07, rung 5). Without it, Python files go through line windows (FR-05). The report says which path was used.
- **Scoring.** SWE-QA scores answers with an LLM judge on five dimensions ([arXiv 2608.01507](https://arxiv.org/pdf/2608.01507), snippet). CHA instead scores fact recall (4.2), using facts extracted by hand from the reference answers, plus citation validity. CHA's numbers are therefore **not comparable** with published SWE-QA scores. The benchmark's own judge is a Python script, and v2 has no Python toolchain, so it is not run.
- **Caveats.**
  - The repositories are popular, so memorisation is likely.
  - Unanswerable questions are not documented in the notes, so refusal metrics do not apply.

**DeepCodeBench**

- **What it is.** 1,144 QA pairs generated from pull requests in 8 repositories; only Hugging Face Transformers is named. Scoring is "fact recall": facts are extracted from the reference answer, and an LLM checks whether each one is present. Qodo's reported results are self-evaluated ([Qodo blog](https://www.qodo.ai/blog/deepcodebench-real-world-codebase-understanding-by-qa-benchmarking/), vendor claim). The dataset fields include question, answer, facts and metadata ([Hugging Face](https://huggingface.co/datasets/Qodo/deep_code_bench), field list from a snippet).
- **Plan.** Take about 30 questions (proposed) from one repository, and use the dataset's facts directly for fact recall.
- **Condition.** Do this only if each item's metadata records the commit it refers to. The notes do not document this. If no commit is recorded, drop the subset, because CHA's citations need a pinned SHA.
- **Use the method, not the leaderboard.** It is vendor-built.

### 2.5 COBOL stretch (cut at baseline as 07 CHA-58, rung 2; only if pulled back)

- CardDemo at a pinned SHA, chunked into line windows (FR-05, FR-39). A COBOL grammar `.wasm` is tried only within this stretch (FR-39).
- 10–15 exploratory questions (proposed) on Q&A and on `COPY`/`CALL` dependencies.
- Report citation validity and graded accuracy in a separate section.
- No truck factor: `cha risk` must show it as inconclusive. No claim of COBOL coverage (G7 stays open).

### 2.6 Licence and data-handling notes

- All candidate repositories are permissive or weak-copyleft (Apache-2.0, MPL-2.0). The notes judge this fine for academic analysis. MPL-2.0 is file-level copyleft and matters only if modified OpenMRS files are redistributed (an inference in the notes).
- CHA does not redistribute target code. Reports quote only short excerpts, each with `path:line` and the SHA.
- For the benchmark subsets, commit only question IDs plus a download script. Alternatively, commit the subset itself with its licence notice and attribution, after checking the licence of the data files themselves.
- Only public code goes to the cloud provider (C-15, SEC-01). The IDE-assistant comparison (4.9) also uses only the public evaluation repository.

---

## 3. Question-set construction guide

### 3.1 Question types

The templates use placeholders. They are not real questions about any repository.

| Type | Definition | Template | Answer path | Gold evidence |
|---|---|---|---|---|
| locate | Where is something done? | "Where is `<entity>` validated before it is saved?" | `cha ask` (the Ask view in the study) | 1–2 spans that do it |
| trace | Follow a flow across files | "What happens, step by step, between `<entry point>` and `<data write>`?" | `cha ask` | 2–4 spans along the path |
| explain | Why or how code behaves | "Why does `<operation>` return `<value>` when `<condition>` holds?" | `cha ask` | Spans for the behaviour and for the condition |
| impact-of-change | What a change would affect | "If `<field>` became optional, which classes would need to change?" | `cha ask` | One span per affected place; the list is the gold facts |
| ownership/risk | Whom to ask; where knowledge is concentrated | "Whom would you ask first about `<file>`?" or "Which files in `<package>` have a single author?" | `cha risk` (in the study: the Knowledge Risk tree, or any allowed tool) | Computed by hand from `git log` with Avelino's DOA rule (4.4), never from CHA's output |
| unanswerable | Plausible for the domain, but not present in the code at the SHA | "Where is `<feature the module does not have>` configured?" | `cha ask` | None; a log of the search terms tried |

**Ownership wording.** Questions must route to people, never rank them (SEC-12). Ask "whom would you ask", never "who contributed most".

**Ownership questions in automated runs.** They use the `risk` answer path. They are scored under RQ4 by comparing `cha risk --json` with the hand-computed gold, and they are excluded from the `cha eval` Q&A metrics, because `cha ask` never receives git metadata (SEC-13). The Knowledge Risk tree renders the same core result (FR-43, FR-50), so it needs no separate scoring.

### 3.2 Writing rules

1. **One question, one information need.** At most 2 sentences and 2,000 characters (SEC-06).
2. **Code only.** The question must be answerable from code or configuration at the pinned SHA, without running the application or reading external documentation. Questions answerable only from the README are excluded.
3. **No trivial locates.** A question must not be answerable from a file name alone.
4. **Limit identifier copying.** At most half of the locate and trace questions may contain an exact identifier from the code (proposed). The rest use domain words, so the set does not favour full-text search.
5. **Neutral wording.** No hints about the expected file and no phrasing tuned to CHA. The author writes from the code in VS Code with CHA disabled, before reading any CHA output for that module (3.7).
6. **Fair unanswerable questions.** They must be plausible in the domain, not trick questions. The author records the search terms used (at least 5 synonyms, proposed), and the verifier repeats the search.
7. **Impact-of-change:** ask about effects visible in code (call sites, overrides, mappings), not about runtime behaviour.
8. **Difficulty estimate.** The author rates each question 1–3 (proposed). The rating is used only to match peer-study sets.
9. **No confidential content.** Only public repositories are used, and no personal data appears in questions.

### 3.3 Gold answers and evidence spans

- **`gold_answer`:** 1–4 sentences.
- **`gold_facts`:** 1–5 atomic facts, each a single checkable statement. **`key_facts`** lists the indexes of the facts needed for a score of 2.
- **`evidence`:** spans `{path, start_line, end_line}` at the SHA, each as tight as possible (at most 40 lines, proposed). **`alt_evidence`** holds equally valid places, such as an overload.
- **Span check.** Every span must pass FR-21's path and range check at the SHA. The check reuses `src/core/validator.ts` instead of new code. It needs a clone at the SHA, so it runs locally before each freeze, and in CI only for sets whose repository CI already clones (06).
- **Unanswerable questions:** `gold_answer` is "Not in the code at `<sha>`", `evidence` is empty and `search_terms` is filled.
- **Ownership questions:** `gold_answer` lists the DOA authors' display names for the file or package, computed by hand (4.4). `notes` records the git command used.

### 3.4 Two-person verification

```mermaid
flowchart LR
    W["Author writes question, gold answer,<br/>facts and spans (VS Code, CHA disabled)"] --> B["Verifier answers blind with VS Code search,<br/>grep and git; records solve time"]
    B --> C{"Same answer<br/>and evidence?"}
    C -->|yes| V["verification: agreed"]
    C -->|no| D["Discuss against the code"]
    D --> E{"Fixable?"}
    E -->|yes| F["Fix gold or wording;<br/>verifier re-checks"]
    F --> V2["verification: revised"]
    E -->|no| X["Drop and log in CHANGELOG"]
```

- **Who verifies.** A peer who will not take part in the peer study. They may also act as the second grader (5.10), but never as a participant.
- **No help from tools under test.** The verifier uses VS Code's search, grep and git only: no CHA, no LLM, no IDE assistant.
- **Solve times.** The verifier's solve times are used to match the difficulty of the peer-study sets (5.3). Measuring them in the IG setup makes them comparable with the study's baseline.
- **Agreement.** The share of questions agreed on the first pass is reported, with no target.

### 3.5 File format and schema

**Files:** `eval/questions/<set>_v<N>.jsonl`, where `<set>` is the `set` value (so `dev_v1`, `eval_v1`, `peer_a_v1` and so on), with one UTF-8 JSON object per line. Since Week 2, 06's fixture questions are in this folder too, as `eval/questions/fixture_v1.jsonl` (set `fixture`, `repo_url` `fixture:content`, `sha` = the content fixture's HEAD), under this schema test; they still change only with the fixture script (06 section 3.3). FR-34's required fields (`id`, `question`, `answerable`, `type`, plus optional reference paths, lines and facts) are a subset of this schema.

| Field | Type | Required | Rule |
|---|---|---|---|
| `schema_version` | int | yes | `1` |
| `id` | string | yes | Unique across all files, e.g. `eval-017` |
| `set` | enum | yes | `fixture`, `dev`, `eval`, `peer_a`, `peer_b`, `peer_c`, `control`, `sweqa`, `dcb` or `carddemo` |
| `repo_url` | string | yes | `https://` URL of the target repository; for set `fixture` only, `fixture:content` (the repository built by the fixture script in `test/fixtures/`, 06) |
| `sha` | string | yes | 40 hexadecimal characters |
| `module` | string | for `eval`, `peer_*` and `control` | Directory prefix |
| `type` | enum | yes | `locate`, `trace`, `explain`, `impact`, `ownership` or `unanswerable` |
| `question` | string | yes | 1–2,000 characters |
| `answerable` | bool | yes | `false` only for type `unanswerable` |
| `answer_path` | enum | yes | `ask` or `risk` |
| `gold_answer` | string | yes | See 3.3 |
| `gold_facts`, `key_facts` | string list, int list | answerable `ask` questions | 1–5 facts; key facts are a non-empty subset |
| `evidence`, `alt_evidence` | list of `{path, start_line, end_line}` | `evidence` for answerable `ask` questions | Must pass FR-21 at `sha` |
| `search_terms` | string list | type `unanswerable` | At least 5 entries (proposed) |
| `difficulty` | int 1–3 | for `eval` and `peer_*` | Author's estimate |
| `source` | enum | yes | `hand`, `recent_commit`, `swe_qa` or `deepcodebench` |
| `from_commit` | string or null | if source is `recent_commit` | The commit the question was written from |
| `author`, `verified_by` | string | yes | Role codes such as `Q1` and `V1`, never names |
| `verification` | enum | yes | `agreed` or `revised`; since Week 2 also `self_checked`, for the `dev` and `fixture` sets only, which have no booked verifier (07 DL-30, a default the student is to confirm) |
| `notes` | string | no | Free text |

Example line (placeholders, not a real question):

```json
{"schema_version":1,"id":"eval-017","set":"eval","repo_url":"https://github.com/<owner>/<repo>","sha":"<40-hex>","module":"<module/path>","type":"trace","question":"What happens between <entry point> and <data write>?","answerable":true,"answer_path":"ask","gold_answer":"<1-4 sentences>","gold_facts":["<fact 1>","<fact 2>"],"key_facts":[0,1],"evidence":[{"path":"<path/To.java>","start_line":120,"end_line":148}],"alt_evidence":[],"search_terms":[],"difficulty":2,"source":"hand","from_commit":null,"author":"Q1","verified_by":"V1","verification":"agreed","notes":""}
```

**Validation.** A Vitest test (`test/unit/questions.test.mts`, built in Week 2) checks every question file against a JSON Schema with Ajv, which CHA already uses to re-validate model output (FR-20), so no new dependency is added. It covers required fields, unique IDs, enum values and SHA format; span validity is checked as in 3.3. As built, the schema is `eval/questions/question.schema.json`. The schema itself requires a question of type `unanswerable` to have `answerable` false, an empty `evidence` and at least 5 `search_terms`. The test adds the rules a schema cannot state: the file name and set prefix; ids unique across all files and question texts unique in a file; `key_facts` indexes; span order and the 40-line gold-span limit; one `repo_url` and SHA per file (except `sweqa` and `dcb`); the fixture SHA equal to the fixture HEAD; and the `dev_v1` mix (exactly 3.8's 8/6/7/4/0/5 at 30 lines, all on the `ask` path; a draft under 30 lines passes once it holds at least 3 unanswerable questions; more than 30 fail). `cha eval` checks each gold span against the indexed snapshot again before any model call.

### 3.6 Versioning

- A question file is immutable once frozen. Any change creates a new version file and an entry in `eval/questions/CHANGELOG.md` saying what changed, why, and which results it invalidates.
- Every results file records the SHA-256 of the question file used, the CHA commit, the Node version, the configured model IDs, the provider and the condition.
- **Results file as built (Week 2, 04 Week 2 notes).** One JSON file, `{ run, metrics, timing, qa_ids, complete }`, written to `--out` or to `eval/results/<eval_run>.json` and never overwritten. `eval_run` is `<file stem>.<condition>.r<n>.<UTC yyyymmddThhmmssZ>.<6 random hex digits>`, and a run whose id already has `qa_log` rows is refused. `run` holds `eval_run`, `from_log`, `mode`, `questions_file` and `cassette_dir` (both relative to the working folder, so a committed file names no home folder), `cha_commit` (`GITHUB_SHA`, else the git HEAD of the checkout holding the CLI, else `unknown`), `node`, `started_at`, `finished_at` and `metrics_sha256`. `metrics.config` holds the set (the file stem), `questions_sha256`, condition, repetition, `snapshot_sha`, provider, both model IDs, `embedding_dimension` and `temperature` 0, all read from the logged rows and the snapshot, never from the current environment. `metrics_sha256` is the SHA-256 of the canonical JSON (keys sorted at every level) of `metrics` alone; a baseline file is that `metrics` object. `timing` (per-question `latency_ms` and p50/p95 per stage), `qa_ids` and `run` vary from run to run and are outside the hash.
- **Results file changes (Week 3, 07 DL-32).** Each question's `hit_at_8` is `{ fused, fts, vector }` (null for `no_retrieval`), `aggregates.retrieval_hit_at_8` holds `{ hits, of }` for each list, and `aggregates.validator_only_refusals` is new (4.2). The metrics hash therefore changes: rebuild any earlier results file or baseline with `--from-log` before comparing. Rows written before this change stored only the fused top 8, so their `fts` and `vector` values undercount; for the development set, replay CHA-32's cassettes into a fresh database (no key) and read the new file.
- Freezing means a git tag (e.g. `eval-v1-frozen`, proposed), created before the first run on that set. Peer sets are frozen with `study-protocol-frozen`, after the pilot (6.1). The tag names carry the question-set version, not this document's version.

### 3.7 Leakage control

1. **Only the development set is used for tuning.** Prompts, list sizes, chunk sizes, the token budget and thresholds are tuned on the PetClinic development set only.
2. **Freeze before running.** The evaluation, control and peer sets are frozen before CHA's first run on them. After that, no prompt or configuration change is allowed because of their results. Bug fixes are logged as deviations and trigger a full rerun of every condition.
3. **Write before CHA runs.** Questions are written from the code, in VS Code with CHA disabled, before the author has read any CHA output for that module: answers, packs, the Knowledge Risk tree or `cha risk` output. Indexing the module headless (07 CHA-34) shows no answers and is allowed; the extension's views are not opened on it. Extension v1 work in W3 and truck-factor work (07 CHA-35) use PetClinic and the fixtures, or keep their module output unread until the evaluation set is frozen. Because the peer sets are written later (W4 Mon–Wed, 1–3 Feb; 07 CHA-42c), run 1's answers and module-level risk output stay unread until the peer sets are written. For the control set, nothing indexes or runs CHA on the control repository before `control-v1-frozen` (07 CHA-44a, CHA-44b), so no CHA output on it exists while its questions are written. Any exposure is logged as a deviation.
4. **Keep the sets out of the index.** Question files live in the CHA repository, never in the indexed target.
5. **Keep peer sets private.** Only the author and the verifier see them before the study, and they are never run through CHA or any IDE assistant beforehand. Participants are asked at debrief not to discuss them. Because the repository is public, they stay in the git-ignored `eval/study/private/` until after the last session (Week 4, Q-S3 b, proposed; 6.1).
6. **Limit identifier copying** (rule 3.2.4), so retrieval is not handed exact search strings.
7. **Benchmark questions are public.** The model may have seen SWE-QA and DeepCodeBench items, so they are never used for tuning, and their results carry a memorisation caveat.
8. **Recent-commit questions.** They count as post-cutoff only if the commit date is after the model's documented cutoff (TQ-08). Otherwise they are labelled "recent" only.
9. **IDE-assistant comparison (C2).** It uses only frozen evaluation-set questions, after evaluation run 1. It never uses peer-set or control-set questions.

### 3.8 Sizes and type mix (all proposed)

| Set | File | Size | locate | trace | explain | impact | ownership | unanswerable | Use |
|---|---|---|---|---|---|---|---|---|---|
| Development | `dev_v1` | 30 | 8 | 6 | 7 | 4 | 0 | 5 | Tuning; first numbers at M2 |
| Evaluation | `eval_v1` | 40 (range 40–60; 07 budgets 40) | 8 | 8 | 6 | 5 | 3 | 10 | Automated metrics; at least 5 questions from recent commits |
| Peer A, B, C | `peer_a_v1`, `peer_b_v1`, `peer_c_v1` | 6 each (8 if the pilot allows) | 1 (+1) | 1 (+1) | 1 | 1 | 1 | 1 | Peer study |
| Control | `control_v1` | 15 (range 15–20; 07 budgets 15) | 4 | 3 | 3 | 2 | 0 | at least 3 | Memorisation (C1); written, verified and frozen W6 Wed–Thu, run and graded W6 Fri (07 CHA-44a, CHA-44b) |
| SWE-QA subset | `sweqa_v1` | up to 30 per repository | as in the benchmark | | | | 0 | 0 | Fact recall |
| DeepCodeBench subset | `dcb_v1` | ~30 | as in the benchmark | | | | 0 | 0 | Fact recall |
| CardDemo (only if pulled back) | `carddemo_v1` | 10–15 | mixed | | | | 0 | at least 2 | Exploratory |

- The development set has no ownership questions, so all 30 rows go through `cha ask` and each links to a `qa_log` row, as FR-34's acceptance and 06 TC-97 expect. PetClinic ownership is checked through the truck-factor comparison (4.4).
- The evaluation set's Q&A metrics therefore cover 37 questions: 27 answerable and 10 unanswerable. The 3 ownership questions go to RQ4.
- With 10 unanswerable questions, each refusal moves the correct-refusal rate by 10 percentage points. The report always gives counts next to rates.
- With the mix above, the control set's 15 questions are 12 answerable and 3 unanswerable. Each unanswerable control question moves the correct-refusal rate by about 33 percentage points, so C1 rests on graded accuracy (metric 11), and control-set refusals are reported as counts only.

---

## 4. Automated evaluation and the IDE-assistant comparison

### 4.1 Runs, baselines and ablations

| Condition tag | What changes | Sets | Human-graded | Purpose |
|---|---|---|---|---|
| `cha` | Default: hybrid retrieval, validator, refusal | dev, eval, control, benchmark subsets | eval and control: every answer; plus the support sample | Main system |
| `no_retrieval` | Only the question is sent (FR-36); as built, the prompt also names the commit and the question file's `repo_url` (Q1, Week 3, a default the student is to confirm before `eval-v1-frozen`). Its **raw** claims are graded, because a plain LLM has no validator | eval, control, benchmark subsets | eval and control | Baseline; memorisation |
| `fts_only` | Full-text (FTS5 `bm25()`) ranking only | dev (retrieve-only), eval | no | Retrieval baseline |
| `vector_only` | Brute-force cosine ranking only | dev (retrieve-only), eval | no | Retrieval baseline |
| `validator_off` | FR-21 to FR-23 are not applied; every schema-valid claim is kept | eval | support labels on 20 answers (proposed) | Ablation: what the validator removes |
| `refusal_off` | The prompt does not offer "not found", and when no claim survives, the removed claims' text is returned without citations | eval | all unanswerable questions plus 10 answerable ones (proposed) | Ablation: the cost and benefit of refusing |
| `expansion` (Could) | FR-19 one-hop import expansion | eval | yes | FR-19 keep-or-drop rule |
| `cha_local` | Reporting label for condition `cha` with provider `ollama` (SEC-02) | eval | automated metrics only | Local feasibility; reported separately. Not run unless 07 CHA-55 is pulled back (07 DL-22) |

- **Evaluation-only conditions.** They are selected only through `cha eval --condition <tag>` (03 FR-36; 04 DD-13 records the design), with `--run <n>` for repetitions, and are stored per result row. `cha ask` and the extension's commands, settings and views never expose them, so unvalidated output cannot reach a user (SEC-05); 06 TC-107 checks this. On the evaluation set, `fts_only`, `vector_only`, `validator_off` and `refusal_off` are 07 CHA-65, which is unscheduled; they are reported as Not run unless pulled back (section 11).
- **Why headless numbers describe the extension.** The Ask view and `cha ask` call the same core function, and the Knowledge Risk tree and `cha risk` render the same core result (03 FR-50); 06 tests this parity on the fixtures. Automated runs are therefore headless. The extension itself is evaluated directly only in the peer study (section 5).
- **Repetitions.** Model output varies from run to run. `cha` and `no_retrieval` on the evaluation set are run 3 times live (proposed): run 1 in W3 (07 CHA-43), and runs 2–3 in W5 on Fri 12 and Sat 13 Feb, or when the free-tier quota allows (07 CHA-64, restored in v2.1). Runs 2–3 use the same CHA commit as the reported run 1 (proposed; see the last bullet), so later merges such as the G3/G4 items do not enter the comparison. Each rate is reported as run 1 plus the min–max over the 3 runs. If 07's rung 14 fires (first in its fire order), the report gives run 1 only and states that run-to-run variation was not measured. Human grading uses run 1.
- **Record and replay.** Cassettes are recorded at the `llm.ts` boundary and keyed by a hash of provider, model, canonical request and schema. `CHA_LLM_MODE=record` writes them; in `replay`, a missing cassette fails and no network call is made (FR-35).
  - The fixture set and the PetClinic development set are recorded locally with a real key; this run also gives the M2 numbers (07 CHA-32). CI replays them on every push with no key (06).
  - Other live runs (`cha eval` with `CHA_LLM_MODE=live`, or the manually dispatched `eval-live.yml`) produce results files and `qa_log` rows only, never committed cassettes. Local live runs keep their database, so their numbers are recomputed from `qa_log` (4.7); `eval-live.yml` keeps no database, so its numbers are never reported (NFR-10).
  - The contamination-control set is never recorded or committed.
  - Results files are written under `eval/results/` on the local disk; `eval-live.yml` uploads its results file alone as a workflow artifact; the database is deleted with the runner. With no container, v1's open issue about exporting results files is closed.
- **Temperature.** Fixed in `llm.ts` at 0 where the provider supports it (proposed), and recorded in each results file. It is a constant, not a setting. Ollama's docs recommend temperature 0 for structured outputs ([Ollama structured outputs](https://docs.ollama.com/capabilities/structured-outputs), via WebFetch summary).
- **Same core for automated and study numbers.** If `src/core` changes between evaluation run 1 and the `study-v1` commit (6.1), the change is logged and run 1 is repeated on the study commit (proposed), so both sets of numbers describe the same core.
- **Run 1 timing (open, Q5 in 07 DL-32).** W4 Monday–Wednesday lands core changes (07 CHA-82 to CHA-84), so a run 1 on W3 Saturday would have to be repeated on `study-v1` under the previous rule. The student decides before `eval-v1-frozen`: tag the freeze on W3 Saturday as planned and make run 1 once on the `study-v1` commit (its answers stay unread until the peer sets are written anyway), or run it on W3 Saturday and repeat it on `study-v1` (about 74 generation calls plus the query embeddings, assumed). Either way, run 1 is local, from a clean, committed checkout, with the database kept (4.7).
- **Added in Week 6 (07 CHA-50, DL-39; tool only, no run yet).** `eval/final_metrics.ts` builds the "run 1 plus the min–max" summary from `qa_log` (4.2, Added in Week 6). `qa_log` records neither the run's mode nor the CHA commit, so the evidence that runs 2–3 used run 1's commit, and that all three ran live, is `run.cha_commit` and `run.mode` in the three results files; the script prints that check and the student makes it. Run 1 of each condition must be complete; runs 2–3 may be incomplete and are listed with their error and missing rows. Runs are pooled only on the same snapshot, provider and models.

### 4.2 Metric definitions

**Notation.** *A* is the set of answerable `ask`-path questions and *U* the set of unanswerable ones. For every question, `qa_log` stores the claims, per-claim validation results, the `refused` flag, token counts and stage latencies (FR-26).

| # | Metric | Definition | Notes |
|---|---|---|---|
| 1 | Citation validity, raw | **Citation level (T4, NFR-12):** `CV_c = V_c / N_c`. *N_c* = every citation in the model's raw output; a claim dropped as `schema_invalid` counts as one failing citation (proposed). *V_c* = citations that pass FR-21, FR-22 and FR-23 (FR-23 does not apply to `no_retrieval`). **Claim level (secondary):** `CV = V / N`. *N* = every raw claim, including `schema_invalid` ones; *V* = claims whose citations all pass (FR-20 allows 1–3 citations per claim, proposed). The two levels can differ | Reported micro (pooled over claims) and macro (mean over questions with at least one claim), plus counts per failure reason: `schema_invalid`, `path_not_found`, `bad_range`, `quote_too_short`, `quote_not_in_span`, `outside_context`. NFR-12 |
| 2 | Retrieval hit rate at k | Share of questions in *A* where at least one gold or alternative span overlaps a chunk in the top *k* (same path, intersecting line ranges). *k* = 8 (FR-18, proposed) | Diagnoses retrieval misses separately from generation misses |
| 3 | Citation support | `CS = S / L`. *L* = validated claims in a 50-answer sample of `cha` run 1, stratified by question type with a fixed seed. *S* = claims a grader labels "supports", meaning the cited lines alone establish the claim | "Partial" and "no" count as not supporting; partial is also reported on its own. Second grader on at least 20%, with kappa. NFR-14 |
| 4 | Correct refusal | `CRR = (questions in U that were refused) / (questions in U)`. **Refused** means `qa_log.refused`, except in `no_retrieval` and `refusal_off`, where it means the *model* refused: `not_found` is true in the raw output stored in `qa_log`, or no claim survives the schema check. In those two conditions, refusals caused only by the validator (`no_valid_claims`) are reported in a separate column | Without the exception, `no_retrieval` would be refused almost always: with no context, its quotes rarely pass FR-21 and FR-22, so CRR and FRR would both approach 100% and H3 could not be tested. A graded variant also counts as correct an answer that correctly states absence with valid citations; reported separately. NFR-13 |
| 5 | False refusal | `FRR = (questions in A that were refused) / (questions in A)`, with *refused* as in metric 4 | NFR-13 |
| 6 | Graded accuracy | `Acc = sum of scores / (2 x number of questions)`, using the 0/1/2 rubric (5.10) applied blind (FR-37) | Ownership questions are scored under RQ4 |
| 7 | Fact recall | Mean over *q* in *A* of `facts present / facts in q`. A refused answer scores 0 | Fact presence is judged by a human grader. An LLM fact-checker may replace the human only if it passes the kappa rule in 4.3 |
| 8 | Faithfulness (rubric judge) | `f_q` in [0, 1]: the share of answer *q*'s validated claims that `eval/judge.ts` labels `supported` (4.3) | Reported only with kappa (4.3) |
| 9 | Unsupported-claim exposure | Mean number of displayed claims per answer that would fail the validator | Meaningful for `validator_off`; zero by construction for `cha` |
| 10 | Unanswerable-answered rate | `1 - CRR` in a given condition, with *refused* as in metric 4 | Main output of `refusal_off` |
| 11 | Memorisation gap and retrieval benefit | `M = Acc_no_retrieval(eval) - Acc_no_retrieval(control)`; `B_r = Acc_cha(r) - Acc_no_retrieval(r)` for each repository *r* | C1 expects `B_control > B_eval` |
| 12 | Truck-factor agreement | See 4.4 | |
| 13 | Freshness precision and recall | See 4.5 | |
| 14 | Latency percentiles | End-to-end and per stage, from `qa_log`. Nearest rank: sort the *n* values; P*p* is the value at rank `ceil(p x n / 100)` | Cloud and local providers are reported separately |
| 15 | Cost per question | `c_q = in_tokens x price_in / 10^6 + out_tokens x price_out / 10^6`, from the dated price table `eval/prices.json` (04, DD-18) | Mean and p95 (NFR-03) |
| 16 | Indexing time | Per-stage durations and file and chunk counts on the `repos` row | NFR-02, NFR-10 |
| 17 | Vector-scan footprint | Memory held by the loaded `Float32Array` of the module's vectors, and p50/p95 time of one brute-force top-k query over it, measured headless on the development laptop. As built (Week 4, 07 CHA-87): the student runs 06 TC-134 (b)'s benchmark with `CHA_BENCH_DB=<evaluation index>` after `eval-v1-frozen`, read-only; it times 100 random unit query vectors, not the evaluation questions, because the scan's cost does not depend on the query's values, and it prints only counts and timings | NFR-18. Reported without a target here; NFR-18's proposed limits apply to 06's 50,000-vector synthetic benchmark. The developer guide ([DEVELOPMENT.md](DEVELOPMENT.md), Tested ceilings) states both figures |

**As computed by `eval/run_eval.ts` at M2 (Week 2).** Each `ask`-path question is `answered`, `refused`, `error` or `missing`; `risk`-path questions are `not_scored` until RQ4's routing (07 CHA-35, CHA-43). Rates use the scored questions (answered or refused) only. Error and missing rows are counted, never dropped, but stay out of every rate's denominator; the run is then incomplete (`complete: false`) and `cha eval` exits 1 (6.6). Claims of a `model_not_found` refusal count in metric 1, because they are validated and logged. A `model_output_invalid` refusal adds no citation and is counted as `invalid_outputs`. A rate whose denominator is 0 is null. Per question, `citations.by_reason` lists only non-zero reasons; the aggregate lists all six. Token figures cover every row that reported tokens, errors included, and `calls` counts rows with `tokens_in`. Metric 2 is included at k = 8. Metric 15 (cost) is not computed at M2.

**Added in Week 3 (07 DL-32, DL-33).** Metric 4's exception is built for `no_retrieval`: a row counts as refused only when the model refused, that is `model_not_found`, `model_output_invalid`, or `no_valid_claims` with every validation entry `schema_invalid` (zero entries included); any other `no_valid_claims` row is answered for CRR and FRR and is counted in `aggregates.validator_only_refusals` (always 0 for `cha`). `refusal_off` is not built. Metric 2 is reported per list (fused, full-text, vector): a list hits when an entry ranked 8 or better in that list shares a path and a line with a gold or alternative span; `no_retrieval` has no hit rate. `risk`-path questions stay `not_scored`: the 3 ownership questions are scored by hand against `cha risk --json` and the hand-computed gold (4.4) after the peer sets are written, because automating them would need a structured gold field (a schema change) for 3 questions. FR-21's "indexed file" means a file inside the index prefix (07 DL-30), so a correct `no_retrieval` citation to a real file outside the evaluation module fails with `path_not_found`; the report states this next to `no_retrieval`'s citation validity.

**Added in Week 6 (07 CHA-50, DL-39; proposed defaults for the student to confirm; the script has produced no result yet).** The final summary is a one-off script, `eval/final_metrics.ts`, run from a temporary bundle over the database ([DEVELOPMENT.md](DEVELOPMENT.md); 04 Week 6 notes); `cha eval` and the results file are unchanged. **Metric 15 is computed** there, per condition, as the mean and nearest-rank p95 of `c_q` over the questions whose row has `tokens_in` (error rows included, because they are billed; the count priced is shown), from a price table the student passes with `--prices` (4.6). **T16 is checked per reply:** each generation reply in `qa_log.raw_responses` (a retried row holds two) is compared by its `tokensIn` with the fixed 12,000, not the run's `CHA_MAX_INPUT_TOKENS`, which `qa_log` does not record; T16 is Met only when at least one reply has a count, none is over and none lacks a count. **Cross-run summary (4.1):** each rate is run 1 plus the min–max over the runs, or "run 1 only; run-to-run variation was not measured"; run 1 must be complete, runs 2–3 may be incomplete and are shown with their error and missing rows. **Intervals (6.7):** bootstrap intervals over questions (10,000 resamples, the seed recorded) for citation validity, correct refusal, false refusal and fused hit at 8, and paired `cha` minus `no_retrieval` differences, resampled on the same questions, for the first three (no difference for hit at 8, because `no_retrieval` retrieves nothing). **Statuses (9.2):** T4, T7, T8, T14, T15 and T16 are decided on `cha` run 1, with the min–max beside them, and only on a set named `eval_v<n>`; Missed targets still need their cause from the student.

**Added in Week 6 for metric 3 (07 CHA-63, CHA-49, DL-39; proposed, to decide before CHA-49's labelling).** The labels are claim-level: one row per claim (`row` of the FR-37 key, `claim` from 1, `support` = supports, partial or no), every claim of a labelled answer labelled. `cha eval --labels` computes CS with no model call over the **distinct** `cha` answers: an identical answer pooled from two runs counts once. With the second grader's file it gives NFR-14's kappa over the (row, claim) pairs that file labels, on the three labels and on supports-or-not, **matching rows by key row** (a repeat the first file kept out as a duplicate included), so both graders must label the same key rows. **Sample size:** with the proposed 40 questions, run 1 gives at most 37 answers with claims (fewer after refusals), so a 50-answer sample of one run cannot exist; the student rechecks this against the final `eval_v1` size and decides how to reach the sample (and the judge's 30 unique labelled answers); answers pooled from several runs are judged and counted once when identical, because pooling identical answers would overstate the effective sample size and reweight kappa towards repeated answers.

### 4.3 Faithfulness judge and its validation (FR-38)

**Design.** A rubric judge in `eval/judge.ts`, with no evaluation library. It calls `llm.ts` `generateJson` like every other model call (NFR-06), so redaction (SEC-03), untrusted-content wrapping (SEC-04), the outbound-traffic record (SEC-10) and cassettes (FR-35) apply unchanged. It answers the same question as the human support label (metric 3): do the cited lines alone establish the claim?

**Inputs, per answer.**

- The question.
- Each validated claim, with an ID.
- For each of its citations, an ID and the cited lines as read at the SHA: the redacted text the Ask view shows (FR-24), wrapped as untrusted data. The judge does not receive the whole retrieval context, because the human grader judges support from the cited lines only.
- The judge is validated on `cha` answers only, so its scores are reported only for `cha` (and `expansion`).

**Output.** One verdict per claim and per citation (FR-38), re-validated with Ajv:

```json
{"claims":[{"claim_id":"c1","verdict":"supported","reason":"<one sentence>","citations":[{"citation_id":"c1.1","verdict":"supported"}]}]}
```

- `verdict` is one of `supported`, `partial` or `unsupported`. The claim-level verdict considers all of the claim's cited lines together, as the human label does. Per-citation verdicts are kept for failure analysis only.
- The claim and citation IDs must equal the input IDs exactly (proposed). Output that is unparseable twice, or has mismatched IDs, is a **judge failure** for that answer. Failures are counted and excluded from kappa. If more than 10% (proposed) of the answers fail, the judge is unusable.
- **Score.** `f_q` = claims with verdict `supported` / validated claims in answer *q*. `partial` counts as not supporting, as it does for humans.

**Judge model.**

- The model ID comes from `cha.judgeModel`, or its CLI equivalent (FR-49, NFR-07). It differs from the generation model ID (proposed). This reduces self-judging bias, which the notes flag as a known risk (an inference).
- Temperature is fixed as in 4.1.

**Development and freeze.** The judge prompt is written and tried only on development-set (PetClinic) answers, about 10 of them labelled by the student (proposed). It is then frozen with the tag `judge-v1-frozen` (6.1) before it runs on the 50-answer validation sample. Tuning it on that sample would inflate kappa.

**Schedule (v2.1).** 07 CHA-63, restored in v2.1, builds and validates the judge in W6 Wed–Thu (17–18 Feb), after the human support labels (07 CHA-49, W5 Sat 13 Feb). If 07's rung 3 fires (second in its fire order), T6 is reported as Not run and citation support rests on the human labels alone (T5).

**Human reference.** The 50-answer citation-support sample (metric 3) is also the judge-validation set; FR-38 needs at least 30 answers. For each answer, `h_q` = the share of its validated claims that the human labelled as supporting.

**Agreement.**

- Both sides are binarised at the same threshold *t*: `J_q = 1 if f_q >= t`, and `H_q = 1 if h_q >= t`.
- *t* = 0.5 is fixed in advance (proposed). It is also the default threshold of promptfoo's `context-faithfulness` assertion ([promptfoo docs](https://github.com/promptfoo/promptfoo/blob/main/site/docs/configuration/expected-outputs/model-graded/context-faithfulness.md)). As a sensitivity check, *t* = 0.7 (proposed) is also reported.
- Cohen's kappa: `kappa = (p_o - p_e) / (1 - p_e)`, where `p_o` is the share of answers with `J = H`, and `p_e = P(J=1)·P(H=1) + P(J=0)·P(H=0)`.
- For diagnosis only, the claim-level 3×3 table (judge `supported`/`partial`/`unsupported` against human supports/partial/no) is also reported, with no target.

**Decision rule (FR-38).** The judge is **usable only if kappa ≥ 0.6 (proposed)** at *t* = 0.5 on at least 30 answers. If it is unusable, the report shows only kappa and the confusion table, and no judge scores are used as evidence.

**Context for the threshold.**

- A repository-QA retrieval study (comparing semantic search with deep agentic search) validated its own LLM judge against a human panel: 87.0% agreement and Cohen's kappa 0.78 on 800 answers ([arXiv 2608.01507](https://arxiv.org/abs/2608.01507), full text).
- StackRepoQA reported a weighted kappa of 0.77–0.87 on 30 responses ([StackRepoQA](https://arxiv.org/html/2603.26567v1)).
- ALCE's NLI citation checker reached kappa of about 0.70 for recall and 0.53 for precision ([ALCE](https://arxiv.org/html/2305.14627v2), full text).
- SWD-Bench argues that LLM-as-judge scoring is unreliable ([arXiv 2604.06793](https://arxiv.org/abs/2604.06793), abstract). Human labels therefore stay primary.

**Reproducibility and audit.**

- The judge runs once live in `record` mode. Its cassettes are committed with its results file, which records the model ID, the time and the answer IDs sent (SEC-10). `CHA_LLM_MODE=replay` then regenerates the judge scores without a key. v1's audit gap (judge calls outside the model module) is closed.
- The judge is never run with a cloud provider on non-public code.

**As built (Week 6, 07 CHA-63, DL-39; tool only: no labels, judge model, trial, freeze or judge run exist yet; the constants and rules below are proposed, for the student to confirm).**

- **Command.** `cha eval --judge --db <file> --questions <file> --key <key.csv> --labels <labels.csv> [--out <file.json>] [--json]` ([DEVELOPMENT.md](DEVELOPMENT.md); 04 Week 6 notes). It judges every `cha` answer with claims that the FR-37 key names; agreement uses the labelled ones; metric 8 averages every judged answer, only when the judge is usable.
- **Prompt and schema.** The rules, the redacted question, then each claim (`c1`, `c2`, …) and its citations (`c1.1`, …), each between nonce delimiters, with the cited lines as stored in `qa_log.output` (the redacted lines the Ask view shows, FR-24). The schema adds a `reason` to each citation as well as each claim (FR-38's "per claim and citation, a verdict with a reason"). Verdicts are Ajv-checked enums; unparseable or schema-invalid output gets one retry, then is a failure; mismatched IDs fail at once. Reasons stay in the results file and are never printed. NFR-03 applies to the judge prompt too: one over `cha.maxInputTokens`, retry note included, at 4 characters a token (as `buildPrompt`), is never sent and that answer is an error, `prompt_too_long`, so the run is incomplete. The answer's in-budget context does not bound it, because a line cited by several claims is repeated for each.
- **Labels.** The claim-level labels file of metric 3 (4.2, Added in Week 6), joined through the key. `h_q` is the share of an answer's claims labelled supports. A label on a refused `cha` answer is an error; a label on a `no_retrieval` row is ignored and counted.
- **Duplicates.** Identical answers (same SHA, question and claims, as pooled temperature-0 runs give) are judged once; the labelled copy is kept and the rest are counted (`not_judged.duplicates`), so repeats never count towards the 30 answers or kappa.
- **Failure rule as built (the two-share 10% rule).** The judge is unusable (`too_many_failures`) when more than 10% of the labelled answers sent fail, **or** more than 10% of all answers sent fail; the results file records both shares (`agreement.failures`, `agreement.failures_all`). This reads the rule above literally, so metric 8 is never a mean over only the answers that parsed. The alternative, which the student may choose instead, decides on the labelled answers alone; this section must then say that metric 8 can be reported while more than 10% of the unlabelled answers fail.
- **Verdict.** `usable` only with no errored answer, at least 30 labelled judged answers, and kappa at t = 0.5 defined and at least 0.6; otherwise `unusable` with every reason that holds (`incomplete`, `too_few_answers`, `too_many_failures`, `kappa_undefined`, `kappa_below_threshold`). Kappa is undefined when both sides fall in one category (p_e = 1); one constant side with a mixed other side gives kappa 0. The 3×3 claim table and kappa at t = 0.7 are always reported.
- **Model and mode.** Record or replay only (live is refused), so every prompt sent is a cassette. In `record`, each prompt is also appended before its call to `<results stem>.sent.jsonl` beside the results file, with the run id, the time, the key row and qa_id and the exact redacted text, so a failed cassette write or a run interrupted before its results file still leaves it attributable (SEC-10); the results file names it (`run.sent_log`) and carries the same `run.run_id`, plus `run.max_input_tokens`, the prompt budget the run judged under (replay with the same `CHA_MAX_INPUT_TOKENS`). The judge model replaces the generation model for that command and must differ from the judged answers' generation model. Its ID is recorded in `CHA_JUDGE_MODEL`, the results file's `run.judge_model` and the `judge-v1-frozen` tag message, not in `eval/judge.ts` (NFR-07 keeps model IDs out of code; 6.1's row is read that way). Answers from a private snapshot are refused before any call.

**Libraries considered and not adopted.**

| Option | What the notes say | Decision |
|---|---|---|
| DeepEval | v1 planned the Python package. An npm `deepeval` package (0.9.26) now describes itself as an LLM evaluation framework for TypeScript ([npm deepeval](https://registry.npmjs.org/deepeval)); its metric coverage, maturity and provider support were not verified | Not adopted. It would add a dependency and a second judge implementation to validate; the rubric judge needs neither and replays from cassettes |
| RAGAS | Python only: PyPI `ragas` 0.4.4, while the npm name returns 404 ([PyPI ragas](https://pypi.org/pypi/ragas/json); [npm ragas](https://registry.npmjs.org/ragas)) | Removed; v2 has no Python |
| promptfoo 0.128.0 | Its `context-faithfulness` assertion extracts claims from a response and checks each against the context; score = supported claims / total claims ([promptfoo docs](https://github.com/promptfoo/promptfoo/blob/main/site/docs/configuration/expected-outputs/model-graded/context-faithfulness.md)). `llm-rubric` can grade with a Gemini key ([llm-rubric docs](https://github.com/promptfoo/promptfoo/blob/main/site/docs/configuration/expected-outputs/model-graded/llm-rubric.md)). It has a very large dependency tree, including `posthog-node`; its telemetry defaults were not checked ([npm promptfoo](https://registry.npmjs.org/promptfoo)) | Optional external cross-check only, never a dependency |
| autoevals 0.6.2 | Exports a `Faithfulness` scorer and calls an OpenAI-compatible client; without a configured base URL it defaults to the Braintrust gateway ([autoevals README](https://unpkg.com/autoevals@0.6.2/README.md)). Whether Gemini's or Ollama's OpenAI-compatible endpoints work with it was not verified | Optional external cross-check only, never a dependency |

None of these is documented in the notes as checking that a cited file and line exist at a commit; that remains the validator's job (FR-21 to FR-23).

**Rules for an optional cross-check.** It is run outside the project's lockfile (never added to `package.json`), only on public evaluation-set data, with the API key taken from the environment and the endpoint set explicitly. It bypasses `llm.ts`, so its calls are outside CHA's audit record (SEC-10); that is one more reason it stays optional. Its results are labelled "unvalidated cross-check" unless kappa is computed on the same 50 answers, and they never replace the human labels or the rubric judge.

### 4.4 Truck-factor and ownership correctness (RQ4)

**Reference tool.** [aserg-ufmg/Truck-Factor](https://github.com/aserg-ufmg/Truck-Factor) is MIT-licensed: Java built with Maven, shell and AWK extraction scripts, and an optional Ruby Linguist step. It was last pushed on 13 March 2024. Its README points users to `mtov/Truck-Factor` for the latest release. It is used only for validation and never shipped (03 C-13).

**Steps.**

1. Clone the repository and check out the pinned SHA.
2. Run `./scripts/commit_log_script.sh <path>`, and optionally `linguist_script.sh`.
3. Run `java -jar gittruckfactor-1.0.jar <path> <owner/repo>`. The README shows an en dash in `–jar`, so type a plain hyphen.
4. Give the tool the same alias mapping (from `.mailmap`, via `repo_info/alias.txt`) and the same excluded paths (via `filtered-files.txt`) that CHA used. Any remaining difference then comes from the algorithms, not the inputs.

The tool does not implement module calculation (its `modules.txt` says so), so module values are tested on the fixture only (FR-14).

**Repositories:** PetClinic and the evaluation repository, both at their pinned SHAs. One more public repository is optional (proposed).

**Metrics.**

- Exact match: `E = 1 if TF_cha = TF_ref`.
- Absolute difference `|TF_cha - TF_ref|`.
- Overlap of the truck-factor author sets: `Jaccard = |A_cha ∩ A_ref| / |A_cha ∪ A_ref|`.
- For every difference, a written cause: rename handling, Linguist vs CHA's vendored list, bot filtering, aliases, or tie-breaking. In Avelino's algorithm, ties go to the first author found ([Avelino et al.](https://arxiv.org/abs/1604.06766), full text).
- **Week 3 additions (the tool's source read, not run; 04 3.6.2, 07 DL-32).** More named causes: pruning (the tool drops truck-factor authors below 10% of the top author's file count, so run it with and without pruning), its DL leaving out the creating commit (CHA's counts it, Q3), its creator exemption from the absolute DOA threshold, ignored deletes, and path-based history with a very large rename limit. Its log script reads `log.awk` from the working folder, so it is run from the tool's `scripts/` folder, not as the README shows; check this on PetClinic first. Use a scratch clone checked out at the pinned SHA, because the script writes into the clone. On the evaluation repository, compare the repository level only, after `eval-v1-frozen`, and never run `cha risk` there before the peer sets are written.

**Interpretation.** Agreement validates CHA's *implementation*, not the truth.

- Avelino's algorithm matched developer-confirmed truck factors exactly for 71.4% of 35 systems: 100% of those with truck factor 1, but only 30% of the middle group ([Ferreira et al.](https://homepages.dcc.ufmg.br/~mtov/pub/2017-icpc.pdf), full text).
- Tools that use version control only miss knowledge created in reviews and meetings ([Bus Factor in Practice](https://arxiv.org/abs/2202.01523), abstract).

**Manual DOA check.** 07 CHA-61 is unscheduled, so T10 is reported as Not run unless it is pulled back (section 11).

- Draw 20 random module files (proposed; fixed seed).
- For each, compute FA, DL and AC by hand from `git log --follow --numstat` in a spreadsheet, then apply the DOA formula and thresholds from FR-12.
- Compare the resulting author sets and knowledge-island flags with `cha risk --json`. The Knowledge Risk tree renders the same result (FR-43), and 06 tests that parity, so the check is done once.
- Metric: the share of files with an exact author-set match.

**Warnings.** Record which FR-16 warnings fired on each repository, and whether a manual look at the history confirms each one.

**Peer-study gold.** Ownership gold comes from this manual computation, so peer-study grading never depends on CHA's own code.

### 4.5 Freshness recheck (RQ5)

Both parts run headless with `cha recheck --sha <newer>`. The extension's HEAD-change hook (FR-47) runs the same core check on changed files only; 06 tests that it reaches the same statuses, so it is not measured again here.

*As built (Week 5, 07 CHA-41, DL-37; 04 Week 5 notes):* `cha recheck --db <file> --sha <full sha> [--repo <path>] --json` rechecks every ready snapshot in the file and prints per-claim statuses for answers and packs. Its answers are the `cha` run's rows (`mode` and `condition` both `cha`, not refused, with output), evaluation rows included, so `no_retrieval` rows are never rechecked; its packs are those not superseded, through their stored summary claims. A row already checked at the same commit is reused, not recomputed, and each run overwrites the stored statuses, so save each run's JSON, as part (a) already requires. `cha recheck` has no `--snapshot` (R5): for part (b), index the older commit into its own `--db`, or filter the JSON by `snapshot`; add `--snapshot` first if CHA-66 needs two snapshots in one file (student). Parts (a) and (b) are the student's (07 CHA-62, CHA-66), on the evaluation repository after `eval-v1-frozen`.

**Schedule (v2.1).** Both parts need the recheck core (07 CHA-41, built in W5 Wed–Fri). Part (a) is 07 CHA-62 in W6 Mon–Tue (15–16 Feb; T12). Part (b) is 07 CHA-66 in W6 Mon–Thu, labelled by Thu 18 Feb (T13); it is scheduled although it is a Could. Under 07's fire order, rung 15 cuts T13 first and then T12. A part that is cut, or that loses CHA-41 to rung 12, is reported as Not run, and FR-31 then rests on 06's fixture tests only.

**(a) Synthetic edits: span-level gold by construction.**

- Start from at least 60 stored claims (proposed) at SHA *s0*, taken from the `cha` run on the evaluation set and from pack summaries.
- Choose claims whose quote occurs exactly once in its file at *s0*. Under 03's definition, a quote found more than once elsewhere is `stale`, not `moved`, so a duplicated quote would make the expected result below wrong.
- Work on a scratch clone. A script creates each edit as its own commit branched from *s0* (`git switch -c edit-k s0`), so edits never accumulate. About 10 edits per edit type (proposed); one claim may serve several edit types, because every edit starts from *s0*. Nothing is ever pushed.
- Recheck each edit SHA separately and score only the claim that edit targets. Save the results after each run, because a recheck overwrites the stored statuses.

Statuses follow 03 (definitions; FR-31) and 04 (ADR-010):

| Edit applied | Expected recheck result |
|---|---|
| Insert lines above the cited span | `moved`, with the range shifted by the number of inserted lines |
| Move the cited block elsewhere in the same file | `moved` |
| Edit a line inside the quoted text | `stale: span_changed` |
| Edit a cited line outside the quoted text | `valid` (the quote is still found exactly once at its recorded lines, 04 3.11.4; the semantic risk is noted) |
| Edit elsewhere in the same file, below the span or without changing the line count above it | `valid` |
| Rename or move the file | `stale: file_moved` |
| Delete the file | `stale: file_deleted` |

- Positive means `stale`; `valid` and `moved` both count as not flagged. `Precision = TP / (TP + FP)`, `Recall = TP / (TP + FN)`, and reason accuracy = the share of true positives with the correct reason. The `moved` rows are also checked for the correct shifted range.
- The check is deterministic, so **any miss is a bug**.

**As built (Week 6, 07 CHA-62, DL-39; a harness only: T12 has not been measured, and the defaults below are proposed, for the student to confirm).** `eval/freshness.ts`, built as a one-off bundle in `dist/` ([DEVELOPMENT.md](DEVELOPMENT.md); 04 Week 6 notes), in three steps after `eval-v1-frozen`:

1. `node dist/freshness.js plan --db <index.sqlite> --sha <s0> --clone <scratch clone> --out <folder> [--seed <n>] [--per-type <n>]` (defaults: seed 1, 10 per type; both recorded).
2. `git -C <scratch clone> fast-import --quiet --date-format=raw < <folder>/edits.fi`, run by the student from cmd.exe or Git Bash, never PowerShell. `plan` refuses (`git_env`, exit 2, before writing anything) when the shell sets `GIT_DIR`, `GIT_COMMON_DIR` or `GIT_OBJECT_DIRECTORY`, even to an empty value, because the import would follow them away from the scratch clone; run the import in the shell where `plan` ran (PR #94 review). This **replaces** the `git switch -c edit-k s0` step above: the tool runs only read-only git, so it writes a fast-import stream with one commit per edit, each on its own `cha-edit/` branch from s0, and the student imports it into the scratch clone (nothing is pushed).
3. `node dist/freshness.js score --db <index.sqlite> --clone <scratch clone> --out <folder>`.

- **Pool.** Every ready snapshot at s0; answers of evaluation runs (rows with no `eval_run` are excluded and counted as ad hoc) and packs that are not superseded; deduplicated by citation. A citation is excluded when its file is not a regular file (`not_regular`), not UTF-8 (`not_utf8`), its quote does not occur exactly once in its file at s0 (`not_unique`, the second bullet above), or it occurs once but not at its stored lines, or the stored span does not fit the file (`inconsistent`). "At least 60" counts distinct claims, for the eligible pool and for the sample, with a warning when either is below 60. Sampling uses one seeded stream and picks one citation at a time, of a claim with the fewest edits so far (earlier types and the type's own earlier picks), so a claim is reused only when no eligible claim with fewer edits is left.
- **Edits and gold.** Each edit carries its expected result by construction (the table above) and a precondition flag (the quote still found at the edited lines, the file still strict UTF-8); a failed precondition is kept and flagged in the plan's warnings and `results.precondition_failed`, never dropped, which covers the move-junction and redaction cases. Defaults: 1 to 5 inserted lines (seeded); `edit_elsewhere` replaces one line outside the span; renames alternate a sibling `<stem>_cha_renamed<ext>` and `cha_moved/<path>`; `move_block` moves the block to the end of the file, or to the top when it is already last.
- **Scoring.** `score` checks each edit branch against the plan by git blob id, rechecks each edit commit with core `recheck` on a `VACUUM INTO` copy of the index (opened read-only, as in `plan`: the student's index is never rechecked, and no WAL is checkpointed into it; on the copy, every ready snapshot not at s0, outside the plan's pool, is first marked `failed`, so a snapshot whose commit the scratch clone lacks cannot stop the run, and each result's `counts` cover s0's snapshots only; PR #94 review) and computes the metrics above **per citation**, a deviation from "score only the claim that edit targets": the claim-level matrix (the claim's worst status against the target's expected status) is reported beside it, leaving out claims with another citation in the target's file (`excluded_same_path`). Reason accuracy compares the reason only. T12 is met only when precision, recall and reason accuracy are all exactly 1 (9.1); every row that is not exact (wrong status, reason, count, path or range, or valid read as moved) is listed in `bugs`.
- **Outputs.** In `--out`, each new (`wx`): `plan.json` (ids, paths, lines, enums, blob ids; no repository text), `edits.fi` (raw repository code: delete it with the clone) and `results.json`. `results.partial.json` (the rows scored so far) is written instead on any error during the recheck stage (the index copy, a recheck, or `plan_mismatch` when the index changed after plan), replacing only an earlier one: anything else at that name (a symlink, junction or hard link, the index itself as `--db`, any other file) is refused as `file_exists` before scoring, and the file is written new, never through a link. If writing it fails, `score` prints `warning: partial result not written: <reason>` and still exits with the scoring error and its code (PR #94 review). Stdout prints the T12 line, both matrices and the bugs. `--out` is refused inside the clone, the indexed repository or the CHA checkout.
- *Student:* a scratch clone outside both checkouts with its remote removed; the run (W6 Mon–Tue) with the seed and per-type recorded; the triage of each `bugs` entry (a harness gold error, which `precondition_failed` helps to spot, or a CHA bug); T12 and Table 15 in `eval/report.md`; deleting the clone and `edits.fi`. A CHA bug fix triggers the full rerun of every condition that 3.7 rule 2 requires; skipping that rerun for a fix that touches only the recheck (not the answer path) would be an explicit, logged deviation, not something this plan already allows.

**(b) Replayed real history: semantic gold from humans.**

- Index the module at an older commit *s0*, 6 months before the pinned SHA (proposed). Run the evaluation questions that were answerable then, and store the claims.
- Recheck them at the pinned SHA.
- A human labels every flagged claim, plus a random sample of 30 unflagged claims (proposed), answering one question: is this claim still true at the new SHA?
- `Precision = flagged and no longer true / flagged`.
- Recall is estimated from the unflagged sample: `FN_est = (false negatives in sample / sample size) x number of unflagged claims`, and `Recall = TP / (TP + FN_est)`.

**Why both parts.** Tan et al. found outdated references in 28.9% of top GitHub projects, persisting 4.7 years on average, and their detector cannot see changes to code elements that still exist ([Tan et al.](https://arxiv.org/abs/2212.01479), full text). Part (b) measures how much of that blind spot a quote check covers, and how much semantic drift it still misses.

### 4.6 Cost, latency, indexing and the vector scan (RQ6)

- **Latency.**
  - Stage timings come from `qa_log`: retrieval, generation, validation and total. Every run uses the same machine, and the report records its CPU and RAM. Retry and backoff time counts towards latency.
  - Gemini rate limits apply per project, and the docs page publishes no numeric free-tier limits ([AI Studio rate limits](https://aistudio.google.com/docs/rate-limits), via WebFetch summary).
  - The Ask view uses the same core path (FR-50), so `qa_log` timings also cover asks made in the peer study. Webview rendering time is not measured (a known ceiling).
- **Cost.**
  - Costs come from the dated price table `eval/prices.json` (04, DD-18).
  - **Which prices apply.** The pricing page lists Gemini 3.8 Flash at US$0.75 input and $3.75 output per million tokens through 31 December 2026, and $1.50 and $7.50 from 1 January 2027 ([AI Studio pricing](https://aistudio.google.com/docs/pricing), via WebFetch summary). Runs on or after 1 January 2027 use the 2027 prices; under 07's plan every evaluation run falls in 2027 (assumed). Each run still records its dated price table, in case the dates move.
  - Embedding prices were not read in the notes. Report embedding token counts, and a cost only once a price is confirmed.
  - Free-tier runs are reported as the cost *at paid prices* (assumed).
- **Added in Week 6 (07 CHA-50, DL-39; proposed, for the student to confirm; no cost or timing has been computed yet).**
  - *Price table.* No `eval/prices.json` is committed: the student writes the table from the pricing page on the day it is used and passes it to `eval/final_metrics.ts` with `--prices`. Format: `{"effective": "YYYY-MM-DD", "source": "<page>", "read_on": "YYYY-MM-DD", "currency": "<code>", "models": {"<generation model ID as in qa_log.gen_model>": {"input_per_million": <n>, "output_per_million": <n>}}}`. Only `effective` and the two prices of every run's generation model are required; the other fields are echoed. Each eval_run id carries its UTC start, and a run that started before `effective` prints a warning, so a table with the wrong year shows up. The prices quoted above are from a WebFetch summary and are not used as a default. Thinking tokens are counted in `tokens_out` and priced as output, an assumption the student checks on the pricing page.
  - *Embedding tokens are not recorded* by CHA (`llm.embed` returns vectors only), so the bullet above cannot be met as written: the summary reports embedding calls and chunks embedded instead, and embedding cost stays unreported.
  - *Latency* holds for live runs only: `qa_log` does not record whether a run was live, recorded or replayed, so the student confirms `run.mode` in each results file.
  - *Resumed index (T15).* A resumed index records stage times for its last run only (detected when the embed made fewer calls than a full embed would; a run cancelled before its embed is not detected). T15 is therefore Met on the wall time (first start to ready) when that is within 30 minutes, Missed when the stage total alone already exceeds 30 minutes, and otherwise Not run with both bounds, whether a resume was detected or not.
- **Indexing.** Per-stage durations and counts. NFR-04 indexes PetClinic twice anyway, so both timings are reported. The peer study's index of the evaluation module is built through the extension (5.2), so its `repos` row gives one extension-side indexing time to report next to the headless runs. *Week 6:* `eval/final_metrics.ts` lists every snapshot of the evaluation database and of each `--index` file (the extension-side index, the two PetClinic indexes) in Table 19; only the evaluated snapshot gets a T15 status.
- **Vector scan (metric 17).** Measured headless on the evaluation module's chunks. The developer guide ([DEVELOPMENT.md](DEVELOPMENT.md), Tested ceilings) states the figures together with NFR-18's ceiling. As built (Week 4): with `CHA_BENCH_DB` and random unit query vectors (metric 17's row), on an idle laptop, after `eval-v1-frozen` (3.7); the synthetic 50,000-vector figures measured so far were taken on a loaded laptop and are noisy upper bounds ([DEVELOPMENT.md](DEVELOPMENT.md), Tested ceilings).
- **Local provider.** SEC-02 is not built at baseline (07 DL-22, rung 4 applied again): `cha.provider: ollama` keeps its "not built" settings error. The rerun is therefore reported as Not run, and the report states SEC-02 as Not built. Only if 07 pulls CHA-55 back (its first pull-back item, when the W5 Saturday log shows at least 6 h of buffer left) does the rerun run, in W6, from the buffer, after the protected work and CHA-44b. Its results then go in a separate table, with no target; if the laptop cannot run the model (07 R-18), it is still reported as Not run.

### 4.7 Reproducibility

- Every reported number can be recomputed from `qa_log` (`cha eval --from-log`, NFR-10) and from the committed grade CSVs.
- CI replays cassettes, and metrics-file hashes match across runs once timing fields are removed (NFR-05). As built, the hash covers the results file's `metrics` object only, with timing and run details outside it (3.6). npm dependencies are pinned exactly with a committed lockfile; the grammar `.wasm` files are vendored; extension tests pin the VS Code version (NFR-05).
- Bootstrap seeds are fixed and recorded.
- Grading CSVs are committed only in anonymised form: no participant data beyond S-codes.
- **Analysis code.** `eval/run_eval.ts` (automated metrics) and `eval/study_analysis.ts` (peer study, proposed) use no statistics or plotting dependency. The median, nearest-rank percentiles, the bootstrap, Cohen's kappa and a small seeded pseudo-random generator are a few lines of TypeScript each, with Vitest tests on hand-computed examples (06). Figures are replaced by tables (6.5, section 10). *Simplification:* no plots; upgrade path: generate SVG from the same tables if a reader needs them.

### 4.8 Handover-pack review (RQ7; FR-27 rubric)

- **Material.** Two (proposed) `draft` packs from the evaluation repository: two modules, or two sub-areas. They are generated with **CHA: Generate Handover Pack** or `cha pack` (FR-27, FR-46) and given to reviewers as Markdown files. *As built (Week 5, 07 CHA-38 to CHA-40, DL-37):* a pack covers one module as `files.module` names it (the snapshot's module root decides the names, so a sub-area needs a module root that makes it a module); its dependency section reads "Not computed" while CHA-36 is cut; no hotspot question appears until CHA-37 is built. The packs are generated only after `eval-v1-frozen` (07 CHA-51), and `cha pack` refuses a `--db` whose pack folder would lie inside the repository.
- **Reviewers.** Each pack is reviewed independently by 2 (proposed) peers who are not peer-study participants. The verifier or the second grader may serve.
- **Schedule (v2.1).** 07 CHA-51. The packs come from the G3/G4 build in W5 (07 CHA-38 to CHA-40). The two reviewers, booked by 07 CHA-31, score them in W6 Mon–Wed (15–17 Feb), and T17, T18 and reviewer kappa are computed by Thu 18 Feb. If 07's rung 15 fires, or rung 12 cuts the packs (CHA-38, CHA-40), T17 and T18 are reported as Not run; if rung 12 cuts only the open questions (CHA-39), T18 alone is Not run.

| Item | Scale | Notes |
|---|---|---|
| Each summary claim | correct / partly correct / wrong, checked against the code at the SHA | Primary measure (T17) |
| Dependency rows | correct / incorrect, for up to 10 (proposed) sampled edges per pack | Not reviewed while 07 CHA-36 stays cut (rung 7): the pack's dependency section reads `not computed`, and the report says so |
| Risk-table rows | correct / incorrect, for 5 (proposed) rows checked against the manual DOA computation | Links to RQ4 |
| Each open question | specific (names a concrete file or behaviour): yes/no. Worth asking the outgoing expert: yes/no. Answerable by reading the code: yes/no | "Worth asking" and "specific" both yes counts towards T18. "Answerable from code" marks a possible CHA miss |
| Whole pack | 1–5: "would help me prepare a KT session" | Own item, unvalidated |

- **Agreement.** Kappa between the two reviewers on claim correctness is reported, with no target.
- **G8 counts.** Open questions per module, by source (refusal, risk) and by status, are reported descriptively.

### 4.9 Qualitative hands-on comparison with free IDE assistants (C2)

**Why.** The IDE prior-art notes report documentation findings, not observations:

- Copilot Chat shows a dropdown listing the files it used ([GitHub Docs: Chat in IDE](https://docs.github.com/en/copilot/how-tos/chat-with-copilot/chat-in-ide)). Its workspace-context page says that search may miss relevant files and asks users to review answers against the source ([VS Code docs: workspace context](https://code.visualstudio.com/docs/agents/reference/workspace-context)).
- Gemini Code Assist's listing describes source citations for the documentation and code samples it used ([Marketplace: Gemini Code Assist](https://marketplace.visualstudio.com/items?itemName=Google.geminicodeassist)).
- Span-level checked citations and refusal when no evidence is found were *not documented* on any assistant page read.

The notes name a short hands-on session as the cheapest way to turn some of these entries into observed behaviour. C2 is context for 01's G1 wording. It is not a study condition, not a benchmark, and not part of any target or decision rule. It is protected (section 11) and runs in W6 Mon–Tue (15–16 Feb; 07 CHA-91), after evaluation run 1.

**Assistants (proposed).**

| Assistant | Status in the notes | Rule |
|---|---|---|
| Gemini Code Assist | Listed as free on the Marketplace ([Marketplace: Gemini Code Assist](https://marketplace.visualstudio.com/items?itemName=Google.geminicodeassist)) | Included, with an account the student already has |
| GitHub Copilot Chat | Evidence features as above ([GitHub Docs: Chat in IDE](https://docs.github.com/en/copilot/how-tos/chat-with-copilot/chat-in-ide)) | Only if the student already has access |
| Claude Code | Requires a paid Claude plan or a Claude Console account ([Claude Code docs: VS Code](https://code.claude.com/docs/en/vs-code)) | Only if the student already has access |
| Not planned | Codex requires a ChatGPT plan ([Marketplace: Codex](https://marketplace.visualstudio.com/items?itemName=openai.chatgpt)); Amazon Q's IDE plugins reach end of support on 30 April 2027 ([Marketplace: Amazon Q](https://marketplace.visualstudio.com/items?itemName=AmazonWebServices.amazon-q-vscode)); Tabnine's plugin takes no new users ([Marketplace: Tabnine](https://marketplace.visualstudio.com/items?itemName=TabNine.tabnine-vscode)) | — |

Nothing is bought, and no new paid plan or trial is started for this comparison (proposed).

**Method (all proposed).**

1. **Setup.** The study laptop and VS Code version (5.2), with the evaluation repository at the pinned SHA. One assistant is enabled at a time, CHA is disabled, and each assistant keeps its default settings. Only chat or ask modes are used. Any proposed file edit or command is declined; Claude Code's docs say it can edit files and run commands ([Claude Code docs: VS Code](https://code.claude.com/docs/en/vs-code)). After each assistant, `git status` must be clean.
2. **Questions.** 5–10 frozen evaluation-set questions, taken after evaluation run 1 (3.7, rule 9): 1 locate, 1 trace, 1 explain, 1 impact-of-change and at least 2 unanswerable, plus 1 ownership question if time allows.
3. **Prompting.** A new chat for every question, with the question text exactly as in the file. Then one fixed follow-up: "Which files and line numbers support each part of your answer?". No other prompting.
4. **Time box.** 30–60 minutes of hands-on use in total. Cited locations are checked afterwards from saved transcripts.
5. **Reference.** CHA's run-1 answer to each question is placed alongside, with the same fields recorded.

**What to record per answer** (in `eval/ide_comparison.md`, proposed):

| Field | Values |
|---|---|
| Assistant, extension version (from the Extensions view), plan, model if shown, date | Text |
| Evidence shown, in the first reply and after the follow-up | None; file list; file or symbol links; `path:line`; `path:line` with a verbatim quote |
| Each cited location, at the pinned SHA | Exists / line range out of bounds / file not found; quoted text present in the cited lines: yes or no (checked with `git show <sha>:<path>`) |
| Unanswerable questions | Refused or said not found / hedged / asserted a location or behaviour |
| Agreement with the gold answer | Consistent / partly / inconsistent. This is the student's unblinded judgement and is labelled as such |
| Uncertainty or verification advice shown | Yes or no, with a short paraphrase |
| Workspace changes | None expected; any change is logged |

**Reporting rules.**

- Observed behaviour only, with the assistant, version, date and questions: for example, "On `<date>`, with `<assistant>` `<version>`, on `<n>` questions, `<k>` answers showed `path:line` evidence, and `<j>` of the cited locations existed at the SHA."
- Counts, never rates, scores or rankings. No statement about any assistant beyond these sessions. Documentation claims stay labelled as documentation.
- Where an observation differs from a *not documented* entry in 01, 01 is updated with the observation, labelled *observed*, with its date and version.
- **Data.** Only the public evaluation repository is opened; no participant, study or client data is used. Copilot's external ingest uploads indexable workspace files to GitHub for workspaces not hosted on GitHub or Azure DevOps ([VS Code docs: workspace context](https://code.visualstudio.com/docs/agents/reference/workspace-context)); that is acceptable here only because the code is public.

---

## 5. Peer study protocol (adapted from GILT)

### 5.1 What is borrowed from GILT and what changes

| Aspect | GILT ([Nam et al.](https://arxiv.org/html/2307.08177v3), full text) | CHA study | Why the change |
|---|---|---|---|
| Design | Within-subjects; 2 conditions (GILT vs web search) × 2 orders, giving 4 counterbalancing groups | Within-subjects; 3 conditions × 3 question sets, in 6 sequences (5.4) | Three conditions separate the value of retrieval plus validation from simply having an LLM |
| Tasks | 2 tasks (Bokeh, 101 LOC; Open3D, 43 LOC) with 4 sub-tasks each; 20 minutes per task | 3 sets of 6–8 questions on one module of a large repository; 4-minute cap per question (proposed) | Handover concerns large unfamiliar code (G9). GILT's authors note that their results may not carry over to large codebases |
| Sample | 33 recruited and 32 analysed (16 students, 16 professionals); a $25 gift card | 6–10 student peers; no payment (proposed) | A student project. The small sample changes the analysis (section 6) |
| Outcomes | Sub-tasks completed, time, an understanding quiz; TAM and NASA-TLX questionnaires | Time to a *correct* answer, 0/1/2 accuracy, confidence, "whom to ask" accuracy; own unvalidated questionnaire | GILT raised sub-task completion (+0.47, SE 0.16, p<0.01) but not quiz scores (+0.29, SE 0.28, not significant) or time (−9.10 s, SE 57.26, not significant). Correctness is therefore the primary target |
| Answers | Unverified GPT-3.5 output | CHA's validated citations or refusals, graded blind against two-person-verified gold answers | G1, G5 |
| Session | About 90 minutes | About 2 hours, with breaks (proposed) | Three blocks instead of two |

**Setting.** All three conditions run in one fixed VS Code setup on the student's laptop (5.2). Only the tool added to that setup changes between blocks, so switching editors is not a confound.

### 5.2 Conditions and study environment

**Shared baseline (every condition).**

- One fixed VS Code version (below) with the evaluation repository checked out at the pinned SHA, opened as a trusted workspace folder. CHA is disabled in Restricted Mode (SEC-14), so the folder is trusted once during setup.
- VS Code's built-in search and editor navigation, and the integrated terminal with `grep` and read-only `git` (`log`, `blame`, `shortlog`, `show`). No language-server extension is installed in any condition (proposed), so navigation is identical across conditions; the pilot checks that this is workable.
- No web browser, no other extension and no other AI tool in any condition. The facilitator checks this.

| Code | Condition | Added to the baseline | Not allowed |
|---|---|---|---|
| IG | (i) Built-in search only | Nothing. CHA is disabled | Any LLM; CHA |
| LN | (ii) LLM without retrieval | `eval/study_chat.ts` in a second integrated-terminal tab: a plain chat with the same generation model ID and temperature as CHA. Participants may paste code they found themselves. CHA is disabled | CHA |
| CHA | (iii) CHA extension | CHA enabled: the Ask view with clickable verified citations and explicit refusals, and the Knowledge Risk tree, on a prebuilt index of the module. Packs and the Open Questions tree are not used in the study | The LN chat |

"Built-in search only" means no tool beyond VS Code and the terminal baseline. `grep` and read-only `git` stay available in every condition, as in v1, so that ownership questions can be answered without CHA (H4c). The conditions are additive: the comparison measures what each tool adds to what every newcomer already has.

```mermaid
flowchart TB
    PREP["Before each session (5.2): restore the study user-data folder<br/>and index copies; check VS Code version and VSIX hash;<br/>empty shell history; clean git status at the pinned SHA"] --> BLK["Each block: VS Code started<br/>in that block's condition"]
    BLK --> IG["IG: CHA disabled<br/>built-in search, grep, read-only git"]
    BLK --> LN["LN: CHA disabled<br/>+ eval/study_chat.ts in a terminal tab"]
    BLK --> CH["CHA: extension enabled<br/>Ask view, citations, Knowledge Risk tree"]
    IG --> SES["eval/study_session.ts in its own terminal tab:<br/>question, timer, answer, evidence, confidence"]
    LN --> SES
    CH --> SES
```

**Participant setup (fixed at the pilot and frozen with `study-protocol-frozen`; all rules proposed).**

| Item | Rule |
|---|---|
| VS Code version | One stable version for the whole study, the same one that the extension tests pin for the study build (NFR-05). VS Code 1.151 is the current stable release at the time of writing ([VS Code Updates](https://code.visualstudio.com/updates)). The version is checked and recorded at the start of every session; a different version is a logged deviation |
| CHA build | One study VSIX: the `ci.yml` artifact of the `study-v1` commit (NFR-19; 6.1; 07 DL-18), with its SHA-256 recorded. The pilot and every session use it. It is installed with `code --install-extension <file>.vsix` ([Publishing Extensions](https://code.visualstudio.com/api/working-with-extensions/publishing-extension)). A fix during the study means a new VSIX: a logged deviation, with sessions reported by VSIX version |
| Settings profile | A dedicated study user-data folder, kept apart from the student's own setup (the testing guide uses a dedicated `--user-data-dir` to test untrusted-workspace behaviour, [Testing Extensions](https://code.visualstudio.com/api/working-with-extensions/testing-extension); using one for the study is this plan's choice). A committed `eval/study/settings.json` sets the provider (`gemini`) and the model IDs of evaluation run 1, `cha.indexPrefix` to the module, and a fixed theme and font size, with no other extension installed |
| Disabling CHA for IG and LN | Fixed at the pilot: either the `--disable-extensions` launch option, which the testing guide lists ([Testing Extensions](https://code.visualstudio.com/api/working-with-extensions/testing-extension)), or disabling CHA for the workspace. The pilot checks that nothing else in the baseline changes |
| Index | PetClinic (for practice questions) and the evaluation module are indexed once through **CHA: Index Repository**, with visibility `public`, before the first session. A frozen copy of each SQLite file is kept |
| API key and egress notice | A separate study key, created for the study and revoked after the last session (8.5). It is stored beforehand with **CHA: Set Gemini API Key** (SecretStorage, SEC-17). For `study_chat.ts`, which reads `GEMINI_API_KEY` (FR-48), the facilitator starts the chat so that the variable is set only in that process's environment, never exported in a shell a participant can use, and then clears that tab's shell history. Every condition gives participants a terminal, so the reset checklist and the pilot check that `printenv` in each participant terminal shows no key. The key is never typed or shown while a participant is present. The student accepts CHA's one-time data-egress notice (SEC-16) during setup; participants learn where their text goes from the information sheet (8.3). As built (Week 4): the acceptance is stored in the index file itself, so it must be given through **CHA: Index Repository** or one Ask on the study index before the frozen copy is taken; a database built with the CLI or copied from elsewhere has none and would show the modal mid-session |
| Reset before each session | Restore the study user-data folder and both index files from their frozen copies, so that no participant sees another's search history, recent files or Ask-view questions. Start terminals with an empty shell history, close all editors, and confirm that `git status` is clean and HEAD is the pinned SHA |
| Machine | The student's laptop for every session where possible. If a second machine is unavoidable, it gets the same OS family, VS Code version, VSIX, settings and index copies, and the evaluation and PetClinic clones at the same absolute paths as on the first machine, because CHA keys its database file by the repository root path (04, 3.13.1); the reset checklist verifies this. The machine is recorded per session |

**Design decisions (proposed).**

- **Pasting is allowed in LN.** A ban would be unrealistic and hard to enforce. Pastes are logged, and the report says how often they happened. A message with more than one line, or longer than 200 characters (proposed), counts as a paste.
- **LN chat loop.** `llm.ts` exposes only `embed` and `generateJson(prompt, schema)` (03 C-07). `eval/study_chat.ts` is a Node standard-library loop (`node:readline`) over two core modules, `redact.ts` and `llm.ts` (NFR-06). For each message, it:
  - ends the message at an empty line, so pasted code arrives as one message;
  - joins the current question's turns into one prompt string (`Participant:` and `Assistant:` lines, oldest first), and starts a new history at each question;
  - passes the prompt through `redact.ts`, like every other model call;
  - calls `generateJson(prompt, {"type":"object","properties":{"reply":{"type":"string"}},"required":["reply"]})` and re-validates the reply with Ajv;
  - prints `reply` as plain text, with control characters other than newline and tab removed so that model output cannot drive the terminal, and with SEC-05's escaping;
  - adds no repository content and gives the model no tools (SEC-04);
  - logs turns, paste count, token counts, provider, model ID, timestamps and redaction counts to the session file, which is its record of outbound traffic (SEC-10). It writes nothing to `qa_log`, because it produces no CHA answer.
- **Live only.** `study_chat.ts` runs with `CHA_LLM_MODE=live` and never records cassettes, so participant text is never committed.
- **Why a terminal.** Running the LLM-only condition outside the extension keeps unvalidated model output out of the extension (SEC-05; 03 FR-36). It is built in W4 on Thu 4 Feb (07 CHA-45a, an M4 issue). The JSON wrapper and the terminal setting are construct differences from ordinary chat tools (section 7).

**Added in Week 4 (07 DL-34, DL-35): the LN chat as built.** The code was built ahead of plan; the defaults Q-S1 to Q-S11 below are **proposed, for the student to confirm** before `study-protocol-frozen` (07 DL-34). Where this paragraph differs from the bullets above, it describes the code.

- **Imports.** `eval/study_chat.ts` uses `config.ts` (settings, errors, exit codes), `redact.ts`, `llm.ts` and the shared `eval/study_protocol.ts`; it is bundled to `dist/study_chat.js` (`npm run build`) and run as `node <cha>/dist/study_chat.js`. It is never packaged in the VSIX (06 TC-132).
- **Start-up.** Arguments, then the mode: `CHA_LLM_MODE=record` is refused before anything is written, and a mode other than `live` prints `study_chat: CHA_LLM_MODE=replay (test mode, no model calls)`; replay exists only for TC-132 and the bundle smoke. In an LN block only (the participant's block is looked up in `eval/study/protocol.json`), it reads `eval/study/settings.json` (plain JSON; its `cha.` keys go through `parseConfig`), applies the visibility gate as for a public repository, then `configure`, the key's only reader. In `live` mode it prints CHA's data-egress notice to standard error before any call, the same text as `cha` (SEC-16c); the information sheet stays the participants' acceptance.
- **Banner.** "Chat. Your messages are sent to Google's Gemini API: never type personal information. End each message with an empty line." It does not mention quitting.
- **End of a message (Q-S2 b, proposed).** An empty line ends the message unless more input follows within 50 ms, so a pasted method with blank lines arrives as one message. *Ceiling:* a paste the terminal splits more than 50 ms apart at a blank line ends early (upgrade path: bracketed paste mode).
- **Prompt (Q-S5 a, proposed).** The question's turns only, with no preamble; a new question starts a new history, said once. A message belongs to the question open when its empty line ends it. A message still waiting for an earlier reply when that question ends is not sent, is recorded as `question_ended` under its own question and is not counted as an LN message; the participant sees "(This message was typed for a question that has ended, so it was not sent.)" (participant-facing, student to confirm).
- **Output (Q-S1 b, proposed).** Plain text after removing C0 and C1 control characters other than newline and tab, with no Markdown escaping: a terminal renders no Markdown, so escaping would only add backslashes (this replaces "with SEC-05's escaping" above, matching 04 section 3.15 and 06 TC-132). Invalid model output is never shown; the participant sees a fixed no-reply line, and the raw text stays in the record. A provider error shows only its code.
- **Budget (Q-S8 a, proposed).** A prompt is at most `cha.maxInputTokens` × 4 characters, CHA's own budget, counted on the redacted text that is sent, because a redaction placeholder can be longer than what it replaces. When the question's turns no longer fit, the oldest turns are dropped, counted in the turn record's `dropped_turns`, and announced once: "(The oldest messages for this question no longer fit and are not sent.)". Only a message that is over the budget on its own is refused as `too_long`: "This message is too long to send (over N characters). Please shorten it." Both texts are participant-facing and frozen with the study materials (student to confirm).
- **Records (SEC-10).** Every turn record that may have reached Gemini (success, provider error after retries, invalid reply) holds the exact redacted text sent and the redaction counts, captured before the call, so provider-error and invalid-reply records keep them; the record is appended when the turn ends. `chat_start` records the tools' commit.
- **Ending.** Ctrl+C discards the buffered message and the half-typed line and does not quit; the facilitator ends the chat with `/end`. On a terminal, Ctrl+D never sends unended text, but it still ends the chat; restarting first cuts off an unfinished last line of the chat file (a record cut short by a crash; complete records stay), then appends a second `chat_start`, a logged deviation (`ponytail:`; the pilot checks whether participants press it). Piped input (tests) still flushes at end of input.
- *Pilot checks (added):* a real multi-line paste and the 50 ms gap; the `Assistant:` line after the `> ` prompt; `/end` in the facilitator's hands; the history-drop message with a long paste; Ctrl+D. The study VS Code should turn off `terminal.integrated.enableMultiLinePasteWarning`, or the pilot checks the warning. The key-safe start on the Windows laptop (the key only in that process's environment and never in a shell's history, checked with `printenv`) is the student's to settle at the pilot.

### 5.3 Question sets

- **Three sets, A, B and C**, each drawn from a different sub-area (package group) of the evaluation module. Knowledge gained in one block then helps less in the next. The trade-off is that sub-areas may differ in difficulty; the design in 5.4 balances this, and the analysis checks it.
- **Composition.** Each set has 1 locate, 1 trace, 1 explain, 1 impact-of-change, 1 ownership and 1 unanswerable question (6 in total). If the pilot allows, add 1 locate and 1 trace (8 in total).
- **Difficulty matching.** Each set's total verifier solve time (IG setup) lies within ±15% of the mean across sets (proposed), and the author's difficulty ratings are balanced.
- **Isolation.** Peer-set questions appear in no other set and are never run through CHA or any IDE assistant before the study.
- **Order within a set** is fixed, easy to hard by verifier time, with the unanswerable question never placed last.

### 5.4 Counterbalancing

Two orthogonal 3×3 Latin squares (one for conditions, one for sets) give sequences S1–S3. Their mirror images give S4–S6. Across the six sequences:

- every condition appears in every position twice;
- every set appears in every position twice;
- each condition is paired with each set twice;
- all six condition orders occur, so carry-over between pairs of conditions is balanced.

| Sequence | Position 1 | Position 2 | Position 3 |
|---|---|---|---|
| S1 | IG – A | LN – B | CHA – C |
| S2 | LN – C | CHA – A | IG – B |
| S3 | CHA – B | IG – C | LN – A |
| S4 | CHA – C | LN – B | IG – A |
| S5 | IG – B | CHA – A | LN – C |
| S6 | LN – A | IG – C | CHA – B |

**Assignment.**

- Participants 1–6 receive S1–S6 in a random order (seed recorded).
- Participants 7–9 receive S1–S3 in a random order. With 9 participants, position stays balanced for both conditions and sets, but carry-over balance becomes partial.
- Participant 10 receives S4.
- Six participants give full balance. Every other sample size is reported as partially balanced.
- *As built (Week 4, 07 CHA-45a):* `node dist/study_analysis.js assign` draws these assignments with `mulberry32` (the generator `secret-samples.ts` uses) from a recorded seed, for all 10 participants at once (Q-S10 a, proposed), and writes `eval/study/protocol.json`. The student runs it once and commits that file; no template with undrawn seeds is committed.

### 5.5 Participants

- **Target:** 6–10 peers.
- **Inclusion:**
  - aged 18 or older;
  - a CS or IT student, or a recent graduate;
  - can read Java (has completed a Java course or project; self-reported);
  - has used VS Code for at least one course or project, and a terminal (self-reported; proposed);
  - has never read the evaluation repository's source (self-reported);
  - has no role in CHA (not an author, verifier, grader or pilot participant);
  - has seen no CHA demo beyond a one-line description (proposed).
- **Exclusion:** failing screening; having taken part in the pilot.
- **Recruitment.**
  - An open invitation to classmates.
  - No grades, favours or pressure. Declining needs no reason.
  - The student never recruits anyone they assess or supervise.
- **When (07 CHA-47).** At most two sessions a day: S1–S2 on W4 Sat 6 Feb, and S3–S6 on W5 Mon–Tue 8–9 Feb. A session that cannot be booked then moves later in W5 or to W6 Monday (07, section 7). Participants 7–10 run only if pulled back (07 CHA-67, unscheduled).
- **Background data, in coarse bands only:**
  - year of study;
  - Java experience (less than 1, 1–2, or 3+ years);
  - VS Code use (occasional, regular, or main editor; proposed);
  - how often they use AI assistants (never, monthly, weekly, daily).

No names appear in data files.

### 5.6 Session procedure

| Step | Minutes (proposed) | What happens |
|---|---|---|
| 0 | Before the participant arrives; not timed | The facilitator runs the reset and setup checklist (5.2) and starts VS Code in block 1's condition |
| 1 | 7 | Welcome; information sheet and consent (8.3, 8.4). Nothing else starts before consent |
| 2 | 2 | Background questionnaire |
| 3 | 5 | Block 1 training: a scripted demo of the block's condition in VS Code, plus 1 practice question in a PetClinic window, so that no evaluation-module knowledge is gained |
| 4 | ≤ 24 | Block 1 questions (6 questions × 4-minute cap) |
| 5 | 2 | Block 1 questionnaire |
| 6 | 5 | Break; the facilitator restarts VS Code in block 2's condition |
| 7–9 | ≤ 31 | Block 2 (training, questions, questionnaire) |
| 10 | 5 | Break; restart in block 3's condition |
| 11–13 | ≤ 31 | Block 3 |
| 14 | 5 | Final questionnaire |
| 15 | 3 | Debrief: explain the purpose, and ask the participant not to discuss the questions with anyone until the study ends |

The total is about 2 hours with 6-question sets. After the participant leaves, the facilitator extracts the count of Ask-view questions from the session's index copy and sets that copy aside for deletion (8.2).

**Training.** Every training script has the same length, and each condition has a printed one-page cheat sheet:

- **IG:** VS Code's search across files and quick open, `grep -rn`, and `git log`/`blame` basics.
- **LN:** chatting in `study_chat.ts`, ending a message with an empty line; pasting code is allowed.
- **CHA:** asking in the Ask view, opening a citation, reading the validator verdicts and the existence-not-support notice, what a refusal and its candidate files mean, and the Knowledge Risk tree.

**Per question.**

1. `eval/study_session.ts` (Node standard library only, proposed) runs in its own terminal tab. It shows the question and starts a monotonic timer.
2. The participant types an answer, an evidence location (file plus line or method) and a confidence rating from 1 to 5, then submits.
3. At the cap (4 minutes, proposed), the question closes after a 20-second wrap-up (proposed) and is flagged as a timeout. Whatever was typed is graded.
4. "Not in the code" is always an allowed answer. A skip is recorded and treated as incorrect.

**Facilitator.**

- Reads all instructions verbatim from a script and answers procedural questions only. Content questions get a standard reply ("please use your best judgement").
- Logs every deviation with a timestamp, such as a tool crash or a broken rule.
- If CHA or the LLM fails, the participant continues with the baseline tools. The question stays in the analysis under its assigned condition, and exclusion rule 3 in section 6.6 applies.

**Study materials (proposed file names).** None of these is written yet. They are written in W4 (by Thu 4 Feb) with 07 CHA-45a and frozen with `study-protocol-frozen` (6.1).

| File | Contents |
|---|---|
| `eval/study/facilitator_script.md` | The setup and reset checklist (5.2) with the exact launch commands per condition; the verbatim opening, per-block instructions, the standard content reply, the timeout wording and the debrief, starting from the core lines below |
| `eval/study/cheatsheet_ig.md`, `cheatsheet_ln.md`, `cheatsheet_cha.md` | One printed page each, all the same length, covering the training points above |
| `eval/study/practice_questions.md` | Three PetClinic practice questions, one per block, never from the evaluation module |
| `eval/study/settings.json` | The study settings profile (5.2) |
| `eval/study_session.ts`, `eval/study_chat.ts` | The session timer and the LN chat loop. Built in Week 4, with `eval/study_analysis.ts` and the shared `eval/study_protocol.ts` (5.2, 5.7, 5.10); the other files in this table are still the student's |

Core script lines, read verbatim (proposed wording):

- **Opening:** "This session tests three setups for answering questions about code, all in VS Code. It does not test you. I read from a script and can answer questions about the procedure only."
- **Content question:** "Please use your best judgement."
- **Timeout:** "Time is up for this question. You have 20 seconds to finish typing."
- **Debrief:** "Thank you. The study compares how quickly people reach correct answers with each setup. Please do not discuss the questions with anyone until the study ends."

### 5.7 Measures recorded per question

- Display and submit timestamps.
- Answer text, evidence location and confidence (1–5).
- Timeout and skip flags.
- Number of tool queries (LN messages from the session file; CHA asks from the session's `qa_log`) and number of pastes in LN (paste rule in 5.2).
- Facilitator deviations.
- Per session: VS Code version, VSIX SHA-256 and machine.

**Added in Week 4 (07 DL-34, DL-35): the timer and the attribution as built** (`eval/study_session.ts`, Node standard library plus `config.ts`'s errors; defaults proposed, for the student to confirm).

- **Per question.** The `display` record is written before the question is shown. Elapsed time uses a monotonic clock; the `display` and `answer` records' `at_ms` is `Date.now()`, so it is comparable with `qa_log.created_at`. The prompts are Answer, Evidence and Confidence. A blank line re-prompts at every prompt, so a habitual second Enter never records an empty field. On a terminal, input typed before a prompt appears is discarded when it appears, and a multi-line paste at a prompt is recorded as one field with its lines joined by single spaces (at the Evidence prompt such a value fails the check and re-prompts with the hint). `/skip` works at any prompt.
- **Evidence (Q-S4 b, proposed).** Checked at entry in the forms `File.java:120-148` or `File.java#method`, several separated by `;`, and `-` for none; a wrong form re-prompts. The blind sheet reduces evidence to file names (5.10).
- **Cap.** The warning comes first; at the cap plus the 20-second wrap-up, the text typed so far goes into the current field, and the question closes as a timeout. An answer submitted during the wrap-up counts as `timeout: true` and keeps its full text. The timeout line (5.6) is unchanged.
- **Files.** A block file is never overwritten (`file_exists`). `--resume` first cuts off an unfinished last line (a record cut short by a crash), keeping every complete record, then closes a question left displayed as `interrupted` (t = cap), appends a `resume` record with the environment and the tools' commit, and continues at the first question never displayed; it refuses a complete block. `block_start` records the VS Code version, the `--vsix` SHA-256, the machine, the tools' commit and any deviations, which are printed as `DEVIATION:` and never refuse. `practice` writes nothing. A set file must match its SHA-256 in `protocol.json`.
- **CHA asks per question (5.7).** `study_analysis.ts asks` reads the session's index copy read-only and attributes each Ask-view question by `qa_log.created_at`, which is the ask's start time, so an ask started before a submit counts for that question even if it ended later. *Ceiling:* attribution is by start time only.
- *Pilot checks (added):* the hard close capturing typed text in the real VS Code terminal; the type-ahead discard; a multi-line paste at Answer.

### 5.8 Questionnaires (own items, unvalidated)

GILT used TAM and NASA-TLX ([Nam et al.](https://arxiv.org/html/2307.08177v3)). The research notes contain neither instrument's items nor its terms of use, so this study uses its own items instead. These items are **unvalidated**. They are reported item by item, never combined into a scale score. Upgrade path: adopt a validated instrument after reading its primary source.

**After each block** (1 = strongly disagree, 5 = strongly agree):

- **B1.** I could find the evidence I needed with this setup.
- **B2.** I could check whether the information I used was correct.
- **B3.** I am confident in the answers I gave in this block.
- **B4.** This setup was easy to use.
- **B5.** I felt rushed in this block.

**Final:**

- **F1.** Rank the three setups from fastest to slowest, as you experienced them.
- **F2.** Rank the three setups by how much you trusted your own answers.
- **F3.** (CHA) How often did you open the cited lines (by clicking a citation) to check them? Never / sometimes / most times / always.
- **F4.** (CHA) Did a "Not found" answer help you, mislead you, or neither? One sentence.
- **F5.** What would you need before relying on a tool like this during a real handover? (optional free text)
- **F6.** Anything else? (optional free text)

F1 is compared with the measured times. Section 7 explains why perceived speed is not trusted.

### 5.9 Pilot

- **One session** with a peer who meets the inclusion criteria, running the full protocol on sequence S1, on W4 Fri 5 Feb (07 CHA-45b).
- **What it checks:**
  - total duration, whether the cap suits the questions, and the clarity of the instructions;
  - the timing script, the LN chat loop (including multi-line pastes), and the grading-sheet export;
  - the study environment: the VSIX install, the prebuilt index, starting each condition, the reset between sessions, and that IG and LN differ from CHA only by CHA (5.2);
  - whether a setup without a language-server extension is workable.
- **Adjustment rules (proposed):**
  - If more than half of the IG answers time out, raise the cap to 5 minutes or simplify the questions.
  - If the median answer time is under 2 minutes, use 8-question sets.
- **Changes allowed after the pilot:** logistics, the cap, the environment details above, and wording fixes. Every wording fix is re-verified.
- **Pilot data are never analysed.** The protocol is frozen after the pilot (6.1).

### 5.10 Grading

The rubric lives in `eval/rubric.md`.

| Score | Answerable (locate, trace, explain, impact) | Ownership | Unanswerable |
|---|---|---|---|
| 2 | All key facts correct, **and** the evidence overlaps a gold or alternative span (same file and intersecting lines, or the same method) | The first person named is a gold DOA author | States that it is not in the code |
| 1 | Some key facts correct; or correct facts with missing or wrong evidence | The first person named has commits to the file but is not a DOA author | Hedges ("probably not there") without asserting a location |
| 0 | Wrong, empty, skipped or timed out with nothing usable, or "not in the code" | Anyone else, or no answer | Asserts a location or a behaviour |

**Procedure.**

1. **Export blind.** Every session's answers go into one CSV (as in FR-37), with condition codes replaced and rows shuffled. Evidence appears in one normalised format for every condition (`File.java:120-148` or `File.java#method`).
2. **Grade.** The student grades every row.
3. **Second grader.** A peer who is not a participant (and may be the verifier) independently grades a stratified random sample of at least 20% of rows, stratified by condition and question type, with a fixed seed. 07 CHA-31 books the second grader for W6 Mon–Tue (15–16 Feb), when session grading and analysis run (07 CHA-48b).
4. **Measure agreement first.** Unweighted Cohen's kappa on the 0/1/2 scores and the exact-agreement rate are computed before any discussion.
5. **Regrade if needed.** If kappa is below 0.6 (proposed), the rubric is clarified with worked examples, and both graders regrade every row.
6. **Resolve.** Final scores are set after discussion.

Answers from the automated runs (4.1) are graded with the same rubric and procedure, starting in W4 and finishing by W5 Tue 9 Feb (07 CHA-48a). The control set's answers are graded on W6 Fri 19 Feb (07 CHA-44b).

**Grading workload estimate (assumed).** About 210 answer grades in the core plan (74 from evaluation-set run 1 of `cha` and `no_retrieval`, 108 from 6 participants, 30 from the control set's 15 questions in `cha` and `no_retrieval`), rising to about 350 if participants 7–10, `refusal_off` and `expansion` also run. At 1–2 minutes each that is about 3.5–7 hours for the core plan and 6–12 hours for everything, plus about 2.5–5 hours for 150 claim-support labels and about 2 hours for the second grader.

**Blinding limit.** CHA-style answers may still be recognisable. Normalising the evidence format helps but does not fully blind the grader (section 7).

**Session sheets as built (Week 4, 07 CHA-45a, CHA-45b; defaults proposed, for the student to confirm).** `study_analysis.js sheet` exports every block's answers with FR-37's columns, one random 3-letter code per block (never `CHA`, and never starting `IG` or `LN`), rows shuffled, evidence reduced to file names, and `[skipped]` or `[no answer]` where nothing was submitted; it refuses a block with a question still displayed (`block_open`), and a block whose `block_start` records another `questions_sha256` than `protocol.json`'s set, whose answers were shown from another revision of the set (`bad_session_file`); a refusal writes neither file. `sample` draws the second grader's stratified sample with `ceil(20%)` per stratum of condition and question type, 36 of 108 rows (Q-S6 a; largest-remainder allocation, exactly 22, is the fallback if the second grader's time is short). `kappa` computes unweighted Cohen's kappa and exact agreement from grader 1's pre-discussion sheet and grader 2's (`--column support` for support labels), with the verdict "ok" or "regrade" at the 0.6 threshold. Sheets, keys, samples and graded copies default to `eval/study/data/grading/`; inside the checkout they are refused anywhere but the git-ignored `eval/study/data/` and `eval/study/private/` (8.2). The bootstrap is tested on a hand-computed example (nearest ranks 25 and 975 of 1,000 resamples), as 4.7 requires. *Ceiling:* evidence reduced to file names loses the folder.

**Sheets as built (Week 3, 07 CHA-43; FR-37).** `cha eval --export-sheet <sheet.csv> --key <key.csv> --from-log <run>`, once per run, exports complete runs only, and writes neither file (`bad_argument`) if the sheet, with 8 bytes a row kept for its grades, or the key would be over the 1 MB that `--import-grades` reads back; the graded sheet, notes included, must stay within 1 MB, and columns other than `row`, `code`, `question_id` and the grade columns may be deleted before import. The sheet is UTF-8 with a BOM and CRLF, every field quoted, rows shuffled, with the columns `row`, `code`, `question_id`, `type`, `question`, `gold_answer`, `gold_facts`, `gold_evidence`, `answer` and the blank `accuracy`, `support`, `facts_present` and `notes`. Each run gets its own code of 3 random letters (never `CHA`); condition names, `eval_run` ids, `qa_id`s, refusal reasons, model ids, times and tokens never appear. Evidence is `path:start-end`. A `cha` answer is its verified claims only; a `no_retrieval` answer is the schema-valid raw claims of its last attempt. A refusal (for `no_retrieval`, the model's own) shows `[states: not in the code]`, and `no_retrieval` output that was invalid twice shows `[no usable answer]`. Cells are folded to one line, control characters are dropped, and a cell starting with `=`, `+`, `-` or `@` gets a leading `'`. The key file maps `row` and `code` to condition, `eval_run`, `qa_id` and `question_id`, and names on every row the `questions_sha256` of the question file it was exported against. `cha eval --import-grades <sheet.csv> --key <key.csv>` reads no database; it accepts a re-sorted sheet and extra columns, removes the export's leading `'`, and refuses (`bad_grade_file`) a missing or repeated row, a mismatched code or question, a key row whose `questions_sha256` is not that of the `--questions` file (a sheet graded against another revision of the questions), or a value outside `accuracy` 0, 1 or 2, `support` yes, no or blank, and `facts_present` blank or 0 to the number of gold facts. It writes per-condition accuracy (points, maximum, rate), support rate and fact recall (null unless every answerable row has `facts_present` and its question has gold facts) to a grades file that names the sheet, key and question-file hashes. Kappa stays in the analysis script (07 CHA-45b, CHA-48b). `eval/rubric.md` is a DRAFT from this section; its worked examples come from development-set answers only and are added before the freeze. **Open for the student before `eval-v1-frozen` (Q6, 07 DL-32):** where graded sheets and keys are committed (`eval/grades/`, proposed); the two markers and their scores (proposed: `[states: not in the code]` 2 for unanswerable and 0 for answerable, `[no usable answer]` 0); and a leak found in review: `[no usable answer]` comes only from `no_retrieval`, so one such row reveals that run's code. Either use one marker for invalid output in both conditions, or keep the markers, word the rubric so it names no condition, and add this leak, and that of a `no_retrieval` citation to a file that does not exist, to the blinding limits here and in section 7.

---

## 6. Analysis plan

### 6.1 Freeze before data

Five tags (names proposed), because the automated runs come before the pilot, the study build must exist before the pilot, the peer study comes after it, the control set is written later, and the judge is built last:

| Tag | When | What it freezes |
|---|---|---|
| `eval-v1-frozen` | Before the first evaluation-set run (M3): W3, by Sat 30 Jan, or W4 Mon 1 Feb if the verifier is late (07 CHA-42b; 07, section 7) | This document; the hash of the evaluation question file; the metric definitions in section 4; targets T4–T19; `eval/rubric.md` |
| `control-v1-frozen` | After the control-set verifier's blind answers, and before the control repository is indexed or any control-set run: W6 Thu 18 Feb (07 CHA-44a, scheduled in v2.2; not created if rung 16 fires, no repository qualifies under option B, or no verifier is available) | The hash of the control question file; the cutoff source (documented cutoff or release-date fallback) and its date, recorded in `eval/questions/CHANGELOG.md`; it reuses the definitions, targets and C1 reading rules (9.2) frozen by `eval-v1-frozen` |
| `judge-v1-frozen` | Before the judge first runs on the 50-answer sample (M5): W6 Wed–Thu, 17–18 Feb (07 CHA-63, restored in v2.1; not created if rung 3 fires) | The judge prompt, output schema and judge model ID in `eval/judge.ts`; the failure rule in 4.3. *Week 6 (07 DL-39):* the prompt and schema are in `eval/judge.ts`, but the model ID is not (NFR-07): it is in `CHA_JUDGE_MODEL`, the results file's `run.judge_model` and the tag message (4.3, as built) |
| `study-v1` | After M3, before the pilot: W4 Thu 4 Feb (07 CHA-45a, an M4 issue) | The study commit and its CI-built VSIX, with the VSIX SHA-256. The pilot and every session use this build (07 DL-18); any later change to `src/` that would change it is a logged deviation with a new VSIX (5.2) |
| `study-protocol-frozen` | After the pilot (5.9) and before the first real session: W4 Fri 5 Feb (07 CHA-45b, an M4 issue) | This document as amended by the changes 5.9 allows; the peer-set files after pilot wording fixes, and their hashes; the time cap and set size; the sequence assignments and seeds; `eval/study_analysis.ts`; targets T1–T3; the study materials (5.6); the study environment (5.2): VS Code version, `eval/study/settings.json`, and the `study-v1` VSIX hash |

Anything decided after the relevant tag is labelled *post hoc* in the report.

**Added in Week 4 (07 DL-34, F11; proposed, for the student to confirm).** The VSIX is frozen at `study-v1`. The evaluation tooling, `eval/study_*.ts` and `eval/study/protocol.json`, may still change after the pilot until `study-protocol-frozen`, as 07 section 7 allows for evaluation tooling. The `block_start`, `resume` and `chat_start` records name the commit the tools were built from (a `-dirty` suffix marks uncommitted changes under `eval/` or `src/`), and the `analyse` output names it too, so each session file shows which tools produced it. `eval/study/protocol.json` is the frozen file: the cap, the seeds, the sets and their SHA-256, and the assignments. The peer sets stay in the git-ignored `eval/study/private/` until after the last session, and only their hashes are committed at `study-protocol-frozen` (3.7; Q-S3 b): the repository is public and participants are classmates. The question-schema test is run locally by copying them into `eval/questions/` without committing.

### 6.2 Primary endpoint

- **Per answer:** `t = submit - display` if the score is 2. Otherwise `t = cap`, meaning the answer is censored.
- **Per participant *p* and condition *c*:** `T_pc` = the median of *t* over that block's scored questions.
- **Relative reduction:** `R_p = 1 - T_p,CHA / T_p,IG`.
- **Primary statistic:** the median of `R_p` across participants, with a 95% bootstrap interval.

**Secondary peer-study outcomes.**

- The same statistic for CHA vs LN and for LN vs IG.
- Accuracy `A_pc` = mean score / 2, with paired differences.
- Confident-wrong rate per condition, pooled: answers scored 0 with confidence 4 or 5, divided by all answers.
- Accuracy per question type.
- Ownership-question accuracy (RQ4, H4c).
- Perceived vs measured speed: the number of participants whose fastest-ranked setup in F1 was also their measured fastest.

### 6.3 Uncertainty

- **Peer study:** resample participants with replacement, 10,000 times (proposed), and report the percentile 95% interval with the seed. With n = 6–10 the bootstrap distribution is coarse, and the intervals are unstable. They describe uncertainty; they are not significance tests.
- **Automated metrics:** resample questions. Claim-level rates are resampled by question, because claims within one question are correlated.

### 6.4 No significance over-claiming

- No hypothesis tests or p-values are planned for the peer study. If any exploratory test is run, it is labelled exploratory and never headlined.
- An interval that excludes zero is described as "consistent with a difference in this sample", never as "significant" or "proven".
- GILT, with 32 participants, still found no significant difference in completion time (−9.10 s, SE 57.26) ([Nam et al.](https://arxiv.org/html/2307.08177v3)). A study with 10 or fewer participants cannot reliably detect modest effects.
- Counts appear next to medians, e.g. "5 of 6 participants were faster with CHA".
- There is **one primary comparison** (CHA vs IG time). Everything else is secondary or descriptive.

### 6.5 Timeouts and censoring

- Wrong answers, skips and timeouts are censored at the cap, as in 6.2. This is conservative: it pulls both conditions towards the cap and shrinks the difference between them.
- **Sensitivity analyses:** (a) times over correct answers only; (b) treating a score of 1 or more as correct.
- **Cumulative table** (replaces v1's figure): the share of questions answered correctly by each 30-second step up to the cap (proposed), per condition. A censored answer never counts as correct.

### 6.6 Exclusion rules (fixed now)

**Participant level.**

1. A screening failure discovered later (e.g. the participant had read the repository): excluded entirely.
2. A forbidden tool was used (web search, another AI tool or another extension): that block is excluded.
3. A technical failure blocks the assigned tool for more than 5 minutes in a block (proposed): that block is excluded.
4. Withdrawal: all of that participant's data are deleted and never analysed.
5. Fewer than 2 valid blocks: excluded from paired analyses, and reported descriptively.

A participant with one excluded block still counts in the comparisons that do not involve that block.

**Question level.**

6. A gold answer found to be wrong after the study: the question is removed from every condition for every participant, and the removal is reported.
7. Pilot data are never analysed.

There are no other exclusions; outlier removal, for example, is not allowed. The report lists every exclusion with its reason.

*As built (Week 4, 07 CHA-45b):* exclusions are given to `study_analysis.js analyse` as an `exclusions.json` of participants (rule 1), blocks (rules 2 and 3) and questions (rule 6). An entry that matches no key row, or an unknown kind, is refused (`bad_exclusions`), so a typo cannot leave an exclusion listed but not applied; this section does not say how a bad exclusion is handled, so refusal was chosen. Pilot rows are refused (rule 7).

### 6.7 Automated metrics

- Rates are reported with numerator and denominator, a bootstrap interval over questions, and the min–max across the 3 repetitions (4.1; run 1 only if 07's rung 14 fires).
- Conditions are compared as differences with intervals, not with tests.
- Contamination analysis: *M* and *B_r* (4.2, metric 11) from the control set's single run (07 CHA-44b), read with the C1 rules in 9.2.
- FR-19 rule: import-graph expansion stays on only if graded accuracy does not drop on the evaluation set (proposed in 03).
- Local-provider results, which exist only if 07 CHA-55 is pulled back, go in a separate table and are never pooled with cloud results.
- PetClinic numbers are reported only as development numbers.

---

## 7. Threats to validity

| Type | Threat | Effect | Mitigation | Residual |
|---|---|---|---|---|
| Internal | **Learning and carry-over.** All three blocks use one module | Later blocks look faster, whatever the condition | One sub-area per set; all six orders used; a table of time by position | Some general learning about the module remains |
| Internal | **Set difficulty differs** | Confounds the condition effect | Verifier-time matching; each condition paired with each set equally often; accuracy by set reported | Matching uses one verifier's times |
| Internal | **Experimenter bias.** The builder writes the questions, runs the sessions, grades, analyses and runs the C2 comparison | Choices may favour CHA | Questions written before CHA runs on the module; an independent verifier; scripted facilitation; blind grading with a second grader; frozen plan and judge; every deviation and all anonymised data published; C2 limited to counts of observed behaviour | Substantial; stated plainly in the report |
| Internal | **Demand characteristics.** Participants know the builder made CHA | Extra effort or kinder ratings for CHA | Objective measures are primary; questionnaire items are treated as weak evidence | Unavoidable without a blind facilitator |
| Internal | **Unequal familiarity.** IG's search and an LLM chat are familiar kinds of tool; CHA's views are new to everyone | Learning cost biases against CHA | Equal 5-minute training and a practice question per condition | Favours the familiar tools |
| Internal | **UI novelty effect.** A new extension UI can draw extra attention, care or trust, or extra exploration time | Could bias CHA's times and ratings in either direction | Objective time and accuracy are primary; confident-wrong rate (T3); time by position; within the CHA block, the first half of questions is compared with the second half descriptively | One session cannot separate novelty from the tool's effect |
| Internal | **VS Code familiarity differs between participants** | People who rarely use VS Code are slower in every condition, and may find CHA's views harder or easier than others do | Inclusion requires some VS Code use; a familiarity band is recorded; a practice question per block; within-subjects comparison; results shown by band as counts only, with no subgroup inference | Moderate with n ≤ 10 |
| Internal | **Carry-over through the environment.** Search history, shell history, recent files or Ask-view questions from earlier sessions | Later participants get hints | Reset from frozen copies before every session (5.2); checklist signed off in the session log | Small |
| Internal | **LN depends on pasting** | LN's results vary with how much participants paste | Paste counts logged and reported | Definitional; see construct validity |
| Construct | **LN is not an ordinary chat assistant.** Replies are forced into a one-field JSON schema, the history is sent as one prompt string, and the chat runs in a terminal tab rather than a chat panel (5.2) | LN may behave differently from chat tools participants know, in either direction | Same model ID and temperature as CHA; plain-text display; the pilot checks the loop | Remains; stated in the report |
| Internal | **Cross-talk** between participants | Later participants know the questions | Debrief request; sessions held within a few days | Cannot be verified |
| Internal | **Fatigue** in a 2-hour session | Third blocks are slower | Breaks; position balanced across conditions | Small |
| Internal, construct | **Memorisation.** Popular repositories are likely in training data | Inflates `no_retrieval` and possibly CHA scores | Measured since v2.2, not only mitigated: the control set on public post-cutoff code (C1; 2.3; 07 CHA-44a, CHA-44b) gives the no-retrieval floor, *M* and *B_r*. Also: PetClinic never headlined; recent-commit questions. StackRepoQA saw post-cutoff drops ([StackRepoQA](https://arxiv.org/html/2603.26567v1)) | The cutoff date must be found (TQ-08), or the coarser release-date fallback used. If C1 does not run, the confound is stated (07 R-11) |
| Construct, conclusion | **The control comparison has its own confounds.** The control repository differs from the evaluation module in domain, size and difficulty. Its 15 questions are written in W6 by the builder, who by then knows which questions CHA handles well. Its 3 unanswerable questions give tiny refusal denominators | *M* and *B_r* mix memorisation with differences between repositories and question sets, and their intervals are wide | Same writing rules, type mix and blind verification as the evaluation set (section 3); questions written before any CHA output on the control repository exists (3.7); blind grading with the frozen rubric; counts and intervals; descriptive reading only, fixed in advance (9.2) | High for any precise estimate. C1 bounds the confound; it does not remove it |
| External | **Students, not professionals** | Effects may differ for practitioners. In Xia et al., the least-experienced quarter of developers spent 66.37% of their time on comprehension, against 44.43% for the most experienced ([Xia et al.](https://soarsmu.github.io/papers/2018/Xia2018ProgramComprehension.pdf)). In GILT, professionals benefited (+0.57, p<0.05) while students' gain was not significant (+0.29); GILT's professional group was mostly researchers (13 of 16) ([Nam et al.](https://arxiv.org/html/2307.08177v3)) | Describe the sample in bands; call the result "early evidence"; recommend practitioner replication (A-02 in 03) | High |
| External | **One module of one public Java repository**, not client code | Limited transfer (A-01) | Report module statistics; make no general claims | High |
| External | **One editor, one version, one machine** | Results may not carry over to other editors or setups | Record the VS Code version, VSIX hash and machine; make no claim about other editors | Moderate |
| External | **One model at one date** | Model IDs change often ([Gemini models](https://aistudio.google.com/docs/models)) | Record model IDs, provider tier and dates | Results age |
| Construct | **C2 is a snapshot, not a benchmark.** One unblinded run per question, by the builder, on assistants that change often: the Chat Participant API is deprecated ([Chat Participant API guide](https://code.visualstudio.com/api/extension-guides/ai/chat)), Amazon Q's IDE plugins reach end of support on 30 April 2027 ([Marketplace: Amazon Q](https://marketplace.visualstudio.com/items?itemName=AmazonWebServices.amazon-q-vscode)) and Tabnine's plugin takes no new users ([Marketplace: Tabnine](https://marketplace.visualstudio.com/items?itemName=TabNine.tabnine-vscode)) | Observations may not hold for other versions, questions or settings | Observed behaviour only, with version and date; counts, no rankings; never used for a target (4.9) | High for any general statement, which is why none is made |
| Construct | **Short questions are not ramp-up.** Interviewees in Zhou and Mockus estimated 2–6 months to become productive on small and medium projects and about 12 months on large ones ([authors' slides](https://web.eecs.utk.edu/~audris/papers/fluency-slides.pdf), interview estimates; the paper itself was unreachable, so its wording is unverified) | Speed on questions is not speed of onboarding | Claims are limited to answering questions; trace and impact questions are included; results are given per type | High |
| Construct | **Validity is not support** | The validator proves a quote exists, not that it supports the claim. NLI checkers cannot detect partial support ([ALCE](https://arxiv.org/html/2305.14627v2)) | Human support labels; validity is never reported as accuracy | Support is sampled, not total |
| Construct | **DOA as ownership gold** | It misses social and review knowledge: in symfony, one truck-factor developer ranked only 22nd by commits ([Ferreira et al.](https://homepages.dcc.ufmg.br/~mtov/pub/2017-icpc.pdf)) | Label the gold as "DOA authors"; give partial credit to other contributors | The construct is narrow |
| Construct | **Perceived vs measured speed** | In METR's study, 16 experienced developers worked on large, mature repositories they had contributed to for years. With early-2025 AI tools they took 19% longer, though they had forecast a 24% speed-up and afterwards still believed they were 20% faster ([METR](https://metr.org/blog/2025-07-10-early-2025-ai-experienced-os-dev-study/)). That is the opposite condition (familiar code), so it says nothing direct about unfamiliar code in either direction. The page now marks these results as out of date and points to a February 2026 update, which the notes did not read | Time is measured objectively; F1 rankings are compared with measured times; self-reported speed is never used as evidence | None for the measure |
| Construct | **Over-trust in AI answers** | Participants given an AI assistant wrote less secure code and were more likely to believe it was secure ([Perry et al.](https://arxiv.org/abs/2211.03622)) | Confident-wrong rate (T3) | |
| Construct | **Judge construct** | LLM judges may be unreliable ([SWD-Bench](https://arxiv.org/abs/2604.06793), abstract) | Kappa gate; judge prompt frozen before validation (4.3) | |
| Conclusion | **n ≤ 10** | Wide intervals; chance findings | Descriptive analysis; one primary comparison; counts shown | High |
| Conclusion | **Small denominators** (10 unanswerable evaluation questions; 3 on the control set) | Each refusal moves the rate by 10 points (about 33 on the control set) | Counts reported next to rates; control-set refusals as counts only (3.8) | |
| Conclusion | **Censoring at the cap** | Differences shrink | Sensitivity analyses (6.5) | |
| Conclusion | **Grader reliability** | Noisy accuracy scores | Kappa rule and regrading (5.10) | |
| Conclusion | **Run-to-run variance** of the model | A single run may mislead | 3 repetitions (4.1) | |

---

## 8. Ethics and consent

### 8.1 Principles and the faculty check

- **Voluntary and informed.** Participation is voluntary, consent comes first, and participants can withdraw at any time.
- **No deception.** The information sheet says that the student built CHA.
- **Minimal data.** Only what the analysis needs, in coarse bands, under anonymised IDs (S01, S02, and so on).
- **Ask your faculty guide before Week 0 (07 CHA-01)**, as early as possible, whether institutional ethics approval, or a departmental consent form, is needed for a study with student participants. If it is, follow that process and replace the texts below with the approved versions. v2.1 adds W6, but W3–W5 still have no slack (07, 4.2), so a late answer delays recruitment (W1, Mon 11 – Sat 16 Jan) and the pilot (W4 Fri 5 Feb). Record the date of the answer (no names) in the study log.

### 8.2 Data inventory

| Data | Purpose | Stored where | Retention |
|---|---|---|---|
| Signed consent form (name, signature, S-code) | Proof of consent; withdrawal lookup | Paper, or a separate local file; never in the repository | Destroyed on the deletion date |
| Background bands | Describe the sample | Local, non-synced folder; S-code only | Raw data deleted on the deletion date; aggregated bands published |
| Answers, timestamps, confidence, questionnaire answers | Analysis | Local, non-synced folder | Raw data deleted; anonymised per-participant rows under S-codes published |
| `study_chat.ts` session text (LN messages and replies) | Count queries and pastes; diagnose failures | Local | Deleted on the deletion date; only counts published. Never recorded as cassettes or committed |
| The session's copy of CHA's index (its `qa_log` holds the questions typed into the Ask view) | Count CHA asks; diagnose failures | Local, set aside after each session | Counts extracted after the session; the copy is deleted on the deletion date |
| Facilitator deviation notes | Exclusion decisions | Local | Deleted; a summary published |

*Folders as built (Week 4, F11; proposed):* session files, grading sheets, keys and graded copies live in `eval/study/data/` (sheets by default in `eval/study/data/grading/`), and the peer sets in `eval/study/private/`; both folders are git-ignored, and the tools refuse to write sheets anywhere else inside the checkout. Only the text-free `analyse --out` JSON (no answer, evidence or chat text) may be committed.

**Not collected:** names in data files, e-mail addresses, audio, video, screen recordings, academic grades, or demographics beyond the bands above. The IDE-assistant comparison (4.9) involves no participants and no participant data.

**Model provider.** In LN and CHA, text that participants type is sent to the Gemini API. For the unpaid tier, the terms say that content may be used to improve Google's products, that human reviewers may read it, and that users should not submit sensitive, confidential or personal information ([Gemini API terms](https://aistudio.google.com/docs/terms), via WebFetch summary). This has three consequences:

- the information sheet asks participants never to type personal information;
- only public code is used;
- the student never pastes raw study data into an LLM service, for analysis or anything else.

### 8.3 Participant information sheet (text to print)

> **Answering questions about unfamiliar code: an educational student study**
>
> **What is this?** I am a B.Tech computer science student doing an educational, non-commercial project. I built a tool called CHA, an extension for the VS Code editor, that answers questions about a code repository and shows the exact lines it relies on. I want to measure whether it helps people find correct answers in code they have never seen, compared with ordinary tools. This study tests the tools, not you.
>
> **What will you do?** One session of about 2 hours on my laptop, in VS Code, with two breaks. You will answer three short sets of questions (6–8 each) about one module of a public open-source Java project. Each set uses a different setup: (1) VS Code's own search, with grep and git in its terminal; (2) the same plus a general AI chat in the terminal; (3) the same plus the CHA extension. You get 5 minutes of training before each setup. Each question has a time limit of a few minutes. You will rate your confidence and fill in short questionnaires.
>
> **What is recorded?** Your answers, how long each took, your confidence ratings, your questionnaire answers, the text you type into the AI chat and into CHA, and your year of study and experience (including how often you use VS Code) in broad bands. Nothing is audio- or video-recorded. Your name appears only on the consent form, which is kept apart from the data. Your data are stored under a code such as S04.
>
> **Where does your typed text go?** In setups 2 and 3, what you type is sent to Google's Gemini API. Under the free tier, Google may use it to improve its products, and human reviewers may read it. Please type only questions about the code, never personal information.
>
> **What will be published?** The project report and its public code repository will include anonymised results: per-participant times, scores and ratings under codes such as S04, and short paraphrased comments. Nothing will include your name or details that identify you.
>
> **Is it voluntary?** Yes. You can decline, skip any question, or stop at any time, without giving a reason and without any consequence. Taking part, or not, has no effect on grades or on anything else.
>
> **Withdrawing later.** Until [analysis-freeze date], tell me your name or code and I will delete all your data. After that date, your anonymised results are part of the analysis and stay in the report, and they cannot be traced back to you.
>
> **Risks and benefits.** No risk beyond mild tiredness; you can take a break at any time. There is no payment. You may learn about a real code base and about AI tools.
>
> **Deletion.** All raw data (consent forms, session files, chat logs and session copies of the tool's index) will be deleted by [deletion date: no later than four weeks after the final evaluation milestone, proposed].
>
> **Questions or concerns:** [student contact, on the printed sheet only]. Faculty guide: [name and contact, on the printed sheet only].
>
> **Please do not discuss the questions** with anyone until the study ends, so that later participants start fresh.

### 8.4 Consent form (text to print)

> **Consent form: Answering questions about unfamiliar code** (educational student project)
> Information sheet version: ___ · Participant code: S___
> Please tick each statement you agree with.
>
> - [ ] I have read the information sheet and have had the chance to ask questions.
> - [ ] I am 18 or older.
> - [ ] I understand that taking part is voluntary, and that I can skip any question or stop at any time without giving a reason.
> - [ ] I understand that I can ask for my data to be deleted until [analysis-freeze date], and that after that my anonymised results stay in the report.
> - [ ] I agree that my answers, timings, ratings and typed tool queries are recorded under my participant code.
> - [ ] I understand that text I type in setups 2 and 3 is sent to Google's Gemini API, and I will not type personal information.
> - [ ] I agree that anonymised results under my code may be published in the project report and its public repository.
> - [ ] I confirm that I have not read the source code of [evaluation repository] before today.
>
> Name: __________ Signature: __________ Date: __________
> Student researcher signature: __________ Date: __________

### 8.5 Withdrawal and deletion

- **During a session:** stop immediately, delete that session's files (including its index copy), and keep the consent form only as a record of withdrawal.
- **After a session, until the analysis-freeze date:** delete every row with that S-code, and record the withdrawal (code only) in the study log.
- **After the last session:** revoke the study API key (5.2).
- **On the deletion date:** delete the raw data, the logs, the session index copies and the consent forms (or shred the paper copies), and record the deletion date in the report.

---

## 9. Proposed targets and decision rules

### 9.1 Targets

Every value below is a design choice. None is a sourced fact. Targets from 03 are restated here, and this table is the authoritative version. The values are unchanged from v1.

| ID | RQ | Metric (section) | Target | Origin |
|---|---|---|---|---|
| T1 | RQ1 | Median relative reduction in time to correct answer, CHA vs IG (6.2) | **Proposed target (assumption):** at least 25% | Earlier report, section 7 |
| T2 | RQ1 | Accuracy, CHA minus IG: median paired difference on a 0–1 scale | **Proposed target (assumption):** at least −0.05 (a non-inferiority margin) | Earlier report ("no worse"); the margin is added here |
| T3 | RQ1 | Confident-wrong rate, pooled, CHA vs IG | **Proposed target (assumption):** CHA no more than 5 percentage points above IG | Earlier report, section 7 ("no higher"); the 5-percentage-point margin is added here (proposed) |
| T4 | RQ2 | Raw citation validity on the evaluation set, citation level (4.2, metric 1) | **Proposed target (assumption):** at least 90% | NFR-12 |
| T5 | RQ2 | Citation support on the 50-answer sample | **Proposed target (assumption):** at least 90% | NFR-14 |
| T6 | RQ2 | Judge–human kappa at *t* = 0.5, on at least 30 answers | **Proposed target (assumption):** kappa at least 0.6 before judge scores are used | FR-38 |
| T7 | RQ3 | Correct refusal on the evaluation set | **Proposed target (assumption):** at least 80% | NFR-13 |
| T8 | RQ3 | False refusal on the evaluation set | **Proposed target (assumption):** at most 10% | NFR-13 |
| T9 | RQ4 | Repository truck factor vs the aserg-ufmg tool (PetClinic and the evaluation repository) | **Proposed target (assumption):** equal, or every difference explained by a named cause | FR-14 |
| T10 | RQ4 | Manual DOA check on 20 files | **Proposed target (assumption):** at least 90% exact author-set match | This plan |
| T11 | RQ4 | Ownership-question accuracy in the peer study, CHA vs IG | **Proposed target (assumption):** CHA at least equal to IG | This plan |
| T12 | RQ5 | Synthetic edits: precision, recall and reason accuracy | **Proposed target (assumption):** 100% for each (any miss is a bug) | This plan |
| T13 | RQ5 | Replayed history: precision against human gold | **Proposed target (assumption):** at least 80%; recall reported without a target (known ceiling) | This plan |
| T14 | RQ6 | Latency with the cloud provider on the evaluation set | **Proposed target (assumption):** p50 at most 10 s and p95 at most 30 s | NFR-01 |
| T15 | RQ6 | Indexing time for the evaluation module | **Proposed target (assumption):** at most 30 minutes | NFR-02 |
| T16 | RQ6 | Prompts within the 12,000-token budget (`cha.maxInputTokens`) | **Proposed target (assumption):** 100%; cost per question reported without a target | NFR-03 |
| T17 | RQ7 | Pack summary claims rated correct | **Proposed target (assumption):** at least 80% | This plan |
| T18 | RQ7 | Open questions rated both specific and worth asking | **Proposed target (assumption):** at least 70% | This plan |
| T19 | Method | Grader agreement (kappa on 0/1/2) on at least 20% of rows | **Proposed target (assumption):** kappa at least 0.6, otherwise regrade | This plan |

These have **no target** and are reported only: C1 (memorisation gap and retrieval benefit, read with the rules in 9.2), C2 (IDE-assistant observations), fact recall, the vector-scan footprint on the evaluation module (metric 17), the benchmark subsets, CardDemo, local-provider results (Not run unless 07 CHA-55 is pulled back), and G8 open-question counts.

### 9.2 Decision rules

The rules are applied in this order to the frozen targets. All counts and thresholds in these rules are proposed.

| Order | Outcome | Rule |
|---|---|---|
| 1 | **Incomplete** | Fewer than 6 valid peer-study participants. No RQ1 verdict is given; the automated results are reported alone. This is never called a success. A valid participant has valid CHA and IG blocks, the blocks of the primary comparison (Week 4, Q-S7 a, proposed; the analysis script applies it) |
| 2 | **Failure** | Median `R_p` is 0 or below, **or** T2 is missed (accuracy worse), **or** T3 is missed (more confident-wrong answers) |
| 3 | **Success** | T1 is met **and** the 95% bootstrap interval for the median `R_p` lies entirely above 0, **and** T2 and T3 are met, **and** at least three of T4, T5, T7 and T8 are met |
| 4 | **Partial** | Anything else: for example, CHA is faster but below 25% or the interval includes 0, or RQ1 succeeds but fewer than three of the G1 targets are met |

- Each secondary target is marked **Met**, **Missed** (with its cause) or **Not run** (with the reason).
- Secondary results can never upgrade the overall outcome. C1 and C2 never affect the outcome.
- Specific secondary rules:
  - If T6 fails, judge scores are not used.
  - If T19 fails, everything is regraded before analysis.
  - FR-19 expansion is kept only if accuracy does not drop.

**C1 reading rules (v2.2; proposed, and frozen with `eval-v1-frozen`, before any control data exist).** C1 has no target. The reading uses metric 11 (graded accuracy) from the control set's single blind-graded run (07 CHA-44b); fact recall is reported alongside, with no reading. Point estimates decide the reading. Bootstrap intervals over questions (6.3) and counts are reported next to them, and with 15 control questions they are wide.

| Reading | Rule | What the report says |
|---|---|---|
| Consistent with C1 | `M > 0` **and** `B_control > B_eval` | Both values with intervals: "in this sample, the no-retrieval baseline scored __ lower on post-cutoff code, and CHA's advantage over it was __ larger there". An interval that excludes zero is "consistent with a difference in this sample" (6.4) |
| Partly consistent | Exactly one of `M > 0` and `B_control > B_eval` holds | Both values, and which half of C1 held |
| Not consistent | `M <= 0` **and** `B_control <= B_eval` | No memorisation effect was detected on this control set. This does not show that memorisation is absent (n = 15; repository differences, section 7) |
| Not run | Rung 16 fired, no repository qualified under option B, or no verified set existed by W6 Saturday | The memorisation confound (07 R-11) is stated in the summary, next to the automated results |

- No evaluation-set result is adjusted or corrected by *M*. *M* and *B_r* are reported next to the evaluation-set accuracy of `cha` and `no_retrieval`.
- If `M > 0`, the report states that `no_retrieval`'s evaluation-set accuracy is probably inflated by memorisation, and that CHA's may be too.

### 9.3 How each outcome will be reported

- **Success.** Use this sentence, filled in: *"In a counterbalanced study in VS Code with n = __ student participants on one module of __ at commit __, the median time to a correct answer was __% lower with the CHA extension than with VS Code's built-in search plus grep and git (95% bootstrap interval __ to __), and accuracy was __. This is early evidence from students on one module, not a general result."* Also report every secondary target's status, and the failure analysis below, because something always fails.
- **Partial.** The same sentence, followed by which targets were missed, the likely causes taken from the stage timings and validation reasons in `qa_log`, and what would change next.
- **Failure.** State the failure in the first line of the report's summary and in the README results section. Analyse its causes by stage: retrieval miss, generation error, validator false rejection, or usability. A rerun with changed questions or prompts is a **new study** with a new frozen plan, never presented as the same one.
- **Incomplete.** Say why the study did not reach 6 participants, and what the automated results do and do not show.

---

## 10. Final evaluation report template

The report is committed as `eval/report.md` (proposed name) and linked from [README.md](../README.md).

~~~markdown
# CHA evaluation report

## 1. Summary (at most 8 lines)
Outcome under the 05 decision rules: Success / Partial / Failure / Incomplete.
n participants; repository, module and pinned SHA; dates; model IDs; provider tier.

## 2. What was evaluated
CHA commit SHA; study VSIX SHA-256; VS Code version; Node version for the CLI;
configuration (model IDs, embedding dimension, token budget); price table and its date;
machine (CPU, RAM); the tags (`eval-v1-frozen`, `control-v1-frozen`,
`judge-v1-frozen`, `study-v1`, `study-protocol-frozen`).

## 3. Deviations from 05_Evaluation_Plan.md
| Planned | Actual | Reason | Effect on results |

## 4. Datasets
| Set | File and version | SHA-256 | Size | Type mix | Answerable / unanswerable |
Verification agreement on first pass. Questions dropped, with reasons.
Control set: repository and pinned SHA; cutoff source (documented cutoff, TQ-08, or the
release-date fallback), its date and the margin; or Not run, with the reason.

## 5. RQ1: speed and accuracy (peer study)
- Table 1: per-participant T_pc and accuracy, by condition, with sequence, position and VS Code familiarity band.
- Table 2: cumulative share answered correctly at each 30-second step, by condition (05, 6.5).
- Table 3: median R_p with 95% bootstrap interval; count of participants faster with CHA.
- Table 4: accuracy by question type and condition; ownership accuracy (RQ4, H4c).
- Table 5: confident-wrong counts and rates by condition.
- Table 6: perceived (F1) vs measured fastest setup.
- Order, set and novelty checks: time by position; accuracy by set; first vs second half of the CHA block.
- Exclusions, with reasons.

## 6. RQ2: citation validity and support
- Table 7: raw validity by condition, citation level and claim level (micro and macro), with counts per failure reason.
- Table 8: citation support on the 50-answer sample (supports / partial / no), with grader kappa.
- Table 9: judge vs human confusion table, kappa at t = 0.5 and 0.7, judge failures, usable/unusable verdict.
  Judge scores appear only if usable.

## 7. RQ3: refusal
- Table 10: answerable/unanswerable x answered/refused, for cha, no_retrieval and refusal_off.
  For no_retrieval and refusal_off, model refusals and validator-only refusals
  (no_valid_claims) in separate columns (05, 4.2, metric 4).

## 8. Baselines, ablations and memorisation
- Table 11: every condition x {hit rate at 8, raw validity, accuracy, CRR, FRR, fact recall}, with intervals and min-max over 3 runs.
- Table 12: memorisation gap M and retrieval benefit B_r for the evaluation and control repositories,
  with counts and intervals, and the C1 reading under 05, 9.2 (or Not run, with the reason).

## 9. RQ4: knowledge risk
- Table 13: truck factor, CHA vs reference tool, per repository: values, Jaccard, cause of each difference.
- Table 14: manual DOA check on 20 files.
- Warnings fired, and whether each was justified.

## 10. RQ5: freshness
- Table 15: synthetic-edit confusion matrix and reason accuracy.
- Table 16: replay precision and estimated recall; examples of misses (semantic drift).

## 11. RQ6: cost, latency, indexing, vector scan
- Table 17: p50/p95 per stage for the cloud provider; a local column, never pooled, only if 07 CHA-55
  was pulled back. Otherwise: SEC-02 Not built (07 DL-22), and the local rerun Not run.
- Table 18: mean and p95 cost per question, with the price table used.
- Table 19: indexing duration per stage (headless and extension-side), and file and chunk counts.
- Table 20: vector-scan memory and query time on the evaluation module (metric 17).

## 12. RQ7: handover packs
- Table 21: pack review results (claims, dependencies, risk rows, open questions); reviewer kappa.
- Table 22: open questions per module, by source and status (G8, descriptive).

## 13. IDE-assistant comparison (C2; observed behaviour only)
- Table 23: per assistant, version and date: counts of evidence forms, cited locations that exist
  at the SHA, and refusal behaviour on unanswerable questions; CHA's run-1 answers alongside.
  No rates, scores or rankings.

## 14. Exploratory results (each clearly labelled)
SWE-QA and/or DeepCodeBench subsets, with comparability caveats; CardDemo (if run).

## 15. Failure analysis
At least 10 worst cases (proposed), each tagged with its stage:
retrieval miss / generation error / validator false rejection / unsupported but valid citation / usability.

## 16. Threats to validity as they played out

## 17. What I would change next

## 18. Reproducibility
Commands; cassette hashes; seeds; how to regenerate every table from qa_log and the grade CSVs.

## Appendix
Rubric; judge prompt; questionnaire; information sheet version; grader-agreement details;
sequence assignments; study settings file.
~~~

**Rules for the report.**

1. **Report negative results as prominently as positive ones:** missed targets, failed ablations, COBOL parsing gaps, memorisation effects and low citation support.
2. Every number comes with its *n* and denominator.
3. No p-values in the headline.
4. Local and cloud results are never pooled.
5. Judge scores appear only with kappa.
6. PetClinic numbers are never headline results.
7. Everything decided after the freeze is labelled *post hoc*.
8. Novelty wording for G1 stays conditional until RepoEviAgent ([arXiv 2611.31873](https://arxiv.org/pdf/2611.31873), snippet only) has been read (TQ-01).
9. C2 observations are reported as counts per assistant with version and date, never as rankings or accuracy rates.

---

## 11. Evaluation schedule aligned to milestones

[07_Project_Plan_and_Roadmap.md](07_Project_Plan_and_Roadmap.md) is authoritative for dates and for the week in which each issue lands. Issue IDs are carried over from v1 and never renumbered; the C2 comparison is 07 CHA-91. This table follows 07 v2.2's weeks and example dates (unchanged from v2.1) (start Monday 4 January 2027; M5 on Sat 20 February 2027) and 03's milestone content (section 7), and lists only the evaluation work. Sundays are rest days.

| When (example dates) | Milestone | Evaluation tasks (07 issue) | Outputs |
|---|---|---|---|
| Pre-W0 (Mon 28 Dec – Sat 2 Jan) | M0 (pre-W0) | Ask the faculty guide the ethics question (CHA-01). Read RepoEviAgent for the G1 wording (TQ-01, CHA-10; section 10, rule 8) | Ethics answer and TQ-01 outcome in 07's Appendix A |
| W0 (Mon 4 – Thu 7 Jan, plus the Fri 8 half-day) | M0 (Fri 8 Jan) | If the ethics answer requires approval, submit it with the texts in 8.3–8.4 (CHA-01; 07 R-19). Pin PetClinic and draft 15 of the 30 development questions (CHA-09) | 15 draft questions; approval submitted if needed |
| W1 (Mon 11 – Sat 16 Jan) | M1 (Sat 16 Jan) | Send the recruitment invitation with the texts in 8.3–8.4 once the ethics answer allows; collect availability for W4 Saturday and W5 Monday–Tuesday; book the verifier (W3 Thu–Fri and W4 Mon–Wed), the pilot participant (W4 Fri), the second grader (W6 Mon–Tue), two pack reviewers (W6 Mon–Wed), a control-set verifier (W6 Wed–Thu; the evaluation-set verifier if available, proposed) and one spare (CHA-31). Retrieve-only hit rate at 8 with `cha ask --retrieve-only` on the questions drafted so far, hybrid ranking (CHA-20) | Hit-rate table; recruitment list (codes only); helpers booked |
| W2 (Mon 18 – Sat 23 Jan) | **M2** (minimum viable cut, CLI; Sat 23 Jan) | Hand-check DOA on 5 fixture files (CHA-22). Add the question-file schema test, finish the 30 development questions, record their cassettes with `CHA_LLM_MODE=record`, and record the first validity, refusal, token and latency numbers (CHA-32). CI evaluation green on replay (CHA-33) | M2 numbers in `eval/results/`; committed development-set cassettes |
| W3 (Mon 25 – Sat 30 Jan) | **M3** (extension v1; gate about Wed 3 Feb, in W4) | In this order: (1) Day 1: choose the evaluation module and index it headless with the index prefix (CHA-34; 2.2). (2) Write evaluation questions 1–40 in VS Code with CHA disabled, under 3.7 rule 3 (CHA-42a, CHA-42b); the verifier answers them blind on Thu–Fri 28–29 Jan (07 CHA-31). (3) Draft `eval/rubric.md`, tag `eval-v1-frozen`, then the **automated baselines** by Sat 30 Jan: live run 1 of `cha` and `no_retrieval` on the evaluation set, plus retrieve-only hit rate at 8 on the development set for the full-text, vector and fused lists (CHA-43). (4) Truck-factor agreement on PetClinic and the evaluation repository, with module output unread until the freeze (CHA-35). Extension v1 work this week uses PetClinic and the fixtures only (3.7 rule 3) | Frozen evaluation set; run 1 results; T9 comparison |
| W4 (Mon 1 – Sat 6 Feb) | M3 gate (Wed 3 Feb); M4 work | Mon–Wed: write peer sets A–C in VS Code with CHA disabled, under 3.7 rule 3, with the verifier's blind solve times (CHA-42c); run 1's answers and module-level risk output stay unread until then. Thu 4 Feb: study tooling and materials (5.2, 5.6, 8.3–8.4), the sequence assignment and the `study-v1` tag (CHA-45a). Fri 5 Feb: the pilot on S1 from `study-v1`, the allowed adjustments, `eval/study_analysis.ts` tested on dummy data, and the `study-protocol-frozen` tag (CHA-45b). Sat 6 Feb: sessions S1–S2, at most two a day (proposed) (CHA-47). Start blind grading of the automated answers (CHA-48a) | Peer sets; `study-v1` and `study-protocol-frozen` tags; pilot notes; first sessions |
| W5 (Mon 8 – Sat 13 Feb) | **M4** (Fri 12 Feb) | Mon–Tue 8–9 Feb: sessions S3–S6, reaching at least 6 participants (CHA-47); participants 7–10 only if pulled back (CHA-67). Finish grading the automated answers (CHA-48a). Wed–Fri: the G3/G4 build, which is not evaluation work (07 CHA-38 to CHA-41, CHA-88, CHA-89), produces the packs and the recheck that 4.5 and 4.8 measure in W6. Fri 12 Feb: live run 2 of `cha` and `no_retrieval` (CHA-64, restored). Sat 13 Feb: support labels on the 50-answer sample (CHA-49); live run 3 when the free-tier quota allows (CHA-64) | Six sessions, or the shortfall stated; run-1 grades; support labels; runs 2–3 results |
| W6 (Mon 15 – Sat 20 Feb) | **M5** (Sat 20 Feb) | Mon–Tue 15–16 Feb, protected work first: session grading with the second grader, kappa before discussion, then analysis with the frozen script (CHA-48b); final system metrics: latency, cost, indexing and the vector scan (CHA-50); IDE-assistant comparison (C2, CHA-91). Then synthetic-edit freshness, T12 (CHA-62), and the start of replayed-history freshness (CHA-66). Wed–Thu 17–18 Feb: T13 labelled (CHA-66); pack review with T17, T18 and reviewer kappa (CHA-51; reviewers scoring Mon–Wed); the control set (CHA-44a): the training cutoff (TQ-08) or the release-date fallback and a public repository under option B (timeboxed at 0.5 h), 15 questions written with CHA disabled, blind answers from the control-set verifier, and `control-v1-frozen` on Thu 18 Feb; `judge-v1-frozen`, then judge validation, T6 (CHA-63); the evaluation report started (CHA-52). Fri 19 Feb, only after `control-v1-frozen`: index the control repository at a pinned SHA as `public`, run `cha` and `no_retrieval`, grade blind and put C1 in the report (CHA-44b). Fri–Sat 19–20 Feb: the evaluation report finished (CHA-52) and the README results section (CHA-53); 07's 3 h buffer (proposed; 4.5 h in v2.1, 07 DL-22) is held on Saturday before the M5 gate. The local-provider rerun (CHA-55) runs only if 07 pulls it back, from the buffer, after the protected work and CHA-44b | `eval/report.md` with every target T1–T19 marked Met, Missed or Not run, C1 read under 9.2 or Not run, and SEC-02 stated as Not built unless CHA-55 was pulled back; the `control-v1-frozen` tag; anonymised data and grade CSVs committed; every item not reached listed as Not run |

W3 carries extension v1 together with the evaluation-set questions, the freeze and the baselines, because question writing cannot start before the module is chosen (2.2); the peer sets follow in W4 (07 CHA-42c). This is the tightest week of the plan. If the verifier's answers arrive late, the freeze and run 1 move to W4 Mon 1 Feb (07 section 7), and the remaining M3 work shifts by the same hours.

W5 and W6 put protected work first (07, section 7). S3–S6 keep their booked W5 Monday–Tuesday slots, ahead of the G3/G4 build. A session that cannot be booked then moves later in W5 or to W6 Monday, and the displaced hours come from 07's buffer first and then from its fire order. In W6, grading, analysis, the final metrics and the IDE comparison come before the G3/G4 metrics, the restored items and the control set.

**Control set (v2.2).** Its questions are verified and frozen before any control run, and no CHA output on the control repository exists before the freeze (2.3; 3.7, rule 3). If the verifier's answers arrive late, CHA-44b moves to Saturday and is paid from 07's buffer; with no verified set by Saturday, C1 is reported as Not run. If CHA-55 is pulled back, it runs after CHA-44b, so the local rerun never displaces a scheduled control set. If rung 16 has fired, though, 07's pull-back order still restores CHA-55 first and the control set only after it (07, section 10).

**Protected items.** 07 section 10 never cuts these. In priority order (unchanged from v2.0):

1. the evaluation set with `cha` and `no_retrieval`, plus grading (T4, T7, T8);
2. peer sets, the pilot, and at least 6 participants (T1–T3);
3. the support sample (T5);
4. truck-factor agreement (T9);
5. the IDE-assistant comparison (C2, CHA-91; 30–60 minutes of hands-on use, 4.9).

If T19 fails, regrading every row (07 CHA-48b) comes before anything below; it is protected (07, section 10).

**Every other evaluation item (v2.2).** 07 owns both orders below. Items scheduled by 07 DL-21 and DL-22 are cut, if 07's trigger rule fires, in 07's fire order (rungs 14, 3, 16, 8, 6, 15, 9, 10, 11, 12, then 13; rung 16 is the control set, in rung 4's former place). Rungs 8 and 6 (07 CHA-37 hotspots, CHA-78 Open Questions tree) are product features with no target here. Unscheduled items run only if 07's pull-back order reaches them: first 07 CHA-55 (rung 4), if the W5 Saturday log shows at least 6 h of buffer left (proposed in 07), then any fired rung, in reverse fire order, then 07 CHA-36 (rung 7), then the evaluation items in the order of the last five rows. 07 (4.2) expects the fire order to cut some scheduled items, because everything fits only if actual hours stay within about 1.03 times the estimates. The Fallback column is therefore what the report states for any item that does not run.

| Item (section) | Target or output | 07 issue and rung | Status in v2.2 | Fallback in the report |
|---|---|---|---|---|
| Live runs 2–3 (4.1) | Min–max over 3 runs for the automated rates | CHA-64; rung 14, fires 1st | Scheduled: W5 Fri 12 and Sat 13 Feb, or when the free-tier quota allows | Run 1 only; "run-to-run variation was not measured" |
| Judge validation (4.3) | T6 | CHA-63; rung 3, fires 2nd | Scheduled: W6 Wed–Thu, after `judge-v1-frozen` | T6 Not run; citation support from human labels only (T5) |
| Control set (2.3) | C1, no target; read with 9.2's rules | CHA-44a, CHA-44b; rung 16, fires 3rd | Scheduled since v2.2 (07 DL-22): CHA-44a W6 Wed–Thu (cutoff, repository, questions, verification, `control-v1-frozen` on Thu 18 Feb); CHA-44b W6 Fri 19 Feb (runs and blind grading) | C1 Not run, with the reason (rung 16, no qualifying repository, or no verifier); the memorisation confound is stated (07 R-11) |
| Replayed-history freshness (4.5 b) | T13 | CHA-66 (a Could); rung 15, fires 6th, cut first within it | Scheduled: W6 Mon–Thu, labelled by Thu 18 Feb | T13 Not run |
| Synthetic-edit freshness (4.5 a) | T12 | CHA-62; rung 15, cut second within it | Scheduled: W6 Mon–Tue | T12 Not run; FR-31 rests on 06's fixture tests |
| Pack review (4.8) | T17, T18, reviewer kappa | CHA-51; rung 15, cut last within it | Scheduled: reviewers W6 Mon–Wed, results by Thu 18 Feb | T17 and T18 Not run |
| G3/G4 features that the metrics need | — | CHA-41, CHA-38, CHA-40, CHA-39; rung 12, fires 10th | Funded: W5 Wed–Fri | Without CHA-41, T12 and T13 are Not run; without CHA-38 or CHA-40, T17 and T18 are Not run; without CHA-39, T18 is Not run. Rungs 9–11 (07 CHA-40 versions, CHA-89, CHA-88) do not block any measurement here |
| Local-provider rerun (4.6) | Separate table, no target | CHA-55; rung 4, applied again at baseline (07 DL-22) | Cut at baseline (07 rung 4, applied again by DL-22); 07's first pull-back item, run in W6 from the buffer after the protected work and CHA-44b | Not run; SEC-02 stated as Not built (07, rung 4) |
| Manual DOA check (4.4) | T10 | CHA-61 | Unscheduled | T10 Not run; DOA rests on T9 and the 5 hand-computed fixture files (07 CHA-22) |
| Participants 7–10 (5.4) | Larger *n* for T1–T3, T11 | CHA-67 | Unscheduled | *n* = 6, or the shortfall stated |
| Ablations and evaluation-only conditions (4.1) | Metrics 9 and 10; evaluation-set retrieval baselines | CHA-65 | Unscheduled; drop-first item | Not run; the development-set retrieval baselines from run 1 (07 CHA-43) only |
| Benchmark subsets (2.4) | Fact recall, no target | CHA-56 | Unscheduled; drop-first item | Not run |
| CardDemo and import-graph expansion (2.5; FR-19) | Exploratory; FR-19 keep-or-drop rule | CHA-58, CHA-57; rung 2 | Cut at baseline | Not attempted |

**Change from v2.0.** v2.0 pulled back the control set, pack review, synthetic-edit freshness, live runs 2–3, the manual DOA check and participants 7–10 first, and the local-provider rerun and the judge last. v2.1 schedules the judge, the local rerun, live runs 2–3 and all four G3/G4 metrics, so they now come before CHA-44, CHA-61 and CHA-67. This reverses v2.0's ranking and follows the student's v2.1 priority (07 DL-21). Replayed-history freshness (CHA-66) leaves v2.0's drop-first list; CHA-65 and CHA-56 stay on it. Every item not run is listed under "Not run" in the report, with its rung or reason.

**Change from v2.1 (07 DL-22).** The control set (CHA-44a, CHA-44b) and the local-provider rerun (CHA-55) swap places. The control set is scheduled in W6 as rung 16, which fires 3rd; the local rerun becomes 07's first pull-back item, so SEC-02 is stated as Not built unless it is pulled back. 07's buffer falls from 8 h to 6.5 h, with 3 h on W6 Saturday.

---

## 12. Sources

Every URL used above. The evidence labels are given where each source is cited.

**User studies and validity**
- Nam et al., GILT, ICSE 2024: https://arxiv.org/html/2307.08177v3
- METR, early-2025 AI study: https://metr.org/blog/2025-07-10-early-2025-ai-experienced-os-dev-study/
- Xia et al., TSE 2018: https://soarsmu.github.io/papers/2018/Xia2018ProgramComprehension.pdf
- Zhou and Mockus, FSE 2010 slides: https://web.eecs.utk.edu/~audris/papers/fluency-slides.pdf
- Perry et al., arXiv 2211.03622: https://arxiv.org/abs/2211.03622

**Benchmarks, judges and citation evaluation**
- SWE-QA, arXiv: https://arxiv.org/abs/2509.14635
- SWE-QA, arXiv HTML v2: https://arxiv.org/html/2509.14635v2
- SWE-QA, ACL Anthology: https://aclanthology.org/2026.findings-acl.402/
- SWE-QA-Bench repository: https://github.com/peng-weihan/SWE-QA-Bench
- Deep Agentic Search for Repository-Level Code QA, arXiv 2608.01507: https://arxiv.org/abs/2608.01507 and https://arxiv.org/pdf/2608.01507
- StackRepoQA, arXiv 2603.26567: https://arxiv.org/html/2603.26567v1
- ALCE, arXiv 2305.14627: https://arxiv.org/html/2305.14627v2
- SWD-Bench, arXiv 2604.06793: https://arxiv.org/abs/2604.06793
- RepoEviAgent, arXiv 2611.31873: https://arxiv.org/pdf/2611.31873
- Qodo blog, DeepCodeBench: https://www.qodo.ai/blog/deepcodebench-real-world-codebase-understanding-by-qa-benchmarking/
- DeepCodeBench dataset: https://huggingface.co/datasets/Qodo/deep_code_bench

**TypeScript evaluation tooling (considered in 4.3)**
- npm deepeval: https://registry.npmjs.org/deepeval
- PyPI ragas: https://pypi.org/pypi/ragas/json
- npm ragas (404): https://registry.npmjs.org/ragas
- npm promptfoo: https://registry.npmjs.org/promptfoo
- promptfoo context-faithfulness: https://github.com/promptfoo/promptfoo/blob/main/site/docs/configuration/expected-outputs/model-graded/context-faithfulness.md
- promptfoo llm-rubric: https://github.com/promptfoo/promptfoo/blob/main/site/docs/configuration/expected-outputs/model-graded/llm-rubric.md
- autoevals README 0.6.2: https://unpkg.com/autoevals@0.6.2/README.md

**VS Code platform and IDE assistants**
- VS Code updates: https://code.visualstudio.com/updates
- Testing Extensions: https://code.visualstudio.com/api/working-with-extensions/testing-extension
- Publishing Extensions: https://code.visualstudio.com/api/working-with-extensions/publishing-extension
- Chat Participant API guide: https://code.visualstudio.com/api/extension-guides/ai/chat
- VS Code docs, workspace context: https://code.visualstudio.com/docs/agents/reference/workspace-context
- GitHub Docs, Copilot Chat in the IDE: https://docs.github.com/en/copilot/how-tos/chat-with-copilot/chat-in-ide
- Marketplace, Gemini Code Assist: https://marketplace.visualstudio.com/items?itemName=Google.geminicodeassist
- Claude Code docs, VS Code: https://code.claude.com/docs/en/vs-code
- Marketplace, Codex: https://marketplace.visualstudio.com/items?itemName=openai.chatgpt
- Marketplace, Amazon Q: https://marketplace.visualstudio.com/items?itemName=AmazonWebServices.amazon-q-vscode
- Marketplace, Tabnine: https://marketplace.visualstudio.com/items?itemName=TabNine.tabnine-vscode

**Truck factor and staleness**
- aserg-ufmg Truck-Factor tool: https://github.com/aserg-ufmg/Truck-Factor
- Avelino et al., ICPC 2016: https://arxiv.org/abs/1604.06766
- Ferreira, Valente, Ferreira, ICPC 2017: https://homepages.dcc.ufmg.br/~mtov/pub/2017-icpc.pdf
- Jabrayilzade et al., Bus Factor in Practice: https://arxiv.org/abs/2202.01523
- Tan, Wagner, Treude, arXiv 2212.01479: https://arxiv.org/abs/2212.01479

**Repositories**
- Spring PetClinic: https://github.com/spring-projects/spring-petclinic
- OpenMRS core: https://github.com/openmrs/openmrs-core
- Apache OFBiz: https://github.com/apache/ofbiz-framework
- AWS CardDemo: https://github.com/aws-samples/aws-mainframe-modernization-carddemo

**Provider and terms**
- Gemini API terms: https://aistudio.google.com/docs/terms
- Gemini API usage policies: https://aistudio.google.com/docs/usage-policies
- Gemini models: https://aistudio.google.com/docs/models
- Gemini pricing: https://aistudio.google.com/docs/pricing
- Gemini rate limits: https://aistudio.google.com/docs/rate-limits
- Ollama structured outputs: https://docs.ollama.com/capabilities/structured-outputs

**Project documents**
- [01_Prior_Art_and_Gap_Analysis.md](01_Prior_Art_and_Gap_Analysis.md) · [02_Discovery_Interview_Guide.md](02_Discovery_Interview_Guide.md) · [03_Software_Requirements_Specification.md](03_Software_Requirements_Specification.md) · [04_Architecture_and_Design.md](04_Architecture_and_Design.md) · [06_Test_Plan.md](06_Test_Plan.md) · [07_Project_Plan_and_Roadmap.md](07_Project_Plan_and_Roadmap.md) · [README.md](../README.md) · [DEVELOPMENT.md](DEVELOPMENT.md) · [00_Industry_Problem_and_Solution.md](00_Industry_Problem_and_Solution.md)
