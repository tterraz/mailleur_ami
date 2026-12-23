// Tournures des bords faconnes pendant que le motif continue : « AT THE SAME TIME inc 1 st each end of 8th row, then every 6th
// row 7 times », « en même temps, augmenter 1 m. de chaque côté au 8e rang, puis tous les 6 rangs 7 fois ».

const STS = String.raw`(?:sts?|stitch(?:es)?)`;
const M = String.raw`m(?:ailles?)?(?![\p{L}])\.?`;
const RG = String.raw`(?:rangs?|rgs?)`;

export const ALONG = {
  en: {
    same: /[\s,;.]*(?:\band\s+)?(?:\bwhile\s+)?\bat\s+(?:the\s+)?same\s+time\b[\s,:]*/i,
    /** Deux instructions qui se suivent : « Work 9 K rows, then… ». */
    then: /\s*[,;]?\s*(?:\band\s+)?\bthen\s+/i,
    /** « Cont in pat, inc 1 st… » : coupe sans « at the same time ». */
    comma: /\s*,\s*(?:and\s+)?(?=(?:shap(?:e|ing)\s+sides?\s+by\s+)?(?:inc|dec))/i,
    /** Motif qui continue, sans autre precision. */
    inPat: /^(?:work|cont\w*|keep\w*|maintain\w*)\b(?:\s+to\s+work)?(?:\s+even)?(?:\s+(?:in|with|keeping))?(?:\s+(?:the|this))?\s+(?:continuity\s+of\s+)?(?:the\s+)?(?:stripe\s+)?pat\w*(?:\s+(?:as\s+)?(?:set|est\w*|correct))?$/i,
    /** Motif d'une autre piece : (1) et (2) ses rangs, (3) la piece, (4) la suite, « until… ». */
    patternOf: /^(?:work\s+|cont\w*\s+)?(?:in\s+)?(?:the\s+)?(?:same\s+)?(?:(?:stripe\s+)?pat\w*(?:\s+(?:rows?\s+)?(\d+)\s*(?:-|–|to)\s*(\d+))?|rows?\s+(\d+)\s*(?:-|–|to)\s*(\d+)(?:\s+of\s+(?:the\s+)?pat\w*)?)\s+(?:the\s+)?(?:same\s+as|as|of)\s+(?:(?:for|on)\s+)?(?:the\s+)?([a-z]+)(\s+until\b.*)?$/i,
    /** Groupes : 1 sens, 2 les rangs. */
    shape: new RegExp(String.raw`^(?:shap(?:e|ing)\s+sides?\s*(?:by\s+|[:,]\s*))?(inc|dec)(?:reas(?:e|ing)|'?g)?\.?\s+(?:1|one)\s+${STS}\s+(?:at\s+|on\s+)?(?:each|both)\s+(?:ends?|sides?|edges?)\s+(?:(?:of|on|in)\s+)?(.*)$`, 'is'),
    /** Rangs, l'un apres l'autre : (1) « next », (2) « RS », (3) le n-ieme. */
    one: new RegExp(String.raw`^(?:the\s+)?(?:(next|foll\w*)(?:\s+(rs|right[- ]side))?|(\d+)(?:st|nd|rd|th))(?:\s+rows?\b|(?=\s+(?:and|then)\s))`, 'i'),
    /** (1) tous les n, (2) un sur deux, (3) endroit, (4) fois, (5) « once », « twice », (6) « more », (7) mailles a atteindre. */
    every: new RegExp(String.raw`^every\s+(?:foll\w*\s+)?(?:(\d+)(?:st|nd|rd|th)|(other|alt\w*)|(rs|right[- ]side))\s+rows?\b(?:\s*,?\s*(?:(?:a\s+total\s+of\s+)?(\w+)\s+times\b|(once|twice)\b)(?:\s+(more)\b)?|\s+(?:until\s+(?:there\s+are\s+|you\s+have\s+)?|to\s+)(\d+)\s+${STS})?(?:\s+rem\w*)?`, 'i'),
    next: /^\s*[,;]?\s*(?:(?:and|then)\s+)*(?:on\s+)?/i,
    left: new RegExp(String.raw`\s*(?:[—–(=]+|\bto\b|,?\s*(?<!until\s)(?:there\s+are|you\s+have))\s*(\d+)\s+${STS}\s*\)?\s*\.?\s*$`, 'i'),
  },
  fr: {
    same: /[\s,;.]*(?:\bet\s*,?\s*)?\ben\s+m[êe]me\s+temps\b[\s,:]*/i,
    then: /\s*[,;]?\s*(?:\bet\s+)?\bpuis\s+/i,
    comma: /\s*,?\s*(?=en\s+(?:augment|diminu)ant|(?<=,\s*)(?:aug|dim)\p{L}*\.?\s+(?:de\s+)?(?:1|une)\s)/iu,
    inPat: /^(?:continuer|continuez|tricoter|tricotez|travailler|poursuivre)\b(?:\s+(?:en|dans|avec|le|les|sur))*\s+(?:motif|point|rayures)(?:\s+(?:[ée]tabli|en\s+cours|comme\s+[ée]tabli))?$/i,
    patternOf: /^(?:tricoter\s+|continuer\s+|travailler\s+)?(?:en\s+|dans\s+)?(?:le\s+)?(?:m[êe]me\s+)?(?:(?:motif|point)(?:\s*,?\s*(?:rangs?\s+)?(\d+)\s*(?:à|-|–)\s*(\d+))?|(?:les\s+)?(?:rangs?|rgs?)\s+(\d+)\s*(?:à|-|–)\s*(\d+)(?:\s+du\s+motif)?)\s*,?\s*(?:comme\s+(?:pour\s+|sur\s+)?|que\s+)(?:le\s+|la\s+|les\s+|au\s+)?(\p{L}+)(\s+jusqu.*)?$/iu,
    shape: new RegExp(String.raw`^(?:(?:fa[çc]onner|former)\s+les\s+c[ôo]t[ée]s\s*(?:en\s+|[:,]\s*))?(?:en\s+)?(aug|dim)(?:ment(?:er|ez|ant)|inu(?:er|ez|ant)|\.)?\s+(?:de\s+|d['’]\s*)?(?:1|une)\s*${M}\s*(?:de|à)\s+chaque\s+(?:c[ôo]t[ée]|extr[ée]mit[ée]|bout)\s*,?\s*(.*)$`, 'isu'),
    one: new RegExp(String.raw`^(?:(?:au|le)\s+)?(?:(?:prochain\s+)?${RG}\s+(suivant)(?:\s+(?:sur\s+l['’])?(endroit))?|(\d+)\s*(?:er|re|[èe]me|e)\s+${RG})(?![\p{L}])`, 'iu'),
    every: new RegExp(String.raw`^tous\s+les\s+(?:(\d+)\s+${RG}|(autres)\s+${RG}|${RG}\s+(?:sur\s+l['’])?(endroit))(?![\p{L}])(?:\s*,?\s*(?:encore\s+)?(?:(\w+)\s+fois\b|(jamais))(?:\s+(de\s+plus|encore)\b)?|\s+jusqu['’][àa]\s+(?:obtenir\s+|avoir\s+|ce\s+qu['’]il\s+y\s+ait\s+)?(\d+)\s*${M})?`, 'iu'),
    next: /^\s*[,;]?\s*(?:(?:et|puis)\s+)*(?:de\s+)?/i,
    left: new RegExp(String.raw`\s*(?:[—–(=]+|[,;]?\s*(?:il\s+y\s+a|on\s+a|on\s+obtient))\s*(\d+)\s*${M}\s*\)?\s*\.?\s*$`, 'iu'),
  },
} as const;
