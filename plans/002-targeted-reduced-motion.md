# 002 — Replace blanket reduced-motion kill switch with targeted overrides

- **Status**: DONE
- **Commit**: no-git (repository is not a Git repo)
- **Severity**: MEDIUM
- **Category**: Accessibility
- **Estimated scope**: 1 file, ~30 lines

## Problem

`src/styles/app.css:2220-2228` — current:

```css
@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    scroll-behavior: auto !important;
    transition-duration: 0.01ms !important;
    animation-duration: 0.01ms !important;
  }
}
```

This collapses every transition and animation on `*` to 0.01ms. AUDIT.md §6 requires reduced motion to be **fewer and gentler animations, not zero**: keep opacity/colour feedback that aids comprehension, remove positional movement.

## Target

```css
@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    scroll-behavior: auto !important;
  }

  .ui-button,
  .task-card-actions button,
  .sidebar,
  .sidebar-scrim,
  .modal-panel,
  .modal-backdrop,
  .mutation-error,
  .saving-indicator,
  .team-onboarding > * {
    transition-property: opacity, color, background-color, border-color !important;
    animation-name: fade-only !important;
  }
}

@keyframes fade-only {
  from { opacity: 0; }
  to { opacity: 1; }
}
```

Static transforms stay intact (e.g. the closed mobile sidebar at `translateX(-100%)`); only the animated transform is removed. Decorative opacity fades remain.

## Repo conventions to follow

- Motion tokens remain in `src/styles.css`.
- The reduced-motion block is the last block in `src/styles/app.css`.
- No global `!important` on duration; only the narrow `transition-property`/`animation-name` overrides above.

## Steps

1. Replace the existing reduced-motion block with the target block.
2. Add the `fade-only` keyframes after it.
3. Ensure any transform-based `@starting-style` rules added by plans 003/004/005 live inside `@media (prefers-reduced-motion: no-preference)` so they never apply in reduced-motion mode.
4. Confirm no remaining `transition-duration: 0.01ms` in the repository.

## Boundaries

- Do NOT set `transform: none !important` globally; it would break the closed sidebar and closed modal states.
- Do NOT remove all motion; opacity feedback must survive.
- Do NOT touch component files.

## Verification

- **Mechanical**: `npm run typecheck && npm run test && npm run build`.
- **Feel check**: enable `prefers-reduced-motion: reduce` in DevTools Rendering. Open a modal and the mobile drawer: they must appear instantly with no slide/scale, but button hover/press colour feedback and toast fades must still be visible.
- Confirm the mobile sidebar is still off-screen when closed.

- **Done when**: no blanket duration override remains and opacity feedback is present in reduced-motion mode.
