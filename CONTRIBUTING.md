# Contributing to KChoreo

Contributions, timing corrections, choreographer credit updates, and UI improvements are very welcome!

## 1. Reporting a Beat / Section Sync Fix

The fastest way to report an inaccurate section boundary, 1-bar pause, tempo, or broken YouTube embed:

1. Open the song in KChoreo Studio.
2. Open **Notes & Fix** (right panel on desktop, or **Fix** tab below the timeline on mobile) and switch to **Fix Sync**.
3. Apply and test your adjustment live against the dance practice video.
4. Click **Copy** to copy the structured Markdown report, then open a [Sync Fix Issue](../../issues/new?template=fix-sync.yml).

## 2. Reporting or Updating Choreographer Credits

Missing a choreographer, co-choreographer role, crew, or primary citation?
Open a [Choreographer Credit Issue](../../issues/new?template=fix-credit.yml) with a link to a primary source (e.g., choreographer's Instagram/YouTube post, agency credits, album liner notes, or interview).

## 3. Submitting a Pull Request (Frontend / Build / Data)

No `npm install` is required — only Node.js 18+:

```bash
git clone https://github.com/kocijan/kchoreo.git
cd kchoreo

# Edit files in src/ (index.html, style.css, app.js) or scripts/build.mjs
npm run check      # Syntax-checks src/app.js and runs full build + safety audit
npm run preview    # Preview ./dist at http://localhost:8090
```

### Guidelines
- Do **not** commit generated files under `dist/` (already gitignored).
- Do **not** include copyrighted lyrics, audio files, or video files in PRs.
- Keep `src/app.js` and `scripts/build.mjs` zero-dependency and verify `npm run check` passes cleanly before opening a PR.
