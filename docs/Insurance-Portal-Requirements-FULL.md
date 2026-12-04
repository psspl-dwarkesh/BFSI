# Insurance Claims & Renewal Digitization Portal — Detailed Requirements

Dec 4, 2026 · @Dwarkesh

## 1. Executive summary

This document turns a one-page use-case list into a build-ready requirements specification for a claims and renewal digitization portal for an Indian general/health insurer. It covers all 25 use cases in the client's initial requirement, closes 24 gaps found in it (roles, partners, money controls, security, regulation, AI governance, edge cases, data model), and grounds every major decision in research: feature inventories of 20+ Indian and global insurer portals, published deployment results, India's 2024–2026 regulatory changes, breach and fraud case evidence, and academic findings on claims AI.

**The product in one paragraph.** One platform, four role-based front doors: a customer experience (app, web, WhatsApp, assisted), a partner portal (agents, hospitals, garages, surveyors, investigators), an operations workbench (processors, medical officers, fraud, finance, retention), and a control console (rules, models, audit). Claims move through eight automated stages where machines approve the routine within capped authority and people decide every exception and every adverse outcome. Renewals run as a 180-day journey of scoring, personalised reminders, explained pricing, one-click payment and lapse recovery. The differentiating layer connects the two: every claim and service event reshapes the customer's renewal treatment the moment it happens.

**Why it wins.** The Indian market already has app claims and photo settlement; it conspicuously lacks what customers say they leave over — unexplained deductions, invisible timelines, unexplained premium hikes, and escalation that only works on social media. The portal's differentiators (section 14) are therefore trust mechanics: a visible promise clock on every claim, a reason on every rupee deducted, one consolidated document query, automation that may approve but never reject, and renewal pricing that explains itself.

**Hard constraints designed in.** IRDAI's 1-hour/3-hour cashless clocks, 15-day reimbursement, delay interest paid unasked, committee-gated rejections, DPDP consent and breach duties, the 2025 fraud-monitoring framework, RBI mandate and payment rules, and "claims decisions cannot be outsourced" — all enforced by the workflow, not by memo (section 12).

## 2. Source requirement coverage and gap analysis

All 25 use cases in the client's initial requirement are retained and expanded here; the review also found 24 gaps that this document closes. The source describes the happy path and the technology, but not who uses the system, what happens when things go wrong, or how money and data are protected.

### 2.1 Coverage map

Every source use case has an ID used throughout this document. "Specified in" points to the section that carries the detailed requirement.

| ID | Source use case | Specified in | What this document adds |
| --- | --- | --- | --- |
| CLM-01 | Digital First Notice of Loss | 6.1 | Guided, line-specific intake; assisted and offline channels; duplicate check; instant coverage preview |
| CLM-02 | Automated document intake | 6.2 | Per-document checklist, confidence scores, tamper checks, DigiLocker and hospital/garage direct upload |
| CLM-03 | Document validation | 6.3 | One consolidated query instead of repeated requests; deadline timers; cross-document consistency rules |
| CLM-04 | Policy and coverage validation | 6.4 | Waiting periods, sub-limits, deductibles, exclusions and co-pay computed and shown to the customer in plain words |
| CLM-05 | AI-based claim triage | 6.5 | Four explicit lanes with routing rules, skills-based assignment, and re-triage when facts change |
| CLM-06 | Straight-through claims | 6.6 | Eligibility rule set, amount caps, random audit sampling, kill switch, "approve-only" automation |
| CLM-07 | Fraud detection | 6.7 | Red-flag library, network analysis, investigation case management, feedback loop to the model |
| CLM-08 | Motor damage assessment | 6.8 | Guided photo/video capture, part-level estimate, garage estimate comparison, surveyor escalation, total-loss path |
| CLM-09 | Health claim adjudication | 6.9 | Cashless pre-authorisation, enhancement, discharge and reimbursement flows; line-item bill adjudication; medical officer review |
| CLM-10 | Automated settlement | 6.10 | Bank verification, maker-checker, payout controls, failed-payment handling, settlement letter with deduction reasons |
| CLM-11 | Claim-status assistant | 6.11 | Grounded answers only; hand-off to a human; same assistant in app, web and WhatsApp; staff copilot |
| CLM-12 | Claims analytics | 6.12 | KPI definitions, regulatory turnaround tracking, leakage and bottleneck views, role-specific dashboards |
| REN-01 | Renewal propensity scoring | 7.1 | Feature list, score bands, refresh cadence, uplift measurement against a control group |
| REN-02 | Automated renewal segmentation | 7.2 | Segment matrix (value × lapse risk) with a default treatment per cell |
| REN-03 | Personalised renewal communication | 7.3 | Cadence, consent and quiet hours, language, channel fallback, template governance |
| REN-04 | Next-best-action | 7.4 | Action catalogue, eligibility rules, offer guardrails, explanation shown to agents |
| REN-05 | Dynamic renewal quotation | 7.5 | Premium-change explanation, no-claim bonus, loading rules, quote validity and versioning |
| REN-06 | Pre-filled renewal journey | 7.6 | Change detection (members, vehicle, address), re-declaration, mid-journey save |
| REN-07 | One-click renewal | 7.7 | Payment options, auto-renew mandates, failure recovery, payment-to-issuance reconciliation |
| REN-08 | Agent prioritisation | 7.8 | Ranked worklist with reason and suggested script; disposition capture; lead locking |
| REN-09 | Automated follow-up | 7.9 | Behaviour triggers (opened, abandoned, payment failed), grace-period and lapse journeys |
| REN-10 | Cross-sell / upsell | 7.10 | Suitability rules, coverage-gap insight from claims, opt-out and frequency caps |
| REN-11 | Policy issuance | 7.11 | Instant schedule and tax certificate, e-Insurance Account push, endorsement at renewal |
| REN-12 | Renewal analytics | 7.12 | Funnel definitions, cohort retention, lapse reasons, campaign and agent performance |
| C2R-01 | Claims-to-Renewal intelligence | 8 | Signal catalogue, retention risk score, playbooks, service-recovery workflow, closed-loop measurement |

### 2.2 Gaps found in the source requirement

| # | Gap | Why it matters | Closed in |
| --- | --- | --- | --- |
| 1 | No user roles or permission model. Only "customer", "operations", "assessor" and "agent" are mentioned. | Screens, approvals and data access cannot be designed without knowing who does what. | 5 |
| 2 | Partners are missing: hospitals, TPAs, garages, surveyors and investigators. | They supply most claim documents and cause most delays. | 5, 6 |
| 3 | Lines of business are not scoped. Cashless versus reimbursement and own-damage versus third-party follow different paths. | One generic claim flow will fit none of them. | 6.8, 6.9 |
| 4 | Only the happy path is described. Rejection, partial settlement, appeal, reopening and withdrawal are absent. | Most complaints and regulatory exposure sit in these paths. | 6.13, 9 |
| 5 | No missing-document loop design. | "Follow up for missing documents" is the largest cause of delay in the current state. | 6.3 |
| 6 | No financial controls: reserves, authority limits, maker-checker, recoveries. | The system pays out money. Without limits it is an open cheque book. | 6.10, 12 |
| 7 | No security requirements. | Health and financial data plus payouts make this a prime fraud and breach target. | 12 |
| 8 | No regulatory requirements: turnaround times, consent, grievance, record keeping. | Non-compliance carries penalties and can block go-live. | 12, 13 |
| 9 | AI is named but not governed: thresholds, human review, explanations, overrides, monitoring. | An unexplained automated denial is a legal and reputational risk. | 10 |
| 10 | No data model, status model or audit rules. | Developers need entities, states and who may change them. | 9 |
| 11 | No exception handling: low OCR confidence, payment failure, bank mismatch, system outage. | Automation fails on real documents every day; the fallback must be designed. | 6, 7, 13 |
| 12 | Integrations are generic ("core insurance APIs"). | Effort and risk sit in the specific systems: policy admin, payments, TPA, registries. | 11 |
| 13 | Renewal edge cases absent: grace period, lapse, reinstatement, break-in inspection, portability, no-claim bonus. | These decide whether a late customer is saved or lost. | 7.9, 7.13 |
| 14 | No auto-renew or mandate handling. | "One-click" still needs a click; a mandate needs none. | 7.7 |
| 15 | No premium-change explanation. | Unexplained price rises are a leading reason customers leave at renewal. | 7.5 |
| 16 | No consent, language or channel-preference handling. | Reminders without consent breach telecom and privacy rules; English-only excludes many users. | 7.3, 12 |
| 17 | No assisted journeys: elderly users, nominees, death claims, branch or call-centre help. | A portal that only works for confident smartphone users pushes the rest back to paper. | 5, 6.1 |
| 18 | No grievance or escalation path. | Regulators require one; it is also the earliest churn signal. | 6.13, 8 |
| 19 | No network or vendor management: empanelment, rate cards, performance. | Garage and hospital pricing drives claim cost and fraud. | 6.14 |
| 20 | No admin or configuration layer. | Rules, thresholds and templates change monthly; they cannot need a code release. | 5, 10 |
| 21 | No non-functional requirements: scale, uptime, surge after a flood or cyclone, accessibility. | Claim volume spikes exactly when customers are most distressed. | 13 |
| 22 | Business impact is stated but not measured. No baseline or target. | Success cannot be proven or paid for. | 16 |
| 23 | Claims-to-renewal is one example, not a feature. | The differentiating idea has no signals, actions or measurement defined. | 8 |
| 24 | No rollout, migration or coexistence plan with existing systems. | Open claims and in-flight renewals must carry over on day one. | 16 |

## 3. Market research: what exists today

Indian insurers already offer app and WhatsApp claim registration, photo-based settlement of small motor claims and in-app tracking. The open ground is transparency on deductions and timelines, renewal experience, partner tooling and governed AI. Most figures below are reported by the insurers or vendors themselves and are not independently audited.

### 3.1 Features in comparable customer portals

