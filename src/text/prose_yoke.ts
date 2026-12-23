// Pull en rond de bas en haut : mailles du dessous de bras laissees de cote (« Sl first 5 sts and last 5 sts of rnd to yarn
// holders »), tour qui reunit corps et manches, rangs raccourcis du dos comptes depuis ses mailles du milieu, dessous de bras
// greffes a la fin.

import type { Item, Join, Source, SourceEdge } from '../model/pattern.ts';
import type { Lang } from './lexicon.ts';
import { ProseColour } from './prose_colour.ts';
import type { Draft } from './read.ts';

interface Words {
  /** (1) premieres mailles du tour, (2) dernieres, (3) la suite. */
  reserve: RegExp;
  /** (1) mailles avant le marqueur du cote, (2) apres. */
  side: RegExp;
  left: RegExp;
  /** (1) mailles, (2) partie. */
  part: RegExp;
  sleeve: RegExp;
  back: RegExp;
  name: string;
  weave: RegExp;
  /** Milieu du dos : (1) mailles. */
  centre: RegExp;
  /** (1) mailles au-dela, (2) de quoi. */
  past: RegExp;
  wrapped: RegExp;
  turn: RegExp;
  sides: RegExp;
  wrong: RegExp;
  toEnd: RegExp;
}

const S = String.raw`(?:sts?|stitch(?:es)?)`;
const RND = String.raw`(?:rounds?|rnds?)`;
const MA = String.raw`m(?:ailles?)?(?!\p{L})\.?`;

