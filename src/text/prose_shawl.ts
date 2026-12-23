// Col chale d'une encolure en V : mailles relevees d'un cote a l'autre depuis la pointe, rangs raccourcis qui vont d'une
// epaule a l'autre puis un peu plus loin a chaque fois, quelques rangs entiers, bords libres croises et cousus au bas du V.

import type { Item, Row, Source } from '../model/pattern.ts';
import { Field } from './halves.ts';
import { SHAWL } from './prose_shawl_lexicon.ts';
import type { ShawlWords } from './prose_shawl_lexicon.ts';
import { ProseVneck } from './prose_vneck.ts';
import type { Draft } from './read.ts';
import { foldItems } from './row_tools.ts';

interface Shawl {
  draft: Draft;
  n: number;
  /** Mailles avant chaque epaule, depuis le bout droit : la droite, puis la gauche. */
  shoulders: [number, number];
  field?: Field;
  /** Mailles deja tricotees par les rangs raccourcis. */
  from: number;
  to: number;
  /** Rangs entiers, depuis le dernier rang raccourci. */
  whole: number;
}

/** Mailles relevees par rang quand le patron ne le dit pas. */
const RATE = 3 / 4;

export abstract class ProseShawl extends ProseVneck {
  private shawl: Shawl | undefined;

  private get sl(): ShawlWords {
    return SHAWL[this.lang];
  }

  protected override opened(s: string): boolean {
    return super.opened(s) || this.shawlAhead(s) || this.shawlPicked(s) || this.shawlRows(s);
  }

  /** « Effectuer environ 40 rangs raccourcis entre l'epaule et la pointe du V : » : decrits plus loin. */
  private shawlAhead(s: string): boolean {
    const m = this.closedTop && this.sl.ahead.exec(s);
    if (!m) return false;
    return !m[1] || this.opened(m[1]) || this.lost(m[1]);
  }

  /** « Relever un multiple de 4 + 1 mailles a partir de la pointe du V » : un cote, le montage, l'autre cote. */
  private shawlPicked(s: string): boolean {
    const m = this.sl.pick.exec(s);
    if (!m) return false;
    const { closedTop } = this;
    const [a, b] = [Number(m[1]), Number(m[2])];
    const marks = closedTop && this.firstMarkers(closedTop.top);
    const back = closedTop?.top.piece.castOn?.n;
    if (!closedTop || back === undefined || marks?.length !== 4 || a < 1) return this.lost(s);
    const of = closedTop.top.piece.name;
    const rate = this.neckRate ?? RATE;
    const wanted = back + 2 * this.rowsIn(closedTop.top).length * rate;
    const n = a * Math.round((wanted - b) / a) + b;
    const [right, left] = [Math.ceil((n - back) / 2), Math.floor((n - back) / 2)];
    if (left < 2) return this.lost(s);
    const start: Source[] = [{ take: 'left-edge', of, n: right }, { take: 'bottom-edge', of, n: back, after: 0 }, { take: 'right-edge', of, n: left }];
    const draft = this.from(start, false, 0);
    draft.piece.firstSide = 'WS'; // relevees sur l'endroit
    // le montage est repris a rebours ; une epaule est au milieu des mailles d'une manche
    const middle = (i: number): number => right + Math.round(back - ((marks[i] as number) + (marks[i + 1] as number)) / 2);
    this.shawl = { draft, n, shoulders: [middle(2), middle(0)], from: 0, to: 0, whole: 0 };
    this.report('warning', 'picked-up', `« ${draft.piece.name} » : ${n} mailles relevées d'une pointe du V à l'autre (${start.map((x) => x.n).join(' + ')}), comptées par l'outil à raison d'environ ${
      Math.round(rate * 100) / 100} par rang : un multiple de ${a} + ${b}${closedTop.cast > 0 ? ' ; rien n\'est relevé dans la maille montée au centre du V' : ''}`);
    return true;
  }

  /** Une phrase du col commence. */
  private shawlRows(s: string): boolean {
    const { shawl: x, sl } = this;
    if (!x || x.draft !== this.current()) return false;
    const first = sl.toShoulder.exec(s);
    if (first) return this.turnAt(x, first) || this.lost(s);
    const more = sl.spread.exec(s);
    if (more) return this.beyond(x, Number(more[1]), sl.beyond.exec(s)) || this.lost(s);
    const tall = sl.height.exec(s);
    const cm = (n: string): number => Number(n.replace(',', '.'));
    if (tall) return this.wholeRows(x, cm(tall[1] as string), cm(tall[2] ?? tall[1] as string)) || this.lost(s);
    return sl.off.test(s) && x.whole > 0 && this.finished(x, s);
  }

  // ----- Rangs raccourcis -----

  /** « Tricoter en fausses cotes anglaises jusqu'a l'epaule droite, tourner » ; le point est dit au premier rang. */
  private turnAt(x: Shawl, m: RegExpExecArray): boolean {
    const side = this.sl.wrongSide.test(m[1] as string) ? 'WS' : 'RS';
    const [right, left] = x.shoulders;
    if (side !== this.nextSide() || this.sl.right.test(m[3] as string) !== (side === 'WS')) return false;
    if (!x.field) {
      const row = this.groundOf(x, m[2] as string);
      if (!row) return false;
      let i = 0;
      x.field = new Field(x.n, side, () => row(i++));
      [x.from, x.to] = [x.n, x.n];
    }
    return side === 'WS' ? this.shortTo(x, right) : this.shortTo(x, left);
  }

