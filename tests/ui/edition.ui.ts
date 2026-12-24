// Modifier un patron de bout en bout : scenario joue dans l'ordre, sur la meme page.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { KEYS } from './firefox.ts';
import { capture, cell, click, count, drop, enter, key, page, pick, sample, text } from './harness.ts';

await enter();

const lines = (): Promise<string[]> => page.eval('[...document.querySelectorAll("#text .line")].map((l) => l.textContent).filter((l) => /^(Monter|Rang|Tour|Rép)/.test(l))');
const put = (name: string): Promise<void> => click(`.st[aria-label="${name}"]`);
const tool = (label: string): Promise<void> => click('.tool', label);
const field = (name: string, value: string): Promise<null> => page.eval(`(document.querySelector('[name="${name}"]').value = '${value}', null)`);

test('nouveau patron en jersey', async () => {
  await click('#new');
  await field('title', 'Essai');
  await field('stitches', '12');
  await field('rows', '8');
  await click('#create-ok');
  assert.equal(await text('#title'), 'Essai');
  assert.deepEqual(await lines(), ['Monter 12 m.', 'Rang 1 : m. end. jusqu\'à la fin.', 'Rang 2 : m. env. jusqu\'à la fin.',
    'Répéter les rangs 1 à 2 encore 3 fois.']);
  assert.equal(await count('.st:not(:disabled)'), 0);
});

