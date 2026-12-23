// Chaussettes d'un patron publie : partie tricotee a plat au milieu d'un tricot en rond (talon), mailles relevees sur ses
// bords pour reprendre en rond, reperes nommes (« LSP »), longueurs de pied. Le talon devient une piece a plat ; le tour
// qui le reprend, une piece en rond qui part de ses mailles, de ses bords et des mailles laissees de cote.

import { isItemRepeat, isRepeat } from '../model/pattern.ts';
import type { Item, ItemRepeat, Row, Source } from '../model/pattern.ts';
import { stitch } from '../model/stitches.ts';
import { HEEL } from './prose_lexicon.ts';
import { ProseYarns } from './prose_yarns.ts';
import type { Draft } from './read.ts';
import { foldRows, merged, unfoldRows } from './row_tools.ts';

/** Partie a plat : `n` mailles de `parent` a partir de la (`first` + 1)-ieme, sur `total`. */
interface Flat {
  parent: Draft;
  first: number;
  n: number;
  total: number;
  /** Rangs du talon avant le changement de section (« Heel turn ») : les bords ou l'on releve. */
  flap?: number;
}

/** Tour qui reprend en rond, phrase apres phrase. */
interface Ring {
  heel: Draft;
  flat: Flat;
  sources: Source[];
  /** Mailles prises, et rang des reperes parmi elles. */
  n: number;
  marks: number[];
  names: string[];
  /** Mailles du talon tricotees de nouveau avant le debut du tour. */
  again: number;
}

type Body = { items: Item[]; turn: boolean; count?: number };

export abstract class ProseHeel extends ProseYarns {
  private readonly flats = new Map<Draft, Flat>();
  private ring: Ring | undefined;
  /** Mailles tricotees au debut du tour, avant la partie a plat (« K 20 sts. »). */
  private ahead: { n: number; phrase: string } | undefined;
  /** Reperes nommes de la piece en cours, dans l'ordre du tour. */
  private names: string[] = [];
  /** Mailles par aiguille annoncees au montage. */
  private perNeedle: number | undefined;
  /** Longueur du pied fini, en toutes lettres (« 9” »). */
  private foot: string | undefined;

  private get h(): (typeof HEEL)['en'] | (typeof HEEL)['fr'] {
    return HEEL[this.lang];
  }

  /** « LSP » : un repere pose dans la piece en cours. */
  protected isMark(name: string): boolean {
    return name !== '' && this.names.includes(name.toLowerCase());
  }

