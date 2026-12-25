// Tailles d'un patron publie : noms trouves dans le texte ou deduits de ses nombres, valeur de la taille retenue.

import { readNumber } from './lexicon.ts';
import { sentences } from './prose_line.ts';
import { sizeLabels } from './read.ts';

const NUM = String.raw`\d+(?:[.,]\d+)?`;
const FRACTIONS: Record<string, string> = { '¼': '.25', '½': '.5', '¾': '.75' };

/** « 8½ » → « 8.5 » : les listes de tailles les melent aux nombres entiers. */
export function decimals(s: string): string {
  // « 1-1/2” »
  const whole = s.replace(/(?<![\d./])(\d+)[\s-](1\/2|1\/4|3\/4)(?=\s*(?:["”″]|in(?:ch(?:es)?)?\b))/g, (_, n: string, f: string) => `${n}${{ '1/2': '.5', '1/4': '.25', '3/4': '.75' }[f] as string}`);
  return whole.replace(/(?:(\d+)\s?)?([¼½¾])/g, (_, n: string | undefined, f: string) => `${n ?? '0'}${FRACTIONS[f] as string}`);
}

/** Valeur d'une liste ; « X » : le passage n'est pas pour cette taille. */
const VALUE = String.raw`(?:${NUM}|X(?![\p{L}]))`;
/** « 44, 46, 46 (48, 52, 56) [58, 66, 68] » : au moins deux valeurs avant les groupes. */
const SPREAD = new RegExp(String.raw`(?<!\d\s?[.,]?\s?|\p{L}\d*)${VALUE}(?:\s*,\s*${VALUE})+\s*,?(?:\s*[([]\s*${VALUE}(?:\s*,\s*${VALUE})+\s*[)\]])+`, 'gu');
const valuesOf = (s: string): string[] => s.match(new RegExp(VALUE, 'gu')) ?? [];

/** Valeur de la taille `i` dans les listes de `n` valeurs separees par des virgules, groupees ou non. */
export function pickSpread(s: string, n: number, i: number): string {
  return s.replace(SPREAD, (all) => {
    const v = valuesOf(all);
    return v.length === n ? v[i] as string : all;
  });
}

/** Tour de poitrine de chaque taille (« Finished bust circumference 30, 34, 38 (42, 46, 50)” ») : il les nomme. */
export function bustSizes(lines: readonly string[], n: number): string[] | undefined {
  for (const s of lines) {
    if (!/^(?:finished\s+)?(?:bust|chest)\b/i.test(s)) continue;
    for (const [all] of s.matchAll(SPREAD)) if (valuesOf(all).length === n) return valuesOf(all).map((v) => `${v}${/[”"″]|inch/.test(s) ? '”' : ''}`);
  }
  return undefined;
}

/** « inc 1 (inc 1, dec 1, inc 0) » : augmenter ou diminuer selon la taille. */
export function pickWays(s: string, n: number, i: number): string {
  return s.replace(/\b(?:inc|dec|aug|dim)\.?,?\s*\d+\s*\((?:\s*(?:inc|dec|aug|dim)\.?,?\s*\d+\s*,?)+\)/gi, (all) => {
    const each = [...all.matchAll(/([a-z]+)\.?,?\s*(\d+)/gi)];
    return each.length === n ? `${(each[i] as RegExpExecArray)[1] as string} ${(each[i] as RegExpExecArray)[2] as string}` : all;
  });
}

/** « every 8th (6th, 4th) row » : rang selon la taille. */
export function pickOrdinals(s: string, n: number, i: number): string {
  return s.replace(/\b\d+(?:st|nd|rd|th)\s*\((?:\s*\d+(?:st|nd|rd|th)\s*,?)+\)/gi, (all) => {
    const each = all.match(/\d+(?:st|nd|rd|th)/gi) as string[];
    return each.length === n ? each[i] as string : all;
  });
}

/**
 * Rang de la valeur la plus probable quand deux voisines, `i - 1` et `i`, se disputent une taille : la plus repetee dans la
 * liste, car on oublie plutot un nombre parmi des nombres egaux ; a egalite, `i`, son rang depuis la premiere taille.
 */
function likelier(v: readonly string[], i: number): number {
  const times = (x: string | undefined): number => v.filter((y) => y === x).length;
  return times(v[i - 1]) > times(v[i]) ? i - 1 : i;
}

/**
 * « 4 (4, 4, 4, 6) » pour six tailles : une valeur oubliee. La taille `i` a la valeur `i` si l'oubli est apres elle, la valeur
 * `i - 1` s'il est avant ; la premiere taille, avant la parenthese, est sure. Si les deux different, `either` choisit d'apres le
 * texte, sinon `likelier`. `said` recoit chaque liste completee et, si rien dans le texte n'a tranche, l'autre valeur possible.
 */
export function pickShort(s: string, n: number, i: number, said: (list: string, value: string, other?: string) => void,
  either: (list: string, a: string, b: string) => string | undefined = () => undefined): string {
  if (n < 5) return s;
  const list = new RegExp(String.raw`(?<![\d.,])${NUM}\s*\(\s*${NUM}(?:\s*,\s*${NUM}){${n - 3}}\s*\)`, 'g');
  return s.replace(list, (all) => {
    const v = all.match(new RegExp(NUM, 'g')) as string[];
    const [before, after] = [i === 0 ? v[0] : v[i - 1], v[i] ?? v[i - 1]] as [string, string];
    const known = before === after ? before : either(all, before, after);
    const value = known ?? v[likelier(v, i)] as string;
    said(all, value, known === undefined ? (value === before ? after : before) : undefined);
    return value;
  });
}

/**
 * « 0 (0, 0, 0, 1, 1, 0) » pour six tailles : une valeur de trop. Elle ne compte pas si les deux qui peuvent aller a la taille
 * `i`, la sienne et la suivante, sont egales ; sinon `either` choisit, d'apres le texte qui precede. `said` recoit chaque liste raccourcie.
 */
export function pickLong(s: string, n: number, i: number, said: (list: string, value: string) => void,
  either: (before: string, a: string, b: string) => string | undefined = () => undefined): string {
  if (n < 5) return s;
  const list = new RegExp(String.raw`(?<![\d.,])${NUM}\s*\(\s*${NUM}(?:\s*,\s*${NUM}){${n - 1}}\s*\)`, 'g');
  return s.replace(list, (all: string, at: number) => {
    const v = all.match(new RegExp(NUM, 'g')) as string[];
    const [own, next] = [v[i], v[i + 1]] as [string, string];
    const value = own === next ? own : either(s.slice(0, at), own, next);
    if (value === undefined) return all;
    said(all, value);
    return value;
  });
}

/** Nom d'une taille en lettres, seul ou double : « XS/S », « 2XL », « 4/5XL », « XXL+ », « Medium ». */
const NAME = String.raw`(?:(?:extra[ -])?(?:small|medium|large)|(?:\d\/)?\d?X{0,4}[SML](?:\/\d?X{0,4}[SML])?\+?)`;
const NAMES = String.raw`(?:${NAME}|X(?=\s*,))(?:\s*[,;–-]\s*${NAME})*`;
/** « XS/S (M-L-XL) », « (XS;S) [M;L] {XL} » : une liste de noms, dont une partie entre parentheses. */
const LIST = new RegExp(String.raw`(?<![\p{L}\d])(?:${NAME}\s*[([{]\s*${NAMES}\s*[)\]}]|[([{]\s*${NAMES}\s*[)\]}])(?:\s*[([{]\s*${NAMES}\s*[)\]}])*`, 'iu');
const EACH = new RegExp(String.raw`${NAME}|(?<![\p{L}\d])X(?![\p{L}\d])`, 'giu');
/** « S (M) L » : une taille sur deux entre parentheses. */
const ALTERNATE = new RegExp(String.raw`^\s*${NAME}(?:\s*\(\s*${NAME}\s*\)\s*${NAME})+(?:\s*\(\s*${NAME}\s*\))?\s*\.?\s*$`, 'i');

/** Tailles nommees quelque part avant les instructions ; undefined si aucune liste de noms n'est trouvee. */
export function statedSizes(lines: readonly string[]): { line: number; labels: string[] } | undefined {
  const some = new Map<string, number>(); // nommees seulement par les passages reserves a quelques-unes
  for (const [line, s] of lines.entries()) {
    const reserved = [...s.matchAll(/\b(?:sizes?|tailles?)\s+([^:.]+?)\s+(?:only|seulement|uniquement)\b/gi)];
    if (reserved.length > 0) {
      for (const x of reserved.flatMap((m) => (m[1] as string).split(/[\s,;()&]+/))) if (new RegExp(`^${NAME}$`, 'i').test(x)) some.set(x.toUpperCase(), line);
      continue;
    }
    if (ALTERNATE.test(s)) return { line, labels: sizeLabels(s.trim().replace(/\.$/, '')) };
    const names = LIST.exec(s)?.[0].match(EACH);
    if (names && names.length >= 2) return { line, labels: withSmall([...names]) };
  }
  // elles n'y sont toutes que si leur nombre est celui des listes de nombres
  const labels = [...some.keys()].sort((a, b) => rank(a) - rank(b));
  return labels.length >= 2 && labels.length === countedSizes(lines.join('\n')) ? { line: some.get(labels[0] as string) as number, labels } : undefined;
}

/** « XS (X, M, L) » : une lettre oubliee entre XS et M, la taille S. */
function withSmall(names: string[]): string[] {
  const i = names.findIndex((x) => /^x$/i.test(x));
  if (i > 0 && /^xs$/i.test(names[i - 1] as string) && /^m$/i.test(names[i + 1] ?? '')) names[i] = 'S';
  return names;
}

/** Ordre des tailles en lettres : « XS » avant « S », « 2XL » apres « XL ». */
function rank(name: string): number {
  const m = /^(\d?)(X*)([SML])/i.exec(name);
  const x = m?.[1] ? Number(m[1]) : m?.[2]?.length ?? 0;
  return m?.[3] === 'S' ? -x : m?.[3] === 'M' ? 1 : 2 + x;
}

/** Nombre de tailles d'apres les nombres du patron (« 12 (14) 16 m », « 40 (44, 48) ») : au moins trois fois le meme. */
export function countedSizes(text: string): number | undefined {
  const seen = new Map<number, number>();
  const add = (n: number): void => { seen.set(n, (seen.get(n) ?? 0) + 1); };
  for (const [all] of text.matchAll(SPREAD)) add(valuesOf(all).length);
  text = text.replace(SPREAD, ' ');
  const alternate = new RegExp(String.raw`(?<![\d.,(])${NUM}(?:\s*\(\s*${NUM}\s*\)\s*${NUM})+(?:\s*\(\s*${NUM}\s*\))?`, 'g');
  for (const m of text.matchAll(alternate)) add((m[0].match(new RegExp(NUM, 'g')) as string[]).length);
  // « 40 (44, 48) », et « 38 (40, 42)(44, 46) » en plusieurs groupes
  const listed = new RegExp(String.raw`(?<![\d.,])${NUM}((?:\s*[([]\s*${NUM}(?:\s*[,;–-]\s*${NUM})+\s*[)\]])+)`, 'g');
  for (const m of text.matchAll(listed)) add(1 + (m[1] as string).split(/[)\]]\s*(?=[([])|[,;–-]\s*(?=\d)/).length);
  const [best] = [...seen].sort((a, b) => b[1] - a[1]);
  return best && best[1] >= 3 ? best[0] : undefined;
}

/**
 * Valeurs reparties dans plusieurs groupes de suite, « (67;69;69;65) [65;67;67;70] {71;68} » : ensemble, une par taille
 * (`n`), le nombre qui les precede compris ou non. Rend le texte avec la valeur de la taille `i`.
 */
export function pickInGroups(s: string, n: number, i: number): string {
  const group = String.raw`[([{]\s*${NUM}(?:\s*[;,–-]\s*${NUM})*\s*[)\]}]`;
  return s.replace(new RegExp(String.raw`(?<![\d.,])(?:(${NUM})\s*)?(${group}(?:\s*${group})*)`, 'g'), (all, first: string | undefined, groups: string) => {
    if (!/[;{]|[)\]]\s*[([]/.test(groups)) return all; // un seul groupe ordinaire : `resolve`
    const values = groups.match(new RegExp(NUM, 'g')) as string[];
    if (values.length === n) return `${first === undefined ? '' : `${first} `}${values[i] as string}`;
    if (first !== undefined && values.length === n - 1) return [first, ...values][i] as string;
    return all;
  });
}

/** Tailles d'une liste « S, M and L » : leur place dans `labels` ; undefined si l'une n'y est pas. */
export function sizesNamed(list: string, labels: readonly string[]): number[] | undefined {
  const wanted = list.replace(/\s*[()]\s*/g, ', ').split(/\s*,\s*(?:(?:and|et|&)\s+)?|\s+(?:and|et|&)\s+/).map((x) => x.trim().toLowerCase()).filter((x) => x !== '');
  let sizes = wanted.map((w) => labels.findIndex((l) => l.toLowerCase() === w));
  // « SIZES 1, 3 & 5 ONLY: » : leur rang dans la liste
  if (sizes.every((x) => x < 0) && wanted.every((w) => /^\d+$/.test(w) && Number(w) >= 1 && Number(w) <= labels.length)) sizes = wanted.map((w) => Number(w) - 1);
  return sizes.length > 0 && !sizes.includes(-1) ? sizes : undefined;
}

/**
 * Tailles d'un passage reserve (« Sizes L, XL and 2XL only: », « Pour les tailles L et XL seulement : ») parmi
 * `labels` ; undefined si la phrase n'en reserve pas.
 */
export function onlySizes(s: string, labels: readonly string[]): { sizes: number[]; rest: string } | undefined {
  const m = /^(?:for\s+|pour\s+)?(?:the\s+|les?\s+|la\s+)?(?:sizes?|tailles?)\s+([^:.]+?)\s+(?:only|seulement|uniquement)\s*:?\s*(.*)$/i.exec(s);
  if (!m) return undefined;
  const sizes = sizesNamed(m[1] as string, labels);
  if (sizes) return { sizes, rest: m[2] as string };
  return /^sizes?\b|^tailles?\b/i.test(s) && /:\s*$/.test(s) && labels.length > 1 ? { sizes: [], rest: '' } : undefined;
}

/** Titre reserve a quelques tailles : « … (smallest 3 sizes only) », « … (3 plus petites tailles seulement) ». */
export function titleSizes(s: string, n: number): number[] | undefined {
  const m = /\((?:the\s+)?(smallest|first|largest|last)\s+(\w+)\s+sizes?\s+only\)/i.exec(s);
  const f = /\((?:les\s+)?(\w+)\s+(premi[èe]res|plus\s+petites|derni[èe]res|plus\s+grandes)\s+tailles\s+(?:seulement|uniquement)\)/i.exec(s);
  const count = readNumber((m?.[2] ?? f?.[1] ?? '').toLowerCase());
  if (count === undefined || count < 1 || count > n) return undefined;
  const small = /^(?:small|first|prem|plus\s+pet)/i.test((m?.[1] ?? f?.[2]) as string);
  return Array.from({ length: count }, (_, i) => (small ? i : n - count + i));
}

/** « All sizes: … », « Pour toutes les tailles : … » : fin d'un passage reserve ; rend la suite. */
export function allSizes(s: string): string | undefined {
  return /^(?:for\s+|pour\s+)?(?:all\s+sizes|toutes\s+(?:les\s+)?tailles)\s*:\s*(.*)$/i.exec(s)?.[1];
}

/**
 * Phrase reservee a des tailles au milieu d'un paragraphe : « …in the back. For sizes XS and S only, continue until there are
 * 52 (54) sts… ». Gardee pour ces tailles, avec leurs valeurs (une par taille citee) ; retiree pour les autres (`i`).
 */
export function onlySentences(s: string, labels: readonly string[], i: number): string {
  if (!/\b(?:only|seulement|uniquement)\s*,/i.test(s)) return s;
  return sentences(s).flatMap((x) => {
    const some = onlySizes(x, labels);
    if (!some || some.sizes.length === 0 || !some.rest.startsWith(',')) return [x];
    const at = some.sizes.indexOf(i);
    if (at < 0) return [];
    const rest = some.rest.replace(/^,\s*/, '');
    const list = new RegExp(String.raw`(?<![\d.,])(${NUM})\s*\(\s*(${NUM}(?:\s*,\s*${NUM}){${Math.max(0, some.sizes.length - 2)}})\s*\)`, 'g');
    const mine = some.sizes.length < 2 ? rest : rest.replace(list, (_, first: string, more: string) => [first, ...more.split(/\s*,\s*/)][at] as string);
    return [mine.charAt(0).toUpperCase() + mine.slice(1)];
  }).join(' ');
}
