// Encolures et epaules a deux pelotes : le rang qui separe la piece, puis les rabats a chaque bord d'encolure et d'epaule,
// les deux cotes tricotes en meme temps. Chaque cote est une piece qui part des mailles ouvertes de la premiere.

import type { Item, Row, Side, SourceEdge } from '../model/pattern.ts';
import { readNumber } from './lexicon.ts';
import { Field, boundOff, halfRow, widthOf, withoutMarkers } from './halves.ts';
import type { Half, Short, Step } from './halves.ts';
import { advanced, layoutRow } from './panel.ts';
import { HALVES } from './prose_halves_lexicon.ts';
import { LENGTH } from './prose_lexicon.ts';
import { ProsePanel } from './prose_panel.ts';
import { SHAPE } from './prose_shape_lexicon.ts';
import type { Draft } from './read.ts';
import { foldRows, merged } from './row_tools.ts';

/** Lignes ou chercher les mailles du centre marquees avant le rang qui les rabat. */
const MARKED = 8;

/** Ce qui a ete fait aux bords, dans l'ordre ; `to` : tricoter jusqu'a ce rang depuis la separation. */
export type Op = { edge: Edge; step: Step } | { to: number } | 'settle' | 'off';

export interface Split {
  field: Field;
  /** Dans l'ordre du rang de separation. */
  sides: { half: Half; draft: Draft }[];
  /** Rangs tricotes depuis la separation. */
  rows: number;
  /** Cote dont le bord exterieur se presente le premier, pour « the next 3 shoulder edges ». */
  turn: number;
  /** Phrase dont les rabats attendent encore d'etre tricotes. */
  line: number;
  phrase: string | undefined;
  /** Cette phrase retire les dernieres mailles. */
  all: boolean;
  log: Op[];
}

/** Encolure d'une piece separee en deux : cotes droit et gauche vus de l'endroit. */
export interface Neckline {
  parent: Draft;
  /** Rang de separation, mailles du centre, en attente ou rabattues. */
  row: number;
  center: number;
  held: boolean;
  /** Mailles du centre, si elles ne sont pas dans ce rang (un cote tricote apres l'autre). */
  middle?: Omit<SourceEdge, 'n'>;
  /** Ouverture au-dessous de l'encolure : rangs de chaque cote avant elle, sans mailles au centre. */
  slit?: Record<'right' | 'left', number>;
  /** `edge` : mailles rabattues au debut du rang de separation. */
  right: { draft: Draft; half: Half; edge: number };
  left: { draft: Draft; half: Half; edge: number };
}

export type Edge = 'neck' | 'outer';

export abstract class ProseHalves extends ProsePanel {
  protected split: Split | undefined;
  protected readonly necklines: Neckline[] = [];
  /** Des rabats continuent pendant la suite : la phrase en cours ne les termine pas. */
  protected meanwhile = false;
  /** Rangs d'une piece avant sa separation. */
  protected readonly dividedAt = new Map<Draft, number>();

  /** Piece dont vient chaque cote : « comme pour le dos » designe le dos entier. */
  protected readonly wholeOf = new Map<Draft, Draft>();

  protected get two(): (typeof HALVES)['en'] | (typeof HALVES)['fr'] {
    return HALVES[this.lang];
  }

  protected override whole(d: Draft): number {
    return this.dividedAt.get(d) ?? super.whole(d);
  }

  protected override draftNamed(name: string): Draft | undefined {
    const d = super.draftNamed(name);
    return d && (this.wholeOf.get(d) ?? d);
  }

  // ----- Rang de separation -----

