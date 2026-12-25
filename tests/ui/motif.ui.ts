import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BASES, basePattern } from '../../src/base/index.ts';
import { writePattern } from '../../src/model/index.ts';
import { STARTERS } from '../../src/motif/index.ts';
import { capture, cell, centre, choose, click, count, drop, enter, key, page, text } from './harness.ts';
import { KEYS } from './firefox.ts';
import type { Point } from './firefox.ts';

await enter();

/** Motifs de depart, avant ceux qu'on dessine. */
const GIVEN = STARTERS.length;

/** Centre d'une maille de la grille du motif : colonne depuis la droite et rang depuis le bas, comme ils sont numerotes. */
const spot = (column: number, row: number): Promise<Point> => page.eval(`(() => {
  const b = document.querySelector('#motif-grid canvas').getBoundingClientRect();
  const v = (id) => Number(document.getElementById(id).value);
  const [w, h] = [(b.width - 30) / v('motif-width'), (b.height - 18) / v('motif-height')];
  return { x: b.left + b.width - 30 - (${column} - 0.5) * w, y: b.top + b.height - 18 - (${row} - 0.5) * h }; })()`);
const set = (selector: string, value: string): Promise<null> => page.eval(`(() => { const i = document.querySelector(${JSON.stringify(selector)});
  i.value = ${JSON.stringify(value)}; for (const t of ['input', 'change']) i.dispatchEvent(new Event(t, { bubbles: true })); return null; })()`);
const wait = (ms: number): Promise<null> => page.eval(`new Promise((r) => setTimeout(() => r(null), ${ms}))`);
/** Mailles de chaque teinte du motif garde a la place `i`, apres les motifs de depart. */
const stored = (i: number): Promise<{ name: string; width: number; height: number; colors: string[]; sizes: number[] }> => page.eval(`(() => {
  const m = JSON.parse(localStorage.getItem('mailleur-ami.motifs')).motifs[${GIVEN + i}];
  return { name: m.name, width: m.width, height: m.height, colors: m.colors, sizes: m.colors.map((_, k) => m.cells.filter((c) => c === k).length) }; })()`);
const coloured = (color: string): Promise<number> => count(`#chart rect[fill="${color}"]`);

test('dessiner : crayon, symetrie, remplissage, annuler ; le motif est garde', async () => {
  await click('#jacquard');
  assert.equal(await count('#motif[open]'), 1);
  assert.equal(await count('#motif-list button'), GIVEN);
  await set('#motif-width', '8');
  await set('#motif-height', '6');
  await page.press(await spot(8, 1), await spot(8, 6));
  assert.deepEqual((await stored(0)).sizes, [42, 6]);
  await click('#motif-tools .tool', 'Symétrie ↔');
  await page.press(await spot(7, 3));
  assert.deepEqual((await stored(0)).sizes, [40, 8]);
  await click('#motif-tools .tool', 'Remplir');
  await page.press(await spot(4, 1));
  assert.deepEqual((await stored(0)).sizes, [0, 48]);
  await click('#motif-tools .tool', 'Annuler');
  assert.deepEqual((await stored(0)).sizes, [40, 8]);
  await click('#motif-tools .tool', 'Crayon');
  await set('#motif-name', 'Cadre');
  assert.equal(await text('#motif-list button.on'), 'Cadre');
  assert.match(await text('#motif-floats'), /22 m\. et 30 rangs/);
  await capture('motif_dessin');
});

test('couleurs : ajouter, changer de teinte, retirer', async () => {
  await click('#motif-colors .tool', '+ couleur');
  await page.press(await spot(4, 4));
  assert.equal((await stored(0)).sizes[2], 2); // symetrie
  await set('#motif-colors input[title^="Changer la teinte : Couleur 2"]', '#118844');
  assert.equal((await stored(0)).colors[2], '#118844');
  assert.match(await text('#motif-floats'), /Plus de deux couleurs dans le rang/);
  await click('#motif-colors .tool', '− couleur');
  assert.equal((await stored(0)).colors.length, 2);
});

test('poser partout, annuler, puis poser dans la selection', async () => {
  const [, ink] = (await stored(0)).colors as [string, string];
  await set('#place-form [name=layout]', 'all');
  await wait(300);
  await capture('motif_pose');
  await click('#place-ok');
  assert.equal(await count('#motif[open]'), 0);
  assert.match(await text('#status'), /Motif posé : Cadre/);
  const all = await coloured(ink);
  assert.ok(all > 40, String(all));
  assert.equal(await count('.yarn') >= 2, true);
  await key('z', KEYS.control);
  assert.equal(await coloured(ink), 0);
});

