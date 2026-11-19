---
name: frontend-design
description: Use when designing, implementing, or reviewing user interfaces, pages, forms, dashboards, responsive layouts, visual systems, and dynamic promotional pages for the SaaS Indekos project.
---

# Frontend Design Skill

## Goal
Create clear, polished, accessible interfaces that fit the existing SaaS Indekos design system and approved project scope.

## Workflow
1. Inspect existing pages, layouts, components, styles, and dependencies before designing.
2. Identify the user role and task the screen supports.
3. Reuse existing components and design tokens. Do not introduce a new UI library without approval.
4. Present a concise layout plan before broad UI changes.
5. Implement responsive states for mobile, tablet, and desktop.
6. Check loading, empty, error, success, disabled, and validation states.
7. Run the available lint, type-check, and build commands when appropriate.

## Design principles
- Prioritize information hierarchy and task clarity over decoration.
- Use consistent spacing, typography, colors, borders, and interaction patterns.
- Use semantic HTML and accessible labels.
- Ensure keyboard navigation and visible focus states.
- Avoid excessive gradients, shadows, animations, and unnecessary cards.
- Do not invent brand assets, logos, copy, or business data.
- Do not hardcode tenant-specific colors or content when the existing dynamic customization system should supply them.

## Indekos-specific guidance
- Distinguish the public promotional page from the authenticated operational dashboard.
- Make role-specific navigation and actions clear.
- For the promotional page, support only the customization options already represented in requirements/schema, such as palette, content, supported elements, and section ordering.
- Preview customized pages with safe defaults and handle missing optional content.
- Never imply that a UI control is functional unless it is connected to a real action.

## Deliverable
Summarize the pages/components changed, responsive behavior considered, accessibility considerations, and checks performed.
