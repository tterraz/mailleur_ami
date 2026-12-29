// Technique des couleurs que dit un patron publie : l'intarsia, une pelote par plage, ou le jacquard, fils tendus derriere. Le patron
// la nomme, ou la decrit : « use a separate ball for each block of colour », « 1 peloton par motif ».

import { isItemRepeat, isRepeat } from '../model/pattern.ts';
import type { Item, Piece, RowBlock } from '../model/pattern.ts';
import { key } from './lexicon.ts';
import type { Lang } from './lexicon.ts';

interface Words {
  /** Ce que le patron ecarte : « do not use the Fair Isle method », « instead of intarsia ». */
  not: RegExp;
  /** Pas de fil derriere : de l'intarsia ; a chercher avant `stranded`, dont elle a les mots. */
  noFloat: RegExp;
  intarsia: RegExp;
  /** Une pelote par plage ; pas « separate balls » seul : les deux cotes d'une encolure se tricotent aussi avec deux pelotes. */
  separate: RegExp;
  stranded: RegExp;
}

const WORDS: Record<Lang, Words> = {
  en: {
    not: /\b(?:not|never|instead\s+of|rather\s+than|without)\s+(?:(?!intarsia|fair)\w+\s+){0,4}(?:intarsia|fair\s*-?\s*isle|stranded)\b/gi,
    noFloat: /\b(?:do\s+not|don['’]t|never|without|rather\s+than|instead\s+of)\s+(?:carry(?:ing)?|strand(?:ing)?|float(?:ing)?)\b[^.;]*\b(?:across|behind|back|wrong\s+side|ws)\b/i,
    intarsia: /\bintarsia\b/i,
    separate: /\b(?:separate|different|individual|small|own)\s+(?:\w+\s+)?(?:balls?|bobbins?|butterfl(?:y|ies)|lengths?|strands?)\b[^.;]*\beach\s+(?:\w+\s+){0,2}(?:areas?|blocks?|sections?|motifs?|patch(?:es)?|shapes?|vertical\s+stripes?)\b/i,
    stranded: /\bfair\s*-?\s*isle\b|\bstranded\b|\b(?:carry(?:ing)?|strand(?:ing)?)\b[^.;]*\b(?:across|behind|back|wrong\s+side|ws)\b/i,
  },
  fr: {
    not: /\b(?:pas|jamais|au\s+lieu|plut[ôo]t\s+que|sans)\s+(?:(?!intarsia|fair)[\p{L}'’]+\s+){0,4}(?:[ld]['’])?(?:intarsia|fair\s*-?\s*isle)(?![\p{L}])/giu,
    noFloat: /(?:\bne\s+pas|\bsans|\bne\s+jamais)\s+(?:(?:faire|laisser)\s+)?(?:passer|tendre|courir|flotter|porter)\b[^.;]*\b(?:derri[èe]re|envers|dos)\b/i,
    intarsia: /\bintarsia\b/i,
    separate: /\b(?:pelotes?|pelotons?|bobines?|canettes?)\s+(?:(?:s[ée]par[ée]e?s?|diff[ée]rente?s?)\s+)?(?:par|pour|[àa])\s+(?:chaque\s+)?(?:motif|plage|bloc|zone|partie|surface|bande\s+verticale)/i,
    stranded: /\bfair\s*-?\s*isle\b|\bjacquard\s+norv[ée]gien\b|\bfils?\s+(?:flottants?|tendus?)\b|\btiss(?:er|ez)\s+les\s+fils\b/i,
  },
};

export type ColourWork = 'intarsia' | 'stranded';

/** Techniques dites par une phrase. */
export function saidTechniques(sentence: string, lang: Lang): ReadonlySet<ColourWork> {
  const w = WORDS[lang];
  const none = w.noFloat.test(sentence);
  const s = sentence.replace(w.not, ' ').replace(w.noFloat, ' ');
  return new Set<ColourWork>([...(none || w.intarsia.test(s) || w.separate.test(s) ? ['intarsia' as const] : []), ...(w.stranded.test(s) ? ['stranded' as const] : [])]);
}

/** Techniques dites par un patron : dans la section d'une piece, par son nom (`key`), et partout ailleurs (« »). */
export function techniques(lines: readonly string[], lang: Lang, pieces: ReadonlySet<string>): Map<string, Set<ColourWork>> {
  const out = new Map<string, Set<ColourWork>>();
  let at = '';
  for (const line of lines) {
    const title = /^###\s+(.+?)\s*:?$/.exec(line)?.[1];
    if (title !== undefined) at = pieces.has(key(title)) ? key(title) : '';
    for (const s of line.split(/(?<=[.!?;])\s+/)) {
      for (const t of saidTechniques(s, lang)) out.set(at, (out.get(at) ?? new Set()).add(t));
    }
  }
  return out;
}

/** Un rang au moins a deux couleurs. */
export function isColoured(piece: Piece, rows: readonly RowBlock[]): boolean {
  return rows.some((b) => {
    if (isRepeat(b)) return isColoured(piece, b.repeat);
    const usual = b.yarn ?? piece.yarn;
    const yarns = (items: readonly Item[]): (string | undefined)[] => items.flatMap((i) => (isItemRepeat(i) ? yarns(i.rep) : [i.yarn ?? usual]));
    return new Set(yarns(b.row)).size > 1;
  });
}
