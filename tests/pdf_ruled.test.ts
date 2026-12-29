// Diagrammes de points sans couleurs : traces (petits PDF inventes) ou ecrits avec une police de symboles (`pdf/feuille.pdf`,
// compose avec LaTeX et le paquet « knitting » a partir de `pdf/feuille.tex`).

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { assemble } from '../src/model/index.ts';
import { pdfText } from '../src/pdf/index.ts';
import { readCaption, readProse } from '../src/text/index.ts';
import { makePdf } from './pdf_maker.ts';
import type { Placed } from './pdf_maker.ts';

const [LEFT, BOTTOM, SIDE] = [200, 300, 12];

const segment = (x: number, y: number, u: number, v: number): string => `${x} ${y} m ${x + u} ${y + v} l S\n`;
const box = (x: number, y: number, w: number, h = w): string => `${x} ${y} ${w} ${h} re S\n`;

/** Symbole au milieu d'une case de cote `s`, toujours de la meme taille. */
function sign(c: string, x: number, y: number, s = SIDE): string {
  const [u, v] = [x + s / 2, y + s / 2];
  if (c === '/') return segment(u - 2.5, v - 2.5, 5, 5);
  if (c === '\\') return segment(u - 2.5, v + 2.5, 5, -5);
  // la meme barre, une petite patte en plus
  if (c === 'y') return segment(u - 2.5, v + 2.5, 5, -5) + segment(u - 2.5, v - 2.5, 2.5, 2.5);
  if (c === '-') return segment(u - 3, v, 6, 0);
  if (c === '#') return segment(u - 1, v - 3, 0, 6) + segment(u + 1, v - 3, 0, 6) + segment(u - 3, v - 1, 6, 0) + segment(u - 3, v + 1, 6, 0);
  const round = (r: number): string => {
    const k = 0.5523 * r;
    return `${u + r} ${v} m ${u + r} ${v + k} ${u + k} ${v + r} ${u} ${v + r} c ${u - k} ${v + r} ${u - r} ${v + k} ${u - r} ${v} c`
      + ` ${u - r} ${v - k} ${u - k} ${v - r} ${u} ${v - r} c ${u + k} ${v - r} ${u + r} ${v - k} ${u + r} ${v} c`;
  };
  return c === 'o' ? `${round(2.6)} S\n` : c === '.' ? `${round(1)} f\n` : '';
}

/** Rangs de haut en bas ; espace : case vide, « _ » : rien, pas meme de case. */
const grid = (rows: readonly string[]): string => `0 G 0.4 w\n${rows.flatMap((row, i) => [...row].map((c, k) => {
  const [x, y] = [LEFT + k * SIDE, BOTTOM + (rows.length - 1 - i) * SIDE];
  return c === '_' ? '' : box(x, y, SIDE) + sign(c, x, y);
})).join('')}`;

/** Legende, aux cases plus grandes que celles du diagramme. */
const key = (list: readonly (readonly [string, string])[]): { drawing: string; words: Placed[] } => ({
  drawing: list.map(([c], i) => box(60, 700 - 25 * i, 18) + sign(c, 60, 700 - 25 * i, 18)).join(''),
  words: list.map(([, text], i) => ({ x: 88, y: 706 - 25 * i, text, size: 8 })),
});

/** Numeros a droite de la derniere case. */
const numbers = (rows: readonly string[], of: (r: number) => number | undefined): Placed[] => rows.flatMap((row, i): Placed[] => {
  const n = of(rows.length - 1 - i);
  return n === undefined ? [] : [{ x: LEFT + row.replace(/_+$/, '').length * SIDE + 5, y: BOTTOM + (rows.length - 1 - i) * SIDE + 3, text: String(n), size: 8 }];
});

async function read(drawing: string, words: readonly Placed[]): Promise<string[]> {
  const page = [{ x: 60, y: 760, text: 'Follow the chart below for the scarf.' }, ...words];
  const { text } = await pdfText(new TextEncoder().encode(makePdf([page], 600, 800, [], [drawing])), 'x');
  const all = text.split('\n').filter((l) => l !== '');
  const from = all.findIndex((l) => l.startsWith('### Chart') || l.startsWith('### Drawn'));
  return from < 0 ? [] : all.slice(from);
}

const FLAT = key([[' ', 'k on RS; p on WS'], ['.', 'p on RS; k on WS'], ['o', 'yo'], ['/', 'k2tog'], ['\\', 'ssk'], ['y', 'sl 1, k2tog, psso']]);

test('a plat : legende des deux faces, cadre du motif, symboles voisins, titre', async () => {
  const rows = ['.      .', '.oyo   .', '.      .', './o o\\ .'];
  const frame = `1 0 0 RG 1.5 w ${box(LEFT + SIDE, BOTTOM, 6 * SIDE, 4 * SIDE)}`;
  const drawn = await read(grid(rows) + frame + `0 G 0.4 w\n${FLAT.drawing}`, [...FLAT.words, ...numbers(rows, (r) => (r % 2 === 0 ? r + 1 : undefined)), { x: LEFT, y: BOTTOM + 4 * SIDE + 8, text: 'Leaf Lace' }]);
  assert.deepEqual(drawn, ['### Drawn chart: Leaf Lace',
    'Row 1 (RS): p1, *k1, ssk, yo, k1, yo, k2tog; rep from * to last st, p1',
    'Row 2 (WS): k1, *p6; rep from * to last st, k1',
    'Row 3 (RS): p1, *k3, yo, sk2p, yo; rep from * to last st, p1',
    'Row 4 (WS): k1, *p6; rep from * to last st, k1']);
});