  /**
   * « BO 5 sts, work to center 20 sts…, join a second ball; BO center 20 sts, work to end » ; en francais, aussi
   * « rabattre les 23 m. centrales et continuer chaque cote separement ».
   */
  protected divide(whole: string, side?: Side): boolean {
    const h = this.two;
    const said = h.count.exec(whole);
    const [a, b] = [h.decStart.exec(whole), h.decEnd.exec(whole)];
    const inset = Number(a?.[1] ?? 0);
    const dec = a && b && inset > 0 && Number(b[2]) === inset && Number(b[1]) === inset + 2;
    const text = dec ? whole.replace(h.count, '').replace(h.decEnd, h.decRest).replace(h.decStart, '') : whole;
    const joined = h.join.test(text);
    if (!joined && !h.named.test(text)) return false;
    const tokens = text.replace(h.join, ', ').replace(/\s*\([^)]*\)/g, '').replace(/[.\s]+$/, '').split(h.split).map((x) => x.trim()).filter((x) => x !== '');
    let [edge, first, center, held]: (number | undefined)[] = [];
    let marked: number | undefined;
    let work = false;
    for (const x of tokens) {
      const c: RegExpExecArray | null = center === undefined && (work || h.named.test(x)) ? h.center.exec(x) : null;
      const e = h.edge.exec(x);
      const f = h.first.exec(x);
      if (c) [center, held] = [Number(c[1] ?? c[2]), c[2] === undefined ? 0 : 1];
      else if (e && !work && edge === undefined && center === undefined) edge = Number(e[1]);
      else if (f && !work && center === undefined) {
        work = true;
        const n = this.lang === 'fr' ? f[1] ?? f[2] : f[1];
        const m = this.lang === 'fr' ? f[3] : f[2];
        if (n !== undefined) first = Number(n);
        if (m !== undefined) marked = Number(m);
      } else if (center === undefined || !h.rest.test(x)) return joined && this.lost(text);
    }
    if (center === undefined) return joined && this.lost(text);
    const parent = this.current();
    const live = this.live();
    if (dec && said && live !== undefined && first === undefined) center = this.centerFor(live, center, Number(said[1]) + 1);
    if (live === undefined || parent.piece.construction !== 'flat' || parent.spans.length === 0) return this.lost(text);
    const left = first === undefined ? (live - center) / 2 : (edge ?? 0) + first;
    if (!Number.isInteger(left) || left <= (edge ?? 0) || live - center - left <= 0 || (marked !== undefined && marked !== center)) {
      this.report('error', 'halves', `${center} mailles au centre de ${live} : les deux côtés ne tombent pas juste`);
      return true;
    }
    if (dec && (edge !== undefined || this.nextSide() !== 'RS' || left < inset + 3)) return this.lost(whole);
    if (!this.divided(parent, live, { edge: edge ?? 0, left, center, held: held === 1, ...(dec ? { inset } : {}) }, side)) return false;
    const counts = this.split?.sides.map((x) => widthOf(x.half)) ?? [];
    if (dec && said && counts.some((n) => n !== Number(said[1]))) this.report('error', 'count-check', `le patron annonce ${said[1] as string} mailles de chaque côté, la lecture en donne ${counts.join(' et ')}`);
    return true;
  }

  /**
   * Mailles a rabattre au centre de `live` pour en avoir `side` de chaque cote avant la diminution : celles de la phrase,
   * ou celles que le patron vient de marquer si elles seules donnent ce compte.
   */
  private centerFor(live: number, center: number, side: number): number {
    if (live - center === 2 * side) return center;
    const near = this.lines.slice(Math.max(0, this.line - 1 - MARKED), this.line - 1).reverse();
    const m = near.map((x) => this.two.markedBefore.exec(this.plain(this.quietly(x)))).find((x) => x !== null);
    const marked = Number(m?.[1] ?? m?.[2]);
    if (live - marked !== 2 * side) return center;
    this.report('warning', 'center', `le patron rabat ${center} mailles au centre, ce qui en laisse ${(live - center) / 2 - 1} de chaque côté au lieu des ${side - 1} annoncées : ${marked} rabattues, celles qu'il a marquées`);
    return marked;
  }

  /** Texte d'une autre ligne dans la taille retenue, sans message. */
  protected quietly(raw: string): string {
    const { resolved } = this;
    const at = this.diagnostics.length;
    this.resolved = false;
    const text = this.resolve(raw);
    this.resolved = resolved;
    this.diagnostics.length = at;
    return text;
  }

  /** Rangs entiers a partir du rang de separation ; un nouvel appel de la fonction rendue les reprend au debut. */
  protected fields(live: number, side: Side): () => Field {
    const parent = this.current();
    const rows = this.rowsIn(parent);
    let layout = this.layoutNow();
    const known = rows.slice(-2);
    const cycle = layout ? undefined : this.cycle();
    const made: (Item[] | undefined)[] = [];
    const make = (s: Side): Item[] | undefined => {
      if (layout) {
        const items = layoutRow(layout, s);
        layout = advanced(layout);
        return items;
      }
      if (cycle) return cycle(made.length).row;
      const next = this.evenRow(rows.slice(-4).map((r) => ({ ...r, row: withoutMarkers(r.row) })));
      if (next) rows.push(next);
      return next?.row;
    };
    return () => {
      let at = 0;
      const field = new Field(live, side, (s) => {
        if (at === made.length) made.push(make(s));
        return made[at++];
      });
      known.forEach((r, i) => field.see(r.row, (known.length - i) % 2 === (side === 'RS' ? 1 : 0) ? 'WS' : 'RS'));
      return field;
    };
  }

  /** `at.inset` : une diminution a chaque bout, a autant de mailles du bord ; `at.short` : mailles laissees a chaque bout ; `on` : rangs entiers deja commences, et leur colonne ou la piece commence. */
  protected divided(parent: Draft, live: number, at: { edge: number; left: number; center: number; held: boolean; inset?: number; short?: Short }, said?: Side, on?: { field: Field; from: number }): boolean {
    const side = this.nextSide();
    const before = this.rowsIn(parent).length;
    const field = on?.field ?? this.fields(live, side)();
    const origin = on?.from ?? 0;
    if (!field.advance()) return this.lost(this.original ?? '');
    const right = side === 'RS';
    // colonnes dans l'ordre de l'endroit
    const zone = (a: number, b: number): [number, number] => (right ? [origin + a, origin + b] : [origin + live - b, origin + live - a]);
    const [one, two] = [zone(at.edge, at.left), zone(at.left + at.center, live)];
    const { inset } = at;
    const { skip, stop } = at.short ?? { skip: 0, stop: 0 };
    if (skip >= at.left || stop >= live - at.left - at.center) return this.lost(this.original ?? '');
    const head = skip > 0 ? [{ st: 'sl' }, ...field.part(...zone(skip + 1, at.left))] : field.part(...one);
    const tail = field.part(...zone(at.left + at.center, live - stop));
    if (inset !== undefined) {
      head.splice(0, head.length, ...field.part(one[0], one[0] + inset), { st: 'ssk' }, ...field.part(one[0] + inset + 2, one[1]));
      tail.splice(0, tail.length, ...field.part(two[0], two[1] - inset - 2), { st: 'k2tog' }, ...field.part(two[1] - inset, two[1]));
      one[0]++;
      two[1]--;
    }
    const row: Item[] = merged([...(at.edge > 0 ? [{ st: 'bo', n: at.edge }] : []), ...head,
      { st: at.held ? 'hold' : 'bo', n: at.center }, ...tail]);
    this.dividedAt.set(parent, before);
    this.addRows('row', undefined, [], 1, said, undefined, { items: row, turn: stop > 0 });
    const done = this.done();
    if (parent.piece.name === '') parent.piece.name = this.lang === 'fr' ? 'Début' : 'Start';
    const { name } = parent.piece;
    const sides = [one, two].map(([from, to], k) => {
      const n = to - from;
      const other = k === 0 ? two : one;
      const after = from > other[0] ? other[1] - other[0] : 0;
      const draft = this.from([{ take: 'needle', of: parent.piece.name, n, ...(after > 0 ? { after } : {}) }], false, done);
      draft.piece.name = this.two.name(parent.piece.name, k + 1);
      this.wholeOf.set(draft, parent);
      if (right) draft.piece.firstSide = 'WS';
      const half: Half = { from, to, neckLast: (k === 0) === right, neck: [], outer: [], last: { neck: -99, outer: inset !== undefined || (at.edge > 0 && k === 0) ? 0 : -99 }, off: { neck: 0, outer: 0 } };
      return { half, draft };
    });
    this.heading = undefined;
    const [first, second] = sides.map((x, k) => ({ ...x, edge: k === 0 ? at.edge : 0 })) as [Neckline['right'], Neckline['left']];
    this.necklines.push({ parent, row: this.rowsIn(parent).length, center: at.center, held: at.held, right: right ? first : second, left: right ? second : first });
    this.missedHoles(field);
    this.split = { field, sides, rows: 0, turn: 1, line: this.line, phrase: undefined, all: false, log: [] };
    this.report('warning', 'halves', `« ${name} » séparé en deux côtés de ${sides.map((x) => widthOf(x.half)).join(' et ')} mailles, dans l'ordre de ce rang ; un croisement coupé par un bord est tricoté sans croiser`);
    return true;
  }

  // ----- Rangs des deux cotes -----

  /** Tricote `n` rangs, ou jusqu'a la fin des rabats en attente. */
  protected knitBoth(x: Split, n?: number): boolean {
    const out: Row[][] = x.sides.map(() => []);
    const waiting = (): boolean => x.sides.some(({ half }) => half.neck.length + half.outer.length > 0);
    let good = true;
    for (let i = 0; good && (n === undefined ? waiting() : i < n) && i < 2000; i++) {
      x.rows++;
      good = x.field.advance();
      x.sides.forEach(({ half }, k) => {
        if (!good) return;
        if (widthOf(half) === 0) {
          good = half.neck.length + half.outer.length === 0; // des rabats restent, sans mailles
          return;
        }
        const items = halfRow(x.field, half, x.rows);
        if (items) (out[k] as Row[]).push({ row: items });
        else good = false;
      });
    }
    x.sides.forEach(({ draft }, k) => {
      const rows = out[k] as Row[];
      draft.spans.push(...foldRows(rows).map((block) => ({ block })));
      draft.next += rows.length;
    });
    x.log.push(n === undefined ? 'settle' : { to: x.rows });
    this.missedHoles(x.field);
    return good;
  }

  /** Trous du motif que les bords de l'encolure ne permettent pas : signales, une fois par phrase. */
  private missedHoles(field: Field): void {
    if (field.missed === 0) return;
    this.report('warning', 'halves', `${field.missed} trou${field.missed > 1 ? 's' : ''} du motif au rang de séparation, ou trop près d'un bord : mailles tricotées sans rabattre`);
    field.missed = 0;
  }

  /** Tricote les rabats en attente ; une erreur a la ligne de leur phrase s'il manque ou reste des mailles. */
  protected settle(): void {
    const x = this.split;
    if (!x || x.phrase === undefined) return;
    const { line, original } = this;
    [this.line, this.original] = [x.line, x.phrase];
    x.phrase = undefined;
    const good = this.knitBoth(x);
    const left = x.sides.map(({ half }) => widthOf(half));
    if (!good) this.report('error', 'halves', `rabats impossibles : il reste ${left.join(' et ')} mailles de chaque côté`);
    else if (x.all && left.some((n) => n > 0)) this.report('error', 'halves', `après le dernier rabat, il reste ${left.join(' et ')} mailles`);
    if (!good || left.every((n) => n === 0)) {
      this.split = undefined;
      this.closed = true;
    }
    [this.line, this.original] = [line, original];
  }

  override begin(): Draft {
    this.settle();
    this.split = undefined;
    return super.begin();
  }

  override finish(): void {
    this.settle();
    super.finish();
  }

  // ----- Phrases -----

  /** Rabats d'un membre de phrase, ajoutes aux bords ; `was` : bord et maniere du membre precedent. */
  private clause(x: Split, s: string, was: { edge?: Edge; way?: Step['way']; any?: boolean }): boolean {
    const h = this.two;
    const [neck, outer] = [h.neck.test(s), h.outer.test(s)];
    if (neck && outer) return false;
    const beg = h.beg.exec(s);
    const edge = neck ? 'neck' as const : outer ? 'outer' as const : beg ? this.edgeAhead(x) : was.edge;
    const way = h.dec.test(s) ? 'dec' as const : h.bo.test(s) ? 'bo' as const : was.way;
    if (!edge || !way) return false;
    const on = beg ? null : h.on.exec(s);
    const any = h.everyRow.test(s) || (on !== null && on[2] === undefined);
    if (any && way === 'bo') return false;
    const every = h.every.exec(s);
    const gap = any ? 1 : Number(every?.[1] ?? 2);
    const said = beg?.[1] ?? on?.[1];
    const rows = said === undefined ? undefined : Number(said);
    const edges = h.edges.exec(s);
    const found = [...s.matchAll(h.list)].map((m) => {
      const [n, times] = this.lang === 'en' ? [m[1], m[2]] : m[2] !== undefined ? [m[2], m[1]] : [m[3], m[4]];
      const word = times?.toLowerCase().replace(/\s+times?$/, '');
      return { n: Number(n), times: word === undefined ? undefined : readNumber(word) ?? Number(word) };
    });
    // Tous les nombres de la phrase doivent avoir servi
    const used = found.reduce((t, f) => t + 1 + (f.times === undefined ? 0 : 1), 0) + (every?.[1] === undefined ? 0 : 1) + (edges?.[1] === undefined ? 0 : 1) + (rows === undefined ? 0 : 1);
    const numbers = (s.replace(/\bonce\b|\btwice\b/gi, ' 1 ').match(/\d+/g) ?? []).length + (s.match(/\b(?:two|three|four|five|six|deux|trois|quatre|cinq)\s+(?:times|fois)\b/gi) ?? []).length;
    if (found.length === 0 || used !== numbers || (!any && (gap < 2 || gap % 2 !== 0)) || found.some((f) => !(f.n > 0) || (f.times !== undefined && !(f.times > 0)))) return false;
    if (way === 'dec' && found.some((f) => f.n !== 1)) return false;
    if (rows !== undefined && (found.length !== 1 || found[0]?.times !== undefined)) return false;
    // « à chaque rang 5 fois, puis tous les 2 rangs » : comptes depuis le dernier rang diminue, meme sur l'envers
    const free = any || (was.any === true && was.edge === edge && way === 'dec' && every !== null && !h.onRight.test(s));
    Object.assign(was, { edge, way, any: free });
    if (edges) {
      if (edge !== 'outer' || found.length !== 1) return false;
      for (let k = 0; k < Number(edges[1] ?? 1); k++) {
        (x.sides[x.turn] as Split['sides'][number]).half.outer.push({ way, n: (found[0] as { n: number }).n, gap });
        x.turn = (x.turn + 1) % x.sides.length;
      }
    } else {
      for (const f of found) {
        for (let k = 0; k < (f.times ?? rows ?? 1); k++) {
          const step: Step = { way, n: f.n, gap, ...(free ? { any: true } : {}) };
          for (const { half } of x.sides) half[edge].push(step);
          x.log.push({ edge, step });
        }
      }
    }
    if (edge === 'outer' && way === 'bo' && h.rest1.test(s)) x.all = true;
    return true;
  }

  /** Bord ou commence le prochain rang du cote en cours : « at beg of next row ». */
  private edgeAhead(x: Split): Edge {
    const { half } = x.sides[x.sides.length - 1] as Split['sides'][number];
    return (x.field.side === 'WS') !== half.neckLast ? 'neck' : 'outer';
  }

  /** « Working both sides at same time, BO 4 sts at each neck edge twice; then … », « work even until Front measures 25” ». */
  private bothSides(s: string): boolean {
    const x = this.split;
    const h = this.two;
    if (!x) return false;
    const opening = h.both.exec(s);
    let rest = s.slice(opening?.[0].length ?? 0).trim();
    if (opening && rest === '') return true;
    const said = h.count.exec(rest) ?? h.left.exec(rest);
    if (said) rest = rest.slice(0, said.index) + rest.slice(said.index + said[0].length);
    rest = rest.replace(/[.\s]+$/, '');
    if (SHAPE[this.lang].even.test(rest) || (opening && SHAPE[this.lang].even.test(s))) {
      this.settle();
      return this.evenBoth(x, rest) || this.lost(s);
    }
    if (this.p.bindOff.test(rest) && !h.neck.test(rest) && !h.outer.test(rest) && !h.beg.test(rest)) {
      this.settle();
      if (this.split) this.offBoth(x);
      return true;
    }
    if (!opening && !h.neck.test(rest) && !h.outer.test(rest) && !h.beg.test(rest)) return false;
    if (!h.bo.test(rest) && !h.dec.test(rest)) return opening ? this.lost(s) : false;
    // morceaux et ce qui les separe
    const parts: { text: string; together: boolean }[] = [];
    let together = false;
    for (let left = rest; left !== '';) {
      const m = h.then.exec(left);
      const text = (m ? left.slice(0, m.index) : left).trim();
      if (text !== '') parts.push({ text, together });
      if (text !== '' || m?.[1] !== undefined) together = m?.[1] !== undefined;
      left = m ? left.slice(m.index + m[0].length) : '';
    }
    if (!parts[0]?.together) this.settle();
    if (!this.split) return this.lost(s);
    const before = x.sides.map(({ half }) => ({ neck: [...half.neck], outer: [...half.outer] }));
    const logged = x.log.length;
    const was: Parameters<ProseHalves['clause']>[2] = {};
    for (const [i, p] of parts.entries()) {
      const edge = h.neck.test(p.text) ? 'neck' : h.outer.test(p.text) ? 'outer' : was.edge;
      if (i > 0 && !p.together && was.edge !== undefined && edge !== was.edge) this.settle();
      if (!this.split || !this.clause(x, p.text, was)) {
        x.sides.forEach(({ half }, k) => Object.assign(half, before[k]));
        x.log.length = logged;
        return this.lost(s);
      }
      [x.line, x.phrase] = [this.line, this.original ?? s];
    }
    if (this.meanwhile) return true;
    if (said || x.all) this.settle();
    if (said) {
      const counts = x.sides.map(({ half }) => widthOf(half));
      if (counts.some((n) => n !== Number(said[1]))) this.report('error', 'count-check', `le patron annonce ${said[1] as string} mailles de chaque côté, la lecture en donne ${counts.join(' et ')}`);
    }
    return true;
  }

  /** « BO all sts » : les deux cotes. */
  protected offBoth(x: Split): void {
    x.log.push('off');
    for (const { half, draft } of x.sides) {
      if (widthOf(half) > 0) draft.spans.push({ block: { row: [{ st: 'bo', until: 0 }] } });
      if (widthOf(half) > 0) boundOff(half, 'outer', widthOf(half), x.rows + 1);
      half.to = half.from;
    }
    this.split = undefined;
    this.closed = true;
  }

  protected evenBoth(x: Split, s: string): boolean {
    const g = SHAPE[this.lang];
    if (g.from.test(s) || g.andAgain.test(s)) return false;
    const { draft } = x.sides[0] as Split['sides'][number];
    const done = this.doneOf(draft) - this.heightFrom(draft, s);
    const count = g.rowCount.exec(s);
    let n = count ? Number(count[1]) : LENGTH.test(s) ? this.rowsFor(s, (total) => {
      const more = Math.max(0, g.more.test(s) ? total : total - done);
      return { rows: more, say: g.more.test(s) ? `${more} rangs de plus` : `${done} déjà tricotés, ${more} de plus` };
    }) : undefined;
    if (n === undefined) return false;
    const side = g.endSide.exec(s)?.[1];
    if (side !== undefined && (n % 2 === 0 ? x.field.side : x.field.side === 'RS' ? 'WS' : 'RS') !== this.sideOf(side)) n++;
    return this.knitBoth(x, n);
  }

  protected override shapeStep(s: string): boolean {
    return this.bothSides(s) || (this.two.named.test(s) && this.divide(s)) || super.shapeStep(s);
  }

  /** Rang de separation, annonce par « Next row (RS): » ou son numero. */
  protected divideRow(raw: string): boolean {
    const colon = raw.indexOf(':');
    if (colon < 0) return false;
    return this.divide(raw.slice(colon + 1).trim(), this.sideOf(/\((rs|ws|end|env)\b/i.exec(raw.slice(0, colon))?.[1]));
  }
}
