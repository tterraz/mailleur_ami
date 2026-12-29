// Pose d'un motif sur une piece : quelle maille du diagramme prend quelle teinte, puis le patron colore.

import type { Cell, Chart } from '../chart/index.ts';
import { EditRefused, MAIN_YARN, addYarn, dyeYarns, isPaintable, makeDouble, makeSingle, paintStitches } from '../edit/index.ts';
import { behind, busiest, frontOf, pairOf, stitch, strands, yarnsIn } from '../model/index.ts';
import type { Fabric, Pattern, TwoYarns } from '../model/index.ts';
import { colorAt } from './motif.ts';
import type { Motif } from './motif.ts';

/** Une fois ; en frise, repete sur la largeur ; partout, repete aussi en hauteur ; ou repete dans la selection. */
export type Layout = 'once' | 'band' | 'all' | 'selection';
export type Align = 'left' | 'centre' | 'right';

export interface Placing {
  layout: Layout;
  /** Premier et dernier rang, tels que numerotes sur le diagramme ; `last` ne sert que partout. */
  first: number;
  last: number;
  align: Align;
  /** Colonne de la premiere maille du motif, a droite ; remplace `align`. */
  column?: number;
  /** Mailles laissees au fil de la piece, de chaque cote d'un motif repete. */
  edge: number;
  /** Laisser de cote les motifs coupes par un bord. */
  complete: boolean;
  /** Ou tombe un motif repete, a la place de `align` et du premier rang : il en prolonge un autre. */
  origin?: Origin;
}

/** Case du diagramme, colonne de gauche a droite et rang depuis 0, ou tombe le coin bas gauche d'un motif. */
export interface Origin {
  x: number;
  y: number;
}

export interface Plan {
  /** Rang de la teinte du motif, par maille de la piece. */
  colors: Map<number, number>;
  warnings: string[];
  /** Ou tombe le motif ; absent si rien n'est a colorer. */
  origin?: Origin;
}

/** Bornes des cases tricotees d'un rang, `edge` mailles en moins de chaque cote. */
interface Bounds {
  from: number;
  to: number;
}

const mod = (a: number, n: number): number => ((a % n) + n) % n;

function plural(n: number, word: string): string {
  return `${n} ${word}${n > 1 ? 's' : ''}`;
}

function bounds(cells: readonly Cell[], edge: number, selection?: ReadonlySet<number>): Bounds | undefined {
  const xs = cells.flatMap((c, x) => (c.kind === 'stitch' && (!selection || selection.has(c.node)) ? [x] : []));
  const [from, to] = [xs[edge], xs[xs.length - 1 - edge]];
  return from === undefined || to === undefined || to < from ? undefined : { from, to };
}

const isPurl = (symbol: string): boolean => stitch(symbol)?.outputs.some((o) => o.kind === 'purl') === true;
/** Part de mailles envers permise dans un rang de jersey : une bordure au point mousse de chaque cote. */
const PURLS = 0.2;

/** Rangs en jersey d'une piece, entre ses cotes du bas et celles du haut, tels que numerotes ; undefined si elle n'en a pas. */
export function plainRows(chart: Chart): { first: number; last: number } | undefined {
  const plain = chart.rows.map((r) => {
    const symbols = r.cells.flatMap((c) => (c.kind === 'stitch' ? [c.symbol] : []));
    return symbols.length > 0 && symbols.filter(isPurl).length <= PURLS * symbols.length;
  });
  // Un seul rang uni entre deux rangs envers est du point mousse
  const inside = chart.rows.filter((_, i) => plain[i] && (plain[i - 1] || plain[i + 1]));
  const [first, last] = [inside[0], inside[inside.length - 1]];
  return first && last && { first: first.number, last: last.number };
}

const stitches = (cells: readonly Cell[]): number => cells.filter((c) => c.kind === 'stitch').length;

/** Suites de colonnes vides entre les mailles d'un rang. */
function gaps(cells: readonly Cell[], { from, to }: Bounds): number {
  let n = 0;
  for (let x = from + 1; x < to; x++) if (cells[x]?.kind === 'none' && cells[x - 1]?.kind !== 'none') n++;
  return n;
}

/** Au-dela, les diminutions d'un rang sont reparties sur tout l'ouvrage, et non sur quelques lignes de raglan. */
const SPREAD = 12;

