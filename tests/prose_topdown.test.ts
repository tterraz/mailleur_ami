// Pull de haut en bas commence a plat : tailles separees par des virgules, passages reserves, encolure fermee, manches laissees
// de cote puis reprises, bordure relevee tout autour. Patrons inventes.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocument } from '../src/app/index.ts';
import type { PatternDocument } from '../src/app/index.ts';
import { bustSizes, countedSizes, pickSpread, titleSizes } from '../src/text/prose_sizes.ts';

const errors = (d: PatternDocument): string[] => d.diagnostics.filter((x) => x.severity === 'error').map((x) => x.message);
const codes = (d: PatternDocument, code: string): string[] => d.diagnostics.filter((x) => x.code === code).map((x) => x.message);
const piece = (d: PatternDocument, name: string): number => d.pattern?.pieces.findIndex((p) => p.name === name) ?? -1;
const counts = (d: PatternDocument, name: string): number[] => (d.fabrics[piece(d, name)]?.rows ?? []).map((r) => r.count);
const last = (d: PatternDocument, name: string): number | undefined => counts(d, name).at(-2); // avant le rabattage

// ----- Tailles -----

test('listes separees par des virgules : la valeur de chaque taille', () => {
  const list = 'CO 30, 32, 34 (36, 38, 40) [42, 44, 46] stitches.';
  assert.deepEqual([0, 2, 3, 8].map((i) => pickSpread(list, 9, i)), [30, 34, 36, 46].map((n) => `CO ${n} stitches.`));
  assert.equal(pickSpread('Repeat 5, 3, 1, (X, X, X) [X, X, X] more times.', 9, 1), 'Repeat 3 more times.');
  assert.equal(pickSpread('Repeat 5, 3, 1, (X, X, X) [X, X, X] more times.', 9, 4), 'Repeat X more times.');
  assert.equal(pickSpread(list, 6, 1), list, 'neuf valeurs pour six tailles');
  assert.equal(pickSpread('rows 2, 4, 6 and 8', 4, 1), 'rows 2, 4, 6 and 8', 'sans groupe, une simple liste');
});

test('neuf tailles comptees, nommees d\'apres le tour de poitrine', () => {
  const lines = ['Finished bust circumference 30, 34, 38 (42, 46, 50) [54, 58, 62]”', 'CO 30, 32, 34 (36, 38, 40) [42, 44, 46] sts.', 'k 1, 2, 3 (4, 5, 6) [7, 8, 9].'];
  assert.equal(countedSizes(lines.join('\n')), 9);
  assert.deepEqual(bustSizes(lines, 9)?.slice(0, 2), ['30”', '34”']);
  assert.equal(bustSizes(lines, 6), undefined);
});

test('titre reserve a quelques tailles', () => {
  assert.deepEqual(titleSizes('Increase D (smallest 3 sizes only)', 9), [0, 1, 2]);
  assert.deepEqual(titleSizes('Part 2 (largest two sizes only)', 6), [4, 5]);
  assert.deepEqual(titleSizes('Augmentations C (3 plus petites tailles seulement)', 6), [0, 1, 2]);
  assert.equal(titleSizes('Part 2 (both sides)', 6), undefined);
});

// ----- Pull entier -----

