// Patrons anglais abreges : tailles en plusieurs parentheses, « rep *~** », « TS: », un rang par taille, rangs raccourcis qui passent
// le debut du tour, manches, bandes de boutonnage, ourlet replie. Patrons inventes.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocument } from '../src/app/index.ts';
import type { PatternDocument } from '../src/app/index.ts';
import { sizeLabels } from '../src/text/read.ts';
import { countedSizes, sizesNamed } from '../src/text/prose_sizes.ts';
import { longhand } from '../src/text/shorthand.ts';

const errors = (d: PatternDocument): string[] => d.diagnostics.filter((x) => x.severity === 'error').map((x) => x.message);
const codes = (d: PatternDocument, code: string): string[] => d.diagnostics.filter((x) => x.code === code).map((x) => x.message);
const counts = (d: PatternDocument, name: string): number[] => {
  const at = d.pattern?.pieces.findIndex((p) => p.name === name) ?? -1;
  return (d.fabrics[at]?.rows ?? []).map((r) => r.count);
};
const read = (lines: string[], size = 0): PatternDocument => openDocument('x.pdf', lines.join('\n\n'), { pages: [1], size });
const long = (s: string, labels: string[] = [], size = 0): string => longhand(s, labels, size).text;

// ----- Tailles -----

test('tailles en plusieurs groupes, ou en plusieurs mots', () => {
  assert.equal(countedSizes('CO 20 (22, 24)(26, 28) sts.\nk 5 (6, 7)(8, 9).\nknit 3 (3, 4) (4, 5) rows.'), 5);
  assert.deepEqual(sizeLabels('P1 (P2, P3) (G1, G2)'), ['P1', 'P2', 'P3', 'G1', 'G2']);
  assert.deepEqual(sizeLabels('newborn (toddler) kid small (kid large) grown'), ['newborn', 'toddler', 'kid small', 'kid large', 'grown']);
  assert.deepEqual(sizesNamed('P2 and G1', ['P1', 'P2', 'P3', 'G1', 'G2']), [1, 3]);
  assert.equal(sizesNamed('P2 and Q', ['P1', 'P2']), undefined);
});

test('un rang par taille : celui de la taille retenue, sous le meme en-tete', () => {
  const text = 'Row 3 (RS): Size 1: k2, p2.\nSize 2, 3: k3, p3.\nRow 4 (WS): purl.';
  assert.equal(long(text, ['1', '2', '3'], 0), 'Row 3 (RS): k2, p2.\n\nRow 4 (WS): purl.');
  assert.equal(long(text, ['1', '2', '3'], 2), '\nRow 3 (RS): k3, p3.\nRow 4 (WS): purl.');
});

// ----- Tournures -----

test('repetitions abregees et mailles en tout', () => {
  assert.equal(long('Row 5 (RS): *k to M, SM, yo**, rep *~** 2 more times, k6.'), 'Row 5 (RS): [k to marker, SM, yo] 3 times, k6.');
  assert.equal(long('Row 1: *k2, p1**, rep *~**, k to end.'), 'Row 1: [k2, p1] 2 times, k to end.');
  assert.equal(long('Row 2: k1, [p1, k1] rep to last 2 sts, k2. TS: 41'), 'Row 2: k1, *p1, k1; rep from * to last 2 sts, k2. There are now 41 sts.');
  assert.equal(long('Rep Rows 1~2, 6 (7, 8) more times, until you have completed Row 14 (16, 18).'), 'Rep Rows 1-2 6 (7, 8) more times.');
  const { text, dropped } = longhand('TS: 88. Note: 4 more on each side.', [], 0);
  assert.equal(text, '(= 88 sts)');
  assert.deepEqual(dropped, [{ line: 1, phrase: 'Note: 4 more on each side.' }]);
});

test('un texte ordinaire ne change pas', () => {
  for (const s of ['Row 1 (RS): *K2, p2; rep from * to end.', 'Knit 2 rounds.', 'Size M: 40 cm.', 'Make 1 st before the marker.']) assert.equal(long(s), s);
});

