// Lit le texte d'un PDF avec pdf.js (Mozilla, licence Apache 2.0), sans rien envoyer.

/// <reference path="./worker.d.ts" />
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
// Le « worker » de pdf.js, charge ici, travaille dans la page : pas de second fichier a servir a cote.
import * as worker from 'pdfjs-dist/legacy/build/pdf.worker.mjs';
import { paragraphs } from './layout.ts';
import type { PdfItem, PdfPage } from './layout.ts';
import type { Box } from './bitmap.ts';
import { nameColours, readColoured } from './coloured.ts';
import { readDrawn } from './drawn.ts';
import type { DrawnChart, DrawnItem } from './drawn.ts';
import { pageImages } from './images.ts';
import { tracedShapes } from './paths.ts';
import { readRuled } from './ruled.ts';
import type { Sheet } from './ruled.ts';
import { readTraced } from './traced.ts';
import { SymbolNames, detectLanguage, itemsText } from '../text/index.ts';
import type { Lang } from '../text/index.ts';
import type { Item } from '../model/index.ts';

(globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = worker;

export interface PdfText {
  /** « # titre », puis un paragraphe par ligne separe par une ligne vide ; titres de section en « ### ». */
  text: string;
  /** Page de chaque ligne de `text` (0 : aucune). */
  pages: number[];
}

/** Diagramme dessine, son titre dans la page s'il en a un. */
export interface PageChart extends DrawnChart {
  page: number;
  title?: string;
}

const CHART = /\b(?:charts?|diagrammes?|grilles?)\b/i;

/** Titre d'un diagramme : ligne de texte juste au-dessus ou au-dessous de l'image, qui dit que c'en est un. */
function titleOf(items: readonly PdfItem[], box: Box): string | undefined {
  const far = (i: PdfItem): number => (i.y > (box.y0 + box.y1) / 2 ? Math.abs(i.y - box.y1) : Math.abs(i.y - box.y0));
  const near = items.filter((i) => i.x < box.x1 && i.x + i.w > box.x0 && far(i) < 60).sort((a, b) => far(a) - far(b));
  for (const i of near) {
    const line = items.filter((o) => Math.abs(o.y - i.y) < 2 && o.x < box.x1 + 20 && o.x + o.w > box.x0 - 20).sort((a, b) => a.x - b.x);
    const text = line.map((o) => o.text).join('').replace(/\s+/g, ' ').trim();
    if (CHART.test(text) && text.length < 60 && !/[.)]$/.test(text)) return text.replace(/\s*:$/, '');
  }
  return undefined;
}

/** Textes places de chaque page ; `charts` : recoit les diagrammes dessines. */
export async function pdfPages(data: Uint8Array, charts?: PageChart[]): Promise<PdfPage[]> {
  // les images sont decodees ici, en pixels, et non par le navigateur
  const doc = await getDocument({ data, verbosity: 0, disableFontFace: true, isOffscreenCanvasSupported: false, isImageDecoderSupported: false }).promise;
  const out: PdfPage[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const content = await page.getTextContent();
    const [x0 = 0, , x1 = 0] = page.view;
    out.push({ width: x1 - x0, items: content.items.flatMap((i) => {
      if (!('str' in i)) return [];
      const [a, b, , , x, y] = i.transform as [number, number, number, number, number, number];
      // texte tourne (filigrane, cote d'un schema) : hors du fil de la lecture
      return Math.abs(b) > 0.1 * Math.abs(a) ? [] : [{ text: i.str, x, y, w: i.width, h: i.height, font: i.fontName }];
    }) });
  }
  // decoder les photos est long : seulement si le patron parle d'un diagramme
  if (charts && out.some((p) => p.items.some((i) => CHART.test(i.text)))) {
    const sheets: (Sheet & { flat: { chart: DrawnChart; box: Box }[] })[] = [];
    for (const [k, { items }] of out.entries()) {
      const page = await doc.getPage(k + 1);
      const found = (await pageImages(page)).flatMap(({ image, box }) => {
        const chart = readColoured(image) ?? readDrawn(image);
        return chart ? [{ chart, box }] : [];
      });
      const shapes = await tracedShapes(page);
      const flat = [...found, ...readTraced(shapes, items)];
      sheets.push({ shapes, items, flat, taken: flat.map((x) => x.box) });
    }
    const read = readRuled(sheets);
    // les symboles d'une police, et les numeros des rangs, ne sont pas du texte
    const signs = new Set(read.flat().flatMap((x) => x.drawn));
    for (const [k, ruled] of read.entries()) {
      const [sheet, { items, flat }] = [out[k] as PdfPage, sheets[k] as (typeof sheets)[number]];
      sheet.items = items.filter((i) => !signs.has(i));
      for (const { chart, box, title: over } of [...flat.map((x) => ({ ...x, title: undefined })), ...ruled]) {
        const title = titleOf(items, box) ?? over;
        charts.push({ ...chart, page: k + 1, ...(title === undefined ? {} : { title }) });
      }
    }
  }
  await doc.loadingTask.destroy();
  return out;
}

