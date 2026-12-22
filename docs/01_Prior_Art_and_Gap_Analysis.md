# Prior art and gap analysis

**Project:** Codebase Handover Assistant (CHA) · **Document:** 01 of the set in `docs/` · **Version:** 2.2, 22 December 2026 (v2.1 and v2.0: 22 December 2026; v1.0: 21 December 2026)

> **Purpose.** This is an educational student project, written for learning and for software-engineering interview preparation. It is not a product, and nothing here is a business or market analysis.

## Version 2.2 — 22 December 2026

**CHA-44 and CHA-55 swapped ([07_Project_Plan_and_Roadmap.md](07_Project_Plan_and_Roadmap.md) DL-22).** Section 7's G5 and G6 rows, the G6 text in sections 3.10.1, 3.10.3 and 5, and two rows of section 6 changed: the contamination-control set (CHA-44a, CHA-44b) is now scheduled in W6, and the local-model option (SEC-02, CHA-55) is designed but not built at baseline, while the cloud-block setting, redaction and SecretStorage still ship. Findings, gaps and sources are unchanged.

## Version 2.1 — 22 December 2026

**Week 6 added ([07_Project_Plan_and_Roadmap.md](07_Project_Plan_and_Roadmap.md) DL-21).** Only the plan labels changed: section 7's labels now follow 07 v2.1 (CHA-51, CHA-62, CHA-66, CHA-55, CHA-63 and FR-44 are scheduled; CHA-44, CHA-56, CHA-58 and CHA-61 stay unscheduled or cut), and the week mentions in sections 3.10.1, 5 and 6 now read W0–W6. Findings, gaps and sources are unchanged. *(CHA-44 and CHA-55 swapped by v2.2, DL-22.)*

## Version 2.0 — 22 December 2026

**Why this version.** On 22 December 2026 the student chose to build CHA as an all-in-one VS Code extension in TypeScript, plus a headless Node CLI over the same core modules ([03_Software_Requirements_Specification.md](03_Software_Requirements_Specification.md), [04_Architecture_and_Design.md](04_Architecture_and_Design.md)). Version 1.0 designed a Python CLI, a FastAPI REST API and PostgreSQL with pgvector in Docker. A reviewer will now compare CHA with what already runs in their editor, so this version adds IDE extensions to the review and re-checks every gap against them.

| Area | What changed |
|---|---|
| New section 3.10 | IDE extensions (added in v2): a 12-row capability matrix read on 22 December 2026; the VS Code deprecation of chat participants; a hands-on comparison as a validation step, owned by [05_Evaluation_Plan.md](05_Evaluation_Plan.md) |
| Gaps (section 5) | Every gap re-checked against 3.10. G1, G3 and G4 hold. **G2 is narrowed**: GitLens already gives free line authorship in the editor, so CHA claims only aggregated DOA ownership, truck factor and knowledge islands linked to answers and packs. G6 stays partial. G5, G7, G8 and G9 are not affected by the IDE scan. Gap IDs, titles and severities are unchanged |
| Design responses (section 5) | Module names now refer to `src/core/*.ts`, extension views and commands, and the `cha` CLI. REST endpoints were removed (FR-33 is withdrawn in 03) |
| Section 6 | New rows: no line blame, heatmaps or commit graphs that duplicate GitLens; no chat participant; no dependency on Copilot, `vscode.lm` or paid plans. The rows on databases, servers, deployment and parsing were rewritten for the extension |
| Section 7 | Features and measurements updated to the v2 design, including the hands-on comparison |
| Section 1 | A new source set (the VS Code extension pivot notes); the tech-stack notes marked historical; limits of the IDE scan |
| Sections 3.1, 3.7, 3.8, 3.9, 4.1 | Pointers to 3.10. Added to 3.7: Amp's reported extension retirement, the chat-participant deprecation, Tabnine's legacy listing, and the Marketplace confirmation of Amazon Q's end-of-support date. The v1 optional follow-up in 3.9 is replaced by 3.10.4 |
| Unchanged | Sections 2 and 4 (except one note in 4.1); the v1 findings in 3.1–3.8 as read on 21 December 2026 |
| Sources (section 8) | New IDE, VS Code platform and TypeScript-library sources. Python-stack links used only by v1 design responses (pgvector and a git config page) were removed with those responses. tree-sitter-language-pack is still cited as G7 evidence, but it is no longer a dependency |

**CHA in one line.** CHA is a VS Code extension, with a headless CLI, that helps an engineer who inherits an unfamiliar repository. It answers questions with verified file:line evidence, or refuses explicitly. It shows where knowledge is concentrated (ownership, truck factor, knowledge islands). It packages all of this as a human-reviewed handover pack per module, with open questions for the outgoing team.

This document defines the gap IDs **G1–G9**. [03_Software_Requirements_Specification.md](03_Software_Requirements_Specification.md), [04_Architecture_and_Design.md](04_Architecture_and_Design.md), [05_Evaluation_Plan.md](05_Evaluation_Plan.md) and [07_Project_Plan_and_Roadmap.md](07_Project_Plan_and_Roadmap.md) trace back to them.

---

## 1. Purpose and method

**Purpose.** This review checks what already exists before CHA claims anything is new, so that its claims stay narrow and testable. Its conclusion: CHA's honest contribution is the *combination* of verified citations, git-derived knowledge risk and a handover artefact, plus a transparent evaluation. None of these capabilities is new on its own.

**Sources.** Eight source sets were used. The first seven were read on 21 December 2026; the VS Code extension pivot notes were read on 22 December 2026.

| Source set | What it covers | Main evidence types |
|---|---|---|
| Commercial and open-source tools notes | 19 tools, discontinued and pivoted tools, independent critiques | official product pages and docs, press, practitioner posts |
| Tools, benchmarks and repositories notes | 14 more tools (Copilot, Code Wiki, DeepWiki, Sourcegraph, Greptile, JetBrains, Continue, Aider, Repomix, code2prompt, OpenHands, CodeScene, Code Maat, Git Truck), QA benchmarks, candidate repositories | official docs, GitHub API, arXiv |
| Academic prior-art notes | user studies, repo-level documentation, retrieval, citation verification, truck factor, knowledge loss, staleness, onboarding | papers, mostly read in full |
| KT practice and enterprise-constraints notes | transition phases, failure points, onboarding, provider terms, OWASP | papers (some snippet-only), practitioner and vendor blogs, provider terms |
| Tech-stack verification notes (**historical**: the v1 Python stack) | versions and APIs behind the v1 design responses | PyPI, READMEs, official docs |
| VS Code extension pivot notes (added in v2) | 12 IDE-extension offerings (section 3.10); the VS Code platform (runtime, UI, chat participants, `vscode.lm`, Workspace Trust, testing, packaging); TypeScript data, parsing and git libraries | Visual Studio Marketplace listings, VS Code and vendor docs, npm registry; third-party pages (snippet) for Amp and Code Wiki |
| Verification of key figures | re-checked headline figures (Xia et al., Stack Overflow 2024, Kyndryl) | primary sources |
| Earlier report, sections 4–6 | problem framing, first design, first comparison table | [00_Industry_Problem_and_Solution.md](00_Industry_Problem_and_Solution.md) |

The research notes are working files kept outside this repository. Every external claim below links to the URL the notes cite, so it can be checked without them.

**Evidence labels.**

| Label | Meaning |
|---|---|
| [full text] | read from the paper's full text |
| [abstract] | abstract or metadata only |
| [snippet], or [s] in tables | seen only in a search-result summary; a lead, not a confirmed fact |
| vendor claim / company claim | stated by a firm about its own product or work, usually without a published method |
| secondary | reported by another outlet; the primary source was not read |
| anecdotal | first-person or forum account |
| practitioner blog | not peer-reviewed; often written by a firm that sells related services |
| via WebFetch summary | read through a summarising fetch tool; recheck exact strings before relying on them |

**Capability-matrix values (sections 3.8 and 3.10).**

- **Yes**: the product's own technical documentation or README describes the capability.
- **Claimed**: a marketing, announcement or press page asserts it without describing a mechanism. Vendor-run numbers without a published method also count as Claimed.
- **ND (not documented)**: the pages read do not mention it. ND does **not** mean the capability is absent.
- **No**: a page read shows the capability is not provided. The evidence is linked in the row.
- **Published evaluation column only:** Yes = an evaluation with a stated method, peer-reviewed or run by others; Claimed = vendor-run or vendor-reported.

**Limits.** What could not be accessed, or was not done:

