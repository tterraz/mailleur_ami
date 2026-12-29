// Ouvrage entier, porte : un mannequin qu'on ne voit pas lui donne sa forme. Chaque piece en rond est d'abord enfilee autour d'un axe du corps (buste, bras, jambe et
// pied, main, tete), les autres se posent contre leurs voisines ; puis tout se met en place ensemble (`inflate.ts`), les mailles
// reprises ou assemblees reunies, sans traverser le corps.

import { facing, stitchesPer10 } from '../model/index.ts';
import type { Fabric, Pattern } from '../model/index.ts';
import { turnUp } from './brim.ts';
import { heightsOf, holesIn } from './buttonholes.ts';
import { raise } from './collar.ts';
import type { Beside, Raised } from './collar.ts';
import { Settling, centred, stack, upright } from './inflate.ts';
import { LumpedSettling } from './lumps.ts';
import type { Ground, Shape, Tube } from './inflate.ts';
import { HAND, PART, mannequin, measures } from './mannequin.ts';
import type { Body, Measures, P3 } from './mannequin.ts';
import { buildMesh, faceOf } from './mesh.ts';
import type { Link, Mesh } from './mesh.ts';
import { relax } from './relax.ts';
import { drawVolume, gather } from './tube.ts';
import type { Volume } from './tube.ts';
import { twin } from './twin.ts';
import type { Seam } from './twin.ts';
import { APART, twofold } from './twofold.ts';

export const STANDS = ['torso', 'head', 'neck', 'hand', 'foot'] as const;
export type Stand = typeof STANDS[number];

export interface Outfit {
  /** Direction d'ou l'on regarde l'ouvrage etale au sol. */
  above: V;
  meshes: Mesh[];
  /** Premier point de chaque piece dans la suite commune. */
  offset: number[];
  links: Link[];
  /** Points reunis d'une piece a l'autre. */
  ties: readonly (readonly [number, number])[];
  start: Shape;
  /** Profondeur de chaque point sous la piece qui le cache ; 0 ailleurs. */
  under?: Float64Array;
  /** Haut ouvert devant : cote de chaque maille du devant (1 : gauche de qui le porte), 0 ailleurs ; un cote passe sur l'autre au milieu. */
  lap?: Int8Array;
  /** Cols droits etales au sol, hors du calcul : dresses au dessin. */
  raised?: readonly Raised[];
  /** Contact avec le corps, pour ces points (tous a defaut) ; `share` mailles pour chacun. */
  ground: (points: readonly number[] | undefined, share: number) => Ground;
}

/** Epaisseur du tricot entre son milieu et la peau, en largeurs de maille. */
const GAP = 0.35;
/** Ecart entre une piece et celle qui la cache, en largeurs de maille. */
const UNDER = 0.9;
/** Angle des bras avec la verticale pour des epaules tombantes : les devants passent sur le haut du bras. */
const DROPPED = 1;
/** Part d'une manche qui, au depart, rejoint peu a peu l'emmanchure. */
const ROOTED = 0.2;
/** Un devant s'enfonce sous l'autre jusqu'a cette distance de ce qui le couvre. */
const LAP = 4;
/** Hauteur dont le haut des panneaux depasse le milieu du cou au depart, en cm. */
const HUNG = 5;
/** La meme sans manches, dont le poids tire l'epaule vers le bas : partie plus haut, elle resterait en l'air. */
const BARE = 2;
/** Une bordure compte au plus cette part des mailles de l'ouvrage. */
const TRIM = 0.1;
/** Piece refermee en tube, reunie au cote du corps : plus basse que cette part de son tour, c'est une bordure et non une manche. */
const BORDER = 0.2;
/** Tour de buste d'un poncho en deux panneaux, en part de leur largeur. */
const CAPE = 0.7;
/** Tour de buste d'un adulte, en cm. */
const ADULT = 92;
/** Un col se rabat sur lui-meme a partir de cette hauteur, en cm ; plus bas, il reste dresse. */
const FOLDED = 12;
/** Un col tricote avec l'empiecement a au plus cette part des mailles du tour le plus large : sinon, c'est tout un tube. */
const COLLAR = 0.8;
/** Haut du col au-dessus du milieu du cou, au moins, en cm. */
const ABOVE = 2;
/** Tour de manche, en part de celui du bras : un bras plus gros ouvrirait les mailles du dessous de bras. */
const SLEEVE = 1.03;
/** Au plus tant de centimetres entre le buste et le bras, au bas de l'emmanchure. */
const REACH = 30;
/** Part de la main au-dela de l'endroit ou le pouce s'en ecarte ; longueur de la main dans une moufle, en part de l'ordinaire. */
const BEYOND = 0.64;
const PALM = [0.7, 1.15] as const;
/** Poids : un pull tient aux epaules et pend. */
const WEIGHT = 0.01;

const NAMES: [Stand, RegExp][] = [
  ['foot', /chauss|\bsock|\bpied\b(?![- ]de[- ](?:poule|coq|puce))|\bfoot\b/i],
  ['hand', /mouf|mitai|\bmitt|(?<!\p{L})gant|glove/iu],
  ['torso', /pull|gilet|raglan|sweater|cardigan|jumper|poncho|empi[eè]cement|yoke|d[ée]bardeur|\bvest/i],
  ['neck', /tour de cou|cowl|snood|\bcol\b/i],
  ['head', /bonnet|\bhat\b|beanie|bandeau|headband|b[ée]ret|toque/i],
];
/** Pieces qui ne disent l'ouvrage qu'a plusieurs. */
const PARTS: [Stand, RegExp][] = [
  ['foot', /talon|\bheel|\btoe\b|orteil|cheville|\bankle/i],
  ['hand', /pouce|thumb/i],
  ['torso', /manche|sleeve|\bcorps\b|\bbody\b/i],
];

/** Tout est lu, sauf peut-etre la fin d'une bordure ou d'un col, montree jusqu'ou elle l'est : petite, relevee sur d'autres pieces, reprise par aucune. */
function readable(fabrics: readonly Fabric[]): boolean {
  const all = fabrics.reduce((n, f) => n + f.nodes.length, 0);
  const used = new Set(fabrics.flatMap((f) => [...f.start, ...f.beside].map((l) => f.loops[l]?.origin?.piece)));
  return fabrics.every((f, i) => f.complete || f.rows.length > 0 && f.nodes.length < TRIM * all && !used.has(i)
    && f.start.length > 0 && f.start.every((l) => f.loops[l]?.origin));
}

/** Partie du corps que disent le titre et le nom des pieces ; `alone` : seul ouvrage du patron, dont le titre parle surement. */
export function wornOn(p: Pattern, fabrics: readonly Fabric[], alone = true): Stand | undefined {
  const named = (list: typeof NAMES): Stand | undefined => list.find(([, r]) => fabrics.some((f) => r.test(f.piece)))?.[0];
  const title = NAMES.find(([, r]) => r.test(p.title ?? ''))?.[0];
  return (alone ? title : undefined) ?? named(NAMES) ?? (fabrics.length > 1 ? named(PARTS) : undefined) ?? title;
}

/** Mannequin qui convient au patron, d'apres son titre et le nom de ses pieces ; il faut une piece en rond a enfiler, ou un dos et un devant
 * cousus. */
export function standFor(p: Pattern, fabrics: readonly Fabric[], alone = true): Stand | undefined {
  const sewn = panels(p, fabrics) ?? gathered(fabrics);
  if (!sewn && !fabrics.some((f) => f.construction === 'round') || !readable(fabrics)) return undefined;
  const stand = wornOn(p, fabrics, alone);
  // Dos et devant cousus : un haut, meme si seul son col a un nom connu ; un bonnet ou une moufle en deux moities reste a plat
  if (sewn) return stand === undefined || stand === 'torso' || stand === 'neck' ? 'torso' : undefined;
  return stand !== 'torso' || (trunk(fabrics) && !fabrics.some(gaping)) ? stand : undefined;
}

/** Corps que ces pieces peuvent enfiler, quoi qu'en disent leurs noms : a l'utilisateur de choisir quand `standFor` se trompe. */
export function standsFor(p: Pattern, fabrics: readonly Fabric[]): readonly Stand[] {
  if (!readable(fabrics)) return [];
  if (panels(p, fabrics) ?? gathered(fabrics)) return ['torso'];
  if (!fabrics.some((f) => f.construction === 'round')) return [];
  return trunk(fabrics) ? STANDS : STANDS.filter((s) => s !== 'torso');
}

/** Empiecement en rond qui reunit corps et manches et ne se resserre pas : le patron n'est pas lu jusqu'au cou. */
function gaping(f: Fabric): boolean {
  const from = new Set(f.start.map((l) => f.loops[l]?.origin?.piece));
  const { last, most } = rings(f);
  return f.construction === 'round' && !from.has(undefined) && from.size > 2 && last > 0.8 * most && f.rows.length < 20 && f.start.length > 150;
}

interface Panels {
  front: Fabric[];
  back: Fabric;
  /** Bas du corps tricote en rond, dont partent les deux. */
  under?: Fabric;
  /** Poncho : reunis aux seules epaules, cotes ouverts ; les bras sont dessous. */
  cape?: boolean;
}

/** Devant et dos tricotes a part, cousus l'un a l'autre par leurs deux cotes, ou montes sur un corps en rond. */
function panels(p: Pattern, fabrics: readonly Fabric[]): Panels | undefined {
  const paired = (one: Fabric, two: Fabric): Panels => (/devant|front/i.test(one.piece) || /\bdos\b|back/i.test(two.piece) ? { front: [one], back: two } : { front: [two], back: one });
  for (const [i, under] of fabrics.entries()) {
    // Des manches en attente : c'est l'empiecement, et ce qui en part est le bas
    if (under.construction !== 'round' || under.nodes.some((n) => n.st === 'hold')) continue;
    const from = fabrics.filter((f) => f.construction === 'flat' && f.start.length > 0.3 * under.live.length && f.start.every((l) => f.loops[l]?.origin?.piece === i));
    if (from.length === 2 && fabrics.length > 3) return { ...paired(from[0]!, from[1]!), under };
  }
  const seams = new Map<string, Set<string>>();
  for (const { join, a, b } of p.joins ?? []) {
    if (join !== 'sew' || a.of === b.of || !/-edge$/.test(a.take) || !/-edge$/.test(b.take) || a.take === b.take) continue;
    const [one, two] = a.of < b.of ? [a, b] : [b, a];
    if (one.take === 'top-edge' || two.take === 'top-edge') continue;
    const key = JSON.stringify([one.of, two.of]);
    seams.set(key, (seams.get(key) ?? new Set()).add(one.take));
  }
  for (const [key, takes] of seams) {
    if (takes.size < 2) continue;
    const [one, two] = (JSON.parse(key) as string[]).map((name) => fabrics.find((f) => f.piece === name && f.construction === 'flat'));
    if (one && two) return paired(one, two);
  }
  return cardigan(p, fabrics) ?? draped(p, fabrics);
}

/** Poncho en deux panneaux : reunis aux deux epaules, sans manches, aussi larges en haut qu'en bas. */
function draped(p: Pattern, fabrics: readonly Fabric[]): Panels | undefined {
  if (fabrics.some((f) => f.construction !== 'flat' || /manche|sleeve/i.test(f.piece))) return undefined;
  /** Panneau que continue cette piece : un cote d'encolure part du devant. */
  const root = (f: Fabric): Fabric => {
    const from = new Set(f.start.map((l) => f.loops[l]?.origin?.piece));
    const [one] = from;
    return from.size === 1 && one !== undefined ? root(fabrics[one]!) : f;
  };
  const shoulders = (p.joins ?? []).flatMap(({ join, a, b }) => {
    const [one, two] = [a, b].map(({ of, take }) => (/-edge$/.test(take) && take !== 'top-edge' ? undefined : fabrics.find((f) => f.piece === of)));
    return one && two && (join !== 'sew' || a.take === b.take) && root(one) !== root(two) ? [[root(one), root(two)] as const] : [];
  });
  // Un col se coud aussi aux deux panneaux, mais une seule fois a chacun
  const [front, back] = shoulders.find((s) => shoulders.filter((o) => o.every((f) => s.includes(f))).length === 2) ?? [];
  if (!front || !back) return undefined;
  const straight = (f: Fabric): boolean => (f.rows[Math.floor(0.85 * f.rows.length)]?.count ?? 0) > 0.9 * rings(f).most;
  if (![front, back].every(straight)) return undefined;
  const swap = /devant|front/i.test(back.piece) || /\bdos\b|back/i.test(front.piece);
  return { front: [swap ? back : front], back: swap ? front : back, cape: true };
}

/** Gilet : deux devants, chacun cousu au dos par un cote ; d'abord celui que l'on porte a gauche. */
function cardigan(p: Pattern, fabrics: readonly Fabric[]): Panels | undefined {
  const flat = fabrics.filter((f) => f.construction === 'flat' && !rolled(p, f) && !/manche|sleeve/i.test(f.piece));
  for (const back of flat) {
    /** Pieces cousues a ce bord du dos par leur bord oppose. */
    const along = (edge: 'left-edge' | 'right-edge'): Fabric[] => flat.filter((f) => f !== back && (p.joins ?? []).some(({ join, a, b }) =>
      join === 'sew' && [[a, b], [b, a]].some(([x, y]) => x!.of === back.piece && x!.take === edge && y!.of === f.piece && y!.take === (edge === 'left-edge' ? 'right-edge' : 'left-edge'))));
    const [left, right] = [along('left-edge'), along('right-edge')];
    if (left.length === 1 && right.length === 1 && left[0] !== right[0]) return { front: [left[0]!, right[0]!], back };
  }
  return undefined;
}

interface Gathered {
  /** Bas, a plat : ses rangs vont d'un bord du devant a l'autre. */
  body: Fabric;
  back: Fabric;
  /** Les deux devants, tricotes depuis l'epaule. */
  fronts: Fabric[];
}

/** Gilet commence par les epaules : un corps a plat, ouvert devant, reunit sur l'aiguille un devant, le dos et l'autre devant. */
function gathered(fabrics: readonly Fabric[]): Gathered | undefined {
  for (const body of fabrics) {
    if (body.construction !== 'flat') continue;
    const from = [...new Set(body.start.map((l) => body.loops[l]?.origin?.piece))];
    const [one, back, two] = from.map((i) => fabrics[i ?? -1]);
    if (from.length !== 3 || !one || !back || !two || [one, back, two].some((f) => f.construction !== 'flat')) continue;
    const live = new Map([one, back, two].map((f, i) => [from[i]!, new Set(f.live)]));
    const taken = (f: Fabric): boolean => f.live.length > 0.8 * rings(f).most;
    if (![one, back, two].every(taken) || back.live.length < 1.3 * Math.max(one.live.length, two.live.length)) continue;
    if (body.start.every((l) => live.get(body.loops[l]?.origin?.piece ?? -1)?.has(body.loops[l]!.origin!.loop))) return { body, back, fronts: [one, two] };
  }
  return undefined;
}

