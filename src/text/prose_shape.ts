// Construction d'un vetement publie : repetition des derniers rangs, rangs droits, augmentations et diminutions
// regulieres ou de chaque cote, passage en rond, mailles en attente reprises, pieces reunies d'apres leurs nombres.

import { isItemRepeat, isRepeat } from '../model/pattern.ts';
import type { Item, Row, Source } from '../model/pattern.ts';
import { spreadInto } from './halves.ts';
import { readNumber } from './lexicon.ts';
import { LENGTH } from './prose_lexicon.ts';
import { ProseEdges } from './prose_edges.ts';
import { SHAPE } from './prose_shape_lexicon.ts';
import type { Draft } from './read.ts';
import { asTheyAppear, foldRows, merged, unfoldRows } from './row_tools.ts';

export type Way = 'inc' | 'dec';

/** « k » ou « p » si tout le rang est tricote ainsi. */
function plainStitch(r: Row): string | undefined {
  const [one] = r.row;
  return one && !isItemRepeat(one) && (one.st === 'k' || one.st === 'p') && r.row.every((i) => !isItemRepeat(i) && i.st === one.st) ? one.st : undefined;
}

/** Copie d'un rang, sans ce qui n'est vrai que la premiere fois. */
export function again(r: Row): Row {
  const { count: _, note: __, side: ___, ...rest } = r;
  return structuredClone(rest);
}

/** Mailles mises en attente, meme dans une repetition. */
export const holding = (i: Item): boolean => (isItemRepeat(i) ? i.rep.some(holding) : i.st === 'hold');

export abstract class ProseShape extends ProseEdges {
  /** Point annonce sans nombre de rangs (« Réalisez des côtes 1/1 »), pour la phrase suivante. */
  protected stuff: string | undefined;
  /** Phrase de `stuff` tant qu'aucun rang ne l'a employee : a traduire si rien ne vient. */
  private waiting: { line: number; phrase: string } | undefined;
  /** Augmentations dont le nombre de fois est donne plus loin. */
  private pending: { way: Way; every: number } | undefined;
  /** Repetitions annoncees avant les rangs. */
  private promisedRows: { times: number; last: string } | undefined;
  /** Pieces en rond qui partent de mailles relevees, a completer (« Pick up 8 sts more… »). */
  private readonly picked = new Set<Draft>();
  /** Vrai si un titre a ete lu depuis le dernier rang. */
  protected titleSince = false;

  private get g(): (typeof SHAPE)['en'] | (typeof SHAPE)['fr'] {
    return SHAPE[this.lang];
  }

  protected rowsIn(d: Draft): Row[] {
    return unfoldRows(d.spans.map((x) => x.block));
  }

  /** Ajoute des rangs a la piece en cours. */
  protected add(rows: readonly Row[]): void {
    const d = this.current();
    if (rows.length === 0) return;
    const [first] = rows;
    if (first && this.heading !== undefined) {
      first.note = this.heading;
      this.heading = undefined;
    }
    d.spans.push(...foldRows(rows).map((block) => ({ block })));
    d.next += rows.length;
    this.titleSince = false;
  }

  protected shapeStep(s: string): boolean {
    const { g } = this;
    if (g.roundStart.test(s) && this.current().spans.length === 0) this.current().piece.construction = 'round';
    if (g.howTo.test(s) || g.spread.test(s) || g.roundStart.test(s)) {
      this.skip(s);
      return true;
    }
    if (g.these.test(s)) return this.lost(s);
    return this.boBetween(s) || this.repeatAhead(s) || this.repeatLast(s) || this.assembled(s) || this.anotherSleeve(s) || this.fromHeld(s) || this.morePicked(s)
      || this.joinRound(s) || this.evenly(s) || this.eachSide(s) || this.promised(s) || this.evenRows(s);
  }

  /** Phrase a traduire. */
  protected lost(s: string): boolean {
    this.report('error', 'unparsed-line', this.inTranslation ? `« ${s} » non compris` : `à traduire : « ${this.original ?? s} »`);
    return true;
  }

