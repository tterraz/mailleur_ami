// Tournures du raglan en rond, de haut en bas (`prose_raglan.ts`), par langue.

const STS = String.raw`(?:sts?|stitch(?:es)?)`;
const RND = String.raw`(?:rounds?|rnds?|rows?)`;
const M = String.raw`m(?:ailles?)?(?!\p{L})\.?`;
const TR = String.raw`(?:tours?|trs?|rangs?|rgs?)`;

export const RAGLAN = {
  en: {
    /** Morceau d'un montage : (1) mailles, (2) partie du pull. */
    part: new RegExp(String.raw`\b(?:cast\s+on|co)\s+(\d+)\s*(?:${STS}\s+)?(?:for|as)\s+(?:the\s+)?([^,.;]+)`, 'gi'),
    provisional: /\bprovisional(?:ly)?\b/i,
    method: 'provisional',
    raglan: /\braglan\b/i,
    sleeve: /\bsleeves?\b/i,
    body: /\b(?:front|back|body)\b/i,
    /** « k to raglan marker ». */
    toMarker: [/\b(to|until)\s+(?:the\s+)?(?:next\s+)?raglan\s+(?:marker|m)\b/gi, '$1 marker'] as [RegExp, string],
    /** Tours repris : (1) combien. */
    again: new RegExp(String.raw`^rep(?:eat)?\s+(?:these|(?:the\s+)?last)\s+(\w+)\s+${RND}\b`, 'i'),
    goOn: /^(?:cont\w*\s+(?:to\s+)?|then\s+)?inc(?:reas(?:e|ing))?\b/i,
    until: /\buntil\b/i,
    every: new RegExp(String.raw`\bevery\s+(?:(\d+)(?:st|nd|rd|th)?|(other|alt\w*|2nd))\s+${RND}\b`, 'gi'),
    /** Mailles a atteindre : (1) combien, (2) les parties. */
    target: new RegExp(String.raw`\b(\d+)\s+${STS}\s+(?:in|on|for|at)\s+((?:(?:each|the|both|in|on|and|,)\s+)*(?:sleeves?|front|back|body)\b(?:(?:\s*,)?\s+(?:(?:and|in|on|the|each|both)\s+)*(?:front|back|body)\b)?)`, 'gi'),
    /** Rang qui separe les manches. */
    toRaglan: /^(?:k|knit|work)\s+to\s+(?:the\s+)?(?:first|next|second|third)?\s*raglan(?:\s+(?:section|marker))?$/i,
    knit: new RegExp(String.raw`^(?:k|knit)\s*(\d+)(?:\s+${STS})?$`, 'i'),
    hold: new RegExp(String.raw`^(?:transfer|place|slip|put|move|hold)\s+(?:the\s+)?(?:next\s+)?(\d+)\s+${STS}\s+(?:on|onto|to)\b.*\b(?:yarn|holder|needle|thread)s?$`, 'i'),
    cast: new RegExp(String.raw`^(?:cast\s+on|co)\s+(\d+)(?:\s+${STS})?(?:\s+(?:for|at|under)\s+(?:the\s+)?underarm)?$`, 'i'),
    toEnd: /^(?:k|knit|work)\s+to\s+(?:the\s+)?(?:end|eor|bor)\b/i,
    count: new RegExp(String.raw`(\d+)\s+${STS}\b`, 'i'),
    /** Manche reprise : (1) mailles en attente. */
    sleeveHeld: new RegExp(String.raw`\b(?:transfer|place|slip|put|return)\s+(?:the\s+)?(?:held\s+)?(\d+)\s+${STS}\s+(?:for|of)\s+(?:one|the\s+first|a|each)\s+sleeve\s+from\b`, 'i'),
    /** (1) mailles relevees, (2) dans quelle moitie du dessous de bras. */
    half: new RegExp(String.raw`\b(?:pu|pick\s+up(?:\s+and\s+k(?:nit)?)?)\s+(\d+)\s+(?:${STS}\s+)?(?:from|along|in|across)\s+(?:the\s+)?(first|second)\s+half\b`, 'gi'),
    first: /^first$/i,
    /** Diminutions des deux bouts du tour : (1) debut, (2) mailles de la fin, (3) fin. */
    ends: new RegExp(String.raw`^dec\w*\s+are\s+(?:worked|made)\s+at\s+the\s+beg\w*\s+of\s+(?:the\s+|each\s+)?${RND}\s+as\s+(.+?),?\s+and\s+at\s+the\s+end\b[^.]*?\b(\d+)\s+${STS}\s+(?:remaining|left)\s+as\s+(.+?)\.?$`, 'i'),
    toLast: (n: number): string => `k to last ${n} sts`,
    /** « decreasing 2 sts as noted above, every 12 rounds 1 time, then… ». */
    taper: new RegExp(String.raw`\bdec\w*\s+(?:2|two)\s+${STS}\s+as\s+(?:noted|described|set|established|above)\b`, 'i'),
    step: new RegExp(String.raw`\bevery\s+(?:(\d+)(?:st|nd|rd|th)?|(other|alt\w*))\s+${RND}\s+(\w+)(?:\s+times?)?\b`, 'gi'),
    whole: 'Body',
  },
  fr: {
    part: new RegExp(String.raw`(?<!\p{L})(?:mont(?:er|ez)\s+)?(\d+)\s*${M}\s+pour\s+(?:la\s+|le\s+|les\s+|l['’]|une?\s+)?([^,.;]+)`, 'giu'),
    provisional: /\bprovisoire/i,
    method: 'montage provisoire',
    raglan: /\braglans?\b/i,
    sleeve: /\bmanches?\b/i,
    body: /\b(?:devant|dos|demi-dos|corps)\b/i,
    toMarker: [/(jusqu['’]au\s+(?:prochain\s+)?)(?:marqueur|rep[èe]re)\s+(?:du\s+|de\s+)raglan\b/gi, '$1marqueur'] as [RegExp, string],
    again: new RegExp(String.raw`^r[ée]p[ée]t(?:er|ez)\s+(?:ces|les)\s+(\w+)\s+(?:derniers\s+)?${TR}(?!\p{L})`, 'iu'),
    goOn: /^(?:continu(?:er|ez)\s+(?:[àa]\s+|les\s+|d['’]\s*)?|puis\s+)?aug(?:ment\p{L}*)?/iu,
    until: /\bjusqu/i,
    every: new RegExp(String.raw`\btous\s+les\s+(?:(\d+)|(deux))\s+${TR}(?!\p{L})`, 'giu'),
    target: new RegExp(String.raw`\b(\d+)\s*${M}\s+(?:sur|pour|dans|[àa])\s+((?:(?:chaque|les|le|la|sur|et|,)\s+)*(?:manches?|devant|dos|corps)\b(?:(?:\s*,)?\s+(?:(?:et|sur|le|la|les|chaque)\s+)*(?:devant|dos|corps)\b)?)`, 'giu'),
    toRaglan: /^(?:tricote[rz]|m\.?\s*end\.?)\s+jusqu['’]au\s+(?:premier\s+|prochain\s+)?raglan(?:\s+suivant)?$/i,
    knit: new RegExp(String.raw`^(?:tricote[rz]\s+)?(\d+)\s*${M}(?:\s*end\p{L}*\.?)?$`, 'iu'),
    hold: new RegExp(String.raw`^(?:mett(?:re|ez)|place[rz]|gliss(?:er|ez))\s+les\s+(\d+)\s*${M}\s+(?:suivantes\s+)?(?:en\s+attente|sur\s+un\s+(?:fil|arr[êe]t))`, 'iu'),
    cast: new RegExp(String.raw`^mont(?:er|ez)\s+(\d+)\s*${M}(?:\s+(?:pour\s+le\s+dessous\s+de|sous\s+le)\s+bras)?$`, 'iu'),
    toEnd: /^(?:tricote[rz]|m\.?\s*end\.?)\s+jusqu['’][àa]\s+la\s+fin/i,
    count: new RegExp(String.raw`(\d+)\s*${M}`, 'iu'),
    sleeveHeld: new RegExp(String.raw`(?<!\p{L})(?:reprendre|reprenez|remett(?:re|ez))\s+les\s+(\d+)\s*${M}\s+(?:en\s+attente\s+)?d['’]une\s+manche\b`, 'iu'),
    half: new RegExp(String.raw`\brelev(?:er|ez)\s+(\d+)\s*${M}\s+(?:sur|dans|le\s+long\s+de)\s+la\s+(premi[èe]re|seconde|deuxi[èe]me)\s+moiti[ée]`, 'giu'),
    first: /^premi/i,
    ends: new RegExp(String.raw`^les\s+diminutions\s+se\s+font\s+au\s+d[ée]but\s+du\s+${TR}\s+par\s+(.+?),?\s+et\s+[àa]\s+la\s+fin\b[^.]*?\b(\d+)\s*${M}\s+restantes\s+par\s+(.+?)\.?$`, 'iu'),
    toLast: (n: number): string => `m. end. jusqu'aux ${n} dernières m.`,
    taper: new RegExp(String.raw`\b(?:en\s+)?diminu(?:ant|er|ez)\s+(?:de\s+)?(?:2|deux)\s*${M}\s+comme\s+(?:ci-dessus|indiqu[ée]|d[ée]crit)`, 'iu'),
    step: new RegExp(String.raw`\btous\s+les\s+(?:(\d+)|(deux))\s+${TR}\s*,?\s*(\w+)\s+fois\b`, 'giu'),
    whole: 'Corps',
  },
} as const;
