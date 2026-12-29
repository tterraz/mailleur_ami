// Pieces en tricot double, ou de nouveau a une seule epaisseur.

import { frontOf, isItemRepeat, isRepeat } from '../model/index.ts';
import type { Item, Pattern, Piece, RowBlock } from '../model/index.ts';

/** Facon de monter les mailles : chaque boucle a deux brins, un par face. */
const TOGETHER = 'les deux fils ensemble, une paire par maille';
const NOTE = 'Tricot double : une maille du patron vaut une paire, une maille par face. Échantillon à mesurer sur une seule face. '
  + 'Lisières à plat : tricoter la première et la dernière paire avec les deux fils ensemble. À la fin, rabattre chaque paire comme une seule maille.';

const change = (p: Pattern, piece: number, to: (x: Piece) => Piece): Pattern => ({ ...p, pieces: p.pieces.map((x, i) => (i === piece ? to(x) : x)) });

/** La piece se tricote en double, `other` derriere son fil principal, qu'elle doit nommer. */
export function makeDouble(p: Pattern, piece: number, other: string): Pattern {
  const q = change(p, piece, ({ intarsia: _, ...x }) => ({ ...x, double: other, ...(x.castOn && x.castOn.method === undefined ? { castOn: { ...x.castOn, method: TOGETHER } } : {}) }));
  return q.notes?.includes(NOTE) ? q : { ...q, notes: [...(q.notes ? [q.notes] : []), NOTE].join('\n') };
}

/** Mailles de l'avant seules : une paire d'un seul fil redevient une maille de ce fil. */
const frontItem = (it: Item): Item => (isItemRepeat(it) ? { ...it, rep: it.rep.map(frontItem) } : it.yarn === undefined ? it : { ...it, yarn: frontOf(it.yarn) });
const frontRows = (b: RowBlock): RowBlock => (isRepeat(b) ? { ...b, repeat: b.repeat.map(frontRows) } : { ...b, row: b.row.map(frontItem) });

export function makeSingle(p: Pattern, piece: number): Pattern {
  const q = change(p, piece, ({ double, ...y }) => {
    const x = double === undefined ? y : { ...y, rows: y.rows.map(frontRows) };
    if (x.castOn?.method !== TOGETHER) return x;
    const { method: __, ...castOn } = x.castOn;
    return { ...x, castOn };
  });
  if (!q.notes?.includes(NOTE) || q.pieces.some((x) => x.double !== undefined)) return q;
  const { notes, ...bare } = q;
  const left = notes.split('\n').filter((l) => l !== NOTE).join('\n');
  return left === '' ? bare : { ...bare, notes: left };
}
