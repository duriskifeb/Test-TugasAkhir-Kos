---
name: nextjs-app-router
description: Use when implementing or reviewing Next.js App Router routes, layouts, pages, React components, server actions, route handlers, data fetching, metadata, or TypeScript code in this repository.
---

# Next.js App Router Skill

## First inspect
- Read `package.json` and identify the installed Next.js and React versions.
- Inspect the existing `src/app` or `app` structure and current conventions.
- Check whether the project uses `src/`, route groups, aliases, and existing server/client boundaries.
- Do not assume APIs from a different Next.js version.

## Implementation rules
1. Use App Router conventions already present in the repository.
2. Keep components Server Components by default. Add `"use client"` only when browser APIs, state, effects, or event handlers require it.
3. Keep secrets and privileged Supabase operations in server-only code.
4. Validate inputs in server actions and route handlers; never rely only on client validation.
5. Use existing authentication and authorization helpers rather than duplicating them.
6. Handle loading, error, not-found, and empty states where relevant.
7. Avoid unnecessary dependencies and avoid moving files just to impose a preferred structure.
8. Preserve existing route names and URL behavior unless the requirement explicitly changes them.

## Data and rendering
- Inspect the current data-fetching pattern before adding another.
- Avoid exposing private tenant data in public routes or client props.
- Use appropriate caching/revalidation behavior for the installed Next.js version and data sensitivity.
- Do not cache user-specific or tenant-specific data in a way that can leak across sessions or tenants.

## Validation
Run the repository's existing scripts from `package.json` where available, such as lint, typecheck, and build. Report commands and actual results. Do not claim success if a command was not run.
