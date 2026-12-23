// Panneaux entre des marqueurs poses a des comptes donnes, corps en rond separe sous les bras, epaules en rangs raccourcis,
// manche dont le diagramme s'elargit. Patrons inventes.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocument } from '../src/app/index.ts';
import type { PatternDocument } from '../src/app/index.ts';
import type { Item } from '../src/model/index.ts';
import { columnsOf, cropped } from '../src/text/halves.ts';
import { mended } from '../src/text/mend.ts';
import type { Layout } from '../src/text/panel.ts';
import { statedSizes } from '../src/text/prose_sizes.ts';

const read = (text: string, size = 0): PatternDocument => openDocument('patron.pdf', text, { pages: [1], size });
const errors = (d: PatternDocument): string[] => d.diagnostics.filter((x) => x.severity === 'error').map((x) => x.message);
const codes = (d: PatternDocument, code: string): string[] => d.diagnostics.filter((x) => x.code === code).map((x) => x.message);
const fabric = (d: PatternDocument, name: string) => d.fabrics[d.pattern?.pieces.findIndex((p) => p.name === name) ?? -1];
const counts = (d: PatternDocument, name: string): number[] => (fabric(d, name)?.rows ?? []).map((r) => r.count);
/** Points d'un rang, dans l'ordre ou on les tricote. */
const row = (d: PatternDocument, name: string, i: number): string => {
  const f = fabric(d, name);
  return (f?.rows.at(i)?.nodes ?? []).map((n) => f?.nodes[n]?.st).join(' ');
};

// ----- Outils -----

test('une lettre seule entre XS et M est la taille S', () => {
  assert.deepEqual(statedSizes(['To fit XS (X, M, L)'])?.labels, ['XS', 'S', 'M', 'L']);
  assert.deepEqual(statedSizes(['To fit S (M, L)'])?.labels, ['S', 'M', 'L']);
});

test('croisement d\'une maille de trop : le seul qui tombe juste', () => {
  const before: Item[] = [{ st: 'p' }, { st: 'k', n: 2 }, { st: 'p', n: 3 }, { st: 'k', n: 2 }];
  const items: Item[] = [{ st: 'p' }, { st: '2/1LPC' }, { st: 'p' }, { st: '2/2RPC' }];
  assert.deepEqual(mended(items, before, 8), { items: [{ st: 'p' }, { st: '2/1LPC' }, { st: 'p' }, { st: '2/1RPC' }], from: '2/2RPC', to: '2/1RPC' });
  assert.equal(mended([{ st: 'k', n: 9 }], before, 8), undefined, 'aucun croisement a changer');
  assert.equal(mended([{ st: '2/2LC' }, { st: '2/3LC' }], [{ st: 'k', n: 8 }], 8), undefined, 'deux croisements possibles');
});

test('colonnes d\'un motif en rond, continuees a plat', () => {
  const l: Layout = [[{ face: 'k', n: 2 }, { name: 'x', at: 1, rows: [[{ st: '2/2LC' }, { st: 'p' }], [{ st: 'k', n: 4 }, { st: 'p' }]] }]];
  assert.deepEqual(columnsOf([{ st: 'k', n: 2 }, { st: '2/2LC' }, { st: 'p' }], 7, 3, 7), [{ st: 'k', n: 3 }, { st: 'p' }], 'croisement coupe : sans croiser');
  const flat = cropped(l, 7, 'WS', true, 1, 7, true)?.[0]?.[0];
  assert.ok(flat && 'rows' in flat);
  assert.equal(flat.at, 1, 'le numero du rang est garde');
  assert.deepEqual(flat.rows[1], [{ st: 'k' }, { st: 'p', n: 5 }], 'rang envers : a rebours, mailles inversees');
  assert.deepEqual(flat.rows[0], [{ st: 'k' }, { st: '2/2LC' }, { st: 'p' }]);
  assert.equal(cropped([[{ face: 'k', n: 2 }, { name: 'x', at: 0, rows: l[0]?.[1] && 'rows' in l[0][1] ? l[0][1].rows : [] }]], 7, 'WS', true, 0, 7, true), undefined, 'un croisement ne se tricote pas sur l\'envers');
});

// ----- Pull entier -----

