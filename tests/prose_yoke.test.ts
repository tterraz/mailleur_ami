// Jacquard en couleurs lu dans une image, tours qui commencent par le marqueur, empiecement rond qui reunit corps et manches :
// patrons inventes.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocument } from '../src/app/index.ts';
import type { PatternDocument } from '../src/app/index.ts';
import { bitmap } from '../src/pdf/bitmap.ts';
import { nameColours, readColoured } from '../src/pdf/coloured.ts';
import type { Item } from '../src/model/index.ts';
import { readDrawn } from '../src/pdf/drawn.ts';
import type { Row } from '../src/model/index.ts';
import { itemsText } from '../src/text/index.ts';
import { rowLine } from '../src/text/prose_line.ts';
import { decimals } from '../src/text/prose_sizes.ts';
import { matchYarns, saidColours } from '../src/text/yarn_colours.ts';

const errors = (d: PatternDocument): string[] => d.diagnostics.filter((x) => x.severity === 'error').map((x) => x.message);
const codes = (d: PatternDocument, code: string): string[] => d.diagnostics.filter((x) => x.code === code).map((x) => x.message);
const counts = (d: PatternDocument, piece = 0): number[] => (d.fabrics[piece]?.rows ?? []).map((r) => r.count);
const rows = (d: PatternDocument, piece = 0): Row[] => (d.fabrics[piece]?.rows ?? []).map((r) => {
  const at = r.source.path.reduce((o, k) => (o as Record<string, unknown>)[k as string], d.pattern as unknown);
  return at as Row;
});
const texts = (d: PatternDocument, piece = 0): string[] => rows(d, piece).map((r) => `${r.yarn === undefined ? '' : `${r.yarn}: `}${itemsText(r.row, 'en')}`);

// ----- Image -----

const TINTS: Record<string, [number, number, number]> = { g: [160, 160, 150], b: [30, 60, 120], y: [200, 185, 60], w: [255, 255, 255] };

/** Grille de cases de couleur, `side` pixels, traits gris clair entre elles. */
function jacquard(cells: readonly string[], side = 20): ReturnType<typeof bitmap> {
  const [w, h] = [(cells[0] as string).length * side + 41, cells.length * side + 41];
  const rgb = new Uint8Array(w * h * 3).fill(255);
  for (let y = 0; y <= cells.length * side; y++) {
    for (let x = 0; x <= (cells[0] as string).length * side; x++) {
      const line = y % side === 0 || x % side === 0;
      const c = line ? [90, 90, 90] : TINTS[cells[Math.floor(y / side)]?.[Math.floor(x / side)] ?? 'w'] as number[];
      rgb.set(c, 3 * ((y + 20) * w + x + 20));
    }
  }
  return bitmap(w, h, rgb, 3);
}

test('jacquard en image : une couleur par case, teintes nommees pour tout le patron', () => {
  const one = readColoured(jacquard(['gggbbg', 'yygggy', 'gggggb', 'gbgbgb']));
  const two = readColoured(jacquard(['bbbb', 'gygy', 'yyyy', 'gggb'], 30));
  assert.ok(one && two);
  assert.deepEqual([one.columns, one.rows.length, two.columns, two.rows.length], [6, 4, 4, 4]);
  const named = nameColours([one, two]);
  assert.equal(named.length, 3);
  assert.deepEqual(named.map((x) => x.name), ['C1', 'C2', 'C3']);
  // de bas en haut, l'endroit de droite a gauche
  const read = (c: typeof one): string[] => c.rows.map((r) => `${r.side} ${r.items.map((i) => ('sign' in i ? '?' : itemsText([i as Item], 'en'))).join(', ')}`);
  assert.equal(read(one)[1]?.replace(/^\w+ /, '').split(', ').length, 2);
  assert.equal(read(two)[2]?.split(', ').length, 4);
});

test('diagramme de symboles ou tableau sans couleur : pas un jacquard', () => {
  assert.equal(readColoured(jacquard(['wwww', 'wwww', 'wwww', 'wwww'])), undefined);
  assert.equal(readColoured(jacquard(['wgwg', 'gwgw', 'wgwg', 'gwgw'])), undefined);
  assert.equal(readDrawn(jacquard(['wwww', 'wwww', 'wwww', 'wwww'])), undefined);
});

