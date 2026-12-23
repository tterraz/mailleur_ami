// Encolure tricotee un cote apres l'autre (`prose_sides.ts`), sur des patrons inventes.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocument } from '../src/app/index.ts';
import type { PatternDocument } from '../src/app/index.ts';
import type { Fabric } from '../src/model/index.ts';
import { losses } from '../src/text/prose_sides.ts';
import { writeText } from '../src/text/index.ts';

const errors = (d: PatternDocument): string[] => d.diagnostics.filter((x) => x.severity === 'error').map((x) => x.message);
const counts = (f: Fabric | undefined): number[] => (f?.rows ?? []).map((r) => r.count);
const points = (f: Fabric | undefined, n: number): string => (f?.rows[n - 1]?.nodes ?? []).map((i) => f?.nodes[i]?.st).join(' ');
const taken = (f: Fabric | undefined): (number | undefined)[] => (f?.start ?? []).map((l) => f?.loops[l]?.origin?.loop);

const EN = (neck: string): PatternDocument => openDocument('t.txt', `# Small tank
Gauge: 20 sts x 30 rows = 10 cm
BACK:
CO 24 sts.
Row 1 (RS): K3, P2, K14, P2, K3.
Row 2: P3, K2, P14, K2, P3.
Rep rows 1-2 once more.
${neck}
`, { pages: [] });
const FR = (neck: string): PatternDocument => openDocument('t.txt', `# Petit débardeur
Échantillon : 20 m x 30 rangs = 10 cm
DOS
Monter 24 m.
Rang 1 (end.) : end.
Rang 2 : env.
Répéter les rangs 1 et 2 une fois.
${neck}
`, { pages: [] });
const LEAVE = 'Next row (RS): K10, turn, leave rem 14 sts on a holder.';
const REJOIN = 'With RS facing, rejoin yarn to rem sts, BO center 4 sts, work to end. Complete to match first side, reversing shaping.';

test('rabats, diminutions, hauteur et epaule : le second cote refait le premier, un rang plus tard', () => {
  const d = EN(`${LEAVE}
BO 2 sts at neck edge once, then dec 1 st at neck edge every other row twice.
Work even until Back measures 4 cm, end with a WS row.
BO 3 sts at beg of next RS row, then BO rem 3 sts at shoulder edge.
${REJOIN}`);
  assert.deepEqual(errors(d), []);
  assert.deepEqual(d.fabrics.map((f) => f.piece), ['Back', 'Back – side 1', 'Back – side 2']);
  const [back, one, two] = d.fabrics;
  assert.deepEqual(counts(back), [24, 24, 24, 24], 'le rang de separation est dans chaque cote');
  assert.deepEqual(counts(one), [10, 8, 8, 8, 7, 7, 6, 6, 3, 3, 0]);
  assert.deepEqual(counts(two), [10, 10, 8, 8, 7, 7, 6, 6, 6, 3, 3, 0]);
  // mailles prises : les 10 premieres, puis les 14 autres, dont 4 rabattues
  assert.deepEqual([...taken(one), ...taken(two)], back?.live);
  assert.equal(points(two, 1), 'bo bo bo bo k k k k k p p k k k');
  assert.equal(points(one, 2), 'bo bo p p p k k p p p');
  assert.equal(points(two, 3), 'bo bo k k k p p k k k', 'les cotes continuent');
  assert.match(points(one, 5), /k2tog k$/);
  assert.match(points(two, 5), /^k ssk/);
});

test('centre en attente, « these sts only », compte d\'un cote, diminutions a tous les rangs', () => {
  const d = EN(`Next row (RS): K10, turn and leave rem sts on a holder. Work on these 10 sts only. Dec 1 st at neck edge every row 3 times (7 sts).
Work 4 rows even.
BO.
With RS facing, slip center 4 sts onto a holder, rejoin yarn to rem 10 sts, k to end.
Complete as for first side, reversing shaping.`);
  assert.deepEqual(errors(d), []);
  const [back, one, two] = d.fabrics;
  assert.deepEqual(counts(one), [10, 9, 8, 7, 7, 7, 7, 7, 0]);
  assert.deepEqual(counts(two), counts(one));
  assert.deepEqual(taken(two), back?.live.slice(14));
  assert.match(points(one, 2), /^p p2tog /);
  assert.match(points(two, 2), / ssp p$/);
  assert.match(errors(EN(`${LEAVE}\nDec 1 st at neck edge on next 3 rows (6 sts).\nBO.\n${REJOIN}`))[0] ?? '', /annonce 6 mailles, la lecture en donne 7/);
});

