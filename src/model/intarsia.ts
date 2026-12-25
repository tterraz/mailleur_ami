// Intarsia (`Piece.intarsia`) : chaque plage de couleur a sa pelote, sans fil derriere les autres.

import type { Fabric, RowRecord } from './fabric.ts';
import { stitch } from './stitches.ts';

/** Mailles derriere lesquelles un fil passe encore ; au-dela, une autre pelote. */
export const PASSED = 3;
/** Rangs qu'un fil laisse passer avant de reprendre au meme endroit ; au-dela, il est coupe. */
const WAITS = 4;

/** Plage tricotee par une pelote dans un rang : son fil, ses mailles (places dans le rang) et celles d'autres couleurs qu'il passe. */
interface Run<K> {
  key: K;
  at: number[];
  passed: number;
  /** Rang de sa derniere maille parmi celles qui ont une couleur. */
  end: number;
}

/** Les mailles sans couleur (en attente, glissees) ne coupent pas une plage. */
function runs<K>(keys: readonly (K | undefined)[]): Run<K>[] {
  const last = new Map<K, Run<K>>();
  let place = 0;
  return keys.flatMap((key, i) => {
    if (key === undefined) return [];
    const before = last.get(key);
    place++;
    if (before && place - before.end - 1 <= PASSED) {
      before.at.push(i);
      before.passed += place - before.end - 1;
      before.end = place;
      return [];
    }
    const run = { key, at: [i], passed: 0, end: place };
    last.set(key, run);
    return [run];
  });
}

/** Pelotes d'un rang, dans l'ordre ou l'on y arrive ; `keys` : couleur de chaque maille, undefined si elle n'en a pas. */
export const strands = <K>(keys: readonly (K | undefined)[]): K[] => runs(keys).map(({ key }) => key);

/** Points d'un rang dans l'ordre ou on les tricote (`RowRecord.back` : a rebours). */
export const workOrder = (row: RowRecord): readonly number[] => (row.back ? [...row.nodes].reverse() : row.nodes);

/** Fil de chaque point, undefined s'il n'en prend pas ; `main` : nom de celui qui n'en a pas. */
function yarnsOf(f: Fabric, nodes: readonly number[], main: string): (string | undefined)[] {
  return nodes.map((id) => {
    const n = f.nodes[id];
    if (!n || n.st === 'hold' || n.st === 'waste' || n.st === 'take') return undefined;
    const loop = f.loops[n.outputs[0] ?? -1];
    if (loop?.kind === 'slip') return undefined;
    return (loop ? loop.yarn : n.yarn ?? f.loops[n.inputs[0] ?? -1]?.yarn) ?? main;
  });
}

/** Pelotes d'un rang tricote, par nom de fil, dans l'ordre du travail. */
export function rowStrands(f: Fabric, row: RowRecord, main: string): string[] {
  return strands(yarnsOf(f, workOrder(row), main));
}

/** Points qui se font sur l'envers comme sur l'endroit, sans equivalent a chercher. */
const EITHER: ReadonlySet<string> = new Set(['co', 'bo', 'hold', 'pm', 'sm', 'rm']);

/**
 * Intarsia en rond : les tours a plusieurs pelotes se tricotent en aller et retour, un sur deux sur l'envers (`RowRecord.back`), sinon
 * chaque fil resterait au bout de sa plage. Rien si un tour a l'envers demande un point qui n'y a pas d'equivalent, ou un rang raccourci.
 */
export function workBack(f: Fabric): void {
  if (!f.intarsia || f.construction !== 'round') return;
  const many = f.rows.map((r) => rowStrands(f, r, '').length > 1);
  const [first, last] = [many.indexOf(true), many.lastIndexOf(true)];
  if (first < 0 || f.rows.slice(first, last + 1).some((r) => r.turned)) return;
  const able = (r: RowRecord): boolean => r.nodes.every((id) => {
    const st = f.nodes[id]?.st ?? '';
    return EITHER.has(st) || stitch(st)?.wsEquivalent !== undefined;
  });
  // Premier tour sur l'endroit, ou celui d'avant : les augmentations tombent d'un cote ou de l'autre
  const start = [first, first - 1].find((from) => from >= 0 && f.rows.slice(0, last + 1).every((r, i) => i <= from || (i - from) % 2 === 0 || able(r)));
  if (start === undefined) return;
  for (let i = start + 1; i <= last; i += 2) f.rows[i]!.back = true;
}

