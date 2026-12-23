// Tournures des emmanchures et epaules rabattues a plat, au debut des rangs (`prose_ends.ts`), par langue.

const STS = String.raw`(?:sts?|stitches)`;
const M = String.raw`m(?:ailles?)?\b\.?`;

export const ENDS = {
  en: {
    /** « Keeping continuity of pat, … ». */
    keeping: /^(?:keeping|maintaining)\s+(?:(?:the\s+)?continuity\s+(?:of|in)\s+)?(?:in\s+)?(?:the\s+)?pat\w*(?:\s+(?:correct|as\s+(?:set|est\w*)))?\s*,\s*/i,
    /** « BO 3 sts at beg of next 2 rows » : (1) mailles, (2) rangs ; le verbe peut manquer dans une suite. */
    offs: new RegExp(String.raw`(?:(?:bo|bind\s+off|cast\s+off)\s+)?(\d+)\s+${STS}\s+at\s+(?:the\s+)?beg\w*\s+of\s+(?:the\s+)?(?:ne[xs]t|foll\w*)\s+(?:(\d+)\s+)?rows?\b`, 'gi'),
    verb: /^(?:bo|bind\s+off|cast\s+off)\b/i,
    /** Une diminution a chaque bout : (1) rangs suivants, (2) rang endroit seulement, (3) fois. */
    dec: new RegExp(String.raw`^dec(?:rease)?\s+(?:1|one)\s+${STS}\s+(?:at\s+|on\s+)?(?:each|both)\s+(?:ends?|sides?|edges?)\s+(?:(?:of|on|in)\s+)?(?:(?:the\s+)?next\s+(?:(\d+)\s+)?rows?|every\s+(?:(rs|right[- ]side)\s+)?row\s+(\w+)(?:\s+times?)?)$`, 'i'),
    left: new RegExp(String.raw`\s*[—–(=,.]+\s*(?:there\s+are\s+)?(\d+)\s+${STS}(?:\s+(?:rem\w*|left))?\s*\)?\s*\.?$`, 'i'),
    between: /^[\s,;.]*(?:and\b|then\b|[\s,;.])*$/i,
    /** Rabats, puis diminutions : ou couper. */
    thenDec: /\s*[,;]?\s*(?:and\s+)?then\s+(?=dec)/i,
    armhole: /\barmholes?\b/i,
    shoulder: /\bshoulders?\b/i,
    /** Longueur comptee depuis le bas de l'emmanchure. */
    fromArmhole: /\barmholes?\s+(?:measures?|is|are)\b|\bfrom\s+(?:beg\w*\s+of\s+)?armholes?\b/i,
    /** Meme hauteur qu'une autre piece jusqu'a l'epaule : (1) laquelle. */
    sameHeight: /\b(?:same|matches|to\s+match)\s+(?:length\s+)?(?:as\s+)?(?:the\s+)?([a-z]+)\s+(?:to|at)\s+(?:the\s+)?(?:beg\w*\s+of\s+)?shoulders?\b/i,
    /** Debut d'une autre piece jusqu'a ses emmanchures : (1) laquelle. */
    toArmhole: /^(?:work|knit|make)\s+(?:the\s+)?(?:same\s+)?as\s+(?:for\s+)?(?:the\s+)?([a-z ]+?)\s+(?:up\s+)?(?:until|to)\s+(?:the\s+)?(?:beg\w*\s+of\s+)?(?:the\s+)?(?:raglan\s+)?(?:armholes?|underarms?)(?:\s+shaping)?\.?$/i,
  },
  fr: {
    keeping: /^en\s+(?:respectant|gardant|continuant)\s+(?:le|la|les)\s+(?:point|motif|suite)[^,]*,\s*/i,
    offs: new RegExp(String.raw`(?:rab(?:attre|attez|\.)?\s+)?(\d+)\s*${M}\s*au\s+d[ée]but\s+(?:du\s+(?:prochain\s+)?(?:rang|rg)(?:\s+suivant)?|des\s+(?:(\d+)\s+)(?:prochains\s+)?(?:rangs|rgs)(?:\s+suivants)?)(?!\s*\p{L})`, 'giu'),
    verb: /^rab(?:attre|attez|\.)/i,
    dec: new RegExp(String.raw`^dim(?:inuer|inuez|\.)?\s+(?:de\s+)?(?:1|une)\s*${M}\s*(?:de|à)\s+chaque\s+(?:c[ôo]t[ée]|extr[ée]mit[ée]|bout)\s+(?:(?:au\s+rang\s+suivant|aux\s+(\d+)\s+rangs\s+suivants)|(?:à\s+chaque|tous\s+les)\s+(?:rangs?|rgs?)(?:\s+(endroit))?\s+(\w+)(?:\s+fois)?)$`, 'i'),
    left: new RegExp(String.raw`\s*(?:[—–(=]+|[,.;]\s*il\s+reste)\s*(\d+)\s*${M}\s*\)?\s*\.?$`, 'i'),
    between: /^[\s,;.]*(?:et\b|puis\b|[\s,;.])*$/i,
    thenDec: /\s*[,;]?\s*(?:et\s+)?puis\s+(?=dim)/i,
    armhole: /\bemmanchures?\b/i,
    shoulder: /(?<!\p{L})[ée]paules?\b/iu,
    fromArmhole: /\bhauteur\s+d['’]emmanchure\b|\bemmanchures?\s+mesur\w*/i,
    sameHeight: /\bm[êe]me\s+hauteur\s+(?:que\s+)?(?:le\s+)?(dos|devant)\b.*[ée]paules?/i,
    toArmhole: /^(?:tricot(?:er|ez)|travaill(?:er|ez))\s+comme\s+(?:pour\s+)?(?:le|la|l['’])\s*([\p{L} ]+?)\s+jusqu['’](?:à\s+l['’]|aux\s+)emmanchures?\.?$/iu,
  },
} as const;
