// Empiecement tricote de bas en haut : diminutions annoncees par leur nombre et leur rythme (« Decrease 6 sts every 3rd
// round »), placees a des marqueurs comptes depuis le debut du tour, jusqu'a un nombre de mailles ; col de hauteur libre.

import type { Item, Row } from '../model/pattern.ts';
import { stitch } from '../model/stitches.ts';
import type { Lang } from './lexicon.ts';
import { readNumber } from './lexicon.ts';
import { LENGTH } from './prose_lexicon.ts';
import { ProseYoke } from './prose_yoke.ts';
import type { Draft } from './read.ts';
import { foldItems, made, uses } from './row_tools.ts';

interface Words {
  /** « Knit all sts on the next round ». */
  plain: RegExp;
  /** (1) diminutions d'un tour, (2) tous les n tours (absent : un sur deux), (3) la suite. */
  rate: RegExp;
  /** Comment les faire : (1) points et marqueurs. */
  how: RegExp;
  /** (1) point, (2) avant ou apres, (3) rangs des marqueurs ou « chaque ». */
  place: RegExp;
  after: RegExp;
  each: RegExp;
  /** Verbe en tete d'un point. */
  verb: RegExp;
  /** Reprise de ces diminutions : (1) la suite. */
  these: RegExp;
  /** (1) mailles a atteindre, ou (2) nombre de fois. */
  end: RegExp;
  desired: RegExp;
  collar: RegExp;
}

const STS = String.raw`(?:sts?|stitch(?:es)?)`;
const RND = String.raw`(?:rounds?|rnds?)`;
const MA = String.raw`m(?:ailles?)?(?!\p{L})\.?`;

const MARKS: Record<Lang, Words> = {
  en: {
    plain: new RegExp(String.raw`^(?:k|knit)\s+(?:all\s+(?:the\s+)?${STS}|to\s+(?:the\s+)?end)\s+(?:on|in|of)\s+(?:the\s+)?next\s+${RND}\.?$`, 'i'),
    rate: new RegExp(String.raw`^(?:(?:work|make|do)\s+(\d+)\s+dec\p{L}*|dec(?:rease)?\s+(\d+)\s+${STS})\.?\s*(?:\([^)]*\)\s*)?,?\s*(?:(?:on|in)\s+)?every\s+(?:(?:other|alt\w*|second|2nd)|(\d+)(?:rd|th))\s+${RND}\b\s*,?\s*(.*?)\.?$`, 'iu'),
    how: /^to\s+(?:dec(?:rease)?|(?:work|make)\s+(?:the|these|a)\s+dec\p{L}*)\s*[:,]\s*(.*)$/iu,
    place: /(\S.*?)\s+(before|after)\s+(?:the\s+)?((?:\d+(?:st|nd|rd|th)[\s,&]*(?:and\s+)?)+|each\s+|every\s+)(?:st(?:itch)?\s+)?markers?\b[\s,;.]*(?:and\s+|then\s+)*/gi,
    after: /^after$/i,
    each: /^e/i,
    verb: /^(?:work|knit(?=\s+\d+\s+st\w*\s+tog))\s+/i,
    these: /^(?:work|make|do|cont\w*|rep\w*)\s+(?:with\s+|to\s+work\s+)?(?:the|these)\s+dec\p{L}*\s+(.*?)\.?$/iu,
    end: new RegExp(String.raw`^(?:until\s+(?:there\s+are\s+|you\s+have\s+|only\s+)*(\d+)\s+${STS}(?:\s+(?:rem\p{L}*|left))?|(\w+)\s+times(?:\s+in\s+(?:all|total))?)$`, 'iu'),
    desired: /\b(?:desired|preferred)\s+(?:\w+\s+)?(?:height|length|depth)\b|\b(?:height|length|depth)\s+(?:is\s+)?(?:as\s+)?(?:desired|you\s+(?:want|like))\b/i,
    collar: /\b(?:collar|neck\w*)\b/i,
  },
  fr: {
    plain: new RegExp(String.raw`^tricote[rz]\s+(?:toutes\s+les|l['’]ensemble\s+des)\s+${MA}\s+(?:(?:en\s+${MA}|[àa]\s+l['’])\s*)?end\p{L}*\.?\s+(?:au|sur\s+le)\s+tour\s+suivant\.?$`, 'iu'),
    rate: new RegExp(String.raw`^(?:(?:r[ée]alis|effectu|fai|travaill)\p{L}*\s+(\d+)\s+dim\p{L}*|dim\p{L}*\.?\s+(?:de\s+)?(\d+)\s*${MA})\.?\s*(?:\([^)]*\)\s*)?,?\s*(?:un\s+tour\s+sur\s+deux|tous\s+les\s+(?:(\d+)|deux)\s+tours)(?!\p{L})\s*,?\s*(.*?)\.?$`, 'iu'),
    how: /^pour\s+(?:diminuer|(?:effectuer|r[ée]aliser|faire)\s+(?:ces|des|les|une)\s+dim\p{L}*\.?)\s*[:,]\s*(.*)$/iu,
    place: /(\S.*?)\s+(avant|apr[èe]s)\s+(?:les?\s+)?((?:\d+\s*(?:ers?|[èe]res?|[èe]mes?|es?|nde?s?)(?!\p{L})[\s,]*(?:et\s+)?)+|chaque\s+)(?:marqueurs?|rep[èe]res?)(?!\p{L})(?:\s+de\s+mailles?)?[\s,;.]*(?:(?:et|puis)\s+)*/giu,
    after: /^apr/i,
    each: /^c/i,
    verb: /^(?:tricot|travaill|r[ée]alis|fai)\p{L}*\s+/iu,
    these: /^(?:r[ée]alis|effectu|continu|r[ée]p[ée]t|poursuiv|fai)\p{L}*\s+(?:ces|les)\s+dim\p{L}*\.?\s+(.*?)\.?$/iu,
    end: new RegExp(String.raw`^(?:jusqu['’][àa]\s+(?:ce\s+qu['’]il\s+(?:ne\s+)?reste\s+(?:plus\s+que\s+)?|obtenir\s+|avoir\s+)?(\d+)\s*${MA}|(\w+)\s+fois(?:\s+en\s+tout)?)$`, 'iu'),
    desired: /\b(?:hauteur|longueur)\b[^.,]*(?<!\p{L})(?:d[ée]sir|voulu|souhait)/iu,
    collar: /\b(?:col|encolure)\b/i,
  },
};

