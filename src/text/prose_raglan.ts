// Raglan en rond, de haut en bas, decrit par ses parties : « CO 10 for half of back, pm, CO 4 for raglan…, CO 3 for
// sleeve… », augmentations « until you have 38 sts in each sleeve and 62 in the front », separation des manches, manches
// reprises sous le bras et leurs diminutions. Les parties sont suivies par leurs marqueurs.

import { consumption } from '../model/fabric.ts';
import { isItemRepeat, isRepeat } from '../model/pattern.ts';
import type { Item, Row, Side, Source } from '../model/pattern.ts';
import { stitch } from '../model/stitches.ts';
import { readNumber } from './lexicon.ts';
import { ProseNamed } from './prose_named.ts';
import { RAGLAN } from './prose_raglan_lexicon.ts';
import { again } from './prose_shape.ts';
import type { Draft } from './read.ts';
import { foldRows, merged, unfoldRows } from './row_tools.ts';

type Kind = 'body' | 'sleeve' | 'raglan';
type Grown = 'body' | 'sleeve';

/** Empiecement en cours : ses parties, dans l'ordre d'un tour. */
interface Yoke {
  draft: Draft;
  parts: { kind: Kind; n: number }[];
  /** Marqueurs poses entre les parties. */
  placed: boolean;
  /** Points d'un raglan, rang apres rang (vide : jersey), et le prochain a tricoter. */
  cycle: Item[][];
  next: number;
  /** Augmentations de part et d'autre d'un raglan. */
  incs: [Item, Item];
}

/** Rang qui a separe les manches : son numero, les mailles laissees et montees sous chaque bras. */
export interface Split {
  draft: Draft;
  row: number;
  held: number[];
  cast: number[];
  yarn: string | undefined;
}

const LIMIT = 600; // rangs d'un empiecement, au plus

const plainRow = (r: Row | undefined): boolean => {
  const only = r?.row[0];
  return r?.row.length === 1 && only !== undefined && !isItemRepeat(only) && only.st === 'k' && only.until === 0 && only.before === undefined;
};

/**
 * Marqueurs glisses de part et d'autre du raglan, que le patron ne nomme pas : « k to marker, M1R, k6, M1L » devient
 * « k to marker, M1R, sm, k6, sm, M1L ». Rang rendu tel quel s'il les glisse lui-meme, ou si ses points ne tombent pas juste.
 */
export function slipRaglan(items: readonly Item[], width: number): Item[] {
  const out: Item[] = [];
  let left: number | undefined; // mailles du raglan encore a tricoter
  for (const it of items) {
    const marks = !isItemRepeat(it) && stitch(it.st)?.category === 'marker';
    if (it.before === 'marker') {
      if (left !== undefined || it.until !== 0) return [...items];
      out.push(it);
      left = width;
      continue;
    }
    if (left === undefined) {
      out.push(isItemRepeat(it) ? { ...it, rep: slipRaglan(it.rep, width) } : it);
      continue;
    }
    const n = consumption([it]);
    if (marks || n === undefined || n > left) return [...items];
    if (n > 0 && left === width) out.push({ st: 'sm' });
    out.push(it);
    left -= n;
    if (left === 0) {
      out.push({ st: 'sm' });
      left = undefined;
    }
  }
  return left === undefined ? out : [...items];
}

/** Points entre les deux marqueurs d'un raglan, et ceux qui les touchent. */
function aroundRaglan(r: Row): { stitches: Item[]; before: Item | undefined; after: Item | undefined } | undefined {
  const list = r.row.flatMap((i) => (isItemRepeat(i) ? i.rep : [i]));
  const isMark = (i: Item): boolean => !isItemRepeat(i) && i.st === 'sm';
  const a = list.findIndex(isMark);
  const b = list.findIndex((x, i) => i > a && isMark(x));
  return a < 0 || b < 0 ? undefined : { stitches: list.slice(a + 1, b), before: list[a - 1], after: list[b + 1] };
}