// ----- Rangs raccourcis qui passent le debut du tour -----

test('rangs raccourcis allemands autour du debut du tour', () => {
  const back = 'through its both legs';
  assert.equal(long('Short Row 5 : Make a DS, K 7, TW'), 'Short Row 5 : sl1, K 7, turn');
  assert.equal(long(`k to DS from previous odd row, knit ${back}, k 4`), 'k to 4 sts after gap');
  assert.equal(long(`p to DS from previous even row, purl ${back}, p 6`), 'p to 6 sts after gap');
  const d = read(['### COWL', 'Using yarn A, CO 60 sts.', 'Join in the round, place marker for BOR.', 'Short Row 1: k10, TW', 'Short Row 2: sl1, p to m, sm, p10, TW',
    'Short Row 3: sl1, k to m, sm, k to 4 sts after gap, TW', 'Short Row 4: sl1, p to m, sm, p to 4 sts after gap, TW',
    'Rep Rows 3 and 4 twice again.', 'Next short row: sl1, k to m.', 'Next round: K to end.', 'BO all sts.']);
  assert.deepEqual(errors(d), []);
  const nodes = (d.fabrics[0]?.rows ?? []).map((r) => r.nodes.length);
  // 10 ; retour de 10 et 10 au-dela ; puis 4 de plus a chaque fois ; retour au debut du tour ; un tour entier
  assert.deepEqual(nodes.slice(0, 10), [10, 20, 24, 28, 32, 36, 40, 44, 22, 60]);
});

// ----- Bonnet : bord replie, marqueurs -----

test('bord replie, ouvrage retourne, marqueurs a intervalles egaux et diminutions', () => {
  assert.equal(long('Round 7: k5, slip one stitch, k1, pass slipped stitch over, k2.'), 'Round 7: k5, skp, k2.');
  assert.equal(long('Work this round a total of 3 times.'), 'Repeat last round 2 more times.');
  assert.equal(long('Work k2tog to end of round.'), 'Next round: *k2tog; rep from * to end.');
  const dec = '*k1, k2tog, k to 3 sts before marker, ssk, k1, sm; rep from * to end.';
  const d = read(['### Cap', 'Gauge: 20 sts x 30 rows = 10 x 10 cm', 'Cast on 60 sts. Join to work in the round.', 'Work 4 cm in stockinette stitch.',
    'To fold the brim, knit together the sts of the next round with the sts of the cast-on edge.', 'Lift the cast-on edge behind the needle, one loop at a time.',
    'Turn the work inside out: this is now the right side.', 'Work 3 cm in the round in stockinette stitch.',
    'Place a marker after every 15 sts, for a total of 4 markers.', `Round 1: ${dec}`,
    'Round 2: Knit.', 'Work Rounds 1 and 2 a total of 3 times. There are now 36 sts.', `Round 1: ${dec}`,
    'Work this round a total of 2 times.', 'There are now 20 sts.', 'Work k2tog to end of round.', 'There are now 10 sts.']);
  assert.deepEqual(errors(d), []);
  assert.deepEqual([...new Set(counts(d, 'Cap'))], [60, 52, 44, 36, 28, 20, 10]);
  assert.equal(codes(d, 'folded').length, 1);
  assert.equal(codes(d, 'turned-over').length, 1);
  // 12 rangs, le tour du pli, puis l'ouvrage retourne aussitot
  const rows = d.fabrics[0]?.rows ?? [];
  assert.deepEqual([rows.findIndex((r) => r.hem), rows.findIndex((r) => r.reversed)], [12, 12]);
});

// ----- Gilet de haut en bas -----

