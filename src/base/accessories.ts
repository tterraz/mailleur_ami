// Bonnet en rond, tour de cou, echarpe.

import type { Item, RowBlock } from '../model/index.ts';
import { again, bindOff, countRows, height, need, plain, rib, rowsIn, some, stitches, upTo, width } from './tools.ts';
import type { Base } from './tools.ts';

/** Quartiers de la couronne d'un bonnet. */
const SECTIONS = 8;

export const HAT: Base = {
  id: 'hat',
  title: 'Bonnet',
  fields: [
    { key: 'head', label: 'Tour de tête', min: 20, max: 80 },
    { key: 'ease', label: 'Aisance', min: -15, max: 10 },
    { key: 'height', label: 'Hauteur totale', min: 8, max: 40 },
    { key: 'rib', label: 'Côtes', min: 0, max: 20 },
  ],
  // tours de tete : milieu des plages du Craft Yarn Council ; hauteurs choisies ici
  sizes: [
    { name: 'Bébé', values: { head: 38, ease: -3, height: 15, rib: 3 } },
    { name: 'Petit enfant', values: { head: 43, ease: -3, height: 17, rib: 3 } },
    { name: 'Enfant', values: { head: 48, ease: -4, height: 19, rib: 4 } },
    { name: 'Adolescent', values: { head: 53.5, ease: -5, height: 21, rib: 5 } },
    { name: 'Femme', values: { head: 56, ease: -5, height: 22, rib: 5 } },
    { name: 'Homme', values: { head: 58.5, ease: -5, height: 24, rib: 5 } },
  ],
  build(v, g) {
    const n = stitches(g, v['head'] as number + (v['ease'] as number), SECTIONS);
    const each = n / SECTIONS;
    need(each >= 3, 'Bonnet trop petit pour cet échantillon.');
    const crown: RowBlock[] = [];
    for (let left = each; left > 1; left--) {
      const group: Item[] = [...some('k', left - 2), { st: 'k2tog' }];
      crown.push({ row: [{ rep: group, until: 0 }], count: (left - 1) * SECTIONS });
      if (left > each / 2 && left > 2) crown.push(plain());
    }
    const ribbing = rowsIn(g, v['rib'] as number);
    const straight = rowsIn(g, v['height'] as number) - ribbing - countRows(crown);
    need(straight >= 0, `Hauteur trop petite : la couronne prend ${height(g, countRows(crown))}, les côtes ${height(g, ribbing)}.`);
    return {
      pieces: [{ name: 'Bonnet', construction: 'round', castOn: { n }, rows: [...again([rib()], ribbing), ...again([plain()], straight), ...crown] }],
      facts: [`Dimensions finies : tour ${width(g, n)} ; hauteur ${height(g, ribbing + straight + countRows(crown))}, dont ${height(g, countRows(crown))} de couronne.`,
        `Pour finir : couper le fil, le passer dans les ${SECTIONS} mailles restantes et serrer.`],
    };
  },
};

export const COWL: Base = {
  id: 'cowl',
  title: 'Tour de cou',
  fields: [
    { key: 'around', label: 'Tour', min: 30, max: 200 },
    { key: 'height', label: 'Hauteur', min: 5, max: 80 },
    { key: 'rib', label: 'Côtes en bas et en haut', min: 0, max: 20 },
  ],
  sizes: [
    { name: 'Enfant', values: { around: 48, height: 18, rib: 3 } },
    { name: 'Adulte court', values: { around: 58, height: 25, rib: 4 } },
    { name: 'Adulte long', values: { around: 130, height: 28, rib: 4 } },
  ],
  build(v, g) {
    const n = stitches(g, v['around'] as number, 4);
    const ribbing = rowsIn(g, v['rib'] as number);
    const total = rowsIn(g, v['height'] as number);
    need(total >= 2 * ribbing, 'Hauteur trop petite pour ces côtes.');
    return {
      pieces: [{ name: 'Tour de cou', construction: 'round', castOn: { n }, rows: [...again([rib()], ribbing), ...again([plain()], total - 2 * ribbing),
        ...again([rib()], ribbing), bindOff()] }],
      facts: [`Dimensions finies : tour ${width(g, n)} ; hauteur ${height(g, total)}.`],
    };
  },
};

/** Mailles et rangs au point mousse autour de l'echarpe. */
const EDGE = { sts: 4, rows: 6 };

export const SCARF: Base = {
  id: 'scarf',
  title: 'Écharpe',
  fields: [
    { key: 'width', label: 'Largeur', min: 5, max: 100 },
    { key: 'length', label: 'Longueur', min: 10, max: 400 },
  ],
  sizes: [
    { name: 'Enfant', values: { width: 15, length: 110 } },
    { name: 'Adulte', values: { width: 22, length: 170 } },
    { name: 'Étole', values: { width: 50, length: 180 } },
  ],
  build(v, g) {
    const n = stitches(g, v['width'] as number);
    const total = rowsIn(g, v['length'] as number, 2);
    need(n > 2 * EDGE.sts && total > 2 * EDGE.rows, 'Écharpe trop petite pour sa bordure.');
    const garter = again([plain()], EDGE.rows);
    const middle: RowBlock[] = [plain(), { row: [...some('k', EDGE.sts), upTo('p', EDGE.sts), ...some('k', EDGE.sts)] }];
    return {
      pieces: [{ name: 'Écharpe', construction: 'flat', castOn: { n }, rows: [...garter, ...again(middle, total / 2 - EDGE.rows), ...garter, bindOff()] }],
      facts: [`Dimensions finies : largeur ${width(g, n)} ; longueur ${height(g, total)}.`,
        `Bordure au point mousse : ${EDGE.sts} mailles et ${EDGE.rows} rangs.`],
    };
  },
};
