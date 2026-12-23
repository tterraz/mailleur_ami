// Raglan en rond de haut en bas decrit par ses parties, manches reprises, ourlets et rabattage en i-cord : patrons inventes.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocument } from '../src/app/index.ts';
import type { PatternDocument } from '../src/app/index.ts';
import type { Item, Row } from '../src/model/index.ts';
import { slipRaglan } from '../src/text/prose_raglan.ts';
import { onlySentences } from '../src/text/prose_sizes.ts';

const errors = (d: PatternDocument): string[] => d.diagnostics.filter((x) => x.severity === 'error').map((x) => x.message);
const counts = (d: PatternDocument, piece = 0): number[] => (d.fabrics[piece]?.rows ?? []).map((r) => r.count);
const row = (d: PatternDocument, piece: number, n: number): string[] => (d.fabrics[piece]?.rows[n - 1]?.nodes ?? []).map((k) => d.fabrics[piece]?.nodes[k]?.st ?? '?');

const START = ['With waste yarn, provisionally CO 5 (6, 7) for half of back, pm, CO 4 for raglan section, pm, CO 2 for sleeve, pm, CO 4 for raglan section, pm, CO 10 (12, 14) for front, pm, CO 4 for raglan section, pm, co 2 for sleeve, pm, CO 4 for raglan section, pm, CO 5 (6, 7) for half of back. 40 (44, 48) sts.',
  'Pm for EOR. Join to work in the round and knit one round.'];
const CYCLE = ['Round 1: Knit.', 'Round 2: [K to raglan marker, M1R, C4F, M1L] 4 times, k to EOR. 48 (52, 56) sts.', 'Round 3: Knit.',
  'Round 4: [K to raglan marker, M1R, k4, M1L] 4 times, k to EOR. 56 (60, 64) sts.'];
const UNTIL = 'Repeat these 4 rounds until you have 8 sts in each sleeve, and 16 (18, 20) sts in the front and in the back.';
const SPLIT = 'Next round, knit to the first raglan section, k3, transfer the next 14 sts to waste yarn, CO 4 for underarm, knit to the next raglan section, k3, transfer the next 14 sts to waste yarn, CO 4 for underarm, knit to EOR.';
const top = (lines: string[], size = 0, start = START): PatternDocument => openDocument('t.txt', `PULLOVER
Sizes: S (M, L)
Gauge: 20 sts x 30 rows = 4 inches
### Begin Pattern
${[...start, ...lines].join('\n')}
`, { pages: [], size });

test('marqueurs glisses de part et d\'autre du raglan, sauf si le patron le fait ou si les points ne tombent pas juste', () => {
  const to: Item = { st: 'k', until: 0, before: 'marker' };
  assert.deepEqual(slipRaglan([to, { st: 'm1r' }, { st: 'k', n: 6 }, { st: 'm1l' }], 6), [to, { st: 'm1r' }, { st: 'sm' }, { st: 'k', n: 6 }, { st: 'sm' }, { st: 'm1l' }]);
  for (const kept of [[to, { st: 'sm' }, { st: 'k', n: 6 }], [to, { st: 'k', n: 7 }], [to, { st: 'm1r' }, { st: 'k', n: 4 }]] as Item[][]) assert.deepEqual(slipRaglan(kept, 6), kept);
});

test('montage par parties : marqueurs poses au premier tour, augmentations de chaque cote des raglans', () => {
  const d = top(CYCLE);
  assert.deepEqual([errors(d), counts(d)], [[], [40, 40, 48, 48, 56]]);
  assert.match(d.pattern?.pieces[0]?.castOn?.method ?? '', /provi/);
  assert.equal((d.pattern?.pieces[0]?.rows[0] as Row).row.filter((i) => 'st' in i && i.st === 'pm').length, 8);
  assert.deepEqual(row(d, 0, 3).slice(0, 9), ['k', 'k', 'k', 'k', 'k', 'm1r', ...row(d, 0, 3).slice(6, 9)]);
});

test('tours repris jusqu\'a un compte par partie : arret au milieu du motif s\'il le faut', () => {
  // manches de 2 a 8 : trois augmentations, la derniere au tour 2 du motif repris
  for (const size of [0, 1, 2]) {
    const d = top([...CYCLE, UNTIL], size);
    assert.deepEqual(errors(d), []);
    assert.equal(counts(d).length, 7);
    assert.equal(counts(d).at(-1), 64 + 4 * size);
  }
  assert.equal(errors(top([...CYCLE, 'Repeat these 4 rounds until you have 9 sts in each sleeve, and 17 sts in the front and in the back.'])).length, 1);
  assert.equal(errors(top([...CYCLE, 'Repeat these 4 rounds until you have 8 sts in each sleeve, and 18 sts in the front and in the back.'])).length, 1);
});