/** Rangs ou le motif se decale, faute d'y avoir toujours les memes mailles. */
function uneven(chart: Chart, zone: readonly (Bounds | undefined)[], rows: readonly (readonly Cell[])[], everywhere: boolean): string[] {
  const cut = zone.flatMap((z, i) => (z && gaps(rows[i] ?? [], z) > (everywhere ? SPREAD : 0) ? [chart.rows[i]?.number as number] : []));
  const [first] = cut;
  if (first === undefined) return [];
  return [everywhere ? 'Diminutions ou augmentations réparties sur la pièce : le motif y est coupé ; préférer des frises, entre elles.'
    : `Le nombre de mailles change dans la hauteur du motif : il se décale à partir du rang ${first}.`];
}

/** Mailles que le motif colore. */
export function planMotif(chart: Chart, m: Motif, how: Placing, selection: ReadonlySet<number>): Plan {
  const colors = new Map<number, number>();
  const warnings: string[] = [];
  const once = how.layout === 'once';
  const inside = how.layout === 'selection';
  const picked = chart.rows.flatMap((r, i) => (inside && bounds(r.cells, 0, selection) ? [i] : []));
  const start = inside ? picked[0] ?? -1 : chart.rows.findIndex((r) => r.number === how.first);
  const last = inside ? picked[picked.length - 1] ?? -1 : how.layout === 'all' ? chart.rows.findIndex((r) => r.number === how.last) : start + m.height - 1;
  if (start < 0 || last < start) return { colors, warnings: [inside ? 'Aucune maille choisie sur le diagramme.' : `Rangs de 1 à ${chart.rows.length} sur cette pièce.`] };
  // Partout, le motif suit les colonnes du diagramme. Ailleurs il se compte maille par maille : les colonnes vides de ces
  // rangs, laissees par les diminutions d'un empiecement, ne lui prennent rien.
  const everywhere = how.layout === 'all';
  const worked = chart.rows.slice(start, last + 1);
  const live = Array.from({ length: chart.width }, (_, x) => x).filter((x) => everywhere || worked.some(({ cells }) => {
    const c = cells[x];
    return c?.kind === 'stitch' && (!inside || selection.has(c.node));
  }));
  const rows = chart.rows.map((row) => (everywhere ? row.cells : live.map((x) => row.cells[x] as Cell)));
  const zone = rows.map((cells, i) => (i < start || i > last ? undefined : bounds(cells, once || inside ? 0 : how.edge, inside ? selection : undefined)));
  const bottom = how.origin?.y ?? start;
  const base = inside
    ? { from: Math.min(...zone.flatMap((z) => z?.from ?? [])), to: Math.max(...zone.flatMap((z) => z?.to ?? [])) } : zone[start];
  if (!base) return { colors, warnings: ['Aucune maille à colorer dans ce rang.'] };
  const wide = base.to - base.from + 1;
  const left = how.origin ? how.origin.x : how.column !== undefined ? live.filter((x) => x <= chart.width - (how.column as number)).length - m.width
    : how.align === 'left' ? base.from : how.align === 'right' ? base.to - m.width + 1 : base.from + Math.floor((once ? wide - m.width : wide % m.width) / 2); // repete : autant de reste des deux cotes

  /** Le motif dont la case (x, rang i) fait partie tient-il en entier ? */
  const fits = new Map<string, boolean>();
  const whole = (x: number, i: number): boolean => {
    const [a, b] = [x - mod(x - left, m.width), i - mod(i - bottom, m.height)];
    const key = `${a} ${b}`;
    let ok = fits.get(key);
    if (ok === undefined) {
      ok = Array.from({ length: m.height }, (_, k) => zone[b + k]).every((z) => z !== undefined && z.from <= a && z.to >= a + m.width - 1);
      fits.set(key, ok);
    }
    return ok;
  };
  let [lost, unlike] = [0, 0];
  zone.forEach((z, i) => {
    const cells = rows[i] ?? [];
    if (once && i >= start && i <= last) for (let k = 0; k < m.width; k++) if (cells[left + k]?.kind !== 'stitch' && colorAt(m, k, i - start) !== 0) lost++;
    if (!z) return;
    for (let x = z.from; x <= z.to; x++) {
      const c = cells[x];
      if (c?.kind !== 'stitch' || c.part !== 0 || (inside && !selection.has(c.node))) continue;
      if (once ? x < left || x >= left + m.width : how.complete && !whole(x, i)) continue;
      const color = colorAt(m, mod(x - left, m.width), mod(i - bottom, m.height));
      if (!isPaintable(c.symbol)) {
        if (once && color !== 0) lost++;
        continue;
      }
      if (color !== 0 && isPurl(c.symbol)) unlike++;
      colors.set(c.node, color);
    }
  });
  if (once && last >= chart.rows.length) for (let y = chart.rows.length - start; y < m.height; y++) for (let x = 0; x < m.width; x++) if (colorAt(m, x, y) !== 0) lost++;
  if (lost > 0) warnings.push(`${plural(lost, 'maille')} du motif ${lost > 1 ? 'tombent' : 'tombe'} hors de la pièce, ou sur une maille rabattue, glissée ou en attente.`);
  if (unlike > 0) warnings.push(`${plural(unlike, 'maille')} de couleur ${unlike > 1 ? 'sont' : 'est'} à l'envers : le dessin y sera moins net.`);
  warnings.push(...uneven(chart, zone, rows, everywhere));
  const around = stitches(rows[start] ?? []);
  if (chart.construction === 'round' && (how.layout === 'band' || everywhere) && !how.complete && around % m.width !== 0) {
    const fit = Array.from({ length: Math.floor(around / 2) - 1 }, (_, k) => k + 2).filter((w) => around % w === 0)
      .sort((a, b) => Math.abs(a - m.width) - Math.abs(b - m.width)).slice(0, 3).sort((a, b) => a - b);
    warnings.push(`Tour de ${around} m. : le motif de ${m.width} m. n'y tombe pas juste, il en reste ${around % m.width} au raccord${
      fit.length > 0 ? ` (largeurs justes : ${fit.join(', ')} m.)` : ''}.`);
  }
  return { colors, warnings, origin: { x: left, y: bottom } };
}

