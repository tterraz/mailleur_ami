// Pull a plat assemble en entier (`prose_collar.ts`, `prose_seams.ts`) : dos d'un seul tenant, emmanchures et tetes de manche
// formees, col a plat releve a partir du milieu du dos. Patrons inventes.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocument } from '../src/app/index.ts';
import type { PatternDocument } from '../src/app/index.ts';
import { sideLoops } from '../src/model/index.ts';
import type { Fabric, SourceEdge } from '../src/model/index.ts';
import { readText, writeText } from '../src/text/index.ts';

const errors = (d: PatternDocument): string[] => d.diagnostics.filter((x) => x.severity === 'error').map((x) => x.message);
const open = (text: string): PatternDocument => openDocument('p.txt', text, { pages: [] });
const collar = (d: PatternDocument): string[] => (d.pattern?.pieces.at(-1)?.start ?? [])
  .map((s) => ('of' in s ? `${s.n} ${s.take} ${s.of}${s.after === undefined ? '' : ` +${s.after}`}` : `${s.n} ${s.take}`));

const EN = `Flat sweater
Gauge: 20 sts x 30 rows = 10 cm
BACK: CO 30 sts.
Row 1 (RS): Knit.
Row 2: Purl.
Rep rows 1-2 5 more times.
Shape Armholes: BO 2 sts at the beg of the next 2 rows. Dec 1 st at both ends of next row - 24 sts. Work even until armholes measure 6 cm, end wrong side row.
Shape Shoulders: Bind off 4 sts at beg of next 2 rows, 3 sts at beg of next 2 rows - 10 sts. Bind off.
FRONT: Work same as back until armholes measure 2 cm, end wrong side row.
Divide for Neck: Work across first 9 sts; turn, leave rem sts on a holder. Work 1 row. Dec 1 st at neck edge every RS row 2 times - 7 sts.
Work even until front matches back to shoulder, end with a WS row.
Shape Shoulder: Bind off 4 sts at beg of next row. Work 1 row. Bind off 3 sts. With right side facing, leave center 6 sts on holder, join yarn to rem sts and work to end. Complete to correspond to first side, reversing shaping.
SLEEVES: CO 16 sts.
Row 1 (RS): Knit.
Row 2: Purl.
Rep rows 1-2 3 more times.
Shape Cap: BO 2 sts at the beg of the next 2 rows. Dec 1 st at both ends of next row - 10 sts. Bind off 2 sts at beg of next 2 rows - 6 sts. Bind off.
FINISHING-Cowl: Sew shoulder seams. With right side facing and starting at center of back neck, pick up and K5 sts across back, 10 sts down left neck, K across 6 sts from holder, pick up and K10 sts up right neck edge, 5 sts across back neck; turn, do not join - 36 sts. K 6 rows. Bind off.
Sew collar seam. Sew sleeve and side seams. Set in sleeves.
`;

/** Boucles d'un bord prises par un assemblage. */
function loops(d: PatternDocument, s: SourceEdge): string[] {
  const f = d.fabrics.find((x) => x.piece === s.of) as Fabric;
  const all = sideLoops(f, s.take as 'right-edge', s.rows?.[0], s.rows?.[1], 0, s.bindOffs);
  return all.slice(s.after ?? 0, (s.after ?? 0) + s.n).map((l) => `${s.of} ${l}`);
}

test('pull assemble : col releve du milieu du dos, coutures', () => {
  const d = open(EN);
  assert.deepEqual(errors(d), []);
  assert.deepEqual(collar(d), ['5 top-edge Back +12', '10 left-edge Front – side 1', '6 needle Front +9', '10 right-edge Front – side 2', '5 top-edge Back +7']);
  assert.equal(d.fabrics.at(-1)?.start.length, 36);
  assert.ok(!(d.skipped ?? []).some((x) => /sew|set in/i.test(x.phrase)), 'aucune couture laissee');
  const joins = d.pattern?.joins ?? [];
  const shoulders = joins.filter((j) => j.b.of === 'Back' && j.b.take === 'top-edge');
  assert.deepEqual(shoulders.map((j) => [j.a.of, j.a.n, j.b.n, j.b.after]), [['Front – side 1', 7, 7, 17], ['Front – side 2', 7, 7, 0]]);
  assert.ok(joins.some((j) => j.a.of === 'Cowl' && j.a.take === 'right-edge' && j.b.take === 'left-edge'));
});

