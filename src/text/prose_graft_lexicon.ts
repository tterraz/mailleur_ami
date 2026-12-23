// Tournures du grafting (`prose_graft.ts`), par langue.

export const GRAFT = {
  en: {
    /** Mailles assemblees une a une, a l'aiguille a laine. */
    graft: /\bgraft(?:ed|ing)?\b|\bkitchener\b/i,
    /** Pas un ordre : note, explication, renvoi a une video. */
    aside: /\b(?:see|video|tutorial|instructions?\s+(?:for|on)|if you|optional|do not|don't)\b/i,
    /** Pointe, haut d'une moufle, mailles restantes de l'ouvrage. */
    open: /\b(?:toes?|tips?|top|closed|remaining|live|rem|(?:all|the)\s+(?:the\s+)?(?:sts|stitches)|(?:sts|stitches)\s+(?:together|tog)|together)\b/i,
    /** Autres pieces : epaules, dessous de bras. */
    elsewhere: /\b(?:shoulders?|underarms?|armpits?|sleeves?|body|border|collar|heel|edging|band)\b/i,
    /** Les deux bouts d'une piece. */
    ends: /\bcast(?:[- ]?on)?\s*(?:edge|sts|stitches|end|row)\b|\bprovisional\b|\b(?:both|two|2)\s+ends\b|\bends\s+(?:together|tog)\b|\bbeginning\s+(?:to|and)\s+(?:the\s+)?end\b/i,
    provisional: /\bprovisional(?:ly)?\b/i,
    /** Mailles reparties sur deux aiguilles. */
    divide: /^(?:distribute|divide|arrange|place|put|slip|split)\b.*\b(?:2|two)\s+(?:\w+\s+)?(?:needles?|dpns?)\b/i,
    /** « K to LSP. » : (1) repere. */
    toMark: /^(?:k|knit|work)\s+to\s+(\w+)\.?$/i,
    /** Gestes du grafting, etape par etape. */
    step: /^(?:\d+[.)]\s*)?(?:insert|thread|break|cut|hold|repeat\s+steps?)\b.*(?:\bneedles?\b|\bdn\b|\byarn\b|\bgrafted\b)/i,
    method: 'provisional',
  },
  fr: {
    graft: /\bgraft(?:er|ez|ing)\b|\bgreff(?:er|ez|age)\b|\bmailles?\s+[àa]\s+mailles?\b/iu,
    aside: /\b(?:voir|vid[ée]o|tutoriel|explications?|si\s+vous|facultatif|ne\s+pas)\b/iu,
    open: /\b(?:pointe|bout|haut|sommet|restantes?|rest|toutes\s+les\s+(?:m\b|mailles)|les\s+(?:m\b\.?|mailles)|ensemble)\b/iu,
    elsewhere: /(?<!\p{L})(?:[ée]paules?|bras|aisselles?|manches?|corps|bordures?|col|talon|bandes?)(?!\p{L})/iu,
    ends: /\bmontage\b|\bprovisoire\b|\b(?:deux|2)\s+(?:bouts|extr[ée]mit[ée]s)(?!\p{L})|\bd[ée]but\s+(?:et|avec|[àa])\s+(?:la\s+)?fin\b/iu,
    provisional: /\bprovisoire\b/i,
    divide: /^(?:r[ée]parti(?:r|ssez)|divise[rz]|place[rz]|gliss(?:er|ez)|mett(?:re|ez))(?!\p{L}).*\b(?:2|deux)\s+aig(?:uilles?)?\b/iu,
    toMark: /^(?:tricote[rz]|m\.?\s*end\.?)\s+jusqu['’](?:au|[àa])\s+(\w+)\.?$/iu,
    step: /^(?:\d+[.)]\s*)?(?:piquer|enfiler|couper|tenir|r[ée]p[ée]ter\s+les\s+[ée]tapes)(?!\p{L}).*(?:\baiguilles?\b|\baig\b|\bfil\b|\bgreff)/iu,
    method: 'montage provisoire',
  },
} as const;
