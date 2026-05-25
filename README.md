# DeckX Starter Basic

Minimal starter project for creating a DeckX HTML presentation package.

DeckX packages contain a manifest, HTML slide fragments, Markdown speaker notes, deck CSS, and package-local assets. This repository keeps the editable deck source in `deck/` and provides local scripts to validate and package it.

## Quick Start

```bash
npm install
npm run validate
npm run pack
```

The packaged deck is written to:

```text
dist/deckx-starter-basic.deckx
```

Open it with DeckX Player:

```text
https://deckx-project.github.io/player
```

Use the local `.deckx` file picker, or host the `.deckx` file somewhere with CORS enabled and open it by URL.

## Project Shape

```text
deckx-starter-basic/
  deck/
    manifest.json
    slides/
    notes/
    styles/
    assets/
  scripts/
  package.json
  AGENTS.md
  README.md
```

## Make It Yours

Edit these files:

- `deck/manifest.json`: title, metadata, slide order, timing, and file paths.
- `deck/slides/*.html`: audience-facing slide fragments.
- `deck/notes/*.md`: presenter script and operating notes.
- `deck/styles/theme.css`: deck-scoped visual design.
- `deck/assets/*`: package-local images and SVGs.

Then run:

```bash
npm run validate
npm run pack
```

## Authoring Rules

- Keep one message per slide.
- Put speaker notes in `deck/notes`, not in slide HTML.
- Keep assets inside `deck/assets`.
- Do not use scripts, inline event handlers, remote images, or CDN dependencies in Safe Decks.
- Keep CSS scoped to deck classes such as `.starter-*`.
- Update `timingSec` when the slide count or talk duration changes.

## Useful Links

- DeckX Player: https://deckx-project.github.io/player
- DeckX package spec: https://github.com/deckx-project/deckx-player-dev/blob/main/docs/DECKX_PACKAGE.md
- Agent authoring guide: https://github.com/deckx-project/deckx-player-dev/blob/main/docs/AGENT_DECK_AUTHORING.md