test('rangs ecrits un a un : leurs bords sont refaits de l\'autre cote', () => {
  const d = EN(`${LEAVE}
Next row (WS): BO 2 sts, p to end.
Next row: K to last 5 sts, k2tog, k3.
Next row: Purl.
Next row: BO 4 sts, k to end.
Next row: Purl.
BO rem 3 sts.
${REJOIN}`);
  assert.deepEqual(errors(d), []);
  assert.deepEqual(counts(d.fabrics[1]), [10, 8, 7, 7, 3, 3, 0]);
  assert.deepEqual(counts(d.fabrics[2]), [10, 10, 8, 8, 7, 3, 0]);
  assert.match(points(d.fabrics[2], 5), /^k k k ssk/, 'meme distance au bord');
  assert.ok(d.reading.some((x) => x.message.includes('points des rangs écrits du côté 1 ne sont pas repris')));
  // les rabats se font avant les rangs droits qui suivent
  const order = EN(`${LEAVE}\nBO 3 sts at beg of next row. Work 1 row. BO.\n${REJOIN}`);
  assert.deepEqual(errors(order), []);
  assert.deepEqual(order.fabrics.slice(1).map(counts), [[10, 7, 7, 0], [10, 10, 7, 0]]);
  // une augmentation, ou un rang raccourci : pas de miroir
  assert.match(errors(EN(`${LEAVE}\nNext row (WS): P5, yo, p to end.\nBO.\n${REJOIN}`)).join(), /à traduire/);
});

test('encolure en V, second cote decrit en entier, separation sur l\'envers', () => {
  const vee = EN(`Next row (RS): K12, turn, leave rem 12 sts on a holder.\nDec 1 st at neck edge every RS row 4 times.\nBO.\nRejoin yarn to rem sts and complete to match first side, reversing shaping.`);
  assert.deepEqual(errors(vee), []);
  assert.deepEqual(counts(vee.fabrics[1]), [12, 12, 11, 11, 10, 10, 9, 9, 8, 0]);
  assert.deepEqual(counts(vee.fabrics[2]), counts(vee.fabrics[1]));
  const told = EN(`Next row (RS): K10, turn. Leave rem 14 sts on a holder.\nBO 2 sts at neck edge twice.\nBO.\nReturn to rem sts. With RS facing, rejoin yarn. BO center 4 sts, work to end.\nBO 2 sts at neck edge twice.\nBO.\nFRONT:\nCO 10 sts.\nRow 1: K.`);
  assert.deepEqual(errors(told), []);
  assert.deepEqual(told.fabrics.map(counts).slice(1), [[10, 8, 8, 6, 0], [10, 10, 8, 8, 6, 0], [10]]);
  const ws = EN(`Row 5: Knit.\nNext row (WS): P10, turn, leave rem 14 sts on a holder.\nBO 2 sts at neck edge twice.\nBO.\n${REJOIN.replace('RS', 'WS')}`);
  assert.deepEqual(errors(ws), []);
  assert.deepEqual([...taken(ws.fabrics[2]), ...taken(ws.fabrics[1])], ws.fabrics[0]?.live, 'premier cote a gauche');
  assert.deepEqual(counts(ws.fabrics[2]), [10, 10, 8, 8, 6, 0]);
});

test('en francais : hauteur en tete, « en rabattant », « en vis-a-vis », deux cotes deja lus ensemble', () => {
  const d = FR(`Rang suivant (end.) : tricoter 10 m., tourner, mettre les 14 m. restantes en attente.
Continuer sur ces 10 m. en rabattant côté encolure tous les 2 rangs : 1 x 2 m., 2 x 1 m.
Continuer tout droit pendant 2 rangs.
Pour l'épaule, rabattre tous les 2 rangs 2 x 3 m.
Reprendre les 14 m. en attente, rabattre les 4 m. centrales, terminer le rang.
Terminer le second côté comme le premier, en sens inverse.`);
  assert.deepEqual(errors(d), []);
  assert.deepEqual(counts(d.fabrics[1]), [10, 8, 8, 7, 7, 6, 6, 6, 3, 3, 0]);
  assert.deepEqual(counts(d.fabrics[2]), [10, 10, 8, 8, 7, 7, 6, 6, 6, 3, 3, 0]);
  const high = FR(`A 5 cm de hauteur totale, tricoter 10 m., tourner, laisser les 14 autres m. en attente.
Diminuer 1 m. côté encolure à chaque rang 3 fois, il reste 7 m.
Rabattre.
Reprendre les mailles en attente. Rabattre les 4 m. centrales, terminer le rang. Tricoter ce côté en vis-à-vis du premier.`);
  assert.deepEqual(errors(high), []);
  assert.equal(high.fabrics[0]?.rows.length, 16, '15 rangs, finis sur l\'envers');
  assert.deepEqual(counts(high.fabrics[2]), [10, 9, 8, 7, 0]);
  const both = FR(`Rabattre les 4 m. centrales et continuer un côté à la fois.
Rabattre côté encolure tous les 2 rangs : 1 x 2 m., 2 x 1 m.
Pour l'épaule, rabattre tous les 2 rangs 2 x 3 m.
Terminer l'autre côté en vis-à-vis.`);
  assert.deepEqual(errors(both), []);
  assert.deepEqual(both.fabrics.slice(1).map((f) => counts(f).at(-1)), [0, 0]);
});

