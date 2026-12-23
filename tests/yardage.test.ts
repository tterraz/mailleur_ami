// Longueur de fil estimee : mailles comptees par fil, ordre de grandeur.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { stitchesByYarn, yardage } from '../src/app/index.ts';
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
