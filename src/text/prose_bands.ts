// Points cote a cote dans une piece : « tricoter 12 m. point de godron, 8 m. torsade A… ». Les bandes
// continuent rang apres rang ; celles des bords s'elargissent avec les augmentations.

import type { Item, Row } from '../model/pattern.ts';
import { flat, withoutMarkers } from './halves.ts';
import { fit } from './panel.ts';
import { ProseAlong, shapedRow } from './prose_along.ts';
import type { Way } from './prose_shape.ts';
import { multiple } from './prose_stitches.ts';
import type { Fabrics } from './prose_stitches.ts';
import type { Draft } from './read.ts';
import { foldItems, merged } from './row_tools.ts';

interface Band {
  fabric: Fabrics;
  n: number;
}

interface Laid {
  draft: Draft;
  /** Rangs de la piece avant les bandes. */
  from: number;
  /** De droite a gauche, vues de l'endroit. */
  list: Band[];
  /** Fil des bandes sans rayures. */
  yarn: string | undefined;
}

/** « 15 m. point de godron, 10 m. torsade A » : (1) mailles, (2) point. */
const BAND = String.raw`\d+\s*m\.\s*(?!en\b)\p{L}[\p{L} ]*(?:\d\/\d)?`;
/** (1) mailles annoncees, (2) les bandes. */
const BANDS = new RegExp(String.raw`^(?:puis\s*,?\s+)?(?:continuer|tricoter)\s+(?:sur\s+les\s+(\d+)\s*m\.\s*(?:obtenues|restantes)\s+)?(?:en\s+tricotant\s+)?(${BAND}(?:\s*,\s*${BAND})+)\s*(?:\([^)]*\))?\.?$`, 'iu');