const ENGLISH = `# Boat

Gauge: 20 sts and 28 rows = 4”

### Rope Panel (panel of 8 sts)

Round 1: P2, 2/2 LC, p2.

Round 2: P2, k4, p2.

Rounds 3 and 4: Repeat Round 2.

Repeat Rounds 1-4 for Rope Panel.

### Body:

CO 60 sts. Join in the round.

Round 1: K2, *p2, k2; rep from * to last 2 sts, p2.

Repeat Round 1 until ribbing measures 1”.

Put markers 11 sts after beg of rnd, then after another 8 sts, then after another 22 sts, and after another 8 sts, leaving 11 sts.

Decrease rnd: K to m, dec 1 st, sm, *p2, k4, p2, sm*, k to next m, dec 2 sts, sm, rep from * to * once, k to end, dec 1 st – 56 sts.

Next rnd: *K to m, sm, work next 8 sts in rnd 1 of Rope Panel, sm, k to m, sm; rep from * once.

Next rnd: *K to m, sm, work rnd 2 of Rope Panel to m, sm, k to m, sm; rep from * once. Place marker after 28 sts.

Work in pattern until piece measures 4”, ending with an even round. End last rnd 1 st before end.

Cast off 2 sts, k to 1 st before m, cast off 2 sts, k to end (26 sts in each half). Slip the front sts onto a holder.

### Back:

Working flat, cast off 2 sts at beg of next 2 rows, then dec 1 st at both ends of every RS row 1 time – 20 sts.

Work even until armholes measure 3”, ending with a WS row. Put markers 7 sts from each end, leaving 6 sts between.

Short row 1 (RS): Pattern to last 2 sts, turn.

Short row 2 (WS): DS, pattern to m, attach a new ball, cast off the middle 6 sts, pattern to last 2 sts, turn.

Short rows 3-4: DS, pattern to neck; on the other side, cast off 1 st, pattern to 1 st before DS, turn.

Short row 5: DS, pattern to neck; on the other side, pattern to end. Leave these 6 sts on waste yarn.

Next row: Pattern to end, closing every DS. Leave these 6 sts on waste yarn.

### Front:

Put the 26 held sts back on the needle. Attach yarn for a WS row. Cast off 2 sts at beg of next 2 rows, then dec 1 st at both ends of every RS row 1 time – 20 sts. Work even until armholes measure 2½”, ending with a WS row.

Put markers 9 sts from each end, leaving 2 sts between.

Next row: Work to first m, attach a new ball and cast off the middle 2 sts, work to end – 9 sts per side.

Working each side with its own ball, cast off at each neck edge 2 sts once, then 1 st once – 6 sts.

At the same time, once armholes measure 3”, end with a WS row.

Short row 1 (RS): Pattern to neck; on the other side, pattern to last 2 sts, turn.

Short row 2 (WS): DS, pattern to neck; on the other side, pattern to last 2 sts, turn.

Short rows 3-4: DS, pattern to neck; on the other side, pattern to 1 st before DS, turn.

Short row 5: DS, pattern to neck; on the other side, pattern to end. Leave these 6 sts on waste yarn.

Next row: Pattern to end, closing every DS. Leave these 6 sts on waste yarn.

### Sleeves:

CO 24 sts. Join in the round.

Knit until piece measures 3”. End last rnd 1 st before end.

Cast off 2 sts, k to end – 22 sts.

Working flat, cast off 2 sts at beg of next 4 rows – 14 sts.

Cast off all sts.

### Finishing:

Close the shoulders with a three-needle bind-off.

Set in sleeves.
`;

