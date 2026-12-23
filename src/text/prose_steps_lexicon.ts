// Tournures des patrons de marques francaises (`prose_steps.ts`), une fois le texte ramene a une taille (`house.ts`).

import { STEPS } from './house.ts';

const M = String.raw`m\.`;
const AT = String.raw`(?:\s+[àa]\s+(\d+)\s*${M}\s*du\s+bord)?`;
const EVERY = String.raw`(?:\s+tous\s+les\s+(\d+)\s+rgs)?`;
const SIDE = String.raw`(de\s+chaque\s+côté|[àa]\s+droite|[àa]\s+gauche)`;

export const STEPWISE = {
  /** « A 25 cm (78 rgs) de hauteur totale, … » : (1) longueur, (2) precisions, dont les rangs, (3) la suite. */
  height: /^(?:entre-temps\s*,?\s+)?[àa]\s+(?:environ\s+)?(\d+(?:,\d+)?\s*cm)((?:\s+de\s+haut(?:eur)?(?:\s+totale|\s+d['’]\s?emmanchures?)?|\s+sur\s+l['’](?:endroit|envers)\s+du\s+travail|\s*\([^)]*\))*)\s*[,:]\s*(.*)$/isu,
  rows: /(\d+)\s*rgs\b/,
  /** Rang annonce sur l'endroit ou l'envers : (1). */
  face: /\bsur\s+l['’](endroit|envers)\s+du\s+travail/i,
  fromArmhole: /d['’]\s?emmanchure/i,
  /** « , en même temps que la 1ère diminution d'épaule, » : (1) le bord. */
  together: /\s*,?\s*en\s+même\s+temps\s+que\s+la\s+(?:1ère|première)\s+diminution\s+d['’](épaule|encolure|emmanchure)s?\s*,\s*/iu,
  /** « rabattre de chaque côté tous les 2 rgs : … » : (1) verbe, (2) bord, (3) mailles du bord, (4) rangs, (5) les fois. */
  edge: new RegExp(String.raw`^(?:former\s+l['’]arrondi\s+en\s+)?(rabatt|diminu)(?:re|ant|er)\s+${SIDE}${AT}${EVERY}\s*:?\s*(${STEPS})\.?$`, 'iu'),
  /** « rabattre les 19 m. centrales, continuer… en rabattant côté encolure… » : (1) mailles, (2) rangs, (3) les fois. */
  center: new RegExp(String.raw`^rabattre\s+les\s+(\d+)\s*${M}\s*centrales\s*(?:,\s*|et\s+)(?:puis\s+)?continuer\s+chaque\s+côté\s+séparément(?:\s+en\s+rabattant\s+côté\s+encolure${EVERY}\s*:?\s*(${STEPS}))?\.?$`, 'iu'),
  /** Poche : (1) mailles avant, (2) mailles rabattues, (3) la piece qui les remplace. */
  pocket: new RegExp(String.raw`^tricoter\s+(\d+)\s*${M}\s*,\s*rabattre\s+les\s+(\d+)\s*${M}\s*suivantes\s+et\s+les\s+remplacer\s+par\s+(?:les|celles)\s+(?:${M}\s*)?(?:du\s+|de\s+la\s+|des\s+|de\s+l['’])?([\p{L} ]+?)(?:\s*,?\s*(?:et|puis)\s+terminer\s+le\s+rg)?\.?$`, 'iu'),
  /** « laisser les 21 m. restantes en attente » : (1). */
  hold: new RegExp(String.raw`^laisser\s+les\s+(\d+)\s*${M}\s*(?:restantes\s+)?en\s+attente\.?$`, 'iu'),
  /** « Rabattre à droite… comme au dos, puis … » : (1) bord, (2) piece, (3) la suite. */
  same: new RegExp(String.raw`^rabattre\s+(?:${SIDE}\s+)?(?:[àa]\s+la\s+même\s+hauteur\s+et\s+)?comme\s+(?:au|à\s+la|pour\s+le|pour\s+la)\s+([\p{L} ]+?)(?:\s*,?\s*puis\s*,?\s*(.*?))?\.?$`, 'iu'),
  /** « continuer sur les 59 m. restantes » : (1). */
  count: new RegExp(String.raw`^(?:puis\s*,?\s+)?continuer\s+sur\s+les\s+(\d+)\s*${M}\s*(?:restantes|obtenues)\.?$`, 'iu'),
  /** « Commencer comme le dos. » : (1). */
  begin: /^commencer\s+comme\s+(?:le|la|les|au)\s+([\p{L} ]+?)\.?$/iu,
  /** « Tricoter en sens inverse mais sans poche. » : (1). */
  mirror: /^tricoter\s+(?:comme\s+le\s+précédent\s*,?\s*)?en\s+sens\s+inverse(?:\s*,?\s*(?:mais\s+)?(sans\s+poche))?\.?$/iu,
  /** « Pour diminuer 1 m. à gauche… : … » : (1) bord, (2) mailles du bord, (3) les points. */
  how: new RegExp(String.raw`^pour\s+(?:diminuer|augmenter)\s+1\s*${M}\s*[àa]\s+(droite|gauche)(?:\s+[àa]\s+(\d+)\s*${M}\s*du\s+bord)?\s*:\s*(.*)$`, 'iu'),
  ssk: /\bsurjet\s+simple\b/i,
  k2tog: /\b2\s*m\.\s*ens(?:emble)?\.?\s*(?:à\s+l['’])?endroit/i,
  /** « Continuer jersey endroit en augmentant de chaque côté à 2 m. du bord : … » : (1) debut, (2) verbe, (3) mailles du bord, (4) rangs, (5) les fois. */
  along: new RegExp(String.raw`^(.*?)\s*,?\s*(?<!\p{L})(?:et\s+)?en\s+(augment|diminu)ant\s+de\s+chaque\s+côté${AT}${EVERY}\s*:?\s*(${STEPS})\.?$`, 'iu'),
  /** « Dès le 9ème rg après les côtes, augmenter de chaque côté à 2 m. du bord (…) : … » : (1) rang, (2) mailles du bord, (3) rangs, (4) les fois. */
  early: new RegExp(String.raw`^dès\s+le\s+(\d+)\s*(?:er|e|ème)\s+rg(?:\s+après\s+[^,]+?)?\s*,\s*augmenter\s+de\s+chaque\s+côté${AT}(?:\s*\([^)]*\))?${EVERY}\s*:?\s*(${STEPS})\.?$`, 'iu'),
  /** « … en augmentant 1 m. au 1er rg », « … en répartissant 4 diminutions au dernier rg (= …) » : (1) debut, (2) et (3) sens et nombre, ou (4) et (5), (6) rang, (7) compte. */
  spread: new RegExp(String.raw`^(.*?)\s*,?\s*(?<!\p{L})(?:et\s+)?en\s+(?:(augment|diminu)ant\s+(\d+)\s*${M}|répartissant\s+(\d+)\s+(aug|dim)\p{L}*)\s*au\s+(1er|premier|dernier)\s+rg\s*(?:\(\s*=\s*(\d+)\s*${M}\s*\))?\.?$`, 'iu'),
  /** « Tricoter 5 cm (18 rgs) côtes 1/1 et laisser les m. en attente. » : (1) verbe, (2) rangs, (3) le point. */
  worked: new RegExp(String.raw`^(tricoter|continuer)\s+\d+(?:,\d+)?\s*cm\s*\(\s*(\d+)\s*rgs\s*\)\s+(?:en\s+)?(.*?)\s*,?\s*(?:(?:et\s+)?laisser\s+les\s+${M}\s*en\s+attente)?\.?$`, 'iu'),
  /** « Tricoter 6 rgs… et laisser les m. en attente. » : (1). */
  left: new RegExp(String.raw`^(.*?)\s*,?\s*(?:et\s+)?laisser\s+les\s+${M}\s*en\s+attente\.?$`, 'iu'),
  /** « Continuer point fantaisie sur les 51 m. restantes. » : (1) la phrase, (2) le compte. */
  over: new RegExp(String.raw`^((?:continuer|tricoter)\s+.+?)\s+sur\s+les\s+(\d+)\s*${M}\s*(?:restantes|obtenues)\.?$`, 'iu'),
  /** « Continuer jersey endroit (= 41 m.). » : (1) la phrase, (2) le compte. */
  counted: new RegExp(String.raw`^(.+?)\s*\(\s*=\s*(\d+)\s*${M}\s*\)\.?$`, 'isu'),
  armhole: /emmanchure|manche/i,
  shoulder: /[ée]paule/i,
  neck: /encolure/i,
  finishing: /^(?:assembler|coudre|faire\s+les\s+coutures|poser)(?!\p{L})/iu,
  item: /(\d+)\s*fs\s*(\d+)\s*m\.?(?:\s*tous\s+les\s+(\d+)\s+rgs)?/gi,
  group: /\*([^*]*)\*\s*,\s*\p{L}+\s+(\d+)\s+fois\s+de\s+\*\s+à\s+\*/giu,
  rest: /\bet\s+les\s+(\d+)\s*m\.\s*restantes/i,
};
