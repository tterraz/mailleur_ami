// Rangs designes par un nom, passages reserves a des tailles, reperes nommes, rangs raccourcis en rond : patrons inventes.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocument } from '../src/app/index.ts';
import type { PatternDocument } from '../src/app/index.ts';
import { onlySizes, statedSizes } from '../src/text/prose_sizes.ts';

const round = (lines: string[], n = 56, size = 0): PatternDocument => openDocument('t.txt', `PULLOVER
Sizes: S (M, L, XL, XXL)
Gauge: 16 sts x 20 rows = 4 inches
### Body
Cast on ${n} (${n}, ${n}, ${n}, ${n}) sts, place marker and join for working in the round.
${lines.join('\n')}
`, { pages: [], size });
const errors = (d: PatternDocument): string[] => d.diagnostics.filter((x) => x.severity === 'error').map((x) => x.message);
const counts = (d: PatternDocument): (number | undefined)[] => (d.fabrics[0]?.rows ?? []).map((r) => r.count);
const stitches = (d: PatternDocument, row: number): string[] => {
  const f = d.fabrics[0];
  return (f?.rows[row]?.nodes ?? []).map((n) => f?.nodes[n]?.st ?? '?');
};

test('rang nomme, puis repete tous les n rangs : rangs unis comptes depuis le dernier', () => {
  const d = round(['Decrease Round: K2, ssk, k to last 4 sts, k2tog, k2. (2 sts decreased).', 'K 8 rounds.',
    'Repeat Decrease Round every 9th round 3 more times. 48 sts.']);
  assert.deepEqual(errors(d), []);
  assert.deepEqual(counts(d).flatMap((c, i, all) => (i > 0 && c !== all[i - 1] ? [i] : [])), [9, 18, 27]);
  assert.equal(counts(d).at(-1), 48);
  assert.ok(errors(round(['Decrease Round: K2, ssk, k to last 4 sts, k2tog, k2.', 'K 8 rounds.',
    'Repeat Decrease Round every 9th round 3 more times. 50 sts.'])).some((x) => /annonce 50/.test(x)));
});

test('rang nomme repete jusqu\'a un compte ; nom inconnu : a traduire', () => {
  const lines = ['Decrease Round: K2, ssk, k to last 4 sts, k2tog, k2.', 'Repeat Decrease Round every other round until 50 sts remain.'];
  assert.deepEqual([errors(round(lines)), counts(round(lines))], [[], [54, 54, 52, 52, 50]]);
  assert.ok(errors(round(['K 2 rounds.', 'Repeat Increase Round every 4th round twice more.'])).length > 0);
  assert.ok(errors(round([lines[0] as string, 'Repeat Decrease Round every other round until 49 sts remain.'])).some((x) => /atteintes/.test(x)));
});

test('francais : rang de diminutions repete', () => {
  const d = openDocument('t.txt', `Bonnet
Échantillon : 20 m. et 30 rangs = 10 cm.
### Corps
Monter 40 m. Joindre en rond.
Rang de diminutions : 2 m. end., 2 m. ens. end., tricoter à l'end. jusqu'aux 4 dernières m., 1 surjet simple, 2 m. end.
Répéter le rang de diminutions tous les 4 rangs encore 2 fois.
`, { pages: [], size: 0 });
  assert.deepEqual(errors(d), []);
  assert.deepEqual(counts(d), [38, 38, 38, 38, 36, 36, 36, 36, 34]);
});

test('passage reserve a des tailles, par numero ou par nom ; il s\'arrete au titre suivant', () => {
  const names = ['S', 'M', 'L', 'XL', 'XXL'];
  assert.deepEqual(onlySizes('SIZES 1, 3 & 5 ONLY:', names)?.sizes, [0, 2, 4]);
  assert.deepEqual(onlySizes('Sizes S (L, XXL) only:', names)?.sizes, [0, 2, 4]);
  const lines = ['K 2 rounds.', 'SIZES 1, 3 & 5 ONLY:', 'K 4 rounds.', 'SIZES 2 & 4 ONLY:', 'K 7 rounds.', 'ALL SIZES:', 'K 1 round.'];
  assert.deepEqual([0, 1, 2].map((size) => counts(round(lines, 56, size)).length), [7, 10, 7]);
  assert.ok(errors(round(['K 2 rounds.', 'SIZES 7 & 9 ONLY:', 'K 4 rounds.'])).some((x) => /tailles non reconnues/.test(x)));
});

