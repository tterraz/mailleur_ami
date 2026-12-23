// Tournures des tours partages par des marqueurs poses a des comptes donnes (`prose_zones.ts`), par langue.

import type { Lang } from './lexicon.ts';

export interface Zones {
  /** Marqueurs poses : (1) mailles avant le premier, (2) les suivants, (3) mailles apres le dernier. */
  place: RegExp;
  /** Mailles entre deux marqueurs, dans la suite (2). */
  another: RegExp;
  /** Tour annonce : (1) ses instructions. */
  round: RegExp;
  /** « *A*, B ; repeter de * a * encore une fois, C » : (1) avant, (2) A, (3) B, (4) fois, (5) C. */
  between: RegExp;
  /** « *A ; repeter encore une fois » : (1) avant, (2) A, (3) fois, (4) apres. */
  again: RegExp;
  split: RegExp;
  slip: RegExp;
  /** Mailles unies jusqu'au marqueur, ou au bout ; (1) diminuer ou augmenter, (2) combien. */
  plain: RegExp;
  /** Le tour ne se lit ici que s'il va d'un marqueur a l'autre. */
  marker: RegExp;
  dec: RegExp;
  /** Panneau dans une zone : (1) mailles, (2) rang, (3) nom ; ou (4) rang, (5) nom. */
  cite: RegExp;
  /** Marqueur de cote : (1) mailles avant lui. */
  side: RegExp;
  /** Debut du tour decale : (1) mailles. */
  shift: RegExp;
  /** Suite dans les motifs jusqu'a une longueur. */
  go: RegExp;
  /** (1) pair ou impair : dernier rang du motif. */
  parity: RegExp;
  even: RegExp;
  /** Dernier tour arrete avant sa fin : (1) mailles. */
  short: RegExp;
  /** Diagramme a la taille des mailles : (1) mailles avant, (2) rang, (3) apres. */
  centred: RegExp;
  /** Mailles gagnees a chaque bout : (1) tous les n rangs, (2) fois, puis (3, 4). */
  grow: RegExp;
  /** Les memes, avec une liste par taille : (1) intervalles, (2) fois, (3) mot. */
  spacing: RegExp;
}

const S = String.raw`(?:sts?|stitch(?:es)?)`;
const RND = String.raw`(?:rounds?|rnds?)`;
const MARK = String.raw`(?:m|markers?)\b`;
const END = String.raw`(?:the\s+)?end(?:\s+of\s+(?:the\s+)?${RND})?`;
const MA = String.raw`m(?:ailles?)?(?!\p{L})\.?`;
const FIN = String.raw`(?:la\s+)?fin(?:\s+du\s+tour)?`;
const REP = String.raw`(?:marqueurs?|rep[èe]res?)(?!\p{L})`;
const LIST = String.raw`\d+(?:\s*\(\s*\d+(?:\s*,\s*\d+)*\s*\))?`;

