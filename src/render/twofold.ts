// Tricot double en volume : derriere chaque maille, celle du dos, dans l'autre fil. La seconde epaisseur est l'image de la premiere
// dans un miroir pose entre les deux ; l'ouvrage retourne comme un gant est l'image de l'ouvrage, fils echanges.

import { behind, frontOf } from '../model/double.ts';
import type { TwoYarns } from '../model/double.ts';
import type { Volume } from './tube.ts';

/** Ecart entre les deux epaisseurs, en largeurs de maille : leurs fils ne se traversent pas. */
export const APART = 0.7;

/** Ajoute l'epaisseur du dos ; ses mailles suivent celles de l'avant, dans le meme ordre. */
export function twofold(v: Volume, two: TwoYarns): Volume {
  const [n, points] = [v.patches.length, v.tubes.patch.length];
  const twice = (m: Float32Array): Float32Array => {
    const out = new Float32Array(2 * m.length);
    out.set(m);
    out.set(m, m.length);
    return out;
  };
  const [at, side, corners, normal] = [twice(v.tubes.at), twice(v.tubes.normal), twice(v.corners), twice(v.normal)];
  const patch = new Uint32Array(2 * points);
  patch.set(v.tubes.patch);
  /** Place de chaque maille le long de sa direction vers l'endroit. */
  const level = v.patches.map((_, i) => {
    let sum = 0;
    for (let c = 0; c < 4; c++) for (let k = 0; k < 3; k++) sum += v.corners[12 * i + 3 * c + k]! * v.normal[3 * i + k]!;
    return sum / 4;
  });
  v.tubes.patch.forEach((i, q) => {
    const [a, b] = [4 * (points + q), 3 * (points + q)];
    let high = -level[i]!;
    for (let k = 0; k < 3; k++) high += v.tubes.at[4 * q + k]! * v.normal[3 * i + k]!;
    for (let k = 0; k < 3; k++) {
      at[a + k]! -= (2 * high + APART) * v.normal[3 * i + k]!;
      side[b + k]! *= -1;
    }
    patch[points + q] = n + i;
  });
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) {
      for (let c = 0; c < 4; c++) corners[12 * (n + i) + 3 * c + k]! -= APART * v.normal[3 * i + k]!;
      normal[3 * (n + i) + k]! *= -1;
    }
  }
  const front = v.patches.map((p) => ({ ...p, ...(p.yarn === undefined ? {} : { yarn: frontOf(p.yarn) }), other: behind(two, p.yarn) }));
  return { tubes: { at, normal: side, patch }, corners, normal, radius: v.radius,
    patches: [...front, ...front.map((p) => ({ ...p, yarn: p.other, other: p.yarn ?? two[0] }))] };
}

/** L'ouvrage retourne : le dos dehors, le motif en miroir. */
export function turnedOut(v: Volume): Volume {
  const mirrored = (m: Float32Array, step: number): Float32Array => m.map((x, i) => (i % step === 0 ? -x : x));
  return { tubes: { at: mirrored(v.tubes.at, 4), normal: mirrored(v.tubes.normal, 3), patch: v.tubes.patch }, corners: mirrored(v.corners, 3), normal: mirrored(v.normal, 3),
    radius: v.radius, patches: v.patches.map((p) => (p.other === undefined ? p : { ...p, yarn: p.other, ...(p.yarn === undefined ? {} : { other: p.yarn }) })) };
}