- **No hands-on trials.** Every matrix cell comes from documentation as of 21 December 2026 (section 3.8) or 22 December 2026 (section 3.10), so a tool may do more than its pages say. Version 2.0 plans a short hands-on comparison to check this (3.10.4).
- **Pages that could not be read.**
  - DeepWiki's live page returned HTTP 429, so its citation format is unverified. Only the [Cognition launch post](https://cognition.com/blog/deepwiki) was read.
  - Sourcetrail's own shutdown post could not be fetched, because web.archive.org was blocked for the research tools.
  - reddit.com was blocked, so no practitioner threads from Indian services-firm staff were read.
  - The Beulen et al. transition paper returned HTTP 403 ([core.ac.uk PDF](https://files01.core.ac.uk/download/pdf/19186486.pdf)), so claims from it are snippet-level.
  - Rigby et al. (2016) and Mockus (2009) were read at abstract level only.
- **Not researched:** CAST Highlight; Tabnine's post-acquisition product page; Unblocked's integration docs; Grok Build's citation behaviour. *v2:* the Amazon Q and Tabnine VS Code listings and Kiro's docs index were read on 22 December (3.10), but their codebase Q&A behaviour is still not documented in what was read.
- **IDE scan limits (v2, 22 December).** Grok Build was not re-checked. Not opened: the Claude Code extension's sub-pages, the Codex IDE docs, Kiro's code-references and pricing pages, Continue's model-provider docs, the CodeScene IDE docs, and Amp's own announcement. GitLens's Visual History help page returned HTTP 404. Install counts for Copilot Chat, Claude Code and Kiro were not read.
- **Not found publicly:** no transition methodology document and no policy on AI use over client code from the large Indian IT services firms. This is a not-found result, not proof that none exist.
- **Unresolved inconsistencies:** an automated reader was used for some papers (DocAgent, StackRepoQA, arXiv 2512.12117). It flagged internal inconsistencies that were not resolved. They are repeated below where they matter.
- **Search coverage:** the academic search was not exhaustive. ICSE/FSE 2025–2026 proceedings were not searched in full.

---

## 2. The handover job-to-be-done in brief

### 2.1 What practice sources describe

- **Phases.** Transitions are usually described as phase-gated: plan and access, knowledge acquisition, shadow, reverse shadow, parallel run, sign-off, then hypercare ([Global BPO Index](https://globalbpoindex.com/glossary/knowledge-transfer/); [SSG](https://www.ssgserv.com/blog/outsourcing-transition-plan)). *Practitioner blogs, snippet.*
- **Duration.** The peer-reviewed anchor is a single Accenture case. It puts transition at about 2–3 months after contract signature, with knowledge transfer and transition governance among its key factors ([Beulen et al. 2011](https://research.manchester.ac.uk/en/publications/understanding-transition-performance-during-offshore-it-outsourci/)). *Snippet; PDF blocked.*
- **Scarce experts.** Incumbent experts play a double role: they transfer knowledge while still running the service. KT can fall short even where exit clauses oblige the incumbent to cooperate ([Olzmann et al.](https://www.researchgate.net/profile/Matthias-Olzmann/publication/268167433_A_New_Conceptual_and_Operational_Framework_for_the_Switching_of_IT_Outsourcing_Providers/links/547cad130cf2cfe203c1fa67/A-New-Conceptual-and-Operational-Framework-for-the-Switching-of-IT-Outsourcing-Providers.pdf)). *Snippet; secondary citation of Beulen.*
- **Sign-off.** Sign-off is client-side acceptance per process, given once SOPs are approved and reverse shadowing has passed. Practitioners advise gating it on performance evidence, not on dates ([Trupeer](https://www.trupeer.ai/blog/vendor-to-vendor-transition)). *Vendor blog, snippet.*
- **Tacit knowledge.** Handing over procedures without the experience behind them is listed as a cause of KT failure ([SkillPassPro](https://www.skillpasspro.com/en/blog/knowledge-transfer-definition-types-methods/)). *Practitioner blog.*
- **Two meanings of KT in India.** Taking KT from the existing team usually means joining a project midway or replacing someone. Formal transition KT, where a whole piece of work moves to another team or vendor, is a separate thing ([Studojo](https://studojo.com/blog/kt-full-form-in-it)). *Practitioner blog.*
- **New hires at Microsoft.** Missing documentation strongly increased new hires' time to first check-in in 5 of 7 product groups. Access delays, dependencies and legacy code increased it moderately, and mentors helped ([Rastogi et al., ESEM 2015](https://thomas-zimmermann.com/publications/files/rastogi-esem-2015.pdf)). *Full text; Microsoft, not a services firm.*
- **Comprehension time.** A field study observed 78 professional developers at two Chinese IT companies. Program comprehension took 57.62% of their logged time, and 66.37% for the least-experienced quarter ([Xia et al., TSE 2018](https://soarsmu.github.io/papers/2018/Xia2018ProgramComprehension.pdf)). *Peer-reviewed; confirmed at the primary source.*

### 2.2 Where CHA could fit

The phase sequence below is the practitioner-described pattern from 2.1. The CHA touchpoints are design proposals, not validated needs.

```mermaid
flowchart LR
    A["Plan and access"] --> B["Knowledge acquisition: sessions and documents"]
    B --> C["Shadow: incoming team watches"]
    C --> D["Reverse shadow: incoming team does, incumbent watches"]
    D --> E["Parallel run or limited go-live"]
    E --> F["Client sign-off per process or module"]
    F --> G["Hypercare and steady state"]
    T1["CHA: index repo at a pinned SHA, risk map"] -.-> A
    T2["CHA: cited answers, handover packs, open questions"] -.-> B
    T2 -.-> C
    T3["CHA: answered and still-open questions as evidence"] -.-> F
    T4["CHA: recheck packs at a newer SHA"] -.-> G
```

### 2.3 Roles and jobs-to-be-done

All jobs in this table are **inferences** drawn from the notes, not findings. [02_Discovery_Interview_Guide.md](02_Discovery_Interview_Guide.md) plans 3–5 interviews to test them.

| Role | Job-to-be-done (derived, unvalidated) | Help CHA could give | Basis |
|---|---|---|---|
| Incoming engineer (fresher or lateral) | Find where X happens and why, without waiting for a session or a mentor | Cited answers that refuse when unsupported; a per-module pack | Rastogi; Xia; inference |
| Incoming KT lead / transition manager | See which modules are high-risk, plan sessions, report coverage | Risk map (ownership, truck factor, knowledge islands); open-question status | inference |
| Outgoing expert (incumbent) | Spend scarce remaining hours on the questions that matter | Specific, code-linked open questions, ordered by risk | double-role evidence (snippet) plus inference |
| Client application owner (sign-off) | See evidence that the incoming team understands each module before accepting it | Per-module evidence: questions answered with citations, questions still open | Trupeer (vendor blog) plus inference |
| Delivery manager | Spot ramp-up or KT risk early | Residual-risk list per module | inference in the earlier report |
| InfoSec reviewer | Make sure client code does not leak and that tool use is auditable | Local-model option, secret redaction, purge, query log | [Gemini API terms](https://aistudio.google.com/docs/terms); [OWASP LLM01](https://genai.owasp.org/llmrisk/llm01-prompt-injection/) |

### 2.4 Hypotheses to test, not findings

- New engineers spend weeks tracing call paths and asking incumbents what a module does. Recorded KT sessions go unsearched. Wiki pages contradict the code. Transition managers count sessions held rather than understanding verified. (Earlier report, section 4; no survey of Indian services staff confirms these.)
- Pre-generated, code-specific questions save more incumbent time than open-ended sessions. (Inference.)
- Handover is an episodic event, so a pack generated once per transition fits better than a daily assistant. (Inference, partly from anecdotal comments in section 3.6.)

### 2.5 What a tool can and cannot do here

- **It can supply evidence for sign-off.** Following the KT notes, this would mean:
  - every in-scope module has a human-reviewed pack;
  - the open questions for every high-risk module have been answered by the outgoing expert or escalated;
  - incoming engineers can answer a module question set with citations that resolve to real lines, alongside reverse-shadow tasks;
  - a residual-risk list goes to the client before sign-off and is carried into hypercare.
- **It cannot do three things.**
  - It cannot decide sign-off, which stays with the client.
  - It cannot fix an incumbent who will not cooperate.
  - It cannot replace shadowing or mentors. Developers in [Ju et al.](https://arxiv.org/abs/2103.05055) valued mentors highly (section 4.8).

---

## 3. Commercial and open-source solutions

Tools are grouped by their primary job. Descriptions summarise official pages unless labelled otherwise.

### 3.1 Codebase Q&A and coding assistants

- **GitHub Copilot (repository indexing).**
  - Copilot builds a semantic index automatically when a chat has repository context.
  - The docs say Copilot references relevant code, but they do not state a file/line format.
  - Indexed repositories are not used for training.
  - In VS Code, indexing repositories hosted outside GitHub uploads the data to GitHub.
  - Source: [GitHub Docs](https://docs.github.com/en/copilot/concepts/context/repository-indexing).
  - *v2:* Copilot Chat inside VS Code is re-checked in 3.10.
- **Sourcegraph Code Search / Deep Search.**
  - Cody Free and Pro ended on 23 July 2025; Cody Enterprise continues ([Sourcegraph blog](https://sourcegraph.com/blog/changes-to-cody-free-pro-and-enterprise-starter-plans)).
  - The pricing page now offers an Enterprise plan only, and it is inconsistent about self-hosting ([Sourcegraph pricing](https://sourcegraph.com/pricing)).
- **JetBrains AI Assistant.**
  - Codebase mode gathers context automatically and excludes files listed in `.gitignore` and `.aiignore`.
  - The attachments it used are shown. Whether automatically gathered context is cited claim by claim is unclear.
  - A locally running model is supported.
  - Source: [JetBrains docs](https://www.jetbrains.com/help/ai-assistant/chat-mode.html).
- **Grok Build (formerly Cursor).**
  - The old Cursor docs URL now redirects to Grok Build docs (observed 21 December 2026).
  - Its Instant Grep index is built and queried on the user's machine. It stores no embeddings and uploads no paths for indexing, but file content can still be sent in model requests.
  - Citation format, local models and air-gapped use are ND.
  - Source: [Grok Build docs](https://docs.grok.com/build/agents-window/agent/tools/search).
- **Claude Code.**
  - It is an agentic tool that reads the codebase, edits files and runs commands. Some surfaces support third-party providers.
  - Scheduled tasks can include syncing docs after PRs merge.
  - Citation format is ND on the overview page.
  - Source: [Claude Code docs](https://code.claude.com/docs/en/overview).
  - Boris Cherny posted on X that early versions used RAG with a local vector database, but agentic search worked better and avoided security, privacy, staleness and reliability problems ([X post](https://x.com/bcherny/status/2017824286489383315)). *Snippet.*
  - *v2:* its VS Code extension is covered in 3.10.
- **OpenAI Codex CLI.**
  - It runs locally and is Apache-2.0 licensed ([GitHub](https://github.com/openai/codex)).
  - Third-party guides say `codex --oss` routes requests to local Ollama or LM Studio ([ynaito.dev](https://ynaito.dev/en/writing/codex-cli-local-models-oss/)). *Snippet.*
  - Q&A citation behaviour is ND.
  - *v2:* the Codex VS Code extension is covered in 3.10.
- **Augment Context Engine.**
  - It claims semantic indexing across very large codebases, lists tribal knowledge as a context source, and has an onboarding solution page.
  - Citations, self-hosting and model choice are ND. Its benchmark savings are self-reported.
  - Source: [Augment](https://www.augmentcode.com/context-engine).
- **Qodo Context Engine (formerly Qodo Aware).**
  - It is an MCP server. Its `context_ask` endpoint is described as giving evidence-based answers with code citations ([Qodo docs](https://docs.qodo.ai/developer-tools/context-engine-mcp)). *Snippet.* The validation method is not described.
  - Qodo reports 80% fact recall on its own DeepCodeBench ([PR Newswire](https://www.prnewswire.com/news-releases/qodo-unveils-top-deep-research-agent-for-coding-outperforming-leading-ai-labs-on-multi-repository-benchmark-302552359.html)). *Vendor claim, snippet.*
- **Unblocked.**
  - It ingests code, conversations, issues and docs into one knowledge graph.
  - Answers come with source links; the granularity is not stated.
  - It resolves contradictions using recency, authority and proximity signals, without explaining the weighting.
  - An expertise-topology feature shows who has authority in each area.
  - On-premises deployment options are listed under the Enterprise tier.
  - Sources: [Unblocked](https://getunblocked.com/); [Unblocked pricing](https://getunblocked.com/pricing).
- **Greptile.**
  - It is now positioned as a PR review agent that builds a repository graph, and Q&A is not described.
  - Its review fixes carry file paths and line numbers.
  - Self-hosting, including air-gapped deployment with custom LLMs, is limited to the Enterprise plan.
  - Sources: [Greptile docs](https://www.greptile.com/docs/introduction); [Greptile pricing](https://www.greptile.com/pricing).
- **Moderne (Moddy).** It is a multi-repository agent over Moderne's Lossless Semantic Tree ([GlobeNewswire](https://www.globenewswire.com/news-release/2025/03/04/3036560/0/en/moderne-unveils-moddy-the-first-multi-repository-ai-code-agent-for-analyzing-and-evolving-large-codebases.html)). *Snippet.* COBOL support was not confirmed by any source.
- **Tabnine and Amazon Q Developer.** Their ownership and status changes are covered in 3.7. *v2:* their VS Code listings, and Kiro's docs index, are summarised in 3.10; codebase Q&A behaviour is ND in what was read.

### 3.2 Auto-documentation and wikis

- **Google Code Wiki** (announced November 2025).
  - It keeps a continuously updated wiki for each repository, regenerates docs and diagrams after code changes, and adds a chat agent.
  - Every section and answer is hyperlinked to the relevant code files and definitions.
  - It launched as a public preview for public repositories. A local Gemini CLI extension for internal repositories was announced as coming soon.
  - Source: [Google Developers Blog](https://developers.googleblog.com/en/introducing-code-wiki-accelerating-your-code-understanding/).
  - Its current status for private repositories was not checked.
- **Cognition DeepWiki** (launched 5 May 2025).
  - It is the free public version of Devin Wiki and Devin Search. Private repositories need a Devin account ([Cognition](https://cognition.com/blog/deepwiki)).
  - Its citation format is unverified.
  - Maintainers report pages that read convincingly but are wrong ([HN thread](https://news.ycombinator.com/item?id=45884860); [OpenWrt forum](https://forum.openwrt.org/t/important-consideration-deepwiki-ai-generated-docs-may-contain-inaccuracies/249471)). *Anecdotal, snippet.*
- **Mintlify Automations / Autopilot.**
  - A code-change trigger fires when a PR merges and opens doc PRs.
  - Attribution is at PR level, not file/line.
  - It requires the Enterprise plan.
  - Source: [Mintlify docs](https://www.mintlify.com/docs/agent/workflows).
- **Backstage TechDocs.**
  - Documentation is written as Markdown that lives beside the code.
  - Staleness signals (a trust score and maintenance notifications) appear only in the roadmap's someday/maybe list ([Backstage TechDocs](https://backstage.io/docs/features/techdocs/)).
  - Ownership is declared in `spec.owner`, not computed from history ([descriptor format](https://backstage.io/docs/features/software-catalog/descriptor-format/)). *Snippet.*
- **Stack Internal (formerly Stack Overflow for Teams).**
  - Trust signals include authorship, recency, provenance and conflict detection. A graphic on the page labels sources as stale or current.
  - Deployment options are ND.
  - Source: [Stack Internal](https://stackoverflow.co/internal/).
- **Swimm (classic docs product).**
  - Its docs still describe an AI assistant for understanding codebases, with IDE plugins and an on-prem agent installation guide ([Swimm docs](https://docs.swimm.io/)).
  - Its CI integrations are said to help verify that docs are up to date, but the mechanism is not described ([Swimm CI docs](https://docs.swimm.io/continuous-integration/)).
  - The 2026 pivot is covered in 3.3.

### 3.3 Legacy application intelligence

- **Swimm (since 2026).** All of the following are vendor claims from [swimm.io](https://swimm.io/):
  - Swimm sells modernization as a services engagement, built on a verified map of the legacy code.
  - Every finding traces back to its source line; a mock-up shows a COBOL file with a line range.
  - The map stays in sync with every commit through patented selective updates.
  - It supports on-premises and air-gapped deployment, customer-managed LLMs, and COBOL, JCL and PL/I.
  - Deliverables are handed over to the client team, with SMEs confirming domain terms.
  - It claims 95%+ accuracy without a published method.
- **CAST Imaging.**
  - It deterministically maps architecture, dependencies, data access and technical debt, and delivers the results to AI tools through MCP. There is no chat interface.
  - It runs locally, on the customer's cloud, or as SaaS.
  - It claims a 2X+ gain in AI accuracy without a published method.
  - Source: [CAST Imaging](https://www.castsoftware.com/imaging).
  - Its docs list COBOL, JCL, PL/I, CICS, IMS, DB2 and VSAM ([covered technologies](https://doc.castsoftware.com/technologies/covered-technos/); [mainframe technologies](https://doc.castsoftware.com/technologies/mainframe/technos/)). *Snippet.*
- **AWS Transform for mainframe.**
  - It groups traced paths into business domains and extracts business rules. It claims every rule traces to its source line, and that a coverage report classifies every line of code ([AWS](https://aws.amazon.com/transform/mainframe/)).
  - It is an AWS-hosted service.
  - Sources on language support conflict. The user guide limits documentation to COBOL and JCL ([user guide](https://docs.aws.amazon.com/transform/latest/userguide/transform-app-mainframe-workflow.html)). The IDE plugin and the AWS Labs reference add PL/I, but for business-rule extraction and docs only ([VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=AmazonWebServices.aws-transform-plugin); [awslabs reference](https://github.com/awslabs/agent-plugins/blob/main/plugins/aws-transform/skills/aws-transform/references/mainframe.md)). *Snippet.*
- **IBM Bob Premium Package for Z (PP4Z).**
  - It supersedes watsonx Code Assistant for Z. IBM frames the problem as retiring experts and scarce z/OS skills, and offers SaaS or self-hosted deployment ([IBM product page](https://www.ibm.com/products/watsonx-code-assistant-z)).
  - IBM's blog claims:
    - deterministic structure across estates of 10,000+ programs;
    - documentation that can be regenerated as the system changes;
    - scanners for COBOL, PL/I, assembler, JCL, Control-M and TWS;
    - traceability back to the original source. File:line format is not stated.
  - Source: [IBM Bob blog](https://bob.ibm.com/blog/bob-for-z-announcement).

### 3.4 Knowledge-risk analytics

- **CodeScene.**
  - It computes knowledge metrics from each developer's contributions to each file.
  - It reports *knowledge islands* (code known by one developer) and *knowledge loss* (contributions by developers configured as ex-developers).
  - It labels a file *inconclusive* when the original author cannot be determined ([CodeScene docs](https://codescene.io/docs/guides/social/knowledge-distribution.html)).
  - An off-boarding simulation highlights the code affected when selected developers leave. CodeScene advises against using it to evaluate individual performance ([off-boarding doc](https://codescene.io/docs/guides/simulations/offboarding-simulator.html)). *Snippet.*
- **Code Maat.** A GPL-3.0 command-line tool with entity-ownership, main-developer, churn and coupling analyses ([Code Maat](https://github.com/adamtornhill/code-maat)).
- **Git Truck.** An MIT-licensed visualisation of authorship that runs locally and offline. Its docs do not mention a truck-factor metric ([Git Truck README](https://github.com/git-truck/git-truck); [Git Truck docs](https://git-truck.github.io/git-truck/docs)).
- **aserg-ufmg Truck-Factor.** The MIT-licensed reference implementation of Avelino et al., written in Java with shell and AWK scripts. It was last pushed in March 2024 ([GitHub](https://github.com/aserg-ufmg/Truck-Factor)).
- **Closest elsewhere:** Unblocked's expertise topology and Backstage's declared owners. Neither is documented as computing truck factor from git history.

### 3.5 Context packers and agent platforms

- **Repomix** packs a repository into one file. It counts tokens, uses Secretlint to leave out files that look like credentials, and offers tree-sitter compression ([Repomix](https://github.com/yamadashy/repomix)).
- **code2prompt** formats a codebase into a single prompt, through a CLI, a Python SDK or an MCP server ([code2prompt](https://github.com/mufeedvh/code2prompt)).
- **Aider repo map** builds a graph-ranked map of key symbols that fits a token budget. Aider is an editing tool, not a cited-Q&A tool ([Aider repo map](https://github.com/Aider-AI/aider/blob/main/aider/website/docs/repomap.md)).
- **Continue** deprecated its `@Codebase` provider, which combined embeddings and keyword search, in favour of agent mode with tools and rules files ([Continue docs](https://github.com/continuedev/continue/blob/main/docs/reference/deprecated-codebase.mdx)).
- **OpenHands** now presents itself as a self-hosted control centre for running coding agents ([OpenHands](https://github.com/OpenHands/OpenHands)).

Repomix, code2prompt and Aider's repo map are context packers, not Q&A tools, so they have no citation semantics. Citation behaviour is not documented for Continue's agent mode or OpenHands. They are building blocks, not answers.

### 3.6 Discontinued and pivoted tools, with publicly stated reasons

| Tool | What it did | What happened | Publicly stated reason | Label | Source |
|---|---|---|---|---|---|
| Sourcetrail | Interactive source explorer; open-sourced under GPLv3 in 2019 | Discontinuation announced 23 September 2021; last release 2021.4 on 30 November 2021 | The maintainers had been inactive for some time and did not expect that to change | snippet (official post via Wikipedia) | [Wikipedia](https://en.wikipedia.org/wiki/Sourcetrail); [Sourcetrail on X](https://x.com/Sourcetrail?lang=en) |
| | | | Commenters said developer tools are hard to monetise, are used only occasionally, and are too much work for a side project | anecdotal | [HN 28637193](https://news.ycombinator.com/item?id=28637193) |
| CodeSee | Codebase maps and tours | Shutdown announced for 22 February 2024; acquisition by GitKraken announced 14 May 2024 | None found | snippet | [ZoomInfo](https://www.zoominfo.com/c/codesee-inc/546877767); [Fundz](https://app.fundz.net/acquisitions/acquires-863b) |
| bloop | AI code search with on-device embeddings | Repository archived 2 January 2025; pivoted to COBOL modernization, then to Vibe Kanban (secondary); company closed 10 April 2026 | Most users were free, and the team "couldn't find a business model that we could get excited about" | snippet | [GitHub](https://github.com/BloopAI/bloop); [Real Python](https://realpython.com/ref/ai-coding-tools/bloop-ai/); [Vibe Kanban](https://www.vibekanban.com/blog/shutdown) |
| Swimm (docs SaaS) | Code-coupled documentation | Swimm 2.0 on 24 March 2026 (date from a competitor blog); announced on 6 May 2026 that it was becoming a services company | Modernization is too inconsistent for any platform to fix alone; experienced people are needed | snippet | [EkLine](https://ekline.io/blog/ekline-vs-swimm); [Swimm blog](https://swimm.io/blog/weve-stopped-asking-customers-to-bet-on-the-right-tool) |
| Sourcegraph Cody Free/Pro | AI coding assistant | Discontinued 23 July 2025 | The post points Free/Pro users to Amp and says Enterprise continues; no further reason is recorded in the notes | official blog | [Sourcegraph blog](https://sourcegraph.com/blog/changes-to-cody-free-pro-and-enterprise-starter-plans) |
| Continue `@Codebase` | Retrieval combining embeddings and keyword search | Deprecated | Replaced by agent mode with tools and rules files | official docs | [Continue docs](https://github.com/continuedev/continue/blob/main/docs/reference/deprecated-codebase.mdx) |
| IBM watsonx Code Assistant for Z | Mainframe AI assistant | Superseded by Bob PP4Z | Folded into IBM Bob | vendor blog | [IBM Bob blog](https://bob.ibm.com/blog/bob-for-z-announcement) |

**What this implies for CHA** (inferences):

- Handover is episodic, so a pack built once per transition matches how such tools are actually used.
- Maintaining a bespoke multi-language analyser is a known burden. CHA should reuse tree-sitter and the git CLI instead.
- Several vendors moved toward legacy modernization delivered with human SMEs. This suggests that fully automated understanding was not trusted on its own.

### 3.7 Notable 2026 landscape changes

| Date (2026) | Change | Label | Source |
|---|---|---|---|
| 19 Feb | Amp reportedly announces that it is retiring its editor extension in favour of its CLI (added in v2) | snippet, third-party; Amp's own post not read | [better-design.com](https://better-design.com/blog/amp-code) |
| 25 Feb | Sourcegraph Deep Search replaces Cody web chat (an Amp spin-off was announced in December 2025) | secondary, snippet | [Wikipedia: Sourcegraph](https://en.wikipedia.org/wiki/Sourcegraph) |
| 24 Mar | Swimm 2.0 positioned as an understanding platform for AI modernization | snippet, competitor blog | [EkLine](https://ekline.io/blog/ekline-vs-swimm) |
| 10 Apr | bloop, the company behind Vibe Kanban, shuts down | snippet | [Vibe Kanban](https://www.vibekanban.com/blog/shutdown) |
| 28 Apr | IBM Bob ships, replacing watsonx Code Assistant | snippet, trade press | [TechTarget](https://www.techtarget.com/news/IBM-Bob-AI-coding-agent-ships-HashiCorp-AIOps-previewed/857150/) |
| 30 Apr | AWS announces end of support for the Q Developer IDE plugins and paid subscriptions on 30 April 2027. New sign-ups stopped on 15 May 2026, and Kiro is the successor. *v2:* the Marketplace listing confirms the 30 April 2027 date and points users to Kiro | snippet, summary site; listing read 22 December | [aws-news.com](https://aws-news.com/article/2026-04-30-amazon-q-developer-end-of-support-announcement); [Marketplace: Amazon Q](https://marketplace.visualstudio.com/items?itemName=AmazonWebServices.amazon-q-vscode) |
| 6 May | Swimm announces it is becoming a services company | snippet | [Swimm blog](https://swimm.io/blog/weve-stopped-asking-customers-to-bet-on-the-right-tool) |
| 26 Jun | IBM Bob PP4Z announced as superseding WCA4Z | vendor blog | [IBM Bob blog](https://bob.ibm.com/blog/bob-for-z-announcement) |
| 30 Jul | Tricentis announces it has acquired Tabnine; tabnine.com now redirects to Tricentis (observed 21 December). An analyst notes no post-acquisition commitment to on-prem or air-gapped modes | snippet | [DevOps Digest](https://www.devopsdigest.com/tricentis-acquires-tabnine); [Beri.net](https://www.beri.net/article/tricentis-tabnine-acquisition-air-gapped-coding-assistant-roadmap-risk) |
| 14 Aug | SpaceX's acquisition of Anysphere (Cursor) closes | snippet, secondary | [Techzine](https://www.techzine.eu/news/devops/142197/spacex-acquires-cursor-for-60-billion/); [Wikipedia: Cursor](https://en.wikipedia.org/wiki/Cursor_(company)) |
| Sep | GitKraken Codemaps, CodeSee's successor feature, reported in early access | snippet, biased source | [Koalr](https://koalr.com/blog/codesee-alternatives) |
| 30 Nov | Cursor app renamed Grok Build; the old docs URL redirects (observed 21 December) | snippet, secondary, plus observation | [Wikipedia: Cursor](https://en.wikipedia.org/wiki/Cursor_(company)); [Grok Build docs](https://docs.grok.com/build/agents-window/agent/tools/search) |

Five further changes are undated in the notes:

- Qodo Aware was renamed Qodo Context Engine ([Qodo docs](https://docs.qodo.ai/developer-tools/context-engine-mcp), snippet).
- Greptile is now positioned as a code-review agent ([Greptile docs](https://www.greptile.com/docs/introduction)).
- OpenHands moved GitHub organisation and repositioned itself ([OpenHands](https://github.com/OpenHands/OpenHands)).
- *v2:* VS Code's API docs now mark the Chat Participant API as deprecated; the page shows an unlabelled date of 15 December 2026 ([VS Code API: Chat participants](https://code.visualstudio.com/api/extension-guides/ai/chat)). See 3.10.1.
- *v2:* Tabnine's VS Code plugin is listed as legacy and onboards no new users (observed 22 December; [Marketplace: Tabnine](https://marketplace.visualstudio.com/items?itemName=TabNine.tabnine-vscode)).

**Implication:** a team that depends on one vendor's assistant faces real lock-in risk. CHA keeps the model provider behind one module (`src/core/llm.ts`), owns its editor UI instead of plugging into another vendor's chat, and builds on open, stable components.

### 3.8 Capability matrix

Values are Yes / Claimed / ND / No, as defined in section 1; [s] marks snippet-level evidence. The self-host / local model column counts either self-hosting or a local-model option. This matrix reflects pages read on 21 December 2026; IDE extensions have their own matrix in 3.10.2 (22 December 2026).

| Tool (group) | File/line citations | Deterministic citation check | Refusal when unsupported | Staleness / freshness handling | Knowledge risk / ownership | Handover artefact | Self-host / local model | Legacy languages | Published evaluation | Sources |
|---|---|---|---|---|---|---|---|---|---|---|
| GitHub Copilot repo indexing (Q&A) | ND (format not stated) | ND | ND | Yes (index re-sync only) | ND | ND | No (indexing is a GitHub cloud service; non-GitHub repos are uploaded) | ND | ND | [Docs](https://docs.github.com/en/copilot/concepts/context/repository-indexing) |
| Sourcegraph Deep Search (Q&A) | ND | ND | ND | ND | ND | ND | Claimed (pricing page conflicts) | ND | ND | [Pricing](https://sourcegraph.com/pricing); [blog](https://sourcegraph.com/blog/changes-to-cody-free-pro-and-enterprise-starter-plans) |
| JetBrains AI Assistant (Q&A) | ND (attachments shown) | ND | ND | ND | ND | ND | Yes (local model) | ND | ND | [Docs](https://www.jetbrains.com/help/ai-assistant/chat-mode.html) |
| Grok Build, formerly Cursor (Q&A) | ND | ND | ND | ND | ND | ND | ND (local index; code still sent to model) | ND | Yes [s], secondary (third-party review of SWE-QA v1, when the product was Cursor) | [Docs](https://docs.grok.com/build/agents-window/agent/tools/search); [review](https://liner.com/review/sweqa-can-language-models-answer-repositorylevel-code-questions) |
| Claude Code (agent) | ND | ND | ND | ND (doc sync only as a user-scheduled task) | ND | ND | ND (third-party providers) | ND | Claimed (Qodo-run DeepCodeBench) | [Docs](https://code.claude.com/docs/en/overview); [Qodo](https://www.qodo.ai/blog/deepcodebench-real-world-codebase-understanding-by-qa-benchmarking/) |
| OpenAI Codex CLI (agent) | ND | ND | ND | ND | ND | ND | Yes (runs locally; local models [s]) | ND | Claimed (Qodo-run DeepCodeBench) | [GitHub](https://github.com/openai/codex); [guide](https://ynaito.dev/en/writing/codex-cli-local-models-oss/); [Qodo](https://www.qodo.ai/blog/deepcodebench-real-world-codebase-understanding-by-qa-benchmarking/) |
| Augment Context Engine (Q&A) | ND | ND | ND | ND | ND | ND (onboarding page only) | ND | ND | Claimed (self-reported) | [Augment](https://www.augmentcode.com/context-engine) |
| Qodo Context Engine (Q&A) | Claimed [s] (granularity ND) | ND | ND | ND | ND | ND | ND | ND | Claimed (own benchmark) | [Docs](https://docs.qodo.ai/developer-tools/context-engine-mcp); [PR](https://www.prnewswire.com/news-releases/qodo-unveils-top-deep-research-agent-for-coding-outperforming-leading-ai-labs-on-multi-repository-benchmark-302552359.html) |
| Unblocked (Q&A + knowledge) | Claimed (source links; granularity ND) | ND | ND | Claimed (recency-weighted conflicts) | Claimed (expertise topology; not stated as git-derived) | ND | Claimed (Enterprise on-prem) | ND | Claimed (no method) | [Site](https://getunblocked.com/); [pricing](https://getunblocked.com/pricing) |
| Greptile (now PR review) | ND for Q&A (review output has file/line) | ND | ND | ND | ND | ND | Yes (Enterprise tier; custom LLMs) | ND | ND | [Docs](https://www.greptile.com/docs/introduction); [pricing](https://www.greptile.com/pricing) |
| Google Code Wiki (wiki) | Claimed (links to files and definitions) | ND | ND | Claimed (regenerates after changes) | ND | ND | ND (local extension announced as coming soon) | ND | ND | [Blog](https://developers.googleblog.com/en/introducing-code-wiki-accelerating-your-code-understanding/) |
| Cognition DeepWiki (wiki) | ND (unverified) | ND | ND | ND | ND | ND | ND (private repos need Devin) | ND | Yes (CodeWikiBench baseline, by competing authors) | [Blog](https://cognition.com/blog/deepwiki); [arXiv](https://arxiv.org/abs/2510.24428) |
| Mintlify Autopilot (docs) | ND (PR-level attribution) | ND | ND | Yes (merged-PR trigger opens doc PRs) | ND | ND | ND | ND | ND | [Docs](https://www.mintlify.com/docs/agent/workflows) |
| Backstage TechDocs (docs) | ND (no Q&A described) | ND | ND | No (roadmap only) | Yes [s] (declared owner, not computed) | ND | ND (self-deployment implied, not stated) | ND | ND | [TechDocs](https://backstage.io/docs/features/techdocs/); [descriptor](https://backstage.io/docs/features/software-catalog/descriptor-format/) |
| Stack Internal (knowledge) | Claimed (provenance signal) | ND | ND | Claimed (recency, stale labels) | ND | ND | ND | ND | ND | [Site](https://stackoverflow.co/internal/) |
| Swimm (legacy; services since 2026) | Claimed (line-level) | ND | ND | Claimed (sync with every commit) | ND | Claimed (engagement deliverables) | Claimed (air-gapped; customer LLMs) | Claimed (COBOL, JCL, PL/I) | Claimed (no method) | [Site](https://swimm.io/); [CI docs](https://docs.swimm.io/continuous-integration/) |
| CAST Imaging (legacy) | ND (no chat; MCP output) | ND | ND | ND | ND | ND | Claimed (local or own cloud) | Yes [s] | Claimed (no method) | [Site](https://www.castsoftware.com/imaging); [docs](https://doc.castsoftware.com/technologies/covered-technos/) |
| AWS Transform for mainframe (legacy) | Claimed (rule to source line) | ND | ND | ND | ND | ND | ND (AWS service) | Yes [s] (COBOL, JCL; PL/I conflicting) | ND | [Site](https://aws.amazon.com/transform/mainframe/); [guide](https://docs.aws.amazon.com/transform/latest/userguide/transform-app-mainframe-workflow.html) |
| IBM Bob PP4Z (legacy) | Claimed (traceability; file:line not stated) | ND | ND | Claimed (regenerable docs) | ND | ND | Claimed (self-hosted option) | Claimed (COBOL, PL/I, assembler, JCL) | ND | [Product](https://www.ibm.com/products/watsonx-code-assistant-z); [blog](https://bob.ibm.com/blog/bob-for-z-announcement) |
| CodeScene (risk) | ND | ND | ND | ND | Yes (knowledge islands, knowledge loss) | ND | ND | ND | ND | [Docs](https://codescene.io/docs/guides/social/knowledge-distribution.html) |
| Code Maat (risk) | ND | ND | ND | ND | Yes (ownership, main developer) | ND | Yes (local CLI) | ND | ND | [GitHub](https://github.com/adamtornhill/code-maat) |
| Git Truck (risk) | ND | ND | ND | ND | Yes (authorship views; no truck factor documented) | ND | Yes (local, offline) | ND | ND | [README](https://github.com/git-truck/git-truck); [docs](https://git-truck.github.io/git-truck/docs) |
| aserg-ufmg Truck-Factor (risk) | ND | ND | ND | ND | Yes (truck factor) | ND | Yes (local) | ND | Yes (ICPC 2016, ICPC 2017) | [GitHub](https://github.com/aserg-ufmg/Truck-Factor); [Avelino](https://arxiv.org/abs/1604.06766); [Ferreira](https://homepages.dcc.ufmg.br/~mtov/pub/2017-icpc.pdf) |
| Repomix / code2prompt / Aider repo map (packers) | ND (no Q&A) | ND | ND | ND | ND | ND | Yes (local OSS) | ND | ND | [Repomix](https://github.com/yamadashy/repomix); [code2prompt](https://github.com/mufeedvh/code2prompt); [Aider](https://github.com/Aider-AI/aider/blob/main/aider/website/docs/repomap.md) |

### 3.9 What the landscape shows

1. **Citations alone are not the gap.** Swimm, AWS Transform and IBM claim traceability to source. Code Wiki links answers to code. Qodo [s] and Unblocked cite sources.
2. **The deterministic-check and refusal columns are ND in every row.** This is a not-documented finding, not proof that no tool does it.
3. **Knowledge risk is cut off from everything else.** Computed ownership and truck factor appear only in standalone analytics tools.
4. **Handover artefacts are a services deliverable** (Swimm) or a marketing framing (IBM), not a self-serve output.
5. **Legacy coverage sits in sales-led or cloud-tied suites.**
6. **Self-hosting is mostly an enterprise-tier feature,** or comes from open-source building blocks.
7. **Freshness means regenerating docs or re-syncing an index.** No tool documents flagging individual answers whose cited lines changed.
8. **Accuracy numbers are mostly vendor-reported.** There is one peer-reviewed head-to-head (section 4.2).

**Follow-up (changed in v2).** v1 proposed an optional hands-on trial of 2–3 tools. Version 2.0 replaces it with the hands-on comparison in 3.10.4, which is part of the evaluation in [05_Evaluation_Plan.md](05_Evaluation_Plan.md).

### 3.10 IDE extensions (added in v2)

CHA is now a VS Code extension, so a reviewer will compare it with what already runs in their editor. This section checks that level. Pages were read on 22 December 2026: Visual Studio Marketplace listings, VS Code docs and vendor docs. Matrix values follow section 1. A Marketplace listing is the publisher's own page, so a described mechanism counts as Yes and an assertion without one counts as Claimed. Install counts are from the Marketplace page header on that day. Grok Build (formerly Cursor) is a separate IDE, not a VS Code extension, and was not re-checked (3.1).

#### 3.10.1 A platform change that shapes CHA

- **Chat participants are deprecated.** VS Code's API docs now mark the Chat Participant API as deprecated and unsupported in the Copilot harness. It stays available for Local harness compatibility, and new Copilot integrations should not use it; the page does not define either harness. The recommended routes are agent plugins (skills plus an MCP server), MCP tools and MCP Apps, and extension tools (Language Model Tools). Bespoke model orchestration or editor UI that does not fit a tool-based workflow should stay in extension commands and views ([VS Code API: Chat participants](https://code.visualstudio.com/api/extension-guides/ai/chat); [migration guide](https://code.visualstudio.com/docs/agent-customization/migrate-customizations#_replace-chat-participants); [Language Model Tools](https://code.visualstudio.com/api/extension-guides/ai/tools); [MCP in VS Code](https://code.visualstudio.com/api/extension-guides/ai/mcp#mcp-apps)).
- **The Language Model API (`vscode.lm`) leans on Copilot.** All the guide's examples use Copilot as the vendor. Copilot's models need the user's consent through a dialog. The guide advises against a hard Copilot dependency in an extension that has other features, and against using the API in integration tests because of rate limits ([Language Model API guide](https://code.visualstudio.com/api/extension-guides/ai/language-model)).
- **Consequence for CHA** (design decision; constraint C-20 in 03). CHA owns its UI: an Ask webview view, a Knowledge Risk tree and an Open Questions tree. It calls a model only through `src/core/llm.ts`, with Gemini chosen in settings (a local Ollama option is designed but not built at baseline, 07 DL-22), so it needs no Copilot and the CLI and CI behave the same way. Offering CHA's retrieval or validator to other assistants as a Language Model Tool or MCP server is a Could item after W6.

#### 3.10.2 Capability matrix: IDE extensions

The legacy-language and published-evaluation columns of 3.8 are ND in every row here, so they are left out. The access column describes availability at a high level only; prices are not recorded.

| Extension (Marketplace ID; installs) | File/line citations | Deterministic citation check | Refusal when unsupported | Freshness per answer | Knowledge risk / ownership | Handover artefact | Self-host / local model | Access (high level) | Sources |
|---|---|---|---|---|---|---|---|---|---|
| GitLens (`eamodio.gitlens`; about 54.6M in the header, over 51M in the body text) | ND (no codebase Q&A in the free tier; Pro AI features explain changes and draft commit messages) | ND | ND | ND | **Yes, raw authorship only**: free inline blame, authorship summaries in CodeLens, heatmap annotations, a Contributors view. Aggregated ownership, truck factor and knowledge islands ND | ND | ND | Free Community tier; Pro for Commit Graph, Visual History and Worktrees on private repositories and for all AI features | [Marketplace: GitLens](https://marketplace.visualstudio.com/items?itemName=eamodio.gitlens); [GitKraken Help](https://help.gitkraken.com/gitlens/gitlens-features/) |
| CodeScene (`CodeScene.codescene-vscode`; 38,355) | ND | ND | ND | ND | ND in the extension, which scores code health and flags code smells as you type. Knowledge islands are documented for the web platform (3.4) | ND | Yes (an on-prem server URL setting; CodeScene Cloud otherwise). Its refactoring agent uses the user's own model-provider account. Offline analysis ND | Listed free; the Code Health Monitor is free for a limited period, later for customers only; telemetry is on by default | [Marketplace: CodeScene](https://marketplace.visualstudio.com/items?itemName=CodeScene.codescene-vscode); [web docs](https://codescene.io/docs/guides/social/knowledge-distribution.html) |
| GitHub Copilot Chat (installs not read) | ND for line ranges. A dropdown lists the files used; file and symbol names in responses are links [s] | **No**: the docs tell users to review answers against the source, and say search does not guarantee that every relevant file is found | ND | ND per answer; the docs say semantic results may be incomplete or out of date for local changes | ND | ND | No for indexing workspaces not on GitHub (indexable files are uploaded to GitHub); local model ND | Free plan, paid plans and a Student plan | [GitHub Docs: Chat in IDE](https://docs.github.com/en/copilot/how-tos/chat-with-copilot/chat-in-ide); [VS Code docs: workspace context](https://code.visualstudio.com/docs/agents/reference/workspace-context); [plans](https://github.com/features/copilot/plans) |
| Gemini Code Assist (`Google.geminicodeassist`; 5,932,613) | ND for workspace spans; the listed source citations name the documentation and code samples used | ND | ND | ND | ND | ND | ND | Listed free | [Marketplace: Gemini Code Assist](https://marketplace.visualstudio.com/items?itemName=Google.geminicodeassist) |
| Amazon Q Developer (`AmazonWebServices.amazon-q-vscode`; 1,906,197) and its successor Kiro | ND | ND | ND | ND | ND | ND (Kiro's Specs hold forward-looking requirements, design and tasks, not a handover) | ND | Q: free tier with an AWS Builder ID, Pro with SSO; IDE plugin support ends 30 April 2027. Kiro: IDE, VS Code extension, CLI and other surfaces; pricing not read | [Marketplace: Amazon Q](https://marketplace.visualstudio.com/items?itemName=AmazonWebServices.amazon-q-vscode); [Kiro docs](https://kiro.dev/docs/) |
| Claude Code extension (`anthropic.claude-code`; installs not read) | ND | ND | ND | ND | ND | ND | ND (the page lists cloud providers only: Amazon Bedrock, Google Cloud's Agent Platform, Microsoft Foundry, or an organisation's gateway) | Paid Claude plan or Console account; VS Code 1.94.0 or later | [Claude Code docs: VS Code](https://code.claude.com/docs/en/vs-code) |
| Codex extension (`openai.chatgpt`; 18,057,946) | ND | ND | ND | ND | ND | ND | ND (the CLI's `--oss` route to local models [s] is unverified for the extension) | Listed free; needs a ChatGPT Plus, Pro, Business, Edu or Enterprise plan | [Marketplace: Codex](https://marketplace.visualstudio.com/items?itemName=openai.chatgpt); [CLI guide](https://ynaito.dev/en/writing/codex-cli-local-models-oss/) |
| Continue (`Continue.continue`; 4,738,084) | ND | ND | ND | ND | ND | ND | ND on the listing | Listed free; Apache-2.0 | [Marketplace: Continue](https://marketplace.visualstudio.com/items?itemName=Continue.continue); [`@Codebase` deprecation](https://github.com/continuedev/continue/blob/main/docs/reference/deprecated-codebase.mdx) |
| Tabnine, legacy (`TabNine.tabnine-vscode`; 9,674,919) | ND | ND | ND | ND | ND | ND | ND | Listed as legacy; no new users are onboarded to this plugin | [Marketplace: Tabnine](https://marketplace.visualstudio.com/items?itemName=TabNine.tabnine-vscode) |
| Swimm (`Swimm.swimm`; 20,332) | Claimed (explanations and diagrams linked to the relevant code; format ND) | ND | ND | ND (auto-sync not mentioned on the listing) | ND | ND (code-coupled docs written by people, kept in the user's Git repositories) | Claimed (air-gapped deployments) | Listed free; the vendor is services-led since 2026 (3.3) | [Marketplace: Swimm](https://marketplace.visualstudio.com/items?itemName=Swimm.swimm) |
| Amp, a Sourcegraph spin-off [s] | ND | ND | ND | ND | ND | ND | ND | Editor extension reportedly retired early in 2026 in favour of the CLI (third-party source; older pages describe an active extension) | [better-design.com](https://better-design.com/blog/amp-code); [Amp news](https://ampcode.com/news/review) |
| Code Wiki's Gemini CLI extension [s] | ND | ND | ND | ND | ND | ND | ND | The local or private-repository extension was reportedly still on a waitlist on 6 May 2026; no official release and no Code Wiki IDE extension were found | [SmartScope](https://smartscope.blog/en/generative-ai/google-gemini/google-code-wiki-repository-documentation-guide/); [DevOps.com](https://devops.com/google-code-wiki-aims-to-solve-documentations-oldest-problem) |

**Notes on the rows.**

- **What the assistants use as context.** Copilot Chat's agents use semantic search, text search, grep, file search, usages and file reads ([VS Code docs: workspace context](https://code.visualstudio.com/docs/agents/reference/workspace-context)). The Claude Code extension adds a chat panel; by default it sees the open file and the selected text, and it can search and read the rest of the project ([Claude Code docs: VS Code](https://code.claude.com/docs/en/vs-code)). The Codex extension uses open files and selected code ([Marketplace: Codex](https://marketplace.visualstudio.com/items?itemName=openai.chatgpt)). Continue lists agent, chat, edit and autocomplete features ([Marketplace: Continue](https://marketplace.visualstudio.com/items?itemName=Continue.continue)).
- **Copilot's evidence.** Links on file names and symbols in chat responses date from 2024 ([VS Code 1.90 release notes](https://code.visualstudio.com/updates/v1_90), snippet; [GitHub Changelog, 29 October 2024](https://blog.github.com/changelog/2024-10-29-multi-file-editing-code-review-custom-instructions-and-more-for-github-copilot-in-vs-code-october-release-v0-22/), snippet). A VS Code issue reports that the list of files used can omit context that was actually loaded ([microsoft/vscode#279045](https://github.com/microsoft/vscode/issues/279045)).
- **GitLens on private repositories.** The richer views are free on public repositories and need Pro on private ones ([Marketplace: GitLens](https://marketplace.visualstudio.com/items?itemName=eamodio.gitlens); [GitKraken Help](https://help.gitkraken.com/gitlens/gitlens-features/)).

#### 3.10.3 What the IDE scan shows

These are inferences from the matrix above. ND is not proof of absence.

1. **Evidence is a file list, not a checked span (G1).** The strongest documented evidence is Copilot Chat's list of files used, plus links. Copilot's docs leave verification to the user. No extension read documents a span-level check of a verbatim quote, or a refusal when no evidence is found.
2. **Authorship in the editor is a commodity; aggregated risk is not (G2).** GitLens's free tier already shows line authorship to a very large install base. Aggregated knowledge risk (DOA ownership, truck factor, knowledge islands) is ND in every extension read, and so is any link between authorship and answers. Handover repositories are usually private client code (an inference), where GitLens's richer views need Pro.
3. **No handover artefact (G3).** Swimm links human-written docs to code; Kiro's Specs look forward to new work. Neither documents a pack with open questions for an outgoing team.
4. **Freshness is index-level (G4).** Copilot's docs say results may lag local changes. An extension can see HEAD move and re-check stored citations straight away (an inference; FR-47 in 03).
5. **Local options exist piecemeal (G6).** They are an on-prem server (CodeScene), claimed air-gapped deployment (Swimm) and the Codex CLI's local route [s]. Mainstream defaults send code to a cloud service, for example Copilot's upload of non-GitHub workspaces. A local model alone is not a differentiator. Local model plus verified citations plus aggregated risk is not documented in any extension read. CHA's design targets that combination, but its local model is not built at baseline (07, DL-22), so CHA does not demonstrate it unless CHA-55 is pulled back.
6. **Churn is high.** By December 2026 the Chat Participant API was marked deprecated (the version that deprecated it is not documented in the notes), Amazon Q's IDE plugins had an end-of-support date, Tabnine's plugin was listed as legacy, and Amp had reportedly dropped its extension [s]. This supports CHA owning its UI and its single model module (3.10.1).

#### 3.10.4 Validation step: a hands-on comparison (owned by 05)

Every cell above comes from listings and docs. Assistants may show file and line references in practice even where their docs are silent, so ND cells must not be read as *absent*. Version 2.0 therefore adds a short hands-on comparison to the evaluation. [05_Evaluation_Plan.md](05_Evaluation_Plan.md) owns the repository choice, the questions, the procedure and the recording sheet; this table states only what 01 needs from it.

| Item | Plan (all numbers proposed) |
|---|---|
| Size | 30–60 minutes and 5–10 questions, on public repository code only |
| Tools | Freely available IDE assistants, for example Gemini Code Assist, which its Marketplace listing shows as free. Copilot or Claude Code only if the student already has access. No paid sign-ups for this step |
| Questions | Include at least one question whose answer is not in the code, so that refusal behaviour can be observed |
| Recorded per question | Whether file or line references appear; whether they open the cited lines; whether quoted text really is in those lines (checked by hand); whether the tool says it cannot find an answer; whether any ownership information appears; the tool name, the version shown in VS Code, the model if shown, and the date |
| Not done | No scores, rankings or accuracy claims, and no statement about behaviour that was not observed |
| Effect on this document | Matrix cells in 3.10.2 gain an *observed on (date)* note. Observed behaviour is not promoted to a documented Yes |

---

## 4. Research prior art

### 4.1 LLM help for code understanding: user studies

**GILT: Nam, Macvean, Hellendoorn, Vasilescu, Myers, ICSE 2024** ([arXiv HTML](https://arxiv.org/html/2307.08177v3)). *Full text.* GILT is a VS Code plugin built on GPT-3.5-turbo.

| Item | Finding |
|---|---|
| Design | Within-subjects, counterbalanced (2 conditions × 2 orders): GILT vs web search. Two tasks: Bokeh (101 LOC) and Open3D (43 LOC), with 4 sub-tasks each and 20 minutes per task |
| Sample | 32 analysed: 16 students, 16 professionals |
| Sub-tasks completed | +0.47 (SE 0.16), p<0.01 (quasi-Poisson coefficient) |
| Completion time | −9.10 s (SE 57.26), not significant |
| Understanding quiz | +0.29 (SE 0.28), not significant |
| By group | Professionals +0.57 (SE 0.22), p<0.05; students +0.29 (SE 0.25), not significant |
| Prompting | Prompt success: 71% for professionals vs 58% for students. Students' success with button-based features: 85% (11/13) |

**Limitations the authors state:** the tasks had visible outputs; the libraries were deliberately less popular; some of the benefit may come from less context switching; lab setting, time pressure and novelty effects; n=32, skewed toward academia.

**Follow-ups** (snippet-level only):

- SPAC-B, an accuracy case study of a RAG assistant for project-specific questions ([ACM DL](https://dl.acm.org/doi/pdf/10.1145/3696630.3728719)).
- LACY, which turns expert mentoring into reusable code tours on a legacy codebase and argues that Q&A tools do not give newcomers structured learning paths ([arXiv 2603.25391](https://arxiv.org/html/2603.25391)).
- LLM-generated code tours that follow a failing test to the faulty method ([Balfroid et al. 2024](http://xdevroey.be/publications/balfroid-2024/balfroid-2024.pdf)).
- A thesis reporting self-rated comprehension rising from 5.40 to 6.80 (self-report) ([Sabanci thesis](https://research.sabanciuniv.edu/53623/1/10729389.pdf)).

No 2024–2026 controlled study of LLM assistants for onboarding or handover was found; the search was not exhaustive.

**A related caution.** METR studied experienced developers working on repositories they knew well. With early-2025 AI tools they took 19% longer, yet believed they were faster ([METR](https://metr.org/blog/2025-07-10-early-2025-ai-experienced-os-dev-study/)). That is the opposite condition to CHA's, so it is a reason to measure time objectively, not evidence about unfamiliar code. The page now marks these results as out of date and points to a February 2026 update, which the notes did not read.

**Implications for CHA:**

- GILT's counterbalanced design is the template for the three-condition peer study.
- GILT raised completion but not understanding, so CHA must measure *correct* answers, not just completed ones.
- Canned views help weaker prompters, which argues for per-module packs.
- *v2:* GILT was itself a VS Code plugin. CHA's v2 peer study also runs inside VS Code (05), so its setting is closer to GILT's than v1's CLI design was (an inference).

### 4.2 Repository-level documentation generation

| System | Method | Evaluation | Headline numbers | Not measured | Label |
|---|---|---|---|---|---|
| RepoAgent, 2024 ([arXiv](https://arxiv.org/html/2402.16667v1)) | Python AST plus Jedi references, forming a DAG; documents bottom-up; a git pre-commit hook regenerates only the affected objects, and does not fire when a referenced object changes | 9 Python repos; human preference vs human-written docs, 3 evaluators | Win rate 0.70 on Transformers (105/150) and 0.91 on LlamaIndex (137/150); parameter identification with gpt-4-0125: 0.9527 to 1.0 | No inter-rater agreement; the update hook was not evaluated; no claim-level correctness | full text |
| DocAgent, ACL 2025 ([arXiv](https://arxiv.org/html/2504.08725v3)) | Reader, Searcher, Writer, Verifier and Orchestrator agents, in topological order | 9 Python repos created after 1 January 2025 (366 components); completeness (AST/regex), helpfulness (GPT-4o judge, 1–5), truthfulness as Existence Ratio | Existence Ratio 95.74% vs chat baseline 61.10% vs FIM 45.04%; helpfulness 3.88 vs 2.95 vs 1.51 | Checks only that referenced entities exist, not that statements are true; no staleness | full text; the reader flagged table/text inconsistencies |
| CodeWiki, ACL 2026 ([arXiv](https://arxiv.org/html/2510.24428v6); [ACL Anthology](https://aclanthology.org/2026.findings-acl.288.pdf)) | tree-sitter dependency graph over 7 languages; recursive decomposition into modules; bottom-up synthesis | CodeWikiBench: 7 repos; rubrics derived from official docs by 3 LLMs; 3 LLM judges | 68.79±3.84 vs DeepWiki 64.06±3.60; deepwiki-open 50.05; OpenDeepWiki 47.13; loses on C/C++ (53.24 vs 56.39); human pilot with 3 participants, 7/9 preferences, not significant | Hallucination; staleness (future work only); cost; rubrics not human-verified | full text (ACL link snippet) |

**Related work:**

- **SWD-Bench** ([arXiv 2604.06793](https://arxiv.org/abs/2604.06793), preprint). *Abstract.*
  - It has 4,170 entries mined from PRs. Documentation quality is scored by whether an LLM can use the docs to detect, localise and complete functionality.
  - It argues that LLM-as-judge scoring is unreliable, reports limitations in current generation methods, and finds that source code adds value beyond the docs.
- **Doc-to-code traceability** ([arXiv 2506.16440](https://arxiv.org/abs/2506.16440)). *Snippet.* The best LLM reaches F1 of 79.4% and 80.4% on two datasets, but its fully correct relationship explanations range only from 42.9% to 71.1%.

**Implication:** the state of the art scores documentation by coverage and preference, not by whether each claim can be verified or is still current. RepoAgent has an update hook, but it was never evaluated.

### 4.3 Retrieval evidence: vector vs agentic vs graph

- **Deep Agentic Search for Repository-Level Code QA** ([arXiv 2608.01507](https://arxiv.org/abs/2608.01507), August 2026). *Full text.*
  - **Setup:** 720 SWE-QA questions over 15 repos and four models. An index-based semantic-search agent is compared with a deep agentic search agent that plans and delegates to sub-agents.
  - **Result:** semantic search was correct 65.2% of the time vs 46.2% for deep agentic search, at under half the cost per correct answer.
  - **Judge validity:** 87.0% agreement with a human panel on 800 answers, Cohen's κ 0.78.
  - **Failure analysis:** 41.8% of deep-search failures happened at the hand-off from planner to sub-agent, and were usually silent, confident-sounding wrong answers.
  - **Threats:** one harness per paradigm, a single benchmark, Python only.
- **StackRepoQA** ([arXiv HTML](https://arxiv.org/html/2603.26567v1), PROMISE 2026). *Full text via automated reader.*
  - **Dataset and judge:** 1,318 Stack Overflow questions over 134 Java repos. Human–LLM weighted κ 0.77–0.87 on 30 responses.
  - **Memorisation:** questions posted after the training cutoff scored lower: Claude 6.59 → 5.44 (p=0.0009); GPT-4o 6.97 → 5.97 (p=0.0024).
  - **Augmentation:** it raised post-cutoff scores only from 5.44 to 5.68.
  - **Ablation:** File-RAG 5.66 and Graph-RAG 6.12 on related questions. One table/text conflict is unresolved.
  - **Limitations:** Java only; accepted answers used as a correctness proxy; an LLM judge.
- **SWE-QA** ([arXiv](https://arxiv.org/abs/2509.14635); [ACL Anthology](https://aclanthology.org/2026.findings-acl.402/); [repository](https://github.com/peng-weihan/SWE-QA-Bench)).
  - Its size differs by source: 576 pairs from 11 repos (arXiv abstract), 720 pairs from 12 repos (ACL Anthology), and 15 pinned repos (code repository).
  - It is scored by an LLM judge. *Abstract/snippet.*
  - In v1, Cursor scored 47.40 and the SWE-QA agent with Claude 3.7 Sonnet scored 47.82 ([third-party review](https://liner.com/review/sweqa-can-language-models-answer-repositorylevel-code-questions)). *Snippet, secondary.*
- **Citation-Grounded Code Comprehension** ([arXiv 2512.12117](https://arxiv.org/html/2512.12117v1)). *Full text, single-author preprint.* It combines BM25, BGE embeddings and Neo4j import-graph expansion, tested on 30 Python repos with 180 queries:

  | Retrieval | Citation accuracy | Precision | Recall |
  |---|---|---|---|
  | BM25 | 74% | 89% | 61% |
  | Dense (BGE) | 78% | 72% | 85% |
  | Hybrid (α=0.45) | 92% | 87% | 91% |

  Graph expansion raised cross-file completeness from 58% to 82%. However, α was tuned on the same 180 questions, so the result may be optimistic.
- **Graph agents target localization and patching, not QA.**
  - LocAgent reports up to 92.7% file-level localization accuracy ([arXiv 2503.09089](https://arxiv.org/abs/2503.09089)).
  - RepoGraph improves SWE-bench systems ([arXiv 2410.14684](https://arxiv.org/abs/2410.14684)).
  - CodexGraph claims competitive results without giving numbers in its abstract ([arXiv 2408.03910](https://arxiv.org/abs/2408.03910)).
  - All three are abstract-level reads.
- **Practitioner signals point the other way.**
  - A post on X by Boris Cherny prefers agentic search to RAG ([X post](https://x.com/bcherny/status/2017824286489383315), snippet).
  - Continue deprecated its embeddings-based `@Codebase` ([Continue docs](https://github.com/continuedev/continue/blob/main/docs/reference/deprecated-codebase.mdx)).
  - A practitioner blog found no controlled benchmark comparing agentic search with vector RAG for code ([masterprompting.net](https://masterprompting.net/blog/agentic-search-vs-vector-rag-claude-code)). *Snippet.*

**Implications for CHA:**

- For read-only QA, hybrid full-text plus vector retrieval with rank fusion is consistent with the best evidence available.
- A thin import-graph expansion is justified only as a stretch goal.
- Memorisation is a real confound. CHA therefore needs a no-retrieval baseline and a contamination-control repository.

### 4.4 Citation and attribution verification

- **ALCE: Gao, Yen, Yu, Chen, EMNLP 2023** ([arXiv HTML](https://arxiv.org/html/2305.14627v2); [abstract](https://arxiv.org/abs/2305.14627)). *Full text.*
  - **Metrics:** citation recall and precision, judged by an NLI model (TRUE, T5-11B).
  - **Agreement with humans:** κ about 0.70 for recall and 0.53 for precision.
  - **Best results (recall/precision):** ASQA 84.8/81.6 and ELI5 69.3/67.8 (ChatGPT with reranking); QAMPARI 27.4/28.5 (GPT-4).
  - **Known limits:**
    - about half of ELI5 outputs lack full citation support;
    - the NLI checker cannot detect partial support;
    - there are no code tasks;
    - there is no notion of a correct refusal (this last point is the notes' inference).
- **Citation-Grounded Code Comprehension** ([arXiv HTML](https://arxiv.org/html/2512.12117v1); [PDF](https://arxiv.org/pdf/2512.12117)). *Full text.*
  - **Method:** answers end with `[file:start-end]`. A regex extracts the citations, and interval arithmetic checks that each range overlaps a retrieved chunk.
  - **Auto-cite fallback:** if the model gives no citation, the system appends the top chunk.
  - **Per-model results (valid self-citation / hallucination):** DeepSeek-Coder-6.7B 88% / 2%; Mistral-7B 62% / 19%.
  - **Failures found by manual inspection:** paths that look plausible but do not exist, and the right file with line numbers off by 10–50 ([PDF](https://arxiv.org/pdf/2512.12117), snippet).
  - **Internal inconsistencies:** the abstract claims zero hallucinations, but Sec. 3.2 flags 8%; it claims zero false positives, but Sec. 4.6 reports 3%.
  - **The key point:** the check verifies location, not content.
- **Beyond Document Grounding** ([arXiv 2607.00895](https://arxiv.org/html/2607.00895)). *Snippet.*
  - A span-level hallucination benchmark with 18,524 code examples from 53 SWE-bench repos, including fabricated identifiers and line references.
  - A 2B-parameter detector gets 0.689 span-F1 overall and 0.602 on code-agent answers. This is learned detection, not a deterministic check.
- **SIREN**, cited in [2512.12117](https://arxiv.org/pdf/2512.12117), detects hallucinated API usage against API docs with 83% precision. It needs complete docs and does not check file locations. *Snippet.*
- **RepoEviAgent** ([arXiv 2611.31873](https://arxiv.org/pdf/2611.31873)) is described as evidence-grounded repo QA. *Snippet only, not read.* It is a possible counterexample to G1 and must be read before any novelty claim is made.
- **RAG evaluation libraries** (RAGAS, TruLens, DeepEval) provide LLM-judged faithfulness and groundedness. None checks that a cited file:line exists ([RAGAS](https://docs.ragas.io/en/stable/concepts/metrics/available_metrics/); [TruLens](https://www.trulens.org/getting_started/core_concepts/rag_triad/); [DeepEval](https://deepeval.com/docs/metrics-introduction)).

**Implications for CHA:**

- CHA's validator should be stricter than prior art. It should check that the quote really appears in the cited span, not just that the range overlaps retrieved chunks.
- It should refuse rather than auto-cite.
- One weakness remains even then: a quote can match exactly and still fail to support the claim. Only human labels can measure that.

### 4.5 Truck factor

- **Avelino, Passos, Hora, Valente, ICPC 2016** ([arXiv 1604.06766](https://arxiv.org/abs/1604.06766)). *Full text.*
  - **Pipeline:**
    1. Filter vendored code with Linguist.
    2. Merge aliases (same email, or names within Levenshtein distance ≤1).
    3. Trace history with `git log --find-renames`.
  - **Degree of authorship:** `DOA = 3.293 + 1.098·FA + 0.164·DL − 0.321·ln(1 + AC)`. FA = 1 if the developer created the file; DL = the developer's changes to it; AC = changes by others.
  - **Authorship rule:** normalised DOA > 0.75 and absolute DOA ≥ 3.293.
  - **Truck factor:** greedily remove the top author until the remaining authors cover fewer than 50% of files.
  - **Corpus:** 133 GitHub systems in 6 languages; 65% have a truck factor ≤2.
  - **Survey:** answers from 67 of 114 systems (59%). 84% agreed or partially agreed that the truck-factor authors are the main authors; 53% gave positive or partially positive feedback on the values.
  - **Weaknesses raised by developers and the authors:**
    - all files are weighted equally;
    - recency is ignored;
    - institutional memory cannot be measured from commits;
    - history is lost through migrations, renames, copies and splits;
    - the weights were fitted on other systems.
- **Ferreira, Valente, Ferreira, ICPC 2017** ([author PDF](https://homepages.dcc.ufmg.br/~mtov/pub/2017-icpc.pdf)). *Full text.*
  - **Oracle:** 35 systems with developer-confirmed truck factors.
  - **Exact matches:** AVL (Avelino) 71.4%, CST 68.6%, RIG 34.3%.
  - **AVL by group:** 100% for systems with truck factor 1 (20 systems), 30% for the middle group, and 50% for truck factor ≥6 (2 systems).
  - **Shared failure:** all three algorithms miss developers whose importance is social. In symfony (truck factor 15), one truck-factor developer ranked only 22nd by commits.
  - A 2019 journal extension exists ([Springer](https://link.springer.com/article/10.1007/s11219-019-09457-2)). *Snippet.*
- **Bus Factor in Practice: Jabrayilzade et al., ICSE-SEIP 2022** ([arXiv 2202.01523](https://arxiv.org/abs/2202.01523)). *Abstract.*
  - A survey of 269 engineers found that tools using only version control ignore knowledge created in code review and meetings.
  - A multimodal algorithm did slightly better than Avelino's tool on 13 JetBrains projects.
  - The threshold value affects the computed bus factor ([Bilkent PDF](https://repository.bilkent.edu.tr/server/api/core/bitstreams/4859b524-07f8-4a87-813a-b800f909e3b9/content)). *Snippet.*

**Implications for CHA:**

- Implement AVL exactly as specified and validate it against the reference tool.
- Prefer per-module truck factor and knowledge islands over a single repo-wide number.
- Show confidence warnings. How squash merges bias DOA is unquantified in the papers read (an inference).

### 4.6 Knowledge loss and succession

- **Rigby, Zhu, Donadelli, Mockus, ICSE 2016** ([ACM DL](https://dl.acm.org/doi/10.1145/2884781.2884851)). *Abstract.*
  - Knowledge loss is measured as abandoned files and modelled as *Knowledge at Risk*.
  - Projects are exposed to losses more than 3× the expected loss (historical distribution) and more than 5× (historical simulation).
  - Monte Carlo scenarios show that simplistic truck-factor estimates exaggerate the potential loss.
  - Recommending successors reduces expected loss by up to 15%.
  - Ferreira et al. record the debate: Rigby et al. argue truck-factor scenarios are unrealistic for large projects, and Ferreira et al. counter that the computation still identifies key developers ([Ferreira et al.](https://homepages.dcc.ufmg.br/~mtov/pub/2017-icpc.pdf)). *Full text.*
- **Mockus, Succession, ICSE 2009** ([ICSE 2009 programme](https://www.cs.uoregon.edu/events/icse2009/research/); [dblp](https://dblp.uni-trier.de/db/conf/icse/icse2009.html)). *Abstract.* It proposes measures of succession, evaluated on 10 offshoring successions. The best measure pinpoints the most likely mentors.
- **Nassif and Robillard, ESEC/FSE 2021** ([PDF](https://www.cs.mcgill.ca/~martin/papers/esecfse2021.pdf)). *Snippet.* This interview study questions the truck-factor assumption that a departure is sudden, complete and permanent.

**Implication:** handover is a *planned succession*. None of these works pairs a knowledge-loss metric with an artefact that actually transfers the knowledge (the notes' inference).

### 4.7 Documentation staleness

**Tan, Wagner, Treude** ([arXiv 2212.01479](https://arxiv.org/abs/2212.01479)). *Full text.*

- **Method:** a regex-based detector for references in README and wiki docs to code elements that no longer exist anywhere in the repository.
- **Top-1000 GitHub projects (991 analysed):**
  - 3.9% of code-element references (7,910/201,852) are currently outdated;
  - 19.2% of documents contain at least one;
  - 28.9% of projects (265/918) have at least one outdated document;
  - 82.3% of projects were outdated at some point in their history.
- **Google projects:** 2.7% of references and 9.7% of documents are outdated.
- **Duration:** references stayed outdated for 4.7 years on average (top-1000) and 4.2 years (Google).
- **Maintainer response:** issues were filed with 15 Google projects. 4 responded positively, 4 called the reports false positives, and 7 did not respond. 5 of 19 reported instances were fixed.
- **Limitation:** the detector cannot find outdated relationships when the code elements still exist.
- **Context:** Tan et al. quote the 2017 Open Source Survey, in which 93% of respondents observed incomplete or outdated documentation.

**Implication:** CHA anchors each claim to a verbatim quote at a pinned SHA. Re-checking those quotes can detect code that changed but still exists, which is the case Tan et al. cannot see (an inference; untested).

### 4.8 Onboarding

- **Ju, Sajnani, Kelly, Herzig, ICSE 2021** ([arXiv 2103.05055](https://arxiv.org/abs/2103.05055)). *Full text.* Microsoft developers who moved to a new team.
  - **Data:** interviews with 32 developers and 15 managers; surveys of 189 developers and 37 managers.
  - **Mentors:** 14 of 18 developers who had a mentor found them helpful.
  - **Survey agreement:**
    - 90% of developers: complete, clear, up-to-date documentation helps learning;
    - 93% of managers: endorse creating newcomer-friendly documentation;
    - 98%: a safe environment for asking questions helps;
    - 92%: explaining the team's big picture helps.
- **Steinmacher et al., CSCW 2015** ([PDF](https://igor.pro.br/publications/conf-cscw-SteinmacherCGR15.pdf)). *Snippet.* A model of 58 barriers (13 of them social) in 6 categories, including documentation problems and technical hurdles.
- **Santos, Felizardo, Gerosa, Steinmacher, SLR** ([arXiv 2408.15989](https://arxiv.org/abs/2408.15989)). *Abstract.*
  - It reviews 32 primary studies. Recommendation systems are the most common approach, and lab experiments the most common evaluation.
  - Many onboarding barriers remain unaddressed by tools.
- **Zhou and Mockus, FSE 2010** ([authors' slides](https://web.eecs.utk.edu/~audris/papers/fluency-slides.pdf)). *Authors' slides, labelled as hypotheses; paper wording unverified.*
  - The study covered projects offshored from the US to India.
  - Interviewees estimated 2–6 months to become productive on small and medium projects, and about 12 months on large ones.
  - The slides hypothesise at least three years to fluency on large projects.
- **Avelino et al.'s survey:** developers usually considered documentation the best practice for surviving a truck-factor episode ([arXiv 1604.06766](https://arxiv.org/abs/1604.06766)). *Full text.*

**Implications for CHA:**

- Confidence and socialisation matter as much as facts. The peer study should therefore include a confidence measure and a who-would-you-ask measure.
- CHA prepares a better handover conversation. It does not replace mentors.

---

## 5. Gap analysis

**Scales used below. Both are the author's assessments, not sourced facts.**

- **Severity for handover:**
  - *High*: could lead an incoming team to act on wrong information, or to miss a concentrated-knowledge risk before sign-off.
  - *Medium*: weakens or slows the handover, but humans usually catch it.
  - *Low*: an inconvenience.
- **Closable by a student prototype** (Week 0 plus six weeks, with Week 6 required since v2.1; see [07_Project_Plan_and_Roadmap.md](07_Project_Plan_and_Roadmap.md)): *fully* / *partially* / *not*.
- **IDE re-check (v2):** the result of checking the gap against the IDE extensions in 3.10.

| ID | Gap | Severity | Closable by CHA | IDE re-check (v2) |
|---|---|---|---|---|
| G1 | No documented deterministic verification of cited evidence, combined with refusal | High | Partially | **Holds** |
| G2 | Git-derived knowledge risk is separate from Q&A and documentation | High | Fully (at prototype scope, for the narrowed claim) | **Holds, narrowed**: line authorship in the editor is a free commodity (GitLens); aggregated risk linked to answers is not documented |
| G3 | No code-grounded handover artefact with open questions for the outgoing team | High | Partially | **Holds** |
| G4 | Freshness is handled by regeneration, not per answer or claim | Medium | Partially | **Holds** |
| G5 | Evaluation is opaque, vendor-run or judged only by an LLM | Medium | Partially | Not affected; no extension listing read documents a published evaluation |
| G6 | Privacy, self-hosting and vendor churn constrain use on client code | High for client code; Low for this prototype | Partially | **Partial**: local options exist piecemeal; mainstream defaults upload code |
| G7 | Legacy-language coverage is locked in sales-led suites | High where legacy is in scope | Not | Not affected |
| G8 | Tacit knowledge outside the code | High | Not | Not affected |
| G9 | Enterprise scale and multi-repository context | Medium (single application) to High (estate) | Not | Not affected |

### G1. No documented deterministic verification of cited evidence, combined with refusal

- **Statement.** Several tools already claim citations or line-level traceability:
  - Swimm and AWS Transform (vendor claims);
  - Google Code Wiki (hyperlinks to code files and definitions);
  - Qodo (code citations, snippet);
  - Unblocked (source links).

  So the gap is **not** an absence of citations. The gap is that no surveyed tool or paper documents two things together:
  - (a) a deterministic check that a verbatim quote lies inside the cited file:line range at a pinned commit, and inside the retrieved context;
  - (b) an explicit refusal when no claim survives that check.
- **Evidence.**
  - The deterministic-check and refusal columns are ND in all 24 rows of 3.8 and all 12 rows of 3.10.2. The one exception is Copilot Chat's check column, which is No: its docs leave review to the user ([VS Code docs: workspace context](https://code.visualstudio.com/docs/agents/reference/workspace-context)).
  - ALCE checks citations with NLI (κ 0.70 recall, 0.53 precision). It cannot detect partial support and covers no code ([ALCE](https://arxiv.org/html/2305.14627v2)).
  - The closest code work checks only that line ranges overlap retrieved chunks, and auto-cites the top chunk when the model gives no citation ([arXiv 2512.12117](https://arxiv.org/html/2512.12117v1)).
  - DocAgent's Existence Ratio checks only that referenced entities exist ([DocAgent](https://arxiv.org/html/2504.08725v3)).
  - 41.8% of deep-agentic-search failures were usually silent hand-off errors ([arXiv 2608.01507](https://arxiv.org/abs/2608.01507)).
  - Maintainers report convincing but wrong DeepWiki pages ([HN](https://news.ycombinator.com/item?id=45884860)). *Anecdotal.*
  - Span-level hallucination detection exists, but it is learned, not deterministic ([arXiv 2607.00895](https://arxiv.org/html/2607.00895), snippet).
  - **Unread lead:** RepoEviAgent ([arXiv 2611.31873](https://arxiv.org/pdf/2611.31873), snippet).
- **Who it hurts.**
  - The incoming engineer, who acts on a confident wrong answer.
  - The client application owner, who may accept evidence that does not resolve to real lines.
  - The KT lead, who reports coverage based on unchecked answers.
- **Severity:** High.
- **Closable: partially.** Path, line-range and quote-match checks can be fully deterministic. *Semantic support* cannot: a quote can match exactly and still not support the claim. This is ALCE's partial-support limit, carried over to code.
- **v2 IDE re-check: holds.** In the editor, the strongest documented evidence is Copilot Chat's list of files used, and its docs leave verification to the user. Verification and refusal are ND for every other extension read (3.10.2). CHA therefore claims that each claim's file:line range and verbatim quote are machine-checked at a pinned commit, and that unsupported claims are removed or refused. It does **not** claim to be the first tool to cite files.
- **CHA design response (v2 module names).**
  - `src/core/answer.ts` asks `src/core/llm.ts` (`generateJson`) for claims and re-validates the returned JSON against the schema with Ajv. Each claim carries 1–3 citations (proposed), each a path, start line, end line and short verbatim quote; a claim survives only if every citation passes.
  - `src/core/validator.ts` re-reads the exact bytes with `git show <sha>:<path>` and checks four things:
    1. the path exists at the SHA;
    2. the line range is valid;
    3. the normalised quote lies inside the cited span;
    4. the citation lies inside the retrieved context.
  - Claims that fail are removed and listed as unsupported.
  - If no claim survives, CHA refuses, names the SHA and lists candidate files the user can open (FR-25). There is deliberately no auto-cite fallback.
  - The Ask view shows claims, verbatim cited lines, verdicts and refusals as text (FR-41). Clicking a citation re-checks that the path is inside the repository, then opens the file at that range (FR-42). `cha ask` returns the same result in the CLI.
  - Every answer is stored in `qa_log`.
  - Semantic support is measured with human labels and a faithfulness judge that is validated against humans.

### G2. Git-derived knowledge risk is separate from Q&A and documentation

- **Statement.**
  - Computed ownership, truck factor and knowledge islands are documented only in standalone analytics tools (CodeScene, Code Maat, Git Truck) and a research tool (aserg-ufmg).
  - No surveyed Q&A, wiki or legacy tool documents them, and no IDE extension read does either (3.10.2).
  - None of the documentation generators in 4.2 includes any people context.
  - The closest features are Unblocked's expertise topology (a vendor claim, not stated as git-derived) and Backstage's declared owners.
  - Where risk is computed, its known validity limits are not documented next to the number. CodeScene's inconclusive label is the one exception found.
- **Evidence.**
  - Matrix column 5 (section 3.8); [CodeScene](https://codescene.io/docs/guides/social/knowledge-distribution.html).
  - 65% of 133 systems have a truck factor ≤2 ([Avelino et al.](https://arxiv.org/abs/1604.06766)).
  - Accuracy falls for high truck factors, and socially important developers are missed ([Ferreira et al.](https://homepages.dcc.ufmg.br/~mtov/pub/2017-icpc.pdf)).
  - The threshold choice changes results, and review and meeting knowledge is ignored ([Bus Factor in Practice](https://arxiv.org/abs/2202.01523)).
  - 29.6% of professional developers hit knowledge silos 10+ times a week ([Stack Overflow 2024](https://survey.stackoverflow.co/2024/professional-developers)).
- **Who it hurts.**
  - The KT lead, who plans sessions without a risk map.
  - The delivery manager.
  - The outgoing expert, whose time gets spent evenly rather than where knowledge is concentrated.
- **Severity:** High.
- **Closable: fully, at prototype scope** (one repository with enough history). CHA can compute the risk and show it beside cited answers, with confidence warnings. Knowledge that never reaches commits stays open (G8).
- **v2 IDE re-check: holds, but narrowed.**
  - Line authorship inside the editor is a free, widespread commodity. GitLens's free tier shows inline blame, authorship summaries in CodeLens, heatmaps and a Contributors view, and its listing shows about 54.6M installs ([Marketplace: GitLens](https://marketplace.visualstudio.com/items?itemName=eamodio.gitlens)).
  - Aggregated risk in the editor is ND. CodeScene's VS Code extension lists code health, code smells and refactoring only; its knowledge islands are documented for the web platform ([Marketplace: CodeScene](https://marketplace.visualstudio.com/items?itemName=CodeScene.codescene-vscode); [CodeScene docs](https://codescene.io/docs/guides/social/knowledge-distribution.html)).
  - No extension read documents a link between authorship and answers or documentation.
  - **What CHA claims:** aggregated DOA ownership, truck factor and knowledge islands per file and module, linked to answers and handover packs. **What it does not claim:** showing who wrote a line in the editor.
- **CHA design response (v2 module names).**
  - **Mining.** `src/core/gitmine.ts` runs `git log --use-mailmap --no-merges --find-renames --numstat -z` through `execFile` with an argument array and no shell (SEC-07). It filters bots, writes `authors` and `file_authorship` rows, and keeps author data minimal (SEC-13).
  - **Analysis.** `src/core/analysis.ts` implements Avelino's DOA and truck factor, knowledge islands and churn hotspots. One core result feeds `cha risk` (FR-17) and the Knowledge Risk tree (FR-43), and is embedded in every pack.
  - **Not rebuilt.** Line blame, heatmaps and commit graphs stay with GitLens (section 6).
  - **Confidence warnings** fire for:
    - thin history, e.g. CardDemo's ~32 commits ([CardDemo](https://github.com/aws-samples/aws-mainframe-modernization-carddemo));
    - possibly imported history (OFBiz; an inference);
    - unresolved aliases.
  - **No person-level scores.** Risk is reported per file and per module, never as scores for individuals.

### G3. No code-grounded handover artefact with open questions for the outgoing team

- **Statement.** The handover problem is recognised, but it is served by services engagements and human SMEs:
  - IBM frames it as retiring experts;
  - Swimm's SMEs confirm domain terms;
  - AWS stresses that nothing is lost.

  Adjacent tools generate handover questions or quizzes ([Handover AI](https://www.gethandover.ai/), vendor site; [KT portal on GitHub](https://github.com/JaysreeSS/knowledge-transfer-project), GitHub project), but the notes do not show them grounding those questions in code evidence or git-derived risk.

  No surveyed source documents a per-module artefact that combines all of the following:
  - cited summaries;
  - dependencies;
  - a knowledge-risk table;
  - open questions for the outgoing team, each with an answered or open status.

  No named GenAI knowledge-transition product from the large Indian services firms was found publicly. Their public material is general platforms and positioning ([Infosys Mana](https://techcrunch.com/2016/04/28/new-infosys-ai-tool-could-change-the-way-companies-maintain-complex-systems), company claim via news; [Hexaware blog](https://hexaware.com/blogs/ai-powered-knowledge-transfer-from-knowledge-handoffs-to-knowledge-on-demand/), company blog). Unpublished internal tools probably exist.
- **Evidence.**
  - [swimm.io](https://swimm.io/); [IBM](https://www.ibm.com/products/watsonx-code-assistant-z); [AWS](https://aws.amazon.com/transform/mainframe/).
  - Incumbents have a double role ([Olzmann et al.](https://www.researchgate.net/profile/Matthias-Olzmann/publication/268167433_A_New_Conceptual_and_Operational_Framework_for_the_Switching_of_IT_Outsourcing_Providers/links/547cad130cf2cfe203c1fa67/A-New-Conceptual-and-Operational-Framework-for-the-Switching-of-IT-Outsourcing-Providers.pdf), snippet).
  - Sign-off is per process and needs evidence ([Trupeer](https://www.trupeer.ai/blog/vendor-to-vendor-transition), vendor blog).
  - LACY argues that Q&A tools do not give newcomers structured learning paths ([arXiv 2603.25391](https://arxiv.org/html/2603.25391), snippet).
  - GILT students struggled to write prompts ([GILT](https://arxiv.org/html/2307.08177v3)).
  - Knowledge-loss research measures loss but offers no transfer artefact ([Rigby et al.](https://dl.acm.org/doi/10.1145/2884781.2884851); the notes' inference).
- **Who it hurts.** The outgoing expert, the KT lead, and the client application owner.
- **Severity:** High.
- **Closable: partially.** CHA can generate and track the pack. Whether its questions actually save expert time, or count as sign-off evidence, needs practitioner validation. A student can only begin that, through the planned 3–5 discovery interviews and peer review.
- **v2 IDE re-check: holds.** Swimm's extension links human-written docs to code, and Kiro's Specs hold forward-looking requirements, design and tasks ([Marketplace: Swimm](https://marketplace.visualstudio.com/items?itemName=Swimm.swimm); [Kiro docs](https://kiro.dev/docs/)). Neither documents a handover pack with open questions for the outgoing team, and no other extension read does.
- **CHA design response (v2 module names).**
  - `src/core/pack.ts` writes one Markdown pack per module, containing:
    - a cited summary;
    - inbound and outbound dependencies (from `deps`);
    - a risk table;
    - open questions, generated from high-risk files and from refused questions.
  - The data lives in the `packs` and `open_questions` tables, with a review status.
  - The extension opens each pack as a Markdown document with a DRAFT banner; an Approve command records the review, and only reviewed packs are exported (FR-30, FR-46). The Open Questions tree tracks each question's status (FR-44). `cha pack` does the same from the CLI.
  - A human must review a pack before it is shared. CHA never marks KT complete.

### G4. Freshness is handled by regeneration, not per answer or claim

- **Statement.** Tools keep content fresh in three ways:
  - regenerating docs or re-syncing an index (Code Wiki, IBM, Swimm's claim, Mintlify's PR-triggered doc PRs, Copilot's re-index);
  - weighting recency (Unblocked, Stack Internal);
  - nothing yet: Backstage has staleness only on its roadmap.

  None documents flagging that the cited lines behind a *specific* answer or pack claim changed after it was produced.
- **Evidence.**
  - [Code Wiki](https://developers.googleblog.com/en/introducing-code-wiki-accelerating-your-code-understanding/); [Mintlify](https://www.mintlify.com/docs/agent/workflows); [Backstage](https://backstage.io/docs/features/techdocs/).
  - Tan et al.: 28.9% of top projects have outdated references, which persist 4.7 years on average, and the approach cannot detect changes to elements that still exist ([Tan et al.](https://arxiv.org/abs/2212.01479)).
  - RepoAgent's update hook was not evaluated ([RepoAgent](https://arxiv.org/html/2402.16667v1)).
  - CodeWiki lists updating as future work ([CodeWiki](https://arxiv.org/html/2510.24428v6)).
  - Outdated names reportedly triggered DeepWiki errors ([HN](https://news.ycombinator.com/item?id=45884860)). *Anecdotal.*
- **Who it hurts.** The incoming engineer and the client application owner during hypercare, when a pack drifts after sign-off.
- **Severity:** Medium.
- **Closable: partially.** Span-level drift is deterministic to detect: the quote no longer appears in the range, or the file has moved or been deleted. Semantic drift caused by changes elsewhere in the code is not detected.
- **v2 IDE re-check: holds, and the extension makes the response cheaper.** Copilot's docs say semantic results may be incomplete or out of date for local changes ([VS Code docs: workspace context](https://code.visualstudio.com/docs/agents/reference/workspace-context)); no extension read documents per-claim freshness. An extension sees HEAD change, so it can re-check stored citations at once, which a batch service could not do as naturally (an inference).
- **CHA design response (v2 module names).**
  - Every citation stores the repo SHA.
  - `src/core/validator.ts` re-validates the stored citations at a newer SHA and marks each `valid`, `moved` or `stale`. It runs through `cha recheck`, a command, and a hook that fires when HEAD changes and re-checks the citations whose files changed (FR-31, FR-47).

### G5. Evaluation is opaque, vendor-run or judged only by an LLM

- **Statement.**
  - Vendor accuracy numbers come without published methods.
  - The one peer-reviewed head-to-head uses LLM judges with rubrics that were not human-verified, and its authors built the competing system.
  - Documentation generators are scored on coverage or preference.
  - Benchmarks on popular repositories are confounded by memorisation.
  - The only controlled user study of LLM help for comprehension used unverified answers on tasks of about 100 LOC or less.
- **Evidence.**
  - Vendor claims: Swimm ([site](https://swimm.io/)), CAST ([site](https://www.castsoftware.com/imaging)), Unblocked ([site](https://getunblocked.com/)), Augment ([site](https://www.augmentcode.com/context-engine)).
  - Tricentis/Tabnine claims an accuracy gain of up to two times ([ERP Today](https://erp.today/tricentis-acquires-tabnine-ai-testing-agents-enterprise-context/), snippet).
  - Qodo's self-run benchmark ([Qodo blog](https://www.qodo.ai/blog/deepcodebench-real-world-codebase-understanding-by-qa-benchmarking/)).
  - CodeWikiBench ([arXiv](https://arxiv.org/abs/2510.24428)).
  - SWD-Bench's critique of LLM judges ([arXiv 2604.06793](https://arxiv.org/abs/2604.06793)).
  - The StackRepoQA post-cutoff drop ([arXiv](https://arxiv.org/html/2603.26567v1)).
  - GILT ([arXiv](https://arxiv.org/html/2307.08177v3)).
- **Who it hurts.** KT leads, delivery managers and InfoSec reviewers choosing tools. It also limits how far this project's own claims can be trusted.
- **Severity:** Medium.
- **Closable: partially.** CHA can publish a reproducible evaluation within its own scope. The planned peer study with 6–10 student participants is early evidence, not an independent multi-tool benchmark or a practitioner study.
- **v2 IDE re-check: not affected.** The published-evaluation column is ND for every extension in 3.10.2.
- **CHA design response (v2 file names).**
  - `eval/` holds `questions/*.jsonl` (answerable and unanswerable questions), `rubric.md`, `run_eval.ts`, and recorded model responses in `cassettes/`, so CI reruns the evaluation without an API key; the key never enters a cassette. `judge.ts` is used only if it agrees well enough with human labels, and `study_chat.ts` serves the no-retrieval peer-study condition.
  - The peer study is counterbalanced across three conditions and runs entirely in VS Code: built-in search only, with CHA disabled; an LLM without retrieval through `study_chat.ts` in the integrated terminal; and the CHA extension.
  - A no-retrieval baseline and a contamination-control repository estimate how much comes from memorisation.
  - LLM-judge scores are reported only alongside their agreement with human labels.
  - A short hands-on comparison with freely available IDE assistants adds qualitative context and records observed behaviour only (3.10.4).
  - Failures are published, not hidden.

### G6. Privacy, self-hosting and vendor churn constrain use on client code

- **Statement.**
  - **Self-hosting is scarce.** It is mostly an enterprise-tier or engagement feature (Greptile, Unblocked, Swimm, CAST, IBM), or comes from open-source building blocks. Some cloud services upload code, for example Copilot's indexing of repositories hosted outside GitHub.
  - **Provider terms limit what may be sent.** Gemini's unpaid tier may use inputs to improve products, allows human review, and tells users not to submit confidential information. The paid tier logs prompts for 55 days for abuse monitoring.
  - **Vendor churn in 2026** (section 3.7) adds lock-in risk.
  - **Repository content is untrusted input.** It can carry indirect prompt injection, and OWASP notes that no method is confirmed to prevent it fully.
- **Evidence.**
  - [Greptile pricing](https://www.greptile.com/pricing); [GitHub Docs](https://docs.github.com/en/copilot/concepts/context/repository-indexing).
  - [Gemini API terms](https://aistudio.google.com/docs/terms); [Gemini usage policies](https://aistudio.google.com/docs/usage-policies).
  - The Tabnine roadmap-risk note ([Beri.net](https://www.beri.net/article/tricentis-tabnine-acquisition-air-gapped-coding-assistant-roadmap-risk), snippet).
  - [OWASP LLM01:2025](https://genai.owasp.org/llmrisk/llm01-prompt-injection/), and the 2025 list placing sensitive-information disclosure second ([Confident AI summary](https://www.confident-ai.com/blog/owasp-top-10-2025-for-llm-applications-risks-and-mitigation-techniques), secondary).
  - Samsung restricted GenAI tools after source code was uploaded ([Bloomberg](https://www.bloomberg.com/news/articles/2023-05-02/samsung-bans-chatgpt-and-other-generative-ai-use-by-staff-after-leak)).
  - Accenture's 2023 restriction comes from news reporting, not an official policy document ([Fortune](https://fortune.com/2023/05/19/chatgpt-banned-workplace-apple-goldman-risk-privacy)).
- **Who it hurts.** The InfoSec reviewer, the client application owner and the delivery manager.
- **Severity:** High for real client code. Low for this prototype, which indexes only public open-source repositories (assessment).
- **Closable: partially.**
  - CHA *can* demonstrate secret redaction, untrusted-content wrapping, the cloud block and purge. A local-model path (SEC-02) is designed but not built at baseline (07, DL-22) and is demonstrated only if CHA-55 is pulled back.
  - It *cannot* provide contractual zero retention, certification, or guaranteed resistance to prompt injection.
- **v2 IDE re-check: partial, as before.**
  - Local or self-hosted options exist only piecemeal in the editor: CodeScene's on-prem server setting, Swimm's claimed air-gapped deployment, and the Codex CLI's local route [s] (3.10.2).
  - Mainstream defaults send code to a cloud service. For workspaces not hosted on GitHub, Copilot's external ingest uploads indexable workspace files to GitHub ([VS Code docs: workspace context](https://code.visualstudio.com/docs/agents/reference/workspace-context)). The Claude Code extension page lists only cloud providers ([Claude Code docs: VS Code](https://code.claude.com/docs/en/vs-code)).
  - CHA's own cloud provider also sends redacted chunk text and questions off the machine. CHA would address G6 only with Ollama selected (03, SEC-02), which is not built at baseline (07, DL-22), so in the baseline every model call goes to Gemini.
- **CHA design response (v2 module names).**
  - **One model module.** `src/core/llm.ts` is the only module that calls a model, through `embed(texts)` and `generateJson(prompt, schema)`. The provider is Gemini, or a local Ollama on the loopback address (designed, not built at baseline; `cha.provider: ollama` reports "not built"), chosen in settings, and model IDs are read only from settings.
  - **Redaction and wrapping.** `src/core/redact.ts` runs secretlint's recommended preset, skips `.env*` and `*.pem` files, and wraps repository content as untrusted before any text leaves the machine (SEC-03, SEC-04).
  - **Output check.** The validator (G1) acts as a deterministic check on model output, and the webview renders it as text only (SEC-05, SEC-15).
  - **Extension controls.** The API key lives only in VS Code's SecretStorage (SEC-17). A per-workspace setting blocks cloud providers; cloud settings carry the `usesOnlineServices` tag; a one-time notice explains what is sent (SEC-16). CHA is disabled in Restricted Mode (SEC-14) and sends no telemetry (SEC-18).
  - **Purge and audit.** Purge deletes the repository's SQLite file and pack folder (SEC-09); `qa_log` records what was sent (SEC-10).
  - **Data rule.** Only public repositories are used. A per-repository visibility declaration stops private content from reaching an unpaid tier (SEC-01).

### G7. Legacy-language coverage is locked in sales-led suites

- **Statement.**
  - COBOL, PL/I and JCL coverage is documented only by sales-led, cloud-tied or engagement offerings: CAST, AWS Transform, IBM Bob PP4Z and Swimm.
  - No surveyed general-purpose or open tool documents COBOL coverage.
  - No evaluation of any tool's accuracy at *comprehending* COBOL was found. COBOLEval is a code-generation benchmark ([Real Python](https://realpython.com/ref/ai-coding-tools/bloop-ai/), secondary).
- **Evidence.**
  - Matrix column 8 (section 3.8).
  - The COBOL grammar bundled in `tree-sitter-language-pack` comes from a 1-star repository and ships only the tags query ([language pack](https://github.com/xberg-io/tree-sitter-language-pack); [nolanlwin/tree-sitter-cobol](https://github.com/nolanlwin/tree-sitter-cobol)). A more active upstream has 40 stars ([yutaro-sakamoto/tree-sitter-cobol](https://github.com/yutaro-sakamoto/tree-sitter-cobol)).
  - Only 9% of 1,000 application and network modernization respondents report a fully mapped, current dependency graph ([Kyndryl 2026](https://www.kyndryl.com/content/dam/kyndrylprogram/doc/en/2026/modernization-report.pdf)). *Vendor research.*
- **Who it hurts.** Incoming engineers on mainframe estates.
- **Severity:** High where legacy code is in scope.
- **Closable: not.** CHA will not close this gap.
- **v2 IDE re-check: not affected.** The legacy-language column is ND for every extension in 3.10.2.
- **CHA design response.**
  - Legacy support is a stretch goal only: AWS CardDemo, for Q&A and dependency mapping. No published COBOL grammar `.wasm` was found in the places checked, so the stretch would build one from yutaro-sakamoto/tree-sitter-cobol, whose releases carry no assets ([GitHub API: releases](https://api.github.com/repos/yutaro-sakamoto/tree-sitter-cobol/releases)). Line windows are the fallback.
  - No truck factor is computed there, because the history is too thin.
  - Results are reported separately as exploratory, with their limitations stated.

### G8. Tacit knowledge outside the code

- **Statement.** Much of what a handover needs never reaches commits: intent, business rules, operational history, who decides what. Prior work shows the effects:
  - git-only risk misses review, meeting and social knowledge;
  - KT fails when procedures are handed over without the experience behind them;
  - mentors remain highly valued.

  Commercial tools tackle this in two ways: by ingesting chat, tickets and wikis (Unblocked, Stack Internal), or by bringing in human SMEs (Swimm).
- **Evidence.**
  - A developer in Avelino et al.'s survey said institutional memory cannot be measured unless all communication is public ([Avelino et al.](https://arxiv.org/abs/1604.06766)).
  - The symfony case of a socially important developer ([Ferreira et al.](https://homepages.dcc.ufmg.br/~mtov/pub/2017-icpc.pdf)).
  - [Bus Factor in Practice](https://arxiv.org/abs/2202.01523); [SkillPassPro](https://www.skillpasspro.com/en/blog/knowledge-transfer-definition-types-methods/).
  - 14 of 18 developers who had a mentor found them helpful ([Ju et al.](https://arxiv.org/abs/2103.05055)).
  - Swimm argues that experienced people are needed ([Swimm blog](https://swimm.io/blog/weve-stopped-asking-customers-to-bet-on-the-right-tool), snippet).
  - Unblocked ingests chat, tickets and docs ([Unblocked](https://getunblocked.com/)).
- **Who it hurts.** Everyone in the handover, incoming engineers most.
- **Severity:** High.
- **Closable: not.**
- **v2 IDE re-check: not affected.**
- **CHA design response.**
  - CHA does not ingest Slack, Jira or Confluence.
  - Instead it routes gaps to people: refused questions and high-risk files become open questions for the outgoing expert.
  - Packs are drafts for humans to correct.

### G9. Enterprise scale and multi-repository context

- **Statement.** Commercial tools claim a scale CHA cannot match:
  - estates of 10,000+ programs (IBM);
  - hundreds of thousands of files (Augment);
  - multi-repository agents (Moderne, Qodo; snippet);
  - no limit on the number of indexed repositories (Copilot).

  Research systems strain too: DocAgent notes that very large repositories still exceed context, and GILT's tasks were at most 101 LOC.
- **Evidence.**
  - [IBM Bob blog](https://bob.ibm.com/blog/bob-for-z-announcement); [Augment](https://www.augmentcode.com/context-engine).
  - [Moderne](https://moderne.ai/blog/introducing-moderne-multi-repo-ai-agent-for-transforming-code-at-scale) (snippet); [Qodo docs](https://docs.qodo.ai/developer-tools/context-engine-mcp) (snippet).
  - [GitHub Docs](https://docs.github.com/en/copilot/concepts/context/repository-indexing); [DocAgent](https://arxiv.org/html/2504.08725v3); [GILT](https://arxiv.org/html/2307.08177v3).
- **Who it hurts.** KT leads on estate-wide transitions.
- **Severity (assessment):** Medium for a single-application handover; High for an estate-level transition.
- **Closable: not.**
- **v2 IDE re-check: not affected.**
- **CHA design response.**
  - One repository at a pinned SHA, and evaluation on one module.
  - Indexing time and latency are reported, to show where the design stands.
  - One SQLite file per repository. Several repositories would mean several files: an upgrade path, not something built now.
  - The brute-force vector scan has a stated ceiling of about 50,000 chunks at 768 dimensions (proposed; NFR-18 in 03).

---

## 6. What CHA deliberately will not try to do, and why

| CHA will not | Why | Known ceiling and upgrade path |
|---|---|---|
| Modify or generate code | Handover is about comprehension. Editing agents already exist (section 3.1). Tool actions add excessive-agency risk ([OWASP list](https://www.confident-ai.com/blog/owasp-top-10-2025-for-llm-applications-risks-and-mitigation-techniques), secondary) | Read-only by design; nothing to upgrade |
| Index several repositories or a whole estate | G9; the plan of Week 0 plus six weeks | One SQLite file per repository; more repositories would mean more files |
| Ingest Slack, Jira or Confluence | Privacy, consent and scope. Unblocked and Stack Internal already do this. Tacit knowledge goes to people as open questions (G8) | Could be added later as one more source table; not designed now |
| Fine-tune a model | No evidence that it is needed, and model IDs change often ([Gemini models](https://aistudio.google.com/docs/models), via WebFetch summary) | Model IDs come only from settings (`cha.generationModel`, `cha.embeddingModel`) |
| Use agent frameworks or deep agentic search | Index-based retrieval beat deep agentic search for read-only QA, 65.2% vs 46.2%, and deep search had silent hand-off failures ([arXiv 2608.01507](https://arxiv.org/abs/2608.01507)). Practitioners disagree ([X post](https://x.com/bcherny/status/2017824286489383315), snippet) | An agentic grep-and-read baseline only if time allows |
| Run a separate vector or graph database, or a native SQLite extension | One SQLite file per repository through Node's built-in `node:sqlite` ([Node.js v24 sqlite docs](https://nodejs.org/docs/latest-v24.x/api/sqlite.html)): an FTS5 table for BM25 plus a brute-force cosine scan, fused with reciprocal rank fusion. Native modules such as sqlite-vec would force a platform-specific VSIX ([Publishing Extensions](https://code.visualstudio.com/api/working-with-extensions/publishing-extension)) | Ceiling: about 50,000 chunks at 768 dimensions (proposed, NFR-18; one local benchmark measured about 150 MiB and 0.1 s per query). Upgrade path: an approximate-nearest-neighbour index only past that ceiling. FTS5 inside the extension host is W0 spike 1. Import-graph expansion is a stretch goal ([arXiv 2512.12117](https://arxiv.org/html/2512.12117v1)) |
| Run a server, or provide authentication or multi-tenancy | It is a single-user tool inside VS Code. There is no REST API (FR-33 is withdrawn) and no listening port (SEC-08) | Known ceiling: one user on one machine. Sharing happens through reviewed Markdown packs |
| Deploy to production, or publish on the Marketplace | Educational scope | A VSIX built in CI and attached to a GitHub release, installed with `code --install-extension` ([Publishing Extensions](https://code.visualstudio.com/api/working-with-extensions/publishing-extension)) |
| **Rebuild line blame, heatmaps or commit graphs** *(new in v2)* | GitLens's free tier already shows line authorship, authorship summaries, heatmaps and a Contributors view ([Marketplace: GitLens](https://marketplace.visualstudio.com/items?itemName=eamodio.gitlens)); duplicating it adds nothing (G2, narrowed) | CHA shows only aggregated risk per file and module (DOA ownership, truck factor, knowledge islands, churn hotspots), linked to answers and packs |
| **Use a chat participant** *(new in v2)* | VS Code marks the Chat Participant API as deprecated and says bespoke UI should stay in extension commands and views ([VS Code API: Chat participants](https://code.visualstudio.com/api/extension-guides/ai/chat)). A Markdown chat stream would also leave CHA little control over how verdicts and refusals are laid out (an inference) | CHA's own Ask webview view and tree views. A Language Model Tool or MCP server is a Could item after W6 |
| **Depend on Copilot, `vscode.lm` or any paid plan** *(new in v2)* | The Language Model API's examples use Copilot, need a consent dialog, and the guide advises against a hard Copilot dependency and against using the API in integration tests ([Language Model API guide](https://code.visualstudio.com/api/extension-guides/ai/language-model)). Peer-study participants and CI must be able to run CHA without a subscription | Gemini's unpaid tier (public code only), called from `src/core/llm.ts`; a local Ollama option is designed there but not built at baseline (07, DL-22); CI replays cassettes with no key |
| Decide KT sign-off, or replace shadowing and mentors | Sign-off is client-side, after reverse shadowing ([Trupeer](https://www.trupeer.ai/blog/vendor-to-vendor-transition)); mentors are highly valued ([Ju et al.](https://arxiv.org/abs/2103.05055)) | CHA supplies evidence only |
| Score individual people | CodeScene warns against using off-boarding data to evaluate performance ([CodeScene](https://codescene.io/docs/guides/simulations/offboarding-simulator.html), snippet) | Risk is reported per file and module only |
| Prove that a citation *supports* a claim | Deterministic checks prove existence, not entailment; NLI cannot detect partial support ([ALCE](https://arxiv.org/html/2305.14627v2)) | Human labels; a judge validated against them |
| Cover legacy languages broadly | G7 | COBOL on CardDemo as a stretch goal only |
| Beat commercial assistants at plain Q&A | They have better retrieval, wider language coverage, more scale and larger teams | CHA's contribution is the combination plus a transparent evaluation. The hands-on comparison (3.10.4) records observed behaviour, not a ranking |
| Use private or client code, or send any confidential code to an unpaid LLM tier | [Gemini API terms](https://aistudio.google.com/docs/terms) | Public open-source repositories only; a per-workspace block on cloud providers (SEC-16). The local Ollama path for non-public code is designed but not built at baseline (07, DL-22), so non-public code is not supported |
| Build a bespoke multi-language analyser | Maintenance burden (anecdotal: [HN 28637193](https://news.ycombinator.com/item?id=28637193)) | Reuse web-tree-sitter with vendored, pinned grammar `.wasm` files (tree-sitter-java 0.23.5, tree-sitter-python 0.25.0) and the git CLI ([web-tree-sitter README](https://github.com/tree-sitter/tree-sitter/tree/master/lib/binding_web); [tree-sitter-java](https://registry.npmjs.org/tree-sitter-java/latest); [tree-sitter-python](https://registry.npmjs.org/tree-sitter-python/latest)) |

---

## 7. Positioning: gap → CHA feature → measurement

Metrics are defined in [05_Evaluation_Plan.md](05_Evaluation_Plan.md), and security checks in [06_Test_Plan.md](06_Test_Plan.md). Any targets are set there as proposals.

| Gap | CHA feature | How it will be measured |
|---|---|---|
| G1 Verified evidence plus refusal | `src/core/validator.ts`; refusal in `src/core/answer.ts`; the Ask view with clickable verified citations (FR-41, FR-42); `cha ask` | Citation validity of raw model output before filtering. Human-labelled citation support on a sample. Correct-refusal and false-refusal rates on unanswerable and answerable questions. Confident-wrong rate in the peer study. Faithfulness judge reported only with its human agreement |
| G2 Aggregated knowledge risk next to answers (narrowed in v2) | `src/core/gitmine.ts`, `src/core/analysis.ts`; the Knowledge Risk tree (FR-43) and `cha risk` (FR-17) over one core result; risk table in packs. No line blame or heatmaps (GitLens covers them) | Truck-factor agreement with the aserg-ufmg tool on the same commit. Manual check of a sample of ownership and knowledge-island rows against git history (proposed; CHA-61, still unscheduled in 07 v2.1; reported as Not run unless pulled back). How often confidence warnings fire, and why |
| G3 Handover pack with open questions | `src/core/pack.ts`; packs opened in the editor with a DRAFT banner and an Approve command (FR-30, FR-46); the Open Questions tree (FR-44; restored in 07 v2.1 and built in W5; if ladder rung 6 fires, open questions appear only inside packs); `cha pack`. Packs are funded in W5 (07 v2.1) | Rubric-based peer review of packs (claim correctness T17, specificity of open questions T18; CHA-51, scheduled in W6 in 07 v2.1; reported as Not run only if ladder rung 15 fires, [07_Project_Plan_and_Roadmap.md](07_Project_Plan_and_Roadmap.md) section 10). Reactions to the concept description in interview block H ([02_Discovery_Interview_Guide.md](02_Discovery_Interview_Guide.md); context only, never counted as support) |
| G4 Claim-level freshness | Freshness re-validation in `src/core/validator.ts` (`valid`, `moved`, `stale`); `cha recheck`, a command, and a recheck when HEAD changes (FR-31, FR-47); funded in W5 (07 v2.1) | Precision and recall of stale flags on replayed commit history, against a hand-labelled sample (T13, CHA-66; the synthetic-edit measurement T12, CHA-62, likewise). Both are scheduled in W6 in 07 v2.1; they are reported as Not run only if ladder rung 15 fires ([07_Project_Plan_and_Roadmap.md](07_Project_Plan_and_Roadmap.md) section 10, which cuts T13 first) |
| G5 Transparent evaluation | `eval/` (`questions/*.jsonl`, `run_eval.ts`, `rubric.md`, `cassettes/`, `judge.ts`, `study_chat.ts`); `cha eval`; `ci.yml`; `eval-live.yml` | Time-to-correct-answer and accuracy in the counterbalanced three-condition peer study, run in VS Code. Fact recall on a SWE-QA subset and/or DeepCodeBench (CHA-56, unscheduled). No-retrieval baseline, and a contamination-control repository of public code committed after the generation model's documented training cutoff (C1; CHA-44a and CHA-44b, scheduled in W6 in 07 v2.2; the questions are verified by a second person and frozen before any control run; reported as Not run if ladder rung 16 fires or no qualifying repository or verified set exists). Unscheduled items are reported as Not run unless pulled back. Judge-human agreement (CHA-63, restored in 07 v2.1 and scheduled in W6; Not run if ladder rung 3 fires). Every CI run reproducible from cassettes with no secrets. The hands-on comparison (3.10.4) adds observed behaviour of other IDE assistants, never a score |
| G6 Privacy and provider independence | `src/core/llm.ts` (provider chosen in settings), `src/core/redact.ts`, SecretStorage for the key, the per-workspace cloud block and egress notice, Workspace Trust, webview CSP, no telemetry, purge, `qa_log`; all of these ship. The local Ollama option (SEC-02) is designed but not built at baseline (07 v2.2, DL-22): `llm.ts` keeps the provider switch point, `cha.provider: ollama` reports "not built", and CHA-55 is the first pull-back item | Tests: seeded secrets are redacted before any model call; injection fixtures neither change the output schema nor bypass validation; purge deletes the repository's database file; with the cloud block on, zero requests leave the machine; the key never appears in settings or cassettes; CHA stays disabled in Restricted Mode. Evaluation rerun on the local provider, reported separately, only if CHA-55 is pulled back (rung 4 applied again in 07 v2.2; the first pull-back item, [07_Project_Plan_and_Roadmap.md](07_Project_Plan_and_Roadmap.md) section 10); otherwise SEC-02 is reported as a stated miss: Not built |
| G7 Legacy languages (not closed) | Stretch: CardDemo with a COBOL grammar built for the stretch, line windows otherwise (CHA-58, FR-39; still cut at baseline, rung 2 in 07 v2.1) | Exploratory only: citation validity and accuracy on a small CardDemo question set, reported separately, or Not attempted unless pulled back. No claim of coverage |
| G8 Tacit knowledge (not closed) | Open questions routed to the outgoing expert; review status | Not measured as a capability. Open questions per module reported as a descriptive count |
| G9 Scale (not closed) | One repository at a pinned SHA; one SQLite file; a brute-force vector ceiling (NFR-18) | Indexing time, p50/p95 query latency, memory and cost on the evaluation module, with the stated ceiling |

---

## 8. Sources

Every URL used in this document, in order of first appearance. Labels such as snippet, abstract and vendor claim are given where each source is used above.

**Codebase Q&A, assistants and agents**
- GitHub Docs, Copilot repository indexing: https://docs.github.com/en/copilot/concepts/context/repository-indexing
- Sourcegraph blog, changes to Cody Free/Pro: https://sourcegraph.com/blog/changes-to-cody-free-pro-and-enterprise-starter-plans
- Sourcegraph pricing: https://sourcegraph.com/pricing
- Wikipedia, Sourcegraph: https://en.wikipedia.org/wiki/Sourcegraph
- JetBrains AI Assistant, chat docs: https://www.jetbrains.com/help/ai-assistant/chat-mode.html
- Grok Build docs, search tools: https://docs.grok.com/build/agents-window/agent/tools/search
- Claude Code docs overview: https://code.claude.com/docs/en/overview
- X post on agentic search vs RAG in Claude Code: https://x.com/bcherny/status/2017824286489383315
- OpenAI Codex repository: https://github.com/openai/codex
- ynaito.dev, Codex CLI local models guide: https://ynaito.dev/en/writing/codex-cli-local-models-oss/
- Augment Context Engine: https://www.augmentcode.com/context-engine
- Qodo Context Engine MCP docs: https://docs.qodo.ai/developer-tools/context-engine-mcp
- PR Newswire, Qodo deep research agent: https://www.prnewswire.com/news-releases/qodo-unveils-top-deep-research-agent-for-coding-outperforming-leading-ai-labs-on-multi-repository-benchmark-302552359.html
- Qodo blog, DeepCodeBench: https://www.qodo.ai/blog/deepcodebench-real-world-codebase-understanding-by-qa-benchmarking/
- Unblocked: https://getunblocked.com/
- Unblocked pricing: https://getunblocked.com/pricing
- Greptile docs: https://www.greptile.com/docs/introduction
- Greptile pricing: https://www.greptile.com/pricing
- GlobeNewswire, Moderne Moddy: https://www.globenewswire.com/news-release/2025/03/04/3036560/0/en/moderne-unveils-moddy-the-first-multi-repository-ai-code-agent-for-analyzing-and-evolving-large-codebases.html
- Moderne blog, multi-repo agent: https://moderne.ai/blog/introducing-moderne-multi-repo-ai-agent-for-transforming-code-at-scale
- Tricentis acquires Tabnine (DevOps Digest): https://www.devopsdigest.com/tricentis-acquires-tabnine
- Tricentis acquires Tabnine (ERP Today): https://erp.today/tricentis-acquires-tabnine-ai-testing-agents-enterprise-context/
- Beri.net, Tabnine roadmap risk: https://www.beri.net/article/tricentis-tabnine-acquisition-air-gapped-coding-assistant-roadmap-risk
- Techzine, SpaceX acquires Cursor: https://www.techzine.eu/news/devops/142197/spacex-acquires-cursor-for-60-billion/
- Wikipedia, Cursor (company): https://en.wikipedia.org/wiki/Cursor_(company)
- aws-news.com, Amazon Q Developer end of support: https://aws-news.com/article/2026-04-30-amazon-q-developer-end-of-support-announcement

**Documentation, wikis and knowledge platforms**
- Google Developers Blog, Code Wiki: https://developers.googleblog.com/en/introducing-code-wiki-accelerating-your-code-understanding/
- Cognition blog, DeepWiki: https://cognition.com/blog/deepwiki
- Hacker News thread on DeepWiki accuracy: https://news.ycombinator.com/item?id=45884860
- OpenWrt forum on DeepWiki inaccuracies: https://forum.openwrt.org/t/important-consideration-deepwiki-ai-generated-docs-may-contain-inaccuracies/249471
- Mintlify docs, automations: https://www.mintlify.com/docs/agent/workflows
- Backstage TechDocs: https://backstage.io/docs/features/techdocs/
- Backstage descriptor format: https://backstage.io/docs/features/software-catalog/descriptor-format/
- Stack Internal: https://stackoverflow.co/internal/
- Swimm docs: https://docs.swimm.io/
- Swimm CI docs: https://docs.swimm.io/continuous-integration/

**Legacy application intelligence**
- Swimm homepage: https://swimm.io/
- Swimm blog, move to services: https://swimm.io/blog/weve-stopped-asking-customers-to-bet-on-the-right-tool
- EkLine, EkLine vs Swimm: https://ekline.io/blog/ekline-vs-swimm
- CAST Imaging: https://www.castsoftware.com/imaging
- CAST covered technologies: https://doc.castsoftware.com/technologies/covered-technos/
- CAST mainframe technologies: https://doc.castsoftware.com/technologies/mainframe/technos/
- AWS Transform for mainframe: https://aws.amazon.com/transform/mainframe/
- AWS Transform user guide, mainframe workflow: https://docs.aws.amazon.com/transform/latest/userguide/transform-app-mainframe-workflow.html
- VS Code Marketplace, AWS Transform plugin: https://marketplace.visualstudio.com/items?itemName=AmazonWebServices.aws-transform-plugin
- awslabs agent-plugins, mainframe reference: https://github.com/awslabs/agent-plugins/blob/main/plugins/aws-transform/skills/aws-transform/references/mainframe.md
- IBM product page (Bob Premium Package for Z): https://www.ibm.com/products/watsonx-code-assistant-z
- IBM Bob blog, Bob for Z announcement: https://bob.ibm.com/blog/bob-for-z-announcement
- TechTarget, IBM Bob ships: https://www.techtarget.com/news/IBM-Bob-AI-coding-agent-ships-HashiCorp-AIOps-previewed/857150/

**Knowledge-risk analytics, context packers, agent platforms**
- CodeScene, knowledge distribution: https://codescene.io/docs/guides/social/knowledge-distribution.html
- CodeScene, off-boarding simulation: https://codescene.io/docs/guides/simulations/offboarding-simulator.html
- Code Maat: https://github.com/adamtornhill/code-maat
- Git Truck README: https://github.com/git-truck/git-truck
- Git Truck docs: https://git-truck.github.io/git-truck/docs
- aserg-ufmg Truck-Factor tool: https://github.com/aserg-ufmg/Truck-Factor
- Repomix: https://github.com/yamadashy/repomix
- code2prompt: https://github.com/mufeedvh/code2prompt
- Aider repo map: https://github.com/Aider-AI/aider/blob/main/aider/website/docs/repomap.md
- Continue, deprecated @Codebase: https://github.com/continuedev/continue/blob/main/docs/reference/deprecated-codebase.mdx
- OpenHands: https://github.com/OpenHands/OpenHands

**Discontinued and pivoted tools**
- Wikipedia, Sourcetrail: https://en.wikipedia.org/wiki/Sourcetrail
- Sourcetrail on X: https://x.com/Sourcetrail?lang=en
- Hacker News 28637193 (Sourcetrail discontinuation): https://news.ycombinator.com/item?id=28637193
- ZoomInfo, CodeSee: https://www.zoominfo.com/c/codesee-inc/546877767
- Fundz, GitKraken acquires CodeSee: https://app.fundz.net/acquisitions/acquires-863b
- Koalr, CodeSee alternatives: https://koalr.com/blog/codesee-alternatives
- bloop repository: https://github.com/BloopAI/bloop
- Real Python, bloop reference: https://realpython.com/ref/ai-coding-tools/bloop-ai/
- Vibe Kanban, shutdown post: https://www.vibekanban.com/blog/shutdown

**Research: user studies, documentation, retrieval, benchmarks**
- Nam et al., GILT, ICSE 2024: https://arxiv.org/html/2307.08177v3
- SPAC-B (ACM DL): https://dl.acm.org/doi/pdf/10.1145/3696630.3728719
- LACY, arXiv 2603.25391: https://arxiv.org/html/2603.25391
- Balfroid et al. 2024: http://xdevroey.be/publications/balfroid-2024/balfroid-2024.pdf
- Sabanci University thesis: https://research.sabanciuniv.edu/53623/1/10729389.pdf
- METR, early-2025 AI study: https://metr.org/blog/2025-07-10-early-2025-ai-experienced-os-dev-study/
- RepoAgent, arXiv 2402.16667: https://arxiv.org/html/2402.16667v1
- DocAgent, arXiv 2504.08725: https://arxiv.org/html/2504.08725v3
- CodeWiki, arXiv 2510.24428 (abstract): https://arxiv.org/abs/2510.24428
- CodeWiki, arXiv 2510.24428 v6 (HTML): https://arxiv.org/html/2510.24428v6
- CodeWiki, ACL Anthology Findings 2026: https://aclanthology.org/2026.findings-acl.288.pdf
- SWD-Bench, arXiv 2604.06793: https://arxiv.org/abs/2604.06793
- Doc-to-code traceability, arXiv 2506.16440: https://arxiv.org/abs/2506.16440
- Deep Agentic Search for Repository-Level Code QA, arXiv 2608.01507: https://arxiv.org/abs/2608.01507
- StackRepoQA, arXiv 2603.26567: https://arxiv.org/html/2603.26567v1
- SWE-QA, arXiv 2509.14635: https://arxiv.org/abs/2509.14635
- SWE-QA, ACL Anthology Findings 2026: https://aclanthology.org/2026.findings-acl.402/
- SWE-QA-Bench repository: https://github.com/peng-weihan/SWE-QA-Bench
- Liner review of SWE-QA: https://liner.com/review/sweqa-can-language-models-answer-repositorylevel-code-questions
- LocAgent, arXiv 2503.09089: https://arxiv.org/abs/2503.09089
- RepoGraph, arXiv 2410.14684: https://arxiv.org/abs/2410.14684
- CodexGraph, arXiv 2408.03910: https://arxiv.org/abs/2408.03910
- masterprompting.net, agentic search vs vector RAG: https://masterprompting.net/blog/agentic-search-vs-vector-rag-claude-code

**Research: citation verification and RAG evaluation**
- ALCE, arXiv 2305.14627 (HTML): https://arxiv.org/html/2305.14627v2
- ALCE, arXiv 2305.14627 (abstract): https://arxiv.org/abs/2305.14627
- Citation-Grounded Code Comprehension, arXiv 2512.12117 (HTML): https://arxiv.org/html/2512.12117v1
- Citation-Grounded Code Comprehension, arXiv 2512.12117 (PDF): https://arxiv.org/pdf/2512.12117
- Beyond Document Grounding, arXiv 2607.00895: https://arxiv.org/html/2607.00895
- RepoEviAgent, arXiv 2611.31873: https://arxiv.org/pdf/2611.31873
- RAGAS available metrics: https://docs.ragas.io/en/stable/concepts/metrics/available_metrics/
- TruLens RAG triad: https://www.trulens.org/getting_started/core_concepts/rag_triad/
- DeepEval metrics introduction: https://deepeval.com/docs/metrics-introduction

**Research: truck factor, knowledge loss, staleness, onboarding**
- Avelino et al., ICPC 2016, arXiv 1604.06766: https://arxiv.org/abs/1604.06766
- Ferreira, Valente, Ferreira, ICPC 2017: https://homepages.dcc.ufmg.br/~mtov/pub/2017-icpc.pdf
- Ferreira et al., Software Quality Journal 2019: https://link.springer.com/article/10.1007/s11219-019-09457-2
- Jabrayilzade et al., Bus Factor in Practice, arXiv 2202.01523: https://arxiv.org/abs/2202.01523
- Bus Factor in Practice, Bilkent repository PDF: https://repository.bilkent.edu.tr/server/api/core/bitstreams/4859b524-07f8-4a87-813a-b800f909e3b9/content
- Rigby et al., ICSE 2016 (ACM DL): https://dl.acm.org/doi/10.1145/2884781.2884851
- ICSE 2009 research programme (Mockus, Succession): https://www.cs.uoregon.edu/events/icse2009/research/
- dblp, ICSE 2009: https://dblp.uni-trier.de/db/conf/icse/icse2009.html
- Nassif and Robillard, ESEC/FSE 2021: https://www.cs.mcgill.ca/~martin/papers/esecfse2021.pdf
- Tan, Wagner, Treude, arXiv 2212.01479: https://arxiv.org/abs/2212.01479
- Ju et al., ICSE 2021, arXiv 2103.05055: https://arxiv.org/abs/2103.05055
- Steinmacher et al., CSCW 2015: https://igor.pro.br/publications/conf-cscw-SteinmacherCGR15.pdf
- Santos et al., onboarding SLR, arXiv 2408.15989: https://arxiv.org/abs/2408.15989
- Zhou and Mockus, FSE 2010 slides: https://web.eecs.utk.edu/~audris/papers/fluency-slides.pdf
- Rastogi et al., ESEM 2015: https://thomas-zimmermann.com/publications/files/rastogi-esem-2015.pdf
- Xia et al., TSE 2018: https://soarsmu.github.io/papers/2018/Xia2018ProgramComprehension.pdf
- Stack Overflow Developer Survey 2024, professional developers: https://survey.stackoverflow.co/2024/professional-developers
- Kyndryl State of Modernization Report 2026: https://www.kyndryl.com/content/dam/kyndrylprogram/doc/en/2026/modernization-report.pdf

**KT practice and enterprise constraints**
- Beulen et al. 2011 (core.ac.uk PDF, blocked): https://files01.core.ac.uk/download/pdf/19186486.pdf
- Beulen et al. 2011 (Manchester Research Explorer): https://research.manchester.ac.uk/en/publications/understanding-transition-performance-during-offshore-it-outsourci/
- Olzmann et al., framework for switching IT outsourcing providers: https://www.researchgate.net/profile/Matthias-Olzmann/publication/268167433_A_New_Conceptual_and_Operational_Framework_for_the_Switching_of_IT_Outsourcing_Providers/links/547cad130cf2cfe203c1fa67/A-New-Conceptual-and-Operational-Framework-for-the-Switching-of-IT-Outsourcing-Providers.pdf
- Global BPO Index, knowledge transfer: https://globalbpoindex.com/glossary/knowledge-transfer/
- SSG, outsourcing transition plan: https://www.ssgserv.com/blog/outsourcing-transition-plan
- Trupeer, vendor-to-vendor transition: https://www.trupeer.ai/blog/vendor-to-vendor-transition
- SkillPassPro, knowledge transfer: https://www.skillpasspro.com/en/blog/knowledge-transfer-definition-types-methods/
- Studojo, KT full form in IT: https://studojo.com/blog/kt-full-form-in-it
- TechCrunch, Infosys Mana: https://techcrunch.com/2016/04/28/new-infosys-ai-tool-could-change-the-way-companies-maintain-complex-systems
- Hexaware blog, AI-powered knowledge transfer: https://hexaware.com/blogs/ai-powered-knowledge-transfer-from-knowledge-handoffs-to-knowledge-on-demand/
- Handover AI: https://www.gethandover.ai/
- Project KT Portal (GitHub): https://github.com/JaysreeSS/knowledge-transfer-project
- Gemini API Additional Terms: https://aistudio.google.com/docs/terms
- Gemini API usage policies: https://aistudio.google.com/docs/usage-policies
- OWASP LLM01:2025 Prompt Injection: https://genai.owasp.org/llmrisk/llm01-prompt-injection/
- Confident AI, OWASP Top 10 for LLM applications 2025: https://www.confident-ai.com/blog/owasp-top-10-2025-for-llm-applications-risks-and-mitigation-techniques
- Bloomberg, Samsung bans generative AI: https://www.bloomberg.com/news/articles/2023-05-02/samsung-bans-chatgpt-and-other-generative-ai-use-by-staff-after-leak
- Fortune, workplace ChatGPT restrictions: https://fortune.com/2023/05/19/chatgpt-banned-workplace-apple-goldman-risk-privacy

**IDE extensions and the VS Code platform (added in v2; read 22 December 2026)**
- Marketplace, GitLens: https://marketplace.visualstudio.com/items?itemName=eamodio.gitlens
- GitKraken Help, GitLens features: https://help.gitkraken.com/gitlens/gitlens-features/
- Marketplace, CodeScene: https://marketplace.visualstudio.com/items?itemName=CodeScene.codescene-vscode
- GitHub Docs, Copilot Chat in the IDE: https://docs.github.com/en/copilot/how-tos/chat-with-copilot/chat-in-ide
- VS Code docs, workspace context: https://code.visualstudio.com/docs/agents/reference/workspace-context
- GitHub Copilot plans (read 21 December 2026): https://github.com/features/copilot/plans
- VS Code 1.90 release notes: https://code.visualstudio.com/updates/v1_90
- GitHub Changelog, Copilot in VS Code v0.22 (29 October 2024): https://blog.github.com/changelog/2024-10-29-multi-file-editing-code-review-custom-instructions-and-more-for-github-copilot-in-vs-code-october-release-v0-22/
- microsoft/vscode issue 279045: https://github.com/microsoft/vscode/issues/279045
- Marketplace, Gemini Code Assist: https://marketplace.visualstudio.com/items?itemName=Google.geminicodeassist
- Marketplace, Amazon Q: https://marketplace.visualstudio.com/items?itemName=AmazonWebServices.amazon-q-vscode
- Kiro docs: https://kiro.dev/docs/
- Claude Code docs, VS Code: https://code.claude.com/docs/en/vs-code
- Marketplace, Codex: https://marketplace.visualstudio.com/items?itemName=openai.chatgpt
- Marketplace, Continue: https://marketplace.visualstudio.com/items?itemName=Continue.continue
- Marketplace, Tabnine: https://marketplace.visualstudio.com/items?itemName=TabNine.tabnine-vscode
- Marketplace, Swimm: https://marketplace.visualstudio.com/items?itemName=Swimm.swimm
- better-design.com, Amp: https://better-design.com/blog/amp-code
- Amp news: https://ampcode.com/news/review
- SmartScope, Code Wiki guide: https://smartscope.blog/en/generative-ai/google-gemini/google-code-wiki-repository-documentation-guide/
- DevOps.com, Code Wiki: https://devops.com/google-code-wiki-aims-to-solve-documentations-oldest-problem
- VS Code API, Chat participants: https://code.visualstudio.com/api/extension-guides/ai/chat
- VS Code docs, migrating chat participants: https://code.visualstudio.com/docs/agent-customization/migrate-customizations#_replace-chat-participants
- VS Code API, Language Model Tools: https://code.visualstudio.com/api/extension-guides/ai/tools
- VS Code API, MCP (MCP Apps): https://code.visualstudio.com/api/extension-guides/ai/mcp#mcp-apps
- VS Code API, Language Model API guide: https://code.visualstudio.com/api/extension-guides/ai/language-model
- VS Code docs, Publishing Extensions: https://code.visualstudio.com/api/working-with-extensions/publishing-extension

**Technical references**
- Gemini models: https://aistudio.google.com/docs/models
- Node.js v24 `node:sqlite` docs (added in v2): https://nodejs.org/docs/latest-v24.x/api/sqlite.html
- web-tree-sitter README (added in v2): https://github.com/tree-sitter/tree-sitter/tree/master/lib/binding_web
- npm, tree-sitter-java (added in v2): https://registry.npmjs.org/tree-sitter-java/latest
- npm, tree-sitter-python (added in v2): https://registry.npmjs.org/tree-sitter-python/latest
- tree-sitter-language-pack (G7 evidence only): https://github.com/xberg-io/tree-sitter-language-pack
- nolanlwin/tree-sitter-cobol: https://github.com/nolanlwin/tree-sitter-cobol
- yutaro-sakamoto/tree-sitter-cobol: https://github.com/yutaro-sakamoto/tree-sitter-cobol
- GitHub API, yutaro-sakamoto/tree-sitter-cobol releases (added in v2): https://api.github.com/repos/yutaro-sakamoto/tree-sitter-cobol/releases
- AWS CardDemo repository: https://github.com/aws-samples/aws-mainframe-modernization-carddemo

**Project documents**
- Earlier report: [00_Industry_Problem_and_Solution.md](00_Industry_Problem_and_Solution.md)
- Requirements, design, evaluation and plan: [03_Software_Requirements_Specification.md](03_Software_Requirements_Specification.md), [04_Architecture_and_Design.md](04_Architecture_and_Design.md), [05_Evaluation_Plan.md](05_Evaluation_Plan.md), [07_Project_Plan_and_Roadmap.md](07_Project_Plan_and_Roadmap.md)