const FRENCH = `# Marin

Échantillon : 20 m. et 28 rangs = 10 cm

### Panneau corde (panneau de 8 m.)

Tour 1 : 2 m. env., tors. 2/2 g., 2 m. env.

Tour 2 : 2 m. env., 4 m. end., 2 m. env.

Tours 3 et 4 : répéter le tour 2.

Répéter les tours 1 à 4 pour le panneau corde.

### Corps :

Monter 60 m. Joindre en rond.

Tour 1 : *2 m. end., 2 m. env. ; répéter de * jusqu'à la fin.

Placer un marqueur après 11 m. du début du tour, après encore 8 m., après encore 22 m., puis après encore 8 m., il reste 11 m.

Tour de mise en place : tricoter jusqu'au marqueur et diminuer 1 m. répartie, glisser le marqueur, *2 m. env., 4 m. end., 2 m. env., glisser le marqueur*, tricoter jusqu'au marqueur et diminuer 2 m. réparties, glisser le marqueur ; répéter de * à * une fois, puis tricoter jusqu'à la fin du tour et diminuer 1 m. répartie – 56 m.

Tour suivant : *tricoter jusqu'au marqueur, glisser le marqueur, tricoter les 8 m. suivantes selon le tour 1 du panneau corde, glisser le marqueur, tricoter jusqu'au marqueur, glisser le marqueur ; répéter de * encore une fois.

Continuer les motifs jusqu'à 10 cm de hauteur totale, en finissant par un tour pair du panneau. Terminer le dernier tour 1 m. avant la fin du tour.

Rabattre 2 m., tricoter jusqu'à 1 m. avant le marqueur, rabattre 2 m., puis tricoter jusqu'à la fin du tour – 26 m. pour chaque partie. Mettre les m. du devant en attente.

### Dos :

En aller-retour, rabattre 2 m. au début des 2 rangs suivants – 22 m.

Continuer droit pendant 11 rangs.

Placer un marqueur à 8 m. de chaque bord, avec 6 m. entre les marqueurs.

Rang raccourci 1 (end.) : tricoter jusqu'aux 2 dernières m., tourner.

Rang raccourci 2 (env.) : maille double, tricoter jusqu'au marqueur, prendre une seconde pelote et rabattre les 6 m. marquées, puis tricoter jusqu'aux 2 dernières m., tourner.

Rangs raccourcis 3 et 4 : maille double, tricoter jusqu'à l'encolure ; l'autre côté, rabattre 1 m., puis tricoter jusqu'à 2 m. avant la maille double, tourner.

Rang raccourci 5 : maille double, tricoter jusqu'à l'encolure ; l'autre côté, tricoter jusqu'à la fin du rang. Mettre ces 7 m. en attente.

Rang suivant : tricoter jusqu'à la fin du rang, en fermant chaque maille double. Mettre ces 7 m. en attente.

### Devant :

Reprendre les 26 m. en attente. Rabattre 2 m. au début des 2 rangs suivants – 22 m.

Rabattre toutes les m.
`;

const boat = read(ENGLISH);

test('marqueurs poses a des comptes donnes, diminutions reparties entre eux, panneaux', () => {
  assert.deepEqual(errors(boat), []);
  const body = counts(boat, 'Body');
  assert.equal(body[0], 60);
  assert.ok(body.includes(56));
  assert.equal(codes(boat, 'placed').length, 1);
  const first = fabric(boat, 'Body')?.rows.findIndex((_, i) => row(boat, 'Body', i).includes('2/2LC')) as number;
  assert.equal(row(boat, 'Body', first), [...Array(10).fill('k'), 'p', 'p', '2/2LC', 'p', 'p', ...Array(20).fill('k'), 'p', 'p', '2/2LC', 'p', 'p', ...Array(10).fill('k')].join(' '));
});

test('corps separe sous les bras : dos et devant a plat dans les motifs', () => {
  assert.equal(counts(boat, 'Body').at(-1), 52);
  assert.equal(row(boat, 'Body', -1).split(' ').filter((x) => x === 'bo').length, 4);
  for (const name of ['Back', 'Front']) {
    const p = boat.pattern?.pieces.find((x) => x.name === name);
    assert.equal(p?.firstSide, 'WS');
    assert.deepEqual(counts(boat, name).slice(0, 4), [24, 22, 22, 20]);
  }
  assert.deepEqual(boat.pattern?.pieces.find((x) => x.name === 'Back')?.start, [{ take: 'needle', of: 'Body', n: 26, after: 26 }], 'le fil est au bout du dos');
});

test('epaules en rangs raccourcis a deux pelotes', () => {
  // 21 rangs jusqu'a l'encolure, puis deux rangs raccourcis dont celui qui separe
  assert.equal(fabric(boat, 'Back')?.rows.at(-1)?.turned, true);
  assert.equal(row(boat, 'Back', -1).split(' ').filter((x) => x === 'bo').length, 6);
  const sides = boat.pattern?.pieces.filter((p) => /side/.test(p.name)).map((p) => p.name) ?? [];
  assert.equal(sides.length, 4);
  for (const name of sides) assert.equal(fabric(boat, name)?.live.length, 6);
  // cote commence au bord : les 2 mailles laissees et la maille double sont glissees
  assert.match(row(boat, 'Back – side 2', 0), /^sl sl sl k/);
  assert.equal(codes(boat, 'short-rows').length, 1);
});

test('rabats d\'encolure qui continuent pendant les rangs raccourcis', () => {
  assert.deepEqual(['Front – side 1', 'Front – side 2'].map((x) => counts(boat, x).at(-1)), [6, 6]);
  assert.ok(!errors(boat).some((x) => /rabats/.test(x)));
});

test('assemblage : epaules, manche et dessous de bras', () => {
  const joins = boat.pattern?.joins ?? [];
  assert.equal(joins.filter((j) => j.join === 'three-needle').length, 2);
  const under = joins.filter((j) => 'of' in j.b && j.b.of === 'Body');
  assert.equal(under.reduce((n, j) => n + j.b.n, 0), 2);
  assert.equal(counts(boat, 'Sleeve cap')[3], 14);
});

