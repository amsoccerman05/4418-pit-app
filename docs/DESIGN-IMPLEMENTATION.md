# IMPULSE Pit Operations design rules

Keep this app aligned with the [suite design specification](https://github.com/amsoccerman05/4418-team-hub/blob/main/docs/IMPULSE-DESIGN-SYSTEM.md) and the existing `src/design-system.css` V2, rather than introducing another UI library. The primary layout reference is [Fluent 2](https://fluent2.microsoft.design/layout); [Atlassian spacing](https://atlassian.design/foundations/spacing/) informs task grouping.

- Retain IMPULSE branding, DM Sans body and Manrope headings. Use semantic suite colors for text, surfaces, borders, statuses and focus; do not hard-code a light surface or use team colors alone to convey status.
- Use the existing 4px spacing base: `--space-1` through `--space-6` = 4, 8, 12, 16, 24, 32px. Use `--panel-padding` (20px desktop / 16px phone), `--radius-card`, and `--radius-button`. Prefer reusable CSS over page-specific values; physical sizes and intentional data-table density may differ.
- Preserve 44px minimum touch targets for key buttons and form controls, with visible keyboard focus. For checkboxes, make the full associated label a target.
- Make the primary next task obvious; keep secondary actions outlined. Provide explicit words for status, save/sync, coverage and warnings. Never alter reporting or safety semantics when polishing visuals.
- At 390px and narrower, wrap labels and actions, use single-column forms when necessary, and avoid page-wide horizontal scrolling. Dense comparison tables may scroll in their own container. Do not force a field operator to pinch-zoom.
- Before opening a PR, run `npm run build`, `npm test`, and browser tests using the synthetic scouting fixture and demo. Check desktop and mobile, focus indicators, status, counter buttons, assignment controls and report review. Verify that actual data entry, offline queue, sync confirmation, authorization and competition display behavior have not changed. Never test against real student or parent records.
