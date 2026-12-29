// Jacquard d'apres un diagramme en couleurs (`src/pdf/coloured.ts`) : « beg at right of … chart, rep 6 sts of
// rnd 1… », « Work even until 12 rnds of chart… ». Les teintes du dessin sont rapprochees des fils par leurs noms.

import { consumption } from '../model/fabric.ts';
import { isItemRepeat } from '../model/pattern.ts';
import type { Item, Row, Side } from '../model/pattern.ts';
import type { Lang } from './lexicon.ts';
import type { Panel } from './prose_panel.ts';
import { ProseRing } from './prose_ring.ts';
import type { Draft } from './read.ts';
import { merged } from './row_tools.ts';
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
  /** Au milieu des mailles : (1), (2) rangs, (3) nom, (4) mailles. */
  middle: RegExp;
  /** Fil dit avant ses mailles, (1) lui, (2) elles ; et apres, sans mot de liaison, l'inverse. KEY : lettres des fils du patron. */
  ahead: string;
  behind: string;
  in: string;
  count: RegExp;
  /** « end K1 ». */
  end: RegExp;
  /** Ce qui suit les mailles d'un rang ; en francais, un point abrege aussi « m. » et « end. ». */
  ending: RegExp;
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
    middle: new RegExp(String.raw`^(?:then\s+)?(?:work|knit|complete|follow|place)\s+(?:all\s+)?(?:${RND}\s*(\d+)\s*(?:-|–|to|through)\s*(\d+)\s+(?:of|from)\s+)?(?:the\s+)?((?:(?!\b(?:over|across|on|until)\b)[^.])*?\bchart\b(?:\s+[A-Z\d]\b)?)${NOTE}\s*,?\s*(?:(?:over|across|on)\s+(?:the\s+)?(?:cent(?:er|re|ral)|middle)\s+(\d+)\s+(?:sts?|stitches)\b|cent(?:er|re|r)(?:ing|ed)\b)[^.]*\.?$`, 'i'),
    ahead: String.raw`\bwith\s+(KEY)\b\s*,?\s*((?:k|p|knit|purl)\s*\d+)\b`,
    behind: String.raw`\b([KkPp]\s?\d+)\s*(KEY)\b`,
    in: 'in',
    count: /[–—-]\s*(\d+)\s*sts\b/i,
    end: /^end(?:ing)?\s+(?:with\s+)?/i,
    ending: /\s*[–—]\s*|\s+-\s+|\.(?:\s|$)/,
  },
  fr: {
    yarn: /^[^\p{L}#]*(.*?)\s*\(([A-Z]{1,3}\d?)\)/u,
    material: /#\s?\d|\b(?:pelotes?|[ée]cheveaux?|coloris|couleur)\b/i,
    begin: /^commenc(?:er|ez)\s+[àa]\s+droite\s+du\s+(diagramme\b.*?)(?:\s*\([^)]*\))?\s*,\s*(?:et\s+)?r[ée]p[ée]t(?:er|ez)\s+les\s+(\d+)\s*m(?:ailles)?\.?\s+du\s+tour\s+(\d+)\s+jusqu['’][àa]\s+la\s+fin/i,
    over: /^(.*?)\btricote[rz]\s+(?:les\s+(?:tours|rangs|rgs)|le\s+(?:tour|rang|rg))\s+(\d+)(?:\s*(?:-|–|[àa])\s*(\d+))?\s+(?:du|de\s+la)\s+((?:diagramme|grille)\b.*?)(?:\s*\([^)]*\))?\s*,?\s*sur\s+(?:les\s+)?(\d+)\s*m(?:ailles)?\b\.?(?:\s+suivantes)?\s*,?\s*(.*)$/i,
    until: /^(?:tricote[rz]|continue[rz])\b.*?\bjusqu['’].*?\b(?:les\s+(\d+)\s+(?:tours|rangs|rgs)|le\s+(?:tour|rang|rg)\s+(\d+))\s+(?:du|de\s+la)\s+((?:diagramme|grille)\b.*?)(?:\s*\([^)]*\))?\s+(?:soi(?:t|en)t?|sont|est)\s+(?:termin|tricot|fini)/i,
    rows: /^(?:puis\s+)?tricote[rz]\s+les\s+(?:tours|rangs|rgs)\s+(\d+)\s*(?:-|–|[àa])\s*(\d+)\s+(?:du|de\s+la)\s+((?:diagramme|grille)\b.*?)\.?$/i,
    whole: /^(?:tricote[rz]|suiv(?:re|ez))\s+le\s+(?:motif\s+du\s+)?diagramme\.?$/i,
    middle: /^(?:puis\s+)?(?:continue[rz]|tricote[rz]|suiv(?:re|ez)|travaille[rz]|placer|placez)\b(?:(?!\bsur\s+les\b)[^.])*?(?:\ble(?:s)?\s+(?:tours|rangs|rgs)\s+(\d+)\s*(?:-|–|[àa])\s*(\d+)\s+(?:de\s+la|du)\s+)?((?:diagramme|grille)\b[^.]*?)\s*,?\s*(?:sur\s+les\s+(\d+)\s*m(?:ailles)?\b\.?\s+(?:centrales|du\s+(?:milieu|centre))|(?:en\s+(?:le|la)\s+centrant|centr[ée]e?)\b)[^.]*\.?$/i,
    ahead: String.raw`\bavec\s+(KEY)\b\s*,?\s*(?:tricote[rz]\s+)?(\d+\s*m\.?\s*(?:end|env)\b\.?)`,
    behind: String.raw`(\d+\s*m\.?\s*(?:end|env)\b\.?)\s+(KEY)\b`,
    in: 'en',
    count: /[–—-]\s*(\d+)\s*m(?:ailles)?\b/i,
    end: /^(?:terminer|finir)\s+par\s+/i,
    ending: /\s*[–—]\s*|\s+-\s+|\.\s+(?=\p{Lu})|\.$/u,
  },
};

