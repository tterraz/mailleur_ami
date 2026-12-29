// Panneaux et diagrammes ecrits rang par rang, cites dans les rangs d'une piece (`prose_panel.ts`, `panel.ts`), sur des
// patrons inventes.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocument } from '../src/app/index.ts';
import type { PatternDocument } from '../src/app/index.ts';
import type { Fabric } from '../src/model/index.ts';
import { fit, layoutRow, shapedRow } from '../src/text/panel.ts';
import type { Layout } from '../src/text/panel.ts';
import { pickOrdinals, pickShort } from '../src/text/prose_sizes.ts';
import { rowLine } from '../src/text/prose_line.ts';

const errors = (d: PatternDocument): string[] => d.diagnostics.filter((x) => x.severity === 'error').map((x) => x.message);
const codes = (d: PatternDocument): string[] => d.reading.map((x) => x.code);
const counts = (f: Fabric): number[] => f.rows.map((r) => r.count);
const points = (f: Fabric, n: number): string => (f.rows[n - 1]?.nodes ?? []).map((i) => f.nodes[i]?.st).join(' ');
const first = (d: PatternDocument): Fabric => d.fabrics[0] as Fabric;

const ROPE_EN = `Small rope sleeve
Gauge: 20 sts x 30 rows = 10 cm
ABBREVIATIONS
LEFT ROPE (LX) over 4 sts: sl 2 sts to cn and hold in Front; K2 from LH needle, then K2 from cn.
Rope panel: over 10 sts.
Row 1 (RS): P3, K4, P3.
Row 2: K3, P4, K3.
Row 3, twist row: P3, LX; end P3.
Row 4: same as Row 2.
Rep rows 1-4 for Rope panel.
SLEEVE:
CO 26 sts.
Next row (RS): K2 (edge sts, keep in St st); PM; P6 (keep in Rev St st), PM; work Row 1 of Rope panel over center 10 sts; PM; P6; PM; end K2 (edge sts). Work even for 3 rows.
Next row, inc row (RS): K2, M1 P-wise, work in pats to the last 2 sts, M1 P-wise, K2—28 sts. Work even for 3 rows, then rep inc row on the next row and every 4th row, a total of 3 incs each side—32 sts.
Work even for 2 rows. BO.
`;

const ROPE_FR = `Petite manche à corde
Échantillon : 20 m x 30 rangs = 10 cm
ABRÉVIATIONS
CORDE À GAUCHE (CG) sur 4 m : glisser 2 m sur l'aiguille auxiliaire et tenir devant ; tricoter 2 m. end., puis 2 m. end. de l'aiguille auxiliaire.
Panneau corde : sur 10 m.
Rang 1 (end.) : 3 m. env., 4 m. end., 3 m. env.
Rang 2 : 3 m. end., 4 m. env., 3 m. end.
Rang 3 : 3 m. env., CG, 3 m. env.
Rang 4 : comme le rang 2.
Répéter les rangs 1 à 4 pour le panneau corde.
MANCHE
Monter 26 m.
Rang suivant (end.) : 2 m. end. (lisière), placer un marqueur, 6 m. env., placer un marqueur, tricoter le rang 1 du panneau corde sur les 10 m centrales, placer un marqueur, 6 m. env., placer un marqueur, terminer par 2 m. end. (lisière).
Continuer droit pendant 3 rangs.
Rang suivant (end.) : 2 m. end., 1 aug. envers, continuer jusqu'aux 2 dernières m., 1 aug. envers, terminer par 2 m. end.
Continuer droit pendant 3 rangs, puis répéter le rang d'augmentations au rang suivant et tous les 4 rangs, 3 fois en tout.
Continuer droit pendant 2 rangs.
Rabattre toutes les mailles.
`;

const SIDE = (n: number): string => Array.from({ length: n }, () => 'p').join(' ');