  /** Emmanchures d'un pull en rond : « rabattez 4 m de chaque côté du corps », « rabattez 2 m avant le marqueur et 2 après ». */
  protected boBetween(s: string): boolean {
    const sides = this.g.boSides.exec(s);
    const around = this.g.boAround.exec(s);
    if ((!sides && !around) || this.current().piece.construction !== 'round') return false;
    const live = this.live(); // retricote la piece : seulement si la phrase s'y prete
    if (live === undefined) return false;
    const n = Number(sides?.[1] ?? around?.[2] ?? 0);
    const half = Math.floor(live / 2);
    const before = Number(around?.[1] ?? 0);
    if (n === 0 || (sides ? n >= half : n + before >= live)) return false;
    // Le dernier point d'un rabattage est deja sur l'aiguille droite : il compte dans les mailles qui suivent
    const row: Item[] = sides ? [{ st: 'bo', n }, { st: 'k', n: half - n }, { st: 'bo', n }, { st: 'k', until: 0 }]
      : [{ st: 'bo', n }, { st: 'k', until: before }, { st: 'bo', n: before }];
    this.add([{ row }]);
    if (sides) this.report('warning', 'placed', `${n} mailles rabattues au début du tour et à sa moitié : places choisies par l'outil`);
    this.checkCount(s);
    return true;
  }

  // ----- Repetitions -----

  /** « Work 5 repeats of rows 1 and 2: », avant les rangs eux-memes. */
  private repeatAhead(s: string): boolean {
    const m = this.g.ahead.exec(s);
    if (!m) return false;
    this.promisedRows = { times: Number(m[1]), last: this.label(undefined, m[3] ?? (m[2] as string)) };
    this.current().labels.clear();
    return true;
  }

  /** Apres un rang lu : ces repetitions, si c'est le dernier d'entre eux. */
  protected repeatedAhead(): void {
    const ahead = this.promisedRows;
    const d = this.current();
    if (!ahead || d.spans[d.spans.length - 1]?.lastLabel !== ahead.last) return;
    this.promisedRows = undefined;
    const n = ahead.last === d.spans[d.spans.length - 1]?.firstLabel && d.labels.size === 1 ? 1 : d.labels.size;
    const group = d.spans.splice(-n);
    const rows = unfoldRows(group.map((x) => x.block));
    d.next -= rows.length;
    if (ahead.times > 0) {
      d.spans.push({ block: ahead.times === 1 && rows.length === 1 ? rows[0] as Row : { repeat: rows, times: ahead.times } });
      d.next += rows.length * ahead.times;
    }
  }

  /** « Rep last 2 rnds, inc 4 sts every other rnd 6 times more », « Répéter ces 2 rangs jusqu'à 12 cm ». */
  private repeatLast(s: string): boolean {
    const { g } = this;
    const m = g.repLast.exec(s);
    if (!m) return false;
    const d = this.current();
    const n = m[1] === undefined ? 1 : readNumber((m[1]).toLowerCase());
    const all = this.rowsIn(d);
    if (n === undefined || n < 1 || n > all.length) return false;
    const unit = all.slice(-n).map(again).map(({ yarn, ...r }): Row => (yarn === undefined || this.changing !== undefined ? r : { ...r, yarn }));
    const last = g.lastRow.exec(m[3] as string); // « …, dec 2 sts evenly on last row »
    const tail = last ? (m[3] as string).replace(last[0], ' ') : m[3] as string;
    const before = this.live();
    const target = g.toCount.exec(tail);
    const times = [...tail.matchAll(new RegExp(g.times.source, 'gi'))].map((x) => readNumber((x[1] ?? x[2] ?? '').toLowerCase())).filter((x) => x !== undefined).pop();
    let rows: number | undefined;
    if (times !== undefined) {
      rows = times * n;
      if (!g.more.test(tail)) this.report('warning', 'ambiguous-times', `« ${tail} » lu comme ${times} fois en plus des rangs déjà tricotés`);
    } else if (LENGTH.test(tail)) rows = this.moreRows(tail, n);
    else if (target) rows = this.untilCount(Number(target[1]), unit);
    if (rows === undefined) return false;
    const more = Array.from({ length: rows }, (_, i) => structuredClone(unit[i % n] as Row));
    const change = last && Number(last[2]) > 0 ? { way: this.wayOf(last[1] as string), n: Number(last[2]) } : undefined;
    const end = more[more.length - 1];
    if (change && end) {
      if (unit.some((r) => r.row.length === 0)) return this.lost(s);
      this.add(more.slice(0, -1));
      const live = this.live();
      const row = live === undefined ? undefined : spreadInto(end.row, live, change.way, change.n);
      if (!row) return this.lost(s);
      this.add([{ ...end, row }]);
      this.report('warning', 'placed', `${change.n} ${change.way === 'inc' ? 'augmentations' : 'diminutions'} réparties dans le dernier rang : places choisies par l'outil`);
    } else {
      this.add(more);
      // des augmentations ou diminutions annoncees, que les rangs repetes ne font pas
      if (rows > 0 && g.changes.test(tail) && before === this.live()) return this.lost(s);
    }
    if (last) this.checkCount(last[3] === undefined ? s : `= ${last[3]} ${this.lang === 'fr' ? 'm.' : 'sts'}`);
    return true;
  }

