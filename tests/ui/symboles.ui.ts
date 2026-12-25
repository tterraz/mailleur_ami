// Symboles inconnus d'un diagramme en image : leur sens est donne une fois. Scenario joue dans l'ordre.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawChart } from '../chart_maker.ts';
import { makePdf } from '../pdf_maker.ts';
import { capture, click, count, drop, enter, page, text } from './harness.ts';

const SCARF = ['Lace scarf', 'Instructions:', 'Cast on 12 sts.', ...[1, 2, 3].map((n) => `Row ${n}${n === 1 ? ' (RS)' : ''}: K2, Row ${n}, K2.`), 'Bind off.'];
const pdf = (side: number): string => makePdf([SCARF.map((t, i) => ({ x: 40, y: 760 - 24 * i, text: t })), [{ x: 40, y: 700, text: 'Lace chart' }]], 600, 800,
  [undefined, { ...drawChart({ side, rows: ['........', '........', '.?O..O?.'], captions: 2 }), x: 40, y: 400, w: 280, h: 280 }]);
const mean = (id: string): Promise<null> => page.eval(`(document.querySelector('#symbols-list select').value = ${JSON.stringify(id)}, null)`);

test('symbole inconnu : son dessin est montre, son sens rend le patron juste', async () => {
  await enter();
  await drop('scarf.pdf', pdf(30));
  assert.match(await text('#check'), /1 symbole de diagramme/);
  assert.ok(await count('#check .bad') > 0);
  await click('#check .act', 'Symboles…');
  assert.equal(await count('#symbols-list svg'), 1);
  assert.match(await text('#symbols-list'), /2 fois/);
  await mean('k2tog');
  await capture('symboles');
  await click('#symbols-ok');
  assert.match(await text('#status'), /Symboles retenus ; plus rien à traduire/);
  assert.equal(await count('#check .bad'), 0);
  assert.match(await text('#check'), /12 m\. : comptes justes/);
});

test('retenu pour un autre patron, puis change', async () => {
  await drop('autre.pdf', pdf(42));
  assert.equal(await count('#check .bad'), 0);
  await click('#check .act', 'Symboles…');
  assert.equal(await page.eval('document.querySelector("#symbols-list select").value'), 'k2tog');
  await mean('?');
  await click('#symbols-ok');
  assert.ok(await count('#check .bad') > 0);
  assert.equal(await page.eval('JSON.parse(localStorage.getItem("mailleur-ami.traductions")).phrases.length'), 0);
});
