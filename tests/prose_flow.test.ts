// Pull de haut en bas dont les tours se comptent depuis un marqueur : tours coupes ailleurs, manches laissees d'un marqueur a
// l'autre, encolure en V. Patron invente.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocument } from '../src/app/index.ts';
import type { PatternDocument } from '../src/app/index.ts';
import type { Item } from '../src/model/pattern.ts';
import { RoundFlow, movesOf } from '../src/text/flow.ts';

const open = (text: string): PatternDocument => openDocument('top.pdf', text, { pages: [] });
const errors = (d: PatternDocument): string[] => d.diagnostics.filter((x) => x.severity === 'error').map((x) => x.message);
const codes = (d: PatternDocument, code: string): string[] => d.diagnostics.filter((x) => x.code === code).map((x) => x.message);
const fabric = (d: PatternDocument, name: string): PatternDocument['fabrics'][number] => {
  const f = d.fabrics[d.pattern?.pieces.findIndex((p) => p.name === name) ?? -1];
  assert.ok(f, `« ${name} » : ${d.pattern?.pieces.map((p) => p.name).join(', ')}`);
  return f;
};
const shape = (d: PatternDocument, name: string): number[] => {
  const f = fabric(d, name);
  return [f.start.length, f.rows.length, f.live.length];
};

// ----- Fil des points -----

const k = (less: number): Item => ({ st: 'k', until: less, before: 'marker' });

test('tour decrit depuis un marqueur, ecrit depuis le bout du rang', () => {
  const flow = new RoundFlow(20, [3, 7, 13, 17], 0);
  assert.ok(flow.play([{ do: 'knit', to: 'marker', less: 1 }]));
  const group = movesOf([{ rep: [{ st: 'kfb' }, { st: 'sm' }, { st: 'kfb' }, k(1)], times: 4 }, { st: 'k' }, { st: 'sm' }]);
  assert.ok(group && flow.play(group));
  assert.deepEqual(flow.rows, [{ row: [{ rep: [k(1), { st: 'kfb' }, { st: 'sm' }, { st: 'kfb' }], times: 4 }, { st: 'k', until: 0 }] }]);
  assert.deepEqual(flow.widths(), [6, 8, 6, 8]);
  assert.equal(flow.begun, 4);
  assert.ok(flow.plain && flow.toMain() === 0);
});

test('geste impossible : rien ne change', () => {
  const flow = new RoundFlow(10, [4], 0);
  assert.ok(!flow.play([{ do: 'stitch', st: 'k', n: 3 }, { do: 'slip' }]), 'le marqueur est une maille plus loin');
  assert.ok(!flow.play([{ do: 'stitch', st: 'k', n: 3 }, { do: 'stitch', st: 'k2tog', n: 1 }]), 'le marqueur est entre les deux mailles');
  assert.equal(flow.begun, 0);
  assert.deepEqual(flow.widths(), [10]);
  assert.equal(movesOf([{ st: 'k', until: 2, before: 'gap' }]), undefined);
});

test('mailles en attente puis montees : comptees ensemble, meme quand le tour continue', () => {
  const flow = new RoundFlow(20, [3, 7, 13, 17], 0);
  const off = [{ do: 'hold' }, { do: 'remove' }, { do: 'cast', n: 2 }] as const;
  assert.ok(flow.play([{ do: 'knit', to: 'main', less: 0 }, { do: 'remove', main: true }, ...off, { do: 'place', main: true }, { do: 'cast', n: 2 },
    { do: 'knit', to: 'marker', less: 0 }, { do: 'remove' }, ...off, { do: 'knit', to: 'main', less: 0, around: true }]));
  assert.deepEqual(flow.held, [{ n: 4, row: 1, cast: 4 }, { n: 4, row: 1, cast: 2 }]);
  assert.equal(flow.rows.length, 1);
  assert.deepEqual([flow.widths(), flow.begun], [[18], 5]);
});

// ----- Pull entier -----

interface Told {
  cast?: number;
  shaped?: number;
  back?: number;
  until?: number;
  cuff?: number;
}