  /** Rangs a ajouter pour arriver a `target` mailles en repetant `unit`. */
  private untilCount(target: number, unit: readonly Row[]): number | undefined {
    const f = this.knit(this.current());
    const before = f.rows[f.rows.length - 1 - unit.length]?.count ?? f.castOn.length;
    const live = this.live();
    if (live === undefined) return undefined;
    const each = live - before;
    const times = (target - live) / each;
    if (Number.isInteger(times) && times >= 0) return times * unit.length;
    this.report('error', 'until-count', `${target} mailles ne peuvent pas être atteintes depuis ${live}, de ${each} en ${each}`);
    return undefined;
  }

  /** Rangs a ajouter pour une longueur ; `unit` : rangs du motif deja faits une fois. */
  protected moreRows(s: string, unit = 0): number | undefined {
    const { g, p } = this;
    const d = this.current();
    const further = g.more.test(s) || !p.until.test(s);
    const from = further ? 0 : p.section.test(s) && unit > 0 && !g.fromCastOn.test(s) ? unit : this.since(s);
    let rows = this.rowsFor(s, (total) => {
      const more = Math.max(0, total - from);
      return { rows: more, say: from > 0 ? `${from} déjà tricotés, ${more} de plus` : `${more} rangs de plus` };
    });
    const side = g.endSide.exec(s)?.[1];
    if (rows !== undefined && side !== undefined && d.piece.construction === 'flat') {
      const next = this.nextSide(); // cote du premier rang ajoute
      const last = rows % 2 === 1 ? next : next === 'RS' ? 'WS' : 'RS';
      if (last !== this.sideOf(side)) rows++;
    }
    return rows;
  }

  /** Rangs d'une piece avant l'endroit d'ou une longueur se compte : le montage, sauf pour une emmanchure. */
  protected heightFrom(_: Draft, __: string): number {
    return 0;
  }

  /** Rangs faits depuis l'endroit cite (« from sleeve divide ») : la separation, ou le depart de la piece. */
  protected since(s: string): number {
    const start = this.heightFrom(this.current(), s);
    if (start > 0 || !this.g.from.test(s)) return this.done() - start;
    const rows = this.rowsIn(this.current());
    const split = rows.map((r) => r.row.some(holding)).lastIndexOf(true);
    return rows.length - (split < 0 ? 0 : split);
  }

  // ----- Rangs droits -----

  /** Rang suivant, mailles comme elles se presentent, d'apres les derniers rangs. */
  protected evenRow(rows: readonly Row[]): Row | undefined {
    const flat = this.current().piece.construction === 'flat';
    const last = rows[rows.length - 1];
    // point mousse : le meme point sur les deux faces
    const [under, top] = rows.slice(-2).map((r) => plainStitch(r));
    if (flat && rows.length > 1 && top && under === top) return { row: [{ st: top, until: 0 }] };
    const items = last && asTheyAppear(last.row, flat);
    const [one] = items ?? [];
    if (items && one && !isItemRepeat(one) && (one.st === 'k' || one.st === 'p') && items.every((i) => !isItemRepeat(i) && i.st === one.st)) {
      return { row: [{ st: one.st, until: 0 }] };
    }
    if (items) return { row: items };
    // Rang trop complexe (augmentations a des marqueurs) : le dernier rang simple du meme cote
    for (let k = rows.length - (flat ? 2 : 1); k >= 0 && k >= rows.length - 4; k -= flat ? 2 : 1) {
      const r = rows[k] as Row;
      const only = r.row[0];
      if (r.row.length === 1 && only && !isItemRepeat(only) && only.until === 0) return again(r);
    }
    return undefined;
  }

  protected straight(n: number): Row[] | undefined {
    const rows = this.rowsIn(this.current());
    const cycle = n > 0 ? this.cycle() : undefined;
    if (cycle) return Array.from({ length: n }, (_, i) => cycle(i));
    if (rows.length === 0) return Array.from({ length: n }, (_, i): Row => this.stockinette(i));
    const out: Row[] = [];
    for (let i = 0; i < n; i++) {
      const next = this.evenRow([...rows.slice(-4), ...out.slice(-4)]);
      if (!next) return undefined;
      out.push(next);
    }
    return out;
  }