  /** Une ligne du patron, avant tout tri : tailles du pied fini, mailles par aiguille. */
  protected facts(s: string): void {
    const sizes = this.sizes?.length ?? 1;
    const list = this.h.footLength.exec(s)?.[1]?.match(/\d+(?:[.,]\d+)?\s*(?:cm|["”″])/g);
    if (list && list.length >= sizes) this.foot = list[this.size ?? 0];
    const each = this.h.perNeedle.exec(s);
    if (each) this.perNeedle = Number(each[1]);
  }

  /** Changement de section : la suite d'une partie a plat n'est plus le bord ou l'on releve. */
  protected sectionEnds(): void {
    const d = this.drafts[this.drafts.length - 1];
    const flat = d && this.flats.get(d);
    if (d && flat && flat.flap === undefined && d.spans.length > 0) flat.flap = this.unfoldedRows(d);
  }

  protected unfoldedRows(d: Draft): number {
    return unfoldRows(d.spans.map((x) => x.block)).length;
  }

  /** Phrase d'une chaussette ; faux si ce n'en est pas une. */
  protected heel(s: string): boolean {
    const { h } = this;
    let m: RegExpExecArray | null;
    if ((m = h.flat.exec(s))) return this.startFlat(Number(m[1]));
    if (this.ahead) this.lostAhead();
    if ((m = h.ahead.exec(s)) && this.current().piece.construction === 'round') {
      this.ahead = { n: Number(m[1]), phrase: this.original ?? s };
      return true;
    }
    if (h.finalRepeat.test(s)) return this.shortenLast();
    if (h.rejoin.test(s)) return this.rejoin();
    return this.ringStep(s);
  }

  private lostAhead(): void {
    if (!this.ahead) return;
    this.report('error', 'unparsed-line', `à traduire : « ${this.ahead.phrase} »`);
    this.ahead = undefined;
  }

  // ----- Partie a plat -----

  private startFlat(n: number): boolean {
    const parent = this.current();
    const total = this.live();
    const first = this.ahead?.n ?? 0;
    if (parent.piece.construction !== 'round' || total === undefined || first + n > total) return false;
    if (first > 0) this.report('warning', 'heel', `${first} mailles tricotées avant la partie à plat : ce demi-tour n'est pas écrit, elles restent en attente`);
    this.ahead = undefined;
    if (parent.piece.name === '') parent.piece.name = this.lang === 'fr' ? 'Chaussette' : 'Sock';
    const d = this.begin();
    delete d.piece.castOn;
    d.piece.construction = 'flat';
    d.piece.start = [{ take: 'needle', of: parent.piece.name, n, ...(first > 0 ? { after: first } : {}) }];
    this.flats.set(d, { parent, first, n, total });
    this.closed = false;
    this.report('warning', 'heel', `« ${d.piece.name} » : pièce à plat sur ${n} des ${total} mailles de « ${parent.piece.name} »`);
    return true;
  }

  /** « The final two … will end at p2tog/ssk » : plus de maille apres la derniere diminution. */
  private shortenLast(): boolean {
    const d = this.current();
    const span = d.spans.pop();
    if (!span) return false;
    const rows = unfoldRows([span.block]);
    const cut = rows.slice(-2).map((r): Row | undefined => {
      const [dec, end] = r.row.slice(-2);
      if (!dec || !end || isItemRepeat(dec) || isItemRepeat(end) || stitch(dec.st)?.category !== 'decrease'
        || stitch(end.st)?.category !== 'base' || end.until !== undefined || (end.n ?? 1) !== 1) return undefined;
      return { ...r, row: r.row.slice(0, -1) };
    });
    if (rows.length < 2 || cut.includes(undefined)) {
      d.spans.push(span);
      return false;
    }
    d.spans.push(...foldRows([...rows.slice(0, -2), ...(cut as Row[])]).map((block) => ({ block })));
    return true;
  }

  /** « For the final repeat of row 4: … » : remplace le dernier rang ; faux si ce n'est pas la phrase. */
  protected lastRow(s: string): boolean {
    const text = this.h.lastRow.exec(s)?.[1];
    if (text === undefined) return false;
    const d = this.current();
    const span = d.spans.pop();
    if (!span) return false;
    const rows = unfoldRows([span.block]);
    const body = this.body(text);
    const last: Row = { ...rows[rows.length - 1], row: body.items };
    if (body.turn) last.turn = true;
    d.spans.push(...foldRows([...rows.slice(0, -1), last]).map((block) => ({ block })));
    return true;
  }

  // ----- Reprise en rond -----

  /** Mailles laissees de cote par la partie a plat, dans l'ordre du tour qui la suit. */
  private rest(f: Flat): Source[] {
    const of = f.parent.piece.name;
    const out: Source[] = [];
    const after = f.total - f.first - f.n;
    if (after > 0) out.push({ take: 'needle', of, n: after, after: f.first + f.n });
    if (f.first > 0) out.push({ take: 'needle', of, n: f.first });
    return out;
  }

  /** « Rejoin with the instep sts and… in the round ». */
  private rejoin(): boolean {
    const heel = this.current();
    const flat = this.flats.get(heel);
    const n = this.live();
    if (!flat || n === undefined) return false;
    const d = this.resume([...this.rest(flat), { take: 'needle', of: heel.piece.name, n }]);
    this.report('warning', 'heel', `« ${d.piece.name} » : repris en rond sur les ${flat.total - flat.n} mailles laissées et les ${n} du talon`);
    return true;
  }

  private resume(start: Source[]): Draft {
    const d = this.begin();
    delete d.piece.castOn;
    d.piece.construction = 'round';
    d.piece.start = start;
    this.closed = false;
    return d;
  }

  private ringStep(s: string): boolean {
    const { h } = this;
    const edge = h.pickEdge.exec(s);
    if (edge) {
      const heel = this.current();
      const flat = this.flats.get(heel);
      if (!this.ring) {
        if (!flat) return false;
        this.ring = { heel, flat, sources: [], n: 0, marks: [], names: [], again: 0 };
      }
      const { ring } = this;
      const n = Number(edge[1]);
      const flap = ring.flat.flap ?? this.unfoldedRows(ring.heel);
      ring.sources.push({ take: /^(?:left|gauche)$/i.test(edge[2] as string) ? 'left-edge' : 'right-edge', of: ring.heel.piece.name, n, rows: [1, flap] });
      ring.n += n;
      if (edge[3] !== undefined) ring.again = Number(edge[3]);
      return true;
    }
    const { ring } = this;
    if (!ring) return false;
    const m = h.instep.exec(s);
    if (m) {
      const rest = this.rest(ring.flat);
      const n = rest.reduce((sum, x) => sum + x.n, 0);
      if (n !== Number(m[1])) this.report('error', 'ring', `${m[1] as string} mailles à reprendre, il en reste ${n} de « ${ring.flat.parent.piece.name} »`);
      ring.sources.push(...rest);
      ring.n += n;
      return true;
    }
    if (h.roundStart.test(s)) return true;
    const mark = h.mark.exec(s);
    if (mark) {
      if (mark[1] !== undefined && h.startName.test(mark[1])) return true;
      ring.marks.push(ring.n);
      ring.names.push((mark[1] ?? '').toLowerCase());
      return true;
    }
    return false;
  }

  /** Ecrit la piece qui reprend en rond, quand un rang la suit. */
  protected closeRing(): void {
    this.lostAhead();
    const { ring } = this;
    if (!ring) return;
    this.ring = undefined;
    const live = this.live();
    if (live === undefined) {
      this.report('error', 'ring', `reprise en rond impossible : « ${ring.heel.piece.name} » a une erreur`);
      return;
    }
    if (!ring.sources.some((x) => x.take === 'needle')) {
      this.report('error', 'ring', 'reprise en rond : mailles laissées de côté non citées, reprises à la fin du tour');
      ring.sources.push(...this.rest(ring.flat));
      ring.n += ring.flat.total - ring.flat.n;
    }
    const of = ring.heel.piece.name;
    const { again } = ring;
    const kept = live - again;
    const start: Source[] = [...(kept > 0 ? [{ take: 'needle', of, n: kept, ...(again > 0 ? { after: again } : {}) } as Source] : []),
      ...ring.sources, ...(again > 0 ? [{ take: 'needle', of, n: again } as Source] : [])];
    const d = this.resume(start);
    const flap = ring.flat.flap;
    if (flap !== undefined) this.offset.set(d, this.unfoldedRows(ring.heel) - flap); // la semelle commence sous le talon
    // Tour ou l'on releve : pose les reperes
    const items: Item[] = [];
    let at = 0;
    for (const g of ring.marks) {
      const here = kept + g;
      if (here > at) items.push({ st: 'k', n: here - at });
      items.push({ st: 'pm' });
      at = here;
    }
    items.push({ st: 'k', until: 0 });
    d.spans.push({ block: { row: items } });
    this.names = ring.names;
    this.report('warning', 'heel', `« ${d.piece.name} » : repris en rond sur ${kept + ring.n + again} mailles, le tour commençant après ${
      again} mailles du talon ; le tour où l'on relève est écrit entier`);
  }

  // ----- Rangs a reperes -----

  override body(text: string): Body {
    let s = text;
    let named = false;
    for (const name of this.names) {
      if (name === '') continue;
      s = s.replace(new RegExp(String.raw`\b${name}\b`, 'gi'), () => {
        named = true;
        return this.h.marker;
      });
    }
    if (named && this.allKnit()) s = s.replace(this.h.workTo, this.h.knitTo);
    const needles = this.h.onNeedle.test(s);
    if (needles) s = s.replace(this.h.onNeedle, this.h.onNeedleAs);
    const b = super.body(s);
    if (named) b.items = slipMarkers(b.items);
    if (needles) b.items = this.byNeedle(b.items);
    return b;
  }

  /** Piece en jersey endroit sur ses derniers tours : « work to » y veut dire « k to ». */
  private allKnit(): boolean {
    const last = unfoldRows(this.current().spans.slice(-1).map((x) => x.block)).pop();
    return last !== undefined && last.row.every((i) => !isItemRepeat(i) && (i.st === 'k' || stitch(i.st)?.category === 'marker'));
  }

  /**
   * « *K1, M1L, k to last st on needle, M1R, k1… » : une repetition par aiguille, separees par un marqueur
   * pose au tour d'avant.
   */
  private byNeedle(items: Item[]): Item[] {
    const d = this.current();
    const only = items[0];
    const per = this.perNeedle;
    const prev = d.spans[d.spans.length - 1]?.block;
    const live = this.live();
    const plain = prev && !isRepeat(prev) ? prev.row[0] : undefined;
    // Ailleurs, « on the needle » veut dire : du rang
    if (items.length !== 1 || !only || !isItemRepeat(only) || (only.times ?? 1) < 2) return items;
    if (only.times === undefined || per === undefined || live !== per * only.times
      || !prev || isRepeat(prev) || prev.row.length !== 1 || !plain || isItemRepeat(plain) || plain.st !== 'k' || plain.until !== 0) {
      this.report('error', 'needles', 'mailles par aiguille inconnues : « dernière maille de l\'aiguille » non placée');
      return items;
    }
    const { times } = only as ItemRepeat & { times: number };
    prev.row = [...Array.from({ length: times - 1 }, (): Item[] => [{ st: 'k', n: per }, { st: 'pm' }]).flat(), plain];
    return Array.from({ length: times }, (_, t): Item[] => (t === times - 1 ? only.rep
      : [...only.rep.map((i): Item => (i.until !== undefined ? { ...i, before: 'marker' } : { ...i })), { st: 'sm' }])).flat();
  }

  // ----- Longueur du pied -----

  /** « until the sock measures 1” less than the desired length » : longueur du pied des tailles, moins ce reste. */
  protected footLength(s: string): string {
    const m = this.h.shorter.exec(s);
    if (!m || !this.foot || (!this.offset.has(this.current()) && m[2] === undefined)) return s;
    const value = (x: string): number => Number((/\d+(?:[.,]\d+)?/.exec(x) as RegExpExecArray)[0].replace(',', '.'));
    const unit = (x: string): string => x.replace(/[\d.,\s]/g, '').replace(/[″"]/, '”');
    if (unit(m[1] as string) !== unit(this.foot)) return s;
    const left = Math.round((value(this.foot) - value(m[1] as string)) * 100) / 100;
    this.report('warning', 'foot-length', `longueur du pied : ${this.foot} d'après les tailles du patron, moins ${m[1] as string}`);
    return s.replace(m[0], `${this.h.measures} ${left}${unit(this.foot) === 'cm' ? ' cm' : '”'}`);
  }

  /** « Turn » a la fin d'un rang complet d'une partie a plat : on tourne toujours, rien a dire. */
  protected fullRows(turned: (d: Draft) => Map<Row, boolean>): void {
    for (const d of this.flats.keys()) {
      for (const [row, full] of turned(d)) if (full) delete row.turn;
    }
  }
}

/** Glisse chaque marqueur ou les points qui suivent « jusqu'a n mailles avant » y arrivent, s'il n'est pas deja glisse. */
export function slipMarkers(items: readonly Item[]): Item[] {
  const out: Item[] = [];
  let left: number | undefined;
  for (const it of items) {
    if (left === 0) {
      left = undefined;
      if (isItemRepeat(it) || stitch(it.st)?.category !== 'marker') out.push({ st: 'sm' });
    }
    out.push(it);
    if (it.before === 'marker') left = it.until ?? 0;
    else if (left !== undefined && !isItemRepeat(it) && it.until === undefined) {
      left -= (stitch(it.st)?.consumes ?? 0) * (it.n ?? 1);
      if (left < 0) left = undefined;
    } else left = undefined;
  }
  if (left === 0) out.push({ st: 'sm' });
  return merged(out);
}
