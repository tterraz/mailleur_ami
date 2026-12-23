// Texte d'un PDF remis dans l'ordre de lecture, a partir de la position des morceaux : colonnes, paragraphes, titres.
// Sans dependance au lecteur de PDF.

/** Morceau de texte ; origine en bas a gauche de la page, en points. */
export interface PdfItem {
  text: string;
  x: number;
  /** Ligne de base. */
  y: number;
  w: number;
  /** Hauteur des caracteres. */
  h: number;
  font: string;
}

export interface PdfPage {
  width: number;
  items: PdfItem[];
}

export interface Paragraph {
  text: string;
  page: number;
  heading: boolean;
}

interface Line {
  text: string;
  x0: number;
  x1: number;
  y: number;
  h: number;
  fonts: Set<string>;
  /** Titre a lettres espacees : ses mots sont colles. */
  spaced?: true;
}

/** Blanc entre deux colonnes, au moins (points). */
const GUTTER = 10;
/** Largeur d'une colonne, au moins (part de la page) : une etiquette « Row 1 (RS): » n'est pas une colonne. */
const COLUMN = 0.2;
/** Part des lignes qui peuvent traverser le blanc entre deux colonnes (titre, pied de page). */
const CROSSING = 0.1;

/** Titre a lettres espacees (« L e c o r p s ») : au moins 5 lettres seules de suite ; les mots n'y sont plus separes. */
const SPACED = /^(?:[\p{L}’'-] ){4,}[\p{L}’']$/u;
/** Plus court (« B o d y ») : un titre seulement si le mot est ecrit ailleurs. */
const SPACED_SHORT = /^(?:[\p{L}] ){2,3}[\p{L}]$/u;
/** Corps plus grand que celui de son voisin : un titre, pas un exposant. */
const TITLE = 2;

/** Sans les morceaux ecrits deux fois au meme endroit (titre double pour l'epaissir ou l'ombrer). */
function once(items: readonly PdfItem[]): PdfItem[] {
  const seen = new Map<string, PdfItem[]>();
  return items.filter((i) => {
    const same = seen.get(i.text) ?? [];
    if (same.some((o) => Math.abs(o.x - i.x) < 0.1 * i.h && Math.abs(o.y - i.y) < 0.1 * i.h)) return false;
    seen.set(i.text, [...same, i]);
    return true;
  });
}

function toLine(items: PdfItem[]): Line {
  let text = '';
  let end = items[0]?.x ?? 0;
  for (const i of items) {
    const gap = i.x - end > 0.18 * i.h;
    if (text !== '' && gap && !text.endsWith(' ') && !i.text.startsWith(' ')) text += ' ';
    text += i.text;
    end = Math.max(end, i.x + i.w);
  }
  const main = items.reduce((a, b) => (b.text.length > a.text.length ? b : a));
  const words = text.replace(/\s+/g, ' ').trim();
  const line = { x0: Math.min(...items.map((i) => i.x)), x1: end, y: main.y, h: main.h, fonts: new Set(items.map((i) => i.font)) };
  return SPACED.test(words) ? { ...line, text: words.replace(/ /g, ''), spaced: true } : { ...line, text: words };
}

/** Hauteur commune a deux morceaux voisins : la plus petite si l'un est un titre de la colonne d'a cote. */
function shared(a: PdfItem, b: PdfItem): number {
  const [low, high] = [Math.min(a.h, b.h), Math.max(a.h, b.h)];
  return low > 0 && high > TITLE * low ? low : high;
}

/** Morceaux d'une meme ligne de base, coupes aux grands blancs (`split` fois la hauteur). */
function lines(items: readonly PdfItem[], split: number): PdfItem[][] {
  const rows: PdfItem[][] = [];
  for (const i of [...items].sort((a, b) => b.y - a.y)) {
    // un exposant (« 2ème ») est sur la meme ligne que son mot
    const row = rows[rows.length - 1];
    const first = row?.[0];
    if (row && first && Math.abs(first.y - i.y) < 0.4 * shared(i, first)) row.push(i);
    else rows.push([i]);
  }
  return rows.flatMap((r) => {
    const out: PdfItem[][] = [];
    let end = -Infinity;
    let prev: PdfItem | undefined;
    for (const i of r.sort((a, b) => a.x - b.x)) {
      if (!prev || i.x - end > split * shared(prev, i)) out.push([]);
      (out[out.length - 1] as PdfItem[]).push(i);
      end = Math.max(end, i.x + i.w);
      prev = i;
    }
    return out;
  });
}

/** Milieu du blanc qui separe deux colonnes, s'il y en a un. */
function gutter(parts: readonly Line[], page: number): number | undefined {
  const xs = [...new Set(parts.map((p) => p.x0))].sort((a, b) => a - b);
  let best: { x: number; crossing: number; width: number } | undefined;
  for (const x of xs) {
    // blanc qui finit au debut d'une colonne
    const left = parts.filter((p) => p.x1 <= x - GUTTER);
    const right = parts.filter((p) => p.x0 >= x - 1);
    const crossing = parts.length - left.length - right.length;
    if (left.length < 4 || right.length < 4 || crossing > CROSSING * parts.length) continue;
    const l1 = Math.max(...left.map((p) => p.x1));
    if (l1 - Math.min(...left.map((p) => p.x0)) < COLUMN * page || Math.max(...right.map((p) => p.x1)) - x < COLUMN * page) continue;
    const width = x - l1;
    if (!best || crossing < best.crossing || (crossing === best.crossing && width > best.width)) best = { x: x - GUTTER / 2, crossing, width };
  }
  return best?.x;
}

/** Hauteur du plus grand blanc entre deux lignes, s'il depasse un saut de paragraphe. */
function widestGap(all: readonly Line[]): number | undefined {
  let best: { y: number; gap: number } | undefined;
  all.forEach((l, k) => {
    const next = all[k + 1];
    const gap = next ? (l.y - next.y) / Math.max(l.h, next.h) : 0;
    if (next && gap > 2.2 && gap > (best?.gap ?? 0)) best = { y: (l.y + next.y) / 2, gap };
  });
  return best?.y;
}

/** Colonnes de la page dans l'ordre de lecture ; une ligne qui les traverse coupe la page en bandes. */
function columns(items: readonly PdfItem[], page: number): Line[][] {
  const parts = lines(items, 1).map((p) => ({ items: p, line: toLine(p) }));
  const x = gutter(parts.map((p) => p.line), page);
  if (x === undefined) {
    // des colonnes sur une partie de la hauteur seulement : la page est coupee au plus grand blanc horizontal
    const all = lines(items, Infinity);
    const y = widestGap(all.map(toLine));
    if (y !== undefined) {
      const halves = [items.filter((i) => i.y > y), items.filter((i) => i.y <= y)].map((s) => columns(s, page));
      if (halves.some((c) => c.length > 1)) return halves.flat();
    }
    return [all.map(toLine)];
  }
  const out: Line[][] = [];
  let left: PdfItem[] = [];
  let right: PdfItem[] = [];
  const flush = (): void => {
    for (const side of [left, right]) if (side.length > 0) out.push(...columns(side, page));
    left = [];
    right = [];
  };
  for (const p of parts) {
    if (p.line.x1 <= x) left.push(...p.items);
    else if (p.line.x0 >= x) right.push(...p.items);
    else {
      flush();
      out.push([p.line]);
    }
  }
  flush();
  return out;
}

/** « Row 1 (RS): », « Gauge: », « 1er rg (endroit du travail) et 3ème rg : », « --> … » : debut d'un paragraphe. */
const LABEL = /^(?:(?:\p{Lu}|\d+(?:er|re|e|ème)\s)[^.:;]{0,60}?\s?:(?:\s|$)|[•▪–-]\s|-+>|→)/u;
/** Trait qui separe deux passages. */
const RULE = /^[-–—_=*]{4,}$/;
/** Instruction qui commence une ligne apres un compte de mailles : la phrase d'avant est finie, meme sans point. */
const STEP = /^(?:Cast\s+on|Knit|Purl|Work|Remove|Mont(?:er|ez)|Tricot(?:er|ez)|Retir(?:er|ez))\s/u;
const COUNTED = /(?:\d|\b(?:sts?|stitches|m\.?|mailles?))$/iu;

/** « Row 1 (RS): » seul sur sa ligne : ses points sont dessous. */
const ROW_LABEL = /^(?:\P{L}*(?:rows?|rnds?|rounds?|rangs?|rgs?|tours?)\s\d[^:]*|\((?:rs|ws|(?:right|wrong)\s+side|(?:endroit|envers)(?:\s+du\s+travail)?)\)\s?):$/iu;
/** Ligne finie par un petit mot : sa phrase continue, meme si la suivante a l'air d'un en-tete (« 3 fois les », « Rangs 1 et 2 : »). */
const OPEN = /\s(?:du|des|de|les?|la|of|the)$/u;
/** « … jusqu'au tour : », puis ses valeurs par taille. */
const VALUES = /^\(\s*\d+(?:[.,]\d+)?\s*;/;
/** Une liste de valeurs par taille, coupee entre deux groupes : « (60;60) [60;72] », puis « {60;60} ». */
const listed = (prev: string, line: string): boolean => /[([{]\s*[\d.]+\s*;[^()[\]{}]*[)\]}]$/.test(prev) && /^[([{]\s*[\d.]+\s*;/.test(line);
/** Phrase coupee : la ligne d'avant n'a pas de point final, celle-ci commence par une minuscule ; « 0 », puis « (7, 15) ». */
const cut = (prev: string, line: string): boolean => listed(prev, line) || (/[\p{L}\d,)\]-]$/u.test(prev) && /^\p{Ll}/u.test(line)) || (/\s\d+$/.test(prev) && /^\(\d/.test(line));

/** Coupee dans une parenthese : « 30 (33, 36, », puis « 37) sts. ». */
const inside = (prev: string, line: string): boolean => /\([^()]*$/.test(prev) && /^[^()]*\)/.test(line);

function continues(prev: Line, line: Line, hang: number | undefined, right: number): boolean {
  const step = prev.y - line.y;
  if (step <= 0 || step > 2.1 * line.h || Math.abs(prev.h - line.h) > 0.15 * line.h) return false;
  if (OPEN.test(prev.text) || (/:$/.test(prev.text) && VALUES.test(line.text))) return true;
  if (LABEL.test(line.text) || RULE.test(line.text) || RULE.test(prev.text) || (COUNTED.test(prev.text) && STEP.test(line.text))) return false;
  if (/[\p{L}\d)\]],$/u.test(prev.text) || ROW_LABEL.test(prev.text) || cut(prev.text, line.text)) return true;
  if (hang !== undefined && line.x0 < hang - 3) return false; // fin d'un paragraphe en retrait
  const short = (right - prev.x1) / (right - prev.x0); // fin de paragraphe : ligne courte
  return !(short > 0.35 || (short > 0.15 && /[.:!?]$/.test(prev.text)));
}

/** Suite d'une ligne finie par un trait d'union : « jus-qu'au » le perd si le texte ecrit le mot ailleurs sans lui. */
function glued(text: string, next: string, words: ReadonlySet<string>): string {
  const [head, tail] = [/[\p{L}’']+(?=-$)/u.exec(text)?.[0], /^[\p{Ll}’']+/u.exec(next)?.[0]];
  return head !== undefined && tail !== undefined && words.has(`${head}${tail}`.toLowerCase()) ? `${text.slice(0, -1)}${next}` : `${text}${next}`;
}

/** Mots d'un titre a lettres espacees, d'apres le meme texte ecrit ailleurs (sommaire : « Les manches .... 10 »). */
function respaced(title: string, all: readonly Line[]): string | undefined {
  const letters = [...title].map((c) => (/[’']/.test(c) ? '[’\']' : c)).join('\\s*');
  const same = new RegExp(`(?<![\\p{L}’'])${letters}(?!\\p{L})`, 'iu');
  for (const l of all) {
    const found = l.spaced ? undefined : same.exec(l.text)?.[0];
    if (found !== undefined) return title === title.toUpperCase() ? found.toUpperCase() : found;
  }
  return undefined;
}

/** Paragraphes d'un PDF, dans l'ordre de lecture ; en-tetes, pieds et numeros de page retires. */
export function paragraphs(pages: readonly PdfPage[]): Paragraph[] {
  const cols = pages.map((p) => columns(once(p.items.filter((i) => i.text.trim() !== '')), p.width));
  const everything = cols.flat(2);
  for (const l of everything) {
    if (l.spaced) l.text = respaced(l.text, everything) ?? l.text;
    else if (SPACED_SHORT.test(l.text)) l.text = respaced(l.text.replace(/ /g, ''), everything) ?? l.text;
  }
  // une phrase entiere au bord de trois pages au moins : un pied de page, meme si sa hauteur change
  const often = new Map<string, number>();
  const unnumbered = (l: Line): string => l.text.replace(/\s*\d+$/, ''); // le numero de la page, a la suite
  for (const c of cols) for (const t of new Set(c.flat().map(unnumbered))) if (t.length > 30) often.set(t, (often.get(t) ?? 0) + 1);
  // meme texte (aux chiffres pres) a la meme hauteur sur plusieurs pages
  const place = (l: Line): string => `${Math.round(l.y / 4)} ${l.text.replace(/\d+/g, '#')}`;
  const seen = new Map<string, number>();
  for (const c of cols) for (const k of new Set(c.flat().map(place))) seen.set(k, (seen.get(k) ?? 0) + 1);
  // retire seulement depuis le haut et le bas : deux pages peuvent se ressembler (epaule droite, epaule gauche)
  const margin = new Set<Line>();
  // « Titre | 1 of 2 », « page 1/2 », « page 2 » : le pied d'une page differe parfois de celui des autres
  const numbered = (l: Line, n: number): boolean => {
    const m = /(?:^|\s)(\d+)\s*(?:of|sur|\/)\s*(\d+)$/i.exec(l.text);
    if (/(?:^|\s)page\s+\d+$/i.test(l.text)) return pages.length > 1 && Number(/\d+$/.exec(l.text)?.[0]) === n + 1;
    return m !== null && pages.length > 1 && Number(m[1]) === n + 1 && Number(m[2]) === pages.length;
  };
  for (const [n, c] of cols.entries()) {
    const foot = c.flat().filter((l) => numbered(l, n)); // et ce qui est ecrit a la meme hauteur
    const down = c.flat().sort((a, b) => b.y - a.y);
    for (const order of [down, [...down].reverse()]) {
      for (const l of order) {
        if ((seen.get(place(l)) ?? 0) < 2 && (often.get(unnumbered(l)) ?? 0) < 3 && !/^\d+$/.test(l.text) && !foot.some((f) => Math.abs(f.y - l.y) < 2)) break;
        margin.add(l);
      }
    }
  }
  const chars = new Map<string, number>();
  const sizes = new Map<number, number>();
  const kept = cols.map((c) => c.map((col) => col.filter((l) => !margin.has(l) && !/^_+$/.test(l.text))));
  for (const l of kept.flat(2)) {
    for (const f of l.fonts) chars.set(f, (chars.get(f) ?? 0) + l.text.length);
    sizes.set(Math.round(l.h), (sizes.get(Math.round(l.h)) ?? 0) + l.text.length);
  }
  const total = [...sizes.values()].reduce((a, b) => a + b, 0);
  const body = [...sizes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
  const heading = (l: Line): boolean => l.text.length <= 45 && /^\p{Lu}/u.test(l.text) && !/[.,;:]$/.test(l.text)
    && (l.h > 1.15 * body || (l.h > 0.95 * body && [...l.fonts].every((f) => (chars.get(f) ?? 0) < 0.12 * total)));
  const words = new Set(kept.flat(2).flatMap((l) => l.text.toLowerCase().match(/[\p{L}’']+/gu) ?? []));
  const out: Paragraph[] = [];
  let size = 0; // corps de la derniere ligne lue
  kept.forEach((c, n) => c.forEach((col) => {
    const right = Math.max(...col.map((l) => l.x1));
    let prev: Line | undefined;
    let hang: number | undefined;
    for (const l of col) {
      const head = heading(l);
      const last = out[out.length - 1];
      // en haut d'une colonne ou d'une page : la suite d'une phrase coupee
      const goesOn = prev ? continues(prev, l, hang, right) : last !== undefined && Math.abs(size - l.h) <= 0.15 * l.h && (cut(last.text, l.text) || inside(last.text, l.text));
      if (last?.heading && prev?.spaced && l.spaced && prev.h === l.h && /^\p{Ll}/u.test(l.text) && prev.y - l.y < 2.1 * l.h) {
        last.text = `${last.text} ${l.text}`; // titre sur deux lignes
      } else if (last && !head && !last.heading && goesOn) {
        last.text = last.text.endsWith('-') ? glued(last.text, l.text, words) : `${last.text} ${l.text}`;
        if (prev) hang ??= l.x0;
      } else {
        out.push({ text: l.text, page: n + 1, heading: head });
        hang = undefined;
      }
      prev = l;
      size = l.h;
    }
  }));
  return out;
}
