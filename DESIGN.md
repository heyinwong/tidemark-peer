---
project: "TideMark"
aesthetic: "Swiss hydrographic coastal sun, tide and weather instrument"
mode: "light-first"
tokens:
  colors:
    bg: "#F6F8FA"
    surface: "#FFFFFF"
    ink: "#0B1F30"
    ink_muted: "#4F6475"
    border: "#D4DEE6"
    accent: "#116A73"
    accent_hover: "#0B5158"
    solar: "#B55D16"
    warn: "#A63D24"
  fonts:
    sans: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Helvetica Neue', sans-serif"
    mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace"
  radius:
    sm: "4px"
    md: "8px"
    pill: "999px"
  spacing_base: "4px"
---

# Design Intent

## Domain & Audience
- **Who uses this**: Coastal birders, dawn/dusk photographers, paddlers, and peer Open Agentic Websites querying live NSW solar, tide, and weather telemetry.
- **Primary job**: Inspect exact golden-hour light bands, harmonic tide height, and live Open-Meteo wind/cloud at any NSW coastal station in one glance, with zero API key required.
- **Visual signature**: Precision dual-axis hydrographic SVG instrument combining NOAA solar elevation (warm brass `#B55D16`) and harmonic coastal tide curves (tidal teal `#116A73`) over a cool marine-chalk canvas (`#F6F8FA` / `#FFFFFF`), visually distinct from Glasswing's gallery-white natural history archive.

## Typography & Hierarchy
- Display and UI copy use `Plus Jakarta Sans` with tight display tracking (`-0.03em`) and real scale contrast (`40px / 22px / 15px / 13px`).
- `JetBrains Mono` with `font-variant-numeric: tabular-nums` is strictly reserved for coordinates, clock times, solar angles, tide heights, wind metrics, and SHA-256 certificate digests.
- Zero uppercase eyebrow kickers above section titles, zero decorative `→`/`↓` arrows on action buttons (`↗` reserved strictly for external links to Glasswing).

## Layout & Component Rules
- Keep the hydrographic SVG instrument and its 4-column tabular ledger front and center with open horizontal rules rather than nested boxes.
- Move the AI observatory assistant into a right slide-over drawer (`height: 100dvh`, `aria-controls="agent-drawer"`) so the main screen remains a focused scientific instrument rather than a chatbot page.
- Support hover, `focus-visible`, loading, empty, and error states; keep desktop nav/tabs single-line (`white-space: nowrap`); honor `prefers-reduced-motion: reduce`.

## Copy & Data Guardrails
- Concrete verbs (`Tomorrow`, `AI Observatory`, `Connect AI`, `Seal certificate`), zero fake forecasts or fabricated metrics.

## Intentional Choices & Exemptions
- None required: zero SD1–SD10 slop patterns are used.