/** Points d'un rang, symboles non reconnus compris. */
export function drawnText(items: readonly DrawnItem[], names: SymbolNames, lang: Lang): string {
  return items.map((x) => {
    if ('sign' in x) return names.token(x);
    if (!('rep' in x) || !x.rep.some((i) => 'sign' in i)) return itemsText([x as Item], lang);
    const stand: Item[] = [{ st: 'k', n: 99 }]; // tient la place du motif
    return itemsText([{ rep: stand, until: x.until as number }], lang).replace(itemsText(stand, lang), () => drawnText(x.rep, names, lang));
  }).join(', ');
}

/** Texte d'un PDF, pret pour `readProse`. `name` : titre du patron. */
export async function pdfText(data: Uint8Array, name: string): Promise<PdfText> {
  const lines = [`# ${name}`];
  const pages = [0];
  const charts: PageChart[] = [];
  for (const p of paragraphs(await pdfPages(data, charts))) {
    lines.push('', p.heading ? `### ${p.text}` : p.text);
    pages.push(0, p.page);
  }
  if (lines.length === 1) throw new Error('aucun texte dans ce PDF (page numérisée ou en image)');
  // diagrammes dessines, a la suite : rangs ecrits comme ceux d'un patron
  const lang = detectLanguage(lines.join('\n'));
  const colours = nameColours(charts);
  const names = new SymbolNames();
  const rows = charts.map((c) => c.rows.map((r) => drawnText(r.items, names, lang)));
  charts.forEach((c, i) => {
    const add = (s: string): void => {
      lines.push('', s);
      pages.push(0, c.page);
    };
    if (i === 0 && colours.length > 0) add(`${lang === 'en' ? '### Chart colours:' : '### Couleurs des diagrammes :'} ${colours.map((x) => `${x.name} ${x.colour}${x.said === undefined ? '' : ` (${x.said})`}`).join(', ')}`);
    const symbols = i === 0 ? names.line(lang) : undefined;
    if (symbols !== undefined) add(symbols);
    add(lang === 'en' ? `### Drawn chart: ${c.title ?? `chart ${i + 1}`}` : `### Diagramme dessiné : ${c.title ?? `diagramme ${i + 1}`}`);
    c.rows.forEach((r, k) => {
      const side = lang === 'en' ? r.side : r.side === 'RS' ? 'end.' : 'env.';
      const text = rows[i]?.[k] ?? '';
      const n = c.numbers?.[k] ?? k + 1;
      add(lang === 'en' ? `Row ${n} (${side}): ${text}` : `Rang ${n} (${side}) : ${text}`);
    });
  });
  return { text: `${lines.join('\n')}\n`, pages };
}
