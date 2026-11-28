# 001 — Add press feedback and gate hover styles to pointer devices

- **Status**: DONE
- **Commit**: no-git (repository is not a Git repo)
- **Severity**: MEDIUM
- **Category**: Physicality & origin; Accessibility
- **Estimated scope**: 2 files, ~70 lines

## Problem

Pressable controls have hover feedback only. There is no `:active` rule anywhere, so clicks and taps on controls used tens of times per day get no physical acknowledgement.

`src/styles/app.css:597-599` — current:

```css
.ui-button:hover:not(:disabled):not(.ui-button--primary):not(.ui-button--danger):not(.ui-button--ghost) {
  background: var(--hover);
}
```

`src/styles/app.css:1004-1007` — current:

```css
.task-card-actions button:hover {
  background: var(--primary-soft);
  color: var(--primary);
}
```

`src/styles/app.css:91-98` — current:

```css
.sidebar-collapse:hover,
.sidebar-mobile-close:hover,
.mobile-menu:hover,
.topbar-icon:hover,
.modal-close:hover {
  background: var(--hover);
  color: var(--text);
}
```

All 16 existing `:hover` rules are ungated, so touch browsers can leave a hover state stuck after a tap.

## Target

`src/styles.css` already defines the exact tokens to use:

```css
--ease-out: cubic-bezier(0.23, 1, 0.32, 1);
--duration-press: 160ms;
```

Add one press transition group and one `:active` group to `src/styles/app.css`:

```css
.ui-button,
.task-card-actions button,
.sidebar-collapse,
.sidebar-mobile-close,
.mobile-menu,
.topbar-icon,
.modal-close,
.task-check,
.subtask-check,
.segmented button,
.team-choice-list button,
.mutation-error button {
  transition: transform var(--duration-press) var(--ease-out);
}

.ui-button:not(:disabled):active,
.task-card-actions button:active,
.sidebar-collapse:active,
.sidebar-mobile-close:active,
.mobile-menu:active,
.topbar-icon:active,
.modal-close:active,
.task-check:not(:disabled):active,
.subtask-check:active,
.segmented button:active,
.team-choice-list button:active,
.mutation-error button:active {
  transform: scale(0.97);
}
```

Move every existing `:hover` rule block into a single capability query:

```css
@media (hover: hover) and (pointer: fine) {
  /* all 16 existing hover rules, unchanged declarations */
}
```

## Repo conventions to follow

- Motion tokens live in `src/styles.css:41-55`; use them, do not add parallel values.
- Component styles live in `src/styles/app.css`; no CSS-in-JS or Tailwind is present.
- Existing hover declarations are paint-only; keep them verbatim, only change where they live.

## Steps

1. Add the two press groups above to `src/styles/app.css` immediately after `.ui-button:disabled`.
2. Extract all 16 top-level rule blocks whose selector contains `:hover` and place them, unchanged, inside one `@media (hover: hover) and (pointer: fine)` block just before the reduced-motion block.
3. Leave `:active` rules outside the media query: `:active` is a real press on touch and must work everywhere.
4. Do not add `transition: all`, `scale(0)`, `ease-in`, or any duration above 300ms.

## Boundaries

- Do NOT change component markup or behavior.
- Do NOT touch `src/styles.css` except to read the existing tokens.
- Do NOT add dependencies.
- If a selector in this plan no longer exists, STOP and report instead of improvising.

## Verification

- **Mechanical**: `npm run typecheck && npm run test && npm run build` — 28 tests must still pass.
- **Feel check**: click a primary button, a task-card icon button, and the mobile menu button. Each must scale down slightly on press and return on release.
- Toggle a touch emulation with `(hover: none)` and confirm no hover background sticks after a tap.
- In DevTools Animations panel at 10% playback, confirm the press settles in 160ms with a strong ease-out, not a linear ramp.

- **Done when**: every listed control has a `:active { transform: scale(0.97) }` rule, and all hover rules are inside the capability query.