/** Part du tour que couvre un panneau, et l'angle de son milieu ; 0 devant, vers la gauche de qui le porte. */
function sector({ front, back }: Panels, f: Fabric): { span: number; turn: number } | undefined {
  if (f === back) return { span: Math.PI, turn: Math.PI };
  const i = front.indexOf(f);
  if (i < 0) return undefined;
  const span = (Math.PI * rings(f).most) / front.reduce((s, q) => s + rings(q).most, 0);
  return { span, turn: front.length === 1 ? 0 : (i === 0 ? 1 : -1) * (Math.PI - span) / 2 };
}

/** Manches tricotees a plat puis refermees par une couture. */
function rolled(p: Pattern, f: Fabric): boolean {
  return f.construction === 'flat' && (p.joins ?? []).some(({ join, a, b }) => join === 'sew' && a.of === f.piece && b.of === f.piece && a.take !== b.take);
}

/** Haut commence a plat, ouvert devant, sur lequel le corps continue en rond. */
function opening(fabrics: readonly Fabric[]): Fabric | undefined {
  const body = trunk(fabrics);
  const first = body?.construction === 'round' ? body.loops[body.start.find((l) => body.loops[l]?.origin) ?? -1]?.origin?.piece : undefined;
  const top = fabrics[first ?? -1];
  return top?.construction === 'flat' && body!.nodes.some((n) => n.st === 'hold') ? top : undefined;
}

/** Piece qui passe la tete : la plus grande, en rond ou ouverte devant, dont partent les manches. */
function trunk(fabrics: readonly Fabric[]): Fabric | undefined {
  const big = [...fabrics].sort((a, b) => b.nodes.length - a.nodes.length)[0];
  if (!big || big.construction === 'round') return big;
  return big.nodes.some((n) => n.st === 'hold') && fabrics.filter((f) => f.construction === 'round').length === 2 ? big : undefined;
}

/** Mailles pour 10 cm de l'ouvrage, d'apres les notes du patron ; a defaut, celles qui mettent un poncho en deux panneaux a la taille d'un adulte. */
function gauge(p: Pattern, sewn: Panels | undefined): number {
  const told = stitchesPer10(p.notes, p.pieces.map((q) => q.name));
  if (told !== undefined) return told;
  return sewn?.cape ? (10 * CAPE * (rings(sewn.back).most + rings(sewn.front[0]!).most)) / (1.07 * ADULT) : 22;
}

type V = [number, number, number];
const add = (a: P3, b: P3, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a: P3, b: P3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: P3, b: P3): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: P3): V => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const middle = (ps: readonly P3[]): V => [0, 1, 2].map((k) => ps.reduce((s, p) => s + p[k]!, 0) / Math.max(1, ps.length)) as V;

/** Ligne du corps qu'une piece entoure, prolongee aux deux bouts ; `front` : direction de l'angle 0. */
class Axis {
  private readonly points: V[];
  private readonly front: V;
  /** Abscisse de chaque sommet de la ligne. */
  private readonly along: number[] = [0];

  constructor(points: readonly P3[], front: V) {
    let line = points.map((p): V => [...p]);
    // Coins arrondis (Chaikin)
    for (let k = 0; k < 3 && line.length > 2; k++) {
      line = [line[0]!, ...line.slice(1).flatMap((b, i) => {
        const a = line[i]!;
        return [add(a, add(b, a, -1), 0.25), add(a, add(b, a, -1), 0.75)];
      }), line[line.length - 1]!];
    }
    this.points = line;
    this.front = front;
    line.slice(1).forEach((p, i) => this.along.push(this.along[i]! + Math.hypot(...add(p, line[i]!, -1))));
  }

  get length(): number {
    return this.along[this.along.length - 1]!;
  }

  at(s: number): { c: V; t: V; f: V } {
    let i = 0;
    while (i + 2 < this.points.length && this.along[i + 1]! < s) i++;
    const [a, b] = [this.points[i]!, this.points[i + 1]!];
    const t = unit(add(b, a, -1));
    return { c: add(a, t, s - this.along[i]!), t, f: unit(add(this.front, t, -dot(this.front, t))) };
  }

  /** Abscisse du point de la ligne le plus proche. */
  near(p: P3): number {
    let [best, far] = [0, Infinity];
    for (let i = 0; i + 1 < this.points.length; i++) {
      const [a, b] = [this.points[i]!, this.points[i + 1]!];
      const l = this.along[i + 1]! - this.along[i]!;
      const t = unit(add(b, a, -1));
      let s = dot(add(p, a, -1), t);
      if (i > 0) s = Math.max(0, s);
      if (i + 2 < this.points.length) s = Math.min(l, s);
      const d = Math.hypot(...add(p, add(a, t, s), -1));
      if (d < far) [best, far] = [this.along[i]! + s, d];
    }
    return best;
  }
}

/** I-cord : quelques mailles en rond, a poser le long d'un bord. */
const cord = (f: Fabric): boolean => f.construction === 'round' && f.rows.length > 0 && Math.max(f.start.length, ...f.rows.map((r) => r.count)) <= 6;

interface Part {
  f: Fabric;
  mesh: Mesh;
  offset: number;
  /** Piece en rond, ou ouverte devant mais portee comme un tube. */
  tube?: Tube;
  placed: boolean;
}

/** Col a rabattre, en largeurs de maille ; points de sa piece. */
interface Collar {
  own: number[];
  /** Ceux de l'encolure. */
  seam: number[];
  /** Place le long du tour, et distance a l'encolure. */
  x: Float64Array;
  far: Float64Array;
  /** Mailles par tour, si le col est en rond. */
  round?: number;
}

/** Mailles dont le tricot depasse l'aiguille, a partir desquelles un rang est coupe en son milieu. */
const SPLIT = 6;
/** Un rang a toute sa largeur a partir de cette part du plus large : les cotes du bas ont parfois quelques mailles de plus que le corps. */
const FULL = 0.98;

/**
 * Piece a plat enroulee sur `span` radians, le milieu a l'angle 0 : chaque rang va d'un bord a l'autre tant qu'elle s'elargit ; au-dela du
 * dernier rang le plus large, emmanchures et tete de manche gardent sa courbure.
 */
export function roll(f: Fabric, mesh: Mesh, span: number): Tube {
  const n = mesh.points.length;
  const [x, height, radius] = [new Float64Array(n), new Float64Array(n), new Float64Array(n)];
  const below: number[][] = Array.from({ length: n }, () => []);
  const rise = new Float64Array(n);
  for (const { a, b, dy } of mesh.links) {
    if (dy === 0) continue;
    below[b]!.push(a);
    rise[b] = Math.max(rise[b]!, dy);
  }
  const rows: { ids: number[]; needle: readonly number[] }[] = [{ ids: [], needle: f.start }, ...f.rows.map((r) => ({ ids: [], needle: r.needle ?? [] }))];
  const index = new Map(f.rows.map((r, k) => [r.number, k + 1]));
  mesh.points.forEach((p, i) => rows[index.get(f.nodes[p.node]?.row ?? 0) ?? 0]!.ids.push(i));
  const most = Math.max(...rows.map((r) => r.needle.length));
  const last = rows.reduce((l, r, k) => (r.needle.length === most ? k : l), 0);
  rows.forEach(({ ids, needle }, k) => {
    const rank = new Map(needle.map((l, i) => [l, i]));
    const own = ids.map((i) => rank.get(mesh.points[i]?.loop ?? -1));
    const under = (i: number): number => below[i]!.reduce((s, q) => s + x[q]!, 0) / below[i]!.length;
    // L'aiguille va de droite a gauche ; le rang se met au-dessus des mailles qu'il prend
    const shifts = ids.flatMap((i, j) => (own[j] === undefined || below[i]!.length === 0 ? [] : [under(i) + own[j]!]));
    const shift = shifts.length > 0 ? shifts.reduce((s, v) => s + v, 0) / shifts.length : (needle.length - 1) / 2;
    // Mailles rabattues au milieu, encolure ou poche : l'aiguille s'y referme, pas le tricot, qui reste plus large qu'elle ; une torsade ne change pas la largeur
    const kept = ids.filter((i, j) => own[j] !== undefined && below[i]!.length > 0);
    const extent = (of: (i: number) => number): number => kept.reduce((m, i) => Math.max(m, of(i)), -Infinity) - kept.reduce((m, i) => Math.min(m, of(i)), Infinity);
    const split = kept.length > 0 && extent(under) - extent((i) => rank.get(mesh.points[i]!.loop ?? -1)!) > SPLIT;
    // Un rang monte d'un seul pas : des colonnes de mailles inegales (cotes torses) ne se decalent pas l'une de l'autre
    const risen = ids.filter((i) => below[i]!.length > 0);
    const step = risen.reduce((s, i) => s + rise[i]!, 0) / Math.max(1, risen.length);
    const wide = k <= last ? Math.max(1, needle.length, split ? extent(under) + 1 : 0) : most;
    ids.forEach((i, j) => {
      const from = below[i]!;
      const before = mesh.points[i]!.before;
      x[i] = own[j] !== undefined && !(split && (from.length > 0 || before !== undefined)) ? shift - own[j]! : from.length > 0 ? under(i) : before === undefined ? 0 : x[before]! + mesh.points[i]!.dir;
      height[i] = from.length > 0 ? Math.max(...from.map((q) => height[q]!)) + step : before === undefined ? 0 : height[before]!;
      radius[i] = wide / span;
    });
  });
  return { angle: x.map((v, i) => v / radius[i]!), radius, height };
}

/** Piece a plat courbee sur un cylindre de ce rayon : ses bords droits le restent. */
function bent(f: Fabric, mesh: Mesh, round: number): Tube {
  const { angle, radius, height } = roll(f, mesh, 1);
  return { angle: angle.map((a, i) => (a * radius[i]!) / round), radius: radius.map(() => round), height };
}

/** Met le dernier rang de niveau : la pente des rangs raccourcis passe en haut, aux epaules. */
function levelled(f: Fabric, mesh: Mesh, { angle, radius, height }: Tube): Tube {
  const last = f.live.flatMap((l) => mesh.ofLoop[l] ?? []);
  const low = last.reduce((m, i) => Math.max(m, height[i]!), 0);
  return { angle, radius, height: height.map((h, i) => {
    const under = last.reduce((a, b) => (Math.abs(angle[b]! - angle[i]!) < Math.abs(angle[a]! - angle[i]!) ? b : a), last[0]!);
    return h + low - height[under]!;
  }) };
}

/** Corde tendue au-dessus de ces points, du premier au dernier : sa place a cette longueur du depart. */
function taut(points: readonly (readonly [number, number])[]): (length: number) => [number, number] {
  const hull: (readonly [number, number])[] = [];
  for (const p of points) {
    if (hull.length > 0 && p[0] <= hull.at(-1)![0]) continue;
    while (hull.length > 1) {
      const [a, b] = [hull.at(-2)!, hull.at(-1)!];
      if ((b[1] - a[1]) * (p[0] - a[0]) > (p[1] - a[1]) * (b[0] - a[0])) break;
      hull.pop();
    }
    hull.push(p);
  }
  return (length) => {
    let i = 1;
    for (; i < hull.length - 1; i++) {
      const step = Math.hypot(hull[i]![0] - hull[i - 1]![0], hull[i]![1] - hull[i - 1]![1]);
      if (length <= step) break;
      length -= step;
    }
    const [a, b] = [hull[i - 1]!, hull[i] ?? hull[i - 1]!];
    const share = length / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1);
    return [a[0] + share * (b[0] - a[0]), a[1] + share * (b[1] - a[1])];
  };
}

const UP: V = [0, 1, 0];

const circular = (angles: readonly number[]): number =>
  Math.atan2(angles.reduce((s, a) => s + Math.sin(a), 0), angles.reduce((s, a) => s + Math.cos(a), 0));

class Fitting {
  readonly parts: Part[];
  /** Mailles reunies d'une piece a l'autre (points de la suite commune). */
  readonly ties: [number, number][] = [];
  readonly shape: Shape;
  /** Parties du corps que chaque point rencontre. */
  readonly meets: Int32Array;
  /** Profondeur a laquelle chaque point se dessine sous sa place : un fond de poche. */
  readonly under: Float64Array;
  body!: Body;
  readonly k: number;

  /** Les grands cols se rabattent. */
  private readonly folds: boolean;

  constructor(p: Pattern, fabrics: readonly Fabric[], k: number, upright: boolean, seams: readonly Seam[], folds: boolean) {
    [this.k, this.folds] = [k, folds];
    const sewn = upright ? panels(p, fabrics) : undefined;
    let offset = 0;
    const open = sewn || !upright ? undefined : [trunk(fabrics), opening(fabrics)];
    this.parts = fabrics.map((f): Part => {
      const mesh = buildMesh(f, f.construction === 'round');
      const panel = sewn && sector(sewn, f);
      const tube = panel ? roll(f, mesh, panel.span) : sewn && rolled(p, f) ? roll(f, mesh, 2 * Math.PI)
        : cord(f) ? undefined : f.construction === 'round' || open?.includes(f) ? stack(f, mesh, !upright) : undefined;
      const part: Part = { f, mesh, offset, placed: false, ...(tube ? { tube } : {}) };
      offset += mesh.points.length;
      return part;
    });
    this.shape = { at: new Float64Array(3 * offset), u: new Float64Array(3 * offset), v: new Float64Array(3 * offset) };
    this.meets = new Int32Array(offset);
    this.under = new Float64Array(offset);
    const tie = (a: number, b: number): void => {
      if (a >= 0 && b >= 0 && a !== b) this.ties.push([a, b]);
    };
    fabrics.forEach((f, i) => {
      for (const l of f.start) {
        const o = f.loops[l]?.origin;
        if (o) tie(this.point(o.piece, o.loop), this.point(i, l));
      }
      // Maille d'un bord tricotee avec une autre : elle tient a la boucle qui en sort
      const beside = new Set(f.beside);
      for (const n of beside.size > 0 ? f.nodes : []) {
        for (const l of n.inputs) {
          const o = beside.has(l) ? f.loops[l]?.origin : undefined;
          if (o) tie(this.point(o.piece, o.loop), this.point(i, n.outputs[0] ?? n.inputs.find((x) => x !== l) ?? -1));
        }
      }
      // Maille relevee dans un coin, entre deux pieces : elle ferme le trou
      f.start.forEach((l, j) => {
        const sides = [f.loops[f.start[j - 1] ?? -1]?.origin, f.loops[f.start[(j + 1) % f.start.length] ?? -1]?.origin];
        if (f.loops[l]?.origin || !sides[0] || !sides[1]) return;
        for (const o of sides) if (o) tie(this.point(o.piece, o.loop), this.point(i, l));
      });
    });
    for (const [a, b] of seams) tie(this.parts[a[0]]!.offset + a[1], this.parts[b[0]]!.offset + b[1]);
    for (const [a, b] of facing(p, fabrics)) tie(this.point(...a), this.point(...b));
    const joined = new Set(this.ties.flat());
    for (const { f, mesh, offset: o } of this.parts) for (const [a, b] of drawn(f, mesh)) if (!joined.has(a + o) && !joined.has(b + o)) tie(a + o, b + o);
  }

