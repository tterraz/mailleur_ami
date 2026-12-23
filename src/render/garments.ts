// Ouvrages d'un patron : un bonnet et des moufles, deux facons de tricoter la meme chaussette... Les pieces reprises l'une sur l'autre ou
// assemblees n'en font qu'un ; une piece que rien ne relie reste seule.

import type { Fabric, Pattern } from '../model/index.ts';
import { standFor, standsFor } from './dress.ts';
import type { Stand } from './dress.ts';

export interface Garment {
  /** Rang de ses pieces dans le patron. */
  pieces: readonly number[];
  /** Patron et tricots de ces seules pieces. */
  pattern: Pattern;
  fabrics: readonly Fabric[];
  /** Corps devine ; `stands` : tous ceux qu'il peut enfiler. */
  stand: Stand | undefined;
  stands: readonly Stand[];
}

/** Numero d'ouvrage de chaque piece. */
function linked(p: Pattern, fabrics: readonly Fabric[]): number[] {
  const of = fabrics.map((_, i) => i);
  const link = (a: number, b: number): void => {
    if (a < 0 || b < 0 || of[a] === of[b]) return;
    const [keep, drop] = [of[a]!, of[b]!];
    of.forEach((x, i) => { if (x === drop) of[i] = keep; });
  };
  fabrics.forEach((f, i) => {
    for (const l of [...f.start, ...f.beside]) link(f.loops[l]?.origin?.piece ?? -1, i);
  });
  const named = (name: string): number => fabrics.findIndex((f) => f.piece === name);
  for (const { a, b } of p.joins ?? []) link(named(a.of), named(b.of));
  return of;
}

export function garments(p: Pattern, fabrics: readonly Fabric[]): Garment[] {
  const of = linked(p, fabrics);
  const groups = [...new Set(of)].map((g) => fabrics.flatMap((_, i) => (of[i] === g ? [i] : [])));
  if (groups.length < 2) return [{ pieces: fabrics.map((_, i) => i), pattern: p, fabrics, stand: standFor(p, fabrics), stands: standsFor(p, fabrics) }];
  const size = (g: readonly number[]): number => g.reduce((n, i) => n + fabrics[i]!.nodes.length, 0);
  const main = groups.reduce((a, b) => (size(b) > size(a) ? b : a));
  return groups.map((pieces) => {
    const names = new Set(pieces.map((i) => fabrics[i]!.piece));
    // Le titre parle du plus grand ouvrage ; les autres se reconnaissent a leurs pieces
    const pattern: Pattern = { ...p, title: pieces === main ? p.title : '', pieces: pieces.map((i) => p.pieces[i]!),
      joins: (p.joins ?? []).filter((j) => names.has(j.a.of) && names.has(j.b.of)) };
    const own = pieces.map((i): Fabric => {
      const f = fabrics[i]!;
      return { ...f, loops: f.loops.map((l) => (l.origin ? { ...l, origin: { ...l.origin, piece: pieces.indexOf(l.origin.piece) } } : l)) };
    });
    return { pieces, pattern, fabrics: own, stand: standFor(pattern, own, false), stands: standsFor(pattern, own) };
  });
}
