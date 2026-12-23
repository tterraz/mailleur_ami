// Suivi d'un ouvrage : les etapes d'une piece (depart, puis un rang par etape), l'avancement de chaque piece et les
// reperes poses par l'utilisateur. Sans dependance a l'affichage.

import { isRepeat, pathKey } from '../model/index.ts';
import type { Fabric, Path, Pattern, RowBlock, Side } from '../model/index.ts';
import { rowSegments, startLines } from '../text/index.ts';
import type { Lang, Segment } from '../text/index.ts';
import type { PatternDocument } from './document.ts';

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

/** Etapes d'une piece : son depart, puis chaque rang tricote. */
export function steps(p: Pattern, f: Fabric, piece: number, lang: Lang): Step[] {
  const seen = new Map<string, number>();
  return [{ row: 0, lines: startLines(p, piece, lang), count: f.start.length, turns: [], nodes: [] },
    ...f.rows.map((r): Step => {
      const row = at(p, r.source.path) as { note?: string } | undefined;
      return { row: r.number, ...(f.construction === 'round' ? {} : { side: r.side }), lines: [rowSegments(p, r.source.path, lang)],
        count: r.count, turns: turnsOf(p, r.source.path, r.source.iter, seen), nodes: r.nodes, ...(row?.note === undefined ? {} : { note: row.note }) };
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

/** Ouvrages retenus : au-dela, le plus ancien est oublie. */
const KEPT = 40;

let last: { source: string; hash: string } | undefined;
/** Empreinte d'un texte (FNV-1a sur deux moities de 32 bits). */
function hash(source: string): string {
  if (last?.source === source) return last.hash;
  let [a, b] = [0x811c9dc5, 0x01000193];
  for (let i = 0; i < source.length; i++) {
    const c = source.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b ^ c, 0x5bd1e995) ^ (b >>> 15);
  }
  last = { source, hash: (a >>> 0).toString(36) + (b >>> 0).toString(36) };
  return last.hash;
}

export function workKey(doc: PatternDocument): string {
  const ways = doc.ways.some((w) => w > 0) ? `-${doc.ways.map((w) => w ?? 0).join('')}` : '';
  return `${hash(doc.source)}-${doc.size}-${doc.variant}${ways}`;
}

const fresh = (doc: PatternDocument, piece: number): PieceProgress => ({ done: 0, within: 0, rows: doc.fabrics[piece]?.rows.length ?? 0 });

/** Avancement d'une piece, ramene a ses rangs actuels. */
export function progressOf(works: Works, doc: PatternDocument, piece: number): PieceProgress {
  const p = works[workKey(doc)]?.pieces[piece];
  if (!p) return fresh(doc, piece);
  const top = (doc.fabrics[piece]?.rows.length ?? 0) + 1;
  return p.done > top ? { ...p, done: top, within: 0 } : p;
}

export function marksOf(works: Works, doc: PatternDocument, piece: number): Mark[] {
  return (works[workKey(doc)]?.marks ?? []).filter((m) => m.piece === piece).sort((a, b) => a.row - b.row);
}

function change(works: Works, doc: PatternDocument, when: number, f: (p: Progress) => Partial<Progress>): Works {
  const key = workKey(doc);
  const old = works[key] ?? { name: doc.pattern?.title || doc.name, when, pieces: {}, marks: [] };
  const all = Object.entries({ ...works, [key]: { ...old, ...f(old), when } });
  return Object.fromEntries(all.sort((a, b) => b[1].when - a[1].when).slice(0, KEPT));
}

/** Place le suivi d'une piece apres `done` etapes, et `within` points du rang suivant. */
export function moveTo(works: Works, doc: PatternDocument, piece: number, done: number, within: number, when: number): Works {
  const rows = doc.fabrics[piece]?.rows.length ?? 0;
  const p = { done: Math.min(rows + 1, Math.max(0, done)), within: Math.max(0, within), rows };
  return change(works, doc, when, (old) => ({ pieces: { ...old.pieces, [piece]: p } }));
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

/**
 * Suivi apres une modification du patron : des rangs ajoutes ou retires plus bas decalent l'avancement et les reperes.
 * Rangs communs au debut et a la fin des deux etats ; entre les deux, l'avancement reste ou il est.
 */
export function carry(works: Works, before: PatternDocument, after: PatternDocument, when: number): Works {
  const work = works[workKey(before)];
  if (!work || workKey(before) !== workKey(after)) return works;
  let out = works;
  for (const [k, p] of Object.entries(work.pieces)) {
    const piece = Number(k);
    if (before.fabrics[piece]?.rows === after.fabrics[piece]?.rows) continue;
    const [a, b] = [texts(before, piece), texts(after, piece)];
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
      && typeof p.pieces === 'object' && p.pieces !== null && Object.values(p.pieces).every((x) => count(x?.done) && count(x.within) && count(x.rows))
      && Array.isArray(p.marks) && p.marks.every((m) => count(m?.piece) && count(m.row) && typeof m.text === 'string')));
  } catch {
    return {};
  }
}