  private point(piece: number, loop: number): number {
    const part = this.parts[piece];
    const i = part?.mesh.ofLoop[loop] ?? -1;
    return part && i >= 0 ? part.offset + i : -1;
  }

  partOf(i: number): Part {
    return [...this.parts].reverse().find((p) => p.offset <= i) as Part;
  }

  /** Mailles de `part` reunies a une autre piece : [point de part, point de l'autre]. */
  tied(part: Part, to: (other: Part) => boolean): [number, number][] {
    const own = (i: number): boolean => i >= part.offset && i < part.offset + part.mesh.points.length;
    return this.ties.flatMap(([a, b]): [number, number][] =>
      (own(a) && !own(b) && to(this.partOf(b)) ? [[a, b]] : own(b) && !own(a) && to(this.partOf(a)) ? [[b, a]] : []));
  }

  where(i: number): V {
    return [...this.shape.at.subarray(3 * i, 3 * i + 3)] as V;
  }

  /** Enfile une piece : hauteur h du tube a l'abscisse `s + way * h`, tournee de `turn` ; `deep` borne le rayon devant et derriere.
   * Les mailles `around` contournent tout le corps ; les autres s'arretent au premier vide, entre le buste et le bras par exemple. */
  slip(part: Part, axis: Axis, s: number, way: 1 | -1, turn: number, meets: number, deep = Infinity, around?: ReadonlySet<number>): void {
    const { body, k } = this;
    const { tube, offset } = part;
    if (!tube) return;
    for (let i = 0; i < tube.angle.length; i++) {
      const { c, t, f } = axis.at(s + way * tube.height[i]!);
      const v = [t[0] * way, t[1] * way, t[2] * way] as V;
      const x = cross(v, f);
      const a = tube.angle[i]! + turn;
      const [sin, cos] = [Math.sin(a), Math.cos(a)];
      const place = (r: number): V => {
        const b = Math.min(r, Math.max(deep, r / 3));
        return add(add(c, f, b * cos), x, Math.sqrt(2 * r * r - b * b) * sin);
      };
      const lack = (p: V): number => GAP / k - body.distance(p[0] / k, p[1] / k, p[2] / k, meets);
      /** Le tour s'elargit depuis ce rayon jusqu'a contenir le corps. */
      const widen = (r: number): number => {
        for (let tries = 0; tries < 39; tries++) {
          const more = lack(place(r));
          if (more <= 0) break;
          r += Math.max(0.5, more * k);
        }
        return r;
      };
      let r = widen(tube.radius[i]!);
      if (around?.has(i)) for (let far = r; far < r + REACH * k; far += Math.max(0.5, -lack(place(far)) * k)) if (lack(place(far)) > 0) r = far = widen(far);
      const at = place(r);
      this.shape.at.set(at, 3 * (offset + i));
      this.shape.u.set(add([x[0] * cos, x[1] * cos, x[2] * cos], f, -sin), 3 * (offset + i));
      this.shape.v.set(v, 3 * (offset + i));
      this.meets[offset + i] = meets;
    }
    part.placed = true;
  }

  /**
   * Panneau deja enfile qui rencontre aussi le bras : il passe devant (`way` 1) ou derriere (-1). Un rang que le bras repousse part tendu du
   * buste au bras, chaque maille a sa largeur : pose au creux de l'epaule, il y garderait un pli.
   */
  aside(part: Part, way: 1 | -1, meets: number): void {
    const { body, k, shape: { at } } = this;
    const { tube, offset, mesh, f } = part;
    if (!tube) return;
    this.meets.fill(meets, offset, offset + mesh.points.length);
    /** De `z`, la profondeur ou l'on sort du corps. */
    const out = (x: number, y: number, z: number): number => {
      for (let tries = 0; tries < 40; tries++) {
        const lack = GAP / k - body.distance(x / k, y / k, z / k, meets);
        if (lack <= 0) break;
        z += way * Math.max(0.5, lack * k);
      }
      return z;
    };
    const rows = new Map<number, number[]>();
    mesh.points.forEach((q, i) => {
      const r = f.nodes[q.node]?.row ?? 0;
      rows.set(r, [...(rows.get(r) ?? []), i]);
    });
    const middle = body.at.shoulderLeft[2] * k;
    for (const row of rows.values()) {
      row.sort((a, b) => tube.angle[a]! - tube.angle[b]!);
      const inner = row.reduce((m, i, n) => (Math.abs(at[3 * (offset + i)]!) < Math.abs(at[3 * (offset + row[m]!)]!) ? n : m), 0);
      // Du milieu vers chaque bras
      for (const ids of [row.slice(inner), row.slice(0, inner + 1).reverse()]) {
        const [x, y, z] = [0, 1, 2].map((c) => ids.map((i) => at[3 * (offset + i) + c]!)) as [number[], number[], number[]];
        const first = ids.findIndex((_, n) => out(x[n]!, y[n]!, z[n]!) !== z[n]);
        if (first < 0) continue;
        const along = ids.map((i) => Math.abs(tube.angle[i]! - tube.angle[ids[0]!]!) * tube.radius[i]!);
        const side = Math.sign(x[first]!);
        // Le corps vu de dessus, puis la corde tendue par-dessus : [ecart au milieu, avancee]
        const seen = ids.slice(0, first).map((_, n): [number, number] => [side * x[n]!, way * z[n]!]);
        const from = side * x[Math.max(0, first - 1)]!;
        for (let far = seen.length > 0 ? 1 : 0; far <= along.at(-1)! + 1; far++) seen.push([from + far, way * out(side * (from + far), y[first]!, middle)]);
        const cord = taut(seen);
        ids.forEach((i, n) => {
          const [far, high] = cord(along[n]!);
          at[3 * (offset + i)] = side * far;
          at[3 * (offset + i) + 2] = way * high;
        });
      }
    }
  }

  /** Rotation d'une piece autour de l'axe qui amene ses mailles devant celles auxquelles elles sont reunies. */
  aim(part: Part, axis: Axis, way: 1 | -1, pairs: readonly [number, number][]): number {
    return circular(pairs.map(([i, j]) => {
      const p = this.where(j);
      const { c, t, f } = axis.at(axis.near(p));
      const d = add(p, c, -1);
      const x = cross([t[0] * way, t[1] * way, t[2] * way], f);
      return Math.atan2(dot(d, x), dot(d, f)) - part.tube!.angle[i - part.offset]!;
    }));
  }

  /** Enfile une piece a la suite d'une autre ou en branche : ses mailles reunies a l'abscisse la plus proche des leurs. */
  follow(part: Part, axis: Axis, away: 1 | -1, meets: number, deep = Infinity, to: (o: Part) => boolean = () => true, around?: ReadonlySet<number>): void {
    const pairs = this.tied(part, (o) => o.placed && to(o));
    const { tube } = part;
    if (pairs.length === 0 || !tube) return;
    const own = pairs.reduce((s, [i]) => s + tube.height[i - part.offset]!, 0) / pairs.length;
    const top = tube.height.reduce((a, b) => Math.max(a, b), 0);
    const way = own < top / 2 ? away : -away as 1 | -1;
    const s = pairs.reduce((sum, [, j]) => sum + axis.near(this.where(j)), 0) / pairs.length;
    this.slip(part, axis, s - way * own, way, this.aim(part, axis, way, pairs), meets, deep, around);
  }

  /** Place des mailles reunies a une autre piece, la plus proche de cet angle du tube. */
  private rim(part: Part): ((angle: number) => V) | undefined {
    const rim = this.tied(part, (o) => o.placed).map(([i, j]) => ({ a: part.tube!.angle[i - part.offset]!, p: this.where(j) }));
    return rim.length === 0 ? undefined : (angle) => rim.reduce((a, b) => (Math.cos(b.a - angle) > Math.cos(a.a - angle) ? b : a)).p;
  }

  /** Raccorde un tube deja enfile au bord penche ou il est reuni, par son montage ou son dernier rang : ce rang vient sur ce bord, le reste le suit de moins en moins. */
  fair(part: Part): void {
    const { tube, offset } = part;
    if (!tube) return;
    const high = tube.height.reduce((a, b) => Math.max(a, b), 1);
    const rim = this.tied(part, (o) => o.placed).map(([i, j]) => ({ a: tube.angle[i - offset]!, h: tube.height[i - offset]!, away: add(this.where(j), this.where(i), -1) }));
    if (rim.length === 0) return;
    const own = rim.reduce((sum, { h }) => sum + h, 0) / rim.length;
    for (let i = 0; i < tube.angle.length; i++) {
      // Toute la colonne se deplace avec sa maille du bord : tiree vers elle, elle partirait froissee
      const { away } = rim.reduce((a, b) => (Math.cos(b.a - tube.angle[i]!) > Math.cos(a.a - tube.angle[i]!) ? b : a));
      const share = Math.max(0, 1 - Math.abs(tube.height[i]! - own) / high);
      this.shape.at.set(this.outside(add(this.where(offset + i), away, share), this.meets[offset + i]!).p, 3 * (offset + i));
    }
  }

  /** Point ramene hors du corps, et direction de la sortie. */
  private outside(p: V, meets: number): { p: V; n: V } {
    const far = (q: V): number => this.body.distance(q[0] / this.k, q[1] / this.k, q[2] / this.k, meets) * this.k;
    let n: V = [0, 0, 1];
    for (let tries = 0; tries < 6; tries++) {
      const d = far(p);
      n = unit([far(add(p, [0.1, 0, 0])) - d, far(add(p, [0, 0.1, 0])) - d, far(add(p, [0, 0, 0.1])) - d]);
      if (d < GAP) p = add(p, n, GAP - d);
    }
    return { p, n };
  }

  /** Coiffe une ouverture deja en place : du bord, ou la piece est reunie, jusqu'a `tip`, le long de la peau. */
  cap(part: Part, tip: V, meets: number): void {
    const { tube, offset } = part;
    const rim = tube && this.rim(part);
    if (!rim) return;
    const high = tube.height.reduce((a, b) => Math.max(a, b), 1);
    for (let i = 0; i < tube.angle.length; i++) {
      const from = rim(tube.angle[i]!);
      const { p, n } = this.outside(add(from, add(tip, from, -1), (0.95 * tube.height[i]!) / high), meets);
      const way = add(tip, p, -1);
      const v = unit(add(way, n, -dot(way, n)));
      this.shape.at.set(p, 3 * (offset + i));
      this.shape.u.set(cross(v, n), 3 * (offset + i));
      this.shape.v.set(v, 3 * (offset + i));
      this.meets[offset + i] = meets;
    }
    part.placed = true;
  }

  /** Ecarte une manche, dans la direction `out` du bras, jusqu'a ce que rien d'elle ne depasse sous le bord ou elle est reunie : le bord se replierait. */
  clear(part: Part, out: V): void {
    const gaps = this.tied(part, (o) => o.placed).map(([i, j]) => dot(add(this.where(j), this.where(i), -1), out));
    const far = gaps.reduce((a, b) => Math.max(a, b), 0);
    for (let i = part.offset; i < part.offset + part.mesh.points.length; i++) this.shape.at.set(add(this.where(i), out, far), 3 * i);
  }

  /** Les premiers rangs d'un tube deja enfile, ou les derniers (`last`), partent des mailles auxquelles ils sont reunis. */
  root(part: Part, high: number, meets: number, last = false): void {
    const { tube, offset } = part;
    const rim = tube && this.rim(part);
    if (!rim) return;
    const top = last ? tube.height.reduce((a, b) => Math.max(a, b), 0) : 0;
    for (let i = 0; i < tube.angle.length; i++) {
      const h = Math.abs(top - tube.height[i]!) / high;
      if (h >= 1) continue;
      const from = rim(tube.angle[i]!);
      this.shape.at.set(this.outside(add(from, add(this.where(offset + i), from, -1), h), meets).p, 3 * (offset + i));
    }
  }

  /** Col droit d'un gilet : deux bandes de boutonnage montent le long de ses bouts. */
  private standing(part: Part): Part[] {
    const along = (q: Part): boolean => banded(q) && this.tied(q, (o) => o === part).length > 0 && this.tied(q, (o) => o !== part).length > 0;
    const bands = part.tube || banded(part) ? [] : this.parts.filter(along);
    return bands.length > 1 ? bands : [];
  }

  /** Col droit d'un gilet porte : pose le long de la peau, il se resserrerait et ses bouts se croiseraient. Au sol, voir `raised`. */
  stands(part: Part): boolean {
    return this.folds && this.standing(part).length > 0;
  }

