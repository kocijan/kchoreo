# KChoreo (`kchoreo.com`)

**Interactive K-Pop Dance Practice Studio — K-Pop Choreographies with Counts and Sections.**

Discover popular K-pop choreographies with live 8-counts and song sections, explore the choreographers behind them, and practice with mirror mode, section looping, and playback speed control.

## Features

- **Interactive Practice Studio**: Real-time `1-2-3-4-5-6-7-8` beat counter with sub-beat runway (`e & a`), proportional song-structure timeline (auto-scrolling & swipe-scrollable on mobile), click-to-seek, drag-to-loop, `5-6-7-8` 1-bar lead-in, mirror mode (on by default), playback speed (`0.5×–1.25×`), metronome, keyboard shortcuts (`?`), and fullscreen view.
- **Multi-Version Dance Practice Switcher**: Fixed Ver. by default with quick switching to alternate camera versions (Moving Ver., Eye Contact Ver., Rearview Ver., etc.) where available.
- **Verified Choreographer Credits & Profiles**: Structured choreographer profiles (roles, crews, awards, frequent collaborators, social links) and on-demand primary source citations.
- **Local-First Practice Tools**: Favorites, drag-and-drop Folder Maps, custom labels, inline practice notes, JSON backup/restore, Light/Dark theme, and an in-Studio **Fix Sync** tool for live timing adjustments and issue reports.
- **Zero-Dependency Static Pre-Renderer**: Generates clean slash-URL pages (`/<artist>/<song>/`, `/<artist>/`, `/choreographer/<slug>/`) with SEO metadata, Open Graph cards, JSON-LD, and `sitemap.xml` at build time on Cloudflare.

## Repository Layout

```text
kchoreo/
├── src/                  # Frontend source (index.html, style.css, app.js, static web assets)
├── data/                 # Public non-copyrightable catalog, credits, sources & songs/*.json
├── scripts/
│   ├── build.mjs         # Zero-dependency Node.js static site generator -> outputs dist/
│   └── preview.mjs       # Local static preview server for dist/
├── wrangler.jsonc        # Cloudflare Workers Static Assets config (serves ./dist)
└── dist/                 # Generated build output (gitignored, built by Cloudflare)
```

## Local Development

Requires **Node.js 18+** (zero `npm install` needed):

```bash
# 1. Build pre-rendered static site into ./dist
npm run build

# 2. Preview locally at http://localhost:8090
npm run preview
```

Clean routes such as `/twice/likey/`, `/twice/`, and `/choreographer/kyle-hanagami/` work out of the box.

## Deployment (Cloudflare)

Configured for **Cloudflare Workers Static Assets** via [wrangler.jsonc](wrangler.jsonc):

- **Build command**: `node scripts/build.mjs` *(or `npm run build`)*
- **Deploy command**: `npx wrangler deploy`

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for how to report a beat/section sync issue, suggest choreographer credit corrections, or open a pull request.

## Copyright & Attribution

All dance practice videos are streamed directly through the official YouTube IFrame Player API. This repository contains **no copyrighted audio recordings, video files, or song lyrics** — only non-copyrightable beat-grid timestamps, structural section labels, and public choreography metadata. Artist and choreographer thumbnails are hotlinked from Wikimedia Commons with Creative Commons / Public Domain attributions inside the app's **Info** dialog.
