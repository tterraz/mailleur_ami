// Bordure tricotee avec les mailles d'un ouvrage (`src/text/prose_border.ts`) : patrons inventes, en francais et en anglais.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocument } from '../src/app/index.ts';
import type { PatternDocument } from '../src/app/index.ts';
import { writeText } from '../src/text/index.ts';

const open = (lines: string[]): PatternDocument => openDocument('chale.txt', lines.join('\n\n'), { pages: [] });
const errors = (d: PatternDocument): string[] => d.diagnostics.filter((x) => x.severity === 'error').map((x) => x.message);
const border = (d: PatternDocument): string | undefined => d.reading.find((x) => x.code === 'border')?.message;

/** Chale de `n` mailles et `rows` rangs, bordure de 5 mailles (4 montees) : une maille du chale tous les 2 rangs. */
const shawl = (n: number, rows: number, first = 'Row 1: K5', second = 'Row 2: K2, YO, K2tog, K2tog'): string[] => ['# Small shawl', 'Instructions:', `CO ${n} sts.`,
  `Rows 1-${rows}: Knit.`, 'Prepare for Edging:', 'CO 4 sts at the end of the shawl', 'Knit 5 sts', 'Begin Edging:', first, second,
  'Continue to work edging until all sts are bound off.'];

test('bordure montee au bout d\'un rang endroit : a gauche, une maille du chale a la fin des rangs envers', () => {
  const d = open(shawl(9, 3));
  assert.deepEqual(errors(d), []);
  const [body, edge] = d.fabrics;
  assert.ok(body && edge);
  assert.deepEqual([body.piece, edge.piece], ['Shawl', 'Edging']);
  assert.equal(edge.rows.length, 1 + 2 * 8 + 1);
  assert.equal(edge.rows[0]?.side, 'WS');
  assert.equal(edge.live.length, 0);
  assert.match(border(d) ?? '', /prend les 9 mailles de « Shawl » : une au départ, puis 1 tous les 2 rangs, 8 fois ; ses 5 mailles sont ensuite rabattues/);
  // les mailles du chale sont prises de proche en proche, depuis celle du depart
  const taken = [...edge.start, ...edge.beside].map((l) => edge.loops[l]?.origin?.loop).filter((l) => l !== undefined);
  assert.deepEqual(taken, [...body.live].reverse());
});

test('bordure montee au bout d\'un rang envers : a droite, dans l\'autre sens', () => {
  const d = open(shawl(9, 4));
  assert.deepEqual(errors(d), []);
  const [body, edge] = d.fabrics;
  assert.ok(body && edge);
  assert.equal(edge.rows[0]?.side, 'RS');
  const origins = (list: readonly number[]): (number | undefined)[] => list.map((l) => edge.loops[l]?.origin?.loop);
  assert.deepEqual(origins(edge.start), [undefined, undefined, undefined, undefined, body.live[0]]);
  assert.deepEqual(origins(edge.beside), body.live.slice(1));
});

test('le patron reecrit se relit pareil', () => {
  const d = open(shawl(9, 3));
  assert.ok(d.pattern);
  for (const lang of ['fr', 'en'] as const) {
    const again = openDocument('x.txt', writeText(d.pattern, lang), { lang });
    assert.deepEqual(errors(again), []);
    assert.deepEqual(again.fabrics.map((f) => f.rows.map((r) => r.count)), d.fabrics.map((f) => f.rows.map((r) => r.count)));
    assert.deepEqual(again.fabrics[1]?.beside.map((l) => again.fabrics[1]?.loops[l]?.origin), d.fabrics[1]?.beside.map((l) => d.fabrics[1]?.loops[l]?.origin));
  }
});

test('mailles du chale en trop : dites', () => {
  // deux mailles du chale par reprise de quatre rangs, huit a prendre apres le depart : juste ; neuf : une de trop
  const four = (n: number): PatternDocument => open([...shawl(n, 3).slice(0, -1), 'Row 3: K5', 'Row 4: K4, SSK', 'Continue to work edging until all sts are bound off.']);
  assert.deepEqual(errors(four(9)), []);
  assert.doesNotMatch(border(four(9)) ?? '', /il en reste/);
  assert.match(border(four(10)) ?? '', /2 tous les 4 rangs, 4 fois \(il en reste 1\)/);
});

test('comptes qui ne tombent pas juste, ou rang sans diminution a la fin : rien n\'est relie', () => {
  for (const second of ['Row 2: K2, K2tog, K2tog', 'Row 2: K4, K2tog, K2tog', 'Row 2: K2tog, YO, K4']) {
    const d = open(shawl(9, 3, 'Row 1: K5', second));
    assert.equal(border(d), undefined, second);
    assert.ok(errors(d).some((m) => m.includes('Knit 5 sts')), second);
    assert.equal(d.fabrics[1]?.beside.length, 0, second);
  }
});

test('en francais', () => {
  const d = open(['# Petit châle', 'Instructions :', 'Monter 9 mailles.', 'Rangs 1 à 3 : tricoter à l\'endroit.', 'Bordure :', 'Monter 4 m. au bout du châle.', 'Tricoter 5 m. à l\'endroit.',
    'Rang 1 : 5 m. end.', 'Rang 2 : 2 m. end., 1 jeté, 2 m. ens. à l\'end., 2 m. ens. à l\'end.', 'Continuer la bordure jusqu\'à ce que toutes les mailles soient rabattues.']);
  assert.deepEqual(errors(d), []);
  assert.match(border(d) ?? '', /« Bordure » prend les 9 mailles de « Châle »/);
  assert.equal(d.fabrics[1]?.rows.length, 18);
});
