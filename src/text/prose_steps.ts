// Patrons des marques francaises : bords rabattus ou diminues a une hauteur donnee, « A 20 cm (60 rgs)…,
// rabattre de chaque côté… : 1 fs 3 m., 2 fs 1 m. ». Plusieurs phrases, dans le desordre (« Entre-temps, à… »),
// faconnent les memes rangs : elles sont d'abord notees (`Plan`), et la piece est tricotee quand toutes sont lues.

import type { Item, Source } from '../model/pattern.ts';
import { flat, halfRow, spreadInto, widthOf, withoutMarkers } from './halves.ts';
import type { Half, Step } from './halves.ts';
import { fit } from './panel.ts';
import { ProseBands } from './prose_bands.ts';
import type { Split } from './prose_halves.ts';
import { STEPWISE as W } from './prose_steps_lexicon.ts';
import type { Draft } from './read.ts';
import { foldRows, merged } from './row_tools.ts';

export type Side = 'right' | 'left';
export type Kind = 'armhole' | 'neck' | 'shoulder';

/** Mailles retirees a un bord a partir d'une hauteur. */
export interface Edge {
  kind: Kind | undefined;
  side: Side | 'neck';
  /** Encolure d'un seul des deux cotes ; sinon la meme des deux. */
  of?: Side;
  /** Rangs de la piece avant le premier. */
  from: number;
  steps: Step[];
}

/** Ce que les phrases demandent a une piece, avant qu'elle soit tricotee. */
export interface Plan {
  draft: Draft;
  /** Rangs et mailles au moment de la premiere phrase. */
  base: number;
  live: number;
  edges: Edge[];
  /** Mailles rabattues au milieu : les deux cotes continuent chacun de leur cote. */
  center?: { from: number; n: number };
  /** Ouverture sans mailles rabattues : mailles de chaque cote, vues de l'endroit. */
  slit?: { from: number } & Record<Side, number>;
  pocket?: { from: number; after: number; n: number; of: Draft };
  /** Dernier rang : mailles en attente de chaque cote, rabattues au centre. */
  across?: { from: number; edge: number; center: number };
  /** Rabattage des dernieres mailles. */
  rest?: number;
  /** Mailles laissees sur l'aiguille a cette hauteur. */
  until?: number;
  /** Point des diminutions de chaque bord. */
  how: Partial<Record<Side, string>>;
  line: number;
  phrase: string | undefined;
}

const opposite = (s: Edge['side']): Edge['side'] => (s === 'neck' ? s : s === 'right' ? 'left' : 'right');
export const lost = (steps: readonly Step[]): number => steps.reduce((t, s) => t + s.n, 0);
export const newHalf = (live: number): Half => ({ from: 0, to: live, neckLast: true, neck: [], outer: [], last: { neck: -99, outer: -99 }, off: { neck: 0, outer: 0 } });

/** « 1 fs 3 m., * 1 fs 1 m. tous les 4 rgs, 1 fs 1 m. *, diminuer 3 fois de * à * » : chaque fois, l'une apres l'autre. */
export function stepsOf(text: string, way: Step['way'], every: number, inset?: number): Step[] {
  const open = text.replace(W.group, (_, inner: string, times: string) => Array.from({ length: Number(times) }, () => inner).join(', '));
  return [...open.matchAll(W.item)].flatMap((m) => Array.from({ length: Number(m[1]) }, (): Step => ({
    way, n: Number(m[2]), gap: Number(m[3] ?? every), ...(inset === undefined ? {} : { inset }) })));
}

/** Rang ou les mailles `after` a `after + n` sont rabattues, sans toucher aux autres points. */
function boundInside(items: readonly Item[], width: number, after: number, n: number): Item[] | undefined {
  const whole = fit(withoutMarkers(items), width);
  if (!whole) return undefined;
  const list = flat(whole).map((i) => (i as { st: string }).st);
  const off = Math.max(0, list.findIndex((st) => st !== 'bo')); // rabattues au bord dans le meme rang
  after += off;
  if (list.slice(off, after + n).some((st) => st !== 'k' && st !== 'p')) return undefined;
  return merged([...list.slice(0, after).map((st) => ({ st })), { st: 'bo', n }, ...list.slice(after + n).map((st) => ({ st }))]);
}

