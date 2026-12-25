// Partage d'un patron et de l'avancement : le menu de l'appareil est remplace par un temoin.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { click, drop, page, text } from './harness.ts';

const until = async (condition: string): Promise<void> => {
  for (let i = 0; i < 100; i++) {
    if (await page.eval<boolean>(condition)) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  assert.fail(`attendu : ${condition}`);
};
const share = async (label: string): Promise<void> => {
  await click('#export summary');
  await click('#export-menu button', label);
};
/** Menu de partage qui note ce qu'il recoit ; `outcome` : erreur a rendre. */
const witness = (outcome = ''): Promise<null> => page.eval(`(() => { window.sent = null;
  navigator.canShare = () => true;
  navigator.share = async (d) => { if ('${outcome}') throw new DOMException('non', '${outcome}'); window.sent = { name: d.files[0].name, type: d.files[0].type, size: d.files[0].size, text: d.text, body: await d.files[0].text() }; };
  return null; })()`);
const sent = <T>(field: string): Promise<T> => page.eval(`window.sent.${field}`);

test('projet commence ici : le fichier part, un ami l\'ouvre', async () => {
  await click('#welcome-blank');
  await witness();
  await share('Partager le patron');
  await until('window.sent !== null');
  assert.deepEqual([await sent('name'), await sent('type')], ['Sans_titre_mailleur_ami.txt', 'text/plain']);
  assert.match(await sent<string>('text'), /Mailleur ami/);
  await until(`document.querySelector('#status').textContent === 'Patron partagé'`);
  await drop(await sent('name'), await sent('body'));
  await until('document.getElementById("library").open');
  assert.match(await page.eval('document.getElementById("library").textContent'), /1 ouvrage importé/);
  await click('#library-close');
});

test('partage abandonne : rien ne se passe ; refuse par l\'appareil : le fichier est telecharge', async () => {
  await witness('AbortError');
  await page.eval(`(document.querySelector('#status').textContent = '', null)`);
  await share('Partager le patron');
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(await text('#status'), '');
  await witness('NotAllowedError');
  await share('Partager le patron');
  await until(`document.querySelector('#status').textContent.includes('téléchargé')`);
});

test('fichier d\'origine inconnue : demande d\'abord', async () => {
  await witness();
  await drop('echarpe.txt', '# Echarpe\n\nMonter 8 m.\nRangs 1 à 6 : m. end. jusqu\'à la fin.\n');
  await page.eval('(window.confirm = (m) => { window.asked = m; return false; }, null)');
  await share('Partager le patron');
  assert.match(await page.eval('window.asked'), /ta création/);
  assert.equal(await page.eval('window.sent'), null);
});

test('patron publie : il ne part pas, mais une image de l\'avancement', async () => {
  await drop('publie.txt', 'Scarf\n\nCO 10 sts.\nRow 1 (RS): K to end.\nRow 2 (WS): P to end.\nRep rows 1-2 5 more times.\nBO all sts.\n');
  await share('Partager le patron');
  assert.match(await text('#status'), /n'est pas partagé/);
  assert.equal(await page.eval('window.sent'), null);
  await share('Partager mon avancement');
  await until('window.sent !== null');
  assert.deepEqual([await sent('type'), await sent<number>('size') > 1000], ['image/png', true]);
  assert.match(await sent<string>('text'), /0 rang sur \d+ \(0 %\)/);
});
