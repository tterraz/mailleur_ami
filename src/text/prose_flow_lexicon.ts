// Tournures des tours suivis d'un marqueur a l'autre (`prose_flow.ts`) et de l'encolure en V (`prose_vneck.ts`), par langue.

import type { Lang } from './lexicon.ts';
import type { Move } from './flow.ts';

export interface FlowWords {
  /** Piece a plat fermee en rond : (1) mailles montees. */
  join: RegExp;
  /** Le marqueur atteint devient celui du debut du tour. */
  becomes: RegExp;
  /** Gestes, essayes dans l'ordre au debut de ce qui reste a lire. */
  gestures: [RegExp, (m: RegExpExecArray) => Move[]][];
  /** (1) fois, (3) les gestes. */
  group: RegExp;
  /** (1) fois, (2) premier tour, (3) dernier. */
  ahead: RegExp;
  /** (1) numero, (2) les gestes. */
  round: RegExp;
  /** Mailles annoncees : (1) partie, (2) nombre. */
  between: RegExp;
  sleeve: RegExp;
  front: RegExp;
  /** (1) tours unis. */
  rounds: RegExp;
  /** Corps cintre : (1) tours, (2) moins ou plus, (3) tous les n tours, de chaque cote des marqueurs. */
  waist: RegExp;
  more: RegExp;
  /** Mailles de la manche reprises : (1) mailles relevees avant le debut du tour, (2) apres. */
  sleeveBack: RegExp;
  /** (1) tous les n tours, (2) dernier tour. */
  taper: RegExp;
  /** Mailles annoncees seules sur leur ligne : (1). */
  alone: RegExp;
  /** Titre qui parle des deux manches. */
  sleeves: RegExp;
  body: string;
  /** Une maille, telle qu'on l'ecrit dans un tour. */
  one: string;
  /** Bordure d'encolure : (1) mailles relevees, (2) pour n rangs. */
  neck: RegExp;
  rib: RegExp;
  twisted: RegExp;
  /** Une maille endroit au centre du V. */
  centre: RegExp;
  /** Diminutions autour d'elle, un tour sur (1), pendant (2) tours. */
  every: RegExp;
}

const main = (x: string | undefined): boolean => x === 'M';
const knit = (less: string | undefined, to: string | undefined): Move[] => [{ do: 'knit', to: main(to) ? 'main' : 'marker', less: Number(less ?? 0) }];
const toEnd = (): Move[] => [{ do: 'knit', to: 'main', less: 0, around: true }];
const remove = (x: string | undefined): Move[] => [main(x) ? { do: 'remove', main: true } : { do: 'remove' }];
const place = (x: string | undefined): Move[] => [x === 'M' ? { do: 'place', main: true } : { do: 'place' }];

const S = String.raw`(?:sts?|stitch(?:es)?)`;
const MARK = String.raw`(m|M|marker)\b`;
const MA = String.raw`m(?:ailles?)?(?!\p{L})\.?`;
const REP = String.raw`(m|M|marqueur|rep[èe]re)(?!\p{L})`;