for (const [name, text] of [['anglais', ROPE_EN], ['français', ROPE_FR]] as const) {
  test(`panneau cite sur les mailles du centre, puis rangs droits et augmentations (${name})`, () => {
    const d = openDocument('manche.txt', text);
    assert.deepEqual(errors(d), []);
    const f = first(d);
    // mise en place et 3 rangs droits ; augmentations aux rangs 5, 9 et 13 ; 2 rangs droits
    assert.deepEqual(counts(f).slice(0, 15), [26, 26, 26, 26, 28, 28, 28, 28, 30, 30, 30, 30, 32, 32, 32]);
    assert.equal(points(f, 1), `k k ${SIDE(9)} k k k k ${SIDE(9)} k k`);
    const row3 = points(f, 3).split(' ');
    assert.deepEqual([row3.slice(0, 11), row3.slice(12)].map((x) => x.join(' ')), [`k k ${SIDE(9)}`, `${SIDE(9)} k k`]);
    assert.equal(row3[11], '2/2LC');
    assert.match(points(f, 7), /2\/2LC/, 'le motif reprend au rang 3 du panneau');
    assert.equal(points(f, 5), `k k m1p ${SIDE(9)} k k k k ${SIDE(9)} m1p k k`);
  });
}

test('panneau : titre faux signale, compte faux et rang illisible en erreur, traduction du rang reprise', () => {
  const wide = openDocument('m.txt', ROPE_EN.replace('over 10 sts.', 'over 12 sts.'));
  assert.deepEqual(errors(wide), []);
  assert.ok(codes(wide).includes('panel-width'));
  const few = openDocument('m.txt', ROPE_EN.replace('center 10 sts', 'center 11 sts').replace('CO 26', 'CO 27'));
  assert.ok(errors(few).some((e) => /ne tombe pas juste/.test(e)));
  const odd = ROPE_EN.replace('Row 3, twist row: P3, LX; end P3.', 'Row 3, twist row: P3, wrap 4 sts with yarn, end P3.');
  const bad = openDocument('m.txt', odd);
  const [e, ...others] = bad.diagnostics.filter((x) => x.severity === 'error');
  assert.equal(others.length, 0);
  assert.match(e?.message ?? '', /rang de « Rope panel » à traduire/);
  assert.deepEqual(counts(first(bad)).slice(0, 5), [26, 26, 26, 26, 28], 'le rang manquant garde les mailles');
  const phrase = e?.phrase as string;
  const phrases = [{ lang: 'en' as const, source: phrase, text: 'Row 3: p3, 2/2 RC, p3.' }];
  const ok = openDocument('m.txt', odd, { phrases });
  assert.deepEqual(errors(ok), []);
  assert.match(points(first(ok), 3), /2\/2RC/);
});

test('croisement nomme par le patron, dans un rang ordinaire ; definitions employees pas listees comme laissees', () => {
  const d = openDocument('m.txt', ROPE_EN.replace('BO.\n', 'BO.\nFLAP\nCO 6 sts.\nRow 1 (RS): K1, LX, K1.\nRow 2: Purl.\nBO.\n'));
  assert.deepEqual(errors(d), []);
  assert.equal(points(d.fabrics[1] as Fabric, 1), 'k 2/2LC k');
  assert.ok(!(d.skipped ?? []).some((x) => /^Row|LEFT ROPE/.test(x.phrase)));
  const unused = openDocument('m.txt', `Flap\nRope panel: over 10 sts.\nRow 1: P3, K4, P3.\nRow 2: K3, P4, K3.\nRep rows 1-2 for Rope panel.\nFLAP\nCO 6 sts.\nRow 1: Knit.\nBO.\n`);
  assert.deepEqual(errors(unused), []);
  assert.deepEqual(counts(first(unused))[0], 6);
  assert.ok((unused.skipped ?? []).some((x) => /^Row 1: P3/.test(x.phrase)));
});

test('rangs droits suivis d\'une reprise non comprise : jamais perdue', () => {
  const d = openDocument('m.txt', ROPE_EN.replace('rep inc row on the next row and every 4th row', 'rep the shaping as set'));
  assert.ok(errors(d).some((e) => /rep the shaping as set/.test(e)));
});

const LACE = (rows: string, chart: string): string => `Lace band
Gauge: 20 sts x 30 rows = 10 cm
Instructions:
CO 15 sts
${rows}
Written Instructions for Chart 1:
${chart}
`;
const GROWS = `Row 1: YO, K1, YO
Row 2 and all even rows: P
Row 3: YO, K3, YO`;

