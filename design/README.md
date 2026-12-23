# Design Sandbox

A scratch space for mocking up UI designs, style explorations, and layout variations **before** applying changes to live files in `app/static/`.

## Workflow
1. **Mockup:** Create standalone HTML/CSS prototypes (or variation comparisons) directly in `design/` (e.g. `design/header-variants.html`).
2. **Review & Iterate:** Preview mockups locally in a browser, gather feedback, and refine until a direction is approved.
3. **Implement:** Apply the approved design to the live app files in `app/static/`, bump asset versions, verify, and commit.
4. **Archive:** Move finished mockups into `design/archive/` (optionally grouped by feature or version, e.g. `design/archive/v0.7-header/`) so the active `design/` folder stays clean while preserving reference history.

## Folder Structure
- `design/` — Active mockups and work-in-progress explorations.
- `design/archive/` — Approved or retired mockups kept for reference.
