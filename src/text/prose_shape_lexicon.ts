// Tournures de la construction d'un vetement (`prose_shape.ts`, `prose_line.ts`), par langue.

/** Rang annonce : « 3rd row: », « Next rnd (RS): », « Tour suivant : ». */
const HEAD_EN = String.raw`(?:\d+(?:st|nd|rd|th)\s+(?:and\s+(?:all\s+)?\w+\s+)?(?:rows?|rnds?|rounds?)|next\s+(?:row|rnd|round)|(?:row|rnd|round)\s+\d+)\b[^.:]{0,45}:`;
const HEAD_FR = String.raw`(?:(?:rang|rg|tour|tr)\s+(?:suivant|\d+)|\d+\s*(?:er|re|e|ème)\s+(?:rang|rg|tour|tr))\b[^.:]{0,45}:`;

export const SHAPE = {
  en: {
    /** « Beg with a RS row, work 6 rows… » : (1) endroit, (2) la suite. */
    beginWith: /^(?:beg(?:in(?:ning)?)?\.?|start(?:ing)?)\s+with\s+an?\s+(?:(rs|right[- ]side|k|knit)|ws|wrong[- ]side|p|purl)\s+row\s*,\s*(?:and\s+)?(.*)$/i,
    /** Coupe un paragraphe avant un rang, ou avant une phrase qui ne fait plus partie du rang. */
    cut: new RegExp(String.raw`(?<=[.:)])\s+(?=${HEAD_EN})|(?<=[.)])\s+(?=(?:rep(?:eat)?\s+(?:the\s+|these\s+)?(?:last|rows?|rnds?|rounds?)\b|(?:work|knit)\s+even\b|keeping\s+(?:in|cont\w*\s+of)\s+pat|these\s+\d+\s+(?:rows|rnds|rounds)\s+form\b|break\s+(?:yarn\b|[A-Z]\s*\.)|graft\b|cont(?:inue)?\b|change\s+to\b|working\s+(?:both|each)\s+side|(?:bind|cast)\s+off\b(?!\s+\d)|(?:sew|seam|set\s+in|weave\s+in)\b))`, 'gi'),
    /** Groupes : 1 nombre de rangs, 2 mot, 3 suite. */
    repLast: /^rep(?:eat)?\s+(?:(?:the\s+)?last|these)\s+(?:(\w+)\s+)?(rows?|rnds?|rounds?)\b(?!\s*\d+\s*(?:-|to|and)\s*\d)\s*(.*)$/i,
    times: /\b(\w+)\s+(?:more\s+)?times?\b|\b(once|twice)\b/gi,
    more: /\bmore\b|\bfurther\b/i,
    toCount: /\b(?:until|to)\s+(?:there\s+are\s+|you\s+have\s+)?(\d+)\s+(?:sts|stitches)\b/i,
    endSide: /\bend(?:ing)?\s+(?:(?:with|after|on)\s+)?(?:an?\s+)?(rs|ws|right[- ]side|wrong[- ]side)\b/i,
    /** Longueur comptee depuis un endroit de la piece : (1) lequel. */
    from: /\b(?:from|above|after|past)\s+(?:the\s+)?(?!beg|cast|co\b)([\w ]+?)\s*(?:measures?|meas\b|$|[,.—–])/i,
    even: /^(?:then\s+)?(?:work|cont(?:inue)?|knit)\b.*\b(?:even|straight|without\s+(?:any\s+)?shaping|rib\w*\s+as\s+(?:established|set))\b/i,
    /** Une autre instruction suit les rangs droits : ne pas la perdre. */
    andAgain: /\bthen\s+rep(?:eat)?\b/i,
    rowCount: /\b(\d+)\s+(?:more\s+)?(?:rows?|rnds?|rounds?)\b/i,
    inRound: /\b(?:rnds?|rounds?|in\s+the\s+round)\b/i,
    /** Groupes : 1 sens, 2 nombre de mailles, 3 suite. */
    eachSide: /^(?:then\s+)?(inc|dec)(?:rease)?\s+(?:(\d+|one)\s+(?:sts?|stitch(?:es)?)\s+)?(?:at\s+|on\s+)?(?:each|both)\s+(?:ends?|sides?|edges?)\b\s*(.*)$/i,
    nextToo: /\bnext\s+(?:(?:rs|ws)\s+)?(?:row|rnd|round)?\s*(?:and|then)\b/i,
    every: /\bevery\s+(?:foll(?:owing)?\s+)?(?:(\d+)(?:st|nd|rd|th)|other|alt\w*)\s+(?:rows?|rnds?|rounds?)\b/i,
    thenEvery: /,?\s*(?:and\s+)?then\s+(?=(?:on\s+)?every\b)/i,
    /** Groupes : 1 sens, 2 nombre. */
    evenly: /\b(inc|dec)(?:reas(?:e|ing))?\s+(\d+)\s+(?:sts?|stitch(?:es)?)\b(?:(?=.*\bevenly\b)|(?=\s+around\.?(?:\s*\(?\s*[=–—-]?\s*\d+\s+st|\s*$))|(?<=^(?:k|p|knit|purl)\s+(?:the\s+)?next\b.*))/i,
    /** Dernier rang d'une repetition : (1) sens, (2) combien, (3) compte. */
    lastRow: /[,;]?\s*(?:and\s+)?\b(inc|dec)(?:reas(?:e|ing))?\s+(\d+)\s+(?:sts?|stitch(?:es)?)\s+(?:evenly\s+)?(?:spaced\s+)?(?:across|on|over|in)\s+(?:the\s+)?(?:last|final)\s+(?:row|rnd|round)\b(?:\s*[—–=(-]+\s*(\d+)\s+(?:sts|stitches)\)?)?/i,
    /** Rangs tricotes, au milieu d'une liste d'abreviations. */
    knitted: /^(?:k|knit|p|purl|work)\s+\d+\s+(?:rows?|rnds?|rounds?)\b|\bjoin\b[^.]*\bin\s+the\s+round\b/i,
    changes: /\b(?:inc|dec)(?:reas(?:e|ing))?\b/i,
    evenlyWs: /\bws\b/i,
    /** « until rib measures 2” from CO » : tout compte depuis le montage, pas la seule partie nommee. */
    fromCastOn: /\bfrom\s+(?:the\s+)?(?:co|cast[\s-]*on)\b/i,
    evenlyRow: /\b(?:rows?|rnds?|rounds?)\b/i,
    purl: /^(?:p|purl)\b|:\s*(?:p|purl)\b/i,
    /** Mailles en attente reprises : (1) nombre. */
    held: /^(?:slip|place|put|return|transfer)\s+(?:the\s+)?(?:(\d+)\s+)?(?:held\s+)?(?:sleeve\s+)?(?:sts|stitches)\s+(?:back\s+)?(?:from\s+(?:the\s+)?(?:first\s+)?(?:(?:scrap|waste|spare)\s+yarn|(?:st(?:itch)?\s+)?holder)|on\s+hold)\b/i,
    pickMore: /^(?:then\s+)?pick\s+up\s+(?:and\s+knit\s+)?(\d+)\s*(?:sts?|stitches)\b/i,
    markBetween: /^(?:pm|place\s+(?:a\s+)?marker)\s+between\s+(?:the\s+)?(?:last\s+)?(\d+)\s+picked[\s-]up\b/i,
    spread: /^(?:divide|distribute|arrange)\b.*\bneedles?\b/i,
    /** Fin d'un travail a plat : (1) mailles montees. */
    joinRound: /^(?:cast\s+on\s+(\d+)\s+(?:sts?|stitches)\b.*?)?(?:\bjoin\b.*\b(?:rnds?|rounds?)\b|^(?:pm|place\s+(?:a\s+)?marker)\s+and\s+join\.?$)/i,
    another: /^(?:make|work|knit)\b.*\b(?:second|2nd|other)\s+sleeve\b.*\b(?:same|first|identical)/i,
    howTo: /^(?:to\s+(?:make|work)\s+(?:these|the|an?)\s+(?:inc|dec)|do\s+the\s+same\s+(?:at|between)\b)/i,
    /** Augmentations annoncees, nombre de fois donne plus loin : (1) sens, (2) tous les n rangs ; puis (1) fois. */
    pending: /\b(?:working|making)\s+(?:2|two)\s+(inc|dec)\w*\s+every\s+(\d+)(?:st|nd|rd|th)?\s+(?:rows?|rnds?|rounds?)\b/i,
    settled: /^(?:cont(?:inue)?|work)\b.*\b(?:inc|dec)\w*\s+(\d+)\s+times\b/i,
    /** Repetitions annoncees avant les rangs : (1) fois, (2) premier, (3) dernier. */
    ahead: /^(?:work|do)\s+(\d+)\s+(?:repeats?|repetitions?|reps?)\s+of\s+(?:rows?|rnds?|rounds?)\s+(\d+)(?:\s*(?:and|to|-|–)\s*(\d+))?\s*:?\s*$/i,
    count: /(\d+)\s*(?:sts?|stitches)?/i,
    sleeve: /\bsleeve/i,
    mark: /^(?:pm|place\s+(?:a\s+)?marker)$/i,
    /** Debut du tour marque : la piece se tricote en rond. */
    roundStart: /^(?:pm|place\s+(?:a\s+)?(?:st(?:itch)?\s+)?marker)\b.*\b(?:beg\w*|start)\s+of\s+(?:the\s+|each\s+|every\s+)?(?:rnd|round)\b/i,
    /** Mailles rabattues de chaque cote d'un corps en rond ; avant (1) et apres (2) le debut du tour. */
    boSides: /\b(?:bind|cast)\s+off\s+(\d+)\s+(?:sts?|stitches)\s+(?:at\s+|on\s+)?(?:each|both)\s+sides?\s+of\s+(?:the\s+)?body\b/i,
    boAround: /^(?:bind|cast)\s+off\s+(\d+)\s+(?:sts?|stitches)\s+before\s+(?:the\s+)?(?:(?:st(?:itch)?\s+)?marker|beg\w*\s+of\s+(?:the\s+)?(?:rnd|round))\s+and\s+(\d+)\s+(?:sts?\s+|stitches\s+)?after\b/i,
    /** Suite d'augmentations ou de diminutions que l'outil n'a pas lues. */
    these: /^(?:work|make|cont\w*|rep\w*)\s+(?:these|the)\s+(?:inc|dec)\w*\b.*\b(?:until|times)\b/i,
    nameless: /^(?:instructions?|directions|pattern|begin(?:ning)?(?: pattern| edge)?|set[ -]?up\b.*|(?:[\w ]+ )?charts?(?: \d+)?|knitting pattern|ribbing)$/i,
    /** Sections sans rang a tricoter tel quel ; les rangs d'un diagramme ne servent que cites. */
    about: /^(?:written instructions (?:for|of) .*chart.*|colou?rs?|tools?|supplies|sizes?|finished (?:measurements?|sizes?)|measurements?|dimensions|charts?|shop kit|notions|skill level.*|yarns?|note)$/i,
    /** Titre sans deux-points ni mise en page : une ligne qui n'est qu'un nom de partie. */
    bare: /^(?:separate\s+(?:the\s+)?body\s+and\s+(?:the\s+)?sleeves|sleeves?|neck\s?band|collar|finishing)$/i,
    /** Etape : (1) « Increase D – Increasing every 4th round… ». */
    step: /^((?:increase|decrease|shaping|part|section|step)\s+[A-Z\d])\s*[–—-]\s+\S[^.:]*$/i,
    listed: /^(?:abbrev|materials?|supplies|yarns?|tools?|needles?)/i,
    noTitle: /\b(?:follows|following|note|repeat|rep|times|sizes?)\b/i,
  },
  fr: {
    /** « En commençant par un rang endroit, tricoter 6 rangs… » : (1) endroit, (2) la suite. */
    beginWith: /^(?:en\s+)?commen(?:cer|cez|[çc]ant)\s+par\s+un\s+(?:rang|rg)\s+(?:sur\s+l['’]|[àa]\s+l['’]|de\s+m(?:ailles|\.)\s+)?(?:(end(?:roit)?)|env(?:ers)?)\b\.?\s*,\s*(?:et\s+)?(.*)$/i,
    cut: new RegExp(String.raw`(?<=[.:)])\s+(?=${HEAD_FR})|(?<=[.)])\s+(?=(?:r[ée]p[ée]t(?:er|ez)\s+(?:les|ces|le)\s|ces\s+\d+\s+(?:rangs|rgs|tours)\s+forment\b|(?:casser|couper)\s+(?:le\s+fil\b|[A-Z]\s*\.)|continue[rz]\b|poursuiv(?:re|ez)\b|rabatt(?:re|ez)\s+(?!\d)|(?:coudre|cousez|rentrer|rentrez)\b))`, 'gi'),
    repLast: /^r[ée]p(?:[ée]t(?:er|ez)|\.)?\s+(?:(?:les|ces)\s+(?:(\w+)\s+)?(?:derniers\s+)?|(?:le|ce)\s+(?:dernier\s+)?)(rangs?|rgs?|tours?|tr)\b(?!\s+\d)\s*(.*)$/i,
    times: /\b(\w+)\s+(?:autres\s+)?fois\b/gi,
    more: /\bencore\b|\bde plus\b|\bautres\b/i,
    toCount: /\bjusqu['’](?:à|a)\s+(?:(?:ce\s+qu['’]il\s+(?:ne\s+)?(?:reste|y\s+ait)|obtenir|avoir)\s+(?:plus\s+que\s+)?)?(\d+)\s+(?:m\b|mailles)/i,
    endSide: /\b(?:termin\w+|finir|finissant)\s+(?:par|sur|après)\s+un\s+(?:rang|rg)\s+(?:sur\s+l['’])?(endroit|envers)\b/i,
    from: /\b(?:depuis|après|à partir de)\s+(?:les?\s+|la\s+|l['’])?(?!d[ée]but|montage)([\p{L} ]+?)\s*(?:$|[,.—–])/iu,
    even: /^(?:continuer|continuez|tricoter|tricotez|travailler|travaillez|poursuivre|poursuivez)\b.*\b(?:tout\s+droit|droit|c[ôo]tes\s+(?:comme|telles)\s+[ée]tablies?|sans\s+(?:augment|diminu|aug|dim)\w*)(?=$|[\s.,])/i,
    andAgain: /\bpuis\s+r[ée]p[ée]t/i,
    rowCount: /\b(\d+)\s+(?:rangs?|rgs?|tours?|tr)\b/i,
    inRound: /\ben\s+rond\b|\btours?\b/i,
    eachSide: /^(?:puis\s+)?(aug|dim)(?:ment(?:er|ez)|inu(?:er|ez)|\.)?\s+(?:(?:de\s+)?(\d+|une)\s+(?:m\b\.?|mailles?)\s+)?(?:de|à)\s+chaque\s+(?:c[ôo]té|extr[ée]mit[ée]|bout)s?(?=$|[\s,:.])\s*(.*)$/i,
    nextToo: /\bau\s+(?:rang|rg|tour)\s+suivant\s*,?\s*(?:puis|et)\b/i,
    every: /\btous\s+les\s+(?:(\d+)\s+)?(?:rangs|rgs|tours|tr)\b/i,
    thenEvery: /,?\s*(?:et\s+)?puis\s+(?=tous\s+les\b)/i,
    evenly: /\b(aug|dim)\w*\.?\s+(\d+)\s+(?:m\b\.?|mailles)(?=.*(?:répartie|régulièrement|uniformément))|\b(\d+)\s+(aug|dim)\w*(?=.*(?:répartie|régulièrement|uniformément))/i,
    lastRow: /[,;]?\s*(?:et\s+)?(?:en\s+)?(?<!\p{L})(aug|dim)\p{L}*\.?\s+(?:de\s+)?(\d+)\s*(?:m(?!\p{L})\.?|mailles)[^,;\d]*?\s(?:au|dans\s+le|sur\s+le)\s+dernier\s+(?:rang|rg|tour)(?!\p{L})\.?(?:\s*[—–=(-]+\s*(\d+)\s*(?:m(?!\p{L})\.?|mailles)\s*\)?)?/iu,
    knitted: /^(?:tricoter|tricotez)\s+\d+\s+(?:rangs?|rgs?|tours?)\b/i,
    changes: /(?<!\p{L})(?:aug|dim)(?:m|inu|ment)?\p{L}*/iu,
    evenlyWs: /\benvers\b/i,
    fromCastOn: /\bdepuis\s+le\s+(?:rang\s+de\s+)?montage\b/i,
    evenlyRow: /\b(?:rangs?|tours?)\b/i,
    purl: /\bà l['’]envers\b/i,
    held: /^(?:repren(?:dre|ez)|remett(?:re|ez))\s+(?:sur\s+l['’]aiguille\s+)?(?:les\s+)?(?:(\d+)\s+)?(?:m\b\.?|mailles)\s+(?:.*?\s)?(?:en\s+attente|laiss[ée]es\s+en\s+attente)\b/i,
    pickMore: /^(?:puis\s+)?relev(?:er|ez)\s+(\d+)\s+(?:m\b\.?|mailles)\b/i,
    markBetween: /^plac(?:er|ez)\s+(?:un\s+)?(?:marqueur|rep[èe]re)\s+entre\s+les\s+(\d+)\s+(?:m\b\.?|mailles)\s+relev[ée]es\b/i,
    spread: /^r[ée]parti(?:r|ssez)\b.*\baiguilles?\b/i,
    joinRound: /^(?:mont(?:er|ez)\s+(\d+)\s+(?:m\b\.?|mailles).*?)?\b(?:joindre|joignez|fermer|fermez)\b.*\ben\s+rond\b/i,
    another: /^(?:proc[ée]d(?:er|ez)|fai(?:re|tes)|tricot(?:er|ez)|r[ée]alis(?:er|ez))\b.*(?:deuxi[èe]me|seconde|2e|2[èe]me|autre)\s+manche\b/i,
    howTo: /^(?:pour\s+(?:effectuer|r[ée]aliser|faire)\s+(?:ces|des|les|une)\s+(?:aug|dim)|fai(?:re|tes)\s+de\s+même\s+entre)/i,
    pending: /\b(?:r[ée]alis|fais)\w*\s+(?:2|deux)\s+(aug|dim)\w*\.?\s+tous\s+les\s+(\d+)\s+(?:rangs|rgs|tours|tr)\b/i,
    settled: /^(?:continue[rz]|poursuiv\w+)\b.*\b(?:aug|dim)\w*\.?\s+(\d+)\s+fois\b/i,
    ahead: /^(?:effectu|tricot|travaill|fai|r[ée]alis)\w*\s+(\d+)\s+r[ée]p[ée]titions?\s+d(?:es|u)\s+(?:rangs?|rgs?|tours?)\s+(\d+)(?:\s*(?:et|à|-|–)\s*(\d+))?\s*:?\s*$/i,
    count: /(\d+)\s*(?:m\b|mailles?)?/i,
    sleeve: /\bmanche/i,
    mark: /^(?:pm|plac(?:er|ez)\s+(?:un\s+)?(?:marqueur|rep[èe]re))$/i,
    roundStart: /^plac(?:er|ez)\s+(?:un\s+)?(?:marqueur|rep[èe]re)\b.*\bd[ée]but\s+(?:du|de\s+chaque)\s+tour\b/i,
    boSides: /\brabatt(?:re|ez)\s+(\d+)\s+(?:m\b\.?|mailles)\s+de\s+chaque\s+c[ôo]t[ée]\s+du\s+corps\b/i,
    boAround: /^rabatt(?:re|ez)\s+(\d+)\s+(?:m\b\.?|mailles)\s+avant\s+(?:le\s+(?:marqueur|rep[èe]re)|le\s+d[ée]but\s+du\s+tour)(?:\s+de\s+mailles?)?\s+et\s+(\d+)\s+(?:m\b\.?\s*|mailles\s+)?apr[èe]s\b/i,
    these: /^(?:r[ée]alis|fai|continu|r[ée]p[ée]t)\w*\s+(?:ces|les)\s+(?:aug|dim)\w*\.?\s.*\bjusqu/i,
    nameless: /^(?:instructions?|explications?|r[ée]alisation.*|patron.*|mod[èe]le|diagrammes?|c[ôo]tes)$/i,
    about: /^(?:fils?|couleurs?|tailles?|dimensions?|mesures?|aiguilles?.*|mercerie|[ée]chantillon|remarques?)$/i,
    bare: /^(?:s[ée]par(?:er|ation)\s+(?:du\s+|le\s+)?corps\s+et\s+(?:des\s+|les\s+)?manches|manches?|bordure\s+d['’]encolure|encolure|finitions?)$/i,
    step: /^((?:augmentations?|diminutions?|partie|[ée]tape)\s+[A-Z\d])\s*[–—-]\s+\S[^.:]*$/i,
    listed: /^(?:abr[ée]v|mat[ée]riel|fournitures|laine|fils?|aiguilles?)/i,
    noTitle: /\b(?:suit|suivante?|note|r[ée]p[ée]ter|fois|tailles?)\b/i,
  },
} as const;

/** Point ou marqueur en tete d'un morceau, dans les patrons qui separent les points par des « . ». */
export const DOTTED = /\.(\*+)?\s+(?=(?:\*+\s*|[([]\s*)*(?:(?:k|p|knit|purl)\b(?!\s+\d+\s+(?:rows?|rnds?|rounds?))|[kp]\d|sl\b|slip\b|[spr]m\b|ssk\b|skp\b|yo\b|m1|k?fb\b|c\d+[bf]\b|psso\b|sk2p\b|remove\s+marker|place\s+marker|cast\s+on\s+\d|hold\s+\d|rep(?:eat)?\s+from\s+\*))/gi;

/** Formes d'un rang ramenees a celles que lit `read.ts`. */
export const ROW_FORMS: Record<'en' | 'fr', [RegExp, string][]> = {
  en: [
    [/\b(rnd|round|row|time|st)\(s\)/gi, '$1s'],
    [/\buntil(\d)/gi, 'until $1'],
    [/(?<=:\s*)(knit|purl)\s+all\s+(?:sts|stitches)(?=\s*(?:[.,]|$))/gi, '$1'],
    [/(?<=:\s*)rep(?:eat)?\s+(row|rnd|round)\s+(\d+)(?=\.?\s*$)/gi, 'as $1 $2'],
    // « *(P1.K1) 3times. Sl1K. K2tog. psso »
    [/\b([kp]\d+)\.(?=[kp]\d)/gi, '$1. '],
    [/\b(\d+)times\b/gi, '$1 times'],
    [/\b([kp])(\d+)below\b/gi, '$1$2 below'],
    [/\bsl\s?1\s?k?\s*[.,]\s*k2tog\s*[.,]\s*psso\b/gi, 'sk2p'],
    [/\bw\/t\b/gi, 'w&t'],
    // marqueurs nommes : « place MA », « k to 6 sts before BOR »
    [/\b(?:to|until)\s+(?:the\s+)?(?:BOR|EOR)\b/g, 'to end'],
    [/\b(?:to|until)\s+(\d+)\s+(?:sts?|stitch(?:es)?)\s+before\s+(?:the\s+)?(?:BOR|EOR|end)\b/g, 'to last $1 sts'],
    [/\bplace\s+(?:a\s+)?side\s+marker\b/gi, 'place marker'],
    [/\b([kp]\s?\d+)\s+(?:sts|stitches)\s+to\s+end\b/gi, '$1'],
    [/\b(place|remove|slip|sl)\s+(?:marker\s+[A-D]|M[A-D])\b/g, '$1 marker'],
    [/\b(to|before)\s+(?:marker\s+[A-D]|M[A-D])\b/g, '$1 marker'],
    [/\bto\s+the\s+last\s+(\d+\s+(?:sts|stitches))\b(?!\s+(?:on|of))/gi, 'to last $1'],
    // « to the last 0 st(s), k0 st(s) » dans cette taille ; « rep from * to the last st. », sans rien apres : toutes les mailles
    [/\bto\s+(?:the\s+)?last\s+0\s+sts?\s*,\s*[kp]\s?0(?:\s+sts?)?/gi, 'to end'],
    [/\bto\s+the\s+last\s+st(?:itch)?(?=\s*(?:\.|$))/gi, 'to end'],
    [/\bto\s+the\s+last\s+st(?:itch)?\b(?!\s+(?:on|of|before))/gi, 'to last 1 st'],
    [/\b([kp]\s?\d+)\s+(?:back|front|sleeve|body)\s+(?:sts|stitches)\b/gi, '$1'],
    [/\bkfbl\b/gi, 'kfb'],
    // « SS, K2, YO-2x, K2tog, K » : notations des bordures de chale
    [/(?<=[:,]\s*)ss(?=\s*,)/gi, 'sl1'],
    [/\b(yo|k2tog|ssk|p2tog)\s*-\s*(\d+)\s*x\b/gi, '[$1] $2 times'],
    [/(?<=,\s*)(?<st>[kp])(?=\s*(?:[,;]|$))/gi, '$<st>1'],
    [/\b(rep(?:eat)?\s+from\s*\*)\s*rep(?:eat)?\s+from\s*\*/gi, '$1'],
    [/\bfrom\*/gi, 'from *'],
    [/\bbo(\d+)\b/gi, 'bo $1'],
    [/\b(to|until)\s+(?:the\s+)?first\s+marker\b/gi, '$1 marker'],
    [/\b(?:to|until)\s+(\d+)\s+(?:sts?|stitch(?:es)?)\s+from\s+(?:m|marker)\b/gi, 'to $1 sts before marker'],
    [/\b(?:to|until)\s+(\d+)\s+(?:sts?|stitch(?:es)?)\s+from\s+(?:the\s+)?end\b(?:\s+of\s+(?:the\s+)?(?:row|rnd|round))?/gi, 'to last $1 sts'],
    [/\b(?:to|until)\s+(?:the\s+)?end\s+of\s+(?:the\s+)?(?:row|rnd|round)\b/gi, 'to end'],
    [/\b(?:to|until)\s+(?:the\s+)?last\s+st(?:itch)?\s+before\s+(?:the\s+)?marker\b/gi, 'to 1 st before marker'],
    [/\b(?:slip|place|put|sl)\s+(?:the\s+)?(?:next\s+)?(\d+)\s+(?:sleeve\s+)?(?:sts?|stitches)\s+(?:on|onto|to|on\s+to)\s+(?:(?:a|the)\s+(?:second\s+|2nd\s+|separate\s+)?|another\s+)?(?:(?:length|piece)\s+of\s+)?(?:(?:spare|waste|scrap|contrast\w*)\s+(?:yarn|needle|thread)|(?:st(?:itch)?\s+)?holders?)(?:\s*\([^)]*\))?/gi, 'hold $1 sts'],
    [/[.,]?\s*pm\s+between\s+(?:the\s+)?last\s+\d+\s+cast[\s-]on\s+sts?[^.,]*/gi, ''],
    [/([\])])\s*[-–]?\s*(\d+)\s*x(?=$|[\s,;.])/gi, '$1 $2 times'],
    [/\b(?:do|work)\s+(\d+)\s+times\s*:\s*(\*+)\s*(.+?)\s*\2/gi, '[$3] $1 times'],
    [/\*\s*\[([^\]]*)\]\s*[-–;,]?\s*(rep(?:eat)?\s+from\s+\*)/gi, '*$1; $2'],
    [/\*\s*[-–]\s*(rep(?:eat)?\s+from)/gi, '*; $1'],
    [/(rep(?:eat)?\s+from\s+\*)\s*,\s*end(?:ing)?(?:\s+with)?\s+(?=\S)/gi, '$1 to *, end with '],
    [/(rep(?:eat)?\s+from\s+\*)\s*\.?\s*$/gi, '$1 to end'],
    [/[,;]\s*(?:then\s+)?end(?:ing)?(?:\s+with)?\s+(?=[kp]\s?\d)/gi, ', '],
    [/\bas\s+(\d+)(?:st|nd|rd|th)\s+(row|rnd|round)\b/gi, 'as $2 $1'],
  ],
  fr: [
    [/\btric\b\.?/gi, 'tricoter'],
    [/\btricoter\s+(endroit|envers)\s+(jusqu|toutes)/gi, 'm. $1 $2'],
    [/\btricoter\s+(endroit|envers)\s+(\d+)\s+m(?:ailles?)?\b/gi, '$2 m. $1'],
    [/\btricoter\s+(\d+)(?=\s*(?:[,.]|$))/gi, '$1 m. end.'],
    [/\baug(?:mentation)?\.?\s+barr[ée]e(?:\s*\([^)]*\))?/gi, 'kfb'],
    [/\bjusqu['’]à\s+(\d+)\s+m(?:ailles?)?\s+(?:du|de)\s+(?:m|marqueur)(?![\p{L}])/giu, 'jusqu\'à $1 m. avant le marqueur'],
    [/\b(?:gliss(?:er|ez)|plac(?:er|ez)|mett(?:re|ez))\s+les\s+(\d+)\s+m(?:ailles)?\.?(?:\s+suivantes)?\s+(?:de\s+la\s+manche\s+)?en\s+attente\b[^,.]*/gi, '$1 m. en attente'],
    [/\b(?:effectu(?:er|ez)|fai(?:re|tes)|tricoter)\s+(\d+)\s+fois\s*:\s*(\*+)\s*(.+?)\s*\2/gi, '[$3] $1 fois'],
    [/([\])])\s*[-–]?\s*(\d+)\s*x(?=$|[\s,;.])/gi, '$1 $2 fois'],
    [/(r[ée]p(?:[ée]t(?:er|ez)|\.)?\s+de\s+\*\s+à\s+\*)\s*\.?\s*$/gi, '$1 jusqu\'à la fin'],
    [/\bcomme\s+(?:le|au)\s+(\d+)\s*(?:er|re|e|ème)\s+(rang|rg|tour)\b/gi, 'comme le $2 $1'],
  ],
};
