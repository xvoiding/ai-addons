// Joyride: a Nuvio/Stremio catalog addon that lays the home screen out like a streaming site.
const D = require('./data');
const art = require('./art');
const LISTS = require('./lists');

const NUVIO = 'https://catalog.nuvio.tv';
const CINEMETA = 'https://v3-cinemeta.strem.io';
const PAGE = 100;
const ADDON_ID = 'app.xvoid.joyride';

const SNAPSHOTS = new Map(LISTS.trim().split('\n').map(line => {
  const [key, ids] = line.split('=');
  return [key, ids.split(',').map(n => 'tt' + n)];
}));
// Genre names go in the request path, so "&" is spelled out.
const optionName = n => n.replace(/ & /g, ' and ');
const BROWSE = {
  movie: [...D.MOVIE_THEMES, ...D.MOVIE_GENRES].map(e => optionName(e[0])),
  series: [...D.TV_THEMES, ...D.TV_GENRES].map(e => optionName(e[0])),
};
// Genres that Cinemeta spells differently.
const CINEMETA_GENRE = { 'Sci-Fi and Fantasy': 'Sci-Fi', 'Action and Adventure': 'Action', 'War and Politics': 'War', Reality: 'Reality-TV' };

// [id, type, name, source]. The order here is the order of the rows on the home screen.
const ROWS = [
  ['top10', 'movie', 'Top 10 on Nuvio today'],
  ['holiday', 'movie', null],
  ['trending-movies', 'movie', 'Trending Movies', 'trending-movies'],
  ['trending-series', 'series', 'Trending Series', 'trending-series'],
  ['netflix-movies', 'movie', 'Movies on Netflix', 'netflix-movies'],
  ['netflix-series', 'series', 'TV Series on Netflix', 'netflix-series'],
  ['award-movies', 'movie', 'Award Winning Movies'],
  ['award-series', 'series', 'Award Winning Shows'],
  ['top-movies', 'movie', 'Top Rated Movies', 'critically-acclaimed-movies'],
  ['top-series', 'series', 'Top Rated Series', 'critically-acclaimed-series'],
  ['oscar', 'movie', 'Oscar Nominees for Best Picture'],
  ['psych', 'movie', 'Psychological Thrillers'],
  ['cannes', 'movie', 'Cannes Film Festival'],
  ['halloween', 'movie', 'Top 100 Halloween Movies'],
  ['rotten', 'movie', 'Rotten Tomatoes: Best Movies of All Time'],
  ['mindf', 'movie', 'Mindf*ck Movies'],
  ['truestory', 'movie', 'Based on a True Story'],
];

function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return Math.floor(n / 31) * 100 + (n % 31) + 1; // MMDD
}
const thanksgiving = y => 1100 + 22 + ((4 - new Date(Date.UTC(y, 10, 1)).getUTCDay() + 7) % 7); // 4th Thursday

// Which holiday row to show, by US Eastern date. Between holidays it shows the next one or summer.
function holidayKey(now = new Date()) {
  const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(now).split('-').map(Number);
  const md = m * 100 + d;
  if (md >= 1231 || md <= 102) return 'newyear';
  if (md <= 214) return 'valentine';
  if (md <= 317) return 'patrick';
  if (md <= easter(y)) return 'easter';
  if (md >= 615 && md <= 705) return 'july4';
  if (md <= 831) return 'summer';
  if (md <= 1031) return 'halloween';
  if (md <= thanksgiving(y)) return 'thanksgiving';
  return 'christmas';
}
function holiday(now) {
  const key = holidayKey(now);
  if (key === 'christmas') return { name: 'Christmas Movies', items: rowItems('christmas') };
  if (key === 'halloween') return { name: 'Halloween Movies', items: rowItems('halloween') };
  const [name, list] = D.HOLIDAYS[key];
  return {
    name,
    items: list.split(';').map(s => { const [tt, n] = s.split('|'); return { id: 'tt' + tt, type: 'movie', name: n, poster: `https://images.metahub.space/poster/medium/tt${tt}/img` }; }),
  };
}

function rowItems(key) {
  return D.ROWS[key].trim().split('\n').map(line => {
    const [code, name, poster] = line.split('|');
    const type = code[0] === 'm' ? 'movie' : 'series';
    const tmdb = code.slice(1);
    const tt = (type === 'movie' ? D.MOVIE_IDS : D.TV_IDS)[tmdb];
    return { id: tt ? 'tt' + tt : 'tmdb:' + tmdb, type, name, poster: `https://image.tmdb.org/t/p/w500/${poster}.jpg` };
  });
}

const cache = new Map();
async function cached(url, ttl) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < ttl) return hit.value;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!r.ok) throw new Error('upstream ' + r.status);
    const value = await r.json();
    cache.set(url, { at: Date.now(), value });
    return value;
  } catch (e) {
    if (hit) return hit.value;
    throw e;
  }
}

