// Tricot dessine : voir, choisir et modifier ; scenario joue dans l'ordre, sur la meme page.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BASES, basePattern } from '../../src/base/index.ts';
import { writePattern } from '../../src/model/index.ts';
import { KEYS } from './firefox.ts';
import type { Point } from './firefox.ts';
import { capture, cell, choose, click, count, drop, enter, key, page, sample, text } from './harness.ts';

await enter();

const PATTERN = '# Essai\n\nMonter 11 m.\nRang 1 : m. end. jusqu\'à la fin.\nRang 2 : m. env. jusqu\'à la fin.\nRépéter les rangs 1 à 2 encore 4 fois.\n';
/** Point de la vue, en parts de sa largeur et de sa hauteur. */
const at = (u: number, v: number): Promise<Point> => page.eval(`(() => { const b = document.querySelector('#fabric').getBoundingClientRect();
  return { x: b.x + b.width * ${u}, y: b.y + b.height * ${v} }; })()`);
/** Part de la vue couverte par le tricot a plat, apres le prochain dessin. */
const painted = (): Promise<number> => page.eval(`(async () => { for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(r));
  const c = document.querySelector('#fabric .knitted canvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++; return n / (d.length / 4); })()`);
/** Attend que la piece en volume ait pris sa forme, puis lit ses pixels : part peinte, part bleuie par le choix, et part changee
 * depuis la lecture precedente. */
const solid = (): Promise<{ painted: number; picked: number; changed: number }> => page.eval(`(async () => {
  const wait = async () => { for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(r)); };
  await wait();
  for (let i = 0; i < 200 && /prend sa forme/.test(document.querySelector('#status').textContent); i++) await new Promise((r) => setTimeout(r, 50));
  await wait();
  const c = document.querySelector('#fabric canvas.volume');
  const flat = document.createElement('canvas'); [flat.width, flat.height] = [c.width, c.height];
  const g = flat.getContext('2d'); g.drawImage(c, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data; const old = window.solid; window.solid = d;
  let [painted, picked, changed] = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] > 0) painted++;
    if (d[i + 3] > 0 && d[i + 2] > d[i] + 25) picked++;
    if (!old || old.length !== d.length || [0, 1, 2, 3].some((k) => Math.abs(d[i + k] - old[i + k]) > 30)) changed++;
  }
  const all = d.length / 4; return { painted: painted / all, picked: picked / all, changed: changed / all }; })()`);
const shown = (selector: string): Promise<boolean> => page.eval(`document.querySelector(${JSON.stringify(selector)}).checkVisibility()`);
/** Le bouton « Porté » : montre, enfonce. */
const worn = (): Promise<{ shown: boolean; on: boolean }> => page.eval(`(() => {
  const b = [...document.querySelectorAll('#fabric-tools .tab')].find((x) => x.textContent === 'Porté');
  return { shown: b.checkVisibility(), on: b.classList.contains('on') }; })()`);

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
  await click('#fabric-tools .tab', 'Recadrer');
  await sample('plumes_eventail');
  await painted();
  await capture('tricot_plumes');
  assert.equal((await worn()).shown, false); // piece a plat
  assert.equal(await shown('#fabric .knitted'), true);
  assert.equal(await shown('#fabric canvas.volume'), false);
  await click('.tab', 'Diagramme');
  assert.equal(await page.eval('getComputedStyle(document.querySelector("#fabric")).visibility'), 'hidden');
});

test('bonnet : montre en volume, porte', async () => {
  await sample('bonnet');
  await click('.tab', 'Tricot');
  assert.deepEqual(await worn(), { shown: true, on: true });
  assert.equal(await shown('#fabric canvas.volume'), true);
  assert.equal(await shown('#fabric .knitted'), false);
  const { painted: part, picked } = await solid();
  assert.ok(part > 0.2 && part < 0.95, String(part));
  assert.equal(picked, 0);
  await capture('volume_bonnet');
});

test('volume, clic : une maille, la meme que sur le diagramme', async () => {
  await page.press(await at(0.5, 0.5));
  assert.match(await text('#selection'), /^Tour \d+, colonne \d+ : end\.$/);
  assert.equal(await count('.overlay .sel'), 1);
  assert.equal(await count('#text .line.current'), 1);
  assert.ok((await solid()).picked > 0);
  await capture('volume_maille');
});

