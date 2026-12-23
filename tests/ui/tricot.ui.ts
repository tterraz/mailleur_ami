// Tricot dessine : voir, choisir et modifier ; scenario joue dans l'ordre, sur la meme page.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Point } from './firefox.ts';
import { capture, choose, click, count, drop, page, text } from './harness.ts';

const PATTERN = '# Essai\n\nMonter 11 m.\nRang 1 : m. end. jusqu\'à la fin.\nRang 2 : m. env. jusqu\'à la fin.\nRépéter les rangs 1 à 2 encore 4 fois.\n';
/** Point de la vue, en parts de sa largeur et de sa hauteur. */
const at = (u: number, v: number): Promise<Point> => page.eval(`(() => { const b = document.querySelector('#fabric').getBoundingClientRect();
  return { x: b.x + b.width * ${u}, y: b.y + b.height * ${v} }; })()`);
/** Part de la vue couverte par le tricot, apres le prochain dessin. */
const painted = (): Promise<number> => page.eval(`(async () => { for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(r));
  const c = document.querySelector('#fabric canvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++; return n / (d.length / 4); })()`);

test('onglet Tricot : la piece entiere est peinte', async () => {
  await drop('essai.txt', PATTERN);
  await click('.tab', 'Tricot');
  assert.equal(await page.eval('getComputedStyle(document.querySelector("#chart")).visibility'), 'hidden');
  assert.equal(await count('#chart-tools[hidden]'), 1);
  assert.ok(await painted() > 0.05);
  await capture('tricot_jersey');
});

test('clic : une maille, la meme que sur le texte et le diagramme', async () => {
  await page.press(await at(0.5, 0.5));
  assert.match(await text('#selection'), /^Rang [56] \((endroit|envers)\), colonne 6 : (end|env)\.$/);
  assert.equal(await count('.overlay .sel'), 1);
  assert.equal(await count('#text .line.current'), 1);
});

test('glisser : rectangle ; a cote : rien', async () => {
  await page.press(await at(0.01, 0.01), await at(0.99, 0.99));
  assert.match(await text('#selection'), /110 points/);
  await page.press(await at(0.01, 0.01));
  assert.equal(await count('.overlay .sel'), 0);
});

test('modifier depuis le tricot : le texte et le dessin suivent', async () => {
  await page.press(await at(0.5, 0.5));
  await click('.st[aria-label="maille envers"]');
  assert.match(await text('#text'), /Rang [12] : 5 m\. (end|env)\., 1 m\. (end|env)\., m\. (end|env)\. jusqu'à la fin/);
  assert.match(await text('#check'), /comptes justes/);
  assert.ok(await painted() > 0.05);
  await capture('tricot_modifie');
});

test('agrandir, puis voir toute la piece ; retour au diagramme', async () => {
  const before = await painted();
  for (let i = 0; i < 4; i++) await click('#fabric-tools .tab', '+');
  assert.ok(await painted() > before);
  await capture('tricot_agrandi');
  await click('#fabric-tools .tab', 'Ajuster');
  await choose('examples', 'Point plumes');
  await painted();
  await capture('tricot_plumes');
  await choose('examples', 'Bonnet');
  await painted();
  await capture('tricot_bonnet');
  await click('.tab', 'Diagramme');
  assert.equal(await page.eval('getComputedStyle(document.querySelector("#fabric")).visibility'), 'hidden');
});

test('defiler : la bande decouverte se raccorde au reste', async () => {
  await click('.tab', 'Tricot');
  for (let i = 0; i < 5; i++) await click('#fabric-tools .tab', '+');
  // Meme vue peinte par bandes (deux defilements), puis d'un seul tenant (largeur de la vue changee un instant)
  const differ = await page.eval<number>(`(async () => {
    const wait = async () => { for (let i = 0; i < 4; i++) await new Promise((r) => requestAnimationFrame(r)); };
    const host = document.querySelector('#fabric'); const c = host.querySelector('canvas');
    const pixels = () => c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    host.scrollTo(300, 200); await wait(); host.scrollBy(57, 0); await wait(); host.scrollBy(-20, 43); await wait();
    const strips = pixels();
    const [x, y] = [host.scrollLeft, host.scrollTop];
    host.style.right = '1px'; await wait(); host.style.right = ''; host.scrollTo(x, y); await wait();
    const whole = pixels(); let n = 0;
    for (let i = 0; i < whole.length; i += 4) if (Math.abs(whole[i] - strips[i]) > 60 || Math.abs(whole[i + 3] - strips[i + 3]) > 60) n++;
    return n / (whole.length / 4); })()`);
  assert.ok(differ < 0.001, String(differ));
});

test('exporter le tricot en SVG et en PNG', async () => {
  await page.eval(`(() => { window.files = []; const make = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (b) => { window.files.push([b.type, b.size]); return make(b); }; return null; })()`);
  for (const label of ['Tricot SVG', 'Tricot PNG']) {
    await click('#export summary');
    await click('#export-menu button', label);
    await page.eval('new Promise((r) => setTimeout(() => r(null), 1500))');
  }
  const files = await page.eval<[string, number][]>('window.files');
  assert.deepEqual(files.map(([type]) => type), ['image/svg+xml', 'image/svg+xml', 'image/png']);
  assert.ok(files.every(([, size]) => size > 50_000), JSON.stringify(files));
  assert.doesNotMatch(await text('#status'), /impossible/);
});
