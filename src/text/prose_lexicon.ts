// Tournures des patrons publies : tables de la lecture par regles (`prose.ts`), par langue.

import type { Lang } from './lexicon.ts';

export const NUM = String.raw`\d+(?:[.,]\d+)?`;
/** Longueur : nombre et unite. */
export const LENGTH = new RegExp(String.raw`(${NUM})\s*(cm|mm|inch(?:es)?|in\b|["”″])`, 'i');

export const PROSE = {
  en: {
    gauge: /^(?:gauge|tension)\s*:/i,
    /** Grosseurs de fil, une parenthese chacune. */
    weights: /^(?:yarn )?weights?\s*:\s*((?:\([^()]+\)\s*){2,})$/i,
    row: /(\d+)\s*(?:rows|rnds|rounds)/i,
    stitch: /(\d+(?:[.,]\d+)?)\s*(?:sts?|stitches)/i,
    /** Sections sans instruction de tricot. */
    about: /^(?:abbreviations?|materials?|size guide|about\b.*|notes?|finishing|grafting|gauge|needles?|yarn|buttonholes?)\s*:?$/i,
    drop: [/,?\s*slipping\s+(?:all\s+|the\s+)?markers(?:\s+as\s+you\s+(?:come\s+to|go)(?:\s+them)?)?/gi, /\s*\(\d+\s+sts?\s+(?:inc|dec)(?:reased)?\.?\)/gi,
      /\bin\s+(?:rnds|rounds|rows)\s+of\s+(?=[kp]\s?\d[^.]*\brib)/i, /\s*\((?:see|find) (?:the )?video[^)]*\)/gi, /\s*\(you can find[^)]*\)/gi, /,?\s*or (?:to|until) (?:the )?desired length/gi, /\s*–\s*or to the desired length/gi],
    castOn: /^(?:(?:using|with)\b.*?)?(?:join (?:a )?new yarn and )?(?:cast on|co)\s+(\d+)\b(.*)$/i,
    pickUp: /\bpick(?:ing)? up and knit(?:ting)?\s+(\d+)\s*(?:sts|stitches)\b(?!\s+(?:in|for)\s+(?:each|every))/i,
    count: /(?:there (?:are|will be) (?:now )?(?:a total of )?|^\(?|(?:=|\s[–—-]+)\s*)(\d+)\s*(?:[\w-]+ )?(?:sts?|stitches)(?:\s+(?:remain(?:ing)?|total|left|on (?:the|your) needles?)\b|\.?$|\))/i,
    approx: /\bapprox/i,
    bindOff: /^(?:bind|cast) off\b(?!\s+\d)|^bo\b(?!\s*\d)/i,
    offSome: /\b(?:bind|cast) off\s+(?:the\s+)?(?:(?:first|next|last|cent(?:er|re))\s+)?\d+/i,
    closed: /\b(?:break|cut) the (?:working )?yarn|\b(?:bind|cast) off\b(?! using.*as follows)/i,
    keep: /\bdo not (?:break|cut)|\b(?:join (?:a )?new yarn|before (?:binding|casting) off)/i,
    round: /\b(?:work(?:ed|ing)?|join|knit)\b.*\bin the round\b|\bdivide\b.*\b(?:onto|on|over|between)\s+(?:3|4|three|four)\s+(?:\w+\s+)?(?:needles?|dpns?)\b/i,
    stockinette: /\b(?:stockinette|stocking stitch|st st)\b/i,
    garter: /\bgarter\b/i,
    rib: /\brib(?:bing)?\b/i,
    ribKP: /\bk\s*(\d+)\s*,\s*p\s*(\d+)/i,
    twisted: /\btwisted\b|\btbl\b/i,
    until: /\buntil\b/i,
    /** Longueur comptee depuis le debut du motif, pas depuis le montage. */
    section: /\b(?:rib(?:bing)?|border|cuff|edge|hem|section)\s+(?:is|measures|meas\b)/i,
    unknown: /\bless than\b|\bdesired\b/i,
    meanwhile: /\bat the same time\b/i,
    /** Rangs modifies en meme temps : tous les (1) rangs, (2) fois, (3) ce qu'on y fait. */
    every: /\bevery (\d+)(?:st|nd|rd|th)? (?:rows?|rounds?|rnds?)\b.*?\b(\d+) times\b,?\s*(?:as follows\s*:)\s*(.*)$/i,
    /** Debut d'un tel rang : (1) mailles comme au rang ordinaire, (2) la suite. */
    asSet: /^work (\d+) sts (?:according to pattern|in pattern|as set|as established),\s*(.*)$/i,
    /** Mailles d'une piece deja tricotee, dans un rang qui en reunit : (1) debut, (2) piece, (3) suite. */
    across: /^(.*?)\bacross (?:the )?(.+?)(?: sts| stitches)?(?: and (.*))?$/i,
    knit: /\b(?:knit|k)\b/i,
    purl: /\b(?:purl|p)\b/i,
    rowEnd: /\bto (?:the )?end(?: of (?:the )?row)?\b/i,
    toLast: 'to last # sts',
    /** Mailles montees au milieu d'un rang, avec la facon de les monter. */
    castOnIn: /\bcast on (\d+) (?:new )?(?:sts?|stitches)\b[^,.]*/gi,
    castOnAs: 'cast on $1 sts',
    /** Une maille de moins, n'importe ou dans le dernier rang : (1) cote. */
    loseOne: /\blast (ws|rs) row\b.*\b2 sts together\b.*\brandom\b/i,
    verb: /^(?:\*?\s*(?:k|p|knit|purl|work|cast|bind|slip|sl|repeat|rep|continue|dec|decrease|inc|increase|pick up|place|join|bo|co|cont|turn|begin|start|end|insert|with|on the|rs facing|rejoin|distribute|hold|sew|weave)\b|[kp]\d)/i,
  },
  fr: {
    gauge: /^[ée]chantillon\s*:|^un carr[ée] de\b/i,
    weights: /^(?:grosseurs?|[ée]paisseurs?)(?: de fil)?\s*:\s*((?:\([^()]+\)\s*){2,})$/i,
    row: /(\d+)\s*(?:rangs|rgs|tours)/i,
    stitch: /(\d+(?:[.,]\d+)?)\s*(?:m\b\.?|mailles)/i,
    about: /^(?:abr[ée]viations?|mat[ée]riel|fournitures|guide des tailles|les augmentations et les diminutions|notes?|finitions?|laine|aiguilles?|boutonni[èe]res?)\s*:?$/i,
    drop: [/\ben\s+tours\s+de\s+(?=c[ôo]tes)/i, /\s*\(voir (?:la )?vid[ée]o[^)]*\)/gi, /\s+ou (?:à |jusqu['’]à )?la longueur désirée/gi, /\s+à partir du rang de montage(?: du dos)?/gi],
    castOn: /^(?:(?:avec|en utilisant)\b.*?)?(?:joignez un nouveau fil et |commenc(?:er|ez) par )?mont(?:er|ez)\s+(\d+)\b(.*)$/i,
    pickUp: /\brelev(?:er|ez)\b.*?(?<!ces\s)\b(\d+)\s*(?:m|mailles)\b(?!\.?\s+(?:sur chaque|tous les|toutes les|dans chaque))/i,
    count: /(?:il (?:vous )?reste |vous avez (?:maintenant )?|=\s*|\s[–—-]\s*(?=\d+\s*(?:m|mailles)\.?\)?$))(\d+)\s*(?:m\b\.?|mailles)/i,
    approx: /\benviron\b/i,
    bindOff: /^rabatt(?:re|ez)\b(?!\s+\d)/i,
    offSome: /\brabatt(?:re|ez)\s+(?:(?:les|encore)\s+)?\d+/i,
    closed: /\b(?:cassez|coupez|casser|couper) le fil|\brabatt(?:re|ez)\b/i,
    keep: /\bne (?:cassez|coupez) pas|\bjoignez un nouveau fil|\bavant de rabattre/i,
    round: /\ben rond\b|\br[ée]parti\p{L}*\b.*\bsur\s+(?:3|4|trois|quatre)\s+aig/iu,
    stockinette: /\bjersey\b/i,
    garter: /\bpoint mousse\b/i,
    rib: /\bc[ôo]tes\b/i,
    ribKP: /(\d+)\s*m(?:ailles?)?\.?\s*end\w*\.?\s*,\s*(\d+)\s*m(?:ailles?)?\.?\s*env/i,
    twisted: /\btorses?\b/i,
    until: /\bjusqu/i,
    section: /\b(?:c[ôo]tes|bordure|section|partie)\b.*\bmesure(?:nt)?/i,
    unknown: /\bde moins que\b|\bdésirée\b/i,
    meanwhile: /\ben m[êe]me temps\b/i,
    every: /\btous les (\d+) (?:rangs|tours)\b\s*,?\s*(\d+) fois(?: en tout)?\s*,?\s*comme suit\s*:\s*(.*)$/i,
    asSet: /^travaille[rz] (\d+) m (?:selon le motif|comme établi),\s*(.*)$/i,
    across: /^(.*?)\bles (?:m|mailles) (?:du |de la |de l['’]|des )(.+?)(?: et (.*))?$/i,
    knit: /\bm(?:ailles?)? end/i,
    purl: /\bm(?:ailles?)? env/i,
    rowEnd: /\bjusqu['’]à la fin(?: du rang)?/i,
    toLast: 'jusqu\'aux # dernières m',
    castOnIn: /\bmont(?:er|ez) (\d+) (?:m|mailles)\b[^,.(]*/gi,
    castOnAs: 'monter $1 m.',
    loseOne: /\bdernier rang (envers|endroit)\b.*\b2 m(?:ailles)? ensemble\b.*\bhasard\b/i,
    verb: /^(?:\*?\s*(?:tricot|travaill|r[ée]alis|effectu|poursuiv|finiss|mont|rabatt|gliss|r[ée]p[ée]t|continu|diminu|augment|relev|plac|joign|joindre|tourn|commenc|termin|assembl|du côté|au rang|au rg|à \d)|\d+\s*m\b)/i,
  },
} as const;

/** Tournures des chaussettes (`prose_heel.ts`). */
export const HEEL = {
  en: {
    /** Partie a plat sur (1) mailles. */
    flat: /\bworked flat\b.*?\b(?:across|within|over)\s+(?:the\s+)?(?:next\s+)?(\d+)\b/i,
    /** Mailles tricotees avant elle. */
    ahead: /^(?:k|knit)\s*(\d+)\s*(?:sts|stitches)?\.?$/i,
    finalRepeat: /\bfinal (?:two )?(?:row )?repeats? will end (?:at|with)\b/i,
    lastRow: /^for the (?:final|last) repeat of row \w+\s*:\s*(.*)$/i,
    rejoin: /^rejoin (?:with )?the (?:instep|held|remaining)\b.*\bin the round\b/i,
    /** (1) mailles relevees au bord (2) du talon, puis (3) mailles du talon. */
    pickEdge: /^pick up and knit (\d+)(?: sts| stitches)?\b.*?\b(left|right) (?:side|edge) of (?:the )?heel(?: flap)?\b(?:.*?\bthen knit (\d+)\b.*?\bheel\b)?/i,
    instep: /^(?:k|knit)\s+(?:across )?(?:the )?(\d+)(?:\s+instep)?(?: sts| stitches)?\.?$/i,
    /** Repere, et son nom (1). */
    mark: /^(?:pm\b|place (?:a )?marker\b)(?:.*\((\w+)\))?/i,
    roundStart: /\bbeginning[- ]of[- ](?:the[- ])?round\b.*\bnow\b/i,
    startName: /^bor$/i,
    marker: 'marker',
    workTo: /\bwork to\b/gi,
    knitTo: 'k to',
    onNeedle: /\bto (?:the )?(last (?:\d+ )?sts?) on (?:the )?needle\b/i,
    onNeedleAs: 'to $1',
    perNeedle: /\b(\d+) sts on each needle\b/i,
    footLength: /\bfoot length\b\s*:?\s*((?:\d+(?:\.\d+)?\s*(?:cm|["”″])\s*,?\s*)+)/i,
    /** (1) de moins que la longueur voulue, (2) de la semelle. */
    shorter: /\b(?:measures|is)\s+(\d+(?:\.\d+)?\s*(?:cm|["”″]))\s+less than (?:the )?(?:total )?desired length(?: of the (?:finished )?(sole|foot))?/i,
    measures: 'measures',
    noKnit: /^distribute\b/i,
  },
  fr: {
    flat: /(?:^|\s)à plat\b.*?\bsur (?:les )?(\d+)\b/i,
    ahead: /^(?:tricot|travaill)(?:er|ez) (\d+) (?:m|mailles)(?: (?:à l['’])?end(?:roit)?)?\.?$/i,
    finalRepeat: /\bderni[èe]res? r[ée]p[ée]titions?\b.*\btermine(?:nt)?\b/i,
    lastRow: /^(?:pour )?la derni[èe]re r[ée]p[ée]tition du rang \w+\s*:\s*(.*)$/i,
    rejoin: /^repren(?:dre|ez) (?:avec )?les (?:mailles|m\.?) (?:du dessus du pied|en attente|laiss[ée]es)\b.*\ben rond\b/i,
    pickEdge: /^relev(?:er|ez) (\d+) (?:m\b\.?|mailles)\s.*?\b(gauche|droit)\b.*?\btalon\b(?:.*?\bpuis tricot(?:er|ez) (\d+)\b.*?\btalon\b)?/i,
    instep: /^(?:tricot|travaill)(?:er|ez) (?:les )?(\d+) (?:m\b\.?|mailles) (?:du dessus du pied|en attente|laiss[ée]es).*$/i,
    mark: /^plac(?:er|ez) (?:un |1 )?(?:marqueur|rep[èe]re|anneau)\b(?:.*\((\w+)\))?/i,
    roundStart: /\bd[ée]but du tour\b.*\b(?:maintenant|ici|d[ée]sormais)\b/i,
    startName: /^dt$/i,
    marker: 'marqueur',
    workTo: /\b(?:tricoter|travailler|tricotez|travaillez) jusqu['’]/gi,
    knitTo: 'm. end. jusqu\'',
    onNeedle: /(jusqu['’](?:à la dernière m(?:aille)?|aux \d+ dernières m(?:ailles)?)) de l['’]aiguille/i,
    onNeedleAs: '$1',
    perNeedle: /\b(\d+) (?:m\b\.?|mailles) (?:sur|par) (?:chaque )?aiguille\b/i,
    footLength: /\blongueur du pied\b\s*:?\s*((?:\d+(?:,\d+)?\s*(?:cm|["”″])\s*[-,;]?\s*)+)/i,
    shorter: /\bmesure\s+(\d+(?:,\d+)?\s*(?:cm|["”″]))\s+de moins que la longueur (?:totale )?(?:désirée|souhaitée|voulue)(?: (?:de la|du) (semelle|pied))?/i,
    measures: 'mesure',
    noKnit: /^r[ée]parti(?:r|ssez)\b/i,
  },
} as const;

/** Points definis puis cites, hauteurs, bords nommes (`prose_stitches.ts`). */
export const STITCHES = {
  en: {
    section: /^(?:special |pattern )?stitch(?:es)?(?: patterns?| used| guide)?\s*:?$/i,
    /** Nom d'un point. */
    stitchName: /\b(?:stitch|st|pattern|rib(?:bing)?|cable|moss|seed|garter)\b/i,
    multiple: /\bmultiple of (\d+)(?: sts| stitches)?(?:\s*(?:\+|plus)\s*(\d+))?/i,
    exactly: /\b(?:over|across|on) (\d+) (?:sts|stitches)\b/i,
    /** Rang d'un point : (1) en-tete, (2) instructions. */
    defRow: /^((?:rows?|rnds?|rounds?)\s+\d[^:]*):\s*(.*)$/i,
    allOthers: /\b(?:and|&) (?:all|every)(?: other)? (?:even|odd|ws|rs|wrong[- ]side|right[- ]side)\b/i,
    even: /\b(?:even|ws|wrong)\b/i,
    /** (1) rang repris. */
    restart: /^(?:rep(?:eat)?|start again|begin again)\s+from\s+(?:row|rnd|round)\s+(1)\b/i,
    /** Rangs d'un point par bandes : (1) nombre, (2) jersey, (3) fil. */
    bands: /\b(\d+)\s+rows?\s+(?:(reverse\s+(?:stockinette|st\s+st)|stockinette|st\s+st)|colou?r\s+([A-Z]))\b/gi,
    reverse: /\breverse\b/i,
    wrongSide: /\b(?:ws|wrong side)\b/i,
    appear: /^(?:(?:knit|work)\s+(?:all\s+)?(?:the\s+)?(?:sts|stitches)\s+as\s+they\s+(?:appear|present)(?:\s+themselves)?|knit\s+the\s+knits?(?:\s+sts)?(?:,|\s+and)\s+purl\s+the\s+purls?(?:\s+sts)?)\.?$/i,
    /** Nombre impair ou pair de mailles : (1). */
    parity: /\b(odd|even)\s+number\s+of\s+(?:sts|stitches)\b/i,
    odd: /odd/i,
    /** « ending with k2 instead of k1 » : (1) mailles remplacees. */
    instead: /\s+instead\s+of\s+(?:k|p|knit|purl)?\s*(\d+)\b.*$/i,
    /** Un autre rang commence dans le meme paragraphe. */
    nextDef: /(?<=\.)\s+(?=(?:rows?|rnds?|rounds?)\s+\d[^:.]{0,40}:)/i,
    bareRep: /\*[^*]*\*\s*[,;]?\s*(?:repeat|rep)\s+from\s+\*\s+to\s+\*\s*\.?\s*$/i,
    toEnd: 'to end',
    endWith: /^(.*\b(?:repeat|rep)\s+from\s+\*(?:\s+to\s+\*)?),?\s*(?:end(?:ing)?|finish(?:ing)?)\s+(?:the\s+row\s+)?with\s+(.*?)\.?$/i,
    toLast: (n: number): string => `to last ${n} sts`,
    /** Hauteur : (1) longueur, (2) rangs, (3) ce qu'on fait alors. */
    atHeight: /^(?:at|when (?:the )?(?:work|piece|border|hat|\w+) measures)\s+(\d+(?:\.\d+)?\s*(?:cm|in(?:ches)?\b|["”″]))\s*(?:\((\d+) rows\))?[^,]*,\s*(.*)$/i,
    then: /,\s*(?:then\s+)?(?=(?:continue|bind off|cast off|thread|break)\b)/i,
    someRows: /^work\s+(\w+)\s+(?:more\s+)?(?:rows?|rnds?|rounds?)\b(?!\s*:)(?:\s+even\b)?\s*(.*)$/i,
    onSide: /\s*\bon the (?:right|wrong) side(?: of the work)?/i,
    onSts: /\s*\bon the (?:remaining\s+)?(\d+)(?: remaining)? (?:sts|stitches)/i,
    rows: (n: number): string => `Work ${n} rows`,
    goOn: /^(?:work|continue|knit)\b/i,
    goOnWord: 'work',
    /** Un point seul ; « with increases… » annonce des rangs ecrits ensuite. */
    justStitch: /^(?!.*\b(?:with (?:inc|dec)|as follows|every))(?:work|continue|knit)(?:\s+(?:working|even))?(?:\s+(?:in|with))?(?:\s+the)?\s+[\w' -]+\.?$/i,
    gather: /^(?:thread|pull|run) (?:the |a )?(?:yarn|tail|thread)\b.*\b(?:sts|stitches)\b/i,
    longEdge: /^pick up and knit (?<n>\d+)(?: sts| stitches)? along (?:the )?(?<which>one|first|1st|other|second|2nd)?\s*long (?:edge|side) of (?:the )?(?<piece>[\w ]+?)(?: (?:with|using)\b.*)?\.?$/i,
    other: /other|second|2nd/i,
    /** Suite d'une hauteur qui est un rang de points. */
    points: /^(?:\*|\[|k\s*\d|p\s*\d|(?:knit|purl)\s+\d|(?:k2tog|p2tog|ssk)\b).*/i,
    nextRow: 'Next row:',
    noTitle: /^one size$/i,
  },
  fr: {
    section: /^points?(?: (?:employ[ée]s?|utilis[ée]s?|fantaisies?))\s*:?$/i,
    stitchName: /^(?:point|c[ôo]tes?|jersey|torsades?|motif)\b/i,
    multiple: /\b(?:divisible par|multiple de) (\d+)(?: m(?:ailles)?\.?)?(?:\s*(?:\+|plus)\s*(\d+))?/i,
    exactly: /\bsur (\d+) m(?:ailles\b|\.)/i,
    defRow: /^((?:\d+\s*(?:er|[èe]re|[èe]me|e)(?:\s*(?:-|,|et)\s*\d+\s*(?:[èe]me|e))*\s+(?:rangs?|rgs?|tours?)|(?:rangs?|rgs?|tours?)\s+\d)[^:]*):\s*(.*)$/i,
    allOthers: /\bet tous les (?:autres )?(?:rangs|rgs|tours) (?:pairs|impairs|envers|endroit)\b/i,
    even: /\s(?:pairs|envers)\b/i,
    restart: /^repren(?:dre|ez)\s+(?:au|[àa] partir du)\s+(1er|premier|\d+\s*(?:ème|e))\s+(?:rang|rg|tour)\b/i,
    bands: /\b(\d+)\s+(?:rangs?|rgs?)\s+(?:(jersey(?:\s+(?:endroit|envers))?)|couleur\s+([A-Z]))(?!\p{L})/giu,
    reverse: /\bjersey\s+env/i,
    wrongSide: /\benvers\b/i,
    appear: /^(?:(?:tricoter|travailler)\s+)?(?:(?:toutes\s+)?les\s+m(?:ailles)?\.?\s+)?comme\s+(?:les\s+m(?:ailles)?\.?\s+(?:comme\s+)?|elles\s+)?se\s+présentent\.?$/i,
    parity: /\bnombre\s+(?:de\s+m(?:ailles\b|\.)\s*)?(impair|pair)\b/i,
    odd: /impair/i,
    instead: /\s+au\s+lieu\s+(?:de\s+|d['’]\s?)(\d+|une?)\b.*$/i,
    nextDef: /(?<=\.)\s+(?=\d+\s*(?:er|[èe]re|[èe]me|e)(?:\s*(?:-|,|et)\s*\d+\s*(?:[èe]me|e))*\s+(?:rangs?|rgs?|tours?)[^:.]{0,40}:)/i,
    bareRep: /\*[^*]*\*\s*[,;]?\s*r[ée]p(?:[ée]ter|\.)?\s+(?:de\s+)?\*\s+[àa]\s+\*\s*\.?\s*$/i,
    toEnd: 'jusqu\'à la fin',
    endWith: /^(.*\br[ée]p(?:[ée]ter|\.)?\s+(?:de\s+)?\*\s+[àa]\s+\*),?\s*(?:terminer|finir)\s+(?:le\s+(?:rang|rg)\s+)?par\s+(.*?)\.?$/i,
    toLast: (n: number): string => (n === 1 ? 'jusqu\'à la dernière m.' : `jusqu'aux ${n} dernières m.`),
    atHeight: /^[àa]\s+(\d+(?:,\d+)?\s*cm)\s*(?:\((\d+) (?:rangs|rgs|tours)\))?[^,]*,\s*(.*)$/i,
    then: /,\s*(?:puis\s+)?(?=(?:continuer|rabattre|passer|couper)\b)/i,
    someRows: /^(?:tricoter|travailler|faire)\s+(\w+)\s+(?:rangs?|rgs?|tours?)(?![^\s.,]|\s*:)\s*(.*)$/i,
    onSide: /\s*\bsur l['’](?:endroit|envers)(?: du travail)?/i,
    onSts: /\s*\bsur les (\d+) m(?:ailles)?\.?(?: restantes)?/i,
    rows: (n: number): string => `Tricoter ${n} rgs`,
    goOn: /^(?:tricoter|travailler|continuer|poursuivre)(?=\s)/i,
    goOnWord: 'tricoter',
    justStitch: /^(?!.*\b(?:avec (?:des |les )?(?:aug|dim)|comme suit|tous les|toutes les))(?:tricoter|travailler|continuer|poursuivre)(?:\s+(?:en|au|le))?\s+[\p{L}'’ ]+\.?$/iu,
    gather: /^passer (?:un|le) fil dans\b/i,
    longEdge: /^le long (?:d['’]un|du (?<which>\S+)|de l['’](?<which2>autre)) grand côté (?:de la |de l['’]|du )(?<piece>[\p{L} ]+?),\s*relever (?<n>\d+) m(?:ailles)?\b/iu,
    other: /^(?:2|deuxi|second|autre)/i,
    points: /^(?:tricoter\s+)?(?:\*|\[|\d+\s*(?:x\s*\d+\s*)?m\b(?!\S*\s+(?:de|sur)\b)).*/i,
    nextRow: 'Au rg suivant :',
    noTitle: /^taille unique$/i,
  },
} as const;

/** Bordures : i-cord, bande le long d'un devant, boutonnieres (`prose_edges.ts`). */
export const EDGE = {
  en: {
    cordOnEdge: /^cast on (?<cord>\d+) sts?\b.*?\bpick up and knit (?<n>\d+) sts\b.*?\bfurthest to the (?<side>right|left) on the (?<piece>.+?) cast-on edge\b/i,
    right: /^(?:right|droite)$/i,
    /** (1) points d'un passage, (2) mailles a la fin. */
    cordRow: /:\s*\*\s*(.*?),\s*(?:slip|slide) (?:the |these )?sts back (?:on)?to (?:the )?left needle\s*\*,?\s*(?:repeat|rep) from \* to \* until there are (\d+) sts left\b/i,
    passOver: /\bpass the first st(?:itch)? over\b/i,
    fromCord: /\bpick up and knit (\d+) sts\b.*?\balong the i-cord\b/i,
    frontEdge: /\bpick up and knit (?:1|one) st(?:itch)? in each st(?:itch)?\b.*?\balong the front edges?\b/i,
    alongBand: /^rep(?:eat)? rows? (\d+) (?:and|&|to|-) (\d+) .*?\balong the edge\b.*?\buntil there is only (\d+) of the picked[- ]up\b/i,
    holeTitle: /^buttonholes?$/i,
    holeCount: /\b(\d+) buttonholes\b/i,
    holePlace: /^place the bottom (?:stitch )?marker\b/i,
    lastIncrease: /\bin line with the last\b.*\bincrease\b/i,
    armhole: /\b(?:around|along) the armhole\b/i,
    sleeveStart: /^start and end right before\b/i,
    asRow: /^work as row (\d+)\.?$/i,
    newYarnOver: /,?\s*insert the left needle under the strand [^,]*\bto form a new yarn over\b/i,
    holeWords: [
      [/\bslip 1 st(?:itch)? knit-?wise [^,]*, slip (?:the )?yarn over and st(?:itch)? back (?:on)?to (?:the )?left needle and knit them together tbl\b/gi, 'ssk'],
      [/\byarn over\b/gi, 'yo'],
    ] as [RegExp, string][],
    again: /\b(?:work|repeat|rep) from \* to \*(?:\s+(?:a total of\s+)?(\d+) times|\s+to (?:the )?end(?: of (?:the )?row)?)/gi,
    times: (motif: string, n: string): string => `[${motif}] ${n} times`,
    toEnd: (motif: string): string => `*${motif}; rep from * to end`,
  },
  fr: {
    cordOnEdge: /^mont(?:ez|er) (?<cord>\d+) m\b.*?\brelev(?:ez|er)\b.*?(?<n>\d+) m sur les \d+ m les plus à (?<side>droite|gauche) (?:le long )?du rang de montage (?:du |de la |de l['’])(?<piece>[^.(]+?)\s*(?:[.(]|$)/i,
    right: /^(?:right|droite)$/i,
    cordRow: /:\s*\*\s*(.*?),\s*(?:replacez|glissez) les m(?:ailles)? sur l['’]aiguille gauche\s*\*,?\s*(?:r[ée]p[ée]tez|r[ée]p[ée]ter) (?:de )?\* à \* jusqu['’]aux (\d+) dernières m\b/i,
    passOver: /\bpassez la première m\b.*\bpar-dessus\b/i,
    fromCord: /\brelev(?:ez|er)\b.*?(\d+) m le long de la bordure i-cord\b/i,
    frontEdge: /^relev(?:ez|er) (?:1|une) m(?:aille)? sur chaque m(?:aille)?\b.*?\ble long des bords du devant\b/i,
    alongBand: /^r[ée]p[ée]tez les rangs (\d+) (?:et|à) (\d+) .*?\ble long du bord\b.*?\breste (\d+) seule m(?:aille)? relevée/i,
    holeTitle: /^boutonni[èe]res?$/i,
    holeCount: /\b(\d+) (?:marqueurs\b.*\b)?boutonni[èe]res\b/i,
    holePlace: /^placez la (?:1\s*(?:ère|re)|première) boutonnière\b/i,
    lastIncrease: /\bau niveau de la dernière augmentation\b/i,
    armhole: /\b(?:autour|le long) de l['’]emmanchure\b/i,
    sleeveStart: /^placez un marqueur sous l['’]emmanchure\b/i,
    asRow: /^(?:travaillez |tricotez )?comme le (?:rang|rg) (\d+)\.?$/i,
    newYarnOver: /,?\s*avec l['’]aiguille gauche, prenez le brin horizontal [^,]*\bnouveau jeté/i,
    holeWords: [
      [/\bglissez la maille end [^,]*, glissez le jeté [^,]*, replacez [^,]*? sur l['’]aiguille gauche,? et (?:tricotez-les )?ensemble endroit torse/gi, '1 surjet simple'],
    ] as [RegExp, string][],
    again: /(?:\b(?:travaillez|tricotez|r[ée]p[ée]tez) )?\bde \* à \*(?:\s+(\d+) fois|\s+jusqu['’]à la fin(?: du (?:rang|rg))?)/gi,
    times: (motif: string, n: string): string => `[${motif}] ${n} fois`,
    toEnd: (motif: string): string => `*${motif}*, rép. de * à * jusqu'à la fin`,
  },
} as const;

/** Tournures ramenees a celles que lit `read.ts` ; aiguilles retirees (leur longueur n'est pas celle du tricot). */
export const PLAIN: Record<Lang, [RegExp, string | ((all: string, ...groups: string[]) => string)][]> = {
  en: [
    [/(?<!\d)\s-\s+(?=\d+\s*(?:sts|stitches)\b\s*(?:[.;,]|$))/gi, ' – '],
    [/\(\s*right\s+side(?:\s+(?:row|facing))?\s*\)/gi, '(RS)'],
    [/\(\s*wrong\s+side(?:\s+(?:row|facing))?\s*\)/gi, '(WS)'],
    // aiguilles nommees avant ou apres le fil d'un montage
    [/^((?:with|using)\s+[A-Z]{1,3}\b)\s+and\s+(?:a\s+)?(?:set\s+of\s+)?(?:size\s+)?(?:U\.?\s?S\.?\s+)?(?:[^,;]+?\s+)?needles?(?=\s*,\s*(?:cast|co)\b)/i, '$1'],
    [/^(with|using)\s+(?:a\s+)?(?:set\s+of\s+)?(?:size\s+)?(?:U\.?\s?S\.?\s+)?(?:[^,;]+?\s+)?needles?\s+and\s+(?=[A-Z]{1,3}\s*,\s*(?:cast|co)\b)/i, '$1 '],
    [/^change\s+to\s+(?:[^\s,;.]+\s+){1,5}?needles?\s*(?:,\s*(?:and\s+)?|\band\s+)(?=\p{L})/iu, ''],
    [/\s*,?\s*(?:while\s+)?picking\s+up\s+(?:and\s+(?:knitting|purling)\s+)?(?:all\s+)?(?:the\s+)?(?:remaining\s+)?wrap(?:s|ped\s+st\w*)\b[^.,;]*/gi, ''],
    [/^(?=(?:k|knit)\s+to\s+(?:marker\b|M[A-D]\b)\s*,)/, 'Next row: '],
    [/\b(k|knit|p|purl)\s+(\d+)\s+(row|rnd|round)\(s\)/gi, '$1 $2 $3s'],
    [/^next\s*:\s*(?=(?:k|knit|p|purl)\s+\d+\s+(?:rows?|rnds?|rounds?)\b)/i, ''],
    // « k0 » dans cette taille
    [/(?:,\s*[kp]\s?0(?:\s+sts?)?)+(?=\s*(?:[.;)]|$))/gi, ''],
    [/(?<=^|[\s:,(*])[kp]\s?0(?:\s+sts?)?(?!\d|\.\d)\s*,?\s*/gi, ''],
    [/(?<=:\s*)SM\s*,\s*(?=with\s+[A-Z]{1,3}\s*,)/i, ''],
    [/^[Cc]hange\s+to\s+([A-Z]{1,3})\s+and\s+(?=rep(?:eat)?\b)/, 'With $1, '],
    [/\bwork\s+evenly\s+(?=until\b|for\s+\d)/gi, 'work even '],
    [/\b(?:k|knit)\s+(?:every|each|all)\s+rows?\b/gi, 'work in garter st'],
    [/\b(?:k|knit)\s+(?:every|each|all)\s+(?:rnds?|rounds?)\b/gi, 'work in stockinette st'],
    [/\bPU\s+(?=\d)/g, 'pick up and knit '],
    [/\bpick(ing)?\s+up\s+and\s+k\s*(?=\d)/gi, 'pick$1 up and knit '],
    [/\bwork\s+(\d+)\s+(k|p|knit|purl)\s+rows\b/gi, '$2 $1 rows'],
    [/^loosely,?\s+(?=(?:bind|cast)\s+off)/i, ''],
    [/\b(knit|purl|k|p)\s+(\d+)\s+(rows?)\s+across\b/gi, '$1 $2 $3'],
    [/\(\s*k1\s*,\s*p1\s*,\s*k1\s*\)\s*(?:all\s+)?in(?:to)?\s+(?:the\s+)?(?:same|next|1|one)\s+(?:st|stitch)\b/gi, 'kpk in 1 st'],
    [/\s*(?:on|with|using|to)?\s+(?:a\s+)?\d+(?:[.,]\d+)?\s*mm(?:\s*\/\s*\d+(?:(?:,|\s+or|\s+and)\s*\d+)*\s*cm)?(?:\s+(?:circular|double-pointed))?(?:\s+needles?)?/gi, ''],
    [/\bslip (?:the )?beginning of (?:the )?round marker,?\s*/gi, ''],
    [/\bthrough the back loops?(?: \(tbl\))?/gi, 'tbl'],
    [/\s*\(as (?:seen|you)[^)]*\)/gi, ''],
    [/\b((?:knit|purl|k|p)\s*\d+)(?: sts)? until there are \d+ sts left on the needle/gi, '$1'],
    [/\bsl(\d+)wyi([fb])\b/gi, 'sl$1 wyi$2'],
    [/\b(k|p|knit|purl) all sts\b/gi, '$1 to end'],
    [/\b(k|p|knit|purl)\s+(?:across the\s+)?(\d+)\s+(?:instep|heel|sole)\s+sts\b/gi, '$1 $2'],
    [/\bto (\d+) sts? before end\b/gi, 'to last $1 sts'],
    [/\bto (?:the )?last (\d+) sts of (?:the )?(?:round|row)\b/gi, 'to last $1 sts'],
    [/\bto (\d+) sts? before (?:the )?last duplicated st(?:itch)?\b/gi, (_, n = '0') => `to ${Number(n) + 1} sts before gap`],
    [/,\s*ds\s*,/gi, ','], // maille glissee puis doublee, tricotee ensuite comme une seule
    [/\s*\(now working[^)]*\)/gi, ''],
    [/,?\s*do not turn(?: at end of row)?/gi, ''],
    [/,\s*,/g, ','],
  ],
  fr: [
    [/(?<!\d)\s-\s+(?=\d+\s*(?:m\.|m\b|mailles\b)\s*(?:[.;,]|$))/gi, ' – '],
    [/^(?:changer\s+pour|prendre)\s+(?:les\s+|des\s+)?(?:[^\s,;.]+\s+){0,3}?aig(?:uilles?|\.)(?:\s+n°\s*[\d.,]*\d)?\s*(?:,\s*(?:et\s+)?|\bet\s+)(?=\p{L})/iu, ''],
    [/\b(tricoter|tricotez|continuer|continuez)\s+tous\s+les\s+(?:rangs|rgs)\s+(?:à\s+l['’])?end(?:roit|\.)/gi, '$1 au point mousse'],
    [/(?:à\s+l['’])?\bend(?:roit|\.)\s+(?:sur\s+)?tous\s+les\s+(?:rangs|rgs)\b/gi, 'au point mousse'],
    // « 1 m. endroit double (= piquer l'aig. droite… ) »
    [/(\b(?:endroit|envers|end\.|env\.)\s+doubles?)\s*\(\s*=[^)]*\)/gi, '$1'],
    // « 12 m. croisées à droite (= glisser 6 m. … derrière le travail, tricoter les 6 m. suivantes… ) »
    [/\b(\d+) m(?:ailles)?\.? croisées (?:à|vers la) (droite|gauche)(?:\s*\(=?[^)]*?glisser (\d+) m[^)]*?tricoter les (\d+) m[^)]*\))?/gi, (all, n, to, held, next) => {
      const [first, second] = [Number(held ?? Number(n) / 2), Number(next ?? Number(n) / 2)];
      if (first + second !== Number(n) || !Number.isInteger(first)) return all;
      return to === 'droite' ? `tors. ${second}/${first} d.` : `tors. ${first}/${second} g.`;
    }],
    [/\b(3 m(?:ailles)?\.? dans 1 m(?:aille\b|\.))\s*\(=[^)]*endroit[^)]*envers[^)]*endroit[^)]*\)/gi, '$1'],
    [/\btoutes les m(?:ailles)?\.? ensemble (envers|endroit) 2 par 2(?: jusqu['’]à la fin(?: du (?:rang|rg))?)?/gi, (_, st = '') => `2 m. ens. à l'${st.slice(0, 3)}. jusqu'à la fin`],
    [/\s*(?:avec les\s+)?\baig\.\s*n°\s*\d+(?:,\d+)?/gi, ''],
    [/\s*(?:sur|avec)?\s+(?:(?:une|l['’]|des|les)\s*)?(?:aiguilles?\s+)?(?:(?:circulaires?|double-pointe)\s+)?de\s+\d+(?:[.,]\d+)?\s*mm(?:\s*\([^)]*cm\))?/gi, ''],
    [/^(tour \d+\s*:\s*)glissez le marqueur,\s*/gi, '$1'], // debut du tour
    [/\.\s*tournez\.?\s*$/gi, ', tournez'],
    // « *2 m. end., 2 m. env. ; répéter de * jusqu'à la fin » : le second * est sous-entendu
    [/\*\s*([^*;]+?)\s*;\s*r[ée]p(?:[ée]t\p{L}+|\.)?\s+de\s+\*\s+(?=jusqu['’](?:à\s+la\s+fin|aux?\s+(?:\d+\s+)?derni[èe]re?s?\s+m(?:ailles)?\b))/giu, '*$1*, rép. de * à * '],
    [/(?<=^|[\s:,(*])0\s*m(?:ailles?)?\.?\s*(?:end|env)\p{L}*\.?\s*,?\s*/giu, ''], // cette taille n'en a pas
    [/\s*\((?=(?:[^()]*\s){5})[^(),]*(?:\([^()]*\))?\)/g, ''], // explication
    [/\bjusqu['’]aux (\d+) dernières m sur l['’]aiguille(?: gauche)?/gi, 'jusqu\'aux $1 dernières m'],
    // « 2 m ens après les 2 premières m du tour et sjs avant… »
    [/\b(2 m ens) après les (\d+) premières m du (?:tour|rang) et (sjs) avant (?:la dernière m|les (\d+) dernières m) du (?:tour|rang)/gi, (_, dec1, first, dec2, last = '1') => `travaillez ${first} m selon le motif, ${dec1}, m end jusqu'aux ${Number(last) + 2} dernières m, ${dec2}, ${last} m end`],
  ],
};
