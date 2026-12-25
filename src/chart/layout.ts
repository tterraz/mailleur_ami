// Mise en page du diagramme : chaque rang du graphe devient une ligne de cases vue de l'endroit (rangs envers :
// point equivalent sur l'endroit, `wsEquivalent`), une case par boucle produite (une par maille rabattue).
//
// Colonnes : les cases d'un rang se placent, dans l'ordre de l'aiguille, sur les colonnes de la partie travaillee
// (alignement par programmation dynamique) en restant au plus pres de la colonne de leur boucle parente. Un rang qui
// garde son nombre de mailles remplit ses colonnes sans trou (point plumes et eventail, dentelle) ; un rang qui en
// perd laisse des colonnes « pas de maille » la ou les mailles disparaissent ; un rang qui en gagne reprend des
// colonnes mortes de sa partie, puis en insere la ou naissent les nouvelles mailles. Rang raccourci : les boucles
// laissees gardent leur colonne (cases « en attente »).

import type { Fabric, RowRecord } from '../model/fabric.ts';
import type { Piece, Side } from '../model/pattern.ts';
import { stitch } from '../model/stitches.ts';

/** Case : maille (`node`, symbole vu de l'endroit), « pas de maille », ou boucle laissee en attente (rang raccourci). */
export type Cell =
  | { kind: 'stitch'; node: number; symbol: string; yarn?: string; span: number; part: number;
    /** Jete rabattu juste apres cette maille rabattue : dessine entre les deux cases, sans colonne a lui. */
    yobo?: number }
  | { kind: 'none' }
  | { kind: 'idle'; yarn?: string };

export interface ChartRow {
  /** Numero du rang dans la piece (1 = premier rang apres le montage). */
  number: number;
  side: Side;
  /** Cases de gauche a droite, vues de l'endroit. */
  cells: Cell[];
  /** Cases (de gauche a droite, bornes comprises) du premier passage de la repetition de points du rang. */
  repeat?: [number, number];
  /** Marqueurs : colonnes dont le bord gauche les porte (`width` : au bord droit). */
  marks?: number[];
  /** Tour d'intarsia tricote au retour, de gauche a droite (`RowRecord.back`). */
  back?: true;
}

export interface Chart {
  piece: string;
  construction: Piece['construction'];
  width: number;
  /** Du bas (premier rang) vers le haut. */
  rows: ChartRow[];
  /** Symboles employes, dans l'ordre d'apparition (legende). */
  symbols: string[];
  /** Cadres de repetition : cases x0..x1 (de gauche a droite) des rangs r0..r1 (indices dans `rows`). */
  frames: Frame[];
}

/** Le rang se lit de droite a gauche : a plat sur l'endroit, en rond sauf au retour. */
export const startsRight = (chart: Chart, r: ChartRow): boolean => !r.back && (chart.construction === 'round' || r.side === 'RS');

export interface Frame {
  x0: number;
  x1: number;
  r0: number;
  r1: number;
}

/**
 * Cadres de repetition : un cadre par suite de rangs voisins dont le motif a la meme largeur et retombe sur les
 * memes colonnes (decalage multiple de la largeur : rangs envers commences de l'autre cote) ; les rangs unis
 * (une seule figure, « k to end ») s'y rattachent. Le cadre est place sur le premier rang endroit de la suite.
 */