test('volume, glisser : la piece tourne, le choix reste', async () => {
  const chosen = await text('#selection');
  await solid();
  await page.press(await at(0.5, 0.5), await at(0.6, 0.45));
  const { changed, painted: part } = await solid();
  assert.ok(changed > 0.05, String(changed));
  assert.ok(part > 0.2);
  assert.equal(await text('#selection'), chosen);
  assert.equal(await count('.overlay .sel'), 1);
  await capture('volume_tourne');
});

test('volume, Maj + glisser : les mailles du rectangle ; a cote : rien', async () => {
  await page.press(await at(0.45, 0.45), await at(0.55, 0.55), KEYS.shift);
  const n = Number(/^Tours \d+ à \d+, (\d+) points/.exec(await text('#selection'))?.[1]);
  assert.ok(n > 4 && n < 100, String(n));
  assert.ok(await count('.overlay .sel') > 1); // un cadre par suite de mailles
  assert.equal(await count('#fabric .choice:not([hidden])'), 0); // le cadre s'efface
  await capture('volume_rectangle');
  await page.press(await at(0.01, 0.01));
  assert.equal(await count('.overlay .sel'), 0);
});

test('bouton Selectionner : glisser choisit, Maj + glisser tourne', async () => {
  await click('#fabric-tools .tab', 'Sélectionner');
  await page.press(await at(0.45, 0.45), await at(0.55, 0.55));
  const chosen = await text('#selection');
  assert.match(chosen, /^Tours \d+ à \d+, \d+ points/);
  await capture('volume_selectionner');
  await solid();
  await page.press(await at(0.5, 0.5), await at(0.6, 0.5), KEYS.shift);
  assert.ok((await solid()).changed > 0.05);
  assert.equal(await text('#selection'), chosen);
  await click('#fabric-tools .tab', 'Sélectionner');
  await page.press(await at(0.6, 0.5), await at(0.5, 0.5));
  assert.equal(await text('#selection'), chosen);
  await page.press(await at(0.01, 0.01));
});

test('volume : etale au sol, puis porte de nouveau', async () => {
  await solid();
  await click('#fabric-tools .tab', 'Porté');
  const laid = await solid();
  assert.deepEqual(await worn(), { shown: true, on: false });
  assert.equal(await shown('#fabric canvas.volume'), true);
  assert.equal(await shown('#fabric .knitted'), false);
  assert.ok(laid.painted > 0.05 && laid.changed > 0.05, JSON.stringify(laid));
  await capture('volume_etale');
  await click('#fabric-tools .tab', 'Porté');
  const back = await solid();
  assert.deepEqual(await worn(), { shown: true, on: true });
  assert.equal(await shown('#fabric canvas.volume'), true);
  assert.ok(back.painted > 0.2 && back.changed > 0.05, JSON.stringify(back));
});

test('volume : ce qu\'on choisit ailleurs se montre, la piece tourne au besoin', async () => {
  // Deux mailles opposees du tour 20 : l'une au moins est cachee au depart
  for (const column of [20, 60]) {
    await click('.tab', 'Diagramme');
    await page.press(await cell(column, 20));
    assert.equal(await text('#selection'), `Tour 20, colonne ${column} : end.`);
    await click('.tab', 'Tricot');
    assert.ok((await solid()).picked > 0, `colonne ${column}`);
  }
  // De pres, les cotes du bas sont hors de la vue
  for (let i = 0; i < 6; i++) await click('#fabric-tools .tab', '+');
  await solid();
  await click('#text .line span', 'Tours 1 à 8');
  assert.match(await text('#selection'), /^Tours 1 à 8, /);
  const { picked, changed } = await solid();
  assert.ok(picked > 0 && changed > 0.05, JSON.stringify({ picked, changed }));
  await capture('volume_texte');
});

test('volume : sommet du bonnet choisi dans le texte', async () => {
  await click('#fabric-tools .tab', 'Recadrer');
  await click('#text .line span', 'Tour 39');
  assert.match(await text('#selection'), /^Tour 39, /);
  assert.ok((await solid()).picked > 0);
});

test('tube au titre neutre : en volume, etale, sans bouton', async () => {
  await drop('tube.txt', '# Essai\n\nMonter 40 m. en rond.\nTour 1 : m. end. jusqu\'à la fin.\nRépéter le tour 1 encore 19 fois.\n');
  assert.ok((await solid()).painted > 0.05);
  assert.equal(await shown('#fabric canvas.volume'), true);
  assert.equal(await shown('#fabric .knitted'), false);
  assert.equal((await worn()).shown, false);
  await capture('volume_tube');
});