/** Diagramme en cours : la piece et le prochain rang (depuis 0). */
interface Running {
  draft: Draft;
  panel: Panel;
  next: number;
  /** Mailles unies a sa droite et a sa gauche, vues de l'endroit, quand il n'occupe qu'une partie du rang. */
  sides?: Sides;
}

type Sides = readonly [right: number, left: number];

/** Face d'un rang de jersey en couleurs, tel qu'il se tricote. */
const faceOf = (items: readonly Item[]): 'k' | 'p' => (items.some((i) => !isItemRepeat(i) && i.st === 'p') ? 'p' : 'k');

/** Suite d'un meme point uni, dans le fil `main` : son point et son nombre de mailles ; `room` : celles d'un « jusqu'a la fin ». */
function plainRun(items: readonly Item[], main: string | undefined, room: number): { st: string; n: number } | undefined {
  let out: { st: string; n: number } | undefined;
  for (const it of items) {
    if (isItemRepeat(it) || (it.st !== 'k' && it.st !== 'p') || (it.yarn !== undefined && it.yarn !== main) || (out && out.st !== it.st) || (it.until ?? 0) !== 0 || it.before) return undefined;
    out = { st: it.st, n: (out?.n ?? 0) + (it.until === undefined ? it.n ?? 1 : room - (out?.n ?? 0)) };
  }
  return out ?? { st: 'k', n: 0 };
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
    const found = /^(?:chart|diagramme|grille)$/i.test(name.trim()) ? this.now()?.panel ?? this.onlyChart() : this.panelNamed(name);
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
    const { sides } = this.now()?.panel === panel ? this.now() as Running : { sides: undefined };
    if (sides && before.length + after.length === 0) return this.placed(panel, from, to, sides);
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
      const items = this.dyed(r.items as Item[], main);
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

  /** Rangs `from` a `to` (depuis 1) sur une partie des mailles, du jersey uni de chaque cote ; faux si le compte ou le cote n'y est pas. */
  private placed(panel: Panel, from: number, to: number, sides: Sides): boolean {
    const rows = this.rowsOfPanel(panel).slice(from - 1, to);
    const width = consumption(rows[0]?.items as Item[]) ?? 0;
    if (from < 1 || rows.length !== to - from + 1 || width === 0 || this.live() !== sides[0] + width + sides[1]) return false;
    if (this.current().piece.construction === 'flat' && this.nextSide() !== (faceOf(rows[0]?.items as Item[]) === 'p' ? 'WS' : 'RS')) return false;
    const main = this.yarnNow();
    this.own = true;
    this.add(rows.map((r): Row => {
      const items = this.dyed(r.items as Item[], main);
      const st = faceOf(items);
      const [first, last] = (st === 'p' ? [sides[1], sides[0]] : sides).map((n): Item[] => (n > 0 ? [{ st, n }] : []));
      return { row: merged([...first as Item[], ...items, ...last as Item[]]) };
    }));
    this.own = false;
    this.chartNow = { draft: this.current(), panel, next: to, sides };
    return true;
  }

  /** Mailles d'un rang du dessin, chacune dans le fil de sa teinte ; `main` n'est pas repete. */
  private dyed(items: readonly Item[], main: string | undefined): Item[] {
    return items.map((i): Item => {
      const { yarn: shade, ...st } = i as Extract<Item, { st: string }>;
      const yarn = this.yarnOf(shade as string);
      return yarn === main ? st : { ...st, yarn };
    });
  }

  /** « Work rows 1-20 of Chart over center 35 sts » : autant de mailles unies de chaque cote ; `said` : mailles annoncees. */
  private inMiddle(panel: Panel, from: number, to: number, said: number | undefined): boolean {
    const width = consumption(this.rowsOfPanel(panel)[0]?.items as Item[]) ?? 0;
    const side = ((this.live() ?? 0) - width) / 2;
    if (side < 0 || !Number.isInteger(side) || (said !== undefined && said !== width)) return false;
    return this.placed(panel, from, to, [side, side]);
  }

  /** « With MC k10, with CC k9 », « K10 MC, k9 CC » : le fil apres les mailles, « k10 in MC ». */
  protected coded(raw: string): string {
    if (this.codes.size === 0) return raw;
    const w = COLOUR[this.lang];
    const keys = [...this.codes.keys()].join('|');
    const ahead = new RegExp(w.ahead.replace('KEY', keys), 'gi');
    const several = [...raw.matchAll(ahead)].length > 1; // un seul : le fil de tout le rang
    return (several ? raw.replace(ahead, `$2 ${w.in} $1`) : raw).replace(new RegExp(w.behind.replace('KEY', keys), 'g'), `$1 ${w.in} $2`);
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
    const ending = (over[6] as string).split(w.ending)[0] as string;
    const at = this.diagnostics.length;
    const [before, after] = [over[1] as string, ending].map((x) => (x.trim() === '' ? [] : this.body(x.trim().replace(/,\s*$/, '').replace(w.end, '')).items)) as [Item[], Item[]];
    if (this.diagnostics.splice(at).some((x) => x.severity === 'error')) return this.lost(raw);
    const live = this.live();
    // Du jersey uni de chaque cote : la place du diagramme vaut aussi pour les rangs suivants
    const wide = Number(over[5]);
    const row = this.rowsOfPanel(panel)[from - 1]?.items as Item[] | undefined;
    const face = row && faceOf(row);
    const main = this.yarnNow();
    const start = plainRun(before, main, 0);
    const end = start && live !== undefined ? plainRun(after, main, live - start.n - wide) : undefined;
    if (start && end && start.n + end.n > 0 && [start, end].every((x) => x.n === 0 || x.st === face) && live === start.n + wide + end.n && consumption(row ?? []) === wide
      && this.placed(panel, from, to, face === 'p' ? [end.n, start.n] : [start.n, end.n])) return true;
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
    const middle = w.middle.exec(s);
    const on = middle && this.coloured(middle[3] as string);
    if (on) return this.inMiddle(on, Number(middle[1] ?? 1), Number(middle[2] ?? this.rowsOfPanel(on).length), middle[4] === undefined ? undefined : Number(middle[4])) || this.lost(s);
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
