// Modification des points d'un rang. Chaque liste de points touchee est ouverte en mailles une a une (`Element`),
// transformee, puis refermee. Une modification garde le nombre de mailles prises au rang d'en dessous, sauf
// `removeStitches` et `duplicateStitches`, qui retirent ou ajoutent des colonnes.

import { behind, getAt, isItemRepeat, knitPiece, ownFaces, pairOf, pathKey, setAt, stitch } from '../model/index.ts';
import type { Fabric, Item, ItemRepeat, Path, Pattern, Row, Side, StitchItem } from '../model/index.ts';
import { EditRefused } from './refused.ts';
import { consumedBy, related, slotsOf } from './slots.ts';
import type { Slots } from './slots.ts';

/** Une maille : point et fil propre. */
export interface Unit {
  st: string;
  yarn?: string;
}

type Element =
  | { kind: 'unit'; unit: Unit; marked: boolean }
  | { kind: 'open'; item: StitchItem; until: number; marked: boolean }
  | { kind: 'rep'; item: ItemRepeat; marked: false }
  | { kind: 'other'; item: Item; marked: false };

type Transform = (elements: Element[]) => Element[];

export function consumes(st: string): number {
  return stitch(st)?.consumes ?? 0;
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n > 1 ? 's' : ''}`;
}

function unit(st: string, yarn: string | undefined): Unit {
  return yarn === undefined ? { st } : { st, yarn };
}

/** Mailles d'un point ouvert, celles des places visees marquees. */
function expand(it: StitchItem, slots: Slots): Element[] {
  const make = (marked: boolean): Element => ({ kind: 'unit', unit: unit(it.st, it.yarn), marked });
  if (it.until === undefined) return Array.from({ length: it.n ?? 1 }, (_, i) => make(slots.offsets.has(i)));
  if (slots.all) return [{ kind: 'open', item: it, until: it.until, marked: true }];
  const units = Array.from({ length: Math.max(...slots.offsets) + 1 }, (_, i) => make(slots.offsets.has(i)));
  const after = slots.from === 'end' ? units.length * consumes(it.st) : 0;
  const open: Element = { kind: 'open', item: it, until: it.until + after, marked: false };
  return slots.from === 'start' ? [...units, open] : [open, ...units.reverse()];
}

/** Referme une liste : mailles voisines identiques regroupees, « 2 m. end., m. end. jusqu'a la fin » en un seul point. */
function close(elements: readonly Element[]): Item[] {
  const out: Item[] = [];
  for (const e of elements) {
    let it: Item;
    if (e.kind === 'unit') it = { st: e.unit.st, n: 1, ...(e.unit.yarn === undefined ? {} : { yarn: e.unit.yarn }) };
    else if (e.kind === 'open') it = { ...e.item, until: e.until };
    else it = e.item;
    const last = out[out.length - 1];
    const joined = last && join(last, it);
    if (joined) out[out.length - 1] = joined;
    else out.push(it);
  }
  return out.map((it) => {
    if (isItemRepeat(it) || it.n !== 1) return it;
    const { n: _, ...one } = it;
    return one;
  });
}

function join(a: Item, b: Item): StitchItem | undefined {
  if (isItemRepeat(a) || isItemRepeat(b) || a.st !== b.st || a.yarn !== b.yarn) return undefined;
  if (a.before !== undefined || b.before !== undefined || stitch(a.st)?.category === 'marker') return undefined;
  if (a.until === undefined && b.until === undefined) return { ...a, n: (a.n ?? 1) + (b.n ?? 1) };
  if (consumes(a.st) === 0) return undefined;
  if (b.until !== undefined) return b;
  const until = (a.until as number) - (b.n ?? 1) * consumes(b.st);
  return until < 0 ? undefined : { ...a, until };
}

interface Rewrite {
  slots: ReadonlyMap<string, Slots>;
  transform: Transform;
  /** Colonnes retirees (-1) ou ajoutees (+1) : les « jusqu'a » places avant suivent. */
  columns: -1 | 0 | 1;
}

/** Reecrit une liste de points ; `delta` : mailles prises en plus au rang d'en dessous. */
function rewrite(list: readonly Item[], path: Path, how: Rewrite): { items: Item[]; delta: number } | undefined {
  let touched = false;
  const elements: (Element & { delta: number })[] = list.flatMap((it, i): (Element & { delta: number })[] => {
    const at = [...path, i];
    if (isItemRepeat(it)) {
      const inner = rewrite(it.rep, [...at, 'rep'], how);
      if (inner) touched = true;
      if (inner && inner.items.length === 0) return [];
      const item = inner ? { ...it, rep: inner.items } : it;
      return [{ kind: 'rep', item, marked: false, delta: (inner?.delta ?? 0) * (it.times ?? 0) }];
    }
    const s = how.slots.get(pathKey(at));
    if (!s) return [{ kind: 'other', item: it, marked: false, delta: 0 }];
    touched = true;
    return expand(it, s).map((e) => ({ ...e, delta: e.marked && e.kind === 'unit' ? how.columns * consumes(e.unit.st) : 0 }));
  });
  if (!touched) return undefined;
  let delta = 0;
  for (const e of [...elements].reverse()) {
    if (delta !== 0 && e.kind === 'open' && e.item.before === undefined) e.until += delta;
    if (delta !== 0 && (e.kind === 'rep' || e.kind === 'other') && e.item.until !== undefined && e.item.before === undefined) {
      e.item = { ...e.item, until: e.item.until + delta } as ItemRepeat;
    }
    delta += e.delta;
  }
  return { items: close(how.transform(elements)), delta };
}

/** Applique `run` a chaque suite de mailles marquees voisines. */
function eachRun(run: (marked: Element[]) => Element[]): Transform {
  return (elements) => {
    const out: Element[] = [];
    let cur: Element[] = [];
    const flush = (): void => {
      if (cur.length > 0) out.push(...run(cur));
      cur = [];
    };
    for (const e of elements) {
      if (e.marked) cur.push(e);
      else {
        flush();
        out.push(e);
      }
    }
    flush();
    return out;
  };
}

/** Chemin du rang (`…/rows/3`) qui contient un point. */
export function rowPath(path: Path): Path {
  return path.slice(0, path.indexOf('row'));
}

/** Reecrit chaque rang touche ; `transform` recoit le cote ou il est tricote (premier passage choisi). */
function rewriteRows(p: Pattern, f: Fabric, nodes: ReadonlySet<number>, columns: -1 | 0 | 1,
  transform: (side: Side, row: Row) => Transform): Pattern {
  const slots = slotsOf(p, f, nodes);
  if (slots.size === 0) throw new EditRefused('Choisir d\'abord des mailles du diagramme ou du texte.');
  const rows = new Map<string, { path: Path; side: Side }>();
  for (const id of nodes) {
    const n = f.nodes[id];
    if (!n || n.row === 0) continue;
    const path = rowPath(n.source.path);
    if (!rows.has(pathKey(path))) rows.set(pathKey(path), { path, side: n.side });
  }
  let out = p;
  for (const { path, side } of rows.values()) {
    const row = getAt(p, path) as Row;
    const r = rewrite(row.row, [...path, 'row'], { slots, columns, transform: transform(side, row) });
    if (!r) continue;
    if (r.items.length === 0) throw new EditRefused('Le rang serait vide : choisir le rang entier pour le supprimer.');
    out = setAt(out, path, { ...row, row: r.items });
  }
  return out;
}

/** Point a tricoter d'un cote donne pour l'aspect `symbol` vu de l'endroit (figure du diagramme). */
export function stitchFor(symbol: string, side: Side): string {
  return side === 'WS' ? (stitch(symbol)?.wsEquivalent ?? symbol) : symbol;
}

/**
 * Remplace les mailles par le point dessine `symbol` : autant qu'il en faut pour prendre les memes mailles au rang
 * d'en dessous (2 m. end. → 1 k2tog, 1 k2tog → 2 m. end.). Un point qui n'en prend aucune (jete) est insere avant.
 */
export function replaceStitches(p: Pattern, f: Fabric, nodes: ReadonlySet<number>, symbol: string): Pattern {
  return rewriteRows(p, f, nodes, 0, (side) => {
    const st = stitchFor(symbol, side);
    const c = consumes(st);
    const name = stitch(st)?.fr.abbr ?? st;
    return eachRun((run) => {
      const taken = run.reduce((s, e) => s + (e.kind === 'unit' ? consumes(e.unit.st) : 0), 0);
      const open = run.findIndex((e) => e.kind === 'open');
      const first = run[0];
      const yarn = first?.kind === 'unit' ? first.unit.yarn : first?.kind === 'open' ? first.item.yarn : undefined;
      const one = (): Element => ({ kind: 'unit', unit: unit(st, yarn), marked: true });
      if (c === 0) return taken === 0 && open < 0 ? run.map(one) : [one(), ...run];
      if (open >= 0) {
        const e = run[open] as Element & { kind: 'open' };
        const after = run.slice(open + 1).reduce((s, x) => s + (x.kind === 'unit' ? consumes(x.unit.st) : 0), 0);
        const { yarn: _, ...item } = e.item;
        return [{ ...e, item: { ...item, st, ...(yarn === undefined ? {} : { yarn }) }, until: e.until - after }];
      }
      if (taken === 0) throw new EditRefused('Un jeté ou une augmentation ne prend aucune maille du rang d\'en dessous : le supprimer.');
      if (taken % c !== 0) {
        throw new EditRefused(`« ${name} » se tricote sur ${plural(c, 'maille')} : la sélection en couvre ${taken}.`);
      }
      return Array.from({ length: taken / c }, one);
    });
  });
}

/**
 * Change le fil des mailles ; `yarn` absent : celui de la piece, meme dans un rang de rayure. Dans un tricot double dont chaque face a
 * son motif, le dos ne change pas.
 */
export function recolorStitches(p: Pattern, f: Fabric, nodes: ReadonlySet<number>, yarn: string | undefined): Pattern {
  const main = p.pieces[f.rows[0]?.source.path[1] as number]?.yarn;
  const two = ownFaces(f) ? f.double : undefined;
  return rewriteRows(p, f, nodes, 0, (_side, row) => eachRun((run) => run.map((e) => {
    if (e.kind !== 'unit' && e.kind !== 'open') return e;
    const usual = row.yarn ?? main;
    const now = (e.kind === 'unit' ? e.unit.yarn : e.item.yarn) ?? usual;
    const wanted = two ? pairOf(yarn ?? two[0], behind(two, now)) : yarn ?? main;
    const own = wanted === usual ? undefined : wanted;
    if (e.kind === 'unit') return { ...e, unit: unit(e.unit.st, own) };
    const { yarn: _, ...item } = e.item;
    return { ...e, item: own === undefined ? item : { ...item, yarn: own } };
  })));
}

/** Remplace les mailles de chaque rang par une suite donnee qui prend les memes mailles au rang d'en dessous. */
export function substituteStitches(p: Pattern, f: Fabric, nodes: ReadonlySet<number>, units: readonly Unit[]): Pattern {
  return rewriteRows(p, f, nodes, 0, () => {
    let runs = 0;
    return eachRun(() => {
      if (++runs > 1) throw new EditRefused('Les mailles visées ne se suivent pas dans le patron écrit : les détacher d\'abord.');
      return units.map((u) => ({ kind: 'unit', unit: u, marked: true }));
    });
  });
}

/**
 * Retire ou double des mailles : le montage suit celles du premier rang ; plus haut, le rang d'en dessous doit avoir
 * change d'autant (un « jusqu'a la fin » remplirait sinon la place sans rien dire).
 */
function changeColumns(p: Pattern, f: Fabric, nodes: ReadonlySet<number>, columns: -1 | 1, run: (marked: Element[]) => Element[]): Pattern {
  const out = castOn(rewriteRows(p, f, nodes, columns, () => eachRun((marked) => {
    if (marked.some((e) => e.kind === 'open')) {
      throw new EditRefused('Tout un « jusqu\'à » est choisi : choisir moins de mailles, ou le rang entier.');
    }
    return run(marked);
  })), f, nodes, columns);
  const index = f.rows[0]?.source.path[1] as number;
  const g = knitPiece(out, index);
  const all = related(p, f, nodes);
  for (const r of f.rows) {
    if (!r.nodes.some((id) => nodes.has(id))) continue;
    const want = columns * consumedBy(f, r.nodes.filter((id) => all.has(id)));
    const after = g.rows[r.number - 1];
    if (want !== 0 && after?.needle && consumedBy(g, after.nodes) - consumedBy(f, r.nodes) !== want) {
      throw new EditRefused(`Rang ${r.number} : le rang d'en dessous garde ses mailles. Choisir la colonne depuis le premier rang (son numéro, sous le diagramme).`);
    }
  }
  return out;
}

