// Pull de haut en bas commence a plat : marqueurs poses au premier rang, encolure fermee par des mailles montees, manches
// laissees de cote entre deux marqueurs, puis reprises avec des mailles relevees sous le bras.

import { isItemRepeat } from '../model/pattern.ts';
import type { Item, Row, Source } from '../model/pattern.ts';
import type { Lang } from './lexicon.ts';
import type { Collar } from './prose_collar.ts';
import type { Split } from './prose_raglan.ts';
import { ProseSplit } from './prose_split.ts';
import type { Draft } from './read.ts';

interface Words {
  /** Rang de pose des marqueurs : (1) endroit ou envers, (2) les points. */
  marking: RegExp;
  purl: RegExp;
  next: string;
  /** Encolure fermee : (1) mailles montees. */
  across: RegExp;
  /** Rang qui separe les manches : (1) mailles montees sous chaque bras. */
  apart: RegExp;
  /** Mailles annoncees : (1) par manche, (2) pour le corps. */
  told: RegExp;
  /** « Transfer the sts of one sleeve that is being held… » : les mailles sont reprises par la phrase suivante. */
  held: RegExp;
  /** (1) mailles relevees avant les mailles de la manche, (2) apres. */
  around: RegExp;
  /** (1) rang de diminutions decrit. */
  taper: RegExp;
  /** (1) tous les n rangs, (2) fois. */
  every: RegExp;
  other: RegExp;
  /** Bordure d'encolure commencee au bord droit de la manche gauche. */
  fromSleeve: RegExp;
  /** Repetition jusqu'au dernier marqueur : (1) avant « * », (2) le groupe. */
  toLast: RegExp;
  slip: RegExp;
  times: string;
  forms: [RegExp, string][];
  yoke: string;
  body: string;
}

const S = String.raw`(?:sts?|stitch(?:es)?)`;
const RND = String.raw`(?:rows?|rounds?|rnds?)`;
const CO = String.raw`(?:co|cast\s+on)`;
const MARK = String.raw`(?:m|marker)\b`;
const MA = String.raw`m(?:ailles?)?(?!\p{L})\.?`;

