// Copier et coller un bloc de mailles, garde tel qu'on le voit sur le diagramme (de l'endroit) : colle sur un rang de
// l'autre cote, il garde son aspect.

import { rsSymbol } from '../chart/index.ts';
import type { Chart } from '../chart/index.ts';
import { frontOf, getAt, knitPiece, pathKey, setAt, yarnNamed } from '../model/index.ts';
import type { Fabric, Pattern, Row, StitchItem, StitchNode } from '../model/index.ts';
import { withYarns } from './create.ts';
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

export interface Clip {
  /** Du bas vers le haut ; un rang sans maille choisie est vide. */
  rows: (ClipRow | undefined)[];
  /** Fils nommes par ces mailles, a retrouver dans le patron ou l'on colle. */
  yarns: NonNullable<Pattern['yarns']>;
}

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

/** Fil d'un rang de rayure ; undefined si le rang est tricote avec le fil de la piece. */
function stripe(p: Pattern, n: StitchNode): string | undefined {
  const { yarn } = getAt(p, rowPath(n.source.path)) as Row;
  return yarn === p.pieces[n.source.path[1] as number]?.yarn ? undefined : yarn;
}

export function copyBlock(p: Pattern, f: Fabric, chart: Chart, nodes: ReadonlySet<number>): Clip {
  const list = spans(chart, nodes);
  const first = list[0];
  if (!first) throw new EditRefused('Choisir d\'abord des mailles du diagramme.');
  const right = Math.max(...list.map((s) => s.x1));
  const rows: Clip['rows'] = [];
  const yarns: Clip['yarns'] = {};
  for (const { r, x0, x1 } of list) {
    if (chart.rows[r]?.cells.slice(x0, x1 + 1).some((c) => c.kind === 'stitch' && c.yobo !== undefined)) {
      throw new EditRefused(`Jetés rabattus au rang ${chart.rows[r]?.number} : à recopier dans le texte.`);
    }
    rows[r - first.r] = {
      width: x1 - x0 + 1, right: right - x1,
      units: nodesIn(chart, r, x0, x1).map((id) => {
        const n = f.nodes[id];
        const yarn = n && ((getAt(p, n.source.path) as StitchItem | undefined)?.yarn ?? stripe(p, n));
        const st = n ? rsSymbol(n.st, n.side) : '';
        if (yarn === undefined) return { st };
        const known = yarnNamed(p.yarns, yarn);
        if (known) yarns[frontOf(yarn)] = known;
        return { st, yarn };
      }),
    };
  }
  return { rows: Array.from(rows), yarns };
}

/** Une paire d'un seul fil ne se colle que dans une piece double qui a ce fil ; ailleurs, il en reste la maille de l'avant. */
const fitting = (f: Fabric, yarn: string): string => (f.double?.includes(frontOf(yarn)) ? yarn : frontOf(yarn));

/**
 * Colle un bloc, son coin bas droit sur celui de la selection. La place est d'abord detachee de ses repetitions : seules
 * ces mailles changent. Un fil du bloc que le patron n'a pas y est ajoute.
 */
export function pasteBlock(p: Pattern, f: Fabric, chart: Chart, nodes: ReadonlySet<number>, clip: Clip): Pattern {
  const list = spans(chart, nodes);
  const first = list[0];
  if (!first) throw new EditRefused('Choisir où coller : une maille du diagramme, coin bas droit du bloc.');
  const right = Math.max(...list.map((s) => s.x1));
  const targets = clip.rows.flatMap((row, i) => {
    if (!row) return [];
    const r = first.r + i;
    const x1 = right - row.right;
    const at = chart.rows[r];
    if (!at || x1 - row.width + 1 < 0) throw new EditRefused('Le bloc dépasse du diagramme.');
    const ids = nodesIn(chart, r, x1 - row.width + 1, x1);
    const units = row.units.map((u) => ({ ...u, st: stitchFor(u.st, at.side), ...(u.yarn === undefined ? {} : { yarn: fitting(f, u.yarn) }) }));
    if (at.side === 'RS') units.reverse(); // ordre du travail : de droite a gauche sur l'endroit
    const [need, have] = [units.reduce((s, u) => s + consumes(u.st), 0), consumedBy(f, ids)];
    if (need !== have) {
      throw new EditRefused(`Rang ${at.number} : le bloc prend ${need} m. au rang d'en dessous, la place choisie en a ${have}.`);
    }
    return [{ ids: new Set(ids), units, row: at.number }];
  });
  const place = new Set(targets.flatMap(({ ids }) => [...ids]));
  const q = detach(withYarns(p, clip.yarns), f, place, new Map(targets.map(({ row, units }) => [row, JSON.stringify(units)])));
  const g = knitPiece(q, f.rows[0]?.source.path[1] as number);
  let out = q;
  const done = new Set<string>();
  for (const { ids, units } of targets) {
    const path = rowPath(g.nodes[[...ids][0] as number]?.source.path ?? []);
    if (done.has(pathKey(path))) continue; // rangs semblables encore ecrits ensemble
    done.add(pathKey(path));
    out = setAt(out, path, getAt(substituteStitches(q, g, ids, units), path));
  }
  return out;
}