/** Mailles retirees a un bord, dans l'ordre : celles de `from` a `to` rangs, comptes depuis `from`. */
export function stepsAt(p: Plan, side: Edge['side'], of?: Side, from = 0, to = Infinity): Step[] {
  const st = side === 'neck' ? undefined : p.how[side];
  return p.edges.filter((e) => e.side === side && (e.of === undefined || e.of === of) && e.from >= from && e.from < to).sort((a, b) => a.from - b.from)
    .flatMap((e) => e.steps.map((s, i): Step => ({ ...s, ...(i === 0 ? { at: e.from - from + 1 } : {}), ...(s.way === 'dec' && st !== undefined ? { st } : {}) })));
}

export abstract class ProseSteps extends ProseBands {
  /** Vrai pour un patron mis en forme par `house.ts`. */
  protected house = false;
  protected plan: Plan | undefined;
  private readonly plans = new Map<Draft, Plan>();

  // ----- Phrases -----

  /** Une phrase d'un patron de marque ; faux si elle n'est pas de celles-la. */
  private houseStep(s: string): boolean {
    const text = s.replace(/\s+/g, ' ').trim();
    const start = W.begin.exec(text);
    if (start) return this.like(start[1] as string, false, false) || this.lost(s);
    const mirror = W.mirror.exec(text);
    if (mirror) return this.like(undefined, true, mirror[1] === undefined) || this.lost(s);
    const d = this.current();
    if (!d.castOn || d.piece.construction !== 'flat') return false;
    const how = W.how.exec(text);
    if (how) {
      const st = W.ssk.test(how[3] as string) ? 'ssk' : W.k2tog.test(how[3] as string) ? 'k2tog' : undefined;
      if (this.plan && st) this.plan.how[/^d/i.test(how[1] as string) ? 'right' : 'left'] = st;
      this.skip(s);
      return true;
    }
    const count = W.count.exec(text);
    if (count) return this.agrees(Number(count[1]));
    if (this.high(text) || this.sameHeights(text, s)) return true;
    if (this.isBands(text)) {
      this.settlePlan();
      return this.bandsIn(text) || this.lost(s);
    }
    const early = W.early.exec(text);
    if (early) return this.widened('inc', stepsOf(early[4] as string, 'dec', Number(early[3] ?? 2)), Number(early[2] ?? 1), Number(early[1])) || this.lost(s);
    const along = W.along.exec(text);
    if (along) return this.widening(along) || this.lost(s);
    const spread = W.spread.exec(text);
    if (spread) return this.spreadRow(spread) || this.lost(s);
    const worked = W.worked.exec(text);
    if (worked) {
      this.sentence(`${worked[1] as string} ${worked[2] as string} rgs ${worked[3] as string}.`);
      return true;
    }
    if (this.isShifted(text)) {
      this.settlePlan();
      return this.shiftedIn(text) || this.lost(s);
    }
    const counted = W.counted.exec(text) ?? W.over.exec(text);
    if (counted) {
      this.sentence(`${counted[1] as string}.`);
      return this.agrees(Number(counted[2])) || this.lost(s);
    }
    const left = W.left.exec(text);
    if (left && !W.hold.test(text) && left[1] !== '') {
      this.sentence(`${left[1] as string}.`);
      return true;
    }
    return false;
  }

  /** Mailles annoncees apres ce qui est deja note. */
  protected agrees(n: number): boolean {
    const p = this.plan;
    const now = p ? this.widthNow(p) : this.live();
    if (now !== undefined && now !== n) this.report('error', 'count-check', `le patron annonce ${n} mailles, la lecture en donne ${now}`);
    return now !== undefined;
  }

  protected widthNow(p: Plan): number {
    return p.live - p.edges.reduce((t, e) => t + lost(e.steps) * (e.side === 'neck' && e.of === undefined ? 2 : 1), 0) - (p.center?.n ?? 0) - (p.rest ?? 0);
  }

  private open(): Plan | undefined {
    if (this.plan) return this.plan;
    const live = this.live();
    if (live === undefined || this.split) return undefined;
    this.followStitch();
    const draft = this.current();
    const plan: Plan = { draft, base: this.unfoldedRows(draft), live, edges: [], how: {}, line: this.line, phrase: this.original };
    this.plans.set(draft, plan);
    this.plan = plan;
    return plan;
  }

