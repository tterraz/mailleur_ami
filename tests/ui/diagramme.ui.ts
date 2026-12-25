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
