// Tournures des longueurs que le patron laisse au choix, et des mesures d'un chale.

import { LENGTH } from './prose_lexicon.ts';

const L = `${LENGTH.source.replace('(', '(?:').replace(/\((?!\?)/g, '(?:')}`;

export interface LengthWords {
  /** « until sock is 1” less than total desired length » : (1) reste a tricoter apres, (2) partie. */
  chosen: RegExp;
  sleeve: RegExp;
  leg: RegExp;
  foot: RegExp;
  /** « until work measures 7” total », dans la jambe d'une autre version : (1). */
  whole: RegExp;
  /** « until 53” across » : l'envergure. */
  across: RegExp;
  /** `n` rangs de plus, comme les precedents. */
  even: (n: number, round: boolean) => string;
}

export const LENGTHS: Record<'en' | 'fr', LengthWords> = {
  en: {
    chosen: new RegExp(String.raw`^(?:(?:then\s+)?(?:work|knit|cont\w*)\s+(?:even\s+|straight\s+)?)?until\s+(?:(?:the\s+)?(?:sock|leg|foot|sleeve|body|piece|work|it)\s+(?:is|measures)\s+)?(?:(?:about\s+)?(${L})\s+(?:less|shorter)\s+than\s+)?(?:the\s+|your\s+)?(?:total\s+)?desired\s+(?:(sleeve|leg|foot|body)\s+)?length(?:\s+of\s+(?:the\s+)?(?:finished\s+)?(?:sleeve|leg|foot|body))?$`, 'i'),
    sleeve: /\bsleeve/i,
    leg: /\b(?:leg|ankle|cuff)\b/i,
    foot: /\b(?:foot|sole)\b/i,
    whole: new RegExp(String.raw`\buntil\s+(?:the\s+)?(?:work|leg|sock|piece)\s+measures\s+(${L})\s+total\b`, 'i'),
    across: new RegExp(String.raw`\buntil\s+(?:(?:the\s+)?(?:shawl|piece|work|it)\s+(?:is|measures)\s+)?(${L})\s+(?:across|wide)\b`, 'i'),
    even: (n, round) => `Work even for ${n} ${round ? 'rounds' : 'rows'}.`,
  },
  fr: {
    chosen: new RegExp(String.raw`^(?:(?:puis\s+)?(?:tricot|continu|travaill)\w*\s+(?:tout\s+)?(?:droit\s+)?)?jusqu['’]à\s+(?:ce\s+que\s+(?:la\s+|le\s+|l['’])?(?:chaussette|jambe|pied|manche|corps|ouvrage|pi[èe]ce|travail)\s+mesure\s+)?(?:(?:environ\s+)?(${L})\s+de\s+moins\s+que\s+)?la\s+longueur\s+(?:totale\s+)?(?:(?:de\s+la\s+|de\s+|du\s+)(manche|jambe|pied|corps)\s+)?(?:d[ée]sir[ée]e|souhait[ée]e|voulue)(?:\s+(?:de\s+la|du)\s+(?:manche|jambe|pied|corps))?$`, 'i'),
    sleeve: /\bmanche/i,
    leg: /\b(?:jambe|cheville|tige)/i,
    foot: /\b(?:pied|semelle)/i,
    whole: new RegExp(String.raw`\bjusqu['’]à\s+ce\s+que\s+(?:la\s+|le\s+|l['’])?(?:ouvrage|jambe|travail)\s+mesure\s+(${L})\s+(?:au|en)\s+(?:total|tout)`, 'i'),
    across: new RegExp(String.raw`\bjusqu['’]à\s+(?:ce\s+que\s+(?:le\s+ch[âa]le|l['’]ouvrage)\s+mesure\s+)?(${L})\s+(?:d['’]envergure|de\s+large)`, 'i'),
    even: (n, round) => `Tricoter ${n} ${round ? 'tours' : 'rangs'} droit.`,
  },
};

/** Longueur de manche sous le bras, en cm, par taille de femme nommee par des lettres (memes valeurs que les pulls de base). */
export const SLEEVE_CM: Readonly<Record<string, number>> = {
  XS: 42, S: 43, M: 43, L: 44.5, XL: 44.5, '2XL': 45.5, '3XL': 45.5, '4XL': 47, '5XL': 47,
};