  /** Cols droits d'un gilet etale au sol, et le haut de leurs bandes : places au dessin. */
  raised(): Raised[] {
    return this.folds ? [] : this.parts.flatMap((part): Raised[] => {
      const bands = this.standing(part);
      if (bands.length === 0) return [];
      const { x, y } = relax(part.mesh);
      const seam = this.tied(part, (o) => !bands.includes(o)).sort(([a], [b]) => x[a - part.offset]! - x[b - part.offset]!);
      const [first, last] = [x[seam[0]![0] - part.offset]!, x[seam[seam.length - 1]![0] - part.offset]!];
      const own = seam.map(([i]) => x[i - part.offset]!);
      const foot = seam.map(([i]) => y[i - part.offset]!);
      const columns = [...spread(part, x, first, last)].map((at, k) => {
        const next = own.findIndex((o) => o > at);
        const from = Math.max(0, (next < 0 ? own.length - 1 : next) - 1);
        const share = Math.min(1, (at - own[from]!) / Math.max(1e-6, own[from + 1]! - own[from]!));
        return { i: part.offset + k, from, share, high: y[k]! - foot[from]! - share * (foot[from + 1]! - foot[from]!) };
      });
      // Etalee, la bande de cotes se courbe : tout un rang est a la meme hauteur
      const rows = new Map<number, number[]>();
      const rowIn = ({ f, mesh }: Part, k: number): number => f.nodes[mesh.points[k]!.node]?.row ?? 0;
      const rowOf = (k: number): number => rowIn(part, k);
      columns.forEach(({ high }, k) => rows.set(rowOf(k), [...(rows.get(rowOf(k)) ?? []), high]));
      const heights = new Map([...rows].map(([row, all]) => [row, Math.max(0, median(all))]));
      const collar = columns.map((q, k) => ({ ...q, high: heights.get(rowOf(k))! }));
      const top = Math.max(...heights.values());
      const beside = bands.flatMap((band) => {
        const sheet = relax(band.mesh);
        const pairs = this.tied(band, () => true).map(([i, j]) => ({ x: sheet.x[i - band.offset]!, y: sheet.y[i - band.offset]!, i, j }));
        const [up, down] = [true, false].map((on) => pairs.filter(({ j }) => (this.partOf(j) === part) === on)) as [typeof pairs, typeof pairs];
        const way = median(up.map((q) => q.y)) > median(down.map((q) => q.y)) ? 1 : -1;
        // Du dernier rang qui tient au devant, au pied du col, jusqu'au bout de la bande, en haut : des rangs egaux
        const under = down.reduce((a, b) => (way * b.y > way * a.y ? b : a));
        const foot = way * under.y;
        const lowest = rowIn(band, under.i - band.offset);
        const base = [...sheet.x.keys()].filter((k) => rowIn(band, k) === lowest);
        const long = sheet.y.reduce((m, y) => Math.max(m, way * y), -Infinity) - foot;
        const onto = up.reduce((a, b) => (collar[b.j - part.offset]!.high > collar[a.j - part.offset]!.high ? b : a)).j;
        const side = x[onto - part.offset]! > (first + last) / 2 ? 1 : -1; // vers l'autre bout du col
        const edge = median(up.map((q) => q.x));
        const over = top - collar[onto - part.offset]!.high;
        return [...sheet.y].flatMap((y, k): Beside[] => {
          if (way * (rowIn(band, k) - lowest) <= 0) return [];
          const away = (b: number): number => Math.abs(sheet.x[b]! - sheet.x[k]!);
          const below = base.reduce((a, b) => (away(b) < away(a) ? b : a));
          return [{ i: band.offset + k, onto, foot: band.offset + below, across: side * Math.abs(sheet.x[k]! - edge), share: (way * y - foot) / long, over, way }];
        });
      });
      return [{ rim: seam.map(([, j]) => j), collar, bands: beside }];
    });
  }

  /** Bordure relevee le long d'un bord deja en place, ou cousue a lui par son dernier rang (`way` -1) : elle le suit maille a maille et s'en ecarte. */
  private edge(part: Part, sheet: { x: Float64Array; y: Float64Array }, pairs: readonly [number, number][], way: 1 | -1): void {
    const { offset } = part;
    const rim = pairs.map(([i, j]) => ({ x: sheet.x[i - offset]!, y: sheet.y[i - offset]!, p: this.where(j), j })).sort((a, b) => a.x - b.x);
    const away = new Map<number, V>(rim.map(({ j }) => [j, [0, 0, 0]]));
    for (const q of this.parts) {
      if (!q.placed) continue;
      for (const l of q.mesh.links) {
        const [a, b] = [l.a + q.offset, l.b + q.offset];
        const d = away.has(a) || away.has(b) ? add(this.where(a), this.where(b), -1) : undefined;
        if (d && away.has(a)) away.set(a, add(away.get(a)!, d));
        if (d && away.has(b)) away.set(b, add(away.get(b)!, d, -1));
      }
    }
    // Col droit : il monte tout droit, et ses bandes partent vers l'autre cote a l'horizontale ; ni la peau ni le menton ne les devient
    const upright = this.stands(part);
    const collars = this.parts.filter((q) => this.stands(q));
    const straight = new Map<number, V>();
    for (const [j, d] of away) {
      if (upright) straight.set(j, UP);
      else if (collars.includes(this.partOf(j))) straight.set(j, [Math.sign(d[0]), 0, 0]);
    }
    const last = rim.length - 1;
    const frames = rim.map((q, i) => {
      const u = unit(add(rim[Math.min(last, i + 3)]!.p, rim[Math.max(0, i - 3)]!.p, -1));
      const out = straight.get(q.j) ?? rim.slice(Math.max(0, i - 3), i + 4).reduce((t, { j }) => add(t, away.get(j)!), [0, 0, 0] as V);
      return { ...q, u, v: unit(add(out, u, -dot(out, u))) };
    });
    /** Du bord, de maille en maille le long de la peau ; un rang plus loin par place. */
    const paths = new Map<number, { p: V; v: V }[]>();
    const along = (i: number, far: number): { p: V; v: V } => {
      const { p, v, j } = frames[i]!;
      const path = paths.get(i) ?? [{ p, v }];
      paths.set(i, path);
      const n = Math.floor(far);
      while (path.length < n + 2) {
        const old = path[path.length - 1]!;
        const way = straight.get(j);
        const next = way ? add(old.p, way) : this.outside(add(old.p, old.v), this.meets[j]!).p;
        path.push({ p: next, v: way ? v : unit(add(next, old.p, -1)) });
      }
      const [a, b] = [path[n]!, path[n + 1]!];
      return { p: add(a.p, add(b.p, a.p, -1), far - n), v: a.v };
    };
    let near = 0;
    const across = upright ? spread(part, sheet.x, rim[0]!.x, rim[last]!.x) : sheet.x;
    part.mesh.points.map((_, k) => k).sort((a, b) => across[a]! - across[b]!).forEach((k) => {
      const x = across[k]!;
      while (near < last && Math.abs(frames[near + 1]!.x - x) <= Math.abs(frames[near]!.x - x)) near++;
      const { u, y, j } = frames[near]!;
      const { p, v } = along(near, Math.abs(sheet.y[k]! - y));
      this.shape.at.set(add(p, u, x - frames[near]!.x), 3 * (offset + k));
      this.shape.u.set(u, 3 * (offset + k));
      this.shape.v.set([v[0] * way, v[1] * way, v[2] * way], 3 * (offset + k));
      this.meets[offset + k] = this.meets[j]!;
    });
    part.placed = true;
  }

  /** Bande tricotee le long d'un bord, une maille du bord prise a la fin des rangs : elle le suit rang a rang et s'en ecarte de sa largeur. */
  band(part: Part): void {
    const { offset, mesh } = part;
    const pairs = this.tied(part, (o) => o.placed);
    if (pairs.length < 2) return;
    const { x, y } = relax(mesh);
    this.edge(part, { x: y, y: x }, pairs, 1);
    const side = Math.sign(middle(mesh.points.map((_, i): V => [x[i]!, 0, 0]))[0] - middle(pairs.map(([i]): V => [x[i - offset]!, 0, 0]))[0]) || 1;
    // Les rangs montent le long du bord, les mailles s'en ecartent
    for (let i = offset; i < offset + mesh.points.length; i++) {
      const [along, away] = [this.shape.u, this.shape.v].map((m) => [...m.subarray(3 * i, 3 * i + 3)] as V) as [V, V];
      this.shape.u.set([away[0] * side, away[1] * side, away[2] * side], 3 * i);
      this.shape.v.set(along, 3 * i);
    }
  }

  /** Cordon : chaque rang part de la maille du bord avec laquelle il est tricote. */
  private thread(part: Part, pairs: readonly [number, number][]): void {
    const { offset, mesh, f } = part;
    const row = (i: number): number => f.nodes[mesh.points[i]!.node]?.row ?? 0;
    const stops = pairs.map(([i, j]) => ({ r: row(i - offset), j })).sort((a, b) => a.r - b.r);
    mesh.points.forEach((_, i) => {
      const { j } = stops.reduce((a, b) => (Math.abs(b.r - row(i)) < Math.abs(a.r - row(i)) ? b : a));
      for (const m of [this.shape.at, this.shape.u, this.shape.v]) m.copyWithin(3 * (offset + i), 3 * j, 3 * j + 3);
      this.meets[offset + i] = this.meets[j]!;
    });
    part.placed = true;
  }

  /**
   * Fond de poche : une autre piece reprend ses dernieres mailles entre celles d'un panneau `outer`. Il double ce panneau, dont chaque
   * maille tient la sienne, et se dessine dessous.
   */
  line(part: Part, outer: Part): void {
    const { offset, mesh, f } = part;
    const { tube } = outer;
    const next = this.parts.find((q) => q !== part && q !== outer && [part, outer].every((o) => q.f.start.some((l) => this.parts[q.f.loops[l]?.origin?.piece ?? -1] === o)));
    if (!next || !tube || f.start.some((l) => f.loops[l]?.origin)) return;
    const from = next.f.start.map((l) => next.f.loops[l]?.origin);
    const own = from.flatMap((o, i) => (o && this.parts[o.piece] === part ? [i] : []));
    // Le dernier rang du panneau se referme sur l'ouverture : c'est la maille du dessous qui dit ou elle est
    const [a, b] = [own[0]! - 1, own[own.length - 1]! + 1].map((i) => {
      const point = from[i] ? outer.mesh.ofLoop[from[i]!.loop] : undefined;
      return outer.mesh.links.find((l) => l.b === point && l.dy !== 0)?.a;
    });
    if (a === undefined || b === undefined) return;
    const sheet = relax(mesh);
    const [left, high] = [sheet.x.reduce((m, x) => Math.min(m, x), Infinity), sheet.y.reduce((m, y) => Math.max(m, y), 0)];
    const share = (x: number): number => (x - left + 1) / (sheet.width + 2);
    // L'aiguille va de droite a gauche, les x de gauche a droite
    const angle = (x: number): number => tube.angle[b]! + (tube.angle[a]! - tube.angle[b]!) * share(x);
    const top = Math.min(tube.height[a]!, tube.height[b]!);
    mesh.points.forEach((_, i) => {
      const [t, h] = [angle(sheet.x[i]!), top - (high - sheet.y[i]!)];
      let [best, near] = [0, Infinity];
      tube.angle.forEach((v, q) => {
        const d = Math.hypot((v - t) * tube.radius[q]!, tube.height[q]! - h);
        if (d < near) [best, near] = [q, d];
      });
      const j = outer.offset + best;
      for (const m of [this.shape.at, this.shape.u, this.shape.v]) m.copyWithin(3 * (offset + i), 3 * j, 3 * j + 3);
      this.meets[offset + i] = this.meets[j]!;
      const away = high - sheet.y[i]!;
      if (away < 0.5) return;
      this.ties.push([j, offset + i]);
      this.under[offset + i] = UNDER * Math.min(1, away / 2);
    });
    part.placed = true;
  }

  /**
   * Grand col deja en place, reuni a l'encolure par ses mailles `seam` : sa moitie libre se rabat dehors sur l'autre, dont chaque maille tient la
   * sienne, et se dessine dessus. Un col chale, plus etroit aux deux bouts qui se croisent, n'y est pas plie : le pli monte de la vers la nuque.
   */
  fold(part: Part, { own, seam, x, far, round }: Collar): void {
    const { offset, f } = part;
    const [side, height] = middle(seam.map((i) => this.where(offset + i)));
    const { armpit, shoulderLeft } = this.body.at;
    if (!this.folds || /capuche|hood/i.test(f.piece) || height < armpit * this.k || Math.abs(side) > 0.4 * shoulderLeft[0] * this.k) return;
    const apart = (i: number, j: number): number => (round === undefined ? x[i]! - x[j]! : x[i]! - x[j]! - round * Math.round((x[i]! - x[j]!) / round));
    const column = (at: number): number => (round === undefined ? Math.round(at) : ((Math.round(at) % round) + round) % round);
    const columns = new Map<number, number[]>();
    for (const i of own) {
      const c = column(x[i]!);
      const same = columns.get(c);
      if (same) same.push(i);
      else columns.set(c, [i]);
    }
    const around = (c: number): number[] => [c - 1, c, c + 1].flatMap((q) => columns.get(column(q)) ?? []);
    const wide = new Map([...columns.keys()].map((c) => [c, around(c).reduce((m, i) => Math.max(m, far[i]!), 0)]));
    const [high, ...ends] = [Math.max(...wide.values()), wide.get(Math.min(...wide.keys()))!, wide.get(Math.max(...wide.keys()))!];
    if (high < FOLDED * this.k) return;
    const low = Math.max(...ends) < high / 2 ? Math.max(...ends) : 0;
    const crease = (c: number): number => wide.get(c)! - (high / 2) * Math.max(0, (wide.get(c)! - low) / (high - low));
    for (const i of own) {
      const c = column(x[i]!);
      const over = far[i]! - crease(c);
      if (over <= 0) continue;
      const off = (j: number): number => Math.hypot(apart(j, i), far[j]! - (crease(c) - over));
      const j = around(c).filter((q) => far[q]! <= crease(column(x[q]!))).reduce((a, b) => (off(b) < off(a) ? b : a));
      for (const m of [this.shape.at, this.shape.u, this.shape.v]) m.copyWithin(3 * (offset + i), 3 * (offset + j), 3 * (offset + j) + 3);
      for (let q = 3 * (offset + i); q < 3 * (offset + i) + 3; q++) this.shape.v[q]! *= -1;
      this.ties.push([offset + j, offset + i]);
      this.under[offset + i] = UNDER * Math.min(1, over / 2); // retournee, elle s'enfonce vers le dehors
    }
  }

  /** Pose une piece a plat contre ses voisines deja en place : le long d'un bord, sinon d'un seul bloc. */
  lay(part: Part, onto: (o: Part) => boolean = () => true): void {
    const pairs = this.tied(part, (o) => o.placed && onto(o));
    if (pairs.length === 0) return;
    if (cord(part.f)) {
      this.thread(part, pairs);
      return;
    }
    if (banded(part)) {
      this.band(part);
      if (part.placed) return;
    }
    const { offset, mesh } = part;
    const sheet = relax(part.f.construction === 'round' ? buildMesh(part.f) : mesh);
    const row = (i: number): number => part.f.nodes[mesh.points[i - offset]!.node]?.row ?? 0;
    // Relevee par son montage, ou cousue par ses dernieres mailles : elle suit le bord
    const last = part.f.rows[part.f.rows.length - 1]?.number ?? 0;
    for (const [own, n, way] of [[0, part.f.start.length, 1], [last, part.f.live.length, -1]] as const) {
      const rim = pairs.filter(([i]) => row(i) === own);
      if (rim.length <= 10 || new Set(rim.map(([i]) => i)).size <= 0.6 * n) continue;
      this.edge(part, sheet, rim, way);
      this.fold(part, apartCollar(sheet, rim.map(([i]) => i - offset)));
      return;
    }
    const local = (i: number): V => [sheet.x[i - offset]!, sheet.y[i - offset]!, 0];
    const [from, to] = [middle(pairs.map(([i]) => local(i))), middle(pairs.map(([, j]) => this.where(j)))];
    // Rotation qui rapproche les mailles reunies et le sens du tricot de part et d'autre
    const m: V[] = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (const [i, j] of pairs) {
      const [p, q] = [add(local(i), from, -1), add(this.where(j), to, -1)];
      const u = [...this.shape.u.subarray(3 * j, 3 * j + 3)] as V;
      const v = [...this.shape.v.subarray(3 * j, 3 * j + 3)] as V;
      const n = cross(u, v);
      for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) m[r]![k]! += q[r]! * p[k]! + 2 * (k === 0 ? u[r]! : k === 1 ? v[r]! : 2 * n[r]!);
    }
    const [x, y] = square([m[0]![0], m[1]![0], m[2]![0]], [m[0]![1], m[1]![1], m[2]![1]]);
    mesh.points.forEach((_, k) => {
      const d = add(local(offset + k), from, -1);
      this.shape.at.set(add(add(to, x, d[0]), y, d[1]), 3 * (offset + k));
      this.shape.u.set(x, 3 * (offset + k));
      this.shape.v.set(y, 3 * (offset + k));
      this.meets[offset + k] = this.meets[pairs[0]![1]]!;
    });
    part.placed = true;
  }
}