export const ZONES: Record<Lang, Zones> = {
  en: {
    place: new RegExp(String.raw`^(?:place|pm|put)\s+(?:markers?\s+)?(\d+)\s+${S}\s+(?:from|after)\s+(?:the\s+)?beg\w*(?:\s+of\s+(?:the\s+)?${RND})?((?:\s*,?\s*(?:(?:and|then)\s+)*after\s+another\s+\d+\s+${S})+)(?:\s*,?\s*(?:with|leaving)\s+(\d+)\s+${S}\b[^.]*)?\.?$`, 'i'),
    another: /\banother\s+(\d+)/gi,
    round: new RegExp(String.raw`^(?:set[\s-]?up|next|dec\w*|inc\w*)\s+${RND}[^:.]*:\s*(.+)$`, 'is'),
    between: /^([^*]*)\*([^*]*)\*([^*]*?)[\s,;.]*\brep(?:eat)?\s+from\s+\*\s+to\s+\*\s+(once|twice|\w+\s+times)(?:\s+more)?\s*[,;.]?\s*(.*)$/is,
    again: /^([^*]*)\*([^*]*?)[\s,;.]*\brep(?:eat)?\s+from\s+\*\s+(once|twice|\w+\s+times)(?:\s+more)?\s*[,;.]?\s*(.*)$/is,
    split: /\s*[,;]\s*(?:(?:and|then)\s+)*|\s+then\s+/i,
    slip: new RegExp(String.raw`^(?:sm|slm|sl(?:ip)?\s+(?:the\s+)?${MARK})$`, 'i'),
    plain: new RegExp(String.raw`^(?:then\s+)?k(?:nit)?\s+to\s+(?:(?:the\s+)?(?:next\s+)?${MARK}|${END})(?:\s*,?\s*(?:and\s+)?(dec|inc)(?:reas(?:e|ing))?\s+(\d+)\s+${S}(?:\s+evenly)?(?:\s+spaced)?)?$`, 'i'),
    marker: new RegExp(String.raw`\bk(?:nit)?\s+to\s+(?:the\s+)?(?:next\s+)?${MARK}`, 'i'),
    dec: /^dec/i,
    cite: new RegExp(String.raw`^work\s+(?:(?:the\s+)?next\s+(\d+)\s+${S}\s+(?:using|in|following|from)\s+${RND}\s+(\d+)\s+of\s+(?:the\s+)?(.+?)|${RND}\s+(\d+)\s+of\s+(?:the\s+)?(.+?)\s+to\s+(?:the\s+)?(?:next\s+)?${MARK})$`, 'i'),
    side: new RegExp(String.raw`\bplace\s+(?:a\s+)?(?:side\s+)?marker\s+after\s+(\d+)\s+${S}\b`, 'i'),
    shift: new RegExp(String.raw`^(?:remove|rm)\s+(?:the\s+)?beg\w*(?:[\s-]+of[\s-]+(?:the[\s-]+)?${RND})?\s+${MARK}\s*,\s*k(?:nit)?\s*(\d+)(?:\s+${S})?\s*,\s*(?:(?:and|then)\s+)*(?:replace|place)\b[^.]*\.?$`, 'i'),
    go: /^(?:cont(?:inue)?|work)\b(?!.*\b(?:inc|dec)\w*\b).*\b(?:pat\w*|even)\b.*\buntil\b/i,
    parity: /\b(even|odd)(?:[\s-]+numbered)?\s+(?:rounds?|rnds?|rows?)\b/i,
    even: /^even$/i,
    short: new RegExp(String.raw`^end\s+(?:the\s+)?last\s+${RND}\s+(\d+)\s+${S}\s+before\s+${END}\.?$`, 'i'),
    centred: new RegExp(String.raw`^(?:next|first|\d+\w*)\s+${RND}[^:]*:\s*(?:k\s*(\d+)\s*,\s*)?(?:beg\w*|start\w*)\s+(?:the\s+)?(?:chart|panel|cables?|motif)\s+(?:for|as\s+shown\s+for)\s+your\s+size\s*,?\s*(?:(?:and|then)\s+)*work\s+${RND}\s+(\d+)\s*(?:,\s*(?:end\s+)?k\s*(\d+))?\s*\.?$`, 'i'),
    grow: new RegExp(String.raw`\binc\w*\s+(?:1|one)\s+${S}\s+(?:at\s+|on\s+)?(?:each|both)\s+(?:ends?|sides?)\s+(?:of\s+)?every\s+(\d+)(?:st|nd|rd|th)?\s+${RND}\s+(\d+)\s+times?(?:\s*,?\s*then\s+every\s+(\d+)(?:st|nd|rd|th)?\s+${RND}\s+(\d+)\s+times?)?`, 'i'),
    spacing: new RegExp(String.raw`(?<=\bevery\s+)(${LIST})(?=\s+${RND}\s+(${LIST})\s+times?\b)`, 'gi'),
  },
  fr: {
    place: new RegExp(String.raw`^place[rz]\s+(?:un\s+|des\s+)?${REP}\s+(?:apr[èe]s|[àa])\s+(\d+)\s*${MA}(?:\s+du\s+d[ée]but(?:\s+du\s+tour)?)?((?:\s*,?\s*(?:(?:et|puis)\s+)*apr[èe]s\s+(?:encore\s+)?\d+\s*${MA})+)(?:\s*,?\s*(?:il\s+reste|avec)\s+(\d+)\s*${MA}[^.]*)?\.?$`, 'iu'),
    another: /\bapr[èe]s\s+(?:encore\s+)?(\d+)/gi,
    round: /^tour\s+(?:de\s+(?:mise\s+en\s+place|diminutions?|augmentations?)|suivant)[^:.]*:\s*(.+)$/is,
    between: /^([^*]*)\*([^*]*)\*([^*]*?)[\s,;.]*\br[ée]p[ée]t(?:er|ez)\s+de\s+\*\s+[àa]\s+\*\s+(?:encore\s+)?(une\s+fois|\w+\s+fois)(?:\s+(?:encore|de\s+plus))?\s*[,;.]?\s*(.*)$/is,
    again: /^([^*]*)\*([^*]*?)[\s,;.]*\br[ée]p[ée]t(?:er|ez)\s+(?:de|depuis)\s+\*\s+(?:encore\s+)?(une\s+fois|\w+\s+fois)(?:\s+(?:encore|de\s+plus))?\s*[,;.]?\s*(.*)$/is,
    split: /\s*[,;]\s*(?:(?:et|puis)\s+)*|\s+puis\s+/i,
    slip: new RegExp(String.raw`^(?:gm|gliss(?:er|ez)\s+(?:le\s+)?${REP})$`, 'iu'),
    plain: new RegExp(String.raw`^(?:puis\s+)?(?:tricote[rz](?:\s+[àa]\s+l['’]endroit)?|end\p{L}*\.?)\s+jusqu['’](?:au\s+(?:prochain\s+)?${REP}(?:\s+suivant)?|[àa]\s+${FIN})(?:\s*,?\s*(?:et\s+|en\s+)?(dim|aug)\p{L}*\s+(?:de\s+)?(\d+)\s*${MA}(?:\s+(?:r[ée]parties?|r[ée]guli[èe]rement)(?:\s+r[ée]guli[èe]rement)?)?)?$`, 'iu'),
    marker: new RegExp(String.raw`(?:tricote[rz](?:\s+[àa]\s+l['’]endroit)?|end\p{L}*\.?)\s+jusqu['’]au\s+(?:prochain\s+)?${REP}`, 'iu'),
    dec: /^dim/i,
    cite: new RegExp(String.raw`^tricote[rz]\s+(?:les\s+(\d+)\s*${MA}\s+suivantes\s+(?:selon|en\s+suivant)\s+le\s+(?:tour|rang)\s+(\d+)\s+(?:du|de\s+la|des)\s+(.+?)|le\s+(?:tour|rang)\s+(\d+)\s+(?:du|de\s+la|des)\s+(.+?)\s+jusqu['’]au\s+(?:prochain\s+)?${REP}(?:\s+suivant)?)$`, 'iu'),
    side: new RegExp(String.raw`\bplace[rz]\s+un\s+${REP}\s+(?:de\s+c[ôo]t[ée]\s+)?apr[èe]s\s+(\d+)\s*${MA}`, 'iu'),
    shift: new RegExp(String.raw`^(?:retire[rz]|enleve[rz]|[ôo]te[rz])\s+le\s+${REP}\s+(?:de|du)\s+d[ée]but\s+(?:de|du)\s+tour\s*,\s*(?:tricote[rz]\s+)?(\d+)\s*${MA}\s*(?:end\p{L}*\.?)?\s*,?\s*(?:(?:et|puis)\s+)*(?:remett(?:re|ez)|replace[rz])\b[^.]*\.?$`, 'iu'),
    go: /^continue[rz]\b(?!.*(?:aug|dim)).*\b(?:motifs?|droit|points?)\b.*\bjusqu/i,
    parity: /\b(?:tour|rang)\s+(pair|impair)\b/i,
    even: /^pair$/i,
    short: new RegExp(String.raw`^(?:termine[rz]|arr[êe]te[rz])\s+(?:le\s+)?dernier\s+tour\s+[àa]?\s*(\d+)\s*${MA}\s+avant\s+${FIN}\.?$`, 'iu'),
    centred: new RegExp(String.raw`^(?:1er\s+tour|tour\s+(?:suivant|\d+))[^:]*:\s*(?:(\d+)\s*${MA}\s*end\p{L}*\.?\s*,\s*)?commence[rz]\s+(?:le\s+)?(?:diagramme|panneau|motif)\s+(?:pour|selon|de)\s+votre\s+taille\s*,?\s*(?:(?:et|puis)\s+)*(?:en\s+)?tricot\p{L}+\s+(?:le\s+)?tour\s+(\d+)\s*(?:,\s*(\d+)\s*${MA}\s*end\p{L}*\.?)?\s*\.?$`, 'iu'),
    grow: new RegExp(String.raw`\baug\p{L}*\s+(?:de\s+)?(?:1|une)\s*${MA}\s+(?:de|[àa])\s+chaque\s+(?:c[ôo]t[ée]|bout|extr[ée]mit[ée])\s+tous\s+les\s+(\d+)\s+tours\s+(\d+)\s+fois(?:\s*,?\s*(?:et\s+)?puis\s+tous\s+les\s+(\d+)\s+tours\s+(\d+)\s+fois)?`, 'iu'),
    spacing: new RegExp(String.raw`(?<=\btous\s+les\s+)(${LIST})(?=\s+tours\s+(${LIST})\s+fois\b)`, 'gi'),
  },
};
