// Patrons de base, calcules d'apres un echantillon et des mesures ; a modifier ensuite. Decrits dans doc/BASES.md.

import { MAIN_YARN } from '../edit/create.ts';
import { FORMAT, VERSION, gaugeNote } from '../model/index.ts';
import type { Pattern } from '../model/index.ts';
import { BLANKET, COWL, HAT, HEADBAND, SCARF } from './accessories.ts';
import { MITTENS, MITTS } from './hands.ts';
import { CARDIGAN, PONCHO } from './open.ts';
import { RAGLAN, RAGLAN_UP, ROUND_YOKE } from './raglan.ts';
import { PULL, VEST } from './sewn.ts';
import { CRESCENT, TRIANGLE } from './shawls.ts';
import { MAIN, reversible } from './reversible.ts';
import { SOCK, TOE_UP } from './sock.ts';
import { JERSEY, RIB2 } from './textures.ts';
import { need } from './tools.ts';
import type { Base, Gauge, Values } from './tools.ts';
import type { Style } from './work.ts';

export { newPattern } from './rectangle.ts';
export { JERSEY, RIBS, TEXTURES } from './textures.ts';
export type { Texture } from './textures.ts';
export type { Base, Field, Gauge, Size, Values, Variant } from './tools.ts';
export type { Stripes, Style } from './work.ts';

export const BASES: readonly Base[] = [HAT, HEADBAND, COWL, SCARF, MITTS, MITTENS, RAGLAN, RAGLAN_UP, ROUND_YOKE, CARDIGAN, PULL, VEST, PONCHO, SOCK, TOE_UP,
  TRIANGLE, CRESCENT, BLANKET];
export const PLAIN: Style = { texture: JERSEY, rib: RIB2 };
/** Mesures sans objet en tricot double, qui n'a ni cotes ni bordure. */
export const BORDERS: ReadonlySet<string> = new Set(['rib', 'edge']);

const comma = (x: number): string => String(x).replace('.', ',');

export interface Naming {
  title?: string;
  size?: string;
}

/** Patron de `base` ; refuse, avec un message en francais, des mesures ou un echantillon qui n'en donnent pas. */
export function basePattern(base: Base, given: Values, gauge: Gauge, { title = base.title, size }: Naming = {}, asked: Style = PLAIN): Pattern {
  const { double } = asked;
  need(double === undefined || base.reversible === true, `${base.title} : pas de tricot double pour cet ouvrage.`);
  const style: Style = double === undefined ? asked : { texture: JERSEY, rib: JERSEY, double };
  const values: Values = double === undefined ? given : { ...given, ...Object.fromEntries([...BORDERS].map((k) => [k, 0])) };
  const fields = base.fields.filter((f) => double === undefined || !BORDERS.has(f.key));
  need(gauge.sts >= 4 && gauge.sts <= 80 && gauge.rows >= 4 && gauge.rows <= 120, 'Échantillon : de 4 à 80 mailles et de 4 à 120 rangs pour 10 cm.');
  for (const f of fields) {
    const x = values[f.key];
    need(x !== undefined && x >= f.min && x <= f.max, `${f.label} : de ${comma(f.min)} à ${comma(f.max)} cm.`);
  }
  const { texture, stripes } = style;
  need(stripes === undefined || (Number.isInteger(stripes.rows) && stripes.rows >= 1), 'Rayures : 1 rang au moins.');
  const { pieces, joins, facts } = base.build(values, gauge, style);
  const notes = [gaugeNote(gauge.sts, gauge.rows),
    `Mesures (cm) : ${fields.map((f) => `${f.label.toLowerCase()} ${comma(values[f.key] as number)}`).join(', ')}.`, ...facts,
    ...(texture === JERSEY ? [] : [`Échantillon à mesurer ${texture.title.startsWith('Point') ? 'au' : 'en'} ${texture.title.toLowerCase()}.`])];
  const yarns = stripes && { [MAIN_YARN]: { color: MAIN, name: 'fil principal' }, B: { color: stripes.color, name: 'rayures' } };
  const p: Pattern = { format: FORMAT, version: VERSION, title, ...(size === undefined ? {} : { size }), notes: notes.join('\n'), ...(yarns ? { yarns } : {}),
    pieces: yarns ? pieces.map((p) => ({ ...p, yarn: MAIN_YARN })) : pieces, ...(joins ? { joins } : {}) };
  return double === undefined ? p : reversible(p, double);
}
