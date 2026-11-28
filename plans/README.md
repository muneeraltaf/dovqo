# Animation improvement plans

Audit source: `improve-animations` (Emil Kowalski skill pack). Commit stamp for all plans: `no-git` — this project is not a Git repository.

| # | Title | Severity | Category | Status |
| --- | --- | --- | --- | --- |
| 001 | Add press feedback and gate hover styles to pointer devices | MEDIUM | Physicality & origin; Accessibility | DONE |
| 002 | Replace blanket reduced-motion kill switch with targeted overrides | MEDIUM | Accessibility | DONE |
| 003 | Animate modal and right-side detail panel enter/exit | MEDIUM | Missed opportunity; Interruptibility | DONE |
| 004 | Animate the mobile navigation drawer and scrim | MEDIUM | Missed opportunity; Performance | DONE |
| 005 | Give toasts a compositor-friendly entrance | LOW | Missed opportunity; Interruptibility | DONE |
| 006 | Give first-run team onboarding a restrained entrance | LOW | Missed opportunity; Cohesion | DONE |

## Recommended execution order

1. **002** first — establishes correct reduced-motion semantics before new animations are added.
2. **001** — adds the shared interaction tokens/conventions and hover gating.
3. **003**, **004**, **005**, **006** — independent surface animations; any order.

## Dependencies

- 003, 004, 005 and 006 rely on the motion tokens already present in `src/styles.css` and on plan 002's reduced-motion overrides.
- 001's hover gating is independent but should land before the new animations so all pointer styles follow one rule.

## Audit summary

Vetted findings: 2 MEDIUM press-feedback findings and 1 LOW icon-button press finding (merged into 001); 1 MEDIUM reduced-motion finding (002). Missed opportunities: mobile drawer (004), modal/detail panel (003), toasts (005), onboarding (006). Easing, duration, interruptibility and performance categories returned no existing defects.
