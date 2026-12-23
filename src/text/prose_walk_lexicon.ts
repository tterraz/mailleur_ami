// Tournures des rangs decrits un par un (`prose_walk.ts`), une fois le texte ramene a une taille (`house.ts`).

import { STEPS } from './house.ts';

const M = String.raw`m\.`;
const START = String.raw`(\d+)\s*${M}\s*au\s+début\s+(?:(?:de\s+chacun\s+)?des\s+(\d+)\s+rgs\s+suivants|du\s+rg\s+suivant)`;

export const WALK = {
  /** « Au rg suivant, … » : (1) la suite. */
  next: /^au\s+rg\s+suivant\s*[,:]\s*(.*)$/isu,
  /** Morceaux d'un rang, dans l'ordre ou ils sont essayes ; (1) mailles. */
  ops: [
    ['all', new RegExp(String.raw`^rabattre\s+toutes\s+les\s+${M}(?:\s*restantes)?`, 'iu')],
    ['bo', new RegExp(String.raw`^rabattre\s+(?:les\s+)?(\d+)\s*${M}(?:\s*(?:suivantes|centrales|restantes))?(?:\s+pour\s+l['’]\s?encolure)?`, 'iu')],
    ['to', new RegExp(String.raw`^tricoter\s+jusqu['’]\s?aux\s+${M}\s*rabattues(?:\s*(?:,|et)\s+laisser\s+les\s+${M}\s*restantes\s+en\s+attente)?`, 'iu')],
    ['k', new RegExp(String.raw`^tricoter\s+(?:les\s+)?(\d+)\s*${M}(?:\s*(?:suivantes|restantes))?`, 'iu')],
    ['hold', new RegExp(String.raw`^laisser\s+(?:en\s+attente\s+)?les\s+(\d+)\s*(?:premières\s+|dernières\s+)?${M}\s*(?:restantes\s*)?(?:(?<=attente\s.*)|en\s+attente)`, 'iu')],
    ['end', /^(?:terminer|finir)\s+le\s+rg/iu],
  ] as const,
  link: /^\s*(?:,\s*(?:puis\s+|et\s+)?|(?:puis|et)\s+)/iu,
  /** « Continuer en rabattant : 2 m. au début de chacun des 4 rgs suivants, … » : (1). */
  starts: new RegExp(String.raw`^(?:continuer\s+en\s+rabattant|rabattre)\s*:?\s*(${START}(?:\s*,?\s*(?:puis\s+|et\s+)?${START})*)\.?$`, 'iu'),
  start: new RegExp(START, 'giu'),
  /** « [continuer en] rabattre tous les 2 rgs côté encolure… » : (1) ou (3) rangs, (2) bord, (4) les fois. */
  edge: new RegExp(String.raw`^(?:continuer\s+en\s+)?rabatt(?:re|ant)(?:\s+tous\s+les\s+(\d+)\s+rgs)?\s+côté\s+(encolure|emmanchure|épaule)s?(?:\s+tous\s+les\s+(\d+)\s+rgs)?\s*:?\s*(${STEPS})\.?$`, 'iu'),
  /** « Tricoter 2 rgs sur les 12 m. restantes. » : (1) rangs, (2) mailles, « ces m. » compris. */
  rows: new RegExp(String.raw`^tricoter\s+(\d+)\s+rgs?\s+sur\s+(?:les\s+(\d+)\s*${M}(?:\s*restantes)?|ces\s+m)\.?$`, 'iu'),
  /** « Reprendre les 6 m. en attente, tricoter 1 rg sur ces m. » : (1) mailles, (2) la suite. */
  resume: new RegExp(String.raw`^reprendre\s+les\s+(\d+)\s*${M}\s*en\s+attente(?:\s*(?:,|et)\s*(.+?))?\.?$`, 'isu'),
  /** Point tricote : (1). */
  stitch: /^(?:tricoter|continuer)\s+(?:en\s+|au\s+)?([\p{L}\d/ ]+?)\.?$/iu,
  /** « Après la dernière diminution d'emmanchure, commencer l'ouverture. ». */
  opening: /^après\s+la\s+dernière\s+diminution\s+d['’]\s?emmanchures?\s*,\s*commencer\s+l['’]\s?ouverture\.?$/iu,
  /** « Après ce rg, le travail se sépare en 2 parties… ». */
  parts: /^après\s+ce\s+rg\s*,\s*le\s+travail\s+se\s+sépare\s+en\s+(?:2|deux)\s+parties(?!\p{L})/iu,
};
