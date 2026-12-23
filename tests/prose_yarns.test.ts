// Fils d'un patron publie (`prose_yarns.ts`), motif repete que « work even » continue, rangs annonces ensemble
// (`prose_groups.ts`), sur des patrons inventes.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocument } from '../src/app/index.ts';
import type { PatternDocument } from '../src/app/index.ts';
import type { Fabric } from '../src/model/index.ts';
import { readText, writeText } from '../src/text/index.ts';
import { knitPiece } from '../src/model/fabric.ts';

const errors = (d: PatternDocument): string[] => d.diagnostics.filter((x) => x.severity === 'error').map((x) => x.message);
const codes = (d: PatternDocument): string[] => d.diagnostics.map((x) => x.code);
/** Chaque rang : fil de ses mailles et point du milieu, « Ak Bp ». */
const rows = (f: Fabric | undefined): string => (f?.rows ?? []).map((r) => {
  const nodes = r.nodes.map((i) => f?.nodes[i]);
  const yarns = new Set(nodes.flatMap((n) => n?.outputs ?? []).map((l) => f?.loops[l]?.yarn ?? '-'));
  return [...yarns].join('+') + (nodes[Math.floor(nodes.length / 2)]?.st ?? '');
}).join(' ');
const en = (rest: string, cast = 'With A, CO 12 sts.'): PatternDocument => openDocument('t.txt',
  `Scarf\nGauge: 20 sts x 30 rows = 10 cm\nBACK:\n${cast}\n${rest}\n`, { pages: [] });
const fr = (rest: string): PatternDocument => openDocument('t.txt',
  `Écharpe\nÉchantillon : 20 m x 30 rangs = 10 cm\nDOS\nAvec la couleur A, monter 12 m.\n${rest}\n`, { pages: [] });

test('fil en tete de rang ou de phrase : il reste jusqu\'au suivant', () => {
  const d = en('Row 1 (RS): With B, knit.\nRow 2: Purl.\nRow 3: With A, knit.\nRow 4: Purl.\nChange to CC. K 2 rows.\nWith A, knit 2 rows.\nK 2 rows in B.\nBreak B and join A. K 1 row.');
  assert.deepEqual(errors(d), []);
  assert.equal(rows(d.fabrics[0]), 'Bk Bp Ak Ap CCk CCk Ak Ak Bk Bk Ak');
  assert.equal(d.pattern?.pieces[0]?.yarn, 'A', 'fil du montage');
  assert.deepEqual(Object.keys(d.pattern?.yarns ?? {}), ['A', 'B', 'CC']);
  assert.ok(codes(d).includes('yarn-colour'));
  assert.equal(rows(en('Row 1 (RS), with B: Knit.\nRow 2 with main color (A): Purl.').fabrics[0]), 'Bk Ap');
  assert.equal(rows(en('K 2 rows.\nWith contrasting color, k 2 rows.', 'With larger needles and MC, cast on 12 sts.').fabrics[0]), 'MCk MCk CCk CCk');
});

test('en francais', () => {
  const d = fr('Rang 1 (end.) : avec B, end.\nRang 2 : env.\nRangs 3 et 5 : avec le fil A, end.\nRangs 4 et 6 : env.\nRépéter les rangs 1 à 6 encore 1 fois.\nContinuer droit pendant 4 rangs.');
  assert.deepEqual(errors(d), []);
  assert.equal(rows(d.fabrics[0]), 'Bk Bp Ak Ap Ak Ap Bk Bp Ak Ap Ak Ap Bk Bp Ak Ap');
});

test('ce qui n\'est pas un fil', () => {
  const d = en('K 2 rows.', 'CO 12 sts in Twisted Rib.');
  assert.equal(d.pattern?.yarns, undefined);
  assert.equal(rows(d.fabrics[0]), '-k -k');
  assert.equal(errors(en('K 2 rows.\nWith RS facing, knit 2 rows.')).length, 1);
  // deux fils ensemble : non lu, et dit
  assert.ok(errors(en('With A and B held together, knit 2 rows.')).length > 0);
  assert.ok(errors(en('Row 1: Knit.\nRow 2: Purl.\nWith B, rep rows 1-2 twice.')).length > 0);
});

const STRIPES = 'Rows 1 and 3 (Right Side): With B, Knit.\nRows 2 and 4: With B, Purl.\nRows 5 and 6: With A, Knit.\nRows 7-10: With B, rep Rows 1-4.\nRep Rows 1-10 once more.';
const UNIT = ['Bk', 'Bp', 'Bk', 'Bp', 'Ak', 'Ak', 'Bk', 'Bp', 'Bk', 'Bp'];
const motif = (from: number, n: number): string => Array.from({ length: n }, (_, i) => UNIT[(from + i) % 10]).join(' ');

