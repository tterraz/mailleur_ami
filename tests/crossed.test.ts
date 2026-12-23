// Rangs raccourcis en rond qui passent le debut du tour (dos d'un empiecement rehausse).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { layoutChart } from '../src/chart/layout.ts';
import { knitPattern } from '../src/model/index.ts';
import type { Fabric, Pattern, Row } from '../src/model/index.ts';
import { buildMesh } from '../src/render/mesh.ts';

const tube = (rows: Row[], n = 12): Fabric => knitPattern({ format: 'mailleur-ami', version: 1, title: 't', pieces: [{ name: 't', construction: 'round', castOn: { n }, rows }] } as unknown as Pattern)[0] as Fabric;
const k = (n: number): Row['row'][number] => ({ st: 'k', n });
const all: Row = { row: [{ st: 'k', until: 0 }] };
const errors = (f: Fabric): string[] => f.diagnostics.map((d) => d.code);

test('rang envers au-dela du debut du tour, puis endroit jusqu\'a lui, puis tour entier', () => {
  const f = tube([all, { row: [k(4)], turn: true }, { row: [{ st: 'p', n: 7 }], turn: true }, all, all]);
  assert.deepEqual([errors(f), f.complete], [[], true]);
  // 4 mailles, 7 a l'envers dont 3 a la fin du tour, puis ces 3 seulement
  assert.deepEqual(f.rows.map((r) => r.nodes.length), [12, 4, 7, 3, 12]);
  assert.deepEqual(f.rows.map((r) => r.crossed), [undefined, undefined, 4, undefined, undefined]);
  // chaque maille du dernier tour est au-dessus de la bonne : colonnes 0-3 et 9-11 plus hautes
  const height = (loop: number): number => { const from = f.loops[loop]?.from[0]; return from === undefined ? 0 : 1 + height(from); };
  assert.deepEqual(f.live.map(height), [4, 4, 4, 4, 2, 2, 2, 2, 2, 4, 4, 4]);
});

test('rang endroit au-dela du debut du tour : debut au milieu du dos', () => {
  const f = tube([all, { row: [k(3)], turn: true }, { row: [{ st: 'p', n: 6 }], turn: true }, { row: [k(8)], turn: true }, { row: [{ st: 'p', n: 10 }], turn: true }, all]);
  assert.deepEqual([errors(f), f.live.length], [[], 12]);
  assert.deepEqual(f.rows.map((r) => r.crossed), [undefined, undefined, 3, 3, 5, undefined]);
  assert.equal(f.rows.at(-1)?.nodes.length, 5);
});

test('marqueurs gardes a leur place, diminution de chaque cote du debut du tour', () => {
  const f = tube([{ row: [k(3), { st: 'pm' }, k(6), { st: 'pm' }, k(3)] }, { row: [k(4)], turn: true }, { row: [{ st: 'p', n: 2 }, { st: 'p2tog' }, { st: 'p2tog' }, { st: 'p' }], turn: true }, all]);
  assert.deepEqual([errors(f), f.live.length], [[], 10]);
  assert.deepEqual([...f.markers].sort((a, b) => a - b), [2, 8]);
});

test('hors d\'un rang raccourci, ou plus que le tour : erreur comme avant', () => {
  assert.deepEqual(errors(tube([{ row: [k(13)] }])), ['not-enough-loops']);
  assert.deepEqual(errors(tube([{ row: [k(4)], turn: true }, { row: [{ st: 'p', n: 13 }], turn: true }])), ['not-enough-loops']);
});

test('diagramme et dessin : le rang est aux deux bouts, sur les colonnes de ses mailles', () => {
  const f = tube([all, { row: [k(4)], turn: true }, { row: [{ st: 'p', n: 7 }], turn: true }, all, all]);
  const c = layoutChart(f);
  assert.equal(c.rows.length, 5);
  const worked = c.rows.map((r) => r.cells.map((x) => (x.kind === 'stitch' ? 'x' : '.')).join(''));
  assert.deepEqual([...worked].sort(), ['xxx.........', 'xxx.....xxxx', '........xxxx', 'xxxxxxxxxxxx', 'xxxxxxxxxxxx'].sort());
  assert.ok(buildMesh(f).points.length >= f.loops.length);
});
