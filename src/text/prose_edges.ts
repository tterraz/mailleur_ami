// Bordures d'un patron publie : i-cord tricote sur un bord, bande tricotee avec les mailles relevees le long d'un devant,
// boutonnieres a leur place. Les mailles relevees attendent a cote (`Piece.beside`).

import { sideLoops } from '../model/assembly.ts';
import { isRepeat } from '../model/pattern.ts';
import type { Item, Row, RowBlock, Source, SourceEdge } from '../model/pattern.ts';
import { stitch } from '../model/stitches.ts';
import { EDGE, LENGTH } from './prose_lexicon.ts';
import { centimetres } from './prose_rows.ts';
import { ProseStitches } from './prose_stitches.ts';
import type { Draft } from './read.ts';
import { joinLast, joins, unfoldRows, uses } from './row_tools.ts';

/** Devant d'un gilet : mailles a relever, et rangs du cote droit depuis le bas. */
interface Front {
  beside: SourceEdge[];
  /** Mailles relevees avant la derniere augmentation de l'encolure, en montant le long du devant droit. */
  lastIncrease: number | undefined;
}

interface Band {
  draft: Draft;
  line: number;
  /** Mailles du bord qui restent apres le dernier rang repete. */
  left: number;
  /** Rangs repetes ; absents tant que la repetition n'est pas lue. */
  unit?: Row[];
  holes: number;
}

/** Rang d'une boutonniere ; `open` : il finit par un jete neuf, pris au debut du rang suivant. */
interface HoleRow {
  row: Row;
  open: boolean;
}

export abstract class ProseEdges extends ProseStitches {
  private front: Front | undefined;
  private band: Band | undefined;
  /** Boutonnieres : nombre, et premiere et derniere place annoncees. */
  private holes: { count?: number; bottom?: number; top?: boolean } = {};
  private readonly holeRows = new Map<number, HoleRow>();
  private holeLost = false;
  /** Section qui decrit la boutonniere de la bande. */
  protected holing = false;

  private get e(): (typeof EDGE)['en'] | (typeof EDGE)['fr'] {
    return EDGE[this.lang];
  }

  /** Titre d'une section ; vrai si elle decrit les boutonnieres d'une bande deja lue. */
  protected holeSection(name: string): boolean {
    this.holing = this.band !== undefined && this.e.holeTitle.test(name);
    return this.holing;
  }

  // ----- Phrases -----

  /** Phrase d'une bordure ; faux si ce n'en est pas une. */
  protected edgeStep(s: string): boolean {
    const { e } = this;
    if (this.holing) {
      this.skip(s);
      return true;
    }
    if (!this.started) return false;
    if (this.cordOnEdge(s) || this.fromCord(s) || this.frontEdge(s) || this.alongBand(s)) return true;
    const count = e.holeCount.exec(s);
    if (count && this.front) {
      this.holes.count ??= Number(count[1]);
      this.skip(s);
      return true;
    }
    if (this.front && e.holePlace.test(s)) {
      const m = LENGTH.exec(s);
      if (!m || this.rows === undefined || !e.lastIncrease.test(s)) return false;
      this.holes.bottom = Math.round(centimetres(m) * this.rows / 10);
      this.holes.top = true;
      return true;
    }
    if (e.sleeveStart.test(s)) {
      const first = this.current().piece.start?.[0]; // emmanchure relevee : elle part de la
      if (first?.take === 'bottom-edge' && first.row !== undefined) return true;
      this.report('warning', 'placed', 'début des tours sous l\'emmanchure : non représenté, la pièce n\'est pas reliée au bord où ses mailles sont relevées');
      return true;
    }
    return false;
  }

