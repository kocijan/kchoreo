#!/usr/bin/env node
/**
 * KChoreo Static Site Pre-Renderer (Zero Dependencies)
 *
 * Reads hand-authored frontend sources (`src/`) and public JSON datasets (`data/`)
 * and builds the complete pre-rendered static site into `dist/` for Cloudflare
 * Workers Static Assets / Cloudflare Pages.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.dirname(__dirname);
const SRC_DIR = path.join(ROOT_DIR, 'src');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const OUT_DIR = path.join(ROOT_DIR, 'dist');

const SITE_ORIGIN = 'https://kchoreo.com';
const DEFAULT_OG_IMAGE = `${SITE_ORIGIN}/og-image.png`;

const CLOUDFLARE_MAX_FILES = 20000;
const CLOUDFLARE_MAX_FILE_BYTES = 25 * 1024 * 1024;

const RESERVED_ROOT_SLUGS = new Set([
  'songs',
  'choreographer',
  'choreographers',
  'artist',
  'artists',
  'assets',
  'static',
  'api',
  'dist',
  'cdn-cgi',
]);

const STATIC_ROOT_FILES = [
  'favicon.svg',
  'og-image.png',
  '404.html',
  'robots.txt',
  '_headers',
  '_redirects',
];

const RE_TITLE = /<title>[\s\S]*?<\/title>/;
const RE_META_DESC = /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/;
const RE_CANONICAL = /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/;
const RE_OG_TYPE = /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/;
const RE_OG_URL = /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/;
const RE_OG_TITLE = /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/;
const RE_OG_DESC = /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/;
const RE_OG_IMAGE = /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/;
const RE_OG_IMG_W = /<meta\s+property="og:image:width"\s+content="[^"]*"\s*\/?>/;
const RE_OG_IMG_H = /<meta\s+property="og:image:height"\s+content="[^"]*"\s*\/?>/;
const RE_TW_TITLE = /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/;
const RE_TW_DESC = /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/;
const RE_TW_IMAGE = /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/;

function sha256Short(filePaths, length = 8) {
  const hash = crypto.createHash('sha256');
  for (const p of filePaths) {
    if (fs.existsSync(p) && fs.statSync(p).isFile()) {
      hash.update(fs.readFileSync(p));
    }
  }
  return hash.digest('hex').slice(0, length);
}

function escAttr(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escText(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escXml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function safeJsonInline(obj) {
  return JSON.stringify(obj)
    .replace(/<\//g, '<\\/')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function getSongSlug(song) {
  const sid = String(song.id || '').trim();
  const aid = String(song.artist_id || '').trim();
  if (aid && sid.startsWith(`${aid}-`)) {
    return sid.slice(aid.length + 1);
  }
  return sid;
}

function getSongRelPath(song) {
  const aid = String(song.artist_id || '').trim();
  const slug = getSongSlug(song);
  return `/${aid}/${slug}/`;
}

function prepareBaseTemplate(rawHtml, cssHash, jsHash, dataHash) {
  const preloads =
    `  <link rel="preload" href="/catalog.json?v=${dataHash}" as="fetch" crossorigin="anonymous">\n` +
    `  <link rel="preload" href="/choreographers.json?v=${dataHash}" as="fetch" crossorigin="anonymous">`;
  return rawHtml
    .replaceAll('href="favicon.svg"', 'href="/favicon.svg"')
    .replaceAll('href="style.css"', `href="/style.css?v=${cssHash}"`)
    .replace('</head>', () => `${preloads}\n</head>`)
    .replace(
      '<script src="app.js"></script>',
      `__KCHOREO_BOOT_SCRIPT__\n  <script src="/app.js?v=${jsHash}"></script>`,
    );
}

function renderPage(
  baseTemplate,
  {
    title,
    ogTitle,
    description,
    canonicalUrl,
    imageUrl = DEFAULT_OG_IMAGE,
    imageWidth = 1200,
    imageHeight = 630,
    ogType = 'website',
    routeObj = { type: 'home' },
    dataHash = '',
    jsonLd = null,
    noscriptHtml = '',
    noindex = false,
  },
) {
  let out = baseTemplate;
  out = out.replace(RE_TITLE, () => `<title>${escText(title)}</title>`);
  out = out.replace(RE_META_DESC, () => `<meta name="description" content="${escAttr(description)}">`);
  out = out.replace(RE_CANONICAL, () => `<link rel="canonical" href="${escAttr(canonicalUrl)}">`);
  out = out.replace(RE_OG_TYPE, () => `<meta property="og:type" content="${escAttr(ogType)}">`);
  out = out.replace(RE_OG_URL, () => `<meta property="og:url" content="${escAttr(canonicalUrl)}">`);
  out = out.replace(RE_OG_TITLE, () => `<meta property="og:title" content="${escAttr(ogTitle)}">`);
  out = out.replace(RE_OG_DESC, () => `<meta property="og:description" content="${escAttr(description)}">`);
  out = out.replace(RE_OG_IMAGE, () => `<meta property="og:image" content="${escAttr(imageUrl)}">`);
  out = out.replace(RE_OG_IMG_W, () => `<meta property="og:image:width" content="${Number(imageWidth)}">`);
  out = out.replace(RE_OG_IMG_H, () => `<meta property="og:image:height" content="${Number(imageHeight)}">`);
  out = out.replace(RE_TW_TITLE, () => `<meta name="twitter:title" content="${escAttr(ogTitle)}">`);
  out = out.replace(RE_TW_DESC, () => `<meta name="twitter:description" content="${escAttr(description)}">`);
  out = out.replace(RE_TW_IMAGE, () => `<meta name="twitter:image" content="${escAttr(imageUrl)}">`);

  const extraHead = [];
  if (routeObj.type === 'song' && routeObj.id && dataHash) {
    extraHead.push(
      `  <link rel="preload" href="/songs/${escAttr(routeObj.id)}.json?v=${dataHash}" as="fetch" crossorigin="anonymous">`,
    );
  }
  if (noindex) {
    extraHead.push('  <meta name="robots" content="noindex, follow">');
  }
  if (jsonLd) {
    extraHead.push(`  <script type="application/ld+json">${safeJsonInline(jsonLd)}</script>`);
  }
  if (extraHead.length > 0) {
    out = out.replace('</head>', () => `${extraHead.join('\n')}\n</head>`);
  }

  // Match initial server-rendered view state to prevent flashing controls or layout shift before JS hydrates
  if (routeObj.type === 'song') {
    out = out
      .replace('<body class="is-home-view">', '<body class="is-studio-view">')
      .replace('id="navHomeBtn" class="nav-pill-btn active" aria-pressed="true"', 'id="navHomeBtn" class="nav-pill-btn" aria-pressed="false"')
      .replace('id="navStudioBtn" class="nav-pill-btn" aria-pressed="false"', 'id="navStudioBtn" class="nav-pill-btn active" aria-pressed="true"')
      .replace('<section id="homeView" class="home-view"', '<section id="homeView" class="home-view hidden"')
      .replace('<div id="studioView" class="studio-pane studio-workspace hidden">', '<div id="studioView" class="studio-pane studio-workspace">');
  } else if (routeObj.type === 'artist' || routeObj.type === 'choreographer') {
    out = out
      .replace('<div id="homeDiscoverContent" class="home-discover-content">', '<div id="homeDiscoverContent" class="home-discover-content hidden">')
      .replace('<div id="homeFilteredSection" class="home-filtered-section hidden">', '<div id="homeFilteredSection" class="home-filtered-section">');
  }

  const bootJs =
    `<script>window.__KCHOREO_BASE__="/";window.__KCHOREO_CLEAN_URLS__=true;` +
    `window.__KCHOREO_ROUTE__=${safeJsonInline(routeObj)};</script>`;
  out = out.replace('__KCHOREO_BOOT_SCRIPT__', () => bootJs);

  if (noscriptHtml) {
    const block =
      '\n  <noscript>\n' +
      '    <div style="max-width:960px;margin:24px auto;padding:20px;line-height:1.6;">\n' +
      `${noscriptHtml}\n` +
      '    </div>\n' +
      '  </noscript>\n';
    out = out.replace('</main>', () => `</main>${block}`);
  }

  return out;
}

function buildSitemapXml(catalog, choreos) {
  const today = new Date().toISOString().slice(0, 10);
  const urls = [[`${SITE_ORIGIN}/`, '1.0', 'daily']];

  const songs = catalog.songs || {};
  const homeSongs = Object.values(songs)
    .filter((s) => s && s.has_sync_data && !s.is_nonstandard_video)
    .sort((a, b) => (b.dance_practice_views || 0) - (a.dance_practice_views || 0) || String(a.id).localeCompare(String(b.id)));

  const publicArtistIds = new Set();
  for (const s of homeSongs) {
    const aid = s.artist_id || '';
    const slug = getSongSlug(s);
    if (aid && slug) {
      publicArtistIds.add(aid);
      urls.push([`${SITE_ORIGIN}/${aid}/${slug}/`, '0.8', 'monthly']);
    }
  }

  for (const a of catalog.artists || []) {
    if (a && a.id && publicArtistIds.has(a.id)) {
      urls.push([`${SITE_ORIGIN}/${a.id}/`, '0.7', 'monthly']);
    }
  }

  for (const ch of choreos.choreographers || []) {
    if (ch && ch.id && (ch.video_works || []).length > 0) {
      urls.push([`${SITE_ORIGIN}/choreographer/${ch.id}/`, '0.6', 'monthly']);
    }
  }

  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls.map(
      ([loc, prio, freq]) =>
        `  <url><loc>${escXml(loc)}</loc><lastmod>${today}</lastmod><changefreq>${freq}</changefreq><priority>${prio}</priority></url>`,
    ),
    '</urlset>\n',
  ];
  return { xml: lines.join('\n'), count: urls.length };
}

function auditDist(outDir) {
  const errors = [];
  let totalFiles = 0;
  let totalBytes = 0;
  let maxFileBytes = 0;
  let maxFileRel = '';
  let htmlCount = 0;
  let songJsonCount = 0;

  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
        continue;
      }
      const rel = path.relative(outDir, fullPath);
      const size = fs.statSync(fullPath).size;
      totalFiles += 1;
      totalBytes += size;
      if (size > maxFileBytes) {
        maxFileBytes = size;
        maxFileRel = rel;
      }
      if (size > CLOUDFLARE_MAX_FILE_BYTES) {
        errors.push(`Exceeds Cloudflare 25 MiB file limit (${size} bytes): ${rel}`);
      }
      const ext = path.extname(entry.name).toLowerCase();
      if (ext === '.html') {
        htmlCount += 1;
        const text = fs.readFileSync(fullPath, 'utf8');
        if (/<base\s/i.test(text)) {
          errors.push(`Forbidden <base> tag in ${rel}`);
        }
      }
      if (rel.startsWith(`songs${path.sep}`) && ext === '.json') {
        songJsonCount += 1;
        try {
          const parsed = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
          for (const badKey of ['lyrics', 'lines', 'syncedLyrics', 'plainLyrics']) {
            if (badKey in parsed) {
              errors.push(`Unexpected lyrics key "${badKey}" in ${rel}`);
            }
          }
        } catch (err) {
          errors.push(`Invalid JSON in ${rel}: ${err.message}`);
        }
      }
    }
  }

  walk(outDir);
  if (totalFiles > CLOUDFLARE_MAX_FILES) {
    errors.push(`Exceeds Cloudflare ${CLOUDFLARE_MAX_FILES} file limit: ${totalFiles} files`);
  }

  return { errors, totalFiles, totalBytes, maxFileBytes, maxFileRel, htmlCount, songJsonCount };
}

function main() {
  const indexSrc = path.join(SRC_DIR, 'index.html');
  const cssSrc = path.join(SRC_DIR, 'style.css');
  const jsSrc = path.join(SRC_DIR, 'app.js');
  const catalogSrc = path.join(DATA_DIR, 'catalog.json');
  const choreosSrc = path.join(DATA_DIR, 'choreographers.json');
  const sourcesSrc = path.join(DATA_DIR, 'sources.json');
  const songsSrcDir = path.join(DATA_DIR, 'songs');

  for (const req of [indexSrc, cssSrc, jsSrc, catalogSrc, choreosSrc, sourcesSrc]) {
    if (!fs.existsSync(req)) {
      throw new Error(`Required file missing: ${req}`);
    }
  }

  const catalog = JSON.parse(fs.readFileSync(catalogSrc, 'utf8'));
  const choreos = JSON.parse(fs.readFileSync(choreosSrc, 'utf8'));

  // Clean & recreate dist/
  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const cssHash = sha256Short([cssSrc]);
  const jsHash = sha256Short([jsSrc]);
  const dataHash = sha256Short([catalogSrc, choreosSrc, sourcesSrc]);

  const rawIndexHtml = fs.readFileSync(indexSrc, 'utf8');
  const baseTemplate = prepareBaseTemplate(rawIndexHtml, cssHash, jsHash, dataHash);

  // Build lookup indexes & validate zero route collisions
  const songsDict = catalog.songs || {};
  const activeSongs = {};
  for (const [sid, s] of Object.entries(songsDict)) {
    if (s && s.has_sync_data) activeSongs[sid] = s;
  }

  const artistsList = catalog.artists || [];
  const artistById = Object.fromEntries(artistsList.filter((a) => a && a.id).map((a) => [a.id, a]));
  const choreosList = choreos.choreographers || [];
  const choreoByNameLower = new Map();
  for (const ch of choreosList) {
    if (!ch || !ch.id) continue;
    if (ch.name) choreoByNameLower.set(ch.name.trim().toLowerCase(), ch);
    for (const al of ch.aliases || []) {
      if (typeof al === 'string' && al.trim()) {
        const key = al.trim().toLowerCase();
        if (!choreoByNameLower.has(key)) choreoByNameLower.set(key, ch);
      }
    }
  }

  const seenRoutes = new Set();
  const syncedByArtist = new Map();
  for (const [sid, s] of Object.entries(activeSongs)) {
    const aid = String(s.artist_id || '').trim();
    const slug = getSongSlug(s);
    if (!aid || !slug) throw new Error(`Song ${sid} missing artist_id or slug`);
    if (RESERVED_ROOT_SLUGS.has(aid)) {
      throw new Error(`Artist slug collision with reserved root path: ${aid}`);
    }
    const routeKey = `${aid}/${slug}`;
    if (seenRoutes.has(routeKey)) {
      throw new Error(`Duplicate song route detected: /${routeKey}/`);
    }
    seenRoutes.add(routeKey);
    if (!syncedByArtist.has(aid)) syncedByArtist.set(aid, []);
    syncedByArtist.get(aid).push(s);
  }

  // 1. Copy CSS & cache-stamped JS
  fs.copyFileSync(cssSrc, path.join(OUT_DIR, 'style.css'));
  const rawJs = fs.readFileSync(jsSrc, 'utf8');
  const stampedJs = rawJs.replace(
    "const KCHOREO_ASSET_VERSION = '';",
    `const KCHOREO_ASSET_VERSION = '${dataHash}';`,
  );
  fs.writeFileSync(path.join(OUT_DIR, 'app.js'), stampedJs, 'utf8');

  // 2. Copy minified catalog.json, choreographers.json, sources.json
  fs.writeFileSync(path.join(OUT_DIR, 'catalog.json'), JSON.stringify(catalog), 'utf8');
  fs.copyFileSync(choreosSrc, path.join(OUT_DIR, 'choreographers.json'));
  fs.copyFileSync(sourcesSrc, path.join(OUT_DIR, 'sources.json'));

  // 3. Copy active synced songs/*.json & capture section markers for SSR fallback
  const outSongsDir = path.join(OUT_DIR, 'songs');
  fs.mkdirSync(outSongsDir, { recursive: true });
  const songSectionsMap = new Map();
  let copiedSongs = 0;
  for (const sid of Object.keys(activeSongs).sort()) {
    const sp = path.join(songsSrcDir, `${sid}.json`);
    if (fs.existsSync(sp)) {
      fs.copyFileSync(sp, path.join(outSongsDir, `${sid}.json`));
      copiedSongs += 1;
      try {
        const sdata = JSON.parse(fs.readFileSync(sp, 'utf8'));
        songSectionsMap.set(sid, sdata.major_markers || []);
      } catch {
        songSectionsMap.set(sid, []);
      }
    }
  }

  // 4. Pre-render Homepage (`dist/index.html`)
  const homeSongsSorted = Object.values(activeSongs)
    .filter((s) => !s.is_nonstandard_video)
    .sort((a, b) => (b.dance_practice_views || 0) - (a.dance_practice_views || 0) || String(a.id).localeCompare(String(b.id)));
  const homeArtistsSorted = artistsList
    .filter((a) => a && syncedByArtist.has(a.id))
    .sort((a, b) => (syncedByArtist.get(b.id).length - syncedByArtist.get(a.id).length) || String(a.name).localeCompare(String(b.name)));

  const homeDesc =
    'Discover popular K-pop choreos with counts and sections, and practice with mirror mode, section looping and slowing down.';
  const topSongLinks = homeSongsSorted
    .slice(0, 60)
    .map((s) => `<li><a href="${escAttr(getSongRelPath(s))}">${escText(s.artist)} — ${escText(s.title)}</a></li>`)
    .join('');
  const topArtistLinks = homeArtistsSorted
    .slice(0, 60)
    .map((a) => `<li><a href="/${escAttr(a.id)}/">${escText(a.name)}</a></li>`)
    .join('');

  const homeHtml = renderPage(baseTemplate, {
    title: 'KChoreo – K-Pop Dance Practice Studio',
    ogTitle: 'KChoreo – K-Pop Dance Practice Studio',
    description: homeDesc,
    canonicalUrl: `${SITE_ORIGIN}/`,
    routeObj: { type: 'home' },
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: 'KChoreo',
      url: `${SITE_ORIGIN}/`,
      description: homeDesc,
    },
    noscriptHtml:
      `<h1>KChoreo — Interactive K-Pop Dance Practice Studio</h1>` +
      `<p>${escText(homeDesc)}</p>` +
      `<h2>Popular K-Pop Choreographies</h2><ul>${topSongLinks}</ul>` +
      `<h2>Artists</h2><ul>${topArtistLinks}</ul>`,
  });
  fs.writeFileSync(path.join(OUT_DIR, 'index.html'), homeHtml, 'utf8');

  // 5. Pre-render Song Pages (`dist/<artist_id>/<song_slug>/index.html`)
  let renderedSongPages = 0;
  for (const sid of Object.keys(activeSongs).sort()) {
    const s = activeSongs[sid];
    const aid = s.artist_id;
    const slug = getSongSlug(s);
    const canonUrl = `${SITE_ORIGIN}/${aid}/${slug}/`;
    const titleStr = s.title || sid;
    const artistStr = s.artist || aid;
    const artistKor = s.artist_korean || (artistById[aid] && artistById[aid].korean_name) || '';
    const bpmStr = s.bpm ? `${Number(s.bpm).toFixed(1)} BPM` : '';
    const tsig = s.time_signature || '4/4';
    const ytId = s.youtube_id || '';
    const choreoNames = (s.choreographers || []).filter((c) => c && c !== 'Unknown');
    const markers = songSectionsMap.get(sid) || [];
    const secCount = markers.length;
    const releaseDate = s.dance_practice_release_date || (s.year ? String(s.year) : '');

    let songDesc = `Practice ${artistStr} "${titleStr}" dance practice with live 8-counts`;
    if (bpmStr) songDesc += ` (${bpmStr})`;
    if (secCount) songDesc += `, ${secCount} song sections`;
    songDesc += ', mirror mode, section looping, and speed control on KChoreo.';
    if (choreoNames.length > 0) {
      songDesc += ` Choreography by ${choreoNames.slice(0, 4).join(', ')}.`;
    }

    const pageTitle = `${titleStr} – ${artistStr} | KChoreo`;
    const ogImg = ytId ? `https://img.youtube.com/vi/${ytId}/hqdefault.jpg` : DEFAULT_OG_IMAGE;
    const [ogW, ogH] = ytId ? [480, 360] : [1200, 630];

    const songJsonLd = {
      '@context': 'https://schema.org',
      '@type': 'MusicRecording',
      name: titleStr,
      url: canonUrl,
      byArtist: {
        '@type': 'MusicGroup',
        name: artistStr,
        url: `${SITE_ORIGIN}/${aid}/`,
        ...(artistKor ? { alternateName: artistKor } : {}),
      },
      ...(releaseDate ? { datePublished: releaseDate } : {}),
      ...(choreoNames.length > 0
        ? {
            contributor: choreoNames.slice(0, 8).map((cn) => ({
              '@type': 'Person',
              name: cn,
              jobTitle: 'Choreographer',
            })),
          }
        : {}),
      ...(ytId
        ? {
            video: {
              '@type': 'VideoObject',
              name: `${artistStr} – ${titleStr} Dance Practice`,
              thumbnailUrl: ogImg,
              embedUrl: `https://www.youtube.com/embed/${ytId}`,
              contentUrl: `https://www.youtube.com/watch?v=${ytId}`,
            },
          }
        : {}),
    };

    const choreoLinksHtml = choreoNames.map((cn) => {
      const match = choreoByNameLower.get(cn.trim().toLowerCase());
      return match
        ? `<a href="/choreographer/${escAttr(match.id)}/">${escText(cn)}</a>`
        : escText(cn);
    });
    const sectionsLi = markers
      .map((m) => `<li>${escText(m.name)}${m.num_bars ? ` (${Math.round(m.num_bars)} bars)` : ''}</li>`)
      .join('');

    const songHtml = renderPage(baseTemplate, {
      title: pageTitle,
      ogTitle: pageTitle,
      description: songDesc,
      canonicalUrl: canonUrl,
      imageUrl: ogImg,
      imageWidth: ogW,
      imageHeight: ogH,
      ogType: 'music.song',
      routeObj: { type: 'song', id: sid, artist_id: aid, song_slug: slug },
      dataHash,
      jsonLd: songJsonLd,
      noindex: Boolean(s.is_nonstandard_video),
      noscriptHtml:
        `<p><a href="/">← KChoreo Home</a> · <a href="/${escAttr(aid)}/">${escText(artistStr)}</a></p>` +
        `<h1>${escText(artistStr)} — ${escText(titleStr)} Dance Practice</h1>` +
        `<p>${escText(songDesc)}</p>` +
        (bpmStr
          ? `<p><strong>Tempo:</strong> ${escText(bpmStr)} · <strong>Time Signature:</strong> ${escText(tsig)}` +
            `${releaseDate ? ` · <strong>Released:</strong> ${escText(releaseDate)}` : ''}</p>`
          : '') +
        (choreoLinksHtml.length > 0 ? `<p><strong>Choreographer(s):</strong> ${choreoLinksHtml.join(', ')}</p>` : '') +
        (sectionsLi ? `<h2>Song Structure (${secCount} Sections)</h2><ol>${sectionsLi}</ol>` : ''),
    });

    const pageDir = path.join(OUT_DIR, aid, slug);
    fs.mkdirSync(pageDir, { recursive: true });
    fs.writeFileSync(path.join(pageDir, 'index.html'), songHtml, 'utf8');
    renderedSongPages += 1;
  }

  // 6. Pre-render Artist Pages (`dist/<artist_id>/index.html`)
  let renderedArtistPages = 0;
  for (const a of artistsList) {
    const aid = String((a && a.id) || '').trim();
    if (!aid || !syncedByArtist.has(aid)) continue;

    const artistSongs = [...syncedByArtist.get(aid)].sort(
      (x, y) => (y.dance_practice_views || 0) - (x.dance_practice_views || 0) || String(x.title).localeCompare(String(y.title)),
    );
    const publicArtistSongs = artistSongs.filter((s) => !s.is_nonstandard_video);
    const displaySongs = publicArtistSongs.length > 0 ? publicArtistSongs : artistSongs;

    const name = a.name || aid;
    const kor = a.korean_name || '';
    const agency = a.agency || '';
    const canonUrl = `${SITE_ORIGIN}/${aid}/`;
    const pageTitle = `${name} Choreographies & Dance Practices – KChoreo`;
    const artistDesc =
      `Explore ${displaySongs.length} ${name}${kor ? ` (${kor})` : ''} K-pop dance practices with live 8-counts, ` +
      'song sections, mirror mode, section looping, and choreographer credits on KChoreo.';

    const songLinksLi = displaySongs
      .map((s) => `<li><a href="${escAttr(getSongRelPath(s))}">${escText(s.title)}</a>${s.year ? ` (${s.year})` : ''}</li>`)
      .join('');

    const artistHtml = renderPage(baseTemplate, {
      title: pageTitle,
      ogTitle: pageTitle,
      description: artistDesc,
      canonicalUrl: canonUrl,
      ogType: 'profile',
      routeObj: { type: 'artist', id: aid },
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'MusicGroup',
        name,
        url: canonUrl,
        ...(kor ? { alternateName: kor } : {}),
      },
      noindex: publicArtistSongs.length === 0,
      noscriptHtml:
        '<p><a href="/">← KChoreo Home</a></p>' +
        `<h1>${escText(name)}${kor ? ` · ${escText(kor)}` : ''} Choreographies</h1>` +
        (agency ? `<p><strong>Agency:</strong> ${escText(agency)}</p>` : '') +
        `<p>${escText(artistDesc)}</p>` +
        `<ul>${songLinksLi}</ul>`,
    });

    const artistDir = path.join(OUT_DIR, aid);
    fs.mkdirSync(artistDir, { recursive: true });
    fs.writeFileSync(path.join(artistDir, 'index.html'), artistHtml, 'utf8');
    renderedArtistPages += 1;
  }

  // 7. Pre-render Choreographer Pages (`dist/choreographer/<id>/index.html`)
  let renderedChoreoPages = 0;
  for (const ch of choreosList) {
    const cid = String((ch && ch.id) || '').trim();
    if (!cid) continue;

    const name = ch.name || cid;
    const kor = ch.korean_name || '';
    const country = ch.country || '';
    const crews = (ch.crews || []).filter(Boolean);
    const awards = (ch.awards || []).filter(Boolean);
    const playableWorks = (ch.video_works || []).filter((w) => w && activeSongs[w.song_id]);

    const canonUrl = `${SITE_ORIGIN}/choreographer/${cid}/`;
    const pageTitle = `${name} – K-Pop Choreographer | KChoreo`;
    const metaBits = [...(country ? [country] : []), ...(crews.length > 0 ? [crews.slice(0, 3).join(', ')] : [])];
    const metaClause = metaBits.length > 0 ? ` (${metaBits.join(' · ')})` : '';
    const choreoDesc =
      `Choreographies by ${name}${kor ? ` (${kor})` : ''}${metaClause} — ` +
      `${playableWorks.length} interactive K-pop dance practices with counts, sections, roles, and credits on KChoreo.`;

    const worksLi = playableWorks
      .map((w) => {
        const s = activeSongs[w.song_id];
        const roleSuffix = w.role ? ` — ${escText(w.role)}` : '';
        return `<li><a href="${escAttr(getSongRelPath(s))}">${escText(s.artist)} — ${escText(s.title)}</a>${roleSuffix}</li>`;
      })
      .join('');

    const choreoHtml = renderPage(baseTemplate, {
      title: pageTitle,
      ogTitle: pageTitle,
      description: choreoDesc,
      canonicalUrl: canonUrl,
      ogType: 'profile',
      routeObj: { type: 'choreographer', id: cid },
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'Person',
        name,
        jobTitle: 'Choreographer',
        url: canonUrl,
        ...(kor ? { alternateName: kor } : {}),
      },
      noindex: playableWorks.length === 0,
      noscriptHtml:
        '<p><a href="/">← KChoreo Home</a></p>' +
        `<h1>${escText(name)}${kor ? ` · ${escText(kor)}` : ''} — K-Pop Choreographer</h1>` +
        `<p>${escText(choreoDesc)}</p>` +
        (crews.length > 0 ? `<p><strong>Crews:</strong> ${escText(crews.join(', '))}</p>` : '') +
        (awards.length > 0 ? `<p><strong>Awards:</strong> ${escText(awards.slice(0, 5).join(', '))}</p>` : '') +
        (worksLi ? `<h2>Interactive Dance Practices (${playableWorks.length})</h2><ul>${worksLi}</ul>` : ''),
    });

    const choreoDir = path.join(OUT_DIR, 'choreographer', cid);
    fs.mkdirSync(choreoDir, { recursive: true });
    fs.writeFileSync(path.join(choreoDir, 'index.html'), choreoHtml, 'utf8');
    renderedChoreoPages += 1;
  }

  // 8. Copy static root assets & generate sitemap.xml
  for (const fname of STATIC_ROOT_FILES) {
    const src = path.join(SRC_DIR, fname);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(OUT_DIR, fname));
    }
  }

  const { xml: sitemapXml, count: sitemapUrls } = buildSitemapXml(catalog, choreos);
  fs.writeFileSync(path.join(OUT_DIR, 'sitemap.xml'), sitemapXml, 'utf8');

  // 9. Audit built dist/
  const report = auditDist(OUT_DIR);
  if (report.errors.length > 0) {
    console.error('\n❌ BUILD AUDIT FAILED:');
    for (const err of report.errors) console.error(`  - ${err}`);
    process.exit(1);
  }

  const totalPrerendered = 1 + renderedSongPages + renderedArtistPages + renderedChoreoPages;
  const sizeMb = (report.totalBytes / (1024 * 1024)).toFixed(2);
  const maxKb = (report.maxFileBytes / 1024).toFixed(1);
  console.log(`\n✅ Built KChoreo static site into: ${OUT_DIR}`);
  console.log(
    `   Pre-rendered : ${totalPrerendered} HTML pages ` +
      `(1 home + ${renderedSongPages} songs + ${renderedArtistPages} artists + ${renderedChoreoPages} choreographers)`,
  );
  console.log(
    `   Total files  : ${report.totalFiles} / ${CLOUDFLARE_MAX_FILES} Cloudflare limit ` +
      `(${copiedSongs} song JSONs, ${sitemapUrls} sitemap URLs)`,
  );
  console.log(`   Total size   : ${sizeMb} MB (largest file: ${report.maxFileRel} @ ${maxKb} KB)`);
  console.log(`   Cache tokens : css=${cssHash}, js=${jsHash}, data=${dataHash}`);
}

main();
