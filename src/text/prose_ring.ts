// Tours d'un tricot en rond, tels que les patrons les ecrivent : marqueur du debut du tour glisse en tete de chaque tour,
// fil nomme apres les mailles (« K1 Y, K1 O »), tour d'augmentations repris « on next rnd and every 7th rnd after ».

import type { Item, Row } from '../model/pattern.ts';
import type { Lang } from './lexicon.ts';
import { ProseHem } from './prose_hem.ts';
import { again } from './prose_shape.ts';

interface Words {
  round: RegExp;
  /** Marqueur glisse en tete du tour, (1) apres un « * » ouvrant. */
  first: RegExp;
  /** Repetition jusqu'au debut du tour : (1) les points, (2) la suite. */
  around: RegExp;
  times: (points: string, n: number) => string;
  /** « 2 sts before next marker », au dernier passage : le bout du tour. */
  last: [RegExp, string][];
  forms: [RegExp, string][];
  /** Phrase collee au rang : la coupe se fait avant elle. */
  then: RegExp;
  none: RegExp;
  /** (1) rangs droits, (2) sens, (3) tous les n tours, (4) mailles a atteindre. */
  regular: RegExp;
}

const RND = String.raw`(?:rounds?|rnds?)`;

const RING: Record<Lang, Words> = {
  en: {
    round: new RegExp(String.raw`^(?:next\s+)?${RND}\b`, 'i'),
    first: /^(\*\s*)?(?:sm|sl(?:ip)?\s+(?:the\s+)?m(?:arker)?)\b\s*,?\s*/i,
    around: new RegExp(String.raw`^\*\s*(.+?)\s*[;,.]\s*rep(?:eat)?\s+from\s+\*\s+(?:to\s+(?:the\s+)?(?:beg\w*\s+of\s+(?:the\s+)?${RND}(?:\s+marker)?|end(?:\s+of\s+(?:the\s+)?${RND})?)|around)(.*)$`, 'i'),
    times: (points, n) => `[${points}, sm] ${n} times, `,
    last: [[/\bto\s+(\d+)\s+sts?\s+before\s+(?:the\s+)?(?:next\s+)?marker\b/gi, 'to last $1 sts'], [/\bto\s+(?:the\s+)?(?:next\s+)?marker\b/gi, 'to end']],
    forms: [
      [new RegExp(String.raw`^(${RND})\s*:\s*(?=\d)`, 'i'), '$1 '], // « Rnds: 13-17: »
      // « K1 (edge st) »
      [/\s*\(edge\s+(?:st|stitch)\)/gi, ''],
    ],
    then: new RegExp(String.raw`(?<=[.)])\s+(?=k(?:nit)?\s+\d+\s+(?:more\s+)?${RND}\b)`, 'i'),
    none: new RegExp(String.raw`^(?:k|knit|p|purl|work)\s+0\s+(?:more\s+)?(?:${RND}|rows?)\.?$`, 'i'),
    regular: new RegExp(String.raw`^(?:k|knit|work(?:\s+even)?)\s+(?:for\s+)?(\d+)\s+(?:more\s+)?${RND},?\s+then\s+rep(?:eat)?\s+(?:the\s+)?(inc|dec)\w*\s+(?:rows?|${RND})\s+on\s+(?:the\s+)?next\s+${RND}\s+and\s+(?:on\s+)?every\s+(\d+)(?:st|nd|rd|th)\s+${RND}\s*(?:after|thereafter)?\s*until\s+(?:there\s+are\s+|you\s+have\s+)?(\d+)\s+sts\b`, 'i'),
  },
  fr: {
    round: /^(?:tours?|trs?)(?!\p{L})/iu,
    first: /^(\*\s*)?gliss(?:er|ez)\s+(?:le\s+)?(?:marqueur|rep[èe]re|m(?:arq)?\.?)(?!\p{L})(?:\s+(?:de|du)\s+d[ée]but(?:\s+(?:de|du)\s+tour)?)?\s*,?\s*/iu,
    around: /^\*\s*(.+?)\s*[;,.]\s*r[ée]p(?:[ée]t(?:er|ez)|\.)?\s+de\s+\*\s+jusqu['’](?:au\s+(?:marqueur\s+(?:du\s+|de\s+))?d[ée]but\s+(?:du|de)\s+tour|[àa]\s+la\s+fin(?:\s+du\s+tour)?)(.*)$/i,
    times: (points, n) => `[${points}, glisser marqueur] ${n} fois, `,
    last: [[/jusqu['’][àa]\s+(\d+)\s*m(?:ailles)?\.?\s+avant\s+le\s+(?:prochain\s+)?marqueur(?:\s+suivant)?/gi, 'jusqu\'aux $1 dernières m.'], [/jusqu['’]au\s+(?:prochain\s+)?marqueur(?:\s+suivant)?/gi, 'jusqu\'à la fin']],
    forms: [[/\s*\(m(?:aille)?\.?\s*(?:lisi[èe]re|de\s+bord)\)/gi, '']],
    then: /(?<=[.)])\s+(?=(?:tricote[rz]\s+)?\d+\s+tours?\s+(?:[àa]\s+l['’])?end)/i,
    none: /^(?:tricote[rz]\s+)?0\s+(?:tours?|rangs?)\b/i,
    regular: /^tricote[rz]\s+(\d+)\s+tours?(?:\s+(?:de\s+plus|droits?|[àa]\s+l['’]endroit))*,?\s+puis\s+r[ée]p[ée]t(?:er|ez)\s+le\s+tour\s+(?:d['’]|de\s+)(aug|dim)\w*\s+au\s+tour\s+suivant\s+et\s+(?:ensuite\s+)?tous\s+les\s+(\d+)\s+tours\s+jusqu['’][àa]\s+(?:avoir\s+|obtenir\s+)?(\d+)\s*m/i,
  },
};

export abstract class ProseRing extends ProseHem {
  /** Lettres des fils du patron. */
  protected readonly codes = new Map<string, string>();

  /**
   * Un rang en rond, ramene a la forme lue par l'outil, et les phrases collees a sa fin ; undefined s'il n'y a rien a changer.
   * Le marqueur du debut du tour n'est pas dans le modele : le tour commence la.
   */
  protected ringRow(raw: string): { row: string; rest: string[] } | undefined {
    const w = RING[this.lang];
    if (!w.round.test(raw) && this.current().piece.construction !== 'round') return undefined;
    const formed = w.forms.reduce((t, [re, to]) => t.replace(re, to), raw);
    const colon = formed.indexOf(':');
    if (colon < 0) return undefined;
    const [head, tail] = [formed.slice(0, colon), formed.slice(colon + 1).trim()];
    const [first = '', ...rest] = tail.split(w.then);
    let steps = this.inYarns(first);
    const m = w.first.exec(steps);
    if (m) {
      const marks = this.current().castOn ? this.knit(this.current()).markers : [];
      if (!marks.includes(0)) steps = this.unmarked(steps.slice(m[0].length), m[1] !== undefined, marks.length);
    }
    const now = `${head}: ${steps}`;
    return rest.length === 0 && now.replace(/\s+/g, '') === raw.replace(/\s+/g, '') ? undefined : { row: now, rest };
  }

  /** « * SM, SSK, k to 2 sts before…, K2tog; rep from *… » : le premier marqueur est le debut du tour. */
  private unmarked(steps: string, star: boolean, marks: number): string {
    if (!star) return steps;
    const w = RING[this.lang];
    const m = w.around.exec(`* ${steps}`);
    if (!m) return `* ${steps}`;
    const points = m[1] as string;
    return `${marks > 0 ? w.times(points, marks) : ''}${w.last.reduce((t, [re, to]) => t.replace(re, to), points)}${m[2] as string}`;
  }

  /** « K1 Y » → « K1 in Y » ; « K1, with MC, K 42 » : le fil en cours n'est pas redit. */
  private inYarns(steps: string): string {
    const keys = [...this.codes.keys()].join('|');
    if (keys === '') return steps;
    const now = this.yarnNow();
    const here = now === undefined ? steps : steps.replace(new RegExp(String.raw`(?<=,\s*)(?:with|avec|en)\s+${now}\s*,\s*`, 'g'), '');
    return this.lang === 'en' ? here.replace(new RegExp(String.raw`\b([kp]\s?\d+)\s+(${keys})(?=\s*(?:[,;.\]]|$))`, 'gi'), (_, st: string, key: string) => `${st} in ${key.toUpperCase()}`)
      : here.replace(new RegExp(String.raw`(\d+\s*m\.?\s*en[dv]\w*\.?)\s+(${keys})(?=\s*(?:[,;.\]]|$))`, 'g'), '$1 en $2');
  }

  protected override shapeStep(s: string): boolean {
    return RING[this.lang].none.test(s) || this.regular(s) || super.shapeStep(s);
  }

  /** « K for 6 more rnds, then rep inc rnd on next rnd and every 7th rnd after until there are 64 sts. » */
  private regular(s: string): boolean {
    const m = RING[this.lang].regular.exec(s);
    if (!m) return false;
    const d = this.current();
    const f = this.knit(d);
    const live = this.live();
    const [even, every, goal] = [Number(m[1]), Number(m[3]), Number(m[4])];
    const more = /^(?:inc|aug)/i.test(m[2] as string);
    const at = f.rows.map((r, i) => (more ? 1 : -1) * (r.count - (f.rows[i - 1]?.count ?? f.castOn.length)) > 0).lastIndexOf(true);
    const shaped = this.rowsIn(d)[at];
    const each = (f.rows[at]?.count ?? 0) - (f.rows[at - 1]?.count ?? f.castOn.length);
    if (live === undefined || !shaped || every < 1) return this.lost(s);
    const times = (goal - live) / each;
    if (!Number.isInteger(times) || times < 0) {
      this.report('error', 'until-count', `${goal} mailles ne peuvent pas être atteintes depuis ${live}, de ${each} en ${each}`);
      return true;
    }
    const plain = (n: number): Row[] => Array.from({ length: n }, () => ({ row: [{ st: 'k', until: 0 }] as Item[] }));
    this.add([...plain(even), ...Array.from({ length: times }, (_, i) => [...(i === 0 ? [] : plain(every - 1)), again(shaped)]).flat()]);
    return true;
  }
}
