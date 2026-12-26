// Grands ouvrages : la forme se cherche d'abord sur des blocs d'environ 3 x 3 mailles, chacun plan et d'un seul repere, puis
// chaque maille s'ajuste a ses voisines. Un pull de 60 000 mailles prend ainsi quelques secondes.

import { Settling, square } from './inflate.ts';
import type { Bond, Ground, Shape } from './inflate.ts';
import type { Link } from './mesh.ts';

/** Etendue d'un bloc, en largeurs de maille. */
const [WIDE, HIGH] = [2.05, 1.5];
/** Ajustement final : nombre de passes, et part du chemin faite a chacune (au-dela, les voisines se renvoient l'ecart). */
const [PASSES, PART] = [24, 0.7];

interface Lumps {
  /** Bloc de chaque point, et sa place dans le bloc, au repos. */
  of: Int32Array;
  x: Float64Array;
  y: Float64Array;
  /** Un point de chaque bloc. */
  seeds: number[];
}

/** Blocs de proche en proche, dans l'ordre du tricot ; les pieces ne se melangent pas (leurs reunions n'ont pas de longueur). */
function lump(n: number, links: readonly Link[]): Lumps {
  const near: [number, number, number][][] = Array.from({ length: n }, () => []);
  for (const { a, b, dx, dy } of links) {
    if (dx === 0 && dy === 0) continue;
    near[a]!.push([b, dx, dy]);
    near[b]!.push([a, -dx, -dy]);
  }
  const [of, x, y] = [new Int32Array(n).fill(-1), new Float64Array(n), new Float64Array(n)];
  const seeds: number[] = [];
  for (let s = 0; s < n; s++) {
    if (of[s] !== -1) continue;
    const own = [s];
    of[s] = seeds.length;
    let [x0, x1, y0, y1] = [0, 0, 0, 0];
    for (let q = 0; q < own.length; q++) {
      const i = own[q]!;
      for (const [j, dx, dy] of near[i]!) {
        const [px, py] = [x[i]! + dx, y[i]! + dy];
        if (of[j] !== -1 || Math.max(x1, px) - Math.min(x0, px) > WIDE || Math.max(y1, py) - Math.min(y0, py) > HIGH) continue;
        [x0, x1, y0, y1] = [Math.min(x0, px), Math.max(x1, px), Math.min(y0, py), Math.max(y1, py)];
        [of[j], x[j], y[j]] = [seeds.length, px, py];
        own.push(j);
      }
    }
    const [mx, my] = [own.reduce((t, i) => t + x[i]!, 0) / own.length, own.reduce((t, i) => t + y[i]!, 0) / own.length];
    for (const i of own) [x[i], y[i]] = [x[i]! - mx, y[i]! - my];
    seeds.push(s);
  }
  return { of, x, y, seeds };
}

/** Liaisons entre blocs : moyenne de celles de leurs mailles. */
function bonds(links: readonly Link[], { of, x, y, seeds }: Lumps): Bond[] {
  const all = new Map<number, Bond & { count: number }>();
  for (const l of links) {
    const [a, b] = [of[l.a]!, of[l.b]!];
    if (a === b) continue;
    // De a vers b : une part dans le repere de chaque bloc
    const [ax, ay, bx, by] = [x[l.a]! + l.dx / 2, y[l.a]! + l.dy / 2, l.dx / 2 - x[l.b]!, l.dy / 2 - y[l.b]!];
    const key = Math.min(a, b) * seeds.length + Math.max(a, b);
    const old = all.get(key);
    if (!old) {
      all.set(key, { a, b, ax, ay, bx, by, count: 1, ...(l.dx === 0 && l.dy === 0 ? { tie: true } : {}) });
      continue;
    }
    old.count++;
    if (old.a === a) [old.ax, old.ay, old.bx, old.by] = [old.ax + ax, old.ay + ay, old.bx + bx, old.by + by];
    else [old.ax, old.ay, old.bx, old.by] = [old.ax - bx, old.ay - by, old.bx - ax, old.by - ay];
  }
  return [...all.values()].map(({ count, ...l }) => ({ ...l, ax: l.ax / count, ay: l.ay / count, bx: l.bx / count, by: l.by / count }));
}

