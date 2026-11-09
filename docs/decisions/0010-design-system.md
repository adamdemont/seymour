# 10. The design system

> **Amended November 8, 2026** by [decision 11](0011-new-direction.md): the design system stays; the screens it dresses are the Seymour Navigation prototype's, described in [screens.md](../screens.md), not the first build's.


Decided October 29, 2026: you left the remaining calls to me ("design it the best you see
possible"). The design system is a Claude design artifact with a brand book, a guide and a
live preview for each component, and the logos and icons; its tokens and the code that
made its colors are in [`design/`](../../design/). It's the first item of Phase 2 on the Plan
tab, and every screen in [docs/screens.md](../screens.md) is built from it.

## Decision

- **Eight themes, Midnight the default:** Midnight, Daylight, Paper, Sepia, Meadow, Night,
  Forest and High contrast. Each theme's background, panels and text come from the Seymour
  prototype's themes; the rest was filled in and contrast-checked.
- **One set of tokens for every theme.** A screen uses `ink`, `surface`, `accent-text`
  and so on, never a hex, so it works in all eight. Text is at least 4.5:1 on every
  ground it's used on (7:1 in High contrast); control edges, filled controls, the focus
  ring and feed-type colors at least 3:1. `npm test` checks these.
- **The accent stays your green, `#267937`,** exactly, in the four light themes. On
  Midnight, Night and Forest it's lifted one step (`#2c7e3b` on Midnight) because
  `#267937` is just under 3:1 there (2.85:1 on Midnight's panels); its text tone is lighter (`#45a857` on Midnight).
  High contrast uses `#025a1e` to reach 7:1. When someone picks another accent, Seymour
  works out the same tones for it on the device.
- **Feed-type colors.** Your six stay exact wherever they're legible; elsewhere a tone of
  the same hue is used, worked out per theme group:

  | Type | Light themes | Dark themes | High contrast |
  | --- | --- | --- | --- |
  | Blogs | `#87502C` (yours) | `#A76E49` | `#87502C` |
  | Forums | `#B96703` | `#E17F0E` (yours) | `#A35900` |
  | Podcasts | `#178E34` | `#2F9E44` (yours) | `#037D29` |
  | Video | `#D11515` (yours) | `#E8352D` | `#D11515` |
  | Calendars | `#9F14C2` (yours) | `#BD3FE1` | `#9F14C2` |
  | Software | `#2448D6` (yours) | `#4270FE` | `#2448D6` |

  The eight new ones fill the gaps around the color wheel, so neighbors differ in hue as
  well as lightness: Social magenta `#D04592`, Images teal `#048B7D`, Books violet
  `#8568DB`, Alerts amber `#9D7501`, Status slate `#677E95`, Papers cerulean `#0286A6`,
  Collections stone `#8E7764` and Recipes olive `#708415` (the light-theme tones; the
  design system lists the rest). A type's color is only ever a mark (its icon, badge and
  thread), always beside its icon and name, never text.
- **Colors people choose** (categories, subcategories, tags, log levels) are drawn as
  chosen. Where one would fade into a theme, like Education's pale yellow `#FCFF42` on
  Daylight or Technology's dark blue on Midnight, its dot or thread gets a 1px edge in the
  nearest tone of the same hue that clears 3:1. That's the tone step the accent uses, so
  any color anyone picks stays visible in every theme and still looks like their choice.
- **Type: Ubuntu** for the interface and for reading (weights 300, 400, 500 and 700, with
  italics), kept on the device for offline use. **Fraunces** is the logo's face only. Body
  text is 15px with Tight line spacing; there are 13 named styles for the interface, the
  reader and code.
- **Compact spacing on a 4px base, Soft corners** (4, 6 and 10px, and round for switches
  and counts), 28px controls and 32px rows, and 44px targets with Larger click and touch
  targets or on touch screens.
- **Icons: Lucide** 1.55 (ISC license): 2px strokes on a 24px grid, one icon per feed type
  plus the interface set, always with an accessible name and a tooltip.
- **Twenty components to start:** Button, Menu, TextField, SearchField, Checkbox, Switch,
  Select, SegmentedControl, NavRail, SidebarItem, ItemRow, TypeBadge, Rating, Tooltip,
  Notice, Banner, Dialog, EmptyState, StorageMeter and ProblemCard. The mockups add the
  rest (the reader's parts, the players, the dashboard's widgets) to the design system as
  they're drawn.
- **The nav rail has six tabs:** Dashboard, Items, Feeds, Entertainment, Organize and Logs.
  Entertainment is the one tab a module adds, and it leaves when all its sections are off.

## Why

- **Your defaults are kept** (Midnight, `#267937`, Ubuntu, 15, compact, tight, soft), and
  each was changed only where it would have failed a reader: the dark-theme accent
  differs from yours by one step.
- **Contrast by construction.** Choosing tones by rule, per theme, means a later theme,
  a custom theme or a new accent can be checked by the same code, and the test fails
  before anything unreadable ships.
- **The same hue, not a different color.** A tone keeps a color recognizable across
  themes, where a separate dark-theme palette would make Podcasts green in one theme and
  something else in another.
- **Lucide** is free, has every icon the fourteen types and the interface need in one
  consistent style, and its license allows copying the icons into Seymour's own code.

## Set aside

| Option | Why not |
| --- | --- |
| Figma | You chose Claude design artifacts on October 27, so the designs sit beside the plan and can be commented on |
| Using each hex unchanged in every theme | On Sepia, orange falls to 2.1:1 and green to 2.5:1; on Midnight's panels, brown falls to 2.4:1 and blue to 2.2:1 |
| A separate palette for the dark themes | Types would change color between themes |
| A ring of `rule-strong` around every color dot | Adds an outline to every dot to fix the few pale ones; the edge tone fixes only those, in their own hue |
| Darker default colors for Education and Debug | They're your choices; the edge tone keeps them visible without changing them |
| Inter, Roboto or a system face for the interface | Ubuntu is your default and gives Seymour a face of its own |
| Material Symbols, Phosphor or Heroicons | Material's look is Google's own, and Heroicons lacks several of the type icons; Phosphor would also work, but Lucide's plain 2px stroke sits better beside Ubuntu |
