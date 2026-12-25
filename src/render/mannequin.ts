// Mannequin de couture sur lequel poser un tricot : un corps neutre et lisse, donne par ses tours et ses longueurs, bras
// ecartes, face a z croissant, pieds au sol. Chaque partie est un fuseau : des sections elliptiques le long d'un axe,
// aux perimetres voulus, fermees par des calottes. Les parties sont reunies par un minimum lisse, dont le raccord ne
// touche que leur voisinage : les tours demandes restent ceux du corps. Tout est en centimetres.

export type P3 = readonly [number, number, number];

/** Tours et longueurs du corps, en centimetres. */
export interface Measures {
  height: number;
  chest: number;
  waist: number;
  hips: number;
  head: number;
  neck: number;
  upperArm: number;
  wrist: number;
  /** Tour de paume. */
  hand: number;
  /** De l'epaule au poignet. */
  arm: number;
  calf: number;
  ankle: number;
  /** Longueur du pied. */
  foot: number;
  /** Longueur de la main ; a defaut, d'apres le pied. */
  palm?: number;
}

/** Parties du corps, a additionner : la tete a le cou, le bras va de l'epaule au poignet, la jambe a le pied. */
export const PART = {
  torso: 1,
  head: 2,
  armLeft: 4,
  armRight: 8,
  legLeft: 16,
  legRight: 32,
  handLeft: 64,
  handRight: 128,
  thumbLeft: 256,
  thumbRight: 512,
} as const;
const WHOLE = 1023;

export interface Body {
  measures: Measures;
  /** Distance signee a la peau (approchee), negative dedans ; `parts` (somme de `PART`) limite aux parties voulues. */
  distance(x: number, y: number, z: number, parts?: number): number;
  /**
   * Reperes. Sur la peau : crown, chin, hand (bout des doigts), thumb (bout du pouce), heel, toe. Au milieu du membre :
   * brow, neck, shoulder (haut de l'axe du bras), wrist, thumbBase (naissance du pouce sur la paume), ankle. Hauteurs : armpit (creux de l'aisselle), waist, hips.
   */
  at: {
    crown: P3;
    brow: P3;
    chin: P3;
    neck: P3;
    shoulderLeft: P3;
    shoulderRight: P3;
    wristLeft: P3;
    wristRight: P3;
    handLeft: P3;
    handRight: P3;
    thumbLeft: P3;
    thumbRight: P3;
    thumbBaseLeft: P3;
    thumbBaseRight: P3;
    armpit: number;
    waist: number;
    hips: number;
    ankleLeft: P3;
    ankleRight: P3;
    heelLeft: P3;
    heelRight: P3;
    toeLeft: P3;
    toeRight: P3;
  };
}

/** Statures des colonnes de `ORDINARY`. */
const HEIGHTS = [60, 75, 92, 110, 140, 168, 200];
/** Longueur de la main, en part de celle du pied. */
export const HAND = 0.72;

/** Mesures ordinaires par stature, et part de l'ecart du tour de poitrine a l'ordinaire que chacune suit (exposant). */
const ORDINARY: Record<Exclude<keyof Measures, 'height' | 'palm'>, readonly [number, readonly number[]]> = {
  chest: [1, [41, 47, 52, 58, 70, 91, 106]],
  waist: [1.1, [40, 46, 50, 54, 62, 75, 91]],
  hips: [0.9, [41, 47, 53, 61, 75, 97, 108]],
  head: [0.1, [40.5, 46, 49, 51, 53.5, 56, 59]],
  neck: [0.5, [20, 22.5, 24.5, 26, 29, 34.5, 40]],
  upperArm: [0.9, [14, 15.5, 16.5, 18, 21, 28, 33]],
  wrist: [0.4, [10, 11, 11.7, 12.5, 14, 16, 18.5]],
  hand: [0.3, [10.5, 12, 13, 14.5, 17, 19.5, 22.5]],
  arm: [0, [18, 24, 30, 36, 47, 57, 68]],
  calf: [0.7, [16, 19, 21.5, 24, 30, 36, 41]],
  ankle: [0.4, [12, 13.5, 14.5, 16, 19.5, 22.5, 26]],
  foot: [0.1, [9, 12, 14.5, 17.5, 22, 25, 30]],
};

