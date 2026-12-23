// Pieces reliees entre elles : une piece peut partir de boucles deja tricotees (boucles en attente, montage provisoire,
// fil de recuperation, bords) au lieu d'un montage, et deux suites de boucles peuvent etre assemblees (grafting,
// rabattage a trois aiguilles, couture).
//
// Ordre des boucles prises : tour de la piece vue de l'endroit, dans le sens ou l'on releve des mailles : bord droit de
// bas en haut, haut de droite a gauche, bord gauche de haut en bas, bas de gauche a droite.

import type { Diagnostic } from './diagnostics.ts';
import type { Fabric, StitchNode } from './fabric.ts';
import type { Path } from './path.ts';
import type { Join, Pattern, Source, SourceEdge } from './pattern.ts';

/** Boucles prises sur une piece plus haut dans le patron ; `loops` : boucle ou l'on pique, pour chaque maille. */
export interface Picked {
  piece: number;
  loops: number[];
  /** Vrai si la boucle elle-meme passe sur l'aiguille ; faux si une maille neuve est relevee dedans. */
  open: boolean;
}

/** Prise impossible. */
export class SourceError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

function sts(n: number): string {
  return `${n} maille${n > 1 ? 's' : ''}`;
}

/** Pieces deja tricotees, et boucles deja reprises (une boucle ouverte ne sert qu'une fois). */
export class Workshop {
  readonly fabrics: Fabric[] = [];
  readonly warnings: { code: string; message: string }[] = [];
  private readonly pattern: Pattern;
  private readonly taken = new Set<string>();

  constructor(pattern: Pattern) {
    this.pattern = pattern;
  }

  take(s: SourceEdge): Picked {
    const piece = this.fabrics.findIndex((f) => f.piece === s.of);
    const f = this.fabrics[piece];
    if (!f) throw new SourceError('unknown-piece', `pièce « ${s.of} » absente plus haut dans le patron`);
    if (!f.complete) throw new SourceError('source-incomplete', `la pièce « ${s.of} » a une erreur`);
    switch (s.take) {
      case 'needle': return this.open(s, piece, [...f.live], 'sur l\'aiguille');
      case 'held': return this.open(s, piece, this.group(f, s, 'hold', 'mise en attente'), 'en attente');
      case 'waste-below': return this.open(s, piece, this.group(f, s, 'waste', 'fil de récupération'), 'sous le fil de récupération');
      case 'waste-above': return this.above(s, piece, f);
      case 'cast-on': {
        const method = this.pattern.pieces[piece]?.castOn?.method ?? '';
        if (!/provi/i.test(method)) throw new SourceError('not-provisional', `le montage de « ${s.of} » n'est pas provisoire`);
        return this.open(s, piece, [...f.start].reverse(), 'au montage');
      }
      default: return this.edge(s, piece, f);
    }
  }

  /** Points d'une sorte faits dans un rang, dans l'ordre de l'aiguille ; le rang se devine s'il n'y en a qu'un. */
  private row(f: Fabric, s: SourceEdge, st: string, what: string): StitchNode[] {
    const nodes = f.nodes.filter((n) => n.st === st && (s.row === undefined || n.row === s.row));
    const rows = [...new Set(nodes.map((n) => n.row))];
    if (rows.length === 0) {
      throw new SourceError('no-source', `pas de ${what} dans « ${s.of} »${s.row === undefined ? '' : `, rang ${s.row}`}`);
    }
    if (rows.length > 1) throw new SourceError('ambiguous-row', `${what} aux rangs ${rows.join(', ')} de « ${s.of} » : rang à préciser`);
    return nodes[0]?.side === 'WS' ? nodes.reverse() : nodes;
  }

  private group(f: Fabric, s: SourceEdge, st: string, what: string): number[] {
    return this.row(f, s, st, what).flatMap((n) => [...n.inputs]);
  }

  /** `n` boucles ouvertes a partir de la (`after` + 1)-ieme ; chacune ne se reprend qu'une fois. */
  private open(s: SourceEdge, piece: number, from: readonly number[], where: string): Picked {
    const after = s.after ?? 0;
    if (after + s.n > from.length) {
      throw new SourceError('not-enough-loops', `${sts(s.n)} à reprendre${after > 0 ? ` après ${after}` : ''}, `
        + `il y en a ${from.length} ${where} de « ${s.of} »`);
    }
    const loops = from.slice(after, after + s.n);
    this.claim(loops.map((l) => `${piece}:${l}`), s.of);
    return { piece, loops, open: true };
  }

  private claim(keys: readonly string[], of: string): void {
    const again = keys.filter((k) => this.taken.has(k)).length;
    if (again > 0) throw new SourceError('already-taken', `${sts(again)} de « ${of} » déjà reprise${again > 1 ? 's' : ''} ailleurs`);
    for (const k of keys) this.taken.add(k);
  }