/** Menu du type d'ouvrage : choix montre, et tous ceux qu'il propose. */
const kind = (): Promise<{ shown: boolean; value: string; all: string[] }> => page.eval(`(() => { const s = document.querySelector('#kind');
  return { shown: s.checkVisibility(), value: s.selectedOptions[0]?.textContent ?? '', all: [...s.options].map((o) => o.textContent) }; })()`);

test('type d\'ouvrage : choisi a la place de celui devine, annulable ; rien a enfiler : pas de menu', async () => {
  const b = BASES.find((x) => x.id === 'hat')!;
  await drop('neutre.json', writePattern({ ...basePattern(b, b.sizes[0]!.values, { sts: 22, rows: 30 }), title: 'Modele 12' }));
  await click('.tab', 'Tricot');
  await solid();
  const before = await kind();
  assert.deepEqual([before.shown, before.all.slice(1)], [true, ['Haut', 'Bonnet', 'Tour de cou', 'Moufle ou gant', 'Chaussette', 'Pièce par pièce']]);
  await choose('kind', 'Tour de cou');
  assert.ok((await solid()).changed > 0.02);
  assert.deepEqual([(await kind()).value, await worn()], ['Tour de cou', { shown: true, on: true }]);
  await choose('kind', 'Bonnet');
  assert.ok((await solid()).changed > 0.02, 'autre corps, autre forme');
  await capture('type_bonnet');
  await choose('kind', 'Pièce par pièce');
  assert.ok((await solid()).painted > 0.02);
  assert.equal((await worn()).shown, false);
  await key('z', KEYS.control);
  assert.equal((await kind()).value, 'Bonnet');
  await choose('kind', 'Auto');
  assert.equal((await kind()).value, before.value);
  await choose('kind', 'Chaussette');
  await page.reload();
  await enter();
  await click('.tab', 'Tricot');
  await solid();
  assert.equal((await kind()).value, 'Chaussette', 'garde a la reouverture');
  await drop('essai.txt', PATTERN);
  await click('.tab', 'Tricot');
  assert.equal((await kind()).shown, false);
});

