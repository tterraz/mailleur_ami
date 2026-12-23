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

test('listes de tailles : rangs ordinaux, valeur oubliee ; fin de rang apres une repetition', () => {
  assert.equal(pickOrdinals('every 8th (6th, 4th) row', 3, 1), 'every 6th row');
  const said: string[] = [];
  const short = (i: number): string => pickShort('for 3 (3, 3, 3, 5) more rows', 6, i, (l) => said.push(l));
  assert.deepEqual([0, 1, 3, 5].map(short), ['for 3 more rows', 'for 3 more rows', 'for 3 more rows', 'for 5 more rows']);
  assert.equal(said.length, 4);
  assert.equal(short(4), 'for 3 (3, 3, 3, 5) more rows', 'valeur incertaine : laissee');
  assert.equal(rowLine('Row 1: P1, * P4, K3; rep from *, end K2, P3.', 'en').text, 'Row 1: P1, * P4, K3; rep from * to last 5 sts, K2, P3');
});
