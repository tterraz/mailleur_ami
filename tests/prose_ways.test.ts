// Facons de faire au choix : corps cintre, col chale, et ce qui n'est pas un choix. Patrons inventes.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocument, reopen, workKey } from '../src/app/index.ts';
import type { OpenOptions, PatternDocument } from '../src/app/index.ts';
import { readText, writeText } from '../src/text/index.ts';
import { forksOf } from '../src/text/prose_ways.ts';

const open = (text: string, opts: OpenOptions = {}): PatternDocument => openDocument('top.pdf', text, { pages: [], ...opts });
const errors = (d: PatternDocument): string[] => d.diagnostics.filter((x) => x.severity === 'error').map((x) => x.message);
const codes = (d: PatternDocument, code: string): string[] => d.diagnostics.filter((x) => x.code === code).map((x) => x.message);
const fabric = (d: PatternDocument, name: string): PatternDocument['fabrics'][number] => {
  const f = d.fabrics[d.pattern?.pieces.findIndex((p) => p.name === name) ?? -1];
  assert.ok(f, `« ${name} » : ${d.pattern?.pieces.map((p) => p.name).join(', ')}`);
  return f;
};
const counts = (d: PatternDocument, name: string): number[] => fabric(d, name).rows.map((r) => r.count);

// ----- Ce qui est un choix -----

const forks = (...lines: string[]): unknown[] => forksOf(lines, 'en', /^(?:work|knit|continue)\b/i).map((f) => [f.part, f.from, f.to, f.ways.map((w) => w.name)]);

test('une facon de faire remplace la derniere instruction, ou depuis le debut de la meme piece', () => {
  assert.deepEqual(forks('### Hem', 'Cast on 9 sts.', 'Work 8 rows.', 'For a ruffled version, work 6 rows.'), [['Hem', 3, 3, ['ruffled version']]]);
  assert.deepEqual(forks('### Hem', 'Cast on 9 sts.', 'Work 8 rows.', 'For a wide version:', 'Cast on 15 sts.', 'Work 9 rows.'), [['Hem', 2, 3, ['wide version']]]);
});

test('deux facons au meme endroit : un seul choix', () => {
  assert.deepEqual(forks('### Hem', 'Cast on 9 sts.', 'Work 8 rows.', 'For a short version', 'Work 4 rows.', '---', 'For a long version', 'Work 20 rows.'),
    [['Hem', 3, 3, ['short version', 'long version']]]);
});

test('rien a remplacer, ou des rangs en plus : pas de choix', () => {
  assert.deepEqual(forks('### Hem', 'For a wide version, work 6 rows.'), []);
  assert.deepEqual(forks('### Hem', 'Work 8 rows.', 'For a longer version, work 6 more rows.'), []);
});

// ----- Pull entier -----

const ENGLISH = `# Top

Sizes: Small (Large)

Gauge: 20 sts and 28 rows = 10 cm

### Yoke

Cast on 23 (27) sts

K2, pm, k4, pm, k10 (14), pm, k4, pm, k3

(WS): purl

Work 6 repeats of rows 1 and 2:

Row 1 (RS): kfb, [k to 1 st before m, kfb, sm, kfb] 4 times, k to last 2 sts, kfb, k1.

Row 2 (WS): purl

(RS): kfb, [k to 1 st before m, kfb, sm, kfb] 4 times, k to last 2 sts, kfb, k1.

Cast on 1 sts and join in the round.

Knit until m (which becomes M). Knit until 1 st from M.

Work 1 repeats of round 0:

Round 0: Knit until end of round.

Remove M, place sleeve sts on a holder (sts until next m), CO 2 sts, pM, CO 2 sts.

Work until m, remove m, place sleeve sts on a holder until next marker (remove marker). CO 2 sts, pm, CO 2 sts.

Knit until end of round.

### Body

Continue in the round for 17 rounds:

----------------

For a fitted version:

Continue in the round for 9 rounds, decreasing one stitch on each side of the markers, every 4 rounds.

Continue in the round for 13 rounds, increasing one stitch on each side of the markers, every 6 rounds.

----------------

Work 1x1 twisted rib for 3 rounds.

### Neck

Pick up sts along the neck: about 3 sts for every 4 rows on both slopes. Work 1x1 twisted rib with a knit st at the center of the V, decreasing on each side of this center st every other round for 5 rounds

To make the shawl, make about 6 short rows from the shoulder to the tip of the V:

Pick up a multiple of 4 + 1 stitches from the tip of the V, and work back and forth.

(WS): work in mock rib to the right shoulder, turn.

(RS): work in mock rib to the left shoulder, turn.

Then work about 6 short rows from the shoulder to the tip of the V, 1 to 4 sts beyond the last turn.

Then continue for 2 to 4 cm.

Bind off with a stretchy bind off, then sew the free edges on each side of the V.
`;

