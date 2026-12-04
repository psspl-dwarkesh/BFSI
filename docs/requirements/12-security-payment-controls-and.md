[← 11. Integrations](11-integrations.md) · [Index](../README.md) · [13. Non-functional requirements →](13-non-functional-requirements.md)

# 12. Security, payment controls and regulatory compliance

Money moves through this system, health data lives in it, and Indian insurers have been breached repeatedly (Star Health 2024 — fined ₹3.39 crore in July 2025, the first IRDAI cyber penalty; HDFC Life 2024; Niva Bupa and Tata AIG 2025). None of those breaches has a public root cause, which itself teaches the first requirement: the insurer must be able to answer a forensic audit from its own logs.

## 12.1 Regulatory clocks the system must enforce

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

## 12.2 Threats and controls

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

## 12.3 Payment-specific controls

- **Collection:** PCI scope minimised by using an RBI-authorised payment aggregator's hosted fields — the portal never touches card numbers; payment-page script integrity monitoring (PCI DSS v4.0.1); T+1 settlement reconciliation.
- **Mandates:** e-mandates per RBI's 2026 framework — authentication on first debit, no-additional-factor debits up to ₹1,00,000 for insurance premiums, 24-hour pre-debit notice, in-app pause and revoke. Bima-ASBA one-time UPI blocks offered where proposals need underwriting.
- **Payouts:** electronic transfer only, to a verified account in the payee's own name; KYC and sanctions screening at payout; no third-party payees except as the contract provides; idempotency keys so retries never pay twice; daily three-way reconciliation (approved claims vs payment file vs bank statement) owned by finance, not claims; unmatched items age in a suspense queue with an independent owner.
- **Refunds:** to the original payment source by default within the 7-day free-look/cancellation SLA; exceptions need maker-checker.

## 12.4 Standards baseline

OWASP ASVS 5.0 as the application verification standard (level 3 for payment and authentication components); OWASP API Top 10 (2023) and LLM Top 10 (2025) as threat checklists; ISO/IEC 27001:2022 and 27701 as the management system; NIST CSF 2.0 for board reporting; SOC 2 Type II demanded from vendors; accessibility per the Supreme Court's 2025 digital-access directions (alternatives to blink-based liveness, accessible KYC and grievance channels, audits by certified professionals).

---

[← 11. Integrations](11-integrations.md) · [Index](../README.md) · [13. Non-functional requirements →](13-non-functional-requirements.md)
