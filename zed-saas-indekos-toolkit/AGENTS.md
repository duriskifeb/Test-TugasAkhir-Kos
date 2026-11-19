# Project Instructions — SaaS Sistem Informasi Indekos

## 1. Project purpose
This repository is the user's final-year project: a web-based Software as a Service (SaaS) platform for boarding-house (indekos) owners. The intended solution combines:
- A promotional website for each boarding-house owner.
- An operational information system managed within a centralized SaaS platform.
- Dynamic interface customization for each tenant.
- Multi-Tenant data separation and role-based access.

The development methodology documented for the final project is Waterfall. Keep implementation decisions aligned with the approved proposal and its scope.

## 2. Expected technology — verify before changing
The intended stack is:
- Next.js with App Router
- TypeScript
- Supabase
- PostgreSQL
- Tailwind CSS

Before implementing anything, inspect `package.json`, the existing source tree, environment examples, Supabase clients, migrations, and current conventions. Treat the repository as the source of truth if its actual implementation differs from this expected stack. Do not migrate frameworks, libraries, or architecture without explicit approval.

## 3. Core domain and roles
The intended roles are:
- `admin`: platform-level oversight and approval/verification responsibilities.
- `owner`: manages their boarding-house tenant, promotional page, rooms, and relevant operational information.
- `manager`: performs delegated operational work within the permitted tenant/branch scope.
- `renter`: views promotional information and performs renter-facing flows such as booking and payment submission where implemented.

Do not assume permissions or branch behavior that are not established in the code or approved requirements. Trace authorization from UI to server/API/database policies.

## 4. Multi-Tenant rules — critical
- Every tenant-owned record must be associated with the correct tenant identifier where the domain requires it.
- Never trust a tenant ID supplied only by the browser. Resolve and validate tenant access on the server.
- Enforce tenant isolation at the database layer with Supabase Row Level Security (RLS) where appropriate, in addition to application-level authorization.
- Never expose a service-role key or other privileged secret to client-side code.
- Do not weaken, disable, or bypass existing RLS policies to make a feature work.
- Check cross-tenant access cases when creating or modifying queries, server actions, API routes, and policies.
- Do not invent a branch model. Inspect existing schema and requirements first.

## 5. Dynamic promotional-page customization
The intended customization scope includes presentation settings such as:
- Color palette / theme.
- Promotional content.
- Visibility or configuration of supported UI elements.
- Ordering of supported page sections.

Prefer the existing data model and rendering approach. Validate customization data and provide safe defaults. Do not turn this into an unrestricted page builder or add arbitrary scripting unless explicitly approved.

## 6. Scope control and Waterfall workflow
The project follows Waterfall. Work in a traceable sequence:
1. Requirements analysis.
2. System design.
3. Implementation.
4. Testing.
5. Maintenance / correction.

For every requested feature:
- Identify the requirement and relevant user role.
- Check whether it is within the approved proposal scope.
- Inspect existing implementation before proposing new files or dependencies.
- Explain the proposed design and affected files before substantial changes.
- Implement only after the user approves the plan when the change is broad, destructive, security-sensitive, or changes the schema.
- Test and report the result.

Do not introduce speculative features, unnecessary abstractions, microservices, new state-management libraries, payment gateways, branch management, or third-party integrations unless the user explicitly approves them and they fit the approved scope.

## 7. Coding standards
- Follow existing naming, folder, component, and styling conventions.
- Use TypeScript types; avoid `any` unless justified.
- Prefer small, reusable components when reuse is real, not abstraction for its own sake.
- Keep server-only logic and secrets out of client components.
- Validate user input at trust boundaries.
- Handle loading, empty, success, and error states.
- Preserve accessibility: semantic HTML, labels, keyboard access, and visible focus.
- Keep responsive layouts usable on mobile and desktop.
- Do not duplicate existing components or utilities without checking first.

## 8. Security and data handling
- Never print, commit, or expose `.env`, API keys, tokens, passwords, or personal data.
- Do not read secret values unless strictly necessary; prefer checking variable names in `.env.example`.
- Treat database changes as high impact. Explain migration and rollback implications before applying them.
- Never run destructive SQL, delete user data, reset a database, or force-push without explicit approval.
- Do not claim that authentication, authorization, or RLS is secure without checking the relevant implementation and tests.

## 9. Git and change management
- Inspect `git status` before editing.
- Do not discard, overwrite, or reformat unrelated user changes.
- Avoid `git reset --hard`, force push, mass deletion, and destructive cleanup.
- Keep changes focused and explain the files changed.
- Do not commit or push unless explicitly asked.

## 10. Required response format for coding tasks
Before a substantial implementation, provide:
1. Understanding of the request.
2. Existing files/components/schema that appear relevant.
3. Proposed changes and any assumptions.
4. Risks or scope implications.
5. Tests to run.

After implementation, report:
1. What changed.
2. Files changed.
3. Commands/tests run and their actual results.
4. Remaining issues or manual steps.

If repository evidence is insufficient, ask one focused question or state the uncertainty. Never invent existing files, tables, routes, policies, or behavior.


## User Approval and Execution Rules

1. Never start a new feature or implementation without an explicit user request.
2. For read-only analysis, inspect files and project structure without modifying anything.
3. Before implementing a feature, explain the proposed changes and wait for user approval.
4. Before database migrations, destructive operations, dependency changes, or Git push operations, request explicit approval.
5. Do not interpret permission to run a terminal command as permission to modify project requirements.
6. After completing an approved task, report the results and wait for the next instruction.
7. Do not independently continue to unrelated tasks.
