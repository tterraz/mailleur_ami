// Brin de chaque maille : pieds, jambes et tete d'une boucle, en courbes de Bezier rangees par couches, du dos vers le
// dessus. Maille endroit : les jambes sortent devant la tete de la boucle d'en dessous (V), les pieds passent derriere ses
// jambes ; maille envers : l'inverse, on voit la tete et les pieds (bosses). Une boucle est donc coupee la ou elle change de
// couche ; ses morceaux ont la meme teinte, sauf ceux du dos, dont le raccord est cache sous un autre brin.

import type { Fabric, Loop, StitchNode } from '../model/fabric.ts';
import { faceOf, parents, through } from './mesh.ts';
import type { Mesh } from './mesh.ts';
import type { Layout } from './relax.ts';

/** Partie du brin. */
export type Part = 'foot' | 'leg' | 'head' | 'float' | 'chain';

/** Couches, du dos vers le dessus. */
export const LAYER = {
  floatBehind: 0,
  /** Brins au dos : pieds des mailles endroit entre deux colonnes, jambes des mailles envers. */
  deep: 1,
  /** Bouts de ces brins qu'on voit dans la boucle d'en dessous. */
  under: 2,
  head: 3, headOver: 4,
  leg: 5, legOver: 6,
  /** Pieds des mailles envers. */
  bump: 7,
  /** Mailles de devant d'une torsade, une couche par maille. */
  cable: 8,
  front: 9,
} as const;

/** Courbe cubique : depart, deux points de controle, arrivee (x, y), y vers le haut. */
export type Curve = readonly [number, number, number, number, number, number, number, number];

export interface Strand {
  curve: Curve;
  part: Part;
  layer: number;
  yarn?: string;
  node: number;
}

/** Place d'une maille : de sa base (tete de la boucle d'en dessous) a sa tete. */
export interface Spot {
  node: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  purl: boolean;
  /** Boucle encore ouverte, ou jete : on voit au travers. */
  open: boolean;
  yarn?: string;
}

export interface Drawing {
  strands: Strand[];
  spots: Spot[];
  width: number;
  height: number;
}

/** Diametre du brin, en largeurs de maille. */
export const THICKNESS = 0.28;
/** Fil de recuperation : couleur a lui, qui n'est pas un fil du patron. */
export const WASTE = '#waste';

const NECK = 0.09;
const SHOULDER = 0.35;
const HEAD = 0.2;
/** Bout du fil au bord, depuis le milieu de la maille. */
const EDGE = 0.42;
const FOOT = 0.17;
/** Un jete n'a pas de jambes a lui : son brin passe d'une voisine a l'autre au-dessus du jour. */
const YARN_OVER = 0.5;
/** Une diminution resserre les tetes qu'elle prend ensemble : part de leur ecart qui reste. */
const GATHER = 0.6;
const MARGIN = 1.2;
/**
 * Morceaux d'une boucle : milieu du pied, part de la jambe envers cachee sous la tete d'en dessous, haut de la jambe
 * endroit (il plonge avec la tete derriere la maille du dessus), recouvrement.
 */
const HALF = 0.5;
const HIDDEN = 0.3;
const TOP = 0.72;
const JOINT = 0.04;

interface P {
  x: number;
  y: number;
}

/** Repere d'une maille : `u` le long du rang (vers la droite), `v` vers le haut. */
class Frame {
  private readonly c: number;
  private readonly s: number;
  constructor(angle: number) {
    this.c = Math.cos(angle);
    this.s = Math.sin(angle);
  }
  at(p: P, u: number, v: number): P {
    return { x: p.x + u * this.c - v * this.s, y: p.y + u * this.s + v * this.c };
  }
}

function curve(a: P, b: P, c: P, d: P): Curve {
  return [a.x, a.y, b.x, b.y, c.x, c.y, d.x, d.y];
}

