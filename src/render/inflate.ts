// Piece en rond dans l'espace. Meme principe que `relax.ts` : chaque liaison garde au mieux sa longueur au repos dans le repere
// de ses deux mailles. Ici le repere d'une maille est un plan qui s'oriente librement ; le tour, referme, se gonfle donc en
// tube, les diminutions en font un cone, un talon sa poche, sans que rien ne soit dit de particulier pour eux.

import type { Fabric } from '../model/fabric.ts';
import { LaplacianSolver } from './cholesky.ts';
import type { Mesh } from './mesh.ts';

/** Places et reperes, trois nombres par point : `u` vers la droite et `v` vers le haut, vus de l'endroit (dehors). */
export interface Shape {
  at: Float64Array;
  u: Float64Array;
  v: Float64Array;
}

const ROUNDS = 240;
/** Arret quand aucun point ne bouge plus de tant de mailles en un tour. */
const SETTLED = 0.01;
const TURN = 2 * Math.PI;

/** Le meme angle, a un nombre entier de tours pres, au plus pres d'un autre. */
const nearest = (angle: number, to: number): number => angle + TURN * Math.round((to - angle) / TURN);

/** Tours empiles autour de l'axe : angle (0 : face a l'oeil), rayon et hauteur de chaque point. */
export interface Tube {
  angle: Float64Array;
  radius: Float64Array;
  height: Float64Array;
}

/** Depart : chaque tour a la largeur de ses mailles ; `cone` : un tour plus etroit que le precedent monte d'autant moins. */
export function stack(f: Fabric, mesh: Mesh, cone = true): Tube {
  const n = mesh.points.length;
  const [angle, radius, height] = [new Float64Array(n), new Float64Array(n), new Float64Array(n)];
  const placed = new Uint8Array(n);
  const below: number[][] = Array.from({ length: n }, () => []);
  const rise = new Float64Array(n);
  for (const { a, b, dy } of mesh.links) {
    if (dy === 0) continue;
    below[b]!.push(a);
    rise[b] = Math.max(rise[b]!, dy);
  }
  /** Largeur des tours, lissee : une manche mise en attente ne fait pas une marche. */
  const counts = [f.start.length, ...f.rows.map((r) => r.needle?.length || f.live.length)];
  const wide = (k: number): number => {
    const part = counts.slice(Math.max(0, k - 3), k + 4);
    return Math.max(1, part.reduce((a, b) => a + b, 0) / part.length / TURN);
  };
  let top = 0;
  const ring = (ids: readonly number[], needle: readonly number[], k: number): void => {
    if (ids.length === 0) return;
    const r = wide(k);
    const slope = !cone ? 0 : Math.abs(wide(k + 1) - wide(k - 1)) / 2;
    // decalage qui met les mailles au-dessus de celles qu'elles prennent
    const rank = new Map(needle.map((l, i) => [l, i]));
    const own = ids.map((i) => {
      const at = rank.get(mesh.points[i]?.loop ?? -1);
      return at === undefined ? undefined : (-TURN * at) / needle.length;
    });
    let [c, s] = [0, 0];
    ids.forEach((i, j) => {
      const a = own[j];
      if (a !== undefined) for (const p of below[i]!) [c, s] = [c + Math.cos(angle[p]! - a), s + Math.sin(angle[p]! - a)];
    });
    const shift = Math.atan2(s, c);
    let high = 0;
    ids.forEach((i, j) => {
      const from = below[i]!;
      const a = own[j];
      const last = from[0] ?? (mesh.points[i]?.before ?? -1);
      angle[i] = a !== undefined ? nearest(a + shift, angle[last] ?? 0) : last >= 0 ? angle[last]! + (from.length > 0 ? 0 : mesh.points[i]!.dir / r) : 0;
      radius[i] = r;
      const step = Math.sqrt(Math.max(0.05, rise[i]! ** 2 - slope ** 2));
      height[i] = from.length > 0 ? Math.max(...from.map((p) => height[p]!)) + step : top;
      high = Math.max(high, height[i]!);
      placed[i] = 1;
    });
    top = high;
  };
  const byRow = new Map<number, number[]>();
  mesh.points.forEach((p, i) => {
    const row = f.nodes[p.node]?.row ?? 0;
    const list = byRow.get(row);
    if (list) list.push(i);
    else byRow.set(row, [i]);
  });
  ring(byRow.get(0) ?? [], f.start, 0);
  f.rows.forEach((r, k) => ring(byRow.get(r.number) ?? [], r.needle ?? [], k + 1));
  return { angle, radius, height };
}