/** Montage ajuste quand le premier rang gagne ou perd des colonnes. */
function castOn(p: Pattern, f: Fabric, nodes: ReadonlySet<number>, columns: -1 | 1): Pattern {
  const first = [...related(p, f, nodes)].filter((id) => f.nodes[id]?.row === 1);
  const any = [...nodes].map((id) => f.nodes[id]).find((n) => n !== undefined);
  if (!any || ![...nodes].some((id) => f.nodes[id]?.row === 1)) return p;
  const path = [...any.source.path.slice(0, 2), 'castOn'];
  const co = getAt(p, path) as { n: number } | undefined;
  if (!co) throw new EditRefused('La pièce part de mailles d\'une autre pièce : son nombre de mailles se change dans son départ.');
  const n = co.n + columns * consumedBy(f, first);
  if (n < 1) throw new EditRefused('Il ne resterait aucune maille au montage.');
  return setAt(p, path, { ...co, n });
}

/** Retire les mailles : jetes et augmentations seuls, ou colonnes depuis le premier rang (le montage suit). */
export function removeStitches(p: Pattern, f: Fabric, nodes: ReadonlySet<number>): Pattern {
  return changeColumns(p, f, nodes, -1, () => []);
}

/** Double chaque suite de mailles, a sa suite : colonnes ajoutees (le montage suit). */
export function duplicateStitches(p: Pattern, f: Fabric, nodes: ReadonlySet<number>): Pattern {
  return changeColumns(p, f, nodes, 1, (run) => [...run, ...run]);
}

