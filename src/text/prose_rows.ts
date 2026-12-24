// Rangs deduits d'un patron publie : longueurs converties en rangs, jersey et cotes, pieces reunies par un rang, rangs
// modifies en meme temps. Base de la lecture par regles (`prose.ts`).

import type { Diagnostic } from '../model/diagnostics.ts';
import { consumption, knitPiece } from '../model/fabric.ts';
import type { Fabric } from '../model/fabric.ts';
import { gaugeNote, partOf } from '../model/gauge.ts';
import { FORMAT, VERSION } from '../model/pattern.ts';
import { isItemRepeat } from '../model/pattern.ts';
import type { Item, Pattern, Row, Side, StitchItem } from '../model/pattern.ts';
import { stitch } from '../model/stitches.ts';
import type { Lang } from './lexicon.ts';
import { PLAIN, LENGTH, NUM, PROSE } from './prose_lexicon.ts';
import { decimals, pickInGroups, pickLong, pickOrdinals, pickShort, pickSpread, pickWays } from './prose_sizes.ts';
import { Reader } from './read.ts';
import type { Draft, ReadOptions, Skipped } from './read.ts';
import { firstStitches, foldRows, merged, unfoldRows } from './row_tools.ts';

/** Rangs pour une maille de haut, quand l'echantillon ne donne que les mailles : jersey courant. */
const ROWS_PER_STITCH = 4 / 3;

/** Grosseur des aiguilles, dans une phrase qui donne aussi l'echantillon : « 4 mm » n'est pas ce qu'il mesure. */
const NEEDLES = /(?<![\d.,])1?\d(?:[.,]\d+)?\s*mm\b/gi;

export abstract class ProseRows extends Reader {
  protected readonly p: (typeof PROSE)['en'] | (typeof PROSE)['fr'];
  readonly skipped: Skipped[] = [];
  /** Phrase en cours de lecture, telle qu'elle est dans le patron (taille choisie). */
  protected original: string | undefined;
  /** Vrai pendant la lecture d'une traduction. */
  protected inTranslation = false;
  /** Rangs pour 10 cm. */
  protected rows: number | undefined;
  /** Titre de la section : nom des pieces qui y commencent. */
  protected section: string | undefined;
  /** Rangs tricotes avant une piece reprise en cours de route (voir `resumed`), pour les longueurs. */
  protected readonly offset = new Map<Draft, number>();
  /** Mailles prises sur l'endroit : le premier rang tricote est un rang envers. */
  protected readonly backward = new Set<Draft>();
  /** Fil coupe ou mailles rabattues : des mailles relevees commencent une autre piece. */
  protected closed = false;
  /** Mailles de large pour un rang de haut, d'apres l'echantillon. */
  protected perRow: number | undefined;
  protected resolved = false;
  private readonly knitted = new Map<Draft, { key: string; fabric: Fabric }>();
  /** Grosseurs de fil du patron. */
  protected variants: string[] = [];

  constructor(lang: Lang, opts: ReadOptions) {
    super(lang, opts);
    this.p = PROSE[lang];
    this.rows = opts.rowsPer10;
  }

  override report(severity: Diagnostic['severity'], code: string, message: string): void {
    // Un patron publie n'ecrit pas « # Titre »
    super.report(code === 'missing-title' ? 'warning' : severity, code, message);
    const d = this.diagnostics[this.diagnostics.length - 1];
    if (d && this.original !== undefined) d.phrase = this.original;
  }

  /** « * … ; rep from * around, bind off rem sts » : la repetition s'arrete quand il n'y a plus assez de mailles. */
  override body(text: string): { items: Item[]; turn: boolean; count?: number } {
    const b = super.body(text);
    const [rep, off] = b.items.slice(-2);
    const live = this.current().spans.length > 0 ? this.live() : this.current().piece.castOn?.n;
    if (live === undefined || !rep || !off || !isItemRepeat(rep) || rep.until !== 0 || rep.before || isItemRepeat(off) || off.st !== 'bo' || off.until !== 0) return b;
    const [before, each] = [consumption(b.items.slice(0, -2)), consumption(rep.rep)];
    if (before === undefined || !each || live - before < each) return b;
    const rest = (live - before) % each;
    const { until: _, ...bo } = off;
    return { ...b, items: [...b.items.slice(0, -2), { ...rep, until: rest }, ...(rest > 0 ? [rest > 1 ? { ...bo, n: rest } : bo] : [])] };
  }

