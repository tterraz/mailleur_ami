// Rangs designes par un nom, puis repetes : « Decrease Round: … », « Repeat Decrease Round every 6th round twice more » ;
// « Rang de diminutions : … », « Répéter le rang de diminutions tous les 6 rangs encore 2 fois ».

import type { Row } from '../model/pattern.ts';
import type { Lang } from './lexicon.ts';
import { readNumber } from './lexicon.ts';
import { ProseGraft } from './prose_graft.ts';
import type { Draft } from './read.ts';

interface Words {
  /** En-tete : (1) nom, (2) cote. */
  head: RegExp;
  next: (side: string | undefined) => string;
  /** (1) nom, (2) tous les n, (3) un sur deux, (4) fois, (5) mailles a atteindre. */
  rep: RegExp;
  once: RegExp;
  /** « K evenly until … » : (1) la longueur. */
  knitUntil?: RegExp;
}

const EN_ROW = String.raw`(?:rows?|rnds?|rounds?)`;
const FR_ROW = String.raw`(?:rangs?|rgs?|tours?)`;

const NAMED: Record<Lang, Words> = {
  en: {
    head: new RegExp(String.raw`^\(?((?:[\p{L}/-]+\s+){0,4}?(?:increas(?:e|ing)|decreas(?:e|ing)|inc|dec|set[\s-]?up|foundation)\s+${EN_ROW}(?:\s+\d+)?)\s*(?:\((rs|ws)\))?\s*\)?\s*:\s*(?=\S)`, 'iu'),
    next: (side) => `Next row${side === undefined ? '' : ` (${side})`}: `,
    rep: new RegExp(String.raw`^(?:(?:working|continuing|cont|work|continue)\s+(?:even\s+)?in\s+[^,]+,\s*)?rep(?:eat)?\s+(?:the\s+)?((?:[\p{L}/-]+\s+){0,4}?(?:increase|decrease|inc|dec)\s+${EN_ROW}(?:\s+\d+)?)(?:\s+every\s+(?:foll\w*\s+)?(?:(\d+)(?:st|nd|rd|th)|(other|alt\w*))\s+${EN_ROW})?\s*,?\s*(?:(once|twice|\w+\s+(?:more\s+)?times?)(?:\s+more)?|until\s+(?:there\s+are\s+)?(\d+)\s+st\w*(?:\s+rem\w*)?)(?=\s*(?:[-–—.=(]|$))`, 'iu'),
    once: /^once$/i,
    knitUntil: /^(?:k|knit)\s+(?:even(?:ly)?\s+|in\s+(?:rnds?|rounds?)\s+|(?:every|each)\s+(?:rnds?|rounds?)\s+)?(until\s.*\bmeasures?\b.*)$/i,
  },
  fr: {
    head: new RegExp(String.raw`^(${FR_ROW}\s+(?:d['’]\s*aug|de\s+dim|de\s+mise\s+en\s+place|de\s+base)\p{L}*\.?(?:\s+\d+)?)\s*(?:\((end|env)[^)]*\))?\s*:\s*(?=\S)`, 'iu'),
    next: (side) => `Rang suivant${side === undefined ? '' : ` (${/^end/i.test(side) ? 'endroit' : 'envers'})`} : `,
    rep: new RegExp(String.raw`^r[ée]p[ée]t(?:er|ez)\s+(?:le\s+|ce\s+)?(${FR_ROW}\s+(?:d['’]\s*aug|de\s+dim)\p{L}*\.?(?:\s+\d+)?)(?:\s+tous\s+les\s+(?:(\d+)|(deux))\s+${FR_ROW})?\s*,?\s*(?:(?:encore\s+)?(\w+\s+fois)(?:\s+(?:de\s+plus|encore))?|jusqu['’]à\s+(?:ce\s+qu['’]il\s+reste\s+|obtenir\s+)?(\d+)\s*m\p{L}*)(?=\s*(?:[-–—.=(,]|$))`, 'iu'),
    once: /^une\s+fois$/i,
  },
};

export abstract class ProseNamed extends ProseGraft {
  private readonly named = new Map<Draft, Map<string, { row: Row; at: number }>>();

