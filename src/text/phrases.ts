// Traductions donnees par l'utilisateur pour les phrases que les regles ne lisent pas, retenues d'un patron a l'autre.
// Une phrase est reconnue mot pour mot, ou avec d'autres nombres (autre taille, autre patron) : ceux de la traduction
// suivent alors, et le resultat est a verifier.

import type { Lang } from './lexicon.ts';

export interface Phrase {
  lang: Lang;
  /** Phrase du patron, dans la taille lue. */
  source: string;
  /** Ce qu'elle veut dire, dans la langue du patron ; une instruction par ligne ; vide : pas une instruction. */
  text: string;
}

export interface Match {
  phrase: Phrase;
  /** Traduction, avec les nombres de la phrase trouvee. */
  text: string;
  /** Nombres remplaces, « 34 → 36 » ; vide si la phrase est la meme. */
  changed: string[];
  /** Nombres differents qui ne figurent pas dans la traduction : elle en depend peut-etre. */
  unused: string[];
}

/** Modeles montres a l'utilisateur ; un test verifie qu'ils se lisent. */
export const PHRASE_EXAMPLES: Record<Lang, string[]> = {
  en: ['Cast on 34 sts.', 'Row 1 (RS): k2, m1l, k to end.', 'Row 2 (WS): p to end.', 'Rep rows 1-2 5 more times.', 'Bind off all sts.'],
  fr: ['Monter 34 m.', 'Rang 1 (end.) : 2 m. end., 1 augm. g., m. end. jusqu\'à la fin.', 'Rang 2 (env.) : m. env. jusqu\'à la fin.',
    'Répéter les rangs 1 à 2 encore 5 fois.', 'Rabattre toutes les m.'],
};

/** Nombre isole ; celui d'une abreviation (« k2tog », « sl1wyif ») en fait partie. */
const NUMBER = /(?<!\d|\d[.,]|\p{L}(?=\d+\p{L}))\d+(?:[.,]\d+)?/gu;

function normal(s: string): string {
  return s.normalize('NFC').replace(/[’‘]/g, '\'').replace(/[“”″]/g, '"').replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim().toLowerCase();
}

export function samePhrase(a: Phrase, b: Phrase): boolean {
  return a.lang === b.lang && normal(a.source) === normal(b.source);
}

function numbers(s: string): string[] {
  return s.match(NUMBER) ?? [];
}

/** Traduction d'une phrase : la meme de preference, sinon la derniere retenue qui n'en differe que par les nombres. */
export function findPhrase(phrases: readonly Phrase[], lang: Lang, source: string): Match | undefined {
  const wanted = normal(source);
  const same = phrases.find((p) => p.lang === lang && normal(p.source) === wanted);
  if (same) return { phrase: same, text: same.text, changed: [], unused: [] };
  const shape = wanted.replace(NUMBER, '#');
  const now = numbers(wanted);
  if (now.length === 0) return undefined;
  for (const phrase of [...phrases].reverse()) {
    const known = normal(phrase.source);
    if (phrase.lang !== lang || known.replace(NUMBER, '#') !== shape) continue;
    const to = new Map<string, string>();
    // Un meme nombre devenu deux nombres differents : impossible de savoir lequel suit la traduction
    if (!numbers(known).every((n, i) => {
      const v = now[i] as string;
      if (to.has(n) && to.get(n) !== v) return false;
      to.set(n, v);
      return true;
    })) continue;
    const used = new Set(numbers(phrase.text));
    const moved = [...to].filter(([a, b]) => a !== b);
    return { phrase, text: phrase.text.replace(NUMBER, (n) => to.get(n) ?? n),
      changed: moved.filter(([a]) => used.has(a)).map(([a, b]) => `${a} → ${b}`),
      unused: moved.filter(([a]) => !used.has(a)).map(([, b]) => b) };
  }
  return undefined;
}

const FORMAT = 'mailleur-ami-traductions';

export function writePhrases(phrases: readonly Phrase[]): string {
  return `${JSON.stringify({ format: FORMAT, version: 1, phrases }, null, 2)}\n`;
}

/** Traductions d'un fichier ; absent si ce n'en est pas un. */
export function readPhrases(json: string): Phrase[] | undefined {
  let v: unknown;
  try {
    v = JSON.parse(json);
  } catch {
    return undefined;
  }
  const o = v as { format?: unknown; phrases?: unknown } | null;
  if (typeof o !== 'object' || o?.format !== FORMAT || !Array.isArray(o.phrases)) return undefined;
  return (o.phrases as Partial<Phrase>[]).filter((p): p is Phrase => (p?.lang === 'fr' || p?.lang === 'en')
    && typeof p.source === 'string' && typeof p.text === 'string').map(({ lang, source, text }) => ({ lang, source, text }));
}
