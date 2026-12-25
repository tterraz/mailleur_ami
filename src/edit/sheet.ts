// Fiche d'un patron : titre, notes, pieces et mailles montees. Le reste des pieces ne change pas ; une piece ajoutee est un
// rectangle, a modifier ensuite.

import { newPattern } from '../base/rectangle.ts';
import type { Join, Pattern, Piece, Source, SourceEdge } from '../model/index.ts';
import { settle } from './apply.ts';
import type { Settled } from './apply.ts';
import type { Fabric } from '../model/index.ts';
import { EditRefused } from './refused.ts';

export interface PieceSheet {
  /** Rang de la piece dans le patron. */
  from: number;
  name: string;
  /** Mailles montees ; absent : la piece part d'une autre. */
  stitches?: number;
}

export interface NewPiece {
  name: string;
  stitches: number;
  rows: number;
  construction: Piece['construction'];
}

export interface Sheet {
  title: string;
  notes: string;
  pieces: (PieceSheet | NewPiece)[];
}

export function sheetOf(p: Pattern): Sheet {
  return { title: p.title, notes: p.notes ?? '',
    pieces: p.pieces.map(({ name, castOn, start }, from) => ({ from, name, ...(castOn && !start ? { stitches: castOn.n } : {}) })) };
}

const isNew = (x: PieceSheet | NewPiece): x is NewPiece => !('from' in x);
const refersTo = (s: Source, name: string): boolean => 'of' in s && s.of === name;

function checkNames(names: readonly string[]): void {
  if (names.length === 0) throw new EditRefused('Il faut au moins une pièce.');
  for (const [i, n] of names.entries()) {
    if (n === '' && names.length > 1) throw new EditRefused('Chaque pièce doit avoir un nom.');
    if (/[«»"\n#]/.test(n)) throw new EditRefused(`Nom « ${n.replace(/[«»]/g, '')} » : ni guillemets, ni #.`); // le patron ecrit les emploie autour des noms
    if (names.indexOf(n) !== i) throw new EditRefused(`Deux pièces s'appellent « ${n} ».`);
  }
}

function checkStitches(n: number, name: string): void {
  if (!Number.isInteger(n) || n < 0 || n > 2000) throw new EditRefused(`« ${name} » : nombre de mailles à monter à revoir.`);
}

/** Patron que decrit la fiche ; refuse de retirer une piece dont une autre part. */
export function applySheet(p: Pattern, fabrics: readonly Fabric[], sheet: Sheet): Settled {
  const kept = sheet.pieces.filter((x): x is PieceSheet => !isNew(x));
  checkNames(sheet.pieces.map((x) => x.name));
  const names = new Map(kept.map((x) => [p.pieces[x.from]?.name, x.name]));
  const gone = p.pieces.map((x) => x.name).filter((n) => !names.has(n));
  const renamed = <T extends Source>(s: T): T => ('of' in s ? { ...s, of: names.get(s.of) ?? s.of } : s);
  const pieces = sheet.pieces.map((x): Piece => {
    checkStitches(x.stitches ?? 0, x.name);
    if (isNew(x)) {
      const made = newPattern('', x.stitches, x.rows, x.construction).pieces[0] as Piece;
      const yarn = p.pieces[0]?.yarn;
      return { ...made, name: x.name, ...(yarn === undefined ? {} : { yarn }) };
    }
    const old = p.pieces[x.from] as Piece;
    const lost = gone.find((n) => [...old.start ?? [], ...old.beside ?? []].some((s) => refersTo(s, n)));
    if (lost !== undefined) throw new EditRefused(`« ${old.name} » part des mailles de « ${lost} » : la retirer d'abord.`);
    return { ...old, name: x.name, ...(old.castOn && x.stitches !== undefined ? { castOn: { ...old.castOn, n: x.stitches } } : {}),
      ...(old.start ? { start: old.start.map(renamed) } : {}), ...(old.beside ? { beside: old.beside.map(renamed) } : {}) };
  });
  const { joins: _, notes: __, ...rest } = p;
  const joins = (p.joins ?? []).filter((j) => !gone.some((n) => refersTo(j.a, n) || refersTo(j.b, n)))
    .map((j): Join => ({ ...j, a: renamed<SourceEdge>(j.a), b: renamed<SourceEdge>(j.b) }));
  const title = sheet.title.trim();
  if (title === '') throw new EditRefused('Le patron doit avoir un titre.'); // un patron ecrit sans titre serait relu comme un patron publie
  return settle(p, fabrics, { ...rest, title, ...(sheet.notes.trim() === '' ? {} : { notes: sheet.notes.trim() }), pieces, ...(joins.length > 0 ? { joins } : {}) });
}
