import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocument } from '../src/app/index.ts';
import { backChart, chartSvg, layoutChart } from '../src/chart/index.ts';
import type { Chart } from '../src/chart/index.ts';
import { knitPattern } from '../src/model/index.ts';
import type { Fabric, Pattern } from '../src/model/index.ts';
import { readText } from '../src/text/index.ts';
import { knit } from './outils.ts';

const GLYPH: Record<string, string> = {
  '2/2LC': '?', k: '.', p: '-', yo: 'o', k2tog: '/', ssk: '\\', sl: 'v', 'sl-wyif': 'w', bo: '#', kfb: 'Y', m1l: 'L', m1r: 'R',
};

/** Grille en texte, rang du haut en premier : X pas de maille, _ en attente, = suite d'une figure large. */
function grid(c: Chart): string[] {
  return [...c.rows].reverse().map((r) => r.cells.map((x) => (x.kind === 'none' ? 'X' : x.kind === 'idle' ? '_'
    : x.part > 0 ? '=' : (GLYPH[x.symbol] ?? '?'))).join(''));
}

function chartOf(text: string): Chart {
  const r = readText(text, 'en');
  assert.ok(r.pattern, JSON.stringify(r.diagnostics));
  const f = knitPattern(r.pattern)[0] as Fabric;
  assert.deepEqual(f.diagnostics, []);
  return layoutChart(f);
}

test('côtes 2/2 : rangs envers vus de l\'endroit, côtes alignées, cadre du motif', () => {
  const c = layoutChart(knit('justes', 'cotes_2_2.json'));
  assert.equal(c.width, 24);
  const g = grid(c);
  assert.equal(g.length, 10);
  assert.ok(g.every((r) => r === '--..'.repeat(6)), g.join('\n'));
  assert.deepEqual(c.frames, [{ x0: 20, x1: 23, r0: 0, r1: 9 }]);
});

test('plumes et éventail : 18 cases par motif, sans case vide', () => {
  const c = layoutChart(knit('justes', 'plumes_eventail.json'));
  assert.equal(c.width, 36);
  const g = grid(c);
  assert.ok(g.every((r) => !r.includes('X')));
  assert.equal(g.at(-3), '///.o.o.o.o.o.o///'.repeat(2));
  assert.equal(g.at(-4), '-'.repeat(36)); // rang 4 a l'endroit sur l'envers : cote mousse
  assert.deepEqual(c.frames, [{ x0: 18, x1: 35, r0: 0, r1: 11 }]);
});

test('point de riz : damier, rangs envers vus de l\'endroit', () => {
  const c = chartOf('# t\n\nCO 7 sts.\nRow 1 (RS): *k1, p1; rep from * to last st, k1.\n'
    + 'Row 2 (WS): *k1, p1; rep from * to last st, k1.\nRep rows 1-2 once more.\n');
  assert.deepEqual(grid(c), ['-.-.-.-', '.-.-.-.', '-.-.-.-', '.-.-.-.']);
});

test('dentelle « yo, k2tog » : colonnes droites', () => {
  const c = chartOf('# t\n\nCO 7 sts.\nRow 1 (RS): k1, *yo, k2tog; rep from * to end.\nRow 2 (WS): p to end.\n'
    + 'Row 3 (RS): k to end.\n');
  assert.equal(c.width, 7);
  assert.deepEqual(grid(c), ['.......', '.......', '/o/o/o.']);
});

test('diminution et augmentation : cases « pas de maille » au-dessus et au-dessous', () => {
  const dec = chartOf('# t\n\nCO 6 sts.\nRow 1 (RS): k2tog, k to end.\nRow 2 (WS): p to end.\n');
  assert.deepEqual(grid(dec), ['.....X', '..../X']);
  const inc = chartOf('# t\n\nCO 4 sts.\nRow 1 (RS): k to end.\nRow 2 (WS): p to end.\nRow 3 (RS): k2, M1L, k2.\n'
    + 'Row 4 (WS): p to end.\n');
  assert.equal(inc.width, 5);
  assert.deepEqual(grid(inc), ['.....', '..L..', '..X..', '..X..']);
});

test('torsade sur quatre cases, rangs raccourcis en attente, rabattage', () => {
  const t = layoutChart(knit('justes', 'torsade.json'));
  const cable = t.rows[0]?.cells.find((x) => x.kind === 'stitch' && x.span > 1);
  assert.equal(cable?.kind === 'stitch' ? cable.span : 0, 4);
  assert.deepEqual(grid(t).slice(-3), ['----....----', '----....----', '----?===----']);
  assert.equal(t.symbols.includes('2/2LC'), true);
  const e = layoutChart(knit('justes', 'empiecement_allemand.json'));
  assert.deepEqual(grid(e).slice(-3), ['________..............________', '________.....vv.......________',
    'vvvvvvvv..............________']);
  const s = layoutChart(knit('justes', 'chale_triangle.json'));
  assert.equal(grid(s)[0], '#'.repeat(13));
});

