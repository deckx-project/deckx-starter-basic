# DeckX Starter Agent Guide

This repository is a starter DeckX project. The editable deck source lives in `deck/`.

## Edit Scope

- `deck/manifest.json`: deck metadata, slide order, timing, and package paths.
- `deck/slides/*.html`: audience-facing slide fragments only.
- `deck/notes/*.md`: presenter script and operational notes.
- `deck/styles/theme.css`: deck-scoped visual styling.
- `deck/assets/*`: package-local images, SVGs, or other supported assets.

## Rules

- Do not add `<script>` tags or inline event handlers.
- Do not depend on remote URLs, CDN assets, or absolute file paths.
- Do not put speaker notes in slide HTML.
- Keep one main message per slide.
- Use package-relative paths in `manifest.json`, such as `./slides/001-title.html`.
- Keep CSS scoped to `.starter-*` classes and avoid DeckX Player runtime UI classes.
- Add or update `timingSec` when slide count or talk duration changes.

## Validation

Run from the repository root:

```bash
npm run validate
npm run pack
```

The packaged file is:

```text
dist/deckx-starter-basic.deckx
```

Open it in DeckX Player:

```text
https://deckx-project.github.io/player
```

Use the local `.deckx` file picker, or host the generated file somewhere with CORS enabled.