const ENGLISH = ({ cast = 1, shaped = 1, back = 18 + 2 * shaped, until = 10, cuff = 14 }: Told = {}): string => `# Top

Gauge: 20 sts and 28 rows = 10 cm

### Yoke

Cast on 23 sts

K2, pm, k4, pm, k10, pm, k4, pm, k3

(WS): purl

Work 1 repeats of rows 1 and 2:

Row 1 (RS): [k to 1 st before m, kfb, sm, kfb] 4 times, k to end.

Row 2 (WS): purl

Work 2 repeats of rows 1 and 2:

Row 1 (RS): kfb, [k to 1 st before m, kfb, sm, kfb] 4 times, k to last 2 sts, kfb, k1.

Row 2 (WS): purl

(RS): kfb, [k to 1 st before m, kfb, sm, kfb] 4 times, k to last 2 sts, kfb, k1.

Cast on ${cast} sts and join in the round.

Knit until m (which becomes M). Knit until 1 st from M.

Work ${shaped} repeats of rounds 1 and 2:

Round 1: Do 4 times: **kfb, sm, kfb, knit until 1 st from m**.

K1, sm.

Round 2: Knit until 1 st from M.

Work 2 repeats of round 0:

Round 0: Knit until end of round.

sts back between markers: ${back}

sts sleeves between markers: ${12 + 2 * shaped}

Remove M, place sleeve sts on a holder (sts until next m), CO 2 sts, pM, CO 2 sts.

Work until m, remove m, place sleeve sts on a holder until next marker (remove marker). CO 2 sts, pm, CO 2 sts.

Knit until end of round.

### Body

Continue in the round for 12 rounds:

----------------

For a longer version

Continue in the round for 30 rounds.

----------------

Work 1x1 twisted rib for 4 rounds.

### Sleeves

Take the stitches waiting for the sleeve, pick up 2 sts, pm, pick up 2 sts and join in the round.

Work in the round, decreasing every 4 rounds with one stitch on each side of the marker, until round: ${until}

${cuff} sts

### Neck

Pick up sts along the neck: about 3 sts for every 4 rows on both slopes. Work 1x1 twisted rib with a knit st at the center of the V, decreasing on each side of this center st every other round for 5 rounds

To make the shawl, pick up 21 sts and work back and forth.
`;

test('pull entier, en anglais : comptes, seconde maniere laissee de cote, encolure en V', () => {
  const d = open(ENGLISH());
  assert.deepEqual(errors(d), []);
  assert.deepEqual(d.pattern?.pieces.map((p) => p.name), ['Yoke', 'Body', 'Sleeves', 'Sleeves (2)', 'Neck']);
  // 61 mailles et une montee, 8 augmentations ; 20 + 22 mailles et 4 sous chaque bras
  assert.deepEqual(shape(d, 'Body').slice(0, 1), [62]);
  assert.equal(shape(d, 'Body')[2], 50);
  assert.deepEqual(fabric(d, 'Body').rows.map((r) => r.count).slice(0, 6), [62, 70, 70, 70, 50, 50]);
  assert.equal(fabric(d, 'Body').rows.length, 5 + 12 + 4);
  assert.deepEqual([shape(d, 'Sleeves'), shape(d, 'Sleeves (2)')], [[18, 10, 14], [18, 10, 14]]);
  // montage, 9 rangs a 3 mailles pour 4, une maille au centre
  assert.deepEqual(shape(d, 'Neck'), [23 + 7 + 1 + 7, 5, 34]);
  assert.equal(codes(d, 'variant').length, 2);
  assert.equal(codes(d, 'not-bound-off').length, 1);
});

test('aucune maille montee : le centre du V est pris sur un bord, les cotes tombent juste', () => {
  const d = open(ENGLISH({ cast: 0 }));
  assert.deepEqual(errors(d), []);
  assert.equal(shape(d, 'Body')[0], 61);
  const neck = fabric(d, 'Neck');
  assert.equal(neck.start.length % 2, 0);
  const first = neck.rows[0]?.nodes.map((n) => neck.nodes[n]?.st) ?? [];
  assert.equal(first[23 + 7 - 1], 'ktbl');
  assert.ok(first.every((st, i) => st !== first[(i + 1) % first.length]), 'cotes 1/1 sur tout le tour');
});

test('aucune repetition dans cette taille : le tour est fini avant de retirer le marqueur, et l\'outil le dit', () => {
  const text = ENGLISH({ shaped: 0 }).replace('Work 2 repeats of round 0', 'Work 0 repeats of round 0');
  const d = open(text);
  assert.deepEqual(errors(d), []);
  assert.equal(shape(d, 'Body')[2], 46);
  assert.ok(codes(d, 'completed').some((m) => m.startsWith('1 maille encore tricotée')));
});