/** Fil du patron pour chaque teinte du motif : le meme s'il existe deja, sinon un nouveau. Le fond garde le fil de la piece. */
function yarnsFor(p: Pattern, piece: number, m: Motif, used: ReadonlySet<number>): { pattern: Pattern; keys: (string | undefined)[] } {
  let pattern = Object.keys(p.yarns ?? {}).length === 0 ? dyeYarns(p, { [MAIN_YARN]: m.colors[0] as string }) : p;
  const main = pattern.pieces[piece]?.yarn;
  const keys = m.colors.map((color, i) => {
    if (i === 0 || !used.has(i)) return undefined;
    const known = Object.entries(pattern.yarns ?? {}).find(([k, y]) => k !== main && y.color.toLowerCase() === color.toLowerCase());
    if (known) return known[0];
    const added = addYarn(pattern, color);
    ({ pattern } = added);
    return added.key;
  });
  return { pattern, keys };
}

/** Ce que deviennent les fils d'un rang a plusieurs couleurs : tendus derriere, une pelote par plage, ou une maille au dos. */
export type Technique = 'stranded' | 'intarsia' | 'double';

/** Tricot double : le motif sur l'avant et en negatif au dos, ou sur une seule face, l'autre gardant la sienne. */
export type Face = 'both' | 'front' | 'back';

const ONLY_TWO = 'Tricot double : deux couleurs seulement, le fond et une autre.';

/**
 * Paires qui portent le motif sur une face : l'autre face garde ses mailles. Au dos, le fond est dans le second fil et le dessin dans
 * le fil principal, pour ne pas detonner sur le reste du dos.
 */
function facePairs(f: Fabric, plan: Plan, two: TwoYarns, face: 'front' | 'back'): Map<number, string | undefined> {
  return new Map([...plan.colors].map(([node, c]) => {
    const now = f.loops[f.nodes[node]?.outputs[0] ?? -1]?.yarn ?? two[0];
    const pair = face === 'front' ? pairOf(c === 0 ? two[0] : two[1], behind(two, now)) : pairOf(frontOf(now), c === 0 ? two[1] : two[0]);
    return [node, pair === two[0] ? undefined : pair];
  }));
}

/**
 * Patron ou la piece `piece` porte le motif, d'apres `plan`. Un patron sans fil nomme prend le fond du motif. `face` : pour un tricot
 * double ; le plan d'un motif au dos est fait sur le diagramme du dos (`backChart`).
 */
