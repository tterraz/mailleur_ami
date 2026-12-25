// Fil de chaque maille dans l'espace : la ligne du milieu du brin, qui passe vraiment devant ou derriere les autres. Maille
// endroit : les jambes sortent devant la tete de la boucle d'en dessous, les pieds restent derriere ; maille envers : l'inverse.

import type { Fabric, Loop, StitchNode } from '../model/fabric.ts';
import type { Shape } from './inflate.ts';
import { faceOf, parents } from './mesh.ts';
import type { Mesh } from './mesh.ts';
import { WASTE } from './yarn.ts';
import { weave } from './weave.ts';

/** Lignes du fil. Chacune est encadree de deux points « hors ligne » : quatre points a la suite donnent un segment et ses voisins. */
export interface Tubes {
  /** x, y, z, puis ombre (0 : au creux, 1 : en relief) ; -1 pour un point hors ligne. */
  at: Float32Array;
  /** Direction vers l'endroit du tricot. */
  normal: Float32Array;
  /** Maille de chaque point (rang dans `patches`). */
  patch: Uint32Array;
}

/** Place d'une maille sur la surface du tricot. */
export interface Patch {
  /** Rang de la piece, quand tout l'ouvrage est montre. */
  piece?: number;
  node: number;
  purl: boolean;
  /** Boucle encore ouverte, ou jete : on voit au travers. */
  open: boolean;
  yarn?: string;
  /** Tricot double : fil de la maille de l'autre face (`twofold`). */
  other?: string;
}

export interface Volume {
  tubes: Tubes;
  patches: Patch[];
  /** Quatre coins par maille (bas gauche, bas droit, haut gauche, haut droit, vus de l'endroit), trois nombres par coin. */
  corners: Float32Array;
  /** Direction vers l'endroit, une par maille. */
  normal: Float32Array;
  /** Rayon d'une boule autour de l'origine qui contient tout. */
  radius: number;
}

/** Ecart du fil a la surface, devant et derriere, en largeurs de maille. */
const DEPTH = 0.14;
const NECK = 0.09;
const SHOULDER = 0.34;
const HEAD = 0.2;
const FOOT = 0.17;
/** Bosse (tete tournee vers l'endroit) : large, couchee, en relief ; les jambes de la maille endroit s'effacent dessous. */
const BUMP = { shoulder: 0.42, fall: -0.07, head: 0.21, depth: 1.5, leg: 0.1 };
/** Pied d'une maille envers a cote d'une maille endroit : il ressort devant dans sa colonne et ferme le bas de la bosse. */
const GRAIN = { u: 0.26, v: -0.24, depth: 1.7 };
/** Entre deux mailles envers, l'arc du bas descend plus : il s'emboite dans l'arc du haut du rang d'en dessous. */
const PURL_FOOT = 0.34;
/** Colonne envers d'une cote : enfoncee d'autant, et plus sombre. */
const HOLLOW = { depth: 0.34, dark: 0.7 };
const EDGE = 0.42;
const YARN_OVER = 0.45;
/** Part de leur ecart que gardent les tetes prises ensemble. */
const GATHER = 0.6;
/** Points tires de chaque troncon de la ligne : plus fins sur un petit ouvrage. */
const SMOOTH = (n: number): number => (n < 12000 ? 4 : 2);

type V = [number, number, number];

/**
 * `onward` : boucles que prend une autre piece, et l'aspect de la maille qui les y prend (1 : endroit, -1 : envers).
 * `apart` : points dont le pied ne se relie pas a la maille d'en dessous, rabattue de l'autre cote (`brim.ts`).
 * `joined` : les pieces sont reunies ; une maille reprise d'une autre piece n'est dessinee qu'avec elle.
 */
