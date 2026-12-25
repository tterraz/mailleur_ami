// Symboles d'un diagramme en image que l'outil ne connait pas. Le texte tire du PDF les nomme (« [? S1] ») et donne leur dessin ;
// l'utilisateur dit une fois ce qu'ils veulent dire. Leur sens est garde avec les traductions, sous le dessin du symbole, et
// s'applique a la lecture : le texte du PDF reste le meme, donc l'ouvrage aussi.

import { stitch } from '../model/index.ts';
import type { Item } from '../model/index.ts';
import type { Lang } from './lexicon.ts';
import type { Phrase } from './phrases.ts';
import { itemsText } from './write.ts';

/** Points d'un dessin, par case, dans chaque sens. */
export const GRAIN = 12;

/** Symbole non reconnu sur un rang ; `ws` : tricote sur l'envers, a inverser. */
export interface Unknown {
  sign: string;
  cells: number;
  times: number;
  ws: boolean;
}

export interface ChartSymbol {
  name: string;
  /** Fond (« w » blanc, « g » gris), puis dessin en hexadecimal, ligne par ligne. */
  sign: string;
  cells: number;
  /** Nombre de fois dans les diagrammes. */
  uses: number;
}

type Spot = readonly [number, number];

const LIST = /^### (?:Chart symbols:|Symboles des diagrammes :) (.*)$/m;
const TOKEN = /\[\? (S\d+)( WS)?(?: x(\d+))?\]/g;
const SIGN = /^\[\? ([wg][0-9a-f]+)\]$/;
/** Ecart admis entre deux dessins du meme symbole, en points : en moyenne (le trait est plus epais sur une petite case), et au plus. */
const [MEAN, FAR] = [0.95, 2];

export const cellsOf = (sign: string): number => ((sign.length - 1) * 4) / (GRAIN * GRAIN);

export function writeSign(shaded: boolean, cells: number, inked: ReadonlySet<number>): string {
  let hex = '';
  for (let i = 0; i < GRAIN * GRAIN * cells; i += 4) hex += [0, 1, 2, 3].reduce((v, k) => 2 * v + (inked.has(i + k) ? 1 : 0), 0).toString(16);
  return (shaded ? 'g' : 'w') + hex;
}

/** Points noircis d'un dessin : colonne, ligne. */
export function spotsOf(sign: string): Spot[] {
  const width = GRAIN * cellsOf(sign);
  return [...sign.slice(1)].flatMap((d, i) => [0, 1, 2, 3].flatMap((k): Spot[] => ((parseInt(d, 16) >> (3 - k)) & 1 ? [[(4 * i + k) % width, Math.floor((4 * i + k) / width)]] : [])));
}

/** Vrai pour deux dessins du meme symbole, a un tremble pres. */
export function sameSign(a: string, b: string): boolean {
  if (a === b) return true;
  if (a[0] !== b[0] || a.length !== b.length) return false;
  const [p, q] = [spotsOf(a), spotsOf(b)];
  if (p.length === 0 || q.length === 0) return p.length === q.length;
  return [[p, q], [q, p]].every(([from, to]) => {
    const far = (from as Spot[]).map(([x, y]) => Math.min(...(to as Spot[]).map(([u, v]) => Math.hypot(x - u, y - v))));
    return Math.max(...far) <= FAR && far.reduce((s, d) => s + d, 0) / far.length <= MEAN;
  });
}

/** Donne un nom a chaque symbole different ; `name` rend celui d'un dessin. */
export class SymbolNames {
  private readonly signs: string[] = [];

  name(sign: string): string {
    let i = this.signs.findIndex((s) => sameSign(s, sign));
    if (i < 0) i = this.signs.push(sign) - 1;
    return `S${i + 1}`;
  }

  token({ sign, times, ws }: Unknown): string {
    return `[? ${this.name(sign)}${ws ? ' WS' : ''}${times > 1 ? ` x${times}` : ''}]`;
  }

  /** Ligne qui les definit ; undefined s'il n'y en a pas. */
  line(lang: Lang): string | undefined {
    return this.signs.length === 0 ? undefined
      : `${lang === 'en' ? '### Chart symbols:' : '### Symboles des diagrammes :'} ${this.signs.map((s, i) => `S${i + 1} ${s}`).join(', ')}`;
  }
}

/** Symboles non reconnus des diagrammes d'un texte tire d'un PDF. */
export function chartSymbols(source: string): ChartSymbol[] {
  const uses = new Map<string, number>();
  for (const [, name, , times] of source.matchAll(TOKEN)) uses.set(name as string, (uses.get(name as string) ?? 0) + Number(times ?? 1));
  return (LIST.exec(source)?.[1] ?? '').split(', ').flatMap((x) => {
    const m = /^(S\d+) ([wg][0-9a-f]+)$/.exec(x);
    return m && Number.isInteger(cellsOf(m[2] as string)) ? [{ name: m[1] as string, sign: m[2] as string, cells: cellsOf(m[2] as string), uses: uses.get(m[1] as string) ?? 0 }] : [];
  });
}

/** Sens donne a un dessin : la phrase retenue ; son texte est le point vu de l'endroit (`stitch`), ou vide : pas de maille. */
export function symbolMeaning(phrases: readonly Phrase[], sign: string): Phrase | undefined {
  return [...phrases].reverse().find((p) => {
    const known = SIGN.exec(p.source)?.[1];
    return known !== undefined && (p.text === '' || stitch(p.text) !== undefined) && sameSign(known, sign);
  });
}

/** A retenir pour ce dessin ; `known` : ce qui l'etait deja, a remplacer. */
export function symbolPhrase(lang: Lang, sign: string, st: string, known?: Phrase): Phrase {
  return known ? { ...known, text: st } : { lang, source: `[? ${sign}]`, text: st };
}

/** Texte ou chaque symbole est remplace par son sens, ou par « [? 2] » (deux cases) s'il n'en a pas ; memes lignes. */
export function withSymbols(source: string, phrases: readonly Phrase[], lang: Lang): string {
  if (!LIST.test(source)) return source;
  const known = new Map(chartSymbols(source).map((s) => [s.name, { ...s, st: symbolMeaning(phrases, s.sign)?.text }]));
  const meaning = (name: string, ws: boolean, times: number): string => {
    const s = known.get(name);
    if (s?.st === '') return '\0';
    const st = s?.st !== undefined && ws ? stitch(s.st)?.wsEquivalent : s?.st;
    const item: Item | undefined = st === undefined ? undefined : { st, ...(times > 1 ? { n: times } : {}) };
    return item ? itemsText([item], lang) : `[? ${(s?.cells ?? 1) * times}]`;
  };
  return source.replace(LIST, '').replace(TOKEN, (_, name: string, ws?: string, times?: string) => meaning(name, ws !== undefined, Number(times ?? 1)))
    .replace(/\0, |, \0|\0/g, '');
}