test('compte faux dans le patron : signale a sa ligne, la suite est lue', () => {
  const d = top([...CYCLE.map((x) => x.replace('56 (60', '54 (60')), UNTIL]);
  assert.deepEqual(errors(d), ['le patron annonce 54 mailles, la lecture en donne 56']);
  assert.equal(counts(d).at(-1), 64);
});

test('manches et corps augmentes a des rythmes differents, le motif des raglans continue', () => {
  const d = top([...CYCLE, UNTIL, 'Then increase every 2nd round on the front and back and every 4th round on each sleeve, until you have 10 sts in each sleeve and 20 sts in the front and in the back.']);
  assert.deepEqual(errors(d), []);
  // corps seul (+4), puis corps et manches (+8)
  assert.deepEqual(counts(d).slice(7), [64, 68, 68, 76]);
  const cables = Array.from({ length: 11 }, (_, i) => row(d, 0, i + 1).some((x) => x !== 'k' && !/^m1/.test(x)));
  assert.deepEqual(cables.flatMap((x, i) => (x ? [i + 1] : [])), [3, 7, 11]);
  assert.equal(errors(top([...CYCLE, UNTIL, 'Continue increasing every other round on the front and back until you have 10 sts in each sleeve and 20 sts in the front and in the back.'])).length, 1);
});

test('phrase reservee a des tailles au milieu d\'un paragraphe', () => {
  const s = 'Knit 2 rounds. For sizes S and M only, continue until there are 52 (54) sts in each sleeve. Purl.';
  const names = ['S', 'M', 'L'];
  assert.equal(onlySentences(s, names, 0), 'Knit 2 rounds. Continue until there are 52 sts in each sleeve. Purl.');
  assert.equal(onlySentences(s, names, 1), 'Knit 2 rounds. Continue until there are 54 sts in each sleeve. Purl.');
  assert.equal(onlySentences(s, names, 2), 'Knit 2 rounds. Purl.');
  assert.equal(onlySentences('Knit 2 (4, 6) rounds.', names, 0), 'Knit 2 (4, 6) rounds.');
});

const SLEEVE = ['### Sleeves', 'Transfer the 14 sts for one sleeve from waste yarn to the needle, pu 2 sts from the first half of underarm, pm for EOR, pu 2 sts from second half of underarm. 18 sts.',
  'Decreases are made at the beg of each rnd as k1, k2tog, and at the end with 3 sts left as ssk, k1.',
  'Work in st st in the round, decreasing 2 sts as described, every 4 rounds 2 (1, 0) times, then every 3 rounds 1 (2, 3) times. 12 sts.'];

test('separation des manches, manche reprise au milieu du dessous de bras, diminutions a plusieurs rythmes', () => {
  const d = top([...CYCLE, UNTIL, `${SPLIT} 44 sts in body.`, 'Knit 3 rounds.', ...SLEEVE]);
  assert.deepEqual(errors(d), []);
  assert.deepEqual(d.pattern?.pieces.map((p) => p.name), ['Body', 'Sleeves']);
  assert.equal(counts(d).at(-1), 44);
  assert.deepEqual(d.pattern?.pieces[1]?.start, [{ take: 'bottom-edge', of: 'Body', n: 2, row: 8, after: 6 }, { take: 'held', of: 'Body', n: 14, row: 8 },
    { take: 'bottom-edge', of: 'Body', n: 2, row: 8, after: 4 }]);
  assert.deepEqual(counts(d, 1), [18, 18, 18, 16, 16, 16, 16, 14, 14, 14, 12]);
  assert.deepEqual(errors(top([...CYCLE, UNTIL, `${SPLIT} 46 sts in body.`])), ['le patron annonce 46 mailles, la lecture en donne 44']);
  // une phrase apres la separation est lue
  assert.equal(counts(top([...CYCLE, UNTIL, `${SPLIT} Knit 2 rounds.`])).length, 10);
  // dessous de bras qui ne correspond pas aux mailles montees : mailles relevees dans le coin
  const loose = top([...CYCLE, UNTIL, SPLIT, ...SLEEVE.map((x) => x.replace('pu 2 sts from second', 'pu 3 sts from second')).slice(0, 2), 'Knit 2 rounds.']);
  assert.equal(loose.pattern?.pieces[1]?.start?.[0]?.take, 'pick-up');
});

