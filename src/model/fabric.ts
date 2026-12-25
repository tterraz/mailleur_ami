// Graphe de mailles : un patron verifie est « tricote » rang par rang sur une aiguille simulee.
// Chaque point devient un noeud qui consomme des boucles de l'aiguille et en produit de nouvelles ; le
// controle des comptes en decoule (manque de mailles, mailles non tricotees, compte annonce faux).
//
// Aiguille : boucles vivantes rangees dans le sens du travail sur l'endroit (indice 0 = premiere maille
// d'un rang endroit, c'est-a-dire la plus a droite vue de l'endroit). Un rang endroit consomme vers les
// indices croissants, un rang envers vers les indices decroissants, a partir du curseur.

import type { TwoYarns } from './double.ts';
import { workBack } from './intarsia.ts';
import { SourceError, Workshop, isEdge } from './assembly.ts';
import type { Diagnostic } from './diagnostics.ts';
import type { Path } from './path.ts';
import { isItemRepeat, isRepeat } from './pattern.ts';
import type { Before, Item, Pattern, Piece, Row, RowBlock, Side } from './pattern.ts';
import { stitch } from './stitches.ts';
import type { LoopKind, Lean, Output, StitchDef } from './stitches.ts';

/**
 * Origine d'un noeud ou d'un rang dans le patron : chemin JSON et rangs des repetitions englobantes. Les noeuds d'un
 * meme passage sur un point (« 3 m. end. ») partagent le meme objet `path`.
 */
export interface SourceRef {
  path: Path;
  iter: readonly number[];
}

export interface Loop {
  id: number;
  /** Noeud (point) qui a produit la boucle. */
  node: number;
  /** Boucles parentes (traversees ou portees). */
  from: readonly number[];
  kind: LoopKind;
  twisted?: boolean;
  /** Maille double : la boucle parente est lachee, et la maille passe dans celle d'en dessous. */
  below?: boolean;
  lean?: Lean;
  cross?: 'front' | 'back';
  yarnSide?: 'front' | 'back';
  yarn?: string;
  /** Depart d'une piece sur une autre : piece et boucle reprise, ou piquee pour relever une maille. */
  origin?: { piece: number; loop: number };
}

export interface StitchNode {
  id: number;
  /** Point ; au depart d'une piece : « co », « pu » ou « take » (boucle reprise d'une autre piece). */
  st: string;
  /** 0 = montage. */
  row: number;
  side: Side;
  /** Boucles consommees, dans l'ordre du travail. */
  inputs: readonly number[];
  /** Boucles produites, dans l'ordre du travail. */
  outputs: readonly number[];
  /** Fil d'un jete rabattu, qui n'a pas de boucle pour le porter. */
  yarn?: string;
  source: SourceRef;
}

export interface RowRecord {
  number: number;
  side: Side;
  nodes: readonly number[];
  /** Mailles sur l'aiguille a la fin du rang. */
  count: number;
  turned: boolean;
  /** Tour tricote avec le montage ; ouvrage retourne apres lui. */
  hem?: true;
  reversed?: true;
  /** Rang raccourci en rond qui passe le debut du tour : nombre de points faits avant lui. */
  crossed?: number;
  source: SourceRef;
  /** Boucles de l'aiguille apres le rang, dans l'ordre de l'aiguille ; absent si le calcul s'est arrete dans le rang. */
  needle?: readonly number[];
  /** Marqueurs apres le rang : intervalles de l'aiguille (0 : avant la premiere boucle) ; absent sans marqueur. */
  marks?: readonly number[];
  /** Tour d'intarsia tricote au retour, sur l'envers et a rebours (`workBack`) ; ses points restent ceux vus de l'endroit. */
  back?: true;
}

export interface Fabric {
  piece: string;
  construction: Piece['construction'];
  /** Couleurs en intarsia. */
  intarsia?: true;
  /** Tricot double : fil principal, puis l'autre. */
  double?: TwoYarns;
  loops: Loop[];
  nodes: StitchNode[];
  castOn: readonly number[];
  /** Boucles du montage dans l'ordre de l'aiguille, avant le premier rang. */
  start: readonly number[];
  /** Mailles du bord prises a cote (`Piece.beside`), dans l'ordre ou elles sont tricotees. */
  beside: readonly number[];
  rows: RowRecord[];
  /** Boucles vivantes a la fin, dans l'ordre de l'aiguille. */
  live: readonly number[];
  /** Marqueurs restes sur l'aiguille : nombre de boucles de `live` avant chacun. */
  markers: readonly number[];
  /** Faux si le calcul s'est arrete sur une erreur de structure. */
  complete: boolean;
  diagnostics: Diagnostic[];
}

