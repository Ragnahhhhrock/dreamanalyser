# Dream Analyser design system: "Dawn"

A sunrise poster: tomato sky, cream paper, ink outlines, saffron sun. Deliberately not the purple night sky every other dream site uses.

## Colour
| Token | Hex | Use |
|---|---|---|
| `--t` tomato | `#e8452c` | page ground, accents, theme-color |
| `--c` cream | `#fff4e0` | cards, content band, headline on tomato |
| `--i` ink | `#1a0f0a` | text, outlines, primary buttons, shadows |
| `--s` saffron | `#ffb627` | mic button, theme chips, sun rings |

Text is ink on cream or tomato, cream on tomato for the h1 only. Error text `#a3180a`.

## Type
- Display: Young Serif (logo, h1, h2, step titles, coffee button).
- Body and UI: Instrument Sans 400/500/700, 16px base, 17px inputs (stops iOS zoom).
- h1 `clamp(44px,11vw,84px)` line-height 1; h2 `clamp(30px,7vw,46px)`.

## Shape and motion
- Cards: 3px ink border, 6px radius, hard offset shadow `8px 8px 0 ink`. No blur, no gradients except the sun.
- Buttons: 52px min height, 14px radius; pills are 999px. Touch targets at least 44px.
- Signature: the striped half-sun (repeating radial gradient, cream/saffron/tomato) rising behind the input.
- Dream counter: saffron ticket card under the tagline, huge Young Serif number, counts up on load. Hidden until 10 dreams; the Worker injects the live count into the HTML so it never shifts layout. Preview with `?counter=preview` or `?counter=1234`.
- Motion: the solid-colour sun rings (twelve thin orange, white and yellow rings, each a solid band with a short lighter-tint marker arc to show the spin) counter-rotate and a half sun pops up with scroll from behind a fixed ink horizon bar (mid demo video on mobile, just under it on desktop), ending behind the headline; the counter counts up. All animation off under `prefers-reduced-motion`.

- Progress: while a dream is interpreted the primary button shows a saffron spinner, a stage label (Reading your dream, Looking for symbols, Finding the meaning, Writing it up) and a 6px saffron bar along its bottom edge driven by the streamed answer. A status line under the buttons (shared with the error line, so no layout shift, aria-live) gives the typical time, a still-working note after 24s, and transcription and read-aloud loading notes.

## Voice
Plain and warm. Headline: "Wake up. Write it down. Work it out." For reflection, not advice.

## Assets
`public/favicon.svg` (half-sun on tomato) is the source for `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`. `og.png` is 1200x630 in the same style. Fixed support link and 30 Products 30 Days badge stay in the footer band.
