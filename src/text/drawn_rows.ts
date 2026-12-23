// Diagramme dessine a cote de son texte : les memes rangs ecrits deux fois, compares.

import { isItemRepeat } from '../model/pattern.ts';
import type { Item } from '../model/pattern.ts';
import { withoutMarkers } from './halves.ts';
import { fit, used } from './panel.ts';

/** Rang lu ; « comme les mailles se presentent » et rang non compris ne se comparent pas. */
export type RowItems = Item[] | 'appear' | undefined;

/** Points d'un rang sans « jusqu'a », un par un : deux ecritures du meme rang donnent la meme suite. */
export function stitches(items: readonly Item[]): string {
  return withoutMarkers(items).map((i) => `${isItemRepeat(i) ? stitches(i.rep) : `${i.st} `}`.repeat((isItemRepeat(i) ? i.times : i.n) ?? 1)).join('');
}

/** Mailles prises par un rang dessine, son motif tricote `times` fois. */
function width(items: readonly Item[], times: number): number | undefined {
  return used(items.map((i): Item => (isItemRepeat(i) && i.until !== undefined ? { rep: i.rep, times } : i)));
}

/** Compare un rang ecrit au rang dessine, motif tricote `times` fois ; undefined si l'un des deux n'est pas connu. */
export function sameRow(written: RowItems, drawn: RowItems, times = 1): boolean | undefined {
  if (!Array.isArray(written) || !Array.isArray(drawn)) return undefined;
  const n = width(drawn, times);
  if (n === undefined) return undefined;
  const [a, b] = [fit(withoutMarkers(written), n), fit(drawn, n)];
  return a !== undefined && b !== undefined && stitches(a) === stitches(b);
}

/** Part des rangs identiques, parmi ceux qui se comparent ; 0 s'il y en a moins de deux. */
export function likeness(written: readonly RowItems[], drawn: readonly RowItems[]): number {
  const seen = drawn.map((d, i) => sameRow(written[i], d)).filter((x) => x !== undefined);
  return seen.length < 2 ? 0 : seen.filter(Boolean).length / seen.length;
}

/** Numeros des rangs qui different : `once`, tels quels ; `again`, seulement quand le motif se repete. */
export function differences(written: readonly RowItems[], drawn: readonly RowItems[]): { once: number[]; again: number[] } {
  const [once, again]: [number[], number[]] = [[], []];
  drawn.forEach((d, i) => {
    if (sameRow(written[i], d) === false) once.push(i + 1);
    else if (Array.isArray(d) && d.some((x) => isItemRepeat(x) && x.until !== undefined) && sameRow(written[i], d, 2) === false) again.push(i + 1);
  });
  return { once, again };
}