  /** Rangs d'un point sur toutes les mailles du col. */
  private groundOf({ n }: Shawl, name: string): ((i: number) => Item[]) | undefined {
    if (this.stitchNamed(name) || !this.sl.mock.test(name)) {
      const known = this.cited(name, n);
      return known && ((i) => known.row(i).row);
    }
    const end: Item[] | undefined = n % 4 === 1 ? [{ st: 'k' }] : n % 4 === 3 ? [{ st: 'k', n: 2 }, { st: 'p' }] : undefined;
    if (!end) return undefined;
    this.report('warning', 'placed', 'fausses côtes anglaises, que le patron ne décrit pas : « 2 m. end., 2 m. env. » répétées à tous les rangs, sur l\'endroit comme sur l\'envers');
    return () => [{ rep: [{ st: 'k', n: 2 }, { st: 'p', n: 2 }], times: Math.floor(n / 4) }, ...end];
  }

  /** Rang raccourci du dernier tournant jusqu'a `stop` mailles du bout droit. */
  private shortTo(x: Shawl, stop: number): boolean {
    const { field } = x;
    if (!field?.advance()) return false;
    // le premier rang part du bout gauche, le deuxieme de l'epaule ou il a tourne
    const [a, b] = field.side === 'WS' ? [stop, x.to] : [x.from, stop];
    if (a >= b) return false;
    [x.from, x.to] = [a, b];
    this.add([{ row: foldItems(field.part(a, b)), turn: true }]);
    return true;
  }

  /** « Poursuivre par 40 rangs raccourcis bien repartis… toutes les 1 a 3 mailles » : le meme pas des deux cotes. */
  private beyond(x: Shawl, rows: number, told: RegExpExecArray | null): boolean {
    const [right, left] = x.shoulders;
    const each = Math.floor(rows / 2);
    if (!x.field || x.draft.spans.length === 0 || this.nextSide() !== 'WS' || each < 1) return false;
    // un pas de plus que de rangs : les derniers s'arretent avant la pointe
    const steps = [right, x.n - left].map((room) => Array.from({ length: each + 1 }, (_, i) => Math.round((i + 1) * room / (each + 1)) - Math.round(i * room / (each + 1))));
    const all = steps.flat();
    const [least, most] = [Math.min(...all), Math.max(...all)];
    if (least < 1) return false;
    const [a, b] = steps as [number[], number[]];
    let [from, to] = [right, left];
    for (let i = 0; i < each; i++) if (!this.shortTo(x, from -= a[i] as number) || !this.shortTo(x, to += b[i] as number)) return false;
    this.report('warning', 'placed', `${2 * each} rangs raccourcis après les deux premiers, répartis par l'outil : ${least === most ? least : `${least} ou ${most}`} maille${most > 1 ? 's' : ''} de plus à chaque fois, des épaules (milieu des manches) à la pointe du V`);
    if (told && (least < Number(told[1]) || most > Number(told[2]))) {
      this.report('error', 'count-check', `le patron demande de ${told[1] as string} à ${told[2] as string} mailles entre deux rangs raccourcis, il en faut ${least} à ${most}`);
    }
    return true;
  }

  // ----- Fin du col -----

  /** « Continuer pendant 4 a 5 cm » : la hauteur du milieu, sur toutes les mailles. */
  private wholeRows(x: Shawl, low: number, high: number): boolean {
    const { field } = x;
    const rows = field && this.rowsFor(`${(low + high) / 2} cm`, (n) => ({ rows: n, say: `${n} rangs sur toutes les mailles${low < high ? `, au milieu de ce que propose le patron (${low} à ${high} cm)` : ''}` }));
    if (!field || !rows) return false;
    const out: Row[] = [];
    for (let i = 0; i < rows; i++) {
      if (!field.advance()) return false;
      // le premier part du dernier tournant
      [x.from, x.to] = field.side === 'WS' ? [0, x.to] : [x.from, x.n];
      out.push({ row: foldItems(field.part(x.from, x.to)) });
    }
    this.add(out);
    x.whole = rows;
    return true;
  }

  /** « Rabattre souplement, puis coudre les bords libres de chaque cote du V » : croises, chacun sur le bord d'en face. */
  private finished(x: Shawl, s: string): boolean {
    const { sl, closedTop } = this;
    this.add([{ row: [{ st: 'bo', until: 0 }] }]);
    this.closed = true;
    if (sl.stretchy.test(s)) this.report('warning', 'placed', 'rabattage extensible montré comme un rabattage ordinaire');
    if (!closedTop || !sl.sewn.test(s)) return true;
    const top = this.unfoldedRows(closedTop.top);
    const last = this.unfoldedRows(x.draft) - 1;
    const n = Math.min(x.whole, top);
    this.sew('bords libres du col, croisés au bas du V', (['right-edge', 'left-edge'] as const).map((take) => ({ join: 'sew' as const,
      a: { take, of: x.draft.piece.name, n, rows: [last - n + 1, last] as [number, number] },
      b: { take, of: closedTop.top.piece.name, n, rows: [top - n + 1, top] as [number, number] } })));
    return true;
  }
}
