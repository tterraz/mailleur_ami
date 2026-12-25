// Suivi d'un ouvrage : les etapes d'une piece (depart, puis un rang par etape), l'avancement de chaque piece et les
// reperes poses par l'utilisateur. Sans dependance a l'affichage.

import { isRepeat, pathKey, stitch, workOrder } from '../model/index.ts';
import type { Fabric, Path, Pattern, RowBlock, RowRecord, Side } from '../model/index.ts';
import { findRepeats, itemsText, rowSegments, startLines } from '../text/index.ts';
import type { Lang, Segment } from '../text/index.ts';
import type { PatternDocument } from './document.ts';
import { knitting } from './knitting.ts';
import type { Knitting } from './knitting.ts';

/** Passage d'une repetition de rangs : « 2e fois sur 6, rang 3 sur 4 ». */
export interface Turn {
  time: number;
  times: number;
  row: number;
  rows: number;
}

export interface Step {
  /** 0 : depart de la piece ; puis numero du rang. */
  row: number;
  side?: Side;
  /** Instructions, une ligne pour un rang, une par phrase pour le depart. */
  lines: Segment[][];
  /** Mailles sur l'aiguille a la fin de l'etape. */
  count: number;
  /** Repetitions de rangs en cours, de la plus large a la plus courte. */
  turns: Turn[];
  note?: string;
  /** Points du rang dans l'ordre du travail. */
  nodes: readonly number[];
}

/** Bloc du patron au bout d'un chemin ; undefined s'il n'y mene pas. */
function at(p: Pattern, path: Path): unknown {
  return path.reduce<unknown>((v, k) => (v as Record<string | number, unknown> | undefined)?.[k], p);
}

/** Rangs tricotes par des blocs, repetitions depliees. */
function span(blocks: readonly RowBlock[]): number {
  return blocks.reduce((s, b) => s + (isRepeat(b) ? b.times * span(b.repeat) : 1), 0);
}

function turnsOf(p: Pattern, path: Path, iter: readonly number[], seen: Map<string, number>): Turn[] {
  const out: Turn[] = [];
  path.forEach((k, i) => {
    if (k !== 'repeat') return;
    const block = at(p, path.slice(0, i)) as RowBlock | undefined;
    if (!block || !isRepeat(block)) return;
    const time = iter[out.length] ?? 0;
    const key = `${pathKey(path.slice(0, i))} ${iter.slice(0, out.length + 1).join(' ')}`;
    const row = (seen.get(key) ?? 0) + 1;
    seen.set(key, row);
    out.push({ time: time + 1, times: block.times, row, rows: span(block.repeat) });
  });
  return out;
}

/** Tour tricote au retour (`RowRecord.back`) : ses points a rebours, tels qu'ils se font sur l'envers. */
function backText(f: Fabric, r: RowRecord, lang: Lang, main?: string): string {
  const items = workOrder(r).map((id) => {
    const n = f.nodes[id]!;
    const yarn = f.loops[n.outputs[0] ?? n.inputs[0] ?? -1]?.yarn;
    return { st: stitch(n.st)?.wsEquivalent ?? n.st, ...(yarn === undefined || yarn === main ? {} : { yarn }) };
  });
  return itemsText(findRepeats(items, true), lang);
}

/** Etapes d'une piece : son depart, puis chaque rang tricote. */
export function steps(p: Pattern, f: Fabric, piece: number, lang: Lang): Step[] {
  const seen = new Map<string, number>();
  return [{ row: 0, lines: startLines(p, piece, lang), count: f.start.length, turns: [], nodes: [] },
    ...f.rows.map((r): Step => {
      const row = at(p, r.source.path) as { note?: string } | undefined;
      return { row: r.number, ...(r.back ? { side: 'WS' } : f.construction === 'round' ? {} : { side: r.side }),
        lines: [r.back ? [{ text: backText(f, r, lang, p.pieces[piece]?.yarn) }] : rowSegments(p, r.source.path, lang)],
        count: r.count, turns: turnsOf(p, r.source.path, r.source.iter, seen), nodes: workOrder(r), ...(row?.note === undefined ? {} : { note: row.note }) };
    })];
}

// ----- Avancement -----

export interface Mark {
  piece: number;
  row: number;
  text: string;
}

export interface PieceProgress {
  /** Etapes faites (depart compris) : l'etape en cours est `steps[done]`. */
  done: number;
  /** Points faits dans le rang en cours. */
  within: number;
  /** Rangs de la piece quand l'avancement a ete note : s'il change, le patron n'est plus lu pareil. */
  rows: number;
  /** Exemplaires finis avant celui en cours ; absent : aucun. */
  before?: number;
  /** Exemplaires a faire, si l'utilisateur corrige le nombre devine. */
  times?: number;
}

