// Col releve le long de l'encolure et coutures (`prose_seams.ts`, `seams.ts`), bords en escalier (`assembly.ts`), sur des
// patrons inventes.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocument } from '../src/app/index.ts';
import type { PatternDocument } from '../src/app/index.ts';
import { assemble, sideLoops } from '../src/model/index.ts';
import type { Fabric, Join, SourceEdge } from '../src/model/index.ts';
import { readText, writeText } from '../src/text/index.ts';
import { flip, rowsOf, sewn, shared, slice } from '../src/text/seams.ts';

const errors = (d: PatternDocument): string[] => d.diagnostics.filter((x) => x.severity === 'error').map((x) => x.message);
const start = (d: PatternDocument, name: string): string[] => (d.pattern?.pieces.find((p) => p.name === name)?.start ?? [])
  .map((s) => ('of' in s ? `${s.n} ${s.take} ${s.of}` : `${s.n} ${s.take}`));
const edge = (s: SourceEdge): string => `${s.of} ${s.take} ${s.n}${s.after === undefined ? '' : ` +${s.after}`}${s.rows ? ` r${s.rows.join('-')}` : ''}`;
const seams = (d: PatternDocument): string[] => (d.pattern?.joins ?? []).map((j) => `${edge(j.a)} | ${edge(j.b)}`);

// dos et devant de 20 mailles, 12 rangs puis l'encolure ; manche de 16 mailles
const EN = (finishing: string): string => `Small sweater
Gauge: 20 sts x 30 rows = 10 cm
BACK:
CO 20 sts.
Row 1 (RS): Knit.
Row 2: Purl.
Rep rows 1-2 5 more times.
Next row (RS): BO 3 sts, work to center 4 sts and join a second ball of yarn; BO center 4 sts, work to end. Working both sides at same time with separate balls of yarn, BO 3 sts at the beg of the next shoulder edge, then BO 4 sts on the last 2 shoulder edges; and at same time, BO 1 st from each neck edge once.
FRONT:
CO 20 sts.
Row 1 (RS): Knit.
Row 2: Purl.
Rep rows 1-2 3 more times.
Next row (RS): K8, join a second ball of yarn, BO center 4 sts, k to end.
Working both sides at same time, BO 1 st at each neck edge once.
Working both sides at same time, work even for 2 rows.
Shoulder shaping:
BO 3 sts from each shoulder once, then BO rem 4 sts on last shoulder edge.
SLEEVE:
CO 16 sts.
Row 1 (RS): Knit.
Row 2: Purl.
Rep rows 1-2 3 more times.
BO.
${finishing}
`;
const NECKBAND = `NECKBAND:
With RS facing, pick up and knit 10 sts along back neck, then pick up and knit 16 sts along front neck—26 sts.
Place marker and join.
Next rnd: SM, *K1, P1; rep from * to end.
BO.`;

test('col : chaque bord d\'encolure dans l\'ordre ou on le releve, rabats compris', () => {
  const d = openDocument('p.txt', EN(NECKBAND));
  assert.deepEqual(errors(d), []);
  assert.deepEqual(start(d, 'Neckband'), ['2 left-edge Back – side 1', '4 top-edge Back', '4 right-edge Back – side 2',
    '6 left-edge Front – side 1', '4 top-edge Front', '6 right-edge Front – side 2']);
  const f = d.fabrics.at(-1) as Fabric;
  assert.equal(f.rows[0]?.count, 26);
  assert.ok(!d.diagnostics.some((x) => x.code === 'no-marker'), 'marqueur du debut du tour');
});

test('col : nombre pour tout le tour, cotes nommes, mailles du centre en attente', () => {
  const all = openDocument('p.txt', EN('NECKBAND:\nPick up and knit 26 sts evenly around neck edge.\nJoin to work in the round.\nRnd 1: Knit.\nBO.'));
  assert.equal(start(all, 'Neckband').length, 6);
  const named = openDocument('p.txt', EN('NECKBAND:\nPick up and knit 10 sts along back neck, 6 sts down left front neck edge, 4 sts across front neck and 6 sts up right front neck edge.\nJoin to work in the round.\nRnd 1: Knit.\nBO.'));
  assert.deepEqual(start(named, 'Neckband').slice(3), ['6 left-edge Front – side 1', '4 top-edge Front', '6 right-edge Front – side 2']);
  const held = openDocument('p.txt', EN(NECKBAND).replace('K8, join a second ball of yarn, BO center 4 sts, k to end.', 'K8, slip center 4 sts to a holder, join a second ball of yarn, k to end.'));
  assert.deepEqual(errors(held), []);
  assert.equal(start(held, 'Neckband')[4], '4 held Front');
});