const isIncrease = (i: Item | undefined): i is Item => i !== undefined && !isItemRepeat(i) && stitch(i.st)?.category === 'increase' && consumption([i]) === 0;

export abstract class ProseRaglan extends ProseNamed {
  private yoke: Yoke | undefined;
  protected sleevesOff: Split | undefined;
  /** Tour qui diminue a ses deux bouts, decrit avant d'etre employe. */
  protected taperRow: Row | undefined;

  private get r(): (typeof RAGLAN)['en'] | (typeof RAGLAN)['fr'] {
    return RAGLAN[this.lang];
  }

  protected override edgeStep(s: string): boolean {
    return this.castParts(s) || super.edgeStep(s) || (this.started && (this.sleeveStart(s) || this.endsDescribed(s) || this.tapered(s)));
  }

  protected override shapeStep(s: string): boolean {
    return this.grown(s) || super.shapeStep(s);
  }

  // ----- Montage par parties -----

  private partOf(name: string): Kind | undefined {
    const { r } = this;
    return r.raglan.test(name) ? 'raglan' : r.sleeve.test(name) ? 'sleeve' : r.body.test(name) ? 'body' : undefined;
  }

  private castParts(s: string): boolean {
    const { r } = this;
    const parts = [...s.matchAll(r.part)].map((m) => ({ n: Number(m[1]), kind: this.partOf(m[2] as string) }));
    if (parts.length < 5 || !this.p.castOn.test(s)) return false;
    const known = parts.filter((x): x is Yoke['parts'][number] => x.kind !== undefined && x.n > 0);
    if (known.length < parts.length || known.filter((x) => x.kind === 'sleeve').length !== 2) return false;
    this.started = true;
    const d = this.begin();
    d.piece.castOn = { n: known.reduce((sum, x) => sum + x.n, 0), ...(r.provisional.test(s) ? { method: r.method } : {}) };
    this.closed = false;
    this.yoke = { draft: d, parts: known, placed: false, cycle: [], next: 0, incs: [{ st: 'm1r' }, { st: 'm1l' }] };
    return true;
  }

  /** L'empiecement en cours, si c'est la piece lue. */
  private yokeNow(): Yoke | undefined {
    return this.yoke?.draft === this.drafts[this.drafts.length - 1] ? this.yoke : undefined;
  }

  /** Marqueurs du montage : poses par le premier tour, s'il est uni. */
  private placeMarks(): void {
    const y = this.yokeNow();
    const first = y?.draft.spans[0];
    if (!y || y.placed || !first || y.draft.piece.construction !== 'round') return;
    const [row, ...rest] = unfoldRows([first.block]);
    if (!row || !plainRow(row)) return;
    y.placed = true;
    const items = y.parts.flatMap(({ n }, i): Item[] => (i < y.parts.length - 1 ? [{ st: 'k', n }, { st: 'pm' }] : [{ st: 'k', until: 0 }]));
    const marked: Row = { ...row, row: items };
    if (!isRepeat(first.block)) first.block = marked;
    else y.draft.spans.splice(0, 1, { block: marked }, ...foldRows(rest).map((block) => ({ block })));
  }

  protected override add(rows: readonly Row[]): void {
    super.add(rows);
    this.placeMarks();
  }

  override addRows(word: string, prefix: string | undefined, ids: string[], n: number, side: Side | undefined,
    yarn: string | undefined, body: { items: Item[]; turn: boolean; count?: number }): void {
    if (!this.yokeNow()) {
      super.addRows(word, prefix, ids, n, side, yarn, body);
      return;
    }
    // compte verifie ici : s'il est faux dans le patron, la suite se lit quand meme
    const { count, ...rest } = body;
    super.addRows(word, prefix, ids, n, side, yarn, rest);
    this.placeMarks();
    this.saidCount(count);
  }

  private saidCount(count: number | undefined): void {
    const f = this.knit(this.current());
    if (count !== undefined && f.complete && f.live.length !== count) {
      this.report('error', 'count-check', `le patron annonce ${count} mailles, la lecture en donne ${f.live.length}`);
    }
  }