test('jete puis diminution sur les memes mailles ; toutes les repetitions changent', async () => {
  await page.press(await cell(4, 1), await cell(3, 1));
  assert.equal(await count('.overlay .same'), 3); // rangs 3, 5 et 7
  await put('jeté');
  assert.match((await lines())[1] ?? '', /^Rang 1 : 2 m\. end\., 1 jeté, m\. end\. jusqu'à la fin/);
  await put('2 mailles ensemble à l\'endroit');
  assert.equal((await lines())[1], 'Rang 1 : 2 m. end., 1 jeté, 2 m. ens. à l\'end., m. end. jusqu\'à la fin.');
  assert.match(await text('#check'), /8 rangs, 12 m\. : comptes justes/);
});

test('repeter le motif sur le rang, puis detacher un passage et le changer seul', async () => {
  await page.press(await cell(4, 1), await cell(1, 1));
  await tool('Répéter sur le rang');
  assert.equal((await lines())[1], 'Rang 1 : *2 m. end., 1 jeté, 2 m. ens. à l\'end.*, rép. de * à * jusqu\'à la fin.');
  await page.press(await cell(5, 5));
  assert.equal(await count('.overlay .same'), 11);
  await capture('edition');
  await tool('Détacher');
  assert.equal(await count('.overlay .same'), 0);
  await put('maille envers');
  const list = await lines();
  assert.equal(list[4], 'Rang 5 : 2 m. end., 1 jeté, 2 m. ens. à l\'end., 1 m. env., 1 m. end., 1 jeté, 2 m. ens. à l\'end., *2 m. end., 1 jeté, 2 m. ens. à l\'end.*, rép. de * à * jusqu\'à la fin.');
  assert.match(await text('#check'), /comptes justes/);
});

test('annuler et refaire, au clavier et au bouton', async () => {
  const after = await lines();
  await key('z', KEYS.control);
  await key('z', KEYS.control);
  assert.equal((await lines()).length, 4);
  await tool('Refaire');
  await key('y', KEYS.control);
  assert.deepEqual(await lines(), after);
});

test('refus explique dans la ligne d\'etat, patron inchange', async () => {
  const before = await lines();
  await page.press(await cell(1, 2));
  await put('2 mailles ensemble à l\'endroit');
  assert.match(await text('#status'), /se tricote sur 2 mailles/);
  assert.deepEqual(await lines(), before);
});

test('colonne par son numero : doubler et supprimer, le montage suit', async () => {
  await drop('colonnes.txt', '# Colonnes\n\nMonter 8 m.\nRang 1 : 3 m. end., 2 m. env., 3 m. end.\nRang 2 : m. env. jusqu\'à la fin.\n');
  await page.press(await cell(4, 0));
  assert.match(await text('#selection'), /^Rangs 1, 2, 2 points/);
  await tool('Doubler');
  assert.deepEqual((await lines()).slice(0, 2), ['Monter 9 m.', 'Rang 1 : 3 m. end., 3 m. env., 3 m. end.']);
  await page.press(await cell(4, 0));
  await key('\uE017'); // Suppr
  assert.deepEqual((await lines()).slice(0, 2), ['Monter 8 m.', 'Rang 1 : 3 m. end., 2 m. env., 3 m. end.']);
});

test('rangs entiers : repeter n fois, supprimer', async () => {
  await page.press(await cell(0, 1));
  await page.press(await cell(0, 2), undefined, KEYS.shift);
  await page.eval('(document.querySelector(".group input").value = "5", null)');
  await tool('Répéter les rangs');
  assert.equal((await lines()).at(-1), 'Répéter les rangs 1 à 2 encore 4 fois.');
  await page.press(await cell(0, 9));
  await page.press(await cell(0, 10), undefined, KEYS.shift);
  await tool('Supprimer');
  assert.equal((await lines()).at(-1), 'Répéter les rangs 1 à 2 encore 3 fois.');
});

test('copier et coller un bloc au clavier', async () => {
  await drop('bloc.txt', '# Bloc\n\nMonter 8 m.\nRang 1 : 1 m. env., m. end. jusqu\'à la fin.\nRang 2 : 6 m. env., 1 m. end., 1 m. env.\nRang 3 : m. end. jusqu\'à la fin.\nRang 4 : m. env. jusqu\'à la fin.\n');
  await page.press(await cell(2, 1), await cell(1, 2));
  await key('c', KEYS.control);
  assert.match(await text('#status'), /Bloc copié : 2 rangs/);
  await page.press(await cell(5, 3));
  await key('v', KEYS.control);
  assert.deepEqual((await lines()).slice(3), ['Rang 3 : m. end. jusqu\'aux 4 dernières m., 1 m. env., 3 m. end.',
    'Rang 4 : 2 m. env., 1 m. end., m. env. jusqu\'à la fin.']);
});

test('fils : ajouter une couleur et en tricoter des mailles', async () => {
  await pick('Ajouter un fil', '#336699');
  assert.equal(await count('.yarn'), 2);
  await page.press(await cell(8, 1), await cell(7, 1));
  await click('.yarn', 'B');
  assert.match((await lines()).find((l) => l.startsWith('Rang 1')) ?? '', /2 m\. end\. en B\.$/);
  assert.equal(await page.eval('document.querySelectorAll(\'#chart rect[fill="#336699"]\').length'), 2);
});

test('teinte d\'un fil : changee partout sans toucher aux mailles, annulable, gardee a la reouverture', async () => {
  const fills = (c: string): Promise<number> => count(`#chart rect[fill="${c}"]`);
  await pick('Changer la teinte du fil B', '#118844');
  assert.deepEqual([await fills('#336699'), await fills('#118844')], [0, 2]);
  await key('z', KEYS.control);
  assert.deepEqual([await fills('#336699'), await fills('#118844')], [2, 0]);
  await key('y', KEYS.control);
  assert.match(await text('#text'), /#118844/);
  await capture('edition_teintes');
});

test('motif de couleur colle dans un autre patron : une seule place, fil ajoute', async () => {
  await page.press(await cell(8, 1), await cell(7, 1));
  await key('c', KEYS.control);
  await drop('uni.txt', '# Uni\n\nMonter 8 m.\nRangs 1 à 6 : m. end. jusqu\'à la fin.\n');
  assert.equal(await count('.yarn'), 0);
  await page.press(await cell(5, 3));
  await key('v', KEYS.control);
  assert.equal(await count('.yarn'), 2);
  assert.equal(await count('#chart rect[fill="#118844"]'), 2);
  await key('z', KEYS.control);
  await key('z', KEYS.control);
  assert.equal(await count('#chart rect[fill="#118844"]'), 2);
});

test('ouvrir un autre patron s\'annule ; patron modifie retrouve a la reouverture', async () => {
  const before = await lines();
  await sample('bonnet');
  assert.match(await text('#title'), /Bonnet/);
  await key(KEYS.escape);
  await key('z', KEYS.control);
  assert.deepEqual(await lines(), before);
  await page.reload();
  await enter();
  assert.deepEqual(await lines(), before);
});
