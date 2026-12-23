// Dessine un diagramme de tricot, pixel par pixel, comme ceux que les patrons publies donnent en image.

type Color = [number, number, number];
const [INK, LINE, RED]: [Color, Color, Color] = [[0, 0, 0], [190, 190, 190], [240, 20, 30]];

/**
 * Cases, une lettre chacune : « . » vide, « o » point, « O » jete, « / », « \ », « V », « A » double diminution, « n »
 * rabattue, « # » pas de maille, « % » grise, « ? » croix, « R », « L » croisement (6 cases de suite), « 2 » jete double (2 cases).
 */
export interface ChartPicture {
  /** De haut en bas. */
  rows: string[];
  side?: number;
  /** Colonnes encadrees de rouge, de `from` a `to` (traits), pour les rangs du haut `top` a `bottom` (exclu). */
  frame?: { from: number; to: number; top: number; bottom: number };
  /** Lignes de texte de la legende : 1 (« Knit ») ou 2 (« RS: Knit », « WS: Purl ») ; sans legende si absent. */
  captions?: 1 | 2;
  /** Numeros des rangs : endroit a droite et envers a gauche (defaut), ou tous a droite. */
  numbers?: 'both' | 'right';
}

export function drawChart(p: ChartPicture): { width: number; height: number; rgb: Uint8Array } {
  const side = p.side ?? 30;
  const [cols, rows] = [(p.rows[0] as string).length, p.rows.length];
  const [x0, y0] = [2 * side, side];
  const [width, height] = [(cols + 4) * side, (rows + 2 + (p.captions ? 4 : 0)) * side];
  const rgb = new Uint8Array(width * height * 3).fill(255);
  const dot = (x: number, y: number, c: Color): void => {
    const [px, py] = [Math.round(x), Math.round(y)];
    if (px >= 0 && py >= 0 && px < width && py < height) rgb.set(c, 3 * (py * width + px));
  };
  const box = (x: number, y: number, w: number, h: number, c: Color): void => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) dot(x + i, y + j, c);
  };
  const stroke = (ax: number, ay: number, bx: number, by: number, c: Color = INK): void => {
    const n = 3 * Math.ceil(Math.hypot(bx - ax, by - ay));
    for (let i = 0; i <= n; i++) box(ax + ((bx - ax) * i) / n - 1, ay + ((by - ay) * i) / n - 1, 2, 2, c);
  };
  const round = (x: number, y: number, r: number, from = 0, to = 2): void => {
    for (let t = from; t <= to; t += 0.01) box(x + r * Math.cos(Math.PI * t) - 1, y - r * Math.sin(Math.PI * t) - 1, 2, 2, INK);
  };
  const cell = (kind: string, x: number, y: number): void => {
    const at = (u: number, v: number): [number, number] => [x + u * side, y + v * side];
    const line = (a: [number, number], b: [number, number]): void => stroke(...at(...a), ...at(...b));
    if (kind === '#') box(x, y, side, side, [100, 100, 100]);
    if (kind === '%') box(x, y, side, side, [205, 205, 205]);
    if (kind === 'o') for (let r = 0; r < 0.17 * side; r += 0.5) round(...at(0.5, 0.5), r);
    if (kind === 'O') round(...at(0.5, 0.5), 0.18 * side);
    if (kind === '/') line([0.2, 0.8], [0.8, 0.2]);
    if (kind === '\\') line([0.2, 0.2], [0.8, 0.8]);
    if (kind === 'n') round(...at(0.5, 0.6), 0.3 * side, 0, 1);
    if (kind === '?') [line([0.2, 0.2], [0.8, 0.8]), line([0.2, 0.8], [0.8, 0.2])];
    if (kind === 'V') [line([0.2, 0.2], [0.5, 0.8]), line([0.5, 0.8], [0.8, 0.2])];
    if (kind === 'A') [line([0.2, 0.8], [0.5, 0.2]), line([0.5, 0.2], [0.8, 0.8]), line([0.5, 0.2], [0.5, 0.8])];
  };
  const at = (r: number, c: number): string => p.rows[r]?.[c] ?? '';
  p.rows.forEach((row, r) => [...row].forEach((kind, c) => cell(kind, x0 + c * side, y0 + r * side)));
  for (let r = 0; r <= rows; r++) box(x0, y0 + r * side - 1, cols * side, 2, LINE);
  p.rows.forEach((_, r) => {
    const y = y0 + r * side;
    // largeur du symbole qui commence a chaque colonne : pas de trait dedans
    for (let c = 0; c <= cols;) {
      box(x0 + c * side - 1, y, 2, side, LINE);
      const kind = at(r, c);
      const x = x0 + c * side;
      const wide = kind === 'R' || kind === 'L' ? 6 : kind === '2' ? 2 : 1;
      if (kind === '2') round(x + side, y + side / 2, 0.32 * side);
      if (wide === 6) {
        const [low, high] = kind === 'R' ? [0.85, 0.15] : [0.15, 0.85];
        for (const half of [0, 3]) stroke(x + (half + 0.1) * side, y + low * side, x + (half + 2.9) * side, y + high * side);
        const [a, b] = kind === 'R' ? [0.15, 0.85] : [0.85, 0.15];
        stroke(x + 0.1 * side, y + a * side, x + side, y + 0.6 * side);
        stroke(x + 5 * side, y + 0.4 * side, x + 5.9 * side, y + b * side);
      }
      c += wide;
    }
    const right = p.numbers === 'right' || (rows - r) % 2 === 1;
    box(right ? x0 + (cols + 0.6) * side : x0 - 0.8 * side, y + 0.35 * side, 4, 0.3 * side, INK);
  });
  if (p.frame) {
    const { from, to, top, bottom } = p.frame;
    for (const c of [from, to]) box(x0 + c * side - 3, y0 + top * side, 6, (bottom - top) * side, RED);
  }
  if (p.captions) {
    const y = y0 + (rows + 1) * side;
    ['.', 'o'].forEach((kind, k) => {
      const top = y + 1.6 * k * side;
      cell(kind, x0, top);
      for (const x of [x0, x0 + side]) box(x - 1, top, 2, side, LINE);
      for (const v of [top, top + side]) box(x0, v - 1, side, 2, LINE);
      for (let l = 0; l < (p.captions as number); l++) box(x0 + 2 * side, top + (p.captions === 1 ? 0.35 : 0.1 + 0.5 * l) * side, 2 * side, 0.3 * side, INK);
    });
  }
  return { width, height, rgb };
}
