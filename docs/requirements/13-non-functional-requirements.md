[← 12. Security, payment controls and regulatory compliance](12-security-payment-controls-and.md) · [Index](../README.md) · [14. Differentiators: how this portal is unique and better →](14-differentiators-how-this-portal.md)

# 13. Non-functional requirements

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

---

[← 12. Security, payment controls and regulatory compliance](12-security-payment-controls-and.md) · [Index](../README.md) · [14. Differentiators: how this portal is unique and better →](14-differentiators-how-this-portal.md)
