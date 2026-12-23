// Finitions des patrons de marques francaises : boutonnieres dans un rang, a mi-hauteur d'une bordure ou formees apres coup ;
// bordures et col tricotes a part, poses le long d'un devant, de l'encolure ou d'une emmanchure.

import { sideLoops } from '../model/index.ts';
import type { Item, Row } from '../model/pattern.ts';
import { flat, withoutMarkers } from './halves.ts';
import { fit } from './panel.ts';
import { ProseWalk } from './prose_walk.ts';
import { TRIMS as T } from './prose_trims_lexicon.ts';
import type { Draft } from './read.ts';
import { merged } from './row_tools.ts';
import { flip, lengthOf, rowsOf, sewn } from './seams.ts';
import type { Segment } from './seams.ts';

/** Boutonniere : mailles tricotees avant elle dans son rang, mailles prises ; `st` : diminution apres un jete, sinon mailles rabattues. */
interface Hole {
  at: number;
  n: number;
  st?: string;
}

/** Bords d'un vetement ou se pose une bordure. */
type Target = 'one' | 'other' | 'left' | 'right' | 'fronts' | 'back neck' | 'neck' | 'opening' | 'armholes';

/** Mailles d'une bordure par maille ou rang du bord : au-dela, elle n'est pas faite pour lui. */
const RATE = [0.5, 1.25] as const;

/** Rang de boutonnieres : mailles et trous dans l'ordre ; undefined si un mot n'est pas compris. */
export function holesIn(text: string): { holes: Hole[]; live: number } | undefined {
  const open = text.replace(T.comment, '').replace(T.again, (_, inner: string, times: string) => Array.from({ length: Number(times) + 1 }, () => inner).join(', '));
  if (T.leftover.test(open.replace(T.part, '').replace(T.link, ''))) return undefined;
  const holes: Hole[] = [];
  let at = 0;
  for (const m of open.matchAll(T.part)) {
    const [, plain, eyelet, off] = m;
    if (plain !== undefined) {
      at += Number(plain);
      continue;
    }
    const n = eyelet === undefined ? Number(off) : 2;
    holes.push({ at, n, ...(eyelet === undefined ? {} : { st: /envers/i.test(eyelet) ? 'p2tog' : 'k2tog' }) });
    at += n;
  }
  return holes.length > 0 ? { holes, live: at } : undefined;
}

export abstract class ProseTrims extends ProseWalk {
  /** Bordures deja posees, dans l'ordre. */
  private readonly posed: Draft[] = [];
  /** Bordures deja fermees en rond. */
  private readonly ringed = new Set<Draft>();
  /** Dernier rang de boutonnieres d'une piece, tel qu'il serait sans elles : les rangs suivants s'y reglent. */
  private readonly unpierced = new Map<Draft, { rows: number; row: Row }>();

  // ----- Boutonnieres -----

  /** Mailles du rang `i` d'une piece, une a une. */
  private plainRow(d: Draft, i: number, width: number): string[] | undefined {
    const row = this.rowsIn(d)[i];
    const whole = row && fit(withoutMarkers(row.row), width);
    const list = whole && flat(whole).map((x) => (x as { st: string }).st);
    return list?.length === width ? list : undefined;
  }

  /** Perce le rang `i` (compte depuis 0) ; des mailles rabattues sont remontees au rang suivant. */
  private pierce(d: Draft, i: number, holes: readonly Hole[], width: number): boolean {
    const list = this.plainRow(d, i, width);
    const last = holes[holes.length - 1];
    if (!list || !last || last.at + last.n > width) return false;
    const changed = new Map<number, Row>();
    const row = (from: readonly string[], cuts: readonly { at: number; n: number; put: Item[] }[]): Item[] => {
      const out: Item[] = [];
      let at = 0;
      for (const c of cuts) {
        out.push(...from.slice(at, c.at).map((st) => ({ st })), ...c.put);
        at = c.at + c.n;
      }
      return merged([...out, ...from.slice(at).map((st) => ({ st }))]);
    };
    changed.set(i, { row: row(list, holes.map((h) => ({ ...h, put: h.st === undefined ? [{ st: 'bo', n: h.n }] : [{ st: 'yo' }, { st: h.st }] }))) });
    const closed = holes.filter((h) => h.st === undefined);
    if (closed.length > 0) {
      const next = this.plainRow(d, i + 1, width);
      if (!next) return false;
      changed.set(i + 1, { row: row(next, [...closed].reverse().map((h) => ({ at: width - h.at - h.n, n: h.n, put: [{ st: 'co', n: h.n }] }))) });
    }
    this.replaceRows(d, changed);
    return true;
  }

