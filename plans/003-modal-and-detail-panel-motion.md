# 003 — Animate modal and right-side detail panel enter/exit

- **Status**: DONE
- **Commit**: no-git (repository is not a Git repo)
- **Severity**: MEDIUM
- **Category**: Missed opportunity; interruptibility
- **Estimated scope**: 2 files, ~55 lines

## Problem

`src/components/ui/Modal.tsx:24` returns `null` when closed, and the panel appears instantly. The right-side task detail panel (`side="right"`) is an occasional drawer that teleports into view.

Current `src/styles/app.css:1030-1055`:

```css
.modal-backdrop {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.36);
}

.modal-panel {
  position: relative;
  display: flex;
  flex-direction: column;
  width: min(100%, 520px);
  max-height: min(88dvh, 820px);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--card);
  overflow: hidden;
}

.modal-layer--right .modal-panel {
  width: min(100%, 460px);
  height: 100dvh;
  max-height: 100dvh;
  border: 0;
  border-left: 1px solid var(--border);
  border-radius: 0;
}
```

## Target

Use CSS transitions (retargetable), driven by a `data-state` attribute. Keep the existing focus trap and focus restoration exactly as-is.

`src/components/ui/Modal.tsx` — add:

```tsx
const [mounted, setMounted] = useState(open)
const [visible, setVisible] = useState(false)

useEffect(() => {
  if (open) {
    setMounted(true)
    const frame = requestAnimationFrame(() => setVisible(true))
    return () => cancelAnimationFrame(frame)
  }
  setVisible(false)
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const timer = window.setTimeout(() => setMounted(false), reduce ? 0 : 250)
  return () => clearTimeout(timer)
}, [open])
```

Replace `if (!open) return null` with `if (!mounted) return null`, and set `data-state={visible ? 'open' : 'closed'}` on `.modal-layer`.

`src/styles/app.css` — add:

```css
.modal-backdrop {
  opacity: 1;
  transition: opacity var(--duration-panel) var(--ease-out);
}

.modal-panel {
  opacity: 1;
  transform: scale(1);
  transform-origin: center;
  transition:
    opacity var(--duration-panel) var(--ease-out),
    transform var(--duration-panel) var(--ease-out);
}

.modal-layer--right .modal-panel {
  transform: translateX(0);
}

@media (prefers-reduced-motion: no-preference) {
  .modal-layer[data-state='closed'] .modal-backdrop { opacity: 0; }
  .modal-layer[data-state='closed'] .modal-panel { opacity: 0; transform: scale(0.96); }
  .modal-layer--right[data-state='closed'] .modal-panel { transform: translateX(100%); }
}
```

In reduced motion the closed state must apply opacity only (no transform) via plan 002's override.

## Repo conventions to follow

- Tokens: `--duration-panel: 250ms`, `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)` in `src/styles.css`.
- Modals stay centred; only the right-side drawer uses `translateX(100%)`.
- CSS transitions, not keyframes, because modals can be opened/closed rapidly.

## Steps

1. Edit `src/components/ui/Modal.tsx` as above; keep `role="dialog"`, `aria-modal`, focus trap, Escape handler, and focus restoration unchanged.
2. Add the transition and `data-state` rules to `src/styles/app.css`.
3. Ensure the 250ms unmount timeout matches `--duration-panel`.
4. Verify rapid double-open/close does not leave two panels mounted.

## Boundaries

- Do NOT change `ConfirmDialog`, `DuplicateDialog`, or `TaskDetailPanel` internals.
- Do NOT add a motion library.
- Do NOT animate `width`/`height`/`top`/`left`.

## Verification

- **Mechanical**: `npm run typecheck && npm run test && npm run build`.
- **Feel check**: open a task detail panel — it must slide in from the right in 250ms with `--ease-out`; close it with Escape — it must leave the same way. Centre modals scale from 0.96, never from 0.
- Spam open/close twice quickly; the panel must retarget, not restart from zero.
- With reduced motion enabled, the panel must appear/disappear with no movement but preserve opacity feedback.

- **Done when**: enter and exit are both transitioned, focus is restored to the trigger, and no transform animates under reduced motion.
