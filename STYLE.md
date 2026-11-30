# Yoph Suite — style guide

The suite should feel like one calm product: white surfaces, soft corners, one accent, nothing shouting. When in doubt, remove something. A new visitor starts with empty folders — no sample documents, drawings or tasks.

## Colour

One accent, used sparingly. Everything else is neutral.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--accent` | `#dd7e6b` | `#dd7e6b` | Primary buttons, active nav, links, focus rings, the one number that matters |
| `--accent-soft` | `rgba(221,126,107,.12)` | `rgba(221,126,107,.16)` | Active nav pill, selected rows, tool icons |
| `--bg` | `#f7f8f9` | `#131314` | Page background |
| `--surface` | `#ffffff` | `#1e1f20` | Cards, rail, paper, dialogs |
| `--surface-2` | `#f1f3f4` | `#282a2c` | Hover fills, chips, insets |
| `--text` | `#1f1f1f` | `#e6e6e6` | Body copy |
| `--dim` | `#747775` | `#9aa0a6` | Secondary copy, metadata |
| `--line` | `#e6e8eb` | `#2b2d2f` | Hairline borders |

Rules:

- Never introduce a second accent hue. Success, warning and danger are expressed with the accent, neutral text, or plain language.
- Accent fills are for one primary action per screen. A second button on the same row is `outline` or `ghost`.
- Text on the accent is `--accent-ink` (white). Do not put the accent on the accent.
- Large areas stay neutral. Tint, don't flood: `--accent-soft` is the strongest tint allowed behind content.

## Type

One family for UI, one for documents.

- UI: `Inter`, falling back to Roboto and the system stack. Weights 400, 550, 600, 650.
- Documents: a serif (`Iowan Old Style` / Georgia) at 16px / 1.7, because a page should look like paper.
- Sizes: 34px hero, 24px page title, 22px section head, 16px card title, 13.5px body, 12px meta, 11.5px labels.
- Letter-spacing: `-0.03em` on hero, `-0.01em` on headings, `0.08em` uppercase on section labels.
- Sentence case everywhere. No ALL CAPS except the small section labels.

## Shape and space

- Radii: `8` small controls, `12` inputs and rows, `16` cards, `24` dialogs and the composer, `999` pills.
- Nothing is square except hairline dividers. Nothing is a sharp rectangle with a border and a shadow.
- Spacing scale: 4, 6, 8, 10, 14, 18, 26, 34. Page padding 30/34 desktop, 20/18 mobile.
- Borders are 1px `--line`. Shadows are for things that float: cards on hover, dialogs, the composer. Never both a heavy border and a heavy shadow.

## Components

- **Button**: pill, 36px tall. `primary` (accent fill), `outline` (border), `ghost` (text), `icon` (36px circle, no fill). One primary per screen.
- **Input**: 38px, 12px radius, 1px border. Focus replaces the border with the accent and adds a 3px `--accent-soft` ring. No inner shadows.
- **Card**: white, 1px border, 16px radius, 18px padding. Hover only lifts cards that are clickable.
- **Chip**: 24px pill on `--surface-2`, 11.5px. `accent` variant for counts and states.
- **Dialog**: centred sheet, 24px radius, one primary action, `danger` for destructive ones. Always confirm destructive actions in a sentence, not a warning icon.
- **Toast**: dark pill, bottom centre, 2.6s. Never used for errors that need action.
- **Empty state**: dashed 16px box, one line of text, one icon. Say what to do next.

## Layout

- Fixed rail (232px) on the left with the brand, the tools, then Files, Help, Settings pinned to the bottom. Under 980px it becomes a horizontal strip.
- Content is one column, max 1180px, with a single left edge. No centred marketing blocks inside tools.
- Page headers are a small title plus actions on the right. No subtitles, no eyebrows, no breadcrumb theatre.
- Two-pane screens (AI, Files) put the list on the left, the working area on the right, 16px apart.
- Under 760px sheets dock to the bottom of the screen, and rows wrap rather than scroll sideways. Nothing may depend on a drag or a hover: planner cards carry a menu, calendar days open a sheet, delete buttons stay visible.

## Writing

- Short sentences, sentence case, no exclamation marks.
- Describe the action, not the storage. Say "your files", not where they are kept.
- Button labels are verbs: Save, Add, Create, Delete, Reset.
- Empty states invite the next action: "No drawings yet. Start one."

## Motion

- 140ms on colour and background, 150ms on hover lift, 160ms on dialogs.
- No bouncing, no spring, no entrance animation for content that is already there.