/**
 * Col tricote en rond avec l'empiecement : les tours sans changement de nombre de mailles entre l'encolure et le bord libre (`down` : par la,
 * l'empiecement commence). `tall` : sa hauteur ; `row` : son dernier rang vers l'encolure.
 */
function collarOf({ f, mesh, tube }: Part, down: boolean): Collar & { tall: number; row: number } | undefined {
  const { first, last, most } = rings(f);
  const n = down ? first : last;
  const rows = f.rows.filter((r) => r.count > 0);
  if (!down) rows.reverse();
  const end = rows.findIndex((r) => r.count !== n || r.turned);
  if (!tube || f.construction !== 'round' || end < 1 || n > COLLAR * most) return undefined;
  const row = rows[end - 1]!.number;
  const levels = new Map<number, number[]>();
  mesh.points.forEach((pt, i) => {
    const own = f.nodes[pt.node]?.row ?? 0;
    if (down ? own > row : own < row) return;
    const level = levels.get(own);
    if (level) level.push(i);
    else levels.set(own, [i]);
  });
  const seam = levels.get(row) ?? [];
  // D'un tour a l'autre, et non maille a maille : les rangs raccourcis du dos penchent l'encolure
  const high = (is: readonly number[]): number => is.reduce((sum, i) => sum + tube.height[i]!, 0) / is.length;
  const far = new Float64Array(mesh.points.length);
  for (const level of levels.values()) for (const i of level) far[i] = Math.abs(high(level) - high(seam));
  return { own: [...levels.values()].flat(), seam, x: tube.angle.map((a) => (a * n) / (2 * Math.PI)), far, round: n, tall: far.reduce((a, b) => Math.max(a, b), 0), row };
}

/** Col tricote a part, deplie : la distance a l'encolure est celle de la maille `seam` la plus proche. */
function apartCollar({ x, y }: { x: Float64Array; y: Float64Array }, seam: number[]): Collar {
  return { own: [...x.keys()], seam, x, far: y.map((h, i) => seam.reduce((m, j) => Math.min(m, Math.hypot(x[j]! - x[i]!, y[j]! - h)), Infinity)) };
}

/** Deux vecteurs unitaires perpendiculaires proches de (a, b). */
function square(a: V, b: V): [V, V] {
  const [x, y] = [unit(a), unit(b)];
  const [s, d] = [unit(add(x, y)), unit(add(x, y, -1))];
  return [unit(add(s, d)), unit(add(s, d, -1))];
}

/** Mailles du plus grand tour, du premier et du dernier. */
function rings(f: Fabric): { first: number; last: number; most: number } {
  const counts = [f.start.length, ...f.rows.map((r) => r.count)].filter((n) => n > 0);
  return { first: counts[0] ?? 0, last: f.live.length || (counts[counts.length - 1] ?? 0), most: Math.max(...counts) };
}