class Halt {}

const SIDE_FR: Record<Side, string> = { RS: 'endroit', WS: 'envers' };

function plural(n: number, word: string): string {
  return `${n} ${word}${n > 1 ? 's' : ''}`;
}

/** Mailles consommees par une repetition de ces points ; undefined si elle contient un « until ». */
export function consumption(items: readonly Item[]): number | undefined {
  let total = 0;
  for (const it of items) {
    if (isItemRepeat(it)) {
      if (it.times === undefined) return undefined;
      const c = consumption(it.rep);
      if (c === undefined) return undefined;
      total += c * it.times;
    } else {
      if (it.until !== undefined) return undefined;
      total += (stitch(it.st)?.consumes ?? 0) * (it.n ?? 1);
    }
  }
  return total;
}

class Knitter {
  readonly piece: Piece;
  readonly fabric: Fabric;
  needle: number[] = [];
  cursor = 0;
  dir: 1 | -1 = 1;
  rowNumber = 0;
  // Rang en cours : son depart, et ou il en est
  start = 0;
  pos = 0;
  out: number[] = [];
  rowNodes: number[] = [];
  rowPath: Path = [];
  /** Par sens de travail : premiere boucle laissee au dernier tournant (le « trou » d'un talon). */
  gaps = new Map<1 | -1, number>();
  /** Marqueurs : indices des intervalles de l'aiguille (0 = avant la premiere boucle, length = apres la derniere). */
  markers: number[] = [];
  /** Marqueurs passes ou poses dans le rang en cours : nombre de boucles produites avant eux. */
  rowMarks: number[] = [];
  /** Rang raccourci d'un tricot en rond qui a passe le debut du tour : boucles et points faits avant lui, et sa limite. */
  crossed: { out: number; nodes: number; start: number } | undefined;
  /** Vrai si le rang en cours peut le passer. */
  short = false;
  /** Mailles du bord deja tricotees. */
  joined = 0;

  constructor(piece: Piece) {
    this.piece = piece;
    this.fabric = {
      piece: piece.name, construction: piece.construction, loops: [], nodes: [], castOn: [], start: [], beside: [], rows: [],
      live: [], markers: [], complete: true, diagnostics: [], ...(piece.intarsia ? { intarsia: true } : {}),
      ...(piece.double !== undefined && piece.yarn !== undefined ? { double: [piece.yarn, piece.double] } : {}),
    };
  }

  report(severity: Diagnostic['severity'], code: string, message: string, path: Path): void {
    const d: Diagnostic = { severity, code, message, path, piece: this.piece.name };
    if (this.rowNumber > 0) d.row = this.rowNumber;
    this.fabric.diagnostics.push(d);
  }

  fatal(code: string, message: string, path: Path): never {
    this.report('error', code, message, path);
    throw new Halt();
  }

  side(): Side {
    return this.dir === 1 ? 'RS' : 'WS';
  }

  remaining(before?: Before, path: Path = []): number {
    if (before === 'marker') {
      const ahead = this.markers.filter((g) => (this.dir === 1 ? g >= this.pos : g <= this.pos));
      if (ahead.length === 0) {
        if (this.markers.length > 0 && this.crosses()) return this.beyond(this.dir === 1 ? Math.min(...this.markers) : Math.max(...this.markers));
        this.fatal('no-marker', 'pas de marqueur devant dans ce sens', path);
      }
      return this.dir === 1 ? Math.min(...ahead) - this.pos : this.pos - Math.max(...ahead);
    }
    if (before === 'gap') {
      const g = this.gaps.get(this.dir);
      const at = g === undefined ? -1 : this.needle.indexOf(g);
      const n = this.dir === 1 ? at - this.pos : this.pos - at - 1;
      if (at >= 0 && n < 0 && this.crosses()) return this.beyond(this.dir === 1 ? at : at + 1);
      if (at < 0 || n < 0) this.fatal('no-gap', 'pas de trou de tournant devant dans ce sens', path);
      return n;
    }
    if (this.crossed) return Math.abs(this.crossed.start - this.pos);
    return this.dir === 1 ? this.needle.length - this.pos : this.pos;
  }

