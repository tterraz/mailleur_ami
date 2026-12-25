// Bas d'un pull en rond separe en deux : le devant continue a plat, le dos attend et se tricote de meme ensuite. Encolure
// reprise sur le montage provisoire, manche qui releve une maille de part et d'autre du debut du tour, longueurs comptees
// depuis le dessous de bras, dernier marqueur d'une repetition confondu avec le debut du tour.

import { isItemRepeat, isRepeat } from '../model/pattern.ts';
import type { Source } from '../model/pattern.ts';
import { readNumber } from './lexicon.ts';
import { SPLIT } from './prose_split_lexicon.ts';
import type { SplitWords } from './prose_split_lexicon.ts';
import { ProseMarks } from './prose_marks.ts';
import { holding } from './prose_shape.ts';
import type { Draft } from './read.ts';

/** Tour separe : la piece qui le porte, le cote tricote d'abord, celui qui attend. */
interface Hems {
  parent: Draft;
  done: number;
  first: Draft;
  /** Mailles en attente, au debut du tour. */
  waiting: number;
  second?: Draft;
}

/** Lignes ou chercher le motif dont une phrase annonce les rangs. */
const NEAR = 6;

export abstract class ProseSplit extends ProseMarks {
  private hems: Hems | undefined;
  /** Rangs a ne pas compter dans une longueur, pendant la lecture d'une phrase « … from underarm ». */
  private before = 0;
  /** Paragraphe en cours, dans la taille retenue. */
  private passageNow = '';
  /** Derniere valeur choisie dans une liste trop longue. */
  private chosen: { a: string; b: string; value: string } | undefined;

  private get sp(): SplitWords {
    return SPLIT[this.lang];
  }

  /** Paragraphe entier : vrai s'il est lu d'un coup. */
  protected opened(s: string): boolean {
    this.passageNow = s;
    const title = this.sp.twice.exec(s.trim())?.[1];
    if (title === undefined) return false;
    this.heading = title.charAt(0).toUpperCase() + title.slice(1).toLowerCase();
    this.titleSince = true;
    // un poignet se tricote a la suite de sa manche
    if (this.closed) this.report('warning', 'twice', `« ${this.heading} » : à faire deux fois, lu une seule`);
    return true;
  }

  protected override shapeStep(s: string): boolean {
    if (this.toldBelow(s) || this.splitRound(s) || this.secondSide(s) || this.sameAsFirst(s) || this.offOnce(s) || this.gapPicked(s) || this.neckOpened(s)) return true;
    if (this.flatSide() && this.nextSide() === 'WS' && this.sp.plainRound.test(s)) {
      this.row(s);
      return true;
    }
    if (this.before > 0 || !this.sp.underarm.test(s)) return super.shapeStep(this.countedAfter(s));
    this.before = this.toUnderarm();
    const read = super.shapeStep(s);
    this.before = 0;
    return read;
  }

  protected override plainFabric(s: string): boolean {
    if (this.before > 0 || !this.sp.underarm.test(s)) return super.plainFabric(s);
    this.before = this.toUnderarm();
    const read = super.plainFabric(s);
    this.before = 0;
    return read;
  }

  protected override done(): number {
    return super.done() - this.before;
  }

  /** Rang tel que les regles suivantes le lisent : marqueurs aux bords d'une piece, dernier motif d'un tour. */
  protected toLastMarker(raw: string): string {
    const { sp } = this;
    if (!this.flatSide()) return this.unrolled(raw);
    if (this.nextSide() === 'WS' && sp.plainRound.test(raw)) {
      this.report('warning', 'flat-round', 'le patron annonce un tour, la pièce est à plat : lu comme un rang envers, en jersey');
      return sp.purlRow;
    }
    return raw.replace(sp.beforeMark, sp.toLast);
  }

  // ----- Comptes -----

  /** « increasing 4 sts evenly spaced around. 162 sts. » : la phrase et le compte qui la suit, que l'outil compare a ce qu'il y a. */
  private countedAfter(s: string): string {
    const plain = s.replace(/[.\s]+$/, '');
    if (!this.sp.evenly.test(s) || this.p.count.test(s)) return s;
    const at = this.passageNow.indexOf(plain);
    const n = at < 0 ? undefined : this.sp.countNext.exec(this.passageNow.slice(at + plain.length))?.[1];
    return n === undefined ? s : `${plain} = ${n}`;
  }

