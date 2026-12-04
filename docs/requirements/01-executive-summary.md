[Index](../README.md) · [2. Source requirement coverage and gap analysis →](02-source-requirement-coverage-and.md)

# 1. Executive summary

This document turns a one-page use-case list into a build-ready requirements specification for a claims and renewal digitization portal for an Indian general/health insurer. It covers all 25 use cases in the client's initial requirement, closes 24 gaps found in it (roles, partners, money controls, security, regulation, AI governance, edge cases, data model), and grounds every major decision in research: feature inventories of 20+ Indian and global insurer portals, published deployment results, India's 2024–2026 regulatory changes, breach and fraud case evidence, and academic findings on claims AI.

**The product in one paragraph.** One platform, four role-based front doors: a customer experience (app, web, WhatsApp, assisted), a partner portal (agents, hospitals, garages, surveyors, investigators), an operations workbench (processors, medical officers, fraud, finance, retention), and a control console (rules, models, audit). Claims move through eight automated stages where machines approve the routine within capped authority and people decide every exception and every adverse outcome. Renewals run as a 180-day journey of scoring, personalised reminders, explained pricing, one-click payment and lapse recovery. The differentiating layer connects the two: every claim and service event reshapes the customer's renewal treatment the moment it happens.

**Why it wins.** The Indian market already has app claims and photo settlement; it conspicuously lacks what customers say they leave over — unexplained deductions, invisible timelines, unexplained premium hikes, and escalation that only works on social media. The portal's differentiators (section 14) are therefore trust mechanics: a visible promise clock on every claim, a reason on every rupee deducted, one consolidated document query, automation that may approve but never reject, and renewal pricing that explains itself.

**Hard constraints designed in.** IRDAI's 1-hour/3-hour cashless clocks, 15-day reimbursement, delay interest paid unasked, committee-gated rejections, DPDP consent and breach duties, the 2025 fraud-monitoring framework, RBI mandate and payment rules, and "claims decisions cannot be outsourced" — all enforced by the workflow, not by memo (section 12).

---

[Index](../README.md) · [2. Source requirement coverage and gap analysis →](02-source-requirement-coverage-and.md)