/** Hauteur d'un col que le patron laisse au choix. */
const COLLAR = '3 cm';

/** Point fait au bout d'une partie du tour. */
interface Dec {
  st: string;
  after: boolean;
  /** Rangs des marqueurs, depuis 1 ; vide : tous. */
  ranks: number[];
}

interface Rhythm {
  draft: Draft;
  n: number;
  every: number;
  decs: Dec[];
  /** Phrase et ligne, si la suite ne vient jamais. */
  phrase: string;
  line: number;
}

/** Partie du tour entre deux marqueurs, et la diminution faite a chaque bout. */
interface Part {
  width: number;
  start?: string;
  end?: string;
}

const taken = (st: string | undefined): number => (st === undefined ? 0 : uses([{ st }]));
const lost = (st: string | undefined): number => (st === undefined ? 0 : taken(st) - (made([{ st }]) ?? 0));

export abstract class ProseMarks extends ProseYoke {
  private rhythm: Rhythm | undefined;
  /** Piece que ces diminutions ont menee a l'encolure. */
  private necked: Draft | undefined;

  private get mk(): Words {
    return MARKS[this.lang];
  }

  protected override shapeStep(s: string): boolean {
    return this.nextPlain(s) || this.rated(s) || this.described(s) || this.settled(s) || this.collarHeight(s) || super.shapeStep(s);
  }

  /** Diminutions annoncees dont la fin n'est jamais venue : a traduire. */
  protected override unusedStuff(): void {
    super.unusedStuff();
    const { rhythm: plan, line, original } = this;
    if (!plan) return;
    this.rhythm = undefined;
    [this.line, this.original] = [plan.line, plan.phrase];
    this.lost(plan.phrase);
    [this.line, this.original] = [line, original];
  }

  private nextPlain(s: string): boolean {
    if (!this.mk.plain.test(s) || this.current().piece.construction !== 'round') return false;
    this.add([{ row: [{ st: 'k', until: 0 }] }]);
    return true;
  }

