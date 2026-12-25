// Diagrammes dessines, en image dans le PDF (`src/pdf/drawn.ts`), et leur accord avec le texte (`prose_panel.ts`).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocument } from '../src/app/index.ts';
import type { PatternDocument } from '../src/app/index.ts';
import { bitmap } from '../src/pdf/bitmap.ts';
import { readDrawn } from '../src/pdf/drawn.ts';
import { comb } from '../src/pdf/grid.ts';
import { pdfText } from '../src/pdf/index.ts';
import type { Item } from '../src/model/index.ts';
import { itemsText } from '../src/text/index.ts';
import { differences, likeness, sameRow } from '../src/text/drawn_rows.ts';
import { drawChart } from './chart_maker.ts';
import type { ChartPicture } from './chart_maker.ts';
import { makePdf } from './pdf_maker.ts';

/** Rangs lus, de bas en haut ; « ?2 » : deux cases non reconnues. */
const drawn = (p: ChartPicture): string[] | undefined => {
  const { width, height, rgb } = drawChart(p);
  return readDrawn(bitmap(width, height, rgb, 3))?.rows.map((r) => `${r.side} ${r.items.map((i) => ('sign' in i ? `?${i.cells * i.times}` : itemsText([i as Item], 'en'))).join(', ')}`);
};
const errors = (d: PatternDocument): string[] => d.diagnostics.filter((x) => x.severity === 'error').map((x) => x.message);

test('symboles : chaque forme, a trois tailles de case', () => {
  for (const side of [20, 30, 47]) {
    assert.deepEqual(drawn({ side, rows: ['.o.o.o', 'O/.\\.V', 'nnA?..'] }),
      ['RS k2, ?1, sk2p, BO 2 sts', 'WS yo, p2tog, p1, ssp, p1, sl1', 'RS p1, k1, p1, k1, p1, k1'], `cases de ${side} pixels`);
  }
});

test('rangs : endroit de droite a gauche, envers de gauche a droite ; la legende dit si l\'envers s\'inverse', () => {
  const rows = ['o....', 'o.../', 'oo...'];
  const seen = ['RS k3, p2', 'WS k1, p3, p2tog', 'RS k4, p1'];
  assert.deepEqual(drawn({ rows }), seen);
  assert.deepEqual(drawn({ rows, captions: 2 }), seen, '« RS: Knit », « WS: Purl »');
  assert.deepEqual(drawn({ rows, captions: 1 }), ['RS k3, p2', 'WS p1, k3, k2tog', 'RS k4, p1'], '« Knit »');
  assert.deepEqual(drawn({ rows, numbers: 'right' }), ['RS k3, p2', 'RS k2tog, k3, p1', 'RS k4, p1'], 'en rond');
  // une double diminution n'a pas d'equivalent sur l'envers : pas devinee
  assert.deepEqual(drawn({ rows: ['....', '.A..', '....'] })?.[1], 'WS p1, ?1, p2');
});

test('croisements, jete double, motif encadre', () => {
  assert.deepEqual(drawn({ rows: ['..........', '..........', '.RRRRRR...', '..........', '...LLLLLLo', '..........', '..........'] })?.filter((r) => r.includes('/')),
    ['RS p1, 3/3 LC, k3', 'RS k3, 3/3 RC, k1']);
  assert.deepEqual(drawn({ rows: ['......', './22/.', '......'], numbers: 'right' })?.[1], 'RS k1, k2tog, [yo] 2 times, k2tog, k1');
  assert.deepEqual(drawn({ rows: ['.o..o..', '.......', '.O/.O/.'], frame: { from: 1, to: 4, top: 0, bottom: 3 } }),
    ['RS k1, k2tog, yo, *k1, k2tog, yo; rep from * to last st, k1', 'WS p to end', 'RS k2, p1, *k2, p1; rep from * to last st, k1']);
  // un cadre sur les rangs du haut seulement
  assert.deepEqual(drawn({ rows: ['.o..o..', '.......', '.O/.O/.'], frame: { from: 1, to: 4, top: 0, bottom: 2 } })?.[0], 'RS k1, k2tog, yo, k1, k2tog, yo, k1');
});

