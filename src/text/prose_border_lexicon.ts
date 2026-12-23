// Tournures d'une bordure tricotee avec les mailles d'un ouvrage (`prose_border.ts`), par langue.

export const BORDER = {
  en: {
    /** « CO 10 sts at the end of the shawl » : (1) ouvrage. */
    start: /\b(?:co|cast\s+on)\s+\d+\s+(?:sts?|stitches)\b.*\bat\s+(?:the\s+)?end\s+of\s+(?:the\s+)?(shawl|body|scarf|blanket|wrap|stole|cowl)\b/i,
    /** « Knit 11 sts » : (1) mailles. */
    setUp: /^(?:k|knit)\s*(\d+)\s*(?:sts?|stitches)?\s*\.?$/i,
    /** « Continue to work edge until all sts are bound off. » */
    allOff: /^(?:continue|repeat|rep|work)\b.*\buntil\s+all\s+(?:of\s+)?(?:the\s+)?(?:\w+\s+)?(?:sts|stitches)\b.*\b(?:bound\s+off|worked|used)\b/i,
    /** Titre qui annonce la bordure : seul le reste la nomme. */
    prepare: /^(?:prepare\s+(?:for|the)|begin|start)\s+(?:the\s+)?/i,
  },
  fr: {
    start: /\bmont(?:er|ez)\s+\d+\s*(?:m\b\.?|mailles\b).*\b(?:à\s+la\s+fin|au\s+bout|à\s+l['’]extr[ée]mit[ée])\s+(?:du|de\s+la|de\s+l['’])\s*(châle|corps|[ée]charpe|couverture|[ée]tole)/i,
    setUp: /^(?:tricote[rz]\s+)?(\d+)\s*(?:m\b\.?|mailles)\s*(?:end\b\.?|[àa]\s+l['’]endroit|endroit)?\s*\.?$/i,
    allOff: /^(?:continue[rz]|r[ée]p[ée]te[rz]|tricote[rz])\b.*\bjusqu['’][àa]\s+ce\s+que\s+toutes\s+les\s+(?:m\b\.?|mailles)\b.*\b(?:rabattues|tricot[ée]es|prises)/i,
    prepare: /^(?:pr[ée]paration\s+de|d[ée]but\s+de|commencer)\s+(?:la\s+|l['’])?/i,
  },
} as const;
