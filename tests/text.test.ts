import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { knitPattern } from '../src/model/index.ts';
import type { Fabric, Pattern, Piece, Row, RowBlock } from '../src/model/index.ts';
import { findRepeats, readText, writeText } from '../src/text/index.ts';
import type { Lang } from '../src/text/index.ts';
import { DIR, fixtures, load } from './outils.ts';

const TEXTS = join(DIR, '..', 'textes');

function txt(path: string): string {
  return readFileSync(join(TEXTS, path), 'utf8');
}

function read(text: string, lang: Lang): Pattern {
  const r = readText(text, lang);
  assert.ok(r.pattern, JSON.stringify(r.diagnostics));
  return r.pattern;
}

/** Tricot comparable : points de chaque rang et mailles en fin de rang. */
function shape(p: Pattern): string[] {
  return knitPattern(p).map((f: Fabric) =>
    f.rows.map((r) => `${r.nodes.map((n) => f.nodes[n]?.st).join(' ')} = ${r.count}`).join('\n'));
}

for (const lang of ['en', 'fr'] as const) {
  for (const name of fixtures('justes')) {
    const base = name.replace(/\.json$/, '');
    test(`${lang}/${base} : texte canonique, relu a l'identique, meme tricot`, () => {
      const p = load('justes', name);
      const text = writeText(p, lang);
      assert.equal(text, txt(`${lang}/${base}.txt`));
      const r = readText(text, lang);
      assert.deepEqual(r.diagnostics, []);
      assert.ok(r.pattern);
      assert.equal(writeText(r.pattern, lang), text);
      assert.deepEqual(shape(r.pattern), shape(p));
    });
  }
}

test('variantes anglaises : plumes et eventail', () => {
  const p = read(txt('variantes/plumes_eventail_en.txt'), 'en');
  assert.deepEqual(shape(p), shape(load('justes', 'plumes_eventail.json')));
  assert.equal(p.notes, 'Multiple of 18 sts.');
});

test('variantes francaises : plumes et eventail', () => {
  const r = readText(txt('variantes/plumes_eventail_fr.txt'), 'fr');
  assert.deepEqual(r.diagnostics, []);
  assert.ok(r.pattern);
  assert.deepEqual(shape(r.pattern), shape(load('justes', 'plumes_eventail.json')));
});

test('variantes anglaises : C4F lu comme 2/2 LC', () => {
  const p = read(txt('variantes/torsade_en.txt'), 'en');
  assert.deepEqual(shape(p), shape(load('justes', 'torsade.json')));
});

test('cotes sur 26 mailles avec lisieres : « to last 2 sts »', () => {
  const p = read(txt('variantes/cotes_26_en.txt'), 'en');
  const f = knitPattern(p)[0] as Fabric;
  assert.deepEqual(f.diagnostics, []);
  assert.deepEqual(f.rows.map((r) => r.count), Array(10).fill(26));
  assert.match(writeText(p, 'en'), /Row 1 \(RS\): \*k2, p2; rep from \* to last 2 sts, k2\./);
});

test('variantes francaises : montage tubulaire, « 8 fois », « toutes les mailles restantes »', () => {
  const p = read(txt('variantes/bonnet_fr.txt'), 'fr');
  const piece = p.pieces[0];
  assert.equal(piece?.construction, 'round');
  assert.equal(piece?.castOn?.method, 'montage tubulaire');
  const f = knitPattern(p)[0] as Fabric;
  assert.deepEqual(f.diagnostics, []);
  assert.deepEqual(f.rows.slice(-3).map((r) => r.count), [72, 64, 0]);
  assert.match(writeText(p, 'fr'), /^Monter 80 m\. \(montage tubulaire\) et fermer en rond\.$/m);
});

test('fautes : signalees a leur ligne, le reste lu', () => {
  const r = readText(txt('variantes/fautes_en.txt'), 'en');
  assert.deepEqual(r.diagnostics.map((d) => [d.severity, d.code, d.line]), [
    ['error', 'unknown-phrase', 4],
    ['warning', 'row-number', 6],
    ['error', 'unknown-phrase', 7],
    ['error', 'measure', 8],
  ]);
  assert.match(r.diagnostics[0]?.message ?? '', /« frobnicate » non compris/);
  assert.ok(r.pattern);
  // Le rang 1 garde k3 et k7 ; « Work as for rows 1 and 2 » n'est pas compris : rangs vides, que le controle
  // des comptes signale au premier d'entre eux (4e rang tricote : le « Row 4 » lu est le 3e).
  const f = knitPattern(r.pattern)[0] as Fabric;
  assert.deepEqual(f.diagnostics.map((d) => [d.code, d.row]), [['loops-left', 4]]);
});

