// Dessin du tricot en SVG, du dos vers le dessus : fond sombre (les jours et les boucles ouvertes restent clairs), puis,
// couche par couche, l'ombre portee du brin sur ce qu'il recouvre, son contour, sa couleur et un reflet. Les brins d'une
// meme couche et d'un meme fil forment un seul trace.

import { yarnNamed } from '../model/double.ts';
import type { Pattern } from '../model/pattern.ts';
import { LAYER, THICKNESS, WASTE } from './yarn.ts';
import type { Drawing, Spot, Strand } from './yarn.ts';

export const DEFAULT_YARN = '#e3d6bd';
const WASTE_COLOR = '#e0569b';

/** Trait d'un groupe de brins : largeur en largeurs de maille. */
export interface Pen {
  color: string;
  width: number;
  opacity?: number;
  /** Bouts ronds : le raccord avec le morceau suivant du meme brin ne se voit pas. */
  round?: true;
}

export function mix(color: string, other: number, part: number): string {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color);
  if (!m) return color;
  return `#${[m[1], m[2], m[3]].map((h) => Math.round(parseInt(h as string, 16) * (1 - part) + other * part).toString(16).padStart(2, '0')).join('')}`;
}

export function yarnColor(yarns: Pattern['yarns'], yarn: string | undefined): string {
  if (yarn === WASTE) return WASTE_COLOR;
  return (yarn === undefined ? undefined : yarnNamed(yarns, yarn)?.color) ?? DEFAULT_YARN;
}

/** Part de noir des brins au dos du tricot. */
const DEPTH = 0.42;
/** Ombre des mailles en creux entre les bosses. */
const SUNK = 0.2;

/** Traits d'un brin, du dessous au dessus ; `detail` : ombre, contour et reflet, inutiles quand les mailles sont petites. */
export function pens(color: string, layer: number, detail: boolean): Pen[] {
  const body = layer <= LAYER.deep ? mix(color, 0, DEPTH) : layer === LAYER.sunk || layer === LAYER.low || layer === LAYER.lowBump ? mix(color, 0, SUNK) : color;
  if (!detail) return [{ color: body, width: THICKNESS, round: true }];
  const shadow = layer >= LAYER.leg
    ? [{ color: '#000000', width: THICKNESS + 0.36, opacity: 0.14 }, { color: '#000000', width: THICKNESS + 0.2, opacity: 0.2 }] : [];
  return [...shadow, { color: mix(color, 0, 0.75), width: THICKNESS + 0.08 }, { color: body, width: THICKNESS, round: true },
    ...(layer <= LAYER.deep ? [] : [{ color: mix(body, 255, 0.4), width: THICKNESS * 0.3, round: true as const }])];
}

/** Fond du tricot, sous les brins : une bande par maille fermee. */
export const BACKING = 1.02;
export function backing(color: string): string {
  return mix(color, 0, 0.68);
}

export function backed(d: Drawing): Spot[] {
  return d.spots.filter((s) => !s.open);
}

export interface Group {
  layer: number;
  yarn: string | undefined;
  strands: Strand[];
}

/** Brins groupes par couche, du dos vers le dessus, puis par fil. */
export function groups(strands: readonly Strand[]): Group[] {
  const all = new Map<string, Group>();
  for (const s of strands) {
    const key = `${s.layer} ${s.yarn ?? ''}`;
    const g = all.get(key);
    if (g) g.strands.push(s);
    else all.set(key, { layer: s.layer, yarn: s.yarn, strands: [s] });
  }
  return [...all.values()].sort((a, b) => a.layer - b.layer);
}

export interface FabricSvgOptions {
  /** Largeur d'une maille, en pixels. */
  scale?: number;
  yarns?: Pattern['yarns'];
  background?: string;
  /** En miroir : le dos d'un tricot double, dont `yarns` donne les teintes. */
  mirror?: boolean;
}

export function fabricSvg(d: Drawing, opts: FabricSvgOptions = {}): string {
  const s = opts.scale ?? 24;
  const [w, h] = [Math.ceil(d.width * s), Math.ceil(d.height * s)];
  const n = (v: number): string => String(Math.round(v * 10) / 10);
  const pt = (x: number, y: number): string => `${n(x * s)} ${n((d.height - y) * s)}`;
  const under = new Map<string, string>();
  for (const t of backed(d)) {
    const color = backing(yarnColor(opts.yarns, t.yarn));
    under.set(color, `${under.get(color) ?? ''}M${pt(t.x0, t.y0)}L${pt(t.x1, t.y1)}`);
  }
  const back = [...under].map(([color, path]) => `<path d="${path}" stroke="${color}" stroke-width="${n(BACKING * s)}"/>`).join('');
  const body = groups(d.strands).map((g) => {
    const path = g.strands.map(({ curve: c }) => `M${pt(c[0], c[1])}C${pt(c[2], c[3])} ${pt(c[4], c[5])} ${pt(c[6], c[7])}`).join('');
    return pens(yarnColor(opts.yarns, g.yarn), g.layer, s >= 8).map((p) =>
      `<path d="${path}" stroke="${p.color}" stroke-width="${n(p.width * s)}"${p.round ? ' stroke-linecap="round"' : ''}${p.opacity === undefined ? '' : ` stroke-opacity="${p.opacity}"`}/>`).join('');
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`
    + `<rect width="100%" height="100%" fill="${opts.background ?? '#fff'}"/><g fill="none"${opts.mirror ? ` transform="matrix(-1 0 0 1 ${w} 0)"` : ''}>${back}${body}</g></svg>\n`;
}
