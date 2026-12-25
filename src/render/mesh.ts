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
/** Point de riz : la maille change d'aspect d'un rang a l'autre et d'une colonne a l'autre. */
const SEED_ROW = 0.54;
/** Une maille glissee tire sur sa colonne. */
const SLIP_ROW = 0.55;
/** Tricot double, deux epaisseurs a la fois : un rang tricote une maille sur deux, le suivant les autres ; il en faut deux par tour. */
const HALF_ROW = ROW / 2;
/** Une maille double aussi : elle part du rang d'en dessous. */
const DOUBLE_ROW = 0.45;
/** Deux colonnes voisines d'aspect different se rapprochent (cotes) ; etirees, elles s'ecartent. */
const RIB = 0.68;
const CLOSED_ROW = 0.45;
/** Un tour qui perd tant de mailles qu'un disque plat n'y suffit pas s'allonge, au plus jusque-la (sommet d'un bonnet). */
const DRAWN_ROW = 1.3;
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

/** `closed` : piece en rond refermee, le fil passe d'un tour au suivant et sous les mailles en attente ; `stretch` : `rowStretch`. */
export function buildMesh(f: Fabric, closed = false, stretch = 1): Mesh {
  const points: MeshPoint[] = [];
  const links: Link[] = [];
  const ofLoop = f.loops.map(() => -1);
  const beside = new Set(f.beside);
  const faces = f.loops.map((l) => faceOf(f, l));

  /** Point precedent du rang et son aspect ; undefined apres une coupure (montage, mailles en attente). */
  let last: { point: number; face: Face; yo: boolean; steady: boolean } | undefined;
  /** -1 : on avance vers la gauche (rang endroit) ; 1 : vers la droite. */
  const place = (p: Omit<MeshPoint, 'dir' | 'before'>, face: Face, dir: 1 | -1): number => {
    const i = points.push({ ...p, dir, ...(last ? { before: last.point } : {}) }) - 1;
    const yo = p.loop !== undefined && f.loops[p.loop]?.kind === 'yarnover';
    const chained = f.nodes[p.node]?.st === 'yobo' || f.nodes[points[last?.point ?? -1]?.node ?? -1]?.st === 'yobo';
    const under = f.loops[f.loops[p.loop ?? -1]?.from[0] ?? -1];
    /** Meme aspect que la maille d'en dessous : une cote ; au point de riz, rien ne se resserre. */
    const steady = !under || !differ(faces[under.id] as Face, face);
    if (last) links.push({ a: last.point, b: i, dx: dir * (chained ? CHAINED : yo || last.yo ? EYELET : differ(last.face, face) && (steady || last.steady) ? RIB : 1), dy: 0 });
    last = { point: i, face, yo, steady };
    return i;
  };

  /** Aspect d'une lisiere, d'apres les deux boucles qui la suivent dans sa colonne : au bord d'une cote, elle en a la largeur. */
  const edge = (one = -1, two = -1): Face => (two >= 0 && faces[one] === faces[two] ? faces[one] as Face : 'plain');
  /** Boucle qui sort de chacune. */
  const above = new Map<number, number>();
  for (const l of f.loops) for (const p of l.from) if (!above.has(p)) above.set(p, l.id);
  for (const id of f.start) {
    const l = f.loops[id];
    const next = above.get(id);
    // Une maille reprise d'une autre piece n'est pas une lisiere
    if (l) ofLoop[id] = place({ node: l.node, loop: id }, l.origin ? 'plain' : edge(next, above.get(next ?? -1)), -1);
  }
  /** Hauteur que demande le tour en cours. */
  let least = 0;
  /** Le rang en cours glisse les mailles que le precedent a tricotees, et tricote les autres. */
  let double = false;
  const slipped = (id: number | undefined): boolean => f.loops[id ?? -1]?.kind === 'slip';
  const work = (n: StitchNode): void => {
    const dir = n.side === 'WS' ? 1 : -1;
    const inputs = n.inputs.filter((l) => !beside.has(l));
    const mid = (k: number): number => (k - 1) / 2;
    n.outputs.forEach((id, j) => {
      const l = f.loops[id] as Loop;
      const face = faces[id] as Face;
      const after = f.loops[id + 1]; // au bord, la voisine est la suivante
      const mixed = differ(last?.face ?? (after && f.nodes[after.node]?.row === n.row ? faces[after.id] as Face : 'plain'), face);
      const i = place({ node: n.id, loop: id }, face, dir);
      ofLoop[id] = i;
      for (const p of parents(l, beside)) {
        const from = ofLoop[p] ?? -1;
        if (from < 0) continue;
        const shift = (j - mid(n.outputs.length)) - (inputs.indexOf(p) - mid(inputs.length));
        const dy = double ? HALF_ROW : l.kind === 'slip' ? SLIP_ROW : l.below ? DOUBLE_ROW : differ(faces[p] as Face, face) ? (mixed ? SEED_ROW : GARTER_ROW) : ROW;
        const kept = l.cross ? CROSSED : l.from.length > 1 ? GATHERED : 1;
        links.push({ a: from, b: i, dx: dir * shift * kept, dy: l.cross ? CABLE_ROW : Math.max(dy, least) });
      }
    });
    if (n.outputs.length > 0) return;
    if (n.st === 'hold') {
      if (!closed) last = undefined;
      return;
    }
    const i = place({ node: n.id }, edge(inputs[0], f.loops[inputs[0] ?? -1]?.from[0]), dir);
    inputs.forEach((p, k) => {
      const from = ofLoop[p] ?? -1;
      if (from >= 0) links.push({ a: from, b: i, dx: -dir * (k - mid(inputs.length)), dy: CLOSED_ROW });
    });
  };
  let turned = false;
  /** Mailles perdues au tour d'avant. */
  let before = 0;
  for (const r of f.rows) {
    if (!r.needle) break; // le calcul s'est arrete dans ce rang
    if (!closed || turned) last = undefined;
    turned = r.turned;
    const lost = closed && !r.turned ? r.nodes.reduce((s, id) => {
      const n = f.nodes[id] as StitchNode;
      return s + (n.outputs.length > 0 ? n.inputs.length - n.outputs.length : 0);
    }, 0) : 0;
    least = lost > 0 ? Math.min(DRAWN_ROW, lost / (2 * Math.PI) - (before > 0 ? 0 : ROW)) : 0; // un tour uni entre deux suffit d'ordinaire
    before = lost;
    const made = r.nodes.flatMap((id) => f.nodes[id]!.outputs.slice(0, 1)).map((id) => f.loops[id] as Loop);
    const swaps = made.filter((l) => slipped(l.id) !== slipped(l.from[0])).length;
    const share = made.filter((l) => slipped(l.id)).length / made.length;
    double = swaps > 0.85 * made.length && share > 0.35 && share < 0.65;
    r.nodes.forEach((id, i) => {
      if (i === r.crossed && !closed) last = undefined; // de l'autre cote du debut du tour
      work(f.nodes[id] as StitchNode);
    });
  }
  if (stretch !== 1) for (const l of links) l.dy *= stretch;
  return { points, links, ofLoop };
}
