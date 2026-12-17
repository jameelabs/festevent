import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import {
  DEFAULT_API_BASE,
  buildOfflinePublicFallback,
  buildPortalManifest,
  injectTenantMeta,
  isLocalWorkerUrl,
  parseRedirects,
  resolveEffectiveApiBase,
  resolvePublicApiProxy,
  resolveStaticHtmlTarget,
  rewriteMetroDevHtml,
  safeFilePath,
} from './dev-server-routes.mjs';

const ROOT_DIR = process.cwd();
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const HOST = process.env.HOST || '0.0.0.0';
const PORT = Number.parseInt(process.env.PORT || '3000', 10);
const METRO_PORT = Number.parseInt(process.env.METRO_PORT || '8081', 10);
const CONFIGURED_API_BASE = resolveEffectiveApiBase(
  process.env.FESTEVENT_API_URL || process.env.EXPO_PUBLIC_API_URL,
  DEFAULT_API_BASE,
);
let activeApiBase = CONFIGURED_API_BASE;
let upstreamOfflineUntil = 0;
let lastOfflineNoticeAt = 0;
const UPSTREAM_RETRY_COOLDOWN_MS = 30_000;

function isPortOpen(host, port, timeoutMs = 300) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    const done = (open) => {
      socket.destroy();
      resolve(open);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
  });
}

async function detectApiBase() {
  if (isLocalWorkerUrl(CONFIGURED_API_BASE)) {
    const parsed = new URL(CONFIGURED_API_BASE);
    const localPort = Number.parseInt(parsed.port || '8787', 10);
    const reachable = await isPortOpen(parsed.hostname, localPort);
    activeApiBase = reachable ? CONFIGURED_API_BASE : DEFAULT_API_BASE;
  } else if (!process.env.FESTEVENT_API_URL && !process.env.EXPO_PUBLIC_API_URL) {
    const localWorkerOpen = await isPortOpen('127.0.0.1', 8787, 200);
    activeApiBase = localWorkerOpen ? 'http://127.0.0.1:8787' : CONFIGURED_API_BASE;
  } else {
    activeApiBase = CONFIGURED_API_BASE;
  }
  return activeApiBase;
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.cjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

const redirects = (() => {
  try {
    return parseRedirects(fs.readFileSync(path.join(PUBLIC_DIR, '_redirects'), 'utf8'));
  } catch {
    return new Map();
  }
})();

let metroChild = null;
let metroStarting = false;

function hasBuiltDist() {
  return fs.existsSync(path.join(DIST_DIR, 'index.html'));
}

function startMetroIfNeeded() {
  if (hasBuiltDist() || metroChild || metroStarting || process.env.DEV_SERVER_STATIC_ONLY === '1') {
    return;
  }
  metroStarting = true;
  const expoBin = path.join(ROOT_DIR, 'node_modules', '.bin', 'expo');
  const childEnv = {
    ...process.env,
    CI: '1',
    EXPO_NO_TELEMETRY: '1',
    EXPO_WEB_SERVER: '1',
    EXPO_PUBLIC_API_URL: activeApiBase,
    NODE_OPTIONS: process.env.NODE_OPTIONS || '--max-old-space-size=2048',
  };

  const child = spawn(
    expoBin,
    ['start', '--port', String(METRO_PORT), '--max-workers', '1', '--localhost'],
    {
      cwd: ROOT_DIR,
      env: childEnv,
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  metroChild = child;

  child.stdout?.on('data', (chunk) => {
    const line = chunk.toString().trim();
    if (line) process.stdout.write(`[expo] ${line}\n`);
  });
  child.stderr?.on('data', (chunk) => {
    const line = chunk.toString().trim();
    if (line && !line.includes('not a git repository')) {
      process.stderr.write(`[expo] ${line}\n`);
    }
  });
  child.on('exit', () => {
    metroChild = null;
    metroStarting = false;
  });
}

function sendJson(res, status, body, extraHeaders = {}) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'private, no-store, max-age=0',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  });
  res.end(payload);
}