/** Avancement d'un ouvrage : un patron dans une taille et une grosseur de fil. */
export interface Progress {
  name: string;
  /** Date de la derniere modification, en millisecondes. */
  when: number;
  pieces: Record<number, PieceProgress>;
  marks: Mark[];
}

export type Works = Readonly<Record<string, Progress>>;

export function workKey(doc: PatternDocument): string {
  const ways = doc.ways.some((w) => w > 0) ? `-${doc.ways.map((w) => w ?? 0).join('')}` : '';
  return `${doc.id}-${doc.size}-${doc.variant}${ways}`;
}

const fresh = (doc: PatternDocument, piece: number): PieceProgress => ({ done: 0, within: 0, rows: doc.fabrics[piece]?.rows.length ?? 0 });

/** Avancement d'une piece, ramene a ses rangs actuels. */
export function progressOf(works: Works, doc: PatternDocument, piece: number): PieceProgress {
  const p = works[workKey(doc)]?.pieces[piece];
  if (!p) return fresh(doc, piece);
  const top = (doc.fabrics[piece]?.rows.length ?? 0) + 1;
  return p.done > top ? { ...p, done: top, within: 0 } : p;
}

const known = new WeakMap<readonly Fabric[], Knitting>();
export function knittingOf(doc: PatternDocument): Knitting {
  let k = known.get(doc.fabrics);
  if (!k) known.set(doc.fabrics, (k = doc.pattern ? knitting(doc.pattern, doc.fabrics) : { times: [], pair: false, sleeves: false, ways: false }));
  return k;
}

/** Exemplaires d'une piece : a faire (0 : autre facon de faire le meme ouvrage), et finis. */
export function copiesOf(works: Works, doc: PatternDocument, piece: number): { times: number; made: number } {
  const p = progressOf(works, doc, piece);
  return { times: p.times ?? knittingOf(doc).times[piece] ?? 1, made: (p.before ?? 0) + (p.done > (doc.fabrics[piece]?.rows.length ?? 0) ? 1 : 0) };
}

/** L'ouvrage est commence dans cette taille : un rang, un point ou un repere. */
export function started(works: Works, doc: PatternDocument): boolean {
  const w = works[workKey(doc)];
  return w !== undefined && (w.marks.length > 0 || Object.values(w.pieces).some((p) => p.done > 0 || p.within > 0 || (p.before ?? 0) > 0));
}

export function marksOf(works: Works, doc: PatternDocument, piece: number): Mark[] {
  return (works[workKey(doc)]?.marks ?? []).filter((m) => m.piece === piece).sort((a, b) => a.row - b.row);
}

function change(works: Works, doc: PatternDocument, when: number, f: (p: Progress) => Partial<Progress>): Works {
  const key = workKey(doc);
  const old = works[key] ?? { name: doc.pattern?.title || doc.name, when, pieces: {}, marks: [] };
  return { ...works, [key]: { ...old, ...f(old), when } };
}

/** Avancement d'un seul ouvrage, dans toutes ses tailles. */
export function worksOf(works: Works, id: string): Works {
  return Object.fromEntries(Object.entries(works).filter(([key]) => key.startsWith(`${id}-`)));
}

/** Les autres ouvrages. */
export function worksWithout(works: Works, id: string): Works {
  return Object.fromEntries(Object.entries(works).filter(([key]) => !key.startsWith(`${id}-`)));
}

function changePiece(works: Works, doc: PatternDocument, piece: number, when: number, p: Partial<PieceProgress>): Works {
  return change(works, doc, when, (old) => ({ pieces: { ...old.pieces, [piece]: { ...(old.pieces[piece] ?? fresh(doc, piece)), ...p } } }));
}

/** Place le suivi d'une piece apres `done` etapes, et `within` points du rang suivant ; avant le depart, l'exemplaire precedent est rendu, fini. */
export function moveTo(works: Works, doc: PatternDocument, piece: number, done: number, within: number, when: number): Works {
  const rows = doc.fabrics[piece]?.rows.length ?? 0;
  const { before = 0 } = progressOf(works, doc, piece);
  if (done < 0 && before > 0) return changePiece(works, doc, piece, when, { done: rows + 1, within: 0, rows, before: before - 1 });
  return changePiece(works, doc, piece, when, { done: Math.min(rows + 1, Math.max(0, done)), within: Math.max(0, within), rows });
}

