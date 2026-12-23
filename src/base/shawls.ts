// Chales tricotes de haut en bas : triangle a colonne centrale, demi-lune.

import { GARTER, JERSEY, centred, mod, motifWidth } from './textures.ts';
import type { Texture } from './textures.ts';
import { cm, need, rowsIn, width } from './tools.ts';
import type { Base } from './tools.ts';
import { GAIN, Work, zone } from './work.ts';

const FIELDS = [
  { key: 'depth', label: 'Hauteur au milieu', min: 10, max: 120 },
  { key: 'edge', label: 'Bordure au point mousse', min: 0, max: 20 },
];
const SIZES = [
  { name: 'Petit', values: { depth: 40, edge: 2 } },
  { name: 'Moyen', values: { depth: 55, edge: 2 } },
  { name: 'Grand', values: { depth: 75, edge: 3 } },
];

const YARN_OVERS = { inc: ['yo', 'yo'] } as const;
const COMMON = { family: 'Châles et couvertures', ribbed: false, fields: FIELDS } as const satisfies Partial<Base>;

/** Colonne de depart d'une zone qui repond en miroir a une autre de meme largeur, partie de `phase`. */
function mirrored(t: Texture, n: number, phase: number): number {
  const w = motifWidth(t);
  return mod(w < 4 ? 1 - n - phase : w / 2 - n - phase, w);
}

export const TRIANGLE: Base = {
  ...COMMON,
  id: 'triangle',
  title: 'Châle en triangle',
  sizes: SIZES,
  build(v, g, style) {
    const { texture } = style;
    // chaque moitie est un triangle, dont le milieu du chale est un cote en biais : une maille gagnee tous les deux rangs
    const slant = Math.hypot(20 / g.rows, 10 / g.sts);
    const pairs = Math.round((v['depth'] as number) / slant);
    const edge = Math.min(pairs, Math.round((v['edge'] as number) / slant));
    need(pairs - edge >= 2, 'Châle trop petit pour cet échantillon.');
    const wing = (phase: number): ReturnType<typeof zone> => zone(texture, 1, { ...YARN_OVERS, phase });
    const work = new Work('flat', style, [zone(GARTER, 2), wing(0), zone(JERSEY, 1), wing(mirrored(texture, 1, 0)), zone(GARTER, 2)], { marks: [1, 2] }).onCastOn();
    for (let k = 0; k < pairs; k++) {
      if (k === pairs - edge) work.plain = true;
      if (k === pairs - edge) for (const z of [1, 3]) Object.assign(work.zones[z] as object, { texture: GARTER, phase: 0 });
      work.step({ 1: GAIN, 3: GAIN }, k === 0 ? { mark: 'pm', count: true } : {});
      work.step();
    }
    work.bindOff();
    return {
      pieces: [{ name: 'Châle', construction: 'flat', castOn: { n: 7 }, rows: work.blocks }],
      facts: [`Dimensions finies : hauteur au milieu ${cm(pairs * slant)} ; haut du châle environ ${cm(2 * pairs * slant)}, une fois bloqué bien droit.`,
        `${7 + 4 * pairs} mailles au dernier rang. Rabattre souplement.`],
    };
  },
};

export const CRESCENT: Base = {
  ...COMMON,
  id: 'crescent',
  title: 'Châle en demi-lune',
  sizes: SIZES.map((s) => ({ ...s, values: { ...s.values, depth: (s.values['depth'] as number) * 0.8 } })),
  build(v, g, style) {
    const total = rowsIn(g, v['depth'] as number, 2);
    const edge = rowsIn(g, v['edge'] as number, 2);
    const pairs = (total - edge) / 2;
    need(pairs >= 2, 'Châle trop petit pour cet échantillon.');
    const work = new Work('flat', style, [zone(GARTER, 2), zone(style.texture, 3, { ...YARN_OVERS, phase: centred(style.texture, 3) }), zone(GARTER, 2)]).onCastOn();
    for (let k = 0; k < pairs; k++) {
      work.step({ 1: [2, 2] });
      work.step({ 1: GAIN });
    }
    work.ribbing(edge, GARTER);
    work.bindOff();
    const n = 7 + 6 * pairs;
    return {
      pieces: [{ name: 'Châle', construction: 'flat', castOn: { n: 7 }, rows: work.blocks }],
      facts: [`Dimensions finies : hauteur au milieu ${cm((total * 10) / g.rows)} ; bord du bas ${width(g, n)} (${n} mailles).`, 'Rabattre souplement ; bloquer en arrondi.'],
    };
  },
};
