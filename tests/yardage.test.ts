// Longueur de fil estimee : mailles comptees par fil, ordre de grandeur.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { floatsByYarn, gaugeOf, stitchesByYarn, yardage } from '../src/app/index.ts';
import { FORMAT, VERSION, assemble } from '../src/model/index.ts';
import type { Piece } from '../src/model/index.ts';

const knit = (...pieces: Piece[]): ReturnType<typeof assemble>['fabrics'] => assemble({ format: FORMAT, version: VERSION, title: '', pieces }).fabrics;
const all = (st: string): { st: string; until: number } => ({ st, until: 0 });

test('chaque maille compte pour le fil qui la tricote ; glissee ou en attente, elle n\'en prend pas', () => {
  const body: Piece = { name: 'a', construction: 'flat', castOn: { n: 10 }, yarn: 'A', rows: [
    { row: [all('k')] }, { row: [all('p')], yarn: 'B' }, { row: [{ st: 'sl', n: 4 }, all('k')], yarn: 'B' }, { row: [{ st: 'bo', n: 6 }, { st: 'hold', n: 4 }] }] };
  const top: Piece = { name: 'b', construction: 'flat', yarn: 'A', start: [{ take: 'held', of: 'a', n: 4 }], rows: [{ row: [all('k')] }] };
  const n = stitchesByYarn(knit(body, top));
  // montage 10, un rang de 10, 6 rabattues, 4 reprises et tricotees
  assert.deepEqual([n.get('B'), n.get('A')], [16, 30]);
});

test('un carre de 10 cm en 22 mailles et 30 rangs : une douzaine de metres', () => {
  const m = yardage(knit({ name: '', construction: 'flat', castOn: { n: 22 }, rows: [{ repeat: [{ row: [all('k')] }, { row: [all('p')] }], times: 15 }] }), { sts: 22, rows: 30 });
  assert.deepEqual([...m.keys()], ['A']);
  assert.ok((m.get('A') as number) > 11 && (m.get('A') as number) < 16, String(m.get('A')));
});

test('jacquard : le fil qui passe derriere compte, sauf la ou il serait coupe', () => {
  const k = (n: number, yarn: string): { st: string; n: number; yarn: string } => ({ st: 'k', n, yarn });
  const f = knit({ name: '', construction: 'flat', castOn: { n: 40 }, yarn: 'A', rows: [{ row: [k(1, 'A'), k(3, 'B'), k(1, 'A'), k(30, 'B'), k(5, 'A')] }] });
  assert.deepEqual([...floatsByYarn(f, 100)].sort(), [['A', 33], ['B', 1]]);
  assert.deepEqual([...floatsByYarn(f, 20)].sort(), [['A', 3], ['B', 1]]);
  const gauge = { sts: 20, rows: 28 };
  const plain = knit({ name: '', construction: 'flat', castOn: { n: 40 }, yarn: 'A', rows: [{ row: [k(2, 'A'), k(33, 'B'), k(5, 'A')] }] });
  const more = (yardage(f, gauge).get('A') as number) - (yardage(plain, gauge).get('A') as number);
  assert.ok(Math.abs(more - (3 * 0.5 * 1.1) / 100) < 1e-9, String(more)); // 3 mailles de 0,5 cm
});

test('echantillon d\'un patron ouvert : les rangs donnes a la main l\'emportent', () => {
  const pattern = { format: FORMAT, version: VERSION, title: '', pieces: [], notes: 'Échantillon : 22 m. et 30 rangs = 10 cm.' } as const;
  assert.deepEqual(gaugeOf({ pattern: { ...pattern, pieces: [] } }), { sts: 22, rows: 30 });
  assert.deepEqual(gaugeOf({ pattern: { ...pattern, pieces: [] }, rowsPer10: 28 }), { sts: 22, rows: 28 });
  assert.equal(gaugeOf({ pattern: { ...pattern, pieces: [], notes: '' } }), undefined);
});