function mid(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Morceau de courbe entre deux parametres (de Casteljau). */
function slice(c: Curve, t0: number, t1: number): Curve {
  const point = (u: number, v: number, w: number): [number, number] => {
    const axis = (k: 0 | 1): number => {
      const [p0, p1, p2, p3] = [c[k], c[k + 2] as number, c[k + 4] as number, c[k + 6] as number];
      const [a, b, d] = [mid(p0, p1, u), mid(p1, p2, u), mid(p2, p3, u)];
      return mid(mid(a, b, v), mid(b, d, v), w);
    };
    return [axis(0), axis(1)];
  };
  return [...point(t0, t0, t0), ...point(t0, t0, t1), ...point(t0, t1, t1), ...point(t1, t1, t1)];
}

export function drawYarn(f: Fabric, mesh: Mesh, layout: Layout): Drawing {
  const beside = new Set(f.beside);
  const strands: Strand[] = [];
  const spots: Spot[] = [];
  const { points, ofLoop } = mesh;
  const where = (i: number): P => ({ x: (layout.x[i] ?? 0) + MARGIN, y: (layout.y[i] ?? 0) + MARGIN });
  const angle = (i: number): number => layout.angle[i] ?? 0;
  /** Boucle -> point tricote qui la prend. */
  const taker = new Map<number, StitchNode>();
  for (const { node } of points) for (const l of f.nodes[node]?.inputs ?? []) taker.set(l, f.nodes[node] as StitchNode);

  /** Boucle lachee par la maille double qui la prend : un brin, sans maille. */
  const dropped = (l: Loop): Loop | undefined => {
    const t = f.loops[taker.get(l.id)?.outputs[0] ?? -1];
    return t?.below && through(f, t) !== l.id ? t : undefined;
  };

  // Base de chaque point : la ou il traverse les boucles qu'il prend.
  const base = points.map((p, i): P => {
    const l = p.loop === undefined ? undefined : f.loops[p.loop] as Loop;
    const from = (l ? (l.below ? [through(f, l) ?? -1] : parents(l, beside)) : (f.nodes[p.node]?.inputs ?? [])).map((q) => ofLoop[q] ?? -1).filter((q) => q >= 0);
    if (from.length === 0) return new Frame(angle(i)).at(where(i), 0, -0.7);
    const sum = from.map(where).reduce((a, b) => ({ x: a.x + b.x, y: a.y + b.y }));
    const mean = { x: sum.x / from.length, y: sum.y / from.length };
    // Plusieurs mailles dans une : cote a cote dans la meme boucle
    const twins = l ? (f.nodes[p.node]?.outputs ?? []).filter((o) => f.loops[o]?.from[0] === l.from[0]) : [];
    const k = p.loop === undefined ? 0 : twins.indexOf(p.loop) - (twins.length - 1) / 2;
    return twins.length > 1 ? new Frame(angle(i)).at(mean, p.dir * k * 0.3, 0) : mean;
  });
  /** Pied d'une maille dans sa colonne : une torsade prend ses boucles ailleurs, mais le fil du rang suit les colonnes. */
  const seat = points.map((p, i): P => (p.loop !== undefined && f.loops[p.loop]?.cross
    ? new Frame(angle(i)).at(where(i), 0, -0.7) : p.loop !== undefined && f.loops[p.loop]?.below
      ? where(ofLoop[f.loops[p.loop]?.from[0] ?? -1] ?? i) : base[i] as P));
  /** Tete dessinee d'une boucle : resserree par la diminution qui la prend. */
  const head = (i: number, loop: number): P => {
    const at = where(i);
    const t = taker.get(loop);
    const together = t?.outputs.length === 1 ? parents(f.loops[t.outputs[0] as number] as Loop, beside) : [];
    if (!t || together.length < 2) return at;
    const to = base[ofLoop[t.outputs[0] as number] ?? -1];
    return to ? { x: to.x + GATHER * (at.x - to.x), y: to.y + GATHER * (at.y - to.y) } : at;
  };
  /** Vrai si la diminution qui prend cette boucle la met devant les autres. */
  const over = (loop: number): boolean => {
    const t = taker.get(loop);
    const lean = t && f.loops[t.outputs[0] ?? -1]?.lean;
    if (!t || !lean || t.inputs.length < 2) return false;
    const k = t.inputs.filter((l) => !beside.has(l)).indexOf(loop);
    const n = t.inputs.length;
    const fromRight = t.side === 'WS' ? n - 1 - k : k;
    return fromRight === (lean === 'right' ? n - 1 : lean === 'left' ? 0 : (n - 1) / 2);
  };

  const next = points.map(() => -1);
  points.forEach((p, i) => {
    if (p.before !== undefined) next[p.before] = i;
  });

  points.forEach((p, i) => {
    const n = f.nodes[p.node] as StitchNode;
    const at = where(i);
    const b = base[i] as P;
    const fr = new Frame(angle(i));
    const loop = p.loop === undefined ? undefined : f.loops[p.loop] as Loop;
    const yarn = n.st === 'waste' ? WASTE : loop?.yarn ?? (loop ? undefined : n.yarn ?? f.loops[n.inputs[0] ?? -1]?.yarn);
    const color = yarn === undefined ? {} : { yarn };
    const add = (part: Part, layer: number, c: Curve): void => {
      strands.push({ curve: c, part, layer, node: p.node, ...color });
    };
    spots.push({ node: p.node, x0: b.x, y0: b.y, x1: at.x, y1: at.y, purl: loop !== undefined && faceOf(f, loop) === 'purl',
      open: loop !== undefined && (loop.kind === 'yarnover' || !taker.has(loop.id)), ...color });
    const [before, after] = [p.before ?? -1, next[i] as number];
    const [left, right] = p.dir === -1 ? [after, before] : [before, after];
    /** Milieu du fil entre deux mailles voisines ; au bord, il s'arrete a une demi-maille. */
    const between = (j: number, side: 1 | -1): P => {
      const [o, own] = [seat[j], seat[i] as P];
      return o ? new Frame((angle(i) + angle(j)) / 2).at({ x: (own.x + o.x) / 2, y: (own.y + o.y) / 2 }, 0, -FOOT) : fr.at(own, side * EDGE, -FOOT);
    };

    // Lisiere : le fil remonte du dernier point du rang d'avant.
    const last = points[i - 1];
    if (before < 0 && last && last.dir !== p.dir && f.nodes[last.node]?.row === n.row - 1 && f.construction === 'flat') {
      const out = -p.dir;
      const [a, z] = [new Frame(angle(i - 1)).at(seat[i - 1] as P, out * EDGE, -FOOT), fr.at(seat[i] as P, out * EDGE, -FOOT)];
      if (Math.hypot(z.x - a.x, z.y - a.y) < 1.5) add('foot', LAYER.deep, curve(a, fr.at(a, out * 0.22, 0.05), fr.at(z, out * 0.22, -0.05), z));
    }

    if (loop?.kind === 'slip') {
      // La boucle est dessinee avec celle d'en dessous ; ici, le fil qui passe derriere ou devant
      const front = loop.yarnSide !== undefined && (loop.yarnSide === 'front') === (n.side === 'RS');
      const [a, z] = [between(left, -1), between(right, 1)];
      const c = f.loops[ofLoopNear(points, before, after)]?.yarn;
      strands.push({ curve: curve(a, fr.at(a, 0.3, 0), fr.at(z, -0.3, 0), z), part: 'float',
        layer: front ? LAYER.front : LAYER.floatBehind, node: p.node, ...(c === undefined ? {} : { yarn: c }) });
      return;
    }

    const double = loop && dropped(loop);
    if (double) {
      // Derriere une maille endroit ; devant une maille envers, dont on voit les pieds
      const [a, z] = [between(left, -1), between(right, 1)];
      add('float', faceOf(f, double) === 'knit' ? LAYER.deep : LAYER.bump, curve(a, fr.at(a, 0.3, 0.2), fr.at(z, -0.3, 0.2), z));
      return;
    }

    // Une boucle glissee aux rangs suivants s'allonge jusqu'a son dernier point.
    let [end, top] = [p.loop, i];
    for (let t = end === undefined ? undefined : taker.get(end); t; t = taker.get(end as number)) {
      const up = t.outputs[0];
      if (up === undefined || f.loops[up]?.kind !== 'slip') break;
      [end, top] = [up, ofLoop[up] as number];
    }
    const h = end === undefined ? at : head(top, end);
    const fh = new Frame(angle(top));
    const face = loop ? faceOf(f, loop) : 'knit';
    const cable = loop?.cross;
    const yo = loop?.kind === 'yarnover' || n.st === 'yobo';
    const open = yo ? YARN_OVER : NECK;
    const cross = loop?.twisted === true ? -1 : 1;
    const isOver = end !== undefined && over(end);
    const purl = face === 'purl';
    /** Mailles de devant d'une torsade : la premiere prise passe dessus. */
    const rank = loop ? 0.9 * (1 - (n.outputs.indexOf(loop.id) + 1) / (n.outputs.length + 1)) : 0;
    const tall = Math.hypot(h.x - b.x, h.y - b.y);

    for (const side of [-1, 1] as const) {
      const neck = fr.at(b, side * open * cross, 0);
      const foot = between(side === -1 ? left : right, side);
      const down = curve(foot, fr.at(foot, -side * 0.2, 0), fr.at(neck, side * cross * 0.04, -FOOT * 0.9), neck);
      const shoulder = fh.at(h, side * SHOULDER, 0.02);
      const lean = { x: h.x - b.x, y: h.y - b.y };
      const up = cable ? curve(neck, { x: neck.x + lean.x * 0.15, y: neck.y + lean.y * 0.4 },
        { x: shoulder.x - lean.x * 0.15, y: shoulder.y - lean.y * 0.4 }, shoulder)
        : curve(neck, fr.at(neck, side * cross * 0.05, tall * 0.25), fh.at(shoulder, 0, -tall * 0.35), shoulder);
      if (yo) {
        add('foot', LAYER.deep, down);
        add('leg', LAYER.deep, up);
      } else if (purl) {
        // Pieds devant, puis la jambe passe sous la tete d'en dessous
        add('foot', cable ? LAYER.under : LAYER.bump, down);
        add('leg', LAYER.under, slice(up, 0, HIDDEN));
        add('leg', LAYER.deep, slice(up, HIDDEN - JOINT, 1));
      } else {
        // Le pied passe sous la jambe d'en dessous : la teinte du dos s'arrete la
        add('foot', LAYER.deep, slice(down, 0, HALF + JOINT));
        add('foot', LAYER.under, slice(down, HALF, 1));
        add('leg', isOver ? LAYER.headOver : LAYER.head, slice(up, TOP, 1));
        add('leg', cable === 'front' ? LAYER.cable + rank : isOver ? LAYER.legOver : LAYER.leg, slice(up, 0, TOP + JOINT));
      }
    }
    if (loop) {
      const [l, r] = [fh.at(h, -SHOULDER, 0.02), fh.at(h, SHOULDER, 0.02)];
      add('head', isOver ? LAYER.headOver : LAYER.head, curve(l, fh.at(l, 0, HEAD * 1.3), fh.at(r, 0, HEAD * 1.3), r));
    } else {
      // Maille rabattue : chainette couchee sur la voisine
      const to = after >= 0 ? where(after) : fr.at(at, p.dir * 0.7, 0);
      for (const s of [-1, 1]) {
        const [a, z] = [fr.at(at, 0, 0.02), fr.at(to, p.dir * 0.15, 0.02)];
        add('chain', LAYER.front, curve(a, fr.at(a, p.dir * 0.2, s * 0.24), fr.at(z, -p.dir * 0.2, s * 0.24), z));
      }
    }
  });
  return { strands, spots, width: layout.width + 2 * MARGIN, height: layout.height + 2 * MARGIN };
}

/** Boucle d'un voisin du rang qui n'est pas glissee : le fil du rang est le sien. */
function ofLoopNear(points: Mesh['points'], before: number, after: number): number {
  return points[before]?.loop ?? points[after]?.loop ?? -1;
}
