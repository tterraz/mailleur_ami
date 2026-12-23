// Qui prend quelle boucle : ce que le dessin a plat et le dessin en volume ont en commun.

import type { Fabric, Loop, StitchNode } from '../model/fabric.ts';
import { faceOf, parents, through } from './mesh.ts';
import type { Mesh, MeshPoint } from './mesh.ts';

export interface Weave {
  /** Boucle -> point tricote qui la prend. */
  taker: ReadonlyMap<number, StitchNode>;
  /** Boucle lachee par la maille double qui la prend : un brin, sans maille ; rend cette maille double. */
  dropped(l: Loop): Loop | undefined;
  /** Vrai si la diminution qui prend cette boucle la met devant les autres. */
  over(loop: number): boolean;
  /** Point suivant sur le fil ; -1 au bout. */
  next: readonly number[];
  /** Mailles envers d'une cote : la colonne se cache au fond, entre deux colonnes endroit. */
  hollow: readonly boolean[];
  /** Points d'ou part une maille, et son decalage vers la droite quand plusieurs sortent de la meme boucle. */
  roots(p: MeshPoint): { from: number[]; shift: number };
}

/** Ecart entre deux mailles tricotees dans la meme boucle. */
const TWINS = 0.3;
/** Une bande de mailles envers plus large que cela reste a la surface. */
const HOLLOW = 3;

export function weave(f: Fabric, { points, ofLoop }: Mesh): Weave {
  const beside = new Set(f.beside);
  const taker = new Map<number, StitchNode>();
  for (const { node } of points) for (const l of f.nodes[node]?.inputs ?? []) taker.set(l, f.nodes[node] as StitchNode);
  const next = points.map(() => -1);
  points.forEach((p, i) => {
    if (p.before !== undefined) next[p.before] = i;
  });
  const faces = points.map((p) => (p.loop === undefined ? 'plain' : faceOf(f, f.loops[p.loop] as Loop)));
  const face = (loop: number | undefined): string => faces[ofLoop[loop ?? -1] ?? -1] ?? 'plain';
  /** Envers dessous et dessus aussi : une colonne, et non les bosses du mousse ou du riz. */
  const column = points.map((p, i) => faces[i] === 'purl' && p.loop !== undefined
    && face(f.loops[p.loop]?.from[0]) !== 'knit' && face(taker.get(p.loop)?.outputs[0]) !== 'knit');
  const hollow = points.map(() => false);
  for (let i = 0; i < points.length; i++) {
    if (!column[i] || faces[points[i]?.before ?? -1] === 'purl') continue;
    const run = [i];
    for (let j = next[i] as number; j >= 0 && faces[j] === 'purl'; j = next[j] as number) run.push(j);
    const edges = [points[i]?.before ?? -1, next[run.at(-1) as number] as number];
    if (run.length <= HOLLOW && edges.some((j) => faces[j] === 'knit')) for (const j of run) hollow[j] = column[j] as boolean;
  }
  return {
    taker,
    next,
    hollow,
    dropped: (l) => {
      const t = f.loops[taker.get(l.id)?.outputs[0] ?? -1];
      return t?.below && through(f, t) !== l.id ? t : undefined;
    },
    over: (loop) => {
      const t = taker.get(loop);
      const lean = t && f.loops[t.outputs[0] ?? -1]?.lean;
      if (!t || !lean || t.inputs.length < 2) return false;
      const k = t.inputs.filter((l) => !beside.has(l)).indexOf(loop);
      const n = t.inputs.length;
      const fromRight = t.side === 'WS' ? n - 1 - k : k;
      return fromRight === (lean === 'right' ? n - 1 : lean === 'left' ? 0 : (n - 1) / 2);
    },
    roots: (p) => {
      const l = p.loop === undefined ? undefined : f.loops[p.loop] as Loop;
      const node = f.nodes[p.node];
      const from = (l ? (l.below ? [through(f, l) ?? -1] : parents(l, beside)) : (node?.inputs ?? [])).map((q) => ofLoop[q] ?? -1).filter((q) => q >= 0);
      const twins = l ? (node?.outputs ?? []).filter((o) => f.loops[o]?.from[0] === l.from[0]) : [];
      const k = p.loop === undefined || twins.length < 2 ? 0 : twins.indexOf(p.loop) - (twins.length - 1) / 2;
      return { from, shift: p.dir * k * TWINS };
    },
  };
}