  /** Vrai si le rang en cours peut encore passer le debut du tour. */
  crosses(): boolean {
    return this.short && !this.crossed;
  }

  /** Mailles jusqu'a l'intervalle `at` de l'aiguille, de l'autre cote du debut du tour. */
  beyond(at: number): number {
    return this.dir === 1 ? this.needle.length - this.pos + at : this.pos + this.needle.length - at;
  }

  /** Rang raccourci en rond, arrive au debut du tour avec des mailles encore a tricoter : il continue de l'autre cote. */
  cross(): void {
    const { start, dir, needle } = this;
    if (!this.crosses() || this.pos !== (dir === 1 ? needle.length : 0)) return;
    this.crossed = { out: this.out.length, nodes: this.rowNodes.length, start };
    this.pos = dir === 1 ? 0 : needle.length;
  }

  /** Fait passer sur l'aiguille droite le marqueur qui se trouve devant la prochaine boucle ; rend false sans marqueur. */
  passMarker(lost = false): boolean {
    const i = this.markers.indexOf(this.pos);
    if (i < 0) return false;
    this.markers.splice(i, 1);
    if (!lost) this.rowMarks.push(this.out.length);
    return true;
  }

  marker(id: string, path: Path): void {
    if (id === 'pm') {
      this.rowMarks.push(this.out.length);
    } else if (id === 'sm') {
      if (!this.rowMarks.includes(this.out.length) && !this.passMarker()) {
        this.report('warning', 'no-marker', 'pas de marqueur à glisser ici', path);
      }
    } else {
      // celui qui attend devant d'abord : apres des mailles mises en attente, le precedent est au meme endroit
      const i = this.rowMarks.indexOf(this.out.length);
      if (this.passMarker(true)) return;
      if (i >= 0) this.rowMarks.splice(i, 1);
      else this.report('warning', 'no-marker', 'pas de marqueur à retirer ici', path);
    }
  }

  /** `held` : maille mise en attente a la suite d'une autre ; un marqueur entre elles quitte l'aiguille. */
  take(held = false): number {
    this.passMarker(held);
    const id = this.dir === 1 ? this.needle[this.pos++] : this.needle[--this.pos];
    return id as number;
  }

  newLoop(node: number, o: Output, inputs: readonly number[], yarn: string | undefined): number {
    const { from: idx, ...rest } = o;
    const from = idx.map((i) => inputs[i] as number);
    const loop: Loop = { id: this.fabric.loops.length, node, from, ...rest };
    // Une maille glissee est la meme boucle, allongee : elle garde son fil.
    const y = o.kind === 'slip' ? this.fabric.loops[from[0] as number]?.yarn : yarn;
    if (y !== undefined) loop.yarn = y;
    this.fabric.loops.push(loop);
    return loop.id;
  }

  work(d: StitchDef, yarn: string | undefined, source: SourceRef): number[] {
    if (d.consumes > 0) this.cross();
    const left = this.remaining();
    if (left < d.consumes) {
      this.fatal('not-enough-loops',
        `« ${d.fr.abbr} » demande ${plural(d.consumes, 'maille')}, il n'en reste que ${left} dans le rang`,
        source.path);
    }
    const edge = this.fabric.beside.slice(this.joined, this.joined + (d.beside ?? 0));
    if (edge.length < (d.beside ?? 0)) {
      this.fatal('no-edge-loops', `« ${d.fr.abbr} » : plus de maille du bord à tricoter (${this.fabric.beside.length} au départ)`, source.path);
    }
    this.joined += edge.length;
    const held = d.id === 'hold' && this.fabric.nodes[this.rowNodes[this.rowNodes.length - 1] ?? -1]?.st === 'hold';
    const inputs = [...Array.from({ length: d.consumes }, () => this.take(held)), ...edge];
    const id = this.fabric.nodes.length;
    const first = this.fabric.loops[inputs[0] ?? -1];
    if (d.outputs[0]?.below && first?.kind === 'castOn' && !first.origin) {
      this.fatal('nothing-below', `« ${d.fr.abbr} » au-dessus d'une maille montée : il n'y a pas de maille en dessous`, source.path);
    }
    const outputs = d.outputs.map((o) => this.newLoop(id, o, inputs, yarn));
    this.fabric.nodes.push({ id, st: d.id, row: this.rowNumber, side: this.side(), inputs, outputs, ...(d.closes && yarn !== undefined ? { yarn } : {}), source });
    this.rowNodes.push(id);
    this.out.push(...outputs);
    return outputs;
  }