const ENGLISH = `# Top

Finished bust circumference 30, 34, 38 (42, 46, 50)”

Gauge: 20 sts and 28 rows = 4”

CO 30, 32, 34 (36, 38, 40) stitches.

Purl 1 row, placing markers as follows: p1, pm, p 4, 4, 4 (5, 5, 5) pm, p 20, 22, 24 (24, 26, 28) pm, p 4, 4, 4 (5, 5, 5) pm, p1.

Set-Up Row 1: kfb, sm, *kfb, k to 1 st before marker, kfb, sm; rep from * to last marker, kfb. 38, 40, 42 (44, 46, 48) sts

Set-Up Row 2: Purl, slipping the markers.

Increase A – Before the Neck Join

Row 1: Kfb, *K to 1 st before m, kfb, sm, kfb; rep from * 3 more times, k to last st, kfb. (10 sts increased.)

Row 2: Purl.

Rep last 2 rows 1, 1, 2 (2, 3, 3) more times. --58, 60, 72 (74, 86, 88) sts.

CO 6, 8, 8 (8, 10, 10) sts on your right needle with backward loop method. Place a marker for the beginning of round. Join for knitting in round. --64, 68, 80 (82, 96, 98) sts.

Increase B – Every other round, body and sleeves

Round 1: *K to 1 st before m, kfb, sm, kfb; rep from * 3 more times, k to end. (8 sts inc)

Round 2: Knit.

Repeat last 2 rounds 1, 1, 1 (2, 2, 2) more times. --80, 84, 96 (106, 120, 122) sts.

Increase C – The same again (smallest 3 sizes only)

Round 1: *K to 1 st before m, kfb, sm, kfb; rep from * 3 more times, k to end. (8 sts inc)

Round 2: Knit

Repeat last 2 rounds 1, 2, 1, (X, X, X) more times. --96, 108, 112 (106, 120, 122) sts.

Separate Body and Sleeves

Keep BOR marker in place. *Knit to marker. Remove marker. Transfer all sts to next marker onto scrap yarn. CO 4, 4, 4 (6, 6, 6) with backward loop method; repeat from *. Knit to end of round.

Sleeve st count 18, 20, 20 (19, 21, 21) per sleeve Body st count 68, 76, 80 (80, 90, 92)

Continue knitting the body in the round until piece measures 2, 2, 2 (3, 3, 3) inches from underarm CO.

Change to smallest needle and knit 6 rounds. Loosely BO all sts.

Sleeves

Transfer the held sts of one sleeve onto the needle. Beginning at center of underarm, pick up and knit 2, 2, 2 (4, 4, 4) sts, knit the sleeve sts, then pick up and knit 2, 2, 2 (4, 4, 4) more sts at the underarm. PM and begin knitting in the round. -- 22, 24, 24 (27, 29, 29) sts

Work the decrease rounds as follows: K1, k2tog, k to last 3 sts, ssk, k1.

Decrease every 4th row 2, 2, 2 (3, 3, 3) times. --18, 20, 20 (21, 23, 23) sts

Then Decrease every 2nd row 0, 1, 1 (0, 0, 0) times. --18, 18, 18 (21, 23, 23) sts.

Knit 6 rows. BO all sts.

Repeat this section for other sleeve.

Neck Band

Beginning on the top, right edge of the left sleeve, pick up and knit approximately 46, 52, 58 (60, 66, 68) sts. Work 1 row of k1, p1 ribbing. PM, work k1, p1 ribbing for 3 more rounds. Knit 6 rounds. BO all sts.
`;

const read = (text: string, size: number): PatternDocument => openDocument('patron.pdf', text, { pages: [1], size });

test('pull de haut en bas : comptes justes dans les six tailles', () => {
  for (const size of [0, 1, 2, 3, 4, 5]) {
    const d = read(ENGLISH, size);
    assert.deepEqual(errors(d), [], `taille ${size}`);
    assert.deepEqual(d.pattern?.pieces.map((p) => p.name), ['Yoke', 'Body', 'Sleeves', 'Sleeves (2)', 'Neck Band']);
    assert.equal(last(d, 'Body'), [68, 76, 80, 80, 90, 92][size]);
    assert.equal(last(d, 'Sleeves'), [18, 18, 18, 21, 23, 23][size]);
    assert.equal(last(d, 'Sleeves (2)'), last(d, 'Sleeves'));
  }
});

test('passage reserve : tricote dans les petites tailles seulement', () => {
  const tours = (size: number): number => counts(read(ENGLISH, size), 'Body').findIndex((n, i, all) => i > 0 && n < (all[i - 1] as number));
  assert.deepEqual([1, 3].map(tours), [4 + 6, 6]);
});

test('premier rang sur l\'envers, encolure fermee par des mailles montees', () => {
  const p = read(ENGLISH, 1).pattern?.pieces;
  assert.equal(p?.[0]?.firstSide, 'WS');
  assert.deepEqual(p?.[1]?.start, [{ take: 'needle', of: 'Yoke', n: 60 }, { take: 'new', n: 8 }]);
});

