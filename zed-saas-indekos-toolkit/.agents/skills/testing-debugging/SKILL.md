---
name: testing-debugging
description: Use when investigating bugs, runtime errors, failed builds, TypeScript errors, broken UI, API failures, authentication issues, or validating features and regressions in this repository.
---

# Testing and Debugging Skill

## Workflow
1. Reproduce or inspect the reported failure before changing code.
2. Capture the exact error, command, route, and relevant logs.
3. Trace the issue to its source; do not hide symptoms with broad try/catch blocks or disabled checks.
4. Inspect related code and recent Git changes.
5. State the likely cause and a minimal fix plan.
6. Make a focused change.
7. Run the narrowest relevant test first, then broader checks.

## Checks
Use scripts that actually exist in `package.json`. Common checks may include:
- lint
- typecheck or `tsc --noEmit`
- unit/integration tests
- production build

Do not assume a script exists. Do not install a new testing framework without approval.

## Regression considerations
- Check the affected role and route.
- Check tenant isolation for data-related changes.
- Check loading, empty, error, and success states.
- Check responsive behavior for UI changes.
- Check that unrelated existing functionality remains intact.

## Reporting
Report:
- Reproduction steps.
- Root cause, or clearly label it as a hypothesis.
- Files changed.
- Commands run and actual outputs/status.
- Remaining risks and untested cases.

Never claim a bug is fixed or tests pass unless verified.
