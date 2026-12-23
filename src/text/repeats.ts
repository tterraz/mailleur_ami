// Repetitions retrouvees dans un rang ecrit maille par maille : « k2, p2, k2, p2… » devient
// « *k2, p2; rep from * to end ». Sans effet sur un rang qui a deja des repetitions ou des « jusqu'a ».

import { isItemRepeat } from '../model/pattern.ts';
import type { Item, StitchItem } from '../model/pattern.ts';
import { stitch } from '../model/stitches.ts';

interface Unit {
  st: string;
  yarn: string | undefined;
}

function same(a: Unit | undefined, b: Unit | undefined): boolean {
  return a !== undefined && b !== undefined && a.st === b.st && a.yarn === b.yarn;
}

/** Suites de points identiques regroupees (« k, k, k » → k3). */
function runs(units: readonly Unit[]): Item[] {
  const out: StitchItem[] = [];
  for (const u of units) {
    const last = out[out.length - 1];
    if (last && last.st === u.st && last.yarn === u.yarn) {
      last.n = (last.n ?? 1) + 1;
    } else {
      const it: StitchItem = { st: u.st };
      if (u.yarn !== undefined) it.yarn = u.yarn;
      out.push(it);
    }
  }
  return out;
}

/** Bloc repete le plus couvrant : debut, periode, nombre ; periode ≥ 2 et bloc non uniforme. */
function best(units: readonly Unit[]): { i: number; p: number; k: number } | undefined {
  let found: { i: number; p: number; k: number } | undefined;
  const n = units.length;
  for (let p = 2; p <= n / 2; p++) {
    for (let i = 0; i + 2 * p <= n; i++) {
      let uniform = true;
      for (let j = 1; j < p && uniform; j++) uniform = same(units[i + j], units[i]);
      if (uniform) continue;
      let k = 1;
      while (i + (k + 1) * p <= n) {
        let eq = true;
        for (let j = 0; j < p && eq; j++) eq = same(units[i + k * p + j], units[i + j]);
        if (!eq) break;
        k++;
      }
      if (k >= 2 && (!found || p * k > found.p * found.k)) found = { i, p, k };
    }
  }
  return found;
}

function consumption(units: readonly Unit[]): number {
  return units.reduce((s, u) => s + (stitch(u.st)?.consumes ?? 0), 0);
}

function compress(units: readonly Unit[], full: boolean): Item[] {
  const b = best(units);
  if (!b) return runs(units);
  const end = b.i + b.p * b.k;
  const body = compress(units.slice(b.i, b.i + b.p), false);
  const rest = units.slice(end);
  const rep: Item = full ? { rep: body, until: consumption(rest) } : { rep: body, times: b.k };
  return [...compress(units.slice(0, b.i), false), rep, ...compress(rest, false)];
}

/**
 * Rang avec ses repetitions retrouvees ; `full` : le rang va jusqu'au bout de l'aiguille (pas de rang
 * raccourci), la derniere repetition s'ecrit alors « jusqu'a la fin » ou « jusqu'aux m dernieres mailles ».
 */
export function findRepeats(items: readonly Item[], full: boolean): Item[] {
  const units: Unit[] = [];
  for (const it of items) {
    if (isItemRepeat(it) || it.until !== undefined) return [...items];
    for (let j = 0; j < (it.n ?? 1); j++) units.push({ st: it.st, yarn: it.yarn });
  }
  return compress(units, full);
}