test('chaque maille de bord est cousue une fois', () => {
  const d = open(EN);
  const joins = d.pattern?.joins ?? [];
  const edge = (of: string, take: string): string[] => joins.flatMap((j) => [j.a, j.b]).filter((s) => s.of === of && s.take === take).flatMap((s) => loops(d, s));
  const rowsOf = (of: string): number => d.fabrics.find((x) => x.piece === of)?.rows.length ?? 0;
  const whole = (of: string, take: 'right-edge' | 'left-edge', to: number): string[] =>
    sideLoops(d.fabrics.find((x) => x.piece === of) as Fabric, take, 1, to, 0, true).map((l) => `${of} ${l}`);
  // une seule manche, cousue a gauche : bord gauche du dos, bord droit du devant
  for (const [of, take, to] of [['Back', 'left-edge', rowsOf('Back') - 5], ['Front', 'right-edge', rowsOf('Front')],
    ['Sleeves', 'right-edge', rowsOf('Sleeves') - 1], ['Sleeves', 'left-edge', rowsOf('Sleeves') - 1]] as const) {
    const sewn = edge(of, take);
    // la premiere maille d'un rabat compte deux fois : son cote, puis son haut
    assert.deepEqual([...sewn].sort(), whole(of, take, to).sort(), `${of} ${take} : tout le bord, une fois`);
  }
  for (const lang of ['fr', 'en'] as const) assert.deepEqual(readText(writeText(d.pattern as NonNullable<typeof d.pattern>, lang), lang).pattern?.joins, joins, `relu en ${lang}`);
  assert.ok(!d.diagnostics.some((x) => x.code === 'unknown-key'));
  // mailles rabattues sous le bras : l'une contre l'autre
  assert.equal(joins.filter((j) => j.a.of === 'Sleeves' && j.a.n === 2 && j.b.n === 2 && j.a.bindOffs && j.b.bindOffs).length, 2);
});

test('ce qui ne correspond pas n\'est pas relie', () => {
  const wide = open(EN.replace('pick up and K5 sts', 'pick up and K8 sts').replace('- 36 sts', '- 39 sts'));
  assert.deepEqual(collar(wide), []);
  assert.ok(wide.diagnostics.some((x) => /non reliée/.test(x.message)));
  const raglan = open(EN.replace('10 sts down left neck', '10 sts from left sleeve holder'));
  assert.deepEqual(collar(raglan), []);
  // epaules du dos inegales : ni epaules, ni manches
  const odd = open(EN.replace('3 sts at beg of next 2 rows - 10 sts', '3 sts at beg of next row - 13 sts'));
  assert.ok(!(odd.pattern?.joins ?? []).some((j) => j.b.of === 'Back'));
  assert.ok((odd.skipped ?? []).some((x) => /shoulder seams/i.test(x.phrase)));
});

test('rangs serres : moins d\'une maille pour deux rangs, si l\'echantillon le dit', () => {
  const few = (gauge: string): string[] => collar(open(EN.replace('20 sts x 30 rows', gauge).replace('K10 sts', 'K6 sts').replace('10 sts down', '6 sts down').replace('- 36 sts', '- 28 sts')));
  assert.equal(few('20 sts x 30 rows').length, 0);
  assert.equal(few('15 sts x 30 rows').length, 5);
});

test('titre suivi de « CO » ou « COL », trait d\'union devant un compte, rang lu qui n\'est pas laisse', () => {
  const d = open('Bag\nGauge: 20 sts x 30 rows = 10 cm\nFLAP: CO 12 sts.\nRow 1 (RS): Knit.\nRow 2: Purl.\nBind off 2 sts at beg of next 2 rows - 9 sts.');
  assert.equal(d.fabrics[0]?.piece, 'Flap');
  assert.match(errors(d).join('\n'), /annonce 9/);
  const e = open('Sac\nÉchantillon : 20 m x 30 rangs = 10 cm\nCOL\nMonter 12 m.\nRang 1 : end.');
  assert.equal(e.fabrics[0]?.piece, 'Col');
});

test('en francais', () => {
  const d = open(`Pull à plat
Échantillon : 20 m x 30 rangs = 10 cm
DOS
Monter 30 m.
Rang 1 (end.) : end.
Rang 2 : env.
Répéter les rangs 1 et 2 cinq fois.
Emmanchures : Rabattre 2 m. au début des 2 rangs suivants.
Tricoter 16 rangs en jersey.
Épaules : Rabattre 4 m. au début des 4 rangs suivants. Rabattre les 10 m. restantes.
DEVANT
Monter 30 m.
Rang 1 (end.) : end.
Rang 2 : env.
Répéter les rangs 1 et 2 cinq fois.
Emmanchures : Rabattre 2 m. au début des 2 rangs suivants.
Tricoter 6 rangs en jersey.
Rang suivant (end.) : tricoter 8 m., tourner, mettre les autres m. en attente.
Tricoter 9 rangs en jersey.
Épaule : Rabattre 4 m. au début du rang suivant. Tricoter 1 rang. Rabattre 4 m.
Laisser les 10 m. centrales en attente, reprendre les 8 m. restantes et terminer en vis-à-vis.
FINITIONS
Coudre les épaules.
COL
Relever 5 m. sur la moitié gauche du dos, 9 m. le long du côté gauche de l'encolure, reprendre les 10 m. en attente, relever 9 m. le long du côté droit de l'encolure, puis 5 m. sur le dos, soit 38 m.
Tricoter 4 rangs au point mousse.
Rabattre toutes les mailles.
Coudre le col. Fermer les côtés.
`);
  assert.deepEqual(errors(d), []);
  assert.deepEqual((d.skipped ?? []).map((x) => x.phrase), ['Pull à plat']);
  assert.deepEqual(collar(d).map((x) => x.split(' ').slice(0, 3).join(' ')), ['5 top-edge Dos', '9 left-edge Devant,', '10 needle Devant', '9 right-edge Devant,', '5 top-edge Dos']);
  assert.ok((d.pattern?.joins ?? []).some((j) => /^Col/.test(j.a.of) && /^Col/.test(j.b.of)));
  assert.ok((d.pattern?.joins ?? []).some((j) => j.a.of === 'Devant' && j.b.of === 'Dos'));
});
