# Discovery interview guide

**Project:** Codebase Handover Assistant (CHA) · **Document:** 02 of the set in `docs/` · **Version:** 2.2, 22 December 2026 (v2.1, v2.0 and v1.0: 21–22 December 2026)

> **Purpose.** This is an educational student project, written for learning and for software-engineering interview preparation. It is not a product, and nothing here is a business or market analysis.

## Version 2.2 — 22 December 2026

The contamination-control set is scheduled and the local Ollama provider (SEC-02, CHA-55) is not built at baseline ([07_Project_Plan_and_Roadmap.md](07_Project_Plan_and_Roadmap.md), DL-22). D7 and D17 now say how SEC-02 is funded if they fire at M0, and D9 quotes the 6.5 h buffer.

## Version 2.1 — 22 December 2026

The student added a Week 6 ([07_Project_Plan_and_Roadmap.md](07_Project_Plan_and_Roadmap.md), DL-21), so M5 now falls at the end of W6. Decision rules D8, D9 and D13 now refer to W6 and to the v2.1 buffer. Nothing else in this guide changed.

## Version 2.0 — 22 December 2026

CHA is now an all-in-one VS Code extension written in TypeScript, plus a headless Node CLI over the same core ([03_Software_Requirements_Specification.md](03_Software_Requirements_Specification.md), [04_Architecture_and_Design.md](04_Architecture_and_Design.md)). That makes IDE use on client projects a question the interviews must answer.

| Area | What changed |
|---|---|
| Hypotheses (1.2) | New H11 (which editor was used on client code), H12 (whether extensions could be installed on client machines) and H13 (what AI use was permitted inside the IDE). H1–H10 are unchanged |
| Goals (1.1) | New goal 6, IDE fit |
| Script (5) | Block G is now 4 minutes and covers editor, extensions and AI policy; block D is 3 minutes, with one probe marked "if time". The concept description in block H now describes the VS Code extension |
| Decision rules (8) | New D15–D17. D8, D9, D11 and D13 reworded for the v2 timeline (Week 5 is required; there is no buffer week). D14 also covers H13 Contradicted |
| Templates (6, 10) | Hypothesis rows run to H13; the note template has an editor-and-extensions section |
| Consent (3) | Raw notes are deleted after M5 (was: after M4 or the optional W5 buffer) |
| Unchanged | Method, consent script, evidence tags, verdict rules, recruitment, and the DQ-01 to DQ-11 mapping |

**What this guide covers.** It plans 3–5 semi-structured interviews (stretch: 8), each 30 minutes, in Week 0. Interviewees are people who have done KT or a transition, or have inherited code, in IT services: college seniors, alumni and faculty contacts. The interviews test the problem, the user roles and jobs-to-be-done (JTBD), and the gap hypotheses G1–G9 from [01_Prior_Art_and_Gap_Analysis.md](01_Prior_Art_and_Gap_Analysis.md) **before** feature work starts in Week 1. Week 0 builds only the skeleton and the three spikes. The output is a one-page discovery summary (section 10). It is due at **M0** (end of Week 0). It answers the discovery questions DQ-01 to DQ-11 in section 10.1 of [03_Software_Requirements_Specification.md](03_Software_Requirements_Specification.md), and any new open questions go there too.

**Why the interviews are needed.**

