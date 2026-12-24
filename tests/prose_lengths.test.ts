// Longueurs laissees au choix par le patron (patrons inventes).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocument, reopen } from '../src/app/index.ts';
import type { PatternDocument } from '../src/app/index.ts';

const open = (text: string, opts = {}): PatternDocument => openDocument('essai.txt', text, opts);
const rows = (d: PatternDocument, k = 0): number | undefined => d.fabrics[k]?.rows.length;
const errors = (d: PatternDocument): string[] => d.diagnostics.filter((x) => x.severity === 'error').map((x) => x.code);
const said = (d: PatternDocument, code: string): string => d.diagnostics.filter((x) => x.code === code).map((x) => x.message).join('\n');

const SLEEVE = `Sizes: S (M)
Gauge: 20 sts x 30 rows = 10 cm
### Sleeve
Cast on 40 (44) sts and join in the round.
Knit 10 rounds.
Work even until 5 cm less than desired sleeve length.
Purl 1 round.
Bind off.
`;

test('manche : valeur courante de la taille, puis celle de l\'utilisateur', () => {
  const d = open(SLEEVE);
  assert.deepEqual(errors(d), []);
  assert.deepEqual(d.asked, [{ line: 6, label: 'Longueur de manche', cm: 43 }]);
  assert.match(said(d, 'length-asked'), /43 cm, laissée au choix par le patron, valeur courante en S .*moins 5 = 114 rangs : 10 déjà tricotés, 104 de plus/);
  const usual = rows(d) as number;
  const longer = reopen(d, { lengths: { 6: 50 } });
  assert.equal(rows(longer), usual + 21); // 7 cm a 3 rangs par cm
  assert.match(said(longer, 'length-asked'), /50 cm, choisie/);
  assert.equal(rows(reopen(longer, { size: 1 })), usual + 21, 'gardee dans une autre taille');
  assert.equal(rows(reopen(longer, { lengths: {} })), usual);
});

test('longueur deja depassee : aucun rang de plus, et c\'est dit', () => {
  const d = open(SLEEVE, { lengths: { 6: 7 } });
  assert.deepEqual(errors(d), []);
  assert.match(said(d, 'length-asked'), /aucun de plus, la pièce fera 8,3 cm/);
});

test('sans valeur sure : demandee, puis tricotee', () => {
  const text = SLEEVE.replace('S (M)', '4 years (8 years)');
  const d = open(text);
  assert.deepEqual(errors(d), ['length-asked']);
  assert.deepEqual(d.asked, [{ line: 6, label: 'Longueur de manche' }]);
  assert.deepEqual(errors(reopen(d, { lengths: { 6: 30 } })), []);
});

test('jambe : hauteur donnee par l\'autre version du patron', () => {
  const d = open(`Gauge: 20 sts x 30 rows = 10 cm
### Leg, first version
Cast on 24 sts and join in the round.
Knit until leg measures 12 cm total.
Bind off.
### Leg, second version
Cast on 24 sts and join in the round.
Continue until sock is 2 cm less than total desired length.
Bind off.
`);
  assert.deepEqual(errors(d), []);
  assert.deepEqual(d.asked, [{ line: 8, label: 'Hauteur de jambe', cm: 12 }]);
  assert.match(said(d, 'length-asked'), /celle de l'autre version .*moins 2 = 30 rangs/);
});

test('en francais', () => {
  const d = open(`Tailles : S (M)
Échantillon : 20 m. et 30 rangs = 10 cm
### Manche
Monter 40 (44) mailles.
Tricoter 10 rangs en jersey.
Tricoter droit jusqu'à 5 cm de moins que la longueur de manche désirée.
Rabattre toutes les mailles.
`);
  assert.deepEqual(errors(d), []);
  assert.deepEqual(d.asked, [{ line: 6, label: 'Longueur de manche', cm: 43 }]);
});
