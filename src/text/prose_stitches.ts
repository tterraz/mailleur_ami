// Points d'un patron publie : definis une fois rang par rang (« Points employés »), puis cites par leur nom avec une
// hauteur ; mailles « comme elles se présentent » ; rangs sans point precise ; mailles relevees sur un bord nomme.

import type { Item, Row, Side } from '../model/pattern.ts';
import { key, readNumber } from './lexicon.ts';
import { ProseHeel } from './prose_heel.ts';
import { LONG } from './prose_yarns.ts';
import { LENGTH, STITCHES } from './prose_lexicon.ts';
import type { Draft } from './read.ts';
import { asTheyAppear, foldRows, unfoldRows } from './row_tools.ts';

interface FabricStitch {
  name: string;
  /** Rangs lus, par numero ; `appear` : comme les mailles se presentent. */
  read: Map<number, Item[] | 'appear'>;
  /** « et tous les rangs pairs » : meme texte pour les rangs pairs (0) ou impairs (1) non ecrits. */
  others?: { parity: number; items: Item[] | 'appear' };
  /** Rang ou l'on reprend, et celui que l'on reprend. */
  restart?: number;
  loop?: number;
  /** Rayures : fil et nombre de rangs. */
  stripes?: { yarn: string; n: number }[];
  first: Side;
  /** Multiple de (0) mailles, plus (1) ; (0) nul : exactement (1). */
  sts?: [number, number];
}

/** Rangs d'un point, l'un apres l'autre ; `period` : nombre de rangs qui se repetent des le premier, s'il y en a un. */
export interface Fabrics {
  name: string;
  row: (i: number) => Row;
  period?: number;
}

/** Point en cours sur une piece : `done` rangs faits, `at` rangs de la piece a ce moment. */
interface Active extends Fabrics {
  draft: Draft;
  done: number;
  at: number;
  phrase: string;
}

type Body = { items: Item[]; turn: boolean; count?: number };

export abstract class ProseStitches extends ProseHeel {
  private readonly stitches: FabricStitch[] = [];
  private active: Active | undefined;
  /** Section qui definit des points. */
  protected defining = false;

  private get t(): (typeof STITCHES)['en'] | (typeof STITCHES)['fr'] {
    return STITCHES[this.lang];
  }

  // ----- Definitions -----