  override body(text: string): { items: Item[]; turn: boolean; count?: number } {
    const y = this.yokeNow();
    const b = super.body(y ? text.replace(...this.r.toMarker) : text);
    const [width, ...others] = new Set(y?.parts.filter((x) => x.kind === 'raglan').map((x) => x.n));
    if (y?.placed && width !== undefined && others.length === 0) b.items = slipRaglan(b.items, width);
    return b;
  }

  // ----- Mailles de chaque partie -----

  /** Mailles de chaque partie apres `rows` rangs (tous par defaut). */
  private widths(y: Yoke, rows?: number): number[] | undefined {
    const { spans } = y.draft;
    if (rows !== undefined) y.draft.spans = foldRows(this.rowsIn(y.draft).slice(0, rows)).map((block) => ({ block }));
    const f = this.knit(y.draft);
    y.draft.spans = spans;
    const marks = [0, ...[...f.markers].sort((a, b) => a - b), f.live.length];
    return f.complete && marks.length === y.parts.length + 1 ? y.parts.map((_, i) => (marks[i + 1] as number) - (marks[i] as number)) : undefined;
  }

  /** Mailles d'une manche, du devant et du dos : les deux moities du dos, aux deux bouts du tour, comptent ensemble. */
  private sums(y: Yoke, widths: readonly number[], kind: Grown): number[] {
    const last = y.parts.length - 1;
    const wrapped = y.parts[0]?.kind === kind && y.parts[last]?.kind === kind;
    return y.parts.flatMap((p, i) => (p.kind !== kind || (wrapped && i === last) ? [] : [(widths[i] as number) + (wrapped && i === 0 ? widths[last] as number : 0)]));
  }

  // ----- Augmentations jusqu'a un compte par partie -----

  private goals(s: string): Partial<Record<Grown, number>> | undefined {
    const out: Partial<Record<Grown, number>> = {};
    for (const m of s.matchAll(this.r.target)) {
      const kind = this.r.sleeve.test(m[2] as string) ? 'sleeve' : 'body';
      if (out[kind] !== undefined) return undefined;
      out[kind] = Number(m[1]);
    }
    return Object.keys(out).length > 0 ? out : undefined;
  }

  private grown(s: string): boolean {
    const { r } = this;
    const cut = r.until.exec(s);
    const repeated = r.again.exec(s);
    if (!cut || (!repeated && !r.goOn.test(s))) return false;
    const y = this.yokeNow();
    const goal = y?.placed ? this.goals(s.slice(cut.index)) : undefined;
    const from = goal && y ? this.widths(y) : undefined;
    if (!y || !goal || !from) return false;
    const rows = repeated ? this.repeatedRows(y, from, goal, readNumber((repeated[1] as string).toLowerCase()))
      : this.growingRows(y, from, goal, this.rates(s.slice(0, cut.index)));
    if (!rows) return this.lost(s);
    this.add(rows);
    const now = this.widths(y);
    const told = (['sleeve', 'body'] as const).filter((k) => goal[k] !== undefined)
      .map((k) => `${k === 'sleeve' ? 'manches' : 'devant et dos'} de ${this.sums(y, from, k)[0] as number} à ${now ? this.sums(y, now, k)[0] as number : '?'} mailles`);
    this.report('warning', 'shaping', `augmentations du raglan, ${rows.length} tours de plus : ${told.join(', ')}`);
    return true;
  }

  private reached(y: Yoke, widths: readonly number[], goal: Partial<Record<Grown, number>>, kind?: Grown): boolean {
    return (['sleeve', 'body'] as const).filter((k) => kind === undefined || k === kind)
      .every((k) => goal[k] === undefined || this.sums(y, widths, k).every((n) => n === goal[k]));
  }

  private passed(y: Yoke, widths: readonly number[], goal: Partial<Record<Grown, number>>): boolean {
    return (['sleeve', 'body'] as const).some((k) => goal[k] !== undefined && this.sums(y, widths, k).some((n) => n > (goal[k] as number)));
  }