  /** « A 2,5 cm (6 rgs) de haut, tricoter 115 m., * 1 jeté et 2 m. ensemble envers, … * ». */
  private buttonRow(s: string): boolean | undefined {
    const m = T.height.exec(s);
    if (!m || !T.hole.test(m[2] as string)) return undefined;
    const found = holesIn(m[2] as string);
    const live = this.live();
    if (!found || live === undefined) return false;
    if (found.live !== live) this.report('error', 'count-check', `le rang de boutonnières compte ${found.live} mailles, il y en a ${live}`);
    this.settlePlan();
    this.followStitch();
    const d = this.current();
    const rows = this.straight(Number(m[1]) + 1 - this.done());
    if (!rows || rows.length === 0 || found.live !== live) return found.live !== live;
    this.add(rows);
    this.unpierced.set(d, { rows: this.unfoldedRows(d), row: rows[rows.length - 1] as Row });
    return this.pierce(d, this.unfoldedRows(d) - 1, found.holes, live);
  }

  /** `n` rangs de plus, comme s'il n'y avait pas de boutonnieres dans le precedent. */
  private further(n: number): boolean {
    const d = this.current();
    const before = this.unpierced.get(d);
    if (before?.rows !== this.unfoldedRows(d) || this.repeating()) {
      const rows = this.straight(n);
      if (rows) this.add(rows);
      return rows !== undefined;
    }
    const rows = [before.row];
    for (let i = 0; i < n; i++) {
      const next = this.evenRow(rows);
      if (!next) return false;
      rows.push(next);
    }
    this.add(rows.slice(1));
    return true;
  }

  /** « …, mais à mi-hauteur, ouvrir 3 boutonnières de 2 m., la 1ère à… ». */
  private halfway(m: RegExpExecArray): boolean {
    const d = this.current();
    const start = this.unfoldedRows(d);
    this.sentence(`${m[1] as string}.`);
    const rows = this.unfoldedRows(d) - start;
    const live = this.live();
    if (this.current() !== d || rows < 3 || live === undefined) return false;
    const [many, n, first, gap] = m.slice(2).map(Number) as [number, number, number, number];
    const holes = Array.from({ length: many }, (_, i): Hole => ({ at: first + i * (n + gap), n }));
    const middle = start + Math.floor(rows / 2);
    if (!this.pierce(d, middle, holes, live)) return false;
    const last = holes[many - 1] as Hole;
    this.report('warning', 'placed', `${many} boutonnières de ${n} mailles : rabattues au rang ${middle + 1}, remontées au rang ${middle + 2} ; il reste ${
      live - last.at - n} mailles après la dernière`);
    return true;
  }

  /** Boutonnieres formees dans le tricot fini : une note sur leurs rangs. */
  private afterwards(m: RegExpExecArray): boolean {
    const [, name, inset, many, how] = m as unknown as [string, string, string, string, string];
    const x = this.halfFronts.find((f) => f.parent.piece.name.toLowerCase() === name.toLowerCase().replace(/\s+/g, ' '));
    const [bottom, top] = [T.fromBottom.exec(how), T.beforeNeck.exec(how)];
    const n = Number(many);
    if (!x || x.neck === undefined || !bottom || !top || n < 2) return false;
    const low = this.rowsFor(bottom[1] as string, (rows) => ({ rows, say: 'première boutonnière' }));
    const under = this.rowsFor(top[1] as string, (rows) => ({ rows, say: 'dernière boutonnière, avant l\'encolure' }));
    if (low === undefined || under === undefined) return false;
    const high = x.neck - under;
    if (high <= low) return false;
    const at = Array.from({ length: n }, (_, i) => Math.round(low + (i * (high - low)) / (n - 1)));
    const lower = this.unfoldedRows(x.parent);
    for (const d of [x.parent, x.upper]) {
      if (!d) continue;
      const rows = this.rowsIn(d);
      const from = d === x.parent ? 0 : lower;
      const mine = at.map((r) => r - 1 - from).filter((i) => i >= 0 && i < rows.length);
      if (mine.length > 0) this.replaceRows(d, new Map(mine.map((i) => [i, { ...rows[i] as Row, note: `boutonnière à former après coup, à ${inset} m. du bord du milieu` }])));
    }
    this.report('warning', 'placed', `${n} boutonnières à former après coup sur « ${x.parent.piece.name} », à ${inset} mailles du bord du milieu : rangs ${at.join(', ')}, la dernière sous l'encolure`);
    return true;
  }

  // ----- Bordures posees -----