  /** (`i` + 1)-ieme rang de jersey a venir. */
  private stockinette(i: number): Row {
    const right = this.current().piece.construction === 'round' || (this.nextSide() === 'RS') === (i % 2 === 0);
    return { row: [{ st: right ? 'k' : 'p', until: 0 }] };
  }

  /** « Work even until work from sleeve divide measures 3” », « Continuer droit pendant 10 rangs ». */
  private evenRows(s: string): boolean {
    const { g } = this;
    if (!g.even.test(s) || g.andAgain.test(s)) return false;
    const d = this.current();
    if (d.spans.length === 0 && g.inRound.test(s)) d.piece.construction = 'round';
    const count = g.rowCount.exec(s);
    const n = count ? Number(count[1]) : LENGTH.test(s) ? this.moreRows(s) : undefined;
    const rows = n === undefined ? undefined : this.straight(n);
    if (!rows) return false;
    this.add(rows);
    return true;
  }

  /** Point nomme sans hauteur, puis « Tricotez 12 tours. ». */
  protected plainStuff(s: string): boolean {
    const read = this.stuffRows(s);
    if (read && this.stuff !== s) this.waiting = undefined;
    return read;
  }

  /** Point annonce, puis rien de tricote : l'instruction n'a pas ete lue. */
  protected unusedStuff(): void {
    const { waiting, line, original } = this;
    if (!waiting) return;
    this.waiting = undefined;
    this.line = waiting.line;
    this.original = waiting.phrase;
    this.lost(waiting.phrase);
    this.line = line;
    this.original = original;
  }

  /** Des rangs ecrits suivent le point annonce : la phrase les introduisait. */
  protected override introduced(): void {
    super.introduced();
    if (this.waiting) this.skip(this.waiting.phrase);
    this.waiting = undefined;
  }

  private stuffRows(s: string): boolean {
    const { p } = this;
    const named = p.rib.test(s) || p.garter.test(s) || p.stockinette.test(s);
    const count = this.g.rowCount.exec(s);
    const long = LENGTH.test(s.replace(/\b\d+(?:[.,]\d+)?\s*mm\b/gi, ''));
    if (named && !count && !long && p.verb.test(s) && !p.bindOff.test(s) && !p.until.test(s)) {
      this.unusedStuff();
      this.stuff = s;
      this.waiting = { line: this.line, phrase: this.original ?? s };
      return true;
    }
    const text = named ? (p.rib.test(s) && !this.ribOf(s) && this.stuff && p.rib.test(this.stuff) ? `${s} ${this.stuff}` : s) : this.stuff;
    if (text === undefined || !p.verb.test(s)) return false;
    if (long && !named) return this.fabricRows(`${s} ${text}`, undefined);
    if (!count || long || s.replace(count[0], '').split(/\s+/).length > 9) return false;
    if (this.current().spans.length === 0 && this.g.inRound.test(count[0])) this.current().piece.construction = 'round';
    return this.fabricRows(text, Number(count[1]));
  }

  // ----- Augmentations et diminutions -----

  private wayOf(word: string): Way {
    return /^(?:inc|aug)/i.test(word) ? 'inc' : 'dec';
  }

  /** `n` augmentations ou diminutions reparties dans un rang de `live` mailles. */
  private spread(way: Way, n: number, live: number, st: 'k' | 'p'): Item[] {
    const [change, used] = way === 'inc' ? [st === 'k' ? 'm1l' : 'm1p', 0] : [`${st}2tog`, 2];
    const plain = live - n * used;
    const out: Item[] = [];
    let at = 0;
    for (let i = 0; i < n; i++) {
      const to = Math.round((i + 0.5) * plain / n);
      if (to > at) out.push({ st, n: to - at });
      out.push({ st: change });
      at = to;
    }
    out.push({ st, until: 0 });
    return merged(out);
  }

