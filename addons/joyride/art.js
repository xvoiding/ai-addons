// Draws the numbered Top 10 posters and the theme/genre tiles. Text is drawn as paths, so no server fonts are needed.
const sharp = require('sharp');
const { unitsPerEm, glyphs } = require('./glyphs.json');

const widthOf = (t, size) => [...t].reduce((w, c) => w + (glyphs[c] || glyphs[' ']).w, 0) * size / unitsPerEm;

// Text as SVG paths, left edge at x, baseline at y.
function textPaths(t, x, y, size, attrs) {
  const s = size / unitsPerEm;
  let pen = 0, out = '';
  for (const c of t) {
    const g = glyphs[c] || glyphs[' '];
    if (g.d) out += `<path transform="translate(${pen} 0)" d="${g.d}"/>`;
    pen += g.w;
  }
  return `<g transform="translate(${x} ${y}) scale(${s})" ${attrs}>${out}</g>`;
}

async function fetchImage(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error('image ' + r.status);
  return Buffer.from(await r.arrayBuffer());
}

// 500x750 card on the app's near-black: big outlined number behind, poster in front.
// (Solid, because Nuvio paints a grey box behind see-through posters.)
// "10" gets a slightly smaller poster so both digits stay readable.
async function rankPoster(n, posterUrl) {
  const size = 450;
  const two = n === 10;
  const box = two ? { left: 172, top: 142, w: 328, h: 510 } : { left: 130, top: 97, w: 370, h: 555 };
  const stroke = 6 * unitsPerEm / size;
  const style = `fill="#14201a" fill-opacity="0.55" stroke="#a9b0ab" stroke-width="${stroke}" stroke-linejoin="round"`;
  const digits = two
    ? textPaths('1', 0, 649, size, style) + textPaths('0', 92, 649, size, style)
    : textPaths(String(n), Math.max(8, 190 - widthOf(String(n), size)), 649, size, style);
  const number = `<svg xmlns="http://www.w3.org/2000/svg" width="500" height="750">${digits}</svg>`;
  const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${box.w}" height="${box.h}"><rect width="${box.w}" height="${box.h}" rx="20"/></svg>`);
  const poster = await sharp(await fetchImage(posterUrl)).resize(box.w, box.h, { fit: 'cover' }).ensureAlpha()
    .composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
  return sharp({ create: { width: 500, height: 750, channels: 3, background: '#0d0d0d' } })
    .composite([{ input: Buffer.from(number), top: 0, left: 0 }, { input: poster, top: box.top, left: box.left }])
    .webp({ quality: 86 }).toBuffer();
}

const GENRE_COLORS = ['#2f6f5e', '#8a4b2a', '#5a3d7a', '#7a2e3e', '#2b5d86', '#8a6a1f'];

// 640x360 landscape tile: backdrop (themes) or colour gradient (genres) with a centred name.
async function tile(name, backdrop, index) {
  let size = 62;
  while (widthOf(name, size) > 560) size -= 2;
  const c = GENRE_COLORS[index % GENRE_COLORS.length];
  const bg = backdrop
    ? await sharp(await fetchImage(`https://image.tmdb.org/t/p/w780/${backdrop}.jpg`)).resize(640, 360, { fit: 'cover' }).toBuffer()
    : Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${c}"/><stop offset="1" stop-color="#101a15"/></linearGradient></defs><rect width="640" height="360" fill="url(#g)"/></svg>`);
  const over = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360">` +
    (backdrop ? '<rect width="640" height="360" fill="#000" fill-opacity="0.45"/>' : '') +
    textPaths(name, (640 - widthOf(name, size)) / 2, 180 + size * 0.36, size, 'fill="#f4f4f2"') + '</svg>';
  return sharp(bg).composite([{ input: Buffer.from(over) }]).jpeg({ quality: 84 }).toBuffer();
}

module.exports = { rankPoster, tile };
