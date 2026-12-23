// Bibliotheque des points : chaque point consomme des boucles de l'aiguille gauche et en produit sur
// l'aiguille droite. Les indices de `from` designent les boucles consommees, dans l'ordre du travail.

export type LoopKind = 'knit' | 'purl' | 'yarnover' | 'slip' | 'castOn' | 'pickup';
export type Lean = 'left' | 'right' | 'center';
export type Category = 'base' | 'increase' | 'decrease' | 'slip' | 'cable' | 'edge' | 'marker';

/** Boucle produite par un point. */
export interface Output {
  /** Boucles consommees traversees (knit, purl) ou portees (slip) ; vide pour un jete, un montage. */
  readonly from: readonly number[];
  readonly kind: LoopKind;
  /** Tricotee par le brin arriere (maille torse). */
  readonly twisted?: boolean;
  /** Maille double : tricotee dans la maille d'en dessous ; la boucle consommee est lachee et reste en brin derriere elle. */
  readonly below?: boolean;
  /** Sens d'une diminution ou d'une augmentation, vu sur l'endroit quand le point est fait sur l'endroit. */
  readonly lean?: Lean;
  /** Torsade : boucle qui passe devant ou derriere. */
  readonly cross?: 'front' | 'back';
  /** Maille glissee : fil devant ou derriere le travail ; absent : fil du cote envers du tricot. */
  readonly yarnSide?: 'front' | 'back';
}

export interface Names {
  readonly abbr: string;
  readonly name: string;
}

export interface StitchDef {
  readonly id: string;
  readonly category: Category;
  readonly consumes: number;
  readonly outputs: readonly Output[];
  /** Mailles du bord en attente a cote (`Piece.beside`), prises apres les boucles de l'aiguille. */
  readonly beside?: number;
  /** Rabattage : les boucles consommees sont fermees, sans boucle produite. */
  readonly closes?: boolean;
  /** Point a faire sur l'envers pour le meme aspect sur l'endroit (diagrammes a plat). */
  readonly wsEquivalent?: string;
  readonly fr: Names;
  readonly en: Names;
}

const K: Output = { from: [0], kind: 'knit' };
const P: Output = { from: [0], kind: 'purl' };

function def(d: StitchDef): StitchDef {
  return d;
}