  /** Nombre de passages d'une repetition « until » ; erreur si elle ne tombe pas juste. */
  passes(per: number | undefined, until: number, what: string, path: Path, before?: Before): number {
    if (per === undefined) this.fatal('nested-until', `${what} : « until » dans une répétition « until »`, path);
    if (per === 0) this.fatal('empty-repeat', `${what} ne consomme aucune maille : « until » impossible`, path);
    const left = this.remaining(before, path);
    const span = left - until;
    if (span < 0) {
      this.fatal('until-past', `${what} jusqu'à ${plural(until, 'maille')} ${before === 'gap' ? 'du trou' : before === 'marker' ? 'du marqueur' : 'de la fin'}, `
        + `il n'en reste que ${left}`, path);
    }
    if (span % per !== 0) {
      this.fatal('repeat-uneven', `${what} de ${plural(per, 'maille')} sur ${span} : il reste `
        + `${plural(span % per, 'maille')} (${Math.floor(span / per)} répétitions complètes)`, path);
    }
    return span / per;
  }

  items(list: readonly Item[], path: Path, iter: readonly number[], yarn: string | undefined): void {
    list.forEach((it, i) => this.item(it, [...path, i], iter, yarn));
  }

  item(it: Item, path: Path, iter: readonly number[], yarn: string | undefined): void {
    if (isItemRepeat(it)) {
      const times = it.until === undefined ? (it.times ?? 1)
        : this.passes(consumption(it.rep), it.until, 'la répétition', path, it.before);
      for (let t = 0; t < times; t++) this.items(it.rep, [...path, 'rep'], [...iter, t], yarn);
      return;
    }
    const d = stitch(it.st);
    if (!d) this.fatal('unknown-stitch', `point inconnu « ${it.st} »`, path);
    if (d.category === 'marker') {
      this.marker(d.id, path);
      return;
    }
    const times = it.until === undefined ? (it.n ?? 1)
      : this.passes(d.consumes, it.until, `« ${d.fr.abbr} »`, path, it.before);
    const y = it.yarn ?? yarn;
    for (let t = 0; t < times; t++) this.work(d, y, { path, iter });
  }

  row(r: Row, path: Path, iter: readonly number[]): void {
    this.rowNumber++;
    const side = this.side();
    if (r.side !== undefined && r.side !== side) {
      this.report('warning', 'side', `le patron annonce un rang ${SIDE_FR[r.side]}, le calcul donne `
        + `l'${SIDE_FR[side]}`, [...path, 'side']);
    }
    if ((r.hem || r.reversed) && this.piece.construction !== 'round') this.report('error', 'hem-flat', 'bord replié ou ouvrage retourné : seulement pour une pièce en rond', path);
    const cast = this.fabric.castOn.length;
    if (r.hem && cast !== this.needle.length) this.report('error', 'hem-count', `bord replié : ${this.needle.length} mailles sur l'aiguille pour ${cast} au montage`, path);
    const start = this.cursor;
    this.pos = this.start = start;
    this.crossed = undefined;
    this.short = r.turn === true && this.piece.construction === 'round';
    this.out = [];
    this.rowNodes = [];
    this.rowMarks = [];
    const source = { path, iter };
    const record = (done = true): void => {
      const rec: RowRecord = { number: this.rowNumber, side, nodes: this.rowNodes, count: this.needle.length,
        turned: r.turn === true, ...(r.hem ? { hem: true } : {}), ...(r.reversed ? { reversed: true } : {}), source };
      if (done) rec.needle = this.needle;
      if (done && this.markers.length > 0) rec.marks = [...new Set(this.markers)].sort((a, b) => a - b);
      if (this.crossed) rec.crossed = this.crossed.nodes;
      this.fabric.rows.push(rec);
    };
    try {
      this.items(r.row, [...path, 'row'], iter, r.yarn ?? this.piece.yarn);
    } catch (e) {
      if (e instanceof Halt) record(false);
      throw e;
    }
    const n = this.needle;
    const made = this.out.length;
    const crossed = this.crossed as Knitter['crossed'];
    if (crossed) this.twoEnds(start, crossed.out);
    else if (this.dir === 1) {
      const delta = made - (this.pos - start);
      this.markers = [...this.markers.map((g) => (g >= this.pos ? g + delta : g)), ...this.rowMarks.map((k) => start + k)];
      this.needle = [...n.slice(0, start), ...this.out, ...n.slice(this.pos)];
      this.cursor = start + made;
    } else {
      const delta = made - (start - this.pos);
      this.markers = [...this.markers.map((g) => (g > start ? g + delta : g)),
        ...this.rowMarks.map((k) => this.pos + made - k)];
      this.needle = [...n.slice(0, this.pos), ...this.out.reverse(), ...n.slice(start)];
      this.cursor = this.pos;
    }
    record();
    const left = this.dir === 1 ? this.needle.length - this.cursor : this.cursor;
    if (r.turn === true) {
      const g = this.dir === 1 ? this.needle[this.cursor] : this.needle[this.cursor - 1];
      if (g === undefined) this.gaps.delete(this.dir);
      else this.gaps.set(this.dir, g);
    }
    if (left > 0 && r.turn !== true) {
      this.fatal('loops-left', `${plural(left, 'maille')} non tricotée${left > 1 ? 's' : ''} en fin de rang `
        + '(rang raccourci : « turn »)', path);
    }
    if (r.count !== undefined && r.count !== this.needle.length) {
      this.report('error', 'count', `le patron annonce ${plural(r.count, 'maille')}, le calcul en donne `
        + `${this.needle.length}`, [...path, 'count']);
    }
    if (this.piece.construction === 'round' && this.dir === 1 && r.turn !== true) {
      this.cursor = 0; // tour suivant
    } else {
      this.dir = this.dir === 1 ? -1 : 1; // on tourne le travail
    }
  }

