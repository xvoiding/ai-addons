'use strict';

const { assertPublicHost } = require('./config');
const { classify, RANK } = require('./classify');
const { lookup } = require('./tmdb');

const TIMEOUT_MS = Number(process.env.UPSTREAM_TIMEOUT_MS) || 7000;
const MAX_BYTES = 5 * 1024 * 1024;

// fetch that re-checks every redirect hop against the host guard
async function safeFetch(url, hops = 0) {
  await assertPublicHost(url);
  const res = await fetch(url, {
    headers: { accept: 'application/json' },
    redirect: 'manual',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const loc = res.headers.get('location');
  if (res.status >= 300 && res.status < 400 && loc) {
    if (res.body && res.body.cancel) res.body.cancel().catch(() => {});
    if (hops >= 3) throw new Error('too many redirects');
    return safeFetch(new URL(loc, url).href, hops + 1);
  }
  return res;
}

async function fetchStreams(base, type, id) {
  try {
    const u = new URL(base);
    u.pathname = u.pathname.replace(/\/+$/, '') + '/stream/' + type + '/' + encodeURIComponent(id) + '.json';
    const res = await safeFetch(u.href);
    if (!res.ok) return [];
    const text = await res.text();
    if (text.length > MAX_BYTES) return [];
    const json = JSON.parse(text);
    return Array.isArray(json.streams) ? json.streams.filter((s) => s && typeof s === 'object') : [];
  } catch (e) {
    console.warn('[void-dub] upstream failed:', new URL(base).host, e.message);
    return [];
  }
}

function streamKey(s) {
  if (s.infoHash) return 'h:' + String(s.infoHash).toLowerCase() + ':' + (s.fileIdx ?? '');
  const target = s.url || s.externalUrl || s.ytId;
  return target ? 'u:' + target : 'j:' + JSON.stringify(s);
}

function dedupe(list) {
  const seen = new Set();
  return list.filter((s) => {
    const k = streamKey(s);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

function shape(up, c) {
  const s = { ...up };
  const upName = String(up.name || '').replace(/\s*\n\s*/g, ' ').trim();
  s.name = c.label + (upName ? '\n' + upName : '');
  const desc = up.description !== undefined ? up.description : up.title;
  if (desc !== undefined) {
    s.description = desc;
    s.title = desc;
  }
  const bh = { ...(up.behaviorHints || {}) };
  // keeps "pick the same kind next episode" working: dub stays dub, original stays original
  bh.bingeGroup = 'voiddub-' + c.kind + (bh.bingeGroup ? '-' + bh.bingeGroup : '');
  s.behaviorHints = bh;
  return s;
}

async function buildStreams(cfg, type, id) {
  const imdb = id.split(':')[0];
  const [meta, lists] = await Promise.all([
    lookup(imdb, type, cfg).catch(() => null),
    Promise.all(cfg.upstreams.map((u) => fetchStreams(u, type, id))),
  ]);

  const merged = dedupe(lists.flat());
  const orig = (meta && meta.origLang) || null;

  // English-language title: nothing to reorder, just hand back the merged list.
  if (orig === 'en') return merged;

  const ctx = { origLang: orig, titles: (meta && meta.titles) || [] };
  let items = merged.map((s) => ({ s, c: classify(s, ctx) }));

  if (!cfg.keepOthers) items = items.filter((x) => x.c.rank !== RANK.OTHER);
  if (cfg.dubOnly && items.some((x) => x.c.rank <= RANK.DUAL)) {
    items = items.filter((x) => x.c.rank <= RANK.MAYBE);
  }

  items.sort((a, b) => a.c.rank - b.c.rank); // stable: upstream order kept inside each group
  return items.map((x) => shape(x.s, x.c));
}

module.exports = { buildStreams };