test('jacquard : couleur du fil dans chaque case', () => {
  const c = layoutChart(knit('justes', 'jacquard_mosaique.json'));
  const yarns = c.rows.map((r) => r.cells.map((x) => (x.kind === 'stitch' ? x.yarn ?? '?' : ' ')).join(''));
  // Rang 1 jacquard ; rang 2 mosaique : les mailles glissees gardent le fil A du rang d'en dessous.
  assert.deepEqual(yarns, ['BABABABA', 'BABABABA']);
  assert.deepEqual(grid(c), ['.v.v.v.v', '........']);
});

test('diagramme arrêté avant le rang en erreur', () => {
  const f = knit('faux', 'manque.json');
  const c = layoutChart(f);
  assert.equal(c.rows.length, f.rows.filter((r) => r.needle).length);
  assert.ok(c.rows.length < f.rows.length);
});

test('SVG : numéros de rangs, légende, cases grises', () => {
  const c = chartOf('# t\n\nCO 6 sts.\nRow 1 (RS): k2tog, k to end.\nRow 2 (WS): p to end.\n');
  const svg = chartSvg(c, { lang: 'fr', title: 'Essai' });
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.match(svg, />Essai</);
  assert.match(svg, /text-anchor="start" font-family="sans-serif">1</); // rang endroit : numéro à droite
  assert.match(svg, /text-anchor="end" font-family="sans-serif">2</); // rang envers : à gauche
  assert.match(svg, />pas de maille</);
  assert.match(svg, />2 mailles ensemble à l'endroit sur l'endroit, 2 mailles ensemble à l'envers sur l'envers</);
  assert.match(chartSvg(c, { lang: 'en' }), />no stitch</);
});

test('cadres : une suite de petits cadres decales n\'est pas dessinee', () => {
  const chart = (rows: string[]): ReturnType<typeof layoutChart> => {
    const d = openDocument('x.txt', `# X\n\nCO 24 sts.\n${rows.map((r, i) => `Row ${i + 1}: ${r}`).join('\n')}\n`);
    assert.deepEqual(d.diagnostics.filter((x) => x.severity === 'error'), []);
    return d.charts[0] as ReturnType<typeof layoutChart>;
  };
  const wide = '*k4, p4; rep from * to end.';
  const thin = '*k1, p2; rep from * to end.';
  const mid = '*k3, p3; rep from * to end.';
  assert.equal(chart([wide, thin, mid, wide, thin]).frames.length, 0);
  assert.equal(chart([wide, thin]).frames.length, 2, 'deux seulement : gardes');
  assert.deepEqual(chart([wide, wide, wide, wide, thin, mid]).frames.map((x) => [x.r0, x.r1]), [[0, 3], [4, 4], [5, 5]]);
});

// ----- Marqueurs -----

test('marqueurs : un trait entre leurs mailles, qui suit les augmentations ; legende ; dos en miroir', () => {
  const written = `# Essai

Monter 8 m.
Rang 1 (end.) : 3 m. end., placer 1 marqueur, m. end. jusqu'à la fin.
Rang 2 (env.) : m. env. jusqu'à la fin.
Rang 3 (end.) : m. end. jusqu'au marqueur, 1 augm. d., glisser le marqueur, m. end. jusqu'à la fin.
Rang 4 (env.) : m. env. jusqu'au marqueur, enlever le marqueur, m. env. jusqu'à la fin.
`;
  const { pattern, diagnostics } = readText(written, 'fr');
  assert.deepEqual(diagnostics, []);
  const [f] = knitPattern(pattern as Pattern) as [Fabric];
  assert.deepEqual(f.diagnostics, []);
  assert.deepEqual(f.rows.map((r) => r.marks), [[3], [3], [4], undefined]);
  const chart = layoutChart(f);
  assert.equal(chart.width, 9);
  // trois mailles a droite du marqueur, puis quatre : toujours cinq a sa gauche
  assert.deepEqual(chart.rows.map((r) => r.marks), [[5], [5], [5], undefined]);
  const svg = chartSvg(chart, { cell: 10 });
  assert.equal(svg.match(/stroke="#0b7a75"/g)?.length, 2, 'un trait, un dans la legende');
  assert.match(svg, />marqueur</);
  assert.doesNotMatch(chartSvg(chart, { numbers: false, legend: false }), /<text/);
  assert.deepEqual(backChart(chart).rows[0]?.marks, [4]);
});
