# KChoreo (`kchoreo.com`)

**Interactive K-Pop Dance Practice Studio — K-Pop Choreographies with Counts and Sections.**

Discover popular K-pop choreos with counts and sections, explore choreographers who created them, and practice with mirror mode, section looping and slowing down:

- **Interactive Practice Studio**: Real-time `1-2-3-4-5-6-7-8` beat counter with sub-beat fill (`e & a`), proportional song-structure timeline (auto-scrolling & touch-scrollable on mobile), click-to-seek, drag-to-loop, `5-6-7-8` lead-in, mirror mode (on by default), playback speed (`0.5x–1.25x`), metronome, keyboard shortcuts (`?`), and fullscreen view.
- **Pre-Rendered Static Pages for Cloudflare Pages**: 894 pre-rendered HTML pages with clean slash URLs (`/<artist>/<song>/`, `/<artist>/`, `/choreographer/<slug>/`), unique Open Graph/Twitter previews, JSON-LD structured data, and canonical `sitemap.xml`.
- **Multi-Version Dance Practice Switcher**: Fixed Ver. by default with quick switching to alternate camera versions (Moving Ver., Eye Contact Ver., Rearview Ver., etc.) where available.
- **Verified Choreographer Credits & Profiles**: Structured choreographer profiles (209 choreographers, roles, crews, awards, collaborators, social links) and on-demand primary source citations across 541 synced choreographies and 136 artists.
- **Personal Practice Tools**: Local-first Favorites, drag-and-drop Folder Maps, custom labels, inline practice notes, JSON backup/restore, Light/Dark theme, and a guided Fix Sync tool for reporting timing or section corrections.

## Local Preview & Cloudflare Pages Deployment

KChoreo is a pre-rendered static site — preview locally from this directory:

```bash
python3 -m http.server 8090
```

Then open [http://localhost:8090](http://localhost:8090) (clean routes such as `/twice/likey/`, `/twice/`, and `/choreographer/kyle-hanagami/` work out of the box!).

To deploy on **Cloudflare Pages**, connect this repository with no build command and output directory set to the repo root (`.`), or deploy directly with Wrangler:

```bash
npx wrangler pages deploy . --project-name kchoreo
```

## Contributing Timing Fixes & Credits

Spot a section boundary, 1-bar pause, tempo, or choreographer credit that needs attention?
1. Open the song in Studio → expand **Notes & Fix** on the right → switch to **Fix Sync**.
2. Apply your adjustment live to verify it against the dance practice video, then copy the generated issue report and open a GitHub issue.

## Copyright & Attribution

All dance practice videos are streamed directly through the official YouTube IFrame Player API. This repository contains **no copyrighted audio recordings, video files, or song lyrics** — only non-copyrightable beat-grid timestamps, structural section labels, and public choreography metadata. Artist and choreographer thumbnails are hotlinked from Wikimedia Commons with full Creative Commons / Public Domain attributions inside the app's **Info** dialog.