test('comptes du patron faux : signales, rien n\'est devine', () => {
  assert.match(errors(open(ENGLISH({ back: 24 }))).join(), /annonce 24 mailles \(back\).*en donne 20/);
  // trois diminutions annoncees, place pour deux
  const d = open(ENGLISH({ cuff: 12 }));
  assert.match(errors(d).join(), /se contredit.*2 diminutions ; il en faut 3/);
  assert.equal(shape(d, 'Sleeves')[2], 14);
  // une seule suffit : la suite est unie
  const less = open(ENGLISH({ cuff: 16 }));
  assert.deepEqual(errors(less), []);
  assert.deepEqual(shape(less, 'Sleeves'), [18, 10, 16]);
});

test('« jusqu\'au marqueur » avant une augmentation qui demande encore une maille : lu une maille plus tot, et dit', () => {
  const d = open(ENGLISH().replace('kfb, knit until 1 st from m**', 'kfb, knit until m**'));
  assert.deepEqual(errors(d), []);
  assert.equal(shape(d, 'Body')[2], 50);
  assert.ok(codes(d, 'mended').some((m) => m.includes('une maille plus tôt')));
});

const FRENCH = `# Haut

Échantillon : 20 m. et 28 rangs = 10 cm

### Empiècement

Monter 23 mailles

2 m. end., pm, 4 m. end., pm, 10 m. end., pm, 4 m. end., pm, 3 m. end.

(envers du travail) : m. env. jusqu'à la fin.

Rang suivant (end.) : [m. end. jusqu'à 1 m. avant le marqueur, 2 m. dans 1, gm, 2 m. dans 1] 4 fois, m. end. jusqu'à la fin.

Rang suivant (env.) : m. env. jusqu'à la fin.

(endroit du travail) : 2 m. dans 1, tric endroit jusqu'à 2 mailles de la fin du rang, 2 m. dans 1, 1 m. end.

Monter 1 mailles et fermer en rond.

Tric endroit jusqu'à m (qui devient M). Tric endroit jusqu'à 1 maille de M.

Effectuer 2 répétitions des tours 1 et 2 :

Tour 1 : tricoter 4 fois : *2 m. dans 1, gm, 2 m. dans 1, m. end. jusqu'à 1 m. avant m*.

1 m. end., gM.

Tour 2 : tric endroit jusqu'à 1 maille de M.

mailles manches entre marqueurs : 10

Retirer M, mettre en attente les mailles des manches (jusqu'au m suivant), monter 3 mailles pM, monter 3 mailles.

Poursuivre jusque m, retirer m, mettre les mailles des manches en attente jusqu'au marqueur suivant, le retirer. Monter 3 mailles pm, monter 3 mailles.

Tric endroit jusqu'à la fin du tour.

### Corps

Continuer en rond pendant 9 tours :

### Les manches

Reprendre les mailles en attente de la manche, relever 3 mailles pM, relever 3 mailles et joindre en rond.

Tricoter en rond en diminuant tous les 5 tours à une maille de part et d'autre du marqueur, jusqu'au tour : 12

12 mailles

### Col

Relever des mailles autour de l'encolure (3 mailles pour 4 rangs), côtes torses 1/1 avec une maille endroit au centre du V, en diminuant de part et d'autre de la maille centrale un tour sur 2 pendant 3 tours
`;

test('pull entier, en francais', () => {
  const d = open(FRENCH);
  assert.deepEqual(errors(d), []);
  assert.deepEqual(d.pattern?.pieces.map((p) => p.name), ['Empiècement', 'Corps', 'Les manches', 'Les manches (2)', 'Col']);
  // 23 + 8 + 2, une montee, deux fois 8 ; les manches ont 4 + 2 + 4 mailles
  assert.deepEqual([shape(d, 'Corps')[0], shape(d, 'Corps')[2]], [34, 50 - 20 + 12]);
  assert.deepEqual(shape(d, 'Les manches'), [16, 12, 12]);
  // 5 rangs a 3 mailles pour 4
  assert.deepEqual(shape(d, 'Col'), [23 + 4 + 1 + 4, 3, 30]);
});
