// Fichiers : export du patron, du diagramme et des ouvrages gardes.

import { stretchOf, writeLibrary } from '../app/index.ts';
import type { PackedWork } from '../app/index.ts';
import { chartSvg } from '../chart/index.ts';
import { writePattern } from '../model/index.ts';
import { motifFile, writeMotifs } from '../motif/index.ts';
import type { Motif } from '../motif/index.ts';
import { fabricSvg, renderFabric } from '../render/index.ts';
import { writePhrases, writeText } from '../text/index.ts';
import type { Phrase } from '../text/index.ts';
import { h } from './dom.ts';
import type { Solid, State } from './store.ts';

/** Agrandissement de l'image PNG. */
const PNG_SCALE = 2;
/** Tricot exporte : largeur d'une maille, et plus grand cote du dessin, en pixels. */
const FABRIC_SCALE = 24;
const FABRIC_MAX = 6000;
/** Ouvrage en volume exporte : plus grand cote, en pixels (4096 est permis partout). */
export const VOLUME_SIZE = 3000;

function download(name: string, data: Blob): void {
  const url = URL.createObjectURL(data);
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Diagramme d'une piece avec son titre et sa legende. */
function fullChart(s: State, piece: number): string {
  const { doc, lang } = s;
  const chart = doc.charts[piece];
  if (!chart || !doc.pattern) return '';
  const { title, yarns } = doc.pattern;
  return chartSvg(chart, { cell: 20, lang, title: chart.piece === '' ? title : `${title} — ${chart.piece}`,
    ...(yarns ? { yarns } : {}) });
}

function chartName(s: State): string {
  const piece = s.doc.charts[s.piece]?.piece ?? '';
  return `${s.doc.name}${piece === '' ? '' : `_${piece.replace(/[^\p{L}\p{N}]+/gu, '_')}`}`;
}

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
  const svg = fullChart(s, s.piece);
  if (svg !== '') download(`${chartName(s)}.svg`, new Blob([svg], { type: 'image/svg+xml' }));
}

async function savePng(name: string, canvas: HTMLCanvasElement): Promise<void> {
  const png = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
  if (!png) throw new Error('dessin trop grand pour une image PNG');
  download(`${name}.png`, png);
}

/** Image PNG d'un dessin SVG, agrandie. */
async function downloadPng(name: string, svg: string): Promise<void> {
  if (svg === '') return;
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = h('canvas', { width: image.naturalWidth * PNG_SCALE, height: image.naturalHeight * PNG_SCALE });
    canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
    await savePng(name, canvas);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function exportPng(s: State): Promise<void> {
  await downloadPng(chartName(s), fullChart(s, s.piece));
}

/** Tricot dessine de la piece montree, sans depasser une taille d'image raisonnable. */
function fullFabric(s: State): string {
  const f = s.doc.fabrics[s.piece];
  if (!f || f.nodes.length === 0) return '';
  const drawing = renderFabric(f, stretchOf(s.doc));
  const yarns = s.doc.pattern?.yarns;
  return fabricSvg(drawing, { scale: Math.min(FABRIC_SCALE, FABRIC_MAX / Math.max(drawing.width, drawing.height)), ...(yarns ? { yarns } : {}) });
}

export function exportFabricSvg(s: State): void {
  const svg = fullFabric(s);
  if (svg !== '') download(`${chartName(s)}_tricot.svg`, new Blob([svg], { type: 'image/svg+xml' }));
}

export async function exportFabricPng(s: State): Promise<void> {
  await downloadPng(`${chartName(s)}_tricot`, fullFabric(s));
}

/** Ouvrage en volume, nomme d'apres le patron s'il en reunit toutes les pieces, sinon d'apres la piece montree. */
export async function exportVolumePng(s: State, { pieces }: Solid, picture: HTMLCanvasElement): Promise<void> {
  await savePng(`${pieces.length === s.doc.fabrics.length ? s.doc.name : chartName(s)}_tricot`, picture);
}