const CARDIGAN = ['Gauge: 20 sts x 28 rows = 10 cm', 'Instructions', 'With MC, use tubular cast on method, CO 40 (44, 48)(52, 56) sts.',
  'Row 1 (WS): p2, PM, p8 (9, 10)(11, 12), PM, p20 (22, 24)(26, 28), PM, p8 (9, 10)(11, 12), PM, p2.', 'TS: 40 (44, 48)(52, 56)',
  'Row 2 (RS): k1, M1L, k to M, *SM, k to M**, rep *~** 2 more times, SM, k to last 1 st, M1R, k1.', 'Row 3 (WS): purl.',
  'Rep Rows 2~3, 7 more times, until you have completed Row 17.', 'TS: 56 (60, 64)(68, 72). Note: only the fronts grow.',
  'Row 18 (RS): k to end, using cable cast on method CO 6 sts.', 'Row 19 (WS): p to end, using cable cast on method CO 6 sts.', 'TS: 68 (72, 76)(80, 84)',
  'Next Row (RS): *k to M, RM, slip next 8 (9, 10)(11, 12) sts onto waste yarn, CO 4 sts for underarm, RM**, rep *~**, k to end.',
  'TS: 60 (62, 64)(66, 68)', 'Row 21 (WS): purl.', 'Body', 'Work even in stockinette stitch until the body measures approx. 10 cm from underarm.', 'Bind off all sts.',
  'Sleeves (Both alike)', 'With MC, pick up and knit 2 sts at the centre of the underarm, pick up 1 extra st in the corner, knit the 8 (9, 10)(11, 12) held sleeve sts, pick up 1 extra st, pick up and knit 2 sts.',
  'TS: 14 (15, 16)(17, 18)', 'Rnds 1~4: k to end.', 'Then bind off.',
  'Neck band', 'With CC, pick up and knit 50 sts around the neckline.', 'Row 1 (WS): purl.', 'Row 2 (RS): knit.', 'Row 3 (WS): purl.', 'BO all sts.'];

test('gilet : cinq tailles, manches reprises avec toutes les mailles relevees, la seconde copiee', () => {
  for (const [size, total, arm] of [[0, 60, 14], [4, 68, 18]] as const) {
    const d = read(CARDIGAN, size);
    assert.deepEqual(errors(d), [], `taille ${size}`);
    assert.equal(d.sizes?.length, 5);
    const body = counts(d, 'Yoke and body');
    assert.equal(body.at(-2), total);
    // 28 rangs (10 cm) depuis la separation, elle comprise ; puis le rabattage
    assert.equal(body.length, 1 + 16 + 2 + 28 + 1);
    assert.equal(counts(d, 'Sleeves')[0], arm);
    assert.deepEqual(counts(d, 'Sleeves (2)'), counts(d, 'Sleeves'));
  }
});

test('bandes de boutonnage : une maille du devant par rang endroit, boutonnieres reparties', () => {
  const front = (side: string): string => `With 3 mm (US 2.5) needle and CC yarn, and with right side facing, pick up and knit 3 sts for every 4 rows along the ${side} front edge.`;
  const [rs, ws] = ['[k1, sl1-wyif] 2 times, k2tog-tbl.', 'sl1-wyif, k1, sl1-wyif, k1, sl1-wyif.'];
  const d = read([...CARDIGAN, 'Right Front band (buttonhole side)', front('right'), 'There are 3 buttonholes in all, placed 1.5 cm from both ends.',
    'CO 5 sts using double knitting.', `Row 1 (RS): ${rs}`, `Row 2 (WS): ${ws}`, `Row 3 (RS): ${rs}`, `Row 4 (WS): ${ws}`,
    'Rep the last 2 rows until the first marker.', 'Row 5 (RS/short row): k1, sl1-wyif, turn.', 'Row 6 (WS/short row): k1, sl1-wyif.', `Row 7 (RS): ${rs}`, `Row 8 (WS): ${ws}`,
    'Rep the last 2 rows until the next marker, then make another buttonhole.', 'Work in double knitting until the band is complete.', 'Bind off.',
    'Left Front band', front('left'), 'Work in double knitting until the band is complete.', 'Bind off.']);
  assert.deepEqual(errors(d), []);
  const [right, left] = ['Right Front band', 'Left Front band'].map((name) => d.pattern?.pieces.find((p) => p.name === name));
  const beside = (p: typeof right): number => (p?.beside ?? []).reduce((t, x) => t + x.n, 0);
  assert.ok(beside(right) > 0);
  assert.deepEqual([right?.yarn, left?.yarn], ['CC', 'CC']);
  assert.equal(beside(left), beside(right));
  // deux rangs par maille relevee, deux de plus par boutonniere, et le rabattage
  assert.equal(counts(d, 'Left Front band').length, 2 * beside(left) + 1);
  assert.equal(counts(d, 'Right Front band').length, 2 * beside(right) + 2 * 3 + 1);
  assert.equal(codes(d, 'placed').length, 1);
});