  protected kindOf(s: string): Kind | undefined {
    return W.shoulder.test(s) ? 'shoulder' : W.armhole.test(s) ? 'armhole' : W.neck.test(s) ? 'neck' : undefined;
  }

  /** Face du rang `row` d'une piece pas encore tricotee. */
  protected faceOf(p: Plan, row: number): 'RS' | 'WS' {
    const next = this.nextSide();
    return (row - p.base) % 2 !== 0 ? next : next === 'RS' ? 'WS' : 'RS';
  }

  /** Un rang decrit maille par maille, `from` rangs apres le montage (`prose_walk.ts`) ; faux si ce n'en est pas un. */
  protected abstract byRow(p: Plan, s: string, from: number): boolean;

  /** Tricote les deux cotes d'une ouverture ; rend ce qui l'empeche. */
  protected abstract slitSides(p: Plan, slit: NonNullable<Plan['slit']>, x: Split): string | undefined;

  /** « A 25 cm (78 rgs) de hauteur totale, … » ; « En même temps que la 1ère diminution d'épaule, … ». */
  private high(text: string): boolean {
    const m = W.height.exec(text);
    const together = W.together.exec(text);
    if (!m && together?.index !== 0) return false;
    const parts = (m ? m[3] as string : text).split(W.together);
    const known = this.plan;
    const before = known && { ...known, edges: [...known.edges], how: { ...known.how } };
    const first = (parts[0] as string).trim();
    if (m && !known && this.isBands(first)) return this.upTo(m, first);
    const p = this.open();
    const said = m && W.rows.exec(m[2] as string)?.[1];
    const back = (): false => {
      this.plan = before;
      if (before) this.plans.set(before.draft, before);
      return false;
    };
    if (!p) return false;
    let from = said ? Number(said) : undefined;
    if (m && from === undefined) {
      const start = W.fromArmhole.test(m[2] as string) ? p.edges.find((e) => e.kind === 'armhole')?.from ?? 0 : 0;
      from = this.rowsFor(m[1] as string, (n) => ({ rows: start + n, say: start > 0 ? `${start + n} depuis le montage` : 'depuis le montage' }));
    }
    const face = W.face.exec(m?.[2] ?? '')?.[1];
    if (face !== undefined && from !== undefined && (this.faceOf(p, from + 1) === 'RS') !== /endroit/i.test(face)) {
      this.report('error', 'count-check', `le patron annonce le rang ${from + 1} sur l'${face}, la lecture le trouve de l'autre côté`);
    }
    // morceaux, separes par le nom du bord qui commence en meme temps
    for (let k = 0; k < parts.length; k++) {
      if (k % 2 === 1) {
        const kind = this.kindOf(parts[k] as string);
        from = p.edges.filter((e) => e.kind === kind).pop()?.from;
        continue;
      }
      const s = (parts[k] as string).trim();
      if (s === '') continue;
      if (from === undefined || from < p.base || !this.act(p, s, from)) return back();
    }
    return true;
  }

  /** « A 6 cm (10 rgs) de haut, continuer en tricotant 6 m. point mousse… » : tout de suite. */
  private upTo(m: RegExpExecArray, then: string): boolean {
    const said = W.rows.exec(m[2] as string)?.[1];
    this.followStitch();
    const rows = said === undefined ? undefined : this.straight(Math.max(0, Number(said) - this.done()));
    if (!rows) return false;
    this.add(rows);
    return this.bandsIn(then);
  }