function frames(rows: readonly ChartRow[]): Frame[] {
  const out: Frame[] = [];
  const uniform = (r: ChartRow): boolean => {
    const s = r.cells.filter((c) => c.kind === 'stitch').map((c) => (c.kind === 'stitch' ? c.symbol : ''));
    return s.length > 0 && s.every((x) => x === s[0]);
  };
  let cur: Frame | undefined;
  /** Dernier rang a motif du cadre en cours ; les rangs sans motif qui suivent n'y entrent que s'il reprend. */
  let last = -1;
  let lead = -1; // premier rang uni avant le premier rang a motif
  const close = (): void => {
    if (!cur) return;
    // rangs unis a la suite du dernier rang a motif
    let r1 = last;
    while (r1 + 1 <= cur.r1 && rows[r1 + 1] && uniform(rows[r1 + 1] as ChartRow)) r1++;
    cur.r1 = r1;
    out.push(cur);
    cur = undefined;
  };
  rows.forEach((r, i) => {
    const rep = r.repeat;
    if (cur) {
      const w = cur.x1 - cur.x0 + 1;
      if (rep && rep[1] - rep[0] + 1 === w && (rep[0] - cur.x0) % w === 0) {
        cur.r1 = i;
        last = i;
        if (r.side === 'RS' && rows[cur.r0]?.side !== 'RS') {
          cur.x0 = rep[0];
          cur.x1 = rep[1];
        }
        return;
      }
      if (!rep) {
        cur.r1 = i; // provisoire : garde si un rang a motif compatible suit
        return;
      }
      close();
    }
    if (rep) {
      cur = { x0: rep[0], x1: rep[1], r0: lead >= 0 ? lead : i, r1: i };
      last = i;
      lead = -1;
    } else if (uniform(r)) {
      if (lead < 0) lead = i;
    } else lead = -1;
  });
  close();
  return readable(out);
}

/** Cadres trop bas pour montrer une repetition en hauteur, et suite a partir de laquelle ils chargent le dessin. */
const [LOW, MANY] = [2, 3];

/** Retire les suites de petits cadres : un motif qui change de place a chaque rang (chale) en aurait un partout. */
function readable(list: readonly Frame[]): Frame[] {
  const low = (f: Frame | undefined): boolean => f !== undefined && f.r1 - f.r0 < LOW;
  const near = (a: number): boolean => (list[a + 1]?.r0 ?? Infinity) - (list[a]?.r1 ?? 0) <= LOW;
  const out: Frame[] = [];
  for (let i = 0; i < list.length;) {
    let j = i;
    while (low(list[i]) && low(list[j + 1]) && near(j)) j++;
    if (j - i + 1 < MANY) out.push(...list.slice(i, j + 1));
    i = j + 1;
  }
  return out;
}

/** Symbole d'un point vu de l'endroit : sur un rang envers, son equivalent sur l'endroit. */
export function rsSymbol(st: string, side: Side): string {
  const s = side === 'WS' ? (stitch(st)?.wsEquivalent ?? st) : st;
  // Vue de l'endroit, maille glissee fil derriere = fil du cote envers du tricot : meme figure.
  return s === 'sl-wyib' ? 'sl' : s;
}

type Mark = { node: number; symbol: string; yarn?: string; yobo?: number } | { idle: true; yarn?: string } | 'none';

/** Element a placer : boucle produite, ou maille rabattue (case sans boucle produite). */
interface Item {
  node: number;
  loop?: number;
  /** Position voulue (indice dans l'ordre des colonnes), moyenne des boucles parentes ; undefined sans parente. */
  want?: number;
  bo?: number;
  yobo?: number;
}

/** Cout d'une colonne inseree, en colonnes de decalage d'une maille. */
const INSERT = 2;

/**
 * Place `items` dans l'ordre sur les colonnes `cols` (indices croissants), en sautant des colonnes si m < k ou en
 * inserant des colonnes si m > k ; rend, pour chaque element, l'indice de la colonne (>= 0) ou -(j + 1) pour une
 * colonne a inserer avant cols[j].
 */
