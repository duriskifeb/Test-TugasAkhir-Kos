---
name: supabase-multitenant
description: Use when working on Supabase authentication, PostgreSQL schema, SQL migrations, Row Level Security, tenant isolation, role permissions, queries, storage policies, or data access in the SaaS Indekos project.
---

# Supabase and Multi-Tenant Skill

## Mandatory discovery
1. Inspect existing Supabase client/server utilities and installed package versions.
2. Inspect migrations, schema definitions, generated database types, and current RLS policies.
3. Identify the authenticated user, role source, tenant ownership relation, and any manager scope.
4. Do not invent table names, columns, foreign keys, policies, or tenant-resolution logic.

## Tenant isolation
- Treat tenant isolation as a security boundary, not just a UI filter.
- Derive the active user and authorized tenant on the trusted server/database side.
- Never trust a tenant identifier supplied only by a browser request.
- Ensure policies restrict reads and writes to records the current user is authorized to access.
- Check cross-tenant read, insert, update, and delete cases.
- Apply least privilege to `admin`, `owner`, `manager`, and `renter`; verify actual approved permissions before implementing.
- Do not assume a manager can access multiple branches or tenants unless the schema and requirements explicitly support it.

## Supabase security
- Keep service-role credentials server-side only.
- Prefer user-scoped clients for normal authenticated operations.
- Validate input and handle Supabase errors explicitly.
- Review Storage policies if files are uploaded.
- Do not disable RLS to make a query work.
- Do not expose personal information unnecessarily.

## Schema changes
Before a migration:
1. Explain why the change is required.
2. Identify affected tables, relationships, indexes, constraints, and policies.
3. Explain data migration and rollback considerations.
4. Ask for approval before applying destructive or production-impacting changes.
5. Update generated types and related application code if the project uses them.

## Testing checklist
- User A cannot read or modify User B's tenant data.
- A manager is limited to the scope explicitly assigned.
- A renter cannot access owner/admin operations.
- Unauthenticated requests are rejected where authentication is required.
- Public promotional data exposes only intended fields.
- RLS behavior is tested independently of UI visibility.

Never claim the system is secure solely because a tenant filter exists in application code.