  /** Ce qui se fait a partir de `from` rangs. */
  private act(p: Plan, s: string, from: number): boolean {
    const e = W.edge.exec(s);
    if (e) {
      const way = /^d/i.test(e[1] as string) ? 'dec' as const : 'bo' as const;
      const steps = stepsOf(e[5] as string, way, Number(e[4] ?? 2), e[3] === undefined || way === 'bo' ? undefined : Number(e[3]));
      if (steps.some((x) => x.gap % 2 !== 0 || (way === 'dec' && x.n !== 1))) return false;
      const sides = /gauche/i.test(e[2] as string) ? ['left' as const] : /droite/i.test(e[2] as string) ? ['right' as const] : ['right' as const, 'left' as const];
      const kind = this.kindOf(this.section ?? '');
      for (const side of sides) p.edges.push({ kind, side, from, steps });
      const rest = W.rest.exec(e[5] as string);
      if (rest) {
        const now = this.widthNow(p);
        if (now !== Number(rest[1])) this.report('error', 'count-check', `le patron annonce ${rest[1] as string} mailles restantes, la lecture en donne ${now}`);
        p.rest = now;
      }
      return true;
    }
    const c = W.center.exec(s);
    if (c) {
      if (p.center) return false;
      p.center = { from, n: Number(c[1]) };
      if (c[3] !== undefined) p.edges.push({ kind: 'neck', side: 'neck', from, steps: stepsOf(c[3], 'bo', Number(c[2] ?? 2)) });
      return true;
    }
    const pocket = W.pocket.exec(s);
    if (pocket) {
      const of = this.draftNamed(pocket[3] as string);
      const n = Number(pocket[2]);
      if (!of || of === p.draft || p.pocket || this.liveOf(of) !== n) return false;
      p.pocket = { from, after: Number(pocket[1]), n, of };
      return true;
    }
    const same = W.same.exec(s);
    if (same && same[3] === undefined) return this.edgesOf(p, same, from);
    const hold = W.hold.exec(s);
    if (!hold) return this.byRow(p, s, from);
    p.until = from;
    const now = p.center ? this.widthNow(p) / 2 : this.widthNow(p); // de chaque cote
    if (now !== Number(hold[1])) this.report('error', 'count-check', `le patron annonce ${hold[1] as string} mailles en attente, la lecture en donne ${now}`);
    return true;
  }

  /** « Rabattre à droite… comme au dos, puis continuer sur les 20 m. restantes. » */
  private sameHeights(text: string, s: string): boolean {
    const m = W.same.exec(text);
    if (!m) return false;
    const from = this.draftNamed(m[2] as string);
    const p = from && this.plans.has(from) && from !== this.current() ? this.open() : undefined;
    if (!p || !this.edgesOf(p, m)) return this.lost(s);
    const then = m[3];
    if (then !== undefined && then !== '') this.sentence(`${then.charAt(0).toUpperCase()}${then.slice(1)}.`);
    return true;
  }

  /** Bords d'une autre piece, a leur hauteur ou a partir de `from` rangs. */
  private edgesOf(p: Plan, m: RegExpExecArray, from?: number): boolean {
    const of = this.draftNamed(m[2] as string);
    const kind = this.kindOf(this.section ?? '');
    const model = (of === p.draft ? undefined : of && this.plans.get(of))?.edges.filter((e) => e.side !== 'neck' && e.kind === kind);
    if (!model || model.length === 0) return false;
    const shift = from === undefined ? 0 : from - Math.min(...model.map((e) => e.from));
    const sides = m[1] === undefined || /chaque/i.test(m[1]) ? ['right', 'left'] as const : /droite/i.test(m[1]) ? ['right'] as const : ['left'] as const;
    for (const side of sides) {
      for (const e of model.filter((x) => x.side === (model.some((y) => y.side === side) ? side : opposite(side)))) p.edges.push({ ...e, side, from: e.from + shift });
    }
    return true;
  }

  /** Piece commencee comme une autre, ou refaite en sens inverse. */
  private like(name: string | undefined, mirror: boolean, pocket: boolean): boolean {
    this.settlePlan();
    const last = this.current();
    const from = name === undefined ? this.wholeOf.get(last) ?? last : this.draftNamed(name);
    const model = from && this.plans.get(from);
    if (!from || !model || !from.piece.castOn || this.section === undefined || (mirror && model.slit)) return false;
    const d = this.draft(this.section);
    this.heading = undefined;
    d.castOn = true;
    d.piece = { ...structuredClone(from.piece), name: d.piece.name };
    const rows = foldRows(structuredClone(this.rowsIn(from).slice(0, model.base)));
    d.spans = rows.map((block) => ({ block }));
    d.next = model.base + 1;
    this.closed = false;
    this.sameYarns(from, d);
    this.report('warning', 'copied', `« ${d.piece.name} » : ${mirror ? '' : 'début, '}copie de « ${from.piece.name} »${mirror ? ', en sens inverse' : `, ${model.base} rangs`}`);
    if (!mirror) return true;
    const { pocket: slit, ...same } = model;
    const plan: Plan = { ...same, draft: d, edges: model.edges.map((e) => ({ ...e, side: opposite(e.side), ...(e.of === undefined ? {} : { of: opposite(e.of) as Side }) })), line: this.line, phrase: this.original,
      how: { ...(model.how.left === undefined ? {} : { right: flipped(model.how.left) }), ...(model.how.right === undefined ? {} : { left: flipped(model.how.right) }) } };
    if (slit && pocket) plan.pocket = { ...slit, after: model.live - slit.after - slit.n };
    this.plan = plan;
    this.plans.set(d, plan);
    return true;
  }