test('rangs qui citent un diagramme ecrit plus loin, repetes', () => {
  const rows = [1, 2, 3, 4].map((n) => `Row ${n}: K2, [Row ${n}, ${n % 2 ? 'P1' : 'K1'}] - 2x, Row ${n}, end K2`).join('\n');
  const d = openDocument('d.txt', LACE(`${rows}\nRepeat rows 1-4 two more times.\nBO.`, 'Row 1: YO, SK2P, YO\nRow 2 and all even rows: P\nRow 3: K3'));
  assert.deepEqual(errors(d), []);
  const f = first(d);
  assert.deepEqual(counts(f).slice(0, 12), Array.from({ length: 12 }, () => 15));
  assert.equal(points(f, 1), 'k k yo sk2p yo p yo sk2p yo p yo sk2p yo k k');
  assert.equal(points(f, 9), points(f, 1));
  assert.equal(points(f, 2), 'k k p p p k p p p k p p p k k');
});

test('diagramme qui s\'elargit : mise en place deja ecrite pas refaite, repetition impossible signalee', () => {
  const cite = [1, 2, 3, 4].map((n) => `Row ${n}: K2, [Row ${n}, ${n % 2 ? 'P1' : 'K1'}] - 2x, Row ${n}, end K2`).join('\n');
  const text = LACE(`Set up:\nRow 1: K2, [YO, K1, YO, pm, P1] - 2x, YO, K1, YO, K2\nRow 2: K2, [P3, K1] - 2x, P3, end K2\nLace Section:\n${cite}\nRepeat rows 1-4 two more times.`, GROWS)
    .replace('CO 15', 'CO 9');
  const d = openDocument('d.txt', text);
  assert.deepEqual(counts(first(d)).slice(0, 4), [15, 15, 21, 21]);
  assert.equal(codes(d).filter((c) => c === 'panel').length, 3, 'deux rangs deja faits, une repetition impossible');
  assert.ok(!codes(d).includes('row-number'));
  assert.deepEqual(errors(d).length, 1);
  assert.match(errors(d)[0] as string, /répétition 1 sur 2/);
});

test('rangs qui citent un diagramme, en francais', () => {
  const cite = (n: number, st: string): string => `Rang ${n} : 2 m. end., [Rang ${n}, 1 m. ${st}] 2 fois, Rang ${n}, 2 m. end.`;
  const d = openDocument('d.txt', `Bande ajourée
Échantillon : 20 m x 30 rangs = 10 cm
Explications :
Monter 15 m.
${cite(1, 'env.')}
${cite(2, 'end.')}
Rabattre toutes les mailles.
Explications du diagramme 1 :
Rang 1 : 1 jeté, 1 surjet double, 1 jeté.
Rang 2 : env.
`);
  assert.deepEqual(errors(d), []);
  assert.deepEqual(counts(first(d)).slice(0, 2), [15, 15]);
  assert.equal(points(first(d), 2), 'k k p p p k p p p k p p p k k');
});

test('diagramme tricote sur toute la piece : tant de fois, ses rangs ou tous, rangs absents comme les mailles se presentent', () => {
  const chart = 'Row 1: K1, *YO, SK2P, YO, K1; rep from * to last 2 sts, K2\nRow 3: K to end';
  const twice = openDocument('d.txt', LACE('Work Rows 1-3 of Chart 1 two times.\nWork Chart 1 once.\nBO.', chart));
  assert.deepEqual(errors(twice), []);
  assert.deepEqual(counts(first(twice)).slice(0, 9), Array.from({ length: 9 }, () => 15));
  assert.equal(points(first(twice), 2), SIDE(15));
  assert.equal(points(first(twice), 7), points(first(twice), 1));
  // le premier rang cite manque : d'apres le rang deja tricote
  const later = openDocument('d.txt', LACE('Row 1: K15\nWork Rows 2-3 of Chart 1 once.\nBO.', chart));
  assert.deepEqual(errors(later), []);
  assert.equal(points(first(later), 2), SIDE(15));
  assert.ok(later.reading.some((x) => x.message.includes('rangs 2 absents du diagramme')));
  const wide = openDocument('d.txt', LACE('Work Row 1 of Chart 1.', chart).replace('CO 15', 'CO 16'));
  assert.match(errors(wide)[0] as string, /le rang 1 ne tombe pas juste sur 16 mailles/);
  const french = openDocument('d.txt', `Bande ajourée
Échantillon : 20 m x 30 rangs = 10 cm
Explications :
Monter 15 m.
Tricoter les rangs 1 à 2 du diagramme 1 3 fois.
Rabattre toutes les mailles.
Explications du diagramme 1 :
Rang 1 : 6 m. end., 1 jeté, 1 surjet double, 1 jeté, 6 m. end.
Rang 2 : env.
`);
  assert.deepEqual(errors(french), []);
  assert.deepEqual(counts(first(french)).slice(0, 6), Array.from({ length: 6 }, () => 15));
});