test('defiler : la bande decouverte se raccorde au reste', async () => {
  await drop('grand.txt', '# Essai\n\nMonter 80 m.\nRang 1 : m. end. jusqu\'à la fin.\nRang 2 : m. env. jusqu\'à la fin.\nRépéter les rangs 1 à 2 encore 39 fois.\n');
  assert.equal(await shown('#fabric .knitted'), true);
  await click('#fabric-tools .tab', 'Recadrer');
  for (let i = 0; i < 5; i++) await click('#fabric-tools .tab', '+');
  // Meme vue peinte par bandes (deux defilements), puis d'un seul tenant (largeur de la vue changee un instant)
  const differ = await page.eval<number>(`(async () => {
    const wait = async () => { for (let i = 0; i < 4; i++) await new Promise((r) => requestAnimationFrame(r)); };
    const host = document.querySelector('#fabric'); const c = host.querySelector('.knitted canvas');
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

test('bonnet et moufle dans un meme patron : un ouvrage a la fois, celui de la piece choisie', async () => {
  const [hat, hand] = [['hat', 'Enfant'], ['mittens', 'Enfant 4 ans']].map(([id, size]) => {
    const b = BASES.find((x) => x.id === id)!;
    return basePattern(b, b.sizes.find((s) => s.name === size)!.values, { sts: 22, rows: 30 });
  }) as [ReturnType<typeof basePattern>, ReturnType<typeof basePattern>];
  await drop('ensemble.json', writePattern({ ...hat, title: 'Ensemble', pieces: [...hat.pieces, ...hand.pieces], joins: [...(hat.joins ?? []), ...(hand.joins ?? [])] }));
  await click('.tab', 'Tricot');
  await solid();
  assert.deepEqual(await worn(), { shown: true, on: true });
  await capture('ensemble_bonnet');
  await choose('pieces', hand.pieces[0]!.name);
  const mitten = await solid();
  assert.ok(mitten.painted > 0.05 && mitten.changed > 0.05, JSON.stringify(mitten));
  await capture('ensemble_moufle');
  // Une maille cliquee est celle de la moufle, pas du bonnet
  await page.press(await at(0.5, 0.5));
  assert.equal(await page.eval('Number(document.querySelector("#pieces").value) > 0'), true);
  assert.match(await text('#selection'), /^Tour \d+/);
  assert.ok((await solid()).picked > 0);
});

/** Fichiers produits par « Exporter » : nom, type, et pour une image sa taille et la part qui n'est pas blanche. */
interface Made { name: string; type: string; size: number; width?: number; height?: number; inked?: number }
async function exported(...labels: string[]): Promise<Made[]> {
  await page.eval(`(() => { window.made = [];
    HTMLAnchorElement.prototype.click = function () { window.made.push(fetch(this.href).then((r) => r.blob()).then(async (b) => {
      const file = { name: this.download, type: b.type, size: b.size };
      if (b.type !== 'image/png') return file;
      const i = await createImageBitmap(b); const c = document.createElement('canvas'); [c.width, c.height] = [i.width, i.height];
      const g = c.getContext('2d'); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data;
      let n = 0; for (let k = 0; k < d.length; k += 4) if (d[k + 3] > 0 && d[k] + d[k + 1] + d[k + 2] < 720) n++;
      return { ...file, width: i.width, height: i.height, inked: n / (d.length / 4) }; })); };
    return null; })()`);
  for (const [i, label] of labels.entries()) {
    await click('#export summary');
    await click('#export-menu button', label);
    await page.eval(`(async () => { for (let i = 0; i < 300 && window.made.length <= ${i}; i++) await new Promise((r) => setTimeout(r, 100)); return null; })()`);
  }
  assert.doesNotMatch(await text('#status'), /impossible/);
  return page.eval('Promise.all(window.made)');
}
const svgOffered = (): Promise<boolean> => page.eval(`![...document.querySelectorAll('#export-menu button')].find((b) => b.textContent === 'Tricot SVG').hidden`);

test('exporter une piece a plat : SVG et PNG', async () => {
  await drop('essai.txt', PATTERN);
  assert.equal(await svgOffered(), true);
  const [svg, png] = await exported('Tricot SVG', 'Tricot PNG');
  assert.deepEqual([svg!.name, svg!.type, png!.name, png!.type], ['essai_tricot.svg', 'image/svg+xml', 'essai_tricot.png', 'image/png']);
  assert.ok(svg!.size > 10_000 && png!.inked! > 0.5, JSON.stringify([svg, png]));
});

test('exporter un ouvrage en volume : PNG tel que l\'onglet le montre, sans la selection', async () => {
  await sample('bonnet');
  await click('.tab', 'Diagramme'); // la forme se calcule sans que l'onglet Tricot soit ouvert
  assert.equal(await svgOffered(), false);
  const [front] = await exported('Tricot PNG');
  assert.equal(Math.max(front!.width!, front!.height!), 3000);
  assert.ok(front!.inked! > 0.4 && front!.inked! < 0.95, JSON.stringify(front));
  await click('.tab', 'Tricot');
  await solid();
  await page.press(await at(0.5, 0.5));
  assert.ok((await solid()).picked > 0);
  const [chosen] = await exported('Tricot PNG');
  assert.deepEqual(chosen, front);
  await page.press(await at(0.5, 0.5), await at(0.5, 0.8));
  const [turned] = await exported('Tricot PNG');
  assert.notEqual(turned!.size, front!.size);
});

test('imprimer : l\'ouvrage en volume avant le texte ; piece a plat : aucune image', async () => {
  await page.eval('(window.print = () => window.dispatchEvent(new Event("beforeprint")), null)');
  await sample('chaussette_talon_rapporte');
  await click('#export summary');
  await click('#export-menu button', 'Imprimer');
  await page.eval(`(async () => { for (let i = 0; i < 300 && !document.querySelector('#print pre'); i++) await new Promise((r) => setTimeout(r, 100)); return null; })()`);
  assert.equal(await count('#print .pictures canvas'), 1);
  assert.equal(await page.eval(`(() => { const c = document.querySelector('#print .pictures canvas'); return Math.max(c.width, c.height); })()`), 1600);
  await drop('essai.txt', PATTERN);
  await page.eval('(window.dispatchEvent(new Event("beforeprint")), null)');
  assert.equal(await count('#print .pictures canvas'), 0);
});