/** Place et repere de chaque point d'un tube debout. */
export function upright({ angle, radius, height }: Tube): Shape {
  const n = angle.length;
  const out: Shape = { at: new Float64Array(3 * n), u: new Float64Array(3 * n), v: new Float64Array(3 * n) };
  for (let i = 0; i < n; i++) {
    const [s, c] = [Math.sin(angle[i]!), Math.cos(angle[i]!)];
    out.at.set([radius[i]! * s, height[i]!, radius[i]! * c], 3 * i);
    out.u.set([c, 0, -s], 3 * i);
    out.v.set([0, 1, 0], 3 * i);
  }
  return out;
}

/** Ce que le tricot ne traverse pas, et son poids. */
export interface Ground {
  /**
   * Amene `p` hors du corps, sur la peau la plus proche (`out`) ; `free` : il y etait deja ; `back` : entre trop loin, il revient a sa
   * derniere place dehors.
   */
  push(point: number, p: Float64Array): 'free' | 'out' | 'back';
  /** Descente de chaque point a l'equilibre, en largeurs de maille par liaison. */
  weight: number;
  /** Raideur du contact : forte, le tricot ne traverse pas une partie mince ; faible, il se met plus vite en place. */
  grip: number;
}

/** Liaison de a vers b, au repos : une part dans le repere de chacun ; `tie` : reunion de deux pieces, qui n'oriente rien. */
export interface Bond {
  a: number;
  b: number;
  ax: number;
  ay: number;
  bx: number;
  by: number;
  tie?: boolean;
}

/** Recherche de l'equilibre, tour par tour, a partir d'une forme approchee. */
export class Settling {
  done = false;
  private readonly links: readonly Bond[];
  private readonly ground: Ground | undefined;
  private readonly settled: number;
  private readonly most: number;
  private readonly system: LaplacianSolver;
  private readonly at: [Float64Array, Float64Array, Float64Array];
  /** Contact (ADMM) : place hors du corps la plus proche, et effort accumule. */
  private readonly free: [Float64Array, Float64Array, Float64Array];
  private readonly effort: [Float64Array, Float64Array, Float64Array];
  /** Repere de chaque point : u puis v, six nombres. */
  private readonly frame: Float64Array;
  /** Reperes extrapoles d'apres les deux derniers tours (Nesterov). */
  private readonly ahead: Float64Array;
  private momentum = 1;
  private rounds = 0;