  /**
   * Au-dessus d'un fil de recuperation de n mailles, les pieds des mailles forment n - 1 boucles, decalees d'une
   * demi-maille, et une demie a chaque bout : de n - 1 a n + 1 mailles.
   */
  private above(s: SourceEdge, piece: number, f: Fabric): Picked {
    const feet = this.row(f, s, 'waste', 'fil de récupération').flatMap((n) => [...n.outputs]).reverse();
    if (Math.abs(s.n - feet.length) > 1) {
      throw new SourceError('waste-count', `au-dessus d'un fil de récupération de ${sts(feet.length)}, on reprend `
        + `${feet.length - 1} à ${feet.length + 1} mailles, pas ${s.n}`);
    }
    this.claim(feet.map((l) => `${piece}:^${l}`), s.of);
    return { piece, loops: spread(feet, s.n), open: true };
  }

  /** Mailles relevees le long d'un bord, reparties regulierement. */
  private edge(s: SourceEdge, piece: number, f: Fabric): Picked {
    const [a, b] = s.rows ?? [1, f.rows.length];
    if (b > f.rows.length) throw new SourceError('no-source', `« ${s.of} » n'a que ${f.rows.length} rangs`);
    let loops: number[];
    let what = 'mailles';
    const { cut, cord } = this.pattern.pieces[piece] ?? {};
    if (s.take === 'bottom-edge') {
      loops = s.row === undefined ? [...f.start].reverse() : castOnIn(f, s.row);
      if (loops.length === 0) throw new SourceError('no-source', `pas de mailles montées au rang ${s.row} de « ${s.of} »`);
    } else if (s.take === 'top-edge' && s.bindOffs) loops = stepsAtTop(f, a, b);
    else if (s.take === 'top-edge') {
      const closed = f.nodes.filter((n) => n.st === 'bo' && n.row >= a && n.row <= b);
      const last = Math.max(...closed.map((n) => n.row));
      const row = closed.filter((n) => n.row === last);
      if (row.length === 0) throw new SourceError('no-source', `pas de mailles rabattues dans « ${s.of} »`);
      loops = (row[0]?.side === 'WS' ? row.reverse() : row).flatMap((n) => [...n.inputs]);
    } else {
      if (f.construction === 'round' && cut !== true && cord !== true) {
        throw new SourceError('not-cut', `« ${s.of} » est tricotée en rond : pas de bord sans la couper (« tricot coupé au début du tour »)`);
      }
      loops = sideLoops(f, s.take === 'right-edge' ? 'right-edge' : 'left-edge', a, b, s.inset, s.bindOffs);
      what = 'rangs';
    }
    if (loops.length === 0) throw new SourceError('no-source', `pas de bord à relever sur « ${s.of} »`);
    if (s.after !== undefined) {
      if (s.after + s.n > loops.length) {
        throw new SourceError('not-enough-loops', `${sts(s.n)} à relever après ${s.after}, le bord de « ${s.of} » en a ${loops.length}`);
      }
      return { piece, loops: loops.slice(s.after, s.after + s.n), open: false };
    }
    if (s.n > loops.length) {
      this.warnings.push({ code: 'dense-pickup', message: `${sts(s.n)} relevées sur ${loops.length} ${what} de « ${s.of} » : plus d'une par ${what === 'rangs' ? 'rang' : 'maille'}` });
    }
    return { piece, loops: spread(loops, s.n), open: false };
  }

  /** Assemblages : autant de mailles des deux cotes pour un grafting ou un rabattage a trois aiguilles. */
  joins(): Diagnostic[] {
    const out: Diagnostic[] = [];
    this.pattern.joins?.forEach((j: Join, i) => {
      const report = (severity: Diagnostic['severity'], code: string, message: string, path: Path): void => {
        out.push({ severity, code, message, path });
      };
      if (j.join !== 'sew' && j.a.n !== j.b.n) {
        report('error', 'join-count', `assemblage de ${j.a.n} et ${j.b.n} mailles : il en faut autant des deux côtés`, ['joins', i]);
      }
      for (const side of ['a', 'b'] as const) {
        try {
          const picked = this.take(j[side]);
          if (j.join !== 'sew' && !picked.open) {
            report('error', 'join-closed', 'bord fermé : grafting et rabattage à trois aiguilles demandent des mailles ouvertes', ['joins', i, side]);
          }
        } catch (e) {
          if (!(e instanceof SourceError)) throw e;
          report('error', e.code, e.message, ['joins', i, side]);
        }
        for (const w of this.warnings.splice(0)) if (j.join !== 'sew') report('warning', w.code, w.message, ['joins', i, side]);
      }
    });
    return out;
  }

