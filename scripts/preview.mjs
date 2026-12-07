#!/usr/bin/env node
/**
 * Lightweight zero-dependency local preview server for KChoreo `dist/`.
 * Simulates Cloudflare Workers Static Assets / Pages locally:
 * - Clean slash directory URLs (`/twice/likey/` -> `/twice/likey/index.html`)
 * - 301 trailing-slash normalization (`/twice/likey` -> `/twice/likey/`)
 * - Exact-path rules from `dist/_redirects` (e.g. `/likey` -> `/twice/likey/`)
 * - Custom `404.html` responses
 */

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.join(path.dirname(__dirname), 'dist');
const PORT = Number(process.env.PORT || process.argv[2] || 8090);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
  console.error('dist/index.html not found. Run `npm run build` first.');
  process.exit(1);
}

function loadRedirects(distDir) {
  const map = new Map();
  const redirectsPath = path.join(distDir, '_redirects');
  if (!fs.existsSync(redirectsPath)) return map;
  const lines = fs.readFileSync(redirectsPath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const parts = line.split(/\s+/);
    if (parts.length < 2) continue;
    const [from, to, codeStr] = parts;
    const status = Number(codeStr) || 301;
    map.set(from, { to, status });
  }
  return map;
}

const REDIRECTS = loadRedirects(DIST_DIR);

const server = http.createServer((req, res) => {
  const urlObj = new URL(req.url || '/', `http://localhost:${PORT}`);
  const pathname = decodeURIComponent(urlObj.pathname);

  // 1. Honor `_redirects` rules (mirrors Cloudflare exact-path redirects)
  const redirectRule = REDIRECTS.get(pathname);
  if (redirectRule) {
    const dest = `${redirectRule.to}${urlObj.search}`;
    res.writeHead(redirectRule.status, { Location: dest });
    res.end();
    return;
  }

  const relPath = pathname.replace(/^\/+/, '');
  let target = path.resolve(DIST_DIR, relPath);

  if (!target.startsWith(DIST_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  // 2. Directory resolution + 301 auto-trailing-slash (mirrors Cloudflare `html_handling: "auto-trailing-slash"`)
  if (fs.existsSync(target) && fs.statSync(target).isDirectory()) {
    const indexPath = path.join(target, 'index.html');
    if (fs.existsSync(indexPath)) {
      if (pathname !== '/' && !pathname.endsWith('/')) {
        res.writeHead(301, { Location: `${urlObj.pathname}/${urlObj.search}` });
        res.end();
        return;
      }
      target = indexPath;
    }
  }

  if (fs.existsSync(target) && fs.statSync(target).isFile()) {
    const ext = path.extname(target).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    fs.createReadStream(target).pipe(res);
    return;
  }

  // 3. Custom 404.html (mirrors Cloudflare `not_found_handling: "404-page"`)
  const notFound = path.join(DIST_DIR, '404.html');
  res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
  if (fs.existsSync(notFound)) {
    fs.createReadStream(notFound).pipe(res);
  } else {
    res.end('404 Not Found');
  }
});

server.listen(PORT, () => {
  console.log(`KChoreo preview server running at http://localhost:${PORT}/`);
});
