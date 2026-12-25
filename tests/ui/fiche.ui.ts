// Fenetre « Fiche… » : titre, montage, piece ajoutee puis retiree.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { capture, click, count, drop, enter, page, text } from './harness.ts';

const shown = (): Promise<boolean> => page.eval('document.getElementById("sheet").open');
const type = (selector: string, value: string): Promise<null> => page.eval(`(document.querySelector(${JSON.stringify(selector)}).value = ${JSON.stringify(value)}, null)`);
const options = (): Promise<string[]> => page.eval('[...document.getElementById("pieces").options].map((o) => o.textContent)');

test('titre et montage : patron modifie, annulable', async () => {
  await enter();
  await drop('pull.txt', '# Pull\n\n## Dos\n\nMonter 8 m.\nRangs 1 à 4 : m. end. jusqu\'à la fin.\n\n## Col\n\nMonter 5 m.\nRangs 1 à 4 : m. end. jusqu\'à la fin.\n');
  await click('#tools .tool', 'Fiche');
  await type('#sheet-title', 'Pull bleu');
  await type('.piece input[type=number]', '12');
  await capture('fiche');
  await click('#sheet-ok');
  assert.equal(await shown(), false);
  assert.equal(await text('#title'), 'Pull bleu');
  assert.match(await text('#check'), /4 rangs, 12 m\./);
  await click('#tools .tool', 'Annuler');
  assert.equal(await text('#title'), 'Pull');
  assert.match(await text('#check'), /4 rangs, 8 m\./);
});

test('piece ajoutee : montree ; un refus laisse la fenetre ouverte', async () => {
  await click('#tools .tool', 'Fiche');
  await click('#sheet-add');
  await click('#sheet-ok');
  assert.equal(await shown(), true);
  assert.match(await text('#sheet-refusal'), /doit avoir un nom/);
  await type('.piece:last-child .piece-name', 'Poche');
  await click('#sheet-ok');
  assert.equal(await shown(), false);
  assert.deepEqual(await options(), ['Dos', 'Col', 'Poche']);
  assert.equal(await page.eval('document.getElementById("pieces").value'), '2');
  assert.match(await text('#check'), /20 rangs, 20 m\./);
});

test('piece retiree : celle qui etait montree reste montree', async () => {
  await click('#tools .tool', 'Fiche');
  await click('.piece:first-child .tool');
  assert.equal(await count('.piece'), 2);
  await click('#sheet-ok');
  assert.deepEqual(await options(), ['Col', 'Poche']);
  assert.match(await text('#check'), /20 rangs, 20 m\./);
});

test('telephone : la fenetre tient dans l\'ecran', async () => {
  await page.resize(390, 780);
  await click('#panels button', 'Outils');
  await click('#tools .tool', 'Fiche');
  assert.equal(await page.eval('((b) => b.left >= 0 && b.right <= innerWidth && document.getElementById("sheet").scrollWidth <= document.getElementById("sheet").clientWidth)(document.getElementById("sheet").getBoundingClientRect())'), true);
  await capture('fiche_telephone');
  await click('#sheet-cancel');
});