  private targets(s: string): Target[] {
    const out: Target[] = [];
    if (/\bdevants\b/i.test(s)) out.push('fronts');
    else if (T.other.test(s)) out.push('other');
    else if (/\bdevant\s+gauche/i.test(s)) out.push('left');
    else if (/\bdevant\s+droit/i.test(s)) out.push('right');
    else if (T.one.test(s)) out.push('one');
    if (/\bencolure\s+(?:du\s+)?dos\b/i.test(s)) out.push('back neck');
    else if (/\bencolure\b/i.test(s)) out.push('neck');
    if (/\bouverture\b/i.test(s)) out.push('opening');
    if (/\bemmanchures?\b/i.test(s)) out.push('armholes');
    return out;
  }

  /** Bordure nommee, ou la seule dont le titre dit les memes bords. */
  private trim(name: string, where: readonly Target[]): Draft | undefined {
    const key = (x: string): string => x.toLowerCase().replace(/[’']\s*/g, '\'').replace(/\s+/g, ' ').trim();
    const list = this.drafts.filter((d) => d.piece.construction === 'flat' && T.trim.test(d.piece.name) && this.unfoldedRows(d) > 0 && (this.liveOf(d) ?? 0) > 0 && !this.posed.includes(d));
    const exact = list.find((d) => key(d.piece.name) === key(name));
    if (exact) return exact;
    const kind = key(name).split(' ')[0]?.replace(/s$/, '') ?? '';
    const near = list.filter((d) => key(d.piece.name).startsWith(kind) && (kind === 'col' || this.targets(d.piece.name).some((x) => where.includes(x))));
    return near.length === 1 ? near[0] : undefined;
  }

  /** Bords ou se pose une bordure, dans l'ordre ou l'on y releverait des mailles ; `round` : ils font tout le tour. */
  private path(where: readonly Target[], text: string): { edge: Segment[]; say: string; round?: true } | undefined {
    const { w } = this;
    const [back, front] = [this.topOf(w.back), this.topOf(w.front)];
    const around = (x: NonNullable<typeof back>, place: 'back' | 'front'): Segment[] => this.stretches(x, place, true).map(({ source, len }) => ({ len,
      take: (lo, hi) => ({ ...source, n: hi - lo, after: (source.after ?? 0) + lo }) }));
    const halves = (['left', 'right'] as const).map((side) => [...this.halfFronts].reverse().find((x) => x.side === side));
    const edge: Segment[] = [];
    const say: string[] = [];
    if (where.includes('armholes')) {
      const round = where.length === 1 ? this.armholeRound('left') : undefined;
      return round && { edge: round, round: true, say: 'l\'emmanchure gauche (l\'autre, identique, n\'est pas répétée)' };
    }
    if (where.includes('neck')) {
      if (where.length > 1 || !back || !front) return undefined;
      if (!('slit' in front)) return { edge: [...around(back, 'back'), ...around(front, 'front')], round: true, say: 'l\'encolure' };
      // d'un bord de l'ouverture a l'autre
      const [down, up] = around(front, 'front') as [Segment, Segment];
      return { edge: [up, ...around(back, 'back'), down], say: 'l\'encolure, d\'un bord de l\'ouverture à l\'autre' };
    }
    if (where.includes('opening')) {
      // la droite de qui le porte est a gauche de face
      const which = T.rightEdge.test(text) ? 'left' as const : T.leftEdge.test(text) ? 'right' as const : undefined;
      if (where.length > 1 || which === undefined || !front || !('slit' in front) || !front.slit) return undefined;
      const { piece } = front[which].draft;
      const take = which === 'left' ? 'right-edge' as const : 'left-edge' as const;
      const rows: [number, number] = [1, front.slit[which]];
      return { edge: [{ len: sideLoops(this.knit(front[which].draft), take, ...rows, 0, true).length, take: (lo, hi) => ({ take, of: piece.name, n: hi - lo, rows, after: lo, bindOffs: true }) }],
        say: `l'ouverture, bord ${which === 'left' ? 'droit' : 'gauche'} de qui le porte` };
    }
    // devant droit de qui le porte en montant, encolure du dos, devant gauche en descendant
    const [worn, other] = halves; // l'epaule du devant droit est a son bord gauche
    const wanted = { right: ['fronts', 'right', 'other'], left: ['fronts', 'left', 'one'] } as const;
    if (wanted.right.some((x) => where.includes(x))) {
      if (!worn) return undefined;
      edge.push(...this.centreEdge(worn));
      say.push(`« ${worn.parent.piece.name} »`);
    }
    if (where.includes('back neck')) {
      if (!back) return undefined;
      edge.push(...around(back, 'back'));
      say.push('l\'encolure du dos');
    }
    if (wanted.left.some((x) => where.includes(x))) {
      if (!other) return undefined;
      edge.push(...this.centreEdge(other));
      say.push(`« ${other.parent.piece.name} »`);
    }
    return edge.length > 0 ? { edge, say: say.join(', ') } : undefined;
  }

  /** « Poser… la bordure n° 1 le long d'un devant et la bordure n° 2… » ; rien si l'une n'est pas placee. */
  private pose(s: string): boolean {
    const whole = s.replace(T.pose, '').replace(T.grafted, ' ').replace(/\s*\([^)]*\)/g, '').trim();
    const closing = T.closing.exec(whole);
    const text = closing ? `${whole.slice(0, closing.index)}.` : whole;
    // « les bordures au bord de l'encolure, … et au bord des emmanchures » : une par bord
    const many = T.many.exec(text)?.[1]?.split(T.edge).map((x) => `les bordures ${x}`) ?? [];
    const found = (many.length > 1 ? many : text.split(T.next)).map((x) => {
      const m = T.placed.exec(x);
      const where = m ? this.targets(m[2] as string) : [];
      const d = m ? this.trim(m[1] as string, where) : undefined;
      const path = d && this.path(where, m?.[2] as string);
      const n = d && this.liveOf(d);
      const rate = path && n ? n / lengthOf(path.edge) : 0;
      return d && path && n && rate >= RATE[0] && rate <= RATE[1] ? { d, path, n } : undefined;
    });
    if (found.includes(undefined) || new Set(found.map((x) => x?.d)).size < found.length) return false;
    for (const { d, path, n } of found as { d: Draft; path: { edge: Segment[]; say: string; round?: true }; n: number }[]) {
      const own: Segment = { len: n, take: (lo, hi) => ({ take: 'needle', of: d.piece.name, n: hi - lo, ...(lo > 0 ? { after: lo } : {}) }) };
      // la bordure, retournee contre le vetement, le longe dans l'autre sens
      this.sew(`« ${d.piece.name} », ${n} mailles, le long de ${path.say}, ${lengthOf(path.edge)} rangs et mailles`, sewn([own], flip(path.edge)));
      this.posed.push(d);
      // Le patron ne le dit pas toujours : les petits cotes d'une bordure qui fait le tour se cousent l'un a l'autre
      if (path.round) this.seamRound(d);
    }
    const collar = closing && this.posed.find((d) => /^col(?!\p{L})/iu.test(d.piece.name));
    if (closing && !collar) return this.lost(s);
    if (collar) this.seamRound(collar);
    return true;
  }