// ----- Pull en rond -----

test('pull en rond : raglan et rangs raccourcis ensemble, separation, diminutions de la taille retenue', () => {
  const inc = 'K to m, M1R, sm, M1L';
  assert.equal(long(`Short Row 7: sl1, *${inc}*, repeat from * to * once. K to BOR m, then repeat from * to * twice. k3, TW.`), `Short Row 7: sl1, [${inc}] 4 times, k3, turn.`);
  assert.equal(long('Short Row 8: P to BOR m, sm, P to left front m. P 5, TW'), 'Short Row 8: [p to marker, sm] 4 times, P 5, turn');
  const lines = ['Sizes available : P1 (P2, P3) (G1, G2)', '20 sts x 30 rounds in the round, blocked.', '### YOKE', 'With CC1 yarn, CO 100 (100, 100) (100, 100) sts.',
    'Join in the round, place marker for BOR.', 'Then work 3 rounds in stst.',
    'Next round with MC: k16, pm, k18, pm, k32, pm, k18, pm, k16.', `Short Row 1: [${inc}] 2 times, k3, TW.`, 'Short Row 2: sl1, [p to marker, sm] 4 times, p3, TW.',
    `Short Row 3: sl1, [${inc}] 4 times, k to 3 sts after gap, TW.`, 'Short Row 4: sl1, [p to marker, sm] 4 times, p to 3 sts after gap, TW.',
    `Next short row: sl1, [${inc}] 2 times, k to end.`, 'Next round: K to end.', 'You have 116 sts: count them.', '### Separation',
    'K to next m, transfer 22 sts to a holder. Cable cast on 6 sts. K to next m, transfer 22 sts to a holder. Cable cast on 6 sts. K to end.',
    'You have 84 sts.', '### Body', 'Work 5 rounds in stst.', 'BO all sts.', '### Sleeves (both alike)',
    'With MC yarn, pick up and K 3 sts under the arm, pick up one extra st, K 22 sleeve sts, pick up one extra st, pick up and K 3 sts, pm (it’s the BOR m). [30 sts].',
    'Next round (dec round): K1, SSK, K to last 3 sts, K2tog, K1. [28 sts].', 'Size P1 : Repeat dec round every 4th round 2 times more [24 sts].',
    'Size P2 : Repeat dec round every 6th round 1 times more [26 sts]. Then repeat dec round every 4th round 2 times more [22 sts].', 'Size P3 : Repeat dec round every 4th round 4 times more [20 sts].',
    'All sizes : Work 6 rounds even or to taste.', 'BO all sts.'];
  const [xs, s] = [read(lines, 0), read(lines, 1)];
  assert.deepEqual([errors(xs), errors(s)], [[], []]);
  assert.deepEqual(xs.sizes, ['P1', 'P2', 'P3', 'G1', 'G2']);
  assert.deepEqual([...new Set(counts(xs, 'Yoke'))], [100, 104, 112, 116, 84, 0]);
  // un tour de releve, celui des diminutions, 2 fois 4 tours, 6 unis, le rabattage
  assert.equal(counts(xs, 'Sleeves').length, 1 + 1 + 8 + 6 + 1);
  assert.equal(counts(xs, 'Sleeves').at(-2), 24);
  assert.equal(counts(s, 'Sleeves').length, 1 + 1 + 6 + 8 + 6 + 1);
  assert.equal(counts(s, 'Sleeves (2)').at(-2), 22);
});

