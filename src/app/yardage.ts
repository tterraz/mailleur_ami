// Longueur de fil d'un ouvrage : estimation d'apres le nombre de mailles et l'echantillon.

import { MAIN_YARN } from '../edit/index.ts';
import { PASSED, behind, frontOf, traceBobbins, rowsPer10, stitchesPer10 } from '../model/index.ts';
import type { Fabric, Pattern } from '../model/index.ts';
import { rowStretch } from '../render/index.ts';

/** Fil d'une maille (cm) pour une maille de 1 cm de large, et pour un rang de 1 cm de haut ; on prend la moyenne des deux. */
const BY_WIDTH = 4.1;
const BY_HEIGHT = 5.4;
/** Montage, coutures, bouts perdus. */
const SPARE = 1.1;
/** Bout laisse a chaque extremite d'une pelote d'intarsia (cm). */
const TAIL = 15;
/** Au-dela (cm), un fil qui ne tricote pas est coupe et repris plutot que tendu derriere. */
const CARRIED = 10;

/** Points sans fil de l'ouvrage : mailles reprises d'une autre piece, laissees en attente, tricotees sur un fil de recuperation. */
const FREE: ReadonlySet<string> = new Set(['take', 'hold', 'waste']);

/** Mailles tricotees avec chaque fil ; `times` : nombre de fois ou chaque piece se tricote (`knitting`), une a defaut. */
export function stitchesByYarn(fabrics: readonly Fabric[], times?: readonly number[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const [i, f] of fabrics.entries()) {
    const one = (yarn: string): void => void out.set(yarn, (out.get(yarn) ?? 0) + (times?.[i] ?? 1));
    const add = (yarn = MAIN_YARN): void => {
      one(frontOf(yarn));
      if (f.double) one(behind(f.double, yarn));
    };
    for (const n of f.nodes) {
      if (FREE.has(n.st)) continue;
      for (const id of n.outputs) if (f.loops[id]?.kind !== 'slip') add(f.loops[id]?.yarn);
      // une maille rabattue prend du fil sans laisser de boucle
      if (n.outputs.length === 0 && n.inputs.length > 0) add(n.yarn ?? f.loops[n.inputs[0] as number]?.yarn);
    }
  }
  return out;
}

/** Mailles derriere lesquelles passe chaque fil, dans les rangs a plusieurs couleurs ; `most` : fil coupe au-dela (jacquard). */
export function floatsByYarn(fabrics: readonly Fabric[], most: number, times?: readonly number[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const [at, f] of fabrics.entries()) {
    const limit = f.intarsia ? PASSED : most;
    for (const r of f.rows) {
      const seen = new Map<string, number>(); // derniere maille de chaque fil
      r.nodes.forEach((id, i) => {
        const n = f.nodes[id];
        const loop = f.loops[n?.outputs[0] ?? -1];
        if (!n || !loop || loop.kind === 'slip' || FREE.has(n.st)) return;
        const own = loop.yarn ?? MAIN_YARN;
        // En tricot double un fil ne passe, entre les epaisseurs, que le long des paires de l'autre
        for (const yarn of f.double ? new Set([frontOf(own), behind(f.double, own)]) : [own]) {
          const passed = i - (seen.get(yarn) ?? i) - 1;
          if (passed > 0 && passed <= limit) out.set(yarn, (out.get(yarn) ?? 0) + passed * (times?.[at] ?? 1));
          seen.set(yarn, i);
        }
      });
    }
  }
  return out;
}

/** Echantillon d'un patron ouvert : les rangs donnes a la main, sinon ses notes ; undefined si elles n'en disent rien. */
export function gaugeOf(doc: { pattern?: Pattern; rowsPer10?: number }): { sts: number; rows: number } | undefined {
  const notes = doc.pattern?.notes;
  const [sts, rows] = [stitchesPer10(notes), doc.rowsPer10 ?? rowsPer10(notes)];
  return sts === undefined || rows === undefined ? undefined : { sts, rows };
}

const stretches = new WeakMap<readonly Fabric[], number>();
/** Hauteur des rangs du tricot a plat (`rowStretch`) ; 1 si le patron ne dit pas ses rangs : ceux que la lecture estime ne valent que pour le jersey. */
export function stretchOf({ pattern, fabrics, gauge }: { pattern?: Pattern; fabrics: readonly Fabric[]; gauge?: number }): number {
  let k = stretches.get(fabrics);
  if (k === undefined) {
    const [sts, rows] = [stitchesPer10(pattern?.notes), gauge ?? rowsPer10(pattern?.notes)];
    stretches.set(fabrics, (k = rowStretch(fabrics, sts === undefined || rows === undefined ? undefined : { sts, rows })));
  }
  return k;
}

/** Fil d'une maille, en cm. */
const perStitch = (gauge: { sts: number; rows: number }): number => ((BY_WIDTH * 10) / gauge.sts + (BY_HEIGHT * 10) / gauge.rows) / 2;

/** Metres de chaque pelote d'une piece en intarsia, par fil, de la plus longue a la plus courte ; ses deux bouts a rentrer compris. */
export function bobbinLengths(f: Fabric, gauge: { sts: number; rows: number }): Map<string, number[]> {
  const out = new Map<string, number[]>();
  for (const b of traceBobbins(f, MAIN_YARN)) {
    const cm = (b.stitches * perStitch(gauge) + (b.passed * 10) / gauge.sts) * SPARE + 2 * TAIL;
    out.set(b.yarn, [...(out.get(b.yarn) ?? []), cm / 100].sort((x, y) => y - x));
  }
  return out;
}

/** Metres de chaque fil, fils flottants compris ; `gauge` : mailles et rangs pour 10 cm ; `times` : comme `stitchesByYarn`. */
export function yardage(fabrics: readonly Fabric[], gauge: { sts: number; rows: number }, times?: readonly number[]): Map<string, number> {
  const loop = perStitch(gauge);
  const wide = 10 / gauge.sts;
  const floats = floatsByYarn(fabrics, CARRIED / wide, times);
  return new Map([...stitchesByYarn(fabrics, times)].filter(([, n]) => n > 0).map(([yarn, n]) => [yarn, ((n * loop + (floats.get(yarn) ?? 0) * wide) * SPARE) / 100]));
}