function serveFile(req, res, filePath, extraHeaders = {}) {
  let stat;
  try {
    stat = fs.statSync(filePath);
    if (!stat.isFile()) return false;
  } catch {
    return false;
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const baseHeaders = {
    'Content-Type': contentType,
    'Accept-Ranges': 'bytes',
    ...extraHeaders,
  };

  if (req.method === 'HEAD') {
    res.writeHead(200, { ...baseHeaders, 'Content-Length': stat.size });
    res.end();
    return true;
  }

  const rangeHeader = req.headers.range;
  if (rangeHeader && /^bytes=\d*-\d*$/.test(rangeHeader)) {
    const [startStr, endStr] = rangeHeader.replace('bytes=', '').split('-');
    const start = startStr ? Number.parseInt(startStr, 10) : 0;
    const end = endStr ? Number.parseInt(endStr, 10) : stat.size - 1;
    if (start >= stat.size || end >= stat.size || start > end) {
      res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
      res.end();
      return true;
    }
    res.writeHead(206, {
      ...baseHeaders,
      'Content-Range': `bytes ${start}-${end}/${stat.size}`,
      'Content-Length': end - start + 1,
    });
    fs.createReadStream(filePath, { start, end }).pipe(res);
    return true;
  }

  res.writeHead(200, { ...baseHeaders, 'Content-Length': stat.size });
  fs.createReadStream(filePath).pipe(res);
  return true;
}

function readRequestBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', () => resolve(Buffer.alloc(0)));
  });
}

