// Pieces en tricot double, ou de nouveau a une seule epaisseur.

import type { Pattern, Piece } from '../model/index.ts';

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

export function makeSingle(p: Pattern, piece: number): Pattern {
  const q = change(p, piece, ({ double: _, ...x }) => {
    if (x.castOn?.method !== TOGETHER) return x;
    const { method: __, ...castOn } = x.castOn;
    return { ...x, castOn };
  });
  if (!q.notes?.includes(NOTE) || q.pieces.some((x) => x.double !== undefined)) return q;
  const { notes, ...bare } = q;
  const left = notes.split('\n').filter((l) => l !== NOTE).join('\n');
  return left === '' ? bare : { ...bare, notes: left };
}