test('col dont une repetition ne tombe pas juste : quelques mailles de plus, dites ; sinon l\'erreur reste', () => {
  const band = (row: string): PatternDocument => openDocument('p.txt', EN(NECKBAND.replace('*K1, P1; rep from * to end', row)));
  const count = (d: PatternDocument): number | undefined => d.fabrics.at(-1)?.rows[0]?.count;
  const near = band('*K2, P1; rep from * to end');
  assert.deepEqual(errors(near), []);
  assert.equal(count(near), 27);
  assert.deepEqual(start(near, 'Neckband').map((x) => parseInt(x, 10)), [2, 4, 4, 7, 4, 6], 'sur le devant, le plus long');
  assert.match(near.reading.find((x) => x.code === 'evened')?.message ?? '', /rang 1 ne tombe pas juste sur les 26 mailles du patron ; 1 de plus relevées, 27 en tout/);
  assert.ok(!band('*K1, P1; rep from * to end').reading.some((x) => x.code === 'evened'));
  // trop de mailles a ajouter, ou un rang non compris : rien n'est suppose
  for (const row of ['*K7, P1; rep from * to end', '*K2, P1; rep from * to end.\nNext rnd: frob 3, K to end']) {
    const d = band(row);
    assert.ok(errors(d).length > 0, row);
    assert.ok(!d.reading.some((x) => x.code === 'evened'), row);
  }
  // une piece montee, et non relevee, ne change pas
  const sleeve = openDocument('p.txt', EN('BO.').replace('CO 16 sts.\nRow 1 (RS): Knit.', 'CO 16 sts.\nRow 1 (RS): *K2, P1; rep from * to end.'));
  assert.ok(errors(sleeve).some((x) => /il reste 1 maille/.test(x)));
});

test('col qui ne correspond pas, ou somme fausse : pas relie, signale', () => {
  const far = openDocument('p.txt', EN(NECKBAND.replace('16 sts', '60 sts').replace('26 sts', '70 sts')));
  assert.deepEqual(start(far, 'Neckband'), []);
  assert.ok(far.reading.some((x) => /non reliée/.test(x.message)));
  assert.match(errors(openDocument('p.txt', EN(NECKBAND.replace('26 sts', '28 sts'))))[0] ?? '', /annonce 28 mailles, la somme en donne 26/);
});

const FINISH = `FINISHING:
Sew Front to Back at shoulders. Place pins 2 cm below the shoulders, Front and Back. Sew sleeve tops between them. Sew side and sleeve seams.`;

test('manche a trous : sa tete reste le dernier rang, pas le premier rabat', () => {
  const text = (rows: string): string => EN(FINISH).replace(/(SLEEVE:[^]*?)Rep rows 1-2 3 more times\./, `$1${rows}`);
  const plain = openDocument('p.txt', text('Rep rows 1-2 3 more times.'));
  const holes = openDocument('p.txt', text('Row 3 (RS): K6, BO 3, K2tog, K5.\nRow 4: P6, CO 4, P6.\nRow 5: Knit.\nRow 6: Purl.\nRow 7: Knit.\nRow 8: Purl.'));
  assert.deepEqual(errors(holes), []);
  assert.equal(holes.fabrics.find((f) => f.piece === 'Sleeve')?.rows[2]?.count, 12);
  assert.deepEqual(seams(holes), seams(plain));
});

test('coutures : epaules en escalier, manche centree, cotes et dessous de manche', () => {
  const d = openDocument('p.txt', EN(FINISH));
  assert.deepEqual(errors(d), []);
  assert.deepEqual(seams(d).slice(0, 3), [
    'Front – side 1 top-edge 7 +0 | Back – side 2 top-edge 7 +1',
    'Front – side 2 top-edge 3 +5 | Back top-edge 3 +0 r13-13',
    'Front – side 2 top-edge 4 +1 | Back – side 1 top-edge 4 +0']);
  // 2 cm = 6 rangs ; le devant droit a 9 rangs et 3 du cote 1
  const rest = seams(d).slice(3);
  assert.equal(rest[0], 'Sleeve top-edge 8 +0 | Back left-edge 6 r8-13');
  assert.ok(rest[1]?.startsWith('Sleeve top-edge') && / \| Front – side 1 right-edge \d r1-\d$/.test(rest[1]), rest[1]);
  assert.ok(rest.includes('Sleeve right-edge 8 r1-8 | Sleeve left-edge 8 r1-8'));
  assert.equal(rest.filter((x) => /^Front (?:right|left)-edge .* \| Back (?:left|right)-edge/.test(x)).length, 2);
  assert.ok(!(d.skipped ?? []).some((x) => /Sew/.test(x.phrase)));
});

test('coutures : ce qui manque laisse la phrase de cote', () => {
  const d = openDocument('p.txt', EN(FINISH.replace(/Place pins.*?\. /, '')));
  assert.deepEqual(errors(d), []);
  assert.equal(seams(d).length, 3, 'epaules seulement');
  assert.ok((d.skipped ?? []).some((x) => /Sew sleeve tops.*Sew side and sleeve seams/.test(x.phrase)));
});