  /** « Cast on 3 sts, in extension pick up and knit 34 sts along the sts furthest to the right on the … cast-on edge ». */
  private cordOnEdge(s: string): boolean {
    const g = this.e.cordOnEdge.exec(s)?.groups;
    const from = g && this.draftNamed(g['piece'] as string);
    const cast = from?.piece.castOn?.n;
    if (!g || !from || cast === undefined) return false;
    const n = Number(g['n']);
    if (n > cast) return false;
    // Montage en haut, piece tricotee vers le bas : la droite, vue de l'endroit, est la fin d'un rang endroit
    const after = this.e.right.test(g['side'] as string) ? 0 : cast - n;
    const d = this.begin();
    d.piece.name = `${d.piece.name} (i-cord)`;
    d.piece.construction = 'round';
    d.piece.cord = true;
    d.piece.castOn = { n: Number(g['cord']) };
    d.piece.beside = [{ take: 'bottom-edge', of: from.piece.name, n, after }];
    this.closed = false;
    this.report('warning', 'picked-up', `« ${d.piece.name} » : ${n} mailles relevées au montage de « ${from.piece.name} », ${
      after === 0 ? 'à partir de l\'extrémité droite' : 'jusqu\'à l\'extrémité gauche'}, et tricotées une à une avec l'i-cord`);
    return true;
  }

  /** Le rang d'un i-cord : « * K2, k2tog tbl, slip sts back onto left needle *, repeat until there are 3 sts left… ». */
  private cordRow(s: string): boolean {
    const d = this.current();
    const m = d.piece.cord === true && d.spans.length === 0 ? this.e.cordRow.exec(s) : null;
    if (!m) return false;
    const at = this.diagnostics.length;
    const { items } = this.body(m[1] as string);
    const cord = d.piece.castOn?.n ?? 0;
    if (this.diagnostics.length > at || Number(m[2]) !== cord || !joinLast(items) || uses(items) !== cord) {
      this.diagnostics.length = at;
      return false;
    }
    const times = (d.piece.beside ?? []).reduce((sum, x) => sum + x.n, 0);
    d.spans.push({ block: { repeat: [{ row: items }], times } });
    d.next = times + 1;
    if (this.e.passOver.test(s)) this.boAllLine();
    this.closed = true;
    return true;
  }

  /** « Pick up and knit 34 sts along the i-cord » : sur son bord libre, a droite. */
  private fromCord(s: string): boolean {
    const m = this.e.fromCord.exec(s);
    const cord = this.current();
    const first = cord.spans[0]?.block;
    if (!m || cord.piece.cord !== true || !first || !isRepeat(first)) return false;
    const n = Number(m[1]);
    const d = this.begin();
    delete d.piece.castOn;
    d.piece.start = [{ take: 'right-edge', of: cord.piece.name, n, rows: [1, first.times] }];
    this.backward.add(d);
    this.closed = false;
    return true;
  }

  // ----- Manche -----

  /**
   * Tour d'une emmanchure, dans un vetement tricote de haut en bas : une piece qui reunit devant et dos en montant des
   * mailles entre eux. Depuis le dessous du bras : ces mailles, le bord gauche de la piece d'avant, le bord droit de celle
   * d'apres. Rien si le nombre de mailles ne va pas avec les rangs de ces bords.
   */
  protected armhole(n: number, s: string): { start: Source[]; words: string } | undefined {
    if (!this.e.armhole.test(s)) return undefined;
    const body = [...this.drafts].reverse().find((d) => (d.piece.start?.filter((x) => x.take === 'needle').length ?? 0) >= 2);
    const [a, b] = (body?.piece.start ?? []).filter((x): x is SourceEdge => x.take === 'needle')
      .map((x) => this.drafts.find((d) => d.piece.name === x.of));
    if (!body || !a || !b || a === b) return undefined;
    const [all, front, back] = [this.knit(body), this.knit(a), this.knit(b)];
    const row = all.nodes.filter((x) => x.row === 1);
    const at = row.findIndex((x) => x.st === 'co');
    const before = row.slice(0, Math.max(at, 0)).reduce((sum, x) => sum + x.inputs.length, 0);
    if (row[0]?.side !== 'RS' || at < 0 || before !== front.live.length || !front.complete || !back.complete) return undefined;
    let under = 0;
    while (row[at + under]?.st === 'co') under++;
    const cast = row.filter((x) => x.st === 'co').length;
    const [left, right] = [sideLoops(front, 'left-edge').length, sideLoops(back, 'right-edge').length];
    const rate = (n - under) / (left + right);
    if (!(rate >= 0.5 && rate <= 1)) return undefined;
    const k = Math.round((n - under) * left / (left + right));
    return {
      start: [{ take: 'bottom-edge', of: body.piece.name, n: under, row: 1, after: cast - under },
        { take: 'left-edge', of: a.piece.name, n: k }, { take: 'right-edge', of: b.piece.name, n: n - under - k }],
      words: `${n} mailles relevées autour de l'emmanchure entre « ${a.piece.name} » et « ${b.piece.name} » : ${under} sous le bras, ${
        k} sur ${left} rangs et ${n - under - k} sur ${right} rangs ; l'autre manche, identique, n'est pas répétée`,
    };
  }

