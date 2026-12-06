'use strict';

/**
 * Works out what audio a stream has, purely from the text the upstream addon gave us
 * (name, title, description, filename). Release names are messy, so this is heuristics:
 * subtitle mentions are stripped first so "ENG SUBS" is never mistaken for an English dub.
 */

const flag = (cc) => String.fromCodePoint(...[...cc].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));

// code: [display name, words seen in release names, flag countries]
const LANGS = {
  en: ['English', ['english', 'eng'], ['GB', 'US']],
  ja: ['Japanese', ['japanese', 'jpn', 'jap'], ['JP']],
  ko: ['Korean', ['korean', 'kor'], ['KR']],
  zh: ['Chinese', ['chinese', 'mandarin', 'cantonese', 'chi'], ['CN', 'HK', 'TW']],
  hi: ['Hindi', ['hindi'], ['IN']],
  ta: ['Tamil', ['tamil'], []],
  te: ['Telugu', ['telugu'], []],
  ml: ['Malayalam', ['malayalam'], []],
  kn: ['Kannada', ['kannada'], []],
  bn: ['Bengali', ['bengali', 'bangla'], ['BD']],
  fr: ['French', ['french', 'francais', 'truefrench', 'vff', 'vfq', 'vfi', 'vf', 'fre'], ['FR']],
  de: ['German', ['german', 'deutsch', 'ger'], ['DE']],
  es: ['Spanish', ['spanish', 'espanol', 'castellano', 'latino', 'spa'], ['ES', 'MX', 'AR']],
  it: ['Italian', ['italian', 'italiano', 'ita'], ['IT']],
  pt: ['Portuguese', ['portuguese', 'portugues', 'dublado', 'por'], ['PT', 'BR']],
  ru: ['Russian', ['russian', 'rus'], ['RU']],
  ar: ['Arabic', ['arabic', 'ara'], ['SA', 'EG']],
  tr: ['Turkish', ['turkish', 'turkce', 'tur'], ['TR']],
  pl: ['Polish', ['polish', 'polski', 'pol'], ['PL']],
  nl: ['Dutch', ['dutch', 'nederlands', 'dut'], ['NL']],
  sv: ['Swedish', ['swedish', 'swe'], ['SE']],
  da: ['Danish', ['danish'], ['DK']],
  no: ['Norwegian', ['norwegian'], ['NO']],
  fi: ['Finnish', ['finnish'], ['FI']],
  th: ['Thai', ['thai'], ['TH']],
  vi: ['Vietnamese', ['vietnamese'], ['VN']],
  id: ['Indonesian', ['indonesian'], ['ID']],
  uk: ['Ukrainian', ['ukrainian'], ['UA']],
  cs: ['Czech', ['czech'], ['CZ']],
  el: ['Greek', ['greek'], ['GR']],
  he: ['Hebrew', ['hebrew'], ['IL']],
  hu: ['Hungarian', ['hungarian'], ['HU']],
  ro: ['Romanian', ['romanian'], ['RO']],
  fa: ['Persian', ['persian', 'farsi'], ['IR']],
};

const WORD_RES = Object.entries(LANGS).map(([code, [, words, ccs]]) => [
  code,
  new RegExp('\\b(?:' + words.join('|') + ')\\b'),
  ccs.map(flag),
]);

const ALL_WORDS = Object.values(LANGS)
  .flatMap(([, words]) => words)
  .join('|');

// Anything that talks about subtitles, not audio.
const SUB_RES = [
  new RegExp('\\b(?:' + ALL_WORDS + '|multi|dual)\\s*(?:hard|soft)?\\s*sub(?:s|titles?|bed|titled)?\\b', 'g'),
  new RegExp('\\bsub(?:s|titles?|bed|titled)?\\s*(?:in\\s*)?(?:' + ALL_WORDS + ')\\b', 'g'),
  /\b(?:hard|soft)\s*subs?\b|\bsub(?:s|titles?|bed|titled)?\b|\bcc\b/g,
];

