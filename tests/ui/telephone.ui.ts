// Ecran etroit : un volet a la fois, rien qui depasse, et un doigt n'a qu'un effet possible.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Point } from './firefox.ts';
import { capture, centre, click, enter, page, sample, text } from './harness.ts';

const [WIDTH, HEIGHT] = [390, 780];
const visible = (selector: string): Promise<boolean> =>
  page.eval(`document.querySelector(${JSON.stringify(selector)}).checkVisibility({ visibilityProperty: true })`);
/** Commandes visibles qui sortent de l'ecran, et page qui defile. */
const beyond = (): Promise<string[]> => page.eval(`[...[...document.querySelectorAll('button, select, input, summary')]
  .filter((e) => e.checkVisibility({ visibilityProperty: true }) && !e.closest('#follow, #side > div'))
  .filter((e) => { const b = e.getBoundingClientRect(); return b.left < 0 || b.right > innerWidth || b.top < 0 || b.bottom > innerHeight; })
  .map((e) => e.id || e.textContent), ...(document.documentElement.scrollHeight > innerHeight || document.documentElement.scrollWidth > innerWidth ? ['page'] : [])]`);
const panel = (name: string): Promise<void> => click('#panels button', name);
const middle = (): Promise<Point> => centre('#views');
const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
/** Numero sous lequel la toile du tricot change quand on le tourne. */
const picture = (): Promise<string> => page.eval(`new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(async () => {
  const c = document.querySelector('.volume'); const d = document.createElement('canvas'); [d.width, d.height] = [60, 60];
  createImageBitmap(c).then((b) => { const x = d.getContext('2d'); x.drawImage(b, 0, 0, 60, 60); done(d.toDataURL()); }); })))`);

test('un volet a la fois, rien ne depasse', async () => {
  await page.resize(WIDTH, HEIGHT);
  await enter();
  await sample('bonnet');
  assert.deepEqual(await beyond(), []);
  assert.deepEqual([await visible('#chart'), await visible('#text'), await visible('#side')], [true, false, false]);
  await panel('Patron');
  assert.deepEqual([await visible('#chart'), await visible('#text'), await beyond()], [false, true, []]);
  await panel('Tricot');
  assert.deepEqual([await visible('#fabric'), await visible('#text'), await beyond()], [true, false, []]);
  await panel('Outils');
  assert.deepEqual([await visible('#fabric'), await visible('#side'), await beyond()], [true, true, []]);
  await capture('telephone_outils');
  await panel('Outils');
  assert.equal(await visible('#side'), false);
});

test('petit telephone et telephone couche', async () => {
  for (const [w, h] of [[320, 568], [780, 360]] as const) {
    await page.resize(w, h);
    for (const name of ['Patron', 'Diagramme', 'Tricot', 'Outils']) {
      await panel(name);
      assert.deepEqual(await beyond(), [], `${w} x ${h}, ${name}`);
    }
    assert.ok(await page.eval<number>('document.getElementById("views").clientHeight') > 100, `${w} x ${h}`);
    await panel('Outils');
  }
  await page.resize(WIDTH, HEIGHT);
});

test('un volet d\'outils a la fois', async () => {
  await panel('Outils');
  await click('#side-tabs button', 'Légende');
  assert.deepEqual([await visible('#legend'), await visible('#tools')], [true, false]);
  await click('#side-tabs button', 'Points');
  assert.deepEqual([await visible('#legend'), await visible('#tools')], [false, true]);
  await panel('Outils');
});

test('taille et fichiers sous un bouton, referme en touchant a cote', async () => {
  assert.equal(await visible('#open'), false);
  await click('#menu-toggle');
  assert.deepEqual([await visible('#open'), await beyond()], [true, []]);
  await page.press(await middle());
  assert.equal(await visible('#open'), false);
});

test('diagramme : un doigt le deplace, deux l\'agrandissent', async () => {
  await panel('Diagramme');
  const cell = (): Promise<number> => page.eval('document.querySelector("#chart svg").getBoundingClientRect().width');
  const { x, y } = await middle();
  const before = await cell();
  await page.touch([{ x: x - 30, y }, { x: x - 60, y }, { x: x - 90, y }], [{ x: x + 30, y }, { x: x + 60, y }, { x: x + 90, y }]);
  await wait(100);
  const after = await cell();
  assert.ok(after > 2 * before, `${before} -> ${after}`);
  assert.equal(await page.eval('getComputedStyle(document.getElementById("chart")).touchAction'), 'pan-x pan-y');
  await click('#chart-tools button', 'Recadrer');
});

