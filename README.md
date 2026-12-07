# Ductus

A grid-based font maker in the browser. Draw each letter on a typographic grid, tune the style with measured parameters (stroke, contrast, width), and export a working font.

*Ductus* is the calligraphy term for the path and order of a letter's strokes.

## What it does

- **Draw on the grid:** square and typographic grids with guide lines (accent band, cap height, x-height, baseline, descender).
- **Four modes:** draw, compare, spacing and test, and a glyph table with style snapshots.
- **Spacing:** sidebearings, kerning with suggestions, test sets, coverage and export checks.
- **Accents:** Hungarian and French accents are built from the base letters (ő ű from two acute marks, cedilla, « », Œ, Æ).
- **Export:** OTF (with its own GPOS kerning writer), SVG, layered PSD for Procreate, PNG, and the project file.
- **Import:** load an existing OTF, TTF or WOFF font as a starting point.
- **Assistant:** an optional Claude-powered assistant adjusts the style parameters for you. It never free-draws: every letter stays a skeleton on the grid. It runs on your own Anthropic API key, which stays in your browser.

## Run it locally

```bash
npm install
cp .env.example .env.local   # optional: a server key for local development
npm run dev
```

Then open http://localhost:3000. Everything except the assistant works without an API key. Your work is saved in the browser (IndexedDB).

On a public deployment the server never uses its own `ANTHROPIC_API_KEY` (only in development, or when `DUCTUS_PASSWORD` protects the site): each visitor adds their own key in the assistant panel (⚿).

## Stack

Next.js, React, [opentype.js](https://github.com/opentypejs/opentype.js). Bundled UI fonts (IBM Plex Mono, Instrument Serif, Syne) are under the SIL Open Font License; see `public/fonts/`.

## License

MIT, see [LICENSE](LICENSE).
