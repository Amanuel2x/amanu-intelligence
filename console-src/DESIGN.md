# Console design system

Dark and neutral. Two solid accents. Colours are defined once, in `src/components/afterglow/theme.css`.

## Colour

| Token | Value | Used for |
|---|---|---|
| bg | #0c0c0c | page, header, input well, code snippets |
| surface | #141414 | panes, cards, dialog |
| surface-2 | #1c1c1c | pane headers, hover, selected, empty ticks, heatmap zero |
| border | #262626 | hairlines |
| border-strong | #3a3a3a | outlines that need to read, scrollbar |
| text | #ededed | body, headings, big numbers, sessions, main thread |
| text-muted | #a1a1a1 | labels and supporting copy |
| text-faint | #848484 | line numbers, shortcuts, captions |
| accent | #f0a63a | amber. Notes, builder, active tab, primary button, focus ring, caret, heatmap |
| accent-ink | #0c0c0c | text on amber |
| accent-2 | #8aa4c8 | steel. Code, scout |
| danger | #e5484d | errors only |

## The two-accent rule

Amber and steel are the only hues. Anything that needs a third meaning uses neutral text with a hollow square.

| Meaning | Colour | Marker |
|---|---|---|
| code, scout | steel | filled square |
| notes, builder | amber | filled square |
| sessions, main thread | text | hollow square |

Red is not an accent. It only reports errors.

## Banned

- Gradients
- Glows and blurred shadows
- Glass and backdrop blur
- Coloured tinted card backgrounds
- Decorative sparkles
- Rounded corners
- Raw hex outside theme.css

The pixel button and speech bubble use hard-edged box-shadows to draw pixel borders. That is allowed there only.

## Type, space, shape, motion

Full values are in `design-tokens.json`. Schibsted Grotesk for prose, Martian Mono for data and chrome, Pixelify Sans on About.
Spacing is a 4px base. Radius is 0. Borders are 1px, with 2px for markers and focus.
Motion is short and functional. `prefers-reduced-motion` turns animation and transition off.

## Contrast (WCAG 2.x)

| Foreground | on bg | on surface |
|---|---|---|
| text | 16.71 | 15.74 |
| text-muted | 7.57 | 7.13 |
| text-faint | 5.23 | 4.93 |
| accent | 9.52 | 8.97 |
| accent-2 | 7.66 | 7.22 |

accent-ink on amber is 9.52.

Every pair above passes 4.5. text-faint was raised from #6b6b6b (3.46 on surface) to #848484, which also holds 4.56 on surface-2.
danger is 4.71 on surface and 4.35 on surface-2, so keep error text off surface-2.
Borders are decorative and sit below 3 to 1 (1.72 for border-strong on bg).
