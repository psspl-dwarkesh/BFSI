# Comparable insurer / insurtech portals and apps: claims and renewal feature inventory (India first, then global), as of Dec 2026

Reading notes for the report writer:
- Evidence grade is marked on each finding: **[F]** = I fetched and read the page itself; **[S]** = taken from a search-result extract of that page (page not opened in full, treat wording and numbers as needing a spot check before publication).
- Three primary pages refused automated fetch (HTTP 403): ICICI Lombard `il-takecare-app`, Star Health `claims-dashboard`, Star Health `star-atom-portal`. Facts about them are [S] only.
- "Bajaj Allianz General" now trades as **Bajaj General Insurance** (site moved to bajajgeneralinsurance.com; old bajajallianz.com URLs 301-redirect there). The customer app is still listed in stores as "Caringly Yours" but the insurer's own page calls it the "Bajaj General App".
- Almost every turnaround figure below is insurer-self-reported marketing or self-published disclosure. None was independently audited in the sources I found.

---

## Q1. What claims features do leading Indian insurers / insurtechs offer digitally?

### Takeaway
The Indian "table stakes" set is: app/web/WhatsApp FNOL, photo or video self-inspection for small motor claims with an on-screen settlement offer paid by NEFT (thresholds cluster at Rs 20,000-30,000), cashless network locator, in-app status tracking, and small-ticket health reimbursement by photo upload. The differentiator in 2026 is published speed data: Digit publishes minute-level cashless and motor approval distributions, Niva Bupa and Navi advertise 20-30 minute cashless pre-auth, and Star Health is moving cashless adjudication to AI straight-through processing.

### Cited Findings