/** Une pelote, du debut a la fin de sa plage de couleur. */
export interface Bobbin {
  yarn: string;
  stitches: number;
  /** Mailles derriere lesquelles son fil passe. */
  passed: number;
  /** Rangs (numeros) ou elle commence et finit. */
  from: number;
  to: number;
}

/** Pelotes de la piece : dans chaque rang, une plage continue celle de meme fil qu'elle touche au rang d'avant, sinon elle en commence une. */
export function traceBobbins(f: Fabric, main: string): Bobbin[] {
  const out: Bobbin[] = [];
  /** Pelotes passees par la colonne de chaque boucle ces derniers rangs, la plus recente d'abord. */
  const past = new Map<number, { bobbin: number; row: number }[]>();
  let needle: readonly number[] = f.start;
  if (f.castOn.length > 0) {
    out.push({ yarn: f.loops[f.castOn[0]!]?.yarn ?? main, stitches: f.castOn.length, passed: 0, from: 0, to: 0 });
    for (const l of f.castOn) past.set(l, [{ bobbin: 0, row: 0 }]);
  }
  for (const r of f.rows) {
    const place = new Map(needle.map((l, i) => [l, i]));
    const parts = runs(yarnsOf(f, r.nodes, main));
    // La pelote la plus recente, puis celle qui touche le plus de mailles
    const claims = parts.flatMap(({ key, at }, part) => {
      const under = at.flatMap((i) => f.nodes[r.nodes[i]!]!.inputs.map((l) => place.get(l) ?? -1)).filter((i) => i >= 0);
      const votes = new Map<number, { row: number; n: number }>();
      for (const l of under.length === 0 ? [] : needle.slice(Math.max(0, Math.min(...under) - PASSED), Math.max(...under) + PASSED + 1)) {
        for (const { bobbin, row } of past.get(l) ?? []) {
          if (out[bobbin]!.yarn !== key || r.number - row > WAITS + 1) continue;
          const v = votes.get(bobbin) ?? { row, n: 0 };
          votes.set(bobbin, { row: Math.max(v.row, row), n: v.n + 1 });
        }
      }
      return [...votes].map(([bobbin, v]) => ({ part, bobbin, ...v }));
    }).sort((a, b) => b.row - a.row || b.n - a.n);
    const taken = new Map<number, number>();
    for (const { part, bobbin } of claims) if (!taken.has(part) && ![...taken.values()].includes(bobbin)) taken.set(part, bobbin);
    parts.forEach(({ key, at, passed }, part) => {
      let bobbin = taken.get(part);
      if (bobbin === undefined) bobbin = out.push({ yarn: key, stitches: 0, passed: 0, from: r.number, to: r.number }) - 1;
      const b = out[bobbin]!;
      b.to = r.number;
      b.passed += passed;
      for (const i of at) {
        const n = f.nodes[r.nodes[i]!]!;
        b.stitches += Math.max(1, n.outputs.length);
        for (const l of n.outputs) past.set(l, [{ bobbin, row: r.number }]);
      }
    });
    for (const id of r.nodes) {
      const n = f.nodes[id]!;
      for (const l of n.outputs) {
        const own = past.get(l) ?? [];
        const before = n.inputs.flatMap((i) => past.get(i) ?? []).filter((h) => r.number - h.row <= WAITS && !own.some((o) => o.bobbin === h.bobbin));
        past.set(l, [...own, ...before]);
      }
    }
    needle = r.needle ?? needle;
  }
  return out;
}

/** Rang qui demande le plus de pelotes a la fois ; `row` depuis 0. */
export function busiest(rows: readonly (readonly unknown[])[]): { most: number; row: number } {
  return rows.reduce<{ most: number; row: number }>((best, r, row) => (r.length > best.most ? { most: r.length, row } : best), { most: 0, row: 0 });
}
