// Tournures d'un corps en rond separe en dos et devant, et des epaules en rangs raccourcis (`prose_shoulders.ts`), par langue.

import type { Lang } from './lexicon.ts';

export interface Shoulders {
  /** Tour qui separe : (1) rabattues, (2) mailles avant le cote, (3) rabattues au cote, (4) mailles de chaque partie. */
  part: RegExp;
  /** Partie mise en attente : (1). */
  held: RegExp;
  front: RegExp;
  names: { front: string; back: string; cap: string };
  /** Tour qui ouvre une manche : (1) rabattues, (2) mailles qui restent. */
  cap: RegExp;
  flat: RegExp;
  /** Mailles en attente reprises : (1) combien. */
  back: RegExp;
  /** Fil repris : (1) cote du premier rang. */
  rejoin: RegExp;
  /** Marqueurs d'encolure : (1) mailles a chaque bout, (2) entre eux. */
  neck: RegExp;
  /** Rang qui separe aux marqueurs : (1) mailles rabattues, (2) annoncees de chaque cote. */
  divide: RegExp;
  /** Des rabats continuent pendant la suite. */
  meanwhile: RegExp;
  /** Rangs raccourcis : (1) premier, (2) dernier, (3) cote, (4) instructions. */
  short: RegExp;
  /** Dernier rang, d'un seul cote : (1). */
  last: RegExp;
  double: RegExp;
  turn: RegExp;
  /** Mailles laissees au bout : (1) ; ou avant la maille double : (1). */
  toLast: RegExp;
  toDouble: RegExp;
  toEnd: RegExp;
  /** Mailles rabattues au milieu avec une seconde pelote : (1). */
  middle: RegExp;
  other: RegExp;
  /** Rabat au bord d'encolure de l'autre cote : (1). */
  off: RegExp;
  /** Mailles d'epaule laissees en attente : (1). */
  rest: RegExp;
}

const S = String.raw`(?:sts?|stitch(?:es)?)`;
const BO = String.raw`(?:bo|bind(?:ing)?\s+off|cast(?:ing)?\s+off)`;
const RND = String.raw`(?:rounds?|rnds?)`;
const WORK = String.raw`(?:work|k(?:nit)?)`;
const MARK = String.raw`(?:markers?|m)\b`;
const LEFT = String.raw`(?:\s*[–—=(-]+\s*(\d+)\s+${S}\b[^.]*)?\.?`;
const MA = String.raw`m(?:ailles?)?(?!\p{L})\.?`;
const REP = String.raw`(?:marqueurs?|rep[èe]res?)(?!\p{L})`;
const TRI = String.raw`(?:tricote[rz]|travaille[rz])`;
const RAB = String.raw`rabatt(?:re|ez)`;
const RESTE = String.raw`(?:\s*(?:[–—=(-]+|,?\s*il\s+reste)\s*(\d+)\s*${MA}[^.]*)?\.?`;