  /** « Repeat these 4 rounds until… » : la repetition s'arrete au tour qui donne ces comptes. */
  private repeatedRows(y: Yoke, from: readonly number[], goal: Partial<Record<Grown, number>>, n: number | undefined): Row[] | undefined {
    const all = this.rowsIn(y.draft);
    if (n === undefined || n < 1 || n > all.length) return undefined;
    const unit = all.slice(-n);
    const steps = Array.from({ length: n + 1 }, (_, i) => this.widths(y, all.length - n + i));
    if (steps.includes(undefined)) return undefined;
    const out: Row[] = [];
    let now = [...from];
    while (!this.reached(y, now, goal)) {
      const k = out.length % n;
      now = now.map((x, i) => x + ((steps[k + 1] as number[])[i] as number) - ((steps[k] as number[])[i] as number));
      out.push(again(unit[k] as Row));
      if (out.length > LIMIT || this.passed(y, now, goal)) return undefined;
    }
    y.cycle = unit.map((x) => aroundRaglan(x)?.stitches ?? []);
    y.next = out.length % n;
    for (const x of unit) {
      const { before, after } = aroundRaglan(x) ?? {};
      if (isIncrease(before) && isIncrease(after)) y.incs = [before, after];
    }
    return out;
  }

  /** « every other round on the front…, every 4 rounds on each sleeve » : tous les combien, par partie. */
  private rates(s: string): Partial<Record<Grown, number>> {
    const { r } = this;
    const found = [...s.matchAll(r.every)];
    const out: Partial<Record<Grown, number>> = {};
    found.forEach((m, i) => {
      const where = s.slice(m.index + m[0].length, found[i + 1]?.index);
      const every = m[1] === undefined ? 2 : Number(m[1]);
      if (r.sleeve.test(where)) out.sleeve ??= every;
      if (r.body.test(where)) out.body ??= every;
    });
    return out;
  }

  private growingRows(y: Yoke, from: readonly number[], goal: Partial<Record<Grown, number>>, rates: Partial<Record<Grown, number>>): Row[] | undefined {
    const kinds = (['sleeve', 'body'] as const).filter((k) => goal[k] !== undefined);
    if (y.draft.piece.construction !== 'round' || kinds.some((k) => !((rates[k] ?? 0) > 0))) return undefined;
    // rangs unis deja tricotes depuis la derniere augmentation
    const counts = this.knit(y.draft).rows.map((x) => x.count);
    const total = counts[counts.length - 1];
    const idle = counts.length - counts.findIndex((_, i) => counts.slice(i).every((c) => c === total)) - 1;
    const out: Row[] = [];
    const now = [...from];
    for (let t = idle + 1; !this.reached(y, now, goal); t++) {
      const grow = kinds.filter((k) => t % (rates[k] as number) === 0 && !this.reached(y, now, goal, k));
      y.parts.forEach((p, i) => {
        if (p.kind === 'raglan' || !grow.includes(p.kind)) return;
        now[i] = (now[i] as number) + (i > 0 ? 1 : 0) + (i < y.parts.length - 1 ? 1 : 0);
      });
      out.push(this.yokeRow(y, grow));
      if (out.length > LIMIT || this.passed(y, now, goal)) return undefined;
    }
    return out;
  }

