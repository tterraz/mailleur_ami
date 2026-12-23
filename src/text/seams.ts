// Bords d'une piece decoupes en segments, mis bout a bout et cousus deux a deux ; encolure relevee le long de ses bords.

import type { Join, SourceEdge } from '../model/index.ts';

/** Morceau de bord de `len` mailles ou rangs ; `take` en prend une partie, dans le sens du segment. */
export interface Segment {
  len: number;
  take: (lo: number, hi: number) => SourceEdge;
}

/** Rangs `from` + 1 a `to` d'un bord, de bas en haut. */
export function rowsOf(of: string, take: 'right-edge' | 'left-edge', from: number, to: number): Segment {
  return { len: to - from, take: (lo, hi) => ({ take, of, n: hi - lo, rows: [from + lo + 1, from + hi] }) };
}

/** Les memes segments, parcourus dans l'autre sens. */
export function flip(list: readonly Segment[]): Segment[] {
  return [...list].reverse().map(({ len, take }) => ({ len, take: (lo, hi) => take(len - hi, len - lo) }));
}

export const lengthOf = (list: readonly Segment[]): number => list.reduce((s, x) => s + x.len, 0);

/** Partie d'une suite de segments. */
export function slice(list: readonly Segment[], from: number, to: number): Segment[] {
  const out: Segment[] = [];
  let at = 0;
  for (const { len, take } of list) {
    const [lo, hi] = [Math.max(from - at, 0), Math.min(to - at, len)];
    if (lo < hi) out.push({ len: hi - lo, take: (a, b) => take(lo + a, lo + b) });
    at += len;
  }
  return out;
}

/** Coutures de deux suites de segments, coupees partout ou l'une change de piece ; longueurs inegales : reparties. */
export function sewn(a: readonly Segment[], b: readonly Segment[]): Join[] {
  const [la, lb] = [lengthOf(a), lengthOf(b)];
  if (la === 0 || lb === 0) return [];
  const ends = (list: readonly Segment[], total: number): number[] => {
    let at = 0;
    return list.map((x) => (at += x.len) / total);
  };
  const cuts = [...new Set([...ends(a, la), ...ends(b, lb)])].sort((x, y) => x - y);
  const out: Join[] = [];
  let from = 0;
  for (const to of cuts) {
    const [x] = slice(a, Math.round(from * la), Math.round(to * la));
    const [y] = slice(b, Math.round(from * lb), Math.round(to * lb));
    if (!x || !y) continue; // moins d'une maille : jointe au morceau suivant
    out.push({ join: 'sew', a: x.take(0, x.len), b: y.take(0, y.len) });
    from = to;
  }
  return out;
}

/** `n` mailles reparties sur des bords selon leur longueur. */
export function shared(n: number, lengths: readonly number[]): number[] {
  const total = lengths.reduce((s, x) => s + x, 0);
  let [at, given] = [0, 0];
  return lengths.map((x) => {
    at += x;
    const upTo = total === 0 ? 0 : Math.round((n * at) / total);
    const mine = upTo - given;
    given = upTo;
    return mine;
  });
}
