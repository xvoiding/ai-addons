'use strict';

// Looks up a title's original language by IMDb id. Needs a free TMDB key
// (TMDB_API_KEY on the server, or pasted into the config page).

const cache = new Map(); // key -> { at, value }
const HIT_TTL = 24 * 60 * 60 * 1000;
const MISS_TTL = 10 * 60 * 1000;

function fixLang(code) {
  if (!code || code === 'xx') return null;
  if (code === 'cn') return 'zh'; // TMDB uses "cn" for Cantonese
  if (code === 'iw') return 'he';
  if (code === 'nb' || code === 'nn') return 'no';
  return code;
}

async function lookup(imdbId, type, cfg) {
  const key = ((cfg && cfg.tmdbKey) || process.env.TMDB_API_KEY || '').trim();
  if (!key || !/^tt\d+$/.test(imdbId)) return null;

  const ck = type + ':' + imdbId;
  const hit = cache.get(ck);
  if (hit && Date.now() - hit.at < (hit.value ? HIT_TTL : MISS_TTL)) return hit.value;

  const base = process.env.TMDB_BASE || 'https://api.themoviedb.org/3';
  const headers = { accept: 'application/json' };
  let qs = 'external_source=imdb_id';
  if (key.length > 40) headers.authorization = 'Bearer ' + key; // v4 read token
  else qs += '&api_key=' + encodeURIComponent(key); // v3 key

  let value = null;
  try {
    const res = await fetch(base + '/find/' + imdbId + '?' + qs, {
      headers,
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) {
      const j = await res.json();
      const pref = type === 'series' ? j.tv_results : j.movie_results;
      const alt = type === 'series' ? j.movie_results : j.tv_results;
      const r = (pref && pref[0]) || (alt && alt[0]);
      if (r) {
        value = {
          origLang: fixLang(r.original_language),
          titles: [r.title, r.original_title, r.name, r.original_name].filter(Boolean),
        };
      }
    }
  } catch {
    value = null;
  }
  cache.set(ck, { at: Date.now(), value });
  return value;
}

module.exports = { lookup };
