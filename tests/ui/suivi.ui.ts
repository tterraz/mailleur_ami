// Suivre un patron en tricotant : scenario joue dans l'ordre, sur la meme page.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { capture, cell, choose, click, count, drop, enter, key, page, sample, text } from './harness.ts';

await sample('plumes_eventail');

const now = async (): Promise<string> => (await text('#now .where')).replace(/\s+/g, ' ');
const [UP, DOWN, SPACE] = ['\uE013', '\uE015', ' '];

test('entrer dans le suivi : depart, puis premier rang', async () => {
  await click('#follow-toggle');
  assert.match(await now(), /^Départ/);
  assert.match(await text('#now .instructions'), /Monter 36 m\./);
  await click('#row-done');
  assert.match(await now(), /Rang 1sur 12sur l'endroit/);
  assert.equal(await text('#now .turn'), '1re fois sur 3, rang 1 sur 4 du motif');
  assert.equal(await count('.overlay .now'), 1);
});

test('clavier : avancer, revenir ; aucune modification', async () => {
  await page.eval('(document.activeElement.blur(), null)');
  await key(SPACE);
  await key(UP);
  assert.match(await now(), /Rang 3sur/);
  assert.match(await text('#after'), /Ensuite, rang 4 : m\. end\. jusqu'à la fin/);
  await key(DOWN);
  assert.match(await now(), /Rang 2sur/);
  await key('\uE017'); // Suppr
  await key(UP);
  assert.match(await now(), /Rang 3sur 12/);
});

test('dans le rang : toucher une maille marque ou l\'on en est', async () => {
  await page.press(await cell(4, 3));
  assert.match(await text('#now .within'), /^4 points faits sur 36, répétition 1 › 1$/);
  assert.equal(await text('#now .here'), '1 m. end.', 'point suivant');
  assert.equal(await count('.overlay .made'), 2);
  await capture('suivi');
  await key(DOWN);
  assert.match(await now(), /Rang 3sur/);
  assert.equal(await count('#now .within'), 0);
});

test('reperes : annonces, montres a leur rang, retires', async () => {
  await page.eval(`(() => { document.getElementById('mark-row').value = '5'; document.getElementById('mark-text').value = 'changer de fil';
    document.getElementById('mark-form').requestSubmit(); return null; })()`);
  assert.match(await text('#after'), /Repère au rang 5 : changer de fil/);
  await key(UP);
  await key(UP);
  assert.equal(await text('#now .remind'), 'changer de fil');
  await key(UP);
  assert.equal(await count('.mark.past'), 1);
});

test('reprendre a un autre rang, choisi sur le diagramme', async () => {
  await page.press(await cell(3, 9));
  assert.equal(await text('#row-jump'), 'Reprendre au rang 9');
  await click('#row-jump');
  assert.match(await now(), /Rang 9sur/);
  assert.equal(await count('#row-jump'), 0);
});

test('page rouverte : suivi repris au meme rang', async () => {
  await page.reload();
  await enter();
  assert.match(await now(), /Rang 9sur/);
  assert.equal(await count('.mark'), 1);
  await click('.mark .act');
  assert.equal(await count('.mark'), 0);
});

test('tablette debout : rang et boutons visibles sans defiler', async () => {
  await page.resize(800, 1180);
  await capture('suivi_tablette');
  assert.ok(await page.eval<boolean>(`(() => { const b = document.getElementById('row-done').getBoundingClientRect(); const c = document.getElementById('chart').getBoundingClientRect();
    return b.bottom <= innerHeight && c.bottom <= b.top && c.height > 300 && document.documentElement.scrollHeight <= innerHeight; })()`));
  await page.resize(1500, 830);
});

test('derniere piece, dernier rang : fini ; quitter rend l\'edition', async () => {
  await page.eval('(() => { const g = document.getElementById("row-goto"); g.value = "12"; g.dispatchEvent(new Event("change")); return null; })()');
  await click('#row-done');
  assert.match(await now(), /Pièce finie/);
  assert.equal(await page.eval('document.getElementById("row-done").disabled'), true);
  await click('#follow-toggle');
  assert.equal(await page.eval('document.getElementById("follow").hidden'), true);
  assert.equal(await count('.overlay rect'), 0);
});

test('plusieurs pieces : avancement separe, assemblage a la fin', async () => {
  await sample('gilet_steek');
  await click('#follow-toggle');
  await click('#row-done');
  await choose('pieces', 'bande droite');
  assert.match(await now(), /^Départ/);
  await choose('pieces', 'corps');
  assert.match(await now(), /Tour 1sur/);
  await click('#follow-text');
  assert.match(await text('#text .line.now'), /^Tours? 1/);
  assert.equal(await text('#follow-text'), 'Cacher le patron écrit');
  // un rang en rond commence a droite : ce cote est en vue
  assert.ok(await page.eval<boolean>('((c) => c.scrollLeft + c.clientWidth >= c.scrollWidth - 40)(document.getElementById("chart"))'));
  await capture('suivi_texte');
  await click('#follow-toggle');
});

test('rang non compris : dit pendant le suivi', async () => {
  await drop('flou.txt', '# Flou\n\nCO 4 sts.\nRow 1: frob 3.\nRow 2: p to end.\n');
  await click('#follow-toggle');
  assert.match(await text('#now'), /Patron incomplet/);
  await click('#row-done');
  assert.match(await text('#now'), /Instructions non comprises/);
  await click('#follow-toggle');
});

test('impression d\'un grand diagramme : feuilles numerotees et legende', async () => {
  await drop('grand.txt', '# Grand\n\nCO 100 sts.\nRows 1-130: *k2, p2; rep from * to end.\n');
  await page.eval('(window.dispatchEvent(new Event("beforeprint")), null)');
  assert.equal(await count('#print figure'), 6);
  assert.equal(await text('#print figure:nth-of-type(2) figcaption'), 'Grand — feuille 2 sur 6 : rangs 1 à 60, colonnes 41 à 80');
  assert.equal(await count('#print .legend'), 1);
});
