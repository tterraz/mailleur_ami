// Pull de haut en bas dont les tours se comptent depuis un marqueur : encolure fermee, instructions qui commencent une maille
// avant lui, manches mises en attente d'un marqueur a l'autre, puis reprises. Le fil des points est suivi par `flow.ts`.

import type { Item, Row } from '../model/pattern.ts';
import { stitch } from '../model/stitches.ts';
import { RoundFlow, movesOf } from './flow.ts';
import type { Move } from './flow.ts';
import { FLOW } from './prose_flow_lexicon.ts';
import type { FlowWords } from './prose_flow_lexicon.ts';
import { rowLine } from './prose_line.ts';
import { ProseWays } from './prose_ways.ts';
import type { Draft } from './read.ts';
import { foldRows } from './row_tools.ts';

/** Tours annonces avant d'etre decrits : « 3 repetitions des tours 1 et 2 : ». */
interface Ahead {
  times: number;
  last: number;
  told: Move[][];
  /** Vrai apres un tour qui n'est pas le dernier : une ligne sans numero le continue. */
  open: boolean;
}

interface Flowing {
  draft: Draft;
  rounds: RoundFlow;
  /** Blocs et tours de la piece avant ceux-ci. */
  spans: number;
  next: number;
  /** Tours deja ecrits. */
  written: number;
  ahead?: Ahead;
}

/** Haut a plat ferme en rond ; `cast` : mailles montees entre ses deux bords. */
export interface Opening {
  top: Draft;
  body: Draft;
  cast: number;
}

/** Lignes ou chercher les mailles annoncees apres des diminutions. */
const NEAR = 4;

export abstract class ProseFlow extends ProseWays {
  protected closedTop: Opening | undefined;
  private flow: Flowing | undefined;
  /** Tours unis du corps que remplace une autre facon de le faire. */
  private insteadOf: number | undefined;
  /** Mailles annoncees apres les diminutions, deja comparees a la lecture. */
  private goalMet: number | undefined;
  /** Manche decrite dans une partie qui en annonce deux. */
  private pair: Draft | undefined;

  protected get fw(): FlowWords {
    return FLOW[this.lang];
  }

  protected override opened(s: string): boolean {
    return this.otherWay(s) || this.closedFlat(s) || this.flowing(s) || this.plainRounds(s) || this.waist(s) || this.sleeveBack(s) || this.sleeveTaper(s) || this.alreadyChecked(s) || super.opened(s);
  }

  protected override sectionEnds(): void {
    this.endFlow();
    this.bothSleeves();
    super.sectionEnds();
  }

  override finish(): void {
    this.endFlow();
    this.bothSleeves();
    super.finish();
    this.leftOpen();
  }

  /** Pieces du pull que le patron laisse sur l'aiguille : dit, sans rabattre a sa place. */
  private leftOpen(): void {
    if (!this.closedTop) return;
    const from = new Set(this.drafts.flatMap((d) => d.piece.start ?? []).map((x) => (x.take === 'needle' ? x.of : undefined)));
    const open = this.drafts.filter((d) => d.spans.length > 0 && !from.has(d.piece.name) && (this.liveOf(d) ?? 0) > 0);
    if (open.length === 0) return;
    this.line = (open[0] as Draft).line;
    this.report('warning', 'not-bound-off', `mailles laissées sur l'aiguille, le patron ne dit pas de les rabattre : « ${open.map((d) => d.piece.name).join(' », « ')} »`);
  }

  // ----- Encolure fermee -----

