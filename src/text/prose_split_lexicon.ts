// Tournures du bas separe et des reprises (`prose_split.ts`), par langue.

import type { Lang } from './lexicon.ts';

export interface SplitWords {
  /** Nom de la piece separee, si elle n'en a pas. */
  whole: string;
  /** Titre d'une partie a faire deux fois : (1) la partie. */
  twice: RegExp;
  evenly: RegExp;
  /** Compte qui suit une phrase : (1). */
  countNext: RegExp;
  /** Repetition arretee avant une liste de valeurs : (1) le groupe. */
  toTheLast: RegExp;
  /** Le tour qui separe : (1) mailles mises en attente, (2) leur nom, (3) mailles qui restent, (4) leur nom. */
  apart: RegExp;
  /** Mailles d'un cote remises sur l'aiguille : (1) lequel. */
  back: RegExp;
  wrongSide: RegExp;
  /** « Work as for Front Hem » : (1) le nom. */
  same: RegExp;
  /** Rabattre quand une longueur est atteinte : (1) la longueur. */
  offOnce: RegExp;
  off: string;
  /** (1) debut de la ligne, puis un tour a l'endroit. */
  plainRound: RegExp;
  purlRow: string;
  /** « to 6 sts before MA » : (1) mailles laissees. */
  beforeMark: RegExp;
  toLast: string;
  /** Repetition qui finit par un marqueur : (1) avant « * », (2) le groupe, (3) fois de plus, (4) la suite. */
  slipped: RegExp;
  slipEnd: RegExp;
  mark: string;
  underarm: RegExp;
  /** Mailles relevees de part et d'autre du debut du tour : (1) avant, (2) apres. */
  gap: RegExp;
  /** « Work Rounds 1-24 of … one time » : (1) dernier rang, (2) nom du motif. */
  below: RegExp;
  first: RegExp;
  /** Montage provisoire defait : (1) mailles, (2) la suite. */
  unpick: RegExp;
  method: string;
  round: RegExp;
}

const S = String.raw`(?:sts?|stitch(?:es)?)`;
const M = String.raw`m(?:ailles?)?(?!\p{L})\.?`;
const FM = String.raw`(?:marqueur|rep[èe]re)`;

