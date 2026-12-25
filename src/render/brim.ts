// Bords replies d'un tricot en rond : ourlet tricote avec le montage (`Row.hem`), et revers d'un ouvrage retourne en cours de route
// (`Row.reversed`), releve par-dessus la suite. Le calcul les laisse deplies ; ici, chaque maille se couche sur celle qu'elle recouvre.

import type { Fabric } from '../model/index.ts';
import type { Shape } from './inflate.ts';
import type { Mesh } from './mesh.ts';

/** Ecart entre deux epaisseurs, en largeurs de maille. */
const LAYER = 0.75;
/** Rangs sur lesquels une epaisseur s'ecarte de l'autre, depuis leur pli. */
const BEND = 3;

/** Place d'un rang : celui qu'il recouvre, l'ecart vers le dehors, et s'il monte dans le meme sens. */
interface Lay {
  row: number;
  onto: number;
  out: number;
  same: boolean;
}

const spread = (rows: number): number => Math.sqrt(Math.min(1, Math.max(0, rows) / BEND));

/** Couche les rangs replies ; rend les points dont le pied ne touche plus la maille d'en dessous, ou rien si le bord n'a pas de pli. */
export function turnUp(f: Fabric, mesh: Mesh, { at, u, v }: Shape): Set<number> | undefined {
  if (f.construction !== 'round') return undefined;
  const hem = f.rows.findIndex((r) => r.hem) + 1;
  const turn = f.rows.findIndex((r) => r.reversed) + 1;
  if (hem === 0 && turn === 0 || (turn > 0 && hem > turn)) return undefined;
  const half = Math.floor(hem / 2);
  const lays: Lay[] = [];
  if (turn === 0) {
    // Ourlet simple : le montage remonte a l'interieur
    for (let r = 0; r < half; r++) lays.push({ row: r, onto: hem - r, out: -LAYER * spread(half - r), same: false });
  } else {
    // Revers : le tour retourne est en bas ; l'ourlet est pris entre le revers et la suite
    const outer = hem === 0 ? LAYER : 2 * LAYER;
    for (let r = hem === 0 ? 0 : half; r <= turn; r++) {
      const fold = hem === 0 ? 1 : 0.5 + 0.5 * spread(r - half);
      lays.push({ row: r, onto: 2 * turn - r, out: LAYER * (hem === 0 ? 1 : 0.5) + (outer * fold - LAYER * (hem === 0 ? 1 : 0.5)) * spread(turn - r), same: false });
    }
    for (let r = 0; r < half; r++) lays.push({ row: r, onto: 2 * turn - hem + r, out: LAYER, same: true });
  }
  const ring = (r: number): readonly number[] => (r === 0 ? f.castOn : f.rows[r - 1]?.needle ?? []).map((l) => mesh.ofLoop[l] ?? -1);
  const rings = new Map(lays.flatMap(({ row, onto }) => [row, onto]).map((r) => [r, ring(r)]));
  const n = f.castOn.length;
  // Autant de mailles partout, sinon les colonnes ne se recouvrent pas
  if ([...rings.values()].some((r) => r.length !== n || r.includes(-1))) return undefined;

  const [at0, u0, v0] = [at.slice(), u.slice(), v.slice()];
  for (const { row, onto, out, same } of lays) {
    rings.get(row)!.forEach((i, c) => {
      // Ouvrage retourne : on repart dans l'autre sens, les colonnes se suivent en miroir
      const j = rings.get(onto)![turn > 0 ? n - 1 - c : c]!;
      const [a, b] = [3 * i, 3 * j];
      const [su, sv] = [turn > 0 ? -1 : 1, same ? 1 : -1];
      for (let k = 0; k < 3; k++) {
        const [p, q] = [(k + 1) % 3, (k + 2) % 3];
        const w = u0[b + p]! * v0[b + q]! - u0[b + q]! * v0[b + p]!;
        at[a + k] = at0[b + k]! + out * w;
        u[a + k] = su * u0[b + k]!;
        v[a + k] = sv * v0[b + k]!;
      }
    });
  }
  return new Set(turn > 0 ? ring(turn + 1) : []);
}
