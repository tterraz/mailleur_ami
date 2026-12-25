// Symboles qu'un diagramme en image emploie et que l'outil ne connait pas (`src/text/symbols.ts`).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocument, reopen, sourceId } from '../src/app/index.ts';
import type { PatternDocument } from '../src/app/index.ts';
import { bitmap } from '../src/pdf/bitmap.ts';
import { readDrawn } from '../src/pdf/drawn.ts';
import { drawnText, pdfText } from '../src/pdf/extract.ts';
import { GRAIN, SymbolNames, chartSymbols, sameSign, symbolMeaning, symbolPhrase, withSymbols, writeSign } from '../src/text/index.ts';
import type { Phrase } from '../src/text/index.ts';
import { drawChart } from './chart_maker.ts';
import type { ChartPicture } from './chart_maker.ts';
import { makePdf } from './pdf_maker.ts';

const errors = (d: PatternDocument): string[] => d.diagnostics.filter((x) => x.severity === 'error').map((x) => x.message);
const signs = (p: ChartPicture): string[] => {
  const { width, height, rgb } = drawChart(p);
  return readDrawn(bitmap(width, height, rgb, 3))?.rows.flatMap((r) => r.items.flatMap((i) => ('sign' in i ? [i.sign] : []))) ?? [];
};
/** Croix en colonnes 2 et 6, deux jetes : la croix diminue. */
const CHART: ChartPicture = { rows: ['........', '.?O..O?.', '........', '.?O..O?.', '........'], captions: 2 };
const SCARF = ['Lace scarf', 'Instructions:', 'Cast on 12 sts.', ...[1, 2, 3, 4, 5].map((n) => `Row ${n}${n === 1 ? ' (RS)' : ''}: K2, Row ${n}, K2.`), 'Bind off.'];
const open = async (p: ChartPicture, phrases: Phrase[] = []): Promise<PatternDocument> => {
  const pdf = makePdf([SCARF.map((text, i) => ({ x: 40, y: 760 - 24 * i, text })), [{ x: 40, y: 700, text: 'Lace chart' }]], 600, 800,
    [undefined, { ...drawChart(p), x: 40, y: 400, w: 280, h: 280 }]);
  const { text, pages } = await pdfText(new Uint8Array(Buffer.from(pdf, 'latin1')), 'x');
  return openDocument('x.pdf', text, { pages, phrases });
};

test('meme symbole a toutes les tailles ; des symboles differents ne se confondent pas', () => {
  const crosses = [20, 24, 30, 47, 60].flatMap((side) => signs({ side, rows: ['....o', '.?.O.', '..?..'], numbers: 'right' }));
  assert.equal(crosses.length, 10);
  for (const s of crosses) assert.ok(sameSign(s, crosses[0] as string));
  // fleche et croisement sans equivalent sur l'envers : dessins gardes
  const [arrow] = signs({ rows: ['....', '.A..', '....'] });
  const [cable] = signs({ rows: ['........', 'RRRRRR..', '........'] });
  assert.ok(arrow && cable);
  const draw = (on: (x: number, y: number) => boolean): string => writeSign(false, 1, new Set(Array.from({ length: GRAIN * GRAIN }, (_, i) => i).filter((i) => on(i % GRAIN, Math.floor(i / GRAIN)))));
  const slash = draw((x, y) => x + y === 11 && x > 1 && x < 10);
  const dotted = draw((x, y) => (x + y === 11 && x > 1 && x < 10) || (x > 7 && x < 10 && y > 7 && y < 10));
  const triangle = (filled: boolean): string => draw((x, y) => y > 0 && y < 11 && (filled ? 2 * Math.abs(x - 5.5) <= y : Math.abs(2 * Math.abs(x - 5.5) - y) < 2 || y === 10 && 2 * Math.abs(x - 5.5) <= y));
  assert.equal(sameSign(triangle(true), triangle(false)), false, 'plein et vide');
  assert.equal(sameSign(slash, dotted), false, 'point ajoute');
  for (const [a, b] of [[arrow, crosses[0]], [cable, arrow]] as [string, string][]) assert.equal(sameSign(a, b), false);
});

test('texte du PDF : symboles nommes, un seul nom par dessin ; motif repete garde', () => {
  const names = new SymbolNames();
  const { width, height, rgb } = drawChart({ rows: ['.......', '..o....', '.?..?..'], frame: { from: 1, to: 4, top: 0, bottom: 3 }, numbers: 'right' });
  const row = readDrawn(bitmap(width, height, rgb, 3))?.rows[0];
  assert.equal(drawnText(row?.items ?? [], names, 'en'), 'k2, [? S1], *k2, [? S1]; rep from * to last st, k1');
  assert.match(names.line('fr') ?? '', /^### Symboles des diagrammes : S1 w[0-9a-f]{36}$/);
});

test('sens donne une fois : patron relu juste, sans changer le texte ni l\'ouvrage', async () => {
  const doc = await open(CHART);
  const [cross, ...others] = chartSymbols(doc.source);
  assert.ok(cross);
  assert.deepEqual([others.length, cross.cells, cross.uses], [0, 1, 4]);
  assert.ok(errors(doc).length > 0);
  const told = symbolPhrase('en', cross.sign, 'k2tog');
  const next = reopen(doc, { phrases: [told] });
  assert.deepEqual(errors(next), []);
  assert.deepEqual(next.fabrics[0]?.rows.slice(0, 5).map((r) => r.count), [12, 12, 12, 12, 12]);
  assert.deepEqual([next.source, next.id], [doc.source, sourceId(doc.source)]);
  // retenu pour un autre patron, meme dessine plus gros
  assert.deepEqual(errors(await open({ ...CHART, side: 44 }, [told])), []);
});

test('envers, pas de maille, symbole sans equivalent sur l\'envers', () => {
  const sign = 'w' + 'f00'.repeat(12);
  const text = (row: string): string => `### Chart symbols: S1 ${sign}\n\nRow 1 (RS): ${row}`;
  const read = (row: string, st?: string): string => withSymbols(text(row), st === undefined ? [] : [symbolPhrase('en', sign, st)], 'en').split('): ')[1] as string;
  assert.equal(read('k1, [? S1 x3], p1'), 'k1, [? 3], p1');
  assert.equal(read('k1, [? S1 x3], p1', 'ktbl'), 'k1, k3 tbl, p1');
  assert.equal(read('k1, [? S1 WS], p1', 'ssk'), 'k1, ssp, p1');
  assert.equal(read('k1, [? S1 WS], p1', 'sk2p'), 'k1, [? 1], p1');
  assert.equal(read('[? S1], k1, [? S1], p1, [? S1]', ''), 'k1, p1');
  assert.equal(withSymbols(text('k1'), [], 'en').split('\n').length, 3, 'memes numeros de ligne');
  assert.equal(withSymbols('Row 1: [? 4]', [], 'en'), 'Row 1: [? 4]', 'ancien texte');
});

test('un sens change remplace le precedent', () => {
  const sign = 'w' + 'f00'.repeat(12);
  const first = symbolPhrase('en', sign, 'ssk');
  const second = symbolPhrase('fr', sign, 'k2tog', first);
  assert.equal(second.source, first.source);
  assert.equal(symbolMeaning([second], sign)?.text, 'k2tog');
  assert.equal(symbolMeaning([{ lang: 'en', source: 'Knit.', text: 'k' }], sign), undefined);
});
