// Diagrammes en traces : un petit PDF invente, dessine avec les operateurs du format.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pdfText } from '../src/pdf/index.ts';

const TINTS: Record<string, string> = { b: '0.1 0.2 0.5', o: '0.9 0.5 0.1', w: '1 1 1' };

interface Label {
  x: number;
  y: number;
  text: string;
}

const [LEFT, BOTTOM, W, H] = [200, 200, 20, 15];

const tile = (x: number, y: number, tint: string): string => `${TINTS[tint]} rg ${x} ${y} ${W} ${H} re f\n`;
/** Coche : deux traits, au milieu d'une case. */
const tick = (x: number, y: number): string => `0 0 0 RG 1.5 w ${x + 5} ${y + 9} m ${x + 14} ${y + 3} l S ${x + 14} ${y + 3} m ${x + 14} ${y + 13} l S\n`;

/** Cases de haut en bas ; « . » : pas de case ; majuscule : case cochee. */
function cells(rows: readonly string[]): string {
  let out = '';
  rows.forEach((row, i) => [...row].forEach((c, k) => {
    if (c === '.') return;
    const [x, y] = [LEFT + k * W, BOTTOM + (rows.length - 1 - i) * H];
    out += tile(x, y, c.toLowerCase());
    if (c !== c.toLowerCase()) out += tick(x, y);
    out += `1 1 1 RG 0.5 w ${x} ${y} m ${x + W} ${y} l S ${x} ${y} m ${x} ${y + H} l S\n`; // traits de la grille
  }));
  return out;
}

const right = (rows: number, columns: number, which: (n: number) => boolean = () => true): Label[] => Array.from({ length: rows }, (_, k) => k + 1).filter(which)
  .map((n) => ({ x: LEFT + columns * W + 5, y: BOTTOM + (n - 1) * H + 4, text: String(n) }));

async function lines(drawing: string, labels: readonly Label[]): Promise<string[]> {
  const words: Label[] = [{ x: 60, y: 740, text: 'Follow the chart below for the border.' }, ...labels];
  const body = drawing + words.map((l) => `0 0 0 rg BT /F1 8 Tf ${l.x} ${l.y} Td (${l.text}) Tj ET\n`).join('');
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Count 1 /Kids [4 0 R] >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Contents 5 0 R /Resources << /Font << /F1 3 0 R >> >> >>', `<< /Length ${body.length} >>\nstream\n${body}\nendstream`];
  let pdf = '%PDF-1.4\n';
  const at = objects.map((o, i) => {
    const start = pdf.length;
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return `${String(start).padStart(10, '0')} 00000 n \n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 6\n0000000000 65535 f \n${at.join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  const { text } = await pdfText(new TextEncoder().encode(pdf), 'x');
  const all = text.split('\n').filter((l) => l !== '');
  const from = all.findIndex((l) => l.startsWith('### Chart') || l.startsWith('### Drawn'));
  return from < 0 ? [] : all.slice(from);
}

const LEGEND = tile(60, 300, 'b') + tile(60, 280, 'o') + tile(60, 260, 'o') + tick(60, 260);
const NAMES: Label[] = [{ x: 84, y: 304, text: 'MC' }, { x: 84, y: 284, text: 'CC' }, { x: 84, y: 264, text: 'RLI' }];

test('jacquard en traces, en rond : fils et symbole de la legende, cases absentes, titre', async () => {
  assert.deepEqual(await lines(cells(['oboob', 'Oobob', '.oboo', '.bbbb']) + LEGEND, [...right(4, 5), ...NAMES, { x: 230, y: 180, text: 'Border chart' }]), [
    '### Chart colours: C1 #1a3380 (MC), C2 #e6801a (CC)',
    '### Drawn chart: Border chart',
    'Row 1 (RS): k4 in C1',
    'Row 2 (RS): k2 in C2, k1 in C1, k1 in C2',
    'Row 3 (RS): k1 in C1, k1 in C2, k1 in C1, k1 in C2, RLI in C2',
    'Row 4 (RS): k1 in C1, k2 in C2, k1 in C1, k1 in C2',
  ]);
});

test('a plat : impairs a droite, pairs a gauche ; sans legende, pas de noms', async () => {
  const left = [2, 4].map((n): Label => ({ x: LEFT - 12, y: BOTTOM + (n - 1) * H + 4, text: String(n) }));
  const drawn = await lines(cells(['bbo', 'obb', 'bbo', 'obb']), [...right(4, 3, (n) => n % 2 === 1), ...left]);
  assert.deepEqual(drawn, ['### Chart colours: C1 #1a3380, C2 #e6801a', '### Drawn chart: chart 1',
    'Row 1 (RS): k2 in C1, k1 in C2', 'Row 2 (WS): p2 in C1, p1 in C2', 'Row 3 (RS): k2 in C1, k1 in C2', 'Row 4 (WS): p2 in C1, p1 in C2']);
});

test('cases blanches : un fil, ou pas de maille si les rangs ne s\'enchainent qu\'ainsi', async () => {
  const yarn = await lines(cells(['wbw', 'bwb', 'wbw', 'bwb']), right(4, 3));
  assert.equal(yarn[2], 'Row 1 (RS): k1 in C1, k1 in C2, k1 in C1');
  const none = await lines(cells(['Oobo', 'wobo', 'wbob', 'wobo']) + LEGEND, [...right(4, 4), ...NAMES]);
  assert.deepEqual(none.slice(2), ['Row 1 (RS): k1 in C1, k1 in C2, k1 in C1', 'Row 2 (RS): k1 in C2, k1 in C1, k1 in C2', 'Row 3 (RS): k1 in C1, k1 in C2, k1 in C1',
    'Row 4 (RS): k1 in C1, k1 in C2, k1 in C1, RLI in C1']);
});

test('symbole absent de la legende : laisse a nommer', async () => {
  const drawn = await lines(cells(['obob', 'bObo', 'obob', 'bobo']), right(4, 4));
  assert.match(drawn[1] ?? '', /^### Chart symbols: S1 w[0-9a-f]+$/);
  assert.equal(drawn[5], 'Row 3 (RS): k1 in C1, k1 in C2, [? S1], k1 in C2');
});

test('tableau colore sans numeros de rangs, ou avec du texte dans ses cases : pas un diagramme', async () => {
  assert.deepEqual(await lines(cells(['bob', 'obo', 'bob', 'obo']), []), []);
  assert.deepEqual(await lines(cells(['bob', 'obo', 'bob', 'obo']), [...right(4, 3), { x: LEFT + 5, y: BOTTOM + 4, text: 'S' }]), []);
});