test('bandes : ajustement, sens du rang, augmentation refusee contre un motif', () => {
  assert.deepEqual(fit([{ st: 'p' }, { rep: [{ st: 'k', n: 2 }, { st: 'p' }], until: 2 }, { st: 'k', n: 2 }], 9),
    [{ st: 'p' }, { rep: [{ st: 'k', n: 2 }, { st: 'p' }], times: 2 }, { st: 'k', n: 2 }]);
  assert.equal(fit([{ st: 'k', n: 3 }], 4), undefined);
  const motif = { name: 'm', rows: [[{ st: 'k' }, { st: 'p' }]], at: 0 };
  const l: Layout = [[{ face: 'k', n: 1, edge: true }, { face: 'p', n: 2 }], [motif], [{ face: 'p', n: 3 }]];
  assert.deepEqual(layoutRow(l, 'WS'), [{ st: 'k', n: 3 }, { st: 'sm' }, { st: 'k' }, { st: 'p' }, { st: 'sm' }, { st: 'k', n: 2 }, { st: 'p', n: 1 }]);
  assert.equal(shapedRow([[motif], [{ face: 'p', n: 3 }]], 'inc'), undefined);
  assert.deepEqual(shapedRow(l, 'dec')?.layout.flat().map((p) => ('face' in p ? p.n : 0)), [1, 1, 0, 2]);
});

test('listes de tailles : rangs ordinaux ; fin de rang apres une repetition', () => {
  assert.equal(pickOrdinals('every 8th (6th, 4th) row', 3, 1), 'every 6th row');
  assert.equal(rowLine('Row 1: P1, * P4, K3; rep from *, end K2, P3.', 'en').text, 'Row 1: P1, * P4, K3; rep from * to last 5 sts, K2, P3');
});

test('valeur oubliee dans une liste de tailles : la plus repetee des deux possibles, sinon celle de meme rang', () => {
  const said: (string | undefined)[][] = [];
  const all = (list: string, n = 6): string[] => Array.from({ length: n }, (_, i) => pickShort(list, n, i, (_l, value, other) => said.push([value, other])));
  assert.deepEqual(all('4 (4, 4, 4, 6)'), ['4', '4', '4', '4', '4', '6']);
  assert.deepEqual(said, [['4', undefined], ['4', undefined], ['4', undefined], ['4', undefined], ['4', '6'], ['6', undefined]], 'l\'autre valeur, si elle est possible');
  assert.deepEqual(all('2 (7, 7, 7, 9)'), ['2', '7', '7', '7', '7', '9']);
  assert.deepEqual(all('2 (2, 7, 7, 7)'), ['2', '2', '7', '7', '7', '7'], 'pas toujours celle d\'avant');
  assert.deepEqual(all('10 (13, 17, 22, 29)'), ['10', '13', '17', '22', '29', '29'], 'aucune repetee');
  assert.deepEqual(all('1 (1, 5, 5, 8, 8, 9)', 8), ['1', '1', '5', '5', '8', '8', '8', '9'], 'egalites : le rang depuis la premiere taille');
  said.length = 0;
  assert.equal(pickShort('10 (13, 17, 22, 29)', 6, 2, (_, value, other) => said.push([value, other]), (_, a) => a), '13');
  assert.deepEqual(said, [['13', undefined]], 'le texte a tranche : pas de doute a signaler');
  assert.deepEqual([all('4 (4, 4, 6)')[4], all('4 (4, 6)', 4)[2]], ['4 (4, 4, 6)', '4 (4, 6)'], 'deux valeurs oubliees, ou trop peu de tailles : laissee');
});