function unitOf(p: Pattern, f: Fabric, id: number): Unit {
  const n = f.nodes[id];
  if (!n) throw new Error(`noeud ${id} absent`);
  return unit(n.st, (getAt(p, n.source.path) as StitchItem | undefined)?.yarn);
}

/**
 * Repete le motif choisi sur tout le rang, dans les deux sens : « *motif* jusqu'a la fin ». Les mailles de lisiere qui
 * ne tiennent pas un motif entier restent telles quelles. Chaque rang choisi a son propre motif.
 */
export function repeatAcross(p: Pattern, f: Fabric, nodes: ReadonlySet<number>): Pattern {
  const done = new Set<string>();
  let out = p;
  for (const r of f.rows) {
    const picked = r.nodes.map((id, i) => (nodes.has(id) ? i : -1)).filter((i) => i >= 0);
    const [a, z] = [picked[0], picked[picked.length - 1]];
    const key = pathKey(r.source.path);
    if (a === undefined || z === undefined || done.has(key)) continue;
    done.add(key);
    const where = `rang ${r.number}`;
    if (z - a + 1 !== picked.length) throw new EditRefused(`Motif en plusieurs morceaux (${where}) : choisir des mailles qui se suivent.`);
    const row = getAt(p, r.source.path) as Row;
    if (hasMarker(row.row)) throw new EditRefused(`Le ${where} porte un marqueur : motif non répété.`);
    const [before, motif, after] = [r.nodes.slice(0, a), r.nodes.slice(a, z + 1), r.nodes.slice(z + 1)];
    const width = consumedBy(f, motif);
    if (width === 0) throw new EditRefused(`Le motif ne prend aucune maille (${where}).`);
    const [head, tail] = [consumedBy(f, before) % width, consumedBy(f, after) % width];
    const times = (consumedBy(f, r.nodes) - head - tail) / width;
    if (times < 2) throw new EditRefused(`Le motif de ${plural(width, 'maille')} ne tient qu'une fois (${where}).`);
    const units = (ids: readonly number[]): Element[] =>
      ids.map((id) => ({ kind: 'unit', unit: unitOf(p, f, id), marked: false }));
    const rep: ItemRepeat = { rep: close(units(motif)), ...(row.turn ? { times } : { until: tail }) };
    const items = close([...units(edge(f, before, head, where)), { kind: 'rep', item: rep, marked: false },
      ...units(edge(f, [...after].reverse(), tail, where).reverse())]);
    // Motif d'un seul point : « m. end. jusqu'a la fin » plutot que « *1 m. end.* ».
    const only = rep.rep.length === 1 ? rep.rep[0] : undefined;
    const plain = only && !isItemRepeat(only) && !row.turn ? { ...only, until: tail } : undefined;
    if (plain) delete plain.n;
    out = setAt(out, r.source.path, { ...row, row: plain ? items.map((it) => (it === rep ? plain : it)) : items });
  }
  if (done.size === 0) throw new EditRefused('Choisir d\'abord les mailles du motif.');
  return out;
}

function hasMarker(list: readonly Item[]): boolean {
  return list.some((it) => (isItemRepeat(it) ? hasMarker(it.rep) : stitch(it.st)?.category === 'marker'));
}

/** Premieres mailles d'un rang qui en prennent exactement `n` au rang d'en dessous. */
function edge(f: Fabric, ids: readonly number[], n: number, where: string): number[] {
  const out: number[] = [];
  let s = 0;
  for (const id of ids) {
    if (s >= n) break;
    out.push(id);
    s += f.nodes[id]?.inputs.length ?? 0;
  }
  if (s !== n) throw new EditRefused(`Le motif ne tombe pas juste sur les lisières (${where}).`);
  return out;
}