  // ----- Bande le long du devant -----

  /** « Pick up and knit 1 stitch in each stitch… along the front edge… » */
  private frontEdge(s: string): boolean {
    if (!this.e.frontEdge.test(s)) return false;
    const front = this.measureFront();
    if (!front) return false;
    this.front = front;
    this.closed = true;
    const n = front.beside.map((x) => x.n);
    this.report('warning', 'picked-up', `une maille par rang le long des devants et une par maille à l'encolure : ${n.join(' + ')} = ${
      n.reduce((a, b) => a + b, 0)} mailles`);
    return true;
  }

  /**
   * Le tour des devants, releve du bas du devant droit au bas du devant gauche, dans un gilet tricote de haut en bas : la
   * derniere piece qui reunit un devant, le dos et l'autre devant, chacun parti du montage du dos.
   */
  private measureFront(): Front | undefined {
    const body = [...this.drafts].reverse().find((d) => (d.piece.start?.filter((x) => x.take === 'needle').length ?? 0) >= 3 && d.piece.construction === 'flat');
    const needles = (body?.piece.start ?? []).filter((x): x is SourceEdge => x.take === 'needle');
    const named = (name: string | undefined): Draft | undefined => this.drafts.find((d) => d.piece.name === name);
    const left = named(needles[0]?.of);
    const back = named(needles[1]?.of);
    const right = named(needles[2]?.of);
    if (!body || needles.length !== 3 || !left || !back || !right) return undefined;
    /** Prise de l'i-cord d'une epaule sur le montage du dos. */
    const onBack = (d: Draft): SourceEdge | undefined => {
      const from = d.piece.start?.[0];
      const cord = from && 'of' in from ? named(from.of) : undefined;
      const x = cord?.piece.beside?.[0];
      return x && 'of' in x && x.of === back.piece.name ? x : undefined;
    };
    const [a, b] = [onBack(right), onBack(left)];
    if (!a || !b) return undefined;
    const side = (d: Draft, take: 'left-edge' | 'right-edge'): SourceEdge => {
      const rows = unfoldRows(d.spans.map((x) => x.block));
      const last = rows[rows.length - 1]?.row[0];
      const n = rows.length - (last && 'st' in last && last.st === 'bo' ? 1 : 0);
      return { take, of: d.piece.name, n, rows: [1, n] };
    };
    const neck = (b.after ?? 0) - a.n;
    const up = [side(body, 'left-edge'), side(right, 'left-edge')];
    const shoulder = unfoldRows(right.spans.map((x) => x.block));
    let grown = shoulder.length;
    while (grown > 0 && !(gain(shoulder[grown - 1]?.row ?? []) > 0)) grown--;
    return {
      beside: [...up, ...(neck > 0 ? [{ take: 'bottom-edge' as const, of: back.piece.name, n: neck, after: a.n }] : []),
        side(left, 'right-edge'), side(body, 'right-edge')],
      lastIncrease: grown === 0 ? undefined : (up[0] as SourceEdge).n + shoulder.length - grown,
    };
  }