  /** « Monter 1 m. et joindre en rond. » ; 0 dans certaines tailles : les deux bords se touchent. */
  private closedFlat(s: string): boolean {
    const m = this.fw.join.exec(s);
    const top = this.current();
    if (!m || top.piece.construction !== 'flat' || top.spans.length === 0 || this.closed) return false;
    const live = this.live();
    if (live === undefined || this.knit(top).markers.length === 0) return false;
    const cast = Number(m[1]);
    const body = this.from([{ take: 'needle', of: top.piece.name, n: live }, ...(cast > 0 ? [{ take: 'new' as const, n: cast }] : [])], true, this.done());
    if (!this.drafts.some((d) => d !== body && d.piece.name === this.fw.body)) body.piece.name = this.fw.body;
    this.closedTop = { top, body, cast };
    this.report('warning', 'joined', `« ${body.piece.name} » : les ${live} mailles de « ${top.piece.name} »${cast > 0 ? ` et ${cast} montée${cast > 1 ? 's' : ''}` : ''}, en rond`);
    return true;
  }

  // ----- Fil des points -----

  /** Paragraphe du passage suivi d'un marqueur a l'autre. */
  private flowing(s: string): boolean {
    const { fw } = this;
    if (this.flow && this.flow.draft !== this.current()) this.endFlow();
    if (!this.flow && fw.becomes.test(s)) this.flow = this.followRound();
    const { flow } = this;
    if (!flow) return false;
    const told = fw.between.exec(s);
    if (told) return this.widthTold(told[1] as string, Number(told[2]));
    const ahead = fw.ahead.exec(s);
    if (ahead) {
      const [first, last] = [Number(ahead[2]), Number(ahead[3] ?? ahead[2])];
      flow.ahead = { times: Number(ahead[1]), last, told: [], open: first < last };
      return true;
    }
    const round = fw.round.exec(s);
    const moves = this.moves(round?.[2] ?? s);
    if (!moves) {
      if (round) return this.lost(s);
      // un titre peut commencer par un verbe
      if (this.p.verb.test(s) && /[\d.:,]/.test(s)) this.endFlow();
      return false;
    }
    if (flow.ahead && (round || (flow.ahead.open && flow.ahead.told.length > 0))) this.roundTold(flow.ahead, round ? Number(round[1]) : undefined, moves, s);
    else this.play(moves, s);
    return true;
  }

  /** Commence a suivre la piece en cours, montee sur des mailles deja marquees. */
  private followRound(): Flowing | undefined {
    const draft = this.current();
    const live = this.live();
    if (draft.piece.construction !== 'round' || live === undefined) return undefined;
    const marks = [...this.knit(draft).markers].sort((a, b) => a - b);
    const [first] = marks;
    if (first === undefined) return undefined;
    const flow = { draft, rounds: new RoundFlow(live, marks, 0), spans: draft.spans.length, next: draft.next, written: 0 };
    this.report('warning', 'placed', `le tour du patron commence ${first} mailles plus loin, au premier marqueur ; l'outil garde des tours qui commencent au bout du rang à plat, sans changer les points`);
    return flow;
  }

  /** Un des tours annonces ; au dernier, ils sont tous tricotes. */
  private roundTold(ahead: Ahead, n: number | undefined, moves: Move[], s: string): void {
    if (n === undefined) ahead.told[ahead.told.length - 1]?.push(...moves);
    else ahead.told.push(moves);
    if (n !== ahead.last) return;
    if (this.flow) delete this.flow.ahead;
    const { rounds } = this.flow as Flowing;
    const [only, ...more] = ahead.told.flat();
    if (ahead.times > 0 && more.length === 0 && only?.do === 'knit' && only.around && rounds.toMain() > 0) {
      this.report('warning', 'completed', `tour ${ahead.last} : le premier ne tricote que ${mailles(rounds.toMain())}, le tour d'avant s'arrêtant avant le marqueur`);
    }
    if (ahead.times > 0) this.play(Array.from({ length: ahead.times }, () => ahead.told.flat()).flat(), s);
  }

  /** Gestes d'une phrase ; undefined si elle dit autre chose. */
  private moves(text: string): Move[] | undefined {
    const out: Move[] = [];
    for (let rest = text.trim(); rest !== '';) {
      const known = this.nextGesture(rest);
      if (!known) return undefined;
      out.push(...known.moves);
      rest = known.rest.replace(/^[\s,;.]+/, '');
    }
    return out.length > 0 ? out : undefined;
  }