const BASE: readonly StitchDef[] = [
  def({ id: 'jssk', category: 'decrease', consumes: 1, beside: 1, outputs: [{ from: [0, 1], kind: 'knit', lean: 'left' }],
    fr: { abbr: 'ss + bord', name: 'surjet simple avec une maille du bord' },
    en: { abbr: 'ssk + edge', name: 'ssk with one edge stitch' } }),
  def({ id: 'jk2tog', category: 'decrease', consumes: 1, beside: 1, outputs: [{ from: [0, 1], kind: 'knit', lean: 'right' }],
    fr: { abbr: '2 ens. + bord', name: '2 mailles ensemble, dont une du bord' },
    en: { abbr: 'k2tog + edge', name: 'k2tog with one edge stitch' } }),
  def({ id: 'jbo', category: 'edge', consumes: 1, beside: 1, outputs: [], closes: true,
    fr: { abbr: 'rab. + bord', name: 'maille rabattue avec une maille du bord' },
    en: { abbr: 'BO + edge', name: 'bind off with one edge stitch' } }),
  def({ id: 'k', category: 'base', consumes: 1, outputs: [K], wsEquivalent: 'p',
    fr: { abbr: 'end.', name: 'maille endroit' }, en: { abbr: 'k', name: 'knit' } }),
  def({ id: 'p', category: 'base', consumes: 1, outputs: [P], wsEquivalent: 'k',
    fr: { abbr: 'env.', name: 'maille envers' }, en: { abbr: 'p', name: 'purl' } }),
  def({ id: 'ktbl', category: 'base', consumes: 1, outputs: [{ ...K, twisted: true }], wsEquivalent: 'ptbl',
    fr: { abbr: 'end. torse', name: 'maille endroit torse' },
    en: { abbr: 'k tbl', name: 'knit through back loop' } }),
  def({ id: 'ptbl', category: 'base', consumes: 1, outputs: [{ ...P, twisted: true }], wsEquivalent: 'ktbl',
    fr: { abbr: 'env. torse', name: 'maille envers torse' },
    en: { abbr: 'p tbl', name: 'purl through back loop' } }),
  def({ id: 'k1b', category: 'base', consumes: 1, outputs: [{ ...K, below: true }], wsEquivalent: 'p1b',
    fr: { abbr: 'end. double', name: 'maille endroit double, piquée dans la maille du rang d\'en dessous' },
    en: { abbr: 'k1 below', name: 'knit into the stitch below' } }),
  def({ id: 'p1b', category: 'base', consumes: 1, outputs: [{ ...P, below: true }], wsEquivalent: 'k1b',
    fr: { abbr: 'env. double', name: 'maille envers double, piquée dans la maille du rang d\'en dessous' },
    en: { abbr: 'p1 below', name: 'purl into the stitch below' } }),

  def({ id: 'yo', category: 'increase', consumes: 0, outputs: [{ from: [], kind: 'yarnover' }], wsEquivalent: 'yo',
    fr: { abbr: 'jeté', name: 'jeté' }, en: { abbr: 'yo', name: 'yarn over' } }),
  def({ id: 'kfb', category: 'increase', consumes: 1, outputs: [K, { ...K, twisted: true }],
    fr: { abbr: '2 m. dans 1', name: '1 m. endroit puis 1 m. endroit torse dans la même maille' },
    en: { abbr: 'kfb', name: 'knit front and back' } }),
  def({ id: 'pfb', category: 'increase', consumes: 1, outputs: [P, { ...P, twisted: true }],
    fr: { abbr: '2 m. env. dans 1', name: '1 m. envers puis 1 m. envers torse dans la même maille' },
    en: { abbr: 'pfb', name: 'purl front and back' } }),
  def({ id: 'kpk', category: 'increase', consumes: 1, outputs: [K, P, K], wsEquivalent: 'pkp',
    fr: { abbr: '3 m. dans 1', name: '1 m. endroit, 1 m. envers, 1 m. endroit dans la même maille' },
    en: { abbr: 'kpk', name: 'knit 1, purl 1, knit 1 in the same stitch' } }),
  def({ id: 'pkp', category: 'increase', consumes: 1, outputs: [P, K, P], wsEquivalent: 'kpk',
    fr: { abbr: '3 m. dans 1 env.', name: '1 m. envers, 1 m. endroit, 1 m. envers dans la même maille' },
    en: { abbr: 'pkp', name: 'purl 1, knit 1, purl 1 in the same stitch' } }),
  def({ id: 'm1l', category: 'increase', consumes: 0,
    outputs: [{ from: [], kind: 'knit', twisted: true, lean: 'left' }],
    fr: { abbr: 'augm. g.', name: 'augmentation intercalaire inclinée à gauche' },
    en: { abbr: 'M1L', name: 'make one left' } }),
  def({ id: 'm1r', category: 'increase', consumes: 0,
    outputs: [{ from: [], kind: 'knit', twisted: true, lean: 'right' }],
    fr: { abbr: 'augm. d.', name: 'augmentation intercalaire inclinée à droite' },
    en: { abbr: 'M1R', name: 'make one right' } }),
  def({ id: 'm1p', category: 'increase', consumes: 0, outputs: [{ from: [], kind: 'purl', twisted: true }],
    fr: { abbr: 'augm. env.', name: 'augmentation intercalaire envers' },
    en: { abbr: 'M1P', name: 'make one purlwise' } }),

  // Augmentations levees : maille neuve tricotee dans une maille deux rangs plus bas
  def({ id: 'lli', category: 'increase', consumes: 0, outputs: [{ from: [], kind: 'knit', lean: 'left' }], wsEquivalent: 'llip',
    fr: { abbr: 'augm. levée g.', name: 'augmentation levée inclinée à gauche' },
    en: { abbr: 'LLI', name: 'left lifted increase' } }),
  def({ id: 'lri', category: 'increase', consumes: 0, outputs: [{ from: [], kind: 'knit', lean: 'right' }], wsEquivalent: 'lrip',
    fr: { abbr: 'augm. levée d.', name: 'augmentation levée inclinée à droite' },
    en: { abbr: 'RLI', name: 'right lifted increase' } }),
  def({ id: 'llip', category: 'increase', consumes: 0, outputs: [{ from: [], kind: 'purl', lean: 'left' }], wsEquivalent: 'lli',
    fr: { abbr: 'augm. levée g. env.', name: 'augmentation levée inclinée à gauche, à l\'envers' },
    en: { abbr: 'LLIp', name: 'left lifted increase, purled' } }),
  def({ id: 'lrip', category: 'increase', consumes: 0, outputs: [{ from: [], kind: 'purl', lean: 'right' }], wsEquivalent: 'lri',
    fr: { abbr: 'augm. levée d. env.', name: 'augmentation levée inclinée à droite, à l\'envers' },
    en: { abbr: 'RLIp', name: 'right lifted increase, purled' } }),

  def({ id: 'k2tog', category: 'decrease', consumes: 2, outputs: [{ from: [0, 1], kind: 'knit', lean: 'right' }],
    wsEquivalent: 'p2tog',
    fr: { abbr: '2 m. ens. end.', name: '2 mailles ensemble à l\'endroit' },
    en: { abbr: 'k2tog', name: 'knit two together' } }),
  def({ id: 'ssk', category: 'decrease', consumes: 2, outputs: [{ from: [0, 1], kind: 'knit', lean: 'left' }],
    wsEquivalent: 'ssp',
    fr: { abbr: 'surjet simple', name: 'surjet simple' },
    en: { abbr: 'ssk', name: 'slip, slip, knit' } }),
  def({ id: 'p2tog', category: 'decrease', consumes: 2, outputs: [{ from: [0, 1], kind: 'purl', lean: 'right' }],
    wsEquivalent: 'k2tog',
    fr: { abbr: '2 m. ens. env.', name: '2 mailles ensemble à l\'envers' },
    en: { abbr: 'p2tog', name: 'purl two together' } }),
  def({ id: 'ssp', category: 'decrease', consumes: 2, outputs: [{ from: [0, 1], kind: 'purl', lean: 'left' }],
    wsEquivalent: 'ssk',
    fr: { abbr: '2 m. ens. env. torse', name: '2 mailles ensemble à l\'envers torse' },
    en: { abbr: 'ssp', name: 'slip, slip, purl' } }),
  def({ id: 'k3tog', category: 'decrease', consumes: 3, outputs: [{ from: [0, 1, 2], kind: 'knit', lean: 'right' }],
    wsEquivalent: 'p3tog',
    fr: { abbr: '3 m. ens. end.', name: '3 mailles ensemble à l\'endroit' },
    en: { abbr: 'k3tog', name: 'knit three together' } }),
  def({ id: 'p3tog', category: 'decrease', consumes: 3, outputs: [{ from: [0, 1, 2], kind: 'purl', lean: 'right' }],
    wsEquivalent: 'k3tog',
    fr: { abbr: '3 m. ens. env.', name: '3 mailles ensemble à l\'envers' },
    en: { abbr: 'p3tog', name: 'purl three together' } }),
  def({ id: 'sk2p', category: 'decrease', consumes: 3, outputs: [{ from: [0, 1, 2], kind: 'knit', lean: 'left' }],
    fr: { abbr: 'surjet double', name: 'surjet double' },
    en: { abbr: 'sk2p', name: 'slip 1, knit 2 together, pass slipped stitch over' } }),
  def({ id: 's2kp', category: 'decrease', consumes: 3, outputs: [{ from: [0, 1, 2], kind: 'knit', lean: 'center' }],
    fr: { abbr: 'surjet double central', name: 'surjet double central' },
    en: { abbr: 's2kp', name: 'slip 2, knit 1, pass slipped stitches over' } }),

  def({ id: 'sl', category: 'slip', consumes: 1, outputs: [{ from: [0], kind: 'slip' }], wsEquivalent: 'sl',
    fr: { abbr: 'gl.', name: 'glisser 1 maille à l\'envers, fil côté envers du tricot' },
    en: { abbr: 'sl1', name: 'slip 1 purlwise with yarn on the wrong side' } }),
  def({ id: 'sl-wyib', category: 'slip', consumes: 1, outputs: [{ from: [0], kind: 'slip', yarnSide: 'back' }],
    wsEquivalent: 'sl-wyif',
    fr: { abbr: 'gl. fil derr.', name: 'glisser 1 maille, fil derrière' },
    en: { abbr: 'sl1 wyib', name: 'slip 1 with yarn in back' } }),
  def({ id: 'sl-wyif', category: 'slip', consumes: 1, outputs: [{ from: [0], kind: 'slip', yarnSide: 'front' }],
    wsEquivalent: 'sl-wyib',
    fr: { abbr: 'gl. fil dev.', name: 'glisser 1 maille, fil devant' },
    en: { abbr: 'sl1 wyif', name: 'slip 1 with yarn in front' } }),

  def({ id: 'co', category: 'edge', consumes: 0, outputs: [{ from: [], kind: 'castOn' }],
    fr: { abbr: 'monter', name: 'monter 1 maille' }, en: { abbr: 'CO', name: 'cast on' } }),
  def({ id: 'bo', category: 'edge', consumes: 1, outputs: [], closes: true,
    fr: { abbr: 'rab.', name: 'rabattre 1 maille' }, en: { abbr: 'BO', name: 'bind off' } }),
  // Rabattage souple ou ajoure : une maille de chainette de plus, sans boucle prise ni laissee.
  def({ id: 'yobo', category: 'edge', consumes: 0, outputs: [], closes: true, wsEquivalent: 'yobo',
    fr: { abbr: 'jeté rab.', name: 'jeté, rabattu aussitôt' }, en: { abbr: 'yo-BO', name: 'yarn over, then bind it off' } }),
  // Fil de recuperation : la maille est tricotee avec ce fil, puis de nouveau avec le fil du rang (ouverture a venir).
  def({ id: 'waste', category: 'edge', consumes: 1, outputs: [K],
    fr: { abbr: 'fil récup.', name: 'maille endroit avec un fil de récupération, puis de nouveau avec le fil du rang' },
    en: { abbr: 'waste k', name: 'knit with waste yarn, then knit again with the working yarn' } }),
  def({ id: 'hold', category: 'edge', consumes: 1, outputs: [],
    fr: { abbr: 'attente', name: 'mettre 1 maille en attente' }, en: { abbr: 'hold', name: 'put 1 stitch on hold' } }),
  // Marqueurs : ni boucle consommee ni produite ; un marqueur se tient entre deux boucles de l'aiguille.
  def({ id: 'pm', category: 'marker', consumes: 0, outputs: [], wsEquivalent: 'pm',
    fr: { abbr: 'placer 1 marqueur', name: 'placer un marqueur' }, en: { abbr: 'pm', name: 'place marker' } }),
  def({ id: 'sm', category: 'marker', consumes: 0, outputs: [], wsEquivalent: 'sm',
    fr: { abbr: 'glisser le marqueur', name: 'glisser le marqueur' }, en: { abbr: 'sm', name: 'slip marker' } }),
  def({ id: 'rm', category: 'marker', consumes: 0, outputs: [], wsEquivalent: 'rm',
    fr: { abbr: 'retirer le marqueur', name: 'retirer le marqueur' }, en: { abbr: 'rm', name: 'remove marker' } }),
  def({ id: 'pu', category: 'edge', consumes: 0, outputs: [{ from: [], kind: 'pickup' }],
    fr: { abbr: 'relever', name: 'relever 1 maille' }, en: { abbr: 'PU', name: 'pick up and knit' } }),
];