test('ourlet et rabattage en i-cord : mailles de l\'aiguille, puis du montage provisoire ; bouts greffes', () => {
  const cord = ['With waste yarn, provisionally CO 3 for I-cord BO.', 'With main yarn, work the I-cord BO.', 'Graft the 2 ends of the I-cord.'].join(' ');
  const d = top([...CYCLE, UNTIL, SPLIT, '### Hem', `Purl 1 round, knit 2 rounds 3 times. ${cord}`, '### Neck', `Transfer neck sts from waste yarn to the needle. ${cord}`]);
  assert.deepEqual(errors(d), []);
  assert.equal(counts(d).length, 8 + 9);
  assert.deepEqual([9, 10, 11, 12].map((n) => row(d, 0, n)[0]), ['p', 'k', 'k', 'p']);
  assert.deepEqual(d.pattern?.pieces.slice(1).map((p) => [p.name, p.cord, p.beside]), [
    ['Hem (i-cord)', true, [{ take: 'needle', of: 'Body', n: 44 }]], ['Neck (i-cord)', true, [{ take: 'cast-on', of: 'Body', n: 40 }]]]);
  assert.deepEqual([counts(d, 1).length, counts(d, 2).length], [44, 40]);
  assert.deepEqual(d.pattern?.joins?.map((j) => [j.join, j.a.n, j.b.take]), [['graft', 3, 'cast-on'], ['graft', 3, 'cast-on']]);
  // sans montage provisoire, rien a reprendre au col
  assert.ok(errors(top([...CYCLE, '### Neck', `Transfer neck sts from waste yarn to the needle. ${cord}`], 0, START.map((x) => x.replace('provisionally ', '')))).length > 0);
});

test('« Next round, knit to… » sans deux-points : le rang n\'est pas perdu', () => {
  const d = openDocument('t.txt', 'HAT\nGauge: 20 sts x 30 rows = 4 inches\n### Body\nCast on 20 sts, place marker and join for working in the round.\nKnit 1 round.\nNext round, k2, k2tog, k to end.\n', { pages: [], size: 0 });
  assert.deepEqual([errors(d), counts(d)], [[], [20, 19]]);
});

test('francais : raglan par parties, separation, manche et ourlet', () => {
  const d = openDocument('t.txt', `Pull
Échantillon : 20 m. et 30 rangs = 10 cm.
### Empiècement
Monter 5 m. pour le demi-dos, pm, 4 m. pour le raglan, pm, 2 m. pour la manche, pm, 4 m. pour le raglan, pm, 10 m. pour le devant, pm, 4 m. pour le raglan, pm, 2 m. pour la manche, pm, 4 m. pour le raglan, pm, 5 m. pour le demi-dos, montage provisoire.
Joindre en rond et tricoter 1 tour à l'endroit.
Tour 1 : endroit.
Tour 2 : [m. end. jusqu'au marqueur du raglan, 1 augm. d., 4 m. end., 1 augm. g.] 4 fois, m. end. jusqu'à la fin. (48 m.)
Répéter ces 2 tours jusqu'à avoir 8 m. sur chaque manche et 16 m. sur le devant et le dos.
Augmenter tous les 2 tours sur le devant et le dos, et tous les 4 tours sur chaque manche jusqu'à avoir 10 m. sur chaque manche et 20 m. sur le devant et le dos.
Tour suivant : tricoter jusqu'au premier raglan, 3 m. end., mettre les 16 m. suivantes en attente, monter 4 m., tricoter jusqu'au prochain raglan, 3 m. end., mettre les 16 m. suivantes en attente, monter 4 m., tricoter jusqu'à la fin.
### Manches
Reprendre les 16 m. en attente d'une manche, relever 2 m. sur la première moitié du dessous de bras, relever 2 m. sur la seconde moitié du dessous de bras.
2 tours envers, 1 tour endroit 3 fois.
`, { pages: [], size: 0 });
  assert.deepEqual(errors(d), []);
  assert.deepEqual(d.pattern?.pieces.map((p) => p.name), ['Empiècement', 'Manches']);
  assert.equal(counts(d).at(-1), 52);
  assert.deepEqual([counts(d, 1).length, counts(d, 1).at(-1)], [9, 20]);
});
