import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Fabric } from '../src/model/index.ts';
import { fixtures, knit } from './outils.ts';

/** Chaque boucle est consommee une fois au plus, et celles qui ne le sont pas restent sur l'aiguille. */
function invariants(f: Fabric): void {
  const consumed = new Set<number>();
  for (const n of f.nodes) {
    for (const l of n.inputs) {
      assert.ok(!consumed.has(l), `${f.piece} : boucle ${l} consommee deux fois`);
      consumed.add(l);
    }
    for (const l of n.outputs) assert.equal(f.loops[l]?.node, n.id);
  }
  const free = f.loops.filter((l) => !consumed.has(l.id)).map((l) => l.id).sort((a, b) => a - b);
  assert.deepEqual([...f.live].sort((a, b) => a - b), free, `${f.piece} : boucles vivantes`);
}

function counts(f: Fabric): number[] {
  return f.rows.map((r) => r.count);
}

for (const name of fixtures('justes')) {
  test(`patron juste ${name} : sans diagnostic, graphe coherent`, () => {
    const f = knit('justes', name);
    assert.deepEqual(f.diagnostics, []);
    assert.ok(f.complete);
    invariants(f);
  });
}

test('cotes 2/2 : 10 rangs de 24 mailles, endroit et envers alternes', () => {
  const f = knit('justes', 'cotes_2_2.json');
  assert.deepEqual(counts(f), Array(10).fill(24));
  assert.deepEqual(f.rows.map((r) => r.side), ['RS', 'WS', 'RS', 'WS', 'RS', 'WS', 'RS', 'WS', 'RS', 'WS']);
  // Rang 2 (envers) : il commence par les mailles finies a l'envers au rang 1, tricotees a l'endroit.
  const row1 = f.rows[0]?.nodes.map((n) => f.nodes[n]?.st);
  const row2 = f.rows[1]?.nodes.map((n) => f.nodes[n]?.st);
  assert.deepEqual(row1?.slice(0, 4), ['k', 'k', 'p', 'p']);
  assert.deepEqual(row2?.slice(0, 4), ['k', 'k', 'p', 'p']);
  // Au-dessus d'une maille endroit du rang 1, le rang 2 fait une maille envers (meme aspect sur l'endroit).
  const above = new Map<number, string>();
  for (const id of f.rows[1]?.nodes ?? []) {
    const n = f.nodes[id];
    if (n) above.set(n.inputs[0] as number, n.st);
  }
  for (const id of f.rows[0]?.nodes ?? []) {
    const n = f.nodes[id];
    if (n) assert.equal(above.get(n.outputs[0] as number), n.st === 'k' ? 'p' : 'k');
  }
});

test('plumes et eventail : 36 mailles a chaque rang, 6 jetes par motif', () => {
  const f = knit('justes', 'plumes_eventail.json');
  assert.deepEqual(counts(f), Array(12).fill(36));
  const row3 = f.rows[2]?.nodes.map((n) => f.nodes[n]?.st) ?? [];
  assert.equal(row3.filter((s) => s === 'yo').length, 12);
  assert.equal(row3.filter((s) => s === 'k2tog').length, 12);
});

test('chale triangle : une maille de plus par rang, rabattu a la fin', () => {
  const f = knit('justes', 'chale_triangle.json');
  assert.deepEqual(counts(f), [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 0]);
  assert.equal(f.live.length, 0);
});

test('torsade : la maille croisee devant vient des deux premieres du groupe', () => {
  const f = knit('justes', 'torsade.json');
  assert.equal(f.rows.length, 16);
  const c = f.nodes.find((n) => n.st === '2/2LC');
  assert.ok(c);
  const from = c.outputs.map((l) => [f.loops[l]?.from[0], f.loops[l]?.cross]);
  const expected = [[c.inputs[2], 'back'], [c.inputs[3], 'back'], [c.inputs[0], 'front'], [c.inputs[1], 'front']];
  assert.deepEqual(from, expected);
  assert.equal(f.nodes.filter((n) => n.st === '2/2LC').length, 4);
});

test('bonnet : tours toujours sur l\'endroit, diminutions jusqu\'a 8 mailles', () => {
  const f = knit('justes', 'bonnet.json');
  assert.ok(f.rows.every((r) => r.side === 'RS'));
  assert.equal(f.rows.length, 8 + 20 + 11);
  assert.deepEqual(counts(f).slice(28), [72, 72, 64, 64, 56, 48, 40, 32, 24, 16, 8]);
  // En rond, chaque tour reprend au debut : la premiere maille du tour 2 est faite sur celle du tour 1.
  const first = (r: number): number => f.rows[r]?.nodes[0] as number;
  assert.equal(f.nodes[first(1)]?.inputs[0], f.nodes[first(0)]?.outputs[0]);
});

test('rangs raccourcis : on tourne apres 6 mailles, les 4 autres attendent', () => {
  const f = knit('justes', 'rangs_raccourcis.json');
  assert.deepEqual(f.rows.map((r) => [r.side, r.nodes.length, r.count, r.turned]),
    [['RS', 10, 10, false], ['WS', 6, 10, true], ['RS', 6, 10, false], ['WS', 10, 10, false]]);
  // Le rang 3 reprend les 6 mailles du rang 2, dans l'ordre inverse.
  const r2 = f.rows[1]?.nodes.map((n) => f.nodes[n]?.outputs[0]) ?? [];
  const r3 = f.rows[2]?.nodes.map((n) => f.nodes[n]?.inputs[0]) ?? [];
  assert.deepEqual(r3, [...r2].reverse());
});

test('jacquard et mosaique : couleurs par maille, la maille glissee garde son fil', () => {
  const f = knit('justes', 'jacquard_mosaique.json');
  const yarns = (r: number): (string | undefined)[] =>
    f.rows[r]?.nodes.map((n) => f.loops[f.nodes[n]?.outputs[0] as number]?.yarn) ?? [];
  assert.deepEqual(yarns(0), ['A', 'B', 'A', 'B', 'A', 'B', 'A', 'B']);
  // Tour 2 tricote en B : les mailles A glissees restent A (principe de la mosaique).
  assert.deepEqual(yarns(1), ['A', 'B', 'A', 'B', 'A', 'B', 'A', 'B']);
  const slipped = f.nodes.filter((n) => n.st === 'sl-wyib');
  assert.equal(slipped.length, 4);
  for (const n of slipped) assert.equal(f.loops[n.outputs[0] as number]?.kind, 'slip');
});

test('rabattage : 5 mailles puis toutes', () => {
  const f = knit('justes', 'rabattage.json');
  assert.deepEqual(counts(f), [15, 15, 0]);
  assert.equal(f.nodes.filter((n) => n.st === 'bo').length, 20);
});

test('talon en rond : allers et retours sur 4 mailles, puis tours complets', () => {
  const f = knit('justes', 'talon_en_rond.json');
  assert.deepEqual(f.rows.map((r) => [r.side, r.nodes.length]),
    [['RS', 8], ['RS', 4], ['WS', 4], ['RS', 4], ['WS', 4], ['RS', 8], ['RS', 8]]);
  // Les 4 mailles du dessus du pied (indices 4 a 7) attendent pendant le talon : le tour 6 les reprend
  // la ou le tour 1 les avait laissees.
  const r1 = f.rows[0]?.nodes.map((n) => f.nodes[n]?.outputs[0]) ?? [];
  const r6 = f.rows[5]?.nodes.map((n) => f.nodes[n]?.inputs[0]) ?? [];
  assert.deepEqual(r6.slice(4), r1.slice(4));
});
