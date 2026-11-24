# Round 16: how Seymour looks and reads (plan)

Written November 23, 2026, after round 15. The same audit found Settings' Appearance,
Reading and Accessibility groups short of what the Features tab promised (0.14.1, 12.3,
12.4, 12.14), and Accessibility empty. This fills them with what matters most.

## Decided (prototype round 16, approved by me November 23)

- **Appearance:** Theme adds Paper and Sepia (the design system's two warm themes) to
  This device's, Light and Dark, as a list since five don't fit a phone's row. Text size
  (Smaller, Standard, Larger, Largest) sets Seymour's own words on this device; what you
  read keeps its own size.
- **Reading:** Reader colors (Seymour's, Paper, Sepia, Dark) give an article's page its
  own colors whatever the app's theme; Justify text runs lines to both edges with
  hyphens. Both on this device.
- **Accessibility, all on this device:** Contrast (This device's, More: stronger grays,
  rules and a thicker focus ring in every theme), Motion (This device's, Less: no
  transitions, animations or smooth scrolling), Larger controls (44 pixels and up), and
  Long press (Short, Standard, Long) for a row's menu.
- **Checked:** Paper and Sepia, each with and without More contrast, pass axe's color
  checks on a list, the reader and Settings.
- **Not yet:** accent color and density (12.3) need their own look at contrast and
  layout; captions and transcript sizes (12.14) come with Playback.

## Steps

1. All of it, in one pull request.
