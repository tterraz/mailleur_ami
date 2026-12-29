// Panneaux et diagrammes ecrits rang par rang, puis cites dans les rangs d'une piece : « work Row 1 of cable panel over
// center 32 sts », « [Row 5, K2] twice, Row 5 » ; « work even in pats » et augmentations qui continuent les motifs.

import { isItemRepeat } from '../model/pattern.ts';
import type { Item, Row } from '../model/pattern.ts';
import { key, readNumber, readStitch } from './lexicon.ts';
import { passages, rowLine } from './prose_line.ts';
import { advanced, fit, layoutRow, layoutWidth, madeBy, shapedRow, used } from './panel.ts';
import type { Layout, Part, Plain } from './panel.ts';
import { differences, likeness, stitches } from './drawn_rows.ts';
import { cropped, withoutMarkers } from './halves.ts';
import { holeEnd, holeText } from './holes.ts';
import { mended } from './mend.ts';
import { PANEL } from './prose_panel_lexicon.ts';
import { ProseShape } from './prose_shape.ts';
import type { Way } from './prose_shape.ts';
import { SHAPE } from './prose_shape_lexicon.ts';
import { rowNumbers } from './prose_stitches.ts';
import { YARNS } from './prose_yarns_lexicon.ts';
import { STITCHES } from './prose_lexicon.ts';
import type { Draft } from './read.ts';
import { asTheyAppear } from './row_tools.ts';

export interface Panel {
  name: string;
  /** Multiple de (0) mailles, plus (1) ; (0) nul : exactement (1). */
  sts?: [number, number];
  lines: { line: number; text: string }[];
  /** Rangs lus, une fois demandes ; `appear` : comme les mailles se presentent ; undefined : non compris. */
  rows?: { items: Item[] | 'appear' | undefined; line: number; phrase: string }[];
  /** Rangs ajustes a un nombre de mailles. */
  fitted: Map<number, Item[][] | undefined>;
  /** Lu dans une image du PDF : ligne de son titre. */
  drawn?: number;
  /** Le meme diagramme, dessine : rangs compris ; `used` : il a remplace le texte. */
  pair?: { rows: NonNullable<Panel['rows']>; used: boolean };
  /** Diagramme dessine dont le texte existe aussi. */
  written?: true;
}

/** Point tenant la place d'un rang de diagramme dans un rang lu : « k9001 » pour le rang 1. */
const HOLD = 9000;

export abstract class ProsePanel extends ProseShape {
  protected lines: readonly string[] = [];
  protected readonly panels: Panel[] = [];
  /** Lignes qui definissent un panneau ou un croisement. */
  private readonly defines = new Set<number>();
  private readonly defined: { line: number; phrase: string }[] = [];
  private readonly crosses: { line: number; text: string; name: string; st: string }[] = [];
  /** Bandes de chaque piece, apres `at` rangs. */
  private readonly laid = new Map<Draft, { at: number; layout: Layout }[]>();
  /** Rangs d'une piece qui citent un diagramme, par numero. */
  private readonly chartRows = new Map<Draft, Map<number, string>>();

  /** Rangs a diagramme deja faits a la mise en place : `from`, leur premier rang ; `width`, mailles du diagramme ensuite. */
  private readonly setUp = new Map<Draft, { from: number; done: number; width: number }>();

  private replaying = false;

  /** Traduction de l'utilisateur pour une phrase. */
  protected abstract translationOf(phrase: string): string | undefined;

  private get q(): (typeof PANEL)['en'] | (typeof PANEL)['fr'] {
    return PANEL[this.lang];
  }

  // ----- Definitions -----