  /** « rep from * to the last 0 (0, 0, 1, …) sts, k0 (0, 0, 1, …) » : la valeur qui laisse des motifs entiers. */
  protected override eitherLong(before: string, a: string, b: string): string | undefined {
    const known = this.chosen;
    const group = this.sp.toTheLast.exec(before)?.[1];
    if (group === undefined) return known?.a === a && known.b === b ? known.value : undefined;
    this.chosen = undefined;
    const live = this.started ? this.live() : undefined;
    if (live === undefined) return undefined;
    const at = this.diagnostics.length;
    const width = this.body(group).items.reduce((t, i) => t + (isItemRepeat(i) ? Number.NaN : this.uses(i)), 0);
    this.diagnostics.splice(at);
    const good = [a, b].filter((x) => (live - Number(x)) % width === 0);
    if (good.length !== 1) return undefined;
    this.chosen = { a, b, value: good[0] as string };
    return good[0];
  }

  // ----- Marqueurs -----

  /** « *…, k to 4 sts before m, …, sm; rep from * once more » : le dernier marqueur est le debut du tour, que l'outil ne pose pas. */
  private unrolled(raw: string): string {
    const { sp } = this;
    const m = sp.slipped.exec(raw);
    const d = this.current();
    if (!m || d.piece.construction !== 'round' || !sp.slipEnd.test(m[2] as string)) return raw;
    const live = this.live();
    if (live === undefined) return raw;
    const said = (m[3] as string).toLowerCase();
    // « rep from * to end » : une fois par partie du tour
    const more = /^to\s/.test(said) ? this.knit(d).markers.length : /^once|^une\b/.test(said) ? 1 : /^twice/.test(said) ? 2 : readNumber(said.split(/\s+/)[0] as string);
    const inside = [...this.knit(d).markers].filter((x) => x > 0 && x < live).length;
    if (more === undefined || more !== inside || more !== this.knit(d).markers.length) return raw;
    const group = (m[2] as string).trim().replace(sp.slipEnd, '');
    const last = group.replace(sp.beforeMark, sp.toLast);
    return `${m[1] as string}${Array.from({ length: more }, () => `${group}, ${sp.mark}, `).join('')}${last}${m[4] as string}`;
  }

  /** Rangs de la piece jusqu'a celui qui met les manches en attente. */
  private toUnderarm(): number {
    const d = this.current();
    const at = this.rowsIn(d).map((r) => r.row.some(holding)).lastIndexOf(true);
    return at < 0 ? 0 : super.done() - this.unfoldedRows(d) + at + 1;
  }

  // ----- Devant et dos -----

  /** Vrai si la piece lue est l'un des deux cotes. */
  private flatSide(): boolean {
    const d = this.current();
    return this.hems !== undefined && (d === this.hems.first || d === this.hems.second);
  }

  /** « K to m, rm, slip the 30 sts just knit to waste yarn for the Back, and k the 30 Front sts. » */
  private splitRound(s: string): boolean {
    const m = this.sp.apart.exec(s);
    const parent = this.current();
    if (!m || parent.piece.construction !== 'round') return false;
    const live = this.live();
    const [waiting, rest] = [Number(m[1]), Number(m[3])];
    if (live === undefined) return this.lost(s);
    const at = this.knit(parent).markers.find((x) => x > 0 && x < live);
    if (at !== waiting || waiting + rest !== live) {
      this.report('error', 'count-check', `le patron sépare ${waiting} et ${rest} mailles ; la lecture en donne ${live}, marqueur après ${at ?? 0}`);
      return true;
    }
    this.add([{ row: [{ st: 'k', n: waiting }, { st: 'rm' }, { st: 'k', until: 0 }] }]);
    if (parent.piece.name === '') parent.piece.name = this.sp.whole;
    const done = this.done();
    const first = this.from([{ take: 'needle', of: parent.piece.name, n: rest, after: waiting }], false, done);
    first.piece.firstSide = 'WS';
    if (m[4] !== undefined) first.piece.name = m[4].charAt(0).toUpperCase() + m[4].slice(1).toLowerCase();
    this.hems = { parent, done, first, waiting };
    this.report('warning', 'split', `« ${first.piece.name} » : ${rest} mailles de « ${parent.piece.name} », à plat ; les ${waiting} autres attendent, tricotées au même tour`);
    return true;
  }

  /** « Return held Back sts to needles », puis le cote ou l'on rejoint le fil. */
  private secondSide(s: string): boolean {
    const m = this.sp.back.exec(s);
    const { hems } = this;
    if (!m || !hems || hems.second) return false;
    const d = this.from([{ take: 'needle', of: hems.parent.piece.name, n: hems.waiting }], false, hems.done);
    d.piece.firstSide = this.sp.wrongSide.test(s) ? 'WS' : 'RS';
    hems.second = d;
    this.report('warning', 'split', `« ${d.piece.name} » part des ${hems.waiting} mailles en attente de « ${hems.parent.piece.name} »`);
    return true;
  }

