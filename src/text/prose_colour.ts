// Jacquard d'apres un diagramme en couleurs (`src/pdf/coloured.ts`) : « beg at right of … chart, rep 6 sts of
// rnd 1… », « Work even until 12 rnds of chart… ». Les teintes du dessin sont rapprochees des fils par leurs noms.

import { consumption } from '../model/fabric.ts';
import { isItemRepeat } from '../model/pattern.ts';
import type { Item, Row, Side } from '../model/pattern.ts';
import type { Lang } from './lexicon.ts';
import type { Panel } from './prose_panel.ts';
import { ProseRing } from './prose_ring.ts';
import type { Draft } from './read.ts';
import { matchYarns } from './yarn_colours.ts';

interface Words {
  /** Lettres d'un fil dans la liste du materiel : (1) ce qui le decrit, (2) ses lettres. */
  yarn: RegExp;
  material: RegExp;
  /** Diagramme commence : (1) son nom, (2) mailles du motif, (3) son rang. */
  begin: RegExp;
  /** Dans un rang : (1) ce qui precede, (2) et (3) rangs, (4) nom, (5) mailles, (6) ce qui suit. */
  over: RegExp;
  /** Suite : (1) nombre de rangs, ou (2) dernier rang, (3) nom. */
  until: RegExp;
  /** Rangs d'un diagramme : (1), (2) lesquels, (3) nom. */
  rows: RegExp;
  /** Le diagramme entier. */
  whole: RegExp;
  count: RegExp;
  /** « end K1 ». */
  end: RegExp;
}

const RND = String.raw`(?:rounds?|rnds?|rows?)`;
const NOTE = String.raw`(?:\s*,?\s*\([^)]*\))?`;

