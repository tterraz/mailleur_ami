// Lexique du patron ecrit : formes canoniques (ecriture) et variantes reconnues (lecture), en francais et en
// anglais. Les formes sont comparees apres normalisation (`key`) : casse, accents, points et espaces ignores.

import { stitch } from '../model/stitches.ts';

export type Lang = 'fr' | 'en';

/** Formes d'un point : `one` pour une fois, `many` avec {n} si le point se compte, sinon « [one] n fois ». */
interface Phrase {
  one: string;
  many?: string;
  /** Noms dans « k to end », « m. end. jusqu'a la fin » ; le premier est canonique. Defaut : `one` sans « 1 ». */
  until?: string[];
  /** Variantes lues, avec ou sans {n}. */
  aliases?: string[];
}

const EN: Record<string, Phrase> = {
  k: { one: 'k1', many: 'k{n}', until: ['k', 'knit'],
    aliases: ['k {n}', 'knit {n}', 'k{n} sts', 'k {n} sts', 'knit {n} sts', 'knit'] },
  p: { one: 'p1', many: 'p{n}', until: ['p', 'purl'],
    aliases: ['p {n}', 'purl {n}', 'p{n} sts', 'p {n} sts', 'purl {n} sts', 'purl'] },
  ktbl: { one: 'k1 tbl', many: 'k{n} tbl', until: ['k tbl'], aliases: ['k{n}tbl', 'k{n}-tbl', 'k {n} tbl'] },
  ptbl: { one: 'p1 tbl', many: 'p{n} tbl', until: ['p tbl'], aliases: ['p{n}tbl', 'p{n}-tbl', 'p {n} tbl'] },
  k1b: { one: 'k1 below', until: ['k below'], aliases: ['knit 1 below', 'knit one below', 'k1 in st below', 'k1 in row below',
    'k1 in the st below', 'k1 in the row below', 'knit 1 in the row below', 'knit into the st below', 'k 1 below'] },
  p1b: { one: 'p1 below', until: ['p below'], aliases: ['purl 1 below', 'purl one below', 'p1 in st below', 'p1 in row below',
    'p1 in the st below', 'p1 in the row below', 'purl 1 in the row below', 'purl into the st below', 'p 1 below'] },
  yo: { one: 'yo', aliases: ['yf', 'yfwd', 'yrn', 'yon', 'yarn over'] },
  kfb: { one: 'kfb', aliases: ['k1fb', 'k1f&b', 'kf&b', 'k1 f&b', 'kfb1', 'inc'] },
  pfb: { one: 'pfb', aliases: ['p1fb', 'p1f&b', 'pf&b', 'p1 f&b'] },
  kpk: { one: 'kpk in 1 st', aliases: ['kpk'] },
  pkp: { one: 'pkp in 1 st', aliases: ['pkp'] },
  m1l: { one: 'M1L', aliases: ['m1', 'm1 left', 'make 1 left', 'make one left'] },
  m1r: { one: 'M1R', aliases: ['m1 right', 'make 1 right', 'make one right'] },
  m1p: { one: 'M1P', aliases: ['m1 purlwise'] },
  lli: { one: 'LLI', aliases: ['left lifted inc', 'left lifted increase'] },
  lri: { one: 'RLI', aliases: ['right lifted inc', 'right lifted increase'] },
  llip: { one: 'LLIp', aliases: ['llpi'] },
  lrip: { one: 'RLIp', aliases: ['rlpi'] },
  k2tog: { one: 'k2tog', aliases: ['k2 tog', 'knit 2 together'] },
  jssk: { one: 'ssk with 1 edge st' },
  jk2tog: { one: 'k2tog with 1 edge st' },
  jbo: { one: 'bo 1 with 1 edge st' },
  ssk: { one: 'ssk', aliases: ['skp', 'skpo', 'sl1 k1 psso', 'k2tog tbl'] },
  p2tog: { one: 'p2tog', aliases: ['p2 tog', 'purl 2 together'] },
  ssp: { one: 'ssp', aliases: ['p2tog tbl'] },
  k3tog: { one: 'k3tog', aliases: ['k3 tog'] },
  p3tog: { one: 'p3tog', aliases: ['p3 tog'] },
  sk2p: { one: 'sk2p', aliases: ['sk2po', 'sl1 k2tog psso'] },
  s2kp: { one: 's2kp', aliases: ['s2kpo', 'cdd', 'sl2 k1 p2sso'] },
  sl: { one: 'sl1', many: 'sl{n}',
    aliases: ['sl {n}', 'sl{n} pwise', 'sl {n} pwise', 'slip {n}', 'sl{n} kwise', 'slp {n}', 'slp{n}', 'sl{n}k', 'sl{n}p'] },
  'sl-wyib': { one: 'sl1 wyib', many: 'sl{n} wyib', aliases: ['sl {n} wyib', 'sl{n} pwise wyib', 'sl {n} pwise wyib'] },
  'sl-wyif': { one: 'sl1 wyif', many: 'sl{n} wyif', aliases: ['sl {n} wyif', 'sl{n} pwise wyif', 'sl {n} pwise wyif'] },
  co: { one: 'CO 1 st', many: 'CO {n} sts', aliases: ['cast on {n} sts', 'co {n}', 'cast on {n}'] },
  bo: { one: 'BO 1 st', many: 'BO {n} sts', until: ['BO', 'bind off'],
    aliases: ['bo {n}', 'bind off {n} sts', 'bind off {n} st', 'bind off {n}', 'cast off {n} sts', 'cast off {n} st', 'cast off {n}'] },
  yobo: { one: '1 bound-off yo', many: '{n} bound-off yos', aliases: ['yo-bo'] },
  pm: { one: 'pm', aliases: ['place marker', 'place a marker', 'place m'] },
  sm: { one: 'sm', aliases: ['slip marker', 'slm', 'sl m'] },
  rm: { one: 'rm', aliases: ['remove marker'] },
  waste: { one: 'waste k1', many: 'waste k{n}', until: ['waste k'],
    aliases: ['k{n} with waste yarn', 'knit {n} sts with waste yarn', 'knit {n} with waste yarn'] },
  hold: { one: 'hold 1 st', many: 'hold {n} sts', until: ['hold'],
    aliases: ['place {n} sts on hold', 'put {n} sts on hold', 'slip {n} sts to holder', 'place next {n} sts on hold'] },
  pu: { one: 'PU 1 st', many: 'PU {n} sts', aliases: ['pick up and k {n} sts', 'pick up and knit {n} sts', 'pu {n}'] },
};

