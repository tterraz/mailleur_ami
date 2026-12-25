// Grille copiee d'un tableur, telle que le presse-papiers la donne : un tableau HTML, avec la couleur de chaque case.

import { sheetColor } from '../motif/index.ts';
import type { SheetCell } from '../motif/index.ts';

/** Etendue d'une case fusionnee, bornee : le presse-papiers peut dire n'importe quoi. */
const span = (n: number): number => Math.min(500, Math.max(1, n));

/** Cases de la grille ; undefined si ce n'est pas un tableau. Le HTML est lu a part, jamais mis dans la page. */
export function pastedCells(html: string): SheetCell[][] | undefined {
  const table = new DOMParser().parseFromString(html, 'text/html').querySelector('table');
  if (!table) return undefined;
  const rows: SheetCell[][] = Array.from(table.rows, () => []);
  Array.from(table.rows).forEach((tr, y) => {
    let x = 0;
    for (const td of tr.cells) {
      const row = rows[y] as SheetCell[];
      while (row[x]) x++; // pris par une case fusionnee du dessus
      const fill = sheetColor(td.style.backgroundColor || td.getAttribute('bgcolor') || '');
      const cell: SheetCell = { text: (td.textContent ?? '').trim(), ...(fill === undefined ? {} : { fill }) };
      const wide = span(td.colSpan);
      for (let j = 0; j < span(td.rowSpan) && rows[y + j]; j++) for (let i = 0; i < wide; i++) (rows[y + j] as SheetCell[])[x + i] = cell;
      x += wide;
    }
  });
  const cells = rows.map((r) => Array.from(r, (c) => c ?? { text: '' }));
  return cells.length * Math.max(0, ...cells.map((r) => r.length)) > 1 ? cells : undefined; // une seule case : du texte
}