  /** Bande montee dans le prolongement des mailles relevees. */
  protected bandStarts(d: Draft): void {
    if (!this.front || this.band) return;
    d.piece.beside = this.front.beside;
    this.band = { draft: d, line: this.line, left: 0, holes: 0 };
  }

  /** « Repeat Row 1 and 2… along the edge until there is only 1 of the picked up… left ». */
  private alongBand(s: string): boolean {
    const m = this.e.alongBand.exec(s);
    const { band } = this;
    if (!m || !band || band.unit || band.draft !== this.current()) return false;
    const rows = unfoldRows(band.draft.spans.map((x) => x.block));
    if (rows.length !== Number(m[2]) - Number(m[1]) + 1) return false;
    band.unit = rows;
    band.left = Number(m[3]);
    band.holes = Number(this.e.holeCount.exec(s)?.[1] ?? 0);
    band.line = this.line;
    return true;
  }

  // ----- Rangs -----

  /** Rang d'un i-cord ou d'une boutonniere ; faux sinon. */
  protected edgeRow(s: string): boolean {
    if (this.holing) {
      this.holeRow(s);
      return true;
    }
    return this.cordRow(s);
  }

  /** Dernier rang lu d'une bande : sa derniere maille est tricotee avec une maille du bord. */
  protected bandRow(): void {
    const { band } = this;
    const d = this.current();
    const block = d.spans[d.spans.length - 1]?.block;
    if (band?.draft !== d || !block || isRepeat(block) || d.spans.length % 2 === 0) return;
    this.joinBand(block.row);
  }

  private joinBand(items: Item[]): void {
    if (!joinLast(items)) return;
    const n = this.band?.draft.piece.castOn?.n ?? 0;
    const motif = items.find((i) => 'rep' in i);
    const first = motif && 'rep' in motif ? motif.rep[0] : undefined;
    if (uses(items) !== n - 1 || !first || uses([first]) !== 1) return;
    items.splice(-1, 0, structuredClone(first));
    this.report('warning', 'completed', `le rang ne décrit que ${n - 1} des ${n} mailles de la bande : « ${
      'st' in first ? stitch(first.st)?.fr.name ?? first.st : ''} » ajouté avant la dernière, comme dans le motif`);
  }

  private holeRow(s: string): void {
    const m = this.re.row.exec(s);
    const id = Number(m?.[3]);
    if (!m || !(id > 0)) {
      this.skip(s);
      return;
    }
    const { e } = this;
    let text = (m[7] as string).trim();
    const copy = e.asRow.exec(text);
    const from = copy && this.holeRows.get(Number(copy[1]));
    if (copy && !from) { // signale au rang copie
      this.holeLost = true;
      return;
    }
    if (from) {
      this.holeRows.set(id, structuredClone(from));
      return;
    }
    const open = e.newYarnOver.test(text);
    text = text.replace(e.newYarnOver, '');
    for (const [re, to] of e.holeWords) text = text.replace(re, to);
    const motif = /\*\s*(.*?)\s*\*/.exec(text);
    if (motif) {
      text = text.replace(motif[0], '\u0002').replace(/\u0002,?\s*/, '')
        .replace(e.again, (_, n?: string) => (n === undefined ? e.toEnd(motif[1] as string) : e.times(motif[1] as string, n)));
    }
    const at = this.diagnostics.length;
    const body = this.body(text);
    if (this.diagnostics.splice(at).some((x) => x.severity === 'error') || body.items.length === 0) {
      this.holeLost = true;
      this.report('error', 'unparsed-row', this.inTranslation ? `rang « ${s} » non compris` : `rang à traduire : « ${this.original ?? s} »`);
      return;
    }
    const row: Row = { row: body.items };
    if (body.turn) row.turn = true;
    if (this.sideOf(m[5]) !== 'WS') this.joinBand(row.row);
    this.holeRows.set(id, { row, open });
  }