function align(items: readonly Item[], cols: readonly number[]): number[] {
  const m = items.length;
  const k = cols.length;
  const cost = (i: number, at: number): number => {
    const w = items[i]?.want;
    return w === undefined ? 0 : Math.abs(at - w);
  };
  const INF = Number.POSITIVE_INFINITY;
  const best: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(k + 1).fill(INF));
  const from: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(k + 1).fill(0));
  (best[0] as number[])[0] = 0;
  for (let i = 0; i <= m; i++) {
    for (let j = 0; j <= k; j++) {
      const b = (best[i] as number[])[j] as number;
      if (b === INF) continue;
      const relax = (ii: number, jj: number, c: number, how: number): void => {
        const row = best[ii] as number[];
        if (b + c < (row[jj] as number)) {
          row[jj] = b + c;
          (from[ii] as number[])[jj] = how;
        }
      };
      if (i < m && j < k) relax(i + 1, j + 1, cost(i, cols[j] as number), 1); // sur la colonne j
      if (m <= k && j < k) relax(i, j + 1, 0, 2); // colonne j sautee
      if (m > k && i < m && i - j < m - k) {
        const at = j < k ? (cols[j] as number) - 0.5 : (cols[k - 1] ?? -1) + 0.5;
        relax(i + 1, j, INSERT + cost(i, at), 3); // colonne inseree avant j
      }
    }
  }
  const out = new Array<number>(m).fill(0);
  let i = m;
  let j = k;
  while (i > 0 || j > 0) {
    const how = (from[i] as number[])[j];
    if (how === 1) out[--i] = --j;
    else if (how === 2) j--;
    else out[--i] = -(j + 1);
  }
  return out;
}

/**
 * Cases du premier passage de la repetition de points la plus exterieure du rang (celle qui a au moins deux
 * passages), pour son cadre ; undefined sans repetition.
 */
function firstRepeat(f: Fabric, cells: readonly Cell[]): [number, number] | undefined {
  let x0 = -1;
  let x1 = -1;
  let more = false;
  cells.forEach((c, x) => {
    if (c.kind !== 'stitch') return;
    const src = f.nodes[c.node]?.source;
    if (!src) return;
    const k = src.path.indexOf('rep');
    if (k < 0) return;
    const at = src.path.slice(0, k).filter((p) => p === 'repeat').length;
    const it = src.iter[at];
    if (it === 0) {
      if (x0 < 0) x0 = x;
      x1 = x;
    } else if (it !== undefined) more = true;
  });
  return more && x0 >= 0 ? [x0, x1] : undefined;
}

const nodeOf = (f: Fabric, loop: number): number | undefined => f.nodes[f.loops[loop]?.node ?? -1]?.row;

/** Un rang ; en deux morceaux s'il passe le debut du tour : `more`, le second, a l'autre bout de l'aiguille. */
function parts(f: Fabric, r: RowRecord): { r: RowRecord; nodes: readonly number[]; after: readonly number[] | undefined; more: boolean }[] {
  if (r.crossed === undefined || !r.needle) return [{ r, nodes: r.nodes, after: r.needle, more: false }];
  const [near, far] = [r.nodes.slice(0, r.crossed), r.nodes.slice(r.crossed)];
  const of = (ids: readonly number[], what: 'inputs' | 'outputs'): number[] => ids.flatMap((id) => f.nodes[id]?.[what] ?? []);
  const made = of(far, 'outputs').length;
  // l'aiguille quand le rang arrive au debut du tour : l'autre bout n'est pas encore tricote
  const half = r.side === 'WS' ? [...r.needle.slice(0, r.needle.length - made), ...of(far, 'inputs').reverse()] : [...of(far, 'inputs'), ...r.needle.slice(made)];
  return [{ r, nodes: near, after: half, more: false }, { r, nodes: far, after: r.needle, more: true }];
}

type Pin = readonly [right: number | undefined, left: number | undefined];

/**
 * Bord de colonne de chaque marqueur, rang par rang, d'apres les colonnes des deux mailles qu'il separe. Des colonnes vides entre elles
 * laissent un choix : le marqueur reste alors sur son trait d'un rang a l'autre (du haut vers le bas, puis en remontant).
 */
function pinned(rows: readonly (readonly Pin[])[], seen: ReadonlyMap<number, number>): number[][] {
  const spans = rows.map((pins) => pins.flatMap(([right, left]): [number, number][] => {
    const [hi, lo] = [seen.get(right ?? -1), seen.get(left ?? -1)];
    if (hi === undefined && lo === undefined) return [];
    return [[lo === undefined ? hi! : lo + 1, hi ?? lo! + 1]];
  }));
  const out = spans.map((all) => all.map(([, hi]) => hi));
  const follow = (i: number, j: number): void => {
    out[i] = spans[i]!.map(([lo, hi], m) => {
      const own = out[i]![m]!;
      const near = (out[j] ?? []).reduce((a, b) => (Math.abs(b - own) < Math.abs(a - own) ? b : a), Infinity);
      return near === Infinity ? own : Math.min(hi, Math.max(lo, near));
    });
  };
  for (let i = rows.length - 2; i >= 0; i--) follow(i, i + 1);
  for (let i = 1; i < rows.length; i++) follow(i, i - 1);
  return out;
}