  /** Tour suivant de l'empiecement : le motif des raglans, une augmentation a chaque bord des parties `grow`. */
  private yokeRow(y: Yoke, grow: readonly Grown[]): Row {
    const motif = y.cycle.length > 0 ? y.cycle[y.next++ % y.cycle.length] as Item[] : [];
    if (grow.length === 0 && motif.length === 0) return { row: [{ st: 'k', until: 0 }] };
    const grows = (i: number): boolean => (grow as readonly Kind[]).includes(y.parts[i]?.kind as Kind);
    const units: Item[][] = [];
    y.parts.forEach((p, i) => {
      if (p.kind !== 'raglan') return;
      units.push([{ st: 'k', until: 0, before: 'marker' }, ...(grows(i - 1) ? [y.incs[0]] : []), { st: 'sm' },
        ...(motif.length > 0 ? motif : [{ st: 'k', n: p.n }]), { st: 'sm' }, ...(grows(i + 1) ? [y.incs[1]] : [])]);
    });
    const keys = units.map((u) => JSON.stringify(u));
    const period = [1, 2].find((p) => units.length % p === 0 && units.length > p && keys.every((k, i) => k === keys[i % p]));
    const items: Item[] = period === undefined ? units.flat() : [{ rep: units.slice(0, period).flat(), times: units.length / period }];
    return { row: structuredClone([...items, { st: 'k', until: 0 }]) };
  }

  // ----- Separation des manches -----

  /** « Next round, knit to the first raglan…, transfer the next 40 sts to waste yarn, CO 4 for underarm… ». */
  protected separated(raw: string): boolean {
    const { r } = this;
    const y = this.yokeNow();
    const text = y?.placed ? this.re.next.exec(raw)?.[4] ?? this.re.row.exec(raw)?.[7] : undefined;
    if (!y || text === undefined || !r.raglan.test(text)) return false;
    const [steps, ...rest] = text.split(/\.\s+(?=\p{Lu}|\d)/u) as [string, ...string[]];
    const clauses = steps.replace(/\.$/, '').split(/\s*,\s*(?:(?:and|then|et|puis)\s+)*/);
    if (!clauses.some((x) => r.hold.test(x))) return false;
    const widths = this.widths(y);
    if (!widths) return this.lost(raw);
    const starts = y.parts.flatMap((p, i) => (p.kind === 'raglan' ? [widths.slice(0, i).reduce((a, b) => a + b, 0)] : []));
    const items: Item[] = [];
    const [held, cast]: [number[], number[]] = [[], []];
    let at = 0;
    for (const x of clauses) {
      const n = Number((r.knit.exec(x) ?? r.hold.exec(x) ?? r.cast.exec(x))?.[1]);
      const to = r.toRaglan.test(x) ? starts.find((k) => k >= at) : undefined;
      if (to !== undefined) {
        if (to > at) items.push({ st: 'k', n: to - at });
        at = to;
      } else if (r.toEnd.test(x)) items.push({ st: 'k', until: 0 });
      else if (!(n > 0)) return this.lost(raw);
      else if (r.cast.test(x)) {
        items.push({ st: 'co', n });
        cast.push(n);
      } else {
        const hold = r.hold.test(x);
        items.push({ st: hold ? 'hold' : 'k', n });
        if (hold) held.push(n);
        at += n;
      }
    }
    this.add([{ row: merged(items) }]);
    if (y.draft.piece.name === '') y.draft.piece.name = r.whole;
    this.yoke = undefined;
    this.sleevesOff = { draft: y.draft, row: this.unfoldedRows(y.draft), held, cast, yarn: this.yarnNow() };
    for (const x of rest) {
      const said = /^\d/.test(x) ? r.count.exec(x)?.[1] : undefined;
      if (said === undefined) this.sentence(`${x.replace(/\.$/, '')}.`);
      else this.saidCount(Number(said));
    }
    return true;
  }

  // ----- Manches -----

  /**
   * « Transfer the 40 sts for one sleeve…, pu 2 sts from the first half of underarm, pm…, pu 2 sts from
   * second half » : le tour commence au milieu des mailles montees sous le bras.
   */
  private sleeveStart(s: string): boolean {
    const { r, sleevesOff: split } = this;
    const m = r.sleeveHeld.exec(s);
    if (!m) return false;
    const n = Number(m[1]);
    if (!split || split.held[0] !== n) return this.lost(s);
    const halves = [...s.matchAll(r.half)].map((x) => ({ n: Number(x[1]), first: r.first.test(x[2] as string) }));
    const [end, begin] = [halves.find((x) => x.first)?.n ?? 0, halves.find((x) => !x.first)?.n ?? 0];
    const start = (): void => {
      this.from(this.sleeveSources(split, 0, begin, end), true, 0);
    };
    if (split.yarn === undefined) start();
    else this.inYarn(split.yarn, start);
    const d = this.current();
    this.report('warning', 'held', `« ${d.piece.name} » part de ${n} mailles en attente de « ${split.draft.piece.name} » et de ${end + begin} relevées sous le bras${
      split.held.length > 1 ? ' ; l\'autre manche, identique, n\'est pas répétée' : ''}`);
    return true;
  }