test('tailles nommees seulement par ces passages : toutes, dans l\'ordre, ou aucune', () => {
  const lines = ['CO 20 (22, 24, 26) sts.', 'Knit 4 (4, 6, 6) rows.', 'BO 2 (2, 3, 3) sts.', 'Sizes S (XL) only:', 'Knit.', 'Sizes M (L) only:', 'Purl.'];
  assert.deepEqual(statedSizes(lines)?.labels, ['S', 'M', 'L', 'XL']);
  assert.equal(statedSizes(lines.map((x) => x.replace(/\)(?= (?:sts|rows))/, ', 40)'))), undefined);
});

test('diminutions annoncees au dernier rang d\'une repetition : faites la, une fois', () => {
  const d = round(['Round 1: *K2, p2; rep from * around.', 'Round 2: Knit.', 'Rep last 2 rounds 3 times more, dec 2 sts evenly on last round – 54 sts.']);
  assert.deepEqual(errors(d), []);
  assert.deepEqual(counts(d), [56, 56, 56, 56, 56, 56, 56, 54]);
});

test('reperes nommes : manches mises en attente, le bon repere est retire', () => {
  const d = round(['Set-up round: K20 back sts, place MA, k8 sleeve sts, place MB, K20 front sts, place MC, k8 sleeve sts.', 'K 2 rounds.',
    'K to MA, sm, slip the next 8 sts to a holder, remove MB, k to MC, remove MC, slip the next 8 sts to a second holder.', 'K 2 rounds.']);
  assert.deepEqual(errors(d), []);
  assert.deepEqual(counts(d).slice(-2), [40, 40]);
});

test('rangs raccourcis en rond, puis mailles enveloppees reprises', () => {
  const d = round(['K 2 rounds.', 'SR 1 (RS): K to 6 sts before end, W/T.', 'SR 2 (WS): P to 6 sts before BOR, W/T.',
    'Next Row (RS): K to BOR, picking up the wraps.', 'Next: K 1 round, picking up the remaining wraps.']);
  assert.deepEqual(errors(d), []);
  assert.equal(counts(d).at(-1), 56);
  assert.equal(d.fabrics[0]?.live.length, 56);
});

test('« K until » : jersey en rond ; a plat, refuse apres un rang de motif', () => {
  const d = round(['Rnd 1: *K2, p2; rep from * around.', 'With MC, K in rnds until Body measures 2" from CO.']);
  assert.deepEqual(errors(d), []);
  assert.equal(counts(d).length, 10);
  assert.ok(stitches(d, 9).every((s) => s === 'k'));
  const flat = (row: string): PatternDocument => openDocument('t.txt', `SCARF\nGauge: 16 sts x 20 rows = 4 inches\n### Scarf\nCast on 20 sts.\n${row}\nKnit until piece measures 2 inches.\n`, { pages: [], size: 0 });
  assert.ok(errors(flat('Row 1: *K2, p2; rep from * to end.')).length > 0);
});

test('Red Heart : points separes par des points, maille double, « psso » ; mailles nulles dans une taille', () => {
  const d = round(['1st rnd: *(P1.K1) 3times. P1. K7. Rep from * around.', '2nd rnd: *(P1. K1below) 3 times. P1. K7. Rep from * around.',
    '3rd rnd: *P1. K1. P1. Sl1K. K2tog. psso. P1. K7. Rep from * around. 48 sts.', 'Rnd 4: K0, *k2, p2; rep from * to end, p0, k0.'], 56);
  assert.deepEqual(errors(d), []);
  assert.equal(stitches(d, 1).filter((s) => s === 'k1b').length, 12);
  assert.deepEqual([stitches(d, 2).filter((s) => s === 'sk2p').length, counts(d)[3]], [4, 48]);
});