  /** « Purl next WS row, inc 4 sts evenly », « réalisez 10 augmentations, réparties uniformément sur le tour suivant ». */
  protected evenly(s: string): boolean {
    const { g, p } = this;
    const m = g.evenly.exec(s);
    const live = m ? this.live() : undefined;
    if (!m || live === undefined) return false;
    const way = this.wayOf((m[1] ?? m[4]) as string);
    const n = this.changes(way, Number(m[2] ?? m[3]), live, s);
    const d = this.current();
    if (way === 'dec' ? 2 * n > live : n > live) return false;
    if (p.stockinette.test(s)) this.stuff = s;
    const wrong = d.piece.construction === 'flat' && this.nextSide() === 'WS';
    if (d.piece.construction === 'flat' && g.evenlyWs.test(s) && !wrong) this.report('warning', 'side', 'le patron annonce un rang envers, le calcul donne l\'endroit');
    const st = g.purl.test(s) || (wrong && !p.garter.test(s)) ? 'p' : 'k';
    if (n > 0) this.add([{ row: this.spread(way, n, live, st) }]);
    // « inc 0 » dans cette taille : le rang se tricote quand meme, sinon l'endroit et l'envers se decalent
    else if (g.evenlyRow.test(s)) this.add([{ row: [{ st, until: 0 }] }]);
    if (n > 0) this.report('warning', 'placed', `${n} ${way === 'inc' ? 'augmentations' : 'diminutions'} réparties dans le rang : places choisies par l'outil`);
    this.checkCount(s);
    return true;
  }

  /** Mailles avant « inc 8 sts evenly – 54 sts ». */
  protected changedFrom(s: string): number | undefined {
    const m = this.g.evenly.exec(s);
    const said = m && this.p.count.exec(s)?.[1];
    if (!m || !said) return undefined;
    const n = Number(m[2] ?? m[3]);
    return this.wayOf((m[1] ?? m[4]) as string) === 'inc' ? Number(said) - n : Number(said) + n;
  }

  /** Mailles a changer : `n`, ou ce que demande le compte annonce s'il le contredit ; les rangs suivants partent de lui. */
  private changes(way: Way, n: number, live: number, s: string): number {
    const said = Number(this.p.count.exec(s)?.[1]);
    const need = way === 'dec' ? live - said : said - live;
    if (!(need > 0) || need === n || need > 2 * n) return n;
    this.report('error', 'count-check', `le patron demande ${n} ${way === 'inc' ? 'augmentations' : 'diminutions'} depuis ${live} mailles et en annonce ${said} : ${need} faites`);
    return need;
  }

  /** Rang endroit qui augmente ou diminue d'une maille a une maille de chaque bord. */
  private sideRow(way: Way): Row {
    return { row: way === 'inc' ? [{ st: 'k' }, { st: 'm1r' }, { st: 'k', until: 1 }, { st: 'm1l' }, { st: 'k' }]
      : [{ st: 'k' }, { st: 'ssk' }, { st: 'k', until: 3 }, { st: 'k2tog' }, { st: 'k' }] };
  }

  /** `times` fois : `every` - 1 rangs droits et un rang modifie ; `now` : le premier tout de suite. */
  protected shaped(way: Way, every: number, times: number, now: boolean): boolean {
    const d = this.current();
    const rows = this.rowsIn(d);
    const before = this.evenRow(rows)?.row[0];
    const jersey = rows.length === 0 || (this.stuff !== undefined && this.p.stockinette.test(this.stuff))
      || (before !== undefined && !isItemRepeat(before) && before.until === 0);
    if (!jersey) return false;
    this.waiting = undefined;
    const out: Row[] = [];
    for (let t = 0; t < times; t++) {
      if (t > 0 || !now) for (let k = 1; k < every; k++) out.push(this.stockinette(out.length));
      const knit = (this.stockinette(out.length).row[0] as { st: string }).st === 'k';
      if (!knit) out.push(this.stockinette(out.length)); // toujours sur l'endroit
      out.push(this.sideRow(way));
    }
    this.add(out);
    this.report('warning', 'shaping', `${times} fois 1 maille ${way === 'inc' ? 'de plus' : 'de moins'} de chaque côté, tous les ${every} rangs, à une maille du bord`);
    return true;
  }

  /** « Inc 1 st each end of next and every foll 6th row 12 times », « Diminuer de 1 m. de chaque côté tous les 4 rangs, 5 fois ». */
  private eachSide(s: string): boolean {
    const { g } = this;
    const m = g.eachSide.exec(s);
    const live = m ? this.live() : undefined;
    if (!m || live === undefined || ![undefined, '1', 'one', 'une'].includes(m[2]?.toLowerCase())) return false;
    const way = this.wayOf(m[1] as string);
    const parts = (m[3] as string).split(g.thenEvery);
    const steps = parts.map((x, i) => {
      const e = g.every.exec(x);
      if (!e) return undefined;
      const said = [...x.matchAll(new RegExp(g.times.source, 'gi'))].map((k) => readNumber((k[1] ?? k[2] ?? '').toLowerCase())).filter((k) => k !== undefined).pop();
      const cross = /\b(\d+)\s*[x×]\s*1\b/.exec(x)?.[1];
      const to = g.toCount.exec(x)?.[1];
      const now = i === 0 && g.nextToo.test(x);
      const reach = to === undefined ? undefined : Math.abs(Number(to) - live) / 2;
      const times = said !== undefined ? said + (now && g.more.test(x) ? 1 : 0) : cross !== undefined ? Number(cross) : parts.length === 1 ? reach : undefined;
      const every = e[1] !== undefined ? Number(e[1]) : 2;
      return times === undefined || !Number.isInteger(times) ? undefined : { every, times, now };
    });
    if (steps.includes(undefined)) return false;
    for (const x of steps) if (x && !this.shaped(way, x.every, x.times, x.now)) return false;
    this.checkCount(s);
    return true;
  }