  // ----- Rangs elargis -----

  /** « Continuer jersey endroit en augmentant de chaque côté à 2 m. du bord : 3 fs 1 m. tous les 10 rgs… ». */
  private widening(m: RegExpExecArray): boolean {
    const way = /^a/i.test(m[2] as string) ? 'inc' as const : 'dec' as const;
    if (m[1] !== '') this.sentence(`${m[1] as string}.`);
    return this.widened(way, stepsOf(m[5] as string, 'dec', Number(m[4] ?? 2)), Number(m[3] ?? 1));
  }

  /** `first` : rang de la premiere fois, compte depuis le prochain. */
  private widened(way: 'inc' | 'dec', steps: readonly Step[], inset: number, first?: number): boolean {
    this.settlePlan();
    this.followStitch();
    if (steps.some((x) => x.n !== 1)) return false;
    const start = this.unfoldedRows(this.current());
    const right = this.nextSide() === 'RS';
    const at: number[] = [];
    let pos = 0;
    for (const [i, s] of steps.entries()) {
      pos += i === 0 && first !== undefined ? first - 1 : s.gap;
      at.push(start + ((pos % 2 === 0) === right ? pos : pos + 1)); // toujours sur l'endroit
    }
    if (!this.widen(way, at, inset)) return false;
    const shown = at.map((n) => n + 1);
    this.report('warning', 'shaping', `${at.length} fois 1 maille ${way === 'inc' ? 'de plus' : 'de moins'} de chaque côté, à ${inset} maille${inset > 1 ? 's' : ''} du bord, sur l'endroit : rangs ${
      shown.length > 4 ? `${shown.slice(0, 3).join(', ')}… ${shown[shown.length - 1] as number}` : shown.join(', ')}, comptés depuis le montage`);
    return true;
  }

  /** « … en répartissant 4 diminutions au dernier rg », « en augmentant 1 m. au 1er rg ». */
  private spreadRow(m: RegExpExecArray): boolean {
    const way = /^a/i.test((m[2] ?? m[5]) as string) ? 'inc' as const : 'dec' as const;
    const n = Number(m[3] ?? m[4]);
    if (m[1] !== '') this.sentence(`${m[1] as string}.`);
    this.settlePlan();
    const d = this.current();
    if (!/dernier/i.test(m[6] as string)) {
      this.followStitch();
      const rows = this.straight(1);
      if (!rows) return false;
      this.add(rows);
    }
    const at = this.unfoldedRows(d) - 1;
    const last = this.rowsIn(d)[at];
    const live = this.live();
    const row = last && live !== undefined ? spreadInto(last.row, live, way, n) : undefined;
    if (!row) return false;
    this.replaceRows(d, new Map([[at, { ...last, row }]]));
    this.report('warning', 'placed', `${n} ${way === 'inc' ? 'augmentation' : 'diminution'}${n > 1 ? 's réparties' : ''} dans le rang ${at + 1} : place${n > 1 ? 's' : ''} choisie${
      n > 1 ? 's' : ''} par l'outil`);
    return m[7] === undefined || this.agrees(Number(m[7]));
  }

  // ----- Piece tricotee -----