test('cases sans maille : foncees, ou grises si les rangs s\'enchainent alors', () => {
  const lace = ['RS yo, k1, yo', 'WS p3', 'RS yo, k3, yo', 'WS p5'];
  const rows = ['.....', 'O...O', '#...#', '#O.O#'];
  assert.deepEqual(drawn({ rows }), lace);
  assert.deepEqual(drawn({ rows: rows.map((r) => r.replace(/#/g, '%')) }), lace);
  assert.deepEqual(drawn({ rows: ['o...o', 'o%%%o', 'o...o'] })?.[1], 'WS k1, ?3, k1');
});

test('ce qui n\'est pas un diagramme : rien', () => {
  const noise = Uint8Array.from({ length: 300 * 300 * 3 }, (_, i) => (i * 7919 + (i >> 5) * 104729) % 256);
  assert.equal(readDrawn(bitmap(300, 300, noise, 3)), undefined);
  assert.equal(readDrawn(bitmap(300, 300, new Uint8Array(300 * 300 * 3).fill(255), 3)), undefined);
  assert.equal(drawn({ rows: ['.....', '.....', '.....'] }), undefined, 'tableau vide');
  assert.deepEqual(comb([3, 10, 40, 70, 77, 100, 160, 190]), [10, 40, 70, 100, 130, 160, 190]);
});

test('comparaison d\'un rang ecrit et d\'un rang dessine', () => {
  const [k, yo, dec] = [{ st: 'k' }, { st: 'yo' }, { st: 'ssk' }] as [Item, Item, Item];
  const chart: Item[] = [yo, { rep: [k, yo, dec], until: 1 }, k, yo];
  const wrong: Item[] = [yo, k, { rep: [yo, dec], until: 1 }, k, yo];
  assert.equal(sameRow([yo, k, yo, dec, k, yo], chart), true);
  assert.equal(sameRow(wrong, chart), true, 'motif tricote une fois');
  assert.equal(sameRow(wrong, chart, 2), false);
  assert.equal(sameRow('appear', chart), undefined);
  assert.deepEqual(differences([wrong, [k, k]], [chart, [k, yo, k]]), { once: [2], again: [1] });
  assert.equal(likeness([wrong, [k, k]], [chart, [k, yo, k]]), 0.5);
  assert.equal(likeness([wrong], [chart]), 0, 'un seul rang ne prouve rien');
});

const CHART: ChartPicture = { rows: ['........', '\\O...O/.', '........', './O..O\\.', '........'], captions: 2 };
const SCARF = ['Lace scarf', 'Instructions:', 'Cast on 12 sts.', 'Row 1 (RS): K2, Row 1, K2.', 'Row 2: K2, Row 2, K2.', 'Row 3: K2, Row 3, K2.', 'Row 4: K2, Row 4, K2.', 'Row 5: K2, Row 5, K2.', 'Bind off.'];
const open = async (lines: string[], p: ChartPicture, title: string): Promise<{ doc: PatternDocument; text: string; pages: number[] }> => {
  const pdf = makePdf([lines.map((text, i) => ({ x: 40, y: 760 - 24 * i, text })), [{ x: 40, y: 700, text: title }]], 600, 800,
    [undefined, { ...drawChart(p), x: 40, y: 400, w: 280, h: 280 }]);
  const { text, pages } = await pdfText(new Uint8Array(Buffer.from(pdf, 'latin1')), 'x');
  return { doc: openDocument('x.pdf', text, { pages }), text, pages };
};

test('PDF : un diagramme seulement dessine est cite par les rangs', async () => {
  const { doc, text, pages } = await open(SCARF, CHART, 'Lace chart');
  const lines = text.split('\n');
  const at = lines.indexOf('### Drawn chart: Lace chart');
  assert.ok(at > 0, text);
  assert.equal(pages[at], 2);
  assert.ok(lines.includes('Row 2 (WS): p1, p2tog, yo, p2, yo, ssp, p1'), text);
  assert.deepEqual(errors(doc), []);
  assert.deepEqual(doc.fabrics[0]?.rows.slice(0, 5).map((r) => r.count), [12, 12, 12, 12, 12]);
  assert.equal(doc.fabrics.length, 1);
});

test('PDF : texte et dessin rapproches ; texte garde s\'ils different, dessin pris si le texte ne se lit pas', async () => {
  const chart = (second: string): string[] => [...SCARF, 'Written Instructions for Chart 1:', 'Row 1: K8', `Row 2: ${second}`, 'Row 3: K8', 'Row 4: SSP, YO, P3, YO, P2tog, P1', 'Row 5: K8'];
  const same = await open(chart('P1, P2tog, YO, P2, YO, SSP, P1'), CHART, 'Lace chart');
  assert.deepEqual(errors(same.doc), []);
  assert.ok(!same.doc.reading.some((x) => x.code === 'drawn'));
  const other = await open(chart('P2, P2tog, YO, YO, SSP, P2'), CHART, 'Lace chart');
  assert.match(other.doc.reading.find((x) => x.code === 'drawn')?.message ?? '', /rang 2 : le dessin et le texte diffèrent ; texte gardé/);
  const odd = await open(chart('P1, wobble twice, P1'), CHART, 'Lace chart');
  assert.deepEqual(errors(odd.doc), []);
  assert.match(odd.doc.reading.find((x) => x.code === 'drawn')?.message ?? '', /rang 2 .*non compris : pris dans le dessin/);
});

test('PDF : diagramme que rien ne cite, une seule ligne laissee de cote ; en francais', async () => {
  const { doc, text } = await open(['Petite echarpe', 'Monter 8 m.', 'Rang 1 (end.) : end.', 'Rang 2 : env.', 'Voir le diagramme page 2.', 'Rabattre toutes les mailles.'], CHART, 'Diagramme');
  assert.match(text, /### Diagramme dessiné : Diagramme\n\nRang 1 \(end\.\) : /);
  assert.equal(doc.skipped?.filter((x) => /Diagramme dessiné|^Rang/.test(x.phrase)).length, 1);
  assert.equal(doc.fabrics.length, 1);
});
