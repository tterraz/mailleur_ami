// Patron de base cree par la fenetre « Nouveau… » : taille, mesures corrigees, refus, puis modification du patron.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { capture, click, count, page, text } from './harness.ts';

const set = (name: string, value: string, event = 'input'): Promise<null> => page.eval(`(() => { const x = document.querySelector('#create [name="${name}"]');
  x.value = ${JSON.stringify(value)}; x.dispatchEvent(new Event('${event}', { bubbles: true })); x.dispatchEvent(new Event('change', { bubbles: true })); return null; })()`);
const value = (name: string): Promise<string> => page.eval(`document.querySelector('#create [name="${name}"]').value`);
const size = (label: string): Promise<null> => page.eval(`(() => { const x = document.querySelector('#create [name="size"]');
  x.value = [...x.options].find((o) => o.textContent === ${JSON.stringify(label)}).value; x.dispatchEvent(new Event('change', { bubbles: true })); return null; })()`);
const isOpen = (): Promise<boolean> => page.eval('document.getElementById("create").open');

test('bonnet : la taille remplit les mesures, une mesure impossible laisse la fenetre ouverte', async () => {
  await click('#new');
  await set('base', 'hat');
  await size('Femme');
  assert.equal(await value('base-head'), '56');
  assert.match(await text('#create-facts'), /tour .* cm ; hauteur 22 cm/);
  await set('base-height', '9');
  assert.match(await text('#create-facts'), /Hauteur trop petite/);
  await click('#create-ok');
  assert.equal(await isOpen(), true);
  await set('base-height', '24');
  await capture('base-bonnet');
  await click('#create-ok');
  assert.equal(await isOpen(), false);
  assert.equal(await text('#title'), 'Bonnet');
  assert.match(await text('#text'), /Femme modifiée/);
  assert.equal(await count('#check .error'), 0);
});

test('pull raglan : trois pieces, diagramme et tricot dessines', async () => {
  await click('#new');
  await set('base', 'raglan');
  await size('Femme M');
  await capture('base-raglan-fenetre');
  await click('#create-ok');
  assert.deepEqual(await page.eval('[...document.getElementById("pieces").options].map((o) => o.textContent.replace(/ \\(.*/, ""))'), ['Empiècement et corps', 'Manche 1', 'Manche 2']);
  assert.ok(await count('#chart .canvas') === 1);
  await click('#view-tabs .tab', 'Tricot');
  await new Promise((r) => setTimeout(r, 2500));
  await capture('base-raglan-tricot');
  await click('#view-tabs .tab', 'Diagramme');
});

test('sur un telephone, la fenetre tient et defile', async () => {
  await page.resize(390, 780);
  await click('#new');
  await set('base', 'sock');
  const box = await page.eval<{ w: number; h: number; wide: boolean }>('(() => { const d = document.getElementById("create"); const b = d.getBoundingClientRect(); return { w: b.right, h: b.bottom, wide: d.scrollWidth > d.clientWidth }; })()');
  assert.ok(box.w <= 390 && box.h <= 780 && !box.wide, JSON.stringify(box));
  await capture('base-telephone');
  await click('#create-cancel');
  await page.resize(1280, 800);
});