  /** Le rang sans son nom, et de quoi le retenir une fois lu ; undefined s'il n'en porte pas. */
  protected namedRow(s: string): { text: string; keep: () => void } | undefined {
    const w = NAMED[this.lang];
    const m = w.head.exec(s);
    if (!m) return undefined;
    const keep = (): void => {
      const d = this.current();
      const rows = this.rowsIn(d);
      const row = rows[rows.length - 1];
      if (!row) return;
      const known = this.named.get(d) ?? new Map<string, { row: Row; at: number }>();
      this.named.set(d, known.set(key(m[1] as string), { row: structuredClone(row), at: rows.length }));
    };
    // « Decreasing Round 2: » : numerote, il se repete aussi par son numero (« repeat Decreasing Rounds 1 and 2 »)
    const text = /\d$/.test(m[1] as string) ? s.replace(/^\(([^()]*(?:\([^()]*\))?)\)/, '$1').replace(/^set[\s-]up\b/i, 'Setup') : w.next(m[2]) + s.slice(m[0].length);
    return { text, keep };
  }

  /** « Repeat Decrease Round every 6th round twice more. 44 sts. » */
  private repeatNamed(s: string): boolean {
    const w = NAMED[this.lang];
    const m = w.rep.exec(s);
    if (!m) return false;
    const d = this.current();
    const known = this.named.get(d);
    const name = key(m[1] as string);
    const found = known?.get(name) ?? [...known ?? []].reverse().find(([k]) => k.endsWith(name))?.[1];
    const live = this.live();
    if (!found || live === undefined) return this.lost(s);
    const { note: _, count: __, ...row } = found.row;
    const gap = m[2] !== undefined ? Number(m[2]) : m[3] !== undefined ? 2 : 1;
    let times = m[4] === undefined ? undefined : w.once.test(m[4]) ? 1 : /^twice/i.test(m[4]) ? 2 : readNumber((m[4].split(/\s+/)[0] as string).toLowerCase());
    let since = this.unfoldedRows(d) - found.at;
    if (gap > 1 && since > gap - 1) return this.lost(s);
    for (let k = 0; times === undefined || k < times; k++) {
      const plain = gap === 1 ? [] : this.straight(gap - 1 - since);
      if (!plain) return this.lost(s);
      this.add([...plain, structuredClone(row)]);
      since = 0;
      if (times !== undefined) continue;
      const each = (this.live() ?? live) - live;
      const need = (Number(m[5]) - live) / each;
      if (!Number.isInteger(need) || need < 1) {
        this.report('error', 'until-count', `${m[5] as string} mailles ne peuvent pas être atteintes depuis ${live}, de ${each} en ${each}`);
        return true;
      }
      times = need;
    }
    const said = /^[\s.–—=(-]*(\d+)\s*(?:sts?|stitches|m\b)/iu.exec(s.slice(m[0].length))?.[1];
    if (said !== undefined) this.checkCount(`(${said} ${this.lang === 'fr' ? 'm.' : 'sts'})`);
    return true;
  }

  /** « K evenly until piece measures 7 inches » : jersey en rond ; a plat, la suite des rangs s'ils sont unis. */
  private knitUntil(s: string): boolean {
    // longueur suivie de « or … less than… » : l'autre choix, laisse a qui tricote, est retire
    const until = NAMED[this.lang].knitUntil?.exec(s)?.[1]?.replace(/\s*,?\s+or\s+[\d.]+\s*\S+\s+less\s+than\b.*$/i, '');
    const d = this.current();
    if (until === undefined || !d.castOn) return false;
    if (d.piece.construction === 'round') this.sentence(`Work in stockinette st ${until}`);
    else {
      const plain = this.rowsIn(d).slice(-2).every((r) => r.row.length === 1 && 'st' in (r.row[0] as object));
      if (!plain) return this.lost(s);
      this.sentence(`Work even ${until}`);
    }
    return true;
  }

  protected override shapeStep(s: string): boolean {
    return this.knitUntil(s) || this.repeatNamed(s) || super.shapeStep(s);
  }
}

const key = (name: string): string => name.toLowerCase().replace(/\s+/g, ' ').replace(/^((?:.*\s)?)(inc|dec)(?:reas\w+)?\s+(?:rows?|rnds?|rounds?)/, '$1$2 row')
  .replace(/^(?:rangs?|rgs?|tours?)\s+(?:d['’]\s*(aug)|de\s+(dim))\p{L}*\.?/u, (_, a: string | undefined, b: string | undefined) => `rang ${a ?? b ?? ''}`);