  constructor(links: readonly Bond[], start: Shape, { ground, settled = SETTLED, most = ROUNDS }: { ground?: Ground; settled?: number; most?: number } = {}) {
    const n = start.at.length / 3;
    [this.links, this.ground, this.settled, this.most] = [links, ground, settled, most];
    const axes = (): [Float64Array, Float64Array, Float64Array] => [new Float64Array(n), new Float64Array(n), new Float64Array(n)];
    [this.at, this.free, this.effort] = [axes(), axes(), axes()];
    this.frame = new Float64Array(6 * n);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) this.at[k]![i] = start.at[3 * i + k]!;
      this.frame.set(start.u.subarray(3 * i, 3 * i + 3), 6 * i);
      this.frame.set(start.v.subarray(3 * i, 3 * i + 3), 6 * i + 3);
    }
    this.ahead = this.frame.slice();
    // Numerotation d'apres la forme vue de face : le devant et le dos se superposent, le debut et la fin du tour restent voisins
    this.system = new LaplacianSolver(n, links, this.at[0], this.at[1], ground?.grip ?? 0);
    if (ground) this.touch();
  }

  /** Repousse les points hors du corps. */
  private touch(): void {
    const { at, free, effort, ground } = this;
    const p = new Float64Array(3);
    for (let i = 0; i < at[0].length; i++) {
      for (let k = 0; k < 3; k++) p[k] = at[k]![i]! + effort[k]![i]!;
      const back = ground?.push(i, p) === 'back';
      for (let k = 0; k < 3; k++) {
        effort[k]![i] = back ? 0 : effort[k]![i]! + at[k]![i]! - p[k]!;
        free[k]![i] = p[k]!;
      }
    }
  }

  /** Un tour : places d'apres les reperes, puis reperes d'apres les places. */
  step(): void {
    const { links, at, frame, ahead, system, ground, free, effort } = this;
    const n = at[0].length;
    let moved = 0;
    const b: [Float64Array, Float64Array, Float64Array] = [new Float64Array(n), new Float64Array(n), new Float64Array(n)];
    for (const { a, b: z, ax, ay, bx, by } of links) {
      for (let k = 0; k < 3; k++) {
        const e = ax * ahead[6 * a + k]! + bx * ahead[6 * z + k]! + ay * ahead[6 * a + 3 + k]! + by * ahead[6 * z + 3 + k]!;
        b[k]![z]! += e;
        b[k]![a]! -= e;
      }
    }
    if (ground) {
      for (let k = 0; k < 3; k++) {
        const [r, t, e, fall] = [b[k]!, free[k]!, effort[k]!, k === 1 ? ground.weight : 0];
        for (let i = 0; i < n; i++) r[i]! += ground.grip * (t[i]! - e[i]!) - fall;
      }
    }
    const old = at.map((x) => x.slice());
    system.solve3(b, at);
    at.forEach((x, k) => {
      for (let i = 0; i < n; i++) moved = Math.max(moved, Math.abs(x[i]! - old[k]![i]!));
    });
    if (ground) this.touch();
    const next = new Float64Array(6 * n);
    for (const { a, b, ax, ay, bx, by, tie } of links) {
      if (tie) continue;
      const [dx, dy] = [ax + bx, ay + by];
      for (let k = 0; k < 3; k++) {
        const e = at[k]![b]! - at[k]![a]!;
        next[6 * a + k]! += dx * e;
        next[6 * b + k]! += dx * e;
        next[6 * a + 3 + k]! += dy * e;
        next[6 * b + 3 + k]! += dy * e;
      }
    }
    let against = 0;
    const change = new Float64Array(6 * n);
    for (let i = 0; i < n; i++) {
      square(next, 6 * i, frame);
      for (let k = 6 * i; k < 6 * i + 6; k++) {
        change[k] = next[k]! - frame[k]!;
        against += (ahead[k]! - next[k]!) * change[k]!;
      }
    }
    if (against > 0) this.momentum = 1; // l'elan depasse le but : on repart sans lui
    const t = (1 + Math.sqrt(1 + 4 * this.momentum ** 2)) / 2;
    const push = (this.momentum - 1) / t;
    this.momentum = t;
    for (let k = 0; k < 6 * n; k++) ahead[k] = next[k]! + push * change[k]!;
    frame.set(next);
    this.rounds++;
    this.done = this.rounds >= this.most || (this.rounds > 1 && moved < this.settled);
  }

  /** Forme du moment, hors du corps. */
  shape(): Shape {
    const n = this.at[0].length;
    const out: Shape = { at: new Float64Array(3 * n), u: new Float64Array(3 * n), v: new Float64Array(3 * n) };
    const p = new Float64Array(3);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) p[k] = this.at[k]![i]!;
      this.ground?.push(i, p);
      out.at.set(p, 3 * i);
      out.u.set(this.frame.subarray(6 * i, 6 * i + 3), 3 * i);
      out.v.set(this.frame.subarray(6 * i + 3, 6 * i + 6), 3 * i);
    }
    return out;
  }
}

/** Forme centree sur l'origine, en place. */
export function centred(s: Shape): Shape {
  for (let k = 0; k < 3; k++) {
    let [low, high] = [Infinity, -Infinity];
    for (let i = k; i < s.at.length; i += 3) [low, high] = [Math.min(low, s.at[i]!), Math.max(high, s.at[i]!)];
    for (let i = k; i < s.at.length; i += 3) s.at[i]! -= (low + high) / 2;
  }
  return s;
}

/** Couple de vecteurs unitaires et perpendiculaires le plus proche de (u, v), en place ; a defaut, celui d'avant. */
export function square(m: Float64Array, i: number, before: Float64Array): void {
  const [a, b, c, d, e, f] = [m[i]!, m[i + 1]!, m[i + 2]!, m[i + 3]!, m[i + 4]!, m[i + 5]!];
  const [p, q, r] = [a * a + b * b + c * c, a * d + b * e + c * f, d * d + e * e + f * f];
  // (MtM)^(-1/2), en clair pour une matrice 2 x 2
  const s = Math.sqrt(Math.max(0, p * r - q * q));
  const t = Math.sqrt(p + r + 2 * s);
  if (!(s > 1e-9 * (p + r))) {
    m.set(before.subarray(i, i + 6), i);
    return;
  }
  const [x, y, z] = [(r + s) / (s * t), -q / (s * t), (p + s) / (s * t)];
  m[i] = x * a + y * d;
  m[i + 1] = x * b + y * e;
  m[i + 2] = x * c + y * f;
  m[i + 3] = y * a + z * d;
  m[i + 4] = y * b + z * e;
  m[i + 5] = y * c + z * f;
}
