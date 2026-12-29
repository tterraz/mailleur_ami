// Tricot double : ouvrage cree a deux fils, motif pose, dos montre, suivi ; joue dans l'ordre, sur la meme page.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { capture, click, count, enter, page, text } from './harness.ts';

await enter();
const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const set = (selector: string, value: string): Promise<null> => page.eval(`(() => { const x = document.querySelector(${JSON.stringify(selector)});
  x.value = ${JSON.stringify(value)}; x.dispatchEvent(new Event('input', { bubbles: true })); x.dispatchEvent(new Event('change', { bubbles: true })); return null; })()`);
const shown = (selector: string): Promise<boolean> => page.eval(`document.querySelector(${JSON.stringify(selector)}).getClientRects().length > 0`);
const filled = (color: string): Promise<number> => page.eval(`document.querySelectorAll('#chart .canvas > div:first-child rect[fill="${color}"]').length`);
const MAIN = '#e4d5b7';

test('bonnet double : ni cotes ni point a choisir ; le motif garde les deux fils', async () => {
  await click('#new');
  await set('#create [name=base]', 'raglan');
  assert.equal(await shown('#create [name=layers]'), false);
  await set('#create [name=base]', 'hat');
  assert.equal(await shown('#create [name=rib]'), true);
  await set('#create [name=layers]', 'double');
  for (const name of ['rib', 'texture', 'stripes', 'base-rib']) assert.equal(await shown(`#create [name=${name}]`), false, name);
  await set('#create [name=double-color]', '#803020');
  await wait(400);
  await capture('double_nouveau');
  await click('#create-ok');
  assert.match(await text('#text'), /Tricot double avec B/);
  assert.equal(await filled('#803020'), 0);
  await click('#jacquard');
  assert.equal(await page.eval('document.querySelector("#place-form [name=technique]").value'), 'double');
  await click('#motif-list button', 'Cœurs');
  await set('#place-form [name=layout]', 'band');
  await wait(300);
  assert.doesNotMatch(await text('#motif-floats'), /Fil flottant/);
  await click('#place-ok');
  assert.equal(await count('#yarn-need .need'), 2);
  assert.ok(await filled('#803020') > 20);
});

test('dos : couleurs echangees sur le diagramme, rien ne s\'y modifie', async () => {
  const [main, ink] = [await filled(MAIN), await filled('#803020')];
  await capture('double_avant');
  await click('#chart-tools .tab', 'Dos');
  assert.deepEqual([await filled(MAIN), await filled('#803020')], [ink, main]);
  await capture('double_dos');
  await click('#chart-tools .tab', 'Dos');
  assert.deepEqual([await filled(MAIN), await filled('#803020')], [main, ink]);
});

test('suivi : la paire est detaillee, compte en paires', async () => {
  await click('#follow-toggle');
  await set('#row-goto', '3');
  await wait(100);
  assert.match(await text('#follow'), /1 m\. end\. en fil principal, 1 m\. env\. en second fil/);
  assert.match(await text('#follow'), /\d+ paires à la fin, soit \d+ mailles/);
  await capture('double_suivi');
  await click('#follow-toggle');
});

test('rectangle double a plat : avant et dos du tricot dessine', async () => {
  await click('#new');
  await set('#create [name=base]', '');
  assert.equal(await page.eval('document.querySelector("#create [name=layers]").value'), 'double');
  await set('#create [name=stitches]', '24');
  await set('#create [name=rows]', '24');
  await click('#create-ok');
  await click('#jacquard');
  await click('#motif-list button', 'Cœurs');
  await set('#place-form [name=layout]', 'once');
  await set('#place-form [name=align]', 'left');
  await click('#place-ok');
  await click('#view-tabs .tab', 'Tricot');
  await wait(800);
  await capture('double_plat_avant');
  const pixels = (): Promise<string> => page.eval('document.querySelector("#fabric canvas").toDataURL()');
  const front = await pixels();
  await click('#fabric-tools .tab', 'Dos');
  await wait(200);
  assert.notEqual(await pixels(), front);
  await capture('double_plat_dos');
  await click('#fabric-tools .tab', 'Dos');
  await wait(200);
  assert.equal(await pixels(), front);
  await click('#view-tabs .tab', 'Diagramme');
});

