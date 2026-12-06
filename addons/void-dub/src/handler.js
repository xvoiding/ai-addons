'use strict';

const { decodeConfig } = require('./config');
const { buildStreams } = require('./streams');
const { renderPage } = require('./page');
const { version } = require('../package.json');

function manifest(configured) {
  return {
    id: 'app.voiddub.englishdub',
    version,
    name: 'Void Dub',
    description:
      'English dub first. Wraps your stream addons and lists English-dubbed streams above the original-language ones for foreign-language movies and shows.',
    resources: ['stream'],
    types: ['movie', 'series'],
    idPrefixes: ['tt'],
    catalogs: [],
    behaviorHints: { configurable: true, configurationRequired: !configured },
  };
}

function send(res, status, body, type, cache) {
  res.statusCode = status;
  res.setHeader('Content-Type', type);
  if (cache) res.setHeader('Cache-Control', cache);
  res.end(body);
}
const json = (res, obj, cache) => send(res, 200, JSON.stringify(obj), 'application/json; charset=utf-8', cache);
const safeDecode = (s) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

/**
 * base is where the addon is mounted: '' when it owns the whole site, '/void-dub' when it lives
 * inside another site (the AI Addons hub). It is a fixed string from the caller, never from a request.
 */
function createHandler(base = '') {
  const PAGE = renderPage(base);
  const html = (res) => send(res, 200, PAGE, 'text/html; charset=utf-8', 'no-store');

  return async function handler(req, res) {
  try {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      return res.end();
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return send(res, 405, '{"error":"method not allowed"}', 'application/json');
    }

    // On Vercel the request may arrive rewritten under /api, and a mounted copy sits under its base path.
    let pathname = new URL(req.url, 'http://x').pathname.replace(/^\/api(?=\/|$)/, '');
    if (base && (pathname === base || pathname.startsWith(base + '/'))) pathname = pathname.slice(base.length);
    const parts = pathname.split('/').filter(Boolean).map(safeDecode);

    if (parts.length === 0 || (parts.length === 1 && parts[0] === 'index')) {
      res.statusCode = 302;
      res.setHeader('Location', base + '/configure');
      return res.end();
    }
    if (parts.length === 1 && parts[0] === 'configure') return html(res);
    if (parts.length === 1 && parts[0] === 'manifest.json') return json(res, manifest(false), 'no-store');
    if (parts[0] === 'stream') return json(res, { streams: [] }); // not configured yet

    const cfg = decodeConfig(parts[0]);
    if (!cfg) return send(res, 404, '{"error":"bad config"}', 'application/json');

    if (parts.length === 2 && parts[1] === 'configure') return html(res);
    if (parts.length === 2 && parts[1] === 'manifest.json') {
      return json(res, manifest(cfg.upstreams.length > 0), 'no-store');
    }
    if (parts.length === 4 && parts[1] === 'stream') {
      const type = parts[2];
      const id = parts[3].replace(/\.json$/i, '');
      if ((type !== 'movie' && type !== 'series') || !/^tt\d+(?::\d+:\d+)?$/.test(id)) {
        return json(res, { streams: [] });
      }
      const streams = await buildStreams(cfg, type, id);
      return json(res, { streams }, 'public, max-age=60');
    }
    return send(res, 404, '{"error":"not found"}', 'application/json');
  } catch (e) {
    console.error('[void-dub]', e);
    if (!res.headersSent) send(res, 500, '{"error":"internal error"}', 'application/json');
  }
  };
}

const handler = createHandler('');
handler.createHandler = createHandler;
module.exports = handler;
