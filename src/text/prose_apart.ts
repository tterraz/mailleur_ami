// Manches mises en attente dans un rang ecrit point par point (« k to marker, place 56 sts on a holder, CO 6 sts… »), reprises avec
// toutes les mailles relevees sous le bras ; marqueurs poses a intervalles egaux ; bord replie et tricote avec le montage.

import { isItemRepeat } from '../model/pattern.ts';
import type { Item, Row, Side } from '../model/pattern.ts';
import type { Lang } from './lexicon.ts';
import { foldRows, unfoldRows } from './row_tools.ts';
import { ProseTopDown } from './prose_topdown.ts';
import type { Draft } from './read.ts';

interface Words {
  /** Mailles de la manche, entre celles relevees avant et apres : (1) leur nombre, s'il est dit. */
  sleeve: RegExp;
  /** (1) mailles relevees. */
  pick: RegExp;
  /** Marqueurs a intervalles egaux : (1) mailles, (2) marqueurs en tout, avec celui du debut du tour. */
  marks: RegExp;
  /** Tour tricote avec les mailles du montage ; la facon de faire, au paragraphe suivant. */
  folded: RegExp;
  howFolded: RegExp;
  turned: RegExp;
  taper: RegExp;
  whole: string;
}

const S = String.raw`(?:sts?|stitch(?:es)?)`;
const MA = String.raw`m(?:ailles?)?(?!\p{L})\.?`;

