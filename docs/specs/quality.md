# Spec: Quality

Part of the Accountable spec. The summary and the index of areas are in `docs/spec.md`.

## Decisions

Questions settled in the design, and the answers:

| Concern | Answer |
|---|---|
| White text on Cerulean (contrast 3.96) and Raspberry (3.62) is below the usual 4.5 | The exact brand colors (Q3) |
| The Cerulean focus ring is under 3 to 1 on Sea Green (2.1), Marigold (2.4) and dark mode's Sea Mist (2.7) | Kept as it is, 3 pixels wide (Q2) |

## Requirements

- **Q1** Works in current Chrome from 1280 by 720 up, checked at 1280 by 720, 1440 by 900 and 1920 by 1080.
- **Q2** Everything can be done with the keyboard, focus is always visible, and every control has a name a screen reader can read.
- **Q3** Text contrast is at least 4.5 in both modes, except the brand's white on Cerulean and Raspberry, which is always semi-bold and at least 14 pixels. Color is never the only sign of anything.
- **Q4** Motion is short, and off when the computer asks for reduced motion.
- **Q5** No errors in the browser's console on any screen or action, except the one Chrome writes itself when a request fails: a record that's been deleted, a conflict, a failed save, a server that can't be reached, or a sign-in that's refused or has ended. A copilot problem in K7 or K8 answers 200, so it writes nothing there.