  /** Repere les definitions dans tout le patron : elles peuvent suivre les rangs qui les citent. */
  protected scan(text: string): void {
    this.lines = text.split(/\r?\n/);
    const { q } = this;
    const t = STITCHES[this.lang];
    let open: Panel | undefined;
    this.lines.forEach((raw, i) => {
      const line = i + 1;
      const s = raw.replace(/^###\s+/, '').trim();
      const drawn = q.drawn.exec(raw);
      if (drawn) {
        open = { name: drawn[1] as string, lines: [], fitted: new Map(), drawn: line };
        this.panels.push(open);
        this.defines.add(line);
        return;
      }
      const colours = q.colours.exec(raw)?.[1];
      if (colours !== undefined) {
        for (const x of colours.matchAll(/(C\d+)\s+(#[0-9a-f]{6})(?:\s+\(([^)]+)\))?/gi)) {
          this.shades.set(x[1] as string, x[2] as string);
          if (x[3] !== undefined && /^[A-Z]{1,3}\d?$/.test(x[3])) this.legend.set(x[1] as string, x[3]);
        }
        this.defines.add(line);
        return;
      }
      const cross = q.cross.exec(s);
      if (cross) {
        this.cross(cross, line, s);
        return;
      }
      const head = q.head.exec(s);
      const chart = head ? null : q.chart.exec(s);
      if (head || chart) {
        open = { name: ((head ?? chart) as RegExpExecArray)[1] as string, lines: [], fitted: new Map() };
        if (head?.[2] !== undefined) open.sts = [0, Number(head[2])];
        else if (head) open.sts = [Number(head[3]), Number(head[4])];
        this.panels.push(open);
        if (/\)\.?$/.test(s) && !/:/.test(s)) this.defines.add(line); // « Torsades (panneau de 20 m.) » : un titre sans deux-points
        return;
      }
      if (!open) return;
      if (q.again.test(s)) {
        this.defines.add(line);
        open = undefined;
        return;
      }
      // plusieurs rangs dans la meme ligne, et la phrase qui finit le panneau
      const parts = passages(s, this.lang);
      const last = parts.length > 1 && q.again.test(parts[parts.length - 1] as string) ? parts.pop() : undefined;
      const found = parts.map((x) => this.ranked(x)).map((text) => ({ text, row: t.defRow.exec(rowLine(text, this.lang).text) }));
      if (found.length > 0 && found.every((x) => x.row)) {
        for (const { text, row } of found) {
          const [n = 0] = rowNumbers(row?.[1] as string);
          if (open && open.lines.length > 0 && n === 1) open = undefined; // une autre numerotation commence
          if (!open) break;
          open.lines.push({ line, text });
          this.defines.add(line);
        }
        if (last !== undefined) open = undefined;
      } else if (/^###/.test(raw) || this.p.castOn.test(s)) open = undefined;
    });
  }

  /** « 3rd and 5th rows: … » → « Rows 3, 5: … ». */
  private ranked(s: string): string {
    const m = YARNS[this.lang].ordinals.exec(s);
    return m ? `${m[2] as string} ${((m[1] as string).match(/\d+/g) ?? []).join(', ')}${m[3] as string}: ${m[4] as string}` : s;
  }

  /** Vrai si la ligne en cours sert a une definition, lue seulement si un rang la cite. */
  protected definitionLine(s: string): boolean {
    if (!this.defines.has(this.line)) return false;
    this.defined.push({ line: this.line, phrase: s });
    return true;
  }

  /** Definitions jamais employees : laissees de cote, comme toute phrase sans effet. */
  protected unusedPanels(): void {
    this.pairDrawn();
    const read = new Set(this.panels.filter((p) => p.rows || p.written).flatMap((p) => p.lines.map((l) => l.line)));
    // un diagramme dessine laisse de cote tient en une ligne : son titre
    for (const p of this.panels) {
      if (p.drawn === undefined) continue;
      for (const l of p.lines) read.add(l.line);
      if (p.rows || p.written) read.add(p.drawn);
    }
    this.skipped.push(...this.defined.filter((x) => !read.has(x.line) && !this.crosses.some((c) => c.line === x.line)));
    this.skipped.sort((a, b) => a.line - b.line);
  }

  /** « BACK CROSS (BC) over 6 sts: sl 3 sts to cn…; K3, then K3 from cn. » */
  private cross(m: RegExpExecArray, line: number, text: string): void {
    const name = m[1] as string;
    const [held, over] = [Number(m[2]), Number(m[5])];
    const front = this.q.front.test(m[3] as string);
    const [first, last] = [(m[4] || 'k').toLowerCase(), (m[6] || 'k').toLowerCase()];
    // le dessus du croisement est a l'endroit ; un dessous a l'envers : LPC, RPC
    const [top, under] = front ? [last, first] : [first, last];
    if (Number(m[7]) !== held || top !== 'k' || readStitch(name, this.lang)) return;
    const st = `${front ? held : over}/${front ? over : held}${front ? 'L' : 'R'}${under === 'p' ? 'P' : ''}C`;
    if (!readStitch(st, 'en')) return;
    this.crosses.push({ line, text, name, st });
    this.defines.add(line);
  }

  /** Rangs d'un panneau, sans message ni memoire : la lecture qui compte vient quand un rang le cite. */
  private quietRows(p: Panel): NonNullable<Panel['rows']> {
    const at = this.diagnostics.length;
    const rows = this.rowsOfPanel(p);
    this.diagnostics.length = at;
    delete p.rows;
    return rows;
  }

  /** Teintes des jacquards dessines, par nom : « C1 » → « #a09f92 ». */
  protected readonly shades = new Map<string, string>();
  /** Fil de chaque teinte, si la legende du dessin le nomme. */
  protected readonly legend = new Map<string, string>();
  private paired = false;

  /** Rapproche chaque diagramme dessine du texte qui donne les memes rangs, quels que soient leurs noms. */
  private pairDrawn(): void {
    if (this.paired) return;
    this.paired = true;
    const texts = this.panels.filter((p) => !p.drawn && p.lines.length > 0).map((p) => ({ p, rows: this.quietRows(p) }));
    for (const d of this.panels.filter((p) => p.drawn && p.lines.length > 0)) {
      const rows = this.quietRows(d);
      const items = rows.map((r) => r.items);
      const [best] = texts.filter((x) => !x.p.pair).map((x) => ({ ...x, like: likeness(x.rows.map((r) => r.items), items) })).sort((a, b) => b.like - a.like);
      if (!best || best.like < 0.6) continue;
      best.p.pair = { rows, used: false };
      d.written = true;
    }
  }

  /** Diagrammes qu'un rang peut citer. */
  private known(): Panel[] {
    this.pairDrawn();
    return this.panels.filter((p) => p.lines.length > 0 && !p.written);
  }

  /** Le texte et le dessin ne disent pas la meme chose : signale une fois. */
  private compare(p: Panel, rows: NonNullable<Panel['rows']>): void {
    if (!p.pair) return;
    const { once, again } = differences(rows.map((r) => r.items), p.pair.rows.map((r) => r.items));
    const list = (n: number[]): string => `rang${n.length > 1 ? 's' : ''} ${n.join(', ')}`;
    if (once.length > 0) this.report('warning', 'drawn', `« ${p.name} », ${list(once)} : le dessin et le texte diffèrent ; texte gardé`);
    if (again.length > 0) this.report('warning', 'drawn', `« ${p.name} », ${list(again)} : le dessin et le texte diffèrent dès que le motif se répète`);
  }

  /** Le texte du rang `row` ne va pas sur `n` mailles : prend le dessin, s'il va. */
  private toDrawn(p: Panel, row: number, n: number): boolean {
    const drawn = p.pair?.rows[row]?.items;
    if (!p.pair || p.pair.used || !p.rows || !Array.isArray(drawn) || !fit(drawn, n)) return false;
    p.pair.used = true;
    const { rows } = p.pair;
    p.rows = p.rows.map((r, i) => (Array.isArray(rows[i]?.items) ? { ...r, items: rows[i]?.items } : r));
    p.fitted.clear();
    this.report('warning', 'drawn', `« ${p.name} » : le rang ${row + 1} écrit ne tombe pas juste sur ${n} mailles, le rang dessiné si ; suite tricotée d'après le dessin`);
    return true;
  }

  /** Panneau cite par son nom, ou le seul du patron si le nom ne dit rien de plus. */
  protected panelNamed(name: string): Panel | undefined {
    const words = (s: string): string => key(s).replace(this.q.filler, ' ').replace(/\s+/g, ' ').trim();
    const want = words(name);
    const known = this.known();
    if (want === '') return known.length === 1 ? known[0] : undefined;
    const all = known.filter((p) => words(p.name) === want);
    // le texte passe avant un dessin du meme nom qui ne dit pas la meme chose
    const found = all.some((p) => !p.drawn) ? all.filter((p) => !p.drawn) : all;
    return found.length === 1 ? found[0] : undefined;
  }

  /** Lit les rangs d'un panneau, chacun a sa ligne ; une erreur par rang non compris. */
  protected rowsOfPanel(p: Panel): NonNullable<Panel['rows']> {
    if (p.rows) return p.rows;
    const t = STITCHES[this.lang];
    const { line, original, resolved } = this;
    const read = new Map<number, NonNullable<Panel['rows']>[number]>();
    let others: { parity: number; row: NonNullable<Panel['rows']>[number] } | undefined;
    for (const l of p.lines) {
      this.line = l.line;
      this.original = l.text;
      this.resolved = false;
      const { text, alternate } = rowLine(holeText(this.plain(this.resolve(this.translationOf(l.text) ?? l.text))), this.lang);
      const m = t.defRow.exec(text);
      const ids = rowNumbers(m?.[1] ?? '');
      const steps = m?.[2] ?? '';
      const same = this.q.same.exec(steps)?.[1];
      const from = same === undefined ? undefined : read.get(Number(same)) ?? others?.row;
      let items: Item[] | 'appear' | undefined = 'appear';
      if (from) items = from.items;
      else if (!t.appear.test(steps)) {
        const at = this.diagnostics.length;
        items = this.body(steps).items;
        const lost = this.diagnostics.splice(at).some((x) => x.severity === 'error');
        const [n = 0] = ids;
        const end = lost ? undefined : holeEnd(items);
        if (end) {
          this.report('warning', 'panel', `« ${p.name} », rang ${n} : ${end.why}`);
          items = end.items;
        }
        const drawn = p.pair?.rows[n - 1]?.items;
        if ((lost || items.length === 0) && Array.isArray(drawn)) {
          this.report('warning', 'drawn', `rang ${n} de « ${p.name} » non compris : pris dans le dessin`);
          items = drawn;
        } else if (lost || items.length === 0) {
          this.report('error', 'unparsed-row', `rang de « ${p.name} » à traduire : « ${l.text} »`);
          items = undefined;
        }
      }
      const row = { items, line: l.line, phrase: l.text };
      for (const i of ids) read.set(i, row);
      const all = t.allOthers.exec(m?.[1] ?? '');
      if (alternate) others = { parity: alternate.parity, row };
      else if (all) others = { parity: t.even.test(all[0]) ? 0 : 1, row };
    }
    [this.line, this.original, this.resolved] = [line, original, resolved];
    let top = Math.max(0, ...read.keys());
    if (others && top % 2 !== others.parity) top++;
    p.rows = Array.from({ length: top }, (_, i) => read.get(i + 1) ?? (others && (i + 1) % 2 === others.parity ? others.row : undefined)
      ?? { items: undefined, line: p.lines[0]?.line ?? line, phrase: p.name });
    this.compare(p, p.rows);
    return p.rows;
  }

  /** Croisements nommes par le patron, ecrits comme ceux de l'outil. */
  protected override plain(s: string): string {
    return super.plain(this.crosses.reduce((t, c) => t.replace(new RegExp(`(?<![\\p{L}\\d])${c.name}(?![\\p{L}\\d])`, 'gu'),
      this.lang === 'en' ? c.st : c.st.replace(/^(\d+)\/(\d+)([LR])(P?)C$/, (_, a, b, d, u) => `tors. ${a as string}/${b as string} ${d === 'L' ? 'g.' : 'd.'}${u ? ' env.' : ''}`)), s));
  }

  /**
   * Rangs du panneau sur `n` mailles. Un rang non compris, ou qui ne tombe pas juste, est tricote comme les mailles se
   * presentent, avec une erreur a sa ligne ; undefined si le panneau ne retrouve pas ses `n` mailles a la fin.
   */
  protected fittedRows(p: Panel, n: number): Item[][] | undefined {
    if (p.fitted.has(n)) return p.fitted.get(n);
    const rows = this.rowsOfPanel(p);
    const flat = this.current().piece.construction === 'flat';
    const { line, original } = this;
    const fail = (at: number, phrase: string, why: string): void => {
      [this.line, this.original] = [at, phrase];
      this.report('error', 'panel', `« ${p.name} » sur ${n} mailles : ${why}`);
      [this.line, this.original] = [line, original];
    };
    const out: Item[][] = [];
    let width = n;
    const wrong = p.sts && (p.sts[0] === 0 ? n !== p.sts[1] : n < p.sts[1] || (n - p.sts[1]) % p.sts[0] !== 0);
    for (const [i, r] of rows.entries()) {
      const before = out[out.length - 1];
      const plain = before ? asTheyAppear(before, flat) : [{ st: 'k', until: 0 }];
      let items = r.items === undefined || r.items === 'appear' ? undefined : fit(r.items, width);
      if (!items && Array.isArray(r.items) && this.toDrawn(p, i, width)) return this.fittedRows(p, n);
      const mend = !items && Array.isArray(r.items) && !flat && before ? mended(r.items, before, width) : undefined;
      if (mend) {
        [this.line, this.original] = [r.line, r.phrase];
        this.report('warning', 'panel', `« ${p.name} », rang ${i + 1} : « ${mend.from} » lu « ${mend.to} », seul croisement qui tombe juste sur les mailles du rang précédent`);
        [this.line, this.original] = [line, original];
        items = mend.items;
      }
      if (!items && Array.isArray(r.items)) fail(r.line, r.phrase, `le rang ${i + 1} ne tombe pas juste (${width} mailles à ce rang)`);
      items ??= plain && fit(plain, width);
      if (!items) {
        fail(r.line, r.phrase, `rang ${i + 1} impossible à compléter`);
        p.fitted.set(n, undefined);
        return undefined;
      }
      out.push(items);
      width = madeBy(items);
    }
    const good = width === n && out.length > 0 ? out : undefined;
    if (!good) fail(p.lines[0]?.line ?? line, p.name, `${width} mailles après le dernier rang`);
    // rangs justes sur un autre nombre que celui du titre : le titre se trompe
    if (wrong && p.sts) {
      const said = p.sts[0] === 0 ? `${p.sts[1]} mailles` : `un multiple de ${p.sts[0]} plus ${p.sts[1]}`;
      this.report(good ? 'warning' : 'error', 'panel-width', `« ${p.name} » annoncé sur ${said}, tricoté sur ${n}${good ? ' : ses rangs y tombent juste' : ''}`);
    }
    p.fitted.set(n, good);
    return good;
  }

  // ----- Rang qui pose les panneaux -----

  /** Bandes de la piece en cours, si son dernier rang est bien le leur. */
  protected layoutNow(): Layout | undefined {
    const d = this.current();
    const states = this.laid.get(d);
    const last = states?.[states.length - 1];
    return last && last.at === this.unfoldedRows(d) ? last.layout : undefined;
  }

  protected remember(d: Draft, layout: Layout): void {
    this.laid.set(d, [...(this.laid.get(d) ?? []), { at: this.unfoldedRows(d), layout }]);
  }

  /** « Next row (RS): K2 (edge sts), PM; P11; PM; work Row 1 of cable panel over center 32 sts; PM; P11, PM, end K2. » */
  protected panelRow(s: string): boolean {
    const { q } = this;
    const colon = s.indexOf(':');
    const steps = s.slice(colon + 1).trim();
    const marks = SHAPE[this.lang].mark;
    const said = /\s*[—–=]\s*(\d+)\s*(?:sts?|m)\b\.?\s*$/i.exec(steps);
    const tokens = (said ? steps.slice(0, said.index) : steps).replace(/\.\s*$/, '').split(/[,;](?![^(]*\))/).map((x) => x.trim()).filter((x) => x !== '');
    if (!tokens.some((x) => q.cite.test(x))) return false;
    const zones: Part[][] = [[]];
    const panels: { panel: Panel; n: number; row: number }[] = [];
    for (const token of tokens) {
      const note = [...token.matchAll(/\(([^)]*)\)/g)].map((m) => m[1] as string).join(' ');
      const x = token.replace(/\s*\([^)]*\)/g, '').replace(q.lead, '').trim();
      const zone = zones[zones.length - 1] as Part[];
      if (x === '' || q.ignored.test(x)) continue;
      if (marks.test(x)) {
        zones.push([]);
        continue;
      }
      const c = q.cite.exec(x);
      if (c) {
        const panel = this.panelNamed(c[2] as string);
        if (!panel) return false;
        const at = Number(c[1] ?? 1) - 1;
        panels.push({ panel, n: Number(c[3]), row: at });
        zone.push({ name: panel.name, rows: [], at });
        continue;
      }
      const from = this.diagnostics.length;
      const { items } = this.body(x);
      const lost = this.diagnostics.splice(from).some((d) => d.severity === 'error');
      const [one] = items;
      if (lost || items.length !== 1 || !one || isItemRepeat(one) || (one.st !== 'k' && one.st !== 'p') || one.until !== undefined) return false;
      const plain: Plain = { face: one.st, n: one.n ?? 1 };
      if (q.edge.test(note)) plain.edge = true;
      zone.push(plain);
    }
    let k = 0;
    for (const zone of zones) {
      for (const part of zone) {
        if ('face' in part) continue;
        const { panel, n, row } = panels[k++] as (typeof panels)[number];
        const rows = this.fittedRows(panel, n);
        if (!rows || !rows[row]) return this.lost(s);
        part.rows = rows;
      }
    }
    const live = this.live();
    const width = layoutWidth(zones);
    if (live !== undefined && live !== width) {
      this.report('error', 'panel', `les bandes de ce rang font ${width} mailles, il y en a ${live}`);
    }
    const side = /\((rs|ws|end|env)\b/i.exec(s.slice(0, colon));
    this.addRows('row', undefined, [], 1, this.sideOf(side?.[1]), undefined, { items: layoutRow(zones, 'RS', 'pm'), turn: false });
    this.remember(this.current(), advanced(zones));
    if (said) this.checkCount(`(${said[1] as string} ${this.lang === 'en' ? 'sts' : 'm'})`);
    return true;
  }

  /** La piece n'a plus que les colonnes `from` a `to` de ces bandes, larges de `width` mailles et tricotees `rows` rangs plus loin. */
  protected narrowed(d: Draft, layout: Layout, width: number, rows: number, from: number, to: number): void {
    let now = layout;
    for (let i = 0; i < rows; i++) now = advanced(now);
    const left = cropped(now, width, this.nextSide(), false, from, to);
    if (left) this.remember(d, left);
  }

  /** Le seul diagramme du patron ; undefined s'il y en a plusieurs. */
  protected onlyPanel(): Panel | undefined {
    const known = this.known();
    const written = known.filter((p) => !p.drawn);
    return written.length === 1 ? written[0] : known.length === 1 ? known[0] : undefined;
  }

  /** Rangs droits : les motifs continuent. */
  protected override straight(n: number): Row[] | undefined {
    let layout = this.layoutNow();
    if (!layout) return super.straight(n);
    const d = this.current();
    const round = d.piece.construction === 'round';
    const from = this.unfoldedRows(d);
    let side = round ? 'RS' as const : this.nextSide();
    const rows: Row[] = [];
    const states = [...(this.laid.get(d) ?? [])];
    for (let i = 0; i < n; i++) {
      rows.push({ row: layoutRow(layout, side) });
      layout = advanced(layout);
      states.push({ at: from + i + 1, layout });
      if (!round) side = side === 'RS' ? 'WS' : 'RS';
    }
    this.laid.set(d, states);
    return rows;
  }

  /** Un rang modifie, sur l'endroit, qui continue les motifs. */
  private shapedNow(way: Way, note?: string): boolean {
    const layout = this.layoutNow();
    const r = layout && shapedRow(layout, way);
    if (!r) return false;
    this.add([{ row: r.items, ...(note === undefined ? {} : { note }) }]);
    this.remember(this.current(), r.layout);
    return true;
  }

  protected override shaped(way: Way, every: number, times: number, now: boolean): boolean {
    if (!this.layoutNow()) return super.shaped(way, every, times, now);
    for (let t = 0; t < times; t++) {
      const even = t > 0 || !now ? every - 1 : 0;
      const rows = this.straight(even);
      if (rows) this.add(rows);
      if (this.current().piece.construction === 'flat' && this.nextSide() === 'WS') this.add(this.straight(1) ?? []);
      if (!this.shapedNow(way)) return false;
    }
    this.report('warning', 'shaping', `${times} fois 1 maille ${way === 'inc' ? 'de plus' : 'de moins'} de chaque côté, tous les ${every} rangs, après la lisière`);
    return true;
  }

  /** « Next row, inc row: K2, make 1 P-wise, work to last 2 sts, … » */
  protected shapedPanelRow(s: string): boolean {
    if (!this.layoutNow()) return false;
    const steps = s.slice(s.indexOf(':') + 1).replace(/\s*\([^)]*\)/g, '').trim();
    const m = this.q.shaped.exec(steps);
    if (!m || !this.shapedNow(this.q.inc.test(m[2] as string) ? 'inc' : 'dec')) return false;
    const said = /[—–=]\s*(\d+)\s*(?:sts?|m)\b/i.exec(steps);
    if (said && !this.otherSize(said)) this.checkCount(`(${said[1] as string} ${this.lang === 'en' ? 'sts' : 'm'})`);
    return true;
  }

  /** Compte donne pour la premiere taille seule, au milieu de listes par taille : signale s'il ne va pas a celle-ci. */
  private otherSize(said: RegExpExecArray): boolean {
    const n = this.sizes?.length ?? 0;
    const live = this.live();
    const raw = this.lines[this.line - 1] ?? '';
    if (n < 2 || !this.size || live === undefined || live === Number(said[1]) || !raw.includes(said[0])) return false;
    if (!new RegExp(String.raw`\d\s*\(\s*\d+(?:\s*,\s*\d+){${n - 2}}\s*\)`).test(raw)) return false;
    this.report('warning', 'one-size', `le patron n'annonce ici qu'un compte pour toutes les tailles, ${said[1] as string} mailles ; ${live} dans celle-ci`);
    return true;
  }

  /** « …work even for 3 more rows, then rep inc row on… every 4th row after for total of 3 incs each side ». */
  private repShaped(s: string): boolean {
    const m = this.q.repShaped.exec(s);
    if (!m || !this.layoutNow()) return false;
    const [even, every, total] = [m[1], m[2], m[3]].map(Number) as [number, number, number];
    const way: Way = /\b(?:dec|dim)/i.test(s) ? 'dec' : 'inc';
    this.add(this.straight(even) ?? []);
    if (total > 1 && !this.shaped(way, every, total - 1, true)) return this.lost(s);
    this.checkCount(s);
    return true;
  }

  // ----- Rangs qui citent un diagramme -----

  /** « Row 5: K1, YO, K2tog, [Row 5, K2] twice, Row 5, K3 » : la largeur du diagramme se deduit des mailles du rang. */
  protected chartRow(s: string): boolean {
    const { q } = this;
    const m = this.re.row.exec(s);
    const number = Number(m?.[3]);
    if (!m || !Number.isInteger(number)) return false;
    const steps = s.slice(s.indexOf(':') + 1);
    const refs = [...steps.matchAll(q.rowRef)].map((x) => Number(x[1]));
    const all = refs.length === 0 ? [] : this.known().filter((p) => !p.sts);
    const charts = all.some((p) => !p.drawn) ? all.filter((p) => !p.drawn) : all;
    const [panel] = charts;
    if (refs.length === 0 || charts.length !== 1 || !panel) return false;
    const d = this.current();
    if (number === 1) this.chartRows.get(d)?.clear();
    this.chartRows.set(d, (this.chartRows.get(d) ?? new Map<number, string>()).set(number, s));
    const fail = (why: string): boolean => {
      this.report('error', 'panel', `rang ${number} : ${why}`);
      this.addRows(m[2] as string, undefined, [String(number)], 1, this.sideOf(m[5]), undefined, { items: [{ st: 'k', until: 0 }], turn: false });
      return true;
    };
    const from = this.diagnostics.length;
    const { items, count } = this.body(steps.replace(q.rowRef, (_, n: string) => (this.lang === 'en' ? `k${HOLD + Number(n)}` : `${HOLD + Number(n)} m. end.`)));
    if (this.diagnostics.splice(from).some((x) => x.severity === 'error')) return false;
    // Mailles hors du diagramme, et nombre de fois ou il est tricote
    let times = 0;
    const count1 = (list: readonly Item[], by: number): void => {
      for (const i of list) {
        if (isItemRepeat(i)) count1(i.rep, by * (i.times ?? 1));
        else if ((i.n ?? 0) > HOLD) times += by;
      }
    };
    count1(items, 1);
    const swap = (list: readonly Item[], to: (n: number) => Item[]): Item[] =>
      list.flatMap((i): Item[] => (isItemRepeat(i) ? [{ ...i, rep: swap(i.rep, to) }] : (i.n ?? 0) > HOLD ? to((i.n as number) - HOLD) : [i]));
    const rest = used(swap(items, () => []));
    const live = this.live();
    let rows = this.rowsOfPanel(panel);
    const first = rows[(refs[0] as number) - 1]?.items;
    const done = (): boolean => first !== undefined && first !== 'appear' && new Set(refs).size === 1
      && this.already(number, first, (chart) => swap(items, () => chart));
    if (number > 1 && !this.replaying && done()) return true;
    if (live === undefined || rest === undefined) return fail('nombre de mailles inconnu, le diagramme ne peut pas être placé');
    const width = (live - rest) / times;
    const placed = new Map<number, Item[]>();
    for (const n of new Set(refs)) {
      if (Array.isArray(rows[n - 1]?.items) && Number.isInteger(width) && !fit(rows[n - 1]?.items as Item[], width) && this.toDrawn(panel, n - 1, width)) {
        rows = this.rowsOfPanel(panel);
      }
      const r = rows[n - 1]?.items;
      const good = r && r !== 'appear' && Number.isInteger(width) ? fit(r, width) : undefined;
      if (!good && number === 1 && !this.replaying && done()) return true;
      if (!good) return fail(`le rang ${n} de « ${panel.name} » ne tombe pas juste sur ${Math.round(100 * width) / 100} mailles`);
      placed.set(n, good);
    }
    this.addRows(m[2] as string, undefined, [String(number)], 1, this.sideOf(m[5]), undefined,
      { items: swap(items, (n) => placed.get(n) as Item[]), turn: false, ...(count === undefined ? {} : { count }) });
    return true;
  }

  /** « Work Rows 1-12 of Leaf chart 6 times » : ses rangs, sur toutes les mailles ; un rang absent se tricote comme elles se presentent. */
  private chartRun(s: string): boolean {
    const { a, b, name, times, many } = this.q.run.exec(s)?.groups ?? {};
    const panel = name === undefined ? undefined : this.panelNamed(name);
    const n = many === undefined ? (times?.toLowerCase() === 'twice' ? 2 : 1) : readNumber(many.toLowerCase());
    if (!panel || n === undefined) return false;
    let width = this.live();
    const fail = (why: string): boolean => {
      this.report('error', 'panel', `« ${panel.name} » : ${why}`);
      return true;
    };
    if (width === undefined) return fail('nombre de mailles inconnu, le diagramme ne peut pas être placé');
    const all = this.rowsOfPanel(panel);
    const first = a === undefined ? all.findIndex((r) => r.items !== undefined) + 1 : Number(a);
    const last = b === undefined ? (a === undefined ? all.length : first) : Number(b);
    if (first < 1 || last < first || last > all.length) return fail(`pas de rangs ${first} à ${last}`);
    const flat = this.current().piece.construction === 'flat';
    const done = this.rowsIn(this.current());
    const missing = all.slice(a === undefined ? 0 : first - 1, last).flatMap((r, i) => (r.items === undefined ? [(a === undefined ? 1 : first) + i] : []));
    if (missing.length > 0) this.report('warning', 'panel', `« ${panel.name} » : rangs ${missing.join(', ')} absents du diagramme, ${missing[0] as number < first ? `ceux d'avant le rang ${first} laissés, les autres ` : ''}tricotés comme les mailles se présentent (un jeté compte pour une maille endroit)`);
    const out: Row[] = [];
    for (let t = 1; t <= n; t++) {
      for (let k = first; k <= last; k++) {
        const items = all[k - 1]?.items;
        const before = (out[out.length - 1] ?? done[done.length - 1])?.row;
        const plain = before ? asTheyAppear(before, flat) : [{ st: 'k', until: 0 }];
        const fitted = Array.isArray(items) ? fit(items, width) : plain && fit(plain, width);
        if (!fitted) {
          this.add(out);
          return fail(`le rang ${k} ne tombe pas juste sur ${width} mailles${n > 1 ? ` (${t}e fois)` : ''} ; la suite n'est pas tricotée`);
        }
        out.push({ row: fitted });
        width = madeBy(fitted);
      }
    }
    this.add(out);
    return true;
  }

  /**
   * Rang deja ecrit en toutes lettres (« Set up ») sous le meme numero : pas refait, le motif reprend au suivant. `place` :
   * le rang entier, le diagramme remplace par ces points.
   */
  private already(number: number, chart: Item[], place: (chart: Item[]) => Item[]): boolean {
    const d = this.current();
    const state = number === 1 ? undefined : this.setUp.get(d);
    if (number > 1 && state?.done !== number - 1) return false;
    const width = state?.width ?? used(chart);
    const placed = width === undefined ? undefined : fit(chart, width);
    if (!placed) return false;
    const row = place(placed);
    const [total, want] = [used(row), stitches(row)];
    const same = (r: Row | undefined): boolean => {
      const all = r && total !== undefined ? fit(withoutMarkers(r.row), total) : undefined;
      return all !== undefined && stitches(all) === want;
    };
    const rows = this.rowsIn(d);
    const from = state?.from ?? rows.map(same).lastIndexOf(true);
    if (from < 0 || !same(rows[from + number - 1])) return false;
    this.setUp.set(d, { from, done: number, width: madeBy(placed) });
    [d.next, d.written] = [number + 1, number];
    this.report('warning', 'panel', `rang ${number} déjà tricoté à la mise en place : pas refait`);
    return true;
  }

  /** Rangs a diagramme repetes : chaque fois recalcules, le motif s'elargit ; arret au premier qui ne va pas. */
  private replay(s: string): boolean {
    const m = this.q.replay.exec(s);
    const rows = this.chartRows.get(this.current());
    if (!m || !rows) return false;
    const [a, b] = [Number(m[1]), Number(m[2])];
    const times = readNumber((m[3] as string).toLowerCase());
    const texts = Array.from({ length: b - a + 1 }, (_, i) => rows.get(a + i));
    if (times === undefined || texts.length === 0 || texts.includes(undefined)) return false;
    for (let t = 1; t <= times; t++) {
      for (const text of texts as string[]) {
        const at = this.diagnostics.length;
        this.replaying = true;
        this.chartRow(text);
        this.replaying = false;
        const bad = this.diagnostics.slice(at).find((x) => x.severity === 'error');
        this.diagnostics.push(...this.diagnostics.splice(at).filter((x) => x.code === 'drawn'));
        if (!bad) continue;
        this.current().spans.pop();
        this.report('error', 'panel', `répétition ${t} sur ${times} : ${bad.message} ; la suite n'est pas tricotée`);
        return true;
      }
    }
    return true;
  }

  // ----- Piece copiee -----

  /** Rangs d'une piece tricotes d'un bord a l'autre, avant une encolure. */
  protected whole(_: Draft): number {
    return Number.POSITIVE_INFINITY;
  }

  /** Une piece vient de reprendre les premiers rangs d'une autre. */
  protected copied(from: Draft, to: Draft): void {
    this.sameYarns(from, to);
  }

  /** « Work same as for Back until Front measures 22”, end with a WS row. » */
  private sameAs(s: string): boolean {
    const m = this.q.sameAs.exec(s);
    const from = m && this.draftNamed(m[1] as string);
    if (!from || this.heading === undefined || from.spans.length === 0) return false;
    const base = this.heightFrom(from, s);
    let n = this.rowsFor(s, (total) => ({ rows: total + base, say: `${base > 0 ? `après les ${base} du bas, ` : ''}rangs de « ${from.piece.name} » repris` }));
    const all = this.rowsIn(from).slice(0, this.whole(from));
    if (n === undefined) return false;
    if (n > all.length) return this.lost(s);
    const side = SHAPE[this.lang].endSide.exec(s)?.[1];
    if (side !== undefined && from.piece.construction === 'flat' && ((n % 2 === 1) === (from.piece.firstSide !== 'WS') ? 'RS' : 'WS') !== this.sideOf(side)) n++;
    this.startLike(from, n);
    return true;
  }

  /** Nouvelle piece : les `n` premiers rangs d'une autre. */
  protected startLike(from: Draft, n: number): void {
    const all = this.rowsIn(from);
    const d = this.begin();
    const { castOn, start, construction, firstSide } = structuredClone(from.piece);
    delete d.piece.castOn;
    Object.assign(d.piece, { construction, ...(castOn ? { castOn } : {}), ...(start ? { start } : {}), ...(firstSide ? { firstSide } : {}) });
    d.castOn = true;
    this.add(structuredClone(all.slice(0, n)));
    this.laid.set(d, (this.laid.get(from) ?? []).filter((x) => x.at <= n));
    this.closed = false;
    this.copied(from, d);
    this.report('warning', 'copied', `« ${d.piece.name} » : ${n} premiers rangs de « ${from.piece.name} »`);
  }

  protected override since(s: string): number {
    if (this.layoutNow() && this.q.rib.test(SHAPE[this.lang].from.exec(s)?.[1] ?? '')) {
      const rows = this.rowsIn(this.current());
      const ribs = (r: Row): boolean => r.row.some((i) => isItemRepeat(i) && i.until !== undefined && i.rep.length > 1 && i.rep.every((x) => !isItemRepeat(x) && /^[kp]/.test(x.st)));
      const ribbed = rows.findIndex((r) => !ribs(r));
      return rows.length - Math.max(0, ribbed);
    }
    return super.since(s);
  }

  protected override shapeStep(s: string): boolean {
    return this.replay(s) || this.chartRun(s) || this.repShaped(s) || this.sameAs(s) || super.shapeStep(s);
  }
}
