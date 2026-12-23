// Systeme lineaire du tricot : laplacien d'un graphe presque plan, factorise une fois (Cholesky creux) puis resolu autant
// de fois qu'il faut. La numerotation par dissection emboitee (le graphe est coupe en deux par une ligne de points,
// numerotee en dernier, et ainsi de suite) garde le facteur creux.

export interface Edge {
  a: number;
  b: number;
}

/** Voisins ranges par point : ceux de i sont `to[start[i]]` a `to[start[i + 1] - 1]`. */
interface Graph {
  start: Int32Array;
  to: Int32Array;
}

function graph(n: number, edges: readonly Edge[]): Graph {
  const start = new Int32Array(n + 1);
  for (const { a, b } of edges) {
    start[a + 1]!++;
    start[b + 1]!++;
  }
  for (let i = 0; i < n; i++) start[i + 1]! += start[i]!;
  const to = new Int32Array(edges.length * 2);
  const next = start.slice();
  for (const { a, b } of edges) {
    to[next[a]!++] = b;
    to[next[b]!++] = a;
  }
  return { start, to };
}

/** Un point par morceau du graphe : sa place est fixee, sans quoi le systeme n'a pas de solution unique. */
function anchors(n: number, g: Graph): number[] {
  const seen = new Uint8Array(n);
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    if (seen[i]) continue;
    out.push(i);
    seen[i] = 1;
    const stack = [i];
    for (let p = stack.pop(); p !== undefined; p = stack.pop()) {
      for (let k = g.start[p]!; k < g.start[p + 1]!; k++) {
        const q = g.to[k]!;
        if (!seen[q]) {
          seen[q] = 1;
          stack.push(q);
        }
      }
    }
  }
  return out;
}

const SMALL = 24;

/** Ordre d'elimination, d'apres une place approchee des points. */
function dissection(n: number, g: Graph, x: Float64Array, y: Float64Array): Int32Array {
  const order = new Int32Array(n);
  let end = n;
  const part = new Int32Array(n); // moitie du point dans la coupe en cours
  let mark = 0;
  const cut = (ids: number[]): void => {
    if (ids.length <= SMALL) {
      for (const i of ids) order[--end] = i;
      return;
    }
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const i of ids) {
      [x0, x1, y0, y1] = [Math.min(x0, x[i]!), Math.max(x1, x[i]!), Math.min(y0, y[i]!), Math.max(y1, y[i]!)];
    }
    const v = x1 - x0 > y1 - y0 ? x : y;
    ids.sort((a, b) => v[a]! - v[b]! || a - b);
    const half = ids.length >> 1;
    const right = ids.slice(half);
    mark++;
    for (const i of right) part[i] = mark;
    const left: number[] = [];
    for (const i of ids.slice(0, half)) {
      let touches = false;
      for (let k = g.start[i]!; k < g.start[i + 1]! && !touches; k++) touches = part[g.to[k]!] === mark;
      if (touches) order[--end] = i;
      else left.push(i);
    }
    cut(right);
    cut(left);
  };
  cut(Array.from({ length: n }, (_, i) => i));
  return order;
}

/** Laplacien factorise. `x`, `y` : places approchees, pour la numerotation seulement. */
export class LaplacianSolver {
  private readonly n: number;
  private readonly order: Int32Array;
  private readonly anchors: readonly number[];
  // Facteur L par colonnes, la diagonale en tete de chaque colonne.
  private readonly start: Int32Array;
  private readonly row: Int32Array;
  private readonly value: Float64Array;
  private readonly work: Float64Array;
  private work3: Float64Array | undefined;

