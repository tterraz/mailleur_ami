// Longueur de fil estimee, en clair.

import { MAIN_YARN } from '../edit/index.ts';
import type { Knitting } from '../app/index.ts';
import type { Pattern } from '../model/index.ts';

export interface YarnNeed {
  yarn: string;
  name: string;
  /** « 120 m », arrondi a la dizaine du dessus. */
  length: string;
}

/** Precision de l'estimation, d'apres de vrais patrons. */
export const ROUGHLY = 'à 20 % près environ';

/** Ce que compte la longueur : « Tout l'ouvrage, la paire ». */
export function counted({ pair, sleeves, ways }: Knitting): string {
  return ["Tout l'ouvrage", ...(pair ? ['la paire'] : []), ...(ways ? ['une seule façon de faire'] : []),
    ...(sleeves ? ['ce qui est décrit pour une seule manche compté deux fois'] : [])].join(', ');
}

/** Longueur de chaque fil, le principal d'abord. */
export function yarnNeeds(metres: ReadonlyMap<string, number>, p: Pattern): YarnNeed[] {
  return [...metres].sort(([a], [b]) => (a === MAIN_YARN ? -1 : b === MAIN_YARN ? 1 : 0)).map(([yarn, m]) => ({
    yarn, name: p.yarns?.[yarn]?.name ?? yarn, length: `${Math.max(10, Math.ceil(m / 10) * 10).toLocaleString('fr-FR')} m`,
  }));
}