// Adds the hero details (backdrop, title art, plot, rating, year) from Cinemeta.
async function enrich(item) {
  if (!item.id.startsWith('tt')) return item;
  const base = {
    ...item,
    background: `https://images.metahub.space/background/medium/${item.id}/img`,
    logo: `https://images.metahub.space/logo/medium/${item.id}/img`,
  };
  try {
    const { meta } = await cached(`${CINEMETA}/meta/${item.type}/${item.id}.json`, 864e5);
    if (!meta) return base;
    return { ...base, name: item.name || meta.name, description: meta.description, releaseInfo: meta.releaseInfo || meta.year, imdbRating: meta.imdbRating, genres: meta.genres || meta.genre };
  } catch { return base; }
}

async function upstream(type, id, skip) {
  const extra = skip ? `/skip=${skip}` : '';
  const j = await cached(`${NUVIO}/catalog/${type}/${id}${extra}.json`, 36e5);
  return j.metas || [];
}

// Five trending movies and five trending shows, alternating.
async function top10(base) {
  const [m, s] = await Promise.all([upstream('movie', 'trending-movies'), upstream('series', 'trending-series')]);
  const mix = [];
  for (let i = 0; mix.length < 10 && (i < m.length || i < s.length); i++) {
    if (m[i]) mix.push({ ...m[i], type: 'movie' });
    if (s[i] && mix.length < 10) mix.push({ ...s[i], type: 'series' });
  }
  const day = new Date().toISOString().slice(0, 10);
  return mix.map((x, i) => ({ ...x, rankSource: x.poster, poster: `${base}/rank/${i + 1}/${x.type}/${x.id}.webp?d=${day}&v=2`, posterShape: 'poster' }));
}

// What a theme or genre tile opens.
async function browse(type, genre, skip) {
  if (!BROWSE[type].includes(genre)) return null;
  const ids = SNAPSHOTS.get(`${type[0]}:${genre}`);
  if (ids) {
    const items = await Promise.all(ids.slice(skip, skip + PAGE).map(id => enrich({ id, type, poster: `https://images.metahub.space/poster/medium/${id}/img` })));
    return items.filter(x => x.name);
  }
  const extra = `genre=${CINEMETA_GENRE[genre] || genre}${skip ? `&skip=${skip}` : ''}`;
  const j = await cached(`${CINEMETA}/catalog/${type}/top/${extra}.json`, 36e5);
  return (j.metas || []).map(({ id, name, poster, background, logo, description, releaseInfo, imdbRating, genres }) =>
    ({ id, type, name, poster, background, logo, description, releaseInfo, imdbRating, genres }));
}

function manifest(base) {
  return {
    id: ADDON_ID,
    version: '1.1.0',
    name: 'Joyride',
    description: 'Top 10, holiday picks and curated rows for your home screen.',
    types: ['movie', 'series'],
    resources: ['catalog'],
    idPrefixes: ['tt', 'tmdb:'],
    catalogs: [
      ...ROWS.map(([id, type, name]) => ({ id, type, name: name || holiday().name, extra: [{ name: 'skip' }] })),
      // Only used by the tiles, so never a home row.
      ...['movie', 'series'].map(type => ({
        id: 'browse', type, name: 'Browse', showInHome: false,
        extra: [{ name: 'genre', isRequired: true, options: BROWSE[type] }, { name: 'skip' }],
      })),
    ],
  };
}

async function catalog(type, id, skip, base, genre) {
  if (id === 'browse') return browse(type, genre, skip);
  const row = ROWS.find(r => r[0] === id && r[1] === type);
  if (!row) return null;
  if (id === 'top10') return skip ? [] : (await top10(base)).map(({ rankSource, ...x }) => x);
  if (row[3]) return upstream(type, row[3], skip);
  const items = id === 'holiday' ? holiday().items : rowItems(id);
  return Promise.all(items.slice(skip, skip + PAGE).map(enrich));
}

// Theme and genre tile folders, in Nuvio's collection import format.
function collections(base) {
  const make = (id, title, type, kind, list) => ({
    id: 'joyride-' + id, title, pinToTop: false, focusGlowEnabled: true, viewMode: 'TABBED_GRID', showAllTab: false,
    folders: list.map((entry, i) => {
      const source = { addonId: ADDON_ID, type, catalogId: 'browse', genre: optionName(entry[0]) };
      return {
        id: `joyride-${id}-${i}`, title: entry[0], tileShape: 'LANDSCAPE', hideTitle: true, focusGifEnabled: false,
        coverImageUrl: `${base}/tile/${kind}/${i}.jpg`,
        sources: [{ provider: 'addon', ...source }],
        catalogSources: [source],
      };
    }),
  });
  return [
    make('movie-themes', 'Browse by theme: Movies', 'movie', 'mt', D.MOVIE_THEMES),
    make('tv-themes', 'Browse by theme: Series', 'series', 'tt', D.TV_THEMES),
    make('movie-genres', 'Movies', 'movie', 'mg', D.MOVIE_GENRES),
    make('tv-genres', 'Series', 'series', 'tg', D.TV_GENRES),
  ];
}