export const SHOULDERS: Record<Lang, Shoulders> = {
  en: {
    part: new RegExp(String.raw`^${BO}\s+(\d+)\s+${S}\s*,\s*(?:then\s+)?${WORK}\s+to\s+(\d+)\s+${S}\s+before\s+(?:the\s+)?(?:side\s+)?${MARK}\s*,\s*(?:then\s+)?${BO}\s+(\d+)\s+${S}\s*,?\s*(?:and\s+)?(?:then\s+)?${WORK}\s+to\s+(?:the\s+)?end\b(?:\s+of\s+(?:the\s+)?${RND})?(?:\s*[–—=(-]+\s*(\d+)\s+${S}\b[^.]*)?`, 'i'),
    held: new RegExp(String.raw`\b(?:place|slip|sl|put|leave)\s+(?:the\s+)?(front|back)\s+${S}\s+(?:on|onto|to)\b[^.]*\b(?:holder|yarn|hold)\b`, 'i'),
    front: /front/i,
    names: { front: 'Front', back: 'Back', cap: 'Sleeve cap' },
    cap: new RegExp(String.raw`^${BO}\s+(\d+)\s+${S}\s*,\s*(?:and\s+)?(?:then\s+)?${WORK}\s+to\s+(?:the\s+)?end\b(?:\s+of\s+(?:the\s+)?${RND})?${LEFT}$`, 'i'),
    flat: /^(?:working|work|cont\w*)\s+(?:back\s+and\s+forth|flat|in\s+rows)(?:\s+in\s+rows)?\s*[,:]?\s*/i,
    back: new RegExp(String.raw`^(?:return|place|put|sl(?:ip)?|transfer)\s+(?:the\s+)?(?:held\s+(\d+)\s+|(\d+)\s+held\s+|held\s+)(?:(?:front|back)\s+)?${S}\b[^.]*\bneedles?\.?$`, 'i'),
    rejoin: /^(?:rejoin|re-join|join|attach)\s+(?:the\s+)?yarn\b[^.]*?\b(rs|ws|right[- ]side|wrong[- ]side)\b[^.]*$/i,
    neck: new RegExp(String.raw`^(?:place|put)\s+(?:a\s+)?${MARK}\s+(\d+)\s+${S}\s+from\s+(?:the\s+)?(?:beg\w*\s+and\s+(?:the\s+)?end|each\s+end)\b[^,.]*,?\s*(?:with|leaving)\s+(\d+)\s+${S}\s+between\b[^.]*\.?$`, 'i'),
    divide: new RegExp(String.raw`^next\s+row[^:]*:\s*${WORK}\s+to\s+(?:the\s+)?(?:first\s+|neck\s+)?${MARK}\s*,\s*(?:join|attach)\s+(?:a\s+|another\s+)?(?:second|2nd|new)?\s*ball\b[^,;]*?\b(?:and\s+)?${BO}\s+(?:the\s+)?(?:marked|center|centre|middle)\s+(\d+)\s+${S}\s*,\s*(?:then\s+)?${WORK}\s+to\s+(?:the\s+)?end\b(?:\s+of\s+(?:the\s+)?row)?${LEFT}$`, 'i'),
    meanwhile: /^at\s+the\s+same\s+time\s*,?\s+(?:when|once)\b/i,
    short: /^short[\s-]rows?\s+(\d+)(?:\s*(?:and|&|-|–|to)\s*(\d+))?\s*(?:\((rs|ws)\))?\s*:\s*(.+)$/is,
    last: /^next\s+row[^:]*:\s*(.*\bds\b.*)$/is,
    double: /^ds\b/i,
    turn: /\bturn\b/i,
    toLast: new RegExp(String.raw`\bto\s+(?:the\s+)?last\s+(\d+)\s+${S}`, 'i'),
    toDouble: new RegExp(String.raw`\bto\s+(\d+)\s+${S}\s+before\s+(?:the\s+)?(?:ds|double\s+st\w*)\b`, 'i'),
    toEnd: /\bto\s+(?:the\s+)?end\b/i,
    middle: new RegExp(String.raw`\bball\b.*?\b${BO}\s+(?:the\s+)?(?:marked\s+|cent(?:er|re)\s+|middle\s+|next\s+)?(\d+)\s+${S}`, 'i'),
    other: /[,;.]\s*(?:on\s+(?:the\s+)?)?other\s+side\s*[,:]\s*/i,
    off: new RegExp(String.raw`^${BO}\s+(\d+)\s+${S}`, 'i'),
    rest: new RegExp(String.raw`\b(?:place|slip|leave|put)\s+(?:these\s+|the\s+)?(?:rem\w*\s+)?(\d+)\s+${S}\s+(?:on|onto)\b[^.]*\b(?:holder|yarn|hold)\b[^.]*\.?$`, 'i'),
  },
  fr: {
    part: new RegExp(String.raw`^${RAB}\s+(\d+)\s*${MA}\s*,\s*(?:puis\s+)?${TRI}\s+jusqu['’][àa]\s+(\d+)\s*${MA}\s+avant\s+le\s+${REP}(?:\s+de\s+c[ôo]t[ée])?\s*,\s*(?:puis\s+)?${RAB}\s+(\d+)\s*${MA}\s*,?\s*(?:et\s+|puis\s+)*${TRI}\s+jusqu['’][àa]\s+la\s+fin(?:\s+du\s+tour)?(?:\s*(?:[–—=(-]+|,?\s*il\s+reste)\s*(\d+)\s*${MA}[^.]*)?`, 'iu'),
    held: new RegExp(String.raw`\b(?:mett(?:re|ez)|place[rz]|laisse[rz])\s+les\s+${MA}\s+du\s+(devant|dos)\s+(?:en\s+attente|sur\s+un\s+arr[êe]t)`, 'iu'),
    front: /devant/i,
    names: { front: 'Devant', back: 'Dos', cap: 'Tête de manche' },
    cap: new RegExp(String.raw`^${RAB}\s+(\d+)\s*${MA}\s*,\s*(?:et\s+|puis\s+)*${TRI}\s+jusqu['’][àa]\s+la\s+fin(?:\s+du\s+tour)?${RESTE}$`, 'iu'),
    flat: /^(?:en\s+continuant\s+|continue[rz]\s+|tricote[rz]\s+)?(?:en\s+aller[\s-]retour|[àa]\s+plat|en\s+rangs)\s*[,:]?\s*/i,
    back: new RegExp(String.raw`^(?:repren(?:dre|ez)|remett(?:re|ez))\s+les\s+(?:(\d+)\s*|())${MA}\s+(?:(?:du\s+)?(?:devant|dos)\s+)?(?:laiss[ée]es\s+)?en\s+attente\b[^.]*\.?$`, 'iu'),
    rejoin: /^(?:repren(?:dre|ez)|rattache[rz]|joindre|joignez)\s+(?:le\s+)?fil\b[^.]*?\b(end|env)\p{L}*[^.]*$/iu,
    neck: new RegExp(String.raw`^place[rz]\s+(?:un\s+|des\s+)?${REP}\s+[àa]\s+(\d+)\s*${MA}\s+(?:du\s+d[ée]but\s+et\s+de\s+la\s+fin|de\s+chaque\s+(?:bout|bord|extr[ée]mit[ée]))\b[^,.]*,?\s*(?:avec|en\s+laissant|soit)\s+(\d+)\s*${MA}\s+entre\b[^.]*\.?$`, 'iu'),
    divide: new RegExp(String.raw`^rang\s+suivant[^:]*:\s*${TRI}\s+jusqu['’]au\s+(?:premier\s+)?${REP}(?:\s+d['’]encolure)?\s*,\s*(?:prendre|prenez|joindre|joignez|ajoute[rz])\s+une\s+(?:seconde|deuxi[èe]me|autre)\s+pelote\b[^,;]*?(?:,\s*|\bet\s+)${RAB}\s+les\s+(\d+)\s*${MA}\s+(?:marqu[ée]es|centrales|du\s+(?:milieu|centre))\s*,\s*(?:puis\s+)?${TRI}\s+jusqu['’][àa]\s+la\s+fin(?:\s+du\s+rang)?${RESTE}$`, 'iu'),
    meanwhile: /^en\s+m[êe]me\s+temps\s*,?\s+(?:quand|lorsque|d[èe]s\s+que)\b/i,
    short: /^rangs?\s+raccourcis?\s+(\d+)(?:\s*(?:et|-|–|[àa])\s*(\d+))?\s*(?:\((end|env)\w*\.?\))?\s*:\s*(.+)$/is,
    last: /^rang\s+suivant[^:]*:\s*(.*\bmailles?\s+doubles?(?!\p{L}).*)$/isu,
    double: /^(?:md\b|maille\s+double)/i,
    turn: /\btourne[rz]\b/i,
    toLast: new RegExp(String.raw`\bjusqu['’](?:aux\s+(\d+)\s+derni[èe]res\s*${MA}|[àa]\s+(\d+)\s*${MA}\s+de\s+la\s+fin)`, 'iu'),
    toDouble: new RegExp(String.raw`\bjusqu['’][àa]\s+(\d+)\s*${MA}\s+avant\s+la\s+(?:md\b|maille\s+double)`, 'iu'),
    toEnd: /\bjusqu['’][àa]\s+la\s+fin\b/i,
    middle: new RegExp(String.raw`\bpelote\b.*?\b${RAB}\s+les\s+(\d+)\s*${MA}`, 'iu'),
    other: /[,;.]\s*(?:sur\s+|de\s+)?l['’]autre\s+c[ôo]t[ée]\s*[,:]\s*/i,
    off: new RegExp(String.raw`^${RAB}\s+(\d+)\s*${MA}`, 'iu'),
    rest: new RegExp(String.raw`\b(?:mett(?:re|ez)|laisse[rz]|place[rz])\s+(?:ces|les)\s+(\d+)\s*${MA}\s+en\s+attente\b[^.]*\.?$`, 'iu'),
  },
};
