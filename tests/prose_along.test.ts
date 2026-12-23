// Bords faconnes pendant que le motif continue (`prose_along.ts`), « knit every row until », rangs lus apres un rabattage
// complet, sur des patrons inventes.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocument } from '../src/app/index.ts';
import type { PatternDocument } from '../src/app/index.ts';
import type { Fabric } from '../src/model/index.ts';

const errors = (d: PatternDocument): string[] => d.diagnostics.filter((x) => x.severity === 'error').map((x) => x.message);
const counts = (f: Fabric | undefined): number[] => (f?.rows ?? []).map((r) => r.count);
/** Rangs ou le nombre de mailles change. */
const changes = (f: Fabric | undefined): number[] => counts(f).flatMap((n, i, all) => (n !== (all[i - 1] ?? f?.castOn.length) ? [i + 1] : []));
const points = (f: Fabric | undefined, n: number): string => (f?.rows[n - 1]?.nodes ?? []).map((i) => f?.nodes[i]?.st).join(' ');
const yarns = (f: Fabric | undefined): string => (f?.rows ?? []).map((r) => f?.loops[f.nodes[r.nodes[0] ?? 0]?.outputs[0] ?? -1]?.yarn ?? '-').join('');
const en = (rest: string): PatternDocument => openDocument('t.txt', `Vest\nGauge: 20 sts x 30 rows = 10 cm\n${rest}\n`, { pages: [] });
const fr = (rest: string): PatternDocument => openDocument('t.txt', `Gilet\nÉchantillon : 20 m x 30 rangs = 10 cm\n${rest}\n`, { pages: [] });

const BACK = `BACK: With A, CO 20 sts. K 3 rows.
Rows 1 and 3 (RS): With B, knit.
Rows 2 and 4: With B, purl.
Rows 5 and 6: With A, knit.
Rep rows 1-6 for pat until 7 cm from beg. Bind off.
SLEEVES: With A, CO 10 sts. `;

test('manche : motif du dos, augmentations en meme temps, comptees depuis le montage', () => {
  const d = en(`${BACK}Work 3 K rows, then pat rows 1-6 as back, at the same time inc 1 st at both ends of 4th row, then every 6th row 2 times – 16 sts. Work even until 8 cm from beg, end with a WS row.
Shape Cap: Keeping in pat, BO 3 sts at the beg of the next 2 rows. Dec 1 st at both ends of next row – 8 sts. Bind off.`);
  assert.deepEqual(errors(d), []);
  const sleeve = d.fabrics[1];
  assert.equal(sleeve?.piece, 'Sleeves');
  assert.equal(sleeve?.rows[0]?.side, 'WS', 'comme le dos');
  assert.deepEqual(changes(sleeve).slice(0, 3), [4, 10, 16]);
  assert.equal(sleeve?.rows[3]?.side, 'RS');
  assert.equal(points(sleeve, 4), 'k m1r k k k k k k k k m1l k');
  assert.equal(yarns(sleeve).slice(0, 21), 'AAABBBBAABBBBAABBBBAA');
  assert.equal(points(sleeve, 5), 'p p p p p p p p p p p p', 'le motif continue sur les mailles nouvelles');
  assert.equal(counts(sleeve).at(-2), 8);
  // sans rien faconner : les rangs cites, une fois
  const plain = en(`${BACK}Work 3 K rows, then pat rows 1-6 same as back. Work even for 2 rows.`);
  assert.deepEqual(errors(plain), []);
  assert.equal(yarns(plain.fabrics[1]), 'AAABBBBAABB');
});

const PLAIN = 'SLEEVE:\nCO 10 sts.\n';

test('tournures des rangs a changer', () => {
  const at = (s: string): number[] => {
    const d = en(`${PLAIN}${s}`);
    assert.deepEqual(errors(d), [], s);
    return changes(d.fabrics[0]);
  };
  assert.deepEqual(at('Work in St st, at the same time inc 1 st each end of every 6th row 3 times.'), [6, 12, 18]);
  assert.deepEqual(at('Work in garter st and at the same time, increase 1 st at each end of next and every foll 4th row 3 times.'), [1, 5, 9]);
  assert.deepEqual(at('Work in St st, at the same time inc 1 st each end of 3rd row and every foll 4th row 3 times – 18 sts.'), [3, 7, 11, 15]);
  assert.deepEqual(at('Work in St st, at the same time inc 1 st each end of 3rd row and every foll 4th row 3 times – 16 sts.'), [3, 7, 11]);
  assert.deepEqual(at('Work in St st, at the same time inc 1 st each end of 3rd row, then every 4th row twice, then every 2nd row once.'), [3, 7, 11, 13]);
  assert.deepEqual(at('Work in St st, at the same time dec 1 st each side every RS row until there are 4 sts.'), [1, 3, 5]);
  assert.deepEqual(at('Work in St st for 6 cm, inc 1 st each end of every 6th row 3 times.'), [6, 12, 18]);
  assert.deepEqual(at('Work in St st until 5 cm. At the same time, inc 1 st each end of 5th row, then every 4th row twice.'), [5, 9, 13]);
});

test('hauteur donnee : ce qui n\'y tient pas est une erreur', () => {
  const d = en(`${PLAIN}Work in St st until 5 cm, at the same time inc 1 st each end of every 6th row 4 times.`);
  assert.match(errors(d).join('\n'), /4 rangs modifiés demandés, le dernier au rang 24 : 2 seulement tiennent dans 16 rangs/);
  assert.match(errors(en(`${PLAIN}Work in St st, at the same time inc 1 st each end of every 6th row 3 times – 20 sts.`)).join('\n'), /annonce 20|à traduire/);
  // un motif que les nouvelles mailles ne sauraient pas continuer
  assert.ok(errors(en(`${PLAIN}Row 1: *K1, p1; rep from * to end.\nRow 2: *K1, p1; rep from * to end.\nWork 4 rows, at the same time inc 1 st each end of 3rd row.`)).length > 0);
});

test('en francais', () => {
  const d = fr('MANCHE\nMonter 10 m.\nTricoter en jersey et, en même temps, augmenter 1 m. de chaque côté au 5e rang, puis tous les 6 rangs 2 fois.');
  assert.deepEqual(errors(d), []);
  assert.deepEqual(changes(d.fabrics[0]), [5, 11, 17]);
  const e = fr('MANCHE\nMonter 10 m.\nTricoter 6 cm en jersey, en augmentant d\'une m. de chaque côté tous les 6 rangs 3 fois (16 m.).');
  assert.deepEqual(errors(e), []);
  assert.deepEqual(changes(e.fabrics[0]), [6, 12, 18]);
  assert.equal(e.fabrics[0]?.rows.length, 18);
});

test('« knit every row until » ; col releve ; rangs apres un rabattage complet', () => {
  const collar = en('CO 20 sts. K 4 rows. Bind off.\nCollar: With RS facing, change to smaller needle and starting at center back, pick up and K10 sts across back, 5 sts down left side; turn, do not join – 15 sts. K 2 rows. Change to larger needles and K every row until collar measures 5 cm.');
  assert.deepEqual(errors(collar), []);
  assert.deepEqual(counts(collar.fabrics[1]).slice(-1), [15]);
  assert.ok((collar.fabrics[1]?.rows.length ?? 0) >= 15);
  const d = en('CO 20 sts. K 4 rows. Bind off.\nK 3 rows.');
  assert.match(errors(d).join('\n'), /3 rangs lus après le rabattage de toutes ses mailles/);
  assert.equal(d.fabrics[0]?.rows.length, 5);
});