test('sans rien choisir : le texte principal, et les deux choix sont proposes', () => {
  const d = open(ENGLISH);
  assert.deepEqual(errors(d), []);
  assert.deepEqual(d.choices, [{ part: 'Body', ways: ['fitted version'] }, { part: 'Neck', ways: ['shawl'] }]);
  assert.deepEqual(codes(d, 'variant').map((m) => /au choix en haut de la page \((\w+)\)$/.exec(m)?.[1]), ['Body', 'Neck']);
  assert.equal(new Set(counts(d, 'Body').slice(4)).size, 1);
  assert.equal(fabric(d, 'Neck').rows.length, 5);
  // une facon que le patron n'a pas : le texte principal
  assert.deepEqual(open(ENGLISH, { ways: [4, -1] }).pattern, d.pattern);
});

test('corps cintre : a la place de la partie droite, compte et hauteur dits', () => {
  const [plain, d] = [open(ENGLISH), open(ENGLISH, { ways: [1] })];
  assert.deepEqual(errors(d), []);
  const all = counts(d, 'Body');
  const n = fabric(plain, 'Body').live.length;
  const from = fabric(plain, 'Body').rows.length - 17 - 3;
  const waist = Array.from({ length: 22 }, (_, i) => (i < 9 ? n - 4 * Math.floor((i + 1) / 4) : n - 8 + 4 * Math.floor((i - 8) / 6)));
  assert.deepEqual(all.slice(from, from + 22), waist);
  assert.equal(all.length, from + 22 + 3);
  assert.match(codes(d, 'height-differs').join(), /a 22 tours, le texte principal 17 : 5 de plus/);
  assert.match(codes(d, 'variant')[0] as string, /^« fitted version » choisie, à la place de « Continue in the round for 17 rounds »$/);
  assert.equal(fabric(d, 'Neck').rows.length, 5, 'l\'autre choix ne bouge pas');
});

test('corps cintre sans marqueur : a traduire, rien n\'est devine', () => {
  const d = open('# Tube\n\n### Body\n\nCast on 40 sts and join in the round.\n\nContinue in the round for 8 rounds, decreasing one stitch on each side of the markers, every 4 rounds.\n');
  assert.match(errors(d).join(), /à traduire/);
});

test('col chale : a la place de la bordure, rangs raccourcis des epaules a la pointe, bords cousus', () => {
  const d = open(ENGLISH, { ways: [0, 1] });
  assert.deepEqual(errors(d), []);
  const neck = fabric(d, 'Neck');
  assert.ok(neck.complete);
  assert.equal(neck.start.length % 4, 1);
  // deux rangs vers les epaules, six repartis, 3 cm entiers, rabattage
  assert.equal(neck.rows.length, 2 + 6 + 8 + 1);
  assert.deepEqual(neck.rows.slice(0, 9).map((r) => r.turned === true), [...Array<boolean>(8).fill(true), false]);
  const widths = neck.rows.slice(1, 8).map((r) => r.nodes.length);
  assert.ok(widths.every((w, i) => i === 0 || w > (widths[i - 1] as number)), widths.join());
  assert.equal(neck.rows[9]?.count, neck.start.length);
  assert.equal(d.pattern?.joins?.length, 2);
  assert.equal(codes(d, 'seam').length, 1);
  assert.equal(fabric(d, 'Body').rows.length, fabric(open(ENGLISH), 'Body').rows.length);
});

test('les deux choix ensemble, ecrits puis relus', () => {
  const d = open(ENGLISH, { ways: [1, 1] });
  assert.deepEqual(errors(d), []);
  assert.ok(d.pattern);
  for (const lang of ['fr', 'en'] as const) {
    const again = openDocument('x.json', JSON.stringify(readText(writeText(d.pattern, lang), lang).pattern));
    assert.deepEqual(again.fabrics.map((f) => f.rows.map((r) => r.count)), d.fabrics.map((f) => f.rows.map((r) => r.count)));
  }
});