test('contour en escalier, un rang sur deux : vrais numeros, crochet « Repeat », pas de maille', async () => {
  const legend = key([['.', 'k'], ['o', 'yo'], ['/', 'k2tog'], [' ', 'no stitch']]);
  const rows = ['__.o....', '_.o.....', '.o/ ....'];
  const [y, from, to] = [BOTTOM - 8, LEFT + 4 * SIDE, LEFT + 6 * SIDE];
  const hook = segment(from, y, to - from, 0) + segment(from, y, 0, 5) + segment(to, y, 0, 5);
  const drawn = await read(grid(rows) + legend.drawing + hook, [...legend.words, ...numbers(rows, (r) => 14 + 2 * r), { x: from, y: y - 12, text: 'Repeat', size: 8 }, { x: LEFT, y: 350, text: 'Chart B' }]);
  assert.deepEqual(drawn, ['### Drawn chart: Chart B',
    'Row 14 (RS): k2, *k2; rep from * to last 3 sts, k2tog, yo, k1',
    'Row 16 (RS): k2, *k2; rep from * to last 2 sts, k1, yo, k1',
    'Row 18 (RS): k2, *k2; rep from * to last st, yo, k1']);
});

test('symbole que la legende ne dit pas : a nommer ; sans legende, le sens habituel', async () => {
  const rows = ['      ', ' #  o/', '      ', '  o/  '];
  const odd = numbers(rows, (r) => (r % 2 === 0 ? r + 1 : undefined));
  const unnamed = await read(`${grid(rows)}${FLAT.drawing}`, [...FLAT.words, ...odd]);
  assert.match(unnamed[0] ?? '', /^### Chart symbols: S1 w[0-9a-f]+$/);
  assert.deepEqual(unnamed.slice(2), ['Row 1 (RS): k2, k2tog, yo, k2', 'Row 2 (WS): p6', 'Row 3 (RS): k2tog, yo, k2, [? S1], k1', 'Row 4 (WS): p6']);
  const plain = await read(grid(['      ', '. \\o  ', '      ', '  o/  ']), odd);
  assert.deepEqual(plain.slice(1), ['Row 1 (RS): k2, k2tog, yo, k2', 'Row 2 (WS): p6', 'Row 3 (RS): k2, yo, ssk, k1, p1', 'Row 4 (WS): p6']);
});

test('tableau de tailles : pas un diagramme', async () => {
  const rows = Array.from({ length: 5 }, () => '     ');
  const cells: Placed[] = rows.flatMap((row, r) => [...row].map((_, c) => ({ x: LEFT + c * SIDE + 2, y: BOTTOM + r * SIDE + 3, text: String(30 + 7 * r * c), size: 6 })));
  assert.deepEqual(await read(grid(rows), cells), []);
  assert.deepEqual(await read(grid(rows), []), [], 'grille vide');
});

test('police de symboles, legende a une autre page, diagramme tricote par le patron', async () => {
  const { text } = await pdfText(new Uint8Array(readFileSync(new URL('./pdf/feuille.pdf', import.meta.url))), 'Leaf');
  assert.match(text, /### Drawn chart: Leaf chart\n\nRow 1 \(RS\): p1, k4, ssk, yo, k3, yo, k2tog, k4, p1\n\nRow 2 \(WS\): k1, p15, k1\n/);
  assert.doesNotMatch(text, />|<|=-/, 'les symboles ne sont pas du texte');
  const { pattern, diagnostics } = readProse(text, 'en');
  assert.deepEqual(diagnostics, []);
  assert.ok(pattern);
  assert.deepEqual(assemble(pattern).fabrics.map((f) => [f.nodes.length, f.diagnostics.length]), [[17 * 74, 0]]);
});

test('lignes de legende', () => {
  const said: [string, ReturnType<typeof readCaption>][] = [
    ['k on RS; p on WS', { rs: 'k', ws: 'p' }], ['RS: knit; WS: purl', { rs: 'k', ws: 'p' }], ['Purl on right side, knit on wrong side', { rs: 'p', ws: 'k' }],
    ['m. end. sur l\'endroit, m. env. sur l\'envers', { rs: 'k', ws: 'p' }], ['yarn over (yo)', { rs: 'yo' }], ['Slip, slip, knit', { rs: 'ssk' }],
    ['sl 1, k2tog, psso', { rs: 'sk2p' }], ['sl 2 sts as if to k2tog, k1, pass 2 slipped sts over', { rs: 's2kp' }], ['[k1, p1, k1] in next st', { rs: 'kpk' }],
    ['sl 2 sts to cn, hold in back, k2, k2 from cn', { rs: '2/2RC' }], ['Sl 1 st to cn and hold in front, p1, k1 from cn', { rs: '1/1LPC' }],
    ['jeté', { rs: 'yo' }], ['no stitch', 'none'], ['pas de maille', 'none'], ['pattern repeat', 'frame'], ['p1, k2, ppso', undefined],
  ];
  for (const [text, want] of said) assert.deepEqual(readCaption(text), want, text);
});
