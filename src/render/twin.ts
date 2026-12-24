// Manche decrite une fois, « a tricoter deux fois » : la seconde est une copie de la premiere, reunie a l'autre emmanchure. Elle n'existe
// que dans le dessin ; ses mailles restent celles de la premiere.

import type { Fabric, Join, Pattern } from '../model/index.ts';
import { roll } from './dress.ts';
import type { Outfit } from './dress.ts';

/** Deux points reunis : [piece, point] de chaque cote. */
export type Seam = readonly [readonly [number, number], readonly [number, number]];

export interface Twinned {
  pattern: Pattern;
  fabrics: Fabric[];
  /** Coutures de la copie. */
  seams: Seam[];
  /** Pour chaque piece, celle du patron qu'elle montre. */
  shows: number[];
}

/** Recul, en mailles, du dos pour un point du devant, et l'inverse. */
const SAME = 2;
/** Les bordures d'emmanchures aussi se font deux fois. */
const SLEEVE = /manch|sleeve|armhole/i;

export function twin(p: Pattern, fabrics: readonly Fabric[], { meshes, offset, start, ties }: Outfit): Twinned | undefined {
  const pieceOf = (i: number): number => offset.reduce((piece, o, j) => (o <= i ? j : piece), 0);
  const place = (piece: number, point: number): [number, number, number] => {
    const i = 3 * (offset[piece]! + point);
    return [start.at[i]!, start.at[i + 1]!, start.at[i + 2]!];
  };
  /** Coutures entre deux pieces, dans les deux sens. */
  const all = ties.flatMap(([a, b]) => {
    const [i, j] = [pieceOf(a), pieceOf(b)];
    const [s, t] = [[i, a - offset[i]!], [j, b - offset[j]!]] as const;
    return i === j ? [] : [[s, t], [t, s]] as Seam[];
  });
  const side = (own: ReadonlySet<number>): number => {
    const xs = all.filter(([a, b]) => own.has(a[0]) && !own.has(b[0])).map(([, b]) => place(...b)[0]);
    const right = xs.filter((x) => x > 0).length / xs.length;
    return right > 0.8 ? 1 : right < 0.2 ? -1 : 0;
  };
  const roots = fabrics.flatMap((f, i) => (SLEEVE.test(f.piece) ? [i] : []));
  // La manche, en une piece ou deux, et ce qui ne tient qu'a elle : bord, poignet
  const own = new Set(roots);
  const large = Math.max(0, ...roots.map((i) => fabrics[i]!.nodes.length));
  for (let size = 0; size < own.size;) {
    size = own.size;
    fabrics.forEach((f, i) => {
      const to = all.filter(([a]) => a[0] === i).map(([, b]) => b[0]);
      if (!own.has(i) && f.nodes.length < large && to.length > 0 && to.every((o) => own.has(o) || o === i)) own.add(i);
    });
  }
  const which = side(own);
  if (which === 0 || own.size === fabrics.length) return undefined;

  const shows = [...fabrics.keys(), ...own];
  const copy = new Map([...own].map((i, j) => [i, fabrics.length + j]));
  const taken = new Set(all.map(([a]) => a.join()));
  const seams: Seam[] = [];
  /** Boucles de depart de la copie, reprises sur le corps. */
  const origins = new Map<string, { piece: number; loop: number }>();
  const join = (s: readonly [number, number], b: readonly [number, number]): void => {
    const f = fabrics[s[0]]!;
    const [from, to] = [meshes[s[0]]!.points[s[1]]?.loop, meshes[b[0]]!.points[b[1]]?.loop];
    if (from !== undefined && f.start.includes(from)) {
      if (to !== undefined && !origins.has(`${s[0]},${from}`)) origins.set(`${s[0]},${from}`, { piece: b[0], loop: to });
    } else seams.push([[copy.get(s[0])!, s[1]], b]);
  };

  let cross = all.filter(([a, b]) => own.has(a[0]) && !own.has(b[0]));
  // Mailles en attente : la copie reprend l'autre groupe, dans le meme ordre
  for (const [i, f] of fabrics.entries()) {
    if (own.has(i)) continue;
    const held = f.nodes.filter((n) => n.st === 'hold').flatMap((n) => n.inputs).map((l) => meshes[i]!.ofLoop[l] ?? -1).filter((q) => q >= 0);
    const free = held.filter((q) => !taken.has(`${i},${q}`) && place(i, q)[0] * which < 0);
    const rank = new Map(held.filter((q) => cross.some(([, b]) => b[0] === i && b[1] === q)).map((q, r) => [q, r]));
    if (rank.size === 0 || rank.size !== free.length) continue;
    for (const [s, b] of cross) if (b[0] === i && rank.has(b[1])) join(s, [i, free[rank.get(b[1])!]!]);
    cross = cross.filter(([, b]) => b[0] !== i || !rank.has(b[1]));
  }
  // Le reste se coud en miroir : la meme hauteur, de l'autre cote de la manche et du corps
  const edges = fabrics.map((f, i) => edge(f, meshes[i]!));
  const near = <T>(list: readonly T[], far: (x: T) => number): T | undefined => {
    let [best, least]: [T | undefined, number] = [undefined, Infinity];
    for (const x of list) {
      const d = far(x);
      if (d < least) [best, least] = [x, d];
    }
    return best;
  };
  const body = edges.flatMap((points, i) => (own.has(i) ? [] : points.flatMap((q) => {
    const at = place(i, q);
    return at[0] * which < 0 ? [{ point: [i, q] as [number, number], at }] : [];
  })));
  const flat = new Map([...own].filter((i) => fabrics[i]!.construction === 'flat').map((i) => {
    const { angle, radius, height } = roll(fabrics[i]!, meshes[i]!, 1);
    return [i, { x: Array.from(angle, (a, q) => a * radius[q]!), height }];
  }));
  /** Dans une manche en rond : le point du bord a la meme hauteur, devant au lieu de derriere. */
  const across = (piece: number, point: number): number | undefined => {
    const [x, y, z] = place(piece, point);
    const depth = meshes[piece]!.points.reduce((sum, _, q) => sum + place(piece, q)[2], 0) / meshes[piece]!.points.length;
    return near(edges[piece]!, (q) => {
      const c = place(piece, q);
      return Math.hypot(c[0] - x, c[1] - y, c[2] + z - 2 * depth);
    });
  };
  const sewn = new Set(cross.map(([, b]) => b[0]));
  for (const [s, b] of cross) {
    const at = place(...b);
    // au cote, devant et dos se touchent : une autre piece deja cousue a cette manche a ses propres points
    const to = near(body, (c) => Math.hypot(c.at[0] + at[0], c.at[1] - at[1], c.at[2] - at[2]) + (c.point[0] !== b[0] && sewn.has(c.point[0]) ? SAME : 0))?.point;
    const f = fabrics[s[0]]!;
    const sheet = flat.get(s[0]);
    const first = f.start.indexOf(meshes[s[0]]!.points[s[1]]?.loop ?? -1);
    const own = sheet ? near(edges[s[0]]!, (q) => Math.hypot(sheet.x[q]! + sheet.x[s[1]]!, sheet.height[q]! - sheet.height[s[1]]!))
      : first < 0 ? across(...s) : meshes[s[0]]!.ofLoop[f.start[f.start.length - 1 - first]!];
    if (to && own !== undefined && own >= 0) join([s[0], own], to);
  }

  const name = (i: number): string => `${fabrics[i]!.piece} (2)`;
  const inside = new Set([...own].map((i) => fabrics[i]!.piece));
  const joins = (p.joins ?? []).filter(({ a, b }) => inside.has(a.of) && inside.has(b.of))
    .map((j): Join => ({ ...j, a: { ...j.a, of: `${j.a.of} (2)` }, b: { ...j.b, of: `${j.b.of} (2)` } }));
  return {
    pattern: { ...p, pieces: shows.map((i, j) => (j < fabrics.length ? p.pieces[i]! : { ...p.pieces[i]!, name: name(i) })), joins: [...(p.joins ?? []), ...joins] },
    fabrics: [...fabrics, ...[...own].map((i): Fabric => {
      const f = fabrics[i]!;
      return { ...f, piece: name(i), loops: f.loops.map((l) => {
        if (!l.origin) return l;
        const { origin, ...bare } = l;
        const within = copy.get(origin.piece);
        const to = within === undefined ? origins.get(`${i},${l.id}`) : { ...origin, piece: within };
        return to ? { ...bare, origin: to } : bare;
      }) };
    })],
    seams, shows,
  };
}

/** Points du bord d'une piece : rien au-dessus ou rien au-dessous, ou bout d'un rang a plat. */
function edge(f: Fabric, { points, links }: Outfit['meshes'][number]): number[] {
  const [up, down] = [new Set<number>(), new Set<number>()];
  for (const { a, b, dy } of links) {
    if (dy === 0) continue;
    up.add(a);
    down.add(b);
  }
  const ends = new Set(f.construction === 'flat' ? f.rows.flatMap((r) => [r.needle?.[0], r.needle?.at(-1)]) : []);
  return points.flatMap((q, i) => (!up.has(i) || !down.has(i) || (q.loop !== undefined && ends.has(q.loop)) ? [i] : []));
}
