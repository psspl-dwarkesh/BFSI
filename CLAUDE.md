# BFSI implementation instructions

- Read the [current implementation status](docs/IMPLEMENTATION-STATUS.md) and [hardening backlog](docs/HARDENING-BACKLOG.md) before treating planned capabilities as shipped. Start with H01, the full Supabase integration check, and use [development setup](docs/DEVELOPMENT-SETUP.md) for the intake slice.
- Use the [full development plan](docs/FULL-DEVELOPMENT-PLAN.md) to select the next vertical slice and its UI/UX and release evidence.
- Start at [docs/README.md](docs/README.md). Read the [core requirement](docs/CORE-REQUIREMENT.md), [product](docs/PRODUCT.md) and [delivery plan](docs/DELIVERY.md) before choosing a slice.
- Read the documents that own the slice. Website owns public routing and copy. Portal owns field and action behavior. Architecture and Supabase own write and permission rules. Design System, Brand and Responsive own the interface.
- Casefile and the lending scenario are prototype assumptions. Use the agreed vocabulary, product boundary and synthetic fixture. Keep sample labels visible and reserve regulated integrations and real customer data for separately approved scope.
- Build one vertical slice through real routing, server validation, Supabase, feedback and persisted results. Keep a capability hidden until it works through its normal entry point. Reuse shared tokens, primitives, badges and case projections.
- For each slice, verify role permissions and negative cases at the service and database boundaries. Check keyboard, loading, empty, error and conflict states. Capture representative narrow and desktop screens. Presentation changes additionally require TV and print checks from the responsive spec.
- Use the [scope decisions](docs/PRODUCT.md#decisions-that-affect-scope) to identify assumptions that need an owner. Update the owning specification and acceptance case together when a decision changes. Report actual check results and remaining limits.
