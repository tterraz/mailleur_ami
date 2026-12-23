// Bas separe en deux cotes a plat, encolure sur le montage provisoire, listes d'une valeur de trop : patrons inventes.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocument } from '../src/app/index.ts';
import type { PatternDocument } from '../src/app/index.ts';
import { pickLong } from '../src/text/prose_sizes.ts';

const HEAD = `PULLOVER
Gauge: 20 sts x 28 rows = 4 inches
### Body
`;
const open = (lines: string[], n = 40): PatternDocument => openDocument('t.txt',
  `${HEAD}Cast on ${n} sts, place marker and join for working in the round.\n${lines.join('\n')}\n`, { pages: [], size: 0 });
const errors = (d: PatternDocument): string[] => d.diagnostics.filter((x) => x.severity === 'error').map((x) => x.message);
const piece = (d: PatternDocument, name: string): number => d.pattern?.pieces.findIndex((p) => p.name === name) ?? -1;
const counts = (d: PatternDocument, name: string): (number | undefined)[] => (d.fabrics[piece(d, name)]?.rows ?? []).map((r) => r.count);

const MARKS = 'Set-up round: K20, place MA, k20.';
const APART = 'K to MA, rm, place the 20 sts just knit onto a spare needle for the Back and k the remaining 20 Front sts.';

test('bas separe : devant a plat des le rang envers, dos repris ensuite et rabattu plus bas', () => {
  const d = open([MARKS, 'K 3 rounds.', APART, 'Front:', '(WS): P all sts.', 'Row 1 (RS): K to 4 sts before MA, turn.', 'Row 2 (WS): P to 4 sts before BOR, turn.',
    'Row 3 (RS): Knit to BOR.', 'Next: K 1 round.', 'Row 5 (RS): [K2, p2] 5 times.', 'Row 6 (WS): [K2, p2] 5 times.',
    'Rep Rows 5 & 6 until ribbing measures 1 inch. BO all sts in pattern.', 'Back:',
    'Return held Back sts to needles and join yarn with WS facing. Work as for Front. BO in pattern once ribbing measures 2 inches.']);
  assert.deepEqual(errors(d), []);
  const [front, back] = [counts(d, 'Front'), counts(d, 'Back')];
  // 5 rangs, les cotes sur 1 puis 2 pouces (7 et 14 rangs, par deux), le rabattage
  assert.deepEqual([front.length, back.length], [5 + 8 + 1, 5 + 14 + 1]);
  assert.deepEqual(d.pattern?.pieces[piece(d, 'Front')]?.start, [{ take: 'needle', of: 'Body', n: 20, after: 20 }]);
  assert.deepEqual(d.pattern?.pieces[piece(d, 'Back')]?.start, [{ take: 'needle', of: 'Body', n: 20 }]);
  // « K 1 round » a plat : sur l'envers, a l'envers
  const f = d.fabrics[piece(d, 'Front')];
  assert.equal(f?.rows[4]?.side, 'WS');
  assert.equal(f?.nodes[f.rows[4]?.nodes[0] ?? -1]?.st, 'p');
});

test('bas separe : des comptes qui ne vont pas sont une erreur', () => {
  const d = open([MARKS, 'K 3 rounds.', APART.replace('the 20 sts', 'the 18 sts')]);
  assert.ok(errors(d).some((x) => /sépare 18 et 20 mailles/.test(x)), errors(d).join('\n'));
});

test('dernier marqueur d\'une repetition : le debut du tour ; le rang se repete par son nom', () => {
  const d = open([MARKS, 'Decrease Round: *K1, ssk, k to 3 sts before m, k2tog, k1, sm; rep from * once more. 4 sts decreased.', 'K 3 rounds.',
    'Repeat Decrease Round every 4th round twice more. 28 sts.']);
  assert.deepEqual(errors(d), []);
  assert.deepEqual(counts(d, 'Body'), [40, 36, 36, 36, 36, 32, 32, 32, 32, 28]);
});

test('montage provisoire defait : l\'encolure part de lui', () => {
  const lines = ['K 4 rounds. BO all sts.', 'Neckline:',
    'Carefully undo provisional CO and slip the 40 sts onto smaller needles, pm and join, then k 1 round decreasing 4 sts evenly spaced around. 36 sts.',
    'Change to size 5 needles and work 3 rnds in 2 X 2 ribbing. BO loosely.'];
  const d = open(lines);
  assert.deepEqual(errors(d), []);
  assert.deepEqual(d.pattern?.pieces[piece(d, 'Neckline')]?.start, [{ take: 'cast-on', of: 'Body', n: 40 }]);
  assert.deepEqual(counts(d, 'Neckline').slice(0, 4), [36, 36, 36, 36]);
  const f = d.fabrics[piece(d, 'Neckline')];
  assert.deepEqual((f?.rows[1]?.nodes ?? []).slice(0, 5).map((n) => f?.nodes[n]?.st), ['k', 'k', 'p', 'p', 'k']);
  assert.ok(errors(open(lines.map((x) => x.replace('slip the 40', 'slip the 42')))).some((x) => /reprend 42 mailles/.test(x)));
});