/** (1) rangs, (2) point, (3) « et en terminant », (4) et (5) mailles du debut, (6) « au lieu de » ; sinon « comme l'explication ». */
const SHIFTED = /^(?:continuer|tricoter)\s+(?:(?:\d+(?:,\d+)?\s*cm\s*\(\s*)?(\d+)\s*rgs\s*\)?\s+)?([\p{L} ]+?)\s+en\s+commençant(\s+et\s+en\s+terminant)?\s*:?\s*(?:par\s+(\d+)\s*m\.\s*(envers|endroit)(?:\s+au\s+lieu\s+(?:de\s+|d['’]\s?)(\d+))?|comme\s+l['’]explication)\s*[,.]?$/iu;

export abstract class ProseBands extends ProseAlong {
  private laidBands: Laid | undefined;

  protected isBands(s: string): boolean {
    return BANDS.test(s);
  }

  /** Bandes annoncees ; faux si la phrase n'en parle pas. */
  protected bandsIn(s: string): boolean {
    const m = BANDS.exec(s);
    const live = m ? this.live() : undefined;
    if (!m || live === undefined) return false;
    const list: Band[] = [];
    for (const [, n, name] of (m[2] as string).matchAll(/(\d+)\s*m\.\s*([^,]+)/g)) {
      const width = Number(n);
      const fabric = this.p.rib.test(name as string) && this.ribOf(name as string) ? this.ribBand(this.ribOf(name as string) as [number, number], width) : this.cited(name as string, width);
      if (!fabric) return this.lost(s);
      list.push({ fabric, n: width });
    }
    const total = list.reduce((t, b) => t + b.n, 0);
    if (total !== live || (m[1] !== undefined && Number(m[1]) !== live)) {
      this.report('error', 'panel', `les bandes de ce rang font ${total} mailles, il y en a ${live}`);
      return true;
    }
    if (this.nextSide() !== 'RS') this.report('warning', 'side', 'ces points commencent sur l\'endroit, le rang suivant est un rang envers');
    const draft = this.current();
    const laid = { draft, from: this.unfoldedRows(draft), list, yarn: this.yarnNow() };
    if (!this.laidRow(laid, 0) || !this.laidRow(laid, 1)) return this.lost(s);
    this.laidBands = laid;
    this.followBands(laid, 0);
    const striped = list.filter((b) => b.fabric.row(0).yarn !== undefined);
    if (striped.length > 0 && striped.length < list.length) {
      this.report('warning', 'bands', `rayures sur « ${striped[0]?.fabric.name ?? ''} » seulement : les autres bandes gardent leur fil${laid.yarn === undefined ? '' : ` (${laid.yarn})`}, croisé avec l'autre à chaque changement`);
    }
    return true;
  }

  private ribBand([a, b]: [number, number], n: number): Fabrics {
    const st = (i: number, right: boolean): Item => ({ st: (i % (a + b) < a) === right ? 'k' : 'p' });
    const front = merged(Array.from({ length: n }, (_, i) => st(i, true)));
    const back = merged(Array.from({ length: n }, (_, i) => st(n - 1 - i, false)));
    return { name: 'côtes', row: (i) => ({ row: i % 2 === 0 ? front : back }), period: 2 };
  }

  protected isShifted(s: string): boolean {
    return SHIFTED.test(s);
  }

  /** « Tricoter 7 cm (16 rgs) côtes fantaisies en commençant par 3 m. envers au lieu de 2 » : le point, decale. */
  protected shiftedIn(s: string): boolean {
    const m = SHIFTED.exec(s);
    const live = m ? this.live() : undefined;
    if (!m || live === undefined) return false;
    const [, rows, name, both, n, st, instead] = m as unknown as [string, string | undefined, string, string | undefined, string | undefined, string | undefined, string | undefined];
    const own = this.stitchNamed(name);
    if (!own?.sts || own.sts[0] === 0 || this.nextSide() !== 'RS') return false;
    const [a, b] = own.sts;
    const width = b + a * Math.ceil((live + 2 * a) / a); // plus large que la piece, puis coupe
    const fabric = this.cited(name, width);
    const wide = (i: number): string[] | undefined => {
      const row = fabric && fit(withoutMarkers(fabric.row(i).row), width);
      const list = row && flat(row).map((x) => (x as { st: string }).st);
      return list?.length !== width ? undefined : i % 2 === 0 ? list : list.reverse(); // de droite a gauche, vues de l'endroit
    };
    const first = wide(0);
    if (!fabric || !first) return false;
    const want = /envers/i.test(st ?? '') ? 'p' : 'k';
    // colonne du point ou tombe la maille `c` de la piece
    let col: (c: number) => number;
    if (n === undefined) col = (c) => c;
    else if (instead !== undefined) {
      const more = Number(n) - Number(instead);
      if (first.slice(0, Number(instead)).some((x) => x !== want) || first[Number(instead)] === want) return false;
      col = (c) => Math.max(0, c - more);
    } else {
      const start = first.findIndex((x, i) => x === want && first[i - 1] !== want && first.slice(i, i + Number(n)).every((y) => y === want) && first[i + Number(n)] !== want);
      if (start < 0) return false;
      col = (c) => c + start;
      if (both !== undefined && (first[col(live - 1)] !== want || first[col(live - 1 - Number(n))] === want)) return false;
    }
    const row = (i: number): Row => {
      const list = wide(i) as string[];
      const mine = Array.from({ length: live }, (_, c) => ({ st: list[col(c)] as string }));
      return { row: merged(i % 2 === 0 ? mine : mine.reverse()) };
    };
    for (let i = 1; i < (fabric.period ?? 8); i++) if (!wide(i)) return false;
    this.followFabric({ ...fabric, row });
    if (rows === undefined) return true;
    const done = this.straight(Number(rows));
    if (done) this.add(done);
    return done !== undefined;
  }

  /** Rang `i` des bandes, dans l'ordre ou il se tricote ; undefined si un point ne tombe pas juste. */
  private laidRow(l: Laid, i: number): Row | undefined {
    const parts = l.list.map(({ fabric, n }) => ({ row: fabric.row(i), n }));
    if (i % 2 === 1) parts.reverse();
    const own = parts.map((x) => x.row.yarn);
    const yarn = new Set(own).size === 1 ? own[0] : undefined;
    const items = parts.map(({ row, n }) => {
      const list = fit(withoutMarkers(row.row), n);
      const dyed = row.yarn === yarn || row.yarn === l.yarn ? undefined : row.yarn;
      return dyed === undefined ? list : list && flat(list).map((x): Item => ({ ...x, yarn: dyed }));
    });
    if (items.includes(undefined)) return undefined;
    return { row: foldItems(merged((items as Item[][]).flat())), ...(yarn === undefined ? {} : { yarn }) };
  }

  private followBands(l: Laid, from: number): void {
    const periods = l.list.map((b) => b.fabric.period);
    const period = periods.includes(undefined) ? undefined : (periods as number[]).reduce(multiple, 2);
    this.followFabric({ name: '', row: (i) => this.laidRow(l, i) ?? { row: [] }, ...(period === undefined ? {} : { period }) }, from);
  }

  /** Une maille de plus ou de moins a `inset` mailles de chaque bord, aux rangs `at` (comptes depuis 0, sur l'endroit). */
  protected widen(way: Way, at: readonly number[], inset: number): boolean {
    const d = this.current();
    const start = this.unfoldedRows(d);
    const last = at[at.length - 1];
    if (last === undefined) return false;
    const l = this.laidBands?.draft === d ? this.laidBands : undefined;
    if (l && way === 'inc') {
      const rows: Row[] = [];
      for (let n = start; n <= last; n++) {
        const r = this.laidRow(l, n - l.from);
        const shaped = r && at.includes(n) ? widerRow(r, inset) : r;
        if (!shaped) return false;
        rows.push(shaped);
        if (at.includes(n)) for (const b of new Set([0, l.list.length - 1])) l.list[b] = { ...(l.list[b] as Band), n: (l.list[b] as Band).n + 1 };
      }
      this.add(rows);
      this.followBands(l, last + 1 - l.from);
      return true;
    }
    const rows = this.straight(last - start + 1);
    if (!rows) return false;
    this.add(rows);
    const all = this.rowsIn(d);
    const changed = new Map<number, Row>();
    for (const n of at) {
      const r = shapedRow(all[n] as Row, way, inset);
      if (!r) return false;
      changed.set(n, r);
    }
    this.replaceRows(d, changed);
    return true;
  }
}

/** Rang endroit avec une augmentation a `inset` mailles de chaque bord, dans le point de la maille voisine. */
function widerRow(r: Row, inset: number): Row | undefined {
  const list = flat(r.row);
  const ends = [...list.slice(0, inset + 1), ...list.slice(-inset - 1)].map((i) => (i as { st: string }).st);
  if (list.length < 2 * inset + 2 || ends.some((st) => st !== 'k' && st !== 'p')) return undefined;
  const more = (st: string | undefined, lean: 'l' | 'r'): Item => ({ st: st === 'p' ? 'm1p' : `m1${lean}` });
  return { ...r, row: merged([...list.slice(0, inset), more(ends[inset], 'r'), ...list.slice(inset, -inset), more(ends[ends.length - 1 - inset], 'l'), ...list.slice(-inset)]) };
}