  /** « Decrease 6 sts every 3rd round », avec ou sans la fin. */
  private rated(s: string): boolean {
    const m = this.mk.rate.exec(s);
    const d = this.current();
    if (!m || d.piece.construction !== 'round' || this.knit(d).markers.length === 0) return false;
    const end = m[4] as string;
    if (end !== '' && !this.mk.end.test(end)) return false;
    this.unusedStuff();
    this.rhythm = { draft: d, n: Number(m[1] ?? m[2]), every: Number(m[3] ?? 2), decs: [], phrase: this.original ?? s, line: this.line };
    return end === '' || this.decreased(end, s);
  }

  /** « To decrease: ssk after the 1st marker and k2tog before the 2nd marker ». */
  private described(s: string): boolean {
    const text = this.mk.how.exec(s)?.[1];
    if (text === undefined || this.rhythm?.draft !== this.current()) return false;
    const found = [...text.matchAll(this.mk.place)];
    const decs = found.map((m): Dec | undefined => {
      const st = this.decrease(m[1] as string);
      const where = m[3] as string;
      return st === undefined ? undefined
        : { st, after: this.mk.after.test(m[2] as string), ranks: this.mk.each.test(where) ? [] : [...where.matchAll(/\d+/g)].map(Number) };
    });
    const whole = found.reduce((t, m) => t + m[0].length, 0) === text.length;
    if (!whole || decs.length === 0 || decs.includes(undefined)) return this.lost(s);
    this.rhythm.decs = decs as Dec[];
    return true;
  }

