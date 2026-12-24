// Tournures des encolures et epaules a deux pelotes (`prose_halves.ts`), par langue. Groupes : voir `prose_halves.ts`.

const BO_EN = String.raw`(?:bo|bind(?:ing)?\s+off|cast(?:ing)?\s+off)`;
const STS = String.raw`(?:sts?|stitches)`;
const M = String.raw`m(?:ailles?)?\b\.?`;
const BO_FR = String.raw`(?:rab(?:attre|attez|\.)?)`;

export const HALVES = {
  en: {
    /** Seconde pelote, a retirer du rang avant de lire ses points. */
    join: /[,;]?\s*(?:and\s+)?(?:join|attach)(?:ing)?\s+(?:a\s+|the\s+)?(?:second|2nd|new|another)\s+ball(?:\s+of\s+yarn)?\s*(?:and\b)?\s*[,;]?\s*/i,
    split: /\s*[,;]\s*(?:then\s+|and\s+)?|\s+(?:and|then)\s+(?=(?:work|k|knit|p|purl|cont\w*)\b)/i,
    edge: new RegExp(String.raw`^${BO_EN}\s+(\d+)\s+${STS}$`, 'i'),
    /** Premier cote : (1) mailles, ou jusqu'au centre, (2) mailles du centre. */
    first: new RegExp(String.raw`^(?:(?:work|knit|purl|k|p)\s*(?:in\s+pat\w*\s+)?(?:across\s+)?(?:(?:the\s+)?(?:first|next)\s+)?(\d+)(?:\s+${STS})?(?:\s+in\s+pat\w*)?|(?:work|knit|purl|k|p)\s+(?:in\s+pat\w*\s+)?(?:across\s+)?to\s+(?:the\s+)?(?:marked\s+)?(?:cent(?:er|re)|middle)(?:\s+marked)?(?:\s+(\d+)\s+${STS})?)$`, 'i'),
    /** Mailles du centre : (1) rabattues ou (2) en attente. */
    center: new RegExp(String.raw`^(?:${BO_EN}\s+(?:the\s+)?(?:(?:cent(?:er|re)|middle|next|following)\s+)?(\d+)\s+${STS}(?:\s+(?:at|in)\s+(?:the\s+)?cent(?:er|re))?|(?:sl|slip|place|put)\s+(?:the\s+)?(?:cent(?:er|re)|middle|next|following)\s+(\d+)\s+${STS}\s+(?:on|onto|to)\s+(?:a\s+)?(?:st\w*\s+)?(?:holder|waste\s+yarn|scrap\s+yarn))$`, 'i'),
    named: /\b(?:cent(?:er|re)|middle)\b/i,
    /** Mailles du centre marquees plus haut : (1). */
    markedBefore: new RegExp(String.raw`\bmark(?:ing)?\s+(?:the\s+)?(?:(?:cent(?:er|re)|middle)\s+(\d+)\s+${STS}|(\d+)\s+(?:cent(?:er|re)|middle)\s+${STS})`, 'i'),
    /** Une diminution a chaque bout du rang de separation : (1) mailles avant ; (1) mailles qui restent, (2) apres. */
    decStart: /^k\s*(\d+)\s*,\s*(?:ssk|skp)\s*,\s*(?=(?:k|knit|work)\s+to\b)/i,
    decEnd: /(?<=\b(?:k|knit|work)\s+to)\s+(?:the\s+)?last\s+(\d+)\s+(?:sts|stitches)\s*,\s*k2tog\s*,\s*k\s*(\d+)\b/i,
    decRest: ' end',
    rest: /^(?:(?:work|knit|purl|k|p|cont\w*)\s*(?:in\s+pat\w*\s+)?(?:to\s+(?:the\s+)?end(?:\s+of\s+(?:the\s+)?row)?|across|rem\w*\s+(?:sts|stitches)|\d+(?:\s+(?:sts|stitches))?)|(?:work|working|cont\w*)\s+(?:both|each)\s+sides?\s+(?:separately|at\s+(?:the\s+)?(?:same\s+time|once)))$/i,
    both: /^(?:(?:working|work|cont\w*(?:\s+to\s+work)?)\s+(?:on\s+)?(?:both|each)\s+sides?(?:\s+(?:separately|at\s+(?:the\s+)?(?:same\s+time|once)))?(?:\s*,?\s*(?:with|using)\s+separate\s+balls?(?:\s+of\s+yarn)?)?)\s*[,:;.]?\s*/i,
    /** Entre deux instructions ; (1) : en meme temps. */
    then: /\s*[,;.]?\s*(?:\band\s+)?(\bat\s+(?:the\s+)?same\s+time\b)\s*,?\s*|\s*[;,]?\s*(?:\band\s+)?\bthen\b\s*|\s*;\s*/i,
    neck: /\bneck\b/i,
    outer: /\b(?:shoulders?|armholes?)\b/i,
    bo: new RegExp(String.raw`\b${BO_EN}\b`, 'i'),
    dec: /\bdec(?:rease)?\b/i,
    /** Bords comptes des deux cotes : (1). */
    edges: /\b(?:next|last|foll\w*)\s+(\d+)\s+(?:neck|shoulder|armhole)\s+edges\b|\bnext\s+(?:neck|shoulder|armhole)\s+edge\b/i,
    every: /\bevery\s+(?:(?:other|2nd|alt\w*|rs|right[- ]side)\s+row|(\d+)(?:st|nd|rd|th)\s+row)\b/i,
    onRight: /\b(?:rs|right[- ]side)\b/i,
    everyRow: /\bevery\s+row\b/i,
    /** « at beg of next row », « at beg of the next 2 RS rows » : (1) fois. */
    beg: /\bat\s+(?:the\s+)?beg\w*\s+of\s+(?:the\s+)?(?:next|foll\w*)\s+(?:(\d+)\s+)?(?:(?:rs|ws|alt\w*|right[- ]side|wrong[- ]side)\s+)?rows?\b/i,
    /** « on next 3 rows », « on foll 2 alt rows » : (1) fois, (2) un rang sur deux. */
    on: /\b(?:on|of|at)\s+(?:the\s+)?(?:next|foll\w*)\s+(\d+)\s+(?:(alt\w*|other|rs|right[- ]side)\s+)?rows\b/i,
    list: new RegExp(String.raw`(?:\b(\d+)\s+${STS}\b)(?:[^,;\d]*?(?:every\s+\d+\w+\s+row[^,;\d]*?)?\b(once|twice|\w+\s+times?)\b)?`, 'gi'),
    timesFirst: false,
    rest1: /\b(?:rem(?:aining)?|last)\b/i,
    /** Compte de chaque cote : (1). */
    count: new RegExp(String.raw`\s*(?:[—–=(]|\bleaving\b|\buntil\s+there\s+are\b)\s*(\d+)\s+${STS}\s*(?:rem\w*\s+)?(?:(?:on|for|at)\s+)?(?:each|both)\s+(?:sides?|shoulders?)\)?`, 'i'),
    /** Compte en fin de phrase, sans dire « de chaque cote » : (1). */
    left: new RegExp(String.raw`\s*[—–=(]\s*(\d+)\s+${STS}(?:\s+rem\w*)?\)?\s*\.?$`, 'i'),
    name: (piece: string, k: number): string => `${piece} – side ${k}`,
  },
  fr: {
    join: /[,;]?\s*(?:et\s+)?(?:joindre|ajouter|prendre|attacher)\s+(?:une?\s+|la\s+)?(?:2e|2[èe]me|deuxi[èe]me|seconde|nouvelle|autre)\s+pelote(?:\s+d[eu]\s+(?:laine|fil))?\s*(?:et\b)?\s*[,;]?\s*/i,
    split: /\s*[,;]\s*(?:puis\s+|et\s+)?|\s+(?:et|puis)\s+(?=(?:tricoter|terminer|finir|continuer|travailler)\b)/i,
    edge: new RegExp(String.raw`^${BO_FR}\s+(\d+)\s*${M}$`, 'i'),
    first: new RegExp(String.raw`^(?:(?:tricoter|travailler)\s+(?:les\s+)?(\d+)\s*${M}(?:\s+(?:premi[èe]res|suivantes))?|(\d+)\s*${M}\s*(?:end|env)\w*\.?|(?:tricoter|travailler|m\.\s*end\.?)\s+jusqu['’]aux\s+(?:(\d+)\s*)?${M}\s*(?:centrales|du\s+(?:milieu|centre)))$`, 'i'),
    center: new RegExp(String.raw`^(?:(?:pour\s+l['’]encolure\s*:?\s*)?${BO_FR}\s+(?:les\s+)?(\d+)\s*${M}(?:\s*(?:centrales|suivantes|du\s+(?:milieu|centre)))?|(?:mettre|glisser|placer|laisser)\s+(?:les\s+)?(\d+)\s*${M}\s*(?:centrales|suivantes|du\s+(?:milieu|centre))\s+(?:en\s+attente|sur\s+un\s+arr[êe]t\S*(?:\s+de\s+mailles)?))$`, 'i'),
    named: /\bcentrales\b|\bdu\s+(?:milieu|centre)\b/i,
    markedBefore: new RegExp(String.raw`\bmarque[rz]\s+(?:les\s+)?(\d+)\s*${M}\s*(?:centrales|du\s+(?:milieu|centre))`, 'i'),
    decStart: /^(\d+)\s*m\.\s*end\.?\s*,\s*1\s+surjet(?:\s+simple)?\s*,\s*(?=(?:m\.\s*end\.?|tricoter)\s+jusqu)/i,
    decEnd: /(?:m\.\s*end\.?|tricoter)\s+jusqu['’]aux\s+(\d+)\s+derni[èe]res\s+m\.?\s*,\s*2\s+m\.\s*ens\.\s*end\.?\s*,\s*(\d+)\s*m\.\s*end\b\.?/i,
    decRest: 'terminer le rang',
    rest: /^(?:(?:terminer|finir)\s+(?:le\s+(?:rang|rg)|(?:chaque|les\s+(?:deux|2))\s+c[ôo]t[ée]s?\s+s[ée]par[ée]ment)|(?:continuer|tricoter|travailler|terminer|finir)\s+un\s+(?:seul\s+)?c[ôo]t[ée]\s+(?:[àa]\s+la\s+fois|apr[èe]s\s+l['’]autre)|(?:continuer|tricoter|travailler)\s+(?:jusqu['’][àa]\s+la\s+fin(?:\s+du\s+(?:rang|rg))?|(?:chaque|les\s+(?:deux|2))\s+c[ôo]t[ée]s?\s+(?:s[ée]par[ée]ment|en\s+m[êe]me\s+temps))|(?:tricoter|travailler)\s+les\s+(?:\d+\s*)?m(?:ailles)?\.?\s*(?:restantes|suivantes))$/i,
    both: /^(?:(?:en\s+)?(?:continu|tricot|travaill|termin)\w*\s+(?:chaque|les\s+(?:deux|2))\s+c[ôo]t[ée]s?\s+(?:s[ée]par[ée]ment|en\s+m[êe]me\s+temps)(?:\s*,?\s*avec\s+(?:deux|2)\s+pelotes)?)\s*[,:;.]?\s*/i,
    then: /\s*[,;.]?\s*(?:\bet\s+)?(\ben\s+m[êe]me\s+temps\b)\s*,?\s*|\s*[;,]?\s*(?:\bet\s+)?\bpuis\b\s*|\s*;\s*/i,
    neck: /\bencolure\b/i,
    outer: /(?<!\p{L})(?:[ée]paules?|emmanchures?)\b/iu,
    bo: new RegExp(String.raw`\b${BO_FR}(?![\p{L}])`, 'iu'),
    dec: /\bdim(?:inuer|inuez|\.)?(?!\p{L})/iu,
    edges: /(?!)/,
    every: /\btous\s+les\s+(\d+)\s*(?:rangs|rgs)\b/i,
    onRight: /\bendroit\b/i,
    everyRow: /(?:[àa]\s+chaque|tous\s+les)\s+(?:rangs?|rgs?)\b/i,
    beg: /\bau\s+d[ée]but\s+(?:du\s+(?:prochain\s+)?(?:rang|rg)(?:\s+(?:suivant|endroit|envers))*|des\s+(\d+)\s+(?:prochains\s+)?(?:rangs|rgs)(?:\s+(?:suivants|endroit|envers))*)/i,
    on: /\baux\s+(\d+)\s+(?:prochains\s+)?(?:rangs|rgs)\b(?:\s+suivants)?(?:\s+(endroit))?/i,
    list: new RegExp(String.raw`(?:(\d+)\s*(?:x|×|fois)\s*(\d+)\s*${M})|(?:(\d+)\s*${M}(?:[^,;\d]*?(?:tous\s+les\s+\d+\s+(?:rangs|rgs)[^,;\d]*?)?(\w+)\s+fois\b)?)`, 'giu'),
    timesFirst: true,
    rest1: /\brestantes\b|\bderni[èe]res\b/i,
    count: new RegExp(String.raw`\s*(?:[—–=(]|\bil\s+reste\b)\s*(\d+)\s*${M}\s*(?:de|pour|sur)?\s*chaque\s+(?:c[ôo]t[ée]|[ée]paule)\)?`, 'i'),
    left: new RegExp(String.raw`(?:\s*[—–=(]+|\s*,?\s*il\s+reste)\s*(\d+)\s*${M}(?:\s+restantes)?\)?\s*\.?$`, 'i'),
    name: (piece: string, k: number): string => `${piece}, côté ${k}`,
  },
} as const;