for (const [name, text, rows, sizes] of [
  ['anglais', ROPE_EN, /(28 sts\. Work even for )3( rows)/, 'Sizes: XS (S, M, L, XL, 2XL)'],
  ['français', ROPE_FR, /(pendant )3( rangs, puis)/, 'Tailles : XS (S, M, L, XL, 2XL)'],
] as const) {
  test(`valeur oubliee dans une phrase d'augmentations : la phrase est gardee, le choix signale (${name})`, () => {
    const at = (size: number): PatternDocument => openDocument('m.txt', text.replace(rows, '$15 (5, 5, 5, 7)$2').replace('\n', `\n${sizes}\n`), { size });
    const short = (d: PatternDocument): string[] => d.diagnostics.filter((x) => x.code === 'short-list').map((x) => x.message);
    const [fourth, fifth, last] = [at(3), at(4), at(5)];
    for (const d of [fourth, fifth, last]) {
      assert.deepEqual(errors(d), []);
      assert.equal(Math.max(...counts(first(d))), 32);
    }
    assert.deepEqual(counts(first(fifth)), counts(first(fourth)));
    assert.equal(counts(first(last)).length, counts(first(fifth)).length + 2);
    assert.match(short(fifth).join('|'), /^« 5 \(5, 5, 5, 7\) » : 5 valeurs pour 6 tailles, 5 pris pour celle-ci ; ce pourrait être 7 : à vérifier$/);
    assert.ok(short(fourth).length === 1 && !/vérifier/.test(short(fourth)[0] as string));
  });
}

const HOLES = (nine: string, ten: string): string => `Small slotted sleeve
Gauge: 20 sts x 30 rows = 10 cm
Slot panel: over 22 sts.
Row 1 (RS): P5, K4, P4, K4, P5.
Row 2: K5, P4, K4, P4, K5.
Row 3 (RS): ${nine}
Row 4: ${ten}
SLEEVE:
CO 34 sts.
Next row (RS): K2 (edge sts); PM; P4 (keep in Rev St st), PM; work Row 1 of Slot panel over center 22 sts; PM; P4; PM; end K2 (edge sts). Work even for 7 rows. BO.
`;
const OFF = 'sl last BO st to LH needle and';

test('panneau a trous : mailles rabattues et prises avec la suivante, puis remontees', () => {
  const plain = openDocument('m.txt', HOLES('P1, * BO 3, K2tog, K3; rep from * to last 5 sts; BO 3, P2tog.', 'K1, * CO 4, P4; rep from * to last 1 st; CO 4, end K1.'));
  const said = openDocument('m.txt', HOLES(
    `P1, * bind off 3 sts purlwise, ${OFF} knit it together with next st (it hides); K3 rem rope sts; rep from * to last 5 sts; BO 3 sts, ${OFF} P it tog with the next P st, then P1.`,
    'K1, * using loops, CO 4 sts above BO sts, then P4; rep from * to last 5 sts; CO 4 sts above the BO sts, end K1 — back to 22 st panel.'));
  for (const d of [plain, said]) {
    assert.deepEqual(errors(d), []);
    assert.deepEqual(counts(first(d)).slice(0, 8), [34, 34, 22, 34, 34, 34, 22, 34]);
  }
  assert.deepEqual(said.pattern?.pieces[0]?.rows, plain.pattern?.pieces[0]?.rows);
  // la maille de trop et les mailles montees comptees dans les dernieres : signalees
  assert.equal(said.reading.filter((x) => /de trop|que l'on monte/.test(x.message)).length, 2);
});

test('fin de rang inexpliquee : le rang reste en erreur', () => {
  const d = openDocument('m.txt', HOLES('P1, * BO 3, K2tog, K3; rep from * to last 5 sts; BO 3, P2tog, P2.', 'K1, * CO 4, P4; rep from * to last 1 st; CO 4, end K1.'));
  assert.ok(errors(d).some((e) => /rang 3 ne tombe pas juste/.test(e)));
});

test('compte d\'une seule taille au milieu de listes par taille : signale sans erreur', () => {
  const text = `${ROPE_EN.replace('Gauge', 'Sizes: S (M, L)\nGauge').replace('CO 26 sts', 'CO 26 (28, 30) sts').replace('P6 (keep', 'P6 (7, 8) (keep').replace('PM; P6; PM', 'PM; P6 (7, 8); PM').replace('—32 sts', '—32 (34, 36) sts')}`;
  const at = (t: string, size: number): PatternDocument => openDocument('m.txt', t, { size });
  for (const size of [0, 1, 2]) assert.deepEqual(errors(at(text, size)), []);
  assert.deepEqual([0, 1, 2].map((size) => codes(at(text, size)).includes('one-size')), [false, true, true]);
  assert.ok(errors(at(text.replace('—28 sts', '—29 sts'), 0)).some((e) => /annonce 29 mailles/.test(e)));
});