async function handlePublicApi(req, res, url) {
  if (url.pathname === '/api/app-update-notes') {
    sendJson(res, 200, { summary: 'A new Festevent update is ready.', details: [] });
    return true;
  }

  if (url.pathname === '/api/candidate-push') {
    if (req.method === 'GET') {
      sendJson(res, 200, {
        ok: true,
        service: 'festevent-candidate-push',
        vapidPublicKey: process.env.VAPID_PUBLIC_KEY || null,
        subject: process.env.VAPID_SUBJECT || 'mailto:admin@festevent.app',
      });
      return true;
    }
    if (req.method === 'POST') {
      const raw = await readRequestBody(req);
      let body = {};
      try {
        body = JSON.parse(raw.toString('utf8') || '{}');
      } catch {
        body = {};
      }
      sendJson(res, 200, {
        ok: true,
        action: String(body.action || 'subscribe'),
        title: 'Festevent 2026 Alerts Enabled',
        body: 'You will receive alerts here when your Festevent 2026 results are published.',
      });
      return true;
    }
  }

  const proxySpec = resolvePublicApiProxy(url, req.headers, activeApiBase);
  if (!proxySpec) return false;

  const sendOfflineFallback = (reason) => {
    const now = Date.now();
    if (reason && now - lastOfflineNoticeAt > UPSTREAM_RETRY_COOLDOWN_MS) {
      lastOfflineNoticeAt = now;
      process.stdout.write(
        `[festevent] Upstream API (${activeApiBase}) unreachable (${reason}); serving local dev fallback for ${url.pathname}\n`,
      );
    }
    sendJson(res, 200, buildOfflinePublicFallback(proxySpec, url), {
      'X-Festevent-Proxy': 'offline-fallback',
    });
    return true;
  };

  if (Date.now() < upstreamOfflineUntil) {
    return sendOfflineFallback(null);
  }

  try {
    const upstream = await fetch(proxySpec.targetUrl, {
      signal: AbortSignal.timeout(5000),
      headers: { Accept: 'application/json' },
    });

    if (proxySpec.kind === 'passthrough') {
      const contentType = String(upstream.headers.get('content-type') || '');
      const text = await upstream.text();
      if (upstream.status >= 500 || (!upstream.ok && !contentType.includes('application/json'))) {
        return sendOfflineFallback(`HTTP ${upstream.status}`);
      }
      res.writeHead(upstream.status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'private, no-store, max-age=0',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(text);
      return true;
    }

    if (!upstream.ok) {
      return sendOfflineFallback(`HTTP ${upstream.status}`);
    }

    const data = await upstream.json();
    if (proxySpec.kind === 'snapshot') {
      sendJson(res, 200, data, { 'X-Public-Snapshot-Cache': 'WORKER' });
      return true;
    }
    if (proxySpec.kind === 'version') {
      sendJson(
        res,
        200,
        {
          tenant_id: data.tenantId || proxySpec.tenantId,
          revision: data.revision ?? 1,
          checked_at: new Date().toISOString(),
        },
        { 'X-Public-Snapshot-Cache': 'WORKER' },
      );
      return true;
    }
    if (proxySpec.kind === 'media') {
      sendJson(res, 200, {
        tenant_id: proxySpec.tenantId,
        festival_id: proxySpec.festivalId,
        enabled: true,
        generated_at: new Date().toISOString(),
        items: Array.isArray(data.items) ? data.items : [],
      });
      return true;
    }
    if (proxySpec.kind === 'campus-standings') {
      sendJson(res, 200, {
        tenant_id: proxySpec.tenantId,
        festival_id: proxySpec.festivalId,
        rows: Array.isArray(data.standings) ? data.standings : [],
      });
      return true;
    }
  } catch (err) {
    upstreamOfflineUntil = Date.now() + UPSTREAM_RETRY_COOLDOWN_MS;
    const reason = err?.cause?.code || err?.message || 'network error';
    return sendOfflineFallback(reason);
  }

  return false;
}

function proxyToMetro(req, res) {
  startMetroIfNeeded();
  const proxyReq = http.request(
    {
      hostname: '127.0.0.1',
      port: METRO_PORT,
      path: req.url,
      method: req.method,
      headers: {
        ...req.headers,
        host: `127.0.0.1:${METRO_PORT}`,
      },
    },
    (proxyRes) => {
      const contentType = String(proxyRes.headers['content-type'] || '');
      if (contentType.includes('text/html')) {
        const chunks = [];
        proxyRes.on('data', (chunk) => chunks.push(chunk));
        proxyRes.on('end', () => {
          const rewritten = rewriteMetroDevHtml(Buffer.concat(chunks).toString('utf8'));
          const headers = { ...proxyRes.headers };
          delete headers['content-length'];
          delete headers['content-encoding'];
          headers['content-length'] = String(Buffer.byteLength(rewritten, 'utf8'));
          res.writeHead(proxyRes.statusCode || 200, headers);
          res.end(rewritten);
        });
        return;
      }
      res.writeHead(proxyRes.statusCode || 200, proxyRes.headers);
      proxyRes.pipe(res);
    },
  );

  proxyReq.on('error', () => {
    if (res.headersSent || res.writableEnded) return;
    const accept = String(req.headers.accept || '');
    if (accept.includes('text/html')) {
      res.writeHead(503, {
        'Content-Type': 'text/html; charset=utf-8',
        'Retry-After': '2',
      });
      res.end(
        '<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="refresh" content="2"><title>Festevent — Starting App</title></head><body style="font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;background:#F5F5F7;color:#1D1D1F"><div style="text-align:center"><h2>Starting Festevent Portal…</h2><p style="color:#6E6E73">Refreshing automatically in 2 seconds.</p></div></body></html>',
      );
    } else {
      sendJson(res, 503, { error: 'Expo Metro bundler is starting up, please retry shortly.' });
    }
  });

  req.on('aborted', () => proxyReq.destroy());
  req.pipe(proxyReq);
}

function proxyUpgradeToMetro(req, clientSocket, head) {
  if (hasBuiltDist() || process.env.DEV_SERVER_STATIC_ONLY === '1') {
    clientSocket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
    clientSocket.destroy();
    return;
  }

  startMetroIfNeeded();
  const metroSocket = net.connect(METRO_PORT, '127.0.0.1');

  const cleanup = () => {
    if (!clientSocket.destroyed) clientSocket.destroy();
    if (!metroSocket.destroyed) metroSocket.destroy();
  };

  metroSocket.once('connect', () => {
    const headerLines = [`${req.method || 'GET'} ${req.url || '/'} HTTP/${req.httpVersion || '1.1'}`];
    for (let i = 0; i < req.rawHeaders.length; i += 2) {
      const name = req.rawHeaders[i];
      const value = req.rawHeaders[i + 1];
      if (name.toLowerCase() === 'host') {
        headerLines.push(`Host: 127.0.0.1:${METRO_PORT}`);
      } else {
        headerLines.push(`${name}: ${value}`);
      }
    }
    metroSocket.write(`${headerLines.join('\r\n')}\r\n\r\n`);
    if (head && head.length > 0) {
      metroSocket.write(head);
    }
    metroSocket.pipe(clientSocket);
    clientSocket.pipe(metroSocket);
  });

  metroSocket.on('error', () => {
    if (!clientSocket.destroyed) {
      clientSocket.write('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n');
    }
    cleanup();
  });
  clientSocket.on('error', cleanup);
  metroSocket.on('close', cleanup);
  clientSocket.on('close', cleanup);
}

const server = http.createServer(async (req, res) => {
  const origin = `http://${req.headers.host || `localhost:${PORT}`}`;
  const url = new URL(req.url || '/', origin);
  const pathname = url.pathname;

  // 1. Handle Cloudflare Pages redirects
  const redirectMatch = redirects.get(pathname);
  if (redirectMatch) {
    res.writeHead(redirectMatch.status, { Location: redirectMatch.destination + url.search });
    res.end();
    return;
  }

  // 2. Dynamic PWA portal manifest
  if (pathname === '/portal-manifest') {
    const manifest = buildPortalManifest(url);
    if (!manifest) {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Unknown portal');
      return;
    }
    res.writeHead(200, {
      'Content-Type': 'application/manifest+json; charset=utf-8',
      'Cache-Control': 'public, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(JSON.stringify(manifest));
    return;
  }

  // 3. Public API proxies (matching functions/api/*)
  if (pathname.startsWith('/api/')) {
    const handled = await handlePublicApi(req, res, url);
    if (handled) return;
  }

  // 4. App build info fallback
  if (pathname === '/app-build-info.json') {
    const distInfo = path.join(DIST_DIR, 'app-build-info.json');
    if (serveFile(req, res, distInfo, { 'Cache-Control': 'no-store' })) return;
    sendJson(res, 200, { commit: '' });
    return;
  }

  // 5. Static HTML routes (/, /t/*, /explore, /festevent, /results, /standings, etc.)
  const htmlTarget = resolveStaticHtmlTarget(url);
  if (htmlTarget) {
    if (htmlTarget.redirect) {
      res.writeHead(htmlTarget.status || 302, { Location: htmlTarget.redirect });
      res.end();
      return;
    }
    const htmlPath = path.join(PUBLIC_DIR, htmlTarget.file);
    if (fs.existsSync(htmlPath)) {
      if (htmlTarget.tenantMeta) {
        const rawHtml = fs.readFileSync(htmlPath, 'utf8');
        const injected = injectTenantMeta(rawHtml, htmlTarget.tenantMeta);
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'public, max-age=0, must-revalidate',
        });
        res.end(injected);
        return;
      }
      if (serveFile(req, res, htmlPath, { 'Cache-Control': 'public, max-age=0, must-revalidate' })) {
        return;
      }
    }
  }

  // 6. Direct static files in public/ (excluding index.html so Expo SPA handles app routes)
  if (pathname !== '/' && pathname !== '/index.html') {
    const publicFile = safeFilePath(PUBLIC_DIR, pathname);
    if (publicFile && serveFile(req, res, publicFile)) {
      return;
    }
  }

  // 7. Expo Router SPA routes: serve built dist/ if available, otherwise proxy to Metro
  if (hasBuiltDist()) {
    const distFile = safeFilePath(DIST_DIR, pathname);
    if (distFile && serveFile(req, res, distFile)) {
      return;
    }
    const spaIndex = path.join(DIST_DIR, 'index.html');
    if (serveFile(req, res, spaIndex, { 'Cache-Control': 'no-store, max-age=0, must-revalidate' })) {
      return;
    }
  }

  proxyToMetro(req, res);
});

server.on('upgrade', proxyUpgradeToMetro);

server.on('error', (err) => {
  process.stderr.write(`[festevent] Dev server error: ${err?.message || err}\n`);
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  const mode = hasBuiltDist() ? 'static dist + public' : `public + lazy Expo Metro (:${METRO_PORT})`;
  process.stdout.write(`[festevent] Dev server listening on http://${HOST}:${PORT} (${mode}, api=${activeApiBase})\n`);
  detectApiBase().catch(() => {});
});

function shutdown() {
  if (metroChild && !metroChild.killed) {
    metroChild.kill('SIGTERM');
  }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
process.on('exit', () => {
  if (metroChild && !metroChild.killed) {
    metroChild.kill('SIGTERM');
  }
});