export function drawVolume(f: Fabric, mesh: Mesh, shape: Shape, joined = false, onward: ReadonlyMap<number, 1 | -1> = new Map(),
  apart: ReadonlySet<number> = new Set()): Volume {
  const { points, ofLoop } = mesh;
  const { taker, dropped, over, next, roots, hollow } = weave(f, mesh);
  const beside = new Set(f.beside);
  const n = points.length;
  const get = (m: Float64Array, i: number): V => [m[3 * i]!, m[3 * i + 1]!, m[3 * i + 2]!];
  const where = points.map((_, i) => get(shape.at, i));
  const us = points.map((_, i) => get(shape.u, i));
  const vs = points.map((_, i) => get(shape.v, i));
  const ws = us.map(([a, b, c], i): V => {
    const [x, y, z] = vs[i]!;
    return [b * z - c * y, c * x - a * z, a * y - b * x];
  });
  /** Depuis p, dans le repere de la maille i. */
  const from = (p: V, i: number, u: number, v: number, w: number): V => {
    const [a, b, c] = [us[i]!, vs[i]!, ws[i]!];
    return [p[0] + a[0] * u + b[0] * v + c[0] * w, p[1] + a[1] * u + b[1] * v + c[1] * w, p[2] + a[2] * u + b[2] * v + c[2] * w];
  };
  const mean = (...ps: V[]): V => [0, 1, 2].map((k) => ps.reduce((s, p) => s + p[k]!, 0) / ps.length) as V;

  const loops = points.map((p) => (p.loop === undefined ? undefined : f.loops[p.loop] as Loop));
  /** 1 : maille endroit vue du dehors ; -1 : envers. */
  const face = loops.map((l) => (l && faceOf(f, l) === 'purl' ? -1 : 1));
  // La colonne entiere recule : la maille et la boucle qu'elle prend
  hollow.forEach((h, i) => {
    if (h) where[i] = from(where[i]!, i, 0, 0, -HOLLOW.depth);
  });
  const base = points.map((p, i): V => {
    const { from: below, shift } = roots(p);
    if (below.length === 0 || apart.has(i)) return from(where[i]!, i, 0, -0.7, 0);
    return from(mean(...below.map((q) => where[q]!)), i, shift, 0, 0);
  });
  const seat = points.map((_, i): V => {
    const l = loops[i];
    if (l?.cross) return from(where[i]!, i, 0, -0.7, 0);
    return l?.below ? where[ofLoop[l.from[0] ?? -1] ?? i] ?? base[i]! : base[i]!;
  });
  /** Tete d'une boucle, resserree par la diminution qui la prend. */
  const head = (i: number, loop: number): V => {
    const t = taker.get(loop);
    const together = t?.outputs.length === 1 ? parents(f.loops[t.outputs[0] as number] as Loop, beside) : [];
    const to = together.length < 2 ? undefined : base[ofLoop[t?.outputs[0] as number] ?? -1];
    return to ? [0, 1, 2].map((k) => to[k]! + GATHER * (where[i]![k]! - to[k]!)) as V : where[i]!;
  };

  const out: { at: number[]; normal: number[]; patch: number[] } = { at: [], normal: [], patch: [] };
  /** Ligne lisse par ces points (Catmull-Rom) ; `lit` : relief de chacun, de -1 (dos) a 1 (devant). */
  const fine = SMOOTH(n);
  const line = (i: number, ps: readonly V[], lit: readonly number[]): void => {
    const w = ws[i]!;
    const put = (p: V, shade: number): void => {
      out.at.push(p[0], p[1], p[2], shade < 0 || !hollow[i] ? shade : Math.max(0, shade - HOLLOW.dark * 0.5));
      out.normal.push(w[0], w[1], w[2]);
      out.patch.push(i);
    };
    put(ps[0]!, -1);
    for (let k = 0; k + 1 < ps.length; k++) {
      const [a, b, c, d] = [ps[Math.max(0, k - 1)]!, ps[k]!, ps[k + 1]!, ps[Math.min(ps.length - 1, k + 2)]!];
      for (let s = 0; s < fine; s++) {
        const t = s / fine;
        const at = (q: 0 | 1 | 2): number => b[q] + 0.5 * t * (c[q] - a[q] + t * (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q] + t * (3 * (b[q] - c[q]) + d[q] - a[q])));
        put([at(0), at(1), at(2)], 0.5 + 0.5 * (lit[k]! + t * (lit[k + 1]! - lit[k]!)));
      }
    }
    const end = ps.length - 1;
    put(ps[end]!, 0.5 + 0.5 * lit[end]!);
    put(ps[end]!, -1);
  };

  const patches = points.map((p, i): Patch => {
    const node = f.nodes[p.node] as StitchNode;
    const l = loops[i];
    const yarn = node.st === 'waste' ? WASTE : l?.yarn ?? (l ? undefined : node.yarn ?? f.loops[node.inputs[0] ?? -1]?.yarn);
    return { node: p.node, purl: face[i] === -1, open: l !== undefined && (l.kind === 'yarnover' || !(taker.has(l.id) || onward.has(l.id))), ...(yarn === undefined ? {} : { yarn }) };
  });

  const corners = new Float32Array(12 * n);
  points.forEach((p, i) => {
    const node = f.nodes[p.node] as StitchNode;
    const l = loops[i];
    const [before, after] = [p.before ?? -1, next[i]!];
    const [left, right] = p.dir === -1 ? [after, before] : [before, after];
    const [b, at, g] = [base[i]!, where[i]!, face[i]!];

    // Boucle deja dessinee avec sa piece, ou fil de recuperation parti
    if (joined && (node.st === 'take' || node.st === 'waste')) {
      for (let q = 0; q < 4; q++) corners.set(at, 12 * i + 3 * q);
      return;
    }
    // Surface : les bords se touchent d'une maille a l'autre
    ([[left, -1], [right, 1]] as const).forEach(([j, side], k) => {
      const [low, high] = j >= 0 ? [mean(base[i]!, base[j]!), mean(at, where[j]!)] : [from(b, i, side * 0.5, 0, 0), from(at, i, side * 0.5, 0, 0)];
      corners.set(low, 12 * i + 3 * k);
      corners.set(high, 12 * i + 6 + 3 * k);
    });

    /** Milieu du fil entre deux voisines ; `deep` : ecart a la surface d'une maille endroit. */
    const between = (j: number, side: 1 | -1, deep: number): V => (j >= 0
      ? from(mean(seat[i]!, seat[j]!), i, 0, g + face[j]! === -2 ? -PURL_FOOT : -FOOT, (-deep * (g + face[j]!)) / 2) : from(seat[i]!, i, side * EDGE, -FOOT, -deep * g));

    if (l?.kind === 'slip') {
      // La boucle est dessinee avec celle d'en dessous ; ici, le fil qui passe derriere ou devant
      const front = l.yarnSide !== undefined && (l.yarnSide === 'front') === (node.side === 'RS') ? 1 : -1;
      const w = 2.2 * DEPTH * front;
      line(i, [between(left, -1, DEPTH), from(mean(b, at), i, -0.2, -0.1, w), from(mean(b, at), i, 0.2, -0.1, w), between(right, 1, DEPTH)], [-1, front, front, -1]);
      return;
    }
    const double = l && dropped(l);
    if (double) {
      const w = -2 * DEPTH * (faceOf(f, double) === 'purl' ? -1 : 1);
      line(i, [between(left, -1, DEPTH), from(at, i, -0.15, 0, w), from(at, i, 0.15, 0, w), between(right, 1, DEPTH)], [-1, -1, -1, -1]);
      return;
    }
    if (!l) {
      // Maille rabattue : chainette couchee sur la voisine
      const to = after >= 0 ? where[after]! : from(at, i, p.dir * 0.7, 0, 0);
      const mid = mean(at, to);
      const top = 1.2 * DEPTH;
      line(i, [from(b, i, -NECK, 0, 0), from(at, i, -0.1, -0.1, top), from(mid, i, 0, -0.2, top), from(to, i, p.dir * 0.12, 0, DEPTH), from(mid, i, 0, 0.2, top),
        from(at, i, 0.1, 0.1, top), from(b, i, NECK, 0, 0)], [0, 1, 1, 0.4, 1, 1, 0]);
      return;
    }

    // Une boucle glissee aux rangs suivants s'allonge jusqu'a son dernier point.
    let [end, top] = [l.id, i];
    for (let t = taker.get(end); t; t = taker.get(end)) {
      const up = t.outputs[0];
      if (up === undefined || f.loops[up]?.kind !== 'slip' || (ofLoop[up] ?? -1) < 0) break;
      [end, top] = [up, ofLoop[up] as number];
    }
    const h = head(top, end);
    // La maille du dessus sort devant cette tete (endroit) ou derriere (envers)
    const above = taker.get(end)?.outputs[0];
    const up = above === undefined ? onward.get(end) ?? 0 : face[ofLoop[above] ?? -1] ?? 1;
    const lift = (l.cross ? 2.4 * DEPTH * (l.cross === 'front' ? 1 : -1) : 0) + (over(end) ? 1.6 * DEPTH : 0);
    if (l.kind === 'yarnover') {
      line(i, [between(left, -1, DEPTH), from(b, i, -YARN_OVER, 0.1, -DEPTH), from(h, i, -SHOULDER, 0, -DEPTH * up / 2), from(h, i, 0, HEAD, -DEPTH * up),
        from(h, i, SHOULDER, 0, -DEPTH * up / 2), from(b, i, YARN_OVER, 0.1, -DEPTH), between(right, 1, DEPTH)], [-1, -0.6, 0, 0, 0, -0.6, -1]);
      return;
    }
    const open = NECK * (l.twisted ? -1 : 1);
    const bump = up === -1 && !l.cross;
    const [wide, high, out] = bump ? [BUMP.shoulder, BUMP.head, BUMP.depth] : [SHOULDER, HEAD, 1];
    const sunk = bump && g === 1 ? BUMP.leg : 1;
    const grain = g === -1 && !l.cross && !l.twisted;
    const leg = (side: 1 | -1): V[] => {
      const mid = [0, 1, 2].map((k) => b[k]! + 0.45 * (h[k]! - b[k]!)) as V;
      return [between(side === -1 ? left : right, side, 1.4 * DEPTH), ...(grain ? [from(b, i, side * GRAIN.u, GRAIN.v, GRAIN.depth * DEPTH)] : []), from(b, i, side * open, -0.02, grain ? 0.6 * DEPTH : 0), from(mid, i, side * 0.2, 0, DEPTH * g * sunk + lift),
        from(h, top, side * wide, bump ? BUMP.fall : 0, bump ? DEPTH * out * 0.7 + lift / 2 : (DEPTH * (g - up)) / 2 + lift / 2)];
    };
    line(i, [...leg(-1), from(h, top, 0, high, -DEPTH * up * out + lift / 2), ...leg(1).reverse()],
      ((ends: number[]) => [...ends, ...(bump ? [0.8, 1, 0.8] : [(g - up) / 2, -up, (g - up) / 2]), ...ends.reverse()])(
        [...(grain ? [0.4, 0.9, 0.5] : bump ? [-g, -0.3] : [-g, 0]), bump ? g * sunk - 0.3 : g]));
  });

  let radius = 0;
  for (let i = 0; i < corners.length; i += 3) radius = Math.max(radius, Math.hypot(corners[i]!, corners[i + 1]!, corners[i + 2]!));
  return { tubes: { at: Float32Array.from(out.at), normal: Float32Array.from(out.normal), patch: Uint32Array.from(out.patch) },
    patches, corners, normal: Float32Array.from(ws.flat()), radius: radius + 0.5 };
}

/** Pieces d'un ouvrage dessinees ensemble. */
export function gather(all: readonly Volume[]): Volume {
  const total = (size: (v: Volume) => number): number => all.reduce((s, v) => s + size(v), 0);
  const floats = (of: (v: Volume) => Float32Array): Float32Array => {
    const out = new Float32Array(total((v) => of(v).length));
    let at = 0;
    for (const v of all) {
      out.set(of(v), at);
      at += of(v).length;
    }
    return out;
  };
  const patch = new Uint32Array(total((v) => v.tubes.patch.length));
  let [at, first] = [0, 0];
  for (const v of all) {
    v.tubes.patch.forEach((p, i) => (patch[at + i] = first + p));
    at += v.tubes.patch.length;
    first += v.patches.length;
  }
  return { tubes: { at: floats((v) => v.tubes.at), normal: floats((v) => v.tubes.normal), patch }, patches: all.flatMap((v, piece) => v.patches.map((p) => ({ ...p, piece }))),
    corners: floats((v) => v.corners), normal: floats((v) => v.normal), radius: Math.max(0, ...all.map((v) => v.radius)) };
}