const COLOUR: Record<Lang, Words> = {
  en: {
    yarn: /^[^\p{L}#]*(.*?)\s*\(([A-Z]{1,3}\d?)\)/u,
    material: /#\s?\d|\b(?:skeins?|balls?|hanks?|colou?r)\b/i,
    begin: new RegExp(String.raw`^beg\w*\s+(?:at|from)\s+(?:the\s+)?right\s+(?:(?:edge|side)\s+)?of\s+(?:the\s+)?(.*?\bchart\b(?:\s+[A-Z\d]\b)?)${NOTE}\s*,?\s*(?:and\s+)?rep(?:eat(?:ing)?)?\s+(?:the\s+)?(\d+)[\s-]+(?:sts?|stitch(?:es)?)\b.*?\b${RND}\s+(\d+)\b.*?\b(?:end|around)\b`, 'i'),
    over: new RegExp(String.raw`^(.*?)\bwork\s+${RND}\s*:?\s*(\d+)(?:\s*(?:-|–|to)\s*(\d+))?\s+of\s+(?:the\s+)?(.*?\bchart\b(?:\s+[A-Z\d]\b)?)${NOTE}\s*,?\s*(?:over|across)\s+(?:the\s+)?(?:next\s+)?(\d+)\s+(?:sts?|stitches)\b\s*,?\s*(.*)$`, 'i'),
    until: new RegExp(String.raw`^(?:work|cont\w*|knit)\b.*?\buntil\s+(?:all\s+)?(?:(\d+)\s+${RND}|${RND}\s+(\d+))\s+of\s+(?:the\s+)?(.*?\bchart\b(?:\s+[A-Z\d]\b)?)${NOTE}\s+(?:is|are|has\s+been|have\s+been)\s+(?:complete|worked|finished)`, 'i'),
    rows: new RegExp(String.raw`^(?:then\s+)?(?:work|knit|complete|follow)\s+(?:all\s+)?${RND}\s*(\d+)\s*(?:-|–|to|through)\s*(\d+)\s+of\s+(?:the\s+)?(.*?\bchart\b(?:\s+[A-Z\d]\b)?)${NOTE}\.?$`, 'i'),
    whole: /^(?:work|knit|follow)\s+(?:the\s+)?(?:[\w-]+\s+){0,2}(?:pattern\s+)?from\s+(?:the\s+)?chart\.?$/i,
    count: /[–—-]\s*(\d+)\s*sts\b/i,
    end: /^end(?:ing)?\s+(?:with\s+)?/i,
  },
  fr: {
    yarn: /^[^\p{L}#]*(.*?)\s*\(([A-Z]{1,3}\d?)\)/u,
    material: /#\s?\d|\b(?:pelotes?|[ée]cheveaux?|coloris|couleur)\b/i,
    begin: /^commenc(?:er|ez)\s+[àa]\s+droite\s+du\s+(diagramme\b.*?)(?:\s*\([^)]*\))?\s*,\s*(?:et\s+)?r[ée]p[ée]t(?:er|ez)\s+les\s+(\d+)\s*m(?:ailles)?\.?\s+du\s+tour\s+(\d+)\s+jusqu['’][àa]\s+la\s+fin/i,
    over: /^(.*?)\btricote[rz]\s+(?:les\s+tours|le\s+tour)\s+(\d+)(?:\s*(?:-|–|[àa])\s*(\d+))?\s+du\s+(diagramme\b.*?)(?:\s*\([^)]*\))?\s*,?\s*sur\s+(?:les\s+)?(\d+)\s*m(?:ailles)?\b\.?(?:\s+suivantes)?\s*,?\s*(.*)$/i,
    until: /^(?:tricote[rz]|continue[rz])\b.*?\bjusqu['’].*?\b(?:les\s+(\d+)\s+tours|le\s+tour\s+(\d+))\s+du\s+(diagramme\b.*?)(?:\s*\([^)]*\))?\s+(?:soi(?:t|en)t?|sont|est)\s+(?:termin|tricot|fini)/i,
    rows: /^(?:puis\s+)?tricote[rz]\s+les\s+tours\s+(\d+)\s*(?:-|–|[àa])\s*(\d+)\s+du\s+(diagramme\b.*?)\.?$/i,
    whole: /^(?:tricote[rz]|suiv(?:re|ez))\s+le\s+(?:motif\s+du\s+)?diagramme\.?$/i,
    count: /[–—-]\s*(\d+)\s*m(?:ailles)?\b/i,
    end: /^(?:terminer|finir)\s+par\s+/i,
  },
};

/** Diagramme en cours : la piece et le prochain rang (depuis 0). */
interface Running {
  draft: Draft;
  panel: Panel;
  next: number;
}

export abstract class ProseColour extends ProseRing {
  private chartNow: Running | undefined;
  private matched: Map<string, { key: string; word: string }> | undefined;
  private own = false;
  /** Teintes nommees par la legende, deja donnees a leur fil. */
  private readonly namedShades = new Set<string>();

  protected override scan(text: string): void {
    super.scan(text);
    const w = COLOUR[this.lang];
    for (const raw of text.split(/\r?\n/)) {
      const m = w.material.test(raw) ? w.yarn.exec(raw) : null;
      if (m && !/^(?:RS|WS|US|UK|MM|CM)$/.test(m[2] as string) && !this.codes.has(m[2] as string)) this.codes.set(m[2] as string, m[1] as string);
    }
  }

  // ----- Fils -----

  /** Fil d'une teinte du dessin ; la teinte elle-meme si aucun nom ne lui ressemble. */
  private yarnOf(shade: string): string {
    const named = this.legend.get(shade);
    if (named !== undefined) {
      if (!this.namedShades.has(shade)) this.tint(named, this.shades.get(shade) as string);
      this.namedShades.add(shade);
      return named;
    }
    if (!this.matched) {
      this.matched = matchYarns(this.shades, this.codes);
      const said = [...this.matched].map(([x, { key, word }]) => `${key} (${word}) ${this.shades.get(x) as string}`);
      const left = [...this.shades.keys()].filter((x) => !this.matched?.has(x));
      this.report('warning', 'chart-yarns', `fils du jacquard reconnus à la couleur du dessin : ${said.join(', ')}${left.length > 0 ? ` ; sans fil du patron : ${left.join(', ')}` : ''}`);
      for (const [x, { key, word }] of this.matched) this.tint(key, this.shades.get(x) as string, word);
      for (const x of left) this.tint(x, this.shades.get(x) as string);
    }
    return this.matched.get(shade)?.key ?? shade;
  }

  // ----- Rangs du diagramme -----

  /** Diagramme en couleurs cite ; « chart » seul : celui en cours. */
  private coloured(name: string): Panel | undefined {
    const found = /^(?:chart|diagramme)$/i.test(name.trim()) ? this.now()?.panel ?? this.onlyChart() : this.panelNamed(name);
    return found && this.shades.size > 0 && this.rowsOfPanel(found).every((r) => Array.isArray(r.items) && r.items.every((i) => !isItemRepeat(i) && i.yarn !== undefined)) ? found : undefined;
  }

  /** Le diagramme dessine, si le patron n'en a qu'un. */
  private onlyChart(): Panel | undefined {
    const [one, ...others] = this.panels.filter((p) => p.drawn !== undefined);
    return others.length === 0 ? one : undefined;
  }

  private now(): Running | undefined {
    return this.chartNow?.draft === this.current() ? this.chartNow : undefined;
  }

  /** Rangs `from` a `to` (depuis 1) sur toutes les mailles, sauf `before` et `after` aux deux bouts ; faux si rien ne va. */
  private chart(panel: Panel, from: number, to: number, before: readonly Item[] = [], after: readonly Item[] = []): boolean {
    const live = this.live();
    const rows = this.rowsOfPanel(panel).slice(from - 1, to);
    const [first, last] = [consumption(before), consumption(after)];
    if (live === undefined || first === undefined || last === undefined || from < 1 || rows.length !== to - from + 1) return false;
    const width = consumption(rows[0]?.items as Item[]) ?? 0;
    if (width === 0 || (live - first - last) % width !== 0) {
      this.report('error', 'panel', `« ${panel.name} » : motif de ${width} mailles sur ${live - first - last}`);
      return true;
    }
    const main = this.yarnNow();
    this.own = true;
    this.add(rows.map((r): Row => {
      const items = (r.items as Item[]).map((i): Item => {
        const { yarn: shade, ...st } = i as Extract<Item, { st: string }>;
        const yarn = this.yarnOf(shade as string);
        return yarn === main ? st : { ...st, yarn };
      });
      const [one] = items;
      if (items.length === 1 && one && !isItemRepeat(one)) {
        const { n: _, ...st } = one;
        if (one.yarn === undefined || first + last === 0) return { row: [{ ...st, until: 0 }] };
      }
      return { row: structuredClone([...before, { rep: items, until: last }, ...after]) };
    }));
    this.own = false;
    this.chartNow = { draft: this.current(), panel, next: to };
    return true;
  }

  /** Rang qui cite un diagramme en couleurs. */
  protected colourRow(raw: string): boolean {
    if (this.shades.size === 0) return false;
    const w = COLOUR[this.lang];
    const steps = raw.slice(raw.indexOf(':') + 1).trim();
    const begin = w.begin.exec(steps);
    const over = begin ? null : w.over.exec(steps);
    const panel = begin ? this.coloured(begin[1] as string) : over ? this.coloured(over[4] as string) : undefined;
    if (!panel) return false;
    if (begin) return this.chart(panel, Number(begin[3]), Number(begin[3])) || this.lost(raw);
    if (!over) return false;
    const [from, to] = [Number(over[2]), Number(over[3] ?? over[2])];
    const ending = (over[6] as string).split(/\s*[–—]\s*|\s+-\s+|\.(?:\s|$)/)[0] as string;
    const at = this.diagnostics.length;
    const [before, after] = [over[1] as string, ending].map((x) => (x.trim() === '' ? [] : this.body(x.trim().replace(/,\s*$/, '').replace(w.end, '')).items)) as [Item[], Item[]];
    if (this.diagnostics.splice(at).some((x) => x.severity === 'error')) return this.lost(raw);
    const live = this.live();
    if (live !== undefined && live - (consumption(before) ?? 0) - (consumption(after) ?? 0) !== Number(over[5])) return this.lost(raw);
    if (!this.chart(panel, from, to, before, after)) return this.lost(raw);
    const said = w.count.exec(over[6] as string)?.[1];
    if (said !== undefined) this.checkCount(`(${said} ${this.lang === 'fr' ? 'm.' : 'sts'})`);
    return true;
  }

  protected override shapeStep(s: string): boolean {
    return this.chartOn(s) || super.shapeStep(s);
  }

  /** « Work even until 12 rnds of chart…. », « Work rnds 1-16 of Chart A. » */
  private chartOn(s: string): boolean {
    if (this.shades.size === 0) return false;
    const w = COLOUR[this.lang];
    const whole = w.whole.test(s) ? this.coloured(this.lang === 'fr' ? 'diagramme' : 'chart') : undefined;
    if (whole) return this.chart(whole, 1, this.rowsOfPanel(whole).length) || this.lost(s);
    const until = w.until.exec(s);
    const rows = until ? null : w.rows.exec(s);
    const panel = this.coloured((until ?? rows)?.[3] ?? '-');
    if (!panel) return false;
    const now = this.now();
    if (rows) return this.chart(panel, Number(rows[1]), Number(rows[2])) || this.lost(s);
    const to = Number(until?.[1] ?? until?.[2]);
    if (now?.panel !== panel || to < now.next) return this.lost(s);
    return to === now.next || this.chart(panel, now.next + 1, to) || this.lost(s);
  }

  // Rangs ecrits au milieu d'un diagramme : ils comptent parmi les siens, et portent ses numeros

  protected override add(rows: readonly Row[]): void {
    super.add(rows);
    const now = this.now();
    if (now && !this.own) now.next += rows.length;
  }

  override addRows(word: string, prefix: string | undefined, ids: string[], n: number, side: Side | undefined,
    yarn: string | undefined, body: { items: Item[]; turn: boolean; count?: number }): void {
    const now = this.now();
    const count = ids.length > 0 ? ids.length : n;
    const mine = now !== undefined && prefix === undefined && ids.length > 0 && Number(ids[0]) === now.next + 1;
    super.addRows(word, prefix, mine ? [] : ids, mine ? count : n, side, yarn, body);
    if (now) now.next += count;
  }
}
