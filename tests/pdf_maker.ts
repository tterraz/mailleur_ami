// Petit PDF fabrique pour les tests : textes places un a un. Les vrais patrons ne sont pas dans le depot.

export interface Placed {
  x: number;
  /** Depuis le bas de la page. */
  y: number;
  text: string;
  size?: number;
  bold?: boolean;
}

/** Image en RVB posee sur la page, en points. */
export interface PlacedImage {
  width: number;
  height: number;
  rgb: Uint8Array;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** PDF en ASCII (une page par liste) ; les accents passent en octal. `drawings` : operateurs de dessin de chaque page. */
export function makePdf(pages: readonly (readonly Placed[])[], width = 600, height = 800, images: readonly (PlacedImage | undefined)[] = [], drawings: readonly string[] = []): string {
  const objects: string[] = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${5 + 2 * i} 0 R`).join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
  ];
  const escape = (s: string): string => s.replace(/[\\()]/g, '\\$&').replace(/[\u0080-\u00ff]/g, (c) => `\\${c.charCodeAt(0).toString(8)}`);
  const first = 5 + 2 * pages.length;
  pages.forEach((page, i) => {
    const image = images[i];
    const draw = image ? `q ${image.w} 0 0 ${image.h} ${image.x} ${image.y} cm /Im Do Q\n` : '';
    const body = (drawings[i] ?? '') + draw + page.map((p) => `BT /F${p.bold ? 2 : 1} ${p.size ?? 10} Tf ${p.x} ${p.y} Td (${escape(p.text)}) Tj ET`).join('\n');
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Contents ${6 + 2 * i} 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R >>${image ? ` /XObject << /Im ${first + images.slice(0, i).filter(Boolean).length} 0 R >>` : ''} >> >>`,
      `<< /Length ${body.length} >>\nstream\n${body}\nendstream`);
  });
  for (const im of images) {
    if (!im) continue;
    const hex = Buffer.from(im.rgb).toString('hex');
    objects.push(`<< /Type /XObject /Subtype /Image /Width ${im.width} /Height ${im.height} /ColorSpace /DeviceRGB /BitsPerComponent 8`
      + ` /Filter /ASCIIHexDecode /Length ${hex.length + 1} >>\nstream\n${hex}>\nendstream`);
  }
  let out = '%PDF-1.4\n';
  const at = objects.map((o, i) => {
    const start = out.length;
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return start;
  });
  const xref = out.length;
  return `${out}xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}`
    + `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
}

/** Lignes l'une sous l'autre a partir de (x, y). */
export function column(x: number, y: number, lines: readonly string[], step = 14): Placed[] {
  return lines.map((text, i) => ({ x, y: y - i * step, text }));
}

/** Gilet invente, a la maniere des patrons publies : titres, colonne des rangs, longueurs, tailles, explications. */
export const JACKET = makePdf([[
  { x: 200, y: 760, text: 'SMALL JACKET', size: 18 },
  ...column(40, 720, ['Sizes: S (M) L (XL)', 'Gauge: 20 sts x 30 rows = 10 x 10 cm in stockinette stitch', 'Materials: 200 (250) 300 (350) g of wool']),
  { x: 40, y: 650, text: 'Back', bold: true },
  ...column(40, 630, ['The back is worked flat, from the bottom up, and the shoulders are bound off together at the end of the', 'work, once both fronts are done.']),
  ...column(40, 585, ['Cast on 21 (25) 29 (33) sts on a 4 mm / 80 cm circular needle.']),
  ...column(40, 560, ['Row 1 (RS):']), ...column(110, 560, ['* K1, p1 *, repeat from * to * to the last st on the needle,', 'k1.']),
  ...column(40, 532, ['Row 2 (WS):']), ...column(110, 532, ['* P1, k1 *, repeat from * to * to the last st on the needle, p1.']),
  ...column(40, 505, ['Repeat Rows 1 and 2 until the ribbing measures 4 cm [1\u00bd inches].']),
  ...column(40, 480, ['Continue in stockinette stitch until the work measures 20 (22) 24 (26) cm. There are now a total of', '21 (25) 29 (33) sts on the needle.']),
  ...column(40, 440, ['Wrap your left shoe 3 times around the needle.', 'Work 2 sts together in a random place of the back.']),
  ...column(40, 400, ['Bind off loosely.']),
  { x: 295, y: 20, text: '1' },
], [
  { x: 40, y: 760, text: 'Sleeve', bold: true },
  ...column(40, 740, ['Pick up and knit 30 (32) 34 (36) sts around the armhole.', 'Work in the round as follows:']),
  ...column(40, 700, ['Round 1:']), ...column(110, 700, ['Knit across.']),
  ...column(40, 675, ['Work Round 1 until the sleeve measures 10 cm.']),
  ...column(40, 650, ['Bind off.']),
  { x: 40, y: 600, text: 'Abbreviations', bold: true },
  ...column(40, 580, ['k2tog: knit 2 stitches together', 'RS: right side']),
  { x: 295, y: 20, text: '2' },
]]);