export function layoutChart(f: Fabric): Chart {
  let fresh = 0;
  /** Colonnes dans l'ordre de l'aiguille (indice 0 = premiere maille d'un rang endroit, a droite). */
  const order: number[] = [];
  const colOf = new Map<number, number>();
  const dead = new Set<number>();
  for (const l of f.start) {
    colOf.set(l, fresh);
    order.push(fresh++);
  }
  let needle: readonly number[] = f.start;
  const rows: { number: number; side: Side; marks: Map<number, Mark>; pins: [number | undefined, number | undefined][]; back?: true }[] = [];
  const symbols: string[] = [];

  for (const { r, nodes, after, more } of f.rows.flatMap((x) => parts(f, x))) {
    if (!after) break; // rang interrompu par une erreur : diagramme arrete avant
    const marks = (more ? rows[rows.length - 1]?.marks : undefined) ?? new Map<number, Mark>();
    const pos = new Map(order.map((c, i) => [c, i]));
    const at = (loop: number): number => pos.get(colOf.get(loop) as number) as number;
    const own = (loop: number): boolean => colOf.has(loop); // pas les mailles du bord, prises a cote
    // Elements du rang dans l'ordre du travail, puis de l'aiguille
    const items: Item[] = [];
    const consumed: number[] = [];
    for (const nid of nodes) {
      const n = f.nodes[nid];
      if (!n) continue;
      const symbol = rsSymbol(n.st, r.side);
      if (stitch(n.st)?.category !== 'marker' && !symbols.includes(symbol)) symbols.push(symbol);
      const before = items[items.length - 1];
      if (n.st === 'yobo' && before?.bo !== undefined && before.yobo === undefined) {
        before.yobo = nid;
        continue;
      }
      consumed.push(...n.inputs.filter(own));
      const one: Item[] = n.outputs.length > 0
        ? n.outputs.map((o) => {
          const from = (f.loops[o]?.from ?? []).filter(own);
          const it: Item = { node: nid, loop: o };
          if (from.length > 0) it.want = from.reduce((s, l) => s + at(l), 0) / from.length;
          return it;
        })
        : n.st === 'yobo' ? [{ node: nid }] : n.inputs.filter(own).map((l) => ({ node: nid, want: at(l), bo: l }));
      items.push(...one);
    }
    if (r.side === 'WS') items.reverse();
    // Partie travaillee : entre les colonnes des boucles laissees de part et d'autre
    const kept = new Set(after.filter((l) => needle.includes(l)));
    const first = after.findIndex((l) => !kept.has(l));
    let lo = -1;
    let hi = order.length;
    after.forEach((l, i) => {
      if (!kept.has(l)) return;
      if (first < 0 || i < first) lo = Math.max(lo, at(l));
      else hi = Math.min(hi, at(l));
    });
    if (first < 0 && consumed.length > 0) {
      // rang sans boucle produite (rabattage) : partie = colonnes consommees
      lo = Math.min(...consumed.map(at)) - 1;
      hi = Math.max(...consumed.map(at)) + 1;
    }
    const alive = new Set(consumed.map((l) => colOf.get(l) as number));
    const region = order.slice(lo + 1, hi);
    let cols = region.filter((c) => alive.has(c));
    if (items.length > cols.length) cols = region.filter((c) => alive.has(c) || dead.has(c));
    const place = align(items, cols.map((c) => pos.get(c) as number));
    // Colonnes inserees, de droite a gauche pour garder les indices
    const target: number[] = new Array<number>(items.length);
    const inserts: { before: number; item: number }[] = [];
    place.forEach((p, i) => {
      if (p >= 0) target[i] = cols[p] as number;
      else inserts.push({ before: -p - 1, item: i });
    });
    let atEnd = 0;
    for (const { before, item } of inserts) {
      const c = fresh++;
      target[item] = c;
      const ref = cols[before];
      // avant la colonne de reference, apres les colonnes deja inserees devant elle ; en fin de partie, a la suite
      let idx: number;
      if (ref !== undefined) idx = order.indexOf(ref);
      else {
        const last = cols[cols.length - 1];
        idx = (last === undefined ? lo + 1 : order.indexOf(last) + 1) + atEnd;
        atEnd++;
      }
      order.splice(idx, 0, c);
    }
    const used = new Set(target);
    for (const c of cols) {
      if (!used.has(c) && alive.has(c)) {
        dead.add(c);
        marks.set(c, 'none');
      }
    }
    items.forEach((it, i) => {
      const c = target[i] as number;
      dead.delete(c);
      const n = f.nodes[it.node];
      const symbol = rsSymbol(n?.st ?? '', r.side);
      const y = f.loops[it.loop ?? it.bo ?? -1]?.yarn ?? n?.yarn;
      marks.set(c, { node: it.node, symbol, ...(y === undefined ? {} : { yarn: y }), ...(it.yobo === undefined ? {} : { yobo: it.yobo }) });
      if (it.loop !== undefined) colOf.set(it.loop, c);
      else dead.add(c);
    });
    for (const l of kept) {
      const c = colOf.get(l) as number;
      if (more && nodeOf(f, l) === r.number) continue; // tricotee par ce rang, avant le debut du tour
      const y = f.loops[l]?.yarn;
      marks.set(c, y === undefined ? { idle: true } : { idle: true, yarn: y });
    }
    if (!more) rows.push({ number: r.number, side: r.side, marks, pins: [], ...(r.back ? { back: true } : {}) });
    const col = (i: number): number | undefined => colOf.get(after[i] ?? -1);
    rows[rows.length - 1]!.pins = (r.marks ?? []).map((g) => [col(g - 1), col(g)]);
    needle = after;
  }

  const width = order.length;
  const chartRows: ChartRow[] = rows.map(({ number, side, marks, back }) => {
    const cells: Cell[] = [];
    for (let x = 0; x < width; x++) {
      const m = marks.get(order[width - 1 - x] as number);
      if (m === undefined || m === 'none') cells.push({ kind: 'none' });
      else if ('idle' in m) cells.push(m.yarn === undefined ? { kind: 'idle' } : { kind: 'idle', yarn: m.yarn });
      else {
        const c: Cell = { kind: 'stitch', node: m.node, symbol: m.symbol, span: 1, part: 0 };
        if (m.yarn !== undefined) c.yarn = m.yarn;
        if (m.yobo !== undefined) c.yobo = m.yobo;
        cells.push(c);
      }
    }
    // Un point sur plusieurs cases voisines (torsade, augmentation double) : une seule figure.
    for (let x = 0; x < width; x++) {
      const c = cells[x];
      if (c?.kind !== 'stitch' || c.part !== 0) continue;
      let k = 1;
      for (let y = x + 1; y < width; y++) {
        const d = cells[y];
        if (d?.kind !== 'stitch' || d.node !== c.node) break;
        d.part = k++;
      }
      c.span = k;
      for (let y = x + 1; y < x + k; y++) {
        const d = cells[y];
        if (d?.kind === 'stitch') d.span = k;
      }
    }
    const row: ChartRow = { number, side, cells, ...(back ? { back } : {}) };
    const rep = firstRepeat(f, cells);
    if (rep) row.repeat = rep;
    return row;
  });
  pinned(rows.map((r) => r.pins), new Map(order.map((c, i) => [c, width - 1 - i]))).forEach((at, i) => {
    if (at.length > 0) chartRows[i]!.marks = at;
  });
  return { piece: f.piece, construction: f.construction, width, rows: chartRows, symbols, frames: frames(chartRows) };
}
