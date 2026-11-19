---
name: code-review
description: Use when reviewing a pull request, staged or unstaged changes, implementation quality, security, maintainability, scope alignment, or readiness before committing changes.
---

# Code Review Skill

## Review method
1. Read the requested diff and inspect surrounding code.
2. Check `git status`; do not overwrite or discard user changes.
3. Prioritize correctness, security, data integrity, tenant isolation, and regressions.
4. Verify that the change matches the requested feature and approved SaaS Indekos scope.
5. Check consistency with existing patterns and dependencies.
6. Run relevant checks only when appropriate and report what was actually run.

## Review priorities
- Cross-tenant data exposure or missing authorization.
- Incorrect role permissions.
- Secrets exposed to client bundles or logs.
- Unsafe SQL, weak validation, or missing RLS.
- Broken server/client component boundaries.
- Incorrect loading/error handling.
- Accessibility and responsive regressions.
- Unnecessary dependencies or unrelated refactors.
- Missing tests for important behavior.

## Findings format
List findings from highest to lowest severity. For each finding include:
- Severity: Critical, High, Medium, or Low.
- File and line reference when available.
- The concrete failure scenario.
- Why it matters.
- A concise recommended fix.

If no findings are identified, say so but mention the limits of the review and tests performed. Do not invent issues to fill the report.
