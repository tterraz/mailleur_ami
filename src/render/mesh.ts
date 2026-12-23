// Tricot en points et liaisons : un point par boucle (sa tete) et par maille rabattue, relie a ses voisines du rang et
// aux boucles qu'il consomme. Chaque liaison porte le vecteur qu'elle aurait dans un tricot sans contrainte, vu de
// l'endroit (x vers la droite, y vers le haut, unite = largeur d'une maille de jersey) ; `relax` en tire les positions.

import type { Fabric, Loop, StitchNode } from '../model/fabric.ts';

export interface MeshPoint {
  node: number;
  /** Boucle ; absente pour une maille rabattue. */
  loop?: number;
  /** Point precedent dans le meme rang, relie par le fil. */
  before?: number;
  /** Sens du travail vu de l'endroit : -1 vers la gauche, 1 vers la droite. */
  dir: 1 | -1;
}

export interface Link {
  a: number;
  b: number;
  /** De a vers b, au repos. */
  dx: number;
  dy: number;
}

export interface Mesh {
  points: MeshPoint[];
  links: Link[];
  /** Point de chaque boucle ; -1 pour une boucle non montree (maille d'un bord tricotee a cote, rang en erreur). */
  ofLoop: number[];
}

/** Aspect d'une boucle vue de l'endroit : V de la maille endroit, bosse de la maille envers, ou ni l'un ni l'autre. */
export type Face = 'knit' | 'purl' | 'plain';

/** Hauteur d'un rang de jersey ; dix centimetres font d'ordinaire 22 mailles et 30 rangs. */
const ROW = 0.73;
/** Un rang de point mousse : autant de cotes que de mailles dans un carre, deux rangs par cote. */
const GARTER_ROW = 0.5;
/** Une maille glissee tire sur sa colonne. */
const SLIP_ROW = 0.55;
/** Une maille double aussi : elle part du rang d'en dessous. */
const DOUBLE_ROW = 0.45;
/** Deux mailles voisines d'aspect different se rapprochent (cotes) ; etirees, elles s'ecartent. */
const RIB = 0.85;
const CLOSED_ROW = 0.45;
/** Torsade : le croisement tire les mailles l'une vers l'autre (part de l'ecart gardee) et allonge le rang. */
const CROSSED = 0.6;
const CABLE_ROW = 0.95;
/** Une diminution tire vers elle les mailles qu'elle prend (part de l'ecart gardee) ; un jete prend cette largeur. */
const GATHERED = 0.6;
const EYELET = 1.25;
/** Un jete rabattu ajoute une maille a la chainette du bord, serree contre ses voisines. */
const CHAINED = 0.45;

export function faceOf(f: Fabric, l: Loop): Face {
  let root = l;
  while (root.kind === 'slip') {
    const p = f.loops[root.from[0] ?? -1];
    if (!p) return 'plain';
    root = p;
  }
  if (root.kind !== 'knit' && root.kind !== 'purl') return 'plain';
  return (root.kind === 'knit') === (f.nodes[root.node]?.side !== 'WS') ? 'knit' : 'purl';
}

function differ(a: Face, b: Face): boolean {
  return a !== 'plain' && b !== 'plain' && a !== b;
}

/** Parentes d'une boucle sur le tricot meme, sans les mailles d'un bord tricotees avec elle. */
export function parents(l: Loop, beside: ReadonlySet<number>): number[] {
  return l.from.filter((p) => !beside.has(p));
}

/** Boucle que traverse une maille ; une maille double saute celle qu'elle fait lacher. */
export function through(f: Fabric, l: Loop): number | undefined {
  const p = f.loops[l.from[0] ?? -1];
  return p && l.below && p.from.length === 1 && p.kind !== 'slip' ? through(f, p) : p?.id;
}

export function buildMesh(f: Fabric): Mesh {
  const points: MeshPoint[] = [];
  const links: Link[] = [];
  const ofLoop = f.loops.map(() => -1);
  const beside = new Set(f.beside);
  const faces = f.loops.map((l) => faceOf(f, l));

  /** Point precedent du rang et son aspect ; undefined apres une coupure (montage, mailles en attente). */
  let last: { point: number; face: Face; yo: boolean } | undefined;
  /** -1 : on avance vers la gauche (rang endroit) ; 1 : vers la droite. */
  const place = (p: Omit<MeshPoint, 'dir' | 'before'>, face: Face, dir: 1 | -1): number => {
    const i = points.push({ ...p, dir, ...(last ? { before: last.point } : {}) }) - 1;
    const yo = p.loop !== undefined && f.loops[p.loop]?.kind === 'yarnover';
    const chained = f.nodes[p.node]?.st === 'yobo' || f.nodes[points[last?.point ?? -1]?.node ?? -1]?.st === 'yobo';
    if (last) links.push({ a: last.point, b: i, dx: dir * (chained ? CHAINED : yo || last.yo ? EYELET : differ(last.face, face) ? RIB : 1), dy: 0 });
    last = { point: i, face, yo };
    return i;
  };

  for (const id of f.start) {
    const node = f.loops[id]?.node;
    if (node !== undefined) ofLoop[id] = place({ node, loop: id }, 'plain', -1);
  }
  const work = (n: StitchNode): void => {
    const dir = n.side === 'WS' ? 1 : -1;
    const inputs = n.inputs.filter((l) => !beside.has(l));
    const mid = (k: number): number => (k - 1) / 2;
    n.outputs.forEach((id, j) => {
      const l = f.loops[id] as Loop;
      const face = faces[id] as Face;
      const i = place({ node: n.id, loop: id }, face, dir);
      ofLoop[id] = i;
      for (const p of parents(l, beside)) {
        const from = ofLoop[p] ?? -1;
        if (from < 0) continue;
        const shift = (j - mid(n.outputs.length)) - (inputs.indexOf(p) - mid(inputs.length));
        const dy = l.kind === 'slip' ? SLIP_ROW : l.below ? DOUBLE_ROW : differ(faces[p] as Face, face) ? GARTER_ROW : ROW;
        const kept = l.cross ? CROSSED : l.from.length > 1 ? GATHERED : 1;
        links.push({ a: from, b: i, dx: dir * shift * kept, dy: l.cross ? CABLE_ROW : dy });
      }
    });
    if (n.outputs.length > 0) return;
    if (n.st === 'hold') {
      last = undefined;
      return;
    }
    const i = place({ node: n.id }, 'plain', dir);
    inputs.forEach((p, k) => {
      const from = ofLoop[p] ?? -1;
      if (from >= 0) links.push({ a: from, b: i, dx: -dir * (k - mid(inputs.length)), dy: CLOSED_ROW });
    });
  };
  for (const r of f.rows) {
    if (!r.needle) break; // le calcul s'est arrete dans ce rang
    last = undefined;
    r.nodes.forEach((id, i) => {
      if (i === r.crossed) last = undefined; // de l'autre cote du debut du tour
      work(f.nodes[id] as StitchNode);
    });
  }
  return { points, links, ofLoop };
}