  /** Point nomme par son abreviation, ou en toutes lettres avec elle entre parentheses. */
  private decrease(text: string): string | undefined {
    const inside = /\(([^)]*)\)/.exec(text)?.[1];
    for (const x of [text.replace(/\s*\([^)]*\)/g, ''), ...(inside === undefined ? [] : [inside])]) {
      const at = this.diagnostics.length;
      const [one, ...rest] = this.body(x.trim().replace(this.mk.verb, '')).items;
      const clean = this.diagnostics.splice(at).length === 0;
      if (clean && one && 'st' in one && rest.length === 0 && (one.n ?? 1) === 1 && stitch(one.st)?.category === 'decrease') return one.st;
    }
    return undefined;
  }

  /** « Work these decreases until 60 sts remain ». */
  private settled(s: string): boolean {
    const end = this.mk.these.exec(s)?.[1];
    return end !== undefined && this.rhythm?.draft === this.current() && this.mk.end.test(end) && this.decreased(end, s);
  }

  private decreased(end: string, s: string): boolean {
    const plan = this.rhythm as Rhythm;
    this.rhythm = undefined;
    const live = this.live();
    const parts = live === undefined ? undefined : this.parts(plan, live);
    if (live === undefined || !parts) return this.lost(s);
    const m = this.mk.end.exec(end) as RegExpExecArray;
    const times = m[1] === undefined ? readNumber((m[2] as string).toLowerCase()) : (live - Number(m[1])) / plan.n;
    if (times === undefined || !Number.isInteger(times) || times < 1) {
      this.report('error', 'until-count', `${m[1] ?? end} mailles ne peuvent pas être atteintes depuis ${live}, de ${plan.n} en ${plan.n}`);
      return true;
    }
    // chaque partie doit avoir de quoi faire ses diminutions au dernier tour
    if (parts.some((x) => x.width - (times - 1) * (lost(x.start) + lost(x.end)) < taken(x.start) + taken(x.end))) return this.lost(s);
    const row: Row = { row: this.decRow(plan.draft, parts, live) };
    const plain: Row = { row: [{ st: 'k', until: 0 }] };
    this.add(Array.from({ length: (times - 1) * plan.every + 1 }, (_, i) => structuredClone(i % plan.every === 0 ? row : plain)));
    this.necked = plan.draft;
    this.report('warning', 'shaping', `${plan.n} mailles de moins par tour, un tour sur ${plan.every}, ${times} fois : de ${live} à ${live - times * plan.n} mailles`);
    return true;
  }

  // ----- Places -----

  /** Debut de chaque partie du tour, et marqueurs dans l'ordre ; le debut du tour en est un s'il n'est pas marque. */
  private cuts(d: Draft, live: number): { cuts: number[]; marks: number[] } {
    const marks = [...new Set(this.knit(d).markers)].sort((a, b) => a - b);
    return { cuts: [...new Set([0, ...marks.filter((x) => x < live)])], marks: marks.includes(0) || marks.includes(live) ? marks : [...marks, live] };
  }

  private parts(plan: Rhythm, live: number): Part[] | undefined {
    const { cuts, marks } = this.cuts(plan.draft, live);
    const parts = cuts.map((x, i): Part => ({ width: (cuts[i + 1] ?? live) - x }));
    if (plan.decs.length === 0) return this.usual(plan, parts);
    const moved: number[] = [];
    for (const { st, after, ranks } of plan.decs) {
      for (const k of ranks.length > 0 ? ranks : marks.map((_, i) => i + 1)) {
        const mark = marks[k - 1];
        if (mark === undefined) return undefined;
        const next = cuts.indexOf(mark % live);
        const last = (next + parts.length - 1) % parts.length;
        // une maille du raglan ne suffit pas a une diminution : elle se fait de l'autre cote du marqueur
        const fits = ((parts[after ? next : last] as Part).width) >= taken(st);
        if (!fits) moved.push(k);
        const [part, side] = after === fits ? [parts[next] as Part, 'start' as const] : [parts[last] as Part, 'end' as const];
        if (part[side] !== undefined) return undefined;
        part[side] = st;
      }
    }
    if (parts.reduce((t, x) => t + lost(x.start) + lost(x.end), 0) !== plan.n) return undefined;
    if (moved.length > 0) {
      this.report('warning', 'placed', `marqueurs ${moved.sort((a, b) => a - b).join(', ')} : diminution faite de l'autre côté, il n'y a pas assez de mailles du côté que dit le patron`);
    }
    return parts;
  }

  /** Places non dites : les deux bouts des parties les plus larges, de part et d'autre de chaque raglan. */
  private usual(plan: Rhythm, parts: Part[]): Part[] | undefined {
    const wide = [...parts].sort((a, b) => b.width - a.width);
    const n = plan.n / 2;
    if (!Number.isInteger(n) || n < 1 || n > parts.length || wide[n - 1]?.width === wide[n]?.width) return undefined;
    for (const x of wide.slice(0, n)) Object.assign(x, { start: 'ssk', end: 'k2tog' });
    this.report('warning', 'placed', `${plan.n} diminutions aux deux bouts des ${n} parties les plus larges du tour : places choisies par l'outil`);
    return parts;
  }

  private decRow(d: Draft, parts: readonly Part[], live: number): Item[] {
    const { markers } = this.knit(d);
    const first = markers.includes(0);
    const last = markers.includes(live);
    const items = parts.flatMap(({ width, start, end }, i): Item[] => {
      const marked = i < parts.length - 1 || last;
      const plain: Item = start === undefined && end === undefined ? { st: 'k', ...(width > 1 ? { n: width } : {}) }
        : { st: 'k', until: taken(end), ...(marked ? { before: 'marker' as const } : {}) };
      return [...(i === 0 && first ? [{ st: 'sm' }] : []), ...(start === undefined ? [] : [{ st: start }]), plain, ...(end === undefined ? [] : [{ st: end }]),
        ...(marked ? [{ st: 'sm' }] : [])];
    });
    return foldItems(items);
  }

  // ----- Col -----

  /** « Work k1, p1 rib until collar is desired height » : une hauteur courante, que l'outil choisit. */
  private collarHeight(s: string): boolean {
    const { p, mk } = this;
    if (!mk.desired.test(s) || LENGTH.test(s) || !(p.rib.test(s) || p.garter.test(s) || p.stockinette.test(s))) return false;
    if (!mk.collar.test(s) && !mk.collar.test(this.section ?? '') && this.necked !== this.current()) return false;
    const rows = this.rowsFor(COLLAR, (n) => ({ rows: n, say: 'hauteur du col laissée au choix par le patron, valeur courante prise par l\'outil' }));
    return rows !== undefined && this.fabricRows(s, rows);
  }
}
