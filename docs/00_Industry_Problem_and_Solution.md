# Cutting Ramp-Up Time on Inherited Codebases

**Date:** 21 December 2026. **Purpose:** education and interview/project preparation only. This is not a product pitch, business plan or market analysis. **Notes:** the underlying research notes are kept in the shared notes folder ("Indian IT services problem research"). Where notes disagreed, the corrections in the verification file were applied. Re-verify every figure at its source before quoting it.

**Evidence labels used below:** *peer-reviewed*; *company filing* or *company claim*; *vendor research* (surveys or telemetry from firms that sell related products or services, such as Kyndryl, Atlassian, Capgemini Research Institute, World Quality Report, Faros, Veracode and Sonar); *secondary* (reported by an outlet, primary source not read); *search-excerpt only* (seen only in a search summary, so treat it as unconfirmed).

## 1. Executive summary

The largest problem facing big Indian IT services firms in late 2026 is commercial. Generative AI is deflating the price of traditional application work while contracts shift toward fixed-price and outcome-based models and junior hiring thins out. HCLTech's CEO estimated that a deal once worth $100 million would be worth roughly $80 million today ([HCLTech Q4 FY26 transcript](https://www.hcltech.com/sites/default/files/document/open/call-trans/2026-04/hcltech-earnings-q4-fy26-transcript.pdf)). Capgemini's own 2025 registration document warns of pricing-to-execution mismatches and a reshaped workforce pyramid ([Capgemini 2025 URD, p.126](https://investors.capgemini.com/file/12772?download=1)). A student cannot prototype or evaluate a fix for that problem without proprietary deal data.

The best-evidenced problem a student *can* work on sits underneath it. Engineers who inherit unfamiliar code, through vendor transitions, project rotations, fresher onboarding or legacy modernization, spend most of their working time understanding it rather than changing it:

- A peer-reviewed field study of 78 professional developers found **57.62%** of logged time went to program comprehension, rising to **66.37%** for the least-experienced quarter ([Xia et al.](https://soarsmu.github.io/papers/2018/Xia2018ProgramComprehension.pdf)).
- Only **49.9%** of professional developers say they have tools to understand any area of their company's code ([Stack Overflow 2024](https://survey.stackoverflow.co/2024/professional-developers)).
- Only **9%** of modernization respondents in a vendor survey report a fully mapped, current dependency graph ([Kyndryl 2026](https://www.kyndryl.com/content/dam/kyndrylprogram/doc/en/2026/modernization-report.pdf)).

**Proposed response.** A *Codebase Handover Assistant* built on FastAPI and PostgreSQL. It combines two kinds of output:

- deterministic analysis: dependency maps, git-history ownership, truck factor and knowledge islands;
- LLM answers that must cite file and line ranges. A validator removes citations that do not match the code, and each module gets a handover pack that humans review.

**How success is measured.** A counterbalanced peer study compares time-to-correct-answer against two baselines (grep only, and an LLM without retrieval). It also tracks citation validity, correct refusals and cost.

**Three caveats bound every claim here.** The link from price deflation to ramp-up cost is an inference. Data specific to services firms on how long transitions take, and how often they fail, is weak. A student tool will not beat commercial assistants at plain Q&A. Its contribution is the combination of features and a transparent evaluation.

## 2. Five documented problems, and one assumption that failed

Each candidate is rated on evidence strength (how directly and independently it is measured) and on whether a student could build *and evaluate* something meaningful in 2-4 weeks.

| # | Candidate problem | Key evidence (each figure linked) | Evidence strength | Student-prototype feasibility |
|---|---|---|---|---|
| 1 | GenAI-driven price deflation, revenue-growth stall, vendor consolidation | HCLTech CEO: the ~40% of industry spend classed as AI-disrupted could shrink 3-5% a year for a few years (2-3% for HCLTech's mix), and a $100M deal is now worth roughly $80M ([transcript](https://www.hcltech.com/sites/default/files/document/open/call-trans/2026-04/hcltech-earnings-q4-fy26-transcript.pdf)). TCS CEO acknowledged deflation from productivity benefits ([third-party transcript](https://stockanalysis.com/quote/nse/TCS/transcripts/706973-q2-26-27/)). ISG: application development and maintenance contract value fell 8% year on year in Q3 2026 ([ISG Index](https://ir.isg-one.com/news-market-information/press-releases/news-details/2026/Infrastructure-Spending-More-Than-Doubles-in-Q3-on-Growing-AI-Momentum-ISG-Index-Finds/default.aspx)). Infosys cut FY27 guidance to 1-2% constant currency ([Infosys 6-K](https://www.sec.gov/Archives/edgar/data/0001067491/000106749126000044/exv99w01.htm)). *Company statements plus independent deal data.* | **Strong** that deflation exists, since every major firm acknowledges it. **Weak** on its size, because no firm discloses like-for-like price. | **Low.** Needs deal, pricing and timesheet data a student cannot see. |
| 2 | Pyramid reshaping and fresher time-to-productivity | Capgemini: AI automation is eroding entry-level tasks, so the pyramid must be reshaped ([URD p.126](https://investors.capgemini.com/file/12772?download=1)). TCS CEO told PTI that freshers need up to nine months of training before deployment, while laterals contribute almost immediately (reporter's paraphrase, [People Matters](https://www.peoplematters.in/news/recruiting-and-onboarding/tcs-makes-25000-fresher-offers-says-changing-delivery-modelsnot-ailed-to-layoffs-49194)). TCS made ~25,000 FY27 fresher offers ([People Matters](https://www.peoplematters.in/news/recruiting-and-onboarding/tcs-makes-25000-fresher-offers-says-changing-delivery-modelsnot-ailed-to-layoffs-49194)), against 44,000+ fresher hires in its 2025-26 annual report ([TCS AR](https://www.ar.tcs.com/integrated-reporting-framework/human-capital/)). Wipro onboarded about 1,000 freshers in H1 FY27, citing a healthy bench ([Wipro media transcript](https://stockanalysis.com/quote/bom/507685/transcripts/765496-q2-26-27-media/)). Infosys released about 300 trainees after failed assessments, by its own count ([Outlook Business](https://www.outlookbusiness.com/corporate/why-infosys-forcibly-laid-off-a-batch-of-recruits-from-its-mysore-campus)). NASSCOM rated ~23% of early-career workers AI-native (*secondary*, [BW Businessworld](https://www.businessworld.in/article/india-s-ai-talent-is-ready-but-deep-engineering-skills-need-rebuild-nasscom-614750)). | **Medium-strong.** Company statements agree with each other. Time-to-productivity rests on one paraphrase, and no firm publishes outcome metrics. | **Medium.** A skills-verification harness is buildable, but it cannot be validated without deployment data. |
| 3 | Utilization and bench | Wipro utilization excluding trainees fell from 86.4% (Q2 FY26) to 83.4% (Q2 FY27) (*secondary*, [Business Today](https://www.businesstoday.in/technology/story/wipro-hits-pause-on-campus-hiring-as-ai-shift-forces-526096-2026-04-17); [ThePeoplesBoard](https://www.thepeoplesboard.com/news/wipro-workforce-shrinks-6716-q2-fy27-utilisation/)). Infosys was at 84.4% in FY26 (*search-excerpt only*, [Infosys 6-K](https://www.sec.gov/Archives/edgar/data/0001067491/000106749126000018/exv99w05.htm)). TCS reportedly requires 225 billable days a year (*secondary*, [Business Today](https://www.businesstoday.in/visualstories/news/tcs-new-bench-policy-what-225-billable-days-means-for-employees-243090-18-06-2025)). No firm discloses bench headcount or cost. | **Medium** for the dip. **Weak** for bench cost. | **Low-medium.** Bench-to-project matching needs confidential HR data, so it could only be shown on synthetic data. |
| 4 | Comprehension and knowledge transfer on inherited or legacy codebases (transitions, rotations, onboarding) | Xia et al.: 57.62% of time on comprehension, 66.37% for the least experienced ([TSE](https://soarsmu.github.io/papers/2018/Xia2018ProgramComprehension.pdf)). Stack Overflow 2024: 49.9% have tools to understand any area of company code, and its summary says 61% spend over 30 minutes a day searching for answers (the chart buckets sum to 63.8%) ([SO 2024](https://survey.stackoverflow.co/2024/professional-developers)). Finding information was the top friction in Atlassian's 2025 and 2026 surveys (*vendor*, [2025](https://www.atlassian.com/blog/developer/developer-experience-report-2025); [2026](https://www.atlassian.com/blog/development/developer-experience-report-2026)). Kyndryl: 9% have fully mapped dependencies (*vendor*, n=1,000, [report](https://www.kyndryl.com/content/dam/kyndrylprogram/doc/en/2026/modernization-report.pdf)). Beulen et al.: knowledge transfer and transition governance mattered more than planning in an offshore transition (single case, [RePub](https://repub.eur.nl/pub/93997)). | **Strong** for the cost of comprehension (peer-reviewed study plus large surveys). **Weak** for how long services transitions take and how often they fail. | **High.** Public repos with rich history allow deterministic analysis and a measurable peer study within 2-4 weeks. |
| 5 | Code-review and QA bottleneck; quality and security of AI-generated code | Faros: PR review time up 91% in high-AI-adoption teams (*vendor telemetry*, [Faros](https://www.faros.ai/blog/ai-software-engineering)). Sonar: 96% do not fully trust AI code, but only 48% always verify it (*vendor*, [Sonar](https://www.sonarsource.com/blog/state-of-code-developer-survey-report-the-current-reality-of-ai-coding/)). About 40% of Copilot programs were vulnerable in high-risk CWE scenarios ([Pearce et al.](https://arxiv.org/abs/2108.09293)). 45% of Veracode tasks contained flaws (*vendor*, [Veracode](https://www.veracode.com/blog/ai-generated-code-security-risks/)). Users with an AI assistant wrote less secure code and were more confident in it ([Perry et al.](https://arxiv.org/abs/2211.03622)). DORA 2024: delivery stability fell 7.2% per 25% rise in AI adoption ([DORA](https://cloud.google.com/blog/products/devops-sre/announcing-the-2024-dora-report)). | **Strong** for security weaknesses in benchmarks. **Medium** for the review bottleneck, which rests on vendor and observational data. | **Medium-high.** PR triage on public datasets is buildable, but the space is crowded with commercial review tools. |

**One common assumption was tested and rejected: attrition is not an acute problem right now.** Q2 FY27 trailing attrition sits in a narrow band:

| Company | Q2 FY27 trailing attrition | Source |
|---|---|---|
| TCS | 13.3% | [Business Today](https://www.businesstoday.in/markets/stocks/story/tcs-adds-4258-employees-in-q2-marks-third-quarter-of-headcount-addition-560460-2026-10-08) |
| Infosys | 12.7% | [transcript](https://www.fool.com/earnings/call-transcripts/2026/10/26/infosys-infy-q2-2027-earnings-call-transcript/) |
| Wipro | 13.8% | *secondary*, [ThePeoplesBoard](https://www.thepeoplesboard.com/news/wipro-workforce-shrinks-6716-q2-fy27-utilisation/) |
| HCLTech | 12.8% | *secondary*, [ThePeoplesBoard](https://www.thepeoplesboard.com/news/hcltech-attrition-12-8-percent-q2-headcount-6450/) |
| Tech Mahindra | 11.7% | *secondary*, [Naukrimitra](https://naukrimitra.in/news/it-companies-headcount-q2-fy27-top-five-net-addition/) |
| Cognizant | 12.6% | [Cognizant Q3 2026](https://investors.cognizant.com/news-and-events/news/news-details/2026/Cognizant-Reports-Third-Quarter-2026-Results/) |

For comparison, HCLTech reported 19.5% in Q4 FY23 ([Business Standard headline](https://www.business-standard.com/companies/results/hcl-tech-revenue-rises-by-17-7-to-rs-26-606-cr-attrition-comes-at-19-5-123042000797_1.html)). Capgemini's group voluntary attrition was higher, at 15.0% in 2025 ([URD](https://investors.capgemini.com/en/file/30242?download=1)).

The talent problem has moved from people leaving to the wrong skill mix staying. TCS's headcount fell by more than 23,000 in FY26 ([Business Today](https://www.businesstoday.in/latest/trends/photo/indias-top-5-it-firms-now-employ-15-49-lakh-people-who-hired-and-who-cut-over-the-past-year-573987-2026-12-17)). Attrition still feeds the chosen problem in a quieter way. Roughly 13% turnover on TCS's ~598,000 staff ([Business Today](https://www.businesstoday.in/markets/stocks/story/tcs-adds-4258-employees-in-q2-marks-third-quarter-of-headcount-addition-560460-2026-10-08)) means tens of thousands of departures a year at one firm (my arithmetic). Each departure leaves code behind that someone else must learn.

## 3. Deflation wins on evidence but fails the prototype test

Scores are 1-5 judgments from the evidence above, not measurements. JD fit, at half weight, means fit with the Capgemini Exceller Software Engineer description: intelligent systems, configuration management, testing, deployment, reviewing code written by others, architecture and business sense.

| Criterion (weight) | 1 Deflation | 2 Pyramid / freshers | 3 Utilization / bench | 4 Inherited-code comprehension | 5 Review / AI-code quality |
|---|---|---|---|---|---|
| Evidence strength (×1) | 5 | 3 | 3 | 4 | 4 |
| Scale and cost to firms (×1) | 5 | 4 | 3 | 3 | 3 |
| Student can prototype *and* evaluate (×1) | 1 | 2 | 2 | 5 | 4 |
| Fit with Capgemini JD (×0.5) | 2 | 2 | 1 | 4 | 5 |
| **Weighted total** | 12.0 | 10.0 | 8.5 | **14.0** | 13.5 |

Three points need saying plainly.

**First, the macro problem has the strongest evidence but fails the prototype criterion.** AI-driven deflation, the shift in contract models and pyramid reshaping are the largest and best-documented problems. But no student can see deal economics, and a pricing simulator built on invented numbers proves nothing.

**Second, the link between that macro pressure and ramp-up cost is an inference, not a finding.** The chain of reasoning is:

1. Clients now expect AI productivity to be passed back to them. Infosys's CFO said productivity gains will largely go back to clients ([Infosys 6-K transcript](https://www.sec.gov/Archives/edgar/data/0001067491/000106749126000018/exv99w05.htm)) (*company statement*).
2. More work is fixed-price:
   - Cognizant reported 50% fixed-price plus 10% outcome-based ([J.P. Morgan conference transcript](https://stockanalysis.com/stocks/ctsh/transcripts/666780-j-p-morgan-54th-annual-global-technology-media-and-communications-conference/));
   - fixed-price work is over 65% of Accenture's bookings ([Accenture Q4 FY26](https://www.fool.com/earnings/call-transcripts/2026/10/01/accenture-acn-q4-2026-earnings-call-transcript/));
   - Infosys is at about 54% of revenue (*search-excerpt only*, [Infosys statements](https://www.infosys.com/investors/reports-filings/quarterly-results/2025-2026/q4/documents/consolifrsinr-fy26-q4-and-12m-finstatement.pdf)).
3. Capgemini's own filing warns that demanding clients can lead to underestimated effort, especially on fixed-price and outsourcing contracts ([URD p.127](https://investors.capgemini.com/en/file/30242?download=1)).
4. In fixed-price work, knowledge-transfer and ramp-up hours cannot be billed separately, so they come out of the vendor's margin.

That last step is reasoning about how contracts work, not a measured result.

**Third, data specific to services firms on how long transitions take and how often they fail is weak.** The only peer-reviewed transition study in the notes is a single case, and the duration figures come from vendor blogs.

**The runner-up.** The review and AI-code-quality candidate (5) scored within half a point and is a defensible alternative. Candidate 4 wins narrowly for two reasons:

- **Review triage is already a crowded product category.** Greptile's docs describe an agent that reviews every pull request using a graph of the repository ([Greptile docs](https://www.greptile.com/docs/introduction)). Evaluating triage on public data also depends on noisy proxies such as reverts and review rounds.
- **Comprehension comes before review.** An engineer cannot review code written by others without first understanding the system around it.

The chosen design still borrows candidate 5's core discipline, never trusting generated output without a deterministic check, through its citation validator. Capgemini also named modernizing legacy technology debt as the first of five value pools at its May 2026 Capital Markets Day ([CMD release](https://www.capgemini.com/news/press-releases/2026-capital-markets-day-capgemini-poised-to-capture-the-full-value-of-the-agentic-ai-revolution/)) (*company claim*). That makes inherited-code comprehension relevant to work a new engineer there is likely to meet.

## 4. Engineers who inherit code spend most of their time reading it

### Four groups absorb the cost

**Incoming engineers, freshers and laterals alike, carry the comprehension load directly.** Xia et al. ran a field study of 78 professional developers on 7 projects at two Chinese IT companies, covering 3,148 logged hours ([Xia et al.](https://soarsmu.github.io/papers/2018/Xia2018ProgramComprehension.pdf)) (*peer-reviewed*). It found:

- comprehension took **57.62%** of logged active time and navigation another **23.96%**, against about 5% for editing;
- the least-experienced quarter of participants spent **66.37%** on comprehension, and the most-experienced quarter **44.43%**;
- developers on projects in the maintenance phase spent significantly more time on comprehension than those on projects still in development;
- half of the ten interviewees named unfamiliar business logic as a barrier.

Two limits apply. Two Chinese IT firms are a reasonable but imperfect stand-in for Indian delivery centres. And the 57.62% is a share of logged activity, not of total working hours.

**Senior incumbents absorb the interruptions.** In Stack Overflow's 2024 survey, 48.8% of professional developers said they often answer questions they have already answered, and 29.6% hit knowledge silos ten or more times a week ([Stack Overflow 2024](https://survey.stackoverflow.co/2024/professional-developers)).

**Tech leads and transition managers own the time-boxed knowledge-transfer (KT) window.**

- Beulen, Tiwari and van Heck studied an Accenture offshore transition. They found knowledge transfer and transition governance more critical to transition performance than planning ([Beulen et al.](https://repub.eur.nl/pub/93997)) (*peer-reviewed, single case*).
- Practitioner guides put KT at roughly four to eight weeks ([CapStonePlanet](https://capstoneplanet.com/outsourcing-checklist/)) (*vendor blog, search-excerpt only*).
- Research on switching outsourcing suppliers notes that the outgoing supplier's most knowledgeable staff are often the first to leave, and have little incentive to transfer knowledge ([ResearchGate](https://www.researchgate.net/publication/220500692_Switching_IT_Outsourcing_Suppliers_Enhancing_Transition_Readiness)) (*search-excerpt only; authors unconfirmed*).

**Delivery managers on fixed-price contracts carry the margin exposure** described in section 3.

**Client application owners carry the downstream cost.** In software projects offshored to India, personnel turnover raised the client's extra costs ([Dibbern et al., MISQ 2008](https://aisel.aisnet.org/misq/vol32/iss2/9/)) (*peer-reviewed; abstract-level*). And 74% of Kyndryl's respondents describe technical-team capacity as a challenge ([Kyndryl, Dec 2026](https://www.kyndryl.com/us/en/about-us/news/2026/12/mainframe-modernization-skills-gap)) (*vendor research*).

**Day to day,** the notes suggest a pattern that no survey of Indian services staff yet confirms: new engineers spend weeks tracing call paths and asking incumbents what a module does, recorded KT sessions go unsearched, wiki pages contradict the code, and transition managers count sessions held rather than understanding verified. Treat these as hypotheses for user interviews, not findings.

### The cost is measured in research, not in services firms

No services firm publishes time-to-productivity on a client codebase, KT hours per transition or incidents during hypercare. The closest reference points come from elsewhere:

- **TCS.** The CEO told PTI that freshers need up to nine months of training before deployment, while laterals contribute almost immediately (reporter's paraphrase, [People Matters](https://www.peoplematters.in/news/recruiting-and-onboarding/tcs-makes-25000-fresher-offers-says-changing-delivery-modelsnot-ailed-to-layoffs-49194)). That measures training before billing, not productivity on a specific codebase.
- **Zhou and Mockus,** studying projects offshored from the US to India: interviewees estimated two to six months to become productive on small and medium projects and about twelve on large ones; the slides hypothesise a productivity plateau after six to seven months (small/medium) or more than twelve (large), and at least three years to fluency on large projects ([Zhou & Mockus slides](https://web.eecs.utk.edu/~audris/papers/fluency-slides.pdf)) (*authors' slides labelled as hypotheses; paper wording unverified*).
- **Developer surveys.** Stack Overflow's summary says 61% of professional developers spend more than 30 minutes a day searching for answers; its chart buckets sum to 63.8% ([Stack Overflow 2024](https://survey.stackoverflow.co/2024/professional-developers)). Finding information was the top time-waster in Atlassian's 2025 survey of 3,500 developers and managers, and the biggest friction again in 2026 ([Atlassian 2025](https://www.atlassian.com/blog/developer/developer-experience-report-2025); [Atlassian 2026](https://www.atlassian.com/blog/development/developer-experience-report-2026)) (*vendor research*).
- **Legacy estates, the hardest case.** Of 1,000 application and network modernization respondents in Kyndryl's 2,000-leader survey, only **9%** reported a fully mapped, current dependency graph, and 54% had partial or limited understanding ([Kyndryl report](https://www.kyndryl.com/content/dam/kyndrylprogram/doc/en/2026/modernization-report.pdf)) (*vendor research*).
- **AI gains on legacy code.** Tech Mahindra's CEO has said AI productivity numbers are much more modest on legacy estates than on new builds ([Business Today](https://www.businesstoday.in/markets/stocks/story/this-is-a-market-overreaction-tech-mahindra-ceo-mohit-joshi-on-anthropic-ai-threat-to-indian-it-firms-514676-2026-02-04)) (*company statement; search-excerpt only*).

**The honest summary:** the cost of comprehension is well measured in general, but nobody has quantified it in rupees or hours for Indian services firms.

### Why KT sessions, wikis and chatbots fall short

- **KT sessions and shadowing** depend on the people with the least time and incentive to give them, as described above.
- **Wikis and Confluence decay.** Fewer than half of professional developers (48.8%) can find up-to-date information in their organisation ([Stack Overflow 2024](https://survey.stackoverflow.co/2024/professional-developers)). In open source, 93% of survey respondents reported incomplete or outdated documentation ([GitHub Open Source Survey 2017](https://opensourcesurvey.org/2017/)) (*open-source only; search-excerpt*).
- **Pasting code into a generic chatbot raises governance and accuracy problems.** 63% of GenAI-using software professionals in Capgemini Research Institute's 2024 survey used unauthorised tools ([CRI report](https://www.capgemini.com/wp-content/uploads/2024/03/Final-Web-Version-Report-Gen-AI-in-Software-Engineering.pdf)) (*vendor research*); data privacy (67%) and hallucination (60%) are top barriers to GenAI in quality engineering ([World Quality Report 2025-26](https://www.capgemini.com/gb-en/news/press-releases/world-quality-report-2025-ai-adoption-surges-in-quality-engineering-but-enterprise-level-scaling-remains-elusive/)) (*vendor research*); and 66% of developers name almost-right AI answers as a top frustration ([Stack Overflow 2025](https://survey.stackoverflow.co/2025/ai)).
- **Generated documentation is hard to check.** A MITRE evaluation of LLM-written comments on legacy MUMPS and assembly code found them generally accurate, but no automated metric correlated strongly with their quality ([Diggs et al.](https://arxiv.org/abs/2411.14971)) (*search-excerpt only*).
- **Commercial assistants** are strong at retrieval and explanation (section 6). But none of the official pages read documents ownership or truck-factor risk, a handover pack, or refusal of uncited claims.

## 5. A handover assistant that will not answer without evidence

The *Codebase Handover Assistant* is an educational prototype that helps an engineer who has just inherited a repository answer questions about it with evidence, and shows outgoing and incoming teams where knowledge is concentrated. Three design rules keep it honest and maintainable:

1. Roughly half the value comes from deterministic analysis that needs no model.
2. Every generated claim must point to code that a validator can check.
3. There is one datastore and one module that talks to a model, so one person can understand, maintain or replace the system.

```
 repo cloned at a pinned commit SHA
        |
        v
 [1] Ingestion ---------------------------------+
     symbol-level chunks (tree-sitter);         |
     line windows as fallback (COBOL stretch)   v
        |                       [2] Deterministic analysis (no LLM)
        |                           import/call map, file ownership,
        |                           truck factor, churn hotspots,
        |                           knowledge islands
        v                                       |
 [PostgreSQL: chunks + metadata, full-text tsvector,
  pgvector embeddings, analysis tables]  <------+
        |
        v
 [3] Hybrid retrieval (full-text + vector, rank fusion)
        |
        v
 [4] llm.py  -- the only module that calls a model (Gemini API or local)
        |      returns JSON: claims + file:line citations + quoted code
        v
 [5] Citation validator (deterministic) -> drop/flag claim, or "not found"
        |
        +--> Q&A: CLI first, FastAPI endpoint; Next.js UI only as stretch
        +--> [6] Handover pack per module (Markdown, human-reviewed),
                 built from [2] + validated answers + unanswered questions

 Ops: Docker Compose (api + postgres); GitHub Actions runs tests + eval suite
```

**Ingestion**

- Clone at a pinned commit SHA; parse into symbol-level chunks (functions, methods, classes) with tree-sitter, storing path, line range, symbol, language and SHA.
- Java and Python first. COBOL paragraphs are a stretch: verify parser support before relying on it, and fall back to overlapping line windows.
- Store chunks and embeddings in PostgreSQL with pgvector, plus full-text search over the body and a pre-split identifier column (so `findOwnerById` matches "owner"). Retrieval fuses both rankings. One datastore means no separate vector database or sync job to break.

**Deterministic analysis (no model)**

- Build an import and call map from the parse tree.
- Mine git history for per-file ownership and main developer, in the style of Code Maat's ownership and main-developer analyses ([Code Maat](https://github.com/adamtornhill/code-maat)).
- Estimate truck factor, the number of developers whose departure would leave much of the code without anyone who knows it, using the approach of Avelino et al. They found that 65% of 133 popular GitHub projects had a truck factor of two or less ([Avelino et al.](https://arxiv.org/abs/1604.06766)).
  - Use their MIT-licensed reference tool ([aserg-ufmg/Truck-Factor](https://github.com/aserg-ufmg/Truck-Factor)) as a cross-check.
  - Read the paper before reimplementing the algorithm; the notes did not verify its internals.
- Rank churn hotspots by number of revisions and file size.
- List knowledge islands: files whose main author has not committed for a configurable period, following CodeScene's terminology ([CodeScene docs](https://codescene.io/docs/guides/social/knowledge-distribution.html)).
- Normalise author aliases with `.mailmap` and filter out bots.
- Code Maat is GPL-3.0, so call it as an external tool rather than bundling it.

**Grounded Q&A**

The model receives the question and the retrieved chunks. It must return JSON: a list of claims, each citing a path, start line, end line and a short verbatim quote. A deterministic validator then checks every citation:

```python
def valid_citations(claim, files, retrieved):     # files: {path: [lines]} at the pinned SHA
    ok = []
    for c in claim["citations"]:
        lines = files.get(c["path"])
        if not lines or not (1 <= c["start"] <= c["end"] <= len(lines)):
            continue                              # path or line range does not exist
        span = norm(" ".join(lines[c["start"] - 1 : c["end"]]))
        if norm(c["quote"]) in span and overlaps(c, retrieved):
            ok.append(c)                          # quoted code really is in the cited lines
    return ok                                     # empty -> claim removed and flagged
```

- A claim with no valid citation is removed and listed as unsupported.
- If no claim survives, the answer becomes "Not found in the codebase at commit `<sha>`", followed by the nearest files.
- The validator proves that the quoted code exists in the cited lines. It does not prove that the code supports the claim; section 9 covers that gap.

**Handover pack**

For each module, the tool writes a Markdown file containing:

- a short summary with citations;
- inbound and outbound dependencies;
- a knowledge-risk table: main author, last activity, truck factor and hotspots;
- a list of open questions for the outgoing team, generated from high-risk files and from questions the tool could not answer.

Each pack has a review-status field. It is a draft for humans to correct, not a trusted artefact. Its purpose is to replace a KT checklist of "sessions held" with a list of specific questions, each marked answered or still open.

**Interfaces and operations**

- **Backend and runtime:** FastAPI with a CLI first (Next.js UI only as a stretch); Docker Compose runs the API and Postgres.
- **CI:** on every push, GitHub Actions runs unit tests (chunker, git miner, validator on a small fixture repo) and the evaluation suite against recorded model responses, so CI is deterministic and free. A manually triggered workflow does live runs; the API key lives in a repository secret.
- **Model isolation:** every model call sits in `llm.py` (`embed`, `generate`), so a self-hosted model can replace the Gemini API where client code cannot leave the network. Data privacy tops the barriers to GenAI in quality engineering at 67% ([WQR 2025-26](https://www.capgemini.com/gb-en/news/press-releases/world-quality-report-2025-ai-adoption-surges-in-quality-engineering-but-enterprise-level-scaling-remains-elusive/)), and GitHub's docs state that indexing non-GitHub repositories in VS Code uploads the data to GitHub ([GitHub Docs](https://docs.github.com/en/copilot/concepts/context/repository-indexing)). The prototype itself indexes only public open-source repositories.

**Deliberately left out:** agent frameworks, a separate vector database, multi-repository support and fine-tuning. Add them only if the evaluation shows a specific need.

## 6. Commercial assistants answer questions; none documents handover risk

| Alternative | Strength for this job | Gap for handover (as documented) | Source |
|---|---|---|---|
| Status quo: KT sessions, wiki/Confluence, shadowing | Transfers tacit context and intent; human judgment | Depends on departing staff; documentation goes stale (only 48.8% can find up-to-date information) | [SO 2024](https://survey.stackoverflow.co/2024/professional-developers) |
| Generic LLM chat (pasting code) | Fast, fluent explanations | Unauthorised-tool use (63% of GenAI users), no enforced citations, context limits, privacy | [CRI](https://www.capgemini.com/wp-content/uploads/2024/03/Final-Web-Version-Report-Gen-AI-in-Software-Engineering.pdf); [WQR](https://www.capgemini.com/gb-en/news/press-releases/world-quality-report-2025-ai-adoption-surges-in-quality-engineering-but-enterprise-level-scaling-remains-elusive/) |
| GitHub Copilot repository indexing | Automatic semantic index; docs state no limit on indexed repos and no training on them | Docs say only that it references relevant code, with no stated file:line format; indexing non-GitHub repos uploads them to GitHub | [GitHub Docs](https://docs.github.com/en/copilot/concepts/context/repository-indexing) |
| Google Code Wiki | Continuously regenerated wiki and diagrams; every section and chat answer hyperlinked to code | Public preview, public repos only; a local extension for internal repos was announced as coming soon (Nov 2025) | [Google Developers Blog](https://developers.googleblog.com/en/introducing-code-wiki-accelerating-your-code-understanding/) |
| Cognition DeepWiki | Free wikis for public repos | Private repos require a Devin account; citation format not verified | [Cognition](https://cognition.com/blog/deepwiki) |
| Sourcegraph Code Search / Deep Search | Mature code search plus agentic natural-language search | Enterprise-only plan after Cody Free/Pro ended in July 2025; self-hosting terms unclear on the pricing page | [Pricing](https://sourcegraph.com/pricing); [blog](https://sourcegraph.com/blog/changes-to-cody-free-pro-and-enterprise-starter-plans) |
| JetBrains AI Assistant (Codebase Mode) | Gathers IDE context automatically; respects `.aiignore`; supports a local model | Not clearly documented whether automatically gathered context is cited claim by claim | [JetBrains](https://www.jetbrains.com/help/ai-assistant/chat-mode.html) |
| CodeScene | Knowledge islands, knowledge-loss metrics, off-boarding analysis | Commercial analytics, not grounded Q&A | [CodeScene](https://codescene.io/docs/guides/social/knowledge-distribution.html) |
| Repomix, code2prompt, Aider repo map | Pack or map a repo into an LLM context window; Repomix filters files that look like credentials | Context packers, not Q&A tools; no citation semantics | [Repomix](https://github.com/yamadashy/repomix); [code2prompt](https://github.com/mufeedvh/code2prompt); [Aider](https://github.com/Aider-AI/aider/blob/main/aider/website/docs/repomap.md) |

**Where the prototype loses.** On plain question answering, a student prototype will not beat these products. They have better retrieval, wider language coverage, IDE integration, scale and engineering teams.

**Where it is better for this specific use case.** The difference is a combination that no official page read documents together: claim-level citations enforced by a deterministic validator, with explicit refusal; ownership and knowledge-risk analysis in the same report; a handover framing that produces open questions for the outgoing team; a single swap point for a local model; and a reproducible evaluation that publishes its failures. "Not documented" does not mean "absent": these products may have features their docs do not describe.

**A trend to account for.** Continue deprecated its embeddings-based `@Codebase` feature in favour of agent tools that search and read files ([Continue docs](https://github.com/continuedev/continue/blob/main/docs/reference/deprecated-codebase.mdx)). The field is moving toward agentic search. If time allows, add an agentic grep-and-read baseline alongside vector retrieval.

## 7. Success means faster correct answers, not more answers

### Primary measure: a counterbalanced peer study

The primary measure is how quickly people reach a *correct* answer on an unfamiliar repository. The study design:

- **Participants:** 6-10 peers who have never seen the repository.
- **Conditions:** (i) IDE plus grep only (baseline); (ii) a generic LLM without retrieval; (iii) the prototype.
- **Questions:** three sets of 6-8 questions on one module, matched by type (locate, trace, explain, impact of change), answers verified against the code by two people beforehand, each set including unanswerable questions.
- **Counterbalancing and grading:** a Latin square, so each participant uses every condition once with a different set and order; grading blind to condition.
- **Analysis:** with ten or fewer participants, report per-participant paired differences, medians and bootstrap confidence intervals, not significance claims, and show every participant's data. Get informed consent and collect no unnecessary personal data.

All targets below are **proposed targets (assumption)**. They are design goals, not sourced facts.

| Metric | How measured | Comparison | Proposed target (assumption) |
|---|---|---|---|
| Time to correct answer (primary) | Timed per question; counts only if graded correct | (i) vs (ii) vs (iii) | Median at least 25% lower in (iii) than (i) |
| Answer accuracy (primary) | 0/1/2 rubric, graded blind | (i) vs (ii) vs (iii) | (iii) no worse than (i) |
| Confident-wrong rate | Self-rated confidence (1-5) on wrong answers | (i) vs (ii) vs (iii) | (iii) no higher than (i) |
| Citation validity before filtering | Validator pass rate on raw model output | Prompt variants | At least 90% |
| Citation support | Human check, on a 50-answer sample, that valid spans actually support the claim | n/a | At least 90% |
| Correct refusal | Share of unanswerable questions answered "not found" | (ii) vs (iii) | At least 80%, with no more than 10% false refusals |
| Fact recall | DeepCodeBench-style fact recall on a SWE-QA subset and the custom set | No-retrieval vs prototype | Report only |
| Faithfulness | RAGAS or DeepEval, with the LLM judge checked against human labels (Cohen's kappa) | n/a | Use the judge only if its agreement with humans is substantial |
| Truck-factor sanity | Own implementation vs the aserg-ufmg tool on the same commit; published values where the repo is in Avelino et al.'s set | n/a | Same value, or a documented explanation |
| Cost, latency, indexing time | Tokens per query; p50/p95 latency; time to index | n/a | Report only |

### Secondary benchmarks and their caveats

- **SWE-QA.** Its reported size differs by source: the arXiv abstract says 576 QA pairs from 11 repositories ([arXiv](https://arxiv.org/abs/2509.14635)), the ACL Anthology says 720 pairs from 12 ([ACL Anthology](https://aclanthology.org/2026.findings-acl.402/)), and the code repository pins 15 repositories ([SWE-QA-Bench](https://github.com/peng-weihan/SWE-QA-Bench)). State which release and repos you used.
- **DeepCodeBench.** 1,144 questions derived from pull requests across 8 repositories, scored by fact recall ([Qodo](https://www.qodo.ai/blog/deepcodebench-real-world-codebase-understanding-by-qa-benchmarking/); [Hugging Face](https://huggingface.co/datasets/Qodo/deep_code_bench)). It is vendor-built, so use its scoring as a method, not a neutral leaderboard.
- **Faithfulness tools.** RAGAS, TruLens and DeepEval offer LLM-judged faithfulness and groundedness ([RAGAS](https://docs.ragas.io/en/stable/concepts/metrics/available_metrics/); [TruLens](https://www.trulens.org/getting_started/core_concepts/rag_triad/); [DeepEval](https://deepeval.com/docs/metrics-introduction)), but none checks whether a cited file and line exist, which is why the deterministic validator is needed.

**Contamination.** Popular repositories are probably in LLM training data, so a model may "know" an answer without retrieving it. Guards: keep the no-retrieval baseline (it shows how much comes from memory), evaluate on a less-famous module, write some questions from recent commits, and include unanswerable questions.

**Perceived versus measured speed.** In METR's study, experienced developers working on repositories they already knew very well took 19% longer with early-2025 AI tools, while believing they were faster ([METR](https://metr.org/blog/2025-07-10-early-2025-ai-experienced-os-dev-study/)). That study says nothing direct about unfamiliar code. It is a caution to measure time objectively and never rely on self-reported speed-ups.

### What a company would measure but a student cannot

A firm could track time to first merged PR, time to billable, KT hours per transition, incidents and SLA breaches during hypercare, and repeat questions to incumbents. Reference points for those measures exist only outside services firms, or as statements: the TCS CEO's reported view (a paraphrase) that freshers need up to nine months before they are deployable ([People Matters](https://www.peoplematters.in/news/recruiting-and-onboarding/tcs-makes-25000-fresher-offers-says-changing-delivery-modelsnot-ailed-to-layoffs-49194)), Zhou and Mockus's 2-12-month productivity estimates ([slides](https://web.eecs.utk.edu/~audris/papers/fluency-slides.pdf)), and Xia et al.'s 66.37% comprehension share for juniors ([TSE](https://soarsmu.github.io/papers/2018/Xia2018ProgramComprehension.pdf)).

## 8. Four weeks, with a working cut at two

**Stack:** Python 3 with FastAPI, PostgreSQL with pgvector, tree-sitter, Docker Compose, GitHub Actions and the Gemini API behind `llm.py`.

**Repositories**

- **Development:** Spring PetClinic (Apache-2.0, ~1,056 commits, ~162 contributors) ([PetClinic](https://github.com/spring-projects/spring-petclinic)). It is small and almost certainly memorised by LLMs, so never use it for headline results.
- **Evaluation:** one module of either
  - OpenMRS core (MPL-2.0, ~13,380 commits, ~517 contributors) ([OpenMRS](https://github.com/openmrs/openmrs-core)), or
  - Apache OFBiz (Apache-2.0, ~30,945 commits, ~137 contributors) ([OFBiz](https://github.com/apache/ofbiz-framework)). Its GitHub repository dates from 2017, so the history may include an imported log that distorts authorship.
- **COBOL stretch:** AWS CardDemo (Apache-2.0; 44 COBOL programs among ~329 files) ([CardDemo](https://github.com/aws-samples/aws-mainframe-modernization-carddemo)). With only ~32 commits and ~7 contributors, truck-factor analysis there is meaningless. Use it for Q&A and dependency mapping only.

| Week | Build | Evaluate | Exit check |
|---|---|---|---|
| 1 | Repo skeleton; Docker Compose (FastAPI + Postgres/pgvector); Java ingestion on PetClinic; full-text search plus embeddings; hybrid retrieval CLI; git miner (ownership, churn, `.mailmap`) | Unit tests for chunker and miner on a tiny fixture repo; CI green | `ask` returns ranked chunks with path:line |
| 2 | Grounded answering through `llm.py` with a JSON schema; citation validator; refusal path; ownership and knowledge-island report | 30 development questions on PetClinic, including 5 unanswerable; citation-validity and refusal rates; CI runs the eval with recorded responses | **Two-week minimum cut:** CLI Q&A with validated citations, an ownership report and first numbers |
| 3 | Index one OpenMRS or OFBiz module; truck factor (reference tool and own implementation); hotspots; handover-pack generator | 40-60 evaluation questions (about 10 unanswerable, some from recent commits); no-retrieval baseline; SWE-QA subset on 1-2 repos | One handover pack reviewed by a peer |
| 4 | Freeze features; README, architecture notes, short demo. Stretch: CardDemo with line-window chunks; Next.js UI | Peer study (6-10 participants); LLM-judge vs human agreement; cost and latency | Evaluation report committed to the repo |

**Deliverables:** a public repository that runs with `docker compose up`; CI that runs tests and the evaluation; the question sets and grading rubric; one sample handover pack; and an evaluation write-up that reports negative results (COBOL parsing gaps, low citation support, memorisation effects) as plainly as positive ones.

## 9. The validator checks existence, not truth: assumptions and risks

| Risk or failure mode | Why it matters | Mitigation |
|---|---|---|
| Valid but misleading citations | The validator proves the quoted code exists in the cited lines, not that it supports the claim | Human spot-checks; faithfulness judge as a secondary signal; show the cited code inline so readers can judge it themselves |
| LLM memorisation of public repos | Inflates scores and hides retrieval failures | No-retrieval baseline; less-famous module; questions drawn from recent commits; unanswerable questions |
| Stale index | Answers cite code that has since changed | Stamp every answer with the commit SHA; re-index on each new SHA |
| Thin, squashed or imported git history; author aliases; bots | Ownership and truck factor become meaningless (CardDemo has ~32 commits; OFBiz history may be imported) | `.mailmap`, bot filters, and reporting "inconclusive" instead of a number; skip truck factor where history is thin |
| Over-trust in AI answers | Users with an AI assistant wrote less secure code and were more confident in it ([Perry et al.](https://arxiv.org/abs/2211.03622)) | Measure the confident-wrong rate; show citations by default; never auto-accept a handover pack |
| Client-code confidentiality and API data retention | 67% cite data privacy as a GenAI barrier ([WQR](https://www.capgemini.com/gb-en/news/press-releases/world-quality-report-2025-ai-adoption-surges-in-quality-engineering-but-enterprise-level-scaling-remains-elusive/)); 63% of GenAI users run unauthorised tools ([CRI](https://www.capgemini.com/wp-content/uploads/2024/03/Final-Web-Version-Report-Gen-AI-in-Software-Engineering.pdf)) | Public repos only; swap `llm.py` to a local model for private code; read the provider's data terms first; never commit API keys |
| Students do not represent professionals | Experience changes comprehension time a lot ([Xia et al.](https://soarsmu.github.io/papers/2018/Xia2018ProgramComprehension.pdf)) | Present results as early evidence; describe the sample; recommend replication with practitioners |
| Perceived vs real speed-up | METR found developers on familiar repos slower with AI yet feeling faster ([METR](https://metr.org/blog/2025-07-10-early-2025-ai-experienced-os-dev-study/)); use this only as a caution | Time tasks objectively; ignore self-reported speed |
| Ownership data used to judge individuals | Turns a knowledge-risk tool into surveillance | Report risk per file and per module, never as person-level scores |
| Scope creep | Four weeks is short | Java first; COBOL and UI strictly stretch; the two-week cut is defined in advance |

**Assumptions to state in any write-up.** Each of these could be wrong, and the evaluation can test none of them directly:

1. Comprehension patterns measured in two Chinese IT firms and in global surveys carry over to Indian delivery centres.
2. Macro pricing pressure becomes pressure on ramp-up cost (the inference in section 3).
3. Peer students approximate incoming engineers well enough to give early evidence.
4. Public open-source repositories resemble client codebases closely enough to be informative.

## 10. How to talk about this in a Capgemini interview

- **Start with the business link, not the tool.**
  - Capgemini's own filing says AI is raising productivity benchmarks faster than firms adapt, and that "AI driven automation increasingly affects lower value and entry level tasks" ([URD p.126](https://investors.capgemini.com/file/12772?download=1)).
  - HCLTech's CEO put a number on deal deflation ([transcript](https://www.hcltech.com/sites/default/files/document/open/call-trans/2026-04/hcltech-earnings-q4-fy26-transcript.pdf)).
  - In fixed-price work, ramp-up hours come out of the vendor's margin. Say clearly that this last step is your inference.
- **Show balance.** Capgemini's CEO calls deflation a constant that the industry absorbs through productivity and offshoring ([Irish Times/FT](https://www.irishtimes.com/business/2026/08/31/consultants-head-for-a-showdown-with-their-own-clients/)). Present both the public tone and the risk-factor wording.
- **State the problem with its best evidence and its limits:** 57.62% of developer time spent on comprehension, measured in two Chinese IT firms ([Xia et al.](https://soarsmu.github.io/papers/2018/Xia2018ProgramComprehension.pdf)).
- **Explain one design decision in depth.** For example, why every answer must survive a deterministic citation check, or why there is one datastore and one isolated LLM module (confidentiality, and making a local model swappable).
- **Report what you measured.** Give time-to-correct-answer against the grep and no-retrieval baselines, citation validity and refusal rate, quoting your actual numbers and sample size.
- **Report what failed and what you would change.** Name concrete failures such as COBOL parsing or memorisation. The next step would be a study with practitioners on real KT artefacts.
- **Tie it to the JD:** configuration management (pinned SHAs, Compose), testing and deployment (the eval suite in CI), reviewing code written by others (the validator mindset) and business sense (the fixed-price link).
- **Re-verify every figure before quoting it, and cite sources aloud**, for example "HCLTech's April 2026 earnings call" or "Capgemini's 2025 Universal Registration Document, page 126".

## 11. Full source list

**Company filings, transcripts and statements**
- HCLTech Q4 FY26 earnings call transcript (official), 21 Apr 2026 — https://www.hcltech.com/sites/default/files/document/open/call-trans/2026-04/hcltech-earnings-q4-fy26-transcript.pdf
- TCS Q2 FY27 earnings call (third-party transcript), 8 Oct 2026 — https://stockanalysis.com/quote/nse/TCS/transcripts/706973-q2-26-27/
- TCS Integrated Annual Report 2025-26, Human Capital — https://www.ar.tcs.com/integrated-reporting-framework/human-capital/
- Infosys 6-K Ex. 99.1, Q2 FY27 (SEC) — https://www.sec.gov/Archives/edgar/data/0001067491/000106749126000044/exv99w01.htm
- Infosys 6-K Ex. 99.5, Q4 FY26 transcript (SEC) — https://www.sec.gov/Archives/edgar/data/0001067491/000106749126000018/exv99w05.htm
- Infosys Q2 FY27 earnings call (Motley Fool transcript) — https://www.fool.com/earnings/call-transcripts/2026/10/26/infosys-infy-q2-2027-earnings-call-transcript/
- Infosys FY26 Q4 IFRS statements (fixed-price share; search-excerpt only) — https://www.infosys.com/investors/reports-filings/quarterly-results/2025-2026/q4/documents/consolifrsinr-fy26-q4-and-12m-finstatement.pdf
- Wipro Q2 FY27 media call (third-party transcript) — https://stockanalysis.com/quote/bom/507685/transcripts/765496-q2-26-27-media/
- Cognizant at the J.P. Morgan TMT conference, 18 May 2026 (third-party transcript) — https://stockanalysis.com/stocks/ctsh/transcripts/666780-j-p-morgan-54th-annual-global-technology-media-and-communications-conference/
- Cognizant Q3 2026 results — https://investors.cognizant.com/news-and-events/news/news-details/2026/Cognizant-Reports-Third-Quarter-2026-Results/
- Accenture Q4 FY26 earnings call (Motley Fool transcript) — https://www.fool.com/earnings/call-transcripts/2026/10/01/accenture-acn-q4-2026-earnings-call-transcript/
- Capgemini 2025 Universal Registration Document (p.126 risk wording; printed p.126 = PDF p.128) — https://investors.capgemini.com/file/12772?download=1
- Capgemini 2025 Universal Registration Document (p.127 delivery risk; attrition) — https://investors.capgemini.com/en/file/30242?download=1
- Capgemini 2026 Capital Markets Day release — https://www.capgemini.com/news/press-releases/2026-capital-markets-day-capgemini-poised-to-capture-the-full-value-of-the-agentic-ai-revolution/
- Tech Mahindra CEO on legacy estates (Business Today; search-excerpt only) — https://www.businesstoday.in/markets/stocks/story/this-is-a-market-overreaction-tech-mahindra-ceo-mohit-joshi-on-anthropic-ai-threat-to-indian-it-firms-514676-2026-02-04

**Independent data and journalism**
- ISG Index Q3 2026 — https://ir.isg-one.com/news-market-information/press-releases/news-details/2026/Infrastructure-Spending-More-Than-Doubles-in-Q3-on-Growing-AI-Momentum-ISG-Index-Finds/default.aspx
- People Matters, TCS fresher offers and the CEO paraphrase, 12 Apr 2026 — https://www.peoplematters.in/news/recruiting-and-onboarding/tcs-makes-25000-fresher-offers-says-changing-delivery-modelsnot-ailed-to-layoffs-49194
- Business Today, TCS Q2 FY27 headcount and attrition — https://www.businesstoday.in/markets/stocks/story/tcs-adds-4258-employees-in-q2-marks-third-quarter-of-headcount-addition-560460-2026-10-08
- Business Today, top-5 IT headcount, 17 Dec 2026 — https://www.businesstoday.in/latest/trends/photo/indias-top-5-it-firms-now-employ-15-49-lakh-people-who-hired-and-who-cut-over-the-past-year-573987-2026-12-17
- Business Today, Wipro campus pause and utilization (secondary) — https://www.businesstoday.in/technology/story/wipro-hits-pause-on-campus-hiring-as-ai-shift-forces-526096-2026-04-17
- Business Today, TCS bench policy (secondary) — https://www.businesstoday.in/visualstories/news/tcs-new-bench-policy-what-225-billable-days-means-for-employees-243090-18-06-2025
- ThePeoplesBoard, Wipro Q2 FY27 (secondary) — https://www.thepeoplesboard.com/news/wipro-workforce-shrinks-6716-q2-fy27-utilisation/
- ThePeoplesBoard, HCLTech Q2 FY27 (secondary) — https://www.thepeoplesboard.com/news/hcltech-attrition-12-8-percent-q2-headcount-6450/
- Naukrimitra, Q2 FY27 headcount (secondary) — https://naukrimitra.in/news/it-companies-headcount-q2-fy27-top-five-net-addition/
- Business Standard, HCLTech Q4 FY23 attrition (headline) — https://www.business-standard.com/companies/results/hcl-tech-revenue-rises-by-17-7-to-rs-26-606-cr-attrition-comes-at-19-5-123042000797_1.html
- Outlook Business, Infosys Mysuru trainees — https://www.outlookbusiness.com/corporate/why-infosys-forcibly-laid-off-a-batch-of-recruits-from-its-mysore-campus
- BW Businessworld, NASSCOM AI-native talent index (secondary) — https://www.businessworld.in/article/india-s-ai-talent-is-ready-but-deep-engineering-skills-need-rebuild-nasscom-614750
- Irish Times / Financial Times, Capgemini CEO on deflation, 31 Aug 2026 — https://www.irishtimes.com/business/2026/08/31/consultants-head-for-a-showdown-with-their-own-clients/

**Peer-reviewed and academic**
- Xia et al., "Measuring Program Comprehension", IEEE TSE 2018 (accepted manuscript) — https://soarsmu.github.io/papers/2018/Xia2018ProgramComprehension.pdf
- Zhou & Mockus, "Developer fluency", FSE 2010 (authors' slides; hypotheses) — https://web.eecs.utk.edu/~audris/papers/fluency-slides.pdf
- Beulen, Tiwari & van Heck 2011, transition performance — https://repub.eur.nl/pub/93997
- Dibbern, Winkler & Heinzl, MIS Quarterly 2008 (abstract-level) — https://aisel.aisnet.org/misq/vol32/iss2/9/
- "Switching IT Outsourcing Suppliers" (search-excerpt only) — https://www.researchgate.net/publication/220500692_Switching_IT_Outsourcing_Suppliers_Enhancing_Transition_Readiness
- Avelino et al., truck factor, ICPC 2016 — https://arxiv.org/abs/1604.06766
- Pearce et al., "Asleep at the Keyboard?", IEEE S&P 2022 — https://arxiv.org/abs/2108.09293
- Perry et al., "Do Users Write More Insecure Code with AI Assistants?", ACM CCS 2023 — https://arxiv.org/abs/2211.03622
- Diggs et al. (MITRE), LLM documentation of legacy code (search-excerpt only) — https://arxiv.org/abs/2411.14971
- METR, early-2025 AI and experienced open-source developers — https://metr.org/blog/2025-07-10-early-2025-ai-experienced-os-dev-study/
- SWE-QA (arXiv; ACL 2026 Findings; repository) — https://arxiv.org/abs/2509.14635 ; https://aclanthology.org/2026.findings-acl.402/ ; https://github.com/peng-weihan/SWE-QA-Bench

**Developer surveys and vendor research**
- Stack Overflow Developer Survey 2024, Professional Developers — https://survey.stackoverflow.co/2024/professional-developers
- Stack Overflow Developer Survey 2025, AI — https://survey.stackoverflow.co/2025/ai
- Atlassian State of Developer Experience 2025 (vendor) — https://www.atlassian.com/blog/developer/developer-experience-report-2025
- Atlassian State of Developer Experience 2026 (vendor) — https://www.atlassian.com/blog/development/developer-experience-report-2026
- Kyndryl State of Modernization Report 2026 (vendor) — https://www.kyndryl.com/content/dam/kyndrylprogram/doc/en/2026/modernization-report.pdf
- Kyndryl, mainframe modernization skills gap, 8 Dec 2026 (vendor) — https://www.kyndryl.com/us/en/about-us/news/2026/12/mainframe-modernization-skills-gap
- Capgemini Research Institute, "Turbocharging software with Gen AI" (vendor) — https://www.capgemini.com/wp-content/uploads/2024/03/Final-Web-Version-Report-Gen-AI-in-Software-Engineering.pdf
- World Quality Report 2025-26 press release (vendor) — https://www.capgemini.com/gb-en/news/press-releases/world-quality-report-2025-ai-adoption-surges-in-quality-engineering-but-enterprise-level-scaling-remains-elusive/
- Faros AI, "The AI Productivity Paradox" (vendor telemetry) — https://www.faros.ai/blog/ai-software-engineering
- Sonar State of Code 2026 (vendor) — https://www.sonarsource.com/blog/state-of-code-developer-survey-report-the-current-reality-of-ai-coding/
- Veracode GenAI Code Security Report 2025 (vendor) — https://www.veracode.com/blog/ai-generated-code-security-risks/
- Google DORA 2024 announcement — https://cloud.google.com/blog/products/devops-sre/announcing-the-2024-dora-report
- GitHub Open Source Survey 2017 (search-excerpt only) — https://opensourcesurvey.org/2017/
- CapStonePlanet outsourcing checklist (vendor blog; search-excerpt only) — https://capstoneplanet.com/outsourcing-checklist/

**Tools and products**
- GitHub Docs, Copilot repository indexing — https://docs.github.com/en/copilot/concepts/context/repository-indexing
- Google Developers Blog, Code Wiki — https://developers.googleblog.com/en/introducing-code-wiki-accelerating-your-code-understanding/
- Cognition, DeepWiki — https://cognition.com/blog/deepwiki
- Sourcegraph pricing; Cody plan changes — https://sourcegraph.com/pricing ; https://sourcegraph.com/blog/changes-to-cody-free-pro-and-enterprise-starter-plans
- JetBrains AI Assistant chat and Codebase Mode — https://www.jetbrains.com/help/ai-assistant/chat-mode.html
- CodeScene knowledge distribution — https://codescene.io/docs/guides/social/knowledge-distribution.html
- Greptile docs — https://www.greptile.com/docs/introduction
- Continue, deprecated `@Codebase` — https://github.com/continuedev/continue/blob/main/docs/reference/deprecated-codebase.mdx
- Repomix — https://github.com/yamadashy/repomix
- code2prompt — https://github.com/mufeedvh/code2prompt
- Aider repo map — https://github.com/Aider-AI/aider/blob/main/aider/website/docs/repomap.md
- Code Maat — https://github.com/adamtornhill/code-maat
- aserg-ufmg Truck-Factor tool — https://github.com/aserg-ufmg/Truck-Factor

**Evaluation frameworks and benchmarks**
- DeepCodeBench (Qodo blog; Hugging Face dataset) — https://www.qodo.ai/blog/deepcodebench-real-world-codebase-understanding-by-qa-benchmarking/ ; https://huggingface.co/datasets/Qodo/deep_code_bench
- RAGAS metrics — https://docs.ragas.io/en/stable/concepts/metrics/available_metrics/
- TruLens RAG triad — https://www.trulens.org/getting_started/core_concepts/rag_triad/
- DeepEval metrics — https://deepeval.com/docs/metrics-introduction

**Codebases**
- Spring PetClinic — https://github.com/spring-projects/spring-petclinic
- OpenMRS core — https://github.com/openmrs/openmrs-core
- Apache OFBiz — https://github.com/apache/ofbiz-framework
- AWS CardDemo — https://github.com/aws-samples/aws-mainframe-modernization-carddemo