/** Valeur lue dans un tableau, prolongee en droite au-dela des bouts. */
function read(at: readonly number[], values: readonly number[], x: number): number {
  let i = 1;
  while (i < at.length - 1 && x > at[i]!) i++;
  const t = (x - at[i - 1]!) / (at[i]! - at[i - 1]!);
  return values[i - 1]! + t * (values[i]! - values[i - 1]!);
}

/** Mesures ordinaires d'un corps de cette taille et de ce tour de poitrine (du bebe de 60 cm a l'adulte de 200 cm). */
export function measures(height: number, chest: number, known: Partial<Measures> = {}): Measures {
  const stout = chest / read(HEIGHTS, ORDINARY.chest[1], height);
  const of = (name: keyof typeof ORDINARY): number => {
    const [power, values] = ORDINARY[name];
    return read(HEIGHTS, values, height) * stout ** power;
  };
  return {
    height,
    chest,
    waist: of('waist'),
    hips: of('hips'),
    head: of('head'),
    neck: of('neck'),
    upperArm: of('upperArm'),
    wrist: of('wrist'),
    hand: of('hand'),
    arm: of('arm'),
    calf: of('calf'),
    ankle: of('ankle'),
    foot: of('foot'),
    ...known,
  };
}

/** Section d'un fuseau : place sur l'axe, demi-axes selon u et v, centre selon u et v. */
type Section = readonly [at: number, a: number, b: number, cu?: number, cv?: number];

interface Spindle {
  from: P3;
  /** Repere orthonorme : l'axe, puis les deux axes des sections. */
  axis: P3;
  u: P3;
  v: P3;
  sections: readonly Section[];
  /** Hauteur des calottes qui ferment le debut et la fin. */
  caps: readonly [number, number];
  /** Parties du corps (`PART`) dont il est, a gauche et a droite ; il est decrit a gauche. */
  left: number;
  right: number;
  /** Rayon du raccord a ce qui precede. */
  soft: number;
}

const SAMPLES = 96;
/** Nombres par section rangee : a, b, cu, cv, puis leurs pentes. */
const ROW = 8;
/** Nombres ranges avant les sections : boite, origine, trois axes, debut, longueur, calottes. */
const HEAD = 22;
const BLOCK = HEAD + (SAMPLES + 2) * ROW;

/** Courbe lisse sans depassement par les points donnes, a pente nulle aux bouts : valeur et pente. */
function smooth(at: readonly number[], values: readonly number[], x: number): [number, number] {
  let i = 1;
  while (i < at.length - 1 && x > at[i]!) i++;
  const chord = (k: number): number => (values[k]! - values[k - 1]!) / (at[k]! - at[k - 1]!);
  const slope = (k: number): number => {
    if (k === 0 || k === at.length - 1) return 0;
    const [p, q] = [chord(k), chord(k + 1)];
    return p * q <= 0 ? 0 : (2 * p * q) / (p + q);
  };
  const h = at[i]! - at[i - 1]!;
  const t = (x - at[i - 1]!) / h;
  const [y0, y1, m0, m1] = [values[i - 1]!, values[i]!, slope(i - 1) * h, slope(i) * h];
  const [c2, c3] = [3 * (y1 - y0) - 2 * m0 - m1, 2 * (y0 - y1) + m0 + m1];
  return [y0 + t * (m0 + t * (c2 + t * c3)), (m0 + t * (2 * c2 + 3 * t * c3)) / h];
}

/** Range un fuseau dans une suite de nombres : le calcul des distances ne lit qu'un tableau. */
function pack({ from, axis, u, v, sections, caps: [low, high] }: Spindle): Float64Array {
  const at = sections.map((s) => s[0]);
  const start = at[0]!;
  const length = at.at(-1)! - start;
  const out = new Float64Array(BLOCK);
  const rows = out.subarray(HEAD);
  for (let i = 0; i < SAMPLES + 2; i++) {
    const t = start + (Math.min(i, SAMPLES) / SAMPLES) * length;
    for (let k = 0; k < 4; k++) [rows[i * ROW + k], rows[i * ROW + 4 + k]] = smooth(at, sections.map((s) => s[k + 1] ?? 0), t);
  }
  const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = -1; i <= SAMPLES + 1; i++) {
    const r = Math.min(SAMPLES, Math.max(0, i)) * ROW;
    const t = start + (i < 0 ? -low : i > SAMPLES ? length + high : (i / SAMPLES) * length);
    for (let k = 0; k < 3; k++) {
      const c = from[k]! + t * axis[k]! + rows[r + 2]! * u[k]! + rows[r + 3]! * v[k]!;
      const e = Math.hypot(rows[r]! * u[k]!, rows[r + 1]! * v[k]!);
      box[k] = Math.min(box[k]!, c - e);
      box[k + 3] = Math.max(box[k + 3]!, c + e);
    }
  }
  out.set([...box, ...from, ...axis, ...u, ...v, start, length, low, high]);
  return out;
}