  /** Premier geste d'un texte : un groupe repete, un geste sur les marqueurs, sinon des points. */
  private nextGesture(text: string): { moves: Move[]; rest: string } | undefined {
    const { fw } = this;
    const group = fw.group.exec(text);
    if (group) {
      const inner = this.moves(group[3] as string);
      return inner && { moves: Array.from({ length: Number(group[1]) }, () => inner).flat(), rest: text.slice(group[0].length) };
    }
    for (const [re, to] of fw.gestures) {
      const m = re.exec(text);
      if (m) return { moves: to(m), rest: text.slice(m[0].length) };
    }
    const part = /^(?:[^,;.]|\.(?!\s*$|\s+\p{Lu}))+/u.exec(text)?.[0]; // « 2 m. dans 1 » : ce point ne finit rien
    if (part === undefined) return undefined;
    const at = this.diagnostics.length;
    const line = rowLine(`${this.lang === 'fr' ? 'Tour' : 'Round'} 1: ${part}, ${this.fw.one}`, this.lang).text;
    // une maille de plus : un point seul serait repete jusqu'a la fin du tour
    const items = this.body(line.slice(line.indexOf(':') + 1).trim()).items.slice(0, -1);
    const lost = this.diagnostics.splice(at).length > 0;
    const moves = lost || items.length === 0 ? undefined : movesOf(items);
    return moves && { moves, rest: text.slice(part.length) };
  }

  /** Suit ces gestes et ecrit les tours finis. */
  private play(told: readonly Move[], s: string): void {
    const flow = this.flow as Flowing;
    const { rounds } = flow;
    const moves = this.completed(told);
    if (!rounds.play(moves)) {
      const near = beforeMarker(moves);
      if (!near || !rounds.play(near)) {
        this.lost(s);
        return;
      }
      this.report('warning', 'mended', 'le patron tricote jusqu\'au marqueur, puis lui demande une augmentation juste avant : lu en s\'arrêtant une maille plus tôt');
    }
    this.write();
    const [one, two, ...more] = rounds.held;
    if (one && two && more.length === 0 && one.row === two.row) {
      this.sleevesOff = { draft: flow.draft, row: this.unfoldedRows(flow.draft) - rounds.rows.length + one.row, held: [one.n, two.n], cast: [one.cast, two.cast], yarn: this.yarnNow() };
    }
  }

  /** Ce que la phrase suppose : le tour fini avant de retirer son marqueur, celui d'apres la manche retire. */
  private completed(told: readonly Move[]): Move[] {
    const { rounds } = this.flow as Flowing;
    const out: Move[] = [];
    const [first] = told;
    const short = first?.do === 'remove' && first.main ? rounds.toMain() : 0;
    if (short > 0) {
      out.push({ do: 'knit', to: 'main', less: 0 });
      this.report('warning', 'completed', `${mailles(short)} encore tricotée${short > 1 ? 's' : ''} avant de retirer le marqueur du début du tour : le patron s'arrête avant lui sans le dire`);
    }
    told.forEach((m, i) => {
      out.push(m);
      if (m.do !== 'hold' || told[i + 1]?.do === 'remove') return;
      out.push({ do: 'remove' });
      this.report('warning', 'completed', 'marqueur retiré après les mailles en attente : le patron ne le dit pas');
    });
    return out;
  }

  private write(): void {
    const { draft, rounds, spans, next, written } = this.flow as Flowing;
    const fresh = rounds.rows[written];
    if (!fresh) return;
    if (this.heading !== undefined) fresh.note = this.heading;
    this.heading = undefined;
    draft.spans.length = spans;
    draft.spans.push(...foldRows(rounds.rows).map((block) => ({ block })));
    draft.next = next + rounds.rows.length;
    draft.written = draft.next - 1;
    (this.flow as Flowing).written = rounds.rows.length;
    this.titleSince = false;
  }

