// Patrons des marques francaises (Bergere de France…) : une valeur par taille entre tirets (« 77-85-93-99 m. »), une ligne
// par taille (« 4 ans : 1 fs 3 m. »), titres en petites capitales mal extraits du PDF, abreviations. Le texte est ramene a une
// seule taille, ligne par ligne, avant la lecture (`prose.ts`) : les numeros de ligne ne changent pas.

const NUM = String.raw`\d+(?:,\d+)?`;
const LETTER = String.raw`\p{L}`;
/** « 90 rgs », « (90-102 rgs) » entre parentheses : la marque de ces patrons. */
const HOUSE = /\(\s*\d+(?:\s?-\s?\d+)*\s*r(?:an)?gs\b/g;

export interface HouseText {
  text: string;
  /** Lignes etrangeres a l'instruction qu'elles coupaient, laissees de cote. */
  dropped: { line: number; phrase: string }[];
  /** Fils : lettre donnee par l'outil, nom du patron. */
  yarns: Map<string, string>;
}

/** Vrai si le patron donne ses hauteurs « 25-28 cm (78-88 rgs) ». */
export function isHouse(text: string): boolean {
  return (text.match(HOUSE) ?? []).length >= 3;
}

/** Tailles : « 4 ans 6 ans 8 ans », « Tailles 2-4-6-8 ans » ; leur nombre vient des listes a tirets. */
export function houseSizes(lines: readonly string[]): { line: number; labels: string[] } | undefined {
  const seen = new Map<number, number>();
  const list = new RegExp(String.raw`(?<![\d.,-])${NUM}(?:\s?-\s?${NUM})+(?=\s*(?:m\.|cm\b|rgs\b))`, 'g');
  for (const m of lines.join('\n').matchAll(list)) {
    const n = m[0].split('-').length;
    seen.set(n, (seen.get(n) ?? 0) + 1);
  }
  const [best] = [...seen].sort((a, b) => b[1] - a[1]);
  if (!best || best[1] < 3) return undefined;
  const [n] = best;
  const at = (re: RegExp): number => Math.max(0, lines.findIndex((s) => re.test(s)));
  const ages = [...new Set(lines.join('\n').match(/(?<![\d-])\d+(?=\s*ans\b)/g) ?? [])].sort((a, b) => Number(a) - Number(b));
  if (ages.length === n) return { line: at(/\d+\s*ans\b/), labels: ages.map((x) => `${x} ans`) };
  const said = /\btailles?\s*:?\s*((?:[\dA-Z/]+\s*[-–]\s*)+[\dA-Z/]+)(\s*ans\b)?/i;
  for (const [line, s] of lines.entries()) {
    const m = said.exec(s);
    const labels = m?.[1]?.split(/\s*[-–]\s*/);
    if (labels?.length === n) return { line, labels: labels.map((x) => `${x}${m?.[2] ? ' ans' : ''}`) };
  }
  return { line: 0, labels: Array.from({ length: n }, (_, i) => String(i + 1)) };
}

// ----- Lettres et abreviations -----

/** « DevAnt gAucHe » : capitale au milieu d'un mot. */
const ODD = /\p{Ll}\p{Lu}|\p{Lu}{2}\p{Ll}/u;
const lowered = (s: string): string => s.replace(/[\p{L}'’-]+/gu, (w) => (ODD.test(w) ? w.toLowerCase() : w));
const upperFirst = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

const PART = /^(?:points?\s+employ[ée]s?|fournitures|[ée]chantillons?|r[ée]alisation|finitions)$/i;

/** Titres en petites capitales, « bordures des devants et / d'encolure dos : » sur deux lignes compris. */
function titles(lines: string[]): void {
  const title = /^(?!###)[\p{L} '’()°\d-]{3,60}$/u;
  for (const [i, s] of lines.entries()) {
    const head = s.replace(/\s*:$/, '');
    if (PART.test(head)) {
      lines[i] = `### ${head}`;
      continue;
    }
    const odd = ODD.test(head) || (/^\p{Ll}/u.test(head) && /:$/.test(s));
    const capitals = head === head.toUpperCase() && /\p{L}{3}/u.test(head);
    const numbered = /:$/.test(s) && /^\p{L}[\p{L} ]*\s(?:n\s?°\s*)?\d$/u.test(head); // « Bordure n° 1 : »
    if (!title.test(head) || !(odd || capitals || numbered)) {
      lines[i] = lowered(s);
      continue;
    }
    if (!/:$/.test(s)) {
      const next = lines.findIndex((x, k) => k > i && x.trim() !== '');
      const rest = lines[next];
      if (!/\s(?:et|de|des|du)$/i.test(head) || rest === undefined || !/:$/.test(rest) || rest.length > 40) {
        if (odd) lines[i] = lowered(s);
        continue;
      }
      lines[i] = '';
      lines[next] = `${head} ${rest}`.toLowerCase();
      continue;
    }
    // « Dos-devants epaule : » : legende du schema collee au titre
    const text = head.toLowerCase().replace(/\s*\(\d+\)$/, '').replace(/^dos-devants?\s+(?=\p{L})/u, '');
    lines[i] = `### ${upperFirst(text)}`;
  }
}

/** Mot abrege, et sa suite ; le point reste s'il finit aussi la phrase. */
const SHORT: [string, string][] = [
  ['endr', 'endroit'], ['env', 'envers'], ['tric', 'tricoter'], ['trav', 'travail'], ['rab', 'rabattre'], ['cont', 'continuer'], ['aux', 'auxiliaire'],
  ['ch', 'chaque'], ['haut', 'hauteur'], ['tot', 'totale'], ['rest', 'restantes'], ['repr', 'reprendre'], ['glis', 'glisser'], ['suiv', 'suivantes'],
];

/** Point garde si l'abreviation finit la phrase : rien ne suit, ou une majuscule. */
const stop = (rest: string): string => (/^\s*$|^\s+\p{Lu}/u.test(rest) ? '.' : '');

function unabridged(s: string): string {
  let t = s;
  for (const [short, long] of SHORT) {
    const forms = [short, upperFirst(short), short.toUpperCase()].join('|');
    t = t.replace(new RegExp(String.raw`(?<!${LETTER})(?:${forms})\.`, 'gu'), (all, at: number, text: string) => {
      const word = /^\p{Lu}/u.test(all) ? upperFirst(long) : long;
      return `${word}${stop(text.slice(at + all.length))}`;
    });
  }
  return t
    .replace(new RegExp(String.raw`(?<!${LETTER})en\s+(rabatt|tricot|continu)(?:re|er)(?!${LETTER})`, 'gu'), 'en $1ant')
    .replace(/\ben\s+r[ée]part\.\s*/g, 'en répartissant ')
    .replace(/(\d+)\s+(aug|dim)m?\./g, (all: string, n: string, way: string, at: number, text: string) => `${n} ${
      way === 'aug' ? 'augmentation' : 'diminution'}s${stop(text.slice(at + all.length))}`)
    .replace(/(?<=\b\d+(?:ère|re|ème|e)\s)(aug|dim)m?\./g, (x) => (/^a/.test(x) ? 'augmentation' : 'diminution'))
    .replace(/(?<!\p{L})(en\s+)?(a|A)ugm?\.(?=\s+(?:de\s|à\s|\d))/gu, (_, on: string | undefined, a: string) => `${on ?? ''}${a}ugment${on === undefined ? 'er' : 'ant'}`)
    .replace(/(?<!\p{L})(en\s+)?(d|D)im\.(?=\s+(?:de\s|à\s|\d))/gu, (_, on: string | undefined, d: string) => `${on ?? ''}${d}iminu${on === undefined ? 'er' : 'ant'}`)
    .replace(/(?<!\p{L})(t|T)s\s+les\b/gu, '$1ous les')
    .replace(/(?<!\p{L})(r|R)[ée]p\.(?=\s+de\s)/gu, '$1épéter')
    .replace(/(\d+)\s*x\s*(\d+\s*m\.)/g, '$1 fs $2');
}

// ----- Colonnes melees -----

/** Instruction de tricot : une ligne qui en contient une n'est jamais laissee de cote. */
const VERB = /(?<!\p{L})(?:monter|tricoter|rabattre|rabattant|diminuer|augmenter|continuer|reprendre|répéter|laisser|\d+\s*(?:fs|m\.))(?!\p{L})/iu;

/** Phrase coupee en fin de colonne, reprise plus loin par une minuscule : les lignes du milieu (tailles, schema) sont retirees. */
function rejoin(lines: string[], drop: (i: number) => void): void {
  for (let i = 0; i < lines.length; i++) {
    const s = lines[i] as string;
    if (s.length < 40 || /^###/.test(s) || !/(?:\p{Ll}|\d\s+m\.)$/u.test(s)) continue;
    const between: number[] = [];
    for (let k = i + 1; k < lines.length && between.length <= 12; k++) {
      const x = lines[k] as string;
      if (x === '') continue;
      // « … réf. 417.231 à 12,80 € l'unité attente les 21 premières m. » : la suite, collee a la fin d'un prix
      const priced = /^(.*€(?:\s+(?:l['’]\s?unité|la\s+pi[èe]ce))?)\s+(\p{Ll}.{25,})$/u.exec(x);
      if (priced) {
        lines[k] = priced[1] as string;
        lines[i] = `${s} ${priced[2] as string}`;
        [...between, k].forEach(drop);
        break;
      }
      if (/^\p{Ll}/u.test(x) && x.length > 25) {
        if (between.length === 0) break;
        lines[i] = `${s} ${x}`;
        lines[k] = '';
        between.forEach(drop);
        break;
      }
      if (VERB.test(x)) break;
      between.push(k);
    }
  }
}

// ----- Tailles -----

const ITEM = String.raw`\d+\s*fs\s*\d+\s*m\.?(?:\s*tous\s+les\s+\d+\s+rgs)?`;
const GROUP = String.raw`\*[^*]*\*\s*,\s*(?:diminuer|rabattre|augmenter|répéter)\s+\d+\s+fois\s+de\s+\*\s+à\s+\*`;
/** « 1 fs 3 m., 2 fs 2 m. tous les 4 rgs, * … *, diminuer 3 fois de * à * et les 17 m. restantes ». */
export const STEPS = String.raw`(?:${ITEM}|${GROUP})(?:\s*,?\s*(?:puis\s+)?(?:${ITEM}|${GROUP}))*(?:\s+et\s+les\s+\d+\s*m\.\s*restantes)?`;

interface Entry {
  sizes: number[];
  text: string;
  /** Lignes suivantes de la meme taille. */
  more: number[];
}

/** Lignes « 4 ans : … » d'un meme passage, reduites a la taille `at` : a la suite de la phrase qui les annonce. */
function perSize(lines: string[], labels: readonly string[], at: number, drop: (i: number) => void): void {
  const one = labels.map((l) => l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, String.raw`\s*`)).sort((a, b) => b.length - a.length).join('|');
  const label = new RegExp(String.raw`(?<![\p{L}\d-])((?:${one})(?:\s*(?:,|et)\s*(?:${one}))*)\s*:\s*`, 'giu');
  const plain = (x: string): string => x.replace(/\s+/g, '').toLowerCase();
  const sizesOf = (x: string): number[] => x.split(/\s*(?:,|(?<!\p{L})et(?!\p{L}))\s*/u).map((w) => labels.findIndex((l) => plain(l) === plain(w)));
  for (let i = 0; i < lines.length; i++) {
    const first = [...(lines[i] as string).matchAll(label)][0];
    if (!first) continue;
    const entries: Entry[] = [];
    const seen = new Set<number>();
    const between: number[] = [];
    const used: number[] = [];
    let good = true;
    let end = i;
    for (let k = i; good && seen.size < labels.length && k < lines.length && k < i + 60; k++) {
      const s = lines[k] as string;
      const found = [...s.matchAll(label)];
      end = k;
      if (s === '') continue;
      if (found.length === 0) {
        if (VERB.test(s) && !/^###/.test(s)) entries[entries.length - 1]?.more.push(k);
        else between.push(k);
        continue;
      }
      if (k > i && found[0]?.index !== 0) good = false;
      used.push(k);
      for (const [j, m] of found.entries()) {
        const sizes = sizesOf(m[1] as string);
        if (sizes.includes(-1) || sizes.some((x) => seen.has(x))) good = false;
        sizes.forEach((x) => seen.add(x));
        entries.push({ sizes, text: s.slice(m.index + m[0].length, found[j + 1]?.index).trim(), more: [] });
      }
    }
    if (!good || seen.size < labels.length) continue;
    const last = entries[entries.length - 1] as Entry;
    // la suite commune, apres la derniere taille
    const steps = new RegExp(String.raw`^${STEPS}`, 'i').exec(last.text);
    const cut = steps ? steps[0].length : last.text.search(/\s*,?\s*(?<!\p{L})et\s+en(?!\p{L})/u);
    const common = cut < 0 ? '' : last.text.slice(cut);
    if (cut >= 0) last.text = last.text.slice(0, cut);
    // autant de lignes pour la derniere taille que pour les autres
    const many = entries[0]?.more.length ?? 0;
    for (let k = end + 1; last.more.length < many && k < lines.length; k++) if (lines[k] !== '') last.more.push(k);
    const mine = entries.find((e) => e.sizes.includes(at)) as Entry;
    const before = (lines[i] as string).slice(0, first.index).trim();
    let head = i;
    if (before === '') for (let k = i - 1; k >= 0; k--) {
      if (lines[k] === '') continue;
      if (/:$/.test(lines[k] as string) && !/^###/.test(lines[k] as string)) head = k;
      break;
    }
    const intro = head === i ? before : lines[head] as string;
    for (const k of used) lines[k] = '';
    for (const e of entries) if (e !== mine) e.more.forEach((k) => { lines[k] = ''; });
    between.forEach(drop);
    const text = mine.text.replace(/[\s,]+$/, '').replace(/\.$/, (x) => (common.startsWith('.') ? '' : x));
    lines[head] = `${intro} ${text}${common === '' && !/\.$/.test(text) ? '.' : common}`.trim();
  }
}

/** Valeur de la taille `at` dans « 77-85-93-99 » ; « … uniquement pour taille 10 ans ». */
function picked(s: string, labels: readonly string[], at: number): string {
  const list = new RegExp(String.raw`(?<![\d.,/-])${NUM}(?:\s?-\s?${NUM}){${labels.length - 1}}(?![\d/]|,\d|\s?-\s?\d)`, 'g');
  const only = new RegExp(String.raw`\s*((?:en\s+)?(?:augment|diminu)\p{L}*\s+\d+\s*m\.[^,.(:]*?)\s+uniquement\s+pour\s+(?:la\s+|les\s+)?tailles?\s+([^(.:]+?)(?=\s*[(.:,]|$)`, 'giu');
  return s.replace(only, (_, what: string, sizes: string) => {
    const wanted = sizes.split(/\s*(?:,|\bet\b)\s*/).map((x) => x.trim().toLowerCase());
    return wanted.includes((labels[at] as string).toLowerCase()) ? ` ${what}` : '';
  }).replace(list, (m) => (m.split(/\s?-\s?/)[at] as string));
}

// ----- Fils -----

/** Noms des couleurs : « Nature 245.641 Fenouil 290.081 », « Hosta = 2 pel. ». */
function colours(lines: readonly string[]): string[] {
  const out = new Set<string>();
  for (const s of lines) {
    for (const m of s.matchAll(/(\p{Lu}\p{Ll}+(?:\s+\p{Ll}+)?)\s+(?:\d{3}\.\d{3}\b|=\s*[\d-]+\s*pel)/gu)) out.add(m[1] as string);
  }
  return [...out].sort((a, b) => b.length - a.length);
}

/** « Monter 77 m. Fenouil », « Continuer jersey endroit Nature aig. n° 3,5 » : le fil par sa lettre, comme le lit `prose_yarns.ts`. */
function yarned(lines: string[], names: readonly string[]): Map<string, string> {
  const yarns = new Map<string, string>();
  if (names.length < 2) return yarns;
  const re = new RegExp(String.raw`^(.*?)\s+(?:en\s+)?(${names.join('|')})(?!\p{L}|\s+\d{3}\.)\.?(.*)$`, 'isu');
  const keyOf = (name: string): string => {
    const known = [...yarns].find(([, n]) => n.toLowerCase() === name.toLowerCase());
    if (known) return known[0];
    const k = String.fromCharCode(65 + yarns.size);
    yarns.set(k, names.find((n) => n.toLowerCase() === name.toLowerCase()) ?? name);
    return k;
  };
  // « Monter 83 m. / Ecarlate. Tricoter… » : la couleur en debut de ligne
  const alone = new RegExp(String.raw`^(?:${names.join('|')})\.`, 'u');
  let last = 0;
  for (const [i, s] of lines.entries()) {
    if (s === '') continue;
    if (alone.test(s) && /^Monter\s+\d+\s*m\.(?:\s*aig\.?\s*n\s?°\s*[\d,]+\.?)?$/.test(lines[last] as string)) {
      lines[last] = `${lines[last] as string} ${s}`;
      lines[i] = '';
    } else last = i;
  }
  // « 2 rgs Noir chiné, 1 rg Gris clair » : des rayures
  const stripe = new RegExp(String.raw`(\d+\s+rgs?)\s+(${names.join('|')})(?!\p{L})`, 'gu');
  for (const [i, s] of lines.entries()) {
    if ((s.match(stripe) ?? []).length >= 2) lines[i] = s.replace(stripe, (_, n: string, name: string) => `${n} couleur ${keyOf(name)}`);
  }
  for (const [i, s] of lines.entries()) {
    if (/^###/.test(s) || !VERB.test(s)) continue;
    lines[i] = s.split(/(?<=\.)\s+(?=(?:Monter|Tricoter|Continuer)\s)/).map((x) => {
      const m = re.exec(x);
      if (!m || (x.match(new RegExp(String.raw`(?<!\p{L})(?:${names.join('|')})(?!\p{L})`, 'giu')) ?? []).length > 1) return x;
      const [, before, name, after] = m as unknown as [string, string, string, string];
      if (/^monter\s+\d+\s*m\.?$/i.test(before)) return `${before} avec la couleur ${keyOf(name)}${after === '' ? '.' : after}`;
      if (!/^(?:continuer|tricoter)\s/i.test(before)) return x;
      return `Avec la couleur ${keyOf(name)}, ${before.charAt(0).toLowerCase()}${before.slice(1)}${after === '' ? '.' : after}`;
    }).join(' ');
  }
  return yarns;
}

/** Texte du patron pour une seule taille. */
export function houseText(text: string, labels: readonly string[], at: number): HouseText {
  const lines = text.split(/\r?\n/).map((s) => s.trim().replace(/\s{2,}/g, ' '));
  const dropped: HouseText['dropped'] = [];
  const drop = (i: number): void => {
    dropped.push({ line: i + 1, phrase: lines[i] as string });
    lines[i] = '';
  };
  const names = colours(lines); // avant que leur ligne soit laissee de cote
  titles(lines);
  lines.forEach((s, i) => { if (!/^#/.test(s)) lines[i] = unabridged(s); });
  rejoin(lines, drop);
  // « 3 m. croisées à droite sur 2 m. endroit (= …) » : 3 mailles passent sur 2
  lines.forEach((s, i) => {
    lines[i] = s.replace(/(\d+)\s*m\.\s*croisées\s+à\s+(droite|gauche)\s+sur\s+(\d+)\s*m\.\s*endroit(?:\s*\(=[^)]*\))?/g, (_, n: string, to: string, under: string) => `tors. ${n}/${under} ${to === 'droite' ? 'd' : 'g'}.`);
  });
  if (labels.length > 1) {
    perSize(lines, labels, at, drop);
    lines.forEach((s, i) => { lines[i] = picked(s, labels, at); });
  }
  // « Avec les aig. n° 3,5, monter… », avant les couleurs : elles suivent le verbe
  lines.forEach((s, i) => {
    if (!/^#/.test(s)) lines[i] = s.replace(/(^|(?<=\.\s))(?:avec|prendre)\s+les\s+aig\.\s*n\s?°\s*\d+(?:,\d+)?\s*(?:,|et)\s*(\p{L})/giu, (_, at: string, c: string) => `${at}${c.toUpperCase()}`);
  });
  const yarns = yarned(lines, names);
  // « aig. n° 3,5 », « en CHATELLE » (une seule qualite) : rien a tricoter
  const kind = /\bqualité\s+(\p{Lu}{3,})/u.exec(text)?.[1] ?? /\bQualité\s+(\p{Lu}{3,})/u.exec(text)?.[1];
  lines.forEach((s, i) => {
    if (/^#/.test(s)) return;
    lines[i] = (kind === undefined ? s : s.replace(new RegExp(String.raw`\s+en\s+${kind}(?!\p{L})`, 'gu'), ''))
      .replace(/,?\s+aig\.?\s*n\s?°\s*\d+(?:,\d+)?(?:\s*(?:,|et)\s+\d+(?:,\d+)?)*(?!\d)/gi, '')
      .replace(/(\s+en\s+commençant)\s*:?\s*(comme\s+l['’]explication)(?:\s+pour\s+toutes\s+les\s+tailles)?/gi, '$1 $2')
      .replace(/\.\.(?!\.)/g, '.');
  });
  return { text: lines.join('\n'), dropped, yarns };
}
