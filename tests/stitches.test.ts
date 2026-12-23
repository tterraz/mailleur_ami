import assert from 'node:assert/strict';
import { test } from 'node:test';
import { baseStitches, stitch } from '../src/model/index.ts';
import type { StitchDef } from '../src/model/index.ts';

function consistent(d: StitchDef): void {
  const used = new Set<number>();
  const taken = d.consumes + (d.beside ?? 0); // les mailles du bord viennent apres celles de l'aiguille
  for (const o of d.outputs) {
    for (const i of o.from) {
      assert.ok(Number.isInteger(i) && i >= 0 && i < taken, `${d.id} : indice ${i}`);
      used.add(i);
    }
    if (o.kind === 'slip') assert.equal(o.from.length, 1, `${d.id} : maille glissee`);
  }
  // Toute boucle consommee est traversee par une boucle produite, sauf au rabattage et si elle est mise en attente.
  if (d.closes || d.id === 'hold') assert.equal(d.outputs.length, 0);
  else assert.equal(used.size, taken, `${d.id} : boucle consommee perdue`);
  if (d.wsEquivalent) {
    const w = stitch(d.wsEquivalent);
    assert.ok(w, `${d.id} : equivalent envers inconnu`);
    assert.equal(w.consumes, d.consumes);
    assert.equal(w.outputs.length, d.outputs.length);
    assert.equal(w.wsEquivalent, d.id, `${d.id} : equivalent envers non reciproque`);
  }
}

test('points de la bibliotheque coherents', () => {
  const ids = new Set<string>();
  for (const d of baseStitches()) {
    assert.ok(!ids.has(d.id), `${d.id} en double`);
    ids.add(d.id);
    consistent(d);
    assert.equal(stitch(d.id), d);
  }
});

test('comptes des points courants', () => {
  const counts: [string, number, number][] = [
    ['k', 1, 1], ['yo', 0, 1], ['k2tog', 2, 1], ['ssk', 2, 1], ['s2kp', 3, 1], ['kfb', 1, 2],
    ['m1l', 0, 1], ['co', 0, 1], ['bo', 1, 0], ['sl-wyib', 1, 1], ['3/3RC', 6, 6], ['2/1LPC', 3, 3],
  ];
  for (const [id, c, p] of counts) {
    const d = stitch(id);
    assert.ok(d, id);
    assert.deepEqual([d.consumes, d.outputs.length], [c, p], id);
  }
});

test('torsades : permutation des boucles et croisement', () => {
  for (const id of ['1/1LC', '1/1RC', '2/2LC', '2/2RC', '1/2LC', '1/2RC', '2/1LPC', '2/1RPC', '3/2LC']) {
    const d = stitch(id);
    assert.ok(d, id);
    consistent(d);
    const from = d.outputs.map((o) => o.from[0]);
    assert.deepEqual([...from].sort(), Array.from({ length: d.consumes }, (_, i) => i), id);
  }
  // 2/2 LC : 2 mailles devant sur l'aiguille a torsade, 2 tricotees, puis les 2 de devant.
  const lc = stitch('2/2LC') as StitchDef;
  assert.deepEqual(lc.outputs.map((o) => [o.from[0], o.cross]), [[2, 'back'], [3, 'back'], [0, 'front'], [1, 'front']]);
  // 1/2 RC : 2 mailles derriere, 1 tricotee (devant), puis les 2.
  const rc = stitch('1/2RC') as StitchDef;
  assert.deepEqual(rc.outputs.map((o) => [o.from[0], o.cross]), [[2, 'front'], [0, 'back'], [1, 'back']]);
  // 2/1 LPC : la maille du dessous a l'envers.
  const lpc = stitch('2/1LPC') as StitchDef;
  assert.deepEqual(lpc.outputs.map((o) => o.kind), ['purl', 'knit', 'knit']);
  assert.equal(stitch('2/2XC'), undefined);
  assert.equal(stitch('tricot'), undefined);
});