const TOP: Record<Lang, Words> = {
  en: {
    marking: new RegExp(String.raw`^(knit|purl|k|p)\s+(?:1|one|next)\s+${RND}\s*,?\s+(?:while\s+)?placing\s+markers\s+as\s+follows\s*:\s*(.+)$`, 'is'),
    purl: /^p/i,
    next: 'Next row: ',
    across: new RegExp(String.raw`^${CO}\s+(\d+)\s+${S}\s+(?:on|onto)\s+(?:your\s+|the\s+)?right[\s-]+(?:hand\s+)?needle\b.*\bjoin\b[^.]*\b(?:rounds?|rnds?)\b`, 'is'),
    apart: new RegExp(String.raw`\*\s*k(?:nit)?\s+to\s+(?:the\s+)?(?:next\s+)?${MARK}.*?\b(?:transfer|place|slip|put)\s+(?:all\s+)?(?:the\s+)?(?:next\s+|sleeve\s+)?${S}\s+to\s+(?:the\s+)?next\s+${MARK}\s+(?:on|onto|to)\b.*?\b(?:yarn|holder)\b.*?\b${CO}\s+(\d+)\b.*?\brep(?:eat)?\s+from\s+\*(?:\s+(?:once(?:\s+more)?|1\s+more\s+time))?\s*[.,;]\s*k(?:nit)?\s+to\s+(?:the\s+)?end\b`, 'is'),
    told: new RegExp(String.raw`^sleeve\s+${S}\s+count\s*:?\s*(\d+)\b.*?\bbody\s+${S}\s+count\s*:?\s*(\d+)\b`, 'is'),
    held: new RegExp(String.raw`^(?:transfer|place|slip|put|return)\s+(?:the\s+)?(?:held\s+)?${S}\s+(?:of|for|from)\s+(?:one|the\s+first|a)\s+sleeve\b(?!.*\d+\s+${S})`, 'i'),
    around: new RegExp(String.raw`\bpick\s+up\s+and\s+k(?:nit)?\s+(\d+)\s+${S}\b.*?\bk(?:nit)?\s+(?:across\s+)?(?:the\s+)?(?:held\s+)?sleeve\s+${S}\b.*?\bpick\s+up\s+and\s+k(?:nit)?\s+(\d+)\b`, 'is'),
    taper: new RegExp(String.raw`^work\s+(?:the\s+)?dec\w*\s+${RND}\s+as\s+follows\s*:\s*(.+?)\.?$`, 'is'),
    every: new RegExp(String.raw`^(?:then\s+)?dec\w*\s+every\s+(\d+)(?:st|nd|rd|th)\s+${RND}\s+(\d+)\s+times?\b`, 'i'),
    other: /^(?:repeat|rep|work)\s+(?:this\s+section|these\s+instructions|the\s+same)\s+for\s+(?:the\s+)?(?:other|second|2nd)\s+sleeve\b/i,
    fromSleeve: /\bbeg(?:in)?\w*\s+(?:at|on|from)\b[^.]*\bright\s+edge\s+of\s+(?:the\s+)?left\s+sleeve\b/i,
    toLast: /^([^*]*)\*(.*?)[\s,;]*\brep(?:eat)?\s+from\s+\*\s+to\s+(?:the\s+)?last\s+(?:m|marker)\b/is,
    slip: /\b(?:sm|slm|sl(?:ip)?\s+(?:the\s+)?m(?:arker)?)\b/gi,
    times: 'times',
    forms: [
      [/\bpick-up\b/gi, 'pick up'],
      [/\b(pick\s+up\s+and\s+k(?:nit)?)\s+(?:approximately|approx\.?|about)\s+(?=\d)/gi, '$1 '],
      [/^loosely\s+(?=bo\b|bind\s+off\b|cast\s+off\b)/i, ''],
      [/^(?:pm|place\s+(?:a\s+)?marker)\s*,\s*(?=cont\w*\b)/i, ''],
      [/^(?:cont\w*\s+)?(?:using|with|change\s+to)\s+(?:the\s+)?(?:smallest|smaller|middle|largest|larger)\s+(?:size\s+needles?|needles?(?:\s+sizes?)?)(?:\s+in\s+your\s+(?:right|left)\s+hand)?\s*(?:,\s*(?:and\s+)?|\s+and\s+)(?=(?:k|knit|work|p|purl)\b)/i, ''],
      [/\b(\d+)\s+x\s+(\d+)(?=\s+rib)/gi, '$1x$2'],
      [/^(?:switch|change)\s+to\s+(?:the\s+)?(?:us\s+)?(?:size\s+)?\d+(?:\.\d+)?(?:\s*mm)?\s+(?:\w+\s+)?needles?\s*(?:,\s*(?:and\s+)?|\s+and\s+)(?=(?:k|knit|work|p|purl)\b)/i, ''],
      [/^cont\w*\s+(?:to\s+knit|knitting)\s+(?:(?:the\s+)?(?:sweater\s+)?(?:body|sleeves?)\s+)?(?:in\s+(?:the\s+round|rnds?|rounds?)\s+)?(?=until\b)/i, 'Work even '],
    ],
    yoke: 'Yoke',
    body: 'Body',
  },
  fr: {
    marking: /^(tricote[rz]\s+1\s+rang\s+(?:end|env)\p{L}*\.?)\s+en\s+pla[çc]ant\s+(?:les|des)\s+(?:marqueurs|rep[èe]res)\s+(?:ainsi|comme\s+suit)\s*:\s*(.+)$/isu,
    purl: /\benv/i,
    next: 'Rang suivant : ',
    across: new RegExp(String.raw`^mont(?:er|ez)\s+(\d+)\s*${MA}\s+sur\s+l['’]aiguille\s+droite\b.*\b(?:joindre|joignez|ferme[rz])\b[^.]*\ben\s+rond\b`, 'isu'),
    apart: new RegExp(String.raw`\*\s*(?:tricote[rz]|end\p{L}*)\s+jusqu['’]au\s+(?:prochain\s+)?(?:marqueur|rep[èe]re)\b.*?\b(?:gliss(?:er|ez)|mett(?:re|ez)|place[rz])\s+(?:toutes\s+)?les\s+${MA}\s+jusqu['’]au\s+(?:prochain\s+)?(?:marqueur|rep[èe]re)\b(?:\s+suivant)?.*?\bmont(?:er|ez)\s+(\d+)\s*${MA}.*?\br[ée]p[ée]t(?:er|ez)\s+(?:de|depuis)\s+\*(?:\s+(?:encore\s+)?(?:une|1)\s+fois)?\s*[.,;]\s*(?:tricote[rz]|end\p{L}*)\s+jusqu['’][àa]\s+la\s+fin\b`, 'isu'),
    told: new RegExp(String.raw`^manches?\s*:\s*(\d+)\s*${MA}.*?\bcorps\s*:\s*(\d+)\s*${MA}`, 'isu'),
    held: new RegExp(String.raw`^(?:repren(?:dre|ez)|remett(?:re|ez))\s+les\s+${MA}\s+(?:en\s+attente\s+)?d['’]une\s+manche\b(?!.*\d+\s*${MA})`, 'iu'),
    around: new RegExp(String.raw`\brelev(?:er|ez)\s+(\d+)\s*${MA}.*?\btricote[rz]\s+les\s+${MA}\s+de\s+la\s+manche\b.*?\brelev(?:er|ez)\s+(?:encore\s+)?(\d+)\s*${MA}`, 'isu'),
    taper: /^tricote[rz]\s+(?:les\s+(?:tours|rangs)|le\s+(?:tour|rang))\s+de\s+diminutions?\s+(?:ainsi|comme\s+suit)\s*:\s*(.+?)\.?$/is,
    every: /^(?:puis\s+)?diminue[rz]\s+(?:ainsi\s+)?tous\s+les\s+(\d+)\s+(?:rangs|tours)\s+(\d+)\s+fois\b/i,
    other: /^(?:r[ée]p[ée]t(?:er|ez)|tricote[rz]|fai(?:re|tes))\s+(?:cette\s+partie|de\s+m[êe]me|la\s+m[êe]me\s+chose)\s+pour\s+l['’]autre\s+manche\b/i,
    fromSleeve: /\bbord\s+droit\s+de\s+la\s+manche\s+gauche\b/i,
    toLast: /^([^*]*)\*(.*?)[\s,;*]*\br[ée]p[ée]t(?:er|ez)\s+(?:de|depuis)\s+\*\s+jusqu['’]au\s+dernier\s+(?:marqueur|rep[èe]re)\b/is,
    slip: /\bgm\b|\bgliss(?:er|ez)\s+(?:le\s+|1\s+)?(?:marqueur|rep[èe]re)(?!\p{L})/giu,
    times: 'fois',
    forms: [],
    yoke: 'Empiècement',
    body: 'Corps',
  },
};

export abstract class ProseTopDown extends ProseSplit {
  /** Mailles relevees de part et d'autre de la premiere manche. */
  protected under: { begin: number; end: number } | undefined;

  private get top(): Words {
    return TOP[this.lang];
  }

  /** Paragraphe lu d'un seul tenant ; faux si ce n'en est pas un. */
  protected override opened(s: string): boolean {
    return this.markingRow(s) || this.closedNeck(s) || this.atMarkers(s) || this.told(s) || super.opened(s);
  }

  /** Phrase ramenee a une tournure deja lue. */
  protected formed(s: string): string {
    return this.top.forms.reduce((t, [re, to]) => t.replace(re, to), s);
  }

  protected override shapeStep(s: string): boolean {
    return this.sleeveAround(s) || this.taperTold(s) || this.taperEvery(s) || this.otherSleeve(s) || super.shapeStep(s);
  }

  /** « repeat from * to last marker » : le nombre de fois, d'apres les marqueurs poses. */
  protected override toLastMarker(told: string): string {
    const raw = super.toLastMarker(told);
    const { top } = this;
    const m = top.toLast.exec(raw);
    if (!m) return raw;
    const slipped = (x: string | undefined): number => [...(x ?? '').matchAll(top.slip)].length;
    const times = (this.knit(this.current()).markers.length - slipped(m[1])) / slipped(m[2]);
    return Number.isInteger(times) && times > 1 ? `${m[1] as string}[${m[2] as string}] ${times} ${top.times}${raw.slice(m[0].length)}` : raw;
  }

  // ----- Empiecement -----

  /** « Purl 1 row placing markers…: p1, pm, p4… » : premier rang, sur l'envers s'il est tricote a l'envers. */
  private markingRow(s: string): boolean {
    const { top } = this;
    const m = top.marking.exec(s);
    if (!m) return false;
    const { piece, spans } = this.current();
    if (piece.name === '') piece.name = top.yoke;
    if (top.purl.test((m[1] as string).replace(/^tricote[rz]\s+1\s+rang\s+/i, '')) && spans.length === 0 && piece.construction === 'flat' && piece.firstSide === undefined) {
      piece.firstSide = 'WS';
      this.report('warning', 'first-side', `« ${piece.name} » commence par un rang envers, comme son premier rang le demande`);
    }
    this.row(`${top.next}${(m[2] as string).replace(/(?<=\d)\s+(?=pm\b)/gi, ', ')}`); // « p 7 pm »
    return true;
  }

  /** « CO 6 stitches on your right needle… Join… for knitting in round. – 80 sts » */
  private closedNeck(s: string): boolean {
    const { top } = this;
    const m = top.across.exec(s);
    const parent = this.current();
    const live = m ? this.live() : undefined;
    if (!m || live === undefined || parent.spans.length === 0 || parent.piece.construction !== 'flat') return false;
    const n = Number(m[1]);
    const d = this.from([{ take: 'needle', of: parent.piece.name, n: live }, { take: 'new', n }], true, this.done());
    if (d.piece.name === '' || d.piece.name.startsWith(parent.piece.name)) d.piece.name = top.body;
    this.report('warning', 'joined', `« ${d.piece.name} » : les ${live} mailles de « ${parent.piece.name} » et ${n} mailles montées, en rond ; le tour commence après elles`);
    this.checkCount(s);
    return true;
  }

  /** « *Knit to marker. … transfer all sts to next marker onto… scrap yarn. CO 4…; repeat from *. Knit to end of round. » */
  private atMarkers(s: string): boolean {
    const m = this.top.apart.exec(s);
    if (!m) return false;
    const d = this.current();
    const live = this.live();
    const marks = live === undefined ? [] : [...this.knit(d).markers].filter((x) => x > 0 && x < live).sort((a, b) => a - b);
    const [a, b, c, e] = marks;
    if (d.piece.construction !== 'round' || a === undefined || b === undefined || c === undefined || e === undefined || marks.length !== 4) return this.lost(s);
    const cast = Number(m[1]);
    const off = (n: number): Item[] => [{ st: 'rm' }, { st: 'hold', n }, { st: 'rm' }, { st: 'co', n: cast }];
    this.add([{ row: [{ st: 'k', n: a }, ...off(b - a), { st: 'k', n: c - b }, ...off(e - c), { st: 'k', until: 0 }] }]);
    this.sleevesOff = { draft: d, row: this.unfoldedRows(d), held: [b - a, e - c], cast: [cast, cast], yarn: this.yarnNow() };
    return true;
  }

  /** « Sleeve st count 45 per sleeve. Body st count 164. » */
  private told(s: string): boolean {
    const m = this.top.told.exec(s);
    const { sleevesOff: split } = this;
    if (!m || !split) return false;
    const [sleeve, body] = [Number(m[1]), Number(m[2])];
    if (split.held.some((n) => n !== sleeve)) this.report('error', 'count-check', `le patron annonce ${sleeve} mailles par manche, la lecture en donne ${split.held.join(' et ')}`);
    const live = this.liveOf(split.draft);
    if (live !== undefined && live !== body) this.report('error', 'count-check', `le patron annonce ${body} mailles pour le corps, la lecture en donne ${live}`);
    return true;
  }

  // ----- Manches -----

  /** « …at center of underarm, pick up and knit 4 sts, knit the sleeve sts, … pick up and knit 4 more sts ». */
  private sleeveAround(s: string): boolean {
    const { top, sleevesOff: split } = this;
    if (split && top.held.test(s)) return true;
    const m = top.around.exec(s);
    if (!m || !split) return false;
    this.startSleeve(split, Number(m[1]), Number(m[2]));
    return true;
  }

  /** Premiere manche : `begin` mailles relevees, celles en attente, `end` relevees. */
  protected startSleeve(split: Split, begin: number, end: number): void {
    this.under = { begin, end };
    const start = (): void => {
      this.from(this.sleeveSources(split, 0, begin, end), true, 0);
    };
    if (split.yarn === undefined) start();
    else this.inYarn(split.yarn, start);
    this.report('warning', 'held', `« ${this.current().piece.name} » part de ${split.held[0] as number} mailles en attente de « ${split.draft.piece.name} » et de ${begin + end} relevées sous le bras`);
  }

  /** « Work the decrease rounds as follows: K1, ssk… » : decrit, pas encore tricote. */
  private taperTold(s: string): boolean {
    const m = this.top.taper.exec(s);
    if (!m) return false;
    const at = this.diagnostics.length;
    const { items } = this.body(m[1] as string);
    if (this.diagnostics.splice(at).some((x) => x.severity === 'error')) return this.lost(s);
    this.taperRow = { row: items };
    return true;
  }

  /** « Then Decrease every 8th row 4 times. – 39 sts. » */
  private taperEvery(s: string): boolean {
    const m = this.top.every.exec(s);
    const { taperRow } = this;
    if (!m || !taperRow || this.current().piece.construction !== 'round') return false;
    const [every, times] = [Number(m[1]), Number(m[2])];
    const plain: Row = { row: [{ st: 'k', until: 0 }] };
    this.add(structuredClone(Array.from({ length: times }, () => [...Array.from({ length: every - 1 }, () => plain), taperRow]).flat()));
    this.checkCount(s);
    return true;
  }

  /** « Repeat this section for other sleeve. » : copie de la premiere, sur les autres mailles en attente. */
  private otherSleeve(s: string): boolean {
    return this.top.other.test(s) && (this.copySleeve() || this.lost(s));
  }

  /** L'autre manche, sur les autres mailles en attente ; faux si la piece en cours n'est pas la premiere. */
  protected copySleeve(): boolean {
    const { sleevesOff: split, under } = this;
    const from = this.current();
    if (!split || !under || from.piece.start === undefined || split.held.length < 2) return false;
    const d = this.draft(`${from.piece.name} (2)`);
    d.castOn = true;
    d.piece = { ...structuredClone(from.piece), name: d.piece.name, start: this.sleeveSources(split, 1, under.begin, under.end) };
    d.spans = structuredClone(from.spans);
    d.next = from.next;
    this.sameYarns(from, d);
    this.closed = true;
    this.report('warning', 'copied', `« ${d.piece.name} » : copie de « ${from.piece.name} »`);
    return true;
  }

  // ----- Encolure -----

  /** Mailles avant chaque marqueur pose au premier rang. */
  protected firstMarkers(d: Draft): number[] {
    const [first] = this.rowsIn(d);
    let done = 0;
    const out: number[] = [];
    for (const i of first?.row ?? []) {
      if (isItemRepeat(i) || i.until !== undefined) break;
      if (i.st === 'pm') out.push(done);
      else done += i.n ?? 1;
    }
    return out;
  }

  /** Bordure relevee en une fois tout autour : le montage et les mailles montees une a une, le reste sur les deux bords. */
  protected override collarStart(c: Collar): Source[] | undefined {
    const known = super.collarStart(c);
    const open = known || c.parts.length !== 1 ? undefined : this.openTop();
    if (!open) return known;
    const left = (c.parts[0] as Collar['parts'][number]).n - open.back - open.front;
    const all = left < 2 ? undefined : this.aroundTop(open, Math.ceil(left / 2), Math.floor(left / 2));
    const [cast, ...more] = all ?? [];
    if (!all || cast?.take !== 'bottom-edge' || !this.top.fromSleeve.test(c.phrase ?? '')) return all;
    // la manche gauche est au bout du montage : la derniere partie de l'empiecement, et le devant s'il y a deja une maille
    const sleeve = this.firstMarkers(open.top)[2];
    return sleeve === undefined ? all : [{ ...cast, n: cast.n - sleeve, after: sleeve }, ...more, { ...cast, n: sleeve }];
  }
}