const TILE_LISTS = { mt: D.MOVIE_THEMES, tt: D.TV_THEMES, mg: D.MOVIE_GENRES, tg: D.TV_GENRES };

const page = base => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Joyride for Nuvio</title>
<style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:radial-gradient(90% 70% at 70% 0%,#3d5a3a 0%,#14241b 45%,#07130d 100%);color:#eef3ea;font:16px/1.55 system-ui,sans-serif}
main{width:min(560px,90vw);padding:32px 0}h1{font-size:40px;margin:0 0 6px;color:#ffd9a0}p{color:#b9c8b6}
label{display:block;margin:22px 0 6px;font-weight:600}
div.row{display:flex;gap:8px}input{flex:1;min-width:0;background:#10231899;border:1px solid #7fae8450;border-radius:12px;color:#eef3ea;padding:12px}
button{border:0;border-radius:999px;background:#ffd9a0;color:#2b1c05;font-weight:700;padding:0 20px;cursor:pointer}
ol{padding-left:20px;color:#b9c8b6}
</style>
<main><h1>Joyride</h1><p>Home rows and theme tiles for Nuvio. Unofficial fan project.</p>
<label for="a">1. Addon link (Addons)</label><div class="row"><input id="a" readonly value="${base}/manifest.json"><button data-c="a">Copy</button></div>
<label for="c">2. Theme tiles link (Collections, import from URL)</label><div class="row"><input id="c" readonly value="${base}/collections.json"><button data-c="c">Copy</button></div>
<ol><li>Add both on any one device signed in to your account.</li><li>Sync carries them to your other devices.</li></ol></main>
<script>for(const b of document.querySelectorAll('button'))b.onclick=()=>{const i=document.getElementById(b.dataset.c);i.select();navigator.clipboard.writeText(i.value).then(()=>b.textContent='Copied',()=>b.textContent='Select + copy')}</script></html>`;

function createHandler(mount) {
  return async (req, res) => {
    const send = (code, type, body, age) => {
      res.statusCode = code;
      res.setHeader('Content-Type', type);
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Headers', '*');
      res.setHeader('Cache-Control', age ? `public, max-age=${Math.min(age, 3600)}, s-maxage=${age}, stale-while-revalidate=86400` : 'no-store');
      res.end(body);
    };
    const json = (code, obj, age) => send(code, 'application/json; charset=utf-8', JSON.stringify(obj), age);
    try {
      if (req.method === 'OPTIONS') return send(204, 'text/plain', '');
      const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost').replace(/[^a-zA-Z0-9.:-]/g, '');
      const proto = req.headers['x-forwarded-proto'] === 'http' || /^(localhost|127\.)/.test(host) ? 'http' : 'https';
      const base = `${proto}://${host}${mount}`;
      let path = req.url.split('?')[0];
      if (path.startsWith(mount)) path = path.slice(mount.length);
      let m;
      if (path === '' || path === '/' || path === '/configure') return send(200, 'text/html; charset=utf-8', page(base), 3600);
      if (path === '/manifest.json') return json(200, manifest(base), 3600);
      if (path === '/collections.json') return json(200, collections(base), 3600);
      if ((m = path.match(/^\/catalog\/(movie|series)\/([a-z0-9-]+)(?:\/([^/]{1,200}))?\.json$/))) {
        const extra = {};
        for (const part of (m[3] || '').split('&')) {
          const i = part.indexOf('=');
          if (i > 0) extra[part.slice(0, i)] = decodeURIComponent(part.slice(i + 1));
        }
        const skip = /^\d{1,5}$/.test(extra.skip || '') ? Number(extra.skip) : 0;
        const metas = await catalog(m[1], m[2], skip, base, extra.genre);
        if (!metas) return json(404, { metas: [] });
        return json(200, { metas }, m[2] === 'top10' || m[2] === 'holiday' ? 3600 : 21600);
      }
      if ((m = path.match(/^\/rank\/([1-9]|10)\/(movie|series)\/(tt\d{5,10})\.webp$/))) {
        const current = (await top10(base)).find(x => x.id === m[3]);
        const source = (current && current.rankSource) || `https://images.metahub.space/poster/medium/${m[3]}/img`;
        return send(200, 'image/webp', await art.rankPoster(Number(m[1]), source), 86400);
      }
      if ((m = path.match(/^\/tile\/(mt|tt|mg|tg)\/(\d{1,2})\.jpg$/))) {
        const entry = TILE_LISTS[m[1]][Number(m[2])];
        if (!entry) return json(404, { error: 'not found' });
        return send(200, 'image/jpeg', await art.tile(entry[0], m[1][1] === 't' ? entry[2] : null, Number(m[2])), 604800);
      }
      return json(404, { error: 'not found' });
    } catch (e) {
      console.error(e);
      return json(502, { error: 'upstream failed', metas: [] });
    }
  };
}

module.exports = { createHandler, holidayKey, rowItems, manifest, collections, ROWS, TILE_LISTS, BROWSE, SNAPSHOTS };