  /** `hold` : raideur qui retient chaque point ; le systeme n'a alors besoin d'aucun point fixe. */
  constructor(n: number, edges: readonly Edge[], x: Float64Array, y: Float64Array, hold = 0) {
    const g = graph(n, edges);
    this.n = n;
    this.anchors = hold > 0 ? [] : anchors(n, g);
    this.order = dissection(n, g, x, y);
    this.work = new Float64Array(n);
    const rank = new Int32Array(n);
    this.order.forEach((p, k) => (rank[p] = k));
    const diagonal = new Float64Array(n);
    for (let i = 0; i < n; i++) diagonal[i] = g.start[i + 1]! - g.start[i]! + hold;
    for (const i of this.anchors) diagonal[i]!++;

    // Arbre d'elimination, puis place de chaque colonne
    const parent = new Int32Array(n).fill(-1);
    const root = new Int32Array(n).fill(-1);
    for (let k = 0; k < n; k++) {
      const p = this.order[k]!;
      for (let e = g.start[p]!; e < g.start[p + 1]!; e++) {
        for (let i = rank[g.to[e]!]!; i !== -1 && i < k;) {
          const up = root[i]!;
          root[i] = k;
          if (up === -1) parent[i] = k;
          i = up;
        }
      }
    }
    const seen = new Int32Array(n).fill(-1);
    const stack = new Int32Array(n);
    /** Colonnes non nulles de la ligne k, dans l'ordre d'elimination : de `stack[rend]` a la fin. */
    const reach = (k: number): number => {
      let top = n;
      seen[k] = k;
      const p = this.order[k]!;
      for (let e = g.start[p]!; e < g.start[p + 1]!; e++) {
        let i = rank[g.to[e]!]!;
        if (i > k) continue;
        let len = 0;
        for (; seen[i] !== k; i = parent[i]!) {
          stack[len++] = i;
          seen[i] = k;
        }
        while (len > 0) stack[--top] = stack[--len]!;
      }
      return top;
    };
    const size = new Int32Array(n).fill(1);
    for (let k = 0; k < n; k++) for (let t = reach(k); t < n; t++) size[stack[t]!]!++;
    this.start = new Int32Array(n + 1);
    for (let k = 0; k < n; k++) this.start[k + 1] = this.start[k]! + size[k]!;
    this.row = new Int32Array(this.start[n]!);
    this.value = new Float64Array(this.start[n]!);

    // Factorisation ligne par ligne
    seen.fill(-1);
    const next = this.start.slice(0, n);
    const w = this.work;
    const { start, row, value } = this;
    for (let k = 0; k < n; k++) {
      const top = reach(k);
      const p = this.order[k]!;
      for (let e = g.start[p]!; e < g.start[p + 1]!; e++) {
        const i = rank[g.to[e]!]!;
        if (i < k) w[i]! -= 1;
      }
      let d = diagonal[p]!;
      for (let t = top; t < n; t++) {
        const i = stack[t]!;
        const l = w[i]! / value[start[i]!]!;
        w[i] = 0;
        for (let q = start[i]! + 1; q < next[i]!; q++) w[row[q]!]! -= value[q]! * l;
        d -= l * l;
        const q = next[i]!++;
        row[q] = k;
        value[q] = l;
      }
      const q = next[k]!++;
      row[q] = k;
      value[q] = Math.sqrt(d);
    }
  }

  /** Resout L v = b (b de somme nulle sur chaque morceau) ; dans `v`, les points fixes gardent leur place. */
  solve(b: Float64Array, v: Float64Array): void {
    const { n, order, start, row, value, work: w } = this;
    for (let k = 0; k < n; k++) w[k] = b[order[k]!]!;
    // Point fixe : l'equation v = place ajoutee a la sienne ; la somme nulle de b la rend exacte.
    const held = new Map(this.anchors.map((i) => [i, v[i]!]));
    if (held.size > 0) for (let k = 0; k < n; k++) w[k]! += held.get(order[k]!) ?? 0;
    for (let k = 0; k < n; k++) {
      const t = (w[k]! /= value[start[k]!]!);
      for (let q = start[k]! + 1; q < start[k + 1]!; q++) w[row[q]!]! -= value[q]! * t;
    }
    for (let k = n - 1; k >= 0; k--) {
      let t = w[k]!;
      for (let q = start[k]! + 1; q < start[k + 1]!; q++) t -= value[q]! * w[row[q]!]!;
      w[k] = t / value[start[k]!]!;
    }
    for (let k = 0; k < n; k++) v[order[k]!] = w[k]!;
    w.fill(0);
  }

  /** Resout pour trois seconds membres d'un seul parcours du facteur. */
  solve3(b: readonly [Float64Array, Float64Array, Float64Array], v: readonly [Float64Array, Float64Array, Float64Array]): void {
    const { n, order, start, row, value } = this;
    const w = (this.work3 ??= new Float64Array(3 * n));
    const held = new Map(this.anchors.map((i) => [i, [v[0][i]!, v[1][i]!, v[2][i]!]]));
    for (let k = 0; k < n; k++) {
      const p = order[k]!;
      const h = held.size > 0 ? held.get(p) : undefined;
      for (let q = 0; q < 3; q++) w[3 * k + q] = b[q]![p]! + (h?.[q] ?? 0);
    }
    for (let k = 0; k < n; k++) {
      const d = value[start[k]!]!;
      const [x, y, z] = [w[3 * k]! / d, w[3 * k + 1]! / d, w[3 * k + 2]! / d];
      [w[3 * k], w[3 * k + 1], w[3 * k + 2]] = [x, y, z];
      for (let q = start[k]! + 1, end = start[k + 1]!; q < end; q++) {
        const [r, l] = [3 * row[q]!, value[q]!];
        w[r]! -= l * x;
        w[r + 1]! -= l * y;
        w[r + 2]! -= l * z;
      }
    }
    for (let k = n - 1; k >= 0; k--) {
      let [x, y, z] = [w[3 * k]!, w[3 * k + 1]!, w[3 * k + 2]!];
      for (let q = start[k]! + 1, end = start[k + 1]!; q < end; q++) {
        const [r, l] = [3 * row[q]!, value[q]!];
        x -= l * w[r]!;
        y -= l * w[r + 1]!;
        z -= l * w[r + 2]!;
      }
      const d = value[start[k]!]!;
      [w[3 * k], w[3 * k + 1], w[3 * k + 2]] = [x / d, y / d, z / d];
    }
    for (let k = 0; k < n; k++) for (let q = 0; q < 3; q++) v[q]![order[k]!] = w[3 * k + q]!;
  }

  /** Termes non nuls du facteur. */
  get size(): number {
    return this.value.length;
  }
}
