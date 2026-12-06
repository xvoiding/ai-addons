'use strict';
/* End-to-end test: fake TMDB + two fake upstream addons (Comet-style output), real Void Dub handler. */

const http = require('node:http');
const assert = require('node:assert/strict');
const { classify, RANK } = require('../src/classify');
const { encodeConfig } = require('../src/config');
const handler = require('../src/handler');

let failed = 0;
async function t(name, fn) {
  try {
    await fn();
    console.log('  ok   ' + name);
  } catch (e) {
    failed++;
    console.log('  FAIL ' + name + '\n       ' + (e.message || e).split('\n').join('\n       '));
  }
}

// ---------- 1. classifier table ----------
const JA = { origLang: 'ja', titles: ['Exit 8'] };
const cases = [
  ['Exit.8.2025.1080p.Blu-ray.Remux.AVC.DTS-HD.MA.7.1-SPHD.mkv', RANK.ORIGINAL],
  ['Exit.8.2025.MULTi.VFi.1080p.BluRay.REMUX.CUSTOM.AVC.DTS-HD.MA.7.1-Psaro.mkv', RANK.ORIGINAL],
  ['Exit.8.2025.1080p.WEB-DL.ENGLISH.DUBBED.DDP5.1-GRP.mkv', RANK.DUB],
  ['Exit 8 2025 1080p WEB-DL DUAL AUDIO JPN ENG AAC', RANK.DUAL],
  ['Exit 8 2025 720p WEB\n🌎 🇯🇵 🇬🇧', RANK.DUAL],
  ['Exit 8 2025 1080p WEBRip\n🌎 🇬🇧', RANK.DUB],
  ['Exit.8.2025.1080p.GERMAN.DL.mkv', RANK.OTHER],
  ['Exit.8.2025.1080p.BluRay.Japanese.ENG.SUBS.mkv', RANK.ORIGINAL],
  ['Exit 8 2025 1080p English Subtitles Japanese Audio', RANK.ORIGINAL],
  ['Exit 8 2025 1080p English Dubbed Japanese Subbed', RANK.DUB],
  ['Exit 8 2025 1080p [Dual Audio][Eng Sub]', RANK.DUAL],
  ['Exit 8 2025 1080p MULTi', RANK.MAYBE],
  ['Exit 8 2025 1080p Dubbed', RANK.MAYBE],
  ['Exit 8 2025 1080p VOSTFR', RANK.ORIGINAL],
  ['Exit 8 2025 1080p German Dubbed', RANK.OTHER],
];

// ---------- 2. fake world ----------
const FILM = { id: 'tt0000001', lang: 'ja' }; // "Exit 8"-like: Japanese original, dubs exist
const EN = { id: 'tt0000002', lang: 'en' };
const FR = { id: 'tt0000003', lang: 'fr' }; // foreign, no dub available
const KO_SERIES = { id: 'tt0000004', lang: 'ko' };

const comet = (file, extra = {}) => ({
  name: '[TB⚡] Comet 1080p',
  description: '📄 ' + file + '\n📹 avc | 🔊 DTS Lossless • 7.1\n💾 22.5 GB 🔎 DMM',
  behaviorHints: { filename: file, bingeGroup: 'comet|torbox' },
  ...extra,
});

const upstream = {
  up1: {
    [FILM.id]: [
      comet('Exit 8 2025 1080p Blu-ray Remux AVC DTS-HD MA 7 1-SPHD.mkv', { url: 'http://x/A-orig' }),
      comet('Exit.8.2025.MULTi.VFi.1080p.BluRay.REMUX.CUSTOM.AVC.DTS-HD.MA.7.1-Psaro.mkv', { url: 'http://x/B-multi-fr' }),
      comet('Exit.8.2025.1080p.WEB-DL.ENGLISH.DUBBED.DDP5.1-GRP.mkv', { url: 'http://x/C-dub' }),
      comet('Exit 8 2025 1080p WEB-DL DUAL AUDIO JPN ENG AAC', { url: 'http://x/D-dual' }),
      comet('Exit 8 2025 720p WEB\n🌎 🇯🇵 🇬🇧', { url: 'http://x/E-dual-flags' }),
      comet('Exit.8.2025.1080p.GERMAN.DL.mkv', { url: 'http://x/F-german' }),
    ],
    [EN.id]: [
      { name: 'Z\n1080p', title: 'English Movie 2020 1080p', url: 'http://x/en1' },
      { name: 'Z\n720p', title: 'English Movie 2020 720p GERMAN', url: 'http://x/en2' },
    ],
    [FR.id]: [
      { name: 'Q\n1080p', title: 'Film.2010.1080p.FRENCH', url: 'http://x/fr1' },
      { name: 'Q\n720p', title: 'Film 2010 720p VOSTFR', url: 'http://x/fr2' },
    ],
    [KO_SERIES.id + ':1:2']: [
      { name: 'S\n1080p', title: 'Show S01E02 KOREAN ENG SUB', url: 'http://x/s-orig' },
      { name: 'S\n1080p', title: 'Show S01E02 ENGLISH DUBBED', url: 'http://x/s-dub' },
    ],
  },
  up2: {
    [FILM.id]: [
      { name: 'Other\n1080p', description: 'Exit 8 2025 1080p WEBRip\n🌎 🇬🇧', url: 'http://x/G-dub-flag' },
      comet('dupe of C', { url: 'http://x/C-dub' }), // same url as C -> must be deduped
    ],
  },
};

