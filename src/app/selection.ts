// Selection partagee entre les vues : un ensemble de points tricotes (noeuds du graphe) d'une piece. Le texte y mene
// par le chemin de l'element du patron, le diagramme par ses cases. Sans dependance a l'affichage.

import { rsSymbol } from '../chart/index.ts';
import type { Chart } from '../chart/index.ts';
import { related } from '../edit/index.ts';
import { pathKey, stitch, within } from '../model/index.ts';
import type { Fabric, Path, Pattern, StitchNode } from '../model/index.ts';
import type { Lang } from '../text/index.ts';

export interface Selection {
  nodes: ReadonlySet<number>;
  /** Element du patron choisi dans le texte ; il peut n'avoir aucun point (marqueur, rang en erreur). */
  path?: Path;
}

export const EMPTY: Selection = { nodes: new Set() };

/** Case du diagramme : x de gauche a droite, r indice du rang dans `chart.rows`. */
export interface CellRef {
  x: number;
  r: number;
}

/** Tous les points tricotes par un element du patron, dans toutes ses repetitions. */
export function selectPath(f: Fabric, path: Path): Selection {
  return { nodes: new Set(f.nodes.filter((n) => within(n.source.path, path)).map((n) => n.id)), path };
}

/** Points du rectangle de cases dont a et b sont deux coins ; une figure large touchee est prise entiere. */
export function selectCells(chart: Chart, a: CellRef, b: CellRef): Selection {
  const nodes = new Set<number>();
  const [x0, x1] = [Math.min(a.x, b.x), Math.max(a.x, b.x)];
  for (const row of chart.rows.slice(Math.max(0, Math.min(a.r, b.r)), Math.max(a.r, b.r) + 1)) {
    for (const c of row.cells.slice(Math.max(0, x0), x1 + 1)) if (c.kind === 'stitch') nodes.add(c.node);
  }
  return { nodes };
}

/** Points d'un symbole du diagramme (legende). */
export function selectSymbol(f: Fabric, symbol: string): Selection {
  return { nodes: new Set(f.nodes.filter((n) => n.row > 0 && rsSymbol(n.st, n.side) === symbol).map((n) => n.id)) };
}

/** Ajoute `more` a la selection, ou l'en retire si elle y est deja toute. */
export function toggle(sel: Selection, more: Selection): Selection {
  const nodes = new Set(sel.nodes);
  const all = [...more.nodes].every((n) => nodes.has(n));
  for (const n of more.nodes) {
    if (all) nodes.delete(n);
    else nodes.add(n);
  }
  return { nodes };
}

/** Chemins (joints) des elements du patron d'ou viennent les points choisis. */
export function sourceKeys(f: Fabric, sel: Selection): Set<string> {
  const keys = new Set<string>();
  for (const id of sel.nodes) {
    const n = f.nodes[id];
    if (n) keys.add(pathKey(n.source.path));
  }
  return keys;
}

/** Repetitions de la selection : autres mailles qu'une modification changerait avec elle. */
export function siblings(p: Pattern, f: Fabric, sel: Selection): Set<number> {
  return new Set([...related(p, f, sel.nodes)].filter((id) => !sel.nodes.has(id)));
}

/** Suite de cases voisines d'un rang, bornes comprises. */
export interface CellRun {
  r: number;
  x0: number;
  x1: number;
}

/** Cases des points donnes, en suites par rang. */
export function cellRuns(chart: Chart, nodes: ReadonlySet<number>): CellRun[] {
  const out: CellRun[] = [];
  if (nodes.size === 0) return out;
  chart.rows.forEach((row, r) => {
    let run: CellRun | undefined;
    row.cells.forEach((c, x) => {
      if (c.kind !== 'stitch' || !(nodes.has(c.node) || (c.yobo !== undefined && nodes.has(c.yobo)))) {
        run = undefined;
      } else if (run) {
        run.x1 = x;
      } else {
        run = { r, x0: x, x1: x };
        out.push(run);
      }
    });
  });
  return out;
}

// ----- Description -----

/** Au-dela, une selection sur des rangs epars donne leur nombre et leurs bornes. */
const LISTED = 8;
const SIDE = { RS: 'endroit', WS: 'envers' } as const;

function plural(n: number, word: string): string {
  return `${n} ${word}${n > 1 ? 's' : ''}`;
}

function abbr(st: string, lang: Lang): string {
  return stitch(st)?.[lang].abbr ?? st;
}

/** « 3 × 2 m. ens. end., jeté » dans l'ordre du travail ; au-dela de `max` groupes, « … ». */
function inOrder(nodes: readonly StitchNode[], lang: Lang, max: number): string {
  const groups: { st: string; n: number }[] = [];
  for (const { st } of nodes) {
    const last = groups[groups.length - 1];
    if (last?.st === st) last.n++;
    else groups.push({ st, n: 1 });
  }
  const text = groups.slice(0, max).map((g) => (g.n > 1 ? `${g.n} × ${abbr(g.st, lang)}` : abbr(g.st, lang)));
  return [...text, ...(groups.length > max ? ['…'] : [])].join(', ');
}

/** « 1 à 4, 7 » */
function ranges(values: readonly number[]): string {
  const out: [number, number][] = [];
  for (const v of [...new Set(values)].sort((a, b) => a - b)) {
    const last = out[out.length - 1];
    if (last && last[1] === v - 1) last[1] = v;
    else out.push([v, v]);
  }
  return out.map(([a, b]) => (a === b ? `${a}` : b === a + 1 ? `${a}, ${b}` : `${a} à ${b}`)).join(', ');
}

/** Selection en clair : rang, colonnes (numerotees de droite a gauche comme sur le diagramme) et points. */
export function describe(f: Fabric, chart: Chart, sel: Selection, lang: Lang): string {
  const nodes = [...sel.nodes].sort((a, b) => a - b).map((id) => f.nodes[id]).filter((n) => n !== undefined);
  const first = nodes[0];
  if (!first) return '';
  const rows = [...new Set(nodes.map((n) => n.row))];
  const word = f.construction === 'round' ? 'Tour' : 'Rang';
  if (rows.length === 1) {
    if (first.row === 0) return `${nodes.every((n) => n.st === 'co') ? 'Montage' : 'Départ'} : ${plural(nodes.length, 'maille')}`;
    const cols = cellRuns(chart, sel.nodes).flatMap(({ x0, x1 }) =>
      Array.from({ length: x1 - x0 + 1 }, (_, i) => chart.width - x0 - i));
    const where = cols.length === 0 ? '' : `, ${cols.length > 1 ? 'colonnes' : 'colonne'} ${ranges(cols)}`;
    const side = f.construction === 'round' ? '' : ` (${SIDE[first.side]})`;
    return `${word} ${first.row}${side}${where} : ${inOrder(nodes, lang, 8)}`;
  }
  const counts = new Map<string, number>();
  for (const n of nodes) counts.set(n.st, (counts.get(n.st) ?? 0) + 1);
  const what = [...counts].map(([st, n]) => `${n} × ${abbr(st, lang)}`).join(', ');
  const list = ranges(rows);
  const where = list.split(',').length <= LISTED ? `${word}s ${list}`
    : `${rows.length} ${word.toLowerCase()}s, du ${Math.min(...rows)} au ${Math.max(...rows)}`;
  return `${where}, ${plural(nodes.length, 'point')} : ${what}`;
}
