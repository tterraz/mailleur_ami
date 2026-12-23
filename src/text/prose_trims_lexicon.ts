// Tournures des finitions des marques francaises (`prose_trims.ts`), une fois le texte ramene a une taille (`house.ts`).

const M = String.raw`m\.`;

export const TRIMS = {
  /** « A 2,5 cm (6 rgs) de haut, … » : (1) rangs, (2) la suite. */
  height: /^[àa]\s+\d+(?:,\d+)?\s*cm\s*\(\s*(\d+)\s*rgs\s*\)\s*(?:de\s+haut(?:eur)?(?:\s+totale)?)?\s*[,:]\s*(.*)$/isu,
  hole: /\bboutonni[èe]re/i,
  comment: /\s*\(\s*=[^)]*\)/g,
  /** « * … *, tricoter encore 1 fois de * à * » : (1) groupe, (2) fois de plus. */
  again: /\*([^*]*)\*\s*,?\s*(?:tricoter|répéter)\s+encore\s+(\d+)\s+fois\s+de\s+\*\s+à\s+\*/giu,
  /** (1) mailles tricotees, (2) jete et diminution, (3) mailles rabattues. */
  part: /(?:tricoter\s+)?(?:les\s+)?(\d+)\s*(?:dernières\s+)?m\.(?!\s*ens)|(1\s+jeté\s*(?:et|,)?\s*2\s*m\.\s*ens(?:emble)?\.?(?:\s+(?:à\s+l['’])?(?:envers|endroit))?)|rabattre\s+(?:les\s+)?(\d+)\s*m\.(?:\s*suivantes)?/giu,
  leftover: /[^\s.,;]/,
  link: /(?<!\p{L})(?:puis|et)(?!\p{L})/giu,
  /** « …, mais à mi-hauteur, ouvrir 3 boutonnières de 2 m., la 1ère à… » : (1) debut, (2) nombre, (3) a (5) mailles. */
  halfway: new RegExp(String.raw`^(.*?)\s*,?\s*(?:mais\s+)?à\s+mi-hauteur\s*,\s*(?:ouvrir|former)\s+(\d+)\s+boutonnières\s+de\s+(\d+)\s*${M}\s*,\s*la\s+1ère\s+à\s+(\d+)\s*${M}\s*du\s+bord\s*,\s*les\s+autres\s+espacées\s+de\s+(\d+)\s*m\.?$`, 'iu'),
  /** « Sur le devant gauche, …, former 4 boutonnières… » : (1) piece, (2) mailles, (3) nombre, (4) places. */
  afterwards: new RegExp(String.raw`^sur\s+le\s+(devant\s+(?:gauche|droit))\s*,\s*à\s+(\d+)\s*${M}\s*du\s+bord\s*,\s*former\s+(\d+)\s+boutonnières(?!\p{L})(.*)$`, 'isu'),
  fromBottom: /\bla\s+1ère\s+à\s+(\d+(?:,\d+)?\s*cm)\s+du\s+bas/iu,
  beforeNeck: /\bla\s+(?:dernière|\d+ème)\s+(?:à\s+)?(\d+(?:,\d+)?\s*cm)\s+avant\s+(?:le\s+début\s+de\s+)?l['’]\s?encolure/iu,
  /** « Tricoter encore 5 rgs sur toutes les m…. » : (1). */
  more: new RegExp(String.raw`^tricoter\s+(?:encore\s+)?(\d+)\s*rgs?\s+sur\s+toutes\s+les\s+${M}\s*(?:et\s+les\s+laisser\s+en\s+attente)?\.?$`, 'iu'),
  pose: /^poser\s+/iu,
  grafted: /\s*au\s+point\s+de\s+mailles\s*/iu,
  next: /\s*,?\s+(?:et|puis)\s+(?=l(?:a|e|es)\s+(?:bordures?|col)(?!\p{L}))/iu,
  /** (1) la bordure, (2) ou la poser. */
  placed: /^l(?:a|e|es)\s+(.+?)\s+((?:le\s+long|au\s+bord|autour)(?!\p{L}).*)$/isu,
  /** « …, et assembler les côtés du col » : a la fin de la phrase. */
  closing: /\s*,?\s+et\s+assembler\s+les\s+côtés\s+du\s+col\s*\.?\s*$/iu,
  many: /^les\s+bordures\s+((?:le\s+long|au\s+bord|autour)(?!\p{L}).*)$/isu,
  edge: /\s*(?:,|\s(?:et|puis))\s+(?=(?:le\s+long|au\s+bord|autour)(?!\p{L}))/iu,
  rightEdge: /\bbord\s+droit\b/i,
  leftEdge: /\bbord\s+gauche\b/i,
  trim: /^(?:bordures?|col)(?!\p{L})/iu,
  one: /\b(?:un|1er|premier)\s+devant\b/iu,
  other: /\b(?:2ème|deuxième|second|autre)\s+devant\b/iu,
  ends: /^assembler\s+les\s+petits\s+côtés\s+des\s+bordures(?!\p{L})/iu,
};