const YOKE: Record<Lang, Words> = {
  en: {
    reserve: new RegExp(String.raw`^(?:sl|slip|place|put|transfer)\s+(?:the\s+)?first\s+(\d+)\s+${S}\s*(?:\([^)]*\)\s*)?and\s+(?:the\s+)?last\s+(\d+)\s+${S}\s+of\s+(?:the\s+)?${RND}\s*(?:\([^)]*\)\s*)?(?:on)?to\s+(?:a\s+)?(?:(?:yarn|stitch|st|waste)\s+)?(?:holders?|yarn)(.*)$`, 'i'),
    side: new RegExp(String.raw`\b(\d+)\s+${S}\s+before\s+(?:the\s+)?(?:side\s+)?marker\s+and\s+(\d+)\s+${S}\s+after\b`, 'i'),
    left: new RegExp(String.raw`(\d+)\s+${S}\s+(?:rem\w*|left)\b`, 'i'),
    part: new RegExp(String.raw`\bk(?:nit)?\s+(?:across\s+)?(?:the\s+)?(\d+)\s+((?:left\s+|right\s+)?sleeve|back|front)\b`, 'gi'),
    sleeve: /\bsleeve/i,
    back: /\bback\b/i,
    name: 'Yoke',
    weave: /^(?:weave|graft|sew|join|kitchener)\b.*\bunder-?arms?\b.*$/i,
    centre: new RegExp(String.raw`\bmarkers?\s+(?:on|at)\s+(?:each|either|both)\s+sides?\s+of\s+(?:the\s+)?cent(?:er|re)\s+(\d+)\s+${S}\s+(?:on|of)\s+(?:the\s+)?back\b`, 'i'),
    past: new RegExp(String.raw`\bto\s+(\d+)\s+${S}\s+(?:after|past|beyond)\s+(?:the\s+)?([\w ]+?)\s*(?=[,.;]|$)`, 'i'),
    wrapped: /\bwrap/i,
    turn: /\b(?:wrap\s+(?:and|&)\s+turn|w\s?&\s?t|turn)\b/i,
    sides: /(?=\((?:rs|ws)\))/i,
    wrong: /^\(ws\)/i,
    toEnd: new RegExp(String.raw`^k(?:nit)?\s+to\s+(?:the\s+)?(?:end|beg\w*)\s+of\s+(?:the\s+)?${RND}\b`, 'i'),
  },
  fr: {
    reserve: new RegExp(String.raw`^(?:gliss(?:er|ez)|mett(?:re|ez)|place[rz])\s+les\s+(\d+)\s+premi[èe]res\s*(?:${MA})?\s+et\s+les\s+(\d+)\s+derni[èe]res\s*(?:${MA})?\s+du\s+tour\s+(?:en\s+attente|sur\s+(?:un|des)\s+(?:arr[êe]ts?|fils?)\p{L}*)(.*)$`, 'iu'),
    side: new RegExp(String.raw`\b(\d+)\s*${MA}\s+avant\s+le\s+marqueur(?:\s+de\s+c[ôo]t[ée])?\s+et\s+(\d+)\s*${MA}\s+apr[èe]s`, 'iu'),
    left: new RegExp(String.raw`(\d+)\s*${MA}\s+restantes`, 'iu'),
    part: new RegExp(String.raw`\b(\d+)\s*${MA}\s*end\p{L}*\.?\s*\(?(?:de\s+la\s+|du\s+|des\s+)?(manche(?:\s+gauche|\s+droite)?|dos|devant)\b`, 'giu'),
    sleeve: /\bmanche/i,
    back: /\bdos\b/i,
    name: 'Empiècement',
    weave: /^(?:greff(?:er|ez)|assemble[rz]|remmaille[rz]|coud(?:re|ez))\b.*\bdessous\s+(?:de|des)\s+bras\b.*$/i,
    centre: new RegExp(String.raw`\bmarqueurs?\s+de\s+(?:chaque\s+c[ôo]t[ée]|part\s+et\s+d['’]autre)\s+des\s+(\d+)\s*${MA}\s+(?:centrales|du\s+(?:milieu|centre))\s+du\s+dos\b`, 'iu'),
    past: new RegExp(String.raw`\bjusqu['’][àa]\s+(\d+)\s*${MA}\s+(?:apr[èe]s|au-del[àa]\s+d\p{L}+)\s+(?:les?\s+|la\s+)?([\p{L} ]+?)\s*(?=[,.;]|$)`, 'iu'),
    wrapped: /\benroul/i,
    turn: /\btourne[rz]\b/i,
    sides: /(?=\((?:end|env)\w*\.?\))/i,
    wrong: /^\(env/i,
    toEnd: /^(?:tricote[rz]|m\.?\s*end\.?)\s+jusqu['’](?:[àa]\s+la\s+fin|au\s+d[ée]but)\s+du\s+tour\b/i,
  },
};

/** Mailles laissees de cote : au debut et a la fin du tour ; pour un corps, avant et apres le milieu `middle`. */
interface Reserved {
  first: number;
  last: number;
  side?: { before: number; after: number; middle: number };
}

/** Rangs raccourcis du dos : bornes de ses mailles du milieu, et place de l'aiguille. */
interface Short {
  draft: Draft;
  from: number;
  to: number;
  at: number;
  /** Remarque deja faite sur les mailles enroulees. */
  told?: boolean;
}

export abstract class ProseYoke extends ProseColour {
  private readonly reserved = new Map<Draft, Reserved>();
  /** Empiecement : ses parties dans l'ordre du tour. */
  private united: { draft: Draft; parts: string[]; body: Draft; sleeves: [Draft, Draft] } | undefined;
  private short: Short | undefined;

  private get yk(): Words {
    return YOKE[this.lang];
  }

  protected override shapeStep(s: string): boolean {
    return this.reserve(s) || this.centre(s) || this.shortRows(s) || super.shapeStep(s);
  }

  protected override seam(s: string): boolean {
    return (this.started && this.underarms(s)) || super.seam(s);
  }

  // ----- Dessous de bras laisses de cote -----

  /** « Sl first 5 sts and last 5 sts of rnd to yarn holders, then sl 5 sts before side marker and 5 sts after… – 85 sts rem » */
  private reserve(s: string): boolean {
    const { yk: w } = this;
    const m = w.reserve.exec(s);
    if (!m) return false;
    const d = this.current();
    const live = this.live();
    if (live === undefined || d.piece.construction !== 'round') return this.lost(s);
    const kept: Reserved = { first: Number(m[1]), last: Number(m[2]) };
    const side = w.side.exec(m[3] as string);
    const marks = this.knit(d).markers.filter((x) => x > 0 && x < live);
    if (side) kept.side = { before: Number(side[1]), after: Number(side[2]), middle: marks.length === 1 ? marks[0] as number : live / 2 };
    const rests = kept.side ? [kept.side.middle - kept.side.before - kept.first, live - kept.last - kept.side.middle - kept.side.after] : [live - kept.first - kept.last];
    if (rests.some((x) => !Number.isInteger(x) || x < 1)) return this.lost(s);
    this.reserved.set(d, kept);
    this.closed = true;
    const said = w.left.exec(m[3] as string)?.[1];
    if (said !== undefined && rests.some((x) => x !== Number(said))) {
      this.report('error', 'count-check', `le patron annonce ${said} mailles restantes, la lecture en donne ${rests.join(' et ')}`);
    }
    return true;
  }

  /** Tour qui reunit : « K 85 Back sts, PM, K 54 Left sleeve sts, PM, K 85 Front sts, PM, K 54 Right sleeve sts ». */
  protected joinRow(raw: string): boolean {
    const { yk: w } = this;
    if (this.short && this.shortRows(raw)) return true;
    if (this.reserved.size === 0) return false;
    const parts = [...raw.matchAll(w.part)].map((m) => ({ n: Number(m[1]), name: m[2] as string }));
    const arms = parts.map((p) => w.sleeve.test(p.name));
    if (parts.length !== 4 || arms.filter(Boolean).length !== 2 || arms[0] === arms[1] || arms[0] !== arms[2]) return false;
    const known = [...this.reserved.keys()];
    const body = known.find((d) => this.reserved.get(d)?.side);
    const sleeves = known.filter((d) => !this.reserved.get(d)?.side);
    const one = sleeves[0];
    if (!body || !one || sleeves.length > 2) return this.lost(raw);
    const two = sleeves[1] ?? this.secondSleeve(one);
    const kept = this.reserved.get(body) as Required<Reserved>;
    const [live, arm] = [this.liveOf(body) ?? 0, [one, two].map((d) => this.liveOf(d) ?? 0)];
    const halves: SourceEdge[] = [
      { take: 'needle', of: body.piece.name, n: kept.side.middle - kept.side.before - kept.first, after: kept.first },
      { take: 'needle', of: body.piece.name, n: live - kept.last - kept.side.middle - kept.side.after, after: kept.side.middle + kept.side.after },
    ];
    const cuffs = [one, two].map((d, i): SourceEdge => {
      const r = this.reserved.get(d) as Reserved;
      return { take: 'needle', of: d.piece.name, n: (arm[i] as number) - r.first - r.last, after: r.first };
    });
    const start = parts.map((_, i): Source => (arms[i] ? cuffs : halves)[Math.floor(i / 2)] as SourceEdge);
    const wrong = parts.findIndex((p, i) => p.n !== start[i]?.n);
    if (wrong >= 0) {
      this.report('error', 'assembled', `réunion du corps et des manches : ${parts[wrong]?.n} mailles annoncées pour « ${parts[wrong]?.name} », la lecture en donne ${start[wrong]?.n}`);
      return true;
    }
    const d = this.from(start, true, this.doneOf(body));
    if (!this.drafts.some((x) => x !== d && x.piece.name === w.name)) d.piece.name = w.name;
    d.spans.push({ block: { row: parts.flatMap(({ n }, i): Item[] => (i < parts.length - 1 ? [{ st: 'k', n }, { st: 'pm' }] : [{ st: 'k', n }])) } });
    d.next++;
    this.united = { draft: d, parts: parts.map((p) => p.name), body, sleeves: [one, two] };
    this.report('warning', 'joined', `« ${d.piece.name} » réunit ${start.map((x) => `${x.n} m. de « ${'of' in x ? x.of : ''} »`).join(', ')}`);
    const said = /[–—-]\s*(\d+)\s*(?:sts|m)\b/i.exec(raw)?.[1];
    if (said !== undefined) this.checkCount(`(${said} ${this.lang === 'fr' ? 'm.' : 'sts'})`);
    return true;
  }

  /** Une seule manche decrite : l'autre est la meme. */
  private secondSleeve(from: Draft): Draft {
    const now = this.drafts.length;
    const d = this.draft(`${from.piece.name} (2)`);
    d.castOn = true;
    d.piece = { ...structuredClone(from.piece), name: d.piece.name };
    d.spans = structuredClone(from.spans);
    d.next = from.next;
    this.sameYarns(from, d);
    this.reserved.set(d, this.reserved.get(from) as Reserved);
    if (this.drafts.length > now) this.report('warning', 'copied', `« ${d.piece.name} » : copie de « ${from.piece.name} »`);
    return d;
  }

  /** « Weave underarm sts tog where they meet. » : a chaque bras, les mailles du corps face a celles de la manche. */
  private underarms(s: string): boolean {
    const { united: whole } = this;
    if (!this.yk.weave.test(s) || !whole) return false;
    const { body, sleeves } = whole;
    const kept = this.reserved.get(body) as Required<Reserved>;
    const live = this.liveOf(body) ?? 0;
    const take = (d: Draft, n: number, after: number): SourceEdge => ({ take: 'needle', of: d.piece.name, n, ...(after > 0 ? { after } : {}) });
    // du corps, autour d'un bras : la fin d'une moitie, puis le debut de l'autre ; la manche commence contre la premiere
    const arms: [SourceEdge, SourceEdge][] = [
      [take(body, kept.side.before, kept.side.middle - kept.side.before), take(body, kept.side.after, kept.side.middle)],
      [take(body, kept.last, live - kept.last), take(body, kept.first, 0)],
    ];
    const joins = arms.flatMap(([end, begin], i): Join[] => {
      const d = sleeves[this.firstArm(whole.parts) ? 1 - i : i] as Draft;
      const r = this.reserved.get(d) as Reserved;
      return [{ join: 'graft', a: end, b: take(d, r.first, 0) }, { join: 'graft', a: begin, b: take(d, r.last, (this.liveOf(d) ?? 0) - r.last) }];
    });
    if (joins.some((j) => j.a.n !== j.b.n)) return this.lost(s);
    this.joins.push(...joins);
    this.report('warning', 'seam', `dessous de bras greffés : ${arms.map((x) => x[0].n + x[1].n).join(' et ')} mailles du corps à celles de « ${sleeves.map((d) => d.piece.name).join(' » et « ')} »`);
    return true;
  }

  /** Vrai si le tour de l'empiecement commence par une manche. */
  private firstArm(parts: readonly string[]): boolean {
    return this.yk.sleeve.test(parts[0] ?? '');
  }

  // ----- Rangs raccourcis du dos -----

  /** « Tie marker on each side of center 17 sts on Back section. » */
  private centre(s: string): boolean {
    const m = this.yk.centre.exec(s);
    const d = this.current();
    if (!m || this.united?.draft !== d) return false;
    const live = this.live();
    const k = this.united.parts.findIndex((p) => this.yk.back.test(p));
    const marks = [0, ...[...this.knit(d).markers].sort((a, b) => a - b), live ?? 0];
    const [lo, hi] = [marks[k], marks[k + 1]];
    const n = Number(m[1]);
    if (live === undefined || marks.length !== 5 || lo === undefined || hi === undefined || (hi - lo - n) % 2 !== 0) return this.lost(s);
    const from = lo + (hi - lo - n) / 2;
    this.short = { draft: d, from, to: from + n, at: 0 };
    return true;
  }

  /** « Next row (RS): … K to 6 sts after marker, wrap and turn. (WS) P to 6 sts after… » */
  private shortRows(raw: string): boolean {
    const { yk: w, short } = this;
    if (!short || short.draft !== this.current()) return false;
    if (w.toEnd.test(raw)) {
      this.add([{ row: [{ st: 'k', until: 0 }] }]);
      this.short = undefined;
      this.checkCount(raw);
      return true;
    }
    const turns = raw.replace(/^[^(:]*(?=\()/, '').split(w.sides).filter((x) => x.trim() !== '');
    const read = turns.map((x) => ({ wrong: w.wrong.test(x), past: w.past.exec(x), turn: w.turn.test(x) }));
    if (read.length === 0 || read.some((x) => !x.past || !x.turn)) return false;
    for (const x of read) {
      const n = Number(x.past?.[1]);
      const goal = x.wrong ? short.from - n : short.to + n;
      const count = x.wrong ? short.at - goal : goal - short.at;
      if (count < 1) return this.lost(raw);
      this.add([{ row: [{ st: x.wrong ? 'p' : 'k', n: count }], turn: true }]);
      short.at = goal;
    }
    if (!short.told && read.some((x) => w.wrapped.test(x.past?.[2] as string))) {
      short.told = true;
      this.report('warning', 'short-rows', 'rangs raccourcis du dos : « après la maille enroulée » compté, comme les premiers, depuis les mailles du milieu');
    }
    return true;
  }
}