/** Commence l'exemplaire suivant d'une piece finie. */
export function nextCopy(works: Works, doc: PatternDocument, piece: number, when: number): Works {
  return changePiece(works, doc, piece, when, { ...fresh(doc, piece), before: copiesOf(works, doc, piece).made });
}

/** Nombre d'exemplaires a faire, donne par l'utilisateur. */
export function setTimes(works: Works, doc: PatternDocument, piece: number, times: number, when: number): Works {
  return changePiece(works, doc, piece, when, { times });
}

export function addMark(works: Works, doc: PatternDocument, mark: Mark, when: number): Works {
  return change(works, doc, when, (old) => ({ marks: [...old.marks, mark] }));
}

export function removeMark(works: Works, doc: PatternDocument, mark: Mark, when: number): Works {
  return change(works, doc, when, (old) => ({ marks: old.marks.filter((m) => m.piece !== mark.piece || m.row !== mark.row || m.text !== mark.text) }));
}

/** Instructions de chaque rang, pour comparer deux etats d'une piece. */
function texts(doc: PatternDocument, piece: number): string[] {
  const f = doc.fabrics[piece];
  return f && doc.pattern ? steps(doc.pattern, f, piece, 'fr').slice(1).map((s) => s.lines.map((l) => l.map((x) => x.text).join('')).join('\n')) : [];
}

/** Rang de chaque piece dans le patron modifie : celle de meme nom, sinon, renommee, celle de meme rang. */
function matching(before: PatternDocument, after: PatternDocument): (number | undefined)[] {
  const [a, b] = [before, after].map((d) => d.fabrics.map((f) => f.piece)) as [string[], string[]];
  return a.map((name, i) => {
    const same = b.indexOf(name);
    if (same >= 0) return same;
    return a.length === b.length && !a.includes(b[i] as string) ? i : undefined;
  });
}

/**
 * Suivi apres une modification du patron, qui place chaque piece en `moved` : des rangs ajoutes ou retires plus bas decalent l'avancement et les reperes.
 * Rangs communs au debut et a la fin des deux etats ; entre les deux, l'avancement reste ou il est.
 */
export function carry(works: Works, before: PatternDocument, after: PatternDocument, when: number, moved = matching(before, after)): Works {
  const work = works[workKey(before)];
  if (!work || workKey(before) !== workKey(after)) return works;
  let out = works;
  if (moved.some((to, i) => to !== i)) {
    out = change(out, after, when, (old) => ({ pieces: Object.fromEntries(Object.entries(old.pieces).flatMap(([k, p]) => (moved[Number(k)] === undefined ? [] : [[moved[Number(k)], p]]))),
      marks: old.marks.flatMap((m) => { const piece = moved[m.piece]; return piece === undefined ? [] : [{ ...m, piece }]; }) }));
  }
  for (const [k, p] of Object.entries(work.pieces)) {
    const piece = moved[Number(k)];
    if (piece === undefined || before.fabrics[Number(k)]?.rows === after.fabrics[piece]?.rows) continue;
    const [a, b] = [texts(before, Number(k)), texts(after, piece)];
    if (a.length === b.length) continue;
    let head = 0;
    while (head < Math.min(a.length, b.length) && a[head] === b[head]) head++;
    const by = b.length - a.length;
    // rang en cours au-dela du passage change : il garde sa distance a la fin de la piece
    const shift = (row: number): number => (row <= head ? row : Math.max(head, row + by));
    out = change(out, after, when, (old) => ({ pieces: { ...old.pieces, [piece]: { ...p, done: Math.min(b.length + 1, shift(p.done - 1) + 1), rows: b.length } },
      marks: old.marks.map((m) => (m.piece === piece ? { ...m, row: Math.min(b.length, shift(m.row)) } : m)) }));
  }
  return out;
}

/** Ouvrages relus du stockage ; tout ce qui n'a pas la forme attendue est ecarte. */
export function readWorks(text: string): Works {
  try {
    const v = JSON.parse(text) as unknown;
    if (typeof v !== 'object' || v === null) return {};
    const count = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0;
    return Object.fromEntries(Object.entries(v as Record<string, Progress>).filter(([, p]) => typeof p?.name === 'string' && typeof p.when === 'number'
      && typeof p.pieces === 'object' && p.pieces !== null && Object.values(p.pieces).every((x) => count(x?.done) && count(x.within) && count(x.rows)
        && count(x.before ?? 0) && count(x.times ?? 0))
      && Array.isArray(p.marks) && p.marks.every((m) => count(m?.piece) && count(m.row) && typeof m.text === 'string')));
  } catch {
    return {};
  }
}
