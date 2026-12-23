// Tournures d'une encolure tricotee un cote apres l'autre (`prose_sides.ts`), par langue.

const STS = String.raw`(?:sts?|stitches)`;
const M = String.raw`m(?:ailles?)?\b\.?`;
const HOLDER = String.raw`(?:holders?|spare\s+needle|waste\s+yarn|scrap\s+yarn|(?:st|stitch)\s+holders?)`;
const WAIT = String.raw`(?:en\s+attente(?:\s+sur\s+un\s+arr[êe]t\S*(?:\s+de\s+mailles)?)?|sur\s+un\s+arr[êe]t\S*(?:\s+de\s+mailles)?|sur\s+une\s+aiguille\s+auxiliaire)`;

export const SIDES = {
  en: {
    /** Hauteur en tete de phrase : (1). */
    height: /^when\s+(?:the\s+)?(?:work|piece|back|front)\s+measures\s+([^,]*\d[^,]*?)\s*,\s*/i,
    meanwhile: /\bsame\s+time\b/i,
    upTo: (x: string): string => `Work even until piece measures ${x}, end with a WS row.`,
    /** Rang qui s'arrete avant les mailles laissees. */
    turned: new RegExp(String.raw`\bturn\b(?=.*\b(?:leav\w*|plac\w*|slip\w*|put\w*)\b)|\b(?:leav\w*|plac\w*|slip\w*|put\w*)\s+(?:the\s+)?rem\w*\s+(?:\d+\s+)?${STS}\b`, 'i'),
    turn: /^turn$/i,
    /** Mailles laissees : (1) nombre. */
    leave: new RegExp(String.raw`^(?:leav\w*|plac\w*|slip\w*|sl|put\w*)\s+(?:the\s+)?(?:rem\w*|last|other)\s+(?:(\d+)\s+)?${STS}\s+(?:unworked|(?:on|onto|to)\s+(?:a\s+|an(?:other)?\s+|the\s+)?(?:second\s+|2nd\s+)?${HOLDER})(?:\s+for\s+(?:the\s+)?(?:\w+\s+){1,3})?$`, 'i'),
    /** Mailles du centre mises a part : (1). */
    apart: new RegExp(String.raw`^(?:leav\w*|plac\w*|slip\w*|sl|put\w*)\s+(?:the\s+)?(?:cent(?:er|re)|middle|next|first|following)\s+(\d+)\s+(?:cent(?:er|re)\s+)?${STS}\s+(?:on|onto|to)\s+(?:a\s+|the\s+)?${HOLDER}(?:\s+for\s+(?:the\s+)?(?:\w+\s*){1,3})?$`, 'i'),
    /** Mailles du centre rabattues : (1). */
    off: new RegExp(String.raw`^(?:bo|bind\s+off|cast\s+off)\s+(?:the\s+)?(?:(?:cent(?:er|re)|middle|next|first|following)\s+)?(\d+)\s+(?:cent(?:er|re)\s+)?${STS}(?:\s+(?:at|in)\s+(?:the\s+)?cent(?:er|re)|\s+for\s+(?:the\s+)?neck)?$`, 'i'),
    /** Un seul cote, en tete de phrase : (1) mailles. */
    these: new RegExp(String.raw`^(?:cont\w*|work\w*|knit\w*|complete)\s+(?:(?:in|as)\s+\w+\s+)?(?:(?:on|with|over|for)\s+)?(?:(?:only\s+)?(?:on\s+)?(?:these|the|those)\s+(?:first\s+)?(?:(\d+)\s+)?${STS}(?:\s+only)?(?:\s+for\s+(?:the\s+)?(?:\w+\s+){0,2}side(?:\s+of\s+(?:the\s+)?neck)?)?|(?:this|the\s+first|first|one)\s+side(?:\s+of\s+(?:the\s+)?neck)?(?:\s+only)?|each\s+side\s+(?:of\s+(?:the\s+)?neck\s+)?separately)\s*[,.:;]?\s*(?:as\s+foll\w*\s*:?\s*)?`, 'i'),
    /** Fil repris sur les mailles laissees. */
    rejoin: /\b(?:re-?join|join|re-?attach|attach)\b.*\byarn\b|\breturn\s+to\s+(?:the\s+)?(?:rem\w*|held|other)\b/i,
    /** Ses membres : (1) mailles reprises. */
    pick: new RegExp(String.raw`^(?:(?:re-?join|join|re-?attach|attach)\s+(?:a\s+|the\s+)?(?:new\s+|second\s+)?(?:ball\s+of\s+)?yarn(?:\s+(?:to|at|for)\s+(?:the\s+)?(?:neck\s+edge(?:\s+of\s+(?:the\s+)?rem\w*\s+${STS})?|inside\s+edge|(?:rem\w*|held|other|second)\s+(?:(\d+)\s+)?(?:held\s+)?(?:${STS}|side)(?:\s+(?:at\s+(?:the\s+)?neck\s+edge|on\s+(?:the\s+)?${HOLDER}))?))?|return\s+to\s+(?:the\s+)?(?:(?:rem\w*|held|other)\s+)+(?:\d+\s+)?(?:${STS}|side)(?:\s+(?:left\s+)?(?:on|from)\s+(?:the\s+)?${HOLDER})?)$`, 'i'),
    facing: /^with\s+(?:the\s+)?(rs|ws|right\s+side|wrong\s+side)(?:\s+of\s+(?:the\s+)?work)?\s+facing(?:\s+you)?$/i,
    toEnd: /^(?:(?:work|knit|purl|k|p|cont\w*)\s*(?:in\s+pat\w*\s+)?(?:across\s+)?(?:to\s+(?:the\s+)?end(?:\s+of\s+(?:the\s+)?row)?|across|rem\w*\s+(?:sts|stitches)|(\d+)(?:\s+(?:sts|stitches))?))$/i,
    /** « (10 sts) » : (1). */
    count: new RegExp(String.raw`^=?\s*(\d+)\s+${STS}(?:\s+rem\w*)?$`, 'i'),
    /** Compte en fin de phrase : (1). */
    left: new RegExp(String.raw`\s*[—–(=,.]+\s*(?:there\s+are\s+)?(\d+)\s+${STS}(?:\s+(?:rem\w*|left))?\s*\)?\s*\.?$`, 'i'),
    /** « Bind off 3 sts. » : (1), toutes celles du cote. */
    last: new RegExp(String.raw`^(?:bo|bind\s+off|cast\s+off)\s+(?:the\s+)?(?:rem\w*\s+|last\s+)?(\d+)\s+(?:rem\w*\s+)?${STS}\s*\.?$`, 'i'),
    reversing: /^(?:but\s+)?revers\w+\s+(?:all\s+)?(?:the\s+)?(?:shaping|direction|instruction)s?$/i,
    /** Verbe au participe apres « cont on these sts, … ». */
    doing: /^(?:and\s+)?(bind(?=ing\s+off)|decreas)ing\b/i,
    verbs: { bind: 'bind', decreas: 'decrease' },
    /** Second cote comme le premier. */
    match: /\b(?:complete|finish|work|cont\w*|shape|knit)\b(?=.*\b(?:match\w*|correspond\w*|same\s+as|same\s+way|same\s+manner|as\s+(?:for\s+|given\s+for\s+)?(?:the\s+)?(?:first|1st|left|right|other)|like)\b)(?=.*(?:\b(?:first|other|second|left|right|opposite|1st|2nd)\b|\brevers\w+))/i,
    split: /\s*[,;()—–]\s*(?:then\s+|and\s+)?|\.\s+|\s+(?:and|then)\s+/i,
  },
  fr: {
    height: /^(?:[àa]|(?:lorsque|quand)\s+(?:le\s+(?:travail|dos|devant)|l['’]ouvrage)\s+mesure)\s+(\d+(?:[.,]\d+)?\s*cm)(?:\s*\([^)]*\))?(?:\s+de\s+haut(?:eur)?\.?(?:\s+tot(?:ale|\.)?)?)?\s*,\s*/i,
    meanwhile: /\ben\s+m[êe]me\s+temps\b/i,
    upTo: (x: string): string => `Continuer tout droit jusqu'à ${x}, terminer par un rang sur l'envers.`,
    turned: new RegExp(String.raw`\btourne[rz]\b(?=.*\b(?:attente|arr[êe]t|auxiliaire|laiss\w*))|\b(?:laisse[rz]|mett(?:re|ez)|place[rz]|glisse[rz])\s+(?:les\s+)?(?:(?:\d+\s*)?(?:autres\s+)?${M}\s*restantes|(?:\d+\s*)?autres\s+${M})\s*${WAIT}`, 'i'),
    turn: /^tourne[rz]$/i,
    leave: new RegExp(String.raw`^(?:(?:en\s+)?laiss(?:er|ez|ant)|mett(?:re|ez|ant)|plac(?:er|ez)|gliss(?:er|ez))\s+(?:les\s+)?(?:(\d+)\s*)?(?:${M}\s*restantes|autres\s+${M}|derni[èe]res\s+${M})\s*${WAIT}$`, 'i'),
    apart: new RegExp(String.raw`^(?:laisse[rz]|mett(?:re|ez)|place[rz]|glisse[rz])\s+(?:les\s+)?(\d+)\s*(?:(?:premi[èe]res\s+)?${M}(?:\s*(?:centrales|suivantes|du\s+(?:milieu|centre)))?)\s*${WAIT}$`, 'i'),
    off: new RegExp(String.raw`^(?:pour\s+l['’]encolure\s*:?\s*)?rab(?:attre|attez|\.)?\s+(?:les\s+)?(\d+)\s*(?:premi[èe]res\s+)?${M}(?:\s*(?:centrales|suivantes|du\s+(?:milieu|centre)))?$`, 'i'),
    these: new RegExp(String.raw`^(?:continue[rz]|tricote[rz]|travaille[rz]|termine[rz])\s+(?:(?:seulement|uniquement)\s+)?(?:sur\s+(?:ces|les)\s+(?:(\d+)\s*)?(?:premi[èe]res\s+)?${M}(?:\s*(?:seulement|uniquement))?|(?:d['’]abord\s+)?(?:sur\s+)?(?:le\s+premier|un\s+seul|ce)\s+c[ôo]t[ée](?:\s+(?:seulement|uniquement))?)\s*[,.:;]?\s*(?:comme\s+suit\s*:?\s*)?`, 'i'),
    rejoin: /\b(?:repren(?:dre|ez)|remett(?:re|ez))\b.*(?:attente|restantes|autre\s+c[ôo]t[ée]|autres\s+m)|\brejoindre\s+le\s+fil\b/i,
    pick: new RegExp(String.raw`^(?:repren(?:dre|ez)|remett(?:re|ez))\s+(?:le\s+(?:travail|tricot|fil)\s+sur\s+)?(?:les\s+)?(?:(\d+)\s*)?(?:autres\s+)?(?:${M}\s*(?:(?:laiss[ée]es\s+|restantes\s+|mises\s+)?en\s+attente|restantes)|autres\s+${M}|l['’]autre\s+c[ôo]t[ée])(?:\s+sur\s+l['’]aiguille)?$`, 'i'),
    facing: /^sur\s+l['’](endroit|envers)(?:\s+du\s+travail)?$/i,
    toEnd: /^(?:(?:terminer|finir)\s+(?:le\s+)?(?:rang|rg)|(?:continuer|tricoter|travailler)\s+(?:jusqu['’][àa]\s+la\s+fin(?:\s+du\s+(?:rang|rg))?|les\s+(?:(\d+)\s*)?m(?:ailles)?\.?\s*(?:restantes|suivantes)))$/i,
    count: new RegExp(String.raw`^=?\s*(?:il\s+reste\s+)?(\d+)\s*${M}$`, 'i'),
    left: new RegExp(String.raw`\s*(?:[—–(=]+|[,.;]\s*il\s+reste)\s*(\d+)\s*${M}\s*\)?\s*\.?$`, 'i'),
    last: new RegExp(String.raw`^rab(?:attre|attez|\.)\s+(?:les\s+)?(\d+)\s*${M}(?:\s*restantes)?\s*\.?$`, 'i'),
    reversing: /^en\s+(?:sens\s+inverse|invers\w+(?:\s+les\s+(?:fa[çc]onnages|diminutions|rabats|instructions))?)$/i,
    doing: /^en\s+(rabatt|diminu)ant\b/i,
    verbs: { rabatt: 'rabattre', diminu: 'diminuer' },
    match: /(?<!\p{L})(?:termin|fini|tricot|continu|travaill|compl[ée]t)\w*(?=.*(?:\bcomme\s+(?:pour\s+)?le\s+(?:premier|1er|c[ôo]t[ée])|\ben\s+vis[- ][àa][- ]vis|\bsym[ée]tri\w+|\bde\s+(?:la\s+)?m[êe]me(?:\s+(?:mani[èe]re|fa[çc]on))?|\ben\s+sens\s+inverse|\ben\s+inversant))(?=.*(?:\bc[ôo]t[ée]|[ée]paule|\ben\s+vis[- ][àa][- ]vis))/iu,
    split: /\s*[,;()—–]\s*(?:puis\s+|et\s+)?|(?<!\bm)\.\s+|\s+(?:et|puis)\s+/i,
  },
} as const;
