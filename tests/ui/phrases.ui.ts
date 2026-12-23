// Traduire une phrase non comprise : scenario joue dans l'ordre.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JACKET } from '../pdf_maker.ts';
import { capture, choose, click, count, drop, enter, key, page, text } from './harness.ts';

await enter();
import { KEYS } from './firefox.ts';

const opened = (): Promise<boolean> => page.eval('document.getElementById("translate").open');
const write = (s: string): Promise<null> => page.eval(`(() => { document.getElementById('translate-text').value = ${JSON.stringify(s)}; return null; })()`);
const HARD = 'Work 2 sts together in a random place';

test('phrase en rouge : fenetre ouverte sur elle', async () => {
  await drop('small_jacket.pdf', JACKET);
  await click('.tab', 'PDF');
  await click('.card.bad .act');
  assert.equal(await opened(), true);
  assert.match(await text('#translate-phrase'), new RegExp(`^${HARD}`));
  assert.equal(await text('#translate-lang'), 'anglais');
});

test('traduction incomprise : dite, rien de retenu', async () => {
  await write('frob 3');
  await click('#translate-ok');
  assert.equal(await opened(), true);
  assert.match(await text('#translate-problems'), /frob/);
  assert.equal(await page.eval('localStorage.getItem("mailleur-ami.traductions")'), null);
  await capture('traduire');
});

test('traduction comprise : patron relu, onglet garde', async () => {
  await write('Next row: k2tog, k to end.');
  await click('#translate-ok');
  assert.equal(await opened(), false);
  assert.match(await text('#status'), /Traduction retenue ; plus rien à traduire/);
  assert.match(await text('#check'), /62 rangs, de 0 à 21 m\. : comptes justes/);
  assert.match(await text('#check'), /1 phrase traduite/);
  assert.equal(await page.eval('document.getElementById("pdf").hidden'), false);
});

test('retenue pour une autre taille, un autre patron, et apres rechargement de la page', async () => {
  await choose('sizes', 'L');
  assert.match(await text('#check'), /1 phrase traduite/);
  await drop('autre.txt', 'Cast on 10 sts.\nRow 1: Knit.\nWork 2 sts together in a random place of the back.\n');
  assert.match(await text('#check'), /2 rangs, de 9 à 10 m\. : comptes justes/);
  await page.eval('(() => { location.reload(); return null; })()');
  await new Promise((r) => setTimeout(r, 1500));
  await enter();
  assert.match(await text('#check'), /2 rangs, de 9 à 10 m\. : comptes justes/);
});

test('Echap ferme la fenetre sans toucher a la selection ni au patron', async () => {
  await click('.phrases summary', 'traduite');
  await click('.phrases .act');
  assert.equal(await page.eval('document.getElementById("translate-text").value'), 'Next row: k2tog, k to end.');
  await key(KEYS.escape);
  assert.equal(await opened(), false);
});

test('oublier : la phrase redevient a traduire ; pas une instruction : laissee de cote', async () => {
  await click('.phrases .act');
  await click('#translate-forget');
  assert.match(await text('#status'), /Traduction oubliée ; encore 1 passage à traduire/);
  await click('.card.bad .act');
  await click('#translate-ignore');
  assert.match(await text('#status'), /laissée de côté ; plus rien à traduire/);
  assert.match(await text('.phrases'), /laissée de côté/);
});

test('fichier de traductions : ajoute aux autres, patron relu', async () => {
  await drop('autre.txt', 'Cast on 10 sts.\nRow 1: Knit.\nDo 3 funny things on the needle.\nRepeat 2 strange rows.\n');
  const before = await count('.card.bad .act');
  assert.ok(before > 0);
  await drop('traductions.json', JSON.stringify({ format: 'mailleur-ami-traductions', version: 1,
    phrases: [{ lang: 'en', source: 'Do 3 funny things on the needle.', text: 'Next row: k3, p to end.' }, { lang: 'en', source: 'Repeat 2 strange rows.', text: '' }] }));
  assert.match(await text('#status'), /2 traductions ajoutées sur 2/);
  assert.equal(await count('.card.bad .act'), 0);
  assert.equal(await text('#title'), 'autre');
});