export function dress(p: Pattern, fabrics: readonly Fabric[], stand: Stand, seams: readonly Seam[] = [], folds = true): Outfit {
  const sewn = stand === 'torso' ? panels(p, fabrics) : undefined;
  const sts = gauge(p, sewn);
  const k = sts / 10;
  const fit = new Fitting(p, fabrics, k, stand === 'torso', seams, folds && stand === 'torso');
  const { parts } = fit;
  const tubes = parts.filter((q) => q.tube).sort((a, b) => b.mesh.points.length - a.mesh.points.length);
  const main = tubes[0] as Part;
  const tall = (q: Part): number => q.tube!.height.reduce((a, b) => Math.max(a, b), 0);
  const scaled = (q: P3): V => [q[0] * k, q[1] * k, q[2] * k];
  const line = (front: V, ...ps: P3[]): Axis => new Axis(ps.map(scaled), front);
  /** Angle moyen des points de `q` faits par ces mailles. */
  const facingOf = (q: Part, takes: (node: number, point: number) => boolean): number | undefined => {
    const own = q.mesh.points.flatMap((pt, i) => (takes(pt.node, i) ? [q.tube!.angle[i]!] : []));
    return own.length > 0 ? circular(own) : undefined;
  };
  /** Rangs raccourcis : le dos d'un pull, le talon d'une chaussette. */
  const turned = (q: Part): number | undefined => {
    if (q.f.construction !== 'round') return Math.PI; // ouvert devant : les rangs commencent au milieu du devant
    const rows = new Set(q.f.rows.filter((r) => r.turned).map((r) => r.number));
    return facingOf(q, (n) => rows.has(q.f.nodes[n]?.row ?? -1));
  };
  /** Mailles d'une piece reunies a certaines autres. */
  const towards = (q: Part, to: (o: Part) => boolean): number | undefined => {
    const own = new Set(fit.tied(q, to).map(([i]) => i - q.offset));
    return facingOf(q, (_, i) => own.has(i));
  };
  const centre = (q: Part, to: (o: Part) => boolean): V => middle(fit.tied(q, to).map(([, j]) => fit.where(j)));

  /** Angle du dos d'un empiecement : a mi-chemin des deux manches, du cote des rangs raccourcis, sinon du plus petit ecart. */
  const behind = (yoke: Part, sleeves: readonly Part[]): number => {
    const hint = turned(yoke);
    const arms = sleeves.map((s) => towards(yoke, (o) => o === s)).filter((a) => a !== undefined);
    if (arms.length === 1) {
      // Une seule manche decrite : l'autre est restee en attente en face
      const held = yoke.f.nodes.flatMap((n) => (n.st === 'hold' ? n.inputs : [])).map((l) => yoke.tube!.angle[yoke.mesh.ofLoop[l] ?? -1]).filter((a) => a !== undefined);
      const other = held.filter((a) => Math.cos(a - arms[0]!) < 0);
      if (other.length > 0) arms.push(circular(other));
    }
    if (arms.length !== 2) return hint ?? (arms.length > 0 ? circular(arms) : 0);
    const gap = Math.atan2(Math.sin(arms[1]! - arms[0]!), Math.cos(arms[1]! - arms[0]!));
    const middle = arms[0]! + gap / 2;
    return hint !== undefined && Math.cos(hint - middle) < 0 ? middle + Math.PI : middle;
  };

  let weight = 0;
  let above: V = [0, 0, 1];

  if (sewn) {
    // Dos et devant, chacun sur une moitie du buste ; puis le second cote de l'encolure ; puis les manches
    const sides = [sewn.back, ...sewn.front].map((f) => parts.find((q) => q.f === f) as Part);
    const around = sides.reduce((s, q) => s + rings(q.f).most, 0);
    // Un poncho couvre aussi les bras : bien plus large que le buste
    const bust = girth((around / k / 1.07) * (sewn.cape ? CAPE : 1));
    const rowOf = (q: Part, i: number): number => q.f.nodes[q.mesh.points[i]!.node]?.row ?? 0;
    // Une manche se coud le long du bord du dos ; un col, sur ses derniers rangs
    const sleeves = tubes.filter((q) => !sides.includes(q) && q.f !== sewn.under && tall(q) >= BORDER * rings(q.f).most
      && new Set(fit.tied(sides[0]!, (o) => o === q).map(([i]) => rowOf(sides[0]!, i - sides[0]!.offset))).size > 0.1 * sewn.back.rows.length);
    const body = fit.body = mannequin(wearer(bust, sleeves, k), sewn.cape ? 0.2 : undefined);
    const spine = line([0, 0, 1], body.at.neck, [0, 0, 0]);
    const deep = (0.82 * around) / (2 * Math.PI);
    const upper = PART.torso | PART.head | PART.armLeft | PART.armRight;
    // Il descend mieux sur les epaules qu'il n'y remonte ; mais ouvert devant, sa bordure doit rester sous la
    // tete, et monte sur un corps en rond, c'est ce corps qui remonterait
    // Ni manche ni grand col, qui se froisserait autour du cou : rien que des bordures
    const bare = !sewn.cape && tubes.every((q) => sides.includes(q) || tall(q) < BORDER * rings(q.f).most);
    const high = sewn.front.length > 1 || sewn.under ? 1 : bare ? BARE : HUNG;
    const hung = { q: sides[0]!, s: 0, way: 1 };
    /** Mailles d'un panneau cousues aux autres panneaux : les cotes, et l'epaule sur quelques rangs. */
    const seamed = (q: Part): number[] => (sewn.cape ? [] : fit.tied(q, (o) => o !== q && sides.includes(o)).map(([a]) => a - q.offset));
    /** Panneau tricote de bas en haut : la couture des cotes laisse l'emmanchure libre au-dessus d'elle ; sinon `full`, ses rangs les plus larges, le disent. */
    const upward = (q: Part, full: readonly number[]): boolean => {
      // Chaque rang une fois : l'epaule, cousue elle aussi, n'en occupe que quelques-uns
      const seam = [...new Set(seamed(q).map((i) => rowOf(q, i)))];
      const middle = median(seam) / q.f.rows.length;
      return seam.length > 0.3 * q.f.rows.length && Math.abs(middle - 0.5) > 0.1 ? middle < 0.5 : median(full) < 0.55 * q.f.rows.length;
    };
    /** Epaules tombantes (des manches, un panneau qui ne se resserre pas en haut) : place le long du corps qui met le haut de la couture des cotes a l'aisselle. */
    const dropped = (q: Part, way: 1 | -1, first: number, last: number): number => {
      const n = q.f.rows.length;
      const seam = seamed(q).filter((i) => (way < 0 ? rowOf(q, i) < 0.9 * n : rowOf(q, i) > 0.1 * n));
      // Une manche se coud le long du bord, un col sur le dernier rang
      const sleeve = new Set(fit.tied(q, (o) => !sides.includes(o)).map(([a]) => rowOf(q, a - q.offset))).size > 0.1 * n;
      if (!sleeve || seam.length === 0 || (way < 0 ? last < 0.9 * n : first > 0.1 * n)) return -Infinity;
      return (body.at.neck[1] - body.at.armpit) * k - seam.reduce((m, i) => Math.min(m, way * q.tube!.height[i]!), Infinity);
    };
    sides.forEach((q) => {
      const { most } = rings(q.f);
      const full = q.f.rows.flatMap((r, j) => (r.count >= FULL * most ? [j] : []));
      const [first, last] = [q.f.rows[full[0] ?? 0]!.number, q.f.rows[full[full.length - 1] ?? 0]!.number];
      const up = upward(q, full);
      const way = up ? -1 : 1;
      // Un devant se met a la hauteur du dos, d'apres leur couture : son haut est parfois une piece a part
      const level = q === hung.q ? [] : fit.tied(q, (o) => o === hung.q)
        .map(([a, b]) => hung.s + hung.way * hung.q.tube!.height[b - hung.q.offset]! - way * q.tube!.height[a - q.offset]!);
      const s = level.length > 0 ? median(level) : Math.max((up ? tall(q) : 0) - high * k, dropped(q, way, first, last));
      if (q === hung.q) Object.assign(hung, { s, way });
      fit.slip(q, spine, s, way, sector(sewn, q.f)!.turn, PART.torso | PART.head, deep);
      q.mesh.points.forEach((pt, j) => {
        const row = q.f.nodes[pt.node]?.row ?? 0;
        const rise = up ? (row - last) / Math.max(1, q.f.rows.length - last) : (first - row) / Math.max(1, first);
        if (sewn.cape) fit.meets[q.offset + j] = PART.torso | PART.head | PART.armLeft | PART.armRight | PART.handLeft | PART.handRight | PART.legLeft | PART.legRight;
        else if (rise <= 0) fit.meets[q.offset + j] = PART.torso | PART.legLeft | PART.legRight;
        else if (rise > 0.6) fit.meets[q.offset + j] = upper; // plus bas, le bras sort par l'emmanchure
      });
    });
    const onto = (q: Part): (number | undefined)[] => q.f.start.map((l) => q.f.loops[l]?.origin?.piece);
    for (const q of parts) if (!q.placed && !q.tube) for (const side of sides) if (!q.placed) fit.line(q, side);
    // Haut des panneaux : il les continue ; a une epaule, il se coud ensuite.
    for (const q of parts) {
      const from = new Set(onto(q));
      if (q.placed || q.tube || from.has(undefined) || ![...from].every((o) => parts[o ?? -1]?.placed)) continue;
      fit.lay(q, (o) => from.has(parts.indexOf(o)));
    }
    const under = parts.find((q) => q.f === sewn.under);
    if (under) fit.follow(under, spine, 1, PART.torso | PART.legLeft | PART.legRight, deep);
    for (const q of parts) {
      // Une piece en rond relevee le long d'un bord est un col ou une bordure, pas une manche
      if (q.placed || !q.tube || (q.f.construction === 'round' && onto(q).some((o) => o !== undefined))) continue;
      const [side] = centre(q, (o) => o.placed);
      // Reunie au milieu du corps et non sur un cote : un col tricote a plat puis referme par une couture, dresse autour du cou
      if (Math.abs(side) < 0.4 * body.at.shoulderLeft[0]) {
        fit.follow(q, spine, -1, PART.torso | PART.head);
        const seam = fit.tied(q, (o) => o.placed).map(([i]) => i - q.offset);
        fit.fair(q);
        fit.fold(q, apartCollar({ x: q.tube.angle.map((a, i) => a * q.tube!.radius[i]!), y: q.tube.height }, seam));
        continue;
      }
      if (tall(q) < BORDER * rings(q.f).most) continue; // bordure d'emmanchure : elle suivra le bord
      const left = side > 0;
      const [a, b] = left ? [body.at.shoulderLeft, body.at.wristLeft] : [body.at.shoulderRight, body.at.wristRight];
      fit.follow(q, line([0, 0, 1], a, b), 1, left ? PART.armLeft : PART.armRight);
      fit.clear(q, unit(add(b, a, -1)));
    }
    weight = WEIGHT;
  } else if (stand === 'torso' && gathered(fabrics)) {
    shoulders(fit, gathered(fabrics)!);
    weight = WEIGHT;
  } else if (stand === 'torso') {
    // Empiecement : la piece qui part de plusieurs autres, sinon la plus grande
    const from = (q: Part): number => new Set(q.f.start.map((l) => q.f.loops[l]?.origin?.piece).filter((o) => o !== undefined)).size;
    // Un col part aussi de plusieurs pieces, mais jamais des mailles que le corps a laissees sur l'aiguille
    const live = new Set(main.f.live);
    const yoke = tubes.find((q) => from(q) > 1 && q.f.start.some((l) => {
      const o = q.f.loops[l]?.origin;
      return o && parts[o.piece] === main && live.has(o.loop);
    })) ?? main;
    const early = parts.find((q) => q.f === opening(fabrics));
    if (early) agape(early, main.f.start.length - early.f.live.length);
    // Relevee sur le montage ou sur plusieurs pieces : un col
    const top = new Set(yoke.f.start);
    const collar = (q: Part): boolean => from(q) > 1 || q.f.start.length > 0 && q.f.start.every((l) => {
      const o = q.f.loops[l]?.origin;
      return o && parts[o.piece] === yoke && top.has(o.loop);
    });
    const around = tubes.filter((q) => q !== yoke && q !== early && !collar(q) && fit.tied(yoke, (o) => o === q).length > 0);
    const below = around.length > 2 ? around[0] : undefined;
    const sleeves = around.filter((q) => q !== below);
    const split = yoke.f.nodes.find((n) => n.st === 'hold')?.row ?? Infinity;
    const chest = below ? rings(below.f).most : Math.max(0, ...yoke.f.rows.filter((r) => r.number > split).map((r) => r.count));
    const neck = Math.min(rings((early ?? yoke).f).first, rings(yoke.f).last || Infinity) / k;
    const bust = girth(chest > 0 ? chest / k / 1.07 : 2 * neck);
    /** Poncho : ni manches ni emmanchures ; les bras sont dessous, le long du corps. */
    const cape = around.length === 0 && split === Infinity;
    const body = fit.body = mannequin(wearer(bust, sleeves, k), cape ? 0.2 : undefined);
    const spine = line([0, 0, 1], body.at.neck, [0, 0, 0]);
    const down = rings(yoke.f).first <= rings(yoke.f).last || yoke.f.live.length === 0 && split < Infinity;
    // L'encolure se pose au cou, et le col monte de la : accroche par son bord, un grand col tirerait les emmanchures sous les bras
    const collared = early ? undefined : collarOf(yoke, down);
    const start = -Math.max(ABOVE * k, collared?.tall ?? 0);
    const deep = (0.82 * bust * 1.07 * k) / (2 * Math.PI);
    const back = behind(yoke, sleeves);
    const upper = PART.torso | PART.head | PART.armLeft | PART.armRight | (cape ? PART.handLeft | PART.handRight | PART.legLeft | PART.legRight : 0);
    /** Le bas passe les hanches : sans les jambes, il se refermerait sous le torse. */
    const lower = PART.torso | PART.legLeft | PART.legRight;
    const over = sleeved(yoke);
    /** Dernier rang au-dessus de l'aisselle, le col non compris. */
    const held = down && collared ? collared.row + ARMPIT * (split - collared.row) : ARMPIT * split;
    if (early) {
      fit.slip(early, spine, start, 1, 0, upper, deep);
      fit.follow(yoke, spine, 1, upper, deep, undefined, over);
    } else fit.slip(yoke, spine, down ? start : start + tall(yoke), down ? 1 : -1, Math.PI - back, upper, deep, over);
    yoke.mesh.points.forEach((pt, i) => {
      const { row = 0, st = '' } = yoke.f.nodes[pt.node] ?? {};
      // Le bras sort au bas de l'emmanchure : les mailles montees dessous et leurs voisines ne passent pas par-dessus lui, la manche si
      if (row > split || (row === split && st === 'co') || row > held && !over.has(i)) fit.meets[yoke.offset + i] = lower;
    });
    if (collared) fit.fold(yoke, collared);
    if (below) fit.follow(below, spine, 1, lower, deep);
    for (const s of sleeves) {
      const left = centre(s, (o) => o === yoke)[0] > 0;
      const [a, b] = left ? [body.at.shoulderLeft, body.at.wristLeft] : [body.at.shoulderRight, body.at.wristRight];
      fit.follow(s, line([0, 0, 1], a, b), 1, left ? PART.armLeft : PART.armRight);
    }
    weight = WEIGHT;
  } else if (stand === 'foot') {
    // Le pied : la piece fermee au bout par elle-meme, ou commencee par la pointe
    const afterthought = main.f.nodes.some((n) => n.st === 'waste');
    const own = (q: Part): boolean => q.f.nodes.length > 0 && (p.joins ?? []).some((j) => j.a.of === q.f.piece && j.b.of === q.f.piece);
    const foot = afterthought ? main : tubes.find(own) ?? main;
    const toeFirst = afterthought || (!own(foot) && rings(foot.f).first < rings(foot.f).last);
    const heelRow = afterthought ? main.f.nodes.find((n) => n.st === 'waste')?.row ?? 0 : 0;
    const single = tubes.length === 1 || afterthought;
    const round = median(foot.f.rows.map((r) => r.count).filter((n) => n > 0)) / k;
    const long = single && heelRow === 0 ? round * 1.08 : afterthought ? reach(foot, heelRow) / k / 0.74 : tall(foot) / k / 0.8;
    const height = (168 * long) / 25;
    above = [1, 0, 0]; // une chaussette se pose sur le cote
    const body = fit.body = mannequin(measures(height, 92 * (height / 168), { foot: long, ankle: round, calf: 1.25 * round }));
    const { ankleLeft: ankle, toeLeft: toe, heelLeft: heel } = body.at;
    const leg = line([0, 1, 1], [ankle[0], ankle[1] + 0.35 * height, ankle[2]], ankle, toe);
    const others = parts.filter((q) => q !== foot && (!q.tube || afterthought));
    const back = (afterthought ? facingOf(foot, (n) => foot.f.nodes[n]?.st === 'waste') : towards(foot, (o) => others.includes(o))) ?? turned(foot) ?? 0;
    const end = leg.length + 0.4 * k;
    /** Talon rapporte : son ouverture est au coin du pied. */
    const corner = leg.near(scaled(add(ankle, [0, -0.03 * height, 0])));
    fit.slip(foot, leg, afterthought ? corner + reach(foot, heelRow) : toeFirst ? end : end - tall(foot), toeFirst ? -1 : 1, Math.PI - back, PART.legLeft);
    for (const q of tubes.filter((o) => o !== foot)) {
      if (afterthought) fit.cap(q, scaled(heel), PART.legLeft);
      else fit.follow(q, leg, -1, PART.legLeft);
    }
    // Rabat du talon, a plat, derriere le talon : il descend de la jambe, meme tricotee apres lui ; sans elle, il monte du pied commence par la pointe
    const legs = tubes.filter((o) => o !== foot);
    let hung = !toeFirst;
    for (const q of parts.filter((o) => !o.tube && !o.placed)) {
      const before = q.f.start.map((l) => q.f.loops[l]?.origin?.piece).find((o) => o !== undefined);
      if (before === undefined || !parts[before]?.placed) continue;
      const sheet = relax(q.mesh);
      const r = (round * k) / (2 * Math.PI);
      q.tube = { angle: sheet.x.map((x) => (x - sheet.width / 2) / r), radius: sheet.x.map(() => r), height: sheet.y };
      const held = toeFirst && fit.tied(q, (o) => legs.includes(o)).length > 0;
      fit.follow(q, leg, toeFirst && !held ? -1 : 1, PART.legLeft, Infinity, held ? (o) => legs.includes(o) : (o) => o === parts[before]);
      hung ||= held;
    }
    if (hung) fit.root(foot, 0.3 * tall(foot), PART.legLeft, toeFirst);
  } else if (stand === 'hand') {
    const round = median(main.f.rows.map((r) => r.count).filter((n) => n > 0)) / k;
    const size = round / 19;
    const closed = rings(main.f).last < rings(main.f).most / 2;
    const usual = measures(168 * size, 92 * size, { hand: round * 1.03 });
    const palm = closed ? palmIn(main, HAND * usual.foot) : undefined;
    const body = fit.body = mannequin(palm === undefined ? usual : { ...usual, palm });
    const { shoulderLeft, wristLeft: wrist, handLeft: tip, thumbLeft, thumbBaseLeft } = body.at;
    const arm = line([0, 0, 1], add(wrist, unit(add(shoulderLeft, wrist, -1)), 20 * size), wrist, tip);
    const end = closed ? arm.length + 0.5 * k : arm.length - 0.42 * Math.hypot(...add(scaled(tip), scaled(wrist), -1));
    const thumb = facingOf(main, (n) => main.f.nodes[n]?.st === 'hold') ?? towards(main, () => true);
    const base = scaled(thumbBaseLeft);
    above = unit(cross(add(tip, wrist, -1), add(thumbLeft, thumbBaseLeft, -1))); // le pouce sur le cote
    if (above[2] < 0) above = [-above[0], -above[1], -above[2]];
    const { c, t, f } = arm.at(arm.near(base));
    const d = add(base, c, -1);
    fit.slip(main, arm, end - tall(main), 1, thumb === undefined ? 0 : Math.atan2(dot(d, cross(t, f)), dot(d, f)) - thumb, PART.handLeft | PART.armLeft);
    // Le gousset ne rencontre pas le pouce : entre lui et la main, des mailles resteraient prises
    for (const q of tubes.slice(1)) fit.follow(q, line([1, 0, 0], thumbBaseLeft, thumbLeft), 1, PART.thumbLeft);
  } else {
    const round = rings(main.f).most / k;
    const head = stand === 'head' ? Math.min(62, Math.max(30, round * 1.05)) : 56;
    const height = head >= 54 ? 168 : 50 + ((head - 34) / 20) * 100;
    const body = fit.body = mannequin(measures(height, head >= 54 ? 92 : 0.35 * height + 21, { head }));
    const { crown, brow, neck } = body.at;
    const up = line([0, 0, 1], neck, [neck[0], crown[1], brow[2]]);
    const closed = rings(main.f).last < rings(main.f).most / 4;
    const mid = stand === 'neck' ? add(neck, [0, 2, 0]) : brow;
    fit.slip(main, up, closed ? up.length + 0.5 * k - tall(main) : up.near(scaled(mid)) - tall(main) / 2, 1, 0, PART.head | PART.torso);
    weight = stand === 'neck' ? WEIGHT : 0;
  }

  // Le reste se pose de proche en proche
  for (let more = true; more;) {
    more = false;
    for (const q of parts) {
      if (q.placed) continue;
      fit.lay(q);
      more ||= q.placed;
    }
  }

  const lap = sewn && sewn.front.length > 1 || stand === 'torso' && (gathered(fabrics) || trunk(fabrics)?.construction === 'flat') ? laps(fit) : undefined;
  const seamed = facing(p, fabrics).flat();
  const raised = fit.raised();
  const apartFrom = new Set(raised.flatMap(({ collar, bands }) => [...collar, ...bands].map(({ i }) => i)));
  const links = [...parts.flatMap((q, piece) => {
    const open = opened(q, parts);
    const jumps = apart(q, new Set(seamed.flatMap(([of, l]) => (of === piece ? [l] : []))));
    return q.mesh.links.flatMap((l) => (open.get(l.a) === l.b || l.dy === 0 && jumps.has(l.b) ? [] : [{ ...l, a: l.a + q.offset, b: l.b + q.offset }]));
  }),
    ...[...fit.ties, ...(lap ? buttoned(p, fit, lap) : [])].map(([a, b]) => ({ a, b, dx: 0, dy: 0 })), ...continued(parts)]
    .filter(({ a, b }) => !apartFrom.has(a) && !apartFrom.has(b));
  return { above, meshes: parts.map((q) => q.mesh), offset: parts.map((q) => q.offset), links, ties: fit.ties, start: fit.shape, under: fit.under,
    ...(lap ? { lap } : {}), ...(raised.length > 0 ? { raised } : {}),
    ground: (points, share) => ground(fit.body, k, points ? Int32Array.from(points, (i) => fit.meets[i]!) : fit.meets, weight * share,
      stand === 'torso' || stand === 'neck' ? 0.08 * share : 0.4) };

  /** Moufle : longueur de la main dont le pouce sort au trou laisse pour lui, pres de l'ordinaire ; undefined sans trou. */
  function palmIn(q: Part, ordinary: number): number | undefined {
    const row = q.f.nodes.find((n) => n.st === 'hold' || n.st === 'waste')?.row;
    if (row === undefined) return undefined;
    return Math.min(PALM[1] * ordinary, Math.max(PALM[0] * ordinary, (tall(q) - reach(q, row)) / k / BEYOND));
  }

  /** Hauteur du tube au-dessus de son premier tour, a ce rang. */
  function reach(q: Part, row: number): number {
    const own = q.mesh.points.flatMap((pt, i) => (q.f.nodes[pt.node]?.row === row ? [q.tube!.height[i]!] : []));
    return own.length > 0 ? Math.max(...own) : tall(q);
  }
}

/** Mailles d'un empiecement laissees en attente pour les manches, et toutes celles d'en dessous. */
function sleeved({ f, mesh }: Part): Set<number> {
  const all = new Set(f.nodes.flatMap((n) => (n.st === 'hold' ? n.inputs.map((l) => mesh.ofLoop[l] ?? -1) : [])));
  // Du dernier rang au premier : une maille vient toujours apres celles qu'elle prend
  const below = mesh.links.filter((l) => l.dy !== 0).sort((a, b) => b.b - a.b);
  for (const { a, b } of below) if (all.has(b)) all.add(a);
  return all;
}

/** Fil de recuperation retire, dont une autre piece a repris les mailles : chaque maille du dessous, et celle du dessus dont elle est detachee. */
function opened(part: Part, parts: readonly Part[]): Map<number, number> {
  const piece = parts.indexOf(part);
  const { f, mesh } = part;
  const taken = new Set(parts.flatMap((q) => (q === part ? [] : q.f.start.flatMap((l) => {
    const o = q.f.loops[l]?.origin;
    return o?.piece === piece ? [o.loop] : [];
  }))));
  return new Map(f.nodes.flatMap((n) => {
    const [below, above] = [n.inputs[0] ?? -1, n.outputs[0] ?? -1];
    return n.st === 'waste' && (taken.has(below) || taken.has(above)) ? [[mesh.ofLoop[below] ?? -1, mesh.ofLoop[above] ?? -1] as const] : [];
  }));
}