const tmdbTable = {
  [FILM.id]: { movie_results: [{ original_language: 'ja', title: 'Exit 8', original_title: 'Exit 8' }] },
  [EN.id]: { movie_results: [{ original_language: 'en', title: 'English Movie' }] },
  [FR.id]: { movie_results: [{ original_language: 'fr', title: 'Film' }] },
  [KO_SERIES.id]: { tv_results: [{ original_language: 'ko', name: 'Show' }] },
};

const fake = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  const p = decodeURIComponent(u.pathname);
  res.setHeader('content-type', 'application/json');
  let m = p.match(/^\/tmdb\/find\/(tt\d+)$/);
  if (m) return res.end(JSON.stringify(tmdbTable[m[1]] || { movie_results: [], tv_results: [] }));
  m = p.match(/^\/(up\d)(?:\/[^/]+)?\/stream\/(movie|series)\/(.+)\.json$/);
  if (m) return res.end(JSON.stringify({ streams: (upstream[m[1]] || {})[m[3]] || [] }));
  res.statusCode = 404;
  res.end('{}');
});

async function main() {
  console.log('classifier');
  for (const [text, rank] of cases) {
    await t(text.replace(/\n/g, ' ⏎ ').slice(0, 70), () => {
      const got = classify({ title: text }, JA);
      assert.equal(got.rank, rank, 'got rank ' + got.rank + ' (' + got.label + '), wanted ' + rank);
    });
  }
  await t('movie title containing "English" does not trigger a dub tag', () => {
    const s = { title: 'The.English.Teacher.2013.1080p.BluRay' };
    assert.equal(classify(s, { origLang: 'ja', titles: [] }).rank, RANK.DUB); // control: without stripping it trips
    assert.equal(classify(s, { origLang: 'ja', titles: ['The English Teacher'] }).rank, RANK.ORIGINAL);
  });

  await new Promise((r) => fake.listen(0, '127.0.0.1', r));
  const fport = fake.address().port;
  process.env.TMDB_API_KEY = 'testkey';
  process.env.TMDB_BASE = 'http://127.0.0.1:' + fport + '/tmdb';

  const addon = http.createServer(handler);
  await new Promise((r) => addon.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + addon.address().port;

  const ups = ['up1', 'up2'].map((n) => 'http://127.0.0.1:' + fport + '/' + n + '/manifest.json');
  const cfg = (extra = {}) => encodeConfig({ upstreams: ups, ...extra });
  const get = async (path) => {
    const r = await fetch(base + path);
    return { status: r.status, body: await r.json() };
  };
  const urls = (b) => b.streams.map((s) => s.url.replace('http://x/', ''));

  console.log('\nssrf guard');
  await t('blocks localhost upstreams on a public deploy', async () => {
    delete process.env.ALLOW_PRIVATE_UPSTREAMS;
    const { body } = await get('/' + cfg() + '/stream/movie/' + FILM.id + '.json');
    assert.deepEqual(body.streams, []);
  });
  process.env.ALLOW_PRIVATE_UPSTREAMS = '1';

  console.log('\nendpoints');
  await t('unconfigured manifest requires configuration', async () => {
    const { body } = await get('/manifest.json');
    assert.equal(body.behaviorHints.configurationRequired, true);
    assert.deepEqual(body.catalogs, []);
  });
  await t('configured manifest installs cleanly', async () => {
    const { body } = await get('/' + cfg() + '/manifest.json');
    assert.equal(body.behaviorHints.configurationRequired, false);
    assert.deepEqual(body.resources, ['stream']);
    assert.deepEqual(body.idPrefixes, ['tt']);
  });
  await t('/configure serves the page', async () => {
    const r = await fetch(base + '/configure');
    assert.equal(r.status, 200);
    assert.match(await r.text(), /Void Dub/);
  });
  await t('works when Vercel prefixes /api', async () => {
    const { body } = await get('/api/' + cfg() + '/manifest.json');
    assert.equal(body.name, 'Void Dub');
  });

  console.log('\nstreams');
  await t('foreign film: English dub FIRST, original after, other dubs dropped, dupes merged', async () => {
    const { body } = await get('/' + cfg() + '/stream/movie/' + FILM.id + '.json');
    assert.deepEqual(urls(body), [
      'C-dub',
      'G-dub-flag', // English dubs
      'D-dual',
      'E-dual-flags', // dual audio
      'A-orig',
      'B-multi-fr', // original-language
    ]);
    assert.equal(body.streams[0].name, '🇬🇧 English Dub\n[TB⚡] Comet 1080p');
    assert.match(body.streams[4].name, /^🎞️ Original · Japanese/);
    assert.equal(body.streams[0].behaviorHints.bingeGroup, 'voiddub-dub-comet|torbox');
    assert.ok(body.streams[0].description.includes('ENGLISH.DUBBED'), 'upstream description kept');
    assert.equal(body.streams[0].behaviorHints.filename.includes('ENGLISH.DUBBED'), true);
  });
  await t('dubOnly hides originals when a dub exists', async () => {
    const { body } = await get('/' + cfg({ dubOnly: true }) + '/stream/movie/' + FILM.id + '.json');
    assert.deepEqual(urls(body), ['C-dub', 'G-dub-flag', 'D-dual', 'E-dual-flags']);
  });
  await t('keepOthers parks other-language dubs last', async () => {
    const { body } = await get('/' + cfg({ keepOthers: true }) + '/stream/movie/' + FILM.id + '.json');
    assert.equal(urls(body).at(-1), 'F-german');
  });
  await t('English-original film passes straight through, untouched', async () => {
    const { body } = await get('/' + cfg() + '/stream/movie/' + EN.id + '.json');
    assert.deepEqual(urls(body), ['en1', 'en2']);
    assert.equal(body.streams[0].name, 'Z\n1080p');
  });
  await t('foreign film with no dub still lists originals, even with dubOnly', async () => {
    for (const extra of [{}, { dubOnly: true }]) {
      const { body } = await get('/' + cfg(extra) + '/stream/movie/' + FR.id + '.json');
      assert.deepEqual(urls(body), ['fr1', 'fr2']);
    }
  });
  await t('series episode: dub first', async () => {
    const { body } = await get('/' + cfg() + '/stream/series/' + KO_SERIES.id + '%3A1%3A2.json');
    assert.deepEqual(urls(body), ['s-dub', 's-orig']);
    assert.equal(body.streams[0].behaviorHints.bingeGroup, 'voiddub-dub');
  });
  await t('garbage ids return an empty list, not an error', async () => {
    const { status, body } = await get('/' + cfg() + '/stream/movie/not-an-id.json');
    assert.equal(status, 200);
    assert.deepEqual(body.streams, []);
  });

  console.log('\nmounted under a base path (the hub site)');
  process.env.ALLOW_PRIVATE_UPSTREAMS = '1';
  const mounted = http.createServer(handler.createHandler('/void-dub'));
  await new Promise((r) => mounted.listen(0, '127.0.0.1', r));
  const mbase = 'http://127.0.0.1:' + mounted.address().port;
  const mget = async (path, init) => fetch(mbase + path, { redirect: 'manual', ...init });
  await t('bare mount path redirects to its own setup page', async () => {
    const r = await mget('/void-dub');
    assert.equal(r.status, 302);
    assert.equal(r.headers.get('location'), '/void-dub/configure');
  });
  await t('setup page knows its base path', async () => {
    const r = await mget('/void-dub/configure');
    assert.equal(r.status, 200);
    assert.ok((await r.text()).includes("var BASE = '/void-dub';"));
  });
  await t('works whether the platform passes the original url or one rewritten under /api', async () => {
    for (const prefix of ['/void-dub', '/api/void-dub']) {
      const m = await (await mget(prefix + '/manifest.json')).json();
      assert.equal(m.name, 'Void Dub');
      assert.equal(m.behaviorHints.configurationRequired, true);
      const c = await (await mget(prefix + '/' + cfg() + '/manifest.json')).json();
      assert.equal(c.behaviorHints.configurationRequired, false);
    }
  });
  await t('streams are served through the mount and ordered the same', async () => {
    const r = await mget('/void-dub/' + cfg() + '/stream/movie/' + FILM.id + '.json');
    const body = await r.json();
    assert.equal(body.streams[0].url.replace('http://x/', ''), 'C-dub');
  });
  mounted.close();

  addon.close();
  fake.close();
  console.log(failed ? '\n' + failed + ' FAILED' : '\nall passed');
  process.exit(failed ? 1 : 0);
}

main();