test('autre taille : les choix restent ; un ouvrage par choix, les anciennes cles gardees', () => {
  const d = open(ENGLISH, { size: 0, ways: [1, 0] });
  const m = reopen(d, { size: 1 });
  assert.deepEqual(m.ways, [1, 0]);
  assert.equal(counts(m, 'Body').length, counts(d, 'Body').length);
  assert.notDeepEqual(counts(m, 'Body'), counts(d, 'Body'));
  assert.equal(workKey(open(ENGLISH, { ways: [0, 0] })), workKey(open(ENGLISH)));
  assert.notEqual(workKey(d), workKey(open(ENGLISH)));
});

test('rangs raccourcis trop larges ou trop serres pour les mailles du col : la contradiction est dite', () => {
  const d = open(ENGLISH.replace('1 to 4 sts beyond', '1 to 2 sts beyond'), { ways: [0, 1] });
  assert.match(errors(d).join(), /^le patron demande de 1 à 2 mailles entre deux rangs raccourcis, il en faut 3 à 4$/);
});

test('phrase du passage choisi que l\'outil ne lit pas : signalee', () => {
  const d = open(ENGLISH.replace('Then continue for 2 to 4 cm.', 'Work the lapel in the usual fancy way over 7 sts.'), { ways: [0, 1] });
  assert.match(errors(d).join(), /à traduire.*fancy way/);
});

const FRENCH = `# Haut

Échantillon : 20 m. et 28 rangs = 10 cm

### Empiècement

Monter 23 mailles

2 m. end., pm, 4 m. end., pm, 10 m. end., pm, 4 m. end., pm, 3 m. end.

(envers du travail) : m. env. jusqu'à la fin.

Effectuer 5 répétitions des rangs 1 et 2 :

Rang 1 (end.) : 2 m. dans 1, [m. end. jusqu'à 1 m. avant le marqueur, 2 m. dans 1, gm, 2 m. dans 1] 4 fois, m. end. jusqu'aux 2 dernières m., 2 m. dans 1, 1 m. end.

Rang 2 (env.) : m. env. jusqu'à la fin.

(endroit du travail) : 2 m. dans 1, tric endroit jusqu'à 2 mailles de la fin du rang, 2 m. dans 1, 1 m. end.

Monter 1 mailles et fermer en rond.

Tric endroit jusqu'à m (qui devient M). Tric endroit jusqu'à 1 maille de M.

Effectuer 1 répétitions du tour 1 :

Tour 1 : tric endroit jusqu'à la fin du tour.

Retirer M, mettre en attente les mailles des manches (jusqu'au m suivant), monter 3 mailles pM, monter 3 mailles.

Poursuivre jusque m, retirer m, mettre les mailles des manches en attente jusqu'au marqueur suivant, le retirer. Monter 3 mailles pm, monter 3 mailles.

Tric endroit jusqu'à la fin du tour.

### Corps

Continuer en rond pendant 14 tours :

----------------

Pour une version cintrée :

Continuer en rond pendant 7 tours en diminuant à une maille de chaque côté des marqueurs, tous les 3 tours.

Continuer en rond pendant 11 tours en augmentant à une maille de chaque côté des marqueurs, tous les 5 tours.

----------------

### Col

Relever des mailles autour de l'encolure (3 mailles pour 4 rangs), côtes torses 1/1 avec une maille endroit au centre du V, en diminuant de part et d'autre de la maille centrale un tour sur 2 pendant 3 tours

Pour tricoter un col châle, faire environ 4 rangs raccourcis entre l'épaule et le bas du V :

Relever un multiple de 4 + 3 mailles depuis le bas du V, en aller-retour.

(envers) : tricoter en fausses côtes jusqu'à l'épaule droite, tourner.

(endroit) : tricoter en fausses côtes jusqu'à l'épaule gauche, tourner.

Puis continuer par 4 rangs raccourcis de l'épaule au bas du V, 1 à 5 mailles plus loin à chaque fois.

Puis continuer pendant 3 cm.

Rabattre souplement, puis coudre les bords libres de chaque côté du V.
`;

test('les deux choix, en francais', () => {
  const [plain, d] = [open(FRENCH), open(FRENCH, { ways: [1, 1] })];
  assert.deepEqual([errors(plain), errors(d)], [[], []]);
  assert.deepEqual(plain.choices, [{ part: 'Corps', ways: ['version cintrée'] }, { part: 'Col', ways: ['col châle'] }]);
  assert.equal(fabric(d, 'Corps').rows.length, fabric(plain, 'Corps').rows.length + 4);
  assert.equal(fabric(d, 'Corps').live.length, fabric(plain, 'Corps').live.length);
  assert.equal(fabric(d, 'Col').start.length % 4, 3);
  assert.equal(fabric(d, 'Col').rows.length, 2 + 4 + 8 + 1);
});