test('rayures repetees : « work even », les bords et les deux cotes d\'une encolure continuent le motif', () => {
  const d = en(`K 3 rows.\n${STRIPES}
Shape Armholes: Keeping in pat, BO 1 st at the beg of the next 2 rows. Dec 1 st at both ends of next row – 8 sts. Work even for 4 rows. Work 1 row.
Divide for Neck: Work across first 3 sts; turn, leave rem sts on a holder. Work 1 row. Dec 1 st at neck edge every RS row once. Work 3 rows. Bind off.
With right side facing, leave center 2 sts on holder, join yarn to rem sts, work in pat to end. Finish to match first side, reversing shaping.`);
  assert.deepEqual(errors(d), []);
  const [body, one, two] = d.fabrics;
  assert.equal(rows(body), `Ak Ak Ak ${motif(0, 28)}`);
  assert.equal(body?.rows[0]?.side, 'WS', '3 rangs mousse avant un rang 1 endroit');
  assert.ok(codes(d).includes('first-side') && codes(d).includes('pattern-on'));
  for (const f of [one, two]) {
    const all = rows(f).split(' ');
    const n = all.filter((x) => !x.endsWith('bo')).length;
    assert.ok(n >= 5);
    assert.equal(all.slice(0, n).map((x) => x.charAt(0)).join(''), motif(8, n).split(' ').map((x) => x.charAt(0)).join(''));
  }
});

test('meme piece reprise : fils et cote du premier rang', () => {
  const d = en(`K 3 rows.\n${STRIPES}\nWork even for 2 rows. Bind off.\nFRONT: Work same as back until front measures 6 cm, end with a WS row.\nK 2 rows.`);
  assert.deepEqual(errors(d), []);
  const front = d.fabrics[1];
  assert.equal(front?.rows[0]?.side, 'WS');
  assert.equal(front?.rows.length, 21, '18 rangs voulus ; 19 finissent sur l\'envers, puis 2');
  assert.equal(rows(front), `Ak Ak Ak ${motif(0, 16)} Ak Ak`);
});

test('un motif sans couleur continue aussi ; des rangs nouveaux l\'arretent', () => {
  const ridges = 'Row 1: Knit.\nRow 2: Purl.\nRow 3: Purl.\nRow 4: Knit.\nRep rows 1-4 once more.';
  assert.equal(rows(en(`${ridges}\nWork even for 6 rows.`, 'CO 12 sts.').fabrics[0]), `-${'k -p -p -k -'.repeat(3)}k -p`);
  assert.equal(rows(en(`${ridges}\nWork 4 rows in stockinette st. Work even for 2 rows.`, 'CO 12 sts.').fabrics[0]).split(' ').slice(8).join(' '), '-k -p -k -p -k -p');
});

test('rangs annonces ensemble, dans l\'ordre ou ils se tricotent', () => {
  assert.equal(rows(en('Rows 1, 3 and 5 (RS): Knit.\nRows 2, 4 and 6: Purl.\nRow 7: Purl.', 'CO 12 sts.').fabrics[0]), '-k -p -k -p -k -p -p');
  assert.equal(rows(en('1st and 3rd rows: Knit.\n2nd row: Purl.\n4th row: Knit.', 'CO 12 sts.').fabrics[0]), '-k -p -k -k');
  assert.equal(rows(en('Rows 1 and 3: Knit.\nRow 2 and all WS rows: Purl.\nRow 5: Purl.', 'CO 12 sts.').fabrics[0]).split(' ').slice(0, 5).join(' '), '-k -p -k -p -p');
  const d = en('Rows 1 and 3: Knit.\nRows 4 and 6: Purl.\nK 2 rows.', 'CO 12 sts.');
  assert.match(errors(d).join('\n'), /rang 2 jamais décrit, avant le rang 3/);
  assert.match(errors(d).join('\n'), /rang 5 jamais décrit, avant le rang 6/);
  assert.ok(errors(en('Row 1: Knit.\nRow 2: Purl.\nRows 3-5: Rep rows 1-2.', 'CO 12 sts.')).length > 0, '3 rangs pour 2 repris');
});

test('ecrit puis relu dans les deux langues : memes rangs, memes fils', () => {
  const d = en(`K 3 rows.\n${STRIPES}\nWork even for 3 rows. Bind off.`);
  assert.ok(d.pattern);
  for (const lang of ['en', 'fr'] as const) {
    const back = readText(writeText(d.pattern, lang), lang);
    assert.ok(back.pattern, lang);
    const f = knitPiece(back.pattern, 0);
    assert.equal(rows(f), rows(d.fabrics[0]), lang);
    assert.equal(f.rows[0]?.side, 'WS', lang);
  }
});
