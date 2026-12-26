// Fichiers : export du patron, du diagramme et des ouvrages gardes ; partage.

import { nameOf, stretchOf, writeLibrary } from '../app/index.ts';
import type { PackedWork, SavedWork } from '../app/index.ts';
import { chartSvg } from '../chart/index.ts';
import { writePattern } from '../model/index.ts';
import { motifFile, writeMotifs } from '../motif/index.ts';
import type { Motif } from '../motif/index.ts';
import { fabricSvg, renderFabric } from '../render/index.ts';
import { writePhrases, writeText } from '../text/index.ts';
import type { Phrase } from '../text/index.ts';
import { h } from './dom.ts';
import { seesBack, shownChart, shownYarns } from './store.ts';
import type { Solid, State } from './store.ts';

/** Agrandissement de l'image PNG. */
const PNG_SCALE = 2;
/** Tricot exporte : largeur d'une maille, et plus grand cote du dessin, en pixels. */
const FABRIC_SCALE = 24;
const FABRIC_MAX = 6000;
/** Page publique de l'application, pour qui recoit un ouvrage. */
const HOME = 'https://tterraz.github.io/mailleur_ami/';
/** Ouvrage en volume exporte : plus grand cote, en pixels (4096 est permis partout). */
export const VOLUME_SIZE = 3000;

/** Ou part un fichier : telecharge, ou donne a une autre application (`share`). */
export type Send = (name: string, data: Blob) => void | Promise<void>;

function download(name: string, data: Blob): void {
  const url = URL.createObjectURL(data);
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Diagramme de la piece et de la face montrees, avec son titre et sa legende. */
function fullChart(s: State): string {
  const chart = shownChart(s);
  if (!chart || !s.doc.pattern) return '';
  const { title } = s.doc.pattern;
  const yarns = shownYarns(s);
  return chartSvg(chart, { cell: 20, lang: s.lang, title: [title, ...(chart.piece === '' ? [] : [chart.piece]), ...(s.motif ? ['motif'] : []), ...(seesBack(s) ? ['dos'] : [])].join(' — '),
    ...(yarns ? { yarns } : {}) });
}

function chartName(s: State): string {
  const piece = s.doc.charts[s.piece]?.piece ?? '';
  return `${s.doc.name}${piece === '' ? '' : `_${piece.replace(/[^\p{L}\p{N}]+/gu, '_')}`}${seesBack(s) ? '_dos' : ''}`;
}

/** Le meme, pour le diagramme : il peut ne montrer que le motif. */
const drawnName = (s: State): string => `${chartName(s)}${s.motif ? '_motif' : ''}`;

export function exportJson(s: State): void {
  if (s.doc.pattern) download(`${s.doc.name}.json`, new Blob([writePattern(s.doc.pattern)], { type: 'application/json' }));
}

export function exportText(s: State): void {
  if (!s.doc.pattern) return;
  download(`${s.doc.name}_${s.lang}.txt`, new Blob([writeText(s.doc.pattern, s.lang)], { type: 'text/plain;charset=utf-8' }));
}

export function exportPhrases(phrases: readonly Phrase[]): void {
  download('mailleur_traductions.json', new Blob([writePhrases(phrases)], { type: 'application/json' }));
}

export function exportMotifs(motifs: readonly Motif[]): void {
  download('mailleur_motifs.json', new Blob([writeMotifs(motifs)], { type: 'application/json' }));
}

/** Un seul motif, dans le meme format, a donner a quelqu'un. */
export function exportMotif(m: Motif): void {
  download(motifFile(m), new Blob([writeMotifs([m])], { type: 'application/json' }));
}

export function exportLibrary(works: readonly PackedWork[], phrases: readonly Phrase[]): void {
  download('mailleur_ouvrages.json', new Blob([writeLibrary(works, phrases)], { type: 'application/json' }));
}

export function exportSvg(s: State): void {
  const svg = fullChart(s);
  if (svg !== '') download(`${drawnName(s)}.svg`, new Blob([svg], { type: 'image/svg+xml' }));
}

async function savePng(name: string, canvas: HTMLCanvasElement, send: Send): Promise<void> {
  const png = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
  if (!png) throw new Error('dessin trop grand pour une image PNG');
  await send(`${name}.png`, png);
}

/** Image PNG d'un dessin SVG, agrandie. */
async function sendPng(name: string, svg: string, send: Send): Promise<void> {
  if (svg === '') return;
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = h('canvas', { width: image.naturalWidth * PNG_SCALE, height: image.naturalHeight * PNG_SCALE });
    canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
    await savePng(name, canvas, send);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function exportPng(s: State): Promise<void> {
  await sendPng(drawnName(s), fullChart(s), download);
}

/** Tricot dessine de la piece et de la face montrees, sans depasser une taille d'image raisonnable. */
function fullFabric(s: State): string {
  const f = s.doc.fabrics[s.piece];
  if (!f || f.nodes.length === 0) return '';
  const drawing = renderFabric(f, stretchOf(s.doc));
  const yarns = shownYarns(s);
  return fabricSvg(drawing, { scale: Math.min(FABRIC_SCALE, FABRIC_MAX / Math.max(drawing.width, drawing.height)), mirror: seesBack(s), ...(yarns ? { yarns } : {}) });
}

export function exportFabricSvg(s: State): void {
  const svg = fullFabric(s);
  if (svg !== '') download(`${chartName(s)}_tricot.svg`, new Blob([svg], { type: 'image/svg+xml' }));
}

export async function exportFabricPng(s: State, send: Send = download): Promise<void> {
  await sendPng(`${chartName(s)}_tricot`, fullFabric(s), send);
}

/** Ouvrage en volume, nomme d'apres le patron s'il en reunit toutes les pieces, sinon d'apres la piece montree. */
export async function exportVolumePng(s: State, { pieces, back }: Solid, picture: HTMLCanvasElement, send: Send = download): Promise<void> {
  await savePng(`${pieces.length === s.doc.fabrics.length ? `${s.doc.name}${back ? '_dos' : ''}` : chartName(s)}_tricot`, picture, send);
}

// ----- Partage -----

export type Shared = 'sent' | 'saved' | 'cancelled';

/** Donne un fichier au menu de partage de l'appareil (messages, courriel…) ; le telecharge s'il n'en a pas, ou s'il le refuse. */
async function share(file: File, text: string): Promise<Shared> {
  const data = { files: [file], title: text, text };
  if (typeof navigator.canShare === 'function' && navigator.canShare(data)) {
    try {
      await navigator.share(data);
      return 'sent';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled';
    }
  }
  download(file.name, file);
  return 'saved';
}

/** Un ouvrage a donner. En .txt : les menus de partage refusent le JSON, et « Ouvrir… » lit les deux. */
export function shareWork(work: SavedWork): Promise<Shared> {
  const name = nameOf(work);
  return share(new File([writeLibrary([{ work }], [])], `${name.replace(/[^\p{L}\p{N}]+/gu, '_') || 'ouvrage'}_mailleur_ami.txt`, { type: 'text/plain' }),
    `${name}, à ouvrir avec Mailleur ami : ${HOME}`);
}

/** Destination d'une image partagee avec `text` ; `then` recoit la suite donnee. */
export const sharing = (text: string, then: (r: Shared) => void): Send => async (name, data) => then(await share(new File([data], name, { type: data.type }), text));
