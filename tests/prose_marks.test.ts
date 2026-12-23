// Empiecement de bas en haut : diminutions rythmees, placees a des marqueurs comptes, col de hauteur libre. Patrons inventes.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocument } from '../src/app/index.ts';
import type { PatternDocument } from '../src/app/index.ts';
import type { Row } from '../src/model/index.ts';
import { standFor } from '../src/render/index.ts';
import { itemsText } from '../src/text/index.ts';

const errors = (d: PatternDocument): string[] => d.diagnostics.filter((x) => x.severity === 'error').map((x) => x.message);
const codes = (d: PatternDocument, code: string): string[] => d.diagnostics.filter((x) => x.code === code).map((x) => x.message);
const counts = (d: PatternDocument, piece = 0): number[] => (d.fabrics[piece]?.rows ?? []).map((r) => r.count);
const texts = (d: PatternDocument, piece = 0): string[] => (d.fabrics[piece]?.rows ?? []).map((r) =>
  itemsText((r.source.path.reduce((o, k) => (o as Record<string, unknown>)[k as string], d.pattern as unknown) as Row).row, 'en'));

const fr = (...lines: string[]): PatternDocument => openDocument('t.txt', ['PULL', 'Échantillon : 20 m. et 30 rangs = 10 cm.', '### Empiècement',
  'Monter 44 m. et fermer en rond.', ...lines].join('\n\n'), { pages: [], size: 0 });
const en = (...lines: string[]): PatternDocument => openDocument('t.txt', ['PULLOVER', 'Gauge: 20 sts and 30 rows = 4 inches', '### Yoke',
  'Cast on 44 sts, place marker and join for working in the round.', ...lines].join('\n\n'), { pages: [], size: 0 });

/** Quatre parties de 7 et 13 mailles, une maille de raglan entre elles, un marqueur de chaque cote. */
const MARKED_FR = 'Tour 1 : 1 m end, pm, 7 m end, pm, 1 m end, pm, 13 m end, pm, 1 m end, pm, 7 m end, pm, 1 m end, pm, 13 m end, pm.';
const MARKED_EN = 'Round 1: k1, pm, k7, pm, k1, pm, k13, pm, k1, pm, k7, pm, k1, pm, k13, pm.';

test('« après » un marqueur que suit une seule maille : la diminution se fait avant lui', () => {
  const d = fr('Tour 1 : 1 m end, pm, 18 m end, pm, 1 m end, pm, 24 m end, pm.', 'Tricotez toutes les mailles à l\'endroit au tour suivant. Effectuez 4 diminutions tous les 2 tours.',
    'Pour diminuer : 1 surjet simple après les 1er et 3e repères, puis 2 m ens end après les 2e et 4e repères.', 'Continuez ces diminutions jusqu\'à obtenir 32 m.');
  assert.deepEqual(errors(d), []);
  assert.deepEqual(counts(d), [44, 44, 40, 40, 36, 36, 32]);
  assert.equal(texts(d)[2], Array(2).fill('k1, sm, ssk, k to 2 sts before marker, k2tog, sm').join(', '));
  assert.match(codes(d, 'placed')[0] ?? '', /marqueurs 2, 4 /);
  assert.match(codes(d, 'shaping')[0] ?? '', /3 fois : de 44 à 32 mailles/);
});

test('decreases placed as written: no guess reported', () => {
  const d = en(MARKED_EN, 'Knit all sts on the next round. Work 8 decreases, every 3rd round.',
    'To decrease: k2tog before the 2nd, 4th, 6th and 8th markers, and ssk after the 1st, 3rd, 5th and 7th markers.', 'Work these decreases until 28 sts remain.');
  assert.deepEqual(errors(d), []);
  assert.deepEqual(codes(d, 'placed'), []);
  assert.deepEqual(counts(d), [44, 44, 36, 36, 36, 28]);
  assert.equal(texts(d)[2], '[k1, sm, ssk, k to 2 sts before marker, k2tog, sm] 4 times');
});

test('places non dites : aux deux bouts des parties les plus larges', () => {
  for (const d of [en(MARKED_EN, 'Decrease 8 sts every other round until 28 sts remain.'), fr(MARKED_FR, 'Diminuez de 8 m tous les 2 tours, 2 fois.')]) {
    assert.deepEqual(errors(d), []);
    assert.deepEqual(counts(d), [44, 36, 36, 28]);
    assert.equal(texts(d)[1], '[k1, sm, ssk, k to 2 sts before marker, k2tog, sm] 4 times');
    assert.match(codes(d, 'placed')[0] ?? '', /4 parties les plus larges/);
  }
});