  /** « …en réalisant 2 aug tous les 6 tours », puis « Continuez à réaliser des aug 13 fois = 64 m ». */
  private promised(s: string): boolean {
    const { g } = this;
    const m = g.pending.exec(s);
    if (m) {
      this.pending = { way: this.wayOf(m[1] as string), every: Number(m[2]) };
      return true;
    }
    const done = this.pending && g.settled.exec(s);
    if (!done || !this.pending) return false;
    const { way, every } = this.pending;
    this.pending = undefined;
    if (!this.shaped(way, every, Number(done[1]), false)) return false;
    this.checkCount(s);
    return true;
  }

  // ----- Passage en rond, mailles en attente -----

  /** Piece en rond ou a plat qui part de `start`, dans la section en cours. */
  protected from(start: Source[], round: boolean, rows: number): Draft {
    const old = this.current();
    if (old.piece.name === '') old.piece.name = this.lang === 'fr' ? 'Début' : 'Start';
    this.heading ??= this.section;
    const d = this.begin();
    if (d.piece.name === '') d.piece.name = `${old.piece.name} 2`;
    delete d.piece.castOn;
    if (round) d.piece.construction = 'round';
    d.piece.start = start;
    if (rows > 0) this.offset.set(d, rows);
    this.closed = false;
    return d;
  }

  /** « Cast on 16 sts. Join to beg working in rnds. » : le travail a plat continue en rond. */
  protected joinRound(s: string): boolean {
    const m = this.g.joinRound.exec(s);
    if (!m) return false;
    const d = this.current();
    const cast = Number(m[1] ?? 0);
    if (d.piece.construction === 'round') return m[1] === undefined;
    if (d.spans.length === 0) {
      if (m[1] !== undefined) return false;
      d.piece.construction = 'round';
      return true;
    }
    const live = this.live();
    if (live === undefined || this.closed || (this.titleSince && cast > 0.2 * live)) return false;
    const done = this.done();
    const parent = d;
    const next = this.from([], true, done);
    next.piece.start = [{ take: 'needle', of: parent.piece.name, n: live }, ...(cast > 0 ? [{ take: 'new', n: cast } as Source] : [])];
    this.report('warning', 'joined', `« ${next.piece.name} » : les ${live} mailles de « ${parent.piece.name} »${cast > 0 ? ` et ${cast} mailles montées` : ''}, en rond`);
    return true;
  }

  /** Groupes de mailles en attente d'une piece : rang, mailles laissees avant dans ce rang, nombre. */
  private heldIn(d: Draft): { row: number; after: number; n: number }[] {
    const out: { row: number; after: number; n: number }[] = [];
    for (const r of this.knit(d).rows) {
      const nodes = r.nodes.map((n) => this.knit(d).nodes[n]?.st);
      let after = 0;
      for (let i = 0; i < nodes.length; i++) {
        if (nodes[i] !== 'hold') continue;
        let n = 0;
        while (nodes[i] === 'hold') { n++; i++; }
        out.push({ row: r.number, after, n });
        after += n;
      }
    }
    return out;
  }

