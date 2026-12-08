# Dream Analyser design system: "Clear day"

A daylight travel poster: flat bands of blue sky, cream paper clouds with ink outlines, one solid saffron sun. Deliberately not the purple night sky every other dream site uses. (Replaced the tomato-red "Dawn" scheme in Dec 2026.)

## Colour
| Token | Hex | Use |
|---|---|---|
| `--t` sky blue | `#1f6fd1` | page ground below the horizon, accents, theme-color |
| `--s1`..`--s4` sky bands | `#1f6fd1` `#3a8ae0` `#5fa5ec` `#8ec4f6` | hero sky, top to horizon |
| `--c` cream | `#fff4e0` | cards, clouds, content band, logo and h1 on blue |
| `--i` ink | `#1a0f0a` | text, outlines, primary buttons, shadows |
| `--s` saffron | `#ffb627` | the sun, counter, theme chips, progress |

Text is ink on cream; cream (with ink stroke on the h1) on blue. Error text `#a3180a`.

## Type
- Display: Young Serif (logo, h1, h2, step titles, coffee button).
- Body and UI: Instrument Sans 400/500/700, 16px base, 17px inputs (stops iOS zoom).
- h1 `clamp(44px,11vw,84px)` line-height 1; h2 `clamp(30px,7vw,46px)`.

## Shape and motion
- Cards: 3px ink border, 6px radius, hard offset shadow `8px 8px 0 ink`. No blur, no soft gradients: the sky is hard-edged bands.
- Buttons: 52px min height, 14px radius; pills are 999px. Touch targets at least 44px.
- Signature: one solid round saffron sun with an ink outline, rising through drawn cream clouds.
- Dream counter: saffron ticket card under the tagline, huge Young Serif number, counts up on load. Hidden until 10 dreams; the Worker injects the live count into the HTML so it never shifts layout. Preview with `?counter=preview` or `?counter=1234`.
- Night to day: the page opens at night (sky bands `#0a1838` `#0f2148` `#152b59` `#1c376b`, deep navy, never purple), with stars, slate clouds (`#4d6496`) and a cream crescent moon. Scrolling blends the bands night to dawn (peach horizon `#ffc58a`) to clear day while the moon sinks into the cloud bank and the sun rises in its place. Reduced motion shows day.
- Motion: clouds drift on slow loops (back layer behind the sun, front layer and a horizon cloud bank in front); the sun rises with scroll from behind the cloud bank at the middle of the demo video and settles near the top of the screen; the counter counts up. All animation off under `prefers-reduced-motion`.

- Progress: while a dream is interpreted the primary button shows a saffron spinner, a stage label (Reading your dream, Looking for symbols, Finding the meaning, Writing it up) and a 6px saffron bar along its bottom edge driven by the streamed answer. A status line under the buttons (shared with the error line, so no layout shift, aria-live) gives the typical time, a still-working note after 20s, and transcription and read-aloud loading notes.

## Voice
Plain and warm. Headline: "Wake up. Write it down. Work it out." For reflection, not advice.

## Assets
`public/favicon.svg` (sun and cloud on blue bands) is the source for `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`. `og.png` is 1200x630 in the same style. Fixed support link and 30 Products 30 Days badge stay in the footer band.