**ICICI Lombard (IL TakeCare app, InstaSpect, AI cashless)**
- [S] InstaSpect is a live-video motor claim inspection inside the app that removes the physical surveyor visit; "instant approval" is conditional on policy terms and type of loss — [ICICI Lombard InstaSpect blog](https://www.icicilombard.com/blog/car-insurance/car/instaspect-instant-claim-approval)
- [S] Self-inspection for damage assessment has crossed 1 million motor claim approvals (article date not shown in extract) — [Autocar Professional](https://www.autocarpro.in/news-national/icici-lombards-selfinspection-for-damage-assessment-sees-over-a-million-settlements-78710)
- [S] Health cashless: AI evaluates admissibility and a deep-learning module proposes the approved amount; the 2018 launch target was to authorise cashless claims in 60-90 seconds (2018 figure; the insurer's blog carries an "information may be outdated" disclaimer) — [ICICI Lombard AI claim blog](https://www.icicilombard.com/health-insurance/blogs/ai-based-claim-settlement); [Business Standard, Sep 2018](https://www.business-standard.com/article/companies/icici-lombard-aims-to-better-processing-of-insurance-claims-with-ai-118091500786_1.html)
- [S] IL TakeCare app: claim intimation, real-time claim status tracking, cashless garage list (the garage search is described for motor policies), ambulance call and nearest network hospital finder, online renewal — [App Store listing](https://apps.apple.com/in/app/id1462026635); [ICICI Lombard cashless garage blog](https://www.icicilombard.com/blogs/car-insurance/car/how-to-find-cashless-network-garages-in-il-takecare-app)
- [S] Vendor case study claims claim processing time cut by 50%, from 20 minutes to under 10 minutes (Microsoft promotional material, not verified against filings) — [Microsoft AI First Movers](https://www.microsoft.com/en-in/aifirstmovers/FY26ICICI)
- [S] Directors' report states AI/ML/RPA are used in claims and that 3.2 million claims were processed in FY2025 vs 2.9 million in FY2024 (surfaced via search of the directors' report; the annual report PDF itself was not opened) — [ICICI Lombard FY2025 annual report](https://www.icicilombard.com/docs/default-source/financial-information/annual-report-fy2025.pdf)

**Bajaj General (formerly Bajaj Allianz): Caringly Yours / Bajaj General App, Motor OTS, Health CDC**
- [F] Motor OTS (On-The-Spot) for cars: settle claims "up to INR 30,000 in 20 minutes*" in the app. Flow: register/login, enter policy and accident details, receive claim number by SMS, fill digital claim form and NEFT details, upload multi-angle photos of damaged parts plus RC and driving licence, receive SMS with proposed amount, tap link to agree or disagree; agree = bank credit, disagree = claims team callback. Asterisk conditions are not explained on the page; two-wheeler limit not stated; no volume statistics published — [Bajaj General Motor OTS page](https://www.bajajgeneralinsurance.com/motor-insurance/ots-car-insurance-claim-process.html)
- [S] An older Bajaj page gives the OTS cap as INR 20,000, so the limit appears to have been raised to 30,000 (date of change not found) — [Bajaj eco-assure page](https://bajajallianz.com/motor-insurance/eco-assure.html)
- [S] Health CDC (Claim by Direct Click): app-based reimbursement for health claims up to Rs 20,000 by registering the claim and uploading document photos; "confirmation within a few hours". Pages are older/undated, so the current cap is unconfirmed — [Bajaj Health CDC blog](https://www.bajajgeneralinsurance.com/blog/health-insurance-articles/health-insurance-claim-by-direct-click.html); [Health CDC benefit page](https://bajajallianz.com/general-insurance-features/health-insurance/health-cdc-benefit.html)

**ACKO**
- [F] App-first motor claim: register in app, upload DL, RC and damage photos, track status in app. Cashless at any garage the customer chooses if it is GST registered; if the garage will not do cashless, ACKO pays the bank account before the car is delivered (excluding depreciation and claim filing fees). Page claims "over 2 lakh claims", 95% claim settlement ratio, and over 70% of claimants recommend ACKO — [ACKO motor claim process](https://www.acko.com/car-insurance/acko-motor-insurance-claim-process)
- [S] Minor damage (mirror, bumper dent, windscreen) can be settled instantly with money paid before the customer picks a repairer; doorstep pickup and repair at partner garages for cashless; "7-minute" fastest settlement on acko.com; major damage returned within 3 days per App Store listing; third-party page says instant claims within 2 hours — [ACKO motor claims](https://www.acko.com/motor-claims); [ACKO App Store](https://apps.apple.com/in/app/acko-insurance/id1621244359); [Coverfox on ACKO](https://www.coverfox.com/acko-general-insurance)
- [S] Settlement ratio figures conflict by source and year: 95% (ACKO claim page), 98% for FY2024-25 all lines (ACKO home footnote), 95.45% for 2021-22 (Bajaj Finserv) — [ACKO home](https://www.acko.com/gi); [Bajaj Finserv on ACKO](https://www.bajajfinserv.in/insurance/acko-insurance)
- [S] Health: 11,500+ network hospitals cited on ACKO site — [ACKO home](https://acko.com)

**Go Digit** (best published data set; all [F] from Transparency Report 14.0, FY2025-26)
- Health cashless pre-auth: about 6 in 10 approved within 20 minutes; 82.9% within 30 minutes; 1.9% took over 60 minutes — [Digit Transparency Report 14](https://www.godigit.com/digest/reports/transparency-report-14)
- Health cashless discharge: 86.4% within 90 minutes; 0.92% over 180 minutes — [Digit Transparency Report 14](https://www.godigit.com/digest/reports/transparency-report-14)
- Health reimbursement: 23% settled in under 1 day, 44% within 1 day including same day, 92% within a week, 8% over 7 days; repudiation rate 7.95% overall, 7.35% retail health — [Digit Transparency Report 14](https://www.godigit.com/digest/reports/transparency-report-14)
- Motor: FNOL-to-repair-approval averaged 15h 44m; 71% within 12 hours; fastest 5 minutes (car). AI validates about 750 private-car claims per day, saving 125+ hours/week of manual verification — [Digit Transparency Report 14](https://www.godigit.com/digest/reports/transparency-report-14)
- Travel: 75% of domestic non-medical travel claims processed through automation; 79% of those auto-triggered within 15 minutes — [Digit Transparency Report 14](https://www.godigit.com/digest/reports/transparency-report-14)
- Scale and service: 11.16 lakh claims processed, 10.52 lakh paid (Rs 5,523 crore); WhatsApp served 4.7 lakh customers and repeat calls after WhatsApp fell from 29% to 11%; 50,000+ outbound AI calls per month; first-time resolution 95% — [Digit Transparency Report 14](https://www.godigit.com/digest/reports/transparency-report-14)
- [S] Smartphone self-inspection (photo/video via a link, no app needed); Digit's blog says 93% of claims are approved within 24 hours of the video self-inspection (blog date unknown) — [Digit self-inspection blog](https://www.godigit.com/blog/smarter-inspection-process); [Digit car claims page](https://www.godigit.com/motor-insurance/car-insurance/claims)
- [S] Motor claim status tracking in the Digit app; separate "Digit Quick Scan" app exists in the App Store — [Digit claim tracking](https://www.godigit.com/motor-insurance/check-motor-claim-status-on-digit-app); [Digit Quick Scan](https://apps.apple.com/app/id1613484113)

**HDFC ERGO (Here app, WhatsApp bot)**
- [F] WhatsApp motor claim (number 8169 500 500): register claim, receive a WhatsApp link to upload inspection photos and complete a digital claim form, AI-enabled inspection assesses damage, insurer makes a settlement offer, customer accepts, amount transferred to bank account. Limit Rs 20,000, for minor damage such as dents and scratches. No timeframe or language support stated. Article 29 May 2024, updated 6 Nov 2024 — [Outlook Money](https://www.outlookmoney.com/personal-finance/insurance/know-how-to-get-your-instant-motor-claim-settlement-via-whatsapp)
- [S] "Here" app (launched Aug 2023) manages health, car, bike, travel, cyber and home policies; motor claims page advertises AI-enabled tools and a real-time claim tracker — [Here App Store](https://apps.apple.com/in/app/id1670377706); [Business Today, Aug 2023](https://www.businesstoday.in/personal-finance/news/story/hdfc-ergo-unveils-here-app-to-redefine-consumer-experience-393238-2023-08-08); [HDFC ERGO motor claims](https://www.hdfcergo.com/motor-insurance/claims)
- [S] Earlier "DIYMotorClaims": file minor-damage claims virtually by sharing photos through the app (older launch, date not captured) — [Autocar Professional](https://www.autocarpro.in/news-national/hdfc-ergo-introduces-virtual-claim-process-42910)
- [S] 2021 AI tool "IDEAS" for faster claims (older context) — [Telangana Today](https://telanganatoday.com/hdfc-ergo-to-use-ai-based-to-tools-for-faster-claims)

**Tata AIG**
- [S] App: link policies, initiate claim intimation, real-time claim updates, document status and settlement progress, network hospital and garage access — [Tata AIG mobile app](https://www.tataaig.com/tata-aig-mobile-app); [App Store](https://apps.apple.com/in/app/id1586595850)
- [S] Tata newsroom: 99% of policies and claims processed digitally, 82% of which are self-served (date not captured) — [Tata.com newsroom](https://www.tata.com/newsroom/business/tata-aig-digital-insurance)
- [S] No source promises instant health settlement in minutes; third-party claim-settlement ratios conflict (96.70%, 89% average 2022-25, 86.5% FY2021-22) — [Policybazaar Tata AIG CSR](https://policybazaar.com/insurance-companies/tata-aig-health-insurance/claim-settlement-ratio)

**Star Health**
- [S] Help page: emergency cashless scrutiny 2-4 hours; planned hospitalisation approval 1-2 working days — [Star Health cashless help](https://starhealth.in/help/internal/health-claim-cashless)
- [S] Claims page states 96% of cashless final approvals within 3 hours (page blocked to direct fetch) — [Star Health claims dashboard](https://www.starhealth.in/claims-dashboard)
- [S] WhatsApp service: send "Hi" to +91 95976 52225 to buy a policy, file a cashless claim, download documents and check claim status — [Free Press Journal](https://www.freepressjournal.in/amp/business/star-health-launches-whatsapp-services-to-provide-policy-claims-access-to-customers)
- [S] AI: about 20% of cashless claims are AI-handled today; target is over 50% within two years via straight-through systems; cashless is ~85% of claim value and ~70% of volume; AI spend rising from Rs 120 crore to Rs 200 crore by FY27 (reported March 2026) — [Angel One](https://www.angelone.in/news/market-updates/star-health-expects-most-cashless-claims-to-be-settled-by-ai-within-2-years); [Digital Health News](https://www.digitalhealthnews.com/star-health-targets-ai-driven-settlement-for-majority-of-cashless-claims)
- [S] Partnerships: Medi Assist AI-based claims platform; Amplify Health for claims intelligence (irregular billing, duplicates, unusual utilisation) — [PR Newswire](https://www.prnewswire.com/in/news-releases/star-health-insurance-partners-with-medi-assist-to-transform-claims-through-ai-and-digital-innovation-302492130.html); [ThePrint/ANI](https://theprint.in/ani-press-releases/star-health-and-amplify-health-partner-to-scale-ai-led-claims-intelligence-across-indias-largest-private-health-insurance-operations/2973967/)
- [S] App extras: AI Face Scan for remote health assessment; "Know Your Policy" summary — [Policybazaar news](https://www.policybazaar.com/health-insurance/general-info/news/star-health-launches-ai-face-scan-for-remote-health-assessment)

**Niva Bupa**
- [S] Homepage advertises 30-minute cashless claim processing with a footnote: pre-authorisation requests are processed within 30 minutes for active policies, subject to receipt of all documents; 10,400+ network hospitals; 91.6% claims settled — [Niva Bupa](https://www.nivabupa.com)
- [S] Its own article gives a looser range: pre-auth typically 2-6 hours, final discharge settlement another 4-8 hours (conflicts with the 30-minute headline) — [Niva Bupa article](https://www.nivabupa.com/health-insurance-articles/how-much-time-does-it-take-to-claim-health-insurance.html)
- [S] WhatsApp claim status ("Hi" to 9811956696 with claim reference) and helpline 1860-500-8888 (aggregator source) — [Ditto](https://joinditto.in/articles/health-insurance/niva-bupa-claim-status/)

**Care Health**
- [S] App has a Claim Status section; reimbursement claimants should get a status update within 7 days of registration via SMS, WhatsApp or email; helpline 1800-102-4488 (aggregator source) — [Ditto](https://joinditto.in/articles/health-insurance/care-health-insurance-claim-status/)

**Navi**
- [S] Product page: cashless claims approved within 20 minutes; hospital-bill refund (reimbursement) claims settled in 4 hours; policy purchase in 2 minutes — [Navi health policy](https://navi.com/insurance/health-insurance/navi-health-policy)
- [S] Motor: tie-up with GoMechanic and ReadyAssist for cashless claims (date not captured) — [Indian Television](https://indiantelevision.com/mam/navi-ties-up-with-gomechanic-readyassist-for-cashless-claims/)

**Policybazaar (aggregator claim assistance)**
- [S] Health: "24*7 claims assistance, in 30 mins guaranteed*" in 120+ cities; terms say this is reasonable assistance only and settlement remains the insurer's responsibility — [Policybazaar on-ground claim support](https://www.policybazaar.com/pblife/decoding-insurance/how-policybazaar-is-providing-on-ground-claim-support-for-health-insurance); [PB Assurance](https://www.policybazaar.com/health-insurance/general-info/articles/pb-assurance-mediclaims-made-easy)
- [S] Claim Samadhan Diwas: in-person event roughly every two months where rejected or disputed health claims are re-examined with insurers in real time; as of 16 May 2024, 4,000+ customers invited and Rs 24 crore of claims approved — [Claim Samadhan Diwas](https://www.policybazaar.com/health-insurance/claim-samadhan-diwas)
- [S] PB Care+ offers hospital coordination for planned hospitalisations; claims helpline 1800-258-5881; term on-ground support in 85+ cities — [PB Care+](https://www.policybazaar.com/health-insurance/pb-care-plus/); [PB dedicated claim assistance](https://www.policybazaar.com/term-insurance/policybazaar-dedicated-claim-assistance)

**PhonePe / Paytm (distribution apps)**
- [S] PhonePe: claims are routed to the insurer; the app shows COI and policy number and help pages tell users to contact the insurer; grievances via in-app "Contact PhonePe Support" with a ticket ID — [PhonePe claims help](https://cms.phonepe.com/en/myhelp/insurance/car-insurance/hidden-questions/filing-insurance-claims); [PhonePe grievance policy](https://www.phonepe.com/insurance/grievance-policy/app)
- [S] Paytm: "Make a Claim" button on the health policy page; 24x7 helpdesk for claim intimation; "Need Help" under the insurance order — [Paytm blog](https://paytm.com/blog/insurance/health-insurance/how-to-raise-claim-talk-to-doctor-paytm-app); [Paytm insurance contact](https://paytm.com/insurance-contact-us)

**Regulatory floor that every portal must meet**
- [S] IRDAI Master Circular on health insurance (29 May 2024): decide cashless authorisation immediately and within 1 hour of request; grant final discharge authorisation within 3 hours of the hospital's request; procedures in place by 31 July 2024 — [Business Today](https://www.businesstoday.in/personal-finance/insurance/story/health-insurance-irdai-sets-3-hour-time-limit-for-insurers-to-clear-cashless-claims-details-here-431354-2024-05-29); [Deloitte summary](https://www2.deloitte.com/content/dam/Deloitte/in/Documents/tax/in-tax-gbt-insurance-regulator-releases-new-guidelines-noexp.pdf)
- [S] NHCX (National Health Claims Exchange): the General Insurance Council chair said all insurers are on NHCX but hospital adoption is slow, with close to 1,000 hospitals live and 6,000+ registered (single interview, date not captured); hospitals get Rs 500 per claim or 10% of claim amount, whichever is lower, as an incentive — [Outlook Business](https://www.outlookbusiness.com/news/nhcx-gains-momentum-more-medical-insurers-joining-platform-for-efficient-claim-processing)

### Inferences
- Instant motor settlement in India is an "offer-and-accept" pattern (photos in, rupee offer by SMS/WhatsApp link, one-tap accept, NEFT out), not fully automatic payment. Thresholds seen: Bajaj OTS Rs 30,000 (car), HDFC ERGO WhatsApp Rs 20,000, Bajaj Health CDC Rs 20,000. A new portal that matches Rs 30,000 and adds UPI payout plus a published time distribution would be at or above the market.
- Digit's minute-level distributions (60% of pre-auths in 20 minutes, 86.4% of discharges in 90 minutes) are the most credible public benchmark and already beat the IRDAI 1-hour / 3-hour floor by a wide margin. "Exceeding" the market therefore means beating Digit's distribution, not just meeting IRDAI.
- Headline numbers and detailed pages often disagree inside the same insurer (Niva Bupa 30 minutes vs 2-6 hours; Star 2-4 hours vs 96% in 3 hours at discharge). Publishing a single auditable SLA dashboard is itself a differentiator.
- Aggregators (Policybazaar) compete on human claim advocacy rather than technology, which suggests customers value a named person at the hospital desk; an insurer portal can replicate this with an in-app "claim concierge" escalation.

### Gaps
- IL TakeCare's current feature list, download counts, and whether the 60-90 second AI cashless figure still holds: official page returned 403; no current official figure found.
- Bajaj Motor OTS two-wheeler limit, asterisk conditions on "20 minutes", and volumes: not on the page. The "OTS Digital Handbook" PDF exists but was not opened — [OTS handbook](https://www.bajajgeneralinsurance.com/download-documents/claim/motor/OTS_Digital-Handbook_R2.pdf)
- Health CDC current limit (pages citing Rs 20,000 are old or undated).
- ACKO health claim flow details and any rupee threshold for "instant" motor settlement: not found.
- Care Health cashless turnaround promise and app claim features: nothing beyond an aggregator page.
- A figure that surfaced in search for Star Health ("11 million app downloads and 63% automatic renewals") could not be tied to a specific source page; do not use without verification.
- Tata AIG, Navi, PhonePe and Paytm: only thin, mostly self-published or help-page material found. No evidence that PhonePe or Paytm settle claims themselves.
- Voice-bot FNOL in Indian languages: no insurer-specific evidence found (Digit reports outbound AI calls, not inbound voice FNOL).

---

## Q2. What do global benchmarks offer?

### Takeaway
Global leaders compete on three things: fully automated small claims paid in seconds (Lemonade), image-based motor assessment at national scale (Ping An, Tractable-powered carriers, US photo-estimate apps), and AI copilots or agent teams that keep a human approving the payout (Allianz, Zurich). J.D. Power data shows end-to-end digital journeys score highest, yet most claimants are still pushed offline and only about one in five gets adequate proactive status updates.

### Cited Findings

**Lemonade (US/EU)**
- [S] 2017: AI Jim paid a claim in 3 seconds after cross-checking the policy and running 18 anti-fraud algorithms; a 2-second claim was later recorded (June 2023 case) — [Claims Journal, Jan 2017](https://www.claimsjournal.com/news/east/2017/01/13/276202.htm); [FF News](https://ffnews.com/newsarticle/new-uk-record-insurance-company-lemonade-pays-claim-in-2-seconds/)
- [S] Share handled instantly: about 40% per Lemonade's own claims explainer; about 30% per a secondary source (the two differ; current figure unconfirmed). AI Jim escalates the rest to human handlers — [Lemonade insuropedia](https://www.lemonade.com/insuropedia/dictionary/insurance-claim/); [Lemonade blog](https://www.lemonade.com/blog/secret-behind-lemonades-instant-insurance/)
- [S] Efficiency: LAE ratio cut to 7% in Q3 2025 while claims volume rose more than 2.5x and the claims department shrank; Q1 2026 letter cites LAE ratios of about 4% from AI automation; Q2 2026 letter credits higher instant-claim rates in Pet and Renters — [Q3 2025 shareholder letter](https://www.lemonade.com/investor-relations-bo/wp-content/uploads/2025/11/LMND-Shareholder-Letter_Q3_25.pdf); [Q1 2026 letter](https://www.lemonade.com/investor-relations-bo/wp-content/uploads/docs/LMND-Shareholder-Letter-Q1-2026.pdf); [Q2 2026 letter](https://www.lemonade.com/investor-relations-bo/wp-content/uploads/docs/LMND-Shareholder-Letter-Q2-2026.pdf)
- [S] Criticism: commentators warned that the ease of the process could invite fraud; Lemonade does not disclose its fraud algorithms — [Post Online](https://www.postonline.co.uk/claims/2480208/blog-pop-goes-the-bad-rep-how-lemonade-and-ai-are-putting-the-fizz-in-insurance-claims)

**Ping An (China)**
- [S] "Superfast Onsite Investigation" launched 2017: customer sends photos and gets a repair estimate in three minutes or less — [Fortune](https://fortune.com/longform/ping-an-big-data/)
- [S] 2019: smart scheduling delivered surveying within 5-10 minutes for 95.5% of daytime accident cases; 30% of cases used AI image recognition for loss assessment; a credit-based smart auto claim solution was launched — [Ping An, 2019](https://group.pingan.com/media/news/News-2019/Ping-An-Unveils-Credit-Based-Smart-Auto-Claim-Solution.html)
- [S] 2025 company material: image-based assessment cuts processing from hours to minutes; P&C app settles accident claims in as little as two minutes; catastrophe "streamlined claims" waive proof of accident/weather event and on-site inspection — [Ping An perspectives 2025](https://group.pingan.com/media/perspectives/2025/driving-innovation-with-generative-ai.html); [Ping An hailstorm release 2025](https://group.pingan.com/media/news/2025/pingans-eaglex-risk-mitigation-platform-provides-early-warning-of-beijing-hailstorm.html)

**Allianz**
- [F] Insurance Copilot (generative AI, built by Allianz Technology): launched 2024 for motor claims in Austria, later property; summarises claim and contract data, analyses documents and images against policy terms, flags discrepancies versus invoices, drafts emails; human-in-the-loop for coverage and payout decisions; health claims still in development because scanned documents are hard; no turnaround or automation percentages published (5 Feb 2025) — [Allianz](https://www.allianz.com/en/mediacenter/news/articles/250205-smarter-claims-management-smoother-settlements.html)
- [S] "Nemo" (Nov 2025): seven specialised AI agents handle food-spoilage claims from customer photo to settlement, with a human authorising the payout; "Allianz Claims Hub" gives clients and brokers digital claim tracking and analytics — [Insurance Business](https://www.insurancebusinessmag.com/uk/news/technology/allianz-claims-top-spot-as-gap-between-insurers-opens-up-over-successful-ai-competitive-advantage-579110.aspx)

**Zurich**
- [S] UK property claims with Sprout.ai: settlement time cut from multiple days to a few hours / under 24 hours; near-instant motor liability assessment lets Zurich contact claimants within minutes; agentic AI property claims system scheduled for production — [Insurance Times](https://www.insurancetimes.co.uk/news/zurich-cuts-property-claims-resolution-times-with-insurtech-ai-solution/1437110.article); [Post Online](https://www.postonline.co.uk/technology/7958014/zurich-to-deploy-agentic-ai-property-claims-system-in-q3)

**Aviva / AXA**
- [S] Aviva became the first major UK insurer to launch an app on ChatGPT (quotes, not claims) — [Insurance Business](https://www.insurancebusinessmag.com/uk/news/technology/allianz-claims-top-spot-as-gap-between-insurers-opens-up-over-successful-ai-competitive-advantage-579110.aspx)

**Tractable-powered insurers**
- [S] Three uses among US insurers: auditing human-written estimates, triage (repairable vs total loss), and full estimating — [Repairer Driven News, 2017](https://www.repairerdrivennews.com/2017/10/09/top-u-s-insurers-using-tractable-in-photo-estimating-ai-pilots/)
- [S] GEICO (2021) uses Tractable "AI Review" to double-check human estimates rather than write them; The Hartford uses Tractable photo-estimating AI at the front end; vendor says AI Review can cut eight days from cycle time — [Repairer Driven News, May 2021](https://www.repairerdrivennews.com/2021/05/27/geico-to-use-tractable-ai-to-double-check-estimates/); [IIReporter on The Hartford](https://iireporter.com/the-hartford-adopts-tractable-for-ai-driven-claims-processing/)
- [S] Other named users: Ageas UK (first UK insurer with end-to-end AI damage assessment and estimates), Admiral Seguros (Spain), Mitsui Sumitomo, Tokio Marine, Covea — [Tractable on Ageas](https://tractable.ai/ageas-is-first-uk-insurer-to-use-ai-to-create-end-to-end-car-damage-assessments-and-estimates/); [Fortune, Jun 2021](https://fortune.com/2021/06/16/tractable-unicorn-fundraise-insuretech-cars-to-property/)

**US photo-estimating apps**
- [S] Progressive Photo Estimate: eligible customers get an invitation code by text, take photos and a video in the app, receive an estimate, and can be paid the estimate less deductible if they choose not to repair — [Progressive](https://www.progressive.com/claims/faq/photo-estimate/)
- [S] State Farm: guided photo capture in the mobile app gives an initial estimate and payout "as early as 48 hours from submission"; limited to external, minor damage where the customer declined the Select Service repair programme; not available in Massachusetts or Rhode Island — [State Farm](https://www.statefarm.com/claims/file-a-claim/auto)
- [S] Root: file in the app with in-app photos (advertised as three minutes); payment by cheque or electronic transfer — [Root claims](https://www.joinroot.com/claims); [Money.com](https://money.com/how-to-file-car-accident-claim-via-insurance-apps)

**Oscar Health / Discovery Vitality**
- [S] Oscar app: plan and benefits access with AI support and "Oscar Unlocks" rewards (not in all markets); an older report described $1 per day for hitting a step goal (likely outdated) — [Oscar App Store](https://apps.apple.com/app/781584599); [Policygenius](https://www.policygenius.com/health-insurance/news/can-a-fitness-tracker-help-you-save-on-health-insurance/)
- [S] Discovery app: Vitality points, status and weekly Active Rewards goals redeemable in the Vitality Mall, plus claims and emergency assistance for Discovery Insure; App Store reviewers report points failing to sync — [Discovery App Store](https://apps.apple.com/za/app/discovery/id458077762?ls=1); [Vitality Active Rewards guide](https://www.discovery.co.za/wcm/discoverycoza/assets/vitality/benefit-rules/vitality-active-rewards-benefit-guide.pdf)

**Cross-industry benchmarks**
- [S] J.D. Power 2025 U.S. Claims Digital Experience Study: satisfaction is highest when the claim is managed digitally from FNOL through estimate and status updates, but most customers still go offline for key steps; insurers deliver adequate digital updates only 22% of the time — [J.D. Power 2025](https://www.jdpower.com/business/press-releases/2025-us-claims-digital-experience-study/)
- [S] J.D. Power 2026 study: overall digital claims satisfaction 710, up 10 points; total-loss auto claimants' satisfaction fell 8 points — [J.D. Power 2026](https://www.jdpower.com/business/press-releases/2026-u-s-claims-digital-experience-study/)
- [S] Adyen 2025 insurance report: 54% of insurers say they are likely to adopt instant claim payouts by 2030 if fraud is controlled; legacy payment rails can delay funds even after instant AI approval — [Adyen](https://www.adyen.com/en_GB/knowledge-hub/insurance-report-2025)

### Inferences
- The global pattern is "AI decides small and simple, AI assists large and complex, human signs the payout" (Allianz Copilot and Nemo, GEICO AI Review). Only Lemonade and Ping An publicly claim no-human payment, and only for low-value or low-ambiguity claims.
- Photo estimating abroad is gated (Progressive invitation code, State Farm minor external damage only), mirroring the Indian Rs 20,000-30,000 caps. Eligibility triage at FNOL is therefore a core design element, not an edge case.
- Proactive status updates are the cheapest high-impact feature: J.D. Power finds it a top satisfaction driver delivered only 22% of the time, and Digit's WhatsApp data shows repeat calls dropping from 29% to 11%.
- Health document automation is still hard even for Allianz (scanned documents), which tempers expectations for OCR-driven straight-through reimbursement on Indian hospital bills.

### Gaps
- No claims-app detail found for AXA or Aviva (only AI positioning). No confirmation that Aviva uses Tractable (only a logo listing).
- No 2025-26 figure for Ping An's on-site investigation times; the 5-10 minute and 3-minute numbers are 2017-2019.
- Lemonade's current instant-claim percentage is not stated in the letters surfaced; 30% and 40% both circulate.
- Carrier-level J.D. Power rankings for Progressive, GEICO and State Farm were not retrieved.
- Oscar and Discovery: no claims turnaround or renewal mechanics found; Root: no claim speed data found.

---

## Q3. How do these portals handle FNOL channels, document upload/OCR, status tracking, video/self-inspection, cashless network and pre-authorisation, straight-through thresholds, payout methods, grievance escalation and multilingual support?

### Takeaway
FNOL is multi-channel everywhere (app, web, WhatsApp, call centre), self-inspection is link-based so no app download is needed, and small motor claims end in an accept/decline offer paid by NEFT. The weak spots across the market are OCR transparency, payout rails beyond NEFT, grievance flows that stop at the insurer (Bima Bharosa does not auto-escalate to the Ombudsman), and regional-language support, for which I found almost no published evidence.

### Cited Findings

**FNOL channels**
- [F] HDFC ERGO: website, WhatsApp self-help number, customer care; WhatsApp sends an upload link — [Outlook Money](https://www.outlookmoney.com/personal-finance/insurance/know-how-to-get-your-instant-motor-claim-settlement-via-whatsapp)
- [F] Bajaj General: in-app registration generates a claim number by SMS — [Bajaj OTS](https://www.bajajgeneralinsurance.com/motor-insurance/ots-car-insurance-claim-process.html)
- [S] Star Health and Niva Bupa: WhatsApp "Hi" flows for cashless claim filing and status — [Free Press Journal](https://www.freepressjournal.in/amp/business/star-health-launches-whatsapp-services-to-provide-policy-claims-access-to-customers); [Ditto](https://joinditto.in/articles/health-insurance/niva-bupa-claim-status/)
- [F] Digit: WhatsApp served 4.7 lakh customers in FY2025-26 with 2.3 lakh live chats; 50,000+ outbound AI calls per month; social first-response time 4m 19s — [Digit Transparency Report 14](https://www.godigit.com/digest/reports/transparency-report-14)
- [S] Paytm publishes call-centre scripts for motor and health claim intimation, showing aggregator FNOL is still voice-led — [Paytm motor intimation script](https://paytm-insurance.freshdesk.com/support/solutions/articles/82000911939-motor-claim-intimation-script)

**Document upload and OCR / AI**
- [F] Bajaj OTS: upload multi-angle damage photos, RC and driving licence in the app; digital claim form — [Bajaj OTS](https://www.bajajgeneralinsurance.com/motor-insurance/ots-car-insurance-claim-process.html)
- [F] ACKO: DL, RC, damage photos in app; warns that incorrect information is a leading cause of rejection — [ACKO](https://www.acko.com/car-insurance/acko-motor-insurance-claim-process)
- [S] ICICI Lombard: AI evaluates admissibility and proposes the amount on cashless requests — [ICICI Lombard](https://www.icicilombard.com/health-insurance/blogs/ai-based-claim-settlement)
- [F] Digit: AI validation of 750 private-car claims per day — [Digit Transparency Report 14](https://www.godigit.com/digest/reports/transparency-report-14)
- [F] Allianz: generative AI compares invoices to incident descriptions and policy terms; scanned health documents remain a challenge — [Allianz](https://www.allianz.com/en/mediacenter/news/articles/250205-smarter-claims-management-smoother-settlements.html)

**Status tracking and notifications**
- [S] Real-time in-app trackers: ICICI Lombard, HDFC ERGO, Tata AIG (claim updates, document status, settlement progress), Digit, ACKO — [IL TakeCare App Store](https://apps.apple.com/in/app/id1462026635); [HDFC ERGO motor claims](https://www.hdfcergo.com/motor-insurance/claims); [Tata AIG app](https://www.tataaig.com/tata-aig-mobile-app); [Digit tracking](https://www.godigit.com/motor-insurance/check-motor-claim-status-on-digit-app)
- [S] Care Health: status update within 7 days of reimbursement registration via SMS, WhatsApp or email — [Ditto](https://joinditto.in/articles/health-insurance/care-health-insurance-claim-status/)
- [S] Benchmark: adequate digital updates delivered only 22% of the time in the US — [J.D. Power 2025](https://www.jdpower.com/business/press-releases/2025-us-claims-digital-experience-study/)

**Video / self-inspection for motor**
- [S] ICICI Lombard InstaSpect (live video in app); Digit (smartphone link, photo/video); HDFC ERGO (WhatsApp link plus AI inspection); Bajaj (in-app guided photos) — [InstaSpect](https://www.icicilombard.com/blog/car-insurance/car/instaspect-instant-claim-approval); [Digit](https://www.godigit.com/blog/smarter-inspection-process); [Outlook Money](https://www.outlookmoney.com/personal-finance/insurance/know-how-to-get-your-instant-motor-claim-settlement-via-whatsapp); [Bajaj OTS](https://www.bajajgeneralinsurance.com/motor-insurance/ots-car-insurance-claim-process.html)
- [S] Global equivalents: Progressive (photos plus video, invitation code), State Farm (guided photos), Ping An (photos, estimate in 3 minutes) — [Progressive](https://www.progressive.com/claims/faq/photo-estimate/); [State Farm](https://www.statefarm.com/claims/file-a-claim/auto); [Fortune](https://fortune.com/longform/ping-an-big-data/)

**Cashless network locator and pre-authorisation**
- [S] ICICI Lombard: cashless garage list and nearest network hospital with ambulance call; Tata AIG: network hospitals and garages in app; IFFCO-Tokio: locate network hospitals and garages — [ICICI garage blog](https://www.icicilombard.com/blogs/car-insurance/car/how-to-find-cashless-network-garages-in-il-takecare-app); [Tata AIG app](https://www.tataaig.com/tata-aig-mobile-app); [IFFCO-Tokio app](https://www.iffcotokio.co.in/customer-app)
- [F] ACKO: cashless at any GST-registered garage of the customer's choice — [ACKO](https://www.acko.com/car-insurance/acko-motor-insurance-claim-process)
- [S] Pre-auth timing rules: emergency intimation within 24 hours of admission, planned 48-72 hours ahead; Medi Assist eCashless issues a provisional pre-authorisation and sends the member a secure passcode — [Medi Assist eCashless FAQ](https://portal.mediassist.in/Resource/Guide/FAQs%20on%20eCashless.pdf)
- [S] Speed claims: Navi 20 minutes; Niva Bupa 30 minutes; Digit 82.9% within 30 minutes; IRDAI ceiling 1 hour — [Navi](https://navi.com/insurance/health-insurance/navi-health-policy); [Niva Bupa](https://www.nivabupa.com); [Digit](https://www.godigit.com/digest/reports/transparency-report-14); [Business Today](https://www.businesstoday.in/personal-finance/insurance/story/health-insurance-irdai-sets-3-hour-time-limit-for-insurers-to-clear-cashless-claims-details-here-431354-2024-05-29)

**Instant / straight-through thresholds**
- [F] Bajaj Motor OTS: INR 30,000, 20 minutes* — [Bajaj OTS](https://www.bajajgeneralinsurance.com/motor-insurance/ots-car-insurance-claim-process.html)
- [F] HDFC ERGO WhatsApp: Rs 20,000, dents and scratches — [Outlook Money](https://www.outlookmoney.com/personal-finance/insurance/know-how-to-get-your-instant-motor-claim-settlement-via-whatsapp)
- [S] Bajaj Health CDC: Rs 20,000 — [Bajaj Health CDC](https://www.bajajgeneralinsurance.com/blog/health-insurance-articles/health-insurance-claim-by-direct-click.html)
- [S] Star Health: 20% of cashless claims AI-handled, target 50%+ — [Angel One](https://www.angelone.in/news/market-updates/star-health-expects-most-cashless-claims-to-be-settled-by-ai-within-2-years)
- [F] Digit: 75% of domestic non-medical travel claims automated — [Digit](https://www.godigit.com/digest/reports/transparency-report-14)
- [S] Lemonade: roughly 30-40% of claims paid instantly — [Lemonade](https://www.lemonade.com/insuropedia/dictionary/insurance-claim/)

**Payout methods**
- [F] India: bank credit via NEFT details captured in the claim form (Bajaj); direct bank transfer (HDFC ERGO); bank account payment before car delivery (ACKO) — [Bajaj OTS](https://www.bajajgeneralinsurance.com/motor-insurance/ots-car-insurance-claim-process.html); [Outlook Money](https://www.outlookmoney.com/personal-finance/insurance/know-how-to-get-your-instant-motor-claim-settlement-via-whatsapp); [ACKO](https://www.acko.com/car-insurance/acko-motor-insurance-claim-process)
- [S] Global: Root pays by cheque or electronic payment; Progressive pays the estimate less deductible; Adyen notes legacy rails can delay funds for weeks after AI approval — [Root](https://www.joinroot.com/claims); [Progressive](https://www.progressive.com/claims/faq/photo-estimate/); [Adyen](https://www.adyen.com/en_GB/knowledge-hub/insurance-report-2025)

**Grievance escalation**
- [F] Digit: automated immediate acknowledgement; average grievance closure 2 days 4 hours against a 14-day prescribed window; publishes Ombudsman outcomes (400 claim-related cases in FY2025-26, 250 resolved, 36 in the customer's favour) — [Digit Transparency Report 14](https://www.godigit.com/digest/reports/transparency-report-14)
- [S] IRDAI Bima Bharosa: about 2.58 lakh grievances in FY2024-25, of which 1,37,361 were general and health; 4,811 (1.87%) not resolved in the stipulated time; 53,102 complaints filed with Ombudsman offices; a parliamentary reply notes Bima Bharosa has no automatic escalation to the Ombudsman — [Outlook Money on IRDAI annual report](https://www.outlookmoney.com/insurance/insurance-claims-mis-selling-account-for-most-insurance-complaints-in-fy25-reveals-irdai-annual-report); [Rajya Sabha reply, Feb 2025](https://rsdebate.nic.in/bitstream/123456789/757783/1/PQ_267_04022025_U235_p352_p353.pdf)
- [S] Policybazaar Claim Samadhan Diwas as an offline dispute channel — [Policybazaar](https://www.policybazaar.com/health-insurance/claim-samadhan-diwas)

**Multilingual support**
- [S] Evidence is limited to websites: Bajaj General publishes Hindi, Tamil and Telugu site sections — [Bajaj General Hindi](https://www.bajajgeneralinsurance.com/hindi/); [Bajaj General Tamil](https://www.bajajgeneralinsurance.com/tamil/)

### Inferences
- "No-download" flows (WhatsApp plus a web link for inspection and e-claim form) are now standard for FNOL and self-inspection; the installed app is positioned for tracking, renewals and wellness. A new portal should treat WhatsApp and web links as first-class channels, with the app optional.
- Nobody found here publicly offers UPI or instant-payment payout as a named claim feature; all cite NEFT/bank transfer. Paying small claims over UPI/IMPS with a visible UTR would be a visible step ahead (inference; absence of evidence is not proof of absence).
- Grievance handling is where a portal can clearly exceed peers: only Digit publishes closure times and Ombudsman outcomes, and the regulator's own portal does not auto-escalate. An in-portal escalation ladder (GRO, Bima Bharosa reference, Ombudsman pre-filled form) would be novel.
- The 22% proactive-update gap (US) and the LocalCircles discharge-delay findings (see Q6) both point to milestone-level push notifications with timestamps and the next expected action as the highest-value tracking feature.

### Gaps
- OCR specifics (vendors, accuracy, which document types are auto-read) are not published by any Indian insurer I found.
- In-app or voice support in Indian regional languages: no reliable source found for any named app.
- Whether any Indian insurer pays claims over UPI: not found.
- Inbound voice-bot FNOL: not found.
- I did not retrieve the IRDAI regulation text for the 14-day grievance window; the 14-day figure comes from Digit's report, and one consumer guide cites 30 days before escalating to Bima Bharosa — [Ditto on Bima Bharosa](https://www.joinditto.in/articles/general/bima-bharosa/)

---

## Q4. How do they handle renewals?

### Takeaway
Renewal features are far less documented than claims features. What is evidenced: WhatsApp/SMS/email expiry alerts, pre-filled online renewal with UPI/cards/net banking, break-in self-inspection by video (app or WhatsApp) for lapsed motor policies, and wellness-linked renewal discounts in health (up to 30-100% depending on plan). True auto-renew by standing mandate is poorly evidenced; IRDAI's Bima-ASBA (UPI one-time mandate) currently targets new life and health proposals, not recurring renewal.

### Cited Findings

**Reminders**
- [S] Bajaj General: "most digital platforms" track motor policy expiry and send automated alerts via WhatsApp, SMS or email — [Bajaj General blog](https://www.bajajgeneralinsurance.com/blog/motor-insurance-articles/vehicle-insurance-online-payment-process.html)
- [S] PhonePe: car policies can be renewed up to 60 days before expiry; KYC documents are required at renewal if not already submitted; commercial vehicle policies cannot be renewed in-app; PhonePe ran a brand campaign on motor renewals — [PhonePe renewal help](https://cms.phonepe.com/en/myhelp/insurance/car-insurance/policy-renewal/how-do-i-renew-my-car-insurance-policy-phonepe); [PhonePe press](https://www.phonepe.com/press/phonepe-launches-a-new-brand-campaign-on-motor-insurance-renewals/)
- [S] PhonePe's payment-gateway product for insurers offers automated payment links and reminders during grace periods (B2B feature) — [PhonePe insurance gateway](https://business.phonepe.com/insurance-payment-gateway)

**Pre-filled / quick renewal and payment rails**
- [S] Renewal payment options listed by insurers: UPI, cards, net banking (New India, Zurich Kotak); Paytm and Bajaj Finserv act as renewal bill-pay channels — [New India blog](https://newindia.co.in/blogs/motor-insurance-renewal); [Zurich Kotak renewal](https://www.zurichkotak.com/renewal); [Paytm guide](https://paytm.com/blog/insurance/health-insurance/paying-health-insurance-premiums-paytm-guide/)
- [S] A payments explainer states UPI AutoPay works without PIN up to Rs 15,000 and suggests e-NACH for larger premiums (vendor blog, not an insurer source) — [BillCut](https://www.billcut.com/blogs/motor-insurance-online-renewals)

**E-mandate / Bima-ASBA**
- [S] IRDAI circular of 18 Feb 2025: Bima-ASBA lets a customer block the premium via a UPI one-time mandate, debited only when the proposal is accepted; mandatory for insurers to offer from 1 Mar 2025; cap cited as Rs 2 lakh; block lasts up to 14 days; applies to life and health for now; works only via UPI bank mandates — [Business Standard](https://www.business-standard.com/finance/insurance/irdai-permits-insurance-premium-payment-through-blocked-amount-on-upi-125021801173_1.html); [Razorpay explainer](https://razorpay.com/blog/irdai-bima-asba-new-upi-based-payment-system-for-insurance-premiums/)
- [S] Bajaj Allianz announced Bima-ASBA availability at purchase (Feb 2025); insurers sought more time to implement (Mar 2025) — [Business Standard, Bajaj](https://www.business-standard.com/finance/personal-finance/now-you-can-use-bima-asba-facility-while-buying-policy-from-bajaj-allianz-125022500371_1.html); [Business Standard, extension request](https://www.business-standard.com/finance/insurance/insurance-cos-knock-on-irdai-door-seeking-more-time-to-implement-bima-asba-125030900295_1.html)

**Break-in inspection for lapsed motor policies**
- [S] ICICI Lombard (launched Nov 2016): after paying for renewal, the customer uploads a self-inspection video in the app (engine and chassis number, front, back, sides, odometer, damage; daylight; 3MP+ camera; retakes allowed); policy issued within a few hours if approved; uploads between 9am and 4pm on weekdays get same-day status — [ICICI Lombard mobile self-inspection](https://www.icicilombard.com/mobile-self-inspection); [Autocar Professional, 2016](https://www.autocarpro.in/news-national/icici-lombard-launches-mobile-self-inspection-feature-lapsed-motor-policy-renewal-22683); [Business Standard, Nov 2016](https://www.business-standard.com/article/finance/renew-lapsed-policy-faster-through-self-inspection-116112800946_1.html)
- [S] HDFC ERGO: WhatsApp-based vehicle self-inspection for lapsed policies with no app download — [Autocar Professional](https://www.autocarpro.in/news/hdfc-ergo-partners-with-whatsapp-to-facilitate-vehicle-self-inspection-for-lapsed-policies-without-downloading-an-app--114705)
- [S] Others: Bajaj offers a similar facility; Policybazaar has self-video inspection; SBI General documents self-inspection for renewal; a third-party "Break-in Self Inspection" app promises processing in 1 hour; Digit Partner app lets agents do pre-inspection on the go — [Policybazaar](https://www.policybazaar.com/motor-insurance/car-insurance/articles/how-to-do-self-inspection-demo-video-for-car-insurance-renewal); [SBI General](https://www.sbigeneral.in/blog/motor-insurance/motor-articles/self-inspection-for-car-insurance-renewal); [Break-in Self Inspection app](https://apps.apple.com/us/app/id1333474013); [Digit Partner](https://apps.apple.com/in/app/digit-partner/id1629409793)

**Wellness-linked renewal discounts and loyalty**
- [S] Aditya Birla Health: HealthReturns of up to 50% of premium (some plans advertise up to 100%) for a health assessment plus activity such as 10,000 steps a day or 300 calories per session; 10% upfront good-health discount; credits are lost on porting out — [Ditto on HealthReturns](https://joinditto.in/articles/health-insurance/aditya-birla-health-insurance-healthreturns/); [Aditya Birla plans](https://www.adityabirlacapital.com/healthinsurance/health-insurance-plans)
- [S] Niva Bupa "Live Healthy": up to 30% discount on renewal premium for consistent step counts (aggregator comparison); 30-day renewal grace period typical — [OneAssure guide](https://www.oneassure.in/insurance/health-insurance-guides/health-term-bundles-wellness-rewards-guide); [Policybazaar Niva Bupa renewal](https://www.policybazaar.com/insurance-companies/max-bupa-health-insurance/renewal)
- [S] Global: Discovery Vitality weekly Active Rewards; Oscar Unlocks rewards — [Vitality guide](https://www.discovery.co.za/wcm/discoverycoza/assets/vitality/benefit-rules/vitality-active-rewards-benefit-guide.pdf); [Oscar App Store](https://apps.apple.com/app/781584599)

**Market infrastructure affecting renewals**
- [S] Bima Sugam (industry marketplace): phased plan had new-vehicle motor in June-July 2026, motor renewals and health in August 2026, later phases in September 2026; timelines have slipped repeatedly and I found no confirmation that renewals are live as of December 2026 — [Angel One, May 2026](https://www.angelone.in/news/personal-finance/bima-sugam-rollout-to-begin-with-motor-insurance-as-platform-adopts-phased-launch); [Tata AIA explainer](https://www.tataaia.com/knowledge-centre/newsletter/bima-sugam-moves-from-portal-to-platform.html)

### Inferences
- Break-in self-inspection is a ten-year-old feature at ICICI Lombard and is now on WhatsApp at HDFC ERGO; it is table stakes. The open ground is speed (published approval time, 24x7 AI approval rather than 9am-4pm weekdays) and embedding it in the renewal payment flow.
- Because no insurer was found advertising true auto-renewal on UPI AutoPay for annual motor or health premiums, a consented standing mandate with pre-debit notice, a visible NCB and price-change explanation before debit would be a differentiator. The Rs 15,000 no-PIN AutoPay limit (if accurate) covers most two-wheeler and many car premiums but not family-floater health premiums.
- Wellness-linked renewal pricing is established in standalone health (Aditya Birla, Niva Bupa) and creates lock-in because credits do not port. A general insurer's health line can use the same mechanism, but must display earned discount continuously, not just at renewal.
- Bima Sugam will let customers renew across insurers in one place; an insurer portal needs a renewal experience better than the marketplace default (pre-filled, NCB shown, one-tap pay) to retain the direct relationship.

### Gaps
- No source found describing how any named insurer displays no-claim bonus (NCB) at renewal, or NCB-protect upsell flows.
- Reminder cadence (for example T-45/T-30/T-7/T-1) is not published by any insurer I found.
- One-click renewal claims by specific insurers (ACKO, Digit, HDFC ERGO) were not retrieved.
- Health portability handled digitally inside an insurer portal: no source found. Only the note that wellness credits are lost on porting.
- Add-on / upsell at renewal: no specific evidence retrieved.
- UPI AutoPay or e-NACH auto-renew adoption by named general/health insurers: not found; the Rs 15,000 figure is from a vendor blog and should be checked against NPCI/RBI rules.

---

## Q5. What separate portals exist for agents/POSP, brokers, garages/workshops, hospitals/TPAs and surveyors, and what do they do?

### Takeaway
Partner tooling exists but is thinly documented in public. Agent apps (Star ATOM, Digit Partner) cover quote, share, pre-inspection, renewals dashboard and claim tracking; hospital-side cashless runs mainly through TPA portals (Medi Assist) and, increasingly, NHCX; surveyor apps date from around 2015; I found no insurer-published description of a garage-side estimate portal.

### Cited Findings

**Agents / POSP**
- [S] Star ATOM portal and Star ATOM 2.0 app: instant quotes, initiate/assist/monitor claims in real time, sales dashboard with gross/net sales, renewals and earnings (page blocked to direct fetch) — [Star ATOM](https://www.starhealth.in/star-atom-portal)
- [S] Digit Partner app: quote from registration number alone, share quotes over WhatsApp and email, pre-inspection on the go, lead follow-up; listing does not mention claims or renewal tracking — [Digit Partner App Store](https://apps.apple.com/in/app/digit-partner/id1629409793)
- [S] Policybazaar's PBPartners app exists for POSP agents (listing surfaced; features not retrieved) — [PBPartners App Store](https://apps.apple.com/in/app/pbpartners/id1622463975)
- [S] HDFC ERGO marketing says workforce and partners have mobile applications for agents, workshops, customers and surveyors — [HDFC ERGO campaign page](https://www.hdfcergo.com/campaigns/car-insurance-4)

**Corporate / employer and broker**
- [S] ICICI Lombard corporate "digital solutions" include an Enrolment Portal for employee health enrolment — [ICICI Lombard corporate](https://corporate.icicilombard.com/Portal/digital_solutions)
- [S] Allianz Claims Hub provides claim tracking and analytics to clients and brokers (commercial lines) — [Insurance Business](https://www.insurancebusinessmag.com/uk/news/technology/allianz-claims-top-spot-as-gap-between-insurers-opens-up-over-successful-ai-competitive-advantage-579110.aspx)

**Hospitals / TPAs**
- [S] Medi Assist hospital portal ("MediBuddy+ Hospital Portal"): hospitals raise and track cashless claims online in one channel to get pre-authorisation faster; eCashless lets a member pre-plan admission, the hospital submits an estimate, Medi Assist issues a provisional pre-auth and the member receives a passcode; Medi Assist cites 14,000+ network hospitals in 960+ cities — [Medi Assist eCashless FAQ](https://portal.mediassist.in/Resource/Guide/FAQs%20on%20eCashless.pdf); [Medi Assist hospital page](https://mediassist.in/hospital); [Medi Assist benefits administration](https://mediassist.in/benefits-administration/)
- [S] Star Health signed with Medi Assist for an AI-based claims platform — [PR Newswire](https://www.prnewswire.com/in/news-releases/star-health-insurance-partners-with-medi-assist-to-transform-claims-through-ai-and-digital-innovation-302492130.html)
- [S] NHCX is the shared rail between hospitals and insurers; hospital onboarding lags insurer onboarding — [Outlook Business](https://www.outlookbusiness.com/news/nhcx-gains-momentum-more-medical-insurers-joining-platform-for-efficient-claim-processing)
- [S] Friction: AHPI (hospital association) warned in Sept 2025 of suspending cashless services for Star Health policyholders; providers complained of claims rejected even after final approval — [ScanX](https://scanx.trade/stock-market-news/stocks/ahpi-warns-of-potential-suspension-of-cashless-services-for-star-health-insurance-policyholders/19226427)

**Garages / workshops**
- [S] Navi tied up with GoMechanic and ReadyAssist for cashless claims — [Indian Television](https://indiantelevision.com/mam/navi-ties-up-with-gomechanic-readyassist-for-cashless-claims/)
- [S] ICICI Lombard's Preferred Partner Network serviced 73.2% of non-OEM claims in FY25, up from 65.0% (secondary earnings-call summary) — [Earnings-call analysis](https://reports.muthu.co/posts/icici-lombard-general-insurance-company-ltd---apr-2025-earnings-call-transcript-analysis)
- [S] RAMP Global and IIISLA (surveyors' institute) announced a plan to digitise motor claim reporting, including workshop certification and national labour-rate schedules — [Autocar Professional](https://www.autocarpro.in/news/ramp-global-and-iiisla-to-digitise-automotive-insurance-claim-reporting-and-management-in-india-116258)
- [S] IFFCO-Tokio QCS obtains prior quotations from the workshop — [IFFCO-Tokio app](https://www.iffcotokio.co.in/customer-app)

**Surveyors**
- [S] Future Generali i-MoSS app: case assignment to surveyor, customer contact, view past and present policies, upload damage photos, transfer funds to the customer on conclusion; expected to halve settlement time (older launch, date not captured) — [Outlook Money](https://www.outlookmoney.com/others/app-for-motor-claims-surveys-660)
- [S] 2015: ICICI Lombard and Bajaj Allianz already had mobile/tablet claims apps; surveyors see a claim as soon as it is intimated and upload photos in-app; Liberty Videocon launched a tablet surveyor app — [Business Standard, Sep 2015](https://www.business-standard.com/article/finance/non-life-insurers-see-appification-of-claims-sales-115093001091_1.html)
- [S] Digit's site has dedicated pages for surveyors/loss assessors and cashless garages — [Digit reviews/site nav](https://www.godigit.com/reviews)

### Inferences
- Agent apps emphasise sales; servicing (renewal book, claim tracking on behalf of customers) is evidenced only for Star ATOM. A partner portal that gives agents a renewal-due book with one-tap customer nudges and claim status on their customers is at or above market.
- Hospital-side cashless is dominated by TPA portals and email; NHCX adoption on the hospital side is the bottleneck. A new portal should be NHCX-native but still accept email/portal pre-auth during transition.
- No public evidence of a garage portal with digital estimate, supplementary approval, parts pricing and payment tracking suggests either this is handled in closed B2B tools or is genuinely underdeveloped; either way it is an area where the new portal can define the experience (inference from absence of evidence).
- The Star Health and AHPI dispute shows provider trust depends on approvals being honoured at settlement; a hospital portal should expose a binding approval record and payment status.

### Gaps
- ICICI Lombard and Bajaj agent apps (names, features) could not be confirmed from search; "iPartner Pro" appeared in App Store results but I could not confirm its owner or features.
- No source describes insurer-run hospital portals at Star, Niva Bupa, Care or HDFC ERGO.
- No current (2024-26) description of surveyor apps; the evidence is from about 2015.
- Broker portals for Indian retail lines: not found.
- Garage payment turnaround and digital estimate workflows: not found.

---

## Q6. What do users criticise about these apps, and what is missing?

### Takeaway
The loudest criticism is about claim outcomes and waiting, not app design: partial approvals, rejections, and long discharge waits despite the IRDAI 1-hour/3-hour rule. At the app level, the recurring complaints are login/OTP failures, document uploads that fail or must be repeated by email, and poor proactive communication.

### Cited Findings

**Claim experience (India)**
- [S] LocalCircles (survey June-Dec 2024, 100,000+ responses, 327 districts): over 50% of policyholders who claimed in the previous three years experienced rejection or partial approval; 43% struggled to get claims processed; 6 in 10 waited 6-48 hours for discharge — [Business Today, Jan 2025](https://businesstoday.in/personal-finance/insurance/story/insurance-claims-over-50-health-cover-claims-faced-rejection-or-partial-approval-says-survey-459394-2025-01-02); [Digital Health News](https://www.digitalhealthnews.com/localcircles-survey-reveals-43-health-insurance-policyholders-faced-difficulties)
- [S] 8 in 10 policyholders believe insurers delay claims to push lower settlements — [NewsMeter](https://newsmeter.in/top-stories/8-in-10-policyholders-believe-insurers-delay-claims-to-force-them-to-accept-lower-amounts-survey-741731)
- [S] Later LocalCircles survey (reported March 2026; 18,989 claimants 2023-25): only 32% received full approval without complications; a further 9% only after sustained back-and-forth — [NewsMeter](https://newsmeter.in/data-stories/health-insurance-costs-jump-50200-in-3-years-claims-still-a-hassle-localcircles-survey-764342)
- [S] Health and general insurance complaints on Bima Bharosa rose 41% to 1,37,361 in FY2025; claims and mis-selling dominate — [Outlook Money](https://www.outlookmoney.com/insurance/insurance-claims-mis-selling-account-for-most-insurance-complaints-in-fy25-reveals-irdai-annual-report)
- [S] Insurance Samadhan: claim rejection is 88% of the complaints it sees — [Business Today, Mar 2025](https://businesstoday.in/personal-finance/insurance/story/88-of-consumer-complaints-are-due-to-insurance-claims-being-rejected-report-467731-2025-03-12)
- [S] Partial approvals: insurers often approve only part of the estimate initially, leaving the final figure to discharge day — [Niva Bupa article](https://www.nivabupa.com/health-insurance-articles/how-much-time-does-it-take-to-claim-health-insurance.html)

**App-level complaints**
- [S] Star Health app: reviewers report no OTP on login, "forgot password" doing nothing, app not opening after OTP, blank screen on document upload, and being asked to email documents already uploaded; a 2024 update note mentions claims document upload fixes; one comparison site puts Star's complaints per 10,000 claims at 52.31 vs an industry average of 27.06 — [JustUseApp reviews](https://justuseapp.com/en/app/1477621177/star-health/reviews); [Star Health App Store](https://apps.apple.com/us/app/id1477621177); [Ditto](https://joinditto.in/articles/health-insurance/star-health-insurance-customer-care/)
- [S] IL TakeCare: mixed App Store reviews describing problems with claim registration and documents — [IL TakeCare App Store](https://apps.apple.com/in/app/id1462026635)
- [S] Niva Bupa Health app: App Store reviews complain about login problems — [Niva Bupa App Store](https://apple.co/2Mz6VNq)
- [S] Digit: an App Store review calls claim handling very poor; several Trustpilot reviews are 1 out of 5 — [Digit App Store](https://apps.apple.com/in/app/id1453841964); [Trustpilot](https://fi.trustpilot.com/review/www.godigit.com)
- [S] Discovery app: frequent complaints about Vitality points not crediting or syncing — [Discovery App Store](https://apps.apple.com/za/app/discovery/id458077762?ls=1)

**Structural gaps**
- [S] Most US claimants still go offline for key steps; adequate digital updates only 22% of the time; total-loss journeys getting worse — [J.D. Power 2025](https://www.jdpower.com/business/press-releases/2025-us-claims-digital-experience-study/); [J.D. Power 2026](https://www.jdpower.com/business/press-releases/2026-u-s-claims-digital-experience-study/)
- [S] Bima Bharosa does not auto-escalate to the Ombudsman — [Rajya Sabha reply](https://rsdebate.nic.in/bitstream/123456789/757783/1/PQ_267_04022025_U235_p352_p353.pdf)
- [S] Hospital-side NHCX adoption is slow; provider-insurer disputes (AHPI vs Star Health) can interrupt cashless — [Outlook Business](https://www.outlookbusiness.com/news/nhcx-gains-momentum-more-medical-insurers-joining-platform-for-efficient-claim-processing); [ScanX](https://scanx.trade/stock-market-news/stocks/ahpi-warns-of-potential-suspension-of-cashless-services-for-star-health-insurance-policyholders/19226427)
- [F] ACKO itself warns incorrect information is one of the most common reasons for rejection, which implies weak front-end validation across the market — [ACKO](https://www.acko.com/car-insurance/acko-motor-insurance-claim-process)

### Inferences
- Missing across the market: (a) itemised explanation of deductions and partial approvals at the moment they happen, (b) a live discharge clock against the IRDAI 3-hour limit visible to patient and hospital, (c) guaranteed "upload once" document handling with receipt per document, (d) reliable login (OTP fallback, biometric), (e) in-portal escalation with regulator-ready references, (f) pre-submission validation that catches the errors that cause rejections.
- Trust, not speed alone, is the unmet need: the 8-in-10 belief that delays are deliberate means published, per-claim timestamps and reason codes may matter more than shaving minutes.
- LocalCircles data are self-selected and not directly comparable across surveys; use them as directional evidence only.

### Gaps
- No systematic app-store rating comparison (current star ratings and review counts for each named app) was collected; evidence here is anecdotal and mostly from late 2024 to early 2025.
- No criticisms specific to Caringly Yours, HDFC ERGO Here, ACKO, Tata AIG, Care or Navi apps were retrieved.
- Insurer-wise Bima Bharosa and Ombudsman complaint tables (IRDAI Annual Report 2024-25 annexes) were not retrieved.
- Motor-claim-specific complaint data (garage delays, depreciation disputes) were not found.

---

## Q7. Consolidated table: feature -> which players have it -> how it works

### Takeaway
Fifteen claim features and eight renewal/partner features recur across the market; for each, at least one player publishes a concrete number that can serve as the "match" target, and the Gaps column shows where no one has a public answer and a new portal can lead.

### Cited Findings

| # | Feature | Players evidenced | How it works / published figure | Evidence |
|---|---|---|---|---|
| 1 | App FNOL (motor) | Bajaj General, ACKO, ICICI Lombard, HDFC ERGO, Digit, Tata AIG | Select policy/vehicle, enter incident details, get claim number by SMS, upload photos and DL/RC | [Bajaj](https://www.bajajgeneralinsurance.com/motor-insurance/ots-car-insurance-claim-process.html); [ACKO](https://www.acko.com/car-insurance/acko-motor-insurance-claim-process); [Tata AIG](https://www.tataaig.com/tata-aig-mobile-app) |
| 2 | WhatsApp FNOL / service | HDFC ERGO (motor claim), Star Health (cashless claim, status), Niva Bupa (status), Digit (4.7 lakh customers served) | "Hi" to a business number; bot registers claim and sends a link for upload and e-form | [Outlook Money](https://www.outlookmoney.com/personal-finance/insurance/know-how-to-get-your-instant-motor-claim-settlement-via-whatsapp); [Free Press Journal](https://www.freepressjournal.in/amp/business/star-health-launches-whatsapp-services-to-provide-policy-claims-access-to-customers); [Digit](https://www.godigit.com/digest/reports/transparency-report-14) |
| 3 | Motor self-inspection (photo/video) for claims | ICICI Lombard InstaSpect (live video), Digit (link, photo/video), HDFC ERGO (WhatsApp + AI), Bajaj (guided photos); Progressive, State Farm, Ping An | Customer captures guided images; assessor or AI estimates; ICICI reports 1 million+ approvals; Digit says 93% approved within 24h of video | [InstaSpect](https://www.icicilombard.com/blog/car-insurance/car/instaspect-instant-claim-approval); [Autocar Pro](https://www.autocarpro.in/news-national/icici-lombards-selfinspection-for-damage-assessment-sees-over-a-million-settlements-78710); [Digit blog](https://www.godigit.com/blog/smarter-inspection-process); [Progressive](https://www.progressive.com/claims/faq/photo-estimate/) |
| 4 | Instant small motor settlement | Bajaj Motor OTS (INR 30,000, 20 min*), HDFC ERGO WhatsApp (Rs 20,000), ACKO (minor damage, paid before repair), Ping An (as little as 2 min), State Farm (48 h) | Offer sent by SMS/WhatsApp link; customer accepts; bank credit | [Bajaj](https://www.bajajgeneralinsurance.com/motor-insurance/ots-car-insurance-claim-process.html); [Outlook Money](https://www.outlookmoney.com/personal-finance/insurance/know-how-to-get-your-instant-motor-claim-settlement-via-whatsapp); [ACKO](https://www.acko.com/motor-claims); [State Farm](https://www.statefarm.com/claims/file-a-claim/auto) |
| 5 | Small health reimbursement by photo upload | Bajaj Health CDC (Rs 20,000); Navi (reimbursement in 4 h); Digit (44% within 1 day) | Register claim in app, upload bill images, confirmation in hours | [Bajaj CDC](https://www.bajajgeneralinsurance.com/blog/health-insurance-articles/health-insurance-claim-by-direct-click.html); [Navi](https://navi.com/insurance/health-insurance/navi-health-policy); [Digit](https://www.godigit.com/digest/reports/transparency-report-14) |
| 6 | Fast cashless pre-authorisation | Navi (20 min), Niva Bupa (30 min, conditional), Digit (60% in 20 min; 82.9% in 30 min), ICICI Lombard AI (60-90 s target, 2018), Star (2-4 h emergency) | Hospital desk sends request; rules/AI check admissibility and amount; regulatory ceiling 1 hour | [Navi](https://navi.com/insurance/health-insurance/navi-health-policy); [Niva Bupa](https://www.nivabupa.com); [Digit](https://www.godigit.com/digest/reports/transparency-report-14); [Business Standard 2018](https://www.business-standard.com/article/companies/icici-lombard-aims-to-better-processing-of-insurance-claims-with-ai-118091500786_1.html) |
| 7 | Fast discharge approval | Digit (86.4% within 90 min), Star (96% within 3 h) | Final bill authorisation; regulatory ceiling 3 hours | [Digit](https://www.godigit.com/digest/reports/transparency-report-14); [Star](https://www.starhealth.in/claims-dashboard); [Business Today](https://www.businesstoday.in/personal-finance/insurance/story/health-insurance-irdai-sets-3-hour-time-limit-for-insurers-to-clear-cashless-claims-details-here-431354-2024-05-29) |
| 8 | AI adjudication / straight-through | Star Health (20% of cashless now, 50%+ target), Digit (750 car claims/day validated; 75% domestic travel automated), Lemonade (30-40% instant), Allianz (Copilot, Nemo with human sign-off), Zurich (property under 24 h) | Model checks policy, documents, fraud signals; pays or routes to human | [Angel One](https://www.angelone.in/news/market-updates/star-health-expects-most-cashless-claims-to-be-settled-by-ai-within-2-years); [Digit](https://www.godigit.com/digest/reports/transparency-report-14); [Lemonade](https://www.lemonade.com/insuropedia/dictionary/insurance-claim/); [Allianz](https://www.allianz.com/en/mediacenter/news/articles/250205-smarter-claims-management-smoother-settlements.html) |
| 9 | Fraud screening at claim | Lemonade (18 anti-fraud algorithms), Star + Amplify Health (irregular billing, duplicates), Ping An (credit-based auto claims) | Automated checks before payout | [Claims Journal](https://www.claimsjournal.com/news/east/2017/01/13/276202.htm); [ThePrint](https://theprint.in/ani-press-releases/star-health-and-amplify-health-partner-to-scale-ai-led-claims-intelligence-across-indias-largest-private-health-insurance-operations/2973967/); [Ping An](https://group.pingan.com/media/news/News-2019/Ping-An-Unveils-Credit-Based-Smart-Auto-Claim-Solution.html) |
| 10 | Real-time claim tracker | ICICI Lombard, HDFC ERGO, Tata AIG, Digit, ACKO, Care, Allianz Claims Hub | In-app status with document status and settlement progress; SMS/WhatsApp/email updates | [Tata AIG](https://www.tataaig.com/tata-aig-mobile-app); [HDFC ERGO](https://www.hdfcergo.com/motor-insurance/claims); [Digit](https://www.godigit.com/motor-insurance/check-motor-claim-status-on-digit-app) |
| 11 | Cashless network locator | ICICI Lombard (garages, hospitals, ambulance), Tata AIG, IFFCO-Tokio; ACKO (any GST garage) | Map/list search; ACKO removes the network constraint | [ICICI](https://www.icicilombard.com/blogs/car-insurance/car/how-to-find-cashless-network-garages-in-il-takecare-app); [ACKO](https://www.acko.com/car-insurance/acko-motor-insurance-claim-process) |
| 12 | Doorstep pickup / concierge | ACKO (pickup, repair, 3-day return), Policybazaar (30-min on-ground claim support, 120+ cities), PB Care+ | Human or logistics layer on top of digital claim | [ACKO App Store](https://apps.apple.com/in/app/acko-insurance/id1621244359); [Policybazaar](https://www.policybazaar.com/pblife/decoding-insurance/how-policybazaar-is-providing-on-ground-claim-support-for-health-insurance) |
| 13 | Payout rail | Bajaj, HDFC ERGO, ACKO (bank transfer/NEFT); Root (cheque or electronic) | Bank details captured in e-claim form | [Bajaj](https://www.bajajgeneralinsurance.com/motor-insurance/ots-car-insurance-claim-process.html); [Root](https://www.joinroot.com/claims) |
| 14 | Published SLA / transparency data | Digit (Transparency Report), Star (claims dashboard) | Periodic public distribution of TATs, repudiation, Ombudsman outcomes | [Digit](https://www.godigit.com/digest/reports/transparency-report-14); [Star](https://www.starhealth.in/claims-dashboard) |
| 15 | Grievance handling | Digit (auto-acknowledge; 2 d 4 h average closure), PhonePe (ticket ID), Policybazaar (Claim Samadhan Diwas), IRDAI Bima Bharosa | Insurer GRO, then regulator portal, then Ombudsman (manual step) | [Digit](https://www.godigit.com/digest/reports/transparency-report-14); [PhonePe](https://www.phonepe.com/insurance/grievance-policy/app); [Policybazaar](https://www.policybazaar.com/health-insurance/claim-samadhan-diwas) |
| 16 | Renewal reminders | Bajaj General and "most digital platforms" (WhatsApp, SMS, email); PhonePe (renew up to 60 days early) | Expiry tracking and alerts; cadence not published | [Bajaj blog](https://www.bajajgeneralinsurance.com/blog/motor-insurance-articles/vehicle-insurance-online-payment-process.html); [PhonePe](https://cms.phonepe.com/en/myhelp/insurance/car-insurance/policy-renewal/how-do-i-renew-my-car-insurance-policy-phonepe) |
| 17 | Break-in self-inspection (lapsed motor) | ICICI Lombard (app video, since 2016), HDFC ERGO (WhatsApp), Bajaj, SBI General, Policybazaar, Digit Partner (agent-led) | Pay, record guided video, underwriter approves in hours, policy issued | [ICICI](https://www.icicilombard.com/mobile-self-inspection); [Autocar Pro](https://www.autocarpro.in/news/hdfc-ergo-partners-with-whatsapp-to-facilitate-vehicle-self-inspection-for-lapsed-policies-without-downloading-an-app--114705); [SBI General](https://www.sbigeneral.in/blog/motor-insurance/motor-articles/self-inspection-for-car-insurance-renewal) |
| 18 | UPI mandate at purchase (Bima-ASBA) | All life/health insurers (mandatory from 1 Mar 2025); Bajaj announced early | UPI one-time mandate blocks up to Rs 2 lakh for up to 14 days; debit on acceptance | [Business Standard](https://www.business-standard.com/finance/insurance/irdai-permits-insurance-premium-payment-through-blocked-amount-on-upi-125021801173_1.html); [Razorpay](https://razorpay.com/blog/irdai-bima-asba-new-upi-based-payment-system-for-insurance-premiums/) |
| 19 | Wellness-linked renewal discount | Aditya Birla HealthReturns (up to 50-100%), Niva Bupa Live Healthy (up to 30%), Discovery Vitality, Oscar | Steps/health checks earn premium credit at renewal; credits do not port | [Ditto](https://joinditto.in/articles/health-insurance/aditya-birla-health-insurance-healthreturns/); [OneAssure](https://www.oneassure.in/insurance/health-insurance-guides/health-term-bundles-wellness-rewards-guide) |
| 20 | Agent / POSP app | Star ATOM (quotes, claims tracking, renewals and earnings dashboard), Digit Partner (quotes, WhatsApp share, pre-inspection), PBPartners | Mobile sales and servicing for intermediaries | [Star ATOM](https://www.starhealth.in/star-atom-portal); [Digit Partner](https://apps.apple.com/in/app/digit-partner/id1629409793) |
| 21 | Hospital / TPA portal | Medi Assist (hospital portal, eCashless with provisional pre-auth and passcode); NHCX as shared exchange | Hospital raises and tracks pre-auth online; NHCX standardises exchange | [Medi Assist](https://portal.mediassist.in/Resource/Guide/FAQs%20on%20eCashless.pdf); [Outlook Business](https://www.outlookbusiness.com/news/nhcx-gains-momentum-more-medical-insurers-joining-platform-for-efficient-claim-processing) |
| 22 | Surveyor app | Future Generali i-MoSS; ICICI Lombard, Bajaj, Liberty (circa 2015) | Case assignment, photo upload, policy view, fund transfer on conclusion | [Outlook Money](https://www.outlookmoney.com/others/app-for-motor-claims-surveys-660); [Business Standard 2015](https://www.business-standard.com/article/finance/non-life-insurers-see-appification-of-claims-sales-115093001091_1.html) |
| 23 | Garage partner integration | Navi (GoMechanic, ReadyAssist), ICICI Lombard Preferred Partner Network (73.2% of non-OEM claims FY25), RAMP/IIISLA initiative | Partnered repair networks; no public garage-portal spec | [Indian Television](https://indiantelevision.com/mam/navi-ties-up-with-gomechanic-readyassist-for-cashless-claims/); [Earnings summary](https://reports.muthu.co/posts/icici-lombard-general-insurance-company-ltd---apr-2025-earnings-call-transcript-analysis) |

### Inferences
- "Match" targets, taken from the best published figure per feature: motor instant settlement up to Rs 30,000 in about 20 minutes (Bajaj); cashless pre-auth with 60% in 20 minutes and 83% in 30 minutes (Digit); discharge with 86% in 90 minutes (Digit); reimbursement with 44% within one day and 92% within a week (Digit); grievance closure in about 2 days (Digit); break-in policy issuance within hours (ICICI Lombard).
- "Exceed" opportunities where no player has a public answer: UPI/instant payout with visible reference, itemised deduction explanations, live discharge clock, regional-language and voice FNOL, consented auto-renew with NCB and price-change disclosure, garage portal with digital estimates and payment status, in-portal Ombudsman-ready escalation, and a public SLA dashboard combining motor and health.

### Gaps
- The table reflects only what was found in public sources during this pass; absence of a player from a row means "no evidence found", not "feature absent".
- Rows 16, 20, 22 and 23 rest on thin or old sources and should be re-verified against store listings or insurer partner pages before being quoted as current.
- Consulting-firm write-ups (McKinsey, BCG, Bain, Deloitte, EY) on Indian insurance digitisation and trade press such as Coverager and The Digital Insurer were not reached in this pass; only a Deloitte regulatory summary was used.
