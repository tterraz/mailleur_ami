// Copier et coller un bloc de mailles, garde tel qu'on le voit sur le diagramme (de l'endroit) : colle sur un rang de
// l'autre cote, il garde son aspect.

import { rsSymbol } from '../chart/index.ts';
import type { Chart } from '../chart/index.ts';
import { getAt, knitPiece, pathKey, setAt } from '../model/index.ts';
import type { Fabric, Pattern, StitchItem } from '../model/index.ts';
import { detach } from './detach.ts';
import { EditRefused } from './refused.ts';
import { consumedBy } from './slots.ts';
import { consumes, rowPath, stitchFor, substituteStitches } from './stitches.ts';
import type { Unit } from './stitches.ts';

/** Rang d'un bloc : mailles de gauche a droite, en cases ; `right` : cases vides a droite. */
interface ClipRow {
  units: Unit[];
  width: number;
  right: number;
}

/** Du bas vers le haut ; un rang sans maille choisie est vide. */
export type Clip = (ClipRow | undefined)[];

interface Span {
  r: number;
  x0: number;
  x1: number;
}

/** Cases choisies de chaque rang du diagramme, d'un seul tenant. */
function spans(chart: Chart, nodes: ReadonlySet<number>): Span[] {
  return chart.rows.flatMap((row, r) => {
    const xs = row.cells.flatMap((c, x) => (c.kind === 'stitch' && nodes.has(c.node) ? [x] : []));
    const [x0, x1] = [xs[0], xs[xs.length - 1]];
    if (x0 === undefined || x1 === undefined) return [];
    if (row.cells.slice(x0, x1 + 1).some((c) => c.kind === 'stitch' && !nodes.has(c.node))) {
      throw new EditRefused(`Mailles en plusieurs morceaux au rang ${row.number} : choisir un bloc.`);
    }
    return [{ r, x0, x1 }];
  });
}

/** Noeuds des cases x0..x1 d'un rang du diagramme, de gauche a droite. */
function nodesIn(chart: Chart, r: number, x0: number, x1: number): number[] {
  const out: number[] = [];
  for (const c of chart.rows[r]?.cells.slice(Math.max(0, x0), x1 + 1) ?? []) {
    if (c.kind === 'stitch' && out[out.length - 1] !== c.node) out.push(c.node);
  }
  return out;
}

export function copyBlock(p: Pattern, f: Fabric, chart: Chart, nodes: ReadonlySet<number>): Clip {
  const list = spans(chart, nodes);
  const first = list[0];
  if (!first) throw new EditRefused('Choisir d\'abord des mailles du diagramme.');
  const right = Math.max(...list.map((s) => s.x1));
  const clip: Clip = [];
  for (const { r, x0, x1 } of list) {
    if (chart.rows[r]?.cells.slice(x0, x1 + 1).some((c) => c.kind === 'stitch' && c.yobo !== undefined)) {
      throw new EditRefused(`Jetés rabattus au rang ${chart.rows[r]?.number} : à recopier dans le texte.`);
    }
    clip[r - first.r] = {
      width: x1 - x0 + 1, right: right - x1,
      units: nodesIn(chart, r, x0, x1).map((id) => {
        const n = f.nodes[id];
        const yarn = n && (getAt(p, n.source.path) as StitchItem | undefined)?.yarn;
        const st = n ? rsSymbol(n.st, n.side) : '';
        return yarn === undefined ? { st } : { st, yarn };
      }),
    };
  }
  return Array.from(clip);
}

/** Colle un bloc, son coin bas droit sur celui de la selection. Les rangs ecrits ensemble sont detaches s'il le faut. */
export function pasteBlock(p: Pattern, f: Fabric, chart: Chart, nodes: ReadonlySet<number>, clip: Clip): Pattern {
  const list = spans(chart, nodes);
  const first = list[0];
  if (!first) throw new EditRefused('Choisir où coller : une maille du diagramme, coin bas droit du bloc.');
  const right = Math.max(...list.map((s) => s.x1));
  const targets = clip.flatMap((row, i) => {
    if (!row) return [];
    const r = first.r + i;
    const x1 = right - row.right;
    const at = chart.rows[r];
    if (!at || x1 - row.width + 1 < 0) throw new EditRefused('Le bloc dépasse du diagramme.');
    const ids = nodesIn(chart, r, x1 - row.width + 1, x1);
    const units = row.units.map((u) => ({ ...u, st: stitchFor(u.st, at.side) }));
    if (at.side === 'RS') units.reverse(); // ordre du travail : de droite a gauche sur l'endroit
    const [need, have] = [units.reduce((s, u) => s + consumes(u.st), 0), consumedBy(f, ids)];
    if (need !== have) {
      throw new EditRefused(`Rang ${at.number} : le bloc prend ${need} m. au rang d'en dessous, la place choisie en a ${have}.`);
    }
    return [{ ids: new Set(ids), units, text: JSON.stringify(units) }];
  });
  // Deux rangs ecrits ensemble dans le patron (« rangs 1 a 10 ») ne peuvent recevoir deux contenus differents.
  const texts = new Map<string, string>();
  let [q, g] = [p, f];
  const key = (ids: ReadonlySet<number>): string => {
    const n = g.nodes[[...ids][0] ?? -1];
    return n ? pathKey(rowPath(n.source.path)) : '';
  };
  const clash = targets.some(({ ids, text }) => {
    const k = key(ids);
    if ((texts.get(k) ?? text) !== text) return true;
    texts.set(k, text);
    return false;
  });
  if (clash) {
    const index = f.rows[0]?.source.path[1] as number;
    for (const { ids } of targets) {
      q = detach(q, g, ids, 'rows');
      g = knitPiece(q, index);
    }
  }
  let out = q;
  const done = new Set<string>();
  for (const { ids, units } of targets) {
    const k = key(ids);
    if (done.has(k)) continue;
    done.add(k);
    const path = rowPath(g.nodes[[...ids][0] as number]?.source.path ?? []);
    out = setAt(out, path, getAt(substituteStitches(q, g, ids, units), path));
  }
  return out;
}
