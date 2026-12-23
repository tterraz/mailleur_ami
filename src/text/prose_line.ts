// Mise en forme d'un paragraphe ou d'un rang d'un patron publie, avant sa lecture : coupes, en-tetes, separateurs.

import type { Lang } from './lexicon.ts';
import { DOTTED, ROW_FORMS, SHAPE } from './prose_shape_lexicon.ts';

/** Rangs d'une parite, tous pareils : « 2nd and alt rows: Purl. ». */
export interface Alternate {
  parity: number;
  /** Mot du rang (« Row », « Tour ») et ses instructions. */
  word: string;
  text: string;
}

/** Rangs et phrases d'un paragraphe : « …54 sts. 7th row: As 5th row. » en donne deux. */
export function passages(s: string, lang: Lang): string[] {
  // « …end K3 Repeat Lace Section rows 9-16 » : phrase collee au rang sans point
  return s.split(/\s*-+>\s*|\s+(?=Repeat\s+(?:[A-Z]\w+\s+)*rows?\s+\d)/).flatMap((x) => x.split(SHAPE[lang].cut)).map((x) => x.trim()).filter((x) => x !== '');
}

/** Phrases d'un paragraphe ; un point entre parentheses n'en finit pas une (« ribbing (K1. P1) »). */
export function sentences(s: string): string[] {
  const out: string[] = [];
  let depth = 0;
  for (const part of s.split(/(?<=[.!?]\)?)(?<!\bU\.\s?S\.)\s+(?=[\p{Lu}(\d])/u)) {
    if (depth > 0) out.push(`${out.pop() as string} ${part}`);
    else out.push(part);
    depth = Math.max(0, depth + (part.match(/\(/g) ?? []).length - (part.match(/\)/g) ?? []).length);
  }
  return out;
}

/** « *A.** B. Rep from * twice more, then from * to ** once » → « [A, B] 3 times, A » ; de meme en francais. */
function doubleStars(s: string, lang: Lang): string {
  const again = lang === 'en' ? String.raw`rep(?:eat)?\s+from\s+\*\s+` : String.raw`r[ée]p(?:[ée]t(?:er|ez)|\.)?\s+de\s+\*\s+`;
  const to = lang === 'en' ? 'to' : 'à';
  const [n, times] = [String.raw`(once|twice|\w+\s+times|encore\s+\w+\s+fois|\w+\s+fois(?:\s+de\s+plus)?)(?:\s+more)?`, lang === 'en' ? 'times' : 'fois'];
  const body = String.raw`(?<!\*)\*(?!\*)([^*]+)\*\*([^*]*?)[.,;]?\s*`;
  const count = (x: string): number => {
    const word = x.toLowerCase().replace(/\b(?:times|fois|encore|de plus)\b/g, '').trim();
    return { once: 1, twice: 2, une: 1, deux: 2, trois: 3, two: 2, three: 3, four: 4 }[word] ?? Number(word);
  };
  const clean = (x: string): string => x.trim().replace(/^[.,;]\s*|[.,;]\s*$/g, '');
  const both = (a: string, b: string): string => [clean(a), clean(b)].filter((x) => x !== '').join(', ');
  return s
    .replace(new RegExp(`${body}${again}${n},?\\s*(?:then|puis)\\s+(?:from|de)\\s+\\*\\s+${to}\\s+\\*\\*\\s+(?:once|une fois|1 fois)`, 'gi'),
      (all, a: string, b: string, k: string) => (count(k) > 0 ? `[${both(a, b)}] ${count(k) + 1} ${times}, ${clean(a)}` : all))
    .replace(new RegExp(`${body}${again}${to}\\s+\\*\\*\\s+${n}`, 'gi'),
      (all, a: string, b: string, k: string) => (count(k) > 0 ? `${clean(a)}, ${Array.from({ length: count(k) }, () => both(b, a)).join(', ')}` : all));
}

/** « rep from *, end K3, P3 » : la fin ne contient que des mailles simples, la repetition s'arrete donc avant elles. */
function ending(s: string, lang: Lang): string {
  const [re, st] = lang === 'en'
    ? [/(\brep(?:eat)?\s+from\s*\*)\s*[,;]\s*end(?:ing)?(?:\s+with)?\s+((?:[kp]\s?\d+)(?:\s*,\s*[kp]\s?\d+)*)\s*\.?$/i, /[kp]\s?(\d+)/gi]
    : [/(r[ée]p(?:[ée]t(?:er|ez)|\.)?\s+(?:de|depuis)\s*\*)\s*[,;]\s*(?:terminer|finir)\s+par\s+((?:\d+\s*m\.?\s*en[dv]\w*\.?)(?:\s*,\s*\d+\s*m\.?\s*en[dv]\w*\.?)*)\s*$/i, /(\d+)\s*m/gi];
  return s.replace(re, (_, rep: string, end: string) => {
    const n = [...end.matchAll(st)].reduce((sum, m) => sum + Number(m[1]), 0);
    return lang === 'en' ? `${rep} to last ${n} sts, ${end}` : `${rep} jusqu'aux ${n} dernières m., ${end}`;
  });
}