export const FLOW: Record<Lang, FlowWords> = {
  en: {
    join: new RegExp(String.raw`^cast\s+on\s+(\d+)\s+${S}\s+and\s+join\s+in\s+the\s+round\.?$`, 'i'),
    becomes: /\bwhich\s+(?:now\s+)?becomes\s+(?:the\s+)?(?:M\b|(?:start|beginning))/,
    gestures: [
      [/^[Kk](?:nit)?\s+(?:until|to)\s+(?:the\s+)?end(?:\s+of\s+(?:the\s+)?(?:row|rnd|round))?\b/, toEnd],
      [new RegExp(String.raw`^(?:[Kk](?:nit)?|[Ww]ork|[Cc]ontinue)\s+(?:until|to)\s*(?:(\d+)\s*${S}\s+(?:from|before)\s+)?(?:the\s+)?(?:next\s+)?${MARK}(?:\s*\([^)]*\bbecomes\b[^)]*\))?`), (m) => knit(m[1], m[2])],
      [new RegExp(String.raw`^\(?(?:[Rr]emove|rm)\s+(?:the\s+)?${MARK}\)?`), (m) => remove(m[1])],
      [new RegExp(String.raw`^(?:[Pp]lace|[Pp]ut|[Ss]lip)\s+(?:the\s+)?(?:arms?|sleeves?)\s+${S}\s+on(?:to)?\s+(?:an?\s+)?(?:holders?|waste\s+yarn)\s*(?:until\s+(?:the\s+)?next\s+${MARK}|\([^)]*\b(?:until|to)\s+(?:the\s+)?next\s+${MARK}[^)]*\))`), () => [{ do: 'hold' }]],
      [new RegExp(String.raw`^(?:CO|co|[Cc]ast\s+on)\s+(\d+)\s*${S}`), (m) => [{ do: 'cast', n: Number(m[1]) }]],
      [/^[Pp](m|M)\b/, (m) => place(m[1])],
      [/^[Ss](?:m|M)\b/, () => [{ do: 'slip' }]],
    ],
    group: /^(?:do|work)\s+(\d+)\s+times\s*:\s*(\*{1,2})\s*(.+?)\s*\2/i,
    ahead: /^(?:work|do)\s+(\d+)\s+(?:repeats?|repetitions?|reps?)\s+of\s+(?:rnds?|rounds?)\s+(\d+)(?:\s*(?:and|to|-|–)\s*(\d+))?\s*:?\s*$/i,
    round: /^(?:rnd|round)\s+(\d+)\s*:\s*(.+)$/is,
    between: new RegExp(String.raw`^${S}\s+(back|front|sleeves?)\s+between\s+(?:the\s+)?markers\s*:\s*(\d+)\b`, 'i'),
    sleeve: /^sleeve/i,
    front: /^front/i,
    rounds: /^(?:continue|cont|work|knit)\s+in\s+the\s+round\s+for\s+(\d+)\s+(?:rounds?|rnds?)\s*[:.]?$/i,
    waist: /^(?:continue|cont|work|knit)\s+in\s+the\s+round\s+for\s+(\d+)\s+(?:rounds?|rnds?)\b[,\s]*(?:while\s+)?((?:in|de)creas|reduc)\w*\b.*?\b(?:each|either)\s+side\s+of\s+(?:the|each|both)\s+(?:side\s+)?markers?\b.*?\bevery\s+(\d+)(?:th|nd|rd)?\s+(?:rounds?|rnds?)\.?$/i,
    more: /^inc/i,
    sleeveBack: new RegExp(String.raw`^(?:take|return|put\s+back)\s+(?:the\s+)?${S}\s+(?:waiting|on\s+hold)\s+(?:for|of)\s+(?:the|one)\s+sleeve\s*,\s*pick\s+up\s+(\d+)\s+${S}\s*,?\s*pm\s*,\s*pick\s+up\s+(\d+)\s+${S}\b(?:\s+and\s+join\s+in\s+the\s+round)?\.?$`, 'i'),
    taper: /^work\s+in\s+the\s+round\b.*?\bdecreas\w*\s+every\s+(\d+)\s+(?:rounds?|rnds?)\s+with\s+(?:one|1)\s+st(?:itch)?\s+on\s+(?:either|each)\s+side\s+of\b.*?\bmarker\b.*?\buntil\s+round\s*:?\s*(\d+)\.?$/i,
    alone: new RegExp(String.raw`^(?:-+>|→)?\s*(\d+)\s+${S}\.?$`, 'i'),
    sleeves: /^(?:the\s+)?sleeves$/i,
    body: 'Body',
    one: 'k1',
    neck: new RegExp(String.raw`^pick\s+up\s+${S}\s+along\s+the\s+neck(?:line)?\b.*?\b(\d+)\s+${S}\s+(?:for|per|in)\s+(?:every\s+)?(\d+)\s+rows\b`, 'i'),
    rib: /\b1\s*[x/]\s*1\b.*\brib/i,
    twisted: /\btwisted\b/i,
    centre: /\bknit\s+st(?:itch)?\s+(?:at|in)\s+the\s+cent(?:er|re)\s+of\s+the\s+V/i,
    every: /\b(?:reducing|decreasing)\s+on\s+(?:either|each)\s+side\s+of\s+(?:this|the)\s+cent\w+\s+st(?:itch)?\s+every\s+(other|2nd|second)\s+(?:round|rnd)\s+for\s+(\d+)\s+(?:rounds?|rnds?)/i,
  },
  fr: {
    join: new RegExp(String.raw`^mont(?:er|ez)\s+(\d+)\s*${MA}\s+et\s+(?:joindre|joignez|fermer|fermez)\s+en\s+rond\.?$`, 'iu'),
    becomes: /\bqui\s+devient\s+(?:M\b|(?:le\s+)?(?:marqueur\s+(?:de|du)\s+)?d[ée]but)/,
    gestures: [
      [/^(?:[Mm]\.?|[Tt]ric\p{L}*\.?)(?:\s*end\p{L}*\.?)?\s+jusqu['’]à\s+la\s+fin(?:\s+du\s+(?:rang|tour))?(?!\p{L})/u, toEnd],
      [new RegExp(String.raw`^(?:[Mm]\.?|[Tt]ric\p{L}*\.?|[Pp]oursui\p{L}+|[Cc]ontinue\p{L}*)(?:\s*end\p{L}*\.?)?\s+jusqu(?:['’](?:à|au)|e)\s+(?:(\d+)\s*${MA}\s+(?:de|du|avant)\s+)?(?:le\s+)?(?:prochain\s+)?${REP}(?:\s*\([^)]*\bdevient\b[^)]*\))?`, 'u'), (m) => knit(m[1], m[2])],
      [new RegExp(String.raw`^(?:[Rr]etire[rz]|[Ee]nleve[rz])\s+(?:le\s+)?${REP}`, 'u'), (m) => remove(m[1])],
      [/^le\s+(?:retire|enleve)[rz]/, () => remove(undefined)],
      [new RegExp(String.raw`^(?:[Pp]lace[rz]|[Mm]ett(?:re|ez)|[Gg]liss(?:er|ez))\s+(?:en\s+attente\s+)?les\s+${MA}\s+(?:(?:de|des|les|la)\s+)*manches?\s*(?:en\s+attente\s*)?(?:jusqu['’]au\s+(?:prochain\s+)?${REP}(?:\s+suivant)?|\([^)]*\bjusqu['’]au\s+(?:prochain\s+)?${REP}[^)]*\))`, 'u'), () => [{ do: 'hold' }]],
      [new RegExp(String.raw`^[Mm]ont(?:er|ez)\s+(\d+)\s*${MA}`, 'u'), (m) => [{ do: 'cast', n: Number(m[1]) }]],
      [/^[Pp](m|M)\b/, (m) => place(m[1])],
      [/^[Gg](?:m|M)\b/, () => [{ do: 'slip' }]],
    ],
    group: /^(?:effectu(?:er|ez)|fai(?:re|tes)|tricote[rz])\s+(\d+)\s+fois\s*:\s*(\*{1,2})\s*(.+?)\s*\2/i,
    ahead: /^(?:effectu|tricot|travaill|fai|r[ée]alis)\w*\s+(\d+)\s+r[ée]p[ée]titions?\s+d(?:es|u)\s+tours?\s+(\d+)(?:\s*(?:et|à|-|–)\s*(\d+))?\s*:?\s*$/i,
    round: /^tour\s+(\d+)\s*:\s*(.+)$/is,
    between: new RegExp(String.raw`^${MA}\s+(dos|devant|manches?)\s+entre\s+(?:les\s+)?marqueurs\s*:\s*(\d+)\b`, 'iu'),
    sleeve: /^manche/i,
    front: /^devant/i,
    rounds: /^(?:poursui(?:vre|vez)|continue[rz]|tricote[rz])\s+en\s+rond\s+pendant\s+(\d+)\s+tours?\s*[:.]?$/i,
    waist: /^(?:poursui(?:vre|vez)|continue[rz]|tricote[rz])\s+en\s+rond\s+pendant\s+(\d+)\s+tours?[,\s]*\ben\s+(r[ée]dui|dimin|augm)\p{L}*(?!\p{L}).*?\bde\s+(?:part\s+et\s+d['’]autre|chaque\s+c[ôo]t[ée])\s+(?:des|de\s+chaque)\s+(?:marqueurs?|rep[èe]res?)(?!\p{L}).*?\btous\s+les\s+(\d+)\s+tours\.?$/iu,
    more: /^aug/i,
    sleeveBack: new RegExp(String.raw`^repren(?:dre|ez)\s+les\s+${MA}\s+en\s+attente\s+(?:de\s+la|d['’]une)\s+manche\s*,\s*relev(?:er|ez)\s+(\d+)\s*${MA}\s*,?\s*pm\s*,\s*relev(?:er|ez)\s+(\d+)\s*${MA}(?:\s+et\s+joi\p{L}+\s+en\s+rond)?\.?$`, 'iu'),
    taper: new RegExp(String.raw`^tricote[rz]\s+en\s+rond\b.*?\bdiminuant\s+tous\s+les\s+(\d+)\s+tours\s+à\s+(?:une|1)\s+${MA}\s+de\s+part\s+et\s+d['’]autre\s+du\s+marqueur\b.*?\bjusqu['’]au\s+tour\s*:?\s*(\d+)\.?$`, 'iu'),
    alone: new RegExp(String.raw`^(?:-+>|→)?\s*(\d+)\s*${MA}$`, 'iu'),
    sleeves: /^(?:les\s+)?manches$/i,
    body: 'Corps',
    one: '1 m. end.',
    neck: new RegExp(String.raw`^relev(?:er|ez)\s+(?:des|les)\s+${MA}\s+(?:le\s+long|autour)\s+de\s+l['’]encolure\b.*?\b(\d+)\s*${MA}\s+pour\s+(\d+)\s+rangs`, 'iu'),
    rib: /\bc[ôo]tes\b.*\b1\s*[x/]\s*1\b/i,
    twisted: /\btorses?\b/i,
    centre: new RegExp(String.raw`\b(?:une|1)\s+${MA}\s*end\p{L}*\.?\s+au\s+(?:centre|milieu)\s+du\s+V`, 'iu'),
    every: /\b(?:r[ée]duisant|diminuant)\s+de\s+part\s+et\s+d['’]autre\s+de\s+(?:cette\s+|la\s+)?m\S*\s+centrale\s+(?:un|1)\s+tour\s+sur\s+(2|deux)\s+pendant\s+(\d+)\s+tours/i,
  },
};