test('separation : un marqueur a chaque bout d\'une manche, le second retire aussi', () => {
  const s = 'K to next m, transfer 9 (9, 10) sts to a holder. Cable cast on 1 (2, 2), pm new BOR m, cable cast on 2 (2, 2). K to next m, transfer 9 (9, 10) sts to a holder. Cable cast on 3 (4, 4) sts. K to end.';
  const done = long(s);
  assert.equal(done.match(/\brm\b/g)?.length, 4);
  const d = read(['### YOKE', 'With yarn A, CO 60 sts.', 'Join in the round, place marker for BOR.', 'Next round with A: k10, pm, k10, pm, k20, pm, k10, pm, k10.',
    s.replace(/9 \(9, 10\)/g, '10').replace(/[123] \((\d), \d\)/g, '$1'), 'You have 48 sts.', '### Body', 'Work 5 rounds in stst.', 'BO all sts.']);
  assert.deepEqual(errors(d), []);
  // dos, manche, devant, manche, dos : le devant reste entre les deux manches
  const held = d.fabrics[0]?.nodes.filter((n) => n.st === 'hold').flatMap((n) => n.inputs) ?? [];
  const needle = d.fabrics[0]?.rows[0]?.needle ?? [];
  // le marqueur du nouveau debut du tour reste, au milieu des mailles montees
  assert.match(JSON.stringify(d.pattern?.pieces[0]?.rows), /"co"[^{}]*\},\{"st":"pm"\},\{"st":"co"/);
  assert.equal(codes(d, 'round-start').length, 1);
  assert.deepEqual([needle.indexOf(held[0] ?? -1), needle.indexOf(held[10] ?? -1)], [10, 40]);
});

// ----- Encolures relevees -----

test('col releve tout autour du montage d\'un pull en rond', () => {
  const d = read(['### YOKE', 'With yarn A, CO 50 sts.', 'Join in the round, place marker for BOR.', 'Work 6 rounds in stst.', 'BO all sts.', '### Collar',
    'With yarn B, pick up and knit 40 sts along the cast-on edge.', 'Work (K1, P1) rib for 3 rounds.', 'BO all sts.']);
  assert.deepEqual(errors(d), []);
  const collar = d.pattern?.pieces.find((p) => p.name === 'Collar');
  assert.equal(collar?.construction, 'round');
  assert.deepEqual(collar?.start, [{ take: 'bottom-edge', of: 'Yoke', n: 40 }]);
});

test('bordure d\'encolure d\'un gilet : mailles montees des devants, bords des premiers rangs, montage', () => {
  const band = (up: number): string[] => ['Neck band', `With CC, pick up and knit 6 sts on the first front, pick up and knit ${up} sts up its slope, pick up and knit 8 sts at the shoulder, `
    + `pick up and knit 20 sts across the back neckline, pick up and knit 8 sts at the other shoulder, pick up and knit ${up} sts down the slope, pick up and knit 6 sts on the last front.`,
    `TS: ${48 + 2 * up}`, 'Row 1 (WS): purl.', 'Row 2 (RS): knit.', 'Row 3 (WS): purl.', 'BO all sts.'];
  const body = CARDIGAN.slice(0, CARDIGAN.indexOf('Neck band'));
  const d = read([...body, ...band(13)]);
  assert.deepEqual(errors(d), []);
  const of = 'Yoke and body';
  assert.deepEqual(d.pattern?.pieces.find((p) => p.name === 'Neck band')?.start, [{ take: 'bottom-edge', of, n: 6, row: 18 }, { take: 'left-edge', of, n: 13, rows: [1, 17] },
    { take: 'bottom-edge', of, n: 36, after: 2 }, { take: 'right-edge', of, n: 13, rows: [1, 18] }, { take: 'bottom-edge', of, n: 6, row: 19 }]);
  assert.equal(codes(d, 'picked-up').filter((x) => /non reliée/.test(x)).length, 0);
  // bien trop de mailles pour ces rangs : la bordure reste a part
  assert.equal(read([...body, ...band(30)]).pattern?.pieces.find((p) => p.name === 'Neck band')?.start, undefined);
});
