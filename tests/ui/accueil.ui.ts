// Menu d'accueil : premiere ouverture, projet vide, nouveau patron, reprise, fichier depose, suivi recharge.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { capture, click, count, page, sample, text } from './harness.ts';

const shown = (id = 'welcome'): Promise<boolean> => page.eval(`document.getElementById("${id}").open`);
const choices = (): Promise<string[]> => page.eval('[...document.querySelectorAll("#welcome-choices b")].map((x) => x.textContent)');

test('premiere ouverture : trois choix, rien a reprendre', async () => {
  assert.equal(await shown(), true);
  assert.deepEqual(await choices(), ['Nouveau…', 'Ouvrir un patron…', 'Projet vide']);
  await capture('accueil');
});

test('nouveau : la fenetre de creation prend la place du menu', async () => {
  await click('#welcome-new');
  assert.deepEqual([await shown(), await shown('create')], [false, true]);
  await click('#create-cancel');
});

test('projet vide : une grille de jersey', async () => {
  await page.reload();
  await click('#welcome-blank');
  assert.equal(await shown(), false);
  assert.match(await text('#check'), /20 rangs, 20 m\. : comptes justes/);
  assert.equal(await count('#check .error'), 0);
  await capture('accueil-vide');
});

test('page rouverte : le dernier patron est propose, et derriere le menu', async () => {
  await sample('bonnet');
  await page.reload();
  assert.deepEqual(await choices(), ['Reprendre', 'Nouveau…', 'Ouvrir un patron…', 'Projet vide']);
  assert.match(await text('#welcome-resume'), /Bonnet/);
  await capture('accueil-reprendre');
  await click('#welcome-resume');
  assert.equal(await shown(), false);
  assert.match(await text('#title'), /Bonnet/);
});

test('fichier depose sur le menu : ouvert, menu ferme', async () => {
  await page.reload();
  assert.equal(await shown(), true);
  await sample('torsade');
  assert.equal(await shown(), false);
  assert.match(await text('#title'), /[Tt]orsade/);
});

test('page rechargee en plein suivi : pas de menu', async () => {
  await click('#follow-toggle');
  await page.reload();
  assert.equal(await shown(), false);
  await click('#follow-toggle');
});