  /** Phrase sans instruction reconnue ; une traduction, elle, doit etre comprise. */
  protected skip(s: string): void {
    if (this.inTranslation) this.report('error', 'unparsed-line', `« ${s} » non compris`);
    else this.skipped.push({ line: this.line, phrase: this.original ?? s });
  }

  /** Tournures ramenees a celles que lit `read.ts`. */
  protected plain(s: string): string {
    return PLAIN[this.lang].reduce((t, [re, to]) => t.replace(re, to as string), s);
  }

  // ----- Tailles et echantillon -----

  /** Passage reserve a quelques tailles : leurs rangs (les listes n'ont alors qu'une valeur pour chacune). */
  protected only: number[] | undefined;

  /** Laquelle de deux valeurs va a cette taille, dans une liste ou il en manque une ; undefined si le texte ne le dit pas. */
  protected either(_: string, __: string): string | undefined {
    return undefined;
  }

  /** De meme dans une liste ou il y en a une de trop, apres le texte `before`. */
  protected eitherLong(_: string, __: string, ___: string): string | undefined {
    return undefined;
  }

  override resolve(raw: string): string {
    if (this.resolved) return raw;
    let s = decimals(raw).replace(/\b(sts?)\(s\)/gi, 'sts');
    const n = this.sizes?.length ?? 0;
    if (n >= 4 && this.size !== undefined) s = pickSpread(s, n, this.size);
    const at = this.only?.indexOf(this.size ?? 0) ?? -1;
    if (this.only && this.only.length > 1 && at >= 0) {
      const list = new RegExp(String.raw`(?<!\d\s?)\(\s*(${NUM}(?:\s*[,;–-]\s*${NUM}){${this.only.length - 1}})\s*\)`, 'g');
      s = s.replace(list, (_, x: string) => (x.match(new RegExp(NUM, 'g')) as string[])[at] as string);
    }
    if (this.size !== undefined) {
      s = pickShort(s, n, this.size, (list, value, other) => this.report('warning', 'short-list',
        `« ${list} » : ${n - 1} valeurs pour ${n} tailles, ${value} pris pour celle-ci${other === undefined ? '' : ` ; ce pourrait être ${other} : à vérifier`}`), (_, a, b) => this.either(a, b));
      s = pickLong(s, n, this.size, (list, value) => this.report('warning', 'long-list',
        `« ${list} » : ${n + 1} valeurs pour ${n} tailles, ${value} pris pour celle-ci`), (before, a, b) => this.eitherLong(before, a, b));
    }
    if (n >= 2 && this.size !== undefined) s = pickInGroups(pickOrdinals(pickWays(s, n, this.size), n, this.size), n, this.size);
    // « 35 (35) (34) 34 (33) » : n nombres de suite, meme si une parenthese est mal placee
    if (n >= 4 && this.size !== undefined) {
      const v = String.raw`${NUM}(?:st|nd|rd|th)?`;
      const one = String.raw`(?:\(\s*${v}\s*\)|${v})`;
      const run = new RegExp(String.raw`(?<![\d.,(])${one}(?:\s*${one}){${n - 1}}(?!\d|[.,]\d|\s*\(?\s*\d)`, 'g');
      s = s.replace(run, (m) => (/[()]/.test(m) ? (m.match(new RegExp(NUM, 'g')) as string[])[this.size as number] ?? '' : m));
    }
    return super.resolve(s);
  }

  /** Rangs pour 10 cm propres a un ouvrage (« Hat: 17 sts and 23 rows = 4" »), par son nom. */
  private readonly gauges = new Map<string, number>();
  /** Rangs pour 10 cm du premier echantillon, que l'application montre. */
  protected firstGauge: number | undefined;

