# 005 — Give toasts a compositor-friendly entrance

- **Status**: DONE
- **Commit**: no-git (repository is not a Git repo)
- **Severity**: LOW
- **Category**: Missed opportunity; interruptibility
- **Estimated scope**: 1 file, ~18 lines

## Problem

`src/components/tasks/TaskManagerDialogs.tsx:59` and `:123` render `.mutation-error` and `.saving-indicator` on state changes. `src/styles/app.css:1330-1346` gives them no transition, so they pop into existence at the bottom-right corner.

## Target

Use a CSS transition with `@starting-style` (Sonner-style timing, kept as an intentional exception to the 300ms UI budget):

```css
.mutation-error,
.saving-indicator {
  opacity: 1;
  transform: translateY(0);
  transition:
    opacity var(--duration-toast) ease,
    transform var(--duration-toast) ease;
}

@media (prefers-reduced-motion: no-preference) {
  .mutation-error,
  .saving-indicator {
    @starting-style {
      opacity: 0;
      transform: translateY(100%);
    }
  }
}
```

`--duration-toast: 400ms` already exists in `src/styles.css`. `translateY(100%)` is relative to the toast's own height, so it works for both one-line and wrapped messages.

## Repo conventions to follow

- CSS transition, not keyframes: toasts can be replaced rapidly and must retarget.
- `ease` (not `ease-out`) is the documented toast personality.
- Reduced motion keeps the opacity fade and drops the translate.

## Steps

1. Add `opacity`, `transform`, and `transition` declarations to the shared toast rule.
2. Add the `@starting-style` block inside `@media (prefers-reduced-motion: no-preference)`.
3. Do not change toast markup, roles (`alert`/`status`), or dismiss behaviour.

## Boundaries

- Do NOT add a toast library.
- Do NOT animate `bottom`/`right`; they trigger layout.
- Do NOT add `will-change` — there is no measured 1px shift.

## Verification

- **Mechanical**: `npm run typecheck && npm run test && npm run build`.
- **Feel check**: trigger a mutation error and the saving indicator. Each must rise into place by its own height over 400ms with `ease`, then settle.
- With reduced motion enabled, only the fade remains.

- **Done when**: toasts no longer appear instantly in normal motion mode.