const FR: Record<string, Phrase> = {
  k: { one: '1 m. end.', many: '{n} m. end.',
    until: ['m. end.', 'end.', 'à l\'end.', 'à l\'endroit', 'endroit', 'm. endroit', 'maille endroit', 'mailles endroit'],
    aliases: ['{n} m. endroit', '{n} mailles endroit', '{n} end.', '{n} m end'] },
  p: { one: '1 m. env.', many: '{n} m. env.',
    until: ['m. env.', 'env.', 'à l\'env.', 'à l\'envers', 'envers', 'm. envers', 'maille envers', 'mailles envers'],
    aliases: ['{n} m. envers', '{n} mailles envers', '{n} env.'] },
  ktbl: { one: '1 m. end. torse', many: '{n} m. end. torse', until: ['m. end. torse'],
    aliases: ['{n} m. end. torses', '{n} m. endroit torse', '{n} m. endroit torses'] },
  ptbl: { one: '1 m. env. torse', many: '{n} m. env. torse', until: ['m. env. torse'],
    aliases: ['{n} m. env. torses', '{n} m. envers torse', '{n} m. envers torses'] },
  k1b: { one: '1 m. end. double', many: '{n} m. end. doubles', until: ['m. end. double'],
    aliases: ['{n} m. endroit double', '{n} m. endroit doubles', '{n} m. double endroit', '{n} m. double end.'] },
  p1b: { one: '1 m. env. double', many: '{n} m. env. doubles', until: ['m. env. double'],
    aliases: ['{n} m. envers double', '{n} m. envers doubles', '{n} m. double envers', '{n} m. double env.'] },
  yo: { one: '1 jeté', many: '{n} jetés', aliases: ['1 j.', 'jeté', '{n} jeté'] },
  kfb: { one: '2 m. dans 1', aliases: ['2 m. dans la même m.', 'kfb'] },
  pfb: { one: '2 m. env. dans 1', aliases: ['2 m. env. dans la même m.', 'pfb'] },
  kpk: { one: '3 m. dans 1 m.', aliases: ['3 m. dans 1', '3 mailles dans 1 maille'] },
  pkp: { one: '3 m. dans 1 m. env.', aliases: ['3 m. dans 1 env.'] },
  m1l: { one: '1 augm. g.', aliases: ['augg', '1 augg', '1 aug. g.', '1 augm. intercalaire à gauche', '1 augm. intercalaire'] },
  m1r: { one: '1 augm. d.', aliases: ['augd', '1 augd', '1 aug. d.', '1 augm. intercalaire à droite'] },
  m1p: { one: '1 augm. env.', aliases: ['1 aug. env.', '1 augm. intercalaire envers'] },
  lli: { one: '1 augm. levée g.', aliases: ['1 augm. levée à gauche', '1 aug. levée g.'] },
  lri: { one: '1 augm. levée d.', aliases: ['1 augm. levée à droite', '1 aug. levée d.'] },
  llip: { one: '1 augm. levée g. env.', aliases: ['1 augm. levée à gauche à l\'envers'] },
  lrip: { one: '1 augm. levée d. env.', aliases: ['1 augm. levée à droite à l\'envers'] },
  k2tog: { one: '2 m. ens. à l\'end.', until: ['2 m. ens. à l\'end.'],
    aliases: ['2 m. ens. end.', '2 m. ensemble à l\'endroit', '2 m. ens.', '2 m. ens. a l\'end.', '2 m. ensemble endroit',
      '2 m. ensemble'] },
  jssk: { one: '1 surjet simple avec 1 m. du bord' },
  jk2tog: { one: '2 m. ens. avec 1 m. du bord' },
  jbo: { one: 'rab. 1 m. avec 1 m. du bord' },
  ssk: { one: '1 surjet simple', until: ['surjet simple'], aliases: ['1 ss', 'surjet simple', '1 surj. simple', 'sjs', '1 sjs', '2 m. ens. end. torse'] },
  p2tog: { one: '2 m. ens. à l\'env.', until: ['2 m. ens. à l\'env.'],
    aliases: ['2 m. ens. env.', '2 m. ensemble à l\'envers', '2 m. ensemble envers'] },
  ssp: { one: '2 m. ens. à l\'env. torse', aliases: ['2 m. ens. env. torse'] },
  k3tog: { one: '3 m. ens. à l\'end.', aliases: ['3 m. ens. end.', '3 m. ensemble à l\'endroit', '3 m. ensemble endroit'] },
  p3tog: { one: '3 m. ens. à l\'env.', aliases: ['3 m. ens. env.', '3 m. ensemble à l\'envers', '3 m. ensemble envers'] },
  sk2p: { one: '1 surjet double', aliases: ['surjet double', '1 sd'] },
  s2kp: { one: '1 surjet double central', aliases: ['surjet double central', '1 sdc'] },
  sl: { one: 'gl. 1 m.', many: 'gl. {n} m.', aliases: ['glisser {n} m.', 'glisser {n} mailles', '{n} m. glissée',
    '{n} m. glissées'] },
  'sl-wyib': { one: 'gl. 1 m. fil derr.', many: 'gl. {n} m. fil derr.',
    aliases: ['glisser {n} m. fil derrière', 'gl. {n} m. fil derrière'] },
  'sl-wyif': { one: 'gl. 1 m. fil dev.', many: 'gl. {n} m. fil dev.',
    aliases: ['glisser {n} m. fil devant', 'gl. {n} m. fil devant'] },
  co: { one: 'monter 1 m.', many: 'monter {n} m.', aliases: ['monter {n} mailles'] },
  bo: { one: 'rab. 1 m.', many: 'rab. {n} m.', until: ['rab.', 'rabattre'],
    aliases: ['rabattre {n} m.', 'rabattre {n} mailles', 'rabattre {n} maille', 'rab. {n} mailles'] },
  yobo: { one: '1 jeté rabattu', many: '{n} jetés rabattus', aliases: ['jeté rabattu', '1 jeté rab.'] },
  pm: { one: 'placer 1 marqueur', aliases: ['placer un marqueur', 'pm', 'placer 1 repère', 'placer un repère'] },
  sm: { one: 'glisser le marqueur', aliases: ['gm', 'glisser le repère'] },
  rm: { one: 'retirer le marqueur', aliases: ['enlever le marqueur', 'retirer le repère'] },
  waste: { one: '1 m. fil récup.', many: '{n} m. fil récup.', until: ['m. fil récup.'],
    aliases: ['{n} m. avec le fil de récupération', '{n} m. end. avec le fil de récupération', '{n} m. fil de récupération'] },
  hold: { one: '1 m. en attente', many: '{n} m. en attente', until: ['m. en attente', 'mettre en attente'],
    aliases: ['mettre {n} m. en attente', 'mettre {n} mailles en attente', '{n} mailles en attente'] },
  pu: { one: 'relever 1 m.', many: 'relever {n} m.', aliases: ['relever {n} mailles'] },
};