| Feature | Who offers it | How it works; best published figure |
| --- | --- | --- |
| App and WhatsApp claim registration | [Bajaj General](https://www.bajajgeneralinsurance.com/motor-insurance/ots-car-insurance-claim-process.html), [ACKO](https://www.acko.com/car-insurance/acko-motor-insurance-claim-process), [HDFC ERGO](https://www.outlookmoney.com/personal-finance/insurance/know-how-to-get-your-instant-motor-claim-settlement-via-whatsapp), [Star Health](https://www.freepressjournal.in/amp/business/star-health-launches-whatsapp-services-to-provide-policy-claims-access-to-customers), [Digit](https://www.godigit.com/digest/reports/transparency-report-14) | Customer messages a business number or opens the app, gets a claim number and an upload link. Digit reports repeat calls falling from 29% to 11% after WhatsApp service (FY2025-26). |
| Instant small motor settlement | Bajaj General Motor OTS, HDFC ERGO WhatsApp, ACKO | Photos in, an offer by SMS or WhatsApp, customer accepts, bank credit. Caps: ₹30,000 in about 20 minutes (Bajaj, conditions apply); ₹20,000 (HDFC ERGO). It is offer-and-accept, not automatic payment. |
| Motor self-inspection by photo or video | [ICICI Lombard InstaSpect](https://www.icicilombard.com/blog/car-insurance/car/instaspect-instant-claim-approval), Digit, HDFC ERGO, Bajaj; abroad [Progressive](https://www.progressive.com/claims/faq/photo-estimate/), [State Farm](https://www.statefarm.com/claims/file-a-claim/auto) | Guided capture replaces the surveyor visit for minor damage. Digit: repair approval averages 15 h 44 min, 71% within 12 hours. |
| Fast cashless pre-authorisation | Digit, [Niva Bupa](https://www.nivabupa.com), [Navi](https://navi.com/insurance/health-insurance/navi-health-policy), Star Health | Digit: about 60% approved within 20 minutes and 82.9% within 30. Niva Bupa advertises 30 minutes; Navi 20 minutes. Regulatory ceiling is 1 hour. |
| Fast discharge approval | Digit, Star Health | Digit: 86.4% within 90 minutes. Regulatory ceiling is 3 hours. |
| Health reimbursement by upload | Digit, Bajaj Health CDC, Navi | Digit: 44% within one day, 92% within a week. |
| AI adjudication of health claims | [Star Health](https://www.angelone.in/news/market-updates/star-health-expects-most-cashless-claims-to-be-settled-by-ai-within-2-years), [Niva Bupa](https://www.multibagg.ai/market-pulse/articles/niva-bupa-cashless-claims-automation-ppt-cmw3788me00df2gta9wg7xj6o) | Star: about 20% of cashless claims handled by AI (March 2026), target above 50% in two years. Niva Bupa: 39.1% cashless auto-adjudication on an exit basis (April–September 2026). |
| Real-time claim tracker | ICICI Lombard, HDFC ERGO, [Tata AIG](https://www.tataaig.com/tata-aig-mobile-app), Digit, ACKO | Status, document status and settlement progress in the app, with SMS, WhatsApp or email updates. |
| Network locator and concierge | ICICI Lombard, Tata AIG, ACKO, [Policybazaar](https://www.policybazaar.com/pblife/decoding-insurance/how-policybazaar-is-providing-on-ground-claim-support-for-health-insurance) | ACKO allows cashless at any tax-registered garage and offers doorstep pickup. Policybazaar competes on human claim support at the hospital. |
| Published service data | Digit Transparency Report | Digit publishes time distributions, rejection rates and ombudsman outcomes. Few others do. |
| Lapsed-motor self-inspection | [ICICI Lombard](https://www.icicilombard.com/mobile-self-inspection) (since 2016), [HDFC ERGO on WhatsApp](https://www.autocarpro.in/news/hdfc-ergo-partners-with-whatsapp-to-facilitate-vehicle-self-inspection-for-lapsed-policies-without-downloading-an-app--114705) | Customer records a guided video; policy issued within hours if approved. ICICI processes same-day only for weekday daytime uploads. |
| Wellness-linked renewal discount | [Aditya Birla Health](https://joinditto.in/articles/health-insurance/aditya-birla-health-insurance-healthreturns/), Niva Bupa | Activity and health checks earn premium credit at renewal; credits are lost on porting out. |
| Agent app | [Star ATOM](https://www.starhealth.in/star-atom-portal), [Digit Partner](https://apps.apple.com/in/app/digit-partner/id1629409793) | Quotes, sharing, pre-inspection; Star's also shows renewals, earnings and claim tracking. |
| Hospital portal | [Medi Assist](https://mediassist.in/hospital), national health claims exchange | Hospitals raise and track pre-authorisations online. Hospital adoption of the national exchange lags insurer adoption. |

Global benchmarks follow one pattern: AI decides small, simple claims and assists on the rest, and a person signs larger payouts. [Lemonade](https://www.lemonade.com/insuropedia/dictionary/insurance-claim/) pays roughly 30–40% of claims instantly. [Allianz's Insurance Copilot](https://www.allianz.com/en/mediacenter/news/articles/250205-smarter-claims-management-smoother-settlements.html) summarises claims and flags discrepancies but leaves coverage and payout decisions to staff.

### 3.2 Where the market is weak

Public sources showed little or nothing in these areas; absence of evidence is not proof that no one does it.

- **Renewals:** no insurer was found describing reminder cadence, a premium-change explanation, one-click renewal or auto-renew on a recurring mandate.
- **Deductions:** no portal was found that itemises partial approvals with reasons at the moment they happen.
- **Payout:** all sources cite bank transfer; none advertises instant payout with a visible reference.
- **Garages and surveyors:** no public description of a garage portal with digital estimates and payment status; surveyor app evidence dates from about 2015.
- **Languages and voice:** regional-language support is evidenced only on websites; no voice claim registration was found.
- **Escalation:** the regulator's complaint portal does not escalate automatically to the ombudsman, and no insurer portal was found that guides the customer through it.
- **Reliability:** app reviews for some large health insurers cite login and one-time-code failures and uploads that must be repeated by email.

### 3.3 Back-office platforms: patterns to adopt

- **Authority limits** are implemented the same way in [Guidewire ClaimCenter](https://docs.guidewire.com/cloud/is/202603/cloudapibf/cloudAPI/Framework/users-and-groups/c_authority_limit_profiles_ClaimCenter.html), [ServiceNow](https://www.servicenow.com/docs/r/de-DE/financial-services-operations/insurance-claims/personal-lines-claims-workflows.html), [Appian](https://docs.appian.com/suite/help/26.9/cc-26.6.2.1/cc-permissions.html) and [BriteCore](https://help.britecore.com/hc/en-us/articles/26408656203795-Authority-Limit-in-Claims): a limit type and amount per user or role, checked when a reserve or payment is created, with escalation above it. Section 5.4 follows this pattern.
- **Assignment** in Guidewire supports [three modes](https://docs.guidewire.com/cloud/is/202603/cloudapibf/cloudAPI/ClaimCenter/fnol/claims/c_assigning-claims.html): rule-based, manual, and re-running the rules when facts change. Section 6.5 requires all three.
- **One financial model** for reserves, payments and recoveries, with coverage limits checked before any reserve or payment.
- **Indian health platforms** such as [Medi Assist MAtrix](https://mediassist.in/products/matrix/) add hospital tariff configuration, fraud and waste scoring, and health-exchange connectivity that global motor and property suites lack. A combined general and health insurer needs both families.

### 3.4 Measured results from deployments

| Who | What | Result (as reported) |
| --- | --- | --- |
| Niva Bupa, India | Cashless automation | 90.6% of cashless claims within 30 minutes, up from 73.6% a year earlier (April–September 2026) |
| Digit, India | AI validation of car claims | About 750 private-car claims a day validated, saving 125+ staff hours a week (FY2025-26) |
| [Medi Assist](https://www.indianpharmapost.com/healthcare/medi-assist-unveils-ai-powered-platforms-to-accelerate-cashless-health-insurance-claims-21252), India | Fraud, waste and abuse screening | Over ₹540 crore of fraudulent claims flagged and prevented in FY26 |
| [Aviva](https://www.mckinsey.com/capabilities/tech-and-ai/how-we-help-clients/rewired-in-action/aviva-rewiring-the-insurance-claims-journey-with-ai), UK | AI in claims routing and liability | Liability assessment on complex cases 23 days faster; routing accuracy up 30% |
| [Sedgwick with Snapsheet](https://www.casestudies.com/company/snapsheet/case-study/the-future-of-the-auto-physical-damage-claim-landscape), US | Virtual motor appraisal | Cycle time down 38%, from 10–15 days to 2–3 days |
| [Santalucía with FRISS](https://www.friss.com/customer-stories/santalucia), Spain | Fraud scoring | Detection rate up from 0.9% to 4.6% of claims over three years |
| [Allstate](https://www.theregister.com/2025/02/13/allstate_insurance_ai_rep/), US | AI-drafted customer messages | About 50,000 claim messages drafted a day; a person reviews and sends each |

Consulting estimates of the prize: [Bain](https://www.bain.com/insights/100-billion-dollar-opportunity-for-generative-ai-in-p-and-c-claims-handling/) (2024) puts generative AI's potential at 20–25% lower claim-handling expense and 30–50% lower leakage. [BCG](https://www.bcg.com/publications/2026/always-on-retention-how-ai-is-rewiring-insurance) (2026) says one percentage point of retention is worth about as much growth as 15% more new business. Yet only about 10% of insurers have scaled AI and 42% track no AI metrics ([Capgemini](https://www.capgemini.com/news/press-releases/the-moment-of-ai-truth-for-property-casualty-insurance-trailblazers-see-21-higher-revenue-growth-while-broader-industry-lags/), 2026).

### 3.5 What research says, and the design rule it leads to

| Finding | Design rule in this document |
| --- | --- |
| Document AI is much weaker on line items and handwriting than on header fields. One benchmark saw accuracy fall from 83.8% to 68.1% when [invoice tables](https://hackernoon.com/can-your-llm-handle-an-invoice-i-tested-5heres-the-truth) were included; the best models struggled to exceed 95% on [handwritten forms](https://hackernoon.com/handwriting-vs-ai-real-performance-of-ai-on-handwritten-documents). | Confidence per field, stricter review for bill lines, and a test on the client's own documents before setting thresholds (6.2). |
| Language models judged single policy rules correctly 95.5% of the time but got both decision and amount right in only 47.5–73.2% of cases ([InsClaimBench](https://arxiv.org/abs/2610.09671), 2026). | Rules and calculation engines compute amounts. Language models extract facts and explain; they do not decide (10). |
| Photo-based motor estimating reached only a small share of claims years after launch, even with [wide insurer sign-up](https://www.repairerdrivennews.com/2022/08/10/success-of-cccs-photo-based-estimating-service-to-lead-to-more-ai-products-ceo-tells-investors/). Public [damage datasets](https://arxiv.org/pdf/2211.00945) remain hard for current models. | Conservative fast-lane targets for motor; AI estimate is advisory (6.8). |
| Fraud vendors quote "hit rate" (alerts accepted for investigation, [about 69–80%](https://www.gooddata.com/resources/files/shift-case-study-compressed_1.pdf)), which is not proven fraud. Research names scarce labels, class imbalance and drift as persistent problems. | Define hit rate, proven-fraud rate and false-positive rate separately; capture investigator outcomes as labels (6.7). |
| Retention spend works best when targeted by [expected gain](https://arxiv.org/pdf/1911.12474) and [customer value](https://ar5iv.labs.arxiv.org/html/2307.06651), not by lapse probability alone. | Rank by premium at stake times expected uplift; keep a control group (7.1, 7.8). |
| When every claim step was very easy, 86% of US claimants said they would definitely renew, against 41% when none was ([J.D. Power](https://www.jdpower.com/business/press-releases/2023-us-claims-digital-experience-study), 2023). Among dissatisfied claimants, 30% had switched insurer within two years ([Accenture](https://newsroom.accenture.com/news/2022/poor-claims-experiences-could-put-up-to-170b-of-global-insurance-premiums-at-risk-by-2027-according-to-new-accenture-research), 2022). | Claim experience drives the renewal treatment (8). These are stated-intent surveys from outside India; the portal should measure the real effect. |
| Insurers gave adequate digital status updates only 22% of the time ([J.D. Power](https://www.jdpower.com/business/press-releases/2025-us-claims-digital-experience-study/), 2025). | A proactive message at every status change (6.11). |

### 3.6 Failures to learn from

- **Algorithmic denial lawsuits.** US cases against [UnitedHealth](https://www.beckerspayer.com/payer/judge-allows-lawsuit-over-unitedhealth-medicare-advantage-ai-denials-to-move-forward.html) and [Cigna](https://www.nfp.com/insights/court-allows-lawsuit-over-ai-use-in-benefit-denials-to-proceed/) allege claims were denied by algorithm with little human review. Both are unresolved allegations, but they show the exposure. Rule: automation never issues an adverse decision.
- **Staff experience.** Adjusters [report](https://www.techspot.com/news/113688-claims-adjusters-ai-making-insurance-process-harder-not.html) AI misclassifying claims and writing faulty summaries that customers blame on them. Rule: every AI output shows its sources and is easy to correct.
- **Provider trust.** In 2025 Indian hospital bodies [threatened to suspend cashless service](https://scanx.trade/stock-market-news/stocks/ahpi-warns-of-potential-suspension-of-cashless-services-for-star-health-insurance-policyholders/19226427) for some insurers over tariffs, late payment and deductions after approval. Rule: the hospital portal shows a binding approval record and payment status.
- **Regulatory direction.** India's insurance regulator formed an [AI governance working group](https://www.insurancebusinessmag.com/asia/news/technology/indias-insurance-regulator-steps-in-to-govern-ai-adoption-579846.aspx) covering claims in June 2026. Rule: build model inventory, decision logs and explanations from the start (10).

## 4. The problems this portal solves

India's claims problem is trust, not just speed: half of surveyed claimants report rejection or partial approval they consider unjustified, and 8 in 10 believe delays are deliberate. The renewal problem is unexplained price shock and silent lapse. Each problem below carries its evidence and the portal feature that answers it.

### 4.1 For customers

| Problem | Evidence (India unless noted) | Portal answer |
| --- | --- | --- |
| Rejection or partial approval felt as unjustified | Over 50% of claimants in a [LocalCircles survey](https://www.businesstoday.in/personal-finance/insurance/story/insurance-claims-over-50-health-cover-claims-faced-rejection-or-partial-approval-says-survey-459394-2025-01-02) (Jan 2025); about 4 in 10 in the [March 2026 wave](https://www.outlookmoney.com/personal-finance/premiums-rising-fast-but-health-insurance-claims-still-test-patients-patience-localcircles-survey) | Coverage sheet before costs are incurred (6.4); reason code and clause on every deduction (6.10); committee review before any rejection (6.13) |
| Long waits at hospital discharge | 6 in 10 waited 6–48 hours against a 3-hour norm ([LocalCircles](https://www.businesstoday.in/personal-finance/insurance/story/insurance-claims-over-50-health-cover-claims-faced-rejection-or-partial-approval-says-survey-459394-2025-01-02), Jan 2025) | Live discharge countdown visible to patient, hospital and staff, with escalation before breach (6.9) |
| Suspicion that delay is deliberate | 8 in 10 believe insurers delay to force lower settlements ([LocalCircles](https://newsmeter.in/top-stories/8-in-10-policyholders-believe-insurers-delay-claims-to-force-them-to-accept-lower-amounts-survey-741731), Jan 2025) | Timestamped claim timeline showing every hand-off and who holds the claim now (6.11, 14) |
| Rejections for preventable causes | In one [sample of about 30,000 rejections](https://www.zeebiz.com/personal-finance/news-one-in-four-health-insurance-claims-gets-rejected-due-to-undisclosed-pre-existing-diseases-analysis-policybaazar-265904) (2023): \~25% undisclosed pre-existing disease, \~25% not covered, \~18% waiting period | Waiting-period clocks, coverage checker and disclosure health-check before a claim exists (7.6, 14) |
| Partial payment invisible until the end | 87% of health claims paid by number but only \~71% by amount in FY25 ([IRDAI data via press](https://indiamedtoday.com/record-health-insurance-claims-settled-in-fy25-average-payout-per-claim-declines/)) | Expected out-of-pocket shown at pre-authorisation, itemised settlement sheet, per-deduction dispute (6.9, 6.10) |
| Escalation works only through social media | Thrice-rejected claim reversed in a day after a [public post](https://www.outlookmoney.com/insurance/pune-mans-health-claim-rejected-repeatedly-approved-only-after-social-media-outcry); the regulator's portal does not [auto-escalate](https://rsdebate.nic.in/bitstream/123456789/757783/1/PQ_267_04022025_U235_p352_p353.pdf) | In-portal grievance ladder with deadlines, and ombudsman guidance when unresolved (6.13) |
| Cashless withdrawn in insurer-hospital disputes | Three public stand-offs in Aug–Sep 2025 ([Bajaj Allianz/AHPI](https://www.businesstoday.in/personal-finance/insurance/story/healthcare-providers-body-calls-for-suspension-of-cashless-treatment-for-bajaj-allianz-policyholders-490905-2025-08-25), [Niva Bupa/Max](https://www.business-standard.com/amp/finance/personal-finance/cashless-no-more-niva-bupa-customers-to-pay-at-max-hospitals-claim-later-125090200136_1.html), [Star/AHPI](https://www.businesstoday.in/india/story/unjust-and-arbitrary-ahpi-demands-star-health-restore-cashless-services-at-major-hospitals-494093-2025-09-15)) | Live network status in hospital search; proactive notice to affected customers with the reimbursement path (6.9, 6.14) |
| Renewal price shock | Over 70% report 50–200% cumulative premium rises over three years ([LocalCircles](https://www.outlookmoney.com/personal-finance/premiums-rising-fast-but-health-insurance-claims-still-test-patients-patience-localcircles-survey), 2026); a senior's premium [nearly doubled](https://www.businesstoday.in/union-budget/story/anyone-from-goi-to-protect-us-senior-citizen-questions-90-health-insurance-hike-460475-2025-01-12) | Item-by-item premium-change explanation, alternatives, instalments; automatic senior-citizen 10% cap check (7.5) |
| Silent lapse | About 1 in 10 health policyholders [missed renewal](https://www.business-standard.com/amp/industry/news/rising-health-insurance-costs-force-one-in-10-policyholders-to-skip-renewal-125030300819_1.html) in FY25; about 56% of vehicles [uninsured](https://lawbeat.in/supreme-court-judgments/56-vehicles-uninsured-supreme-court-seeks-govt-irda-plan-to-fix-compliance-1542697) | Multi-channel reminders showing what lapse costs (bonus, waiting-period credit), grace countdown, video reinstatement (7.3, 7.9, 7.13) |
| Policy and claim language is opaque | Hidden terms and unannounced hikes are the top stated switching triggers ([Hansa CuES](https://www.medianews4u.com/health-insurance-adoption-grows-but-customer-experience-nps-drops-to-50-hansa-research/), 2026) | Plain-language coverage view, declared changes at renewal, assistant that explains from the policy wording (6.11, 7.6) |

### 4.2 For the insurer's operations and business

| Problem | Evidence | Portal answer |
| --- | --- | --- |
| Fraud, waste and abuse leakage | ₹8,000–10,000 crore a year in health; \~2% of claims outright fraud, \~8% grey zone ([BCG and Medi Assist](https://www.bcg.com/publications/2025/india-rebuilding-trust-combating-fraud-waste-and-abuse-in-indias-health-insurance-ecosystem), Nov 2025); organised motor fraud under a [Supreme Court-ordered probe](https://www.scconline.com/blog/post/2026/08/27/sc-orders-pan-india-sit-probe-into-fraudulent-motor-accident-claims/) (Aug 2026) | Layered fraud screening, network analytics, provider scores, investigation workflow (6.7); structured intake that makes the clean 90% safe to fast-track |
| Manual intake and re-keying | Paper and email document handling; legacy cores described as [record-keeping systems](https://theprint.in/economy/indian-insurers-must-modernize-core-platforms-to-meet-competition-and-evolving-customer-expectations-bcg/2231106) | Capture once, machine extraction with confidence routing, no re-keying between stages (6.2, 11) |
| Regulatory exposure on timelines and reporting | 1-hour and 3-hour cashless norms; the regulator [holds no data on denial reasons](https://www.insurancebusinessmag.com/asia/news/life-insurance/irdai-cannot-explain-why-health-insurance-claims-go-unpaid-583814.aspx) (July 2026), so new reporting demands are likely | SLA timers with escalation (6.9); coded denial and deduction reasons create the structured data regulators will ask for (6.13, 12) |
| Grievance load | 2.58 lakh complaints on the regulator's portal in FY25, about two-thirds claim-related ([IRDAI annual report via press](https://www.outlookmoney.com/personal-finance/insurance-claims-mis-selling-account-for-most-insurance-complaints-in-fy25-reveals-irdai-annual-report)) | Proactive status updates and one-query document handling remove the two biggest complaint causes (6.3, 6.11) |
| Hospital and garage relations | Documented grievances: stale tariffs, late payment, unilateral deductions ([AHPI](https://indiamedtoday.com/cashless-care-under-pressure-what-hospitals-say-about-the-ahpi-insurer-dispute/), 2025) | Partner portal with binding approval record, deduction reasons and payment dates; rate-card and performance management (6.14) |
| Retention spend is blind | Claim friction and unexplained hikes drive lapse; satisfaction fell (NPS 55→50, [Hansa](https://www.medianews4u.com/health-insurance-adoption-grows-but-customer-experience-nps-drops-to-50-hansa-research/) 2026); no insurer measures claimant vs non-claimant renewal publicly | Claims-to-renewal signals, playbooks and control-group measurement (8) |
| TPA dependence and stale status | About 69% of health claims run through TPAs ([FY25](https://indiamedtoday.com/record-health-insurance-claims-settled-in-fy25-average-payout-per-claim-declines/)) | Real-time TPA integration or in-house adjudication on one platform; one status truth for all parties (11) |

Most India statistics above come from surveys and press coverage of regulator reports rather than audited primary documents; they are directional. Conflicting versions exist for some LocalCircles splits. Verify against the primary PDFs before external use.

## 5. Users, roles and portals

Build one platform with four role-based front doors, not separate systems per user type. Each user sees a different application, but all of them read and write the same claim, policy and customer records, so nobody re-keys data or asks "which system is right?".

### 5.1 The four front doors

| Front door | Who uses it | Channels | Why it is separate |
| --- | --- | --- | --- |
| Customer experience | Policyholders, insured family members, nominees, corporate HR admins for group policies | Mobile app, responsive web, WhatsApp, assisted by call centre or branch | Simple language, few choices, own data only |
| Partner portal | Agents and POSPs, brokers, hospital insurance desks, TPAs, garages, surveyors, external investigators | Web, mobile for field roles | External parties; each sees only the cases assigned to them |
| Operations workbench | Contact-centre agents, claims processors, medical officers, motor assessors, fraud investigators, claims managers, finance, renewal and retention teams, grievance officers, underwriters | Web (desktop first) | Dense work queues, keyboard-driven, authority limits |
| Control console | System admins, product and rules configurators, compliance and audit, model owners, IT security | Web, restricted network | Changes behaviour for everyone; highest privilege, fewest users |

### 5.2 Role catalogue

| Role | Front door | Main jobs | Must not be able to |
| --- | --- | --- | --- |
| Policyholder | Customer | Register and track claims, upload documents, accept settlement, renew and pay, manage mandates, raise grievances | See other customers' data; edit a claim after submission except through a recorded amendment |
| Insured member / family delegate | Customer | Act on the policyholder's behalf within granted consent (for example an adult child for an elderly parent) | Change payout bank account or nominee without the policyholder's own verification |
| Nominee / legal heir | Customer | File and track a death or incapacity claim; upload succession documents | Access the policy before entitlement is verified |
| Corporate HR admin | Customer | Add and remove group members, view group claim counts, renew the group policy | See an employee's diagnosis or medical documents |
| Agent / POSP / broker | Partner | See own book of policies, renewal worklist, help a customer file a claim or renew, record call outcomes | See medical details beyond claim status; change payout details; see other agents' customers |
| Hospital insurance desk / TPA | Partner | Raise cashless pre-authorisation, enhancement and discharge requests; answer queries; view payment advice | See the patient's other policies or claims at other hospitals |
| Garage / workshop | Partner | Submit estimate, photos, supplementary estimate and final invoice; confirm delivery; view payment advice | Approve their own estimate; see customer contact data beyond the job |
| Surveyor / loss assessor | Partner | Accept assignment, inspect in person or by video, file survey report and assessed amount | Assess a claim where a conflict of interest is declared; approve payment |
| External investigator | Partner | Receive case brief, upload field findings and evidence | See claims not assigned to them; export claim files |
| Contact-centre / branch agent | Operations | Register claims for callers, update contact details after verification, assist renewals and payments | Approve claims; see full medical documents; take card details by voice |
| Claims processor / adjuster | Operations | Check documents, raise queries, compute payable amount, recommend approve or reject | Approve above own authority limit; pay a claim they registered; handle a claim for self or relatives |
| Medical officer | Operations | Review diagnosis, treatment and medical necessity; decide health pre-authorisations and exceptions | Release payment |
| Motor assessor (in-house) | Operations | Review AI damage estimate against garage estimate; approve repair or declare total loss | Release payment |
| Fraud investigator (SIU) | Operations | Work fraud alerts, open investigations, assign field checks, record outcome | Settle or reject the claim themselves; a claims manager decides on their finding |
| Claims manager / approver | Operations | Approve within limit, reassign work, authorise rejections, monitor turnaround | Approve claims they processed (four-eyes rule) |
| Claims review committee | Operations | Final decision on rejections and high-value claims | — |
| Finance / payments officer | Operations | Release payment batches, reconcile, handle failed payments and recoveries | Change claim amounts or payee details |
| Renewal operations | Operations | Run campaigns, monitor funnels, fix quote and issuance exceptions | Change pricing rules |
| Retention specialist | Operations | Call high-risk customers, resolve service issues, apply approved offers | Offer discounts outside the configured guardrails |
| Underwriter | Operations | Review renewal referrals (loading, sum-insured change, break-in cases) | Edit claim decisions |
| Grievance officer | Operations | Log, investigate and close complaints within regulatory time limits | Close a complaint about their own decision |
| Product / rules configurator | Control | Maintain rules, thresholds, document checklists, templates, offers | Publish a change without a second approver |
| Model owner / data scientist | Control | Deploy and monitor models, review drift and fairness reports | See identified customer data in analysis environments |
| Compliance / internal audit | Control | Read-only access to everything, including audit trail and decision logs | Change any record |
| System admin / IT security | Control | Manage users, roles, integrations, keys; respond to incidents | See claim content by default; break-glass access is logged and reviewed |

### 5.3 Access rules that apply to every role

- **Role plus attributes.** Access is decided by role and by attributes of the user and the record: line of business, region, assigned-to, authority limit, and sensitivity of the data. A motor processor in one region cannot open a health claim from another.
- **Assigned cases only for partners.** A garage, hospital, surveyor or investigator sees a claim only while it is assigned to them, and loses access a set number of days after closure.
- **Four-eyes on money.** The person who prepares a payment, bank-detail change, rule change or rejection is never the person who approves it.
- **Conflict-of-interest block.** Staff cannot open claims on their own policies, or those of declared relatives or their own agent code. Attempts are logged and alerted.
- **Medical data on a need-to-know basis.** Diagnosis and medical documents are visible to medical officers, the assigned processor and the customer. Other roles see status and amounts only.
- **Field masking.** Bank account, national ID, phone and email are masked by default and revealed per field with a logged reason.
- **Delegation with consent.** A customer can grant a family member or agent time-limited rights to act for them, see what was done, and revoke it at any time.
- **Break-glass.** Emergency elevated access requires a reason, expires automatically and is reviewed by compliance the next working day.

### 5.4 Authority limits

Approval rights depend on claim amount, line of business and decision type. The values below are placeholders to be set by the client's delegation-of-authority policy.

| Decision | Automated (STP) | Processor | Senior processor | Claims manager | Review committee |
| --- | --- | --- | --- | --- | --- |
| Approve payment | Up to the STP cap, low-risk only | Up to limit L1 | Up to L2 | Up to L3 | Above L3 |
| Reject or reduce a claim | Never | Recommend only | Recommend only | Recommend only | Decides |
| Override a fraud alert | Never | No | No | Yes, with reason | Yes |
| Reopen a closed claim | Never | No | Recommend | Yes | Yes |
| Change payee bank details | Never | Prepare | Prepare | Approve (not own case) | — |
| Ex-gratia or goodwill payment | Never | No | No | Recommend | Decides |

Automation may approve but never rejects. Every adverse decision has a named human decision-maker.

## 6. Claims module

A claim moves through eight stages: intimation, document collection, validation, assessment, fraud and risk checks, approval, settlement and communication. The module automates each stage, keeps a human on every adverse or uncertain decision, and shows the customer the same status the staff see.

```mermaid
flowchart LR
  A[Intimation<br/>FNOL] --> B[Document intake<br/>OCR / IDP]
  B --> C[Validation<br/>documents + coverage]
  C --> D[Fraud & risk<br/>scoring]
  D --> T{AI triage}
  T --> L1[Fast lane<br/>STP candidates]
  T --> L2[Standard lane<br/>processor]
  T --> L3[Complex lane<br/>senior / surveyor / MO]
  T --> L4[Suspicious lane<br/>fraud team]
  L1 --> OK[Approved: paid with<br/>maker-checker]
  L2 --> OK
  L3 --> OK
  L4 --> OK
  L2 --> NO[Never rejected by automation:<br/>adverse outcomes need people + committee]
  L3 --> NO
  L4 --> NO
  classDef accent fill:#0E7C66,color:#fff,stroke:#0E7C66;
  class NO accent;
```

*Automation approves the routine; people decide every adverse outcome.*

Every claim ends in one of two outcomes: paid under maker-checker controls, or an adverse decision that only a committee of people may issue.

### 6.1 Digital First Notice of Loss (CLM-01)

A customer can register a claim in under three minutes from any channel and leaves with a claim number, a document checklist and an expected timeline.

**How it works**

1. The claim starts in the app, on the web, on WhatsApp, through the call centre or branch, through an agent, or from a hospital or garage acting for the customer.
2. A logged-in customer picks the policy. Others identify by policy number, registered mobile or vehicle number plus a one-time code.
3. The customer chooses what happened. Questions adapt to the line: motor accident, theft or third-party; planned or emergency hospitalisation; reimbursement after discharge.
4. The form captures date, time, place (map pin or GPS), a typed or spoken description, people involved, first photos, and the chosen network hospital or garage.
5. The system checks at once that the policy was active on the loss date, looks for a duplicate claim, and builds the document checklist for this claim type.
6. It issues the claim number, sets an opening reserve, and sends an acknowledgement with next steps and a named contact.

**Requirements**

- Register with the minimum: policy, date of loss and type of loss. Everything else can follow.
- Save and resume a draft on any device; remind after 24 and 72 hours.
- Emergency mode: one tap shares location and shows the nearest network hospital or garage, towing and helpline numbers.
- Low-bandwidth operation: photos are compressed and queued if the connection drops.
- Duplicate detection on same policy, same loss type and loss date within one day; the user is warned and the claims are linked.
- Late intimation is accepted with a captured reason; it is flagged for the processor, not blocked.
- Assisted filing by an agent, call-centre or branch user requires the customer's one-time-code consent and records who filed.
- Third-party notification: a person hit by the insured's vehicle can report the event without a login.
- Catastrophe mode: claims are tagged to a declared event (flood, cyclone), with a shortened form and relaxed document rules.
- The customer can amend a claim until processing starts. Later amendments are saved as new versions with a reason.

### 6.2 Automated document intake (CLM-02)

Documents are captured once, read by machine, and checked by a person only where the machine is unsure.

**Document checklist (examples; configured per product)**

| Claim type | Typical documents |
| --- | --- |
| Motor own damage | Registration certificate, driving licence, damage photos or video, repair estimate, final invoice, payment receipt |
| Motor theft | Police first information report, non-traceable report, keys, registration transfer papers |
| Health cashless | Pre-authorisation form, doctor's notes, investigation reports, ID proof, final bill with break-up, discharge summary (all sent by the hospital) |
| Health reimbursement | Discharge summary, itemised final bill, payment receipts, prescriptions, pharmacy bills, investigation reports, bank proof |
| Death or nominee claim | Death certificate, nominee ID, succession or legal-heir proof where no nominee exists |

**How it works**

1. Capture: camera, gallery, file upload, WhatsApp, a claim-specific email address, pull from a government document wallet, or direct upload by the hospital or garage.
2. Quality check on the device: blur, glare, cut-off edges and missing pages are caught before upload.
3. Classification: the system names the document type and matches it to the checklist.
4. Extraction: fields such as patient name, dates, diagnosis, line items, amounts, invoice number and vehicle number are read with a confidence score per field.
5. Routing by confidence: high-confidence fields are accepted; medium ones are highlighted for the processor to confirm; low ones trigger a re-upload request or manual keying.
6. Authenticity checks run in parallel (section 6.7).

**Requirements**

- Thresholds are set per field, not per document. An amount needs higher confidence than an address.
- The processor sees the image and the extracted fields side by side; clicking a field highlights its source on the page.
- Corrections made by processors are stored and used to retrain extraction.
- Handwritten, stamped and regional-language documents are supported, with a manual-keying fallback.
- Every file is virus-scanned, stored encrypted, versioned and never overwritten.
- The customer is never asked for a document the insurer already holds (policy copy, identity on file, previous claim papers).
- Tax-registered invoices are verified against the tax e-invoice reference where one is printed.

### 6.3 Document validation and query management (CLM-03)

The system decides what is missing or inconsistent and asks for all of it once.

**Validation rules**

- Completeness: every mandatory checklist item is present and readable.
- Identity: names and dates of birth match across policy, ID and documents, with tolerance for spelling variants.
- Dates: loss or admission falls inside the policy period; discharge is after admission; invoices are dated after the loss.
- Arithmetic: line items add up to the bill total; taxes are computed correctly; no item appears twice.
- Cross-document: vehicle number on photos, registration and invoice agree; hospital and doctor registration numbers are valid.

**Query handling**

1. All gaps are combined into one query with a plain reason and a sample image for each item.
2. The customer or partner replies in the same thread; each reply is validated immediately.
3. Reminders go on days 1, 3 and 7. The claim clock is shown as paused, with the reason, to both customer and staff.
4. A second query on the same claim needs supervisor approval and is counted as a quality defect.
5. If nothing arrives by the configured deadline, the claim is closed as "awaiting documents" with notice, and reopens automatically when documents arrive.

A claim is never rejected only because a document is missing if the insurer can obtain it from the hospital, garage or a registry.

### 6.4 Policy and coverage validation (CLM-04)

Every claim gets a coverage sheet: a rule-by-rule result with the policy clause behind it.

**Checks**

- Policy active and premium received on the date of loss, including grace-period status.
- The person, vehicle or item is the one insured.
- The event is a covered peril and not excluded.
- Health: initial, disease-specific and pre-existing-condition waiting periods; room-rent and other sub-limits; co-payment; remaining sum insured and bonus; moratorium status.
- Motor: valid licence for the vehicle class, permitted use, add-ons such as zero depreciation or consumables, compulsory and voluntary deductibles.
- Other policies covering the same loss, for contribution.

**Requirements**

- Each rule returns pass, fail or refer, with the clause reference and the data used.
- Rules are versioned with the policy wording in force when the policy was issued.
- "Refer" results go to a processor; the system never converts a refer into a rejection.
- The customer sees a plain-language version: what is covered, what is not and why, and the expected out-of-pocket amount, before costs are incurred where possible.

### 6.5 AI-based claim triage (CLM-05)

Each claim is placed in one of four lanes within seconds of the coverage check, and moves lanes when facts change.

| Lane | Typical claim | Handling | Target handling time |
| --- | --- | --- | --- |
| Fast | Low value, complete documents, all coverage rules pass, low fraud score | Straight-through (6.6) | Minutes |
| Standard | Medium value or one or two items needing confirmation | One processor, guided checklist | Same or next working day |
| Complex | High value, injury, total loss, theft, multiple policies, legal notice | Senior processor plus specialist (medical officer, surveyor, legal) | Days, with milestones |
| Suspicious | High fraud score or hard red flag | Investigation before any payment decision | Per investigation plan |

**Requirements**

- Inputs: amount, line and cause, coverage result, document confidence, fraud score, claim and policy history, third-party or injury involvement, catastrophe tag.
- The triage result lists its top reasons in plain words.
- Assignment considers skill, authority limit, language, region and current workload.
- A manager can move a claim between lanes with a recorded reason. Overrides are reviewed monthly to tune the model.
- Re-triage runs when new documents, a supplementary estimate or a fraud alert arrives.

### 6.6 Straight-through claims (CLM-06)

Low-value, low-risk claims are approved and paid without a human touch, inside limits the insurer controls.

**Eligibility: all conditions must hold**

- Amount at or below the cap for that product and claim type.
- Every coverage rule passed; none referred.
- All mandatory documents present with high extraction confidence and no authenticity flag.
- Fraud score in the low band; customer, provider and bank account not on a watchlist.
- Payee bank account verified and unchanged for the cooling-off period.
- No open grievance, legal notice or investigation on the policy.

**Controls**

- A random sample is audited by a person. Sampling starts high and falls as accuracy is proven.
- Daily value caps apply overall and per hospital or garage.
- A kill switch lets a claims manager suspend automation for a product, a provider, a region or everything.
- New rules run in shadow mode first: the system records what it would have decided while people still decide.
- A claim that fails any condition moves to the standard lane. It is never auto-rejected.

Recommended first candidates: windscreen and minor motor damage at network garages, day-care and standard health procedures at agreed tariffs, and fixed-benefit covers.

### 6.7 Fraud detection (CLM-07)

Five layers score every claim. Alerts go to investigators with reasons, and outcomes feed back into the models.

| Layer | What it catches | Examples |
| --- | --- | --- |
| Business rules | Known red flags | Claim days after inception or just before expiry; loss reported long after the event; bill just under an approval limit |
| Anomaly and predictive models | Unusual patterns against peers | Hospital stay far longer than normal for the diagnosis; garage with repair costs well above similar jobs |
| Network analysis | Organised rings | The same phone, bank account, address, device, doctor or witness across unrelated claims |
| Document and image forensics | Forged or reused evidence | Edited totals, mismatched fonts, the same photo in two claims, synthetic images, altered metadata |
| External checks | Facts the claimant cannot control | Industry claim registries, vehicle and licence registries, provider blacklists |

**Investigation workflow**

1. An alert shows the score and its top reasons; it does not show a verdict.
2. The investigator accepts, dismisses with reason, or opens a case.
3. A case holds tasks, field visits, evidence, interviews and costs, with its own deadline.
4. Outcome is recorded as genuine, suspected or proven. The claims manager or committee then decides the claim.
5. Proven cases lead to recovery, provider de-listing, registry reporting and legal action as policy dictates.
6. Every outcome is a training label. False-positive rate is tracked and reported.

**Requirements**

- Customer messages stay neutral during investigation: "additional verification in progress", with an expected date.
- Investigation holds are time-boxed; extensions need manager approval and a recorded reason.
- Providers have risk scores too; a high-risk provider can be excluded from the fast lane.
- Fraud rules and thresholds are visible only to fraud and compliance roles.

### 6.8 Motor damage assessment (CLM-08)

The customer or garage captures the damage with a guided camera; AI produces a part-level estimate; people review only the disagreements.

**How it works**

1. After intimation the customer chooses a network garage (cashless) or their own garage (reimbursement).
2. Guided capture walks the user around the vehicle: four corners, each damaged panel, odometer, chassis number and registration plate. Capture is live only, stamped with time and location; gallery uploads are marked as lower trust.
3. The model identifies the vehicle, each damaged part, the damage type and severity, and proposes repair or replace.
4. A cost estimate is built from parts prices, paint and labour rates for that make, model and city.
5. The garage submits its own estimate. The system compares line by line.
6. Variance within tolerance: repair is authorised automatically. Outside tolerance: an in-house assessor reviews on a desk or by live video with the garage.
7. Claims above the statutory or internal threshold, or with structural damage, go to a licensed surveyor through the partner portal.
8. The garage can raise a supplementary estimate when hidden damage is found; it follows the same comparison.
9. On completion the garage uploads the final invoice and post-repair photos; the customer confirms delivery.
10. The insurer pays the garage (cashless) or the customer (reimbursement). The customer pays only deductibles and non-covered items, shown in advance.

**Other motor paths**

- **Total loss:** when repair cost crosses the configured share of insured value, the system proposes total-loss settlement, salvage disposal and registration cancellation steps.
- **Theft:** police report, waiting period for the non-traceable report, key and document surrender, then settlement.
- **Third-party liability:** legal notice intake, case and hearing tracking, advocate assignment, reserve and award payment. Recommended for a later phase.
- **On-the-spot settlement:** for minor damage the customer can accept a cash settlement offer from photos alone and repair anywhere.

**Requirements**

- Photos are compared with pre-inspection or previous-claim images to exclude old damage.
- Before filing, the customer sees the effect on their no-claim bonus and can decide not to claim for a small loss.
- Financier interest on the policy is detected; total-loss payment follows the financier's entitlement.
- Towing and roadside assistance can be requested from the same flow.
- The AI estimate is advisory. The assessor's or surveyor's figure is the decision of record, and differences are logged for model improvement.

### 6.9 Health claim adjudication (CLM-09)

Health claims run on two tracks: cashless, where the hospital deals with the insurer while the patient is admitted, and reimbursement, where the customer claims afterwards.

**Cashless track**

1. The hospital desk raises a pre-authorisation in the partner portal or through the national health claims exchange, with diagnosis, planned treatment and estimated cost.
2. Eligibility and coverage rules run automatically (6.4).
3. Medical rules check that diagnosis and procedure match, the cost fits the agreed package or tariff, and length of stay is within norms.
4. Standard procedures within tariff are approved automatically. Others go to a medical officer with the reasons highlighted.
5. The hospital and the customer see the approved amount and any expected out-of-pocket items.
6. If treatment changes, the hospital requests an enhancement; the same checks apply.
7. At discharge the hospital uploads the final bill and discharge summary. Each bill line is classed as payable, non-payable or proportionately reduced, with the clause.
8. Final authorisation is issued; the patient pays only non-payable items and co-payment; the hospital is paid after claim documents are verified.

Regulatory time limits for pre-authorisation and discharge approval run as visible countdown timers for staff, with escalation before breach (section 12).

**Reimbursement track**

1. The customer files with documents (6.1 to 6.3).
2. Bill lines are extracted and adjudicated against policy terms and reasonable-cost benchmarks for that city and hospital category.
3. The processor confirms flagged lines; the medical officer reviews medical-necessity questions.
4. The customer receives an itemised settlement sheet and payment.

**Requirements**

- Diagnoses and procedures are coded to standard medical code sets for consistent rules and analytics.
- Pre- and post-hospitalisation expenses are filed as linked claims without re-entering details.
- Planned admissions can be pre-approved days ahead.
- The customer app shows a live cashless tracker during admission: requested, approved, enhancement pending, discharge approved.
- Network hospital search shows cashless availability, room categories and typical package costs.
- Suspected non-disclosure is handled as a medical-officer referral followed by committee review, never as an automated rejection.
- Where the customer holds a top-up or second policy, the system splits the claim and tells the customer what each policy pays.
- With consent, records can be pulled from the customer's national health account instead of being uploaded.

### 6.10 Automated settlement (CLM-10)

An approved claim becomes a verified, authorised, traceable payment with no manual re-keying.

**How it works**

1. The system builds a settlement sheet: amount claimed, each deduction with its reason and clause, and the net payable.
2. It determines the payee: customer, hospital, garage, financier or verified nominee.
3. The bank account is verified by a small test credit and a name match against the payee.
4. A second authorised person approves the payment within their limit. Straight-through claims use the system as first approver and sampling as the check.
5. A payment instruction goes to the bank or payout provider with a unique reference, so a retry can never pay twice.
6. The bank's confirmation and transaction reference are stored; the claim moves to "paid".
7. The customer receives the settlement letter and sheet. Accounting entries, reserve release and reinsurance flags are posted.

**Payment controls**

- Payments go only to a verified account in the payee's own name. Exceptions need manager approval and documents.
- A change of bank account, mobile number or email starts a cooling-off period during which payouts need extra verification.
- Limits apply per transaction, per payee per day and per approver per day.
- Failed or returned payments enter a queue with the bank's reason; the customer is asked to correct details through a verified session.
- If payment is later than the regulatory limit, interest owed to the customer is calculated and paid automatically.
- Daily reconciliation matches approved claims, payment instructions and bank statements. Unmatched items block the next batch for that account.
- Overpayments, subrogation recoveries and salvage proceeds are tracked as receivables against the claim.

### 6.11 Claim-status assistant (CLM-11)

Customers get an accurate answer to "where is my claim?" at any hour, and staff get a claim summary in seconds.

**Customer assistant**

- Available in the app, on the web and on WhatsApp, by text and voice, in the supported languages.
- Identity is verified before any personal information is shown.
- Answers come only from the claims system and approved policy wording, and show the date of the status they quote.
- It can show status and pending items, accept document uploads, explain a deduction from the settlement sheet, find a network hospital or garage, and send a renewal payment link.
- It does not decide or predict claim outcomes. Coverage questions about a specific claim are answered from the coverage sheet or passed to a person.
- Hand-off to a human carries the full conversation and claim context. The customer does not repeat themselves.
- Every status change also triggers a proactive message, so most customers never need to ask.

**Staff copilot**

- Summarises the claim file and timeline, with links to the source documents for every statement.
- Answers questions over the claim's documents and the policy wording.
- Drafts query letters, settlement explanations and call notes for a person to edit and send.
- Nothing drafted by the copilot reaches a customer without human approval.

### 6.12 Claims analytics (CLM-12)

Dashboards are role-specific and built on one set of metric definitions.

| Area | Measures |
| --- | --- |
| Speed | Time from intimation to registration, to first decision, to payment; share within regulatory limits; ageing of open claims by stage |
| Automation | Straight-through rate, extraction accuracy, share of claims with one query or none, override rate |
| Quality | Reopen rate, audit error rate, settlement accuracy, complaints per 1,000 claims |
| Cost | Average claim cost by cause, provider and region; leakage found in audit; recoveries |
| Fraud | Alert rate, hit rate, false-positive rate, savings, investigation time |
| Outcome | Settlement, partial-settlement and rejection rates with reasons; customer satisfaction after claim |
| People and partners | Workload and productivity by handler; hospital, garage and surveyor turnaround and cost variance |

Managers get a live bottleneck view showing where claims are waiting and for whom. Customer satisfaction is captured at claim closure and feeds the retention model (section 8).

### 6.13 Rejection, partial settlement, appeal and reopening

Adverse outcomes follow a stricter path than approvals.

- **Rejection:** a processor recommends, with the clause and evidence. A manager reviews. The claims review committee decides. The letter states the exact reason, the clause, and how to appeal.
- **Partial settlement:** every deduction carries a reason code and clause on the settlement sheet. The customer can accept or dispute each deduction online.
- **Appeal:** the customer can submit new information once the decision is issued. A reviewer who was not involved in the original decision handles it.
- **Grievance:** complaints are logged from any channel, acknowledged, tracked against regulatory time limits, and escalated to the grievance officer. The customer is told about the regulator's complaint portal and the ombudsman if unresolved.
- **Reopening:** a closed claim reopens when documents arrive, on appeal, on an ombudsman or court order, or for supplementary bills. History is kept.
- **Withdrawal:** the customer can withdraw a claim; the effect on no-claim bonus is shown first.

### 6.14 Network and partner management

Hospitals, garages and surveyors are managed as records with contracts, rates and scores.

- Onboarding and empanelment with documents, bank verification and agreement acceptance.
- Rate cards: package rates for procedures, labour and paint rates, parts discounts, with effective dates.
- Performance scorecards: turnaround, cost variance against peers, customer ratings, query rate and fraud flags.
- Suspension and de-listing workflow with customer notification for affected open claims.
- Partner payment statements and a dispute channel for short payments.

## 7. Renewal module

Renewal runs from 90 days before expiry to 90 days after it. The module decides who needs what attention, makes paying take one step, and catches customers who slip into grace or lapse.

### 7.1 Renewal propensity scoring (REN-01)

Every policy due for renewal gets a probability of renewing and the main reasons behind it.

- **Inputs:** tenure and number of past renewals, product and premium, premium change at this renewal, payment history and method, claims count and claim experience, service contacts and complaints, response to past reminders, app and web activity, agent relationship, and number of other policies held.
- **Output:** a score, a band (likely, uncertain, at risk, very high risk) and the top three reasons in plain words.
- **Refresh:** first scored 90 days before expiry, weekly until day 30, then daily and whenever an event occurs (claim decision, complaint, payment failure).
- **Measurement:** a randomly held-out control group receives the standard journey, so uplift from the model is measured, not assumed.
- **Fallback:** new products with no history use a rule-based score until enough data exists.
- **Fairness:** protected personal attributes are not used as inputs; outcomes are checked for unfair differences between groups.

### 7.2 Automated renewal segmentation (REN-02)

Customers are grouped by value and lapse risk, and each group has a default treatment.

|  | Low lapse risk | High lapse risk |
| --- | --- | --- |
| **High value** | Digital journey, auto-renew invitation, relationship touch from agent | Retention specialist call, service issues fixed first, approved offer if needed |
| **Low value** | Fully digital one-click renewal | Digital sequence with tailored message and low-cost offer; agent only if engaged |

Overlay segments change the treatment: first renewal, senior citizens, customers with a claim this year, customers with an open complaint, lapsed customers, and group policies. Value is measured as premium, expected lifetime value and number of policies held.

### 7.3 Personalised renewal communication (REN-03)

Reminders are scheduled, personal, consented and stop the moment the customer pays.

- **Cadence (configurable):** 60, 30, 15, 7, 3 and 1 day before expiry, on the expiry day, and during grace.
- **Channels:** WhatsApp, SMS, email, app notification, automated voice call, agent call. The customer's preferred channel is tried first; the next one is used if there is no response.
- **Content:** vehicle or insured members, renewal premium, no-claim bonus earned, what the policy paid this year, and what is lost on lapse (bonus, waiting-period credit, legal cover to drive).
- **Secure link:** each message carries a link to the pre-filled journey that expires and requires a one-time code before showing personal data.
- **Consent and limits:** channel consent is recorded; do-not-disturb registrations, quiet hours and a weekly message cap are enforced.
- **Language:** messages use the customer's chosen language.
- **Template governance:** templates are approved by compliance, versioned and registered with the telecom operator where required.
- **Anti-phishing:** messages never ask for card numbers or codes; the customer can verify any link from inside the app.

### 7.4 Next-best-action (REN-04)

For each customer the engine picks the action most likely to secure the renewal at the lowest cost.

| Action | When it is chosen |
| --- | --- |
| Standard reminder only | Likely renewers; no intervention needed |
| Change channel or timing | Reminders unopened; customer usually responds at another time or channel |
| Auto-renew invitation | Reliable payers without a mandate |
| Instalment or payment plan | Price-sensitive customers, large premium increase |
| Cover adjustment | Premium increase is the barrier; offer a higher deductible or different add-ons |
| Loyalty benefit | High-value customers at risk, within the filed discount limits and budget |
| Agent call | Customer has an active agent relationship and medium risk |
| Retention specialist call | High value and high risk, or a poor claim experience |
| Service recovery first | Open claim, open complaint or recent rejection; fix that before asking for payment |

**Requirements**

- Decision order: eligibility rules, then model ranking, then guardrails (discount caps, budget, regulatory limits, contact limits).
- Agents see the recommended action and the reason for it.
- Each action's outcome is recorded; new actions are tested on a small share of customers before wider use.

### 7.5 Dynamic renewal quotation (REN-05)

The renewal premium is calculated on current data and comes with an explanation of what changed.

- **Inputs:** no-claim bonus, claims in the period, age-band movement, vehicle value depreciation, add-ons, loadings, tariff revisions and tax.
- **Explanation:** a "why your premium changed" view compares last year's and this year's premium item by item.
- **Choices:** the customer can adjust insured value within the allowed range, deductibles, add-ons, tenure and payment frequency, and see the price update immediately.
- **Validity:** each quote has a version number and an expiry date; the price shown in a reminder is honoured until then.
- **Referral:** cases outside automatic rules (large sum-insured increase, adverse claims, break in cover) go to an underwriter with a time limit.

### 7.6 Pre-filled renewal journey (REN-06)

The customer confirms details instead of typing them.

- All known data is shown for confirmation: insured persons, vehicle, address, nominee, cover and add-ons.
- The journey asks only about changes: a new family member, a change of address, vehicle modifications, a new financier.
- Health declarations are requested again only where the product or a cover increase requires them.
- Identity verification is refreshed only if it has expired.
- Progress is saved at each step and resumes on any channel; an agent can prepare the journey and send it for the customer's approval.

### 7.7 One-click renewal and payment (REN-07)

A returning customer with no changes pays in one step; a customer with a mandate pays in none.

- **Payment methods:** UPI, cards, net banking, wallets, instalments, and recurring mandates on UPI, bank account or card. All card handling is done by the payment provider.
- **Auto-renew:** opt-in mandate with a clear maximum amount; advance notice of the amount and date before each debit; pause or cancel at any time in the app.
- **Mandate exceptions:** if the new premium exceeds the mandate limit, the customer is asked to approve; the debit is not attempted silently.
- **Failure recovery:** a failed payment triggers an immediate retry option with another method, then scheduled reminders.
- **Duplicate payments:** a second payment for the same policy is detected and refunded automatically.
- **Reconciliation:** every payment is matched to a policy. If payment succeeds but issuance fails, the system retries, alerts operations, and treats cover as continuous from the payment time.

### 7.8 Agent prioritisation (REN-08)

Agents open a ranked list each morning showing whom to call, why and what to say.

- Ranking uses premium at stake multiplied by the expected gain from a call, not just expiry date.
- Each row shows expiry date, premium, risk reason, recommended action, best contact time and last contact outcome.
- One tap starts a call or WhatsApp message through a masked number and logs it.
- Outcome codes are mandatory: paid, promised, call back, price objection, service issue, moved to competitor, not reachable.
- A lead untouched for a set number of days is reassigned; a manager sees coverage of the list by agent.
- An agent can send a payment link but cannot pay or accept terms for the customer.

### 7.9 Automated follow-up (REN-09)

Follow-ups react to what the customer did, not only to the calendar.

| Trigger | Response |
| --- | --- |
| Reminder not opened | Switch channel; try a different time of day |
| Quote viewed, not paid | Follow-up in 24 hours answering the likely objection (price, cover) |
| Journey abandoned mid-way | Message with a link that resumes at the same step |
| Payment failed | Immediate retry link; alternative method; agent task if premium is high |
| Claim open or complaint raised | Pause sales messages; route to service recovery (section 8) |
| Customer asks to be called later | Task created for the requested time |
| Policy enters grace period | Daily countdown with what is at risk |
| Policy lapsed | Reinstatement or new-policy journey (7.13); win-back sequence for up to 90 days |

### 7.10 Cross-sell and upsell (REN-10)

Recommendations are based on need shown by the customer's own data, and are limited in frequency.

- A health claim that exceeded the sum insured leads to a suggestion of higher cover or a top-up.
- A motor claim with depreciation deducted leads to a zero-depreciation add-on suggestion.
- A new family member, new vehicle or change of city prompts a cover review.
- Each recommendation shows the reason, the price impact and what it would have paid in the customer's last claim.
- No promotional offers go to a customer with an open claim dispute or complaint.
- Customers can opt out of offers and still receive service reminders.
- Additions that need underwriting are flagged before payment, not after.

### 7.11 Policy issuance (REN-11)

The renewed policy is issued within seconds of payment and delivered everywhere the customer expects it.

- Issuance is triggered by confirmed payment plus passed validations; the core system returns the policy number.
- Documents produced: policy schedule, tax certificate, health e-card, and receipt.
- Delivery: app, email, WhatsApp, and the customer's electronic insurance account or government document wallet.
- Motor policy details are sent to the vehicle registry feed.
- Simple corrections (spelling, address) are self-service for a limited period after issuance.
- Changes requested at renewal (add member, change cover) are issued as part of the renewal, not as a separate request afterwards.

### 7.12 Renewal analytics (REN-12)

- **Funnel:** due, reached, opened, quote viewed, payment attempted, paid, issued; with drop-off at each step.
- **Cuts:** product, region, channel, agent, segment, premium-change band and claim history.
- **Retention:** renewal rate by count and premium, by cohort and tenure; auto-renew share; lapse reasons from agent outcome codes and exit surveys.
- **Effectiveness:** campaign and offer tests against control; model accuracy and uplift; premium saved by retention actions against their cost.
- **Agents:** list coverage, contact rate, conversion and time to first contact.

### 7.13 Grace, lapse, reinstatement and portability

- **Grace period:** the system applies the grace rules for each product and tells the customer exactly what cover applies during grace.
- **Lapsed motor policy:** the customer completes a guided self-inspection video (the same capture tool as 6.8); clear cases are approved automatically and cover restarts on payment.
- **Lapsed health policy:** the customer sees what continuity benefits are at stake and the last date to keep them.
- **Porting out:** a portability request is treated as a retention trigger and a regulated service request with its own time limit.
- **Porting in:** previous-insurer details and claim history are captured so waiting-period credit carries over.
- **Cancellation and refund:** self-service request, refund calculated by rule, paid to the original payment source.
- **Group renewals:** the HR admin uploads the member list, sees the quote based on group claim experience, and pays by invoice.

## 8. Claims-to-Renewal intelligence (C2R-01)

The portal treats every claim and service contact as a renewal signal. A customer's claim experience sets their renewal treatment before the first reminder is sent, and renewal outcomes show the claims team which failures cost customers.

### 8.1 Signal catalogue

| Signal | Source | Effect on lapse risk |
| --- | --- | --- |
| Claim still open as renewal approaches, and its age | Claims | Strong increase |
| Claim rejected, or settled well below the amount claimed | Claims | Strong increase |
| More than one document query on a claim | Claims | Increase |
| Settlement later than the time promised | Claims | Increase |
| Low satisfaction score after claim closure | Survey | Strong increase |
| Complaint open, or raised in the last 12 months | Grievance | Strong increase |
| Three or more service contacts in 30 days | Contact centre, assistant | Increase |
| Assistant conversation ended without resolution or with a hand-off | Assistant | Increase |
| Premium increase following a claim (lost bonus, loading) | Quotation | Increase |
| Past payment failures or late renewals | Payments | Increase |
| Claim paid quickly with no queries; high satisfaction | Claims, survey | Decrease |
| No claim in the term | Claims | Neutral; value has not been felt, so the message shows bonus earned and unused benefits |

Only service signals are used: status, timing, amounts and satisfaction. Diagnosis and other medical content are never inputs to retention or marketing.

### 8.2 Playbooks

| Situation | Class | What the system does |
| --- | --- | --- |
| Unresolved claim, repeated contacts, expiry within 45 days | Red | Suppresses generic reminders. Assigns a named retention specialist the same day. The specialist gives the customer a clear claim timeline before any renewal request. |
| Claim rejected or heavily reduced, expiry within 90 days | Red | Specialist call to explain the decision and the appeal route; cover review showing what would have paid; renewal offered after that conversation. |
| Claim paid but slow or with several queries | Amber | Acknowledgement message owning the delay; priority handling flag on any new request; simplified renewal. |
| Premium rising after a claim | Amber | "Why your premium changed" explanation with options: deductible, bonus-protection add-on, instalments. |
| Open complaint | Amber | Sales messages paused until the complaint is closed; renewal reminder limited to the statutory notice. |
| Fast, clean claim experience | Green | Reminder leads with "we paid your claim in N days"; one-click renewal; auto-renew invitation; referral or review request. |
| No claims, pays on time | Green | Fully digital journey; highlights bonus earned and unused benefits such as health check-ups. |

### 8.3 How it works

1. Claim, payment, complaint and contact events are published to a shared event stream as they happen.
2. Each customer has a single timeline combining policies, claims, contacts, payments and communications.
3. The retention risk score (7.1) is recalculated on every relevant event, not just on a schedule.
4. When a customer enters a red or amber class, the matching playbook creates tasks, changes the communication plan and sets an owner with a deadline.
5. The outcome (renewed, lapsed, reason) is written back against the signal class.
6. Monthly, the claims team receives the list of claim-handling failures most associated with lapses.

### 8.4 Requirements

- **Retention workspace:** one screen showing claim status and timeline, coverage sheet, deductions, complaints, renewal quote and the offers the specialist is allowed to make.
- **One owner:** a red-class customer has a single named owner until the issue is closed; they are not passed between claims, service and sales.
- **Expedite, not decide:** a specialist can flag a claim for priority handling. They cannot change or influence the claim decision.
- **Independence of claim decisions:** claim outcomes never depend on customer value, renewal date or renewal likelihood. Triage and fraud models do not receive those fields.
- **Pricing integrity:** claim history affects the renewal price only through the filed rating rules, not through the retention model.
- **Renewal makes future claims easier:** the renewal journey confirms bank account, nominee, contact details and identity, so the next claim is eligible for the fast lane.
- **Measurement:** renewal rate is tracked for treated customers against a control group in each class, along with time to first service-recovery contact.

## 9. Core records and how create, read, update and delete work

Nothing in the system is silently overwritten or hard-deleted. Records change through defined status transitions, every change is attributed to a person or a named automated step, and personal data is erased on a retention schedule.

### 9.1 Rules for all records

- **Create:** every record stores who created it, through which channel and when. Each has an internal ID and a human-readable number.
- **Read:** access follows role and attributes (section 5.3). Reads of medical, identity and bank data are logged.
- **Update:** changed fields keep their previous value, the editor, the time and a reason. Two people editing the same record are warned instead of one overwriting the other.
- **Money fields:** reserves, approved amounts and payments change only by posting a new transaction, never by editing a number.
- **Status:** a record moves only along allowed transitions, and each transition checks the user's authority.
- **Delete:** business records are voided with a reason, not removed. Only the owner's unsent drafts can be deleted outright.
- **Retention and erasure:** each record type has a retention period set by regulation. After it ends, personal data is erased or anonymised unless a legal hold applies.
- **Automation is a user:** every automated decision is logged with the rule or model version, the inputs and the result.

### 9.2 Records and who can do what

| Record | Created by | Read by | Updated by | Removal rule |
| --- | --- | --- | --- | --- |
| Customer / party | Synchronised from the core system | Customer (own), assigned staff, own agent | Customer for contact details with verification; operations with proof | Anonymised after retention period |
| Policy | Core policy system (master) | Customer, agent, staff | Read-only here; changes go to the core system as endorsement requests | Follows core system |
| Claim | Customer, assisted channel, hospital or garage | Customer, assigned handlers and partners, audit | Handlers by stage; customer by amendment until processing starts | Withdrawn or closed; never deleted |
| Claim document | Customer, partner, staff, integrations | Customer, assigned handlers; medical documents restricted | New version only; extracted fields corrected by processor | Superseded, not deleted; erased on schedule |
| Query | Processor or system | Customer, partner, handlers | Reply by customer or partner; closed by processor or validation | Closed |
| Coverage sheet | System | Handlers; customer sees plain-language view | Re-run creates a new version; processor resolves "refer" items | Versioned |
| Assessment / estimate | AI, garage, assessor, surveyor, medical officer | Handlers, relevant partner | Author until submitted; later changes are supplementary versions | Versioned |
| Reserve | System at registration | Handlers, finance, actuarial | Processor or manager within limit, by transaction | Released at closure |
| Fraud alert / investigation | System or any staff member | Fraud team, claims manager, compliance | Investigator; outcome fixed once approved | Retained for the regulatory period |
| Decision | Automation, approver or committee | Customer (outcome and reasons), handlers, audit | Cannot be changed; a new decision replaces it on appeal or reopening | Never deleted |
| Payment | System on approval | Finance, handlers, payee (advice) | Status from bank only; reissue creates a new payment | Never deleted |
| Payee bank account | Customer or partner | Masked for all; full for finance at release | Change needs verification and second approval | Deactivated, history kept |
| Consent | Customer | Customer, compliance | Customer grants or withdraws; each change is a new entry | Kept as proof for the retention period |
| Communication | System or staff | Customer, handlers | Cannot be changed after sending | Erased on schedule |
| Grievance | Customer, staff, regulator feed | Customer, grievance officer, compliance | Grievance officer | Closed; retained |
| Renewal opportunity | System, 90 days before expiry | Renewal team, agent, customer (as reminder) | System by events; agent adds outcomes | Closed as renewed, lapsed or cancelled |
| Quote | Pricing engine | Customer, agent, renewal team | New version on any change | Expires |
| Payment mandate | Customer | Customer, finance | Customer pauses or cancels; system records debit results | Cancelled, history kept |
| Task | System or staff | Assignee, manager | Assignee, manager | Completed or cancelled |
| Hospital / garage / surveyor | Network team | Staff, customers (public details) | Network team with second approval for rates and bank details | Suspended or de-listed, history kept |
| Rule, threshold, template | Configurator | Staff by need; fraud rules restricted | Draft, second-person approval, effective date | Retired, never deleted |
| User and role | Admin | Admin, security, audit | Admin with approval; access reviewed quarterly | Deactivated |
| Audit event | System | Compliance, audit, security | Nobody; write-once | Retained for the regulatory period |

### 9.3 Claim statuses

| Status | Meaning | Next statuses |
| --- | --- | --- |
| Draft | Started, not submitted | Registered, deleted by owner |
| Registered | Claim number issued | Documents pending, Under validation |
| Documents pending | Waiting for customer or partner | Under validation, Closed awaiting documents |
| Under validation | Document and coverage checks running | Under assessment, Documents pending, Approved (fast lane) |
| Under assessment | With processor, assessor, surveyor or medical officer | Approved, Partly approved, Rejection recommended, Under investigation |
| Under investigation | With the fraud team | Under assessment |
| Rejection recommended | Awaiting manager and committee | Rejected, Under assessment |
| Approved / Partly approved | Decision made, amount fixed | Payment in progress |
| Payment in progress | Instruction sent | Paid, Payment failed |
| Payment failed | Bank returned the payment | Payment in progress |
| Paid | Bank confirmed | Closed |
| Rejected | Decision issued with reasons | Under appeal, Closed |
| Under appeal | New review by a different reviewer | Approved, Partly approved, Rejected |
| Closed | No further action | Reopened |
| Closed awaiting documents | No response by deadline | Reopened |
| Withdrawn | Customer withdrew | Reopened |
| Reopened | Returned to work with history | Under validation |

### 9.4 Renewal statuses

| Status | Meaning | Next statuses |
| --- | --- | --- |
| Upcoming | Created 90 days before expiry | Notified |
| Notified | First reminder delivered | Quote viewed, In progress, Grace |
| In progress | Customer or agent has started the journey | Referred, Payment pending |
| Referred | With underwriter | In progress, Declined |
| Payment pending | Payment started or mandate scheduled | Paid, Payment failed |
| Paid | Money received | Issued |
| Issued | New policy active | — |
| Grace | Past expiry, inside grace period | In progress, Lapsed |
| Lapsed | Grace ended unpaid | Reinstatement in progress, Lost |
| Reinstatement in progress | Inspection or declaration under way | Paid, Lost |
| Ported out / Cancelled / Lost | Customer left | — |

## 10. AI, rules and decisioning governance

One principle governs every automated decision: **automation may say yes, assist on maybe, and never say no.** Rules and calculation engines decide amounts; machine-learning models score and rank; language models extract, summarise and explain. Every automated decision is logged, explainable and reversible by a person.

### 10.1 Decision inventory

| Decision | Engine | Automation allowed | Human role |
| --- | --- | --- | --- |
| Coverage pass/fail/refer | Rules (versioned with policy wording) | Pass and refer | Processor resolves refers; a fail is only a recommendation |
| Payable amount | Deterministic calculation (tariffs, sub-limits, depreciation, deductibles) | Yes, always shown line by line | Processor confirms flagged lines |
| Document extraction | OCR / document AI with per-field confidence | Accept above threshold | Verify medium confidence; key in low confidence |
| Triage lane | ML score plus rules | Yes (lane choice, never outcome) | Manager can move lanes with reason |
| STP approval | Rules gate over all signals | Yes, within caps (6.6) | Random-sample audit |
| Fraud score | ML, anomaly, network models | Flag only | Investigator decides; outcome feeds back |
| Damage estimate | Computer vision | Advisory estimate | Assessor or surveyor owns the figure of record |
| Rejection or reduction | — | Never automated | Processor recommends, manager reviews, committee decides |
| Renewal propensity / retention risk | ML | Yes (score and reasons) | Specialists act on playbooks |
| Offer selection | Rules guardrails + model ranking | Yes, within filed limits | Specialist applies; exceptions approved |
| Customer and staff assistant | LLM grounded in claim data and policy wording | Answers and drafts only | Humans approve anything outbound; no verdicts |

### 10.2 Governance requirements

- **Model inventory.** Every model has an owner, purpose, version, training-data description, validation report and approval record before production use.
- **Thresholds are configuration.** Confidence cut-offs, STP caps, fraud bands and triage boundaries are set in the control console with four-eyes approval and an effective date, never hard-coded.
- **Shadow mode first.** New models and rule sets run silently against live traffic; their would-be decisions are compared with human decisions before activation.
- **Champion-challenger.** A challenger model can run on a sample; promotion requires documented performance review.
- **Monitoring.** Dashboards track STP rate, override rate, appeal and overturn rate per model version, extraction accuracy, fraud false-positive rate, and input drift. Alert thresholds page the model owner.
- **Fairness.** Protected attributes (religion, caste, gender where not actuarially filed) are excluded as model inputs; outcome parity across age bands, regions and genders is tested quarterly and reported to compliance.
- **Explainability.** Every score shown to staff carries its top reasons in plain words. Every automated approval stores the rule or model version and inputs used, reproducible on demand.
- **Human accountability for adverse outcomes.** A rejection or reduction letter names its human decision-maker. Reviewers see the AI recommendation, its evidence and its confidence, and must record their own rationale — a design that counters rubber-stamping.
- **LLM guardrails.** Assistants answer only from retrieved claim records and approved wording, with identity checks before personal data, PII redaction in logs, prompt-injection filtering, refusal of coverage verdicts, and a hallucination evaluation suite run on every model update.
- **Kill switches.** Each automated decision point can be suspended independently, instantly, by a claims manager, falling back to manual queues.
- **Audit.** Decision logs are retained for the regulatory period and are queryable by model, customer, period and outcome — ready for the AI governance expectations now forming (IRDAI AI working group, 2026; EU AI Act treats claims-adjacent risk scoring as high-risk).

### 10.3 The admin and configuration layer (closing gap 20)

The control console manages, without code releases: products and document checklists; coverage and medical rules; triage, STP and fraud thresholds; authority limits; communication templates and cadences; offer guardrails and budgets; partner rate cards; user roles; feature flags per channel; and holiday/catastrophe calendars. Every change is drafted, approved by a second person, effective-dated, and reversible.

## 11. Integrations

The portal is an orchestration layer over the insurer's core systems, not a second system of record. Policy, financial and payment truths live in the core; the portal holds the claim workflow, documents, communications and analytics, and exchanges events with everything else.

| System | Direction | What flows |
| --- | --- | --- |
| Core policy administration | Read + endorsement requests | Policy, coverage, insured members/vehicles, premium status, no-claim bonus; renewal issuance; endorsements |
| Payments: payment gateway / UPI / mandates | Both | Premium collection, recurring mandates with pre-debit notice, refunds |
| Payouts: bank / payout provider | Both | Claim disbursement with unique reference, status callbacks, account-name verification (penny-drop) |
| TPA systems | Both | Pre-authorisation, adjudication status, documents — real-time, since \~69% of health claims flow through TPAs |
| National Health Claims Exchange (NHCX) | Both | Standardised cashless claim exchange with hospitals; portal must also accept portal/email submissions during transition |
| ABDM / ABHA | Read with consent | Health records in place of uploads |
| Vehicle registry (VAHAN) and licence registry (Sarathi) | Read | Registration, financier interest, licence validity |
| Industry claim registries (IIB) | Both | Duplicate and fraud checks across insurers; mandatory reporting |
| DigiLocker / e-Insurance Account | Both | Pull customer documents; push issued policies |
| CKYC / video-KYC provider | Read | Identity verification at claim and renewal |
| Communication providers | Out + inbound webhooks | WhatsApp Business, SMS (registered templates), email, voice; delivery and read receipts drive channel fallback |
| CRM / contact centre | Both | Customer timeline, call dispositions, assisted journeys |
| Fraud and forensics vendors | Both | Image forensics, document tamper checks, network scores |
| Accounting / general ledger | Out | Reserves, payments, recoveries, interest paid |
| Reinsurance | Out | Cession flags and bordereaux for large claims |
| Analytics warehouse | Out (event stream) | Every state change as an event; one metric layer for sections 6.12, 7.12 and 8 |

**Integration rules**

- Every outbound call is idempotent with a unique reference; retries never duplicate a payment or an issuance.
- Events, not batch files, wherever the counterpart supports them; nightly reconciliation regardless.
- A failed integration degrades gracefully: the claim proceeds with the step queued, visible in the bottleneck view, never silently stuck.
- Partner-facing APIs (hospital, garage, TPA) are versioned, rate-limited, and scoped to assigned cases only (OWASP API Top 10 compliance).
- No integration carries more data than its purpose needs; medical detail never flows to marketing, payments or analytics in identified form.

## 12. Security, payment controls and regulatory compliance

Money moves through this system, health data lives in it, and Indian insurers have been breached repeatedly (Star Health 2024 — fined ₹3.39 crore in July 2025, the first IRDAI cyber penalty; HDFC Life 2024; Niva Bupa and Tata AIG 2025). None of those breaches has a public root cause, which itself teaches the first requirement: the insurer must be able to answer a forensic audit from its own logs.

### 12.1 Regulatory clocks the system must enforce

The 2024 IRDAI framework hard-codes service deadlines. Each becomes a timer in the workflow with escalation before breach. (Figures below are from secondary summaries of the circulars; verify each against the primary text before building the SLA engine.)

| Obligation | Deadline | System behaviour |
| --- | --- | --- |
| Cashless pre-authorisation (health) | 1 hour from request | Countdown on the hospital request; auto-escalation at 45 minutes |
| Final discharge authorisation (health) | 3 hours from hospital's request; hospital charges beyond that are the insurer's | Countdown visible to patient, hospital and staff; breach cost booked automatically |
| Health reimbursement settlement | 15 days from claim submission | Ageing alarms; delay interest computed |
| Surveyor allocation (general) | 24 hours from claim report | Auto-allocation through the council mechanism |
| Survey report | 15 days from allocation | Surveyor portal deadline tracking |
| Decision after survey report | 7 days | Queue priority rises as deadline nears |
| Delay interest | Bank rate + 2% from intimation, paid unasked | Computed and added to the payout automatically |
| Grievance resolution | 14 days | Grievance module timers; regulator-portal escalation path |
| Ombudsman award compliance | 30 days, else ₹5,000/day | Tracked as a priority payment type |
| Portability data (outgoing) | 72 hours via the industry bureau | Automated response to data requests |

Other binding conduct rules built into the flows: no health claim repudiated without the claims review committee (6.13 mirrors this); no claim rejected for want of documents; documents for cashless collected from the hospital, not the patient; customer information sheet issued and acknowledged with every policy, in regional language on request; claim timelines published on the website; renewal cannot be denied because of claims; grace periods of 15/30 days by premium mode with continuity credits preserved; senior-citizen premium increases above 10%/year blocked pending IRDAI consultation (Jan 2025); individual health premiums GST-exempt since 22 Sep 2025 with the tax split shown on renewal notices; service and transactional voice calls only from 1600-series numbers (Feb 2026); no dark patterns — no pre-ticked add-ons, no false urgency, symmetrical cancel paths (IRDAI dark-pattern drive, Apr 2026); every intermediary-sold policy tagged to a salesperson (Jan 2027).

**Fraud governance (IRDAI Fraud Monitoring Framework 2025, in force 1 Apr 2026):** board-approved anti-fraud policy; Fraud Monitoring Committee with quarterly reporting; red-flag indicators embedded in issuance and claims workflows with every flag dispositioned; fraud categories (internal, distribution, policyholder, external, affinity) mapped to the FMR-1 annual return; participation in the industry bureau's fraud registry and blacklist feeds. Section 6.7's design satisfies these.

**Data protection (DPDP Act 2023 + Rules notified Nov 2025, phased to May 2027):** plain-language purpose-specific notices at claim and renewal; a consent ledger with withdrawal as easy as grant; readiness for registered consent managers; guardian consent flows for minors on family floaters; breach notice to the Data Protection Board without delay plus a 72-hour detailed report; retention schedules with 48-hour pre-erasure notice and legal holds; processing logs kept at least one year. The Insurance Laws Amendment Act (in force 5 Feb 2026) bars sharing policyholder data with third parties without express consent and raises maximum penalties to ₹10 crore.

**Cyber baseline (IRDAI Information and Cyber Security Guidelines 2026 + CERT-In):** incident reporting to IRDAI and CERT-In within 6 hours with a pre-contracted forensics retainer; logs retained in India (design for 365 days to cover all readings of the rules); six-monthly vulnerability assessment and annual penetration test by empanelled auditors; India-region, MeitY-empanelled cloud hosting; CISO independent of IT; secure-SDLC evidence.

### 12.2 Threats and controls

Controls follow the incident evidence: staff identity was the entry point at Change Healthcare (no MFA on a remote portal) and in the 2025 Scattered Spider attacks on insurers (help-desk impersonation to reset MFA); payout fraud convictions consistently involve someone substituting payee bank details.

| Threat | Controls |
| --- | --- |
| Account takeover (customer) | OTP baseline per RBI with passkeys and device binding on top; risk-based step-up; rate limits and breached-password screening; OTP alone never authorises a payee change |
| Help-desk social engineering (staff) | Phishing-resistant MFA for all staff and partners; hardened reset procedure (call-back verification, no knowledge-based resets); same rule imposed on outsourced desks by contract |
| Payout redirection | Name-match bank verification (RBI beneficiary look-up pattern) plus test-credit check; cooling-off after bank/contact changes; maker-checker showing the before/after diff; positive confirmation to the customer's registered channel before release |
| Insider ghost claims and collusion | Segregation of duties (no role both maintains payee data and releases payment); authority limits with cumulative caps that defeat claim-splitting; conflict-of-interest blocks; velocity alerts on claims clustering to one account, device, hospital or garage; random audit sampling |
| Forged and AI-generated evidence | Live in-app capture with time and location provenance; image forensics and duplicate-photo hashing (one vendor found 170 reused photos behind $1M of claims); source verification with hospitals and garages; human review of flagged evidence |
| API abuse and scraping | Object-level authorisation on every claim/document ID with automated "user A cannot read user B" tests; non-enumerable IDs; rate limits on quote, lookup and OTP endpoints; no personal data returned to unauthenticated flows (an insurer leaked licence numbers through a quote-prefill flaw for two years) |
| Assistant prompt injection | The assistant is an untrusted client holding only the authenticated user's entitlements; retrieval limited to that user's records; no coverage verdicts; injection filtering and output review |
| Ransomware and vendor breach | Immutable, isolated, restore-tested backups (Change Healthcare's backups were encrypted too); vendor contracts with breach notice fast enough to meet the insurer's own 6-hour duty; SSO and export limits on third-party SaaS |
| Data exfiltration (the Indian breach pattern) | Volume-anomaly detection on APIs, exports and database queries — all four Indian insurer breaches surfaced through extortion, not internal detection; field-level encryption of bank, ID and medical fields; unmasking logged with purpose |
| Log tampering | Append-only, hash-chained logs shipped off-host in near-real time; every read of sensitive data, unmask, export, payee change, approval and model decision logged |

### 12.3 Payment-specific controls

- **Collection:** PCI scope minimised by using an RBI-authorised payment aggregator's hosted fields — the portal never touches card numbers; payment-page script integrity monitoring (PCI DSS v4.0.1); T+1 settlement reconciliation.
- **Mandates:** e-mandates per RBI's 2026 framework — authentication on first debit, no-additional-factor debits up to ₹1,00,000 for insurance premiums, 24-hour pre-debit notice, in-app pause and revoke. Bima-ASBA one-time UPI blocks offered where proposals need underwriting.
- **Payouts:** electronic transfer only, to a verified account in the payee's own name; KYC and sanctions screening at payout; no third-party payees except as the contract provides; idempotency keys so retries never pay twice; daily three-way reconciliation (approved claims vs payment file vs bank statement) owned by finance, not claims; unmatched items age in a suspense queue with an independent owner.
- **Refunds:** to the original payment source by default within the 7-day free-look/cancellation SLA; exceptions need maker-checker.

### 12.4 Standards baseline

OWASP ASVS 5.0 as the application verification standard (level 3 for payment and authentication components); OWASP API Top 10 (2023) and LLM Top 10 (2025) as threat checklists; ISO/IEC 27001:2022 and 27701 as the management system; NIST CSF 2.0 for board reporting; SOC 2 Type II demanded from vendors; accessibility per the Supreme Court's 2025 digital-access directions (alternatives to blink-based liveness, accessible KYC and grievance channels, audits by certified professionals).

## 13. Non-functional requirements

Targets below are proposed defaults for the client to confirm; regulatory minimums are not negotiable.

| Area | Requirement |
| --- | --- |
| Availability | 99.9% for customer and partner channels (about 43 minutes down per month); planned maintenance outside hospital peak hours; claim intimation degrades to an always-available lightweight form even during back-end outages |
| Performance | Customer pages interactive within 3 seconds on a mid-range phone over 4G; document upload resumable; pre-authorisation decision API under 2 seconds excluding model time |
| Surge | Catastrophe events multiply motor and property claim volume; the platform must absorb 10× normal intimation volume without degrading cashless health flows; queue-based intake, horizontal scaling |
| Mobile and network reality | Works on low-end Android and 3G; image compression on device; offline draft for the claim form; WhatsApp and web as full alternatives to the app |
| Languages | English, Hindi and the client's priority regional languages at launch for customer-facing screens, messages and the assistant; language chosen per customer, not per channel |
| Accessibility | WCAG 2.1 AA for customer and partner web; screen-reader support in the app; voice input for claim description; assisted-channel parity so a call-centre agent can do anything the app can |
| Data retention | Claim files retained per regulation after closure; personal data erased or anonymised after the retention period; legal-hold override; communication logs retained as evidence of consent and notice |
| Audit and observability | Write-once audit log for every read of sensitive data and every state change; end-to-end tracing of each claim across integrations; the claim timeline is assembled from the same events the audit uses, so customer view and audit view can never diverge |
| Disaster recovery | RPO 15 minutes, RTO 4 hours for claims and payments; cross-region replication; quarterly DR tests including the payment path |
| Archival and migration | Open claims and in-flight renewals migrate with full history on cutover; the legacy system stays read-only accessible until every migrated claim closes (closes gap 24) |
| Capacity assumptions | Size for the client's book: concurrent hospital-desk sessions at morning discharge peak, renewal-reminder bursts at month-end expiry clusters, and month-end payment batches |

## 14. Differentiators: how this portal is unique and better

Each differentiator below is chosen because section 3 found no Indian insurer offering it publicly, and section 4 shows demand for it.

1. **A promise clock on every claim.** Every claim shows the regulatory or internal deadline for its current stage, counting down, visible identically to customer, partner and staff. If the insurer misses a payment deadline, interest is added automatically. No competitor shows customers the clock it is held to.
2. **Deduction transparency at the moment of decision.** Every rupee not paid carries a reason and clause on an itemised settlement sheet, disputable line by line. The 87%-by-number vs 71%-by-amount gap is the industry's sore point; owning it honestly is the fastest trust win.
3. **One upload, one query.** A document provided once is never asked for again; all gaps are raised as a single consolidated query. A second query needs supervisor sign-off. This attacks the single largest source of delay and complaints.
4. **Claims-to-renewal intelligence (section 8).** Claim experience sets the renewal treatment automatically; a bad claim triggers service recovery before any renewal ask. No Indian insurer was found connecting these journeys.
5. **Auto-renew done right.** Consented recurring mandate with advance notice of the exact amount, a premium-change explanation before debit, and one-tap pause. The market still sends payment links.
6. **Explain-my-premium.** Line-item comparison of last year's and this year's premium with the senior-citizen cap check built in — directly answering the top stated switching trigger.
7. **Partners as first-class users.** Hospitals, garages and surveyors get binding approval records, deduction reasons and payment dates — the exact grievances behind the 2025 cashless stand-offs. A garage portal with digital estimate comparison has no public Indian precedent.
8. **Governed automation as a feature.** "AI approves, never rejects" is published policy, with named human decision-makers on adverse letters and a public service dashboard (time distributions, rejection reasons) in the spirit of Digit's transparency report but covering motor and health together.
9. **Instant payout rail.** Small settlements paid over UPI/IMPS with the reference visible in the app, not a bank transfer that arrives unexplained days later.
10. **Catastrophe mode.** A declared-event switch that shortens forms, relaxes document rules per approved policy, raises surge capacity and pre-assigns field teams — designed in, not improvised.
11. **Everything works assisted.** Every journey can be driven by a call-centre agent, branch staff or an agent on the customer's behalf with recorded consent, so digitisation does not exclude the non-digital customer.
12. **A disclosure health-check.** Customers can add previously undisclosed conditions mid-term and see waiting-period clocks and the moratorium countdown — converting the top rejection cause into a correctable state instead of a claim-time surprise.

## 15. Case study: one customer, both journeys

Priya holds a family-floater health policy and a car policy with the insurer. The same events are shown as they run today and as they run on the portal.

### 15.1 Health claim: emergency admission

| Step | Today | On the portal |
| --- | --- | --- |
| Admission, 11 pm | Family searches for the policy card, calls a helpline that opens at 8 am, pays a deposit the hospital demands | One tap on "Emergency": nearest network hospitals, e-card shown at the desk, intimation auto-filed with location |
| Pre-authorisation | Hospital faxes a form; clerk re-keys it; first response next morning | Hospital desk submits via portal or health exchange; rules approve the standard package in minutes; the family sees "approved, ₹X, your estimated share ₹Y" |
| Mid-stay change | Enhancement request by email; no one knows its status | Enhancement in the same thread; countdown visible; medical officer decides within the SLA |
| Discharge | Family waits 7 hours in a billed bed for final approval | Final bill adjudicated line by line; 3-hour clock runs visibly; approval in 40 minutes; non-payables itemised with clauses |
| After discharge | Reimbursement for pre-admission tests needs fresh forms, couriered | Linked claim pre-filled from the main one; receipts photographed; paid in two days to the verified account |
| Deduction dispute | A ₹4,200 deduction is a mystery; Priya calls thrice, then posts publicly | The settlement sheet names the clause; she disputes one line in-app; a reviewer not involved in the decision answers in 48 hours |

### 15.2 Motor claim and the renewal that follows

| Step | Today | On the portal |
| --- | --- | --- |
| Fender bender | Priya doesn't claim: she fears losing her bonus and doesn't know the cost | The app shows repair estimate vs bonus impact; she claims knowingly |
| Inspection | Surveyor visit scheduled in 3 days | Guided photo capture at the kerb; AI estimate in minutes; network garage authorised the same day |
| Repair | No visibility; garage asks her to chase the insurer for a supplementary approval | Garage files the supplementary in its portal; she watches each approval; car ready date shown |
| Payment | Garage holds the car until the insurer pays | Insurer pays the garage directly on delivery confirmation; she pays only the deductible, shown in advance |
| Renewal, 60 days later | A premium quote 28% higher arrives by SMS with no explanation; she shops elsewhere | "Why your premium changed": claim loading and lost bonus itemised, with a bonus-protection add-on offer and instalments; because her claim closed well, the reminder opens with "we repaired your car in 6 days" |
| Outcome | Lapse risk realised | One-tap renewal; mandate set up for next year with pre-debit notice |

### 15.3 Where people stay in the loop

Human judgment remains the decision-maker for: the enhancement beyond tariff (medical officer), the deduction dispute (independent reviewer), any rejection (committee), the supplementary estimate outside tolerance (assessor), and the retention call if Priya's claim had gone badly (named specialist). Automation moved the routine; people decided the exceptions.

## 16. Roadmap, MVP and success metrics

### 16.1 Phases

| Phase | Scope | Exit criteria |
| --- | --- | --- |
| 1. Foundation (MVP) | Customer claim intimation and tracking (health cashless + motor own-damage), document intake with extraction, coverage sheet, operations workbench with queues and authority limits, hospital and garage portals (submit and track), payments with maker-checker, renewal reminders with pre-filled journey and payment, audit and RBAC | All new claims of the two lines flow through the portal; one query per claim median; regulatory TATs tracked automatically |
| 2. Automation | Triage lanes, STP for the first candidates (6.6), fraud scoring layer 1–2, motor photo estimates, cashless auto-adjudication of tariff packages, assistant for status, propensity scoring and segmented campaigns, agent worklists | STP live with sampling audit; cashless median under 30 minutes; renewal funnel measured end to end |
| 3. Intelligence | Claims-to-renewal playbooks with control groups, network fraud analytics, next-best-action, auto-renew mandates, staff copilot, surveyor and investigator apps, public service dashboard | Measured retention uplift vs control; fraud hit-rate and false-positive reporting; dashboard published |
| 4. Extension | Third-party motor case tracking, group-policy HR portal, catastrophe mode drills, portability journeys, marketplace/exchange integrations as they mature | Per client priorities |

Each phase ships to a pilot region or product first, with the kill switches live from day one.

### 16.2 Success metrics (baseline at kickoff, target at each phase gate)

| Goal | Metric | Direction of proof |
| --- | --- | --- |
| Faster claims | Median intimation-to-decision and to-payment by line; % within regulatory TAT; discharge-approval distribution | Match Digit's published distribution, then beat it |
| Less effort | % claims with zero queries; % straight-through; staff minutes per claim | Query rate halves by phase 2 |
| Trust | Complaints per 1,000 claims; appeal overturn rate; post-claim satisfaction; % settlements with disputed deductions | Complaints fall while deduction visibility rises |
| Leakage | Audit-detected leakage; fraud savings net of false-positive cost | Report both, never savings alone |
| Retention | Renewal rate by count and premium vs control group; claimant vs non-claimant renewal gap | The gap narrows — the portal's defining number |
| Digital adoption | % claims intimated digitally; % renewals completed without human assistance; assistant containment with satisfaction | Rises without forcing: assisted channels stay |

### 16.3 Delivery guardrails

- Shadow mode before every automation step; thresholds raised gradually.
- A metrics baseline is captured before phase 1 go-live — the business case (gap 22) is proven against it, not asserted.
- Change management is budgeted explicitly: adjuster training, hospital-desk onboarding, agent enablement. Industry evidence says scaling fails on adoption, not models.

## 17. Assumptions and open questions for the client

**Assumptions made in this document**

- The insurer operates in India, writes health and motor at minimum, and holds (or will hold) the regulatory approvals the flows imply.
- A core policy-administration system exists and remains the system of record for policies and financials.
- Authority-limit values, STP caps, retention-offer budgets and SLA targets in this document are placeholders for the client's own figures.
- TPA relationships continue; the portal integrates rather than replaces them in phase 1.

**Open questions**

1. Which lines of business and products are in scope at launch, and in which states/regions?
2. Are health claims adjudicated in-house, by TPAs, or both? Which TPAs, and do their systems expose real-time APIs?
3. Which core system(s) hold policies today, and what integration surface do they offer (APIs, files, database)?
4. What are the current baselines: claim TATs, query rates, STP (if any), renewal rates by product, grievance volumes?
5. What is the delegation-of-authority matrix today (roles and limits)?
6. Which languages must launch first?
7. Is there an existing agent/POSP app or portal to integrate or replace?
8. What is the appetite for published transparency (service dashboard, rejection reasons) and for the "automation never rejects" policy?
9. Who owns retention today — and will claims, service and renewal teams accept a single owner model for red-class customers?
10. Data residency, cloud provider preferences, and any group security standards the build must inherit?

## 18. Page-by-page portal blueprint (demo scope)

This is the screen inventory a demo must cover so each front door feels like a finished product, not a form. Every page lists its purpose and the elements that must be on it. Pages marked **D** are the demo-critical set; the rest can be stubs behind real navigation.

### 18.1 Customer portal (app + responsive web)

| # | Page | D | Purpose and key elements |
| --- | --- | --- | --- |
| C1 | Login / verify | D | Mobile + OTP, passkey option, biometric re-entry; "we never ask for your OTP" notice; language picker |
| C2 | Home dashboard | D | Policy cards with status chips (active, grace, lapsed), renewal countdown, open-claim tracker widget, quick actions (new claim, renew, find hospital), notification bell |
| C3 | Policy detail | D | Coverage summary in plain words, insured members/vehicle, sum insured and bonus, waiting-period clocks, customer information sheet download, e-card |
| C4 | Start a claim (wizard) | D | Line picker → adaptive questions → date/place/description → photo capture → checklist preview → claim number issued; save-and-resume; emergency mode button |
| C5 | Claim tracker | D | Timeline with timestamps per stage, promise clock for current stage, who holds it now, next expected action, named contact |
| C6 | Document centre | D | Per-claim checklist with per-document status (received, readable, verified), upload once, consolidated query thread |
| C7 | Coverage sheet | D | Rule-by-rule pass/fail/refer in plain language, estimated out-of-pocket, clause links |
| C8 | Settlement sheet | D | Itemised payable vs deducted with reason + clause per line; per-line dispute button; payment reference and date |
| C9 | Network finder | D | Map/list of hospitals and garages, cashless status (live, suspended), room categories, typical package cost |
| C10 | Renewal journey | D | Pre-filled review → what changed → "why your premium changed" → add-on picker with price deltas → pay (UPI/card/mandate) → instant policy |
| C11 | Premium explainer | D | Last year vs this year line-by-line; senior-cap indicator; instalment and deductible alternatives |
| C12 | Payments & mandates | D | Payment history, active mandates with next-debit preview, pause/cancel, verified bank accounts (masked) with cooling-off badge |
| C13 | Assistant (chat) | D | Grounded Q&A, upload via chat, hand-off to human with context; same thread on WhatsApp |
| C14 | Grievance centre |  | Raise/track complaint, 14-day clock, escalation ladder (GRO → Bima Bharosa → Ombudsman) with pre-filled references |
| C15 | Profile & consent |  | Contact details (change triggers verification), nominee, language, channel preferences, consent ledger with withdraw toggles, delegated-access grants, login devices |
| C16 | Disclosure health-check |  | Add conditions mid-term, moratorium countdown, waiting-period clocks |
| C17 | Notifications centre |  | Every proactive message, filterable; mirrors SMS/WhatsApp sends |
| C18 | Help & claims guides |  | Per-product "what to do when", document samples, video self-inspection tutorial |

### 18.2 Partner portal (per persona after one login)

| # | Page | D | Persona | Purpose and key elements |
| --- | --- | --- | --- | --- |
| P1 | Partner dashboard | D | All | Assigned-work queue, SLA clocks, payment summary, announcements |
| P2 | Pre-authorisation desk | D | Hospital/TPA | New request form (diagnosis/procedure codes, estimate), live 1-hour countdown, approval record with authorised amount, enhancement and discharge tabs |
| P3 | Discharge & billing | D | Hospital | Final bill upload, line-level adjudication result (payable/non-payable per line with clause), 3-hour clock, binding approval PDF |
| P4 | Hospital payments | D | Hospital | Per-claim payment advice, deduction reasons, payment date, dispute-a-shortfall thread |
| P5 | Garage estimate desk | D | Garage | Job card per claim: estimate entry (parts/labour/paint), AI-estimate comparison with per-line variance, supplementary request, photo upload, repair milestones |
| P6 | Garage payments | D | Garage | Approved amount, invoice submission, delivery confirmation, payment status |
| P7 | Agent book | D | Agent/POSP | Customer list with policy status, renewal-due worklist ranked by premium-at-risk with reason + suggested script, one-tap call/WhatsApp (masked), outcome capture |
| P8 | Agent assist-a-customer | D | Agent | Start claim or renewal on customer's behalf with OTP consent; send payment link; commission statement (read) |
| P9 | Surveyor assignments |  | Surveyor | Accept/decline with conflict declaration, inspection scheduler, guided capture, report form with assessed amount, 15-day deadline tracker |
| P10 | Investigator casefile |  | SIU field | Case brief, task checklist, evidence upload (geo-tagged), findings form |
| P11 | Partner profile |  | All | Empanelment documents, rate card (read), bank account (masked; change = verification), performance scorecard |

### 18.3 Operations workbench

| # | Page | D | Purpose and key elements |
| --- | --- | --- | --- |
| O1 | My queue | D | Work items sorted by SLA urgency; filters by line/stage/lane; bulk actions within authority; team view for managers |
| O2 | Claim 360 | D | Everything on one screen: timeline, parties, coverage sheet, documents (side-by-side viewer with extracted fields), financials (reserve, payable), fraud score with reasons, communications, linked claims |
| O3 | Adjudication panel | D | Line-item bill/estimate grid with rule results, confidence-flagged fields to confirm, deduction builder (reason code + clause picker), recommendation with authority check |
| O4 | Query composer | D | Consolidated gap list auto-drafted, sample images, one-send guard (second query needs supervisor) |
| O5 | Approval desk | D | Pending approvals above subordinates' limits; before/after diff on payee changes; four-eyes enforcement visible |
| O6 | Fraud alert queue | D | Alerts with top reasons, accept/dismiss with mandatory disposition, open-case workflow, network graph view |
| O7 | Medical officer view |  | Pre-auth queue with countdown, clinical summary, tariff comparison, decide with reasons |
| O8 | Payment operations |  | Batches, failed/returned queue, reconciliation breaks, suspense ageing |
| O9 | Retention workspace | D | Red/amber customer list, single timeline (claims + complaints + contacts), allowed offers, call script, outcome codes |
| O10 | Renewal campaign monitor |  | Funnel by segment, channel performance, control-group comparison |
| O11 | Grievance desk |  | Complaint queue with 14-day clocks, resolution letters, root-cause tagging |
| O12 | Manager dashboards | D | Bottleneck view (where claims wait and for whom), SLA heat map, overrides log, team workload |

### 18.4 Control console (admin)

See section 22 for the full admin specification.

| # | Page | D | Purpose |
| --- | --- | --- | --- |
| A1 | User & role admin | D | Create users, assign roles and attributes, authority limits, access review queue |
| A2 | Rules studio | D | Versioned rule sets (coverage, STP, triage) with draft → test → approve → effective-date lifecycle |
| A3 | Threshold board | D | STP caps, confidence cut-offs, fraud bands — sliders with four-eyes approval and change history |
| A4 | Template manager |  | Message templates per channel/language with compliance approval state |
| A5 | Model registry |  | Model versions, performance, drift charts, shadow-mode comparisons, kill switches |
| A6 | Partner network admin |  | Empanelment pipeline, rate cards, suspension workflow |
| A7 | Audit explorer | D | Search any record's full history; who-saw-what queries; export for regulator |
| A8 | Ops health |  | Integration status, queue depths, catastrophe-mode switch |

### 18.5 Demo data pack

The demo ships with seeded personas so every page shows life, not emptiness: 6 customers (clean renewal, mid-claim, rejected-and-appealing, senior with premium cap hit, lapsed motor, group employee), 2 hospitals, 2 garages, 1 agent with a 30-row renewal book, 1 surveyor, 12 claims spread across every status in section 9.3, 3 fraud alerts (one proven, one dismissed, one open), one catastrophe event, and 90 days of notification history. Every clock is seeded relative to demo time so countdowns run live on screen.

## 19. Cross-portal journeys: who sees what, when

The product's feel of "one system" comes from every actor watching the same record change in real time. These sequences are the demo scripts: run each with four browser windows open (customer, partner, operations, admin) and the audience sees one event ripple across all of them.

### 19.1 Cashless health claim (emergency)

| Step | Actor → portal | Action | What everyone else sees, instantly |
| --- | --- | --- | --- |
| 1 | Customer → C4 emergency mode | Taps Emergency, shares location, shows e-card at desk | Ops: intimation appears in intake queue with "emergency" tag |
| 2 | Hospital desk → P2 | Submits pre-authorisation with codes and estimate | Customer C5: "pre-auth requested, decision due in 1:00:00" countdown starts; Ops O7: request lands in medical queue with 45-min escalation timer |
| 3 | System | Rules approve the standard package | Hospital P2: approval record with amount; Customer C5: "approved ₹X, your estimated share ₹Y"; Ops O2: coverage sheet versioned |
| 4 | Hospital → P2 enhancement tab | Requests enhancement mid-stay | Medical officer O7: new item with reasons highlighted; Customer C5: "enhancement under review" |
| 5 | Medical officer → O7 | Approves with note | Hospital and customer both see the raised limit and who decided |
| 6 | Hospital → P3 | Uploads final bill at discharge | Customer C5: 3-hour discharge clock visible; Ops O3: line-level adjudication grid pre-filled |
| 7 | System + processor → O3 | Confirms flagged lines, issues final authorisation | Hospital P3: binding approval PDF; Customer C8: settlement sheet with each deduction's clause |
| 8 | Finance → O8 | Payment batch releases (maker-checker) | Hospital P4: payment advice with date and reference; Admin A7: full audit trail queryable |
| 9 | Customer → C8 | Disputes one deducted line | Ops: dispute routes to a reviewer who was not the decider; retention signal logged (section 8) |

### 19.2 Motor claim at a network garage

| Step | Actor → portal | Action | Ripple |
| --- | --- | --- | --- |
| 1 | Customer → C4 | Guided photo capture at the kerb | AI estimate drafts; Ops O2 shows triage lane decision with reasons |
| 2 | Customer → C9 | Picks network garage | Garage P5: job card appears with photos and AI estimate |
| 3 | Garage → P5 | Enters its estimate | System compares per line; within tolerance → auto-authorised; Ops sees variance report |
| 4 | Garage → P5 | Supplementary for hidden damage | Assessor O2/O3 reviews only the delta; customer C5 sees "supplementary under review", revised ready-date |
| 5 | Garage → P6 | Final invoice + delivery photos | Customer C5: confirm-delivery prompt; deductible shown |
| 6 | Customer → C5 | Confirms delivery, pays deductible at garage | Finance O8 pays garage; customer sees only their share; agent P7 sees the claim closed clean on their customer |
| 7 | System | Claim closed with satisfaction pulse | Renewal engine: green-class treatment queued for expiry (section 8.2) |

### 19.3 Renewal with agent assist

| Step | Actor → portal | Action | Ripple |
| --- | --- | --- | --- |
| 1 | System | 60-day reminder, link to pre-filled journey | Agent P7: customer appears in worklist ranked with reason "premium +28%, claim this year" |
| 2 | Agent → P7 | Calls via masked number, logs "price objection" | Retention engine swaps next reminder for the premium-explainer variant |
| 3 | Customer → C11 | Opens "why your premium changed", picks higher deductible | Quote re-versions; agent sees the customer's cart state (no card data) |
| 4 | Customer → C10 | Pays by UPI; opts into mandate | Policy issues in seconds; agent P7 row flips to "renewed"; commission accrues; admin A7 logs the mandate consent artefact |
| 5 | System | Pushes policy to e-Insurance Account and WhatsApp | Customer C3 shows the new period; next year's pre-debit notice scheduled |

### 19.4 Fraud alert without hurting the honest customer

| Step | Actor → portal | Action | Ripple |
| --- | --- | --- | --- |
| 1 | System | Duplicate-photo hash hits on a garage's claim | Ops O6: alert with evidence pair; customer C5 still shows neutral "verification in progress", clock paused with reason |
| 2 | Investigator → O6 | Opens case, assigns field visit | Field user P10 gets the brief; garage sees nothing unusual |
| 3 | Investigator → O6 | Confirms reused photos, marks provider-side fraud | Claims manager decides claim on the customer's genuine evidence; garage risk score rises; network admin A6 starts suspension workflow |
| 4 | Admin → A6 | Suspends garage | Customer-facing network finder C9 flags it; open claims at that garage get proactive re-routing messages |

### 19.5 Cross-cutting rules for every journey

- **One event stream.** Every step above is one event consumed by all four portals; no portal polls another.
- **Same clock everywhere.** The countdown a customer sees is the same timer that escalates in operations and reports to the regulator.
- **Visibility is scoped, never forked.** The hospital sees the authorisation record, not the fraud score; the agent sees status, not diagnosis — one record, attribute-filtered per section 5.3.
- **Every hand-off has an owner.** No step ends in "sent"; it ends in a named queue with a deadline.

## 20. Role-specific task views: a day in each seat

Section 5 says what each role may do; this section says what the product puts in front of them each morning. Every role opens to a worklist ranked by deadline risk, never a blank search box, and every role's screen answers three questions: what must I do now, what is about to breach, and how am I doing.

| Role | Opens to | Core daily tasks in the portal | Numbers on their screen |
| --- | --- | --- | --- |
| Policyholder | Home dashboard (C2) | Track claim, answer the one query, renew, manage mandate | Promise clock, expected out-of-pocket, renewal countdown |
| Agent / POSP | Ranked renewal book (P7) | Call top-10 at-risk renewals, log outcomes, assist one claim filing, send payment links | Premium at stake, conversion this month, untouched-lead ageing |
| Hospital desk | Pre-auth queue (P2) | Submit pre-auths, answer queries, upload discharge bills, reconcile yesterday's payments | 1-hour/3-hour countdowns, pending queries, unpaid approved claims |
| Garage | Job cards (P5) | Enter estimates, raise supplementaries, upload delivery proof, submit invoices | Estimate variance vs AI, approval waits, payment pipeline |
| Surveyor | Assignment list (P9) | Accept with conflict check, schedule inspections, file reports before the 15-day mark | Days left per report, assessed vs claimed history |
| Contact-centre agent | Caller 360 (O2 read + assisted actions) | Register claims for callers, re-send links, update contacts after verification, log call reasons | First-call resolution, calls deflected by assistant |
| Claims processor | My queue (O1) | Clear confidence-flagged fields, build deductions with clauses, send the one consolidated query, recommend decisions within L1 | Items by SLA colour, query rate, audit errors |
| Medical officer | Pre-auth countdown queue (O7) | Decide non-standard pre-auths and enhancements, review medical-necessity flags | Minutes to breach, decisions per day, overturn rate |
| Motor assessor | Variance queue (O3) | Review estimate deltas outside tolerance, approve repairs or declare total loss | Variance distribution, supplementary rate per garage |
| Fraud investigator | Alert triage (O6) | Disposition every alert, run network graph, manage field tasks, close cases with outcome labels | Hit rate, false-positive rate, case ageing |
| Claims manager | Bottleneck board (O12) | Approve above-limit items, reassign stuck work, review override log, sample STP audits, pull the kill switch if needed | SLA heat map, STP rate, team workload, appeals overturned |
| Finance officer | Payment operations (O8) | Release batches, work failed payments, clear reconciliation breaks, chase recoveries | Unreconciled value, suspense ageing, interest paid for delay |
| Retention specialist | Red-list (O9) | Same-day calls to red-class customers, fix the service issue first, apply guardrailed offers, log outcomes | Saves vs control, time-to-first-contact, offer cost |
| Renewal operations | Campaign monitor (O10) | Fix quote/issuance exceptions, tune cadences, watch funnel drops | Funnel conversion by segment, channel response |
| Grievance officer | Complaint queue (O11) | Investigate, resolve within 14 days, tag root causes, prepare ombudsman notes | Days left per case, repeat-complaint rate |
| Underwriter | Referral queue | Decide loadings, sum-insured increases, break-in approvals | Referral ageing, acceptance mix |
| Rules configurator | Rules studio (A2/A3) | Draft rule changes, run shadow tests, submit for second approval, schedule effective dates | Shadow vs live decision diffs |
| Model owner | Model registry (A5) | Review drift and fairness reports, promote challengers, investigate override spikes | Accuracy, drift alerts, overturn by model version |
| Compliance / audit | Audit explorer (A7) | Sample decisions, verify committee minutes exist for rejections, run who-saw-what reviews, export regulator returns | Breach counts, FMR-1 readiness, access-review backlog |
| System admin | User admin (A1) + ops health (A8) | Provision joiners, run quarterly access certification, watch integration health, respond to incidents | Orphan accounts, failed jobs, incident clock |

**Design rule:** a role's first screen is its job. If a user must navigate to find work, the workbench has failed; if a screen shows data the role's job does not need, the permission model has failed.

## 21. Design system, brand and the feel of security

The brand promise is "nothing hidden": calm colours, visible clocks, named people, and money always itemised. One token-based design system drives all four front doors, so the product feels like one company everywhere; each front door gets its own accent so staff juggling windows never mistake which surface they are in. All values below are a starting palette for the client to confirm against their brand book.

### 21.1 Colour tokens

| Token | Light | Dark | Used for |
| --- | --- | --- | --- |
| `brand/primary` | #0B3C5D deep trust navy | #7FB3D5 | Headers, primary buttons, links |
| `brand/primary-pressed` | #082C45 | #9CC6E3 | Pressed/hover |
| `accent/customer` | #0E7C66 insurance teal | #4FD1B5 | Customer-portal highlights, success-adjacent actions |
| `accent/partner` | #275D8C steel blue | #6FA8DC | Partner-portal highlights |
| `accent/ops` | #4A4E69 slate | #9A9EC2 | Workbench highlights |
| `accent/admin` | #5B3E8C governed purple | #B39DDB | Control-console highlights — "you are changing the system" |
| `status/good` | #1E7A46 | #57C784 | Paid, approved, within SLA |
| `status/warning` | #B7791F | #E5B567 | Clock under 25% remaining, pending items |
| `status/critical` | #B3362B | #E8766B | Breach, rejection recommended, failed payment |
| `status/info` | #2F6DAE | #82B1E0 | Neutral updates |
| `money/positive` | #1E7A46 | #57C784 | Amount payable |
| `money/deduction` | #8C4A2F | #D99A7E | Deducted lines — distinct from "error red": a deduction is explained, not alarming |
| `surface/page` | #F7F8FA | #14161A | Background |
| `surface/card` | #FFFFFF | #1D2026 | Cards, tables |
| `text/primary` | #1A1D21 | #ECEEF1 | Body |
| `text/secondary` | #5A6470 | #9BA3AE | Captions, timestamps |
| `border/default` | #D8DDE3 | #333842 | Dividers, inputs |
| `security/verified` | #0E7C66 + lock glyph | same | Verified payee, verified device, signed documents |

Rules: colour is meaning — the status palette is reserved for state and never used decoratively; red appears only for breaches and failures, never for deductions or ordinary emphasis, because a settlement sheet full of red reads as punishment; one accent per surface; every pair above passes WCAG AA contrast on its surface.

### 21.2 Typography, spacing, components

- **Type:** a high-legibility UI family with strong Devanagari and regional-script companions (for example Inter + Noto Sans family). Scale 12/14/16/20/24/32; numbers in tables use tabular figures so amounts align; money always with the ₹ symbol, Indian digit grouping (1,00,000), and never truncated.
- **Spacing and shape:** 8-point grid, 8px radius on cards and inputs, 1px borders over shadows; density toggle on the workbench (comfortable for customers, compact for operations).
- **Component library (one set, four themes):** status chip, promise-clock (countdown ring with absolute time on hover), timeline, document card with per-document state, line-item adjudication grid, deduction row (amount + reason + clause link), masked field with logged reveal, maker-checker diff panel, consent toggle with timestamp, offer card with "why am I seeing this", queue row with SLA colour rail, kill-switch confirm (type-to-confirm), empty states that explain the happy path, and skeleton loaders everywhere data is fetched.
- **Motion:** 150–200ms ease transitions only; the single deliberate animation is the promise clock tick and the timeline step completing — movement means progress, nothing else moves.

### 21.3 Trust and "sense of security" patterns

These are product features, not decoration; each maps to a control in section 12.

| Pattern | Where | What it signals |
| --- | --- | --- |
| Verified-payee card: bank name, masked account, name-match tick, "verified on ‹date›" | C12, O5, P11 | Money goes to the right person (12.3) |
| Cooling-off badge on any recently changed contact or account | C12, O5 | Changes are watched (12.2) |
| "We will never ask for your OTP or card PIN" strip on login and payment pages | C1, C10 | Anti-phishing education |
| Last login + device list with one-tap sign-out-everywhere | C15 | The customer controls access |
| Named human on every claim and every adverse letter | C5, C8 | Accountability (10.2) |
| Timestamped audit line under every status ("moved to assessment, 14:32, by rule STP-7") | C5, O2 | Nothing happens silently |
| Lock icon + reveal-with-reason on masked fields | O2, P-pages | Staff access is logged (5.3) |
| Session-expiry warning with save-draft, not data loss | All | The system is careful with work |
| Document receipt: hash + "received 14:02" per upload | C6 | Upload once, provably |
| Compliance footer: IRDAI registration, grievance ladder, ombudsman link | Customer pages | Regulated and accountable |
| Payment pages visibly served by the authorised payment partner | C10 | Card data never touches the portal (12.3) |

### 21.4 Feels-like-a-product polish checklist

Onboarding tour per role on first login; global search (claim, policy, person) with permission-filtered results; keyboard-first workbench (j/k queue walk, enter to open, a to approve within limit); undo where reversible and type-to-confirm where not; offline banner with queued actions; print-perfect PDFs for settlement sheets and approvals; branded WhatsApp/SMS/email templates that match the portal's voice; language switch that changes everything including dates and numerals; and a status page admins can show when something is down. Voice and tone: plain sentences, no jargon ("we paid ₹18,400 of ₹21,000; here is why" — never "claim adjudicated as per policy T&C").

### 21.5 White-label readiness

Every colour, logo, font, product name and template string is a tenant-level token, so the same build can carry the client's brand (or a second brand later) without code changes — the design system is configuration, which also keeps the demo re-skinnable for different prospects in minutes.

## 22. The admin user and control console, in depth

Admin is not one superuser. It is a family of narrow, heavily audited roles (section 5.2) whose shared property is that their changes affect everyone else's behaviour — so every admin action is drafted, second-approved, effective-dated, reversible and logged. No admin role can read claim content by default: operating the system and seeing its data are separate privileges.

### 22.1 Admin roles and their boundaries

| Admin role | Can | Cannot |
| --- | --- | --- |
| User administrator | Create/disable users, assign roles and attributes, set authority limits from the approved delegation matrix, run access reviews | Approve their own grant; raise anyone's limit above the matrix; see claim or medical content |
| Product / rules configurator | Author rule sets, document checklists, SLA definitions, reason codes; run shadow tests; schedule effective dates | Publish without a second approver; edit a rule version already in force (new version only) |
| Threshold owner (risk) | Tune STP caps, confidence cut-offs, fraud bands, velocity limits | Exceed board-approved outer bounds coded as guardrails on the guardrails |
| Template & campaign admin | Manage message templates, languages, cadences, offer catalogues | Send anything without compliance approval state = approved |
| Network administrator | Empanel, suspend and de-list hospitals/garages/surveyors, maintain rate cards | Change a partner's bank details without verification + second approval |
| Model owner | Register, promote, roll back models; set shadow mode; acknowledge drift alerts | Push a model that lacks a validation report; disable decision logging |
| Integration/system admin | Manage connections, keys (in the vault), webhooks, environments, feature flags, catastrophe-mode switch | Read message payloads containing personal data in plain form |
| Security administrator | Sessions, MFA policy, IP rules, break-glass approvals, incident runbook | Grant themselves business roles (separation enforced) |
| Compliance / auditor | Read everything incl. audit trail, decision logs, committee minutes; export regulator returns | Change anything |

### 22.2 The lifecycle every admin change follows

1. **Draft** — change captured with a reason and a diff view of before/after.
2. **Test** — rules and thresholds replay against the last N days of real decisions; the diff report ("would have changed 214 of 18,000 outcomes, ₹X impact") attaches to the draft.
3. **Approve** — a different person in the approving role signs off; conflicts (author = approver) are blocked.
4. **Schedule** — effective date/time; emergency "now" requires the security admin as a third eye.
5. **Live** — the version stamps every decision it touches (9.1), so any claim can be replayed against the exact configuration that decided it.
6. **Roll back** — one click restores the prior version; the rollback is itself a versioned, approved change.

### 22.3 What the console must make easy (because someone will do it monthly)

- Clone a product's checklist and rules to launch a variant.
- Add a language to all templates and see translation coverage per template.
- Raise the STP cap by ₹5,000 and see the replay impact before approving.
- Declare a catastrophe: pick region + perils, and the relaxed checklist, surge queues and daily regulator report switch on together.
- Answer an IRDAI query: one search in the audit explorer returns the claim's full history, every viewer, every decision version, exportable as a signed PDF.
- Quarterly access certification: managers get a list of their people's entitlements to confirm or revoke; unconfirmed access expires by itself.

### 22.4 Admin telemetry

The console's own dashboard watches the watchers: configuration changes per week with approval latency, rules awaiting approval past 7 days, emergency changes this quarter (target: rare), break-glass uses and their reviews, kill-switch activations, drift alerts unacknowledged, and access reviews overdue. These numbers go to the quarterly governance pack automatically — the same evidence the 2025 fraud framework and the 2026 cyber guidelines expect boards to see.

## 23. Technology stack, libraries and build concepts

A reference stack, chosen for team availability in India, managed-service maturity and fit to the requirements above. Each row names a primary pick and a credible alternative; the architecture does not depend on any single vendor. Treat picks as defaults to confirm against the client's estate and group standards.

### 23.1 Frontend

| Concern | Pick | Alternative | Why |
| --- | --- | --- | --- |
| Web framework | React + TypeScript on Next.js | Angular | One skill set across all four front doors; server rendering for the customer web's low-end-device performance |
| Component base | shadcn/ui + Radix primitives themed by the section 21 tokens | Ant Design (strong tables for the workbench) | Token-first theming gives the four-accent system and white-labelling cheaply |
| State/data | TanStack Query + lightweight store (Zustand) | Redux Toolkit | Server-cache model fits an event-updated UI |
| Real-time | WebSocket/SSE client over the event stream | Polling fallback | The section 19 "ripple" effect |
| Forms/validation | React Hook Form + Zod schemas shared with the API | — | One validation source for C4's adaptive wizard |
| Tables/grids | TanStack Table (+ AG Grid where editing is heavy, O3) | — | Line-item adjudication needs spreadsheet-grade editing |
| Charts | Apache ECharts | Recharts | Dashboards 6.12/7.12 at volume |
| i18n | i18next with ICU messages; Noto fonts | — | Regional languages incl. plural/number rules |
| Mobile app | React Native (shared TS, native camera/biometrics modules) | Flutter | Guided capture, passkeys, offline drafts |
| Camera/upload | Native capture + on-device compression; resumable uploads (tus protocol) | — | 6.2's low-bandwidth and provenance needs |
| Accessibility | Radix semantics + axe-core in CI; screen-reader test scripts | — | Section 13 and the 2025 Supreme Court directions |

### 23.2 Backend and platform

| Concern | Pick | Alternative | Why |
| --- | --- | --- | --- |
| Services | Java Spring Boot (money paths) + Node.js NestJS (experience APIs) | All-Java | Spring's maturity for transactional money code; Node speed for BFFs |
| API style | REST + OpenAPI per front door (BFF pattern); internal gRPC | GraphQL for the workbench | Partner APIs need plain, versioned REST (11) |
| Workflow engine | Temporal (long-running claim sagas, timers, retries) | Camunda 8 (where BPMN visibility for business is wanted) | 90-day renewals and 15-day survey clocks are durable timers, not cron |
| Rules engine | GoRules/ZEN or Drools, rules authored as decision tables in A2 | OPA for access policy specifically | Versioned, testable, business-editable rules (10.3) |
| Authorisation | Cerbos or OPA sidecar evaluating role + attributes per request | Casbin | The RBAC+ABAC model of 5.3 as policy-as-code |
| Identity | Keycloak (staff/partner SSO, OIDC, FIDO2) + customer auth service | Auth0/Okta | Passkeys, step-up, device binding (12.2) |
| Events | Kafka (outbox pattern from each service) | NATS | The one event stream of 19.5; feeds analytics and C2R signals |
| Datastores | PostgreSQL (system of engagement), S3-compatible object store with Object Lock for documents/audit WORM, Redis cache, OpenSearch for search/logs | — | 9.1's never-overwrite and 12.2's tamper-evident logs |
| Money integrity | Double-entry ledger tables + event sourcing on financial transactions; idempotency keys end-to-end | A ledger service | 6.10 and 12.3 |
| Documents/OCR | Azure AI Document Intelligence (client's stated direction) behind an extraction-gateway abstraction; per-field confidence contract | Google Document AI / AWS Textract | 3.5's benchmark caution — the gateway lets engines be swapped and A/B'd |
| Virus/CDR | ClamAV + content-disarm for office/PDF | Commercial CDR | 12.2 file-upload controls |
| ML platform | Python, XGBoost/LightGBM + scikit-learn; MLflow registry; Feast feature store; FastAPI serving; Evidently drift monitoring | SageMaker/Vertex managed | 10.1's scoring models with 10.2's monitoring |
| Fraud graph | Neo4j or TigerGraph for network analytics | PostgreSQL + pgRouting at small scale | 6.7 layer 3 |
| GenAI assistant | Claude API (claude-sonnet-5-5 for the assistant/copilot; claude-haiku-5-5 for classification), RAG over policy wording + claim record via pgvector; guardrail layer (PII redaction, injection filters, grounding checks, refusal rules) | Self-hosted model where data residency demands | 6.11 and 10.2's LLM guardrails; models via an India-region endpoint |
| Observability | OpenTelemetry → Grafana/Tempo/Loki + Prometheus; business SLAs as first-class metrics | Datadog | 13's tracing and the SLA engine share instrumentation |
| Infra | Kubernetes on an India-region, MeitY-empanelled cloud; IaC with Terraform; blue-green deploys; secrets in Vault/KMS+HSM | — | 12.1 residency, 13 DR |

### 23.3 Integration picks (India rails)

| Rail | Pick | Notes |
| --- | --- | --- |
| Payments in | RBI-authorised aggregator (Razorpay / Cashfree / PayU): hosted fields, UPI, UPI AutoPay mandates, Bima-ASBA one-time mandate | Portal stays out of PCI card scope (12.3) |
| Payouts | Bank/aggregator payout APIs with beneficiary name validation + test-credit verification (Cashfree Payouts, bank H2H) | Idempotent instruction IDs; webhook status |
| KYC/identity | CKYC fetch, Aadhaar e-KYC/offline XML, video-KYC vendor (HyperVerge/Signzy class), DigiLocker pull/push | Accessibility alternatives per the 2025 SC directions |
| Health rail | NHCX/FHIR gateway (HL7 FHIR R4 claim profiles) + ABHA linking, with portal/email fallback during transition | 11's dual-rail rule |
| Vehicle | VAHAN/Sarathi lookups via authorised providers | RC, financier interest, licence validity |
| Registry/fraud | IIB feeds (claims history, blacklists) per the 2025 fraud framework | Batch + alert ingestion |
| Messaging | WhatsApp Business Platform via a BSP (Gupshup/Karix class), DLT-registered SMS (MSG91/Kaleyra class), email (SES/SendGrid), 1600-series voice via cloud telephony (Exotel/Ozonetel class) | Consent ledger decides channel; templates from A4 |
| e-Policy | Insurance repository/e-Insurance Account push; signed PDFs (PKI, eSign) | QR-verifiable policy documents (counters the forged-policy problem in 4.1) |

### 23.4 Concepts the build must respect

- **Event-driven core:** every state change is an event on the stream (outbox pattern, exactly-once consumers); portals subscribe, analytics consumes, the audit trail is a projection — the same facts everywhere (19.5).
- **Saga over distributed transaction:** claim settlement (approve → verify payee → instruct → confirm → close) is a Temporal saga with compensation steps; no two-phase commits across core, bank and ledger.
- **CQRS where it pays:** write models guard invariants (authority, status transitions); read models serve the 360 screens and dashboards without locking the writers.
- **Versioned everything:** rules, thresholds, templates, models and policy wordings are immutable versions; a decision stores the version IDs that produced it (22.2).
- **Contract-first APIs:** OpenAPI specs are the deliverable partner integrators get; consumer-driven contract tests keep TPA/hospital integrations honest.
- **Privacy by construction:** personal fields are tagged in schemas; masking, retention and export controls derive from tags, not per-screen code (5.3, 12.1).
- **Testability of money:** golden-file tests for the calculation engine (every tariff, sub-limit, depreciation case); replay harness that re-runs historical claims against a draft rule set (22.2's diff report).
- **Demo mode as a first-class environment:** seeded data pack (18.5), mock adapters for every external rail with realistic latencies and failure toggles, and a time-travel control to move clocks — the demo shows SLA breaches and escalations without waiting an hour.

### 23.5 Build-vs-buy line

Buy (or reuse): identity, payments, OCR, messaging, video-KYC, virus scanning, observability. Build: the claim/renewal workflow, coverage sheet and calculation engines, adjudication UI, partner portals, C2R intelligence, control console — they are the product. Evaluate: fraud scoring (vendor models from section 3 accelerate cold start; keep the feedback loop and thresholds in-house so the capability compounds).

## 24. Sources and method

Research was conducted on 4 December 2026 across insurer and vendor sites, regulator coverage, trade press, consulting publications and research papers. Key sources are linked inline throughout sections 3, 4 and 12. Notes on reliability:

- **Insurer figures** (settlement times, automation rates) are self-reported marketing or company disclosures, not audited. The most credible public benchmark is [Go Digit's Transparency Report 14](https://www.godigit.com/digest/reports/transparency-report-14) (FY2025-26).
- **Survey statistics** ([LocalCircles](https://www.businesstoday.in/personal-finance/insurance/story/insurance-claims-over-50-health-cover-claims-faced-rejection-or-partial-approval-says-survey-459394-2025-01-02), [Hansa CuES](https://www.medianews4u.com/health-insurance-adoption-grows-but-customer-experience-nps-drops-to-50-hansa-research/)) are self-selected samples; different press reports split the same survey differently. Use as directional evidence.
- **Regulatory numbers** in section 12 come from law-firm and Big Four summaries ([Tuli & Co via Legal 500](https://www.legal500.com/intelligence/india/insurance/irdai%27s-update-on-turnaround-times-for-insurance-companies), [Cyril Amarchand](https://corporate.cyrilamarchandblogs.com/2026/06/amended-cyber-security-guidelines-for-insurance-sector-key-amendments-and-what-they-mean-for-regulated-entities/), [KPMG](https://kpmg.com/in/en/insights/2026/01/firstnotes-sabka-bima-sabki-raksha.html), [Grant Thornton](https://www.grantthornton.in/globalassets/1.-member-firms/india/assets/pdfs/newsletters/2026/insurance-insights-january-july-2026.pdf)) and the [RBI's own notifications](https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=13374); the IRDAI primary circular PDFs could not be opened during research. **Every deadline and threshold must be re-verified against the primary circular text before it is coded into the SLA engine.**
- **Platform patterns** come from vendor documentation ([Guidewire](https://docs.guidewire.com/cloud/is/202603/cloudapibf/cloudAPI/Framework/users-and-groups/c_authority_limit_profiles_ClaimCenter.html), [ServiceNow](https://www.servicenow.com/docs/r/de-DE/financial-services-operations/insurance-claims/personal-lines-claims-workflows.html), [Appian](https://docs.appian.com/suite/help/26.9/cc-26.6.2.1/cc-permissions.html), [Medi Assist](https://mediassist.in/products/matrix/)).
- **Research papers:** [InsClaimBench](https://arxiv.org/abs/2610.09671) (LLMs in claims), [CarDD](https://arxiv.org/pdf/2211.00945) (vehicle damage CV), [uplift modelling in insurance retention](https://arxiv.org/pdf/1911.12474), [lapse management with customer value](https://ar5iv.labs.arxiv.org/html/2307.06651), fraud-detection reviews ([graph methods](https://arxiv.org/abs/2510.05676), [imbalance](https://www.mdpi.com/2076-3417/15/21/11787)).
- **Known unknowns:** Bima Sugam's transactional status as of December 2026 is unconfirmed; the national health exchange's current adoption count is unknown (latest official figure July 2024); no India study quantifies claimant-vs-non-claimant renewal rates — the portal should measure it (16.2).
- Reddit could not be accessed during research; customer-voice evidence comes from surveys and press-covered social posts instead.

The full research notes (five files, \~1,500 lines with per-claim source URLs and evidence grades) are kept with this session's files and can be shared on request.
