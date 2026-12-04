[← 10. AI, rules and decisioning governance](10-ai-rules-and-decisioning.md) · [Index](../README.md) · [12. Security, payment controls and regulatory compliance →](12-security-payment-controls-and.md)

# 11. Integrations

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

---

[← 10. AI, rules and decisioning governance](10-ai-rules-and-decisioning.md) · [Index](../README.md) · [12. Security, payment controls and regulatory compliance →](12-security-payment-controls-and.md)
