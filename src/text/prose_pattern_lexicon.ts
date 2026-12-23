// Tournures d'un motif donne par ses rangs, puis continue sous son nom (`prose_pattern.ts`, `prose_thumb.ts`), par langue.

import type { Lang } from './lexicon.ts';

export interface PatternWords {
  /** Les derniers rangs forment un motif : (1) combien, (2) son nom. */
  forms: RegExp;
  /** Suite dans le motif jusqu'a une longueur. */
  goOn: RegExp;
  /** Dernier rang de cette suite : (1) son numero dans le motif. */
  ending: RegExp;
  about: RegExp;
  /** Quelques rangs de plus : (1) ou (2) combien. */
  further: RegExp;
  /** Rang entier dans le motif. */
  even: RegExp;
  /** Part d'un rang dans le motif : (1) mailles ; sans nombre, jusqu'au bout. */
  part: RegExp;
  /** Rang d'un panneau : (1) ou (2) numero, (3) nom, (4) mailles. */
  cite: RegExp;
  toEnd: RegExp;
  /** Une seule repetition, jusqu'au bout du rang. */
  across: RegExp;
  /** Montage cousu au dernier rang. */
  tube: RegExp;
  /** Separation des points d'un rang. */
  split: RegExp;
  /** Pouce : (1) mailles en attente reprises, (2) mailles relevees, (3) la suite. */
  thumb: RegExp;
  /** Tours aux fils d'une autre partie : (1) combien, (2) le fil nouveau. */
  matching: RegExp;
  /** Mailles reparties sur les aiguilles : (1) combien. */
  divided: RegExp;
}

const S = String.raw`(?:sts?|stitches)\b`;
const ROW = String.raw`(?:rows?|rnds?|rounds?)`;
const M = String.raw`m(?:ailles?)?(?!\p{L})\.?`;
const RANG = String.raw`(?:rangs?|rgs?|tours?)`;