  /** « Work as for Front Hem. » : les rangs du premier cote, sans son rabattage. */
  private sameAsFirst(s: string): boolean {
    const { hems } = this;
    const d = this.current();
    if (!hems || d !== hems.second || d.spans.length > 0 || !this.sp.same.test(s)) return false;
    const { first } = hems;
    if (first.piece.firstSide !== d.piece.firstSide) return this.lost(s);
    d.spans = structuredClone(first.spans);
    const last = d.spans.at(-1)?.block;
    if (last && !isRepeat(last) && last.row.every((i) => !isItemRepeat(i) && i.st === 'bo')) d.spans.pop();
    d.next = this.unfoldedRows(d) + 1;
    this.report('warning', 'copied', `« ${d.piece.name} » : rangs de « ${first.piece.name} » repris`);
    return true;
  }

  /** « BO once hem measures 2 inches » : la derniere repetition continue jusqu'a cette longueur. */
  private offOnce(s: string): boolean {
    const length = this.sp.offOnce.exec(s)?.[1];
    const d = this.current();
    if (length === undefined || !this.flatSide()) return false;
    const last = d.spans.at(-1)?.block;
    if (!last || !isRepeat(last)) return this.lost(s);
    const each = last.repeat.length;
    const times = this.rowsFor(length, (total) => {
      const n = Math.max(1, Math.round(total / each));
      return { rows: n, say: `${n} répétitions des ${each} derniers rangs` };
    });
    if (times === undefined) return this.lost(s);
    d.next += (times - last.times) * each;
    last.times = times;
    this.sentence(this.sp.off);
    return true;
  }

  // ----- Manche et encolure -----

  /** « Pick up and k 2 sts in the gap, pm, pick up and k 2 » : le tour commence au marqueur. */
  private gapPicked(s: string): boolean {
    const m = this.sp.gap.exec(s);
    const d = this.current();
    const { start } = d.piece;
    if (!m || start?.length !== 1 || start[0]?.take !== 'held') return false;
    const count = (x: string): number => (/^\d+$/.test(x) ? Number(x) : 1);
    const [end, begin] = [count(m[1] as string), count(m[2] as string)];
    // le tour commence entre elles : la seconde ouvre le tour, la premiere le ferme
    const sources: Source[] = [{ take: 'pick-up', n: begin }, start[0], { take: 'pick-up', n: end }];
    d.piece.start = sources;
    d.piece.construction = 'round';
    if (d.spans.length === 0) this.add([{ row: [{ st: 'k', until: 0 }] }]);
    this.checkCount(s);
    return true;
  }

  /** « Undo provisional CO, slip the 40 sts to needles », puis souvent un tour qui diminue. */
  private neckOpened(s: string): boolean {
    const m = this.sp.unpick.exec(s);
    const top = this.drafts.find((d) => d.piece.castOn);
    if (!m || !top?.piece.castOn) return false;
    const { castOn } = top.piece;
    if (castOn.n !== Number(m[1])) this.report('error', 'count-check', `le patron reprend ${m[1] as string} mailles du montage provisoire, la lecture en donne ${castOn.n}`);
    castOn.method ??= this.sp.method;
    const d = this.from([{ take: 'cast-on', of: top.piece.name, n: castOn.n }], true, 0);
    this.report('warning', 'neck', `« ${d.piece.name} » : ${castOn.n} mailles du montage provisoire de « ${top.piece.name} »`);
    const round = this.sp.round.exec(m[2] as string)?.[0];
    if (round !== undefined) this.sentence(round);
    return true;
  }

  // ----- Motif decrit plus bas -----

  /** « Work Rounds 1-24 of Lace Pattern one time. », les tours suivant aussitot : ils se lisent la ou ils sont ecrits. */
  private toldBelow(s: string): boolean {
    const m = this.sp.below.exec(s);
    if (!m) return false;
    const near = this.lines.slice(this.line, this.line + 2 * NEAR).filter((x) => x.trim() !== '').slice(0, NEAR);
    const name = (m[2] as string).toLowerCase();
    const title = near.findIndex((x) => x.trim().toLowerCase().startsWith(name));
    if (title < 0 || !this.sp.first.test(near[title + 1]?.trim() ?? '')) return false;
    this.report('warning', 'told-below', `rangs 1 à ${m[1] as string} de « ${m[2] as string} » : lus à la suite, là où le patron les écrit`);
    return true;
  }
}
