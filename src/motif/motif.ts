// Motif de jacquard : une grille de couleurs, vue de l'endroit, et les operations du dessin. Chacune rend un nouveau motif.

export interface Motif {
  name: string;
  width: number;
  height: number;
  /** Teintes « #rrggbb » ; la premiere est le fond, tricote avec le fil de la piece. */
  colors: string[];
  /** Rang de la teinte de chaque maille, de gauche a droite, du rang du bas vers celui du haut. */
  cells: number[];
}

export interface Point {
  x: number;
  /** 0 = rang du bas. */
  y: number;
}

export const MAX_SIDE = 200;
export const MAX_COLORS = 8;

export function blank(name: string, width: number, height: number, colors: readonly string[]): Motif {
  return { name, width, height, colors: [...colors], cells: new Array<number>(width * height).fill(0) };
}

export function colorAt(m: Motif, x: number, y: number): number {
  return m.cells[y * m.width + x] ?? 0;
}

/** Rien n'y est dessine. */
export const isBlank = (m: Motif): boolean => m.cells.every((c) => c === 0);

function build(m: Motif, width: number, height: number, at: (x: number, y: number) => number): Motif {
  return { ...m, width, height, cells: Array.from({ length: width * height }, (_, i) => at(i % width, Math.floor(i / width))) };
}

/** Colorie des mailles ; celles hors de la grille sont ignorees. */
export function paint(m: Motif, points: readonly Point[], color: number): Motif {
  const cells = [...m.cells];
  for (const { x, y } of points) if (x >= 0 && x < m.width && y >= 0 && y < m.height) cells[y * m.width + x] = color;
  return { ...m, cells };
}

/** Mailles d'un trait, extremites comprises. */
export function line(a: Point, b: Point): Point[] {
  const n = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
  return Array.from({ length: n + 1 }, (_, i) => ({
    x: Math.round(a.x + ((b.x - a.x) * i) / Math.max(1, n)), y: Math.round(a.y + ((b.y - a.y) * i) / Math.max(1, n)),
  }));
}

/** Les memes points et leurs reflets, de part et d'autre du milieu de la grille. */
export function mirrored(m: Motif, points: readonly Point[], across: boolean, along: boolean): Point[] {
  const sides = across ? points.flatMap((p) => [p, { x: m.width - 1 - p.x, y: p.y }]) : [...points];
  return along ? sides.flatMap((p) => [p, { x: p.x, y: m.height - 1 - p.y }]) : sides;
}

/** Remplit la zone d'une seule teinte ou se trouve la maille. */
export function fill(m: Motif, from: Point, color: number): Motif {
  const old = colorAt(m, from.x, from.y);
  if (old === color) return m;
  const cells = [...m.cells];
  const todo = [from];
  for (let p = todo.pop(); p; p = todo.pop()) {
    const { x, y } = p;
    if (x < 0 || x >= m.width || y < 0 || y >= m.height || cells[y * m.width + x] !== old) continue;
    cells[y * m.width + x] = color;
    todo.push({ x: x + 1, y }, { x: x - 1, y }, { x, y: y + 1 }, { x, y: y - 1 });
  }
  return { ...m, cells };
}

/** Change la taille ; le dessin reste au coin bas gauche. */
export function resize(m: Motif, width: number, height: number): Motif {
  return build(m, width, height, (x, y) => (x < m.width && y < m.height ? colorAt(m, x, y) : 0));
}

export const flipAcross = (m: Motif): Motif => build(m, m.width, m.height, (x, y) => colorAt(m, m.width - 1 - x, y));
export const flipAlong = (m: Motif): Motif => build(m, m.width, m.height, (x, y) => colorAt(m, x, m.height - 1 - y));

/** Decale le dessin ; ce qui sort d'un cote rentre de l'autre, comme dans un motif repete. */
export function shift(m: Motif, dx: number, dy: number): Motif {
  const wrap = (v: number, n: number): number => ((v % n) + n) % n;
  return build(m, m.width, m.height, (x, y) => colorAt(m, wrap(x - dx, m.width), wrap(y - dy, m.height)));
}

export function withColor(m: Motif, index: number, color: string): Motif {
  return { ...m, colors: m.colors.map((c, i) => (i === index ? color : c)) };
}

/** Retire une teinte ; ses mailles reviennent au fond, qui ne se retire pas. */
export function withoutColor(m: Motif, index: number): Motif {
  if (index === 0) return m;
  return { ...m, colors: m.colors.filter((_, i) => i !== index), cells: m.cells.map((c) => (c === index ? 0 : c > index ? c - 1 : c)) };
}

// ----- Fichier -----

const FORMAT = 'mailleur-motifs';

export function writeMotifs(motifs: readonly Motif[]): string {
  return `${JSON.stringify({ format: FORMAT, version: 1, motifs })}\n`;
}

/** Nom du fichier d'un seul motif, a donner : « motif_Fleur_de_lys.json ». */
export function motifFile(m: Motif): string {
  const name = m.name.normalize('NFC').replace(/[^\p{L}\p{N}-]+/gu, '_').replace(/^_+|_+$/g, '');
  return `motif_${name || `${m.width}x${m.height}`}.json`;
}

const whole = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

function readMotif(v: unknown): Motif | undefined {
  if (typeof v !== 'object' || v === null) return undefined;
  const { name, width, height, colors, cells } = v as Record<string, unknown>;
  if (typeof name !== 'string' || !whole(width, 1, MAX_SIDE) || !whole(height, 1, MAX_SIDE)) return undefined;
  if (!Array.isArray(colors) || !whole(colors.length, 1, MAX_COLORS)) return undefined;
  if (!colors.every((c): c is string => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c))) return undefined;
  if (!Array.isArray(cells) || cells.length !== width * height || !cells.every((c): c is number => whole(c, 0, colors.length - 1))) return undefined;
  return { name, width, height, colors, cells };
}

/** Motifs d'un fichier ; undefined si ce n'en est pas un. Ceux qui sont abimes sont laisses de cote. */
export function readMotifs(source: string): Motif[] | undefined {
  try {
    const v = JSON.parse(source) as Record<string, unknown> | null;
    if (v?.['format'] !== FORMAT || !Array.isArray(v['motifs'])) return undefined;
    return v['motifs'].flatMap((m) => readMotif(m) ?? []);
  } catch {
    return undefined;
  }
}