test('manche : une maille relevee de part et d\'autre du debut du tour ; longueur depuis le dessous de bras', () => {
  const d = open(['K 10 rounds.', 'Set-up round: K14, place MA, k6, place MB, k14, place MC, k6.',
    'K to MA, sm, place 6 sleeve sts onto a holder, rm, k14, rm, place 6 sleeve sts onto a second holder. 28 sts for the body.',
    'K evenly until piece measures 1 inch from underarm.', 'BO all sts.', 'Sleeves (Make 2):',
    'Transfer 6 sleeve sts from holder to needles. Pick up and k 1 st at the underarm, pm, pick up and knit another. 8 sts.',
    'K 2 rounds. BO all sts.']);
  assert.deepEqual(errors(d), []);
  assert.equal(counts(d, 'Body').length, 12 + 7 + 1); // 7 tours pour un pouce, comptes apres le tour des manches
  assert.deepEqual(d.pattern?.pieces[piece(d, 'Sleeves')]?.start?.map((x) => [x.take, x.n]), [['pick-up', 1], ['held', 6], ['pick-up', 1]]);
});

test('liste d\'une valeur de trop', () => {
  const said: string[] = [];
  const pick = (i: number, either?: (before: string, a: string, b: string) => string | undefined): string =>
    pickLong('dec 2 (2, 2, 5, 5, 5, 7) sts', 6, i, (_, v) => said.push(v), either);
  assert.deepEqual([pick(0), pick(1), pick(3), pick(4)], ['dec 2 sts', 'dec 2 sts', 'dec 5 sts', 'dec 5 sts']);
  assert.deepEqual(said, ['2', '2', '5', '5']);
  assert.equal(pick(2), 'dec 2 (2, 2, 5, 5, 5, 7) sts'); // 2 ou 5 : rien ne le dit
  assert.equal(pick(2, (before, a, b) => (before === 'dec ' ? b : a)), 'dec 5 sts');
  assert.equal(pickLong('dec 2 (2, 2, 5, 5, 7) sts', 6, 1, () => assert.fail()), 'dec 2 (2, 2, 5, 5, 7) sts');
});

test('valeur de trop avant la fin d\'un rang : celle qui laisse des motifs entiers', () => {
  const at = (size: number, n: string): PatternDocument => openDocument('t.txt', `PULLOVER
Sizes: S (M, L, XL, XXL)
Gauge: 20 sts x 28 rows = 4 inches
### Body
Cast on ${n} sts, place marker and join for working in the round.
Round 1: *K3, m1; rep from * to last 0(0, 0, 1, 1, 0) sts, k0(0, 0, 1, 1, 0).
`, { pages: [], size });
  const casts = '30(33, 37, 40, 42)';
  assert.deepEqual([0, 1, 2, 3, 4].map((i) => [errors(at(i, casts)), counts(at(i, casts), 'Body')]),
    [[[], [40]], [[], [44]], [[], [49]], [[], [53]], [[], [56]]]);
});

test('compte annonce dans la phrase d\'apres : il corrige les augmentations', () => {
  const d = open(['K 1 round increasing 4 sts evenly spaced around. 45 sts.']);
  assert.ok(errors(d).some((x) => /demande 4 augmentations depuis 40 mailles et en annonce 45/.test(x)));
  assert.deepEqual(counts(d, 'Body'), [45]);
});

test('motif annonce puis decrit : ses tours sont lus une fois', () => {
  const d = open(['Work Rounds 1-2 of Tiny Eyelets one time.', 'Tiny Eyelets (follow chart):', 'Round 1: *Kfb, k2, pfb; rep from * around. 60 sts.',
    'Round 2: *K2, yo, k2tog, p2; rep from * around.']);
  assert.deepEqual(errors(d), []);
  assert.deepEqual(counts(d, 'Body'), [60, 60]);
  const f = d.fabrics[0];
  assert.deepEqual((f?.rows[0]?.nodes ?? []).slice(0, 4).map((n) => f?.nodes[n]?.st), ['kfb', 'k', 'k', 'pfb']);
});

test('francais : bas separe, dos repris', () => {
  const d = openDocument('t.txt', `Pull
Échantillon : 20 m. et 28 rangs = 10 cm.
### Corps
Monter 40 m. Joindre en rond.
Tour 1 : 20 m. end., pm, 20 m. end.
Tricotez jusqu'au marqueur, retirez le marqueur, mettez les 20 m. tricotées en attente pour le dos et tricotez les 20 m. restantes du devant.
Rang 1 (envers) : à l'env. jusqu'à la fin.
Rabattre toutes les m.
### Dos
Reprenez les m. en attente du dos, sur l'envers.
Tricotez comme le devant.
Rabattre toutes les m.
`, { pages: [], size: 0 });
  assert.deepEqual(errors(d), []);
  assert.deepEqual([counts(d, 'Devant'), counts(d, 'Dos')], [[20, 0], [20, 0]]);
});
