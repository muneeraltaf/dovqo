# 006 — Give first-run team onboarding a restrained entrance

- **Status**: DONE
- **Commit**: no-git (repository is not a Git repo)
- **Severity**: LOW
- **Category**: Missed opportunity; cohesion
- **Estimated scope**: 1 file, ~28 lines

## Problem

`src/components/team/TeamGate.tsx:18-20` renders the first workspace creation screen as a plain card. This is a rare, first-time moment, which AUDIT.md §1 says is where the delight budget lives. It currently has zero motion.

## Target

One entrance per container: animate the direct children of `.team-onboarding` only, with non-uniform 30–80ms delays. Do not animate the card itself and its children (one entrance per container rule).

```css
.team-onboarding > * {
  opacity: 1;
  transform: translateY(0);
}

@media (prefers-reduced-motion: no-preference) {
  .team-onboarding > * {
    animation: onboarding-in 250ms var(--ease-out) both;
  }

  .team-onboarding > *:nth-child(1) { animation-delay: 0ms; }
  .team-onboarding > *:nth-child(2) { animation-delay: 50ms; }
  .team-onboarding > *:nth-child(3) { animation-delay: 90ms; }
  .team-onboarding > *:nth-child(4) { animation-delay: 120ms; }
  .team-onboarding > *:nth-child(n + 5) { animation-delay: 150ms; }

  @keyframes onboarding-in {
    from { opacity: 0; transform: translateY(8px); }
    to { opacity: 1; transform: translateY(0); }
  }
}
```

Under reduced motion plan 002 maps `animation-name` to `fade-only`, so only opacity remains. The whole group finishes under 300ms and never blocks interaction.

## Repo conventions to follow

- Use `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)` from `src/styles.css`.
- Stagger delays are non-uniform and capped at 150ms.
- This is a first-run surface, not a high-frequency list.

## Steps

1. Add the rule and keyframes to `src/styles/app.css` near `.team-onboarding`.
2. Do not add motion to `.team-choice-list button` or form fields individually — the container entrance carries them.
3. Confirm reduced motion still shows all content immediately.

## Boundaries

- Do NOT touch `TeamGate.tsx`.
- Do NOT animate the task list, sidebar links, or dashboard cards — those are high-frequency surfaces.
- Do NOT add a motion library.

## Verification

- **Mechanical**: `npm run typecheck && npm run test && npm run build`.
- **Feel check**: with a fresh account, open the team gate. The heading, description, and form arrive as one short wave, not a queue; every control is clickable as soon as it is visible.
- In DevTools Animations panel, confirm the total group duration is under 300ms.

- **Done when**: the onboarding card has a single staggered entrance and no child re-staggers.