test('le meme travail en francais', () => {
  const d = read(FRENCH);
  assert.deepEqual(errors(d), []);
  assert.equal(counts(d, 'Corps').at(-1), 52);
  assert.deepEqual(counts(d, 'Dos').slice(0, 2), [24, 22]);
  assert.deepEqual(['Dos, côté 1', 'Dos, côté 2'].map((x) => fabric(d, x)?.live.length), [7, 7]);
  assert.equal(counts(d, 'Devant')[1], 22);
});

test('comptes faux signales', () => {
  const d = read(ENGLISH.replace('leaving 11 sts', 'leaving 12 sts').replace('(26 sts in', '(25 sts in').replace('Leave these 6 sts', 'Leave these 5 sts'));
  assert.ok(errors(d).some((x) => /12 mailles après le dernier marqueur, la lecture en donne 11/.test(x)));
  assert.ok(errors(d).some((x) => /25 mailles par partie/.test(x)));
  assert.ok(errors(d).some((x) => /5 mailles d'épaule, la lecture en donne 6/.test(x)));
});

test('debut du tour decale d\'une maille par le patron', () => {
  const d = read(ENGLISH.replace('Next rnd: *K to m, sm, work next', 'Remove beg of rnd marker, k1, place it again.\n\n$&'));
  assert.deepEqual(errors(d), []);
  assert.equal(codes(d, 'shifted').length, 1);
  const bo = row(d, 'Body', -1).split(' ');
  assert.deepEqual([bo.findIndex((x) => x !== 'bo'), bo.lastIndexOf('bo') < bo.length - 1], [2, true], 'tout le rabat tombe au debut du tour');
});

// ----- Manche -----

const SLEEVE = `# Sleeve

Sizes: XS (S, M, L, XL)

Gauge: 20 sts and 28 rows = 4”

### Wide Panel (panel of 16 sts)

Round 1: K3, p1, 2/2 LC, 2/2 RC, p1, k3.

Round 2: K3, p1, k8, p1, k3.

Repeat Rounds 1-2 for Wide Panel.

### Sleeves:

CO 10 (10, 12, 12, 12) sts. Join in the round.

Round 1: Knit.

Next rnd: Start the panel for your size, work rnd 1.

At the same time, inc 1 st on both sides every 8 (8, 6, 4) rounds 2 (3, 3, 4, 5) times, then every 10 (0, 0, 0, 0, 0) rounds 1 (0, 0, 0, 0) times – 16 (16, 18, 20, 22) sts.

Work even until piece measures 5”, ending with an odd round.
`;

test('diagramme commence en son milieu, elargi avec la manche', () => {
  const d = read(SLEEVE);
  assert.deepEqual(errors(d), []);
  assert.equal(row(d, 'Sleeves', 1), 'p 2/2LC 2/2RC p');
  assert.equal(counts(d, 'Sleeves').at(-1), 16);
  assert.match(row(d, 'Sleeves', -1), /^k k k p 2\/2LC/, 'dernier tour impair du diagramme');
  const wide = read(SLEEVE, 4);
  assert.deepEqual(errors(wide), []);
  assert.match(row(wide, 'Sleeves', -1), /^k k k k k k p 2\/2LC/, 'au-dela du diagramme, a l\'endroit');
});

test('liste d\'intervalles a laquelle il manque une valeur : la plus grande qui tient dans la hauteur', () => {
  // 35 tours en tout : quatre fois tous les 8 tours tiennent, pas cinq fois tous les 8
  const at = (size: number): string[] => codes(read(SLEEVE, size), 'short-list');
  assert.ok(at(1).some((x) => /8 pris/.test(x)));
  assert.ok(at(3).some((x) => /6 pris/.test(x)));
  assert.ok(at(4).some((x) => /4 pris/.test(x)));
});

test('repetition francaise dont le second asterisque est sous-entendu', () => {
  for (const [end, n] of [["jusqu'à la fin", 24], ["jusqu'à la fin du tour", 24], ["jusqu'aux 4 dernières m., 4 m. end", 28]] as const) {
    const d = read(`# Tube\n\n### Corps :\n\nMonter ${n} m. Joindre en rond.\n\nTour 1 : *2 m. end., 2 m. env. ; répéter de * ${end}.\n`);
    assert.deepEqual([errors(d), counts(d, 'Corps')[0]], [[], n], end);
  }
});