  /** La suite se tricote autrement : le tour entame n'est compte que s'il a autre chose que du jersey. */
  private endFlow(): void {
    const { flow } = this;
    if (!flow) return;
    const { rounds, draft } = flow;
    if (rounds.begun > 0 && rounds.plain) rounds.forget();
    else if (rounds.begun > 0) {
      rounds.close();
      this.report('warning', 'completed', 'tour laissé en cours par le patron, fini à l\'endroit');
      this.write();
    }
    this.flow = undefined;
    draft.labels.clear();
  }

  /** « mailles dos entre marqueurs : 80 » : l'ouverture, donc le devant, est au bout du tour. */
  private widthTold(part: string, n: number): boolean {
    const { fw } = this;
    const { rounds } = this.flow as Flowing;
    const widths = rounds.widths();
    if (widths.length !== 4) return this.lost(this.original ?? part);
    const [one, back, two, front] = widths as [number, number, number, number];
    const mine = fw.sleeve.test(part) ? [one, two] : [fw.front.test(part) ? front : back];
    if (mine.some((x) => x !== n)) this.report('error', 'count-check', `le patron annonce ${n} mailles (${part}) entre les marqueurs, la lecture en donne ${[...new Set(mine)].join(' et ')}`);
    return true;
  }

  // ----- Corps et manches -----

  /** « Poursuivre en rond pendant 98 tours : » : uni, comme le tour d'avant. */
  private plainRounds(s: string): boolean {
    const m = this.fw.rounds.exec(s);
    const d = this.current();
    if (!m || d.piece.construction !== 'round' || this.sleevesOff?.draft !== d) return false;
    this.add(Array.from({ length: Number(m[1]) }, (): Row => ({ row: [{ st: 'k', until: 0 }] })));
    return true;
  }

  /** « …pendant 40 tours en diminuant a une maille de part et d'autre des marqueurs tous les 8 tours » : corps cintre. */
  private waist(s: string): boolean {
    const { fw } = this;
    const m = fw.waist.exec(s);
    const d = this.current();
    if (!m || d.piece.construction !== 'round') return false;
    const [total, every] = [Number(m[1]), Number(m[3])];
    const [live, marks] = [this.live(), this.knit(d).markers.length];
    const times = Math.floor(total / every);
    const more = fw.more.test(m[2] as string);
    const after = (live ?? 0) + (more ? 2 : -2) * marks * times;
    if (live === undefined || marks === 0 || times < 1 || after < 6 * marks) return this.lost(s);
    const side: Item[] = more ? [{ st: 'k', until: 1, before: 'marker' }, { st: 'm1l' }, { st: 'k' }, { st: 'sm' }, { st: 'k' }, { st: 'm1r' }]
      : [{ st: 'k', until: 3, before: 'marker' }, { st: 'k2tog' }, { st: 'k' }, { st: 'sm' }, { st: 'k' }, { st: 'ssk' }];
    const plain: Row = { row: [{ st: 'k', until: 0 }] };
    this.add(Array.from({ length: total }, (_, i): Row => ((i + 1) % every === 0 ? { row: [{ rep: side, times: marks }, { st: 'k', until: 0 }] } : plain)));
    this.report('warning', 'shaping', `${times} fois 1 maille de ${more ? 'plus' : 'moins'} de chaque côté des ${marks} marqueurs, tous les ${every} tours, à une maille du marqueur : ${live} mailles, puis ${after}`);
    return true;
  }

  protected override setAside(s: string): void {
    super.setAside(s);
    const n = this.fw.rounds.exec(s)?.[1];
    if (n !== undefined) this.insteadOf = Number(n);
  }

  protected override wayDone(rows: number): void {
    super.wayDone(rows);
    const { insteadOf } = this;
    this.insteadOf = undefined;
    if (insteadOf === undefined || insteadOf === rows) return;
    this.report('warning', 'height-differs', `cette façon de faire a ${rows} tours, le texte principal ${insteadOf} : ${Math.abs(rows - insteadOf)} de ${rows > insteadOf ? 'plus' : 'moins'}, et le patron ne donne qu'une hauteur`);
  }

