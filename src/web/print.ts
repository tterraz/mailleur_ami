// Page imprimee, ou enregistree en PDF par le navigateur : image de chaque ouvrage en volume, patron ecrit, puis diagramme et legende de chaque piece. Un
// grand diagramme est decoupe en feuilles lisibles, numerotees comme l'original.

import { chartParts, chartSvg, cropChart, legendSvg } from '../chart/index.ts';
import type { Chart, ChartPart } from '../chart/index.ts';
import { backYarns } from '../model/index.ts';
import { writeText } from '../text/index.ts';
import { h } from './dom.ts';
import { chartBehind } from './store.ts';
import type { State } from './store.ts';

/** Case imprimee, en pixels CSS (96 par pouce) : 4 mm. */
const CELL = 15;
/** Cases d'une feuille A4 en hauteur ; `chartParts` en admet un quart de plus pour la derniere. */
const [COLUMNS, ROWS] = [40, 60];
/** Plus grand cote de l'image d'un ouvrage, en pixels : 9 cm a 450 points par pouce. */
export const PICTURE = 1600;
/** Au-dela, un diagramme n'est imprime qu'en vue d'ensemble. */
const SHEETS = 24;

function figure(svg: string, caption: string): HTMLElement {
  const drawing = h('div');
  drawing.innerHTML = svg;
  return h('figure', {}, h('figcaption', { textContent: caption }), drawing);
}

function sheet(chart: Chart, p: ChartPart): string {
  const range = (a: number, b: number): string => (a === b ? `${a}` : `${a} à ${b}`);
  const word = chart.construction === 'round' ? 'tours' : 'rangs';
  return `${word} ${range(chart.rows[p.r0]?.number ?? 0, chart.rows[p.r1]?.number ?? 0)}, colonnes ${range(chart.width - p.x1, chart.width - p.x0)}`;
}

export function fillPrint(s: State, host: HTMLElement, pictures: readonly HTMLCanvasElement[] = []): void {
  const { pattern, charts, fabrics } = s.doc;
  if (!pattern) return;
  host.replaceChildren(h('div', { className: 'pictures' }, ...pictures), h('pre', { textContent: writeText(pattern, s.lang).replace(/^#+ /gm, '') }), ...charts.flatMap((whole, i) => {
    const { double } = fabrics[i] ?? {};
    const alone = i === s.piece && s.motif;
    const one = alone ? cropChart(whole, alone) : whole;
    const name = `${one.piece || pattern.title}${alone ? ', motif seul' : ''}`;
    return [{ chart: one, title: name, yarns: pattern.yarns }, ...(double ? [{ chart: chartBehind(one), title: `${name}, dos`, yarns: backYarns(pattern.yarns, double) }] : [])];
  }).flatMap(({ chart, title, yarns }) => {
    if (chart.rows.length === 0) return [];
    const parts = chartParts(chart, COLUMNS, ROWS);
    const drawn = (part: ChartPart): string => chartSvg(chart, { cell: CELL, lang: s.lang, part, ...(yarns ? { yarns } : {}) });
    const whole = { x0: 0, x1: chart.width - 1, r0: 0, r1: chart.rows.length - 1 };
    const sheets = parts.length > SHEETS
      ? [figure(drawn(whole), `${title} — vue d'ensemble (trop grand pour ${parts.length} feuilles : exporter le diagramme en SVG pour le détail)`)]
      : parts.map((p, i) => figure(drawn(p), parts.length === 1 ? title : `${title} — feuille ${i + 1} sur ${parts.length} : ${sheet(chart, p)}`));
    const legend = h('div', { className: 'legend' });
    legend.innerHTML = legendSvg(chart, s.lang, CELL);
    sheets[sheets.length - 1]?.append(legend);
    return sheets;
  }));
}
