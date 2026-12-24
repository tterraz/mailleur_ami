// Patron ouvert depuis un PDF : scenario joue dans l'ordre.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawChart } from '../chart_maker.ts';
import { JACKET, makePdf } from '../pdf_maker.ts';
import { capture, choose, click, count, drop, enter, page, pick, text } from './harness.ts';

await enter();

const src = (): Promise<string> => page.eval('document.querySelector("#pdf iframe").src');
const shown = (id: string): Promise<boolean> => page.eval(`document.getElementById('${id}').offsetParent !== null`);

test('PDF depose : patron lu, sans rien envoyer', async () => {
  await drop('small_jacket.pdf', JACKET);
  assert.equal(await text('#title'), 'small jacket');
  assert.match(await text('#status'), /1 passage à traduire/);
  assert.match(await text('#check'), /61 rangs, de 0 à 21 m\. : comptes justes/);
  assert.match(await text('#check'), /p\. 1, erreur : à traduire : « Work 2 sts together/);
  assert.equal(await page.eval('performance.getEntriesByType("resource").filter((r) => /^http/.test(r.name)).length'), 0);
  await capture('pdf_patron');
});

test('une remarque montre sa page du PDF', async () => {
  await click('.diag', '30 mailles relevées');
  assert.match(await src(), /^blob:.*#page=2$/);
  assert.equal(await shown('pdf'), true);
  await capture('pdf_page');
});

test('passages laisses de cote : relus dans le texte d\'origine', async () => {
  await click('.phrases summary');
  await click('.phrases .words', 'Wrap your left shoe');
  assert.equal(await shown('pdf'), false);
  assert.match(await text('#text'), /Wrap your left shoe/);
});

test('taille et echantillon : relu, le PDF reste ouvert', async () => {
  await choose('sizes', 'XL');
  assert.match(await text('#check'), /79 rangs, de 0 à 33 m\./);
  assert.equal(await page.eval('document.getElementById("gauge").value'), '30');
  await page.eval('(() => { const g = document.getElementById("gauge"); g.value = "40"; g.dispatchEvent(new Event("change")); return null; })()');
  assert.match(await text('#check'), /105 rangs, de 0 à 33 m\./);
  assert.equal(await count('#pdf iframe'), 1);
});

test('un autre patron ferme le PDF', async () => {
  await drop('autre.txt', '# Autre\n\nCO 4 sts.\nRow 1: k to end.\n');
  assert.equal(await count('#pdf iframe'), 0);
  assert.equal(await shown('gauge'), false);
});

test('grosseur de fil : proposee si le patron en donne plusieurs, relu dans celle choisie', async () => {
  await drop('socks.txt', 'Weight: (Thin Weight)(Thick Weight)\nSize: (S, L)\nGauge: 30 sts (20 sts) = 10 cm\n### Leg\nCO (24, 32)(16, 20) sts and join in the round.\nWork 5 cm in stockinette.\n');
  assert.equal(await shown('variants'), true);
  assert.match(await text('#check'), /20 tours, 24 m\./);
  await choose('variants', 'Thick');
  assert.match(await text('#check'), /13 tours, 16 m\./);
  assert.equal(await page.eval('document.getElementById("variants").value'), '1');
  await drop('autre.txt', '# Autre\n\nCO 4 sts.\nRow 1: k to end.\n');
  assert.equal(await shown('variants'), false);
});

test('facon de faire : proposee si le patron en a une autre, gardee dans une autre taille et apres rechargement', async () => {
  const way = (label: string): Promise<null> => page.eval(`(() => { const s = document.querySelector('#ways select');
    s.value = [...s.options].find((o) => o.textContent === ${JSON.stringify(label)}).value; s.dispatchEvent(new Event('change')); return null; })()`);
  await drop('hem.txt', 'Sizes: Small (Large)\n### Hem\nCast on 9 (13) sts.\nWork 8 rows in stockinette.\n---\nFor a longer version:\nWork 20 rows in stockinette.\n---\nBind off.\n');
  assert.match(await text('#ways'), /^Hem texte principallonger version$/);
  assert.match(await text('#check'), /9 rangs, .*9 m\./);
  assert.match(await text('#check'), /« longer version » : autre façon de faire, au choix en haut de la page \(Hem\)/);
  await way('longer version');
  assert.match(await text('#check'), /21 rangs, .*9 m\./);
  await choose('sizes', 'Large');
  assert.match(await text('#check'), /21 rangs, .*13 m\./);
  await capture('pdf_facon');
  await page.reload();
  await enter();
  assert.match(await text('#check'), /21 rangs, .*13 m\./);
  assert.equal(await page.eval('document.querySelector("#ways select").value'), '1');
  await way('texte principal');
  assert.match(await text('#check'), /9 rangs, .*13 m\./);
  await drop('autre.txt', '# Autre\n\nCO 4 sts.\nRow 1: k to end.\n');
  assert.equal(await count('#ways select'), 0);
});

test('longueur au choix : demandee, gardee dans une autre taille et apres rechargement', async () => {
  const field = (value: string): Promise<null> => page.eval(`(() => { const i = document.querySelector('#ways input');
    i.value = ${JSON.stringify(value)}; i.dispatchEvent(new Event('change')); return null; })()`);
  const value = (): Promise<string> => page.eval('document.querySelector("#ways input").value');
  await drop('sleeve.txt', 'Sizes: S (M)\nGauge: 20 sts x 30 rows = 10 cm\n### Sleeve\nCast on 40 (44) sts and join in the round.\nKnit 10 rounds.\nWork even until 5 cm less than desired sleeve length.\nBind off.\n');
  assert.match(await text('#ways'), /^Longueur de manche\s+cm$/);
  assert.equal(await value(), '43');
  assert.match(await text('#check'), /longueur de manche : 43 cm, laissée au choix par le patron/);
  assert.match(await text('#check'), /115 tours/);
  await field('50');
  assert.match(await text('#check'), /longueur de manche : 50 cm, choisie/);
  await choose('sizes', 'M');
  assert.equal(await value(), '50');
  await capture('pdf_longueur');
  await page.reload();
  await enter();
  assert.equal(await value(), '50');
  await field('');
  assert.equal(await value(), '43');
  await drop('autre.txt', '# Autre\n\nCO 4 sts.\nRow 1: k to end.\n');
  assert.equal(await count('#ways input'), 0);
});

test('teintes : choisies pour les fils d\'un patron publie, gardees dans une autre taille et apres rechargement', async () => {
  await drop('scarf.txt', 'Sizes: S (M)\nGauge: 20 sts x 30 rows = 10 cm\nSCARF:\nWith CA, cast on 10 (14) sts.\nRow 1: With CA, knit.\nRow 2: With CB, purl.\nBind off.\n');
  assert.match(await text('#check'), /couleurs choisies par l'outil pour les fils du patron : CA, CB/);
  await pick('Changer la teinte du fil CB', '#336699');
  assert.match(await text('#check'), /fils du patron : CA(?!, )/);
  await choose('sizes', 'M');
  assert.match(await text('#check'), /14 m\./);
  assert.equal(await count('#chart rect[fill="#336699"]'), 28); // rang 2 et rabattage
  await page.reload();
  await enter();
  assert.equal(await count('#chart rect[fill="#336699"]'), 28);
  await capture('pdf_teintes');
  await drop('uni.txt', '# Uni\n\nCO 4 sts.\nRow 1: k to end.\n');
  await pick('Teinte du fil', '#aa5500');
  assert.equal(await count('#chart rect[fill="#aa5500"]'), 4);
  assert.equal(await count('.yarn'), 1);
});

test('diagramme en image : lu dans le navigateur, cite par les rangs', async () => {
  const chart = drawChart({ rows: ['........', '\\O...O/.', '........', './O..O\\.', '........'], captions: 2 });
  const rows = ['Instructions:', 'Cast on 12 sts.', ...[1, 2, 3, 4, 5].map((n) => `Row ${n}: K2, Row ${n}, K2.`), 'Bind off.'];
  await drop('lace_scarf.pdf', makePdf([rows.map((s, i) => ({ x: 40, y: 760 - 24 * i, text: s })), [{ x: 40, y: 700, text: 'Lace chart' }]], 600, 800,
    [undefined, { ...chart, x: 40, y: 400, w: 280, h: 280 }]));
  assert.match(await text('#status'), /tout est lu/);
  assert.match(await text('#check'), /6 rangs, de 0 à 12 m\. : comptes justes/);
  assert.match(await text('#text'), /Row 2: k2, p1, p2tog, yo, p2, yo, ssp, p1, k2/);
  await capture('pdf_diagramme');
});