test('methode de montage : aller-retour', () => {
  for (const [lang, text] of [['en', '# t\n\nCO 24 sts in A (tubular).\nRow 1: k to end.\n'],
    ['fr', '# t\n\nMonter 24 m. en A (montage tubulaire).\nRang 1 : m. end. jusqu\'à la fin.\n']] as const) {
    const withYarn = text.replace('# t\n\n', '# t\n\n' + (lang === 'en' ? 'Yarn A: #000000.\n\n' : 'Fil A : #000000.\n\n'));
    const r = readText(withYarn, lang);
    assert.deepEqual(r.diagnostics, []);
    assert.ok(r.pattern);
    assert.equal(writeText(r.pattern, lang), withYarn);
  }
});

test('repetitions retrouvees dans un rang ecrit maille par maille', () => {
  const units = (s: string) => s.split(' ').map((st) => ({ st }));
  const en = (items: ReturnType<typeof findRepeats>, full = true): string => {
    const p: Pattern = { format: 'mailleur-ami', version: 1, title: 't',
      pieces: [{ name: '', construction: 'flat', castOn: { n: 0 }, rows: full ? [{ row: items }] : [{ row: items, turn: true }] }] };
    return (writeText(p, 'en').split('\n')[3] ?? '').replace(/^Row 1: /, '');
  };
  assert.equal(en(findRepeats(units('k k p p k k p p k k p p'), true)), '*k2, p2; rep from * to end.');
  assert.equal(en(findRepeats(units('k yo k2tog yo k2tog yo k2tog k'), true)), 'k1, *yo, k2tog; rep from * to last st, k1.');
  const fan = 'k2tog k2tog k2tog yo k yo k yo k yo k yo k yo k k2tog k2tog k2tog';
  assert.equal(en(findRepeats(units(`${fan} ${fan}`), true)),
    '*[k2tog] 3 times, [yo, k1] 6 times, [k2tog] 3 times; rep from * to end.');
  assert.equal(en(findRepeats(units('k p k p k p k k'), false), false), '[k1, p1] 3 times, k2, turn.');
  // Les couleurs comptent : k en A et k en B ne sont pas le meme point.
  const jac = [{ st: 'k', yarn: 'A' }, { st: 'k', yarn: 'B' }, { st: 'k', yarn: 'A' }, { st: 'k', yarn: 'B' }];
  assert.deepEqual(findRepeats(jac, true), [{ rep: [{ st: 'k', yarn: 'A' }, { st: 'k', yarn: 'B' }], until: 0 }]);
  // Un rang deja structure n'est pas touche.
  const done = [{ rep: [{ st: 'k' }], times: 2 }];
  assert.deepEqual(findRepeats(done, true), done);
});

test('variantes vues dans des patrons reels', () => {
  const en = read('# t\n\nCO 8 sts and join in the round.\nRound 1: (K1, p1) around.\nRnd 2: Slp 1, k to last stitch, p1.\n', 'en');
  assert.deepEqual(en.pieces[0]?.rows, [
    { row: [{ rep: [{ st: 'k' }, { st: 'p' }], until: 0 }] },
    { row: [{ st: 'sl' }, { st: 'k', until: 1 }, { st: 'p' }] },
  ]);
  const fr = read('# t\n\nMonter 86 m.\n1er rg : 3 m. envers, 40 x 2 m. ensemble envers, 3 m. envers. (46 m.)\n', 'fr');
  assert.deepEqual(fr.pieces[0]?.rows, [{ row: [{ st: 'p', n: 3 }, { st: 'p2tog', n: 40 }, { st: 'p', n: 3 }], count: 46 }]);
  assert.deepEqual(knitPattern(fr)[0]?.diagnostics, []);
});

// ----- T2 bis : tailles, rangs sans numero, rangs nommes -----

function codes(r: ReturnType<typeof readText>): string[] {
  return r.diagnostics.map((d) => `${d.severity === 'error' ? 'E' : 'W'} ${d.code}`);
}