  /** Rangs de la boutonniere, dans l'ordre ; le jete laisse par un rang ouvre le suivant. */
  private hole(): Row[] {
    const out: Row[] = [];
    let open = false;
    for (let i = 1; this.holeRows.has(i); i++) {
      const h = this.holeRows.get(i) as HoleRow;
      out.push(open ? { ...h.row, row: [{ st: 'yo' }, ...h.row.row] } : h.row);
      open = h.open;
    }
    return out;
  }

  /** La bande entiere, une fois les boutonnieres lues. */
  protected bandEnds(): void {
    const { band } = this;
    if (!band) return;
    this.line = band.line;
    if (!band.unit) return;
    const { draft, unit } = band;
    const edge = (draft.piece.beside ?? []).reduce((sum, x) => sum + x.n, 0);
    const per = joins(unit);
    if (per === 0) {
      this.report('error', 'band', 'bande : aucune maille du bord tricotée dans les rangs répétés');
      return;
    }
    const last = draft.spans[draft.spans.length - 1]?.block; // rabattage lu apres la repetition
    const closed = last && !isRepeat(last) && last.row.some((i) => 'st' in i && i.st === 'bo');
    const hole = this.hole();
    const at = this.places(edge - band.left, joins(hole));
    const blocks: RowBlock[] = [];
    let done = 0;
    const upTo = (n: number): void => {
      const times = Math.floor((n - done) / per);
      if (times > 0) blocks.push({ repeat: structuredClone(unit), times });
      done += Math.max(0, times) * per;
    };
    for (const n of at) {
      upTo(n);
      blocks.push(...structuredClone(hole));
      done += joins(hole);
    }
    upTo(edge - band.left);
    if (closed) {
      blocks.push(band.left === 1 ? { row: [{ st: 'bo', until: 1 }, { st: 'jbo' }] } : last);
    }
    draft.spans = blocks.map((block) => ({ block }));
    for (const [row, full] of this.turnedRows(draft)) if (full) delete row.turn; // on tourne toujours
    this.report('warning', 'band', `bande tricotée avec les ${edge} mailles du bord : ${unfoldRows(blocks).length} rangs${
      at.length > 0 ? ` ; ${at.length} boutonnières, après ${at.join(', ')} mailles du bord` : ''}`);
  }

  /** Mailles du bord tricotees avant chaque boutonniere. */
  private places(edge: number, per: number): number[] {
    const wanted = this.holes.count ?? this.band?.holes ?? 0;
    if (wanted === 0) return [];
    const top = this.front?.lastIncrease;
    const { bottom } = this.holes;
    if (this.holeLost || per === 0 || bottom === undefined || (wanted > 1 && (top === undefined || !this.holes.top))) {
      this.report('error', 'buttonholes', `${wanted} boutonnières non placées : à ajouter à la main`);
      return [];
    }
    const step = wanted > 1 ? ((top as number) - bottom) / (wanted - 1) : 0;
    const at = Array.from({ length: wanted }, (_, i) => Math.round(bottom + i * step));
    if ((wanted > 1 && step <= per) || (at[at.length - 1] as number) + per > edge) {
      this.report('error', 'buttonholes', `${wanted} boutonnières ne tiennent pas sur le bord`);
      return [];
    }
    return at;
  }
}

/** Mailles gagnees par un rang ; « jusqu'a » : un point qui garde le compte. */
function gain(items: readonly Item[]): number {
  return items.reduce((sum, i): number => {
    if ('rep' in i) return sum + gain(i.rep) * (i.times ?? 1);
    const d = stitch(i.st);
    return sum + (d && i.until === undefined && !d.closes ? (d.outputs.length - d.consumes) * (i.n ?? 1) : 0);
  }, 0);
}
