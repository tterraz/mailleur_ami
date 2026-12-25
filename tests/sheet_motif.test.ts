// Motif colle depuis un tableur (`src/motif/sheet.ts`).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EditRefused } from '../src/edit/index.ts';
import { colorAt, sheetColor, sheetMotif } from '../src/motif/index.ts';
import type { Motif, SheetCell } from '../src/motif/index.ts';

const FILL: Record<string, string> = { r: '#cc0000', b: '#0000ff', w: '#ffffff' };
/** Une lettre par case : couleur de `FILL`, « . » sans couleur, un chiffre pour un numero. */
const cells = (...rows: string[]): SheetCell[][] => rows.map((r) => [...r].map((c) => (FILL[c] ? { fill: FILL[c], text: '' } : { text: c === '.' ? '' : c })));
const letters = (...rows: string[]): SheetCell[][] => rows.map((r) => [...r].map((c) => ({ text: c === '.' ? '' : c })));
/** Du haut vers le bas, comme dans le tableur. */
const seen = (m: Motif): string[] => Array.from({ length: m.height }, (_, i) => Array.from({ length: m.width }, (_, x) => colorAt(m, x, m.height - 1 - i)).join(''));

test('couleurs des cases : une case, une maille ; fond au bord ; case sans couleur, blanche', () => {
  const m = sheetMotif(cells('....', '.rb.', '.wr.'), 'x');
  assert.deepEqual(seen(m), ['0000', '0120', '0010']);
  assert.deepEqual(m.colors, ['#ffffff', '#cc0000', '#0000ff']);
  assert.deepEqual(sheetMotif(cells('rrr', 'rbr', 'rrr'), 'x').colors, ['#cc0000', '#0000ff']);
});

test('numeros des mailles et des rangs : retires, meme sur deux bords ; rangs inegaux completes', () => {
  assert.deepEqual(seen(sheetMotif(cells('rrb3', 'rbr2', 'brr1', '321.'), 'x')), ['001', '010', '100']);
  assert.deepEqual(seen(sheetMotif(cells('.rr', '.br', '.rr'), 'x')), ['100', '120', '100'].map((r) => r.replace(/[01]/g, (c) => (c === '1' ? '1' : '0'))));
  assert.deepEqual(seen(sheetMotif([...cells('rrr'), ...cells('r')], 'x')), ['000', '011']);
});

test('grille sans couleur : une couleur par lettre', () => {
  const m = sheetMotif(letters('....', '.XO.', '.X..'), 'x');
  assert.deepEqual(seen(m), ['0000', '0120', '0100']);
  assert.equal(new Set(m.colors).size, 3);
});

test('refus dits : une couleur, trop de couleurs, trop grande', () => {
  const refused = (c: SheetCell[][], why: RegExp): void => assert.throws(() => sheetMotif(c, 'x'), (e) => e instanceof EditRefused && why.test(e.message));
  refused(cells('rr', 'rr'), /une seule couleur/);
  refused(letters('abcdefghi'), /9 textes différents/);
  refused(cells('r'.repeat(150) + 'b'.repeat(51)), /201 × 1/);
});

test('couleurs ecrites', () => {
  assert.deepEqual(['rgb(204, 0, 0)', '#CC0000', 'rgba(1, 2, 3, 0)', '', 'transparent'].map(sheetColor), ['#cc0000', '#cc0000', undefined, undefined, undefined]);
});