  /** Une ligne de la section des points : un nouveau point, ou un de ses rangs ; faux sinon. */
  protected define(s: string): boolean {
    const { t } = this;
    const lines = s.split(t.nextDef);
    if (lines.length > 1) return lines.map((x) => this.define(x)).includes(true);
    const m = t.defRow.exec(s);
    const last = this.stitches[this.stitches.length - 1];
    if (!m && last && last.read.size === 0 && this.banded(last, s)) return true;
    if (!m) {
      const name = /^[^,.:(]+/.exec(s)?.[0]?.trim() ?? '';
      if (!t.stitchName.test(name)) return false;
      const d: FabricStitch = { name: name.charAt(0).toUpperCase() + name.slice(1).toLowerCase(), read: new Map(), first: 'RS' };
      const many = t.multiple.exec(s);
      const exact = t.exactly.exec(s);
      if (many) d.sts = [Number(many[1]), Number(many[2] ?? 0)];
      else if (exact) d.sts = [0, Number(exact[1])];
      const parity = t.parity.exec(s)?.[1];
      if (parity !== undefined) d.sts ??= [2, t.odd.test(parity) ? 1 : 0];
      this.stitches.push(d);
      return true;
    }
    if (!last) return false;
    const head = m[1] as string;
    const ids = rowNumbers(head);
    const text = m[2] as string;
    const restart = t.restart.exec(text);
    if (restart) {
      last.restart = ids[0] as number;
      last.loop = Number(/\d+/.exec(restart[1] ?? '')?.[0] ?? 1);
      return true;
    }
    if (ids[0] === 1 && t.wrongSide.test(head)) last.first = 'WS';
    let items: Item[] | 'appear' = 'appear';
    if (!t.appear.test(text)) {
      const at = this.diagnostics.length;
      items = this.body(text).items;
      const lost = this.diagnostics.splice(at).some((x) => x.severity === 'error');
      if (lost || items.length === 0) {
        this.report('error', 'unparsed-row', this.inTranslation ? `rang « ${s} » non compris` : `rang à traduire : « ${this.original ?? s} »`);
        return true;
      }
    }
    for (const i of ids) last.read.set(i, items);
    const all = t.allOthers.exec(head);
    if (all) last.others = { parity: t.even.test(all[0]) ? 0 : 1, items };
    return true;
  }

  /** « Tricoter 4 rgs jersey endroit, 2 rgs jersey envers, répéter ces 6 rgs. », « 10 rgs couleur A, 2 rgs couleur B ». */
  private banded(f: FabricStitch, s: string): boolean {
    const { t } = this;
    const parts = [...s.matchAll(t.bands)];
    if (parts.length < 2) return false;
    if (parts.every((m) => m[3] !== undefined)) {
      f.stripes = parts.map((m) => ({ n: Number(m[1]), yarn: m[3] as string }));
      return true;
    }
    if (parts.some((m) => m[2] === undefined) || parts.reduce((sum, m) => sum + Number(m[1]), 0) % 2 !== 0) return false;
    let at = 1;
    for (const m of parts) {
      for (let k = 0; k < Number(m[1]); k++, at++) f.read.set(at, [{ st: t.wrongSide.test(m[2] as string) === (at % 2 === 1) ? 'p' : 'k', until: 0 }]);
    }
    return true;
  }

  /** Rangs d'un point, une fois tous les siens lus ; signale celui qui manque. */
  private rowsOf(f: FabricStitch, round: boolean): Row[] | undefined {
    const top = Math.max(...f.read.keys());
    const n = f.restart !== undefined ? f.restart - 1 : f.others && top % 2 !== f.others.parity ? top + 1 : top;
    const rows: Row[] = [];
    for (let i = 1; i <= n; i++) {
      const at = f.read.get(i) ?? (f.others && i % 2 === f.others.parity ? f.others.items : undefined);
      const before = rows[rows.length - 1]?.row;
      const items = at === 'appear' ? before && asTheyAppear(before, !round) : at;
      if (!items) {
        this.report('error', 'stitch-row', `« ${f.name} » : rang ${i} non lu, le point ne peut pas être tricoté`);
        return undefined;
      }
      rows.push({ row: items });
    }
    return rows;
  }

  protected stitchNamed(s: string): FabricStitch | undefined {
    const text = key(s);
    return this.stitches.filter((f) => (f.read.size > 0 || f.stripes) && text.includes(key(f.name))).sort((a, b) => b.name.length - a.name.length)[0];
  }

  /** Point cite dans une phrase : defini par le patron, ou jersey et point mousse. */
  protected cited(s: string, width?: number): Fabrics | undefined {
    const round = this.current().piece.construction === 'round';
    const own = this.stitchNamed(s);
    const whole = own && this.stitches.find((f) => f.read.size === 0 && !f.stripes && key(f.name).startsWith(key(own.name)) && f !== own && key(s).includes(key(f.name)));
    if (whole) {
      this.report('error', 'stitch-row', `« ${whole.name} » : définition non lue, « ${(own as FabricStitch).name} » seul ne suffit pas`);
      return undefined;
    }
    const all = (st: string): Row => ({ row: [{ st, until: 0 }] });
    const plain = (rows: Row[]): Fabrics => ({ name: s, row: (i) => rows[i % rows.length] as Row, period: rows.length });
    if (!own) {
      if (this.p.garter.test(s)) return plain(round ? [all('k'), all('p')] : [all('k')]);
      if (!this.p.stockinette.test(s)) return undefined;
      const back = this.t.reverse.test(s);
      if (round) return plain([all(back ? 'p' : 'k')]);
      return plain((this.nextSide() === 'RS') === back ? [all('p'), all('k')] : [all('k'), all('p')]);
    }
    if (own.read.size === 0) return this.striped(own, width);
    const live = width ?? this.live();
    if (own.sts && live !== undefined) {
      const [a, b] = own.sts;
      if (a === 0 ? live !== b : live < b || (live - b) % a !== 0) {
        this.report('error', 'stitch-count', `« ${own.name} » se tricote sur ${a === 0 ? b : `un multiple de ${a}${b > 0 ? ` + ${b}` : ''}`} mailles, il y en a ${live}`);
      }
    }
    if (!round && this.nextSide() !== own.first) {
      this.report('warning', 'side', `« ${own.name} » commence sur l'${own.first === 'RS' ? 'endroit' : 'envers'}, le rang suivant est de l'autre côté`);
    }
    const rows = this.rowsOf(own, round);
    if (!rows) return undefined;
    const intro = (own.loop ?? 1) - 1; // rangs qui ne se repetent pas
    const each = rows.length - intro;
    return { name: own.name, row: (i) => rows[i < rows.length ? i : intro + ((i - intro) % each)] as Row, ...(intro === 0 ? { period: each } : {}) };
  }

  /** « Point fantaisie rayé » : le point fantaisie, ou le jersey, un fil apres l'autre. */
  private striped(f: FabricStitch, width: number | undefined): Fabrics | undefined {
    const name = key(f.name);
    const base = this.stitches.find((x) => x !== f && !x.stripes && x.read.size > 0 && name.startsWith(key(x.name)))?.name ?? (this.p.stockinette.test(f.name) ? 'jersey' : undefined);
    const under = base === undefined ? undefined : this.cited(base, width);
    if (!under) return undefined;
    const yarns = (f.stripes ?? []).flatMap((x) => Array.from({ length: x.n }, () => x.yarn));
    return { name: f.name, row: (i) => ({ ...under.row(i), yarn: yarns[i % yarns.length] as string }),
      ...(under.period === undefined ? {} : { period: multiple(under.period, yarns.length) }) };
  }

  // ----- Rangs du point en cours -----

  private running(): Active | undefined {
    const a = this.active;
    return a && a.draft === this.current() && a.at === this.unfoldedRows(a.draft) ? a : undefined;
  }

  private startStitch(s: string): boolean {
    const f = this.cited(s);
    if (!f) return false;
    this.stitchLeft();
    const draft = this.current();
    this.active = { ...f, draft, done: 0, at: this.unfoldedRows(draft), phrase: this.original ?? s };
    return true;
  }

  /** Point annonce dont la hauteur n'a jamais ete lue. */
  protected stitchLeft(): void {
    const a = this.active;
    this.active = undefined;
    if (a && a.done === 0) this.report('error', 'stitch-height', `hauteur non trouvée pour « ${a.phrase} » : nombre de rangs à donner`);
  }

  /** Des rangs ecrits suivent un point annonce sans hauteur : la phrase les introduisait. */
  protected introduced(): void {
    const a = this.running();
    if (a?.done !== 0) return;
    this.active = undefined;
    this.skip(a.phrase);
  }

  /** Le point en cours, dont la hauteur est donnee autrement, continue comme un motif repete (`prose_yarns.ts`). */
  protected followStitch(): void {
    const a = this.running();
    if (!a) return;
    this.followFabric(a, Math.max(0, a.done));
    a.done ||= -1;
  }

  /** Les rangs de ce point, a partir du `from`-ieme, continuent comme un motif repete. */
  protected followFabric(f: Fabrics, from = 0): void {
    const n = f.period === undefined || f.period > LONG ? LONG : f.period === 1 ? 2 : f.period;
    const rows = Array.from({ length: n }, (_, i) => f.row(from + i));
    this.followRows(rows.map((r) => r.row), rows.map((r) => r.yarn));
  }

  private work(a: Active, n: number): void {
    const rows = Array.from({ length: n }, (_, i) => a.row(Math.max(0, a.done) + i));
    const d = a.draft;
    d.spans.push(...foldRows(structuredClone(rows)).map((block) => ({ block })));
    d.next += n;
    a.done += n;
    a.at += n;
  }

  /** Rangs faits, rang de releve compris. */
  private height(): number {
    const d = this.current();
    return this.doneOf(d) + (this.backward.has(d) ? 1 : 0);
  }

  /** Phrase qui cite un point, une hauteur ou des rangs sans numero ; faux si ce n'en est pas une. */
  protected stitchStep(s: string, again: (part: string) => void): boolean {
    const { t } = this;
    if (/^=/.test(s)) { // legende d'un diagramme
      this.skip(s);
      return true;
    }
    if (this.longEdge(s)) return true;
    if (!this.started) return false;
    if (t.gather.test(s)) {
      this.closed = true;
      this.skip(s);
      return true;
    }
    const at = t.atHeight.exec(s);
    if (at) return this.untilHeight(at, again);
    const parts = s.split(t.then);
    if (parts.length > 1 && t.someRows.test(parts[0] as string)) {
      for (const x of parts) again(x);
      return true;
    }
    const m = t.someRows.exec(s);
    const n = m ? readNumber((m[1] as string).toLowerCase()) : undefined;
    if (m && n !== undefined) return this.someRows(n, m[2] as string, again);
    if (!t.goOn.test(s)) return false;
    if (LENGTH.test(s)) {
      if (!this.stitches.some((f) => f.read.size > 0 && key(s).includes(key(f.name)))) return false; // jersey, cotes : `plainFabric`
      if (!this.startStitch(s)) return false;
      const from = this.p.until.test(s) ? this.height() : 0;
      const rows = this.rowsFor(s, (total) => ({ rows: Math.max(0, total - from), say: from > 0 ? `${from} déjà tricotés, ${Math.max(0, total - from)} de plus` : `${total} rangs` }));
      if (rows !== undefined && this.active) this.work(this.active, rows);
      return true;
    }
    return t.justStitch.test(s) && this.startStitch(s);
  }

  /** « A 16 cm (16 rgs) de hauteur, rabattre… » : le point en cours jusque-la, puis la suite. */
  private untilHeight(m: RegExpExecArray, again: (part: string) => void): boolean {
    const a = this.running();
    if (!a) return false;
    const from = this.height();
    const picked = this.backward.has(a.draft) ? ', rang de relevé compris' : '';
    const say = (total: number): string => `${from} déjà tricotés${picked}, ${Math.max(0, total - from)} de plus`;
    let total = m[2] === undefined ? undefined : Number(m[2]);
    if (total !== undefined) this.report('warning', 'measure-rows', `« ${m[1] as string} » = ${total} rangs d'après le patron : ${say(total)}`);
    else total = this.rowsFor(m[1] as string, (rows) => ({ rows, say: say(rows) }));
    if (total === undefined) return false;
    if (total < from) this.report('error', 'height', `${total} rangs de hauteur demandés, il y en a déjà ${from}`);
    this.work(a, Math.max(0, total - from));
    a.done ||= -1; // hauteur donnee, meme si aucun rang ne manquait
    again(m[3] as string);
    return true;
  }

  /** `n` rangs de plus, mailles comme elles se presentent. */
  private asAppear(n: number): Row[] | undefined {
    const d = this.current();
    let last = unfoldRows(d.spans.slice(-1).map((x) => x.block)).pop();
    const rows: Row[] = [];
    for (let i = 0; i < n; i++) {
      const items = last && asTheyAppear(last.row, d.piece.construction === 'flat');
      if (!items) return undefined;
      last = { row: items };
      rows.push(last);
    }
    this.report('warning', 'as-appear', `${n} rang${n > 1 ? 's' : ''} sans point précisé : mailles tricotées comme elles se présentent`);
    return rows;
  }

  /** « Tricoter 3 rgs », « 2 rgs point mousse », « 1 rg endroit sur l'envers du travail ». */
  private someRows(n: number, tail: string, again: (part: string) => void): boolean {
    const { t } = this;
    const side = t.onSide.exec(tail);
    if (side) {
      const want: Side = t.wrongSide.test(side[0]) ? 'WS' : 'RS';
      if (this.nextSide() !== want) {
        this.report('warning', 'side', `le patron annonce un rang ${want === 'RS' ? 'endroit' : 'envers'}, le calcul donne l'autre côté`);
      }
      again(`${t.rows(n)} ${tail.replace(side[0], '').trim()}`);
      return true;
    }
    const left = t.onSts.exec(tail);
    const rest = (left ? tail.replace(left[0], '') : tail).replace(/\.\s*$/, '').trim();
    const d = this.current();
    let rows: Row[];
    if (rest === '') {
      const a = this.running();
      if (a) {
        this.work(a, n);
        return true;
      }
      const cycle = this.cycle();
      const next = cycle ? Array.from({ length: n }, (_, i) => cycle(i)) : this.asAppear(n);
      if (!next) return false;
      rows = next;
    } else {
      if (!t.justStitch.test(`${t.goOnWord} ${rest}`)) return false;
      const f = this.cited(rest);
      if (!f) return false;
      rows = Array.from({ length: n }, (_, i) => structuredClone(f.row(i)));
    }
    if (left && rows[0]) rows[0].count = Number(left[1]);
    d.spans.push(...foldRows(rows).map((block) => ({ block })));
    d.next += n;
    return true;
  }

  // ----- Mailles relevees sur un grand cote -----

  /** « Le long d'un grand côté…, relever 80 m. » : le bord droit, puis l'autre. */
  private longEdge(s: string): boolean {
    const g = this.t.longEdge.exec(s)?.groups;
    const from = g && this.draftNamed(g['piece'] as string);
    if (!g || !from || !this.closed || from.piece.construction !== 'flat') return false;
    const rows = this.unfoldedRows(from);
    if (rows <= (from.piece.castOn?.n ?? 0)) return false; // plus large que haute : le grand cote n'est pas une lisiere
    const n = Number(g['n']);
    const right = !this.t.other.test(g['which'] ?? g['which2'] ?? '');
    const d = this.begin();
    delete d.piece.castOn;
    d.piece.start = [{ take: right ? 'right-edge' : 'left-edge', of: from.piece.name, n }];
    d.piece.firstSide = 'WS'; // relevees sur l'endroit
    this.backward.add(d);
    this.closed = false;
    this.report('warning', 'picked-up', `« ${d.piece.name} » : ${n} mailles relevées sur le bord ${right ? 'droit' : 'gauche'} de « ${from.piece.name} » (${rows} rangs)`);
    return true;
  }

  // ----- Corps d'un rang -----

  override body(text: string): Body {
    const { t } = this;
    if (t.appear.test(text.trim())) {
      const d = this.current();
      const last = unfoldRows(d.spans.slice(-1).map((x) => x.block)).pop();
      const items = last && asTheyAppear(last.row, d.piece.construction === 'flat');
      if (!items) this.report('error', 'as-appear', 'mailles « comme elles se présentent » : rang précédent absent ou trop complexe');
      return { items: items ?? [], turn: false };
    }
    // « rép. de * à *, terminer par 1 m. env. » : la repetition s'arrete avant ces mailles
    const end = t.endWith.exec(text);
    if (end) {
      const at = this.diagnostics.length;
      const less = t.instead.exec(end[2] as string);
      if (less) {
        const more = this.replaced(end[1] as string, (end[2] as string).slice(0, less.index), Number(less[1]) || 1);
        this.diagnostics.length = at;
        return super.body(more === undefined ? text : `${end[1] as string} ${t.toLast(more.n)}, ${more.text}`);
      }
      const n = super.body(end[2] as string).items.reduce((sum, i) => sum + ('st' in i ? this.uses(i) : Number.NaN), 0);
      this.diagnostics.length = at;
      if (n > 0) return super.body(`${end[1] as string} ${t.toLast(n)}, ${end[2] as string}`);
    }
    // « répéter de * à *. » sans rien d'autre : jusqu'au bout du rang
    if (t.bareRep.test(text)) return super.body(`${text.replace(/[\s.]+$/, '')} ${t.toEnd}`);
    return super.body(text);
  }

  /** « *…, 1 m. endroit*, terminer par 2 m. endroit au lieu d'1 » : ce qui reste apres la derniere repetition entiere. */
  private replaced(group: string, end: string, n: number): { n: number; text: string } | undefined {
    const inner = /\*([^*]*?\d[^*]*?)[;,.]?\s*(?:rep|r[ée]p)/i.exec(group) ?? /\*([^*]*)\*/.exec(group);
    const [last, ...more] = super.body(end).items;
    const was = super.body((inner?.[1] ?? '').split(',').pop() as string).items.pop();
    if (!last || !was || more.length > 0 || 'rep' in last || 'rep' in was || last.st !== was.st || (was.n ?? 1) !== n) return undefined;
    const left = (last.n ?? 1) - n;
    return left > 0 ? { n: left, text: end.replace(/\d+/, String(left)) } : undefined;
  }
}

/** Plus petit multiple commun. */
export function multiple(a: number, b: number): number {
  const divisor = (x: number, y: number): number => (y === 0 ? x : divisor(y, x % y));
  return (a * b) / divisor(a, b);
}

/** Numeros d'un en-tete : « 1er rg (…)- 3ème et 5ème rgs », « Rows 1-3 », « Rows 1, 3 and 5 ». */
export function rowNumbers(head: string): number[] {
  const out: number[] = [];
  for (const m of head.matchAll(/(\d+)(?:\s*(?:-|–|to|à)\s*(\d+)(?!\s*(?:er|ère|ème|e|è)\b))?/gi)) {
    const a = Number(m[1]);
    for (let i = a; i <= Number(m[2] ?? a); i++) out.push(i);
  }
  return out;
}