/**
 * Distance a la reunion de fuseaux, coupee par le sol avec un arrondi de rayon `sole` : au premier ordre, exacte pres de
 * la peau, un peu courte au loin.
 */
function union(spindles: readonly Spindle[], sole: number): Body['distance'] {
  const count = spindles.length;
  const m = new Float64Array(count * BLOCK);
  spindles.forEach((s, i) => m.set(pack(s), i * BLOCK));
  const [lefts, rights, softs] = [spindles.map((s) => s.left), spindles.map((s) => s.right), spindles.map((s) => s.soft)];

  // Appelee des dizaines de milliers de fois par pas de calcul : tout est ecrit sur place, sans appel ni tableau.
  return (sx, y, z, parts = WHOLE) => {
    let d = Infinity;
    for (let i = 0, o = 0; i < count; i++, o += BLOCK) {
      const left = (parts & lefts[i]!) !== 0;
      const right = (parts & rights[i]!) !== 0;
      if (!left && !right) continue;
      const x = left && right ? Math.abs(sx) : left ? sx : -sx;
      const soft = softs[i]!;
      // Un fuseau plus loin que ce que le raccord atteint ne change rien.
      const near = d + soft;
      if (m[o]! - x > near || x - m[o + 3]! > near) continue;
      if (m[o + 1]! - y > near || y - m[o + 4]! > near) continue;
      if (m[o + 2]! - z > near || z - m[o + 5]! > near) continue;

      const dx = x - m[o + 6]!;
      const dy = y - m[o + 7]!;
      const dz = z - m[o + 8]!;
      const t = dx * m[o + 9]! + dy * m[o + 10]! + dz * m[o + 11]! - m[o + 18]!;
      const length = m[o + 19]!;
      const along = t <= 0 ? 0 : t >= length ? SAMPLES : (t / length) * SAMPLES;
      const row = Math.floor(along);
      const f = along - row;
      const r = o + HEAD + row * ROW;
      const a = m[r]! + f * (m[r + 8]! - m[r]!);
      const b = m[r + 1]! + f * (m[r + 9]! - m[r + 1]!);
      const p = (dx * m[o + 12]! + dy * m[o + 13]! + dz * m[o + 14]! - m[r + 2]! - f * (m[r + 10]! - m[r + 2]!)) / a;
      const q = (dx * m[o + 15]! + dy * m[o + 16]! + dz * m[o + 17]! - m[r + 3]! - f * (m[r + 11]! - m[r + 3]!)) / b;
      const pa = p / a;
      const qb = q / b;
      let e: number;
      if (t < 0 || t > length) {
        const c = t < 0 ? m[o + 20]! : m[o + 21]!;
        const w = (t < 0 ? t : t - length) / c;
        const k = Math.sqrt(p * p + q * q + w * w);
        e = (k * (k - 1)) / Math.sqrt(pa * pa + qb * qb + (w / c) * (w / c));
      } else {
        const k = Math.sqrt(p * p + q * q);
        if (k < 1e-6) e = -Math.min(a, b);
        else {
          // Pente de la peau le long de l'axe, au point de la section dans la meme direction.
          const n = p / k;
          const l = q / k;
          const da = m[r + 4]! + f * (m[r + 12]! - m[r + 4]!);
          const db = m[r + 5]! + f * (m[r + 13]! - m[r + 5]!);
          const du = m[r + 6]! + f * (m[r + 14]! - m[r + 6]!);
          const dv = m[r + 7]! + f * (m[r + 15]! - m[r + 7]!);
          const slope = (n * (du + n * da)) / a + (l * (dv + l * db)) / b;
          e = (k - 1) / Math.sqrt((pa * pa + qb * qb) / (k * k) + slope * slope);
        }
      }
      d = blend(d, e, soft);
    }
    return -blend(-d, y, sole);
  };
}