/** Mailles de part et d'autre de mailles en attente cousues a une autre piece (dessous de bras) : le fil saute de l'une a l'autre sans les
 * rapprocher. Reprises sur l'aiguille au contraire (pouce, manche de haut en bas), le tricot se referme au-dessus d'elles. */
function apart({ f, mesh }: Part, sewn: ReadonlySet<number>): Set<number> {
  return new Set(mesh.points.flatMap(({ node, before }, i) => {
    if (before === undefined) return [];
    const over = f.nodes.slice(mesh.points[before]!.node + 1, node);
    return over.some((n) => n.st === 'hold' && n.inputs.some((l) => sewn.has(l))) ? [i] : [];
  }));
}

/** Mailles en attente reprises sur l'aiguille : le tricot continue. Chacune tient aussi aux voisines de celle qui la reprend, sinon la reunion
 * plie comme une charniere. */
function continued(parts: readonly Part[]): Link[] {
  return parts.flatMap(({ f, mesh, offset }) => {
    const from = new Map<number, number>();
    for (const l of f.start) {
      const o = f.loops[l]?.origin;
      const part = parts[o?.piece ?? -1];
      if (!o || !part?.f.live.includes(o.loop)) continue;
      const [a, b] = [part.mesh.ofLoop[o.loop] ?? -1, mesh.ofLoop[l] ?? -1];
      if (a >= 0 && b >= 0) from.set(b, part.offset + a);
    }
    return mesh.links.flatMap(({ a, b, dx, dy }) => {
      const [p, q] = [from.get(a), from.get(b)];
      return p !== undefined && q === undefined ? [{ a: p, b: offset + b, dx, dy }] : q !== undefined && p === undefined ? [{ a: offset + a, b: q, dx, dy }] : [];
    });
  });
}

/** Deux devants croises plus que cela, en part de l'ordinaire, ne sont pas encore a leur place. */
const CROSSING = 1.3;
/** Une attache au moins toutes les tant de largeurs de maille : moins, les devants baillent a la poitrine ; a chaque rang, les bandes bridees se plissent. */
const BUTTONS = 6;
/** Une boutonniere jusqu'a tant au-dela de la partie fermee la ferme encore : la derniere, au pied d'une encolure en V. */
const PAST_CLOSED = 7;
/** Dans un col droit, deux attaches par bouton, a cette part de la largeur de chaque lisiere : sur la lisiere meme, elles la tirent en pointe. */
const SELVEDGE = 0.2;

/** Trop pres du milieu du devant pour dire de quel cote est une maille : un rang monte d'un seul cote y passe. */
const MIDDLE = 5;

/** Cote de chaque maille d'un haut ouvert devant ; une bordure ou un col est du cote du bord le plus proche dont il part. */
function laps({ parts, ties, shape: { at } }: Fitting): Int8Array {
  const side = new Int8Array(at.length / 3);
  const known = new Uint8Array(side.length);
  const next = new Map<number, number[]>();
  const join = (a: number, b: number): void => {
    for (const [i, j] of [[a, b], [b, a]] as const) {
      const list = next.get(i);
      if (list) list.push(j);
      else next.set(i, [j]);
    }
  };
  let edge: number[] = [];
  for (const { f, mesh, tube, offset } of parts) {
    for (const { a, b } of mesh.links) join(offset + a, offset + b);
    if (tube || f.construction !== 'flat') {
      for (let i = offset; i < offset + mesh.points.length; i++) {
        const front = at[3 * i + 2]! > 0;
        if (front && Math.abs(at[3 * i]!) < MIDDLE) continue;
        [known[i], side[i]] = [1, front ? Math.sign(at[3 * i]!) : 0];
        edge.push(i);
      }
    }
  }
  for (const [a, b] of ties) join(a, b);
  while (edge.length > 0) {
    const more: number[] = [];
    for (const i of edge) {
      for (const j of next.get(i) ?? []) {
        if (known[j]) continue;
        [known[j], side[j]] = [1, side[i]!];
        more.push(j);
      }
    }
    edge = more;
  }
  return side;
}

/** Hauteur au depart de chaque boutonniere des devants, de bas en haut. */
function buttonholes(p: Pattern, { parts, shape: { at } }: Fitting, lap: Int8Array): number[] {
  return heightsOf(parts.flatMap((part, i) => {
    const point = new Map(part.mesh.points.map(({ node }, q) => [node, part.offset + q]));
    return holesIn(p.pieces[i]!, part.f, trim(part, parts)).flatMap((nodes) => {
      const own = nodes.flatMap((n) => point.get(n) ?? []).filter((q) => lap[q] !== 0 && at[3 * q + 2]! > 0);
      return own.length > 0 ? [at[3 * own.reduce((a, b) => (Math.abs(at[3 * b]!) < Math.abs(at[3 * a]!) ? b : a)) + 1]!] : [];
    });
  }));
}

/**
 * Haut boutonne, de la premiere a la derniere boutonniere : a la hauteur de chacune, et a intervalles egaux entre elles, le milieu d'une bande tient a celui
 * de l'autre ; sans bandes, les mailles du milieu du devant. Sans boutonniere lue, partout ou les deux devants se recouvrent au depart. Si rien ne les
 * tenait, une bordure en cotes ou une poitrine ecarterait les devants. Rien ne tient une encolure en V, ni les bouts d'un col, qui se croisent d'abord
 * bien plus que le reste.
 */
function buttoned(p: Pattern, fit: Fitting, lap: Int8Array): [number, number][] {
  const { parts, shape: { at } } = fit;
  /** Mailles d'une piece a une hauteur, d'un cote ; `to` : jusqu'ou elles vont vers l'autre cote. */
  interface Reach { part: Part; own: number[]; from: number; to: number }
  const levels = new Map<number, Record<'right' | 'left', Reach | undefined>>();
  for (const part of parts) {
    const sides = { right: new Map<number, Reach>(), left: new Map<number, Reach>() };
    for (let i = part.offset; i < part.offset + part.mesh.points.length; i++) {
      if (lap[i] === 0 || at[3 * i + 2]! <= 0) continue;
      const [y, past] = [Math.round(at[3 * i + 1]!), -lap[i]! * at[3 * i]!];
      const side = lap[i]! < 0 ? sides.right : sides.left;
      const reach = side.get(y) ?? { part, own: [], from: Infinity, to: -Infinity };
      side.set(y, reach);
      reach.own.push(i);
      [reach.from, reach.to] = [Math.min(reach.from, past), Math.max(reach.to, past)];
    }
    for (const key of ['right', 'left'] as const) {
      for (const [y, reach] of sides[key]) {
        const level = levels.get(y) ?? { right: undefined, left: undefined };
        levels.set(y, level);
        if (!level[key] || reach.to > level[key].to) level[key] = reach;
      }
    }
  }
  const crossed = [...levels.values()].flatMap(({ right, left }) => (right && left && right.to + left.to >= 0 ? [{ both: [right, left] as const, by: right.to + left.to }] : []));
  const most = CROSSING * median(crossed.map(({ by }) => by)) + 1;
  // Partout les deux memes pieces : un col touche aussi le haut d'une bande
  const pairs = new Map<string, (readonly [Reach, Reach])[]>();
  for (const { both, by } of crossed) {
    const key = both.map(({ part }) => part.offset).join();
    if (by <= most) pairs.set(key, [...(pairs.get(key) ?? []), both]);
  }
  const closed = [...pairs.values()].reduce((a, b) => (b.length > a.length ? b : a), []);
  /** Bas, devant, d'un col droit. */
  const collar = parts.filter((q) => fit.stands(q)).flatMap(({ offset, mesh }) => mesh.points.map((_, i) => offset + i))
    .reduce((low, i) => (at[3 * i + 2]! > 0 ? Math.min(low, at[3 * i + 1]!) : low), Infinity);
  const height = ([{ own }]: readonly [Reach, Reach]): number => at[3 * own[0]! + 1]!;
  closed.sort((a, b) => height(a) - height(b));
  const [low, high] = [closed[0], closed[closed.length - 1]].map((level) => (level ? height(level) : 0)) as [number, number];
  const holes = buttonholes(p, fit, lap).filter((y) => y >= low - PAST_CLOSED && y <= high + PAST_CLOSED);
  // Libre au-dela de sa boutonniere, le haut des bandes d'un col droit se retourne
  if ((holes[holes.length - 1] ?? -Infinity) >= collar) holes.push(high);
  const between = (y: number, i: number): number[] => {
    const gap = (holes[i + 1] ?? y) - y;
    const n = Math.max(1, Math.ceil(gap / BUTTONS));
    return Array.from({ length: n }, (_, k) => y + (gap * k) / n);
  };
  const near = (y: number): readonly [Reach, Reach] => closed.reduce((a, b) => (Math.abs(height(b) - y) < Math.abs(height(a) - y) ? b : a));
  const held = closed.length === 0 ? [] : holes.length > 0 ? [...new Set(holes.flatMap(between).map(near))]
    : closed.filter((_, i) => i % BUTTONS === 0 || i === closed.length - 1);
  return held.flatMap(([right, left]) => {
    const nearest = ({ part, own, from, to }: Reach, y?: number, share = 0.5): number => {
      const middle = trim(part, parts) ? from + (to - from) * share : 0;
      const off = (i: number): number => Math.abs(-lap[i]! * at[3 * i]! - middle) + Math.abs(at[3 * i + 1]! - (y ?? at[3 * i + 1]!));
      return own.reduce((m, i) => (off(i) < off(m) ? i : m));
    };
    const button = (share: number): [number, number] => {
      const a = nearest(right, undefined, share);
      return [a, nearest(left, at[3 * a + 1]!, 1 - share)];
    };
    // Dans un col droit, les bandes tenues par leur seul milieu pivoteraient l'une sur l'autre
    return height([right, left]) >= collar ? [button(SELVEDGE), button(1 - SELVEDGE)] : [button(0.5)];
  });
}

/** Bande ou bordure a plat, tricotee ou relevee le long d'un bord : elle ne continue pas les mailles d'une autre piece. */
function trim(part: Part, parts: readonly Part[]): boolean {
  const { f, tube } = part;
  if (tube || f.construction !== 'flat') return false;
  return banded(part) || f.start.length > 0 && f.start.every((l) => {
    const o = f.loops[l]?.origin;
    return !o || !parts[o.piece]?.f.live.includes(o.loop);
  });
}

/** Places en travers d'une piece a plat, chaque rang etale de `from` a `to` : des cotes plus etroites que le bord dont elles partent. */
function spread({ f, mesh }: Part, x: Float64Array, from: number, to: number): Float64Array {
  const rows = mesh.points.map(({ node }) => f.nodes[node]?.row ?? 0);
  const ends = new Map<number, [number, number]>();
  rows.forEach((r, i) => {
    const [a, b] = ends.get(r) ?? [Infinity, -Infinity];
    ends.set(r, [Math.min(a, x[i]!), Math.max(b, x[i]!)]);
  });
  return x.map((v, i) => {
    const [a, b] = ends.get(rows[i]!)!;
    return from + ((to - from) * (v - a)) / Math.max(1, b - a);
  });
}

/** Bande a plat tricotee le long d'un bord, une maille du bord prise a la fin des rangs. */
function banded({ f }: Part): boolean {
  return f.construction === 'flat' && f.beside.length > 0;
}

/** Gilet commence par les epaules : le dos, le corps qui en part, les devants au-dessus de lui, les manches, puis la bande du devant. */
function shoulders(fit: Fitting, { body: low, back, fronts }: Gathered): void {
  const { parts, k } = fit;
  const part = (f: Fabric): Part => parts.find((q) => q.f === f) as Part;
  const band = parts.find((q) => banded(q) && fit.tied(q, (o) => o === part(low)).length > 0);
  const round = rings(low).most + (band ? relax(band.mesh).width : 0);
  const bust = girth(round / k / 1.07);
  const body = fit.body = mannequin(wearer(bust, parts.filter((q) => q.tube && ![low, back, ...fronts].includes(q.f)), k), DROPPED);
  const spine = new Axis([body.at.neck, [0, 0, 0] as P3].map((q): V => [q[0] * k, q[1] * k, q[2] * k]), [0, 0, 1]);
  const deep = (0.82 * round) / (2 * Math.PI);
  const lower = PART.torso | PART.legLeft | PART.legRight;
  const core = PART.torso | PART.head;
  const upper = core | PART.armLeft | PART.armRight;
  for (const f of [low, back, ...fronts]) part(f).tube = bent(f, part(f).mesh, round / (2 * Math.PI));
  part(back).tube = levelled(back, part(back).mesh, part(back).tube!);
  fit.slip(part(back), spine, -k, 1, Math.PI, core, deep);
  fit.aside(part(back), -1, upper);
  fit.follow(part(low), spine, 1, lower, deep);
  for (const f of fronts) {
    fit.follow(part(f), spine, -1, core, deep, (o) => o === part(low));
    fit.aside(part(f), 1, upper);
  }
  for (const q of parts) {
    if (q.placed || !q.tube) continue;
    const left = middle(fit.tied(q, (o) => o.placed).map(([, j]) => fit.where(j)))[0] > 0;
    const [from, to] = left ? [body.at.shoulderLeft, body.at.wristLeft] : [body.at.shoulderRight, body.at.wristRight];
    const arm = left ? PART.armLeft : PART.armRight;
    fit.follow(q, new Axis([from, to].map((a): V => [a[0] * k, a[1] * k, a[2] * k]), [0, 0, 1]), 1, arm);
    fit.clear(q, unit(add(to, from, -1)));
    fit.root(q, ROOTED * q.tube.height.reduce((a, b) => Math.max(a, b), 0), arm);
  }
  for (const q of parts) if (cord(q.f)) fit.lay(q);
  if (band) fit.band(band);
}

/** Haut a plat : il laisse devant la largeur de l'encolure, qui finit par les `last` mailles montees pour fermer le tour. */
function agape({ f, mesh, tube }: Part, last: number): void {
  if (!tube) return;
  const first = Math.max(last, NECKLINE * f.start.length);
  mesh.points.forEach((p, i) => {
    const row = f.nodes[p.node]?.row ?? 0;
    const n = 2 * Math.PI * tube.radius[i]!;
    const free = first + ((last - first) * row) / f.rows.length;
    tube.angle[i] = -Math.PI + ((tube.angle[i]! + Math.PI) * n) / (n + free);
    tube.radius[i] = (n + free) / (2 * Math.PI);
  });
}

function median(values: readonly number[]): number {
  return [...values].sort((a, b) => a - b)[values.length >> 1] ?? 0;
}