  /** Tricote les rangs notes. */
  protected settlePlan(): void {
    const p = this.plan;
    if (!p) return;
    this.plan = undefined;
    if (p.edges.length === 0 && !p.center && !p.slit && !p.pocket && !p.across && p.until === undefined) return;
    const { line, original, heading, section } = this;
    [this.line, this.original] = [p.line, p.phrase];
    const why = this.knitPlan(p);
    if (why !== undefined) this.report('error', 'halves', `« ${p.draft.piece.name} » : ${why}`);
    else this.openFront(p);
    this.split = undefined;
    Object.assign(this, { line, original, heading, section });
  }

  /** Devant d'un gilet ouvert : une epaule d'un seul cote. */
  private openFront(p: Plan): void {
    const shoulders = p.edges.filter((e) => e.kind === 'shoulder' && e.side !== 'neck');
    const [one] = shoulders;
    if (!one || one.side === 'neck' || p.center || p.slit || new Set(shoulders.map((e) => e.side)).size !== 1) return;
    const neck = p.edges.filter((e) => e.kind === 'neck' && e.side !== one.side).map((e) => e.from);
    this.halfFronts.push({ parent: p.draft, upper: [...this.wholeOf].find(([, whole]) => whole === p.draft)?.[0], side: one.side, shoulder: one.from,
      neck: neck.length > 0 ? Math.min(...neck) : undefined });
  }

  /** Rend ce qui empeche de tricoter la piece. */
  private knitPlan(p: Plan): string | undefined {
    const d = p.draft;
    if (this.current() !== d) return 'des rangs à façonner, mais une autre pièce est commencée';
    const armhole = p.edges.find((e) => e.kind === 'armhole');
    if (armhole) this.armholes.set(d, armhole.from);
    const half = newHalf(p.live);
    const below = p.slit?.from;
    [half.outer, half.neck] = [stepsAt(p, 'right', undefined, 0, below), stepsAt(p, 'left', undefined, 0, below)];
    const x: Split = { field: this.fields(p.live, this.nextSide())(), sides: [{ half, draft: d }], rows: p.base, turn: 0, line: p.line, phrase: undefined, all: false, log: [] };
    const impossible = (): string => `bords impossibles, il reste ${widthOf(half)} mailles au rang ${x.rows}`;
    if (p.pocket) {
      if (p.slit || (p.center && p.center.from <= p.pocket.from)) return 'poche au-dessus de la séparation, non lue';
      if (!this.knitBoth(x, p.pocket.from - x.rows)) return impossible();
      const why = this.pocketRow(x, p.pocket);
      if (why !== undefined) return why;
    }
    if (p.center) return this.twoSides(p, p.center, x);
    if (p.slit) return this.slitSides(p, p.slit, x);
    if (p.across) return this.heldRow(p.across, x) ? undefined : impossible();
    if (!this.knitBoth(x)) return impossible();
    if (p.until !== undefined && !this.knitBoth(x, Math.max(0, p.until - x.rows))) return impossible();
    const { draft } = x.sides[0] as Split['sides'][number];
    if (p.rest !== undefined && widthOf(half) > 0) {
      draft.spans.push({ block: { row: [{ st: 'bo', until: 0 }] } });
      draft.next++;
      half.to = half.from;
    }
    if (widthOf(half) === 0) this.closed = true;
    return undefined;
  }

  /** « Laisser en attente les 21 premières m., rabattre les 17 m. centrales…, puis laisser en attente les 21 m. restantes. » */
  private heldRow({ from, edge, center }: NonNullable<Plan['across']>, x: Split): boolean {
    const { half, draft } = x.sides[0] as Split['sides'][number];
    if (!this.knitBoth(x, from - x.rows) || widthOf(half) !== 2 * edge + center) return false;
    draft.spans.push({ block: { row: [{ st: 'hold', n: edge }, { st: 'bo', n: center }, { st: 'hold', n: edge }] } });
    draft.next++;
    half.to = half.from;
    this.heldTops.set(draft, { edge, center });
    this.closed = true;
    return true;
  }