test('diagramme, Selectionner : un doigt choisit un rectangle, deux agrandissent sans choisir', async () => {
  const chosen = (): Promise<string> => page.eval('document.getElementById("selection").textContent');
  const scroll = (): Promise<number[]> => page.eval('((c) => [c.scrollLeft, c.scrollTop])(document.getElementById("chart"))');
  const width = (): Promise<number> => page.eval('document.querySelector("#chart svg").getBoundingClientRect().width');
  await click('#chart-tools button', 'Sélectionner');
  assert.equal(await page.eval('getComputedStyle(document.querySelector("#chart .canvas")).touchAction'), 'none');
  // un peu a droite du milieu de l'ecran, a mi-hauteur du dessin : sur une case
  const { x } = await middle();
  const y = await page.eval<number>('((b) => b.y + b.height / 2)(document.querySelector("#chart svg").getBoundingClientRect())');
  const side = await page.eval<number>(`parseFloat(document.querySelector('#chart .canvas rect[height]:not([width="100%"])').getAttribute('height'))`);
  const before = await scroll();
  await page.touch([{ x, y }, { x: x - side, y: y + side }, { x: x - 2 * side, y: y + 2 * side }]);
  assert.deepEqual(await scroll(), before);
  assert.match(await chosen(), /Tours \d+ à \d+, 9 points/);
  await capture('telephone_rectangle');
  const [one, old] = [await page.eval<number>('document.querySelectorAll("#chart .sel").length'), await width()];
  assert.equal(one, 3);
  await page.touch([{ x: x - 30, y }, { x: x - 60, y }], [{ x: x + 30, y }, { x: x + 60, y }]);
  await wait(100);
  assert.ok(await width() > 1.5 * old);
  assert.ok(await page.eval<number>('document.querySelectorAll("#chart .sel").length') <= 1, 'pincer ne trace pas de rectangle');
  await click('#chart-tools button', 'Recadrer');
  await click('#chart-tools button', 'Sélectionner');
  assert.equal(await page.eval('getComputedStyle(document.querySelector("#chart .canvas")).touchAction'), 'auto');
});

test('tricot en volume : un doigt le tourne, la page ne bouge pas', async () => {
  await panel('Tricot');
  await wait(1500);
  const { x, y } = await middle();
  const before = await picture();
  await page.touch([{ x, y: y - 100 }, { x: x + 20, y }, { x: x + 60, y: y + 100 }]);
  assert.notEqual(await picture(), before);
  assert.deepEqual(await page.eval('[scrollX, scrollY]'), [0, 0]);
});

test('suivi : la barre du bas s\'efface, et revient en quittant', async () => {
  await panel('Patron');
  await click('#follow-toggle');
  assert.deepEqual([await visible('#chart'), await visible('#row-done'), await visible('#panels'), await beyond()], [true, true, false, []]);
  await click('#follow-toggle');
  assert.deepEqual([await visible('#chart'), await visible('#panels')], [true, true]);
});

test('motif : deux doigts agrandissent la grille sans dessiner', async () => {
  await panel('Outils');
  await click('#side-tabs button', 'Jacquard');
  await click('#jacquard-tools .tool', 'Motif jacquard');
  const grid = (): Promise<{ w: number; undo: boolean }> => page.eval(`({ w: document.querySelector('#motif-grid canvas').getBoundingClientRect().width,
    undo: ![...document.querySelectorAll('#motif-tools button')].find((b) => b.textContent.includes('Annuler')).disabled })`);
  const { x, y } = await centre('#motif-grid');
  const before = await grid();
  await page.touch([{ x: x - 30, y }, { x: x - 60, y }], [{ x: x + 30, y }, { x: x + 60, y }]);
  await wait(100);
  const after = await grid();
  assert.ok(after.w > 1.5 * before.w, `${before.w} -> ${after.w}`);
  assert.equal(after.undo, false, 'rien de dessine');
  await page.touch([{ x, y }, { x: x + 20, y }]);
  assert.equal((await grid()).undo, true, 'un doigt dessine');
  await click('#motif-close');
});

test('jacquard : depuis le menu, un motif tout fait, pose sur la piece', async () => {
  await click('#menu-toggle');
  await click('#jacquard');
  const part = async (): Promise<boolean[]> => [await visible('.motif-shelf'), await visible('.motif-draw'), await visible('.motif-place')];
  assert.deepEqual(await part(), [false, true, false]);
  await click('#motif-tabs button', 'Motifs');
  assert.deepEqual(await part(), [true, false, false]);
  await click('#motif-list button', 'Croisillons');
  assert.deepEqual(await part(), [false, true, false], 'le motif choisi se montre');
  await click('#motif-tabs button', 'Poser');
  await wait(400); // l'apercu attend la fin des reglages
  assert.ok(await page.eval<number>('document.getElementById("place-preview").getBoundingClientRect().width') > 100);
  assert.equal(await page.eval('document.getElementById("motif").scrollWidth > innerWidth'), false);
  await capture('telephone_poser');
  await click('#place-ok');
  assert.equal(await page.eval('document.getElementById("motif").open'), false);
  assert.ok(await page.eval<number>('document.querySelectorAll("#yarn-need .need").length') > 1);
});

test('grand ecran : tout est visible, sans barre', async () => {
  await page.resize(1500, 830);
  assert.deepEqual([await visible('#text'), await visible('#side'), await visible('#legend'), await visible('#panels')], [true, true, true, false]);
  assert.match(await text('#title'), /Bonnet/);
});