test('bonnet double en volume : le dos dedans ; « Dos » le retourne ; les deux faces a l\'impression', async () => {
  await click('#new');
  await set('#create [name=base]', 'hat');
  await set('#create [name=layers]', 'double');
  await set('#create [name=double-color]', '#803020');
  await click('#create-ok');
  await click('#jacquard');
  await click('#motif-list button', 'Cœurs');
  await set('#place-form [name=layout]', 'band');
  await click('#place-ok');
  await click('#view-tabs .tab', 'Tricot');
  const still = (): Promise<boolean> => page.eval('!/prend sa forme/.test(document.querySelector("#status").textContent)');
  await wait(1000);
  for (let i = 0; i < 100 && !(await still()); i++) await wait(200);
  await wait(300);
  await capture('double_volume_avant');
  const pixels = (): Promise<string> => page.eval('document.querySelector("#fabric canvas.volume").toDataURL()');
  const front = await pixels();
  await click('#fabric-tools .tab', 'Dos');
  await wait(400);
  assert.notEqual(await pixels(), front);
  await capture('double_volume_dos');
  await click('#fabric-tools .tab', 'Dos');
  await wait(400);
  assert.equal(await pixels(), front);
  await page.eval('(() => { window.dispatchEvent(new Event("beforeprint")); return null; })()');
  assert.equal(await count('#print .pictures canvas'), 2);
  const captions = await page.eval<string[]>('[...document.querySelectorAll("#print figcaption")].map((c) => c.textContent)');
  assert.ok(captions.some((c) => /, dos/.test(c)) && captions.some((c) => !/, dos/.test(c)), captions.join(' | '));
  await click('#view-tabs .tab', 'Diagramme');
});

test('moufle double : poignet garde, pouce explique au tour ou il se separe, motif et volume', async () => {
  await click('#new');
  await set('#create [name=base]', 'mittens');
  await set('#create [name=layers]', 'double');
  await set('#create [name=double-color]', '#803020');
  assert.equal(await shown('#create [name=rib]'), false);
  assert.equal(await shown('#create [name=base-cuff]'), true);
  await wait(400);
  await capture('double_moufle_nouveau');
  await click('#create-ok');
  await click('#jacquard');
  await click('#motif-list button', 'Cœurs');
  await set('#place-form [name=layout]', 'band');
  await click('#place-ok');
  assert.ok(await filled('#803020') > 20);
  const written = await text('#text');
  await click('#follow-toggle');
  await set('#row-goto', /Tour (\d+) : \d+ m\. en attente/.exec(written)?.[1] ?? '');
  await wait(100);
  assert.match(await text('#follow'), /En attente : les 2 mailles de chaque paire/);
  assert.match(await text('#follow'), /Mailles montées : une paire par maille/);
  await capture('double_moufle_suivi');
  await click('#follow-toggle');
  await click('#view-tabs .tab', 'Tricot');
  await wait(1000);
  for (let i = 0; i < 100 && await page.eval('/prend sa forme/.test(document.querySelector("#status").textContent)'); i++) await wait(200);
  await wait(300);
  await capture('double_moufle_avant');
  await click('#fabric-tools .tab', 'Dos');
  await wait(400);
  await capture('double_moufle_dos');
  await click('#fabric-tools .tab', 'Dos');
  await click('#view-tabs .tab', 'Diagramme');
});

test('chaussette double : ni cotes ni point a choisir, talon explique au suivi, deux epaisseurs en volume', async () => {
  await click('#view-tabs .tab', 'Diagramme');
  await click('#new');
  await set('#create [name=base]', 'sock');
  await set('#create [name=layers]', 'double');
  await set('#create [name=double-color]', '#803020');
  for (const name of ['rib', 'base-rib', 'texture']) assert.equal(await shown(`#create [name=${name}]`), false, name);
  await click('#create-ok');
  assert.match(await text('#text'), /## Talon|Talon[^]*Tricot double avec B/);
  await set('#pieces', '1');
  await click('#follow-toggle');
  await set('#row-goto', '1');
  await wait(100);
  assert.match(await text('#follow'), /Maille glissée : les 2 mailles de la paire ensemble/);
  await capture('double_chaussette_suivi');
  await click('#follow-toggle');
  await click('#view-tabs .tab', 'Tricot');
  await wait(1000);
  for (let i = 0; i < 100 && await page.eval('/prend sa forme/.test(document.querySelector("#status").textContent)'); i++) await wait(200);
  assert.equal(await page.eval('[...document.querySelectorAll("#fabric-tools .tab")].some((b) => b.textContent === "Dos" && b.getClientRects().length > 0)'), true);
  await capture('double_chaussette_volume');
});