export const PATTERN: Record<Lang, PatternWords> = {
  en: {
    forms: new RegExp(String.raw`^these\s+(\d+)\s+${ROW}\s+form\s+(?:the\s+)?(.+?)\.?$`, 'i'),
    goOn: /^(?:then\s+)?(?:cont(?:inue)?|work|knit)\s+(?:even\s+|straight\s+)?in\s+(?:[\w ]+?\s+)?pat\w*\b.*\buntil\b/i,
    ending: new RegExp(String.raw`\bend(?:ing)?\s+(?:on|with|after)\s+(?:an?\s+|the\s+)?(\d+)(?:st|nd|rd|th)\s+${ROW}\b`, 'i'),
    about: /\bapprox|\babout\b/i,
    further: new RegExp(String.raw`^(?:keeping\s+(?:in\s+pat\w*|cont\w*\s+of\s+pat\w*)\s*,?\s*)?(?:cont(?:inue)?\s+in\s+pat\w*\s+for|work|knit)\s+(?:(\d+)\s+${ROW}\s+more|(\d+)\s+more\s+${ROW})(?:\s+in\s+pat\w*)?\.?$`, 'i'),
    even: /^(?:(?:work|cont(?:inue)?|knit)\s+)?(?:even\s+)?in\s+pat\w*\.?$/i,
    part: new RegExp(String.raw`^(?:(?:work\s+)?(?:in\s+)?pat\w*|pa)\s+(?:(?:across|over)\s+(?:(?:the\s+)?next\s+)?(\d+)\s*${S}|to\s+end)$`, 'i'),
    cite: new RegExp(String.raw`^work\s+(?:(\d+)(?:st|nd|rd|th)\s+${ROW}|${ROW}\s+(\d+))\s+of\s+(?:the\s+)?(.+?)\s+(?:over|across|on)\s+(?:the\s+)?(?:(?:next|first|last)\s+)?(\d+)\s*${S}$`, 'i'),
    toEnd: /\b(?:end|across|around)\b/i,
    across: /:\s*\*[^*]+\brep(?:eat)?\s+from\s+\*\s+(?:around|across|to\s+end)\b/i,
    tube: /^(?:sew|seam)\b(?=.*\bcast[\s-]*on\b)(?=.*\b(?:cast|bind|bound)[\s-]*off\b)(?!.*\b(?:sleeve|body|shoulder)).*\b(?:edges?|rows?|ends?)\b/i,
    split: /\s*[,;]\s*(?![^(]*\))|\.\s+(?![^(]*\))/,
    thumb: new RegExp(String.raw`^k(?:nit)?\s*(\d+)(?:\s+${S})?\s+from\s+(?:the\s+)?(?:st(?:itch)?\s+)?holder\s*[.,;]\s*(?:(?:and|then)\s+)*pick\s+up\s+and\s+knit\s+(\d+)\s+${S}[^.]*\.\s*(.*)$`, 'is'),
    matching: new RegExp(String.raw`^(?:knit|k|work)\s+(\d+)\s+${ROW}(?:\s+even)?\s*,?\s*changing\s+to\s+([A-Z]{1,3})\s+to\s+match\b`, 'i'),
    divided: new RegExp(String.raw`^(?:divide|arrange|place)\s+(?:these|the)?\s*(\d+)?\s*${S}.*\bneedles?\b`, 'i'),
  },
  fr: {
    forms: new RegExp(String.raw`^ces\s+(\d+)\s+${RANG}\s+forment\s+(?:le\s+|la\s+|l['’])?(.+?)\.?$`, 'iu'),
    goOn: /^(?:puis\s+)?(?:continue[rz]|tricote[rz]|poursuiv(?:re|ez))\s+(?:tout\s+droit\s+|droit\s+)?(?:en|dans\s+le|le)\s+(?:point|motif)(?!\p{L}).*\bjusqu/iu,
    ending: new RegExp(String.raw`\b(?:termin\w+|finir|finissant)\s+(?:par|sur|après)\s+(?:un\s+|le\s+)?(\d+)\s*(?:er|e|ème)\s+${RANG}\b`, 'iu'),
    about: /\benviron\b/i,
    further: new RegExp(String.raw`^(?:en\s+continuant\s+le\s+motif\s*,?\s*)?(?:tricote[rz]|continue[rz])\s+(?:encore\s+(\d+)\s+${RANG}|(\d+)\s+${RANG}\s+de\s+plus)(?:\s+(?:en|dans\s+le)\s+motif)?\.?$`, 'iu'),
    even: /^(?:(?:tricote[rz]|continue[rz])\s+)?(?:tout\s+droit\s+|droit\s+)?(?:en|dans\s+le)\s+motif\.?$/iu,
    part: new RegExp(String.raw`^(?:tricote[rz]\s+)?(?:en\s+)?motif\s+(?:sur\s+(?:les\s+)?(\d+)\s*${M}(?:\s+suivantes)?|jusqu['’](?:à\s+la\s+|en\s+)fin(?:\s+du\s+(?:rang|tour))?)$`, 'iu'),
    cite: new RegExp(String.raw`^tricote[rz]\s+le\s+(?:(\d+)\s*(?:er|e|ème)\s+${RANG}|${RANG}\s+(\d+))\s+(?:du\s+|de\s+la\s+|de\s+l['’]|des\s+)(.+?)\s+sur\s+(?:les\s+)?(\d+)\s*${M}(?:\s+suivantes)?$`, 'iu'),
    toEnd: /(?<!\p{L})(?:fin|bout)(?!\p{L})/iu,
    across: /:\s*\*[^*]+\br[ée]p(?:[ée]t(?:er|ez)|\.)?\s+de\s+\*\s+(?:tout\s+le\s+tour|(?:jusqu['’])?à\s+la\s+fin)/iu,
    tube: /^(?:coudre|cousez|assembler|assemblez)\b(?=.*\bmontage\b)(?=.*\b(?:rabattues|rabattage|dernier\s+rang)\b)(?!.*\b(?:manches?|corps|[ée]paules?)\b)/iu,
    split: /\s*[,;]\s*(?![^(]*\))|(?<!(?<!\p{L})(?:m|end|env|ens|gl|tors|aug|dim))\.\s+|\.\s+(?=\(=?\s*\d+\s*m)/iu,
    thumb: new RegExp(String.raw`^(?:reprendre|reprenez|tricote[rz])\s+(?:les\s+)?(\d+)\s*${M}\s+(?:laiss[ée]es\s+)?en\s+attente\s*[.,;]?\s*(?:(?:et|puis)\s+)*relev(?:er|ez)\s+(\d+)\s*(?:mailles?|m\.?)(?!\p{L})[^.]*\.\s*(.*)$`, 'isu'),
    matching: new RegExp(String.raw`^tricote[rz]\s+(\d+)\s+${RANG}(?:\s+(?:tout\s+)?droit)?\s*,?\s*en\s+(?:changeant|passant)\s+(?:pour|au|à|en)\s+(?:fil\s+)?([A-Z]{1,3})\s+comme\b`, 'iu'),
    divided: new RegExp(String.raw`^r[ée]parti(?:r|ssez)\s+(?:ces\s+|les\s+)?(\d+)?\s*${M}.*\baig`, 'iu'),
  },
};
