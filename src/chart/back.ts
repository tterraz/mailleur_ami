// Dos d'un tricot double (`Piece.double`) : le meme diagramme en miroir ; les deux fils y echangent leurs places (`backYarns`).

import type { Cell, Chart, ChartRow } from './layout.ts';

const PAIRS = [['k2tog', 'ssk'], ['p2tog', 'ssp'], ['k3tog', 'sk2p'], ['m1l', 'm1r'], ['lli', 'lri'], ['llip', 'lrip']] as const;
const MIRROR = new Map<string, string>(PAIRS.flatMap(([a, b]) => [[a, b], [b, a]]));

/** Meme figure, penchee de l'autre cote. */
function mirrored(symbol: string): string {
  return MIRROR.get(symbol) ?? symbol.replace(/([LR])(P?C)$/, (_, way: string, kind: string) => `${way === 'L' ? 'R' : 'L'}${kind}`);
}

export function backChart(c: Chart): Chart {
  const flip = ([a, b]: readonly [number, number]): [number, number] => [c.width - 1 - b, c.width - 1 - a];
  const cell = (x: Cell): Cell => (x.kind === 'stitch' ? { ...x, symbol: mirrored(x.symbol), part: x.span - 1 - x.part } : x);
  return { ...c, symbols: c.symbols.map(mirrored),
    rows: c.rows.map((r): ChartRow => ({ ...r, side: r.side === 'RS' ? 'WS' : 'RS', cells: r.cells.map(cell).reverse(), ...(r.repeat ? { repeat: flip(r.repeat) } : {}),
      ...(r.marks ? { marks: r.marks.map((x) => c.width - x) } : {}) })),
    frames: c.frames.map((f) => {
      const [x0, x1] = flip([f.x0, f.x1]);
      return { ...f, x0, x1 };
    }) };
}