  /** Mailles mises en attente ou liberees d'un fil de recuperation que rien ne reprend ; rien si une piece est fausse. */
  forgotten(): void {
    if (this.fabrics.some((f) => !f.complete)) return;
    this.fabrics.forEach((f, piece) => {
      const left = new Map<string, { node: StitchNode; n: number; what: string }>();
      const count = (node: StitchNode, key: string, what: string): void => {
        if (this.taken.has(key)) return;
        const id = `${node.row} ${what}`;
        const g = left.get(id) ?? { node, n: 0, what };
        g.n++;
        left.set(id, g);
      };
      for (const n of f.nodes) {
        if (n.st !== 'hold' && n.st !== 'waste') continue;
        count(n, `${piece}:${n.inputs[0]}`, n.st === 'hold' ? 'en attente' : 'sous le fil de récupération');
        if (n.st === 'waste') count(n, `${piece}:^${n.outputs[0]}`, 'au-dessus du fil de récupération');
      }
      for (const { node, n, what } of left.values()) {
        f.diagnostics.push({ severity: 'warning', code: 'loops-forgotten', message: `${sts(n)} ${what} : jamais reprise${n > 1 ? 's' : ''}`,
          path: node.source.path, piece: f.piece, row: node.row });
      }
    });
  }
}

/** Mailles rabattues au debut d'un rang, dans l'ordre du rang. */
function boundFirst(f: Fabric, row: Fabric['rows'][number]): number[] {
  const nodes = row.nodes.map((n) => f.nodes[n] as StitchNode);
  const end = nodes.findIndex((n) => n.st !== 'bo' && n.st !== 'yobo');
  return nodes.slice(0, end < 0 ? nodes.length : end).flatMap((n) => [...n.inputs]);
}

/** Haut en escalier, de droite a gauche : rabats des rangs endroit en montant, puis ceux des rangs envers en descendant. */
function stepsAtTop(f: Fabric, a: number, b: number): number[] {
  const rows = f.rows.slice(a - 1, b);
  return [...rows.filter((r) => r.side === 'RS').flatMap((r) => boundFirst(f, r)),
    ...rows.filter((r) => r.side === 'WS').flatMap((r) => boundFirst(f, r)).reverse()];
}

/** Boucles d'un bord droit ou gauche, du rang `a` au rang `b`, dans l'ordre ou on les releve ; `bindOffs` : rabats compris. */
export function sideLoops(f: Fabric, take: 'right-edge' | 'left-edge', a = 1, b = f.rows.length, inset = 0, bindOffs = false): number[] {
  const loops: number[] = [];
  for (const r of f.rows.slice(a - 1, b)) {
    // le dernier rang d'une piece rabattue est son haut, pas son bord
    if (bindOffs && r.count > 0 && (r.side === 'RS') === (take === 'right-edge')) loops.push(...boundFirst(f, r));
    const l = take === 'right-edge' ? r.needle?.[inset] : r.needle?.[r.needle.length - 1 - inset];
    if (l !== undefined && l !== loops[loops.length - 1]) loops.push(l); // rang raccourci : meme boucle au bord
  }
  return take === 'right-edge' ? loops : loops.reverse();
}

/** Mailles montees au cours d'un rang, de gauche a droite. */
function castOnIn(f: Fabric, row: number): number[] {
  const nodes = f.nodes.filter((n) => n.st === 'co' && n.row === row);
  return (nodes[0]?.side === 'WS' ? nodes : nodes.reverse()).flatMap((n) => [...n.outputs]);
}

/** `n` elements repartis regulierement dans une liste. */
function spread(list: readonly number[], n: number): number[] {
  return Array.from({ length: n }, (_, i) => list[Math.floor(((i + 0.5) * list.length) / n)] as number);
}

export function isEdge(s: Source): s is SourceEdge {
  return s.take !== 'pick-up' && s.take !== 'new';
}

/** Boucles qui se font face dans les assemblages du patron : [piece, boucle] de chaque cote ; les prises fausses manquent. */
export function facing(pattern: Pattern, fabrics: readonly Fabric[]): [[number, number], [number, number]][] {
  const shop = new Workshop(pattern);
  shop.fabrics.push(...fabrics);
  return (pattern.joins ?? []).flatMap((j) => {
    try {
      const [a, b] = [shop.take(j.a), shop.take(j.b)];
      const n = Math.max(a.loops.length, b.loops.length);
      // Les deux bords sont suivis dans le meme sens autour de leur piece : ils se font face a rebours
      const [from, to] = [spread(a.loops, n), spread([...b.loops].reverse(), n)];
      return from.map((l, i): [[number, number], [number, number]] => [[a.piece, l], [b.piece, to[i]!]]);
    } catch (e) {
      if (!(e instanceof SourceError)) throw e;
      return [];
    }
  });
}