  /** « Reprendre les m. en attente de la manche, relever 5 m. pm, relever 5 m. et joindre en rond. » */
  private sleeveBack(s: string): boolean {
    const m = this.fw.sleeveBack.exec(s);
    const { sleevesOff: split } = this;
    if (!m) return false;
    if (!split) return this.lost(s);
    const [end, begin] = [Number(m[1]), Number(m[2])];
    this.under = { begin, end };
    const d = this.from(this.sleeveSources(split, 0, begin, end), true, 0);
    if (this.fw.sleeves.test(this.section ?? '')) this.pair = d;
    this.report('warning', 'held', `« ${d.piece.name} » part de ${split.held[0] as number} mailles en attente de « ${split.draft.piece.name} » et de ${begin + end} relevées sous le bras`);
    return true;
  }

  /** « …en diminuant tous les 12 tours a 1 m. de part et d'autre du marqueur…, jusqu'au tour 110 », puis « 40 mailles ». */
  private sleeveTaper(s: string): boolean {
    const m = this.fw.taper.exec(s);
    const d = this.current();
    if (!m || d.piece.construction !== 'round' || d.spans.length > 0) return false;
    const live = this.live();
    if (live === undefined) return this.lost(s);
    const [every, last] = [Number(m[1]), Number(m[2])];
    const room = Math.floor(last / every);
    const goal = this.toldSoon();
    this.goalMet = goal;
    const need = goal === undefined ? room : (live - goal) / 2;
    if (!Number.isInteger(need) || need < 0) return this.lost(s);
    const times = Math.min(need, room);
    this.shaped('dec', every, times, false);
    this.add(Array.from({ length: last - every * times }, (): Row => ({ row: [{ st: 'k', until: 0 }] })));
    if (need < room) this.report('warning', 'shaping', `${times} diminutions suffisent aux ${goal as number} mailles annoncées : pas de ${times + 1}e, que le rythme du patron permettrait`);
    if (need > room) this.report('error', 'count-check', `le patron se contredit : tous les ${every} tours jusqu'au tour ${last}, ${room} diminutions ; il en faut ${need} pour passer de ${live} à ${goal as number} mailles`);
    return true;
  }

  /** Mailles annoncees sur une des lignes suivantes. */
  private toldSoon(): number | undefined {
    const { resolved } = this;
    const at = this.diagnostics.length;
    this.resolved = false;
    const near = this.lines.slice(this.line, this.line + 2 * NEAR).filter((x) => x.trim() !== '').slice(0, NEAR);
    const said = near.map((x) => this.fw.alone.exec(this.plain(this.resolve(x)).trim())?.[1]).find((x) => x !== undefined);
    this.diagnostics.splice(at);
    this.resolved = resolved;
    return said === undefined ? undefined : Number(said);
  }

  /** La ligne « 40 mailles » qui suit les diminutions. */
  private alreadyChecked(s: string): boolean {
    const n = this.fw.alone.exec(s)?.[1];
    if (n === undefined || Number(n) !== this.goalMet) return false;
    this.goalMet = undefined;
    return true;
  }

  /** Partie nommee « Les manches » : la seconde est la meme. */
  private bothSleeves(): void {
    const { pair } = this;
    this.pair = undefined;
    if (pair && pair === this.current() && pair.spans.length > 0) this.copySleeve();
  }
}

const mailles = (n: number): string => `${n} maille${n > 1 ? 's' : ''}`;

/** « [aug, gm, aug, m. end. jusqu'au marqueur] » : la maille de l'augmentation est encore a tricoter avant lui. */
function beforeMarker(moves: readonly Move[]): Move[] | undefined {
  const [first, second] = moves;
  const used = first?.do === 'stitch' && second?.do === 'slip' ? stitch(first.st)?.consumes : undefined;
  if (first?.do !== 'stitch' || used === undefined || used === 0) return undefined;
  return moves.map((m) => (m.do === 'knit' && m.to === 'marker' && m.less === 0 ? { ...m, less: used * first.n } : m));
}