  /** Rang qui rabat l'ouverture d'une poche ; la piece continue sur ses mailles et celles du fond. */
  private pocketRow(x: Split, k: NonNullable<Plan['pocket']>): string | undefined {
    const side = x.sides[0] as Split['sides'][number];
    const width = widthOf(side.half);
    const right = this.nextSide() === 'RS';
    x.rows++;
    const items = x.field.advance() ? halfRow(x.field, side.half, x.rows) : undefined;
    const row = items && boundInside(items, width, k.after, k.n);
    if (!row) return `poche impossible au rang ${x.rows}`;
    const from = side.draft;
    from.spans.push({ block: { row } });
    from.next++;
    const left = widthOf(side.half) - k.after - k.n;
    // de droite a gauche, vues de l'endroit
    const [one, two] = right ? [k.after, left] : [left, k.after];
    const of = from.piece.name;
    const start: Source[] = [{ take: 'needle', of, n: one }, { take: 'needle', of: k.of.piece.name, n: k.n }, { take: 'needle', of, n: two, after: one }];
    const next = this.from(start, false, this.doneOf(from));
    next.piece.name = `${of} – haut`;
    if (right) next.piece.firstSide = 'WS';
    this.wholeOf.set(next, from);
    this.sameYarns(from, next);
    side.draft = next;
    this.report('warning', 'joined', `« ${next.piece.name} » continue « ${of} » : ${k.n} mailles rabattues pour la poche, remplacées par celles de « ${k.of.piece.name} »`);
    return undefined;
  }

  /** Mailles du milieu rabattues, puis les deux cotes, chacun avec les bords qui lui restent. */
  private twoSides(p: Plan, c: NonNullable<Plan['center']>, x: Split): string | undefined {
    const { half, draft } = x.sides[0] as Split['sides'][number];
    if (!this.knitBoth(x, c.from - x.rows)) return `bords impossibles, il reste ${widthOf(half)} mailles au rang ${x.rows}`;
    const row = c.from + 1; // le rang de separation
    const live = widthOf(half);
    const right = this.nextSide() === 'RS';
    const first = right ? 'outer' as const : 'neck' as const;
    const [s] = half[first];
    const due = s?.way === 'bo' && (s.at === undefined ? row - half.last[first] >= s.gap : row >= s.at);
    if (due) half[first].shift();
    const left = (live - c.n) / 2;
    if (!Number.isInteger(left) || left <= 0) return `${c.n} mailles au centre de ${live} : les deux côtés ne tombent pas juste`;
    if (!this.divided(draft, live, { edge: due ? s.n : 0, left, center: c.n, held: false }, undefined, { field: x.field, from: half.from }) || !this.split) return 'séparation impossible';
    const two = this.split;
    const later = (list: Step[]): Step[] => list.map((e) => (e.at === undefined ? e : { ...e, at: e.at - row }));
    for (const { half: h } of two.sides) {
      const mine = h.neckLast ? 'outer' as const : 'neck' as const; // le cote droit garde le bord droit
      h.outer = later(half[mine]);
      h.neck = later(stepsAt(p, 'neck', h.neckLast ? 'right' : 'left'));
      h.last.outer = due && mine === first ? 0 : half.last[mine] - row;
    }
    if (!this.knitBoth(two) || (p.until !== undefined && !this.knitBoth(two, Math.max(0, p.until - row - two.rows)))) {
      return `rabats impossibles, il reste ${two.sides.map((y) => widthOf(y.half)).join(' et ')} mailles de chaque côté`;
    }
    const rest = two.sides.map((y) => widthOf(y.half));
    if (rest.every((n) => n === 0)) this.closed = true;
    else if (p.until === undefined && p.edges.some((e) => e.kind === 'shoulder')) return `après le dernier rabat, il reste ${rest.join(' et ')} mailles`;
    return undefined;
  }

  // ----- Lecture -----

  protected override along(s: string): boolean {
    if (this.house && this.houseStep(s)) return true;
    if (this.plan && (this.p.verb.test(s) || this.p.castOn.test(s) || W.finishing.test(s))) this.settlePlan();
    return super.along(s);
  }

  protected override grouped(raw: string): boolean {
    this.settlePlan();
    return super.grouped(raw);
  }

  override begin(): Draft {
    this.settlePlan();
    return super.begin();
  }

  override finish(): void {
    this.settlePlan();
    super.finish();
  }
}

/** Diminution vue dans un miroir. */
function flipped(st: string): string {
  return st === 'ssk' ? 'k2tog' : st === 'k2tog' ? 'ssk' : st;
}