  /** Echantillons du patron, tels qu'il les donne, pour 10 cm : pour ses notes. */
  private readonly swatches: { sts: number; rows: number | undefined; work: string | undefined }[] = [];

  /** Nom de l'ouvrage dont `s` est l'echantillon. */
  protected gaugeOf(s: string): string | undefined {
    const name = /^(\p{L}[\p{L} '’-]{1,28}?)\s*:/u.exec(s)?.[1];
    return name !== undefined && !this.p.gauge.test(s) && this.p.row.test(s) && this.p.stitch.test(s) && LENGTH.test(s) ? name : undefined;
  }

  /** Une section commence : l'echantillon de son ouvrage, s'il a le sien (« MITTENS », « Right mitten »). */
  protected useGauge(section: string): void {
    for (const [work, rows] of this.gauges) if (partOf(work, section)) this.rows = rows;
  }

  protected readGauge(s: string): void {
    const own = this.gaugeOf(s);
    const [before, each] = [this.rows, this.perRow];
    this.gaugeLine(s, own);
    if (own !== undefined && this.rows !== undefined && this.opts.rowsPer10 === undefined) {
      this.gauges.set(own, this.rows);
      if (before !== undefined) [this.rows, this.perRow] = [before, each];
    }
    this.firstGauge ??= this.rows;
  }

  private gaugeLine(s: string, work?: string): void {
    const cm = /(\d+(?:[.,]\d+)?)\s*cm\b/i.exec(s);
    const inch = LENGTH.exec(s.replace(NEEDLES, ''));
    const over = cm ? Number((cm[1] as string).replace(',', '.')) : inch ? centimetres(inch) : 10;
    const rows = this.p.row.exec(s);
    if (rows && !cm && !inch) this.report('warning', 'gauge-rows', `échantillon sans longueur : ${rows[1] as string} rangs pour 10 cm supposés`);
    // « 32 sts (24 sts)(20 sts) » : un nombre par grosseur de fil
    const each = [...s.matchAll(new RegExp(this.p.stitch, 'gi'))];
    const sts = each[each.length === this.variants.length ? this.opts.variant ?? 0 : 0];
    const n = sts && Number((sts[1] as string).replace(',', '.'));
    if (rows && n) this.perRow = n / Number(rows[1]);
    if (n) this.swatches.push({ sts: n * 10 / over, rows: rows ? Number(rows[1]) * 10 / over : undefined, work });
    if (this.opts.rowsPer10 !== undefined) return;
    if (rows) this.rows = Number(rows[1]) * 10 / over;
    else if (n) {
      this.rows = n * ROWS_PER_STITCH * 10 / over;
      this.report('warning', 'gauge-rows', `échantillon sans hauteur de rang : ${Math.round(this.rows)} rangs pour 10 cm supposés, d'après ${
        String(n).replace('.', ',')} mailles`);
    }
  }

  override finish(): void {
    super.finish();
    const [first, ...others] = this.swatches;
    if (!first) return;
    const knitted = (work: string | undefined): work is string => work !== undefined && this.drafts.some((d) => partOf(work, d.piece.name));
    const own = others.filter(({ work }, i) => knitted(work) && work !== first.work && others.findIndex((x) => x.work === work) === i);
    for (const { sts, rows, work } of [first, ...own]) {
      // Un seul echantillon ne nomme pas son ouvrage
      this.notes.push(gaugeNote(sts, this.opts.rowsPer10 ?? rows, own.length > 0 && knitted(work) ? work : undefined));
    }
  }

  /** Rangs pour une longueur ; signale la conversion, ou son impossibilite. */
  protected rowsFor(text: string, count: (rows: number) => { rows: number; say: string }): number | undefined {
    const m = LENGTH.exec(text);
    if (!m || this.p.unknown.test(text)) return undefined;
    if (this.rows === undefined) {
      this.report('error', 'gauge-missing', `échantillon non trouvé : « ${m[0]} » ne peut pas être converti en rangs`);
      return undefined;
    }
    const total = Math.round(centimetres(m) * this.rows / 10);
    const r = count(total);
    this.report('warning', 'measure-rows', `« ${m[0]} » = ${total} rangs (${Math.round(this.rows * 10) / 10} pour 10 cm) : ${r.say}`);
    return r.rows;
  }

  /** Mailles pour 10 cm du premier echantillon. */
  protected stitchesPer10(): number | undefined {
    return this.swatches[0]?.sts;
  }

  protected done(): number {
    return this.doneOf(this.current());
  }

  /** Rangs tricotes jusqu'a la fin d'une piece, depuis le montage de celle dont elle part. */
  protected doneOf(d: Draft): number {
    return (this.offset.get(d) ?? 0) + Reader.unfolded(d.spans.map((s) => s.block));
  }

  override untilMeasure(text: string, unit: number, done: number): number | undefined {
    if (this.p.meanwhile.test(text)) {
      this.report('error', 'meanwhile', 'diminutions ou augmentations « en même temps » non lues : à ajouter à la main');
    }
    const from = this.p.section.test(text) ? done : this.done();
    const short = text.split(this.p.meanwhile)[0] as string;
    return this.rowsFor(short, (total) => {
      const more = Math.max(0, Math.round((total - from) / unit));
      return { rows: more, say: `${from} déjà tricotés, ${more} répétitions de plus` };
    });
  }

  // ----- Rangs deduits -----

  /** Mailles sur l'aiguille apres les rangs lus ; absent si la piece est fausse. */
  protected live(): number | undefined {
    const d = this.current();
    if (!d.castOn) return undefined;
    return this.liveOf(d);
  }

  /** Mailles laissees sur l'aiguille par une piece ; celles d'ou elle part sont tricotees aussi. Un compte faux du patron n'y change rien. */
  protected liveOf(d: Draft): number | undefined {
    const f = this.knit(d);
    return f.complete && f.diagnostics.every((x) => x.severity !== 'error' || x.code === 'count') ? f.live.length : undefined;
  }

  /** Rangs « turn » d'une piece : vrai s'ils vont jusqu'au bout de l'aiguille, a chaque passage. */
  protected turnedRows(d: Draft): Map<Row, boolean> {
    const f = this.knit(d);
    const out = new Map<Row, boolean>();
    f.rows.forEach((r) => {
      if (!r.turned) return;
      const at = r.source.path.slice(3).reduce<unknown>((x, k) => (x as Record<string | number, unknown>)[k], d.spans.map((s) => s.block)) as Row;
      const end = r.side === 'WS' ? r.needle?.[0] : r.needle?.[r.needle.length - 1];
      out.set(at, (out.get(at) ?? true) && r.nodes.some((n) => f.nodes[n]?.outputs.includes(end ?? -1)));
    });
    return out;
  }

  /** Piece tricotee avec celles d'ou elle part, et elles seules ; gardee tant que rien n'y change. */
  protected knit(d: Draft): Fabric {
    const used = new Set<Draft>();
    const need = (x: Draft): void => {
      if (used.has(x)) return;
      used.add(x);
      for (const s of [...(x.piece.start ?? []), ...(x.piece.beside ?? [])]) {
        const from = 'of' in s ? this.drafts.find((y) => y.piece.name === s.of) : undefined;
        if (from) need(from);
      }
    };
    need(d);
    const pieces = this.drafts.filter((x) => used.has(x)).map((x) => ({ ...x.piece, rows: x.spans.map((s) => s.block) }));
    const key = JSON.stringify(pieces);
    const known = this.knitted.get(d);
    if (known?.key === key) return known.fabric;
    const at = pieces.findIndex((x) => x.name === d.piece.name);
    const fabric = knitPiece({ format: FORMAT, version: VERSION, title: '', yarns: this.yarns, pieces } as Pattern, at);
    this.knitted.set(d, { key, fabric });
    return fabric;
  }

  protected checkCount(s: string): boolean {
    const m = this.p.count.exec(s);
    if (!m) return false;
    const n = Number(m[1]);
    const live = this.live();
    if (live !== undefined && live !== n) this.report('error', 'count-check', `le patron annonce ${n} mailles, la lecture en donne ${live}`);
    return true;
  }

  /** « Work 12 cm in rib », « continue in stockinette until work measures 20 cm ». */
  protected plainFabric(s: string): boolean {
    const { p } = this;
    const text = s.replace(/\b\d+(?:[.,]\d+)?\s*mm\b/gi, '');
    if (!p.rib.test(s) && !p.garter.test(s) && !p.stockinette.test(s)) return false;
    return LENGTH.test(text) && this.fabricRows(text, undefined);
  }

  /** Mailles endroit et envers des cotes nommees : « k2, p2 », « 1/1 ». */
  protected ribOf(s: string): [number, number] | undefined {
    const m = this.p.ribKP.exec(s) ?? /\b(\d)\s*[x×/]\s*(\d)\b/.exec(s);
    return m ? [Number(m[1]), Number(m[2])] : undefined;
  }

  /** Cotes, point mousse ou jersey, d'apres `text`, sur `given` rangs ou sur la longueur qu'il donne. */
  protected fabricRows(text: string, given: number | undefined): boolean {
    const { p } = this;
    const kind = p.rib.test(text) ? 'rib' : p.garter.test(text) ? 'garter' : p.stockinette.test(text) ? 'stockinette' : undefined;
    if (kind === undefined || !this.current().castOn) return false;
    const d = this.current();
    const round = d.piece.construction === 'round';
    const before = p.until.test(text) && !p.section.test(text) ? this.done() : 0;
    const n = given ?? this.rowsFor(text, (total) => {
      const left = Math.max(0, total - before);
      const rows = round ? left : 2 * Math.round(left / 2);
      return { rows, say: before > 0 ? `${before} déjà tricotés, ${rows} de plus` : `${rows} rangs` };
    });
    if (n === undefined) return false;
    if (n === 0) return true;
    const [a, b] = this.ribOf(text) ?? [1, 1];
    const [k, l] = kind === 'rib' && p.twisted.test(text) ? ['ktbl', 'ptbl'] : ['k', 'p'];
    const rest = kind === 'rib' ? (this.live() ?? 0) % (a + b) : 0;
    const row = (side: Side): Row => {
      let items: Item[];
      if (kind === 'rib') {
        const tail: Item[] = [{ st: k, n: Math.min(a, rest) }, { st: 'p', n: rest - Math.min(a, rest) }];
        const front: Item[] = [{ rep: [{ st: k, n: a }, { st: 'p', n: b }], until: rest }, ...tail];
        const back: Item[] = [{ st: 'k', n: rest - Math.min(a, rest) }, { st: l, n: Math.min(a, rest) },
          { rep: [{ st: 'k', n: b }, { st: l, n: a }], until: 0 }];
        items = (side === 'RS' ? front : back).filter((i) => 'rep' in i || (i.n ?? 1) > 0);
      } else items = [{ st: side === 'RS' || kind === 'garter' ? 'k' : 'p', until: 0 }];
      return { row: items };
    };
    const next = this.nextSide();
    const block = round ? [row('RS')] : [row(next), row(next === 'RS' ? 'WS' : 'RS')];
    if (this.heading !== undefined) {
      (block[0] as Row).note = this.heading;
      this.heading = undefined;
    }
    const times = Math.floor(n / block.length);
    if (times > 0) d.spans.push({ block: { repeat: block, times } });
    if (n % block.length === 1) d.spans.push({ block: structuredClone(block[0]) as Row });
    d.next += n;
    return true;
  }

  // ----- Pieces reunies, rangs modifies en meme temps -----

  /** Derniere piece qui porte ce nom (« the back sts » : « Back yoke »). */
  protected draftNamed(name: string): Draft | undefined {
    const words = (s: string): string[] => s.toLowerCase().split(/[^\p{L}]+/u).filter((w) => w !== '');
    const wanted = words(name);
    if (wanted.length === 0) return undefined;
    return [...this.drafts].reverse().find((d) => d.spans.length > 0 && wanted.every((w) => words(d.piece.name).includes(w)));
  }

  /** Cette piece, si elle a encore des mailles sur l'aiguille. */
  protected pieceNamed(name: string): { draft: Draft; n: number } | undefined {
    const draft = this.draftNamed(name);
    const n = draft && this.liveOf(draft);
    return draft && n ? { draft, n } : undefined;
  }

  /** Cote du prochain rang de la piece en cours. */
  protected nextSide(): Side {
    const d = this.current();
    const firstRS = (d.piece.firstSide ?? (this.backward.has(d) ? 'WS' : 'RS')) === 'RS';
    return d.piece.construction === 'round' || firstRS === (Reader.unfolded(d.spans.map((s) => s.block)) % 2 === 0) ? 'RS' : 'WS';
  }

  /** Mailles qu'un point consomme (sans « jusqu'a »). */
  protected uses(i: StitchItem): number {
    return i.until === undefined ? (stitch(i.st)?.consumes ?? Number.NaN) * (i.n ?? 1) : Number.NaN;
  }

  /**
   * Rang qui reunit des pieces : « knit across the left shoulder, cast on 2 sts, knit across the back sts… ». Une piece
   * nouvelle part de leurs mailles ; rend le rang ecrit en nombres de mailles, undefined si ce n'en est pas un.
   */
  protected joined(s: string): string | undefined {
    const m = this.re.row.exec(s);
    if (!m) return undefined;
    const { p } = this;
    const taken: { draft: Draft; n: number }[] = [];
    const said = /\s*\(\s*=[^)]*\)\s*\.?\s*$/.exec(m[7] as string)?.[0] ?? ''; // « (= 262 m) »
    let lost = false;
    const clauses = (m[7] as string).slice(0, (m[7] as string).length - said.length).replace(/\.\s*$/, '').split(/,\s*/).map((clause) => {
      const a = p.across.exec(clause);
      const piece = a && this.pieceNamed(a[2] as string);
      if (a && !piece) lost = true;
      if (!a || !piece) return { text: clause, at: taken.length };
      const verb = p.purl.test(a[1] as string) ? 'p' : p.knit.test(a[1] as string) ? 'k' : undefined;
      taken.push(piece);
      if (a[3] !== undefined) return { text: a[3], at: taken.length };
      const n = this.lang === 'en' ? `${verb} ${piece.n}` : `${piece.n} m ${verb === 'p' ? 'env' : 'end'}`;
      return { text: verb === undefined ? clause : n, at: taken.length };
    });
    if (lost || taken.length < 2 || new Set(taken.map((t) => t.draft)).size < taken.length) return undefined;
    // « jusqu'a la fin du rang », avant la derniere piece : jusqu'a la fin de la piece en cours
    const body = clauses.map(({ text, at }) => {
      const left = taken.slice(at).reduce((sum, t) => sum + t.n, 0);
      return left === 0 ? text : text.replace(p.rowEnd, p.toLast.replace('#', String(left)));
    }).join(', ');
    const back = this.sideOf(m[5]) === 'WS';
    const heights = taken.map(({ draft }) => this.doneOf(draft));
    const d = this.begin();
    delete d.piece.castOn;
    // Sur l'aiguille, de droite a gauche vu de l'endroit : l'ordre d'un rang endroit
    d.piece.start = (back ? [...taken].reverse() : taken).map(({ draft, n }) => ({ take: 'needle', of: draft.piece.name, n }));
    if (back) d.piece.firstSide = 'WS';
    this.offset.set(d, Math.max(...heights));
    this.closed = false;
    this.report('warning', 'joined', `« ${d.piece.name} » réunit ${taken.map(({ draft, n }) => `${n} m. de « ${draft.piece.name} »`).join(', ')}`);
    return `${s.slice(0, s.length - (m[7] as string).length)}${body}${said}`;
  }

  /** « Rep rounds 1-2 until … 34 cm, at the same time dec every 15th round 7 times as follows: … » ; faux si non lu. */
  protected atTheSameTime(s: string): boolean {
    const { p } = this;
    const cut = p.meanwhile.exec(s);
    const m = cut && this.re.rep.exec(s.slice(0, cut.index));
    const how = cut && p.every.exec(s.slice(cut.index));
    if (!cut || !m || !how) return false;
    const d = this.current();
    const labels = this.ids(m[3] as string, m[4]).map((x) => this.label(m[1]?.trim() || undefined, x));
    let k = d.spans.length - 1;
    while (k >= 0 && d.spans[k]?.firstLabel !== labels[0]) k--;
    if (k < 0 || d.spans[d.spans.length - 1]?.lastLabel !== labels[labels.length - 1]) return false;
    const unit = unfoldRows(d.spans.slice(k).map((x) => x.block));
    const from = this.done() - unit.length;
    const every = Number(how[1]);
    const times = Number(how[2]);
    const set = p.asSet.exec((how[3] as string).replace(/\s*\([^)]*\)\s*\.?\s*$/, ''));
    const at = this.diagnostics.length;
    const change = this.body(set ? set[2] as string : (how[3] as string));
    const starts = unit.map((r) => (set ? firstStitches(r.row, Number(set[1])) : []));
    const fits = this.diagnostics.length === at && change.items.length > 0 && !starts.includes(undefined);
    this.diagnostics.length = at;
    if (!fits || every <= from) return false;
    const total = this.rowsFor(s.slice(0, cut.index), (rows) => ({ rows, say: `${times} fois un rang modifié, tous les ${every} rangs` }));
    if (total === undefined) return false;
    const changed: number[] = [];
    const rows = Array.from({ length: Math.max(0, total - from) }, (_, i): Row => {
      const usual = unit[i % unit.length] as Row;
      const number = from + i + 1;
      if (number % every !== 0 || changed.length === times) return usual;
      changed.push(number);
      return { row: merged([...(starts[i % unit.length] as Item[]), ...change.items]) };
    });
    if (changed.length < times) {
      this.report('error', 'meanwhile', `${times} rangs modifiés demandés, tous les ${every} rangs : ${changed.length} seulement tiennent dans ${total} rangs`);
    }
    d.spans.splice(k);
    d.spans.push(...foldRows(rows).map((block) => ({ block })));
    d.next += rows.length - unit.length;
    return true;
  }

