// Tournures du col chale en rangs raccourcis (`prose_shawl.ts`), par langue.

import type { Lang } from './lexicon.ts';

export interface ShawlWords {
  /** Rangs raccourcis annonces avant d'etre decrits : (1) la suite. */
  ahead: RegExp;
  /** Mailles relevees depuis la pointe du V : multiple de (1), plus (2). */
  pick: RegExp;
  /** Un des deux premiers rangs : (1) cote du tricot, (2) point, (3) epaule ou il tourne. */
  toShoulder: RegExp;
  /** (1) rangs raccourcis de l'epaule a la pointe. */
  spread: RegExp;
  /** Mailles de plus a chaque rang : de (1) a (2). */
  beyond: RegExp;
  /** Hauteur sur toutes les mailles : (1) cm, a (2) cm. */
  height: RegExp;
  /** Rabattage, et (1) couture des bords libres. */
  off: RegExp;
  sewn: RegExp;
  /** Rabattage extensible. */
  stretchy: RegExp;
  right: RegExp;
  wrongSide: RegExp;
  /** Cotes 2/2 decalees d'une maille d'un cote a l'autre. */
  mock: RegExp;
}

const ABOUT = String.raw`(?:(?:approximately|approx\.?|about|around)\s+)?`;
const MA = String.raw`m(?:ailles?)?(?!\p{L})\.?`;
const JUSQUA = String.raw`jusqu['’](?:au|[àa](?:\s+la)?)`;

export const SHAWL: Record<Lang, ShawlWords> = {
  en: {
    ahead: new RegExp(String.raw`^(?:work|make)\s+${ABOUT}\d+\s+short\s+rows\s+(?:between|from)\s+the\s+shoulders?\s+(?:and|to)\s+the\s+(?:tip|point|bottom)\b[^:]*(?::\s*(.*))?$`, 'is'),
    pick: /^pick\s+up\s+(?:and\s+knit\s+)?a\s+multiple\s+of\s+(\d+)\s*(?:\+|plus)\s*(\d+)\s+st(?:s|itch(?:es)?)\b.*\b(?:tip|point|bottom)\b.*\bback\s+and\s+forth\b/is,
    toShoulder: /^\(?(rs|ws)\)?\s*:\s*(?:work|knit)\s+(.+?)\s+to\s+(?:the\s+)?(?:top\s+of\s+(?:the\s+)?)?(right|left)\s+shoulder\b.*\bturn\b/is,
    spread: new RegExp(String.raw`^(?:then\s*,?\s*)?(?:continue|cont|work|make)\b.*?(\d+)\s+(?:more\s+)?short\s+rows\b.*\bshoulders?\b.*\b(?:tip|point|bottom)\b`, 'is'),
    beyond: /\b(\d+)\s*(?:to|-|–)\s*(\d+)\s+st(?:s|itch(?:es)?)\s+(?:after|beyond|past)\b/i,
    height: /^(?:then\s*,?\s*)?(?:continue|cont|work)\s+(?:even\s+)?(?:during|for)\s+(\d+(?:\.\d+)?)(?:\s*(?:to|-|–)\s*(\d+(?:\.\d+)?))?\s*cm\b/i,
    off: /^(?:cast|bind)\s+off\b/i,
    sewn: /\bsew\b.*\bfree\s+(?:edges|ends)\b.*\bV\b/is,
    stretchy: /\bjssbo\b|\bstretchy\b/i,
    right: /right/i,
    wrongSide: /ws/i,
    mock: /\bmock\b.*\brib|\bmistake\s+rib|\b(?:english\s+mock|mock\s+english)\b/i,
  },
  fr: {
    ahead: /^(?:effectue[rz]?|tricote[rz]?|fai(?:re|tes|t))\s+(?:environ\s+)?\d+\s+rangs\s+raccourcis\s+entre\s+l(?:['’]|es\s+)[ée]paules?\s+et\s+(?:la\s+pointe|le\s+bas)(?!\p{L})[^:]*(?::\s*(.*))?$/isu,
    pick: new RegExp(String.raw`^(?:repren(?:dre|ez)|relev(?:er|ez))\s+un\s+multiple\s+de\s+(?:de\s+)?(\d+)\s*(?:\+|plus)\s*(\d+)\s*${MA}.*\b(?:pointe|bas)\b.*\baller[\s-]+retour`, 'isu'),
    toShoulder: new RegExp(String.raw`^\(?(end|env)[^:]*:\s*tricote[rz]\s+(.+?)\s+${JUSQUA}\s+(?:sommet\s+de\s+|haut\s+de\s+)?l?['’]?[ée]paule\s+(droite|gauche)(?!\p{L}).*\btourne[rz]\b`, 'isu'),
    spread: /^(?:puis\s+|ensuite\s*,?\s*)?(?:poursui|continu|tricot|effectu)\p{L}*(?!\p{L}).*?(\d+)\s+rangs\s+raccourcis(?!\p{L}).*(?<!\p{L})[ée]paules?(?!\p{L}).*\b(?:pointe|bas)\b/isu,
    beyond: new RegExp(String.raw`\b(\d+)\s*(?:[àa]|-|–)\s*(\d+)\s*${MA}\s+(?:apr[èe]s|plus\s+loin|au-del[àa])`, 'iu'),
    height: /^(?:puis\s+|ensuite\s*,?\s*)?(?:poursui|continu)\p{L}*\s+(?:tout\s+droit\s+)?(?:pendant|sur)\s+(\d+(?:[.,]\d+)?)(?:\s*(?:[àa]|-|–)\s*(\d+(?:[.,]\d+)?))?\s*cm\b/iu,
    off: /^rabatt(?:re|ez)\b/i,
    sewn: /\bcou(?:dre|sez)\b.*\bbords\s+libres\b.*\bV\b/is,
    stretchy: /\bjssbo\b|\b(?:extensible|[ée]lastique)/i,
    right: /droite/i,
    wrongSide: /env/i,
    mock: /\bfausses?\s+c[ôo]tes\b/i,
  },
};