// ----- Fils -----

test('teintes rapprochees des noms de couleur, chacune un seul fil', () => {
  assert.deepEqual(saidColours('Lapis, Dark Blue').map((x) => x.word), ['Dark Blue']);
  const shades = new Map([['C1', '#a0a096'], ['C2', '#1e3c78'], ['C3', '#c8b93c']]);
  const found = matchYarns(shades, new Map([['MC', 'Silver Grey'], ['B', 'Lapis, Dark Blue'], ['Y', 'Yellow Gold']]));
  assert.deepEqual([...found].map(([k, v]) => `${k}=${v.key}`).sort(), ['C1=MC', 'C2=B', 'C3=Y']);
  assert.deepEqual([...matchYarns(shades, new Map([['A', 'Gris argent'], ['B', 'Bleu nuit'], ['C', 'Jaune']]))].map(([k, v]) => `${k}=${v.key}`).sort(), ['C1=A', 'C2=B', 'C3=C']);
  assert.equal(matchYarns(new Map([['C1', '#1e3c78']]), new Map([['R', 'Red']])).size, 0, 'rien de proche');
});

test('fractions de pouce ecrites avec une barre', () => {
  assert.equal(decimals('until rib measures 1-1/2” from CO'), 'until rib measures 1.5” from CO');
  assert.equal(decimals('size 1/2, rows 1-1/2'), 'size 1/2, rows 1-1/2');
});

// ----- Tours et diagrammes cites -----

const CHART = ['### Chart colours: C1 #a0a096, C2 #1e3c78, C3 #c8b93c', '### Drawn chart: Border Chart',
  'Row 1 (RS): k3 in C1, k1 in C2', 'Row 2 (RS): k4 in C1', 'Row 3 (RS): k1 in C3, k1 in C2, k1 in C3, k1 in C2', 'Row 4 (RS): k2 in C1, k2 in C2'];
const YARNS = ['• #1 Silver Grey, Main color (MC) – 3 skeins', '• #2 Lapis, Dark Blue (B) – 1 skein', '• #3 Birch, Yellow Gold (Y) – 1 skein'];
const doc = (lines: string[], size = 0): PatternDocument => openDocument('t.txt', `PULLOVER
Sizes: S (M, L, XL, 2XL)
${YARNS.join('\n')}
Gauge: 20 sts x 28 rnds = 4"
### Body
${lines.join('\n\n')}

${CHART.join('\n\n')}
`, { pages: [], size });
const TUBE = ['With MC, CO 24 sts.', 'PM at beg of rnd and join.'];

test('« SM » en tete du tour, fil apres les mailles, tour repete avec un nouveau fil', () => {
  const d = doc([...TUBE, 'Rnds 1-2: SM, * K1, P1; rep from * to end.', 'Change to B and rep last rnd until rib measures 1” from CO.', 'Next rnd, color rnd: SM, * K1 Y, K1 B; rep from * to end. K 2 rnds.']);
  assert.deepEqual(errors(d), []);
  assert.deepEqual(texts(d).slice(0, 8).map((x) => x.replace(/; rep.*/, '')), ['*k1, p1', '*k1, p1', ...Array(5).fill('B: *k1, p1'), 'B: *k1 in Y, k1 in B']);
  assert.equal(counts(d).length, 10);
});

