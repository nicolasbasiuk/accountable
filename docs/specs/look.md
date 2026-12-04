# Spec: Look

Part of the Accountable spec. The summary and the index of areas are in `docs/spec.md`.

## Decisions

Questions settled in the design, and the answers:

| Concern | Answer |
|---|---|
| Six stages, five brand colors | Brand order for the four open stages. A won deal shouldn't look like a warning, so Won is Midnight and Raspberry only means late or overdue |
| Won's Midnight almost vanishes on the dark page (1.35) and black cards (1.74) | In dark mode Won is Sea Mist, the ink on dark, as Midnight is the ink on light. Lost's column block, Sea Mist in light mode, is Midnight in dark mode, so Won and Lost never look the same |
| Black menus, tooltips and messages would vanish over black panels | In dark mode they're Midnight, lighter than the panels they open over. Messages are already Midnight in light mode, so they don't change |
| The top bar, and the brand's rule against a line across the top of a page | It's the page's own color, with no line or shadow under it, even while the page scrolls under it |
| Your initials' color | Sea Green with Midnight initials in both themes, the brand's primary pair. Everyone's circle looks the same, since only your own shows |

## Look

Fonts:

| Use | Font |
|---|---|
| Headings, body, labels | Instrument Sans |
| Money, percentages, counts, dates, chart axes, the search box's shortcut | JetBrains Mono, with digits of equal width |
| The one line under the Dashboard heading, such as "6 follow-ups are overdue and 4 deals are late." | Instrument Serif |

Colors, in light mode, the default, and dark mode (G10). System uses one or the other:

| Use | Light | Dark |
|---|---|---|
| Page | `#F0F4F5` | `#04232E` |
| Panels, cards and dialogs, rounded, no outline | White | Black |
| Menus, tooltips, search results and the user menu | White | Midnight |
| Copilot panel | White | Black |
| Copilot button | Text color icon, Sea Green with a Midnight icon while the panel is open | The same |
| Top bar | The page's color | The same |
| Search box | White, with secondary text until you type | Black |
| Your initials | Sea Green circle, 32 pixels, Midnight initials, semi-bold | The same |
| Text | Midnight `#073B4C` | Sea Mist `#CDD8DB` |
| Secondary text | `#4F6C78` | `#93A9B1` |
| Links | Midnight, underlined | Sea Mist, underlined |
| Focus ring | Cerulean | Cerulean |
| Main button | Sea Green, Midnight text | The same |
| Delete button | Raspberry, white text | The same |
| Late and overdue | Raspberry tag, white text | The same |
| Messages | Midnight, white text, Sea Green action | The same |
| Small green, gold or coral text | `#047A5B`, `#8A5D00`, `#B3452A` | `#51E2BC`, `#FFD47D`, `#F9AE97` |

| Stage | Color | | Status | Color |
|---|---|---|---|---|
| New | Sea Green | | Lead | Coral |
| Qualified | Marigold | | Qualified | Marigold |
| Proposal | Coral | | Customer | Sea Green |
| Negotiation | Cerulean | | | |
| Won | Midnight, or Sea Mist in dark mode | | | |
| Lost | `#6B818A` | | | |

- A stage or status is a colored dot with its name in the text color, except in the pipeline's column blocks and the funnel, which are filled with the stage's color. Their text is Midnight, or white on Cerulean and Midnight. Lost's column block is Sea Mist `#CDD8DB` with Midnight text, because no text is readable enough on Lost's gray-blue. In dark mode, where Sea Mist is Won's, Lost's block is Midnight with Sea Mist text. The name is always there: Marigold and Coral are too close to tell apart by color alone.
- Charts: one scale each, hairline grid, no gradients, labels in the text color. Sea Green, Marigold and Coral are under 3 to 1 against white, so in light mode a thin line in one of them uses its darker shade, and a bar in one has its value beside it. Against black all five brand colors are above 5 to 1, so dark mode's lines use them as they are. Each chart has a tooltip, which the keyboard can reach too, and a table view of its figures.
- No border on one edge of a panel, and no line across the top of a page. Gradients are avoided.
- Shadows are soft and few: on a card being dragged, on dialogs, on menus and on the copilot's panel. In dark mode they're black.
- Words are short and plain, with no exclamation marks. Buttons say what they do: "Add deal", "Log activity", "Delete contact", "Sign in", "Sign out".
- The sign-in screen is the page's color with one panel on it, the same panel as everywhere else: rounded, no outline.

## Chosen look

Mockup D, Stream with blocks: `docs/mockups/d-stream-blocks.html`, with `d-stream-blocks-dashboard.png` and `d-stream-blocks-pipeline.png` beside it. It's the reference for how the dashboard and pipeline look. Where it and this spec differ, this spec is right: for example, overdue follow-ups show their date, which mockup D doesn't. Dark mode has no mockup: it's mockup D in the dark colors above, and `docs/changes/dark-mode/screenshots/` has the dashboard and the pipeline in both modes. The top bar, the search results, the user menu, the copilot's panel and the sign-in screen have no mockup either: they follow this spec and the brand skill, and the top bar sits above mockup D's page heading.