/** Tour de buste du corps, du nouveau-ne aux plus grandes tailles des patrons (176 cm lus) : plus etroit que le tricot, il laisserait un creux entre le buste et le bras. */
const girth = (bust: number): number => Math.min(200, Math.max(36, bust));

/** Corps de ce tour de buste ; ses bras entrent dans les manches, quand le patron les veut plus etroites que d'ordinaire. */
function wearer(bust: number, sleeves: readonly Part[], k: number): Measures {
  const own = measures(tallness(bust), bust);
  return { ...own, upperArm: Math.min(own.upperArm, ...sleeves.map((q) => rings(q.f).most / k / SLEEVE)) };
}

/** Taille ordinaire d'un corps de ce tour de poitrine ; elle ne grandit plus au-dela du dernier. */
function tallness(chest: number): number {
  const table = [[36, 50], [42, 62], [50, 85], [58, 110], [66, 130], [74, 146], [84, 163], [92, 168], [150, 174]] as const;
  const c = Math.min(chest, table.at(-1)![0]);
  const i = Math.max(1, table.findIndex(([d]) => d >= c));
  const [[a, x], [b, y]] = [table[i - 1]!, table[i]!];
  return x + ((y - x) * (c - a)) / (b - a);
}

/** Ouverture devant au montage d'un haut commence a plat, rapportee aux mailles montees. */
const NECKLINE = 0.35;

/** Part de l'empiecement au-dessus de laquelle le bras le porte. */
const ARMPIT = 0.85;

/** Un point qui a bouge de moins que cela garde sa direction de sortie, en centimetres. */
const SAME = 0.25;
const DEEP = 0.7;
/** Tours de suite apres lesquels un point ramene sort par la peau la plus proche : ses voisines le tirent a travers le corps, il resterait fige. */
const HELD = 10;

/** Contact avec le corps. */
export function ground(body: Pick<Body, 'distance'>, k: number, meets: Int32Array, weight: number, grip: number): Ground {
  const step = 0.05;
  const n = meets.length;
  /** Derniere place interrogee et distance trouvee : tant qu'un point s'en est moins eloigne, il ne touche pas. */
  const [asked, room] = [new Float64Array(3 * n), new Float64Array(n)];
  const [out, near] = [new Float64Array(3 * n), new Float64Array(3 * n).fill(Infinity)];
  /** Derniere place hors du corps. */
  const safe = new Float64Array(3 * n).fill(Infinity);
  /** Tours de suite ou chaque point a du y revenir. */
  const held = new Int32Array(n);
  return {
    weight,
    grip,
    push(i, p) {
      const parts = meets[i]!;
      if (parts === 0) return 'free';
      const [x, y, z] = [p[0]! / k, p[1]! / k, p[2]! / k];
      const [a, b, c] = [3 * i, 3 * i + 1, 3 * i + 2];
      if (room[i]! > 0 && Math.hypot(x - asked[a]!, y - asked[b]!, z - asked[c]!) < 0.8 * room[i]!) return 'free';
      const d = body.distance(x, y, z, parts);
      const lack = GAP / k - d;
      [asked[a], asked[b], asked[c], room[i]] = [x, y, z, -lack];
      if (lack <= 1e-4) {
        held[i] = 0;
        safe.set([x, y, z], a);
        return 'free';
      }
      if (lack > DEEP && safe[a]! < Infinity && held[i]! < HELD) {
        // Entre trop loin : il ressortirait peut-etre de l'autre cote ; il revient ou il etait
        held[i]!++;
        for (let q = 0; q < 3; q++) p[q] = safe[a + q]! * k;
        return 'back';
      }
      if (!(Math.hypot(x - near[a]!, y - near[b]!, z - near[c]!) < SAME)) {
        const g: V = [body.distance(x + step, y, z, parts) - d, body.distance(x, y + step, z, parts) - d, body.distance(x, y, z + step, parts) - d];
        const l = Math.hypot(...g);
        if (l < 1e-9) return 'free';
        out.set([g[0] / l, g[1] / l, g[2] / l], a);
        near.set([x, y, z], a);
      }
      held[i] = 0;
      for (let q = 0; q < 3; q++) {
        p[q]! += lack * k * out[a + q]!;
        safe[a + q] = p[q]! / k;
      }
      return 'out';
    },
  };
}

/** Au-dela de tant de mailles, la forme se cherche par blocs. */
const MANY = 12000;

/** Demi-epaisseur d'un tricot pose au sol, le devant sur le dos. */
const THICK = 0.6;

/** Etale : l'oeil au-dessus du sol, chaque maille sur la couche de devant ou de derriere selon le cote ou elle regarde. */
function laid({ above, start, ...rest }: Outfit): Outfit {
  const right = unit(cross([0, 1, 0], above));
  const axes: V[] = [right, cross(above, right), above];
  const turned = (m: Float64Array): Float64Array => m.map((_, i) => {
    const [a, q] = [axes[i % 3]!, i - (i % 3)];
    return a[0] * m[q]! + a[1] * m[q + 1]! + a[2] * m[q + 2]!;
  });
  const shape: Shape = { at: turned(start.at), u: turned(start.u), v: turned(start.v) };
  const { at, u, v } = shape;
  /** Hauteur de chaque point ; elle passe d'une couche a l'autre dans le pli. */
  const level = Float64Array.from({ length: at.length / 3 }, (_, i) => {
    const facing = u[3 * i]! * v[3 * i + 1]! - u[3 * i + 1]! * v[3 * i]!;
    return THICK * Math.max(-1, Math.min(1, 3 * facing));
  });
  level.forEach((z, i) => (at[3 * i + 2] = z));
  return { ...rest, above, start: shape, ground: (points, share) => ({
    weight: 0,
    grip: 0.3 * share,
    push(i, p) {
      p[2] = level[points ? points[i]! : i]!;
      return 'out';
    },
  }) };
}

/** Au milieu du devant, la droite de qui le porte passe sur la gauche : de combien enfoncer chaque maille de gauche. */
function overlap({ at }: Shape, lap: Int8Array): Float64Array {
  const push = new Float64Array(lap.length);
  const [below, above]: [number[], number[]] = [[], []];
  let past = 0;
  lap.forEach((s, i) => {
    if (s === 0 || at[3 * i + 2]! <= 0) return;
    past = Math.max(past, -s * at[3 * i]!);
    (s > 0 ? below : above).push(i);
  });
  const close = (i: number): boolean => Math.abs(at[3 * i]!) < past + LAP;
  const cover = above.filter(close);
  for (const i of below.filter(close)) {
    for (const k of cover) {
      const [dx, dy] = [at[3 * i]! - at[3 * k]!, at[3 * i + 1]! - at[3 * k + 1]!];
      if (Math.abs(dx) >= LAP || Math.abs(dy) >= LAP) continue;
      const near = Math.min(1, (LAP - Math.hypot(dx, dy)) / (LAP - 1));
      if (near > 0) push[i] = Math.max(push[i]!, near * (at[3 * i + 2]! - at[3 * k + 2]! + UNDER));
    }
  }
  return push;
}

/** Couche sur le sol les mailles qui n'y sont pas dans un pli : le calcul les laisse un peu basculees. */
function lie({ at, u, v }: Shape): void {
  const top = at.reduce((m, z, i) => (i % 3 === 2 ? Math.max(m, z) : m), 0);
  for (let i = 0; i < u.length; i += 3) {
    const facing = u[i]! * v[i + 1]! - u[i + 1]! * v[i]!;
    const settled = Math.abs(at[i + 2]!) > 0.95 * top; // sur une couche ; sinon elle passe de l'une a l'autre
    const side = Math.sign(settled ? at[i + 2]! : facing);
    if (side * facing < (settled ? 0.1 : 0.5)) continue;
    // Direction moyenne de u et de v ramene sur u ; v s'en deduit, a gauche pour le devant, a droite pour le dos
    const [x, y] = [u[i]! + side * v[i + 1]!, u[i + 1]! - side * v[i]!];
    const l = Math.hypot(x, y);
    if (l < 0.2) continue;
    u.set([x / l, y / l, 0], i);
    v.set([(-side * y) / l, (side * x) / l, 0], i);
  }
}

/** Tant de mailles restantes au plus se ferment en tirant le fil au travers. */
const DRAWN = 16;

/** Sommet d'un bonnet, bout d'une moufle : le fil passe dans les dernieres mailles d'une piece en rond et les serre ; elles se rejoignent. */
function drawn(f: Fabric, mesh: Mesh): [number, number][] {
  if (f.construction !== 'round' || f.live.length > Math.min(DRAWN, rings(f).most / 2)) return [];
  const last = f.live.map((l) => mesh.ofLoop[l] ?? -1).filter((i) => i >= 0);
  return last.flatMap((a, i) => last.slice(i + 1).map((b): [number, number] => [a, b]));
}

/** Piece seule, en rond : un tube debout. */
function alone(f: Fabric): Outfit {
  const mesh = buildMesh(f, true);
  const links = [...mesh.links, ...drawn(f, mesh).map(([a, b]) => ({ a, b, dx: 0, dy: 0 }))];
  return { above: [0, 0, 1], meshes: [mesh], offset: [0], links, start: upright(stack(f, mesh)),
    ties: [], ground: () => ({ weight: 0, grip: 0.1, push: () => 'free' }) };
}

/** Pour chaque piece, les boucles qu'une autre reprend et l'aspect de la maille qui les y tricote : le tricot continue sans marque. */
function onward(fabrics: readonly Fabric[]): Map<number, 1 | -1>[] {
  const all = fabrics.map(() => new Map<number, 1 | -1>());
  for (const f of fabrics) {
    const started = new Set(f.start);
    for (const n of f.nodes) {
      const out = f.loops[n.outputs[0] ?? -1];
      if (!out) continue;
      for (const l of n.inputs) {
        const from = started.has(l) ? f.loops[l]?.origin : undefined;
        if (from) all[from.piece]?.set(from.loop, faceOf(f, out) === 'purl' ? -1 : 1);
      }
    }
  }
  return all;
}

/** Ouvrage qui se met en place tour par tour : porte par un corps, ou etale au sol (`flat`) ; sans corps, une piece en rond seule. */
export class Dressing {
  private readonly outfit: Outfit;
  private readonly fabrics: readonly Fabric[];
  private readonly flat: boolean;
  /** Piece du patron que montre chaque piece dessinee. */
  private readonly shows: readonly number[];
  private readonly settling: Settling | LumpedSettling;
  private readonly onward: readonly ReadonlyMap<number, 1 | -1>[];

  constructor(p: Pattern, fabrics: readonly Fabric[], stand: Stand | undefined, flat = false) {
    const once = stand ? dress(p, fabrics, stand, [], !flat) : alone(fabrics[0] as Fabric);
    const both = stand === 'torso' ? twin(p, fabrics, once) : undefined;
    const outfit = both ? dress(both.pattern, both.fabrics, 'torso', both.seams, !flat) : once;
    this.outfit = flat ? laid(outfit) : outfit;
    this.fabrics = both?.fabrics ?? fabrics;
    this.shows = both?.shows ?? [...fabrics.keys()];
    this.onward = onward(this.fabrics);
    this.flat = flat;
    const { links, start, ground: under } = this.outfit;
    // Au sol, un bord evase met plus longtemps a se deplier : arrete trop tot, ses coins restent plies
    const stop = flat ? { settled: 0.01, most: 400 } : { settled: 0.02, most: 120 };
    this.settling = start.at.length > 3 * MANY ? new LumpedSettling(links, start, under, stop)
      : new Settling(links.map(({ a, b, dx, dy }) => ({ a, b, ax: dx / 2, ay: dy / 2, bx: dx / 2, by: dy / 2 })), start, { ground: under(undefined, 1), ...stop });
  }

  get done(): boolean {
    return this.settling.done;
  }

  step(): void {
    this.settling.step();
  }

  /** Une maille reprise et celle dont elle vient n'en font qu'une : meme place, quel que soit l'ecart que laisse le calcul. */
  private meet({ at }: Shape): void {
    const { meshes, offset } = this.outfit;
    this.fabrics.forEach((f, i) => {
      for (const l of f.start) {
        const o = f.loops[l]?.origin;
        const [a, b] = [meshes[i]?.ofLoop[l] ?? -1, o ? meshes[o.piece]?.ofLoop[o.loop] ?? -1 : -1];
        if (!o || a < 0 || b < 0) continue;
        const [p, q] = [3 * (offset[i]! + a), 3 * (offset[o.piece]! + b)];
        for (let k = 0; k < 3; k++) at[p + k] = at[q + k] = (at[p + k]! + at[q + k]!) / 2;
      }
    });
  }

  /** Dessin du moment, centre ; une piece seule garde ses mailles relevees. */
  draw(): Volume {
    const shape = this.settling.shape();
    const { under, lap, raised = [] } = this.outfit;
    for (const q of raised) raise(shape, q);
    const lapped = lap && overlap(shape, lap);
    const { meshes, offset } = this.outfit;
    const slice = (i: number): Shape => {
      const [a, b] = [3 * offset[i]!, 3 * (offset[i]! + meshes[i]!.points.length)];
      return { at: shape.at.subarray(a, b), u: shape.u.subarray(a, b), v: shape.v.subarray(a, b) };
    };
    centred(shape);
    if (this.flat) lie(shape);
    const apart = this.fabrics.map((f, i) => turnUp(f, meshes[i]!, slice(i)));
    if (apart.some((x) => x)) centred(shape);
    // Au sol, un tricot double est trop mince pour quatre epaisseurs : l'avant s'ecarte, le dedans prend la place d'un tricot simple
    const thick = new Float64Array(shape.at.length / 3);
    if (this.flat) this.fabrics.forEach((f, i) => { if (f.double) thick.fill(APART, offset[i]!, offset[i]! + meshes[i]!.points.length); });
    for (let i = 0; i < shape.at.length / 3; i++) {
      const d = (under?.[i] ?? 0) + (lapped?.[i] ?? 0) - thick[i]!;
      if (d === 0) continue;
      const n = cross(...([shape.u, shape.v].map((m) => [...m.subarray(3 * i, 3 * i + 3)]) as [V, V]));
      for (let k = 0; k < 3; k++) shape.at[3 * i + k]! -= d * n[k]!;
    }
    this.meet(shape);
    const whole = this.fabrics.length > 1;
    const volumes = this.fabrics.map((f, i) => {
      const one = drawVolume(f, meshes[i]!, slice(i), whole, whole ? this.onward[i] : undefined, apart[i]);
      return f.double ? twofold(one, f.double) : one;
    });
    if (!whole) return volumes[0]!;
    const { patches, ...rest } = gather(volumes);
    return { ...rest, patches: patches.map((q) => ({ ...q, piece: this.shows[q.piece ?? 0]! })) };
  }
}
