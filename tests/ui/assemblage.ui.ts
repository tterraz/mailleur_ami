// Pieces qui partent d'une autre piece et assemblages : scenario joue dans l'ordre, sur la meme page.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { capture, choose, click, count, drop, enter, page, sample, text } from './harness.ts';

await enter();

test('chaussette a talon rapporte : le talon part du pied, comptes justes', async () => {
  await sample('chaussette_talon_rapporte');
  assert.match(await text('#check'), /comptes justes/);
  await capture('pied');
  await choose('pieces', 'talon');
  await capture('talon');
  await click('#text span', '8 m. au-dessus du fil');
  assert.equal(await text('#selection'), 'Départ : 8 mailles');
  assert.equal(await text('#text .on'), '8 m. au-dessus du fil de récupération de « pied »');
});

test('cliquer un assemblage ne change ni la piece ni le diagramme', async () => {
  const before = await count('#chart .canvas *');
  await click('#text span', '5 m. de l\'aiguille');
  assert.equal(await count('#chart .canvas *'), before);
});

test('assemblage faux : montre dans le controle, et le texte y va', async () => {
  await drop('faux.txt', '# Faux\n\n## a\n\nCO 6 sts.\nRow 1: k to end.\n\n## b\n\nCO 8 sts.\nRow 1: k to end.\n\nGraft: 6 sts from needle of "a"; 8 sts from needle of "b".\n');
  assert.equal(await count('.diag'), 1);
  await click('.diag', 'autant');
  assert.match(await text('#text .line.current'), /^Graft/);
});

test('piece partie d\'une piece fausse : les deux erreurs sont montrees', async () => {
  await drop('suite.txt', '# Suite\n\n## a\n\nCO 6 sts.\nRow 1: k7.\n\n## b\n\nStart: 6 sts from needle of "a".\nRow 1: k to end.\n');
  assert.equal(await count('.diag'), 2);
  assert.equal(await page.eval('document.querySelectorAll("#pieces option").length'), 2);
});