const LIBRARY = new Map<string, StitchDef>(BASE.map((d) => [d.id, d]));

// Torsades, notation du Craft Yarn Council : « a/b LC » = a mailles croisent devant vers la gauche par-dessus
// b mailles ; « a/b RC » = a mailles croisent devant vers la droite. LPC, RPC : mailles du dessous a l'envers.
const CABLE = /^([1-6])\/([1-6])(LC|RC|LPC|RPC)$/;

function range(start: number, n: number): number[] {
  return Array.from({ length: n }, (_, i) => start + i);
}

function cable(id: string): StitchDef | undefined {
  const m = CABLE.exec(id);
  if (!m) return undefined;
  const a = Number(m[1]);
  const b = Number(m[2]);
  const type = m[3] as 'LC' | 'RC' | 'LPC' | 'RPC';
  const under: LoopKind = type === 'LPC' || type === 'RPC' ? 'purl' : 'knit';
  const left = type === 'LC' || type === 'LPC';
  // LC : a mailles glissees sur l'aiguille a torsade devant, b tricotees, puis les a.
  // RC : b mailles glissees derriere, a tricotees, puis les b.
  const outputs: Output[] = left
    ? [...range(a, b).map((i): Output => ({ from: [i], kind: under, cross: 'back' })),
       ...range(0, a).map((i): Output => ({ from: [i], kind: 'knit', cross: 'front' }))]
    : [...range(b, a).map((i): Output => ({ from: [i], kind: 'knit', cross: 'front' })),
       ...range(0, b).map((i): Output => ({ from: [i], kind: under, cross: 'back' }))];
  const sens = left ? 'gauche' : 'droite';
  const envers = under === 'purl' ? ', fond envers' : '';
  return {
    id, category: 'cable', consumes: a + b, outputs,
    fr: { abbr: `tors. ${a}/${b} ${left ? 'g.' : 'd.'}${under === 'purl' ? ' env.' : ''}`,
      name: `torsade de ${a} m. sur ${b} m. croisée à ${sens}${envers}` },
    en: { abbr: `${a}/${b} ${type}`,
      name: `${a} over ${b} ${left ? 'left' : 'right'}${under === 'purl' ? ' purl' : ''} cross` },
  };
}

/** Point de la bibliotheque, ou torsade construite d'apres son nom ; undefined si inconnu. */
export function stitch(id: string): StitchDef | undefined {
  const known = LIBRARY.get(id);
  if (known) return known;
  const c = cable(id);
  if (c) LIBRARY.set(id, c);
  return c;
}

/** Points fixes de la bibliotheque (sans les torsades construites a la demande). */
export function baseStitches(): readonly StitchDef[] {
  return BASE;
}

export function produces(d: StitchDef): number {
  return d.outputs.length;
}
