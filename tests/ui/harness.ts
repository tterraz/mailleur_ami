// Page de l'application ouverte dans Firefox, et gestes communs aux scenarios (`npm run test:ui`, qui construit d'abord).
// MAILLEUR_CAPTURES=dossier : images des etapes qui en font.

import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after } from 'node:test';
import { pathToFileURL } from 'node:url';
import { Page } from './firefox.ts';
import type { Point } from './firefox.ts';

export const page = await Page.open(pathToFileURL(join(import.meta.dirname, '../../dist/mailleur_ami.html')).href);
after(() => page.close());

export async function capture(name: string): Promise<void> {
  const dir = process.env['MAILLEUR_CAPTURES'];
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  await page.screenshot(join(dir, `${name}.png`));
}

export const text = (selector: string): Promise<string> => page.eval(`document.querySelector(${JSON.stringify(selector)}).textContent`);
export const count = (selector: string): Promise<number> => page.eval(`document.querySelectorAll(${JSON.stringify(selector)}).length`);
/** Centre du premier element qui correspond et contient `content`. */
export const centre = (selector: string, content = ''): Promise<Point> => page.eval(`(() => {
  const e = [...document.querySelectorAll(${JSON.stringify(selector)})].find((x) => x.textContent.includes(${JSON.stringify(content)}));
  if (!e) throw new Error('absent : ' + ${JSON.stringify(`${selector} ${content}`)});
  e.scrollIntoView({ block: 'nearest' }); const b = e.getClientRects()[0]; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
export const click = async (selector: string, content = '', key?: string): Promise<void> => page.press(await centre(selector, content), undefined, key);
export const choose = (id: string, label: string): Promise<null> => page.eval(`(() => { const s = document.getElementById('${id}');
  s.value = [...s.options].find((o) => o.textContent.startsWith(${JSON.stringify(label)})).value; s.dispatchEvent(new Event('change')); return null; })()`);
/** Choisit une couleur dans la palette du champ dont la bulle commence par `title`. */
export const pick = (title: string, color: string): Promise<null> => page.eval(`(() => { const i = document.querySelector('.yarns input[title^="${title}"]');
  i.value = '${color}'; i.dispatchEvent(new Event('change')); return null; })()`);
/** Ouvre un texte comme un fichier depose sur la page. */
export const drop = (name: string, content: string): Promise<null> => page.eval(`(async () => { const d = new DataTransfer();
  d.items.add(new File([${JSON.stringify(content)}], ${JSON.stringify(name)}));
  window.dispatchEvent(new DragEvent('drop', { dataTransfer: d, cancelable: true }));
  for (let i = 0; i < 100 && (i < 3 || /lecture…$/.test(document.getElementById('status').textContent)); i++) await new Promise((r) => setTimeout(r, 100));
  return null; })()`);
/** Ouvre un des patrons de tests/patrons/justes. */
export const sample = (name: string): Promise<null> =>
  drop(`${name}.json`, readFileSync(join(import.meta.dirname, `../patrons/justes/${name}.json`), 'utf8'));
/** Ferme l'accueil, montre a chaque ouverture de la page. */
export const enter = (): Promise<null> => page.eval('(() => { document.getElementById("welcome").close(); return null; })()');
/** Centre d'une case : colonne et rang tels que numerotes sur un diagramme a plat. */
export const cell = (column: number, row: number): Promise<Point> => page.eval(`(() => {
  const g = document.querySelector('#chart .canvas g').getBoundingClientRect();
  const s = parseFloat(document.querySelector('#chart .canvas rect[height]:not([width="100%"])').getAttribute('height'));
  return { x: g.right - (${column} - 0.5) * s, y: g.bottom - (${row} - 0.5) * s }; })()`);

export async function key(value: string, ...held: string[]): Promise<void> {
  await page.keys([...held.map((k) => ({ type: 'keyDown', value: k })), { type: 'keyDown', value }, { type: 'keyUp', value },
    ...held.map((k) => ({ type: 'keyUp', value: k }))]);
}
