// Image reduite en motif : quelques teintes, une par maille. Chaque maille est regardee en plusieurs points et prend la
// teinte la plus presente, ce qui garde des bords nets.

import type { Motif } from './motif.ts';

/** Points regardes par maille, dans chaque sens. */
export const SAMPLES = 6;

/** Image en octets rouge, vert, bleu, opacite, ligne du haut d'abord. */
export interface Pixels {
  width: number;
  height: number;
  data: ArrayLike<number>;
}

/** Partie gardee d'une image, en points de l'image. */
export interface Crop {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Rectangle entre deux points, ramene dans l'image ; un point au moins de chaque cote. */
export function cropBetween(a: { x: number; y: number }, b: { x: number; y: number }, image: { width: number; height: number }): Crop {
  const span = (u: number, v: number, size: number): [number, number] => {
    const from = Math.min(size - 1, Math.max(0, Math.floor(Math.min(u, v))));
    return [from, Math.max(1, Math.min(size, Math.ceil(Math.max(u, v))) - from)];
  };
  const [x, width] = span(a.x, b.x, image.width);
  const [y, height] = span(a.y, b.y, image.height);
  return { x, y, width, height };
}

type Triple = [number, number, number];

/** Carre de la distance en dessous de laquelle deux teintes n'en font qu'une. */
const SAME = 4e-4;

const linear = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const coded = (v: number): number => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

/** Espace Oklab (B. Ottosson) : les distances y suivent a peu pres l'oeil. */
function toLab(r: number, g: number, b: number): Triple {
  const [x, y, z] = [linear(r), linear(g), linear(b)];
  const l = Math.cbrt(0.4122214708 * x + 0.5363325363 * y + 0.0514459929 * z);
  const m = Math.cbrt(0.2119034982 * x + 0.6806995451 * y + 0.1073969566 * z);
  const s = Math.cbrt(0.0883024619 * x + 0.2817188376 * y + 0.6299787005 * z);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

function toHex([L, a, b]: Triple): string {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  return `#${rgb.map((v) => Math.round(255 * Math.min(1, Math.max(0, coded(Math.max(0, v))))).toString(16).padStart(2, '0')).join('')}`;
}

const apart = (a: Triple, b: Triple): number => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

function nearest(p: Triple, list: readonly Triple[]): number {
  let best = 0;
  let least = Infinity;
  list.forEach((q, i) => {
    const d = apart(p, q);
    if (d < least) [best, least] = [i, d];
  });
  return best;
}

const mean = (list: readonly Triple[]): Triple =>
  list.reduce<Triple>((s, p) => [s[0] + p[0], s[1] + p[1], s[2] + p[2]], [0, 0, 0]).map((v) => v / list.length) as Triple;

/** Au plus `count` teintes qui resument les points (k-moyennes) ; depart choisi sans hasard, au plus loin des precedentes. */
function palette(points: readonly Triple[], count: number): Triple[] {
  // Teintes rassemblees par petits cubes : une image a peu de teintes distinctes, et une tache isolee ne pese pas
  const cubes = new Map<string, Triple[]>();
  for (const p of points) {
    const key = p.map((v) => Math.round(v * 24)).join();
    const list = cubes.get(key);
    if (list) list.push(p);
    else cubes.set(key, [p]);
  }
  const groups = [...cubes.values()].map((list) => ({ at: mean(list), n: list.length })).sort((a, b) => b.n - a.n);
  const out: Triple[] = groups.slice(0, 1).map((g) => g.at);
  while (out.length < count) {
    let far: Triple | undefined;
    let best = 0;
    for (const g of groups) {
      const d = Math.min(...out.map((q) => apart(g.at, q)));
      if (d > SAME && d * Math.sqrt(g.n) > best) [far, best] = [g.at, d * Math.sqrt(g.n)];
    }
    if (!far) break;
    out.push(far);
  }
  for (let turn = 0; turn < 20; turn++) {
    const sums = out.map((): [number, number, number, number] => [0, 0, 0, 0]);
    for (const { at, n } of groups) {
      const s = sums[nearest(at, out)] as [number, number, number, number];
      at.forEach((v, i) => { s[i] = (s[i] as number) + v * n; });
      s[3] += n;
    }
    sums.forEach((s, i) => { if (s[3] > 0) out[i] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]; });
  }
  return out;
}

/** Valeur la plus frequente d'une liste de petits entiers ; `first` l'emporte a egalite. */
function most(list: readonly number[], first = -1): number {
  const n = new Map<number, number>();
  for (const v of list) n.set(v, (n.get(v) ?? 0) + 1);
  return [...n].reduce((a, b) => (b[1] > a[1] || (b[1] === a[1] && b[0] === first) ? b : a))[0];
}

/** Maille seule de sa teinte parmi ses quatre voisines : prend celle qui les domine. */
function smooth(cells: readonly number[], width: number): number[] {
  return cells.map((c, i) => {
    const x = i % width;
    const around = [x > 0 ? cells[i - 1] : undefined, x < width - 1 ? cells[i + 1] : undefined, cells[i - width], cells[i + width]].filter((v) => v !== undefined);
    if (around.length === 0 || around.includes(c)) return c;
    const other = most(around);
    return around.filter((v) => v === other).length > around.length / 2 ? other : c;
  });
}

/** Rangs d'un motif de `width` mailles aux proportions de l'image ; `ratio` : largeur d'une maille pour une hauteur de 1. */
export const rowsFor = (image: { width: number; height: number }, width: number, ratio: number): number =>
  Math.max(1, Math.round((width * ratio * image.height) / image.width));

/**
 * Motif de `pixels`, deja reduits a SAMPLES points par maille et par sens. Le fond est la teinte la plus presente au
 * bord ; les points transparents en font partie.
 */
export function fromPixels(pixels: Pixels, name: string, colors: number, smoothed: boolean): Motif {
  const [width, height] = [Math.floor(pixels.width / SAMPLES), Math.floor(pixels.height / SAMPLES)];
  const { data } = pixels;
  const labs: (Triple | undefined)[] = [];
  for (let i = 0; i < pixels.width * pixels.height; i++) {
    const at = (k: number): number => (data[4 * i + k] as number) / 255;
    labs.push(at(3) < 0.5 ? undefined : toLab(at(0), at(1), at(2)));
  }
  const solid = labs.filter((p) => p !== undefined);
  const clear = solid.length < labs.length;
  // Du transparent est un fond a lui seul : blanc, sauf si l'image n'a que cela
  const found = palette(solid, Math.max(1, colors - (clear ? 1 : 0)));
  const list = clear ? [toLab(1, 1, 1), ...found] : found;
  const near = labs.map((p) => (p === undefined ? 0 : nearest(p, found) + (clear ? 1 : 0)));
  let cells = Array.from({ length: width * height }, (_, i) => {
    const [x, y] = [i % width, height - 1 - Math.floor(i / width)]; // rang du bas d'abord
    const seen: number[] = [];
    for (let v = 0; v < SAMPLES; v++) for (let u = 0; u < SAMPLES; u++) seen.push(near[(y * SAMPLES + v) * pixels.width + x * SAMPLES + u] as number);
    return most(seen);
  });
  if (smoothed) cells = smooth(cells, width);
  const border = cells.filter((_, i) => i % width === 0 || i % width === width - 1 || i < width || i >= width * (height - 1));
  const ground = clear ? 0 : most(border);
  // Le fond d'abord, puis les teintes par nombre de mailles ; celles qui ne servent pas sont oubliees
  const size = (c: number): number => cells.filter((v) => v === c).length;
  const order = [ground, ...[...new Set(cells)].filter((c) => c !== ground).sort((a, b) => size(b) - size(a))];
  return { name, width, height, colors: order.map((c) => toHex(list[c] as Triple)), cells: cells.map((c) => order.indexOf(c)) };
}