export function placeMotif(p: Pattern, f: Fabric, piece: number, m: Motif, plan: Plan, technique: Technique = 'stranded', face: Face = 'both'): Pattern {
  if (![...plan.colors.values()].some((c) => c !== 0)) throw new EditRefused(plan.warnings[0] ?? 'Le motif est vide : rien à poser.');
  const used = new Set(plan.colors.values());
  const ink = [...used].filter((c) => c !== 0);
  const other = p.pieces[piece]?.double;
  const kept = technique === 'double' && other !== undefined; // une piece deja double garde ses deux fils
  if (technique === 'double' && ink.length > 1) throw new EditRefused(ONLY_TWO);
  const { pattern, keys } = kept ? { pattern: p, keys: m.colors.map((_, i) => (i === 0 ? undefined : other)) } : yarnsFor(p, piece, m, used);
  const [main, second] = [pattern.pieces[piece]?.yarn ?? MAIN_YARN, keys[ink[0] as number]];
  const yarns = technique === 'double' && face !== 'both' && second !== undefined ? facePairs(f, plan, [main, second], face)
    : new Map([...plan.colors].map(([node, c]) => [node, keys[c]]));
  const q = worked(paintStitches(pattern, f, yarns), piece, technique, second);
  const two = q.pieces[piece];
  if (technique === 'double' && yarnsIn(two?.rows).some((y) => frontOf(y) !== two?.yarn && frontOf(y) !== two?.double)) {
    throw new EditRefused(`${ONLY_TWO} Cette pièce en a déjà d'autres.`);
  }
  return q;
}

/** Motif prevu sur une piece, par son rang dans le patron. */
export interface PiecePlan {
  piece: number;
  plan: Plan;
}

/** Piece dont toutes les couleurs se tricotent selon `technique` ; `other` : l'autre fil d'un tricot double. */
function worked(p: Pattern, piece: number, technique: Technique, other: string | undefined): Pattern {
  if (technique === 'double' && other !== undefined) return makeDouble(p, piece, other);
  const q = makeSingle(p, piece);
  return { ...q, pieces: q.pieces.map((x, i) => {
    if (i !== piece) return x;
    const { intarsia: _, ...rest } = x;
    return technique === 'intarsia' ? { ...rest, intarsia: true } : rest;
  }) };
}

/** Ce qu'il faut dire d'une pose selon sa technique. */
export function techniqueNotes(charts: readonly Chart[], plans: readonly PiecePlan[], technique: Technique, face: Face = 'both'): string[] {
  if (technique !== 'double') return technique === 'intarsia' ? intarsiaNotes(charts, plans) : [];
  const used = plans.filter(({ plan }) => plan.colors.size > 0);
  const purled = used.some(({ piece }) => charts[piece]?.symbols.includes('p'));
  return [...(used.some(({ plan }) => new Set([...plan.colors.values()].filter((c) => c !== 0)).size > 1) ? [ONLY_TWO] : []),
    ...(purled ? ['Les côtes et les mailles envers restent telles quelles, sur les deux faces ; pour un tricot double tout en jersey, le choisir dans « Nouveau… ».'] : []),
    ...(face === 'back' ? ['Au dos, le dessin est dans le fil principal, sur un fond du second fil.'] : []),
    ...(face === 'both' ? [] : ['Là où les deux faces ont la même couleur, la paire se tricote avec un seul fil : l\'autre passe entre les épaisseurs.'])];
}

/** Ce qu'une pose en intarsia demande : les pelotes du rang qui en a le plus, et la facon de faire en rond. */
function intarsiaNotes(charts: readonly Chart[], plans: readonly PiecePlan[]): string[] {
  const used = plans.filter(({ plan }) => plan.colors.size > 0);
  const each = used.map(({ piece, plan }) => {
    const rows = (charts[piece] as Chart).rows;
    const { most, row } = busiest(rows.map((r) => strands(r.cells.flatMap((c) => (c.kind === 'stitch' && c.part === 0 ? [plan.colors.get(c.node) ?? 0] : [])))));
    return { most, number: rows[row]?.number ?? 0 };
  });
  const top = each.reduce((a, b) => (b.most > a.most ? b : a), { most: 0, number: 0 });
  return [...(top.most > 1 ? [`Intarsia : jusqu'à ${top.most} pelotes à la fois (rang ${top.number}).`] : []),
    ...(used.some(({ piece }) => charts[piece]?.construction === 'round') ? ['En rond, ces tours se tricotent en aller et retour, un sur deux sur l\'envers, reliés au début du tour : le suivi les détaille.'] : [])];
}

/** Pose le motif sur plusieurs pieces ; celles ou il n'a rien a colorer sont laissees. */
export function placeAll(p: Pattern, fabrics: readonly Fabric[], m: Motif, plans: readonly PiecePlan[], technique: Technique = 'stranded', face: Face = 'both'): Pattern {
  const useful = plans.filter(({ plan }) => [...plan.colors.values()].some((c) => c !== 0));
  if (useful.length === 0) throw new EditRefused(plans[0]?.plan.warnings[0] ?? 'Le motif est vide : rien à poser.');
  return useful.reduce((q, { piece, plan }) => placeMotif(q, fabrics[piece] as Fabric, piece, m, plan, technique, face), p);
}
