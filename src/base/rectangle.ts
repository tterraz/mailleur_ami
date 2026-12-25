// Rectangle, a modifier ensuite : la premiere chose que propose « Nouveau… ».

import { FORMAT, VERSION } from '../model/index.ts';
import type { Pattern } from '../model/index.ts';
import { reversible } from './reversible.ts';
import { JERSEY, RIB2, motifWidth } from './textures.ts';
import type { Texture } from './textures.ts';
import { need } from './tools.ts';
import { Work, zone } from './work.ts';

export function newPattern(title: string, stitches: number, rows: number, construction: 'flat' | 'round', texture: Texture = JERSEY, double?: string): Pattern {
  need([stitches, rows].every((n) => Number.isInteger(n) && n >= 1), 'Nombre de mailles et de rangs : 1 au moins.');
  const w = motifWidth(texture);
  need(construction === 'flat' || stitches % w === 0, `${texture.title} en rond : nombre ${w === 2 ? 'pair' : `multiple de ${w}`} de mailles.`);
  const least = w === 1 ? 1 : Math.max(4, w);
  need(stitches >= least, `${texture.title} : ${least} mailles au moins.`);
  const work = new Work(construction, { texture, rib: RIB2 }, [zone(texture, stitches, { phase: 0 })]).onCastOn();
  work.steps(rows);
  const p: Pattern = { format: FORMAT, version: VERSION, title, pieces: [{ name: '', construction, castOn: { n: stitches }, rows: work.blocks }] };
  return double === undefined ? p : reversible(p, double);
}
