[← 2. Source requirement coverage and gap analysis](02-source-requirement-coverage-and.md) · [Index](../README.md) · [4. The problems this portal solves →](04-the-problems-this-portal.md)

# 3. Market research: what exists today

Indian insurers already offer app and WhatsApp claim registration, photo-based settlement of small motor claims and in-app tracking. The open ground is transparency on deductions and timelines, renewal experience, partner tooling and governed AI. Most figures below are reported by the insurers or vendors themselves and are not independently audited.

## 3.1 Features in comparable customer portals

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

## 3.2 Where the market is weak

Public sources showed little or nothing in these areas; absence of evidence is not proof that no one does it.

- **Renewals:** no insurer was found describing reminder cadence, a premium-change explanation, one-click renewal or auto-renew on a recurring mandate.
- **Deductions:** no portal was found that itemises partial approvals with reasons at the moment they happen.
- **Payout:** all sources cite bank transfer; none advertises instant payout with a visible reference.
- **Garages and surveyors:** no public description of a garage portal with digital estimates and payment status; surveyor app evidence dates from about 2015.
- **Languages and voice:** regional-language support is evidenced only on websites; no voice claim registration was found.
- **Escalation:** the regulator's complaint portal does not escalate automatically to the ombudsman, and no insurer portal was found that guides the customer through it.
- **Reliability:** app reviews for some large health insurers cite login and one-time-code failures and uploads that must be repeated by email.

## 3.3 Back-office platforms: patterns to adopt

- **Authority limits** are implemented the same way in [Guidewire ClaimCenter](https://docs.guidewire.com/cloud/is/202603/cloudapibf/cloudAPI/Framework/users-and-groups/c_authority_limit_profiles_ClaimCenter.html), [ServiceNow](https://www.servicenow.com/docs/r/de-DE/financial-services-operations/insurance-claims/personal-lines-claims-workflows.html), [Appian](https://docs.appian.com/suite/help/26.9/cc-26.6.2.1/cc-permissions.html) and [BriteCore](https://help.britecore.com/hc/en-us/articles/26408656203795-Authority-Limit-in-Claims): a limit type and amount per user or role, checked when a reserve or payment is created, with escalation above it. Section 5.4 follows this pattern.
- **Assignment** in Guidewire supports [three modes](https://docs.guidewire.com/cloud/is/202603/cloudapibf/cloudAPI/ClaimCenter/fnol/claims/c_assigning-claims.html): rule-based, manual, and re-running the rules when facts change. Section 6.5 requires all three.
- **One financial model** for reserves, payments and recoveries, with coverage limits checked before any reserve or payment.
- **Indian health platforms** such as [Medi Assist MAtrix](https://mediassist.in/products/matrix/) add hospital tariff configuration, fraud and waste scoring, and health-exchange connectivity that global motor and property suites lack. A combined general and health insurer needs both families.

## 3.4 Measured results from deployments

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

## 3.5 What research says, and the design rule it leads to

| Finding | Design rule in this document |
| --- | --- |
| Document AI is much weaker on line items and handwriting than on header fields. One benchmark saw accuracy fall from 83.8% to 68.1% when [invoice tables](https://hackernoon.com/can-your-llm-handle-an-invoice-i-tested-5heres-the-truth) were included; the best models struggled to exceed 95% on [handwritten forms](https://hackernoon.com/handwriting-vs-ai-real-performance-of-ai-on-handwritten-documents). | Confidence per field, stricter review for bill lines, and a test on the client's own documents before setting thresholds (6.2). |
| Language models judged single policy rules correctly 95.5% of the time but got both decision and amount right in only 47.5–73.2% of cases ([InsClaimBench](https://arxiv.org/abs/2610.09671), 2026). | Rules and calculation engines compute amounts. Language models extract facts and explain; they do not decide (10). |
| Photo-based motor estimating reached only a small share of claims years after launch, even with [wide insurer sign-up](https://www.repairerdrivennews.com/2022/08/10/success-of-cccs-photo-based-estimating-service-to-lead-to-more-ai-products-ceo-tells-investors/). Public [damage datasets](https://arxiv.org/pdf/2211.00945) remain hard for current models. | Conservative fast-lane targets for motor; AI estimate is advisory (6.8). |
| Fraud vendors quote "hit rate" (alerts accepted for investigation, [about 69–80%](https://www.gooddata.com/resources/files/shift-case-study-compressed_1.pdf)), which is not proven fraud. Research names scarce labels, class imbalance and drift as persistent problems. | Define hit rate, proven-fraud rate and false-positive rate separately; capture investigator outcomes as labels (6.7). |
| Retention spend works best when targeted by [expected gain](https://arxiv.org/pdf/1911.12474) and [customer value](https://ar5iv.labs.arxiv.org/html/2307.06651), not by lapse probability alone. | Rank by premium at stake times expected uplift; keep a control group (7.1, 7.8). |
| When every claim step was very easy, 86% of US claimants said they would definitely renew, against 41% when none was ([J.D. Power](https://www.jdpower.com/business/press-releases/2023-us-claims-digital-experience-study), 2023). Among dissatisfied claimants, 30% had switched insurer within two years ([Accenture](https://newsroom.accenture.com/news/2022/poor-claims-experiences-could-put-up-to-170b-of-global-insurance-premiums-at-risk-by-2027-according-to-new-accenture-research), 2022). | Claim experience drives the renewal treatment (8). These are stated-intent surveys from outside India; the portal should measure the real effect. |
| Insurers gave adequate digital status updates only 22% of the time ([J.D. Power](https://www.jdpower.com/business/press-releases/2025-us-claims-digital-experience-study/), 2025). | A proactive message at every status change (6.11). |

## 3.6 Failures to learn from

- **Algorithmic denial lawsuits.** US cases against [UnitedHealth](https://www.beckerspayer.com/payer/judge-allows-lawsuit-over-unitedhealth-medicare-advantage-ai-denials-to-move-forward.html) and [Cigna](https://www.nfp.com/insights/court-allows-lawsuit-over-ai-use-in-benefit-denials-to-proceed/) allege claims were denied by algorithm with little human review. Both are unresolved allegations, but they show the exposure. Rule: automation never issues an adverse decision.
- **Staff experience.** Adjusters [report](https://www.techspot.com/news/113688-claims-adjusters-ai-making-insurance-process-harder-not.html) AI misclassifying claims and writing faulty summaries that customers blame on them. Rule: every AI output shows its sources and is easy to correct.
- **Provider trust.** In 2025 Indian hospital bodies [threatened to suspend cashless service](https://scanx.trade/stock-market-news/stocks/ahpi-warns-of-potential-suspension-of-cashless-services-for-star-health-insurance-policyholders/19226427) for some insurers over tariffs, late payment and deductions after approval. Rule: the hospital portal shows a binding approval record and payment status.
- **Regulatory direction.** India's insurance regulator formed an [AI governance working group](https://www.insurancebusinessmag.com/asia/news/technology/indias-insurance-regulator-steps-in-to-govern-ai-adoption-579846.aspx) covering claims in June 2026. Rule: build model inventory, decision logs and explanations from the start (10).

---

[← 2. Source requirement coverage and gap analysis](02-source-requirement-coverage-and.md) · [Index](../README.md) · [4. The problems this portal solves →](04-the-problems-this-portal.md)