/** Meme emploi que `Settling`, pour un grand ouvrage. */
export class LumpedSettling {
  done = false;
  private readonly links: readonly Link[];
  private readonly lumps: Lumps;
  private readonly rough: Settling;
  private readonly ground: Ground;
  /** Mailles, une fois les blocs en place. */
  private fine: Shape | undefined;
  private passes = 0;

  /** `ground(points, share)` : contact des points donnes, `share` mailles pour chacun. */
  constructor(links: readonly Link[], start: Shape, ground: (points: readonly number[] | undefined, share: number) => Ground,
    stop: { settled: number; most: number }) {
    const n = start.at.length / 3;
    this.links = links;
    this.lumps = lump(n, links);
    const { of, seeds } = this.lumps;
    const m = seeds.length;
    const s: Shape = { at: new Float64Array(3 * m), u: new Float64Array(3 * m), v: new Float64Array(3 * m) };
    const count = new Int32Array(m);
    for (const i of of) count[i]!++;
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) s.at[3 * of[i]! + k]! += start.at[3 * i + k]! / count[of[i]!]!;
    seeds.forEach((i, l) => {
      s.u.set(start.u.subarray(3 * i, 3 * i + 3), 3 * l);
      s.v.set(start.v.subarray(3 * i, 3 * i + 3), 3 * l);
    });
    this.rough = new Settling(bonds(links, this.lumps), s, { ground: ground(seeds, n / m), ...stop });
    this.ground = ground(undefined, 1);
  }

  step(): void {
    if (!this.rough.done) {
      this.rough.step();
      return;
    }
    this.fine ??= this.spread();
    this.adjust(this.fine);
    this.done = ++this.passes >= PASSES;
  }

  shape(): Shape {
    const { fine } = this;
    // Une copie : le dessin d'un moment la recentre, et le calcul continue
    return fine ? { at: fine.at.slice(), u: fine.u.slice(), v: fine.v.slice() } : this.spread();
  }

  /** Mailles a leur place dans leur bloc. */
  private spread(): Shape {
    const { of, x, y } = this.lumps;
    const n = of.length;
    const s = this.rough.shape();
    const out: Shape = { at: new Float64Array(3 * n), u: new Float64Array(3 * n), v: new Float64Array(3 * n) };
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) {
        const q = 3 * of[i]! + k;
        [out.u[3 * i + k], out.v[3 * i + k]] = [s.u[q]!, s.v[q]!];
        out.at[3 * i + k] = s.at[q]! + x[i]! * s.u[q]! + y[i]! * s.v[q]!;
      }
    }
    return out;
  }

  /** Une passe : repere de chaque maille d'apres ses voisines, puis place moyenne qu'elles lui donnent. */
  private adjust({ at, u, v }: Shape): void {
    const { links, ground } = this;
    const n = at.length / 3;
    const [frame, before] = [new Float64Array(6 * n), new Float64Array(6 * n)];
    const [sum, count] = [new Float64Array(3 * n), new Int32Array(n)];
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) [before[6 * i + k], before[6 * i + 3 + k]] = [u[3 * i + k]!, v[3 * i + k]!];
    for (const { a, b, dx, dy } of links) {
      for (let k = 0; k < 3; k++) {
        const e = at[3 * b + k]! - at[3 * a + k]!;
        frame[6 * a + k]! += dx * e;
        frame[6 * b + k]! += dx * e;
        frame[6 * a + 3 + k]! += dy * e;
        frame[6 * b + 3 + k]! += dy * e;
      }
    }
    for (let i = 0; i < n; i++) {
      square(frame, 6 * i, before);
      for (let k = 0; k < 3; k++) [u[3 * i + k], v[3 * i + k]] = [frame[6 * i + k]!, frame[6 * i + 3 + k]!];
    }
    for (const { a, b, dx, dy } of links) {
      count[a]!++;
      count[b]!++;
      for (let k = 0; k < 3; k++) {
        const [p, q] = [3 * a + k, 3 * b + k];
        const e = at[q]! - at[p]! - (dx * (u[p]! + u[q]!) + dy * (v[p]! + v[q]!)) / 2;
        sum[p]! += e;
        sum[q]! -= e;
      }
    }
    const p = new Float64Array(3);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) p[k] = at[3 * i + k]! + (PART * sum[3 * i + k]!) / Math.max(1, count[i]!);
      ground.push(i, p);
      at.set(p, 3 * i);
    }
  }
}