  /** Coud l'un a l'autre les petits cotes d'un col ou d'une bordure, une seule fois. */
  private seamRound(d: Draft): void {
    if (this.ringed.has(d)) return;
    this.ringed.add(d);
    const { name } = d.piece;
    const n = this.unfoldedRows(d);
    this.sew(`« ${name} » fermé en rond`, sewn([rowsOf(name, 'right-edge', 0, n)], [rowsOf(name, 'left-edge', 0, n)]));
  }

  /** « Assembler les petits côtés des bordures » : la fin de la premiere contre le debut de la seconde. */
  private endsOf(): boolean {
    const [a, b, ...more] = this.posed.filter((d) => /^bordure/i.test(d.piece.name) && !this.targets(d.piece.name).includes('armholes'));
    if (!a || !b || more.length > 0) return false;
    this.sew(`petits côtés de « ${a.piece.name} » et de « ${b.piece.name} »`,
      sewn([rowsOf(a.piece.name, 'left-edge', 0, this.unfoldedRows(a))], [rowsOf(b.piece.name, 'right-edge', 0, this.unfoldedRows(b))]));
    return true;
  }

  // ----- Lecture -----

  protected override seam(s: string): boolean {
    if (!this.house) return super.seam(s);
    if (T.pose.test(s)) {
      this.settlePlan();
      return this.pose(s);
    }
    if (T.ends.test(s)) return this.endsOf();
    const m = T.afterwards.exec(s);
    if (m) {
      this.settlePlan();
      return this.afterwards(m);
    }
    const { w } = this;
    if ([w.shoulders, w.setIn, w.sides, w.collar].some((re) => re.test(s))) this.settlePlan(); // la derniere piece est finie
    return super.seam(s);
  }

  protected override along(s: string): boolean {
    if (this.house) {
      const text = s.replace(/\s+/g, ' ').trim();
      const row = this.buttonRow(text);
      if (row !== undefined) return row || this.lost(s);
      const middle = T.halfway.exec(text);
      if (middle) return this.halfway(middle) || this.lost(s);
      const more = T.more.exec(text);
      if (more) {
        this.settlePlan();
        return this.further(Number(more[1])) || this.lost(s);
      }
    }
    return super.along(s);
  }
}
