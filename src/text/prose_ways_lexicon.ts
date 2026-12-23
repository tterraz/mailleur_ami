// Tournures qui annoncent une autre facon de faire (`prose_ways.ts`), par langue.

import type { Lang } from './lexicon.ts';

export interface WayWords {
  /** Debut du passage : (1) nom de cette facon. */
  way: RegExp;
  /** De meme, sans le mot « version » : seulement apres une bordure d'encolure. */
  shawl: RegExp;
  /** Mot qui n'est plus du nom. */
  stop: RegExp;
  /** Entre le nom et l'instruction qui le suit. */
  glue: RegExp;
  /** Tricoter davantage : le passage s'ajoute au texte principal, il ne le remplace pas. */
  adds: RegExp;
  /** Une piece commence. */
  starts: RegExp;
  neck: RegExp;
}

export const WAYS: Record<Lang, WayWords> = {
  en: {
    way: /^(?:for\s+an?|to\s+(?:make|work|knit)\s+(?:an?|the))\s+((?:[\w-]+\s+){0,3}(?:variant|version))\b/i,
    shawl: /^to\s+(?:make|work|knit)\s+(?:an?|the)\s+(shawl(?:\s+collar)?)\b/i,
    stop: /^$/,
    glue: /^[\s,:]*(?:you\s+|we\s+)?/i,
    adds: /\b(?:more|additional|extra)\b(?!\s+times)/i,
    starts: /\b(?:cast\s+on|co|pick\s+up)\b/i,
    neck: /\bneck/i,
  },
  fr: {
    way: /^pour\s+(?:une|(?:r[ée]aliser|faire|tricoter)\s+(?:une|la))\s+((?:variante|version)(?!\p{L})(?:\s+[\p{L}'’-]+){0,3})/iu,
    shawl: /^pour\s+(?:r[ée]aliser|faire|tricoter)\s+(?:un|le)\s+(col\s+ch[âa]le)(?!\p{L})/iu,
    stop: /^(?:on|vous|il|elle|en|avec|jusqu.*|pendant|sur|(?:tricot|travaill|r[ée]alis|effectu|poursui|mont|rabatt|r[ée]p[ée]t|continu|diminu|augment|relev|repren|plac|commenc)\p{L}*)$/iu,
    glue: /^[\s,:]*(?:on\s+|vous\s+)?/i,
    adds: /\b(?:de|en)\s+plus\b|\bsuppl[ée]mentaire/iu,
    starts: /(?<!\p{L})(?:mont(?:er|ez)|relev(?:er|ez)|repren(?:dre|ez))\b.*\bm(?:ailles?\b|\.)/iu,
    neck: /\bencolure|\bcol\b/i,
  },
};