- The six roles and their JTBD in 01, section 2.3, are inferences, not findings.
- The research found no public transition methodology and no AI-on-client-code policy from the large Indian services firms. It also could not read practitioner forums (01, section 1).
- The evidence on KT practice is mostly snippet-level practitioner blogs, plus one single-case paper ([Beulen et al. 2011](https://research.manchester.ac.uk/en/publications/understanding-transition-performance-during-offshore-it-outsourci/), snippet).
- The day-to-day pain points in the earlier report, section 4, are explicitly hypotheses ([00_Industry_Problem_and_Solution.md](00_Industry_Problem_and_Solution.md)).

**What 3–5 interviews can and cannot do.** They can contradict a hypothesis, surface a pain point nobody listed, and supply practitioners' own vocabulary. They cannot show how common anything is. Report counts such as "3 of 5", never percentages, and never generalise to "the industry".

```mermaid
flowchart LR
    R["Recruit 3-5 (stretch 8)"] --> C["Consent script"]
    C --> I["30-min interview; concept shown only at the end"]
    I --> N["Clean notes the same day: P-codes, no client data"]
    N --> A["Affinity map"]
    A --> E["Evidence for/against per hypothesis"]
    E --> D{"Decision rules (section 8)"}
    D --> S["Discovery summary at M0"]
    S --> O["Open questions in 03"]
    D --> P["Priority changes in 03 and 07"]
```

---

## 1. Goals and hypotheses

### 1.1 Goals

1. **Problem check.** Check that incoming engineers lose real time on code-level questions, and that outgoing experts' time is scarce (H1, H4).
2. **Roles and JTBD.** Confirm, revise or drop each role and JTBD in 01, section 2.3 (table 1.3).
3. **Gap hypotheses.** Test each gap G1–G9 that an interview can say anything about (table 1.2).
4. **Vocabulary.** Learn the words practitioners use (KT tracker, sign-off, reverse shadow, hypercare, and others) so that 03 and the handover packs use them.
5. **Evidence of readiness.** Learn what evidence of "ready to work alone" practitioners recognise. This is a sanity check on the primary metric in [05_Evaluation_Plan.md](05_Evaluation_Plan.md), time-to-correct-answer.
6. **IDE fit (added in v2).** Learn which editor engineers worked in on client code, whether they could add extensions, and which AI services they were allowed to use there (H11–H13). CHA's main interface is now a VS Code extension, so these answers bound where it could be used at all.

### 1.2 Hypotheses

Each hypothesis is stated so that a past-behaviour story can contradict it. "Basis" is why it is believed today; labels follow 01, section 1.

| ID | Hypothesis | What would count against it | Gaps | Roles tested | Basis today |
|---|---|---|---|---|---|
| H1 | In their last handover, the incoming engineer spent most of the first weeks finding where things happen in the code, or waiting for someone to explain it. This took more time than access, environment setup or learning the business domain | Access, setup or domain learning took most of the time; code questions were answered quickly | G1, G3 | Incoming engineer | Comprehension took 57.62% of logged time in two Chinese IT firms ([Xia et al.](https://soarsmu.github.io/papers/2018/Xia2018ProgramComprehension.pdf), peer-reviewed). Missing documentation strongly slowed new hires' first check-in in 5 of 7 Microsoft product groups, and access delays moderately for most teams ([Rastogi et al.](https://thomas-zimmermann.com/publications/files/rastogi-esem-2015.pdf)). Earlier report, section 4 (hypothesis) |
| H2 | They acted on documentation, KT notes or an AI answer that did not match the code, and now check the code before trusting such sources | The docs were accurate enough, or wrong answers were cheap to catch | G1, G4 | Incoming engineer; client application owner | 48.8% of professional respondents agreed that they can find up-to-date information in their organisation ([Stack Overflow 2024](https://survey.stackoverflow.co/2024/professional-developers)). Outdated code-element references in README and wiki docs stayed outdated for 4.7 years on average in top GitHub projects ([Tan et al.](https://arxiv.org/abs/2212.01479)) |
| H3 | Knowledge of a module sat with one or two people, and the KT lead found this out during KT, not before planning sessions | The concentration was known from the start, or knowledge was spread across many people | G2 | KT lead; delivery manager | 65% of 133 open-source systems have a truck factor of 2 or less ([Avelino et al.](https://arxiv.org/abs/1604.06766); open source, not services). 29.6% of developers hit knowledge silos 10+ times a week ([Stack Overflow 2024](https://survey.stackoverflow.co/2024/professional-developers)) |
| H4 | The outgoing expert's time was the bottleneck, and KT sessions were mostly open-ended walkthroughs, not answers to prepared, specific questions | The experts had ample time, or sessions were already driven by question lists | G3 | Outgoing expert | Incumbent experts transfer knowledge while still running the service ([Olzmann et al.](https://www.researchgate.net/profile/Matthias-Olzmann/publication/268167433_A_New_Conceptual_and_Operational_Framework_for_the_Switching_of_IT_Outsourcing_Providers/links/547cad130cf2cfe203c1fa67/A-New-Conceptual-and-Operational-Framework-for-the-Switching-of-IT-Outsourcing-Providers.pdf), snippet). KT windows of a few days to a couple of weeks ([Medium post](https://mhassankhokhar.medium.com/daily-diary-knowledge-transfer-techniques-3267ca9b66cf), anecdotal) |
| H5 | "KT complete" was decided by dates, sessions held or reverse-shadow performance, not by checking understanding module by module. No artefact recorded which questions were still open | Understanding was tested per module, and open items were tracked to closure | G3, G5 | Client application owner; KT lead | The client accepts KT per process after SOP approval and reverse shadowing, and sign-off should be gated on performance rather than dates ([Trupeer](https://www.trupeer.ai/blog/vendor-to-vendor-transition), vendor blog, snippet). Earlier report, section 4 (hypothesis) |
| H6 | A public cloud LLM could not be used on client code without approval, so real use would need a local model | A sanctioned AI assistant with repository access was already provided and allowed | G6 | InfoSec reviewer (second-hand); incoming engineer | Gemini's unpaid tier tells users not to submit confidential information ([Gemini API terms](https://aistudio.google.com/docs/terms)). Accenture's 2023 restriction is news reporting, not a policy document ([Fortune](https://fortune.com/2023/05/19/chatgpt-banned-workplace-apple-goldman-risk-privacy)). Counter-signal: Microsoft announced that Cognizant, Infosys, TCS and Wipro would deploy 200,000+ Copilot licences ([BW Businessworld](https://www.businessworld.in/article/microsoft-cognizant-infosys-tcs-and-wipro-to-deploy-two-lakh-copilot-licences-in-major-ai-push-583258), snippet) |
| H7 | Handover is an episode with a clear start and end. Artefacts made once per transition get used, and need updating mainly during hypercare | Knowledge needs were continuous, with no identifiable transition event | G3, G4 | Incoming engineer; KT lead | 01, section 2.4 (inference). Commenters said developer tools are used only occasionally ([HN 28637193](https://news.ycombinator.com/item?id=28637193), anecdotal) |
| H8 | The code kept changing during KT, because the incumbent was still delivering, so notes went stale before sign-off or during hypercare | The code was effectively frozen during the transition | G4 | Incoming engineer; client application owner | Incumbents keep running the service during KT ([Olzmann et al.](https://www.researchgate.net/profile/Matthias-Olzmann/publication/268167433_A_New_Conceptual_and_Operational_Framework_for_the_Switching_of_IT_Outsourcing_Providers/links/547cad130cf2cfe203c1fa67/A-New-Conceptual-and-Operational-Framework-for-the-Switching-of-IT-Outsourcing-Providers.pdf), snippet; staleness is an inference) |
| H9 | Some of the most important knowledge (business rules, reasons for decisions, operational history) could not be recovered from the code or its history. It came only from people | The code, its history and the docs were enough | G8 | All | Handing over procedures without the experience behind them is a listed KT failure cause ([SkillPassPro](https://www.skillpasspro.com/en/blog/knowledge-transfer-definition-types-methods/), practitioner blog). 14 of 18 developers with a mentor found them helpful ([Ju et al.](https://arxiv.org/abs/2103.05055)) |
| H10 | Their handover centred on one main repository in a mainstream language, not on legacy languages or many repositories | Most handovers involved COBOL or mainframe code, or a multi-repository estate | G7, G9 | Incoming engineer; KT lead | Only 9% of 1,000 modernization respondents report a fully mapped, current dependency graph ([Kyndryl 2026](https://www.kyndryl.com/content/dam/kyndrylprogram/doc/en/2026/modernization-report.pdf), vendor research). This tests whether CHA's single-repository scope is representative |
| H11 *(v2)* | On the project in their last handover, they read and changed the inherited code mainly in VS Code, on the machine where they did the work | Another IDE was mandated, or the editor was fixed by the client environment and VS Code was not available | none: tests the v2 delivery choice | Incoming engineer | None found: the notes contain no source on which editors services engineers use on client code. The v2 decision assumes VS Code is common enough (inference) |
| H12 *(v2)* | They could install an extension that was not already on their machine, including one supplied as a file, at most after a routine approval | Extensions were blocked, or limited to a pre-approved list with no way to request another | G6 | Incoming engineer; InfoSec reviewer (second-hand) | CHA is not published on the Marketplace; it is a VSIX file attached to a GitHub release, installed with `code --install-extension` or from the Extensions view ([Publishing Extensions](https://code.visualstudio.com/api/working-with-extensions/publishing-extension)). No source on extension policies in services firms was found (inference) |
| H13 *(v2)* | Where AI help was allowed inside the IDE, it was an assistant provided by the firm or client, and connecting the IDE to a cloud model with a personal API key was not permitted on client code | Personal API keys for cloud models were allowed on client code. (If no AI help was allowed at all, that supports H6, not H13) | G6 | Incoming engineer; InfoSec reviewer (second-hand) | Microsoft announced that Cognizant, Infosys, TCS and Wipro would deploy 200,000+ Copilot licences ([BW Businessworld](https://www.businessworld.in/article/microsoft-cognizant-infosys-tcs-and-wipro-to-deploy-two-lakh-copilot-licences-in-major-ai-push-583258), snippet). For workspaces not hosted on GitHub, Copilot's external ingest uploads indexable workspace files to GitHub ([VS Code docs: workspace context](https://code.visualstudio.com/docs/agents/reference/workspace-context)). CHA's cloud path uses the user's own Gemini API key (03, FR-48) |

**Coverage check:** G1 (H1, H2), G2 (H3), G3 (H1, H4, H5, H7), G4 (H2, H7, H8), G5 (H5), G6 (H6, H12, H13), G7 and G9 (H10), G8 (H9). H11 maps to no gap; it tests the v2 choice of a VS Code extension.

- H9 and H10 test CHA's known ceilings. Support for either does not stop the project; it confirms a stated limit.
- G5 is about evaluation practice, so interviews touch it only through what practitioners accept as evidence of readiness (block E).
- H11–H13 test whether CHA could be used on client code at all. Contradicting H11 or H12, or supporting H13, does not stop the project (it is an educational build on public code), but each sets a stated limit (rules D15–D17).

**Coverage of 03's discovery questions.** [03_Software_Requirements_Specification.md](03_Software_Requirements_Specification.md), section 10.1, assigns DQ-01 to DQ-11 to these interviews. Each is asked as a probe tagged with its DQ ID in section 5. A DQ not reached in any interview stays open in 03.

| DQ | Topic (03, section 10.1) | Block: probe | Evidence expected |
|---|---|---|---|
| DQ-01 | How the application was divided into modules for KT and sign-off | F: module-split probe | [B] |
| DQ-02 | Evidence accepted before sign-off | E: "How did the KT officially end…" | [B] or [2H] |
| DQ-03 | Full git history, squashed import or snapshot only | D: history probe | [B] |
| DQ-04 | Kinds of question asked most in the first weeks | C: hardest thing to learn; F: what they were trying to find out when stuck | [B] |
| DQ-05 | Outgoing expert's time and preferred question format | C: KT window and session probes | [B] |
| DQ-06 | What InfoSec required before a tool touched client code | G: missing-extension and approval probe | Usually [2H] |
| DQ-07 | Whether showing author names is acceptable | G: author-visibility probe; H: project-rules question | [B]; [R] |
| DQ-08 | Acceptable answer latency | H: latency question | [R] only: calibrates the proposed NFR-01, never decides it |
| DQ-09 | Sanctioned AI tools, including IDE assistants, and the gap that remains | G: AI-allowed probe; H: first reaction question | [B]; [R] |
| DQ-10 | How KT trackers are kept | E: open-items probe | [B] |
| DQ-11 | How much legacy (COBOL) code appears | C: repositories-and-languages probe | [B] |

03 has no DQ yet for which editor was used (H11) or whether extensions could be installed (H12). Record those answers under the hypotheses. If they turn out to matter, propose them in the summary as new DQs for 03, numbered from DQ-12 (section 10).

### 1.3 Roles and JTBD to validate

The JTBD are copied from 01, section 2.3, where all are marked as derived and unvalidated. The participant targets are proposed.

| Role | JTBD (unvalidated) | Hypotheses | How it will be heard | Target participants (proposed) |
|---|---|---|---|---|
| Incoming engineer (fresher or lateral) | Find where X happens and why, without waiting for a session or a mentor | H1, H2, H6, H7, H10, H11, H12, H13 | First-hand | 2–3 |
| Incoming KT lead / transition manager | See which modules are high-risk, plan sessions, report coverage | H3, H5, H7 | First-hand if reachable | 1 |
| Outgoing expert (incumbent) | Spend scarce remaining hours on the questions that matter | H4 | First-hand: anyone who rotated off a project and gave KT | 1 (may be the same person as another row) |
| Client application owner (sign-off) | See evidence that the incoming team understands each module before accepting it | H5, H8 | Probably second-hand only | 0 |
| Delivery manager | Spot ramp-up or KT risk early | H3 | Faculty contacts or senior alumni, if available | 0–1 |
| InfoSec reviewer | Make sure client code does not leak and tool use is auditable | H6, H12, H13 | Probably second-hand only | 0 |

One person may have played several roles across different handovers. Because the session is only 30 minutes, choose **one** episode per interview, and prefer the role that is least covered so far. The client application owner and InfoSec reviewer will probably be heard only second-hand. Their JTBD stay as open questions in 03 unless someone in those roles is interviewed.

---

## 2. Recruitment

**Screening question.** "In roughly the last three years (proposed window), have you joined a project midway, taken over code from another team or vendor, or handed your code over to someone else, in an IT services setting?" Only a yes qualifies.

Indian usage separates "taking KT" when joining midway from formal transition KT ([Studojo](https://studojo.com/blog/kt-full-form-in-it), practitioner blog). Both qualify. Record which one the episode was.

**Channels.**

| Channel | Likely roles | Notes |
|---|---|---|
| Seniors from your college now in services firms | Incoming engineer | Fastest replies; also the most likely to be polite rather than candid (see section 7) |
| College alumni network or placement-cell alumni lists | Incoming engineer, KT lead | Message one person at a time, not a group broadcast |
| LinkedIn messages to alumni of your college | KT lead, outgoing expert | Keep the message short; use the template below |
| Faculty contacts with industry experience | Delivery manager, KT lead | Ask the faculty member to introduce you; do not ask them for contact lists |
| Referrals from interviewees (block I) | Any | Useful for reaching the roles that are hard to find |

**Do not:**

- ask for client names, project names, code, documents, screenshots or anything confidential, in the message or in the interview;
- offer payment;
- combine the interview with a request for a referral or job help. Keep those conversations separate.

**Message template** (about 90 words):

> Hi [name], I'm [your first name], a final-year B.Tech CS student at [college]. For an educational, non-commercial project I'm studying how engineers in IT services take over unfamiliar code during KT or transitions. Could I ask you about your own experience in a 30-minute call this week? I won't ask for client names, code or anything confidential, and I won't record unless you agree. My notes are anonymised and deleted when the project ends. Saying no is completely fine. Would [two slot options] work?

**Scheduling.**

- Send messages **before** Week 0 starts, because replies may take several days (an assumption).
- Hold at most two interviews a day (proposed), so that each set of notes is cleaned the same day.

---

## 3. Consent and ethics

**Rules for the interviewer.**

1. **Participation is voluntary.** The interviewee can skip any question or stop at any time, with no reason needed.
2. **No recording without explicit permission,** asked as a separate question. Typed or handwritten notes are the default. If recording is allowed:
   - record audio only;
   - keep it on your own machine;
   - delete it once the notes are written (proposed: within 7 days);
   - never upload it to a cloud transcription or LLM service.
3. **Never ask for confidential information:** client names, project names, code, documents or confidential data. If the interviewee mentions any, do not write it down. Steer back with "Just the general shape is fine."
4. **Do not ask anyone to disclose a policy breach.** Vendor research reports that 63% of GenAI-using software professionals used unauthorised tools ([Capgemini Research Institute](https://www.capgemini.com/wp-content/uploads/2024/03/Final-Web-Version-Report-Gen-AI-in-Software-Engineering.pdf), vendor research). Asking "what did you actually use?" could therefore invite admissions. Ask what was **allowed and provided**. If a breach is volunteered, do not record it.
5. **Anonymise everything.**
   - Identify people only as P1, P2, and so on. Keep any code-to-contact mapping in a separate file, or not at all.
   - Coarsen details that could identify someone in a small alumni network: give experience in bands (0–2, 3–5, 6+ years; proposed), and describe the firm only by type ("large services firm"). Never pair a firm name with a role.
6. **Store notes locally.**
   - Keep them in a folder that is not synced to cloud storage and is not inside the project repository.
   - Never paste raw notes into an unpaid LLM service, whose terms say not to submit personal information ([Gemini API terms](https://aistudio.google.com/docs/terms)).
   - Delete raw notes, any recording and the P-code mapping at the end of the project (after M5). Only the anonymised discovery summary (section 10) is kept.
7. **Check local rules.** Ask your faculty guide whether the department requires ethics approval or a written consent form for interviews like these. If it does, follow that.
8. **Respect employer obligations.** Interviewees may be bound by their employer's confidentiality rules. Remind them to answer only in general terms.

**Script to read aloud at the start (about 1 minute):**

> Thanks for making time. This is for an educational, non-commercial student project about how engineers take over unfamiliar code during KT or transitions. It's voluntary: you can skip any question or stop at any point. Please don't tell me client names, project names or anything confidential; the general shape is all I need. I'll take typed notes under a code like "P3", not your name, and I'll delete them when the project ends. You can ask me to delete them earlier. Is it OK if I take notes? *(wait)* Separately, may I make an audio recording, just for my own note-taking? It's fine to say no. *(wait, and record the answer in the notes)*

---

## 4. How to ask: past behaviour, not opinions

**The principle.** What people did in a specific, recent episode is evidence. Their predictions ("I would use that"), their general opinions ("KT is always bad") and their politeness about your idea are weak evidence. So:

- anchor every block on **the most recent real handover**;
- ask what happened, what they did, what it cost and how they worked around it;
- keep CHA out of the conversation until the last 3 minutes, so that earlier answers are not shaped by it.

| Avoid | Ask instead |
|---|---|
| "Would you use a tool that…?" | "Last time you were stuck on the code, what did you do next?" |
| "Is KT usually a problem?" | "Tell me about your most recent KT. What happened in the first week?" |
| "Don't you think docs are often outdated?" (leading) | "When did you last find something in the docs that didn't match the code? What happened?" |
| "How much time would this save?" | "Roughly how did your first two weeks split between different activities?" |
| "Do you like this idea?" | (Only at the end) "Thinking of the handover you described, which part, if any, would have changed something?" |
| "Would you install a VS Code extension for this?" | "On that project, when you needed an extension or tool that wasn't already there, what happened?" |

**Habits that help.**

- Talk less than a third of the time.
- Let silences run.
- Ask "What happened next?" and "Can you give me an example?"
- Do not correct the interviewee or explain CHA early.
- Keep facts separate from your own interpretations in the notes.

**Treat time estimates as recollections, not measurements.** In a different setting (experienced developers on repositories they knew well), METR found people believed they were faster with AI tools while they were measurably slower ([METR](https://metr.org/blog/2025-07-10-early-2025-ai-experienced-os-dev-study/)).

**Evidence tags used in the notes and in synthesis:**

| Tag | Meaning | Weight |
|---|---|---|
| [B] | Behaviour: something the interviewee did or saw first-hand in a specific episode | Can decide a verdict |
| [2H] | Second-hand: something they heard others did or decided | Context only |
| [O] | Opinion or prediction | Context only |
| [R] | Reaction to the CHA concept (block H) | Context only; never counts as support |

---

## 5. Interview script (30 minutes)

All timings are proposed. If time runs short, **never cut consent**, and keep the blocks in this priority order: C, E, G, D, F, H. Probes tagged DQ-xx answer 03's discovery questions (table in section 1.2); ask them as one-line follow-ons so the block timings hold.

| Start | Block | Minutes | Hypotheses |
|---|---|---|---|
| 00:00 | A. Consent and setup | 3 | none |
| 00:03 | B. Warm-up and choosing the episode | 3 | role mapping |
| 00:06 | C. Story of the last handover | 7 | H1, H4, H8, H9, H10 |
| 00:13 | D. Artefacts used | 3 | H2, H7 |
| 00:16 | E. What "KT complete" meant and who signed off | 3 | H5 (and G5) |
| 00:19 | F. Where the time went; who knew what | 3 | H1, H3 |
| 00:22 | G. Editor, extensions and AI allowed on client code | 4 | H6, H11, H12, H13 |
| 00:26 | H. Concept description (1 min) and reaction | 3 | [R] only |
| 00:29 | I. Close | 1 | none |

**A. Consent and setup (3 min).** Read the script in section 3. Record the consent and recording answers.

**B. Warm-up (3 min).**

- "What's your current role, and roughly how long have you been in it?" (Note the experience band only.)
- "How many times have you joined a project midway, taken over code, or handed yours over? Which was the most recent?"
- "In that one, were you receiving, giving or coordinating the KT? Was it a whole-team transition or you joining midway?"

Pick that episode, or the most recent one in your least-covered role, and use it for every block below.

**C. Story of the last handover (7 min).** Open with: "Take me through it from the first day. What happened first?" Then probe:

- "How long was the KT window? Who gave it, and how much of their time did you actually get?" (H4, DQ-05)
- "What did a typical session look like? Who decided what was covered?" (H4, DQ-05)
- "Was the code still changing while this was going on?" (H8)
- "Roughly how many repositories, and what kinds of languages? No names, just kinds." (H10, DQ-11)
- "What was the hardest thing to learn? Where did that knowledge eventually come from?" (H9, DQ-04)
- *If they gave or coordinated the KT:* "How did you decide what to cover? What did you run out of time for?" (H4, H3)

**D. Artefacts (3 min).**

- "What material did you get: documents, recordings, diagrams, tickets, anything else? Which did you actually open in the first two weeks?" (H7)
- "When you took over, did you get the full git history, a squashed import, or only a copy of the code?" (DQ-03)
- "Tell me about a time something in the docs, KT notes or an AI answer turned out not to match the code. How did you find out? What did it cost?" (H2)
- *If time:* "After the handover ended, did anyone use those materials again? When?" (H7, H8)

**E. What "KT complete" meant (3 min).**

- "How did the KT officially end? Who said it was complete, and based on what?" (H5, DQ-02)
- "At that point, was there a list of open items or unanswered questions? Where was it kept, and what happened to it?" (H5, DQ-10)
- "When did you first feel able to work on a ticket alone? What told you that?" (G5: which readiness evidence they recognise)

**F. Where the time went (3 min).**

- "In your first two weeks on the code, what took most of your time? Can you give a rough split?" Tag the answer as a recollection. (H1)
- "When you were stuck, what were you trying to find out, and who did you ask? Was there one person everyone went to? When did you find that out?" (H3, DQ-04)
- "How was the application split up for KT and sign-off: by package, by service or by business function?" (DQ-01)
- *KT lead or delivery role:* "How did you decide which modules needed the most KT time?" (H3)

**G. Editor, extensions and AI policy (4 min).** Ask about what was allowed and provided, never about what they used outside policy (section 3, rule 4).

- "Which editor or IDE did you work in on the client's code? Was that your choice, or set by the project or the client's environment?" (H11)
- "When you needed an extension or tool that wasn't already there, what happened? Was there an approval step? Has anyone you know gone through it?" (H12, H6, DQ-06; tag second-hand parts [2H])
- "Which AI assistants, if any, were provided or allowed on the client's code? Who decided that? Were people allowed to connect their own AI accounts or API keys?" (H6, H13, DQ-09)
- "Could everyone on the project see who wrote which code, for example in the version history? Were there rules about naming individuals in reports?" (DQ-07)

**H. Concept description and reaction (3 min).** Read this aloud, word for word, in about one minute:

> I'm building a student prototype called the Codebase Handover Assistant. It is an extension for the VS Code editor, with a command-line version of the same engine. You open one repository at a fixed commit, and it does three things. First, you ask a question in plain English in a side panel. It answers only with claims that point to specific file and line ranges, and clicking one opens those lines. A checker confirms that the quoted code really is in those lines. If nothing survives the check, it says it couldn't find an answer instead of guessing. Second, it reads the git history and shows, in a side-bar list, which files and modules depend on only one or two people. Third, for each module it drafts a handover pack in the editor, with a cited summary, the dependencies, a risk table and open questions for the outgoing team. A person reviews and approves the pack before it is shared. It doesn't write code. It uses a cloud AI model; a version that runs the model on your own machine is planned only if time allows. In this project it runs only on public open-source code.

Then ask:

- "Thinking of the handover you just described, which part of this, if any, would have changed something? What would have got in the way?" (DQ-09)
- "Would anything here be ruled out by the rules on your project, for example installing an extension, sending code to a cloud AI model, or showing who mainly wrote each file?" (H6, H12, H13, DQ-07)
- "If an answer took about a minute to come back, would that have been usable during your KT, or would it need to be seconds?" (DQ-08)

Tag every answer in this block [R].

**I. Close (1 min).**

- "What should I have asked that I didn't?"
- "Is there someone else who has been through this whom I could talk to?"
- Thank them. Repeat that the notes are anonymised and will be deleted, and offer to share the anonymised summary.

---

## 6. Note-taking template

Copy this once per interview. Clean it up the same day (proposed: within 24 hours). Fill in only what was said; leave a field blank rather than guessing.

```markdown
# Interview P<n>

- Date: <YYYY-MM-DD> · Duration: <min> · Consent to notes: yes/no · Recording: yes/no
- Experience band: 0-2 / 3-5 / 6+ years · Firm type: <e.g. large services firm> (no names)
- Episode: transition KT / joined midway / handed over own code · Role in episode: receiving / giving / coordinating
- Rough scale (their words, no names): <repos, languages, team size>

## Timeline of the episode   [tag each line: B / 2H / O]
- ...

## Artefacts received / actually used
- ...

## How "KT complete" was decided; who signed off; open items
- ...

## Where the time went (recollection, not measurement)
- ...

## Who knew what; when concentration was discovered
- ...

## Editor, extensions and AI allowed on client code; approval process (no policy breaches recorded)
- Editor or IDE (and who chose it):
- Adding an extension or tool (what happened; approval step):
- AI assistants provided or allowed; personal accounts or API keys allowed?:

## Reaction to concept   [all R]
- ...

## Hypothesis tags
| H | For / Against / No data | Evidence line (tag) |
|---|---|---|
| H1 | | |
| ... | | |
| H13 | | |

## Discovery questions (03, section 10.1)
| DQ | Answer (paraphrase) or not reached | Tag (B / 2H / O / R) |
|---|---|---|
| DQ-01 | | |
| ... | | |
| DQ-11 | | |

## Surprises (not covered by any hypothesis)
- ...

## Their vocabulary (terms to reuse in 03 and packs)
- ...

## Follow-ups / referrals (no contact details here)
- ...

Check before saving: no client or project names, no code, no colleague names, no policy breaches.
```

---

## 7. Synthesis

Do this on Days 3–4 of Week 0. Plain paper, sticky notes or a spreadsheet are enough; no special tool is needed.

1. **Split.** Write one observation per card, labelled with its P-code and evidence tag, for example "P2 [B]: KT window was four sessions; expert cancelled two".
2. **Cluster bottom-up (affinity mapping).** Group the cards by similarity **without** looking at the hypothesis list. Name each cluster in the interviewees' words. This is how surprises surface, before the hypotheses frame everything.
3. **Map.** Link each cluster to the hypotheses it bears on. Clusters that fit no hypothesis go to the summary as "surprises".
4. **Build the evidence table**, one row per hypothesis:

| H | For (P-code: fact) | Against (P-code: fact) | [B] for / against / no data | [2H], [O] or [R] notes | Verdict |
|---|---|---|---|---|---|
| H1 | | | | | |

5. **Assign verdicts.** These rules are proposed. They count only [B] evidence from interviewees whose episode is relevant:

| Verdict | Rule |
|---|---|
| Supported | A majority of relevant [B] accounts support it, and at most one contradicts it |
| Contradicted | A majority of relevant [B] accounts contradict it |
| Mixed | At least two [B] accounts on each side, or neither rule above applies |
| Insufficient | Fewer than two relevant [B] accounts |

[2H], [O] and [R] evidence can add context, but it never decides a verdict.

6. **Revise roles and JTBD.** For each role in table 1.3, mark it confirmed, revised (give the new wording) or not tested.

**Threats to watch for.**

- **Friendly sample.** Seniors from your own college may be kind about your idea.
- **Confirmation bias.** You wrote the hypotheses yourself.
- **Recall bias.** Interviewees are remembering past episodes.
- **Small n.** Three to five interviews are a small sample.

Name these threats in the summary. Clustering bottom-up (step 2) and refusing to count [R] evidence are the main defences.

---

## 8. Decision rules

These are fixed **before** the interviews, so the findings cannot be rationalised afterwards. Apply them at M0. The rules are proposed. MoSCoW levels and requirement IDs live in 03, and milestones in [07_Project_Plan_and_Roadmap.md](07_Project_Plan_and_Roadmap.md).

| # | Finding | Action | Type |
|---|---|---|---|
| D1 | Fewer than 3 interviews completed by M0 | Change no requirements. Build as designed. Mark every role, JTBD and hypothesis "unvalidated" in 03's open questions. Keep recruiting during W1–W2 without blocking the build, and re-apply these rules at M2 if more interviews happen | No change |
| D2 | **H1 and H4 both Contradicted**, and no interviewee gives a [B] account of a code-level question that blocked their work | **Stop CHA as framed before W1 coding.** With the faculty guide, choose between: (a) switching to the runner-up problem in the earlier report, section 3 (code review and AI-code quality); or (b) continuing CHA as a learning build only, with all problem claims removed from README.md and 03 | Stop / re-scope |
| D3 | H1 Contradicted: time went mainly to access, setup or domain learning | Narrow the problem statement in 03 and README.md. Keep Q&A, since it carries the G1 evaluation, but drop any claim about overall ramp-up time. Add an open question on where code questions fit | Change requirements |
| D4 | H3 Contradicted: knowledge concentration was already known before KT planning | Lower truck factor and knowledge islands by one MoSCoW level in 03. Keep the M2 ownership report | Re-prioritise |
| D5 | H4 Contradicted: experts had time, or sessions were already question-driven | Drop the claim that packs save expert time. Lower open-question generation by one MoSCoW level. Keep packs as an onboarding aid | Re-prioritise; change requirements |
| D6 | H5 Contradicted: understanding was already checked per module and open items were tracked | Drop the claim that packs fill a sign-off evidence gap (narrow G3). Adopt the field names interviewees used in the pack template, provided they carry no client data | Change requirements |
| D7 | H6 Supported, and no interviewee had a sanctioned assistant with repository access | Raise the local Ollama provider path (SEC-02) by one MoSCoW level in 03, together with the evaluation rerun on it. Since v2.2 that path is not built at baseline, so the M0 re-plan schedules CHA-55 (3 h, proposed) from the buffer (6.5 h down to 3.5 h) and records a decision-log entry in 07; the contamination-control set keeps its place. The other security requirements (SEC) stay Must | Re-prioritise |
| D8 | H6 Contradicted: sanctioned enterprise assistants were the norm | Scope unchanged (integration is out of scope). Add an open question to 03: could CHA's validator and risk report sit alongside an approved assistant, for example exposed as a Language Model Tool or MCP server? That is a Could item after W6 (M5); CHA uses no chat participant and no `vscode.lm` in its core (03, C-20) | Open question |
| D9 | H8 Contradicted: the code was frozen during KT and hypercare | Lower freshness recheck (FR-31) and recheck on HEAD change (FR-47) by one MoSCoW level, and do them after the evaluation work, if at all. The v2.2 plan keeps only 6.5 h of buffer (07, DL-22) | Re-prioritise |
| D10 | H7 Contradicted: knowledge needs were continuous | Keep packs, but drop the claim that they fit an episodic event. Note in 03 that the Q&A and `qa_log` paths matter more than packs | Change requirements |
| D11 | H10 Contradicted: most handovers were legacy or multi-repository | **No scope change**, because G7 and G9 are not closable within the project timeline (07). Record this as the main external-validity limit in 03 and README.md | Open question; limitation |
| D12 | H9 Supported | No change. This confirms the stated G8 ceiling and the choice to route gaps to people as open questions | No change |
| D13 | A pain point not covered by any hypothesis is raised by 2 or more interviewees with [B] evidence | Record it as an open question in 03. Add no scope: W6 is committed to the remaining peer sessions and the final report (07, DL-21), so treat it as future work | Open question |
| D14 | Any hypothesis Supported (other than the rows above), or H13 Contradicted | No change; cite the summary as early, small-sample support. For H13 Contradicted, the cloud-provider controls (SEC-01, SEC-16) still stay Must | No change |
| D15 *(v2)* | H11 Contradicted: VS Code was not the editor used on client code | **No scope change**: the extension is the chosen design, and the CLI covers scripting over the same core (FR-32, FR-50). Record in 03 and README.md that CHA's interface reaches only VS Code users. Propose a new DQ on which editor a later version should target | Limitation; open question |
| D16 *(v2)* | H12 Contradicted: extensions could not be installed on client machines, or only from a pre-approved list with no request route | **No scope change.** Record it as a deployment limit in 03 and README.md, and add the approval route to the answer for DQ-06. Keep the VSIX built in CI (NFR-19), so that a single reviewable artefact exists if a firm wanted to assess it | Limitation |
| D17 *(v2)* | H13 Supported: only firm- or client-provided assistants were allowed, and personal cloud API keys were not | State in 03 and README.md that CHA's Gemini path is for public code and demonstration only. Apply D7's change to SEC-02 even if H6 itself is Mixed. Add D8's open question about offering the validator and risk report to an approved assistant | Re-prioritise; open question |

---

## 9. Week 0 schedule and checklist

Week 0 runs 3–4 days, in parallel with the ethics question to the faculty guide (section 3, rule 7), environment setup, the three W0 spikes and the extension skeleton (07).

| When | Discovery task |
|---|---|
| Before W0 | Send recruitment messages (section 2) |
| Day 1 | 10-minute dry run with a classmate to check timings (not data); confirm slots |
| Days 1–3 | Interviews (at most two a day, proposed); clean notes the same day |
| Days 3–4 | Affinity map, evidence table, decision rules, discovery summary; copy the DQ answers and new DQs into 03 |
| M0 | Summary complete. Whatever has been learned by then is what feeds 03 (rule D1 covers a short sample) |

**Before each interview:**

- consent script ready;
- note template copied;
- timer set;
- concept text ready to read;
- recording off unless permission is given;
- no client-related files open on screen.

---

## 10. Discovery summary template (one page)

Fill this in at M0 and paste the completed copy below the template. Copy its DQ answers and any new DQs into section 10.1 of [03_Software_Requirements_Specification.md](03_Software_Requirements_Specification.md). Use paraphrases only: no names, no client details, no attributed quotes.

```markdown
# Discovery summary (M0)

- Completed: <date> · Interviews: <n> (target 3-5) · Recording used: <k of n>
- Role mix (episode role): incoming <a>, KT lead <b>, outgoing <c>, delivery <d>
- Episode types: transition KT <x>, joined midway <y>, handed over <z>
- Channels used: <...>
- Limitations: small n; friendly sample; recall; roles not reached: <...>

## Hypothesis verdicts
| H | Verdict | [B] for / against | One-line evidence (P-codes) | Decision rule applied |
|---|---|---|---|---|
| H1 | | | | |
| ... | | | | |
| H13 | | | | |

## Roles and JTBD (01, section 2.3)
| Role | Confirmed / revised / not tested | Revised JTBD wording |
|---|---|---|

## Top 3 findings (each with P-codes)
1.
2.
3.

## Surprises (outside the hypotheses)
-

## Practitioner vocabulary to adopt
-

## Decisions taken (section 8)
| Rule | Change | Documents / requirement IDs affected (03, 05, 07) |
|---|---|---|

## Answers to 03's discovery questions (section 10.1)
| DQ | Status: answered / partly / not reached | Answer (paraphrase, P-codes, tags) | Requirement IDs affected |
|---|---|---|---|
| DQ-01 | | | |
| ... | | | |
| DQ-11 | | | |

## New open questions for 03 (numbered from DQ-12)
- DQ-12:
- DQ-13:
```

---

## 11. Sources

Every external URL used in this document. The labels (snippet, vendor research, anecdotal and so on) are given where each source is used above.

- Beulen et al. 2011, Manchester Research Explorer: https://research.manchester.ac.uk/en/publications/understanding-transition-performance-during-offshore-it-outsourci/
- Xia et al., TSE 2018: https://soarsmu.github.io/papers/2018/Xia2018ProgramComprehension.pdf
- Rastogi et al., ESEM 2015: https://thomas-zimmermann.com/publications/files/rastogi-esem-2015.pdf
- Stack Overflow Developer Survey 2024, professional developers: https://survey.stackoverflow.co/2024/professional-developers
- Tan, Wagner, Treude, arXiv 2212.01479: https://arxiv.org/abs/2212.01479
- Avelino et al., ICPC 2016, arXiv 1604.06766: https://arxiv.org/abs/1604.06766
- Olzmann et al., framework for switching IT outsourcing providers: https://www.researchgate.net/profile/Matthias-Olzmann/publication/268167433_A_New_Conceptual_and_Operational_Framework_for_the_Switching_of_IT_Outsourcing_Providers/links/547cad130cf2cfe203c1fa67/A-New-Conceptual-and-Operational-Framework-for-the-Switching-of-IT-Outsourcing-Providers.pdf
- Medium, "Daily Diary: Knowledge Transfer Techniques": https://mhassankhokhar.medium.com/daily-diary-knowledge-transfer-techniques-3267ca9b66cf
- Trupeer, vendor-to-vendor transition: https://www.trupeer.ai/blog/vendor-to-vendor-transition
- Gemini API Additional Terms: https://aistudio.google.com/docs/terms
- Fortune, workplace ChatGPT restrictions (2023): https://fortune.com/2023/05/19/chatgpt-banned-workplace-apple-goldman-risk-privacy
- BW Businessworld, Copilot licences at Indian IT firms: https://www.businessworld.in/article/microsoft-cognizant-infosys-tcs-and-wipro-to-deploy-two-lakh-copilot-licences-in-major-ai-push-583258
- Hacker News 28637193: https://news.ycombinator.com/item?id=28637193
- SkillPassPro, knowledge transfer: https://www.skillpasspro.com/en/blog/knowledge-transfer-definition-types-methods/
- Ju et al., ICSE 2021, arXiv 2103.05055: https://arxiv.org/abs/2103.05055
- Kyndryl State of Modernization Report 2026: https://www.kyndryl.com/content/dam/kyndrylprogram/doc/en/2026/modernization-report.pdf
- Studojo, "KT full form in IT": https://studojo.com/blog/kt-full-form-in-it
- Capgemini Research Institute, Gen AI in software engineering (2024): https://www.capgemini.com/wp-content/uploads/2024/03/Final-Web-Version-Report-Gen-AI-in-Software-Engineering.pdf
- METR, early-2025 AI study: https://metr.org/blog/2025-07-10-early-2025-ai-experienced-os-dev-study/
- VS Code docs, Publishing Extensions (VSIX install; added in v2): https://code.visualstudio.com/api/working-with-extensions/publishing-extension
- VS Code docs, workspace context for Copilot (added in v2): https://code.visualstudio.com/docs/agents/reference/workspace-context

**Project documents:** [01_Prior_Art_and_Gap_Analysis.md](01_Prior_Art_and_Gap_Analysis.md), [03_Software_Requirements_Specification.md](03_Software_Requirements_Specification.md), [04_Architecture_and_Design.md](04_Architecture_and_Design.md), [05_Evaluation_Plan.md](05_Evaluation_Plan.md), [07_Project_Plan_and_Roadmap.md](07_Project_Plan_and_Roadmap.md), and the earlier report [00_Industry_Problem_and_Solution.md](00_Industry_Problem_and_Solution.md).