  /**
   * Mailles de la manche `k` : `begin` relevees depuis le milieu du dessous de bras, celles en attente, `end` relevees jusqu'au
   * milieu. Les mailles montees sont prises par leur pied ; celles relevees en plus, dans les coins, sans bord precis.
   */
  protected sleeveSources(split: Split, k: number, begin: number, end: number): Source[] {
    const of = split.draft.piece.name;
    const cast = split.cast[k] ?? 0;
    // les pieds se suivent du dernier dessous de bras au premier
    const past = split.cast.slice(k + 1).reduce((a, b) => a + b, 0);
    const extra = begin === end && begin > cast / 2 && cast > 0 && cast % 2 === 0 ? begin - cast / 2 : 0;
    const whole = begin + end - 2 * extra === cast;
    const under = (n: number, after: number): Source[] => (n === 0 ? [] : [whole
      ? { take: 'bottom-edge', of, n, row: split.row, ...(past + after > 0 ? { after: past + after } : {}) } : { take: 'pick-up', n }]);
    const corner: Source[] = extra > 0 ? [{ take: 'pick-up', n: extra }] : [];
    const before = split.held.slice(0, k).reduce((a, b) => a + b, 0);
    return [...under(begin - extra, end - extra), ...corner, { take: 'held', of, n: split.held[k] as number, row: split.row, ...(before > 0 ? { after: before } : {}) },
      ...corner, ...under(end - extra, 0)];
  }

  /** « Decreases are worked at the beginning… as k1, k2tog, and at the end… with 3 sts remaining as ssk, k1 ». */
  private endsDescribed(s: string): boolean {
    const { r } = this;
    const m = r.ends.exec(s);
    if (!m) return false;
    const at = this.diagnostics.length;
    const { items } = this.body(`${m[1] as string}, ${r.toLast(Number(m[2]))}, ${m[3] as string}`);
    const until = items.findIndex((i) => i.until !== undefined);
    if (this.diagnostics.splice(at).some((x) => x.severity === 'error') || until < 0 || consumption(items.slice(until + 1)) !== Number(m[2])) return this.lost(s);
    this.taperRow = { row: items };
    return true;
  }

  /** « …decreasing 2 sts as noted above, every 8 rounds 1 time, then every 6 rounds 4 times… ». */
  private tapered(s: string): boolean {
    const { r, taperRow } = this;
    if (!r.taper.test(s)) return false;
    const steps = [...s.matchAll(r.step)].map((m) => ({ every: m[1] === undefined ? 2 : Number(m[1]), times: readNumber((m[3] as string).toLowerCase()) }));
    if (!taperRow || steps.length === 0 || steps.some((x) => x.times === undefined || x.every < 1) || this.current().piece.construction !== 'round') return this.lost(s);
    const plain: Row = { row: [{ st: 'k', until: 0 }] };
    const rows = steps.flatMap(({ every, times = 0 }) => Array.from({ length: times }, () => [...Array.from({ length: every - 1 }, () => plain), taperRow]).flat());
    this.add(structuredClone(rows));
    const used = steps.filter((x) => (x.times ?? 0) > 0);
    this.report('warning', 'shaping', `2 mailles de moins au bout du tour, ${used.map((x) => `${x.times as number} fois tous les ${x.every} tours`).join(', puis ')} : ${rows.length} tours`);
    return true;
  }
}