const APART: Record<Lang, Words> = {
  en: {
    sleeve: new RegExp(String.raw`\bwork\s+the\s+held\s+${S}\s*:?\s*k\s+to\s+end\b|\bk(?:nit)?\s+(?:across\s+)?(?:the\s+)?(?:(\d+)\s+)?(?:held\s+)?sleeve\s+${S}`, 'i'),
    pick: new RegExp(String.raw`\bpick\s+up\s+(?:and\s+k(?:nit)?\s+)?(\d+|one)\s+(?:extra\s+|more\s+)?${S}\b`, 'gi'),
    marks: new RegExp(String.raw`^place\s+(?:a\s+)?markers?\s+(?:for\s+|after\s+)?every\s+(\d+)(?:st|nd|rd|th)?\s+${S}\b.*\btotal\s+of\s+(\d+)\s+markers?\b`, 'i'),
    folded: new RegExp(String.raw`\bknit\s+together\s+(?:the\s+)?${S}\s+of\s+the\s+next\s+(?:round|rnd)\s+(?:and|with)\s+(?:the\s+)?${S}\s+(?:from|of)\s+the\s+cast[\s-]on\s+edge\b`, 'i'),
    howFolded: /\bcast[\s-]on\s+edge\b/i,
    turned: /^turn\s+the\s+work\b.*\bthis\s+is\s+now\s+the\s+(?:rs|right\s+side)\b/i,
    taper: /^next\s+(?:round|rnd)\s*\(dec(?:rease)?\s+(?:round|rnd)\)/i,
    whole: 'Yoke and body',
  },
  fr: {
    sleeve: new RegExp(String.raw`\btricote[rz]\s+les\s+(?:(\d+)\s*)?${MA}\s+(?:en\s+attente\s+)?de\s+la\s+manche\b`, 'iu'),
    pick: new RegExp(String.raw`\breleve[rz]\s+(?:encore\s+)?(\d+|une)\s*${MA}`, 'giu'),
    marks: new RegExp(String.raw`^place[rz]\s+un\s+marqueur\s+(?:toutes\s+les|apr[èe]s\s+chaque\s+groupe\s+de)\s+(\d+)\s*${MA}.*?(\d+)\s+marqueurs\s+en\s+tout\b`, 'iu'),
    folded: new RegExp(String.raw`\btricote[rz]\s+ensemble\s+les\s+${MA}\s+du\s+tour\s+suivant\s+et\s+(?:les\s+${MA}|celles)\s+du\s+montage\b`, 'iu'),
    howFolded: /\bmontage\b/i,
    turned: /^retourne[rz]\s+l['’]ouvrage\b.*\bc['’]est\s+(?:maintenant|d[ée]sormais)\s+l['’]endroit\b/i,
    taper: /^tour\s+suivant\s*\(tour\s+de\s+diminutions?\)/i,
    whole: 'Empiècement et corps',
  },
};

export abstract class ProseApart extends ProseTopDown {
  /** « Sleeves (both alike) » : la manche en cours est a faire deux fois. */
  protected bothAlike = false;
  /** Tour de diminutions nomme : le motif de celles qui suivent. */
  private taperNext = false;
  /** Le paragraphe suivant explique comment tricoter le bord replie. */
  private folding = false;

  protected override opened(s: string): boolean {
    const w = APART[this.lang];
    if (this.folding) {
      this.folding = false;
      if (w.howFolded.test(s)) return true;
    }
    return this.fold(s) || this.turnedOver(s) || super.opened(s);
  }

  protected override shapeStep(s: string): boolean {
    return this.spacedMarks(s) || this.sleevePicked(s) || super.shapeStep(s);
  }

  override addRows(word: string, prefix: string | undefined, ids: string[], n: number, side: Side | undefined,
    yarn: string | undefined, body: { items: Item[]; turn: boolean; count?: number }): void {
    super.addRows(word, prefix, ids, n, side, yarn, body);
    const taper = this.taperNext ? this.rowsIn(this.current()).at(-1) : undefined;
    if (taper) this.taperRow = { row: taper.row };
    this.taperNext = false;
    this.noteHeld();
  }

  /** « Next round (decrease round): … » : le tour que « repeat decrease round » reprend. */
  protected override toLastMarker(raw: string): string {
    this.taperNext = APART[this.lang].taper.test(raw);
    return super.toLastMarker(raw);
  }

  override begin(): Draft {
    this.otherAlike();
    return super.begin();
  }

  override finish(): void {
    this.otherAlike();
    super.finish();
  }

  private otherAlike(): void {
    if (!this.bothAlike || this.current().piece.start === undefined || !this.under) return;
    this.bothAlike = false;
    this.copySleeve();
  }

  // ----- Bord replie -----

  private fold(s: string): boolean {
    const d = this.current();
    if (!APART[this.lang].folded.test(s) || d.piece.construction !== 'round') return false;
    this.add([{ row: [{ st: 'k', until: 0 }], hem: true }]);
    this.folding = true;
    const n = d.piece.castOn?.n;
    const live = this.live();
    if (n !== undefined && live !== undefined && n !== live) this.report('error', 'count-check', `bord replié : ${live} mailles sur l'aiguille pour ${n} au montage`);
    this.report('warning', 'folded', `bord replié : au rang ${this.unfoldedRows(d)}, chaque maille se tricote avec une maille du montage ; le diagramme montre le tricot déplié`);
    return true;
  }

  private turnedOver(s: string): boolean {
    if (!APART[this.lang].turned.test(s) || this.current().piece.construction !== 'round') return false;
    const row = this.lastAlone();
    if (row) row.reversed = true;
    this.report('warning', 'turned-over', 'ouvrage retourné ici : l\'autre face devient l\'endroit ; le diagramme montre tout du même côté');
    return true;
  }

  // ----- Marqueurs -----

  /** « Place a marker after every 15 sts, for a total of 4 markers » : celui du debut du tour compte. */
  private spacedMarks(s: string): boolean {
    const m = APART[this.lang].marks.exec(s);
    const d = this.current();
    if (!m || d.piece.construction !== 'round') return false;
    const [every, total, live] = [Number(m[1]), Number(m[2]), this.live()];
    const all = this.rowsIn(d);
    const last = all.at(-1);
    const only = last?.row.length === 1 ? last.row[0] : undefined;
    if (live !== every * total || !last || !only || isItemRepeat(only) || only.st !== 'k' || only.until !== 0) return this.lost(s);
    // poses au tour qui vient d'etre tricote
    const before = unfoldRows(d.spans.splice(-1).map((x) => x.block)).slice(0, -1);
    const marked: Row = { ...last, row: [{ rep: [{ st: 'k', n: every }, { st: 'pm' }], times: total - 1 }, { st: 'k', until: 0 }] };
    d.spans.push(...foldRows([...before, marked]).map((block) => ({ block })));
    return true;
  }

  // ----- Manches -----

  /** Deux groupes de mailles mis en attente par le dernier rang : les manches. */
  private noteHeld(): void {
    const d = this.current();
    if (this.sleevesOff || d.spans.length === 0) return;
    const last = this.rowsIn(d).at(-1);
    const flat = (items: readonly Item[]): Item[] => items.flatMap((i) => (isItemRepeat(i) ? Array.from({ length: i.times ?? 1 }, () => flat(i.rep)).flat() : [i]));
    const [held, cast]: [number[], number[]] = [[], []];
    const items = flat(last?.row ?? []);
    const codes = items.map((i) => (isItemRepeat(i) ? '' : i.st)).join(' ');
    for (const i of items) {
      if (isItemRepeat(i)) continue;
      if (i.st === 'hold') {
        held.push(i.n ?? 1);
        cast.push(0);
      } else if (i.st === 'co' && cast.length > 0) cast[cast.length - 1] = (cast.at(-1) as number) + (i.n ?? 1);
    }
    if (held.length !== 2) return;
    if (d.piece.name === '') d.piece.name = APART[this.lang].whole;
    if (/\bco pm co\b/.test(codes)) {
      this.report('warning', 'round-start', 'le tour commence désormais sous le bras, au marqueur posé entre les mailles montées ; l\'outil garde celui du montage : la moitié du dos fait un rang de moins qu\'en suivant le patron');
    }
    this.sleevesOff = { draft: d, row: this.unfoldedRows(d), held, cast, yarn: this.yarnNow() };
  }

  /** « pick up and knit 3 sts…, pick up 1 extra st, k 22 sleeve sts, pick up… » : tout ce qui est releve. */
  private sleevePicked(s: string): boolean {
    const w = APART[this.lang];
    const { sleevesOff: split } = this;
    const m = w.sleeve.exec(s);
    if (!m || !split) return false;
    const sides = [s.slice(0, m.index), s.slice(m.index + m[0].length)].map((x) => [...x.matchAll(w.pick)].map((p) => (/^\d/.test(p[1] as string) ? Number(p[1]) : 1)));
    if (m[1] === undefined && sides.every((x) => x.length === 1)) return false; // une fois de chaque cote : `prose_topdown.ts`
    const [begin, end] = sides.map((x) => x.reduce((a, b) => a + b, 0)) as [number, number];
    const [n] = split.held as [number];
    if (begin === 0 || end === 0) return false;
    if (m[1] !== undefined && Number(m[1]) !== n) this.report('error', 'count-check', `le patron annonce ${m[1]} mailles de manche, la lecture en a laissé ${n}`);
    this.startSleeve(split, begin, end);
    this.add([{ row: [{ st: 'k', until: 0 }] }]);
    this.checkCount(s);
    return true;
  }
}