/** Demi-axes d'une ellipse de ce perimetre, le premier valant `ratio` fois le second (Ramanujan). */
function ellipse(girth: number, ratio: number): [number, number] {
  const h = ((ratio - 1) / (ratio + 1)) ** 2;
  const b = girth / (Math.PI * (ratio + 1) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h))));
  return [ratio * b, b];
}

/** Minimum lisse (polynomial) : ne change rien quand les deux distances different de plus de `k`. */
function blend(a: number, b: number, k: number): number {
  const h = k - Math.abs(a - b);
  return Math.min(a, b) - (h > 0 ? (h * h) / (4 * k) : 0);
}

const mirror = ([x, y, z]: P3): P3 => [-x, y, z];
const X: P3 = [1, 0, 0];
const Y: P3 = [0, 1, 0];
const Z: P3 = [0, 0, 1];
/** Largeur du torse sur sa profondeur. */
const FLAT = 1.4;
/** Ecart des bras a la verticale, des pieds a l'avant, du pouce a la main. */
const [ARM, FOOT, THUMB] = [(40 * Math.PI) / 180, (8 * Math.PI) / 180, (44 * Math.PI) / 180];

/** `lift` : angle des bras avec la verticale, en radians. */
export function mannequin(m: Measures, lift = ARM): Body {
  const H = m.height;
  const k = 0.016 * H; // echelle des raccords
  // Hauteurs : la tete suit son tour, les jambes s'allongent avec l'age.
  const skull = 0.4 * m.head;
  const chinY = H - skull;
  const gap = H * read([60, 110, 168], [0.04, 0.048, 0.056], Math.min(H, 168));
  const top = chinY - gap; // haut des epaules
  const crotch = H * read(HEIGHTS, [0.345, 0.375, 0.41, 0.44, 0.465, 0.47, 0.48], H);
  const trunk = top - crotch;
  const [hipsY, waistY, chestY] = [crotch + 0.17 * trunk, crotch + 0.47 * trunk, crotch + 0.68 * trunk];

  const [chestA, chestB] = ellipse(m.chest, FLAT);
  const [waistA, waistB] = ellipse(m.waist, FLAT);
  const [hipsA, hipsB] = ellipse(m.hips, FLAT);
  const neckR = m.neck / (2 * Math.PI);
  const torso: Spindle = {
    from: [0, 0, 0],
    axis: Y,
    u: X,
    v: Z,
    sections: [
      [hipsY, hipsA, hipsB, 0, -0.006 * H],
      [waistY, waistA, waistB, 0, 0.002 * H],
      [chestY, chestA, chestB, 0, 0.002 * H],
      [crotch + 0.82 * trunk, chestA, 0.99 * chestB, 0, -0.002 * H],
    ],
    caps: [0.19 * trunk, 0.18 * trunk + 0.4 * gap],
    left: PART.torso,
    right: PART.torso,
    soft: 1.7 * k,
  };

  const neck: Spindle = {
    from: [0, 0, 0],
    axis: Y,
    u: X,
    v: Z,
    sections: [
      [top, 1.05 * neckR, 1.05 * neckR, 0, -0.012 * H],
      [top + 0.75 * gap, neckR, neckR, 0, -0.005 * H],
      [chinY + 0.3 * skull, neckR, neckR, 0, 0],
    ],
    caps: [neckR, neckR],
    left: PART.head,
    right: PART.head,
    soft: 1.7 * k,
  };

  const [depth, width] = ellipse(m.head, 1.24);
  const face = 0.006 * H;
  const browY = H - 0.43 * skull;
  const head: Spindle = {
    from: [0, 0, face],
    axis: Y,
    u: X,
    v: Z,
    sections: [
      [browY - 0.02 * skull, width, depth],
      [browY, width, depth],
    ],
    caps: [0.55 * skull, 0.43 * skull],
    left: PART.head,
    right: PART.head,
    soft: 0.7 * k,
  };

  const jawY = chinY + 0.3 * skull;
  const jaw: Spindle = {
    from: [0, 0, face + 0.29 * depth],
    axis: Y,
    u: X,
    v: Z,
    sections: [
      [jawY, 0.62 * width, 0.58 * depth],
      [jawY + 0.04 * skull, 0.62 * width, 0.58 * depth],
    ],
    caps: [0.3 * skull, 0.3 * skull],
    left: PART.head,
    right: PART.head,
    soft: 0.06 * skull,
  };

  // Bras et main dans le prolongement l'un de l'autre, la paume vers le corps : u vers l'avant, v vers le dehors.
  const armR = m.upperArm / (2 * Math.PI);
  const wrist = ellipse(m.wrist, 1.25);
  const palm = ellipse(m.hand, 2.1);
  const long = m.palm ?? HAND * m.foot;
  const axis: P3 = [Math.sin(lift), -Math.cos(lift), 0];
  const out: P3 = [Math.cos(lift), Math.sin(lift), 0];
  /** Bras baisse : l'epaule s'arrondit au lieu de faire une bosse. */
  const low = Math.max(0, 1 - lift / ARM);
  const shoulder: P3 = [1.01 * chestA - 0.35 * low * armR, top - 1.3 * armR - 0.75 * low * armR, -0.004 * H];
  const down = (t: number, forward = 0): P3 => [shoulder[0] + t * axis[0], shoulder[1] + t * axis[1], shoulder[2] + forward];
  // Coude a peine marque : creuse, il ferait un pli dans une manche posee sur le bras
  const fore = 0.55 * m.upperArm + 0.45 * m.wrist;
  const round = (girth: number): [number, number] => [girth / (2 * Math.PI), girth / (2 * Math.PI)];
  const arm: Spindle = {
    from: shoulder,
    axis,
    u: Z,
    v: out,
    sections: [
      [0, 1.06 * armR, 1.03 * armR],
      [0.3 * m.arm, armR, armR],
      [0.62 * m.arm, ...round(fore)],
      [m.arm, ...wrist],
    ],
    caps: [1.2 * armR, wrist[1]],
    left: PART.armLeft,
    right: PART.armRight,
    soft: (1.4 + 3 * low) * k,
  };
  // Sans raccord au bras : les peaux se prolongent au poignet, un raccord le grossirait.
  const hand: Spindle = {
    from: down(m.arm),
    axis,
    u: Z,
    v: out,
    sections: [
      [0, ...wrist],
      [0.35 * long, ...palm],
      [0.72 * long, 0.86 * palm[0], 0.8 * palm[1]],
    ],
    caps: [wrist[1], 0.28 * long],
    left: PART.handLeft,
    right: PART.handRight,
    soft: 0,
  };
  const lean: P3 = [Math.cos(THUMB) * axis[0], Math.cos(THUMB) * axis[1], Math.sin(THUMB)];
  const thumbR = 0.056 * m.hand;
  const thumbBase = down(m.arm + 0.2 * long, 0.5 * palm[0]);
  const thumbLong = 0.42 * long;
  const thumbTip = thumbLong + thumbR;
  const thumbAt: P3 = [thumbBase[0] + thumbTip * lean[0], thumbBase[1] + thumbTip * lean[1], thumbBase[2] + thumbTip * lean[2]];
  const thumb: Spindle = {
    from: thumbBase,
    axis: lean,
    u: [-Math.sin(THUMB) * axis[0], -Math.sin(THUMB) * axis[1], Math.cos(THUMB)],
    v: out,
    sections: [
      [0, 1.3 * thumbR, 1.15 * thumbR],
      [0.6 * thumbLong, thumbR, thumbR],
      [thumbLong, 0.92 * thumbR, 0.85 * thumbR],
    ],
    caps: [thumbR, thumbR],
    left: PART.thumbLeft,
    right: PART.thumbRight,
    soft: 0.12 * thumbR + 0.3 * k,
  };

  // Jambe : sections horizontales, un peu plus ecartees en bas qu'en haut.
  const thighR = (0.52 * m.hips) / (2 * Math.PI);
  const calfR = m.calf / (2 * Math.PI);
  const ankleR = m.ankle / (2 * Math.PI);
  const ankleY = Math.max(0.115 * crotch, 0.38 * m.foot);
  const [thighX, ankleX] = [Math.max(0.96 * hipsA - thighR, thighR + 0.002 * H), Math.max(0.068 * H, 0.75 * thighR + 0.02 * H)];
  const legX = (y: number): number => ankleX + ((thighX - ankleX) * (y - ankleY)) / (crotch - ankleY);
  const legZ = -0.008 * H;
  const legAt = (y: number, a: number, b: number, forward: number): Section => [y, a, b, legX(y), legZ + forward];
  const kneeR = 0.5 * calfR + 0.31 * thighR;
  const leg: Spindle = {
    from: [0, 0, 0],
    axis: Y,
    u: X,
    v: Z,
    sections: [
      legAt(0.3 * ankleY, 1.05 * ankleR, 1.1 * ankleR, 0),
      legAt(ankleY, 0.95 * ankleR, 1.05 * ankleR, 0),
      legAt(0.4 * crotch, calfR, calfR, -0.004 * H),
      legAt(0.58 * crotch, kneeR, kneeR, 0.004 * H),
      legAt(0.8 * crotch, 0.87 * thighR, 0.9 * thighR, 0.007 * H),
      legAt(crotch + 0.03 * trunk, thighR, 1.2 * thighR, 0.002 * H),
    ],
    caps: [0.3 * ankleY, 0.2 * trunk],
    left: PART.legLeft,
    right: PART.legRight,
    soft: 1.8 * k,
  };

  // Pied : sections verticales du talon aux orteils, coupees par le sol.
  const forward: P3 = [Math.sin(FOOT), 0, Math.cos(FOOT)];
  const back = 0.24 * m.foot;
  const ankle: P3 = [legX(ankleY), ankleY, legZ];
  const onFoot = (t: number, y: number): P3 => [ankle[0] + t * forward[0], y, ankle[2] + t * forward[2]];
  const L = m.foot;
  const foot: Spindle = {
    from: [ankle[0], 0, ankle[2]],
    axis: forward,
    u: [Math.cos(FOOT), 0, -Math.sin(FOOT)],
    v: Y,
    sections: [
      [-back + 0.13 * L, 0.135 * L, 0.17 * L, 0, 0.11 * L],
      [0.12 * L, 0.14 * L, 0.2 * L, 0, 0.1 * L],
      [0.42 * L, 0.185 * L, 0.12 * L, 0, 0.055 * L],
      [0.6 * L, 0.18 * L, 0.08 * L, 0, 0.035 * L],
    ],
    caps: [0.13 * L, L - back - 0.6 * L],
    left: PART.legLeft,
    right: PART.legRight,
    soft: 1.2 * k,
  };

  const distance = union([torso, neck, head, jaw, arm, hand, thumb, leg, foot], 0.3 * k);

  /** Creux de l'aisselle : premiere hauteur, en descendant, ou l'on passe entre le bras et le torse. */
  const armpit = (): number => {
    for (let y = shoulder[1]; y > waistY; y -= 0.002 * H) {
      const reach = shoulder[0] + (shoulder[1] - y) * Math.tan(lift);
      for (let x = 0.8 * chestA; x < reach; x += 0.002 * H) if (distance(x, y, shoulder[2]) > 0) return y;
    }
    return waistY;
  };

  const [wristAt, handAt, heelAt, toeAt] = [down(m.arm), down(m.arm + long), onFoot(-back, 0.11 * L), onFoot(L - back, 0.035 * L)];
  return {
    measures: m,
    distance,
    at: {
      crown: [0, H, face],
      brow: [0, browY, face],
      chin: [0, chinY + 0.088 * skull, face + 0.7 * depth],
      neck: [0, top + 0.75 * gap, -0.005 * H],
      shoulderLeft: shoulder,
      shoulderRight: mirror(shoulder),
      wristLeft: wristAt,
      wristRight: mirror(wristAt),
      handLeft: handAt,
      handRight: mirror(handAt),
      thumbLeft: thumbAt,
      thumbRight: mirror(thumbAt),
      thumbBaseLeft: thumbBase,
      thumbBaseRight: mirror(thumbBase),
      armpit: armpit(),
      waist: waistY,
      hips: hipsY,
      ankleLeft: ankle,
      ankleRight: mirror(ankle),
      heelLeft: heelAt,
      heelRight: mirror(heelAt),
      toeLeft: toeAt,
      toeRight: mirror(toeAt),
    },
  };
}
