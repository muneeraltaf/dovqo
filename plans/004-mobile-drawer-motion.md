# 004 — Animate the mobile navigation drawer and scrim

- **Status**: DONE
- **Commit**: no-git (repository is not a Git repo)
- **Severity**: MEDIUM
- **Category**: Missed opportunity; performance
- **Estimated scope**: 2 files, ~30 lines

## Problem

`src/styles/app.css:2130-2141` — current:

```css
.sidebar {
  position: fixed;
  top: 0;
  left: 0;
  z-index: var(--z-mobile-sidebar);
  width: 270px;
  transform: translateX(-100%);
}

.sidebar--open {
  transform: translateX(0);
}
```

The drawer and its scrim (`Sidebar.tsx:80`) snap between states. This is a spatially connected, occasional interaction that needs a bridge.

## Target

`src/components/layout/Sidebar.tsx:80` — keep the scrim mounted so it can animate out:

```tsx
<div
  className="sidebar-scrim"
  data-open={mobileNavOpen}
  onClick={() => setMobileNavOpen(false)}
  aria-hidden="true"
/>
```

`src/styles/app.css`, inside `@media (max-width: 900px)`:

```css
.sidebar {
  transition: transform var(--duration-drawer) var(--ease-drawer);
}

.sidebar-scrim {
  display: block;
  position: fixed;
  inset: 0;
  z-index: var(--z-scrim);
  background: rgba(0, 0, 0, 0.32);
  opacity: 0;
  pointer-events: none;
  transition: opacity var(--duration-ui) var(--ease-out);
}

.sidebar-scrim[data-open='true'] {
  opacity: 1;
  pointer-events: auto;
}
```

`--duration-drawer: 500ms` and `--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1)` already exist in `src/styles.css`.

## Repo conventions to follow

- Animate `transform` on the drawer and `opacity` on the scrim only; both are compositor properties.
- Do not animate `margin-left` on `.app-shell` — that would reflow the whole page every frame.
- Reduced motion (plan 002) removes the transform transition but leaves the closed transform value.

## Steps

1. Make the scrim always rendered with `data-open` as above.
2. Add the transition and scrim state rules inside the existing 900px media query.
3. Keep the base `.sidebar-scrim { display: none; }` rule outside the media query.
4. Confirm clicking the scrim and the close button both set `mobileNavOpen` to false.

## Boundaries

- Do NOT change desktop sidebar collapse behaviour.
- Do NOT add gesture/drag handling; this is a simple class/attribute toggle.
- Do NOT touch `Topbar.tsx`.

## Verification

- **Mechanical**: `npm run typecheck && npm run test && npm run build`.
- **Feel check**: below 900px, open the menu — the panel travels in from the left in 500ms with a drawer curve while the scrim fades in over 200ms. Close it — both reverse together.
- Scroll the page while the drawer animates; the page must not reflow.
- Reduced motion: the drawer snaps into place with no slide, scrim fades.

- **Done when**: no layering shift occurs during animation and the scrim no longer teleports.