const LEXICON: Record<Lang, Record<string, Phrase>> = { en: EN, fr: FR };

/** Forme comparee : minuscules, sans accents, apostrophes droites, points et espaces superflus retires. */
export function key(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’`]/g, '\'')
    .replace(/\./g, ' ').replace(/\s+/g, ' ').trim();
}

const CABLE = /^(\d)\/(\d)(LC|RC|LPC|RPC)$/;

function untilNames(lang: Lang, ph: Phrase): string[] {
  if (ph.until) return ph.until;
  return [lang === 'fr' ? ph.one.replace(/^1 /, '') : ph.one];
}

// ----- Ecriture -----

export interface StitchText {
  one: string;
  /** Forme comptee pour n > 1, ou undefined (ecrire « [one] n fois »). */
  many?: (n: number) => string;
  until: string;
}

export function stitchText(id: string, lang: Lang): StitchText {
  const ph = LEXICON[lang][id];
  if (ph) {
    const many = ph.many;
    const t: StitchText = { one: ph.one, until: untilNames(lang, ph)[0] as string };
    if (many) t.many = (n) => many.replace('{n}', String(n));
    return t;
  }
  const c = CABLE.exec(id);
  if (c) {
    const name = lang === 'en' ? `${c[1]}/${c[2]} ${c[3]}` : (stitch(id)?.fr.abbr ?? id);
    return { one: name, until: name };
  }
  return { one: id, until: id };
}

// ----- Lecture -----

interface Matcher {
  st: string;
  re: RegExp;
}

function compile(template: string): RegExp {
  const k = key(template).replace(/[.*+?^$()[\]\\|]/g, '\\$&').replace('{n}', '(\\d+)');
  return new RegExp(`^${k}$`);
}

const MATCHERS = new Map<Lang, { counted: Matcher[]; until: Map<string, string> }>();

function matchers(lang: Lang): { counted: Matcher[]; until: Map<string, string> } {
  const known = MATCHERS.get(lang);
  if (known) return known;
  const counted: Matcher[] = [];
  const until = new Map<string, string>();
  for (const [st, ph] of Object.entries(LEXICON[lang])) {
    for (const t of [ph.one, ph.many, ...(ph.aliases ?? [])]) {
      if (t !== undefined) counted.push({ st, re: compile(t) });
    }
    for (const u of untilNames(lang, ph)) until.set(key(u), st);
  }
  const m = { counted, until };
  MATCHERS.set(lang, m);
  return m;
}

/** Torsade lue : notation du CYC, C4F/C4B, T3F/T3B, LT/RT ; en francais « tors. 2/2 g. [env.] ». */
function cable(k: string, lang: Lang): string | undefined {
  let m = /^(\d) ?\/ ?(\d) ?(lc|rc|lpc|rpc)$/.exec(k);
  if (m) return `${m[1]}/${m[2]}${(m[3] as string).toUpperCase()}`;
  if (lang === 'en') {
    m = /^c(\d+)(f|b)$/.exec(k);
    if (m && Number(m[1]) >= 2) {
      // nombre impair : une maille de plus devant (« C5B » : 3 devant 2)
      const over = Math.ceil(Number(m[1]) / 2);
      return `${over}/${Number(m[1]) - over}${m[2] === 'f' ? 'LC' : 'RC'}`;
    }
    m = /^t(\d)(f|b)$/.exec(k);
    if (m && Number(m[1]) >= 3) return `2/${Number(m[1]) - 2}${m[2] === 'f' ? 'LPC' : 'RPC'}`;
    if (k === 'lt') return '1/1LC';
    if (k === 'rt') return '1/1RC';
  } else {
    m = /^tors(?:ade)? (\d) ?\/ ?(\d) (g|d)(?:auche|roite)?( env(?:ers)?)?$/.exec(k);
    if (m) return `${m[1]}/${m[2]}${m[3] === 'g' ? 'L' : 'R'}${m[4] ? 'P' : ''}C`;
  }
  return undefined;
}

/** Point lu dans une expression (« k2 », « 2 m. end. », « C4F ») ; undefined si inconnu. */
export function readStitch(text: string, lang: Lang): { st: string; n: number } | undefined {
  const k = key(text);
  for (const m of matchers(lang).counted) {
    const r = m.re.exec(k);
    if (r) return { st: m.st, n: r[1] !== undefined ? Number(r[1]) : 1 };
  }
  const c = cable(k, lang);
  if (c && stitch(c)) return { st: c, n: 1 };
  return undefined;
}

/** Point designe dans « k to end », « m. end. jusqu'a la fin ». */
export function readUntilName(text: string, lang: Lang): string | undefined {
  const k = key(text).replace(/^tricoter /, '');
  const st = matchers(lang).until.get(k);
  if (st) return st;
  const c = cable(k, lang);
  return c && stitch(c) ? c : undefined;
}

const NUMBERS: Record<string, number> = {
  one: 1, once: 1, two: 2, twice: 2, three: 3, thrice: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8,
  nine: 9, ten: 10, une: 1, un: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, sept: 7, huit: 8, neuf: 9, dix: 10,
};

/** Nombre en chiffres ou en lettres (jusqu'a dix). */
export function readNumber(s: string): number | undefined {
  if (/^\d+$/.test(s)) return Number(s);
  return NUMBERS[s];
}

/**
 * Fin d'un « jusqu'a » compte depuis un repere : « to 1 st before gap », « jusqu'a 1 m. avant le trou » (trou du
 * dernier tournant), « to 2 sts after gap » (au-dela : until negatif), « to marker », « jusqu'au marqueur ».
 */
export function readBeforeTail(k: string, lang: Lang): { until: number; before: 'gap' | 'marker' } | undefined {
  const pats: [RegExp, 'gap' | 'marker', number][] = lang === 'en'
    ? [[/^(?:to|until) (?:(\w+) (?:sts?|stitch(?:es)?) before )?(?:the )?gap\b.*$/, 'gap', 1],
      [/^(?:to|until) (?:the )?last (?:st|stitch) before (?:the )?gap\b.*$/, 'gap', 1],
      [/^(?:to|until) (\w+) (?:sts?|stitch(?:es)?) after (?:the )?gap\b.*$/, 'gap', -1],
      [/^(?:to|until) (?:(\w+) (?:sts?|stitch(?:es)?) before )?(?:the )?(?:next )?(?:marker|m)$/, 'marker', 1]]
    : [[/^jusqu'(?:a|au) (?:(\w+) m(?:ailles?)? avant )?(?:le )?(?:trou|ecart)\b.*$/, 'gap', 1],
      [/^jusqu'a (\w+) m(?:ailles?)? apres (?:le )?(?:trou|ecart)\b.*$/, 'gap', -1],
      [/^jusqu'(?:a|au) (?:(\w+) m(?:ailles?)? avant )?(?:le )?(?:prochain )?(?:marqueur|repere)$/, 'marker', 1]];
  for (const [re, before, sign] of pats) {
    const m = re.exec(k);
    if (!m) continue;
    const n = m[1] === undefined ? (/\blast\b/.test(k) ? 1 : 0) : readNumber(m[1]);
    if (n !== undefined) return { until: sign * n, before };
  }
  return undefined;
}

/** Fin d'un « jusqu'a » : « to end », « to last 2 sts », « jusqu'aux 2 dernieres m. » → mailles restantes. */
export function readUntilTail(k: string, lang: Lang): number | undefined {
  const m = lang === 'en'
    ? /^(?:to end(?: of (?:row|rnd|round))?|across|around|back to (?:the )?beginning(?: of .*)?|to last (\w+) (?:sts?|stitch(?:es)?)|to last st(?:itch)?|until (\w+) (?:sts?|stitch(?:es)?) remains?)$/
      .exec(k)
    : /^jusqu'(?:a la fin(?: du (?:rang|tour))?|aux (\w+) dernieres m(?:ailles)?|a la derniere m(?:aille)?|a (\w+) m(?:ailles?)? de la fin(?: du (?:rang|tour))?)$/
      .exec(k);
  if (!m) return undefined;
  const n = m[1] ?? m[2];
  if (n === undefined) return /last st|derniere m/.test(k) ? 1 : 0;
  return readNumber(n);
}