  /** Rang qui a passe le debut du tour : ses `k` premieres boucles a un bout de l'aiguille, les autres a l'autre bout. */
  private twoEnds(start: number, k: number): void {
    const [near, far] = [this.out.slice(0, k), this.out.slice(k)];
    const right = this.dir === 1;
    const [lo, hi] = right ? [this.pos, start] : [start, this.pos];
    const [first, last] = right ? [far, near] : [near.reverse(), far.reverse()];
    const total = first.length + hi - lo + last.length;
    const at = (m: number): number => (right ? (m <= k ? total - last.length + m : m - k) : m <= k ? first.length - m : total - (m - k));
    this.markers = [...this.markers.filter((g) => g >= lo && g <= hi).map((g) => g - lo + first.length), ...this.rowMarks.map(at)];
    this.needle = [...first, ...this.needle.slice(lo, hi), ...last];
    this.cursor = right ? first.length : total - last.length;
  }

  blocks(list: readonly RowBlock[], path: Path, iter: readonly number[]): void {
    list.forEach((b, i) => {
      if (isRepeat(b)) {
        for (let t = 0; t < b.times; t++) this.blocks(b.repeat, [...path, i, 'repeat'], [...iter, t]);
      } else {
        this.row(b, [...path, i], iter);
      }
    });
  }

  castOn(path: Path): void {
    const cast = this.piece.castOn;
    if (!cast) return;
    const co = stitch('co') as StitchDef;
    const yarn = cast.yarn ?? this.piece.yarn;
    const source = { path: [...path, 'castOn'], iter: [] };
    const loops: number[] = [];
    const nodes: number[] = [];
    for (let i = 0; i < cast.n; i++) {
      const id = this.fabric.nodes.length;
      const out = this.newLoop(id, co.outputs[0] as Output, [], yarn);
      this.fabric.nodes.push({ id, st: 'co', row: 0, side: 'RS', inputs: [], outputs: [out], source });
      loops.push(out);
      nodes.push(id);
    }
    this.fabric.castOn = nodes;
    // La derniere maille montee est la premiere tricotee : a plat, premier rang endroit, elle va a l'indice 0.
    const flat = this.piece.construction === 'flat';
    const ws = flat && this.piece.firstSide === 'WS';
    this.begin(flat && !ws ? loops.reverse() : loops);
  }

  /** Premier rang : boucles sur l'aiguille, curseur du cote ou il commence. */
  begin(needle: number[]): void {
    const ws = this.piece.construction === 'flat' && this.piece.firstSide === 'WS';
    this.needle = needle;
    this.fabric.start = [...needle];
    this.dir = ws ? -1 : 1;
    this.cursor = ws ? needle.length : 0;
  }

