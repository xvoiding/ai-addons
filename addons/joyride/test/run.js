// Offline test: upstream services are faked.
const assert = require('assert');
const sharp = require('sharp');
const J = require('../handler');

(async () => {
  const fakeImg = await sharp(process.env.SAMPLE || { create: { width: 500, height: 750, channels: 3, background: '#a5462f' } }).jpeg().toBuffer();
  global.fetch = async url => {
    if (url.includes('/catalog/')) {
      const series = url.includes('/series/');
      const metas = Array.from({ length: 20 }, (_, i) => ({ id: `tt${series ? 2000000 + i : 1000000 + i}`, name: 'x' + i, poster: 'http://img/p' }));
      return { ok: true, json: async () => ({ metas }) };
    }
    if (url.includes('/meta/')) return { ok: true, json: async () => ({ meta: { name: 'n', description: 'd', releaseInfo: '2026', imdbRating: '7.0' } }) };
    return { ok: true, arrayBuffer: async () => fakeImg };
  };
  const handle = J.createHandler('/joyride');
  const get = url => new Promise(resolve => {
    const headers = {};
    const res = { setHeader: (k, v) => (headers[k] = v), end: body => resolve({ code: res.statusCode, headers, body }) };
    handle({ url, method: 'GET', headers: { host: 'localhost:1' } }, res);
  });

  const man = JSON.parse((await get('/joyride/manifest.json')).body);
  assert.strictEqual(man.catalogs.length, 19);
  for (const c of man.catalogs.filter(c => c.id !== 'browse')) {
    const r = await get(`/joyride/catalog/${c.type}/${c.id}.json`);
    const { metas } = JSON.parse(r.body);
    assert.strictEqual(r.code, 200, c.id);
    assert(metas.length >= 9, c.id);
    assert(metas.every(x => x.id && x.name && x.poster && !x.poster.includes('undefined')), c.id);
    console.log(String(metas.length).padStart(3), c.name);
  }
  const top = JSON.parse((await get('/joyride/catalog/movie/top10.json')).body).metas;
  assert.strictEqual(top.length, 10);
  assert.deepStrictEqual(top.slice(0, 2).map(x => x.type), ['movie', 'series']);

  const day = s => J.holidayKey(new Date(s + 'T17:00:00Z'));
  const cases = { '2026-12-29': 'christmas', '2026-12-31': 'newyear', '2027-01-02': 'newyear', '2027-01-03': 'valentine', '2027-03-17': 'patrick', '2027-03-28': 'easter', '2027-04-02': 'summer', '2027-07-04': 'july4', '2027-10-01': 'halloween', '2027-11-25': 'thanksgiving', '2027-11-26': 'christmas' };
  for (const [d, k] of Object.entries(cases)) assert.strictEqual(day(d), k, d);

  const cols = JSON.parse((await get('/joyride/collections.json')).body);
  assert.strictEqual(cols.length, 4);
  assert.strictEqual(cols.reduce((n, c) => n + c.folders.length, 0), 15 + 14 + 19 + 16);
  assert(!JSON.stringify(cols).includes('WatchProviders'), 'no provider row');
  assert(!JSON.stringify(cols).includes('tmdb'), 'tiles need no TMDB key');

  // Every tile opens a list, the way Nuvio asks for it.
  for (const c of cols) {
    for (const f of c.folders) {
      const s = f.sources[0];
      assert(man.catalogs.find(x => x.id === s.catalogId && x.type === s.type).extra[0].options.includes(s.genre), s.genre);
      const r = await get(`/joyride/catalog/${s.type}/${s.catalogId}/genre=${encodeURIComponent(s.genre)}.json`);
      const { metas } = JSON.parse(r.body);
      assert.strictEqual(r.code, 200, s.genre);
      assert(metas.length >= 15 && metas.every(x => x.id && x.name && x.poster && x.type === s.type), s.genre);
    }
  }
  assert.strictEqual((await get('/joyride/catalog/movie/browse/genre=Nope.json')).code, 404);
  assert.strictEqual(JSON.parse((await get('/joyride/catalog/movie/browse/genre=Christmas&skip=100.json')).body).metas.length, 0);

  const fs = require('fs');
  for (const [u, f] of [['/joyride/rank/1/movie/tt1000000.webp', 'r1'], ['/joyride/rank/2/series/tt2000000.webp', 'r2'], ['/joyride/rank/10/series/tt2000004.webp', 'r10'], ['/joyride/tile/mt/2.jpg', 't1'], ['/joyride/tile/mg/0.jpg', 'g1']]) {
    const r = await get(u);
    assert.strictEqual(r.code, 200, u);
    if (process.env.OUT) fs.writeFileSync(`${process.env.OUT}/${f}.${u.split('.').pop()}`, r.body);
  }
  assert.strictEqual((await get('/joyride/rank/11/movie/tt1000000.webp')).code, 404);
  assert.strictEqual((await get('/joyride/tile/mt/99.jpg')).code, 404);
  console.log('all good');
})().catch(e => { console.error(e); process.exit(1); });