  /** « Slip 44 sts from scrap yarn onto needles », « Reprendre les 44 m. en attente ». */
  private fromHeld(s: string): boolean {
    const m = this.g.held.exec(s);
    if (!m) return false;
    for (const parent of [...this.drafts].reverse()) {
      const groups = this.heldIn(parent);
      const group = groups.find((x) => m[1] === undefined || x.n === Number(m[1]));
      if (!group) continue;
      const d = this.from([], false, 0);
      d.piece.start = [{ take: 'held', of: parent.piece.name, n: group.n, ...(group.after > 0 ? { after: group.after } : {}), row: group.row }];
      this.picked.add(d);
      this.report('warning', 'held', `« ${d.piece.name} » part de ${group.n} mailles en attente de « ${parent.piece.name} »${groups.length > 1 ? ` ; ${groups.length - 1} autre groupe n'est pas repris` : ''}`);
      return true;
    }
    return false;
  }

  /** Mailles relevees en plus, avant le premier rang ; marqueur au milieu d'elles : debut du tour. */
  protected morePicked(s: string): boolean {
    const d = this.current();
    const start = d.piece.start;
    if (d.spans.length > 0) return false;
    const between = this.g.markBetween.exec(s);
    const last = start?.[start.length - 1];
    if (between && start && last?.take === 'pick-up' && last.n === Number(between[1]) && last.n > 1) {
      const half = Math.floor(last.n / 2);
      d.piece.start = [{ take: 'pick-up', n: last.n - half }, ...start.slice(0, -1), { take: 'pick-up', n: half }];
      return true;
    }
    const m = this.g.pickMore.exec(s);
    if (!m) return false;
    const n = Number(m[1]);
    if (start && this.picked.has(d)) start.push({ take: 'pick-up', n });
    else if (d.piece.castOn && this.backward.has(d)) d.piece.castOn.n += n;
    else return false;
    return true;
  }

  /** Rang qui met des mailles en attente puis tricote au-dela de sa fin : « K58 » passe le debut du tour. */
  protected pastEnd(): void {
    const d = this.current();
    const block = d.spans[d.spans.length - 1]?.block;
    if (!block || isRepeat(block) || !block.row.some((i) => !isItemRepeat(i) && i.st === 'hold')) return;
    const last = block.row[block.row.length - 1];
    if (!last || isItemRepeat(last) || last.st !== 'k' || last.until !== undefined || this.live() !== undefined) return;
    block.row[block.row.length - 1] = { st: 'k', until: 0 };
    // sans le compte annonce : s'il est faux, c'est lui que l'erreur doit montrer
    const { count, ...rest } = block;
    const span = d.spans[d.spans.length - 1] as Draft['spans'][number];
    span.block = rest;
    const fits = this.live() !== undefined;
    span.block = block;
    if (fits) {
      this.report('warning', 'placed', `« k${last.n ?? 1} » passe le début du tour : le tour s'arrête à sa fin, son début n'est pas déplacé`);
    } else block.row[block.row.length - 1] = last;
  }

  /** « Work second sleeve the same » : copie de la manche, si rien d'autre ne l'a deja ecrite. */
  private anotherSleeve(s: string): boolean {
    if (!this.g.another.test(s)) return false;
    const from = [...this.drafts].reverse().find((d) => this.g.sleeve.test(d.piece.name) && d.spans.length > 0);
    if (!from) return false;
    const [held] = from.piece.start ?? [];
    if (from.piece.start && held?.take !== 'held') return false;
    const d = this.draft(`${from.piece.name} (2)`);
    d.castOn = true;
    d.piece = { ...structuredClone(from.piece), name: d.piece.name };
    const source = d.piece.start?.[0];
    if (source && 'of' in source) source.after = (source.after ?? 0) + source.n;
    d.spans = structuredClone(from.spans);
    if (this.backward.has(from)) this.backward.add(d);
    this.sameYarns(from, d);
    this.report('warning', 'copied', `« ${d.piece.name} » : copie de « ${from.piece.name} »`);
    return true;
  }

  /**
   * Tour qui reunit le corps et les manches, chaque nombre de mailles suivi du nom de sa piece : « 1 m end, pm, 58 m end
   * (manche gauche), pm, 1 m end, pm, 61 m end (devant)… ». Les mailles sans nom vont a la piece voisine a laquelle elles
   * manquent ; rien n'est reuni si les nombres ne tombent pas juste.
   */
  protected assembled(s: string): boolean {
    const { g } = this;
    const clauses = s.slice(s.indexOf(':') + 1).replace(/\(\s*=[^)]*\)/g, '').split(/,(?![^(]*\))/).map((x) => x.trim().replace(/\.$/, '').trim()).filter((x) => x !== '');
    const parts = clauses.map((x) => ({ mark: g.mark.test(x), n: Number(g.count.exec(x)?.[1] ?? 0), name: /\(([^)]+)\)$/.exec(x)?.[1] }));
    const named = parts.filter((x) => x.name !== undefined && x.n > 0);
    if (named.filter((x) => g.sleeve.test(x.name as string)).length !== 2 || named.length !== 4 || parts.some((x) => !x.mark && x.n === 0)) return false;
    const sleeves = this.drafts.filter((d) => g.sleeve.test(d.piece.name) && d.spans.length > 0).slice(-2);
    const body = this.drafts.find((d) => !g.sleeve.test(d.piece.name) && d.spans.length > 0);
    const [one, two, whole] = [sleeves[0], sleeves[1], body].map((d) => (d ? this.liveOf(d) : undefined));
    const counts = parts.filter((x) => !x.mark);
    const items: Item[] = parts.map((x) => (x.mark ? { st: 'pm' } : { st: 'k', n: x.n }));
    /** La suite repart des mailles annoncees, sans lien avec les pieces. */
    const fail = (why: string): boolean => {
      this.report('error', 'assembled', `réunion du corps et des manches : ${why}`);
      const d = this.from([], true, 0);
      delete d.piece.start;
      d.piece.castOn = { n: counts.reduce((t, x) => t + x.n, 0), method: this.lang === 'fr' ? 'mailles reprises' : 'stitches from other pieces' };
      d.spans.push({ block: { row: items } });
      d.next++;
      return true;
    };
    if (one === undefined || two === undefined || whole === undefined || !body) return fail('une des pièces manque ou a une erreur');
    const loose = counts.map((_, i) => i).filter((i) => counts[i]?.name === undefined);
    const owners = counts.map((x, i) => (x.name === undefined ? -1 : i));
    const near = (i: number, step: 1 | -1): number => {
      for (let k = 1; k < counts.length; k++) {
        const at = (i + step * k + counts.length * k) % counts.length;
        if ((owners[at] ?? -1) >= 0) return at;
      }
      return i;
    };
    const wanted = (own: readonly number[]): boolean => {
      const sum = (test: (name: string) => boolean): number[] => counts.flatMap((x, i) => (x.name !== undefined && test(x.name)
        ? [counts.reduce((t, y, k) => t + (own[k] === i ? y.n : 0), 0)] : []));
      const [a, b] = sum((x) => g.sleeve.test(x));
      return a === one && b === two && sum((x) => !g.sleeve.test(x)).reduce((t, x) => t + x, 0) === whole;
    };
    for (let bits = 0; bits < 2 ** loose.length; bits++) {
      const own = [...owners];
      loose.forEach((i, k) => { own[i] = near(i, bits & (1 << k) ? -1 : 1); });
      if (!wanted(own)) continue;
      const start: Source[] = [];
      const used = new Map<Draft, number>();
      let sleeve = -1;
      let before = -1;
      counts.forEach((x, i) => {
        const o = own[i] as number;
        const isSleeve = g.sleeve.test(counts[o]?.name as string);
        if (isSleeve && o !== before) sleeve++;
        before = o;
        const d = isSleeve ? sleeves[sleeve % 2] as Draft : body;
        const after = used.get(d) ?? 0;
        used.set(d, after + x.n);
        const last = start[start.length - 1];
        if (last && 'of' in last && last.of === d.piece.name && (last.after ?? 0) + last.n === after) last.n += x.n;
        else start.push({ take: 'needle', of: d.piece.name, n: x.n, ...(after > 0 ? { after } : {}) });
      });
      const d = this.from(start, true, this.doneOf(body));
      d.spans.push({ block: { row: items } });
      d.next++;
      this.report('warning', 'joined', `« ${d.piece.name} » réunit ${start.map((x) => `${x.n} m. de « ${'of' in x ? x.of : ''} »`).join(', ')}`);
      return true;
    }
    return fail(`les nombres du tour ne correspondent pas aux ${whole} mailles du corps et aux ${one} et ${two} des manches`);
  }

  // ----- Rang sans en-tete -----

  /** Points sans « Rang n : » : la fin du rang d'avant s'il est incomplet, sinon un rang entier. */
  protected bareRow(s: string): boolean {
    const d = this.current();
    if (!d.castOn || this.closed) return false;
    const at = this.diagnostics.length;
    const b = this.body(s);
    const lost = this.diagnostics.splice(at).some((x) => x.severity === 'error' || x.code === 'sentence');
    if (lost || b.items.length === 0) return false;
    const last = d.spans[d.spans.length - 1]?.block;
    if (last && !isRepeat(last) && this.live() === undefined) {
      const row = last.row;
      last.row = [...row, ...b.items];
      if (this.live() !== undefined) return true;
      last.row = row;
      return false;
    }
    const row: Row = { row: b.items };
    if (b.count !== undefined) row.count = b.count;
    d.spans.push({ block: row });
    if (this.live() === undefined) {
      d.spans.pop();
      return false;
    }
    d.next++;
    this.titleSince = false;
    this.report('warning', 'bare-row', `rang sans numéro : « ${s} »`);
    return true;
  }
}
