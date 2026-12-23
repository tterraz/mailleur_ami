// Rabattage ajoure : « yo, bind off yo » (point `yobo`), mailles restantes d'un rang, sur des patrons inventes.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocument } from '../src/app/index.ts';
import type { PatternDocument } from '../src/app/index.ts';
import { cellRuns, selectCells } from '../src/app/selection.ts';
import { chartSvg, layoutChart } from '../src/chart/index.ts';
import { copyBlock } from '../src/edit/clipboard.ts';
import { knitPattern, sideLoops } from '../src/model/index.ts';
import type { Fabric, Pattern, Row } from '../src/model/index.ts';
import { buildMesh, drawYarn, relax } from '../src/render/index.ts';
import { readText, writeText } from '../src/text/index.ts';

const errors = (d: PatternDocument): string[] => d.diagnostics.filter((x) => x.severity === 'error').map((x) => x.message);
const en = (n: number, row: string): PatternDocument => openDocument('t.txt', `Edge\nGauge: 20 sts x 30 rows = 10 cm\nBAND:\nCO ${n} sts.\nK 2 rows.\n${row}\n`, { pages: [] });
const last = (d: PatternDocument): string => {
  const f = d.fabrics[0] as Fabric;
  return (f.rows.at(-1)?.nodes ?? []).map((n) => f.nodes[n]?.st).join(' ');
};
const PICOT = 'Last Row: * BO 1 st, yo, BO yo, BO 2 sts, yo, BO yo; rep from * around, BO rem sts.';
const UNIT = 'bo yobo bo bo yobo';

test('repetition ajouree, puis les mailles qui restent, selon leur nombre', () => {
  for (const [n, rest] of [[6, ''], [7, ' bo'], [8, ' bo bo']] as const) {
    const d = en(n, PICOT);
    assert.deepEqual(errors(d), []);
    assert.equal(last(d), `${UNIT} ${UNIT}${rest}`);
    assert.equal(d.fabrics[0]?.live.length, 0);
  }
});

test('en francais, « bind off remaining sts », fil du jete rabattu', () => {
  const d = openDocument('t.txt', `Bord
Échantillon : 20 m x 30 rangs = 10 cm
BANDE
Monter 7 m.
Rang 1 : end.
Rang suivant : *rabattre 1 m., 1 jeté, rabattre le jeté, rabattre 2 m., 1 jeté puis rabattre le jeté*, répéter de * à * jusqu'à la fin, rabattre les m. restantes.
`, { pages: [] });
  assert.deepEqual(errors(d), []);
  assert.equal(last(d), `${UNIT} ${UNIT} bo`);
  const two = en(8, 'Next row: BO 3 sts, k1, bind off remaining sts.');
  assert.deepEqual(errors(two), []);
  assert.equal(last(two), 'bo bo bo k bo bo bo bo');
  const p = en(3, 'Row 3: *BO 1 st, yo, bind off yo; rep from * to end.').pattern as Pattern;
  p.yarns = { CC: { color: '#336699' } };
  (p.pieces[0]?.rows.at(-1) as Row).yarn = 'CC';
  const f = knitPattern(p)[0] as Fabric;
  assert.deepEqual(f.nodes.filter((n) => n.st === 'yobo').map((n) => n.yarn), ['CC', 'CC', 'CC']);
});

test('ecrit et relu dans les deux langues ; bord rabattu pris en entier', () => {
  const d = en(7, PICOT);
  const p = d.pattern as NonNullable<typeof d.pattern>;
  for (const lang of ['fr', 'en'] as const) assert.deepEqual(readText(writeText(p, lang), lang).pattern?.pieces, p.pieces, lang);
  // deux premiers rabats d'un rang separes par un jete : le bord les compte tous les deux
  const f = en(6, 'Row 3: BO 1 st, yo, bind off yo, BO 1 st, k to end.').fabrics[0] as Fabric;
  assert.deepEqual(errors(d), []);
  assert.equal(sideLoops(f, f.rows[2]?.side === 'RS' ? 'right-edge' : 'left-edge', 3, 3, 0, true).length, 3);
});

test('dessine : entre deux cases du diagramme, une maille de chainette au tricot', () => {
  const d = en(6, PICOT);
  const f = d.fabrics[0] as Fabric;
  const c = layoutChart(f);
  // pas de colonne de plus : le jete est sur le trait, entre deux mailles rabattues
  assert.equal(c.width, 6);
  assert.deepEqual(c.rows.at(-1)?.cells.map((x) => (x.kind === 'stitch' ? `${x.symbol}${x.yobo === undefined ? '' : ' o'}` : x.kind)), ['bo o', 'bo', 'bo o', 'bo o', 'bo', 'bo o']);
  assert.ok(c.symbols.includes('yobo'), 'dans la legende');
  assert.equal((chartSvg(c, { legend: false }).match(/<circle [^>]*r="3.2"/g) ?? []).length, 4);
  const picot = f.nodes.find((n) => n.st === 'yobo')?.id as number;
  assert.equal(cellRuns(c, new Set([picot])).length, 1, 'montre dans la case de sa maille');
  assert.throws(() => copyBlock((d.pattern as NonNullable<typeof d.pattern>), f, c, selectCells(c, { x: 0, r: 2 }, { x: 5, r: 2 }).nodes), /recopier dans le texte/);
  // sans maille rabattue avant lui : une case
  const alone = en(6, 'Row 3: *yo, bind off yo, BO 3 sts; rep from * to end.').fabrics[0] as Fabric;
  assert.ok(layoutChart(alone).rows.at(-1)?.cells.some((x) => x.kind === 'stitch' && x.symbol === 'yobo'));
  const mesh = buildMesh(f);
  const drawn = drawYarn(f, mesh, relax(mesh));
  const picots = f.nodes.filter((n) => n.st === 'yobo').map((n) => n.id);
  assert.equal(picots.length, 4);
  for (const n of picots) assert.ok(drawn.strands.some((s) => s.node === n && s.part === 'chain'));
  assert.ok(drawn.strands.every((s) => s.curve.every(Number.isFinite)));
});