test('col et coutures en francais', () => {
  const d = openDocument('p.txt', `Petit pull
Échantillon : 20 m x 30 rangs = 10 cm
DOS
Monter 20 m.
Rang 1 (end.) : end.
Rang 2 : env.
Répéter les rangs 1 et 2 cinq fois.
Rabattre les 4 m. centrales et continuer chaque côté séparément.
Pour les épaules, rabattre tous les 2 rangs 2 x 4 m.
DEVANT
Monter 20 m.
Rang 1 (end.) : end.
Rang 2 : env.
Répéter les rangs 1 et 2 trois fois.
Rabattre les 4 m. centrales et continuer chaque côté séparément.
Continuer les deux côtés en même temps, tout droit pendant 4 rangs.
Pour les épaules, rabattre tous les 2 rangs 2 x 4 m.
MANCHES
Monter 16 m.
Rang 1 (end.) : end.
Rang 2 : env.
Rabattre toutes les mailles.
FINITIONS
Coudre les épaules. Placer un repère à 2 cm sous les épaules sur le dos et le devant. Monter les manches entre les repères. Fermer les côtés et le dessous des manches.
ENCOLURE
Relever 8 m. le long de l'encolure du dos, puis 14 m. le long de l'encolure du devant, soit 22 m.
Tour 1 : end.
Rabattre toutes les mailles.
`);
  assert.deepEqual(errors(d), []);
  assert.deepEqual(seams(d).slice(0, 2), ['Devant, côté 1 top-edge 8 +0 | Dos, côté 2 top-edge 8 +0', 'Devant, côté 2 top-edge 8 +0 | Dos, côté 1 top-edge 8 +0']);
  assert.ok(seams(d).some((x) => /^Manches right-edge/.test(x)));
  assert.equal(start(d, 'Encolure').length, 6);
  assert.equal(d.fabrics.at(-1)?.start.length, 22);
});

test('pull de haut en bas : montage du dos, bords, mailles montees du devant', () => {
  const d = openDocument('p.txt', `Top down
Gauge: 20 sts x 30 rows = 10 cm
YOKE:
With larger needle, cast on 12 sts. 1st row: (RS). Knit.
2nd row: Purl.
3rd row: Knit.
4th row: (WS). Cast on 4 sts (center front). Join to beg working in rnds. 16 sts.
1st rnd: Knit.
BO.
Neckband: With RS facing, pick up and knit 12 sts along back neck edge. Pick up and knit 3 sts down left front neck edge. Pick up and knit 4 sts along front neck edge. Pick up and knit 3 sts up right front neck edge. PM. Join to beg working in rnds. 22 sts.
1st rnd: Knit.
BO.
`);
  const [top, next] = d.fabrics.map((f) => f.piece) as [string, string];
  assert.deepEqual(start(d, 'Neckband'), [`12 bottom-edge ${top}`, `3 right-edge ${top}`, `4 bottom-edge ${next}`, `3 left-edge ${top}`]);
});

test('bords en escalier : ordre des mailles rabattues, ecriture et relecture', () => {
  const made = openDocument('x.txt', '# x\n\n## A\n\nCO 8 sts.\nRow 1: BO 2 sts, k to end.\nRow 2: BO 1 st, p to end.\nRow 3: BO 2 sts, k to end.\nRow 4: p to end.\nBO all sts.\n', { lang: 'en' });
  const f = made.fabrics[0] as Fabric;
  const st = (l: number): string => f.nodes.filter((n) => n.inputs.includes(l)).map((n) => `${n.st}${n.row}`).join();
  assert.deepEqual(sideLoops(f, 'right-edge', 1, undefined, 0, true).map(st).filter((x) => x.startsWith('bo')).slice(0, 4), ['bo1', 'bo1', 'bo3', 'bo3']);
  assert.equal(sideLoops(f, 'left-edge', 1, undefined, 0, true).length, sideLoops(f, 'left-edge').length + 1);
  const join: Join = { join: 'sew', a: { take: 'top-edge', of: 'A', n: 8, after: 0, bindOffs: true }, b: { take: 'left-edge', of: 'A', n: 3, bindOffs: true } };
  const whole = { ...(made.pattern as NonNullable<typeof made.pattern>), joins: [join] };
  assert.deepEqual(assemble(whole).joins, []);
  for (const lang of ['fr', 'en'] as const) assert.deepEqual(readText(writeText(whole, lang), lang).pattern?.joins, [join], lang);
  const over = { ...whole, joins: [{ ...join, a: { ...join.a, n: 9 } }] };
  assert.equal(assemble(over).joins[0]?.code, 'not-enough-loops');
});

test('segments : coupes communes, sens inverse, repartition', () => {
  const [a, b] = [rowsOf('a', 'right-edge', 0, 10), rowsOf('b', 'left-edge', 5, 9)];
  assert.deepEqual(flip([a, b]).map((x) => x.take(0, 1).rows), [[9, 9], [10, 10]]);
  assert.deepEqual(slice([a, b], 8, 12).map((x) => x.take(0, x.len).rows), [[9, 10], [6, 7]]);
  assert.deepEqual(sewn([a], [rowsOf('c', 'left-edge', 0, 5), rowsOf('d', 'left-edge', 0, 15)]).map((j) => [j.a.n, j.b.n]), [[3, 5], [7, 15]]);
  assert.deepEqual(shared(10, [1, 1, 1]), [3, 4, 3]);
  assert.deepEqual(shared(3, []), []);
});
