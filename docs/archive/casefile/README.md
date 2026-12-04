# BFSI product and implementation guide

**Specification status:** Proposed demo, 3 December 2026. **Working title:** Casefile. **First workflow:** Internal small-business lending case review with synthetic data. This specification proposes an implementation baseline. The [core requirement](CORE-REQUIREMENT.md) is the source brief.

| Read | Use it to decide |
| --- | --- |
| [Initial requirement and plan](INITIAL-REQUIREMENT.md) | The brief, the design decisions, roles, stack and phased plan — read first |
| [Development setup](DEVELOPMENT-SETUP.md) | How to run the application and exercise the intake API |
| [Full development plan](FULL-DEVELOPMENT-PLAN.md) | Vertical slices, parallel work and release checkpoints |
| [Evidence increment](EVIDENCE-INCREMENT.md) | Versioned sample text, verification and the replacement loop |
| [Database connection](DATABASE-CONNECTION.md) | Portable setup with a password prompt and connection template |
| [Deployment](DEPLOYMENT.md) | GitHub checks, disposable Supabase integration and Vercel releases |
| [Vercel agent setup](VERCEL-AGENT-SETUP.md) | CLI, plugin and shared MCP status |
| [Implementation status](IMPLEMENTATION-STATUS.md) | What is runnable and what still lives in the specifications |
| [Research and hardening backlog](HARDENING-BACKLOG.md) | Prioritized work and completion evidence for Claude |
| [Research and decisions](RESEARCH.md) | What to adapt from ERP, MRE, DMS, AI Harness and primary documentation |
| [Product](PRODUCT.md) | Which problem, audience, roles, scenario and outcomes to build around |
| [Public website and welcome](WEBSITE.md) | Route goals, hero treatments, page copy, interactions and demo entry |
| [Portal](PORTAL.md) | Screens, field rules, actions, permissions in the UI and exceptions |
| [Architecture](ARCHITECTURE.md) | Stack, directory layout, data boundaries, commands and errors |
| [Supabase](SUPABASE.md) | Schema, grants, tenant isolation, files, audit and fixtures |
| [Design system](DESIGN-SYSTEM.md) | Tokens, component contracts, density, interaction and accessibility |
| [Brand and assets](BRAND-AND-ASSETS.md) | Logo, icons, case graphics, gradients, crop and asset handoff |
| [Responsive and presentation](RESPONSIVE.md) | Breakpoints and CSS for mobile through 4K, safe presentation and print |
| [Delivery and acceptance](DELIVERY.md) | Phase dependencies, coverage and release verification |
| [Supplied playbook](WEB-DESIGN-PLAYBOOK.md) | Design review and reference adaptation. Its relative MRE links belong to the source project. |

Implementation starts with [Claude project instructions](../CLAUDE.md). The first end-to-end journey is `LC-1042` from evidence request through a second review and a read-only audit trail. Route handlers, storage, exports, role previews and presentation each have distinct access requirements.
