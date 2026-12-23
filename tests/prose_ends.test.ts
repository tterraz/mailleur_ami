// Emmanchures et epaules d'une piece a plat (`prose_ends.ts`) et hauteurs qui s'y rapportent, sur des patrons inventes.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocument } from '../src/app/index.ts';
import type { PatternDocument } from '../src/app/index.ts';
import type { Fabric } from '../src/model/index.ts';

const errors = (d: PatternDocument): string[] => d.diagnostics.filter((x) => x.severity === 'error').map((x) => x.message);
const counts = (f: Fabric | undefined): number[] => (f?.rows ?? []).map((r) => r.count);
const points = (f: Fabric | undefined, n: number): string => (f?.rows[n - 1]?.nodes ?? []).map((i) => f?.nodes[i]?.st).join(' ');
const open = (rest: string): PatternDocument => openDocument('t.txt', `Vest
Gauge: 20 sts x 30 rows = 10 cm
BACK:
CO 24 sts.
Row 1 (RS): K5, P2, K10, P2, K5.
Row 2: P5, K2, P10, K2, P5.
${rest}
`, { pages: [] });

test('rabats au debut des rangs suivants : un bord puis l\'autre, les cotes continuent', () => {
  const d = open('Shape Armholes: Keeping continuity of pat, BO 3 sts at the beg of the next 2 rows. Dec 1 st at both ends of next row – 16 sts. Work even for 2 rows.');
  assert.deepEqual(errors(d), []);
  assert.deepEqual(counts(d.fabrics[0]), [24, 24, 21, 18, 16, 16, 16]);
  assert.equal(points(d.fabrics[0], 3), 'bo bo bo k k p p k k k k k k k k k k p p k k k k k');
  assert.equal(points(d.fabrics[0], 5), 'k ssk p k k k k k k k k k k p k2tog k');
});

test('suite de rabats, compte annonce ; diminutions aux deux bouts', () => {
  const d = open('Shape Shoulders: BO 4 sts at beg of next 2 rows, and 3 sts at beg of next 2 rows – 10 sts. Bind off.');
  assert.deepEqual(errors(d), []);
  assert.deepEqual(counts(d.fabrics[0]), [24, 24, 20, 16, 13, 10, 0]);
  assert.match(errors(open('BO 4 sts at beg of next 2 rows – 15 sts.'))[0] ?? '', /annonce 15 mailles, la lecture en donne 16/);
  assert.match(errors(open('BO 14 sts at beg of next 2 rows.'))[0] ?? '', /bords impossibles/);
  assert.deepEqual(counts(open('Dec 1 st at each end of every row 3 times.').fabrics[0]), [24, 24, 22, 20, 18]);
  assert.deepEqual(counts(open('Dec 1 st at each end of every RS row twice. Work even for 1 row.').fabrics[0]), [24, 24, 22, 22, 20, 20]);
});

test('en francais ; un rabat non compris n\'est plus laisse de cote en silence', () => {
  const d = openDocument('t.txt', `Débardeur
Échantillon : 20 m x 30 rangs = 10 cm
DOS
Monter 24 m.
Rang 1 (end.) : end.
Rang 2 : env.
Rabattre 3 m. au début des 2 rangs suivants. Diminuer 1 m. de chaque côté au rang suivant.
`, { pages: [] });
  assert.deepEqual(errors(d), []);
  assert.deepEqual(counts(d.fabrics[0]), [24, 24, 21, 18, 16]);
  assert.match(errors(open('Bind off 3 sts somewhere nice.'))[0] ?? '', /à traduire : « Bind off 3 sts somewhere nice. »/);
});

test('hauteur d\'emmanchure, devant repris du dos, meme hauteur jusqu\'a l\'epaule, encolure un cote apres l\'autre', () => {
  const d = open(`Rep rows 1-2 4 more times.
Shape Armholes: Bind off 3 sts at beg of next 2 rows. Work even until armholes measure 6 cm, end wrong side row.
Shape Shoulders: Bind off 4 sts at beg of next 2 rows – 10 sts. Bind off.
FRONT: Work same as back until armholes measure 2 cm, end with a WS row.
Divide for Neck: Keeping in pat, work across first 7 sts; turn, leave rem sts on a holder. Work 1 row. Dec 1 st at neck edge every RS row 3 times – 4 sts.
Work even until front matches back to shoulder, end with a WS row.
Shape Shoulder: Bind off 2 sts at beg of next row. Work 1 row. Bind off 2 sts. With right side facing, leave center 4 sts on holder, join yarn to rem sts, work in pat to end. Finish to match first side, reversing shaping.`);
  assert.deepEqual(errors(d), []);
  const [back, front, one, two] = d.fabrics;
  assert.deepEqual(d.fabrics.map((f) => f.piece), ['Back', 'Front', 'Front – side 1', 'Front – side 2']);
  // 10 rangs, puis 18 (6 cm) depuis le bas de l'emmanchure
  assert.equal(counts(back).lastIndexOf(18), 27);
  assert.equal(front?.rows.length, 16, '10 rangs, puis 6 (2 cm)');
  assert.deepEqual(counts(one), [7, 7, 6, 6, 5, 5, 4, 4, 4, 4, 4, 4, 2, 2, 0]);
  assert.equal(16 + counts(one).indexOf(2), 28, 'epaule a la hauteur du dos');
  assert.deepEqual(counts(two), [7, 7, 6, 6, 5, 5, 4, 4, 4, 4, 4, 4, 4, 2, 0]);
});