test('manche reprise au milieu du dessous de bras ; les mailles en plus sont relevees dans les coins', () => {
  const p = (size: number, k: number) => read(ENGLISH, size).pattern?.pieces[k]?.start;
  assert.deepEqual(p(1, 2)?.map((x) => [x.take, x.n]), [['bottom-edge', 2], ['held', 20], ['bottom-edge', 2]]);
  assert.deepEqual(p(3, 2)?.map((x) => [x.take, x.n]), [['bottom-edge', 3], ['pick-up', 1], ['held', 19], ['pick-up', 1], ['bottom-edge', 3]]);
  // l'autre manche : les mailles suivantes, l'autre dessous de bras
  assert.deepEqual(p(1, 3)?.map((x) => ('after' in x ? x.after : undefined)), [2, 20, 0]);
  assert.deepEqual(p(1, 2)?.map((x) => ('after' in x ? x.after : undefined)), [6, undefined, 4]);
});

test('bordure d\'encolure relevee en une fois, depuis la manche gauche', () => {
  const d = read(ENGLISH, 1);
  assert.deepEqual(d.pattern?.pieces[4]?.start?.map((x) => [x.take, x.n]), [['bottom-edge', 5], ['right-edge', 6], ['bottom-edge', 8], ['left-edge', 6], ['bottom-edge', 27]]);
  assert.equal(codes(d, 'picked-up').length, 1);
});

test('compte faux du patron : signale, et la suite est lue', () => {
  const d = read(ENGLISH.replace('38, 40, 42 (44, 46, 48) sts', '38, 41, 42 (44, 46, 48) sts'), 1);
  assert.equal(errors(d).length, 1);
  assert.match(errors(d)[0] as string, /annonce 41 mailles, le calcul en donne 40/);
  assert.equal(d.pattern?.pieces.length, 5);
  const wrong = read(ENGLISH.replace('Body st count 68, 76,', 'Body st count 68, 78,'), 1);
  assert.deepEqual(errors(wrong), ['le patron annonce 78 mailles pour le corps, la lecture en donne 76']);
});

const FRENCH = `# Haut

Tailles : 1 (2, 3, 4, 5, 6)

Échantillon : 20 m et 28 rgs = 10 cm

Monter 30, 32, 34 (36, 38, 40) mailles.

Tricoter 1 rang envers en plaçant les marqueurs ainsi : 1 m env, pm, 4, 4, 4 (5, 5, 5) m env, pm, 20, 22, 24 (24, 26, 28) m env, pm, 4, 4, 4 (5, 5, 5) m env, pm, 1 m env.

Rang 2 : 2 m. dans 1, gm, *2 m. dans 1, end jusqu'à 1 m avant le marqueur, 2 m. dans 1, gm ; répéter de * jusqu'au dernier marqueur, 2 m. dans 1. (40 m)

Rang 3 : tout à l'envers.

Monter 8 mailles sur l'aiguille droite. Placer un marqueur et joindre en rond.

Tour 1 : tout à l'endroit.

Séparation du corps et des manches

*Tricoter jusqu'au marqueur. Retirer le marqueur. Glisser les mailles jusqu'au marqueur suivant sur un fil. Monter 4 mailles ; répéter de *. Tricoter jusqu'à la fin du tour.

Manches : 6, 6, 6 (7, 7, 7) mailles. Corps : 42, 44, 46 (46, 48, 50) mailles.

Tricoter 5 tours endroit. Rabattre toutes les mailles.

Manches

Reprendre les mailles en attente d'une manche. En commençant au milieu du dessous de bras, relever 2 mailles, tricoter les mailles de la manche, puis relever encore 2 mailles. Tricoter 3 tours endroit.

Tricoter les tours de diminutions ainsi : 1 m. end., 1 surjet simple, end. jusqu'aux 3 dernières m., 2 m. ens. à l'end., 1 m. end.

Diminuer tous les 4 rangs 1 fois.

Rabattre toutes les mailles.

Répéter cette partie pour l'autre manche.
`;

test('meme construction en francais', () => {
  const d = read(FRENCH, 1);
  assert.deepEqual(errors(d), []);
  assert.deepEqual(d.pattern?.pieces.map((p) => p.name), ['Empiècement', 'Corps', 'Manches', 'Manches (2)']);
  assert.deepEqual([last(d, 'Corps'), last(d, 'Manches'), last(d, 'Manches (2)')], [44, 8, 8]);
});
