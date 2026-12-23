// Tours partages par des marqueurs poses a des comptes donnes : mise en place avec des diminutions reparties dans chaque
// zone, panneaux tricotes entre deux marqueurs, puis suite dans les motifs jusqu'a une longueur. Manche dont le diagramme
// commence en son milieu et s'elargit avec elle.

import { isItemRepeat } from '../model/pattern.ts';
import type { Item, Row } from '../model/pattern.ts';
import { columnsOf, cropped, spreadInto } from './halves.ts';
import { readNumber } from './lexicon.ts';
import { advanced, layoutRow, layoutWidth, used } from './panel.ts';
import type { Layout } from './panel.ts';
import { LENGTH } from './prose_lexicon.ts';
import type { Panel } from './prose_panel.ts';
import { ProseTopDown } from './prose_topdown.ts';
import { ZONES } from './prose_zones_lexicon.ts';
import type { Zones } from './prose_zones_lexicon.ts';
import type { Draft } from './read.ts';
import { made, merged } from './row_tools.ts';

/** Reperes d'un tour, en mailles depuis le debut du tour tel que l'outil le garde. */
interface Marks {
  draft: Draft;
  /** Mailles avant chaque marqueur. */
  at: number[];
  /** Vrai une fois les marqueurs poses dans un tour tricote. */
  placed: boolean;
}

/** Diagramme tricote en son milieu : mailles `from` a `to` d'un tour ou des mailles unies l'entourent. */
interface Centred {
  draft: Draft;
  layout: Layout;
  from: number;
  to: number;
}

/** Une zone d'un tour, entre deux marqueurs : ses instructions. */
type Zone = string[];

/** Mailles unies de part et d'autre d'un diagramme qui s'elargit : plus qu'aucune manche n'en gagne. */
const MARGIN = 100;

export abstract class ProseZones extends ProseTopDown {
  private marks: Marks | undefined;
  private centred: Centred | undefined;
  /** Mailles dont le patron a decale le debut du tour ; l'outil le garde a sa place. */
  protected readonly shifted = new Map<Draft, number>();
  /** Mailles du tour avant le marqueur de cote. */
  protected readonly sideMark = new Map<Draft, number>();
  /** Mailles que le dernier tour laisse avant sa fin. */
  protected readonly leftOver = new Map<Draft, number>();

  private get z(): Zones {
    return ZONES[this.lang];
  }

  protected override opened(s: string): boolean {
    return this.placing(s) || this.shift(s) || this.zoned(s) || this.beginCentred(s) || super.opened(s);
  }

  protected override shapeStep(s: string): boolean {
    return this.grow(s) || this.goOn(s) || this.stopShort(s) || super.shapeStep(s);
  }

  // ----- Marqueurs -----

  private placing(s: string): boolean {
    const m = this.z.place.exec(s);
    const d = this.current();
    if (!m || d.piece.construction !== 'round') return false;
    const live = this.live();
    if (live === undefined) return this.lost(s);
    const at = [Number(m[1])];
    for (const x of (m[2] as string).matchAll(this.z.another)) at.push((at.at(-1) as number) + Number(x[1]));
    const rest = live - (at.at(-1) as number);
    if (rest < 0 || (m[3] !== undefined && Number(m[3]) !== rest)) {
      this.report('error', 'count-check', `le patron annonce ${m[3] ?? 0} mailles après le dernier marqueur, la lecture en donne ${rest}`);
    }
    if (rest >= 0) this.marks = { draft: d, at, placed: false };
    return true;
  }

  private shift(s: string): boolean {
    const m = this.z.shift.exec(s);
    const d = this.current();
    if (!m || d.piece.construction !== 'round') return false;
    const n = Number(m[1]);
    this.shifted.set(d, (this.shifted.get(d) ?? 0) + n);
    this.report('warning', 'shifted', `début du tour décalé de ${n} maille${n > 1 ? 's' : ''} par le patron : gardé à sa place ici, les mailles comptées ensuite depuis lui en tiennent compte`);
    return true;
  }

  // ----- Tours par zones -----