/** En-tete d'un rang : « 1st row:(RS). » → « Row 1 (RS): » ; les rangs semblables annonces avec lui sont rendus a part. */
function header(s: string, lang: Lang): { text: string; alternate?: Omit<Alternate, 'text'> } {
  const en = lang === 'en';
  const word = en ? 'rows?|rnds?|rounds?' : 'rangs?|rgs?|tours?';
  const others = en ? String.raw`and\s+(?:all\s+|every\s+)?(?:other\s+)?(?:foll\w*\s+)?(alt\w*|even|odd|ws|rs)\b(?:\s+(?:${word}))?`
    : String.raw`et\s+tous\s+les\s+(?:autres\s+)?(?:${word})\s+(pairs|impairs|envers|endroit)\b`;
  // « (WS): purl »
  s = s.replace(en ? /^\((rs|ws)\)\s*:/i : /^\((end|env)\w*\.?(?:\s+du\s+travail)?\)\s*:/i, en ? 'Next row ($1):' : 'Rang suivant ($1) :');
  // « Next rnd, inc rnd (shown as rnd 10 on chart): », « Next rnd, dec rnd (8 decs total): »
  s = s.replace(new RegExp(String.raw`^((?:next\s+(?:${word})|(?:${word})\s+suivant)[^:(]*)\((?![^)]*\b(?:rs|ws|right|wrong|end\w*|env\w*)\b)[^)]*\)\s*:`, 'i'), '$1:');
  // « Round 10 (increase round): », « Rang 5 (rang d'augmentations) : »
  s = s.replace(en ? /^((?:rows?|rnds?|rounds?)\s+\d+)\s*\((?:inc|dec)[^)]*\)\s*:/i : /^((?:rangs?|rgs?|tours?)\s+\d+)\s*\((?:rang|rg|tour)?\s*(?:d['’]\s*|de\s+)?(?:aug|dim)[^)]*\)\s*:/i, '$1:');
  if (en) s = s.replace(/^next\s*:\s*/i, 'Next row: ').replace(/^(?:sr|short[\s-]+rows?)\s*(\d+)\b/i, 'Short Row $1');
  const nth = new RegExp(String.raw`^(\d+)\s*(?:${en ? 'st|nd|rd|th' : 'er|re|ère|e|ème'})\s+(?:(${word})\s+)?(?:${others}\s*)?(${word})?\b([^:.]*):\s*(.*)$`, 'is').exec(s);
  const usual = nth ? null : new RegExp(String.raw`^(${word})\s+(\d+)\s+${others}([^:.]*):\s*(.*)$`, 'is').exec(s);
  let text = s;
  let alternate: Omit<Alternate, 'text'> | undefined;
  if (nth && (nth[2] ?? nth[3] ?? nth[4])) {
    const w = nth[2] ?? nth[4] ?? (en ? 'row' : 'rang');
    if (nth[3] !== undefined) alternate = { parity: Number(nth[1]) % 2, word: w };
    text = `${w.charAt(0).toUpperCase()}${w.slice(1).replace(/s$/i, '')} ${nth[1] as string}${nth[5] as string}: ${nth[6] as string}`;
  } else if (usual) {
    alternate = { parity: Number(usual[2]) % 2, word: usual[1] as string };
    text = `${usual[1] as string} ${usual[2] as string}${usual[4] as string}: ${usual[5] as string}`;
  }
  // « Row 5, cable cross row: », « Next row, inc row (RS): » ; cote apres les deux points
  text = text.replace(new RegExp(String.raw`^((?:${word}|next\s+(?:${word})|(?:${word})\s+suivant)(?:\s+\d+)?)\s*,[^:(]*(?=[:(])`, 'i'), '$1 ')
    .replace(/^([^:(]*?)\s*:\s*\((rs|ws|end\w*|env\w*)[^)]*\)\s*[.:]?\s*/i, '$1 ($2): ');
  return alternate ? { text, alternate } : { text };
}

/** Un rang tel que le lit `read.ts` ; `count` : mailles annoncees apres un renvoi (« As 5th row. 60 sts. ») ; `star` : « * »
 *  ouvrant oublie, remis en tete du rang. */
export function rowLine(raw: string, lang: Lang): { text: string; alternate?: Alternate; count?: number; star?: true } {
  const { text: headed, alternate } = header(raw.trim(), lang);
  let s = ROW_FORMS[lang].reduce((t, [re, to]) => t.replace(re, to), ending(headed, lang));
  // Points separes par des « . » : aucune virgule dans le rang
  const colon = s.indexOf(':');
  const body = s.slice(colon + 1);
  if (lang === 'en' && !/,(?![^(]*\))/.test(body.replace(/,\s*then\s+(?=(?:rep\w*\s+)?from\b)/i, '')) && !/\bturn\b/i.test(body)) {
    s = s.slice(0, colon + 1) + body.replace(/\bcast off\s+(\d+)/gi, 'bo $1').replace(DOTTED, (_, stars: string | undefined) => `${stars ?? ''}, `);
  }
  s = doubleStars(s, lang);
  // « P5, * K3, P4, end P5 » : rien ne se repete
  if (!/\b(?:rep\w*|r[ée]p\S*)\s+(?:from|de)\s*\*/i.test(s) && (s.match(/\*/g) ?? []).length === 1) s = s.replace(/\*\s*/, '');
  const out: { text: string; alternate?: Alternate; count?: number; star?: true } = { text: s };
  if (lang === 'en' && /\brep\w*\s+from\s+\*/i.test(s) && !/\*/.test(s.replace(/\brep\w*\s+from\s+\*(?:\s+to\s+\*)?/gi, ''))) {
    out.text = s.replace(/^([^:]*:\s*(?:sm,\s*)?)/i, '$1*');
    out.star = true;
  }
  const said = /^(.*:\s*(?:work\s+|tricoter\s+)?(?:as|same as|comme le)\s+(?:for\s+)?(?:row|rnd|round|rang|rg|tour)\s+\w+)\.?\s*[=(]?\s*(\d+)\s*(?:sts|stitches|m\b\.?|mailles)\.?\)?\.?$/i.exec(s);
  if (said) {
    out.text = said[1] as string;
    out.count = Number(said[2]);
  }
  if (alternate) out.alternate = { ...alternate, text: out.text.slice(out.text.indexOf(':') + 1).trim() };
  return out;
}
