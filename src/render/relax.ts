// Positions des points d'un tricot : chaque liaison garde au mieux sa longueur et sa direction au repos, a une rotation
// locale pres (« as rigid as possible », Sorkine et Alexa 2007). On alterne : rotation de chaque point d'apres ses
// liaisons, puis positions par un systeme lineaire creux, toujours le meme (`cholesky.ts`). Les diminutions inclinent ainsi les
// colonnes, les jetes ouvrent des jours et les rangs ondulent sans que rien ne soit dit de particulier pour eux.

import { LaplacianSolver } from './cholesky.ts';
import type { Mesh } from './mesh.ts';

export interface Layout {
  /** Vers la droite et vers le haut, en largeurs de maille ; le plus petit x et le plus petit y sont nuls. */
  x: Float64Array;
  y: Float64Array;
  /** Rotation locale, en radians, sens direct. */
  angle: Float64Array;
  width: number;
  height: number;
}

const ROUNDS = 300;
/** Arret quand aucun point ne bouge plus de tant de mailles en un tour. */
const SETTLED = 0.003;

/** Depart : chaque point a sa place au repos d'apres le premier point deja place auquel il est lie. */
function guess(mesh: Mesh, x: Float64Array, y: Float64Array): void {
  const placed = new Uint8Array(mesh.points.length);
  const links = mesh.links;
  // Les liaisons sont rangees dans l'ordre du tricot : a est toujours avant b.
  let base = 0;
  for (const l of links) {
    if (!placed[l.a]) {
      placed[l.a] = 1;
      y[l.a] = base;
    }
    if (placed[l.b]) continue;
    placed[l.b] = 1;
    x[l.b] = x[l.a]! + l.dx;
    y[l.b] = y[l.a]! + l.dy;
    base = Math.max(base, y[l.b]!);
  }
}

/** Le meme angle, a un nombre entier de tours pres, au plus pres d'un autre. */
function nearest(angle: number, to: number): number {
  return angle + 2 * Math.PI * Math.round((to - angle) / (2 * Math.PI));
}

/** Calcul par tours, pour montrer le tricot des le debut et l'affiner ensuite sans figer la page. */
export class Relaxation {
  done = false;
  private readonly mesh: Mesh;
  private readonly settled: number;
  private readonly system: LaplacianSolver;
  private readonly x: Float64Array;
  private readonly y: Float64Array;
  private readonly angle: Float64Array;
  /** Rotations extrapolees d'apres les deux derniers tours (Nesterov). */
  private readonly ahead: Float64Array;
  private momentum = 1;
  private rounds = 0;

  constructor(mesh: Mesh, settled = SETTLED) {
    const n = mesh.points.length;
    this.mesh = mesh;
    this.settled = settled;
    [this.x, this.y, this.angle, this.ahead] = [new Float64Array(n), new Float64Array(n), new Float64Array(n), new Float64Array(n)];
    guess(mesh, this.x, this.y);
    this.system = new LaplacianSolver(n, mesh.links, this.x, this.y);
  }

  /** Un tour : positions d'apres les rotations, puis rotations d'apres les positions. */
  step(): void {
    const { mesh, x, y, angle, ahead, system } = this;
    const n = x.length;
    const [bx, by, cos, sin] = [new Float64Array(n), new Float64Array(n), new Float64Array(n), new Float64Array(n)];
    for (let i = 0; i < n; i++) {
      cos[i] = Math.cos(ahead[i]!);
      sin[i] = Math.sin(ahead[i]!);
    }
    for (const { a, b, dx, dy } of mesh.links) {
      const [c, s] = [(cos[a]! + cos[b]!) / 2, (sin[a]! + sin[b]!) / 2];
      const [ex, ey] = [c * dx - s * dy, s * dx + c * dy];
      bx[b]! += ex;
      bx[a]! -= ex;
      by[b]! += ey;
      by[a]! -= ey;
    }
    const [ox, oy] = [x.slice(), y.slice()];
    system.solve(bx, x);
    system.solve(by, y);
    let moved = 0;
    for (let i = 0; i < n; i++) moved = Math.max(moved, Math.abs(x[i]! - ox[i]!), Math.abs(y[i]! - oy[i]!));

    cos.fill(0);
    sin.fill(0);
    for (const { a, b, dx, dy } of mesh.links) {
      const [ex, ey] = [x[b]! - x[a]!, y[b]! - y[a]!];
      const [c, s] = [dx * ex + dy * ey, dx * ey - dy * ex];
      cos[a]! += c;
      cos[b]! += c;
      sin[a]! += s;
      sin[b]! += s;
    }
    const change = new Float64Array(n);
    let against = 0;
    for (let i = 0; i < n; i++) {
      const turned = nearest(Math.atan2(sin[i]!, cos[i]!), angle[i]!);
      change[i] = turned - angle[i]!;
      against += (ahead[i]! - turned) * change[i]!;
      angle[i] = turned;
    }
    if (against > 0) this.momentum = 1; // l'elan depasse le but : on repart sans lui
    const t = (1 + Math.sqrt(1 + 4 * this.momentum ** 2)) / 2;
    const push = (this.momentum - 1) / t;
    this.momentum = t;
    for (let i = 0; i < n; i++) ahead[i] = angle[i]! + push * change[i]!;
    this.rounds++;
    this.done = this.rounds >= ROUNDS || (this.rounds > 1 && moved < this.settled);
  }

  layout(): Layout {
    const [x, y] = [this.x.slice(), this.y.slice()];
    if (x.length === 0) return { x, y, angle: this.angle, width: 0, height: 0 };
    const range = (v: Float64Array): [number, number] => [v.reduce((a, b) => Math.min(a, b)), v.reduce((a, b) => Math.max(a, b))];
    const [[left, right], [low, high]] = [range(x), range(y)];
    return { x: x.map((v) => v - left), y: y.map((v) => v - low), angle: this.angle.slice(), width: right - left, height: high - low };
  }
}

export function relax(mesh: Mesh, settled = SETTLED): Layout {
  const r = new Relaxation(mesh, settled);
  while (!r.done) r.step();
  return r.layout();
}