test('image : deux couleurs, largeur reglable ; dupliquer, supprimer, retablir', async () => {
  await click('#jacquard');
  await page.eval(`(async () => { const c = document.createElement('canvas'); c.width = 400; c.height = 300; const g = c.getContext('2d');
    g.fillStyle = '#f0e8d8'; g.fillRect(0, 0, 400, 300); g.fillStyle = '#802020'; g.beginPath(); g.arc(200, 150, 100, 0, 7); g.fill();
    const b = await new Promise((r) => c.toBlob(r)); const d = new DataTransfer(); d.items.add(new File([b], 'rond_rouge.png', { type: 'image/png' }));
    document.getElementById('motif').dispatchEvent(new DragEvent('drop', { dataTransfer: d, cancelable: true, bubbles: true })); return null; })()`);
  await wait(400);
  let m = await stored(1);
  assert.deepEqual([m.name, m.width, m.height, m.colors[0]], ['rond rouge', 40, 41, '#f0e8d8']);
  assert.match(m.colors[1] as string, /^#[78].2.2.$/); // bords adoucis compris, a un cheveu pres
  const part = (m.sizes[1] as number) / (40 * 41);
  assert.ok(Math.abs(part - (Math.PI * 100 * 100) / (400 * 300)) < 0.02, String(part)); // aussi rond que l'image
  await set('#picture-width', '30');
  m = await stored(1);
  assert.deepEqual([m.width, m.height], [30, 31]);
  await wait(300);
  // La moitie gauche de l'image : le rond y est coupe par le bord droit
  const box: { x: number; y: number; w: number; h: number } = await page.eval(`(() => { const b = document.getElementById('picture-crop').getBoundingClientRect();
    return { x: b.left, y: b.top, w: b.width, h: b.height }; })()`);
  await page.press({ x: box.x + 1, y: box.y + 1 }, { x: box.x + box.w / 2, y: box.y + box.h - 1 });
  m = await stored(1);
  assert.equal(m.width, 30);
  assert.ok(m.height > 55 && m.height < 66, String(m.height)); // deux fois plus haute que large, a peu pres
  await capture('motif_image');
  await click('#picture-whole');
  m = await stored(1);
  assert.deepEqual([m.width, m.height], [30, 31]);
  await click('#motif-copy');
  assert.equal(await count('#motif-list button'), GIVEN + 3);
  await click('#motif-delete');
  await click('#motif-delete');
  assert.equal(await count('#motif-list button'), GIVEN + 1);
  await click('#motif-restore');
  assert.equal(await count('#motif-list button'), GIVEN + 2);
  await click('#motif-close');
});

test('fichier de motifs : ouvert comme un patron, range sans doublon ; motifs retrouves au retour', async () => {
  const file = JSON.stringify({ format: 'mailleur-motifs', version: 1, motifs: [{ name: 'Damier', width: 2, height: 2, colors: ['#ffffff', '#000000'], cells: [0, 1, 1, 0] }] });
  await drop('motifs.json', file);
  assert.equal(await text('#motif-list button.on'), 'Damier');
  assert.match(await text('#motif-floats'), /1 motif ajouté sur 1/);
  await click('#motif-close');
  await drop('motifs.json', file);
  assert.equal(await count('#motif-list button'), GIVEN + 3);
  assert.equal(await centre('#motif-list button', 'Damier').then(() => true), true);
});

test('toutes les pieces : une seule etape, les pieces sans jersey sont nommees', async () => {
  await click('#motif-close');
  const pull = BASES.find((b) => b.id === 'pull');
  assert.ok(pull);
  await drop('pull.json', writePattern(basePattern(pull, pull.sizes[0]?.values ?? {}, { sts: 14, rows: 18 })));
  await click('#jacquard');
  await click('#motif-list button', 'Cadre');
  await set('#place-form [name=piece]', 'every');
  assert.equal(await page.eval('document.querySelector("#place-form [name=layout]").value'), 'all');
  await page.eval(`(async () => { for (let i = 0; i < 40 && !document.getElementById('place-notes').textContent.startsWith('Sans'); i++)
    await new Promise((r) => setTimeout(r, 50)); return null; })()`);
  assert.match(await text('#place-notes'), /^Sans motif : Col\./);
  await capture('motif_toutes');
  await click('#place-ok');
  assert.match(await text('#status'), /Motif posé sur 5 pièces : Cadre/);
  const [, ink] = (await stored(0)).colors as [string, string];
  for (const [piece, worn] of [['Dos', true], ['Manche 2', true], ['Col', false]] as const) {
    await choose('pieces', piece);
    assert.equal(await coloured(ink) > 0, worn, piece);
  }
  await key('z', KEYS.control);
  await choose('pieces', 'Dos');
  assert.equal(await coloured(ink), 0);
});

test('motif repris du diagramme, et fil de chaque couleur', async () => {
  assert.match(await text('#yarn-need'), /^\S+?\s?[\d\s]+ m\s*Tout l'ouvrage/);
  await click('#jacquard');
  await click('#motif-list button', 'Croisillons');
  await set('#place-form [name=piece]', '0');
  await set('#place-form [name=layout]', 'band');
  const first = Number(await page.eval('document.querySelector("#place-form [name=first]").value'));
  await click('#place-ok');
  assert.equal(await count('#yarn-need .need'), 2);
  await page.press(await cell(20, first), await cell(7, first + 5));
  await click('#jacquard-tools .tool', 'En faire un motif');
  assert.equal(await count('#motif[open]'), 1);
  assert.equal(await text('#motif-list button.on'), `Dos, rangs ${first} à ${first + 5}`);
  assert.match(await text('#motif-floats'), /Motif de 6 m\., répété sur les 14 m\. choisies/);
  assert.equal(await page.eval('document.getElementById("motif-height").value'), '6');
  assert.equal(await page.eval('document.querySelector("#place-form [name=layout]").value'), 'band');
  assert.equal(await page.eval(`(() => { const [a, b] = ['#motif-list', '#motif-list .on'].map((s) => document.querySelector(s).getBoundingClientRect());
    return b.top >= a.top - 1 && b.bottom <= a.bottom + 1; })()`), true);
  await capture('motif_repris');
  await click('#motif-close');
});

test('exemples : ceux qui manquent reviennent, sans doublon', async () => {
  await click('#jacquard');
  await click('#motif-list button', 'Cœurs');
  await click('#motif-delete');
  const n = await count('#motif-list button');
  await click('#motif-starters');
  assert.equal(await count('#motif-list button'), n + 1);
  assert.equal(await text('#motif-list button.on'), 'Cœurs');
  await click('#motif-starters');
  assert.equal(await count('#motif-list button'), n + 1);
  await click('#motif-close');
});

test('grille collee de Google Sheets : une case, une maille ; refus dit', async () => {
  // presse-papiers tel que Google Sheets l'ecrit
  const td = (color: string, span = ''): string => `<td${span} style="overflow:hidden;padding:2px 3px 2px 3px;vertical-align:bottom;${color === '' ? '' : `background-color:${color};`}"></td>`;
  const sheet = (...rows: string[]): string => `<meta charset='utf-8'><google-sheets-html-origin><style type="text/css"><!--td {border: 1px solid #cccccc;}--></style><table xmlns="http://www.w3.org/1999/xhtml" cellspacing="0" cellpadding="0" dir="ltr" border="1"><colgroup><col width="21"/><col width="21"/></colgroup><tbody>${rows.map((r) => `<tr style="height:21px;">${r}</tr>`).join('')}</tbody></table>`;
  // vrai Ctrl+C, dont la page change le contenu, puis vrai Ctrl+V
  const paste = async (html: string): Promise<boolean> => {
    await page.eval(`(() => { window.pasted = undefined; document.activeElement?.blur();
      document.addEventListener('copy', (e) => { e.clipboardData.setData('text/html', ${JSON.stringify(html)}); e.preventDefault(); }, { once: true });
      document.addEventListener('paste', (e) => { setTimeout(() => { window.pasted = e.defaultPrevented; }); }, { once: true, capture: true }); return null; })()`);
    await key('c', KEYS.control);
    await key('v', KEYS.control);
    await wait(50);
    return page.eval('window.pasted');
  };
  if (await count('#motif[open]') === 0) await click('#jacquard');
  const before = await count('#motif-list button');
  assert.equal(await paste(sheet(td('') + td('') + td('') + td(''), td('') + td('#cc0000', ' colspan="2" rowspan="1"') + td(''), td('') + td('#cc0000') + td('') + td(''))), true);
  assert.equal(await count('#motif-list button'), before + 1);
  assert.deepEqual(await page.eval('[document.getElementById("motif-width").value, document.getElementById("motif-height").value]'), ['4', '3']);
  const kept = await stored(before - GIVEN);
  assert.deepEqual([kept.colors, kept.sizes], [['#ffffff', '#cc0000'], [9, 3]]);
  assert.match(await text('#motif-floats'), /Grille collée : 4 mailles × 3 rangs, 2 couleurs/);
  await capture('motif_colle');
  assert.equal(await paste(sheet(td('') + td(''))), true);
  assert.match(await text('#motif-floats'), /une seule couleur/);
  assert.equal(await count('#motif-list button'), before + 1);
  assert.equal(await paste('<p>du texte</p>'), false);
});

test('un seul motif exporte : fichier a son nom, qui se relit', async () => {
  const before = await count('#motif-list button');
  await click('#motif-list button', 'Damier');
  await page.eval(`(() => { const real = URL.createObjectURL; URL.createObjectURL = (b) => { b.text().then((t) => { window.given = t; }); URL.createObjectURL = real; return real.call(URL, b); };
    document.addEventListener('click', (e) => { if (e.target.download) { window.givenName = e.target.download; e.preventDefault(); } }, { capture: true }); return null; })()`);
  await click('#motif-give');
  await wait(50);
  assert.equal(await page.eval('window.givenName'), 'motif_Damier.json');
  const file = await page.eval<string>('window.given');
  assert.deepEqual(JSON.parse(file).motifs.map((m: { name: string }) => m.name), ['Damier']);
  await click('#motif-delete');
  assert.equal(await count('#motif-list button'), before - 1);
  await click('#motif-close');
  await drop('motif_Damier.json', file);
  assert.equal(await count('#motif-list button'), before);
  assert.equal(await text('#motif-list button.on'), 'Damier');
});

test('intarsia : pelotes annoncees a la pose, dans le volet du fil et dans le suivi', async () => {
  await click('#motif-list button', 'Cadre');
  await set('#place-form [name=piece]', '1');
  await set('#place-form [name=layout]', 'all');
  await set('#place-form [name=technique]', 'intarsia');
  await wait(300);
  assert.match(await text('#place-notes'), /Intarsia : jusqu'à \d+ pelotes à la fois/);
  assert.doesNotMatch(await text('#motif-floats'), /Fil flottant/);
  await capture('motif_intarsia');
  const first = String(await page.eval('document.querySelector("#place-form [name=first]").value'));
  await click('#place-ok');
  assert.match(await text('#yarn-need'), /Intarsia, Devant : \d+ pelotes? de /);
  await click('#jacquard');
  assert.equal(await page.eval('document.querySelector("#place-form [name=technique]").value'), 'intarsia');
  await click('#motif-close');
  await click('#follow-toggle');
  await set('#row-goto', first);
  await wait(100);
  assert.match(await text('#follow'), /\d+ pelotes, dans l'ordre : /);
  await capture('suivi_intarsia');
  await click('#follow-toggle');
});

test('intarsia en rond : tours au retour dans le suivi, numeros a gauche, longueur des pelotes', async () => {
  await drop('tour.txt', '# Tour de cou\n\nÉchantillon : 22 m. et 30 rangs = 10 cm.\n\nMonter 60 m. et fermer en rond.\nTours 1 à 30 : m. end. jusqu\'à la fin.\n');
  await click('#jacquard');
  await click('#motif-list button', 'Cadre');
  await set('#place-form [name=layout]', 'once');
  await set('#place-form [name=technique]', 'intarsia');
  await wait(300);
  assert.match(await text('#place-notes'), /en aller et retour/);
  const first = Number(await page.eval('document.querySelector("#place-form [name=first]").value'));
  await click('#place-ok');
  assert.match(await text('#yarn-need'), /pelotes? de .+ \([\d,]+.* m.*\).*aller et retour/);
  await click('#follow-toggle');
  await set('#row-goto', String(first + 1));
  await wait(100);
  assert.match(await text('#follow'), /sur l'envers/);
  assert.match(await text('#follow'), /de gauche à droite sur le diagramme.+2 m\. ens\. env\./);
  await capture('suivi_intarsia_rond');
  await click('#follow-toggle');
});