  /** Boucles prises sur d'autres pieces, au depart (`start`) ou a cote (`beside`). */
  gather(path: Path, key: 'start' | 'beside', shop: Workshop): { loops: number[]; markers: number[] } {
    const taken: number[] = [];
    const markers: number[] = [];
    this.piece[key]?.forEach((s, i) => {
      const source = { path: [...path, key, i], iter: [] };
      const add = (st: string, loop: Omit<Loop, 'id' | 'node' | 'from'>): void => {
        const id = this.fabric.nodes.length;
        this.fabric.loops.push({ id: this.fabric.loops.length, node: id, from: [], ...loop });
        const out = this.fabric.loops.length - 1;
        this.fabric.nodes.push({ id, st, row: 0, side: 'RS', inputs: [], outputs: [out], source });
        taken.push(out);
      };
      const own = this.piece.yarn === undefined ? {} : { yarn: this.piece.yarn };
      if (!isEdge(s)) {
        for (let k = 0; k < s.n; k++) add(s.take === 'new' ? 'co' : 'pu', { kind: s.take === 'new' ? 'castOn' : 'pickup', ...own });
        return;
      }
      try {
        const { piece, loops, open } = shop.take(s);
        // Bordure partie d'un bout de la meme aiguille : elle prend d'abord les mailles les plus proches d'elle.
        const back = key === 'beside' && s.take === 'needle'
          && this.piece.start?.some((x) => x.take === 'needle' && x.of === s.of && (x.after ?? 0) >= (s.after ?? 0) + s.n) === true;
        const from = back ? [...loops].reverse() : loops;
        if (s.take === 'needle') {
          // Les marqueurs entre deux mailles reprises restent sur l'aiguille
          const first = s.after ?? 0;
          for (const g of shop.fabrics[piece]?.markers ?? []) if (g > first && g < first + s.n) markers.push(taken.length + g - first);
        }
        for (const loop of from) {
          const old = shop.fabrics[piece]?.loops[loop];
          const kept = old?.yarn === undefined ? {} : { yarn: old.yarn };
          add(open ? 'take' : 'pu', { kind: open ? (old?.kind ?? 'knit') : 'pickup', origin: { piece, loop }, ...(open ? kept : own) });
        }
      } catch (e) {
        if (!(e instanceof SourceError)) throw e;
        this.fatal(e.code, e.message, source.path);
      }
      for (const w of shop.warnings.splice(0)) this.report('warning', w.code, w.message, source.path);
    });
    return { loops: taken, markers };
  }

  /** Depart sur des boucles d'autres pieces. */
  startOn(path: Path, shop: Workshop): void {
    const { loops, markers } = this.gather(path, 'start', shop);
    this.fabric.castOn = this.fabric.nodes.map((n) => n.id);
    this.begin(loops);
    this.markers = markers;
  }

  run(path: Path, shop: Workshop): Fabric {
    try {
      if (this.piece.start) this.startOn(path, shop);
      else this.castOn(path);
      if (this.piece.beside) this.fabric.beside = this.gather(path, 'beside', shop).loops;
      this.blocks(this.piece.rows, [...path, 'rows'], []);
      const left = this.fabric.beside.length - this.joined;
      if (left > 0) this.report('warning', 'edge-left', `${plural(left, 'maille')} du bord jamais tricotée${left > 1 ? 's' : ''}`, [...path, 'beside']);
    } catch (e) {
      if (!(e instanceof Halt)) throw e;
      this.fabric.complete = false;
    }
    this.fabric.live = this.needle;
    this.fabric.markers = this.markers;
    workBack(this.fabric);
    return this.fabric;
  }
}

/** Pieces tricotees et controle des assemblages. */
export interface Assembly {
  fabrics: Fabric[];
  /** Diagnostics des assemblages ; ceux des pieces sont dans chaque `Fabric`. */
  joins: Diagnostic[];
}

/** Tricote les pieces d'un patron verifie (parsePattern) l'une apres l'autre, puis les assemble. */
export function assemble(p: Pattern): Assembly {
  const shop = new Workshop(p);
  p.pieces.forEach((piece, i) => shop.fabrics.push(new Knitter(piece).run(['pieces', i], shop)));
  const joins = shop.joins();
  shop.forgotten();
  return { fabrics: shop.fabrics, joins };
}

export function knitPattern(p: Pattern): Fabric[] {
  return assemble(p).fabrics;
}

/** Une piece du patron, tricotee apres celles dont elle part. */
export function knitPiece(p: Pattern, index: number): Fabric {
  const { joins: _, ...rest } = p;
  return assemble({ ...rest, pieces: p.pieces.slice(0, index + 1) }).fabrics[index] as Fabric;
}
