// Ouvrir, voir et choisir : scenario joue dans l'ordre, sur la meme page.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { KEYS } from './firefox.ts';
import { capture, cell, choose, click, count, drop, key, page, sample, text } from './harness.ts';

await sample('plumes_eventail');

test('patron ouvert : comptes, aucune selection', async () => {
  assert.match(await text('#title'), /plumes/);
  assert.match(await text('#check'), /12 rangs, 36 m\. : comptes justes/);
  assert.equal(await count('.overlay rect'), 0);
});

test('glisser sur le diagramme : mailles choisies, texte surligne, repetitions marquees', async () => {
  await page.press(await cell(18, 3), await cell(16, 3));
  assert.equal(await text('#selection'), 'Rang 3 (endroit), colonnes 16 à 18 : 3 × 2 m. ens. end.');
  assert.equal(await count('#text .line.current'), 1);
  assert.equal(await text('#text .on'), '[2 m. ens. à l\'end.] 3 fois');
  assert.equal(await count('.overlay .same'), 5);
});

test('Maj etend le rectangle depuis l\'ancre, Ctrl ajoute puis retire', async () => {
  await page.press(await cell(10, 1));
  await page.press(await cell(8, 2), undefined, KEYS.shift);
  assert.match(await text('#selection'), /^Rangs 1, 2, 6 points/);
  await page.press(await cell(20, 5), undefined, KEYS.control);
  assert.match(await text('#selection'), /^Rangs 1, 2, 5, 7 points/);
  await page.press(await cell(20, 5), undefined, KEYS.control);
  assert.match(await text('#selection'), /^Rangs 1, 2, 6 points/);
});

test('numero du rang : rang entier ; Echap : rien', async () => {
  await page.press(await cell(0, 3));
  assert.match(await text('#selection'), /^Rang 3 \(endroit\), colonnes 1 à 36/);
  await key(KEYS.escape);
  assert.equal(await count('.overlay rect'), 0);
});

test('texte vers diagramme, dans les deux langues', async () => {
  await click('#text span', '1 jeté');
  assert.equal(await count('.overlay .sel'), 36);
  await click('.tab', 'EN');
  assert.equal(await text('#text .on'), 'yo');
  await click('#text span', 'Rep rows 1-4');
  assert.match(await text('#selection'), /432 points/);
  await click('.tab', 'FR');
});

test('legende : toutes les mailles d\'un symbole', async () => {
  await click('.symbol', 'jeté');
  assert.match(await text('#selection'), /36 × jeté$/);
});

test('zoom : la selection suit', async () => {
  const before = await page.eval<number>('document.querySelector(".overlay .sel").getBoundingClientRect().width');
  await click('.tab', '+');
  assert.ok(await page.eval<number>('document.querySelector(".overlay .sel").getBoundingClientRect().width') > before);
  await click('.tab', 'Recadrer');
});

test('grand diagramme et notes longues : ouverts sur la premiere maille et sur la piece', async () => {
  await drop('grand.txt', `# Grand\n\n${'Une longue note du patron.\n\n'.repeat(80)}CO 150 sts.\nRows 1-90: k to end.\n`);
  const end = await page.eval<number[]>('(({ scrollLeft: l, scrollTop: t, scrollWidth: w, scrollHeight: h, clientWidth: a, clientHeight: b }) => [w - l - a, h - t - b, l, t])(document.getElementById("chart"))');
  assert.ok((end[0] as number) < 2 && (end[1] as number) < 2 && (end[2] as number) > 0 && (end[3] as number) > 0, String(end));
  assert.ok(await page.eval<boolean>(`(() => { const b = document.getElementById('text').getBoundingClientRect();
    const l = [...document.querySelectorAll('#text .line')].find((x) => x.textContent.startsWith('CO 150')).getBoundingClientRect();
    return l.top >= b.top && l.bottom <= b.bottom; })()`));
});

test('patron faux : erreur montree dans le texte et dans le controle', async () => {
  await drop('faux.txt', '# Faux\n\nCO 10 sts.\nRow 1: k to end. (12 sts)\nRow 2: *p3, k1; rep from * to end.\n');
  assert.match(await text('#check'), /calcul arrêté/);
  assert.ok(await count('#text .error') >= 2);
  await click('.diag', 'annonce');
  assert.match(await text('#text .line.current'), /^Row 1/);
  await capture('erreur');
});

test('ligne non comprise : texte d\'origine a la bonne ligne', async () => {
  await drop('flou.txt', '# Flou\n\nCO 4 sts.\nRow 1: k to end.\nRow 2: frob 3, p to end.\n');
  await click('.diag', 'frob');
  assert.match(await text('#text .marked'), /^Row 2/);
});

test('tailles : relire dans une autre taille', async () => {
  await drop('tailles.txt', '# T\n\nSizes: S (M, L).\n\nCO 8 (10, 12) sts.\nRow 1: k to end.\n');
  assert.match(await text('#check'), /8 m\./);
  await choose('sizes', 'L');
  assert.match(await text('#check'), /12 m\./);
});

test('fichier qui n\'est pas un PDF lisible : dit, patron garde', async () => {
  await drop('x.pdf', '%PDF-1.7 ...');
  assert.match(await text('#status'), /PDF illisible/);
  assert.equal(await count('#pdf iframe'), 0);
  assert.match(await text('#title'), /^T$/);
});

test('exports : fichiers produits', async () => {
  await sample('bonnet');
  await page.eval(`(() => { window.sorties = []; const f = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { if (!this.download) return f.call(this);
      window.sorties.push(fetch(this.href).then((r) => r.blob()).then((b) => [this.download, b.type, b.size])); };
    return null; })()`);
  let made = 0;
  for (const label of ['Patron (JSON)', 'Texte', 'Diagramme SVG', 'Diagramme PNG']) {
    await click('summary');
    await click('#export-menu button', label);
    // l'image PNG se dessine d'abord : on attend le fichier, pas une duree
    made++;
    for (let i = 0; i < 100 && await page.eval<number>('window.sorties.length') < made; i++) await new Promise((r) => setTimeout(r, 100));
  }
  const files = await page.eval<[string, string, number][]>('Promise.all(window.sorties)');
  assert.deepEqual(files.map((f) => f[0].replace(/^.*?(?=(?:_fr)?\.\w+$)/, '')), ['.json', '_fr.txt', '.svg', '.png']);
  for (const [name, , size] of files) assert.ok(size > 200, `${name} : ${size} octets`);
});

test('impression : texte et un diagramme par piece', async () => {
  await page.eval('(window.dispatchEvent(new Event("beforeprint")), null)');
  assert.equal(await count('#print figure'), 2, '80 colonnes : deux feuilles');
  assert.equal(await count('#print .legend svg'), 1);
  assert.match(await text('#print pre'), /Monter 80 m\./);
});

test('page rouverte : dernier patron retrouve', async () => {
  assert.match(await page.eval<string>('localStorage.getItem("mailleur-ami.dernier")'), /Bonnet/);
});

test('telephone : diagramme et tricot ont une hauteur', async () => {
  await page.resize(390, 780);
  const heights = await page.eval<number[]>('[...document.querySelectorAll("#views, #chart")].map((e) => e.getBoundingClientRect().height)');
  await page.resize(1500, 830);
  assert.ok(heights.length === 2 && heights.every((h) => h > 300), heights.join(' '));
});