const DUAL_RE = /\bdual(?!\s+(?:layer|core|channel|link))(?:\s+(?:audio|lang\w*|track))?\b/;
const MULTI_RE = /\bmulti(?:\s+(?:audio|lang\w*|track))?\b/;
const DUB_RE = /\b(?:dub|dubs|dubbed|dubbing)\b/;
const VO_RE = /\b(?:vo|vost|vostfr|vose|original (?:audio|language|version))\b/;

function normalize(s) {
  return String(s)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[._\-+[\](){}|/\\,:;~*=]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function analyse(stream, titles) {
  const bh = stream.behaviorHints || {};
  let t = normalize([stream.name, stream.title, stream.description, bh.filename].filter(Boolean).join(' \n '));
  // The movie's own title can contain "English", "Spa", etc. Remove it so it can't trigger a tag.
  for (const title of titles || []) {
    const nt = normalize(title);
    if (nt.length >= 4) t = t.split(nt).join(' ');
  }
  for (const re of SUB_RES) t = t.replace(re, ' ');
  const langs = new Set();
  for (const [code, re, flags] of WORD_RES) {
    if (re.test(t) || flags.some((f) => t.includes(f))) langs.add(code);
  }
  return {
    langs,
    dual: DUAL_RE.test(t),
    multi: MULTI_RE.test(t),
    dub: DUB_RE.test(t),
    vo: VO_RE.test(t),
  };
}

const RANK = { DUB: 0, DUAL: 1, MAYBE: 2, ORIGINAL: 3, OTHER: 4 };

function nameOf(code) {
  if (!code) return 'Original';
  if (LANGS[code]) return LANGS[code][0];
  try {
    return new Intl.DisplayNames(['en'], { type: 'language' }).of(code) || code;
  } catch {
    return code;
  }
}

/**
 * ctx.origLang: ISO code of the movie's original language, or null if unknown.
 * Returns { rank, kind, label } where lower rank = shown earlier.
 */
function classify(stream, ctx) {
  const a = analyse(stream, ctx.titles);
  const orig = ctx.origLang || null;
  const hasEnglish = a.langs.delete('en');
  const others = a.langs;
  const hasOrig = !!orig && (others.has(orig) || a.vo);
  const otherNames = [...others].map(nameOf).join(' / ');

  if (hasEnglish) {
    const alsoOriginal = orig ? hasOrig || a.dual || a.multi : others.size > 0 || a.dual || a.multi;
    if (alsoOriginal) {
      const second = orig ? nameOf(orig) : otherNames || 'Original';
      return { rank: RANK.DUAL, kind: 'dual', label: '🎧 English + ' + second };
    }
    return { rank: RANK.DUB, kind: 'dub', label: orig ? '🇬🇧 English Dub' : '🇬🇧 English' };
  }
  if (a.dual) return { rank: RANK.DUAL, kind: 'dual', label: '🎧 Dual Audio' };
  if (a.multi && others.size > 0) {
    // e.g. "MULTi.VFi": French-scene multi = French dub + original audio, no English
    return { rank: RANK.ORIGINAL, kind: 'original', label: '🎧 Multi · ' + otherNames };
  }
  if (a.multi) return { rank: RANK.MAYBE, kind: 'maybe', label: '🎧 Multi Audio' };
  if (a.dub && others.size === 0) return { rank: RANK.MAYBE, kind: 'maybe', label: '🎙️ Dubbed' };
  if (orig) {
    if (hasOrig || others.size === 0) {
      return { rank: RANK.ORIGINAL, kind: 'original', label: '🎞️ Original · ' + nameOf(orig) };
    }
    return { rank: RANK.OTHER, kind: 'other', label: '🌐 ' + otherNames };
  }
  return {
    rank: RANK.ORIGINAL,
    kind: 'original',
    label: others.size ? '🌐 ' + otherNames : '🎞️ Original',
  };
}

module.exports = { classify, analyse, normalize, nameOf, RANK };