export const SPLIT: Record<Lang, SplitWords> = {
  en: {
    whole: 'Yoke and body',
    twice: /^(\p{Lu}[\p{L} ]{2,30}?)\s*\((?:make|work|knit)\s+(?:2|two)\)\s*:?$/iu,
    evenly: /\b(?:inc|dec)(?:reas)?(?:e|ing)?\s+\d+\s+(?:sts?|stitches)\b.*\b(?:evenly|around)\b/i,
    countNext: new RegExp(String.raw`^\s*\.\s*(\d+\s+${S})\s*(?:\.|$)`, 'i'),
    toTheLast: /\*([^*]*?)[\s,;]*\brep(?:eat)?\s+from\s+\*\s+to\s+(?:the\s+)?last\s*$/i,
    apart: new RegExp(String.raw`^k(?:nit)?\s+to\s+(?:the\s+)?(?:next\s+)?(?:m[a-c]?|marker(?:\s+[a-c])?)\s*,\s*(?:rm|remove\s+(?:the\s+)?m\w*)\s*,\s*(?:place|slip|put)\s+(?:the\s+)?(\d+)\s+${S}\s+just\s+(?:worked|knit(?:ted)?)\s+(?:on|onto|to)\b[^,]*?(?:\s+for\s+(?:the\s+)?([\p{L} ]+?))?\s*,?\s+and\s+k(?:nit)?\s+(?:the\s+)?(?:rem\w*\s+)?(\d+)\s+(?:([\p{L}]+)\s+)?${S}\.?$`, 'iu'),
    back: new RegExp(String.raw`^(?:return|transfer|slip|place|put)\s+(?:the\s+)?held\s+(back|front)\s+${S}\s+(?:on|onto|to|back)\b`, 'i'),
    wrongSide: /\b(?:ws|wrong\s+side)\s+facing\b/i,
    same: /^work\s+(?:the\s+)?(?:same\s+)?as\s+for\s+(?:the\s+)?([\p{L} ]+?)\.?$/iu,
    offOnce: /^(?:bo|bind\s+off)\s+(?:all\s+(?:sts?|stitches)\s+)?(?:in\s+pat\w*\s+)?(?:once|when)\s+(.*\bmeasures?\b.*?)\.?$/i,
    off: 'BO all sts in pattern.',
    plainRound: /^((?:next[^:]*:\s*)?)k(?:nit)?\s+(?:1|one)\s+(?:round|rnd)\b/i,
    purlRow: 'Next row (WS): P to end.',
    beforeMark: /\bto\s+(\d+)\s+sts?\s+before\s+(?:the\s+)?(?:m[a-c]?|marker(?:\s+[a-c])?)\b/gi,
    toLast: 'to last $1 sts',
    slipped: /^([^*]*)\*([^*]*?)[\s,;]*(?:\*[\s,;]*)?\brep(?:eat)?\s+from\s+\*\s+(?:to\s+\*\s+)?(once|twice|to\s+end(?:\s+of\s+(?:the\s+)?(?:round|rnd))?|\w+\s+(?:more\s+)?times?)(?:\s+more)?\b(.*)$/is,
    slipEnd: /[\s,;]*\b(?:sm|slm|slip\s+(?:the\s+)?m(?:arker)?)$/i,
    mark: 'sm',
    underarm: /\bfrom\s+(?:the\s+)?underarms?\b/i,
    gap: new RegExp(String.raw`^pick\s+up\s+and\s+k(?:nit)?\s+(\d+|one)\s+${S}\s+(?:in|at|from)\s+(?:the\s+)?(?:gap|underarm)\b.*?\b(?:place|pm)\b.*?\bpick\s+up\s+and\s+k(?:nit)?\s+(another|\d+|one)\b`, 'is'),
    below: /^work\s+(?:rows|rounds|rnds)\s+1\s*(?:-|–|to|through)\s*(\d+)\s+of\s+(?:the\s+)?(.+?)\s*,?\s+(?:once|(?:one|1)\s+time)\.?$/i,
    first: /^(?:row|round|rnd)\s+1\b[^:]*:/i,
    unpick: new RegExp(String.raw`^(?:\w+ly\s+)?(?:unpick|undo|unravel|unzip|remove)\s+(?:the\s+)?provisional\s+(?:co|cast[\s-]on)\b.*?\b(\d+)\s+${S}\b[^,]*?\bneedles?\b(.*)$`, 'is'),
    method: 'provisional',
    round: /\bk(?:nit)?\s+(?:1|one)\s+(?:round|rnd)\b.*$/is,
  },
  fr: {
    whole: 'Empiècement et corps',
    twice: /^(\p{Lu}[\p{L} ]{2,30}?)\s*\((?:en\s+faire|faire|tricoter)\s+(?:2|deux)\)\s*:?$/iu,
    evenly: /(?<!\p{L})(?:aug|dim)\p{L}*\.?\s+\d+\s*m.*(?:réparti|régulièrement)/iu,
    countNext: new RegExp(String.raw`^\s*\.\s*(\d+\s*${M})\s*(?:\.|$)`, 'iu'),
    toTheLast: /\*([^*]*?)[\s,;]*\br[ée]p[ée]t(?:er|ez)\s+(?:de|depuis)\s+\*\s+jusqu['’]aux\s*$/i,
    apart: new RegExp(String.raw`^(?:tricote[rz]\s+(?:à\s+l['’]end\p{L}*\.?\s+)?)jusqu['’]au\s+(?:prochain\s+)?${FM}\s*,\s*(?:retire[rz]|enleve[rz]|enlève\p{L}*)\s+(?:le\s+)?${FM}\s*,\s*(?:mett(?:re|ez)|gliss(?:er|ez)|place[rz])\s+les\s+(\d+)\s*${M}\s+(?:tricotées|qui\s+viennent)\b[^,]*?(?:\s+pour\s+(?:le\s+|la\s+)?([\p{L} ]+?))?\s*,?\s+et\s+tricote[rz]\s+les\s+(\d+)\s*${M}\s+(?:restantes\s+)?(?:du\s+([\p{L}]+))?\s*\.?$`, 'iu'),
    back: new RegExp(String.raw`^(?:repren(?:dre|ez)|remett(?:re|ez))\s+(?:sur\s+[^,]*?aiguilles?\s+)?les\s+${M}\s+(?:en\s+attente\s+)?du\s+(dos|devant)\b`, 'iu'),
    wrongSide: /\bsur\s+l['’]envers\b/i,
    same: /^tricote[rz]\s+comme\s+(?:pour\s+)?(?:le\s+|la\s+|l['’])?([\p{L} ]+?)\.?$/iu,
    offOnce: /^rabatt(?:re|ez)\s+(?:toutes\s+les\s+m(?:ailles)?\.?\s+)?(?:(?:comme\s+elles\s+se\s+présentent|dans\s+le\s+motif)\s+)?(?:quand|lorsque)\s+(.*\bmesure\b.*?)\.?$/i,
    off: 'Rabattre toutes les m.',
    plainRound: /^((?:tour\s+suivant[^:]*:\s*)?)(?:tricote[rz]\s+)?1\s+tour\s+(?:à\s+l['’])?end/i,
    purlRow: 'Rang suivant (envers) : à l\'env. jusqu\'à la fin.',
    beforeMark: new RegExp(String.raw`\bjusqu['’]à\s+(\d+)\s*${M}\s+(?:avant\s+(?:le\s+)?|du\s+)${FM}`, 'giu'),
    toLast: 'jusqu\'aux $1 dernières m.',
    slipped: /^([^*]*)\*([^*]*?)[\s,;]*\br[ée]p[ée]t(?:er|ez)\s+(?:de|depuis)\s+\*\s+(?:encore\s+)?(\w+\s+fois)(?:\s+(?:de\s+plus|encore))?(?!\p{L})(.*)$/isu,
    slipEnd: new RegExp(String.raw`[\s,;]*(?:\bgm|\bgliss(?:er|ez)\s+(?:le\s+|1\s+)?${FM})$`, 'iu'),
    mark: 'gm',
    underarm: /\bdepuis\s+(?:le\s+)?(?:dessous\s+de\s+bras|dessous\s+du\s+bras)/i,
    gap: new RegExp(String.raw`^relev(?:er|ez)\s+(\d+|une)\s*${M}\s+(?:dans\s+le\s+creux|sous\s+le\s+bras)\b.*?\b(?:place[rz]|pose[rz])\b.*?\brelev(?:er|ez)\s+(?:encore\s+)?(\d+|une)\b`, 'isu'),
    below: /^tricote[rz]\s+les\s+(?:rangs|tours)\s+1\s*(?:-|–|à)\s*(\d+)\s+(?:du\s+|de\s+la\s+|de\s+l['’])(.+?)\s*,?\s+(?:une|1)\s+fois\.?$/i,
    first: /^(?:rang|rg|tour)\s+1\b[^:]*:/i,
    unpick: new RegExp(String.raw`^(?:défai(?:re|tes)|retire[rz])\s+(?:\p{L}+ment\s+)?le\s+montage\s+provisoire\b.*?\b(\d+)\s*${M}[^,]*?\baiguilles?\b(.*)$`, 'isu'),
    method: 'montage provisoire',
    round: /(?:\btricote[rz]\s+)?1\s+tour\s+(?:à\s+l['’])?end.*$/isu,
  },
};
