// Proportions du tricot a plat (`src/render/proportion.ts`) : un carre d'echantillon est carre.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocument, stretchOf } from '../src/app/index.ts';
import type { PatternDocument } from '../src/app/index.ts';
import type { Fabric } from '../src/model/index.ts';
import { buildMesh, relax, renderFabric } from '../src/render/index.ts';

const open = (rows: string, note = ''): PatternDocument => openDocument('t.txt', `# Carré\n\n${note}\n\nMonter 22 m.\n${rows}`);
const garter = 'Rangs 1 à 30 : m. end. jusqu\'à la fin.';
const jersey = 'Rang 1 : m. end. jusqu\'à la fin.\nRang 2 : m. env. jusqu\'à la fin.\nRépéter les rangs 1 à 2 encore 14 fois.';
/** Hauteur d'un rang, en largeurs de maille, une fois le tricot en place. */
function shape(doc: PatternDocument): number {
  const f = doc.fabrics[0] as Fabric;
  const mesh = buildMesh(f, false, stretchOf(doc));
  const at = relax(mesh);
  const spot = (r: number, i: number): [number, number] => { const p = mesh.ofLoop[f.rows[r - 1]?.needle?.[i] as number] as number; return [at.x[p] as number, at.y[p] as number]; };
  const [low, high, side] = [spot(8, 11), spot(22, 11), spot(8, 4)];
  return (Math.abs(high[1] - low[1]) / 14) / (Math.abs(side[0] - low[0]) / 7);
}

test('la hauteur des rangs suit l\'echantillon', () => {
  for (const [sts, rows] of [[22, 30], [22, 26], [20, 27.5]] as const) {
    const doc = open(jersey, `Échantillon : ${sts} m. et ${String(rows).replace('.', ',')} rangs = 10 cm.`);
    assert.ok(Math.abs(shape(doc) - sts / rows) < 0.03, `${sts} x ${rows} : ${shape(doc)}`);
  }
});

test('sans echantillon complet : proportions usuelles ; hors bornes : limite', () => {
  assert.equal(stretchOf(open(jersey)), 1);
  assert.equal(stretchOf(open(jersey, 'Échantillon : 22 m. = 10 cm.')), 1);
  assert.equal(stretchOf(open(jersey, 'Échantillon : 40 m. et 10 rangs = 10 cm.')), 1.4);
  assert.equal(stretchOf(open(jersey, 'Échantillon : 10 m. et 60 rangs = 10 cm.')), 0.7);
});

test('echantillon au point mousse : rangs deja serres, a peine changes', () => {
  const k = stretchOf(open(garter, 'Échantillon : 22 m. et 44 rangs = 10 cm.'));
  assert.ok(Math.abs(k - 1) < 0.05, String(k));
});

test('le facteur ne change que les hauteurs du dessin', () => {
  const f = open(jersey).fabrics[0] as Fabric;
  const [a, b] = [renderFabric(f), renderFabric(f, 1.2)];
  assert.ok(Math.abs(a.width - b.width) < 0.3);
  assert.ok(b.height > 1.12 * a.height);
});