test('tailles en francais : « 86 (94-102) », taille par rang ou par nom', () => {
  const text = '# Bonnet\n\nTailles : S (M-L)\n\nMonter 84 (92-100) m. et fermer en rond.\n'
    + 'Tours 1 à 6 : *2 m. end., 2 m. env.*, rép. de * à * jusqu\'à la fin.\n'
    + 'Tour 7 : *5 (21-23) m. end., 2 m. ens. à l\'end.*, rép. de * à * jusqu\'à la fin. (72 (88-96) m.)\n';
  const r0 = readText(text, 'fr');
  assert.deepEqual(r0.sizes, ['S', 'M', 'L']);
  assert.deepEqual(codes(r0), ['W size-default']);
  const r2 = readText(text, 'fr', { size: 'L' });
  assert.deepEqual(codes(r2), []);
  assert.equal(r2.pattern?.size, 'L');
  assert.equal(r2.pattern?.pieces[0]?.castOn?.n, 100);
  const f = knitPattern(r2.pattern as Pattern)[0] as Fabric;
  assert.deepEqual(f.diagnostics, []);
  assert.equal(f.rows[6]?.count, 96);
  assert.match(writeText(r2.pattern as Pattern, 'fr'), /^Taille : L\.$/m);
  assert.deepEqual(codes(readText(text, 'fr', { size: 'XXL' })), ['E size']);
});

test('tailles en anglais : « 60[64, 68, 72] » et groupes par grosseur de fil', () => {
  const r = readText('# Socks\n\nSizes: S (M, L, XL)\n\nCO 60[64, 68, 72] sts and join in the round.\nRnd 1: k to end.\n',
    'en', { size: 1 });
  assert.equal(r.pattern?.pieces[0]?.castOn?.n, 64);
  const text = '# Socks\n\nSize: sizes are given for (Baby, Child, Adult S, Adult L);\n\n'
    + 'CO (40, 48, 64, 72)(32, 40, 48, 56) sts and join in the round.\n'
    + 'Rows 1 & 2: k to end.\nRepeat Rows 1 & 2 (2, 3, 5, 6)(1, 2, 3, 4) more times.\n';
  const g = readText(text, 'en', { size: 2, variant: 1 });
  assert.deepEqual(codes(g), []);
  assert.equal(g.pattern?.pieces[0]?.castOn?.n, 48);
  // « Rows 1 & 2 (3) more times » : le 2 qui precede les groupes n'est pas une taille.
  assert.equal(knitPattern(g.pattern as Pattern)[0]?.rows.length, 2 + 2 * 3);
  assert.deepEqual(codes(readText(text, 'en', { size: 2, variant: 5 })), []); // variante absente : la premiere
});

test('rangs sans numero, rangs nommes, rangs repris, titres de section', () => {
  const text = [
    '# Socks', '', 'CO 12 sts and join in the round.', 'K 2 rounds.', 'Leg',
    'Next rnd: *k1, p1; rep from * to end. 12 sts.',
    'Decrease Round A: *k1, k2tog; rep from * to end. (4 sts decreased)', 'Decrease Round B: K',
    'Repeat Decrease Rounds A & B once more. Repeat Decrease Round B one more time.',
    'Knit until piece measures 5 cm.',
  ].join('\n');
  const r = readText(text, 'en');
  assert.deepEqual(codes(r), ['E measure']);
  const rows = r.pattern?.pieces[0]?.rows ?? [];
  const f = knitPattern(r.pattern as Pattern)[0] as Fabric;
  assert.deepEqual(f.diagnostics.map((d) => d.code), ['repeat-uneven']);
  // Rangs 6-7 : A et B une seconde fois ; A s'arrete (8 mailles, motif de 3), la copie de B n'est pas tricotee.
  assert.deepEqual(f.rows.map((r) => r.count), [12, 12, 12, 8, 8, 8]);
  // Blocs : 2 tours, « Next rnd », A et B repetes ensemble, copie de B.
  assert.equal(rows.length, 4);
  assert.deepEqual(rows[3], { row: [{ st: 'k', until: 0 }] });
  assert.deepEqual(rows[0], { repeat: [{ row: [{ st: 'k', until: 0 }] }], times: 2 });
  assert.equal((rows[1] as { note?: string }).note, 'Leg');
});

test('phrases apres les instructions : « Turn. », compte, mailles diminuees', () => {
  const r = readText('# t\n\nCO 10 sts.\nRow 1 (RS): k6. Turn.\nRow 2 (WS): k to end. Turn. 10 sts.\n'
    + 'Row 3: k2tog, k to end. 1 st decreased. Something else.\n', 'en');
  assert.deepEqual(codes(r), ['W sentence']);
  const rows = r.pattern?.pieces[0]?.rows as Row[];
  assert.deepEqual(rows.map((x) => [x.turn === true, x.count]), [[true, undefined], [true, 10], [false, undefined]]);
});

