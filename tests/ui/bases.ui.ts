// Patron de base cree par la fenetre « Nouveau… » : taille, mesures corrigees, refus, puis modification du patron.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { capture, click, count, enter, page, text } from './harness.ts';

await enter();

const set = (name: string, value: string, event = 'input'): Promise<null> => page.eval(`(() => { const x = document.querySelector('#create [name="${name}"]');
  x.value = ${JSON.stringify(value)}; x.dispatchEvent(new Event('${event}', { bubbles: true })); x.dispatchEvent(new Event('change', { bubbles: true })); return null; })()`);
const value = (name: string): Promise<string> => page.eval(`document.querySelector('#create [name="${name}"]').value`);
const size = (label: string): Promise<null> => page.eval(`(() => { const x = document.querySelector('#create [name="size"]');
  x.value = [...x.options].find((o) => o.textContent === ${JSON.stringify(label)}).value; x.dispatchEvent(new Event('change', { bubbles: true })); return null; })()`);
/** L'apercu et le fil estime suivent les reglages un instant apres. */
const drawn = (): Promise<void> => new Promise((r) => setTimeout(r, 500));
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

test('point d\'abeille : propose pour tous les ouvrages, un compte impossible est refuse', async () => {
  const shown = (): Promise<boolean> => page.eval('document.querySelector("#create [name=texture]").getClientRects().length > 0');
  await click('#new');
  await set('base', 'hat');
  assert.equal(await shown(), true);
  await set('base', '');
  assert.equal(await shown(), true);
  assert.equal(await page.eval('document.querySelector("#create [name=title]").placeholder'), 'Sans titre');
  await set('texture', 'bee');
  await set('construction', 'round');
  await set('stitches', '15');
  assert.match(await text('#create-facts'), /nombre pair de mailles/);
  await click('#create-ok');
  assert.equal(await isOpen(), true);
  await set('stitches', '16');
  await set('construction', 'flat');
  assert.equal(await text('#create-facts'), '');
  await capture('point-abeille-fenetre');
  await click('#create-ok');
  assert.equal(await isOpen(), false);
  assert.match(await text('#text'), /end\. double/);
  assert.equal(await count('#check .error'), 0);
  await capture('point-abeille-diagramme');
  await click('#view-tabs .tab', 'Tricot');
  await new Promise((r) => setTimeout(r, 1500));
  await capture('point-abeille-tricot');
  await click('#view-tabs .tab', 'Diagramme');
});

test('la liste des ouvrages est rangee par familles', async () => {
  const families = await page.eval<string[]>('[...document.querySelectorAll("#create [name=base] optgroup")].map((g) => g.label)');
  assert.ok(families.includes('Pulls et gilets') && new Set(families).size === families.length, families.join(', '));
  assert.equal(await count('#create [name="base"] optgroup:empty'), 0);
  assert.equal(await count('#create [name="base"] > option'), 1); // le rectangle, hors famille
});

test('pull : manches courtes et rayures changent les mesures, les reglages et le fil', async () => {
  await click('#new');
  await set('texture', 'jersey');
  await set('base', 'raglan');
  await size('Femme M');
  const [sleeve, wrist, chest] = [await value('base-sleeve'), await value('base-wrist'), await value('base-chest')];
  await set('variant-sleeves', '2');
  assert.ok(Number(await value('base-sleeve')) < Number(sleeve));
  assert.ok(Number(await value('base-wrist')) > Number(wrist));
  assert.equal(await value('base-chest'), chest);
  const settings = (): Promise<number> => page.eval('[...document.querySelectorAll("#create .striped")].filter((x) => x.getClientRects().length > 0).length');
  assert.equal(await settings(), 0);
  await set('stripes', '2');
  assert.equal(await settings(), 2);
  await drawn();
  assert.match(await text('#create-yarn'), /fil principal \d.* m, rayures \d.* m\./);
  await capture('base-pull-raye-fenetre');
  await set('stripes', '');
  await drawn();
  assert.doesNotMatch(await text('#create-yarn'), /rayures/);
  await click('#create-cancel');
});

test('apercu : visible pour un bonnet, cache apres un refus', async () => {
  const shown = (): Promise<boolean> => page.eval('document.getElementById("create-preview").getClientRects().length > 0');
  await click('#new');
  await set('base', 'hat');
  await drawn();
  assert.equal(await shown(), true);
  await set('base-height', '9');
  assert.equal(await shown(), false);
  assert.equal(await text('#create-yarn'), '');
  await click('#create-cancel');
});

test('sur un telephone, la fenetre tient et defile', async () => {
  await page.resize(390, 780);
  await click('#menu-toggle');
  await click('#new');
  await set('base', 'sock');
  const box = await page.eval<{ w: number; h: number; wide: boolean }>('(() => { const d = document.getElementById("create"); const b = d.getBoundingClientRect(); return { w: b.right, h: b.bottom, wide: d.scrollWidth > d.clientWidth }; })()');
  assert.ok(box.w <= 390 && box.h <= 780 && !box.wide, JSON.stringify(box));
  await capture('base-telephone');
  await click('#create-cancel');
  await page.resize(1280, 800);
});
