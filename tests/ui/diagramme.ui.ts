// Diagramme qui defile : numeros de rangs et de colonnes colles aux bords, marqueurs ; a l'ecran puis au format d'un telephone.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { capture, click, count, enter, page, text } from './harness.ts';

await enter();
const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
type Box = { left: number; right: number; top: number; bottom: number };
const box = (selector: string): Promise<Box> => page.eval(`(() => { const { left, right, top, bottom } = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
  return { left, right, top, bottom }; })()`);
const scroll = (left: number, top: number): Promise<null> => page.eval(`(() => { document.querySelector('#chart').scrollTo(${left}, ${top}); return null; })()`);
/** Numero ecrit au plus pres du milieu de la vue, et son centre. */
const middle = (ruler: string, side: 'x' | 'y'): Promise<{ n: number; x: number; y: number }> => page.eval(`(() => {
  const v = document.querySelector('#chart').getBoundingClientRect(); const at = { x: v.left + v.width / 2, y: v.top + v.height / 2 };
  const all = [...document.querySelectorAll('#chart .ruler${ruler} text')].map((t) => { const b = t.getBoundingClientRect(); return { n: Number(t.textContent), x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
  return all.reduce((a, b) => (Math.abs(b.${side} - at.${side}) < Math.abs(a.${side} - at.${side}) ? b : a)); })()`);

test('raglan : les numeros restent au bord ; en cliquer un prend son rang ou sa colonne', async () => {
  await click('#new');
  await page.eval('(() => { const s = document.querySelector("#create [name=base]"); s.value = "raglan"; s.dispatchEvent(new Event("input", { bubbles: true })); s.dispatchEvent(new Event("change", { bubbles: true })); return null; })()');
  await click('#create-ok');
  await wait(300);
  assert.ok(await count('#chart .canvas line[stroke="#0b7a75"]') >= 3, 'marqueurs');
  await scroll(900, 300);
  await wait(100);
  const [view, right, bottom] = [await box('#chart'), await box('#chart .ruler.right'), await box('#chart .ruler.bottom')];
  assert.ok(Math.abs(view.right - right.right) < 20 && Math.abs(view.bottom - bottom.bottom) < 20, JSON.stringify([view, right, bottom]));
  await capture('diagramme_regles');
  const row = await middle('.right', 'y');
  await page.press({ x: row.x, y: row.y });
  assert.match(await text('#selection'), new RegExp(`^Tour ${row.n}\\b`));
  const column = await middle('.bottom', 'x');
  await page.press({ x: column.x, y: column.y });
  assert.match(await text('#selection'), /^Tours \d+ à \d+/);
  const chosen = await box('.overlay .sel');
  assert.ok(chosen.left < column.x && column.x < chosen.right && chosen.right - chosen.left < 30, `colonne ${column.n}`);
});

test('telephone : les numeros gardent leur place contre la grille quand on arrive au bout', async () => {
  await page.resize(390, 780);
  await wait(200);
  await scroll(600, 200);
  await wait(100);
  await capture('diagramme_regles_telephone');
  await scroll(1e6, 1e6);
  await wait(100);
  const [grid, right] = [await box('#chart .canvas g'), await box('#chart .ruler.right')];
  assert.ok(Math.abs(right.left - grid.right) < 2, JSON.stringify([grid, right]));
  assert.ok((await box('#chart .ruler.bottom')).top >= grid.bottom - 2);
  await page.resize(1500, 830);
});

test('motif seul : une repetition, modifiable, exportee et imprimee ; l\'historique et le suivi rendent la piece', async () => {
  const cells = '#chart .canvas > div:first-child rect:not([width="100%"])';
  const rects = (): Promise<number> => count(cells);
  const visible = (): Promise<boolean> => page.eval('[...document.querySelectorAll("#chart-tools .tab")].find((b) => b.textContent === "Motif seul").getClientRects().length > 0');
  const base = (value: string): Promise<null> => page.eval(`(() => { const s = document.querySelector('#create [name=base]'); s.value = '${value}'; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); return null; })()`);
  await click('#new');
  await base('scarf');
  await click('#create-ok');
  assert.equal(await visible(), false, 'jersey : pas de motif');
  await click('#new');
  await base('hat');
  await click('#create-ok');
  await click('#jacquard');
  await click('#motif-list button', 'Cœurs');
  await page.eval('(() => { const s = document.querySelector("#place-form [name=layout]"); s.value = "band"; s.dispatchEvent(new Event("change", { bubbles: true })); return null; })()');
  await click('#place-ok');
  await page.eval('(() => { document.querySelector("#chart").scrollTo(0, 0); return null; })()');
  const whole = await rects();
  await click('#chart-tools .tab', 'Motif seul');
  assert.match(await text('#status'), /^Motif seul : 6 m\. × 5 tours/);
  assert.equal(await rects(), 30);
  await capture('motif_seul');
  // une maille du motif se choisit et se modifie, dans toutes les repetitions
  await page.press(await page.eval(`(() => { const b = document.querySelectorAll(${JSON.stringify(cells)})[8].getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })()`));
  assert.match(await text('#selection'), /^Tour \d+/);
  // exports
  await page.eval(`(() => { window.noms = []; const f = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { if (!this.download) return f.call(this); window.noms.push(this.download); window.sortie = fetch(this.href).then((r) => r.text()); }; return null; })()`);
  await page.eval('([...document.querySelectorAll("button")].find((b) => /Diagramme.*SVG/.test(b.textContent)).click(), null)');
  assert.match((await page.eval<string[]>('window.noms'))[0] ?? '', /_motif\.svg$/);
  assert.match(await page.eval<string>('window.sortie'), /motif<\/text>/);
  await page.eval('(() => { window.dispatchEvent(new Event("beforeprint")); return null; })()');
  assert.match(await text('#print'), /Bonnet, motif seul/);
  await click('#chart-tools .tab', 'Motif seul');
  assert.equal(await rects(), whole);
  await click('#chart-tools .tab', 'Motif seul');
  await click('#follow-toggle');
  assert.equal(await rects(), whole);
  assert.equal(await visible(), false);
  await click('#follow-toggle');
  // au telephone
  await click('#chart-tools .tab', 'Motif seul');
  await page.resize(390, 780);
  await wait(200);
  await capture('motif_seul_telephone');
  await page.resize(1500, 830);
});