test('tournant de talon : « jusqu\'à 1 m. avant le trou »', () => {
  const f = knitPattern(load('justes', 'tournant_talon.json'))[0] as Fabric;
  assert.deepEqual(f.rows.map((r) => r.count), [19, 18, 17, 16, 15, 14, 13, 12, 12]);
  // Sans tournant dans ce sens, pas de trou.
  const p = read('# t\n\nCO 6 sts.\nRow 1: k to 1 st before gap, k1.\n', 'en');
  assert.deepEqual(knitPattern(p)[0]?.diagnostics.map((d) => d.code), ['no-gap']);
  assert.deepEqual(p.pieces[0]?.rows[0], { row: [{ st: 'k', until: 1, before: 'gap' }, { st: 'k' }] });
});

// ----- Patrons publies : marqueurs, formes developpees, mise en page -----

test('marqueurs : « jusqu\'au marqueur », glisser, retirer, marqueur absent', () => {
  const ok = read('# t\n\nCO 8 sts.\nRow 1: k3, pm, k to end.\nRow 2: p to marker, sm, p to end.\n'
    + 'Row 3: k to 1 st before marker, k1, rm, k to end.\nRow 4: p to end.\n', 'en');
  assert.deepEqual(knitPattern(ok)[0]?.diagnostics, []);
  assert.deepEqual(ok.pieces[0]?.rows[2], { row: [{ st: 'k', until: 1, before: 'marker' }, { st: 'k' }, { st: 'rm' },
    { st: 'k', until: 0 }] });
  // Retire au rang 3 : plus de marqueur au rang 4.
  const ko = read('# t\n\nCO 8 sts.\nRow 1: k3, pm, k to end.\nRow 2: p to end.\nRow 3: k3, rm, k to end.\n'
    + 'Row 4: p to marker, sm, p to end.\n', 'en');
  assert.deepEqual(knitPattern(ko)[0]?.diagnostics.map((d) => [d.code, d.row]), [['no-marker', 4]]);
  const sm = read('# t\n\nCO 8 sts.\nRow 1: k3, sm, k to end.\n', 'en');
  assert.deepEqual(knitPattern(sm)[0]?.diagnostics.map((d) => [d.severity, d.code]), [['warning', 'no-marker']]);
});

test('rangs raccourcis a l\'allemande : « jusqu\'à 2 m. après le trou »', () => {
  const f = knitPattern(load('justes', 'empiecement_allemand.json'))[0] as Fabric;
  assert.deepEqual(f.diagnostics, []);
  assert.deepEqual(f.rows.map((r) => r.nodes.length), [22, 14, 14, 16, 18, 20, 22, 24, 26, 28, 30]);
});