  /** « *A*, B ; repeter de * a * » et « *A ; repeter » : le tour en toutes lettres. */
  private unstarred(s: string): string {
    const { z } = this;
    const times = (x: string): number => (/^(?:once|une\b)/i.test(x) ? 1 : /^twice/i.test(x) ? 2 : readNumber(x.split(/\s+/)[0]?.toLowerCase() ?? '') ?? 1);
    const list = (...parts: (string | undefined)[]): string => parts.map((x) => (x ?? '').replace(/^[\s,;.]+|[\s,;.]+$/g, '')).filter((x) => x !== '').join(', ');
    const a = z.between.exec(s);
    if (a) return list(a[1], a[2], a[3], ...Array.from({ length: times(a[4] as string) }, () => a[2]), a[5]);
    const b = z.again.exec(s);
    return b ? list(b[1], ...Array.from({ length: 1 + times(b[3] as string) }, () => b[2]), b[4]) : s;
  }

  /** Tour qui va d'un marqueur a l'autre ; faux s'il n'en est pas un, ou si aucun marqueur n'a ete pose a un compte donne. */
  private zoned(s: string): boolean {
    const { z, marks } = this;
    const m = z.round.exec(s);
    const live = marks?.draft === this.current() ? this.live() : undefined;
    if (!m || !marks || live === undefined || !z.marker.test(m[1] as string)) return false;
    // des phrases peuvent suivre le tour, dont la place du marqueur de cote
    const [steps = '', ...after] = (m[1] as string).split(/(?<=\p{L}{2}|\))\.\s+(?=\p{Lu})/u);
    const said = /\s*[—–=-]\s*(\d+)\s*(?:sts?|m)\b[^,;]*$/i.exec(steps);
    const tokens = this.unstarred(said ? steps.slice(0, said.index) : steps).replace(/[.\s]+$/, '').split(z.split).map((x) => x.trim()).filter((x) => x !== '');
    const zones: Zone[] = [[]];
    for (const x of tokens) {
      if (z.slip.test(x)) zones.push([]);
      else (zones.at(-1) as Zone).push(x);
    }
    const ends = [0, ...marks.at, live];
    const widths = ends.slice(1).map((x, i) => x - (ends[i] as number));
    const cites = tokens.flatMap((x) => z.cite.exec(x) ?? []).length > 0 ? tokens.map((x) => z.cite.exec(x)).filter((x) => x !== null) : [];
    if (!(cites.length > 0 ? this.panelZones(cites, widths) : this.stepZones(zones, widths, marks))) return this.lost(steps);
    if (said) this.checkCount(`(${said[1] as string} ${this.lang === 'en' ? 'sts' : 'm'})`);
    for (const x of after) {
      const side = z.side.exec(x);
      if (side) this.sideMark.set(marks.draft, Number(side[1]));
      else this.skip(x);
    }
    return true;
  }

  /** Zone unie : (1) diminuer ou augmenter, (2) combien. */
  private plainZone(zone: Zone): RegExpExecArray | null {
    return this.z.plain.exec(zone.join(', '));
  }

  /** Une zone unie avec ses diminutions, ou les points d'une zone, sur `width` mailles. */
  private zoneItems(zone: Zone, width: number): Item[] | undefined {
    const plain = this.plainZone(zone);
    if (plain) {
      const n = Number(plain[2] ?? 0);
      const knit: Item[] = [{ st: 'k', n: width }];
      return n === 0 ? knit : spreadInto(knit, width, this.z.dec.test(plain[1] as string) ? 'dec' : 'inc', n);
    }
    const at = this.diagnostics.length;
    const { items } = this.body(zone.join(', '));
    const lost = this.diagnostics.splice(at).some((x) => x.severity === 'error');
    return !lost && used(items) === width ? items : undefined;
  }

  private stepZones(zones: readonly Zone[], widths: readonly number[], marks: Marks): boolean {
    if (zones.length !== widths.length) return false;
    const rows = zones.map((x, i) => this.zoneItems(x, widths[i] as number));
    if (rows.some((x) => x === undefined)) return false;
    const list = rows as Item[][];
    this.add([{ row: merged(list.flatMap((x, i): Item[] => (i === 0 ? x : [{ st: marks.placed ? 'sm' : 'pm' }, ...x]))) }]);
    let done = 0;
    marks.at = list.slice(0, -1).map((x) => (done += made(x) ?? Number.NaN));
    marks.placed = true;
    if (zones.some((x) => this.plainZone(x)?.[2] !== undefined)) {
      this.report('warning', 'placed', 'diminutions ou augmentations réparties entre les marqueurs : places choisies par l\'outil');
    }
    return true;
  }

  /** Panneaux entre deux marqueurs : les zones qui ont leur largeur ; les autres se tricotent a l'endroit. */
  private panelZones(cites: readonly RegExpExecArray[], widths: readonly number[]): boolean {
    const { marks } = this;
    const [first] = cites;
    const name = first?.[3] ?? first?.[5];
    const row = Number(first?.[2] ?? first?.[4]);
    const panel = name === undefined ? undefined : this.panelNamed(name) ?? this.onlyPanel();
    if (!marks || !panel || cites.some((x) => (x[3] ?? x[5]) !== name || Number(x[2] ?? x[4]) !== row)) return false;
    const n = Number(first?.[1] ?? panel.sts?.[1]);
    if (!(n > 0) || widths.filter((x) => x === n).length !== cites.length) return false;
    const rows = this.fittedRows(panel, n);
    if (!rows?.[row - 1]) return false;
    this.panelRound(widths.map((x) => (x === n ? [{ name: panel.name, rows, at: row - 1 }] : [{ face: 'k', n: x }])), marks);
    return true;
  }

  private panelRound(layout: Layout, marks: Marks): void {
    this.add([{ row: layoutRow(layout, 'RS', marks.placed ? 'sm' : 'pm') }]);
    marks.placed = true;
    this.remember(marks.draft, advanced(layout));
  }

  // ----- Suite dans les motifs -----

  /** Suite jusqu'a une longueur, en finissant sur un rang pair ou impair du motif. */
  private goOn(s: string): boolean {
    const { z } = this;
    const layout = z.go.test(s) && LENGTH.test(s) ? this.layoutNow() : undefined;
    if (!layout || this.current().piece.construction !== 'round') return false;
    let n = this.moreRows(s);
    if (n === undefined) return this.lost(s);
    const said = z.parity.exec(s)?.[1];
    const motif = layout.flat().find((p) => 'rows' in p);
    if (said !== undefined && motif && motif.rows.length % 2 === 0 && ((motif.at + n) % 2 === 0) !== z.even.test(said)) n++;
    this.add(this.straight(n) ?? []);
    return true;
  }

  private stopShort(s: string): boolean {
    const m = this.z.short.exec(s);
    if (!m || this.current().piece.construction !== 'round') return false;
    this.leftOver.set(this.current(), Number(m[1]));
    return true;
  }

  // ----- Diagramme centre sur une manche -----

  /** Diagramme commence « a votre taille » : ses mailles du milieu, autant de chaque cote. */
  private beginCentred(s: string): boolean {
    const m = this.z.centred.exec(s);
    const d = this.current();
    const live = m && d.piece.construction === 'round' ? this.live() : undefined;
    const panel = m ? this.onlyPanel() : undefined;
    if (!m || live === undefined) return false;
    const width = panel && this.widthOfPanel(panel);
    const rows = panel && width !== undefined ? this.fittedRows(panel, width) : undefined;
    const row = Number(m[2]) - 1;
    const from = width === undefined ? Number.NaN : MARGIN + (width - live) / 2;
    if (!panel || !rows?.[row] || !Number.isInteger(from) || from < 0) return this.lost(s);
    const layout: Layout = [[{ face: 'k', n: MARGIN }, { name: panel.name, rows, at: row }, { face: 'k', n: MARGIN }]];
    this.centred = { draft: d, layout, from, to: from + live };
    this.report('warning', 'panel', `« ${panel.name} » : ses ${Math.min(live, width as number)} mailles du milieu`);
    return this.addCentred(1) || this.lost(s);
  }

  private widthOfPanel(p: Panel): number | undefined {
    if (p.sts?.[0] === 0) return p.sts[1];
    const first = this.rowsOfPanel(p)[0]?.items;
    return Array.isArray(first) ? used(first) : undefined;
  }

  /** `n` tours du diagramme centre ; `wider` : le dernier gagne une maille a chaque bout. */
  private addCentred(n: number, wider = false): boolean {
    const c = this.centred;
    if (!c) return false;
    const rows: Row[] = [];
    for (let i = 0; i < n; i++) {
      const whole = layoutRow(c.layout, 'RS');
      const width = layoutWidth(c.layout);
      const part = (from: number, to: number): Item[] | undefined => columnsOf(whole, width, from, to);
      let row = part(c.from, c.to);
      if (wider && i === n - 1) {
        const [a, b, x, y] = [part(c.from - 1, c.from), part(c.from, c.from + 1), part(c.to - 1, c.to), part(c.to, c.to + 1)];
        const middle = part(c.from + 1, c.to - 1);
        const inc = (y1: Item[], st: string): Item => ({ st: y1[0] && !isItemRepeat(y1[0]) && y1[0].st === 'p' ? 'm1p' : st });
        row = a && b && x && y && middle ? merged([...a, inc(b, 'm1r'), ...middle, inc(x, 'm1l'), ...y]) : undefined;
        c.from--;
        c.to++;
      }
      if (!row) return false;
      rows.push({ row });
      c.layout = advanced(c.layout);
    }
    this.add(rows);
    const now = cropped(c.layout, layoutWidth(c.layout), 'RS', true, c.from, c.to);
    if (now) this.remember(c.draft, now);
    return true;
  }

  /** Une maille de plus a chaque bout du tour, le diagramme s'elargissant d'autant. */
  private grow(s: string): boolean {
    const m = this.z.grow.exec(s);
    if (!m || this.centred?.draft !== this.current() || !this.layoutNow()) return false;
    const steps = [[m[1], m[2]], [m[3], m[4]]].map((x) => x.map((k) => Number(k ?? 0)) as [number, number]).filter(([, times]) => times > 0);
    for (const [every, times] of steps) {
      if (every < 1) return this.lost(s);
      for (let k = 0; k < times; k++) if (!this.addCentred(every, true)) return this.lost(s);
    }
    this.report('warning', 'shaping', `1 maille de plus à chaque bout, à une maille du bord : ${steps.map(([every, times]) => `${times} fois tous les ${every} tours`).join(', puis ')} ; les mailles gagnées continuent le diagramme`);
    this.checkCount(s);
    return true;
  }

  // ----- Listes d'intervalles fausses -----

  /**
   * « tous les 6 (6, 4) tours 3 (5, 8, 9) fois » : une valeur manque, ou est en trop. Les nombres de fois sont surs (une
   * valeur par taille) ; l'intervalle est le plus grand, parmi ceux qui l'entourent, qui tient dans la hauteur donnee ensuite.
   */
  private spaced(raw: string): string {
    const n = this.sizes?.length ?? 0;
    const i = this.size;
    if (n < 4 || i === undefined) return raw;
    const values = (x: string): number[] => (x.match(/\d+/g) ?? []).map(Number);
    const lists = [...raw.matchAll(this.z.spacing)].map((m) => ({ at: m.index, all: m[1] as string, every: values(m[1] as string), times: values(m[2] as string)[i] ?? 0, sure: values(m[2] as string).length === n }));
    if (!lists.some((x) => x.sure && x.every.length !== n && Math.abs(x.every.length - n) === 1)) return raw;
    const ways = lists.map((x) => {
      const near = x.every.length === n ? [x.every[i]] : x.every.length < n ? [x.every[i], x.every[i - 1]] : [x.every[i], x.every[i + 1]];
      return x.times === 0 ? [near[0] ?? 0] : [...new Set(near.filter((v) => v !== undefined && v > 0) as number[])].sort((a, b) => b - a);
    });
    const room = this.roomAhead();
    const [first = [0], second = [0]] = ways;
    const pairs = first.flatMap((a) => second.map((b) => [a, b] as const)).sort((a, b) => b[0] + b[1] - a[0] - a[1]);
    const total = ([a, b]: readonly [number, number]): number => a * (lists[0]?.times ?? 0) + b * (lists[1]?.times ?? 0);
    const best = pairs.find((p) => room === undefined || total(p) <= room) ?? pairs.at(-1);
    if (!best) return raw;
    let out = raw;
    [...lists.entries()].slice(0, 2).reverse().forEach(([k, x]) => {
      if (x.every.length === n) return;
      const value = String(best[k as 0 | 1]);
      out = out.slice(0, x.at) + value + out.slice(x.at + x.all.length);
      if (x.times > 0) this.report('warning', 'short-list', `« ${x.all} » : ${x.every.length} valeurs pour ${n} tailles, ${value} pris pour celle-ci`);
    });
    return out;
  }

  /** Rangs entre la piece en cours et la prochaine longueur donnee. */
  private roomAhead(): number | undefined {
    if (this.drafts.length === 0) return undefined;
    const at = this.diagnostics.length;
    const next = this.lines.slice(this.line, this.line + 8).map((x) => super.resolve(x)).find((x) => LENGTH.test(x));
    const total = next === undefined ? undefined : this.rowsFor(next, (rows) => ({ rows, say: '' }));
    this.diagnostics.splice(at);
    return total === undefined ? undefined : total - this.done();
  }

  override resolve(raw: string): string {
    return super.resolve(this.resolved ? raw : this.spaced(raw));
  }
}
