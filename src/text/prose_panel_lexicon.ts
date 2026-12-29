// Tournures des panneaux et des diagrammes ecrits rang par rang (`prose_panel.ts`), par langue.

export const PANEL = {
  en: {
    /** Titre d'un panneau : (1) nom, (2) mailles, ou (3) multiple et (4) reste. */
    head: /^((?:[\w'-]+ ){0,4}(?:panel|pat(?:tern)?|cables?|chart|motif)(?: \w+)?)\s*(?::\s*|\((?=[^():]*\)\.?$))(?:(?:(?:panel\s+)?of|(?:worked\s+)?over)\s+(\d+)\s+(?:sts?|stitches)\b|mult(?:iple)?\.?\s+of\s+(\d+)\s+(?:sts?\s+|stitches\s+)?(?:plus|\+)\s*(\d+))/i,
    /** Titre d'un diagramme ecrit rang par rang : (1) nom. */
    chart: /^(?:written\s+)?instructions\s+(?:for|of)\s+(?:the\s+)?(.*\bchart\b.*?)\s*:?$/i,
    /** Titre d'un diagramme lu dans une image du PDF (`src/pdf/`) : (1) nom. */
    drawn: /^###\s+drawn\s+chart\s*:\s*(.+)$/i,
    /** Teintes des jacquards lus dans des images : (1) « C1 #a09f92, C2 #17707f ». */
    colours: /^###\s+chart\s+colours\s*:\s*(C1\s.+)$/i,
    /** Fin d'un panneau : ses rangs se repetent. */
    again: /^rep(?:eat)?\s+(?:rows?|rnds?|rounds?)\s+1\s*(?:-|–|to)\s*(\d+)\s+(?:for|to form)\b|^these\s+(\d+)\s+(?:rows|rnds|rounds)\s+form\b/i,
    /** Rang egal a un autre : (1) numero. */
    same: /^(?:(?:work\s+)?(?:the\s+)?(?:same\s+as|as)\s+(?:for\s+)?|rep(?:eat)?\s+)(?:row|rnd|round)\s+(\d+)\.?$/i,
    /** Croisement nomme par le patron : (1) nom, (2) mailles en attente, (3) devant ou derriere, (4, 5) points, (6, 7) points de l'aiguille auxiliaire. */
    cross: /^(?:[\w ]*\()?([A-Z0-9/]{2,8})\)?\s*(?:over\s+\d+\s+(?:sts?|stitches))?\s*[:–=-]\s*(?:sl|slip)\s+(?:next\s+)?(\d+)\s+(?:sts?\s+|stitches\s+)?(?:on)?to\s+(?:a\s+)?(?:cn|cable needle)[ ,]+(?:and\s+)?(?:hold\s+)?(?:(?:in|to|at)\s+)?(?:the\s+)?(front|back)\b[^;,.]*[;,.]\s*(k|p)\s*(\d+)\b.*?\b(k|p)\s*(\d+)\s+(?:sts?\s+)?from\s+(?:the\s+)?(?:cn|cable needle)\b/i,
    front: /front/i,
    /** Panneau tricote dans un rang : (1) rang, (2) nom, (3) mailles. */
    cite: /^(?:then\s+)?work\s+(?:(?:row|rnd|round)\s+(\d+)\s+of\s+)?(?:the\s+)?(.+?)\s+(?:over|across|on)\s+(?:the\s+)?(?:cent(?:er|re)|next|middle|following)?\s*(\d+)\s*(?:sts?|stitches)$/i,
    ignored: /^(?:beg\w*|start\w*)\s+at\b/i,
    lead: /^(?:then|end(?:ing)?(?:\s+with)?)\s+/i,
    edge: /\bedge\b|\bselvedge\b/i,
    /** Mots du nom d'un panneau qui ne le distinguent pas. */
    filler: /\b(?:panels?|pats?|patterns?|charts?|cables?|the|st|stitch)\b/gi,
    rowRef: /(?<=(?:^|[,[(;])\s*)(?:row|rnd|round)\s+(\d+)(?=\s*(?:$|[\],);.]))/gi,
    /** Repetition de rangs qui citent un diagramme : (1) premier, (2) dernier, (3) fois. */
    replay: /^rep(?:eat)?\s+(?:[\w ]+?\s+)?(?:rows?|rnds?|rounds?)\s+(\d+)\s*(?:-|–|to|and)\s*(\d+)\b.*?\b(\w+)\s+(?:more\s+)?times?\b/i,
    /** Diagramme tricote sur toute la piece : `a` a `b`, ses rangs (tous sinon) ; `name` ; `times`, fois. */
    run: /^(?:then\s+)?(?:work|knit|rep(?:eat)?)\s+(?:(?:in\s+)?(?:rows?|rnds?|rounds?)\s+(?<a>\d+)(?:\s*(?:-|–|to|through)\s*(?<b>\d+))?\s+(?:of|from)\s+)?(?:the\s+)?(?<name>(?:[\w'’-]+\s+){0,4}?chart(?:\s+(?!once|twice)\w{1,2})?)(?:,?\s+(?:a\s+total\s+of\s+)?(?:(?<times>once|twice)|(?<many>\w+)\s+(?:more\s+)?times?))?\.?$/i,
    /** Rang d'augmentations ou de diminutions a tricoter dans les motifs : (1) lisiere, (2) point. */
    shaped: /^k\s*(\d+),\s*(make 1|m1|inc 1|dec 1|k2tog|ssk|skp|p2tog)\b[^,]*,\s*work\s+(?:[\w ]+?\s+)?to\s+(?:the\s+)?last\s+\d+\s+(?:sts?|stitches),\s*(?:make 1|m1|inc 1|dec 1|k2tog|ssk|skp|p2tog)\b[^,]*,\s*(?:end\s+)?k\s*\d+/i,
    inc: /^(?:make|m1|inc)/i,
    /** Rang modifie repete : (1) rangs droits d'abord, (2) tous les n rangs, (3) fois en tout. */
    repShaped: /\bwork\s+even\s+(?:in\s+pats?\s+)?for\s+(\d+)\s+(?:more\s+)?rows?,\s*then\s+rep(?:eat)?\s+(?:inc|dec)\s+row\s+(?:on\s+)?(?:the\s+)?next\s+row\s+and\s+every\s+(\d+)(?:st|nd|rd|th)\s+row\b.*?\btotal\s+of\s+(\d+)\b/i,
    /** Piece copiee : (1) son nom. */
    sameAs: /^(?:work|knit|make)\s+(?:the\s+)?(?:same\s+)?as\s+(?:for\s+)?(?:the\s+)?([\w ]+?)\s+until\b/i,
    rib: /\brib/i,
  },
  fr: {
    head: /^((?:[\p{L}'’-]+ ){0,4}?(?:panneau|motif|torsades?|diagramme)(?: [\p{L}\d'’ -]+?)?)\s*(?::\s*|\((?=[^():]*\)\.?$))(?:(?:panneau\s+)?(?:sur|de)\s+(\d+)\s+m(?:ailles)?\b|multiple\s+de\s+(\d+)\s*(?:m(?:ailles)?\.?\s*)?(?:plus|\+)\s*(\d+))/iu,
    chart: /^(?:explications|instructions)\s+(?:[ée]crites\s+)?(?:du|pour\s+le)\s+(diagramme\b.*?)\s*:?$/i,
    drawn: /^###\s+diagramme\s+dessin[ée]\s*:\s*(.+)$/i,
    colours: /^###\s+couleurs\s+des\s+diagrammes\s*:\s*(C1\s.+)$/i,
    again: /^r[ée]p[ée]t(?:er|ez)\s+(?:les\s+)?(?:rangs|rgs|tours)\s+1\s*(?:-|–|à)\s*(\d+)\s+pour\b|^ces\s+(\d+)\s+(?:rangs|rgs|tours)\s+forment\b/i,
    same: /^(?:(?:tricoter\s+)?comme\s+(?:le|au)|r[ée]p[ée]ter\s+le)\s+(?:rang|rg|tour)\s+(\d+)\.?$/i,
    cross: /^(?:[\p{L} ]*\()?([\p{Lu}\d/]{2,8})\)?\s*(?:sur\s+\d+\s+m(?:ailles)?\.?)?\s*[:–=-]\s*gliss(?:er|ez)\s+(\d+)\s+m(?:ailles)?\.?\s+sur\s+(?:une?\s+|l['’])?aig(?:uille)?\.?\s+(?:à\s+torsades?|auxiliaire)[ ,]+(?:et\s+)?(?:(?:tenir|laisser|placer)\s+)?(devant|derri[èe]re)\b[^;,.]*[;,.]\s*(?:tricoter\s+)?()(\d+)\s+m\S*\s+end.*?()(\d+)\s+m\S*\s+(?:end\S*\s+)?de\s+l['’]aig/iu,
    front: /devant/i,
    cite: /^(?:puis\s+)?(?:tricoter|travailler|tric\.)\s+(?:(?:le\s+)?(?:rang|rg|tour)\s+(\d+)\s+(?:du|de\s+la|de\s+l['’]|des)\s*)?(.+?)\s+sur\s+les\s+(\d+)\s*m(?:ailles)?\.?(?:\s+(?:centrales|suivantes|du\s+(?:milieu|centre)))?$/i,
    ignored: /^commencer\s+(?:à|au)\b/i,
    lead: /^(?:puis|terminer\s+par|finir\s+par)\s+/i,
    edge: /\blisi[èe]re/i,
    filler: /\b(?:panneaux?|motifs?|torsades?|diagrammes?|points?|du|de|des|la|le|les)\b/gi,
    rowRef: /(?<=(?:^|[,[(;])\s*)(?:rang|rg|tour)\s+(\d+)(?=\s*(?:$|[\],);.]))/gi,
    replay: /^r[ée]p[ée]t(?:er|ez)\s+(?:les\s+)?(?:rangs|rgs|tours)\s+(\d+)\s*(?:-|–|à|et)\s*(\d+)\b.*?\b(\w+)\s+fois\b/i,
    run: /^(?:puis\s+)?(?:tricot|travaill|r[ée]p[ée]t)(?:er|ez)\s+(?:les?\s+)?(?:(?:rangs?|rgs?|tours?)\s+(?<a>\d+)(?:\s*(?:-|–|à)\s*(?<b>\d+))?\s+du\s+)?(?<name>diagramme(?:\s+(?!\w+\s+fois)[\p{L}\d'’-]+){0,4}?)(?:,?\s+(?:(?<times>une\s+seule\s+fois)|(?<many>\p{L}+|\d+)\s+(?:autres\s+)?fois)(?:\s+en\s+tout)?)?\.?$/iu,
    shaped: /^(\d+)\s*m\.?\s*end\w*\.?,\s*(1\s*aug\w*|2\s*m\.?\s*ens\w*)[^,]*,\s*(?:continuer|tricoter)\b[^,]*?jusqu['’]aux\s+\d+\s+derni[èe]res\s+m(?:ailles)?\.?,\s*(?:1\s*aug|2\s*m\.?\s*ens)[^,]*,\s*(?:terminer\s+par\s+)?\d+\s*m\.?\s*end/i,
    inc: /aug/i,
    repShaped: /\bcontinuer\s+droit\s+(?:pendant\s+)?(\d+)\s+(?:rangs?|rgs?),\s*puis\s+r[ée]p[ée]ter\s+le\s+rang\s+(?:d['’]augmentations?|de\s+diminutions?)\s+au\s+(?:rang|rg)\s+suivant\s+et\s+tous\s+les\s+(\d+)\s+(?:rangs|rgs)\b.*?\b(\d+)\s+fois\s+en\s+tout\b/i,
    sameAs: /^(?:tricot(?:er|ez)|travaill(?:er|ez)|fai(?:re|tes))\s+comme\s+(?:le|la|l['’])\s*([\p{L} ]+?)\s+jusqu/iu,
    rib: /\bc[ôo]tes/i,
  },
} as const;
