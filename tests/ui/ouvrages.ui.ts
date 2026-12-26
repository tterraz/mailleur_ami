// « Mes ouvrages » : scenario joue dans l'ordre, sur la meme page.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { openDocument, moveTo, saveWork } from '../../src/app/index.ts';
import { JACKET } from '../pdf_maker.ts';
import { capture, cell, choose, click, count, drop, enter, key, page, pick, text } from './harness.ts';

const shown = (id: string): Promise<boolean> => page.eval(`document.getElementById("${id}").open`);
const titles = (): Promise<string[]> => page.eval('[...document.querySelectorAll(".work b")].map((x) => x.textContent)');
const facts = (i: number): Promise<string> => page.eval(`document.querySelectorAll(".work span")[${i}].textContent`);
const row = (title: string, button: string): Promise<null> => page.eval(`(() => {
  const w = [...document.querySelectorAll('.work')].find((x) => x.querySelector('b').textContent.startsWith(${JSON.stringify(title)}));
  [...w.querySelectorAll('button')].find((b) => b.textContent.startsWith(${JSON.stringify(button)})).click(); return null; })()`);
/** Attend qu'une condition de la page soit vraie. */
const until = async (condition: string): Promise<void> => {
  for (let i = 0; i < 60; i++) {
    if (await page.eval<boolean>(condition)) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  assert.fail(`attendu : ${condition}`);
};
const HAT = readFileSync(join(import.meta.dirname, '../patrons/justes/bonnet.json'), 'utf8');
const done = async (times: number): Promise<void> => { for (let i = 0; i < times; i++) await click('#row-done'); };

test('versions d\'avant : dernier patron et avancement repris', async () => {
  const hat = openDocument('bonnet.json', HAT);
  const scarf = openDocument('echarpe.txt', '# Echarpe\n\nMonter 8 m.\nRangs 1 à 6 : m. end. jusqu\'à la fin.\n');
  const works = moveTo(moveTo({}, hat, 0, 3, 0, 1), scarf, 0, 5, 0, 2);
  await page.eval(`(() => { localStorage.setItem('mailleur-ami.dernier', ${JSON.stringify(JSON.stringify(saveWork(hat, {}, 1).doc))});
    localStorage.setItem('mailleur-ami.suivi', ${JSON.stringify(JSON.stringify(works))}); return null; })()`);
  await page.reload();
  assert.match(await text('#welcome-resume'), /Bonnet/);
  await enter();
  assert.equal(await page.eval('localStorage.getItem("mailleur-ami.dernier")'), null);
  await click('#works');
  assert.match(await facts(0), /^ouvert · 2 rangs sur/);
  await click('#library-close');
  // l'avancement d'un patron dont on n'avait pas garde le texte attend son fichier
  await drop('echarpe.txt', scarf.source);
  await click('#works');
  assert.deepEqual([(await titles())[0], (await facts(0)).slice(0, 23)], ['Echarpe', 'ouvert · 4 rangs sur 6 ']);
  await click('#library-close');
});

test('un autre patron ouvert : les modifications et le rang du premier restent, page rechargee', async () => {
  await click('#works');
  await row('Bonnet', 'Bonnet');
  assert.equal(await shown('library'), false);
  await page.eval('(document.activeElement.blur(), null)');
  await page.press(await cell(3, 5));
  await key('\uE017'); // Suppr : la maille choisie disparait, le patron est modifie
  await click('#follow-toggle');
  await done(2);
  const rank = await text('#now .where');
  await click('#follow-toggle');
  const check = await text('#check');
  await drop('echarpe.txt', '# Echarpe\n\nMonter 8 m.\nRangs 1 à 6 : m. end. jusqu\'à la fin.\n');
  assert.match(await text('#status'), /déjà dans « Mes ouvrages »/);
  await page.reload();
  assert.match(await text('#welcome-resume'), /Echarpe/);
  await click('#welcome-works');
  await capture('ouvrages');
  assert.match(await facts(1), /modifié/);
  await row('Bonnet', 'Bonnet');
  assert.deepEqual([await shown('library'), await shown('welcome')], [false, false]);
  assert.equal(await text('#check'), check);
  await click('#follow-toggle');
  assert.equal(await text('#now .where'), rank);
  await click('#follow-toggle');
});

test('PDF : garde avec l\'ouvrage', async () => {
  await drop('small_jacket.pdf', JACKET);
  await drop('echarpe.txt', '# Echarpe\n\nMonter 8 m.\nRangs 1 à 6 : m. end. jusqu\'à la fin.\n');
  assert.equal(await count('#pdf iframe'), 0);
  await page.reload();
  await click('#welcome-works');
  await row('small jacket', 'small jacket');
  await until('document.querySelectorAll("#pdf iframe").length === 1');
  await page.reload();
  await until('document.querySelectorAll("#pdf iframe").length === 1');
  await enter();
  assert.equal(await text('#title'), 'small jacket');
  assert.equal(await page.eval('fetch(document.querySelector("#pdf iframe").src.replace(/#.*/, "")).then((r) => r.text()).then((t) => t.startsWith("%PDF-"))'), true);
});

test('recommencer a neuf : patron d\'origine, l\'autre reste', async () => {
  await click('#works');
  await row('Bonnet', 'Recommencer');
  await until('!document.getElementById("library").open');
  await click('#works');
  assert.deepEqual((await titles()).filter((t) => t.startsWith('Bonnet')).length, 2);
  assert.doesNotMatch(await facts(0), /modifié|rangs? sur/);
  await capture('ouvrages_neuf');
  await click('#library-close');
});

test('renommer : dans la liste, l\'en-tete et apres rechargement ; un nom vide rend celui du patron', async () => {
  const rename = async (from: string, to: string): Promise<void> => {
    await click('#works');
    await row(from, '✎');
    await page.eval(`(() => { const i = document.querySelector('.work input'); i.value = ${JSON.stringify(to)}; i.form.requestSubmit(); return null; })()`);
    await until('!document.querySelector(".work input")');
    await click('#library-close');
  };
  const shownFirst = await text('#title');
  await rename(shownFirst, 'Bonnet de Zoé');
  assert.equal(await text('#title'), 'Bonnet de Zoé');
  await page.reload();
  assert.match(await text('#welcome-resume'), /Bonnet de Zoé/);
  await enter();
  await rename('Bonnet de Zoé', '');
  assert.equal(await text('#title'), shownFirst);
});

test('autre taille d\'un ouvrage commence : un nouvel ouvrage ; l\'ancien se rouvre sur sa piece', async () => {
  const body = (n: string): string => `Monter ${n} m.\nRangs 1 à 2 : m. end. jusqu'à la fin.\n`;
  await drop('pull.txt', `# Pull a tailles\n\nTailles : S (M, L).\n\n## Corps\n\n${body('8 (10, 12)')}\n## Manche\n\n${body('4 (5, 6)')}`);
  const sizes = async (): Promise<string[]> => {
    await click('#works');
    const all = await page.eval<string[]>('[...document.querySelectorAll(".work")].filter((w) => /Pull a/.test(w.textContent)).map((w) => /taille (\\w+)/.exec(w.textContent)[1])');
    await click('#library-close');
    return all;
  };
  await choose('sizes', 'M');
  assert.deepEqual(await sizes(), ['M'], 'rien de fait : la taille change');
  await choose('pieces', 'Manche');
  await click('#follow-toggle');
  await done(3);
  assert.match(await text('#now .where'), /Exemplaire 1 sur 2 fini/);
  await capture('suivi_exemplaire');
  await click('#copy-next');
  assert.equal(await text('#now .copy'), 'Exemplaire 2 sur 2');
  await click('#row-back');
  assert.match(await text('#now .where'), /Exemplaire 1 sur 2 fini/);
  await click('#copy-next');
  await click('#follow-toggle');
  await choose('sizes', 'L');
  assert.match(await text('#status'), /Nouvel ouvrage/);
  assert.deepEqual(await sizes(), ['L', 'M']);
  await click('#works');
  await page.eval('([...document.querySelectorAll(".work")].find((w) => /taille M/.test(w.textContent)).querySelector(".work-open").click(), null)');
  assert.equal(await page.eval('document.getElementById("pieces").selectedOptions[0].textContent'), 'Manche');
  await page.reload();
  await enter();
  await click('#follow-toggle');
  assert.equal(await text('#now .copy'), 'Exemplaire 2 sur 2');
  await done(3);
  assert.equal(await text('#now .tool'), 'Passer à : Corps');
  await page.eval('(() => { const t = document.getElementById("piece-times"); t.value = "3"; t.dispatchEvent(new Event("change")); return null; })()');
  assert.equal(await text('#copy-next'), 'Commencer l\'exemplaire 3');
  await click('#follow-toggle');
});

test('echantillon change apres une modification : un nouvel ouvrage, le modifie reste', async () => {
  await drop('hem.txt', 'Gauge: 20 sts = 10 cm\n### Hem\nCast on 9 sts.\nWork 10 cm in stockinette.\nBind off.\n');
  await page.press(await cell(3, 5));
  await page.eval('(document.querySelectorAll("#tools .st")[1].click(), null)'); // maille envers
  const all = async (): Promise<string[]> => {
    await click('#works');
    const facts = await page.eval<string[]>('[...document.querySelectorAll(".work")].filter((w) => w.querySelector("b").textContent === "hem").map((w) => w.querySelector("span").textContent)');
    await click('#library-close');
    return facts.map((f) => (/modifié/.test(f) ? 'modifié' : 'neuf'));
  };
  assert.deepEqual(await all(), ['modifié']);
  await page.eval('(() => { const g = document.getElementById("gauge"); g.value = "40"; g.dispatchEvent(new Event("change")); return null; })()');
  assert.match(await text('#status'), /Nouvel ouvrage/);
  assert.deepEqual(await all(), ['neuf', 'modifié']);
});

test('deux projets vides : deux ouvrages, ranges une fois touches', async () => {
  const blanks = async (): Promise<number> => (await titles()).filter((t) => t === 'Sans titre').length;
  for (const n of [1, 2]) {
    await page.reload();
    await click('#welcome-blank');
    await click('#works');
    assert.equal(await blanks(), n - 1);
    await click('#library-close');
    await pick('Teinte du fil', '#aa5500');
    await click('#works');
    assert.equal(await blanks(), n);
    await click('#library-close');
  }
});

test('supprimer, retablir ; l\'ouvrage montre laisse un projet vide', async () => {
  await click('#works');
  const before = await titles();
  await row('small jacket', 'Supprimer');
  await until('!document.getElementById("library-restore").hidden');
  assert.equal((await titles()).length, before.length - 1);
  await click('#library-restore');
  await until('document.getElementById("library-restore").hidden');
  assert.deepEqual((await titles()).sort(), [...before].sort());
  await row('Sans titre', 'Supprimer');
  await until('!document.getElementById("library-restore").hidden');
  assert.equal(await count('.work.on'), 0);
  await page.reload();
  await click('#welcome-works');
  assert.equal((await titles()).length, before.length - 1);
  await click('#library-close');
  await enter();
});

test('faire de la place : tailles, PDF seul, puis plusieurs ouvrages a la fois ; retablir', async () => {
  const tick = (title: string): Promise<null> => page.eval(`(() => {
    [...document.querySelectorAll('.work-pick')].find((x) => x.querySelector('b').textContent.startsWith(${JSON.stringify(title)})).querySelector('input').click(); return null; })()`);
  const pdfs = (): Promise<number> => page.eval(`new Promise((ok) => { indexedDB.open('mailleur-ami').onsuccess = (e) => { const db = e.target.result;
    db.transaction('pdf').objectStore('pdf').count().onsuccess = (r) => { db.close(); ok(r.target.result); }; }; })`);
  await click('#works');
  const before = (await titles()).sort();
  await click('#library-clean');
  await until('document.querySelectorAll(".work-pick").length > 0');
  assert.deepEqual((await titles()).sort(), before);
  assert.match(await text('#library-note'), new RegExp(`^${before.length} ouvrages, [\\d,]+ [KM]o\\.`));
  assert.equal(await page.eval('document.getElementById("library-drop").disabled'), true);
  assert.equal(await count('#library-export:not([hidden])'), 0);
  await tick('small jacket');
  assert.match(await text('#library-drop-pdf'), /^Enlever 1 PDF \([\d,]+ [KM]o\)$/);
  await capture('ouvrages_place');
  // boutons visibles sans defiler, sur un petit ecran aussi
  await page.resize(390, 600);
  assert.deepEqual(await page.eval('[...document.querySelectorAll("#library .tools button")].filter((b) => b.checkVisibility() && b.getBoundingClientRect().bottom > innerHeight).map((b) => b.id)'), []);
  await page.resize(1500, 830);
  const kept = await pdfs();
  await click('#library-drop-pdf');
  await until('!document.getElementById("library-restore").hidden');
  assert.deepEqual([(await titles()).sort(), await pdfs()], [before, kept - 1]);
  assert.match(await text('#library-note'), /^1 PDF enlevé ;/);
  await click('#library-restore');
  await until('document.getElementById("library-restore").hidden');
  await until('/dont PDF/.test(document.getElementById("library-list").textContent)');
  assert.equal(await pdfs(), kept);
  await click('#library-all');
  assert.match(await text('#library-drop'), new RegExp(`^Supprimer ${before.length} ouvrages \\(`));
  await tick('small jacket');
  await click('#library-drop');
  await until('document.querySelectorAll(".work-pick").length === 1');
  await until('!document.getElementById("library-restore").hidden');
  await click('#library-restore');
  await until(`document.querySelectorAll('.work-pick').length === ${before.length}`);
  await click('#library-done');
  assert.deepEqual((await titles()).sort(), before);
  assert.equal(await count('#library-export:not([hidden])'), 1);
  await click('#library-close');
});

test('tout exporter, supprimer, importer : tout revient, PDF compris', async () => {
  await page.eval(`(() => { const f = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { if (!this.download) return f.call(this); window.sortie = fetch(this.href).then((r) => r.text()); }; return null; })()`);
  await click('#works');
  const before = (await titles()).sort();
  await click('#library-export');
  await until('!!window.sortie');
  const file = await page.eval<string>('window.sortie');
  for (let n = before.length; n > 0; n--) {
    await page.eval('([...document.querySelectorAll(".work button")].find((b) => b.textContent === "Supprimer").click(), null)');
    await until(`document.querySelectorAll('.work').length === ${n - 1}`);
  }
  await capture('ouvrages_aucun');
  await drop('mailleur_ouvrages.json', file);
  await until(`document.querySelectorAll('.work').length === ${before.length}`);
  await until('/importés/.test(document.getElementById("library-note").textContent)');
  assert.deepEqual((await titles()).sort(), before);
  await row('small jacket', 'small jacket');
  await until('document.querySelectorAll("#pdf iframe").length === 1');
  await drop('mailleur_ouvrages.json', file);
  assert.match(await text('#library-note'), /déjà à jour/);
  await click('#library-close');
});

test('meme ouvrage dans un autre onglet : l\'avancement suit, et une modification se garde encore', async () => {
  const source = '# Deux onglets\n\nMonter 8 m.\nRangs 1 à 6 : m. end. jusqu\'à la fin.\n';
  await drop('onglets.txt', source);
  const doc = openDocument('onglets.txt', source);
  const news = saveWork(doc, moveTo({}, doc, 0, 4, 0, 1), Date.now() + 1000);
  await page.eval(`(new BroadcastChannel('mailleur-ami').postMessage({ put: ${JSON.stringify(news)} }), null)`);
  await click('#follow-toggle');
  await until('/Rang 4sur/.test(document.querySelector("#now .where").textContent.replace(/\\s+/g, " "))');
  await click('#follow-toggle');
  await pick('Teinte du fil', '#aa5500');
  await page.reload();
  await enter();
  assert.equal(await count('#chart rect[fill="#aa5500"]'), 48);
  await click('#works');
  assert.match(await facts(0), /3 rangs sur 6/);
  await click('#library-close');
});

test('stockage plein : dit, et de nouveau garde ensuite', async () => {
  await page.eval(`(() => { window.put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = () => { throw new DOMException('plein', 'QuotaExceededError'); }; return null; })()`);
  await drop('neuf.txt', '# Neuf\n\nMonter 4 m.\nRang 1 : m. end. jusqu\'à la fin.\n');
  assert.match(await text('#status'), /Ouvrages non gardés/);
  await click('#works');
  assert.match(await text('#library-note'), /refuse de garder/);
  await click('#library-close');
  await capture('ouvrages_refus');
  await page.eval('(IDBObjectStore.prototype.put = window.put, null)');
  await pick('Teinte du fil', '#aa5500');
  await until('document.getElementById("status").textContent === ""');
});

test('stockage plein, puis un ouvrage supprime : ce qui etait refuse est range', async () => {
  await page.eval(`(() => { IDBObjectStore.prototype.put = () => { throw new DOMException('plein', 'QuotaExceededError'); }; return null; })()`);
  await drop('tardif.txt', '# Tardif\n\nMonter 4 m.\nRang 1 : m. end. jusqu\'à la fin.\n');
  await page.eval('(IDBObjectStore.prototype.put = window.put, null)');
  await click('#works');
  await row('Neuf', 'Supprimer');
  await until('!document.getElementById("library-restore").hidden');
  assert.doesNotMatch(await text('#library-note'), /refuse de garder/);
  await page.reload();
  await click('#welcome-works');
  assert.ok((await titles()).includes('Tardif'));
  await click('#library-close');
  await enter();
});