test('diagramme cite : debut a droite, suite jusqu\'a un rang, mailles de bord', () => {
  const d = doc([...TUBE, 'Next rnd: SM, beg at right of Border chart, rep 4 sts of rnd 1 to end.', 'Work even until 2 rnds of chart are complete.',
    'Next rnd, inc rnd (shown as rnd 3 on chart): SM, K1, M1, K to last st, M1, end K1 – 26 sts.', 'Rnd 4: SM, K1 (edge st), work Rnd 4 of Border Chart over 24 sts, end K1 (edge st) – 26 sts.']);
  assert.deepEqual(errors(d), []);
  assert.deepEqual(codes(d, 'row-number'), []);
  assert.match(codes(d, 'chart-yarns')[0] ?? '', /MC.*B \(Dark Blue\) #1e3c78.*Y \(Yellow\)|Yellow/);
  assert.deepEqual(d.pattern?.yarns?.B, { color: '#1e3c78', name: 'Dark Blue' });
  assert.deepEqual(texts(d).map((x) => x.replace(/; rep.*/, '')), ['*k3, k1 in B', 'k to end', 'k1, M1L, k to last st, M1L, k1', 'k1, *k2, k2 in B']);
  assert.deepEqual(counts(d), [24, 24, 26, 26]);
});

test('diagramme trop large pour les mailles, ou jamais commence : signale', () => {
  assert.match(errors(doc(['With MC, CO 22 sts.', 'PM at beg of rnd and join.', 'Next rnd: SM, beg at right of Border chart, rep 4 sts of rnd 1 to end.']))[0] ?? '', /motif de 4 mailles sur 22/);
  assert.match(errors(doc([...TUBE, 'Work even until 4 rnds of Border chart are complete.']))[0] ?? '', /Work even until 4 rnds/);
});

test('compte annonce qui contredit les diminutions : signale, et suivi', () => {
  const d = doc([...TUBE, 'Next rnd, dec rnd: SM, K, dec 5 sts evenly spaced – 20 sts.', 'K 1 rnd.']);
  assert.deepEqual([errors(d).length, counts(d)], [1, [20, 20]]);
});

test('liste ou il manque une taille : la valeur que les augmentations suivantes demandent', () => {
  const cast = (size: number): number | undefined => doc(['With MC, CO 20 (20, 24, 28) sts.', 'PM at beg of rnd and join.', 'K 2 rnds.', 'Next rnd, inc rnd: SM, K, inc 0 (4, 4, 4, 2) sts evenly spaced – 20 (24, 28, 28, 30) sts.'], size).pattern?.pieces[0]?.castOn?.n;
  assert.deepEqual([0, 1, 2, 3, 4].map(cast), [20, 20, 24, 24, 28]);
});

// ----- Empiecement -----

const YOKE = ['With MC, CO 40 sts.', 'PM at beg of rnd and join.', 'K 5 rnds.', 'Next rnd (RS): SM, K 20 sts, place side marker, K 20 sts to end – 40 sts.', 'K 2 rnds.',
  'Sl first 2 sts and last 2 sts of rnd to yarn holders, then sl 2 sts before side marker and 2 sts after side marker to yarn holders – 16 sts rem each Front and Back.',
  '### Sleeves', 'With B, CO 12 sts.', 'PM at beg of rnd and join.', 'K 3 rnds.', 'Next rnd, inc rnd: SM, K1, M1, K to last st, M1, end K1 – 14 sts.',
  'K for 2 more rnds, then rep inc row on next rnd and every 3rd rnd after until there are 18 sts.', 'Sl first 2 sts (after marker) and last 2 sts of rnd (before marker) to yarn holders – 14 sts rem.',
  '### Yoke', 'Next rnd: with MC, place NEW BEG OF RND marker at beg of BACK, then K 16 Back sts, PM, K 14 Left sleeve sts, PM, K 16 Front sts, PM, K 14 Right sleeve sts to end – 60 sts.'];
const SHAPED = ['Next rnd, dec rnd (8 decs): * SM, K2tog, k to 2 sts before next marker, SSK; rep from * to beg of round marker – 52 sts.', 'Next round: SM, K to end.'];
const SHORT = ['Tie marker on each side of center 4 sts on Back section.',
  'Next row (RS): SM, K to center Back sts, K 4, then K to 3 sts after marker, wrap and turn. (WS) P to 3 sts AFTER center marked sts, wrap and turn. (RS) K to 7 sts after wrapped st, wrap and turn. (WS) P to 7 sts after wrapped st, wrap and turn.',
  'K to end of rnd – 52 sts.'];

test('empiecement rond : corps et manches reunis, dessous de bras de cote puis greffes', () => {
  const d = doc([...YOKE, ...SHAPED, 'BO all sts.', '### Finishing', 'Weave underarm sts tog where they meet.']);
  assert.deepEqual(errors(d), []);
  assert.deepEqual(d.pattern?.pieces.map((p) => p.name), ['Body', 'Sleeves', 'Sleeves (2)', 'Yoke']);
  assert.deepEqual(counts(d, 1), [12, 12, 12, 14, 14, 14, 16, 16, 16, 18]);
  assert.deepEqual(counts(d, 3), [60, 52, 52, 0]);
  assert.deepEqual(d.pattern?.pieces[3]?.start?.map((s) => [s.n, 'after' in s ? s.after : 0]), [[16, 2], [14, 2], [16, 22], [14, 2]]);
  assert.equal(d.pattern?.joins?.length, 4);
  assert.ok(d.pattern?.joins?.every((j) => j.join === 'graft' && j.a.n === 2 && j.b.n === 2));
  // plus une maille libre : tout est tricote ou greffe
  assert.deepEqual(d.diagnostics.filter((x) => x.code === 'open-loops'), []);
});

test('rangs raccourcis du dos, au-dela du debut du tour', () => {
  const d = doc([...YOKE, ...SHAPED, ...SHORT]);
  assert.deepEqual(errors(d), []);
  assert.equal(codes(d, 'short-rows').length, 1);
  // dos de 14 mailles, milieu de 5 a 9 : 12, 10 en retour, 14 puis 18 dont 2 au-dela du debut
  assert.deepEqual(texts(d, 3).slice(3), ['k12', 'p10', 'k14', 'p18', 'k to end']);
  assert.deepEqual(d.fabrics[3]?.rows.map((r) => r.crossed).slice(3), [undefined, undefined, undefined, 16, undefined]);
  assert.equal(counts(d, 3).at(-1), 52);
});

test('reunion qui ne tombe pas juste : signalee', () => {
  assert.match(errors(doc(YOKE.map((x) => x.replace('K 14 Left', 'K 13 Left'))))[0] ?? '', /13 mailles annoncées pour « Left sleeve »/);
});

test('en francais : diagramme, empiecement, greffage', () => {
  const d = openDocument('t.txt', `PULL
Tailles : S (M, L)
• n° 1 gris argent, coloris principal (A) – 3 pelotes
• n° 2 bleu nuit, coloris (B) – 1 pelote
Echantillon : 20 m. et 28 rangs = 10 cm
### Corps
Avec A, monter 40 m.

Joindre en rond.

Tricoter 5 tours endroit.

Tour suivant : 20 m. end, placer un marqueur, 20 m. end.

Glisser les 2 premières m. et les 2 dernières m. du tour en attente, puis 2 m. avant le marqueur et 2 m. après.

### Manches
Avec B, monter 18 m.

Joindre en rond.

Tricoter 4 tours endroit.

Glisser les 2 premières m. et les 2 dernières m. du tour en attente.

### Empiècement
Tour suivant : 16 m. end du dos, placer un marqueur, 14 m. end de la manche gauche, placer un marqueur, 16 m. end du devant, placer un marqueur, 14 m. end de la manche droite.

Tour suivant : commencer à droite du diagramme Bordure, répéter les 4 m. du tour 1 jusqu'à la fin.

Tricoter jusqu'à ce que les 2 tours du diagramme soient terminés.

Rabattre toutes les m.

### Finitions
Greffer les mailles des dessous de bras.

### Couleurs des diagrammes : C1 #a0a096, C2 #1e3c78

### Diagramme dessiné : Diagramme Bordure

Rang 1 (end) : 3 m. end en C1, 1 m. end en C2

Rang 2 (end) : 2 m. end en C1, 2 m. end en C2
`, { pages: [], size: 0 });
  assert.deepEqual(errors(d), []);
  assert.deepEqual(counts(d, 3), [60, 60, 60, 0]);
  assert.equal(d.pattern?.joins?.length, 4);
});

test('parenthese d\'un en-tete : le cote est garde, une remarque est retiree', () => {
  assert.equal(rowLine('Next rnd, dec rnd (8 decs total): Knit.', 'en').text, 'Next rnd : Knit.');
  assert.match(rowLine('Rang suivant (sur l\'end de l\'ouvrage) : 3 m. end.', 'fr').text, /sur l'end/);
});

test('couleurs accentuees : « écru » et « bleu foncé » sont des mots entiers', () => {
  assert.deepEqual(['2 pelotes écru', 'bleu foncé', 'dark blue', 'Noir chiné', 'bordure'].map((s) => saidColours(s).map((x) => x.word)), [['écru'], ['bleu foncé'], ['dark blue'], ['Noir'], []]);
});