  /** « On the last WS row, work 2 sts together in a random place » ; faux si le dernier rang n'est pas uni et de ce cote. */
  protected loseOne(s: string): boolean {
    const side = this.p.loseOne.exec(s)?.[1];
    const d = this.current();
    if (side === undefined || d.piece.construction === 'round') return false;
    const n = this.live(); // retricote la piece : apres la tournure
    if (n === undefined) return false;
    const rows = unfoldRows(d.spans.map((x) => x.block));
    const last = rows[rows.length - 1];
    const only = last?.row[0];
    const first = d.piece.firstSide ?? (this.backward.has(d) ? 'WS' : 'RS');
    const lastSide = rows.length % 2 === 1 ? first : first === 'RS' ? 'WS' : 'RS';
    if (!last || last.row.length !== 1 || !only || !('st' in only) || only.until !== 0 || (only.st !== 'k' && only.st !== 'p')
      || lastSide !== this.sideOf(side)) return false;
    const before = Math.floor(n * 0.45); // au dos d'un gilet, a l'ecart du milieu
    const span = d.spans[d.spans.length - 1];
    if (!span) return false;
    const inSpan = unfoldRows([span.block]);
    d.spans.pop();
    d.spans.push(...foldRows(inSpan.slice(0, -1)).map((block) => ({ block })),
      { block: { ...last, row: [{ st: only.st, n: before }, { st: `${only.st}2tog` }, only] } });
    this.report('warning', 'placed', `« 2 m. ensemble » n'importe où dans le dernier rang : placé après ${before} mailles`);
    return true;
  }
}

export function centimetres(m: RegExpExecArray): number {
  const n = Number((m[1] as string).replace(',', '.'));
  const unit = (m[2] as string).toLowerCase();
  return unit === 'cm' ? n : unit === 'mm' ? n / 10 : n * 2.54;
}