test('ce qui manque ou ne tombe pas juste est dit', () => {
  const first = (d: PatternDocument): string => errors(d)[0] ?? '';
  const one = `${LEAVE}\nBO 2 sts at neck edge twice.\nBO.\n`;
  assert.match(first(EN(one)), /second côté non lu, 14 mailles attendent/);
  assert.match(first(EN(`${one}FRONT:\nCO 10 sts.\nRow 1: K.`)), /« Back » : second côté non lu/);
  assert.match(first(EN('Next row (RS): K10, turn, leave rem 13 sts on a holder.')), /il en reste 14, le patron en laisse 13/);
  assert.match(first(EN(`${one}${REJOIN.replace('4', '5')}`)), /côtés de 10 et 9, le patron ne tombe pas juste/);
  assert.match(first(EN(`${one}With RS facing, rejoin yarn to rem sts and complete to match first side, reversing shaping.`)), /à traduire/, 'mailles du centre non dites');
  assert.match(first(EN(`${LEAVE}\nBO 4 sts at neck edge 3 times.\n${REJOIN}`)), /rabats impossibles/);
});

test('col, coutures et relecture', () => {
  const d = openDocument('p.txt', `# Small sweater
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
Next row (RS): K8, turn, leave rem 12 sts on a holder.
BO 1 st at neck edge once.
Work even for 2 rows.
BO 3 sts at shoulder edge once, then BO rem 4 sts at shoulder edge.
${REJOIN}
NECKBAND:
With RS facing, pick up and knit 10 sts along back neck, then pick up and knit 16 sts along front neck—26 sts.
Place marker and join.
Next rnd: SM, *K1, P1; rep from * to end.
BO.
FINISHING:
PM 1½” down from shoulders on Front and Back. Sew shoulder seams.
`, { pages: [] });
  assert.deepEqual(errors(d), []);
  const start = d.pattern?.pieces.find((p) => p.name === 'Neckband')?.start?.slice(3).map((s) => ('of' in s ? `${s.n} ${s.take} ${s.of}${s.rows ? ` r${s.rows.join('-')}` : ''}` : ''));
  assert.deepEqual(start, ['6 left-edge Front – side 1', '4 top-edge Front – side 2 r1-1', '6 right-edge Front – side 2 r2-8']);
  assert.deepEqual((d.pattern?.joins ?? []).map((j) => `${j.a.of} ${j.a.n} +${j.a.after ?? 0}`), ['Front – side 1 7 +0', 'Front – side 2 3 +9', 'Front – side 2 4 +5']);
  assert.ok(d.pattern);
  for (const lang of ['fr', 'en'] as const) {
    const again = openDocument('x.txt', writeText(d.pattern, lang), { lang });
    assert.deepEqual(errors(again), []);
    assert.deepEqual(again.fabrics.map(counts), d.fabrics.map(counts));
  }
});

test('mailles perdues par un rang', () => {
  assert.deepEqual(losses({ row: [{ st: 'k', until: 3 }, { st: 'k2tog' }, { st: 'k' }] }, 10), [{ first: false, way: 'dec', n: 1, inset: 1 }]);
  assert.deepEqual(losses({ row: [{ st: 'bo', n: 3 }, { st: 'p', until: 0 }] }, 10), [{ first: true, way: 'bo', n: 3, inset: 0 }]);
  assert.deepEqual(losses({ row: [{ st: 'k' }, { st: 'yo' }, { st: 'k2tog' }, { st: 'k', until: 0 }] }, 10), [], 'motif');
  assert.equal(losses({ row: [{ st: 'k' }, { st: 'yo' }, { st: 'k', until: 0 }] }, 10), undefined);
  assert.equal(losses({ row: [{ st: 'k', n: 8 }, { st: 'k2tog' }, { st: 'k', until: 0 }] }, 20), undefined, 'loin du bord');
});
