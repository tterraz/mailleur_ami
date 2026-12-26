import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BASES, PLAIN, TEXTURES, basePattern } from '../src/base/index.ts';
import { backChart, chartSvg, cropChart, layoutChart, motifPart } from '../src/chart/index.ts';
import type { Chart } from '../src/chart/index.ts';
import { applyEdit } from '../src/edit/index.ts';
import { knitPattern } from '../src/model/index.ts';
import type { Fabric } from '../src/model/index.ts';
import { STARTERS, placeAll, planMotif } from '../src/motif/index.ts';
import type { Layout, Motif } from '../src/motif/index.ts';
import { knit } from './outils.ts';

const GAUGE = { sts: 20, rows: 28 };
const starter = (name: string): Motif => STARTERS.find((m) => m.name === name) as Motif;

/** Diagramme d'un bonnet ou le motif est pose. */
function hat(m: Motif | undefined, layout: Layout = 'band', first = 20): Chart {
  const base = BASES.find((b) => b.id === 'hat')!;
  const p = basePattern(base, base.sizes[4]!.values, GAUGE, {}, PLAIN);
  const fabrics = knitPattern(p);
  const chart = layoutChart(fabrics[0]!);
  if (!m) return chart;
  const plan = planMotif(chart, m, { layout, first, last: 50, align: 'centre', edge: 0, complete: false }, new Set());
  const r = applyEdit(p, fabrics, 0, new Set(), (q) => placeAll(q, fabrics, m, [{ piece: 0, plan }], 'stranded'), { keep: 'none', strict: false });
  return layoutChart(r.fabrics[0] as Fabric);
}

/** Couleurs du motif seul, rang du haut en premier : # hors du fond. */
function seen(chart: Chart, nodes?: ReadonlySet<number>): string[] {
  const part = motifPart(chart, nodes);
  assert.ok(part);
  return [...cropChart(chart, part).rows].reverse().map((r) => r.cells.map((c) => (c.kind !== 'stitch' ? '~' : (c.yarn ?? 'A') === 'A' ? '.' : '#')).join(''));
}

const HEARTS = ['.#.#..', '#####.', '#####.', '.###..', '..#...'];

test('jacquard : une repetition, en frise, partout ou pose une seule fois', () => {
  const m = starter('Cœurs');
  assert.deepEqual(seen(hat(m, 'band')), HEARTS);
  assert.deepEqual(seen(hat(m, 'all')), ['......', ...HEARTS]);
  assert.deepEqual(seen(hat(m, 'once')), HEARTS.map((l) => l.slice(0, 5)));
  // un tour entier de l'autre couleur, au bord du motif, en fait partie
  assert.deepEqual(seen(hat(starter('Frise bicolore'), 'band')), ['####', '....', '.#..', '###.', '.#..', '....', '####']);
});

test('point : hauteur et largeur d\'une repetition, sans la bordure', () => {
  const scarf = BASES.find((b) => b.id === 'scarf')!;
  const size = (id: string): number[] | undefined => {
    const texture = TEXTURES.find((t) => t.title === id)!;
    const chart = layoutChart(knitPattern(basePattern(scarf, scarf.sizes[0]!.values, GAUGE, {}, { ...PLAIN, texture }))[0]!);
    const p = motifPart(chart);
    return p && [p.x1 - p.x0 + 1, p.r1 - p.r0 + 1];
  };
  assert.deepEqual(['Côtes 2/2', 'Point de riz', 'Point de blé', 'Point de blé double', 'Damier', 'Jersey', 'Point mousse'].map(size),
    [[4, 2], [2, 2], [2, 4], [4, 4], [8, 12], undefined, undefined]);
  const lace = layoutChart(knit('justes', 'plumes_eventail.json'));
  assert.deepEqual(motifPart(lace), { x0: 18, x1: 35, r0: 0, r1: 3 });
});

test('mailles choisies : leur rectangle, ou le motif de la maille', () => {
  const chart = hat(starter('Cœurs'));
  const node = (r: number, x: number): number => { const c = chart.rows[r]?.cells[x]; return c?.kind === 'stitch' ? c.node : -1; };
  assert.deepEqual(motifPart(chart, new Set([node(5, 40), node(8, 43)])), { x0: 40, x1: 43, r0: 5, r1: 8 });
  const auto = motifPart(chart);
  assert.deepEqual(motifPart(chart, new Set([node(21, 3)])), auto);
  assert.deepEqual(motifPart(chart, new Set([node(5, 3), node(5, 9)])), auto, 'un seul rang : pas un rectangle');
});

test('diagramme reduit : memes mailles et numeros de rangs, legende a lui, torsade entiere, dos', () => {
  const chart = hat(starter('Cœurs'));
  const part = motifPart(chart)!;
  const crop = cropChart(chart, part);
  assert.deepEqual([crop.width, crop.rows.map((r) => r.number), crop.symbols, crop.frames], [6, [21, 22, 23, 24, 25], ['k'], []]);
  assert.deepEqual(crop.rows[0]?.cells[0], chart.rows[part.r0]?.cells[part.x0]);
  assert.ok(chart.symbols.includes('k2tog'));
  assert.match(chartSvg(crop, { title: 'Motif' }), />Motif<.*>25<.*maille endroit/s);
  assert.deepEqual(backChart(backChart(crop)), crop);
  const cable = layoutChart(knit('justes', 'torsade.json'));
  const r = cable.rows.findIndex((x) => x.cells.some((c) => c.kind === 'stitch' && c.span === 4));
  const x = cable.rows[r]!.cells.findIndex((c) => c.kind === 'stitch' && c.span === 4);
  assert.equal(cropChart(cable, { x0: x + 1, x1: x + 2, r0: r, r1: r }).width, 4);
});