test('quatre marqueurs sans maille de raglan, debut du tour non marque', () => {
  const d = en('Round 1: k9, pm, k13, pm, k9, pm, k13.', 'Work 8 decreases every other round.', 'To decrease: k2tog before each marker and ssk after each marker.',
    'Repeat these decreases 2 times.');
  assert.deepEqual(errors(d), []);
  assert.deepEqual(counts(d), [44, 36, 36, 28]);
  assert.match(texts(d)[1] ?? '', /^\[ssk, k to 2 sts before marker, k2tog, sm\] 3 times, ssk, k to last 2 sts, k2tog$/);
});

test('ce qui ne tombe pas juste, ou reste inacheve, est une erreur', () => {
  const start = 'Work 8 decreases, every other round.';
  const how = (x: string): string => `To decrease: ${x}.`;
  assert.match(errors(en(MARKED_EN, start, 'Work these decreases until 30 sts remain.'))[0] ?? '', /30 mailles ne peuvent pas être atteintes depuis 44, de 8 en 8/);
  assert.match(errors(en(MARKED_EN, start, 'Bind off all sts.'))[0] ?? '', /8 decreases/, 'jamais terminees');
  assert.match(errors(en(MARKED_EN, start, how('k2tog after the 1st and 3rd markers'), 'Work these decreases 2 times.'))[0] ?? '', /these decreases/, 'deux places pour huit');
  assert.match(errors(en(MARKED_EN, start, how('k2tog after the 12th marker'), 'Work these decreases 2 times.'))[0] ?? '', /these decreases/, 'marqueur absent');
  assert.match(errors(en('Knit 2 rounds.', 'Decrease 8 sts every other round 2 times.'))[0] ?? '', /Decrease 8 sts/, 'aucun marqueur');
  assert.match(errors(en(MARKED_EN, start, how('do something after the 1st marker')))[0] ?? '', /do something/);
  assert.match(errors(en(MARKED_EN, start, 'Work these decreases 3 times.'))[0] ?? '', /these decreases/, 'manches trop etroites');
});

test('col « de la hauteur voulue » : hauteur courante, signalee ; ailleurs, a traduire', () => {
  const ribs = (d: PatternDocument): number => texts(d).filter((x) => x.startsWith('*k1, p1')).length;
  const one = fr('Tricotez 2 tours en jersey.', 'Continuez en côtes 1/1 jusqu\'à la hauteur de col souhaitée.', 'Rabattez toutes les mailles.');
  assert.deepEqual([errors(one), ribs(one)], [[], 9]);
  assert.match(codes(one, 'measure-rows')[0] ?? '', /« 3 cm » = 9 rangs .*laissée au choix/);
  const two = en(MARKED_EN, 'Decrease 8 sts every other round 2 times.', 'Work in k1, p1 rib to desired height.');
  assert.deepEqual([errors(two), ribs(two)], [[], 9], 'au bout de l\'empiecement, sans nommer le col');
  const body = openDocument('t.txt', 'PULLOVER\n\nGauge: 20 sts and 30 rows = 4 inches\n\n### Body\n\nCast on 44 sts, place marker and join for working in the round.\n\nWork in k1, p1 rib until body is desired length.', { pages: [], size: 0 });
  assert.match(errors(body)[0] ?? '', /until body is desired length/);
  assert.equal(ribs(body), 0);
});

test('pull de bas en haut entier : reunion, raglans, col, porte', () => {
  const sleeve = ['Cast on 20 sts. Place marker for beg of round.', 'Work 6 rounds in k1, p1 rib.', 'Work 30 rounds in stockinette st.', 'Bind off 2 sts before the marker and 2 sts after.'];
  const d = openDocument('t.txt', ['PULLOVER', 'Gauge: 10 sts and 14 rows = 4 inches', '### Body', 'Cast on 60 sts. Place marker for beg of round.', 'Work 6 rounds in k1, p1 rib.',
    'Work 26 rounds in stockinette st.', 'Next round: bind off 4 sts on each side of the body.', '### Sleeves', ...sleeve, 'Work the second sleeve the same way.', '### Joining',
    'Work as follows: k1, pm, k14 (left sleeve), pm, k1, pm, k26 (front), pm, k1, pm, k14 (right sleeve), pm, k1, pm, k26 (back), pm.',
    'Knit all sts on the next round. Work 8 decreases, every other round. Work these decreases until 36 sts remain.',
    'Finish with k1, p1 rib until the collar is the desired height. Bind off all sts.'].join('\n\n'), { pages: [], size: 0 });
  assert.deepEqual(errors(d), []);
  assert.equal(counts(d, 3)[0], 84);
  assert.deepEqual([...new Set(counts(d, 3))], [84, 76, 68, 60, 52, 44, 36, 0]);
  assert.ok(d.pattern && standFor(d.pattern, d.fabrics) === 'torso');
});