test('formes developpees d\'un patron publie, en francais', () => {
  const text = [
    '# Dos', '', 'Tailles : XXS (XS) S (M)', '', 'Montez 30 (32) 34 (36) m avec l’aiguille circulaire de 3 mm (80 cm).',
    'Cassez le fil.', 'Glissez les 8 (8) 9 (9) premières m de l’aiguille gauche sur l’aiguille droite.',
    'Joignez un nouveau fil et travaillez comme suit :',
    'Rang 1 (envers) :    Travaillez 7 (8) 8 (9) m env, placez un marqueur, travaillez 7 (8) 8 (9) m env, il vous reste',
    '                     8 (8) 9 (9) m sur l’aiguille, tournez',
    'Rang 2 (endroit) :   M end jusqu’au marqueur, glissez le marqueur, glissez 2 m comme à',
    '                     l’envers, fil tenu à l’arrière, 1 m end bien serrée, m end jusqu’à',
    '                     ce qu’il vous reste 8 (8) 9 (9) m sur l’aiguille, tournez',
    'Rang 3 (envers) :    M env jusqu’à ce qu’il vous reste 8 (8) 9 (9) m sur l’aiguille, tournez',
    '', '                                                        2', '',
    'Le rang suivant est du côté endroit.',
    'Rang 4 (endroit) :   M end jusqu’au marqueur, glissez le marqueur, glissez 2 m comme à',
    '                     l’envers, fil tenu à l’arrière, 1 m end bien serrée, m end jusqu’à',
    '                     2 m après le dernier tour (c’est-à-dire la maille tournée, puis deux',
    '                     mailles de plus), tournez',
    'Rang 5 (envers) :    Travaillez en m env jusqu’à 2 m après le dernier tour, tournez',
    'Travaillez les rangs 4 et 5 : 3 (3) 4 (4) fois (à la fin il reste 2 m sur',
    'l’aiguille). Le rang suivant est du côté endroit.',
    'Rang 6 (endroit) :   Travaillez comme le rang 4',
  ].join('\n');
  const r = readText(text, 'fr', { size: 'XS' });
  assert.deepEqual(codes(r), []);
  const piece = r.pattern?.pieces[0] as Piece;
  assert.equal(piece.castOn?.n, 32);
  assert.deepEqual(piece.rows[0], { row: [{ st: 'sl', n: 8 }, { st: 'p', n: 8 }, { st: 'pm' }, { st: 'p', n: 8 }],
    side: 'WS', turn: true });
  const fr = read(writeText(load('justes', 'empiecement_allemand.json'), 'fr'), 'fr');
  assert.deepEqual(piece.rows[1], (fr.pieces[0] as Piece).rows[1]);
  assert.deepEqual(piece.rows[3], (fr.pieces[0] as Piece).rows[3]); // rangs 4-5, 3 fois en tout
  const f = knitPattern(r.pattern as Pattern)[0] as Fabric;
  // Rang 6 : copie du rang 4, tournant compris ; il reste 2 mailles avant le trou de chaque cote.
  assert.deepEqual(f.diagnostics, []);
  assert.deepEqual(f.rows.map((x) => x.nodes.length), [24, 16, 16, 18, 20, 22, 24, 26, 28, 30]);
});

test('formes developpees d\'un patron publie, en anglais', () => {
  const text = '# t\n\nCO 11 sts.\n'
    + 'Row 1 (RS): K1, k to the last 2 sts on the needle, M1R, k2. (1 stitch has been increased)\n'
    + 'Row 2 (WS): * Slip 1 st purlwise with yarn held in front, k1 *, repeat from * to * to\n'
    + '               end of row.\n'
    + 'Row 3 (RS):    Purl until there are 3 sts left on the needle, slip 2 sts purl-wise with the yarn held in\n'
    + '               back, k1 tightly. Next row is a RS row.\n'
    + 'Row 4 (WS): Work as Row 2.\n'
    + 'Work Rows 3 and 4 a total of 2 times.\n';
  const r = readText(text, 'en');
  assert.deepEqual(codes(r), []);
  const rows = r.pattern?.pieces[0]?.rows as RowBlock[];
  assert.deepEqual(rows[0], { row: [{ st: 'k' }, { st: 'k', until: 2 }, { st: 'm1r' }, { st: 'k', n: 2 }], side: 'RS' });
  assert.deepEqual(rows[1], { row: [{ rep: [{ st: 'sl-wyif' }, { st: 'k' }], until: 0 }], side: 'WS' });
  assert.deepEqual(rows[2], { repeat: [
    { row: [{ st: 'p', until: 3 }, { st: 'sl-wyib', n: 2 }, { st: 'k' }], side: 'RS' },
    { row: [{ rep: [{ st: 'sl-wyif' }, { st: 'k' }], until: 0 }], side: 'WS' }], times: 2 });
  assert.deepEqual(knitPattern(r.pattern as Pattern)[0]?.diagnostics, []);
});

test('repetition qui en contient une autre a sa fin : reprise jusqu\'au rang atteint', () => {
  const text = (last: number): string => `# x

Monter 4 m.
Rang 1 : m. end. jusqu'à la fin.
Rang 2 : m. env. jusqu'à la fin.
Rang 3 : m. env. jusqu'à la fin.
Rang 4 : m. end. jusqu'à la fin.
Répéter les rangs 3 à 4 encore 2 fois.
Répéter les rangs 1 à ${last} encore 3 fois.
Rang 33 : m. end. jusqu'à la fin.
`;
  const r = readText(text(8), 'fr');
  assert.deepEqual(r.diagnostics, []);
  assert.equal(knitPattern(r.pattern as Pattern)[0]?.rows.length, 33);
  // le rang 7 n'est pas une fin de groupe
  assert.ok(readText(text(7), 'fr').diagnostics.some((d) => d.code === 'repeat-rows'));
});
