// Patrons de base, calcules d'apres un echantillon et des mesures ; a modifier ensuite. Decrits dans doc/BASES.md.

import { FORMAT, VERSION } from '../model/index.ts';
import type { Pattern } from '../model/index.ts';
import { COWL, HAT, SCARF } from './accessories.ts';
import { RAGLAN } from './raglan.ts';
import { CRESCENT, TRIANGLE } from './shawls.ts';
import { SOCK } from './sock.ts';
import { need } from './tools.ts';
import type { Base, Gauge, Values } from './tools.ts';

export type { Base, Field, Gauge, Size, Values } from './tools.ts';

export const BASES: readonly Base[] = [HAT, COWL, SCARF, RAGLAN, SOCK, TRIANGLE, CRESCENT];

const comma = (x: number): string => String(x).replace('.', ',');

/** Patron de `base` ; refuse, avec un message en francais, des mesures ou un echantillon qui n'en donnent pas. */
export function basePattern(base: Base, values: Values, gauge: Gauge, title = base.title, size?: string): Pattern {
  need(gauge.sts >= 4 && gauge.sts <= 80 && gauge.rows >= 4 && gauge.rows <= 120, 'Échantillon : de 4 à 80 mailles et de 4 à 120 rangs pour 10 cm.');
  for (const f of base.fields) {
    const x = values[f.key];
    need(x !== undefined && x >= f.min && x <= f.max, `${f.label} : de ${f.min} à ${f.max} cm.`);
  }
  const { pieces, joins, facts } = base.build(values, gauge);
  const notes = [`Échantillon : ${comma(gauge.sts)} m. et ${comma(gauge.rows)} rangs = 10 cm.`,
    `Mesures (cm) : ${base.fields.map((f) => `${f.label.toLowerCase()} ${comma(values[f.key] as number)}`).join(', ')}.`, ...facts];
  return { format: FORMAT, version: VERSION, title, ...(size === undefined ? {} : { size }), notes: notes.join('\n'), pieces, ...(joins ? { joins } : {}) };
}
