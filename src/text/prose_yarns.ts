// Fils d'un patron publie : « With CB, knit », « Change to MC. ». Le fil vaut pour tous les rangs qui suivent, jusqu'au
// suivant ; des rangs repetes (« Rep rows 1-20 ») reprennent leurs fils et leur motif, que « work even » continue. Chaque piece
// tient donc une suite de passages, appliquee a ses rangs a la fin de la lecture.

import { isItemRepeat } from '../model/pattern.ts';
import type { Item, Row, RowBlock, Side, Yarn } from '../model/pattern.ts';
import { ProseRows } from './prose_rows.ts';
import type { Diagnostic } from '../model/diagnostics.ts';
import { PALETTE, YARNS } from './prose_yarns_lexicon.ts';
import type { Draft } from './read.ts';
import { foldRows, unfoldRows } from './row_tools.ts';

/** Rangs ecrits d'avance pour un motif qui ne se repete pas des son premier rang : plus qu'une piece n'en compte. */
export const LONG = 600;

/** « Rep last rnd until… » : un seul rang, qui prend le fil nouveau. */
const ONE_ROW = /^(?:rep(?:eat)?\s+(?:the\s+)?last\s+(?:row|rnd|round)|r[ée]p[ée]t(?:er|ez)\s+le\s+dernier\s+(?:rang|tour))\b/i;

const COLOUR_NOTE = 'couleurs choisies par l\'outil pour les fils du patron : ';

/** Remarque sur les couleurs choisies par l'outil, sans les fils que l'utilisateur a teints ; rien s'il n'en reste pas. */
export function colourNote(d: Diagnostic, dyes: Readonly<Record<string, string>>): Diagnostic[] {
  if (d.code !== 'yarn-colour') return [d];
  const left = d.message.slice(COLOUR_NOTE.length).split(', ').filter((k) => !(k in dyes));
  return left.length > 0 ? [{ ...d, message: COLOUR_NOTE + left.join(', ') }] : [];
}

/** A partir du rang `at` (compte depuis le montage) : ces rangs, repris l'un apres l'autre. */
interface Stretch {
  at: number;
  unit: readonly { yarn: string | undefined; row?: Item[] }[];
}

/** Rang tout a l'endroit ou tout a l'envers : il se tricote sur n'importe quel nombre de mailles. */
const plain = (r: Row): boolean => {
  const [only] = r.row;
  return r.row.length === 1 && only !== undefined && !isItemRepeat(only) && only.until === 0 && (only.st === 'k' || only.st === 'p');
};

export abstract class ProseYarns extends ProseRows {
  private readonly yarnRuns = new Map<Draft, Stretch[]>();
  /** Fil de la phrase en cours de lecture. */
  protected changing: string | undefined;
  private readonly continued = new Set<Draft>();

  /** Couleurs des fils que le patron montre. */
  private readonly tints = new Map<string, Yarn>();

  protected tint(key: string, color: string, name?: string): void {
    this.tints.set(key, { color, ...(name === undefined ? {} : { name }) });
  }

  // ----- Passages -----

  private startRun(d: Draft, s: Stretch): void {
    this.yarnRuns.set(d, [...(this.yarnRuns.get(d) ?? []), s]);
  }

  /** Passage ou tombe le rang `at` ; une piece qui part d'une autre en continue les rangs. */
  private runAt(d: Draft, at: number, end = Number.POSITIVE_INFINITY): Stretch | undefined {
    let best: Stretch | undefined;
    for (const s of this.yarnRuns.get(d) ?? []) if (s.at <= at && s.at <= end && s.at >= (best?.at ?? 0)) best = s;
    if (best) return best;
    const [source, other] = d.piece.start ?? [];
    const parent = source && !other && 'of' in source && (source.take === 'needle' || source.take === 'held') ? this.drafts.find((x) => x.piece.name === source.of) : undefined;
    return parent && parent !== d ? this.runAt(parent, at, this.offset.get(d) ?? this.doneOf(parent)) : undefined;
  }

  protected yarnAt(d: Draft, at: number): string | undefined {
    const s = this.runAt(d, at);
    return s?.unit[(at - s.at) % s.unit.length]?.yarn;
  }

  /** Fil du prochain rang, si le patron l'a dit. */
  protected yarnNow(): string | undefined {
    return this.yarnAt(this.current(), Math.max(0, this.done() - 1));
  }

  /** Les memes passages pour une piece qui vient de reprendre les rangs d'une autre. */
  protected sameYarns(from: Draft, to: Draft): void {
    const all = this.yarnRuns.get(from);
    if (all) this.yarnRuns.set(to, all.filter((s) => s.at <= this.doneOf(to)));
  }

  /** Rangs a venir d'un motif repete, endroit et envers seulement : le rang `i` apres ceux deja tricotes. */
  protected cycle(): ((i: number) => Row) | undefined {
    const d = this.current();
    const from = this.done();
    const s = this.runAt(d, from);
    if (!s || s.unit.length < 2 || s.unit.some((x) => x.row === undefined)) return undefined;
    if (!this.continued.has(d)) {
      this.continued.add(d);
      this.report('warning', 'pattern-on', `« ${d.piece.name} » : le motif ${s.unit.length >= LONG ? '' : `des ${s.unit.length} rangs répétés `}continue`);
    }
    return (i) => ({ row: structuredClone(s.unit[(from + i - s.at) % s.unit.length]?.row ?? []) });
  }

  /** Vrai si des rangs repetes continuent. */
  protected repeating(): boolean {
    const s = this.runAt(this.current(), this.done());
    return s !== undefined && s.unit.length > 1 && s.unit.every((x) => x.row !== undefined);
  }

  /**
   * La piece en cours prend, a partir du prochain rang, le motif repete d'une autre ; `range` : ses rangs, tels que le patron les
   * nomme. Rend le nombre de rangs du motif, undefined si `from` n'en a pas ou si ce ne sont pas ceux-la.
   */
  protected followPattern(from: Draft, range?: [number, number]): number | undefined {
    const d = this.current();
    const s = (this.yarnRuns.get(from) ?? []).find((x) => x.unit.length > 1 && x.unit.every((r) => r.row !== undefined));
    if (!s || (range && (range[0] !== 1 || range[1] !== s.unit.length))) return undefined;
    const right = (from.piece.firstSide !== 'WS') === ((s.at - (this.offset.get(from) ?? 0)) % 2 === 0);
    if (from.piece.construction === 'flat') this.startsBack(['1'], right ? 'RS' : 'WS');
    this.startRun(d, { at: this.done(), unit: s.unit });
    return s.unit.length;
  }

  /** Ces rangs, l'un apres l'autre, a partir du prochain ; le fil reste. */
  protected followRows(unit: readonly Item[][], yarns: readonly (string | undefined)[] = []): void {
    const d = this.current();
    const at = this.done();
    const now = this.runAt(d, at);
    const yarn = now?.at === at ? now.unit[0]?.yarn : this.yarnAt(d, Math.max(0, at - 1)); // le fil vient peut-etre de changer
    this.continued.add(d);
    this.startRun(d, { at, unit: unit.map((row, i) => ({ yarn: yarns[i] ?? yarn, row })) });
  }

  /** Remplace des rangs d'une piece, comptes depuis 0 ; les repetitions sont refaites. */
  protected replaceRows(d: Draft, changed: ReadonlyMap<number, Row>): void {
    this.dye(d);
    let at = 0;
    d.spans = d.spans.flatMap((span) => {
      const rows = unfoldRows([span.block]);
      const start = at;
      at += rows.length;
      if (![...changed.keys()].some((k) => k >= start && k < at)) return [span];
      const fresh = rows.map((r, i) => {
        const c = changed.get(start + i);
        return c ? { ...c, ...(r.yarn === undefined ? {} : { yarn: r.yarn }) } : r;
      });
      return foldRows(fresh).map((block) => ({ block }));
    });
  }

  /** Des rangs nouveaux, hors du motif repete : le fil reste, le motif s'arrete. */
  private leave(d: Draft, at: number): void {
    const s = this.runAt(d, at);
    if (s && s.unit.length > 1) this.startRun(d, { at, unit: [{ yarn: this.yarnAt(d, Math.max(0, at - 1)) }] });
  }

  /** Des rangs viennent d'etre repetes : leur suite de fils et de points. */
  private repeated(d: Draft, was: RowBlock | undefined): void {
    const last = d.spans[d.spans.length - 1]?.block;
    if (!last || last === was || !('repeat' in last)) return;
    const unit = unfoldRows(last.repeat);
    const at = this.doneOf(d) - unfoldRows([last]).length;
    const flat = unit.length > 1 && unit.every(plain);
    this.yarnRuns.set(d, (this.yarnRuns.get(d) ?? []).filter((s) => s.at < at));
    this.startRun(d, { at, unit: unit.map((r) => ({ yarn: r.yarn, ...(flat ? { row: r.row } : {}) })) });
  }

  // ----- Lecture -----

  private yarnKey(m: RegExpExecArray, at: number): string {
    const y = YARNS[this.lang];
    const [one, main, mainKey, , other] = m.slice(at, at + 5);
    if (one !== undefined) return one;
    if (main !== undefined) return mainKey ?? y.main;
    return other === undefined || /^\d$/.test(other) ? `${y.contrast}${other ?? ''}` : other;
  }

  /** Les lettres d'un fil sont en capitales, ce que les expressions sans casse ne verifient pas. */
  private inCapitals(m: RegExpExecArray | null, at: number): m is RegExpExecArray {
    return m !== null && [m[at], m[at + 2], m[at + 4]].every((x) => x === undefined || x === x.toUpperCase());
  }

  /** « With CB, knit » : le fil et la suite. */
  protected yarnHead(s: string): { yarn: string; rest: string } | undefined {
    const y = YARNS[this.lang];
    const facing = y.facing.exec(s);
    const m = y.head.exec(facing ? `${y.prefix}${s.slice(facing[0].length)}` : s);
    if (!this.inCapitals(m, 1)) return undefined;
    const rest = (m[6] as string).trim();
    // « With A and B held together » : deux fils ensemble, non lus
    if (this.inCapitals(y.head.exec(`${y.prefix}${rest}`), 1)) return undefined;
    return { yarn: this.yarnKey(m, 1), rest: facing && rest !== '' ? `${facing[1] as string}, ${rest}` : rest };
  }

  /** Fil d'un rang : « Row 1 (RS): With CB, knit. », « Row 1, with CB: Knit. » ; rend le rang sans lui. */
  protected rowYarn(raw: string): { yarn: string; rest: string } | undefined {
    const colon = raw.indexOf(':');
    if (colon < 0) return undefined;
    const body = this.yarnHead(raw.slice(colon + 1).trim());
    if (body) return body.rest === '' ? undefined : { yarn: body.yarn, rest: `${raw.slice(0, colon)}: ${body.rest}` };
    const cut = /^(.*?\d.*?|.*?)[\s,]+((?:with|using|in|avec|en)\s+[^,:]*)$/i.exec(raw.slice(0, colon).trim());
    const head = cut && this.yarnHead(cut[2] as string);
    return cut && head && head.rest === '' ? { yarn: head.yarn, rest: `${cut[1] as string}: ${raw.slice(colon + 1).trim()}` } : undefined;
  }

  /** Lit une phrase ou un rang tricote avec `yarn` ; ce fil reste pour la suite. */
  protected inYarn(yarn: string, read: () => void): void {
    const was = this.current();
    const at = this.done();
    const before = this.changing;
    const known = new Set(this.yarnRuns.get(was));
    this.changing = yarn;
    read();
    this.changing = before;
    const d = this.current();
    const start = this.offset.get(d) ?? 0;
    const from = d === was ? at : start;
    const mine = (this.yarnRuns.get(d) ?? []).filter((s) => s.at === from && s.unit.length > 1 && s.unit.every((r) => r.row !== undefined && r.yarn === s.unit[0]?.yarn));
    this.startRun(d, { at: from, unit: [{ yarn }] });
    // un motif annonce par cette phrase continue, avec ce fil
    const last = mine[mine.length - 1];
    if (last && !known.has(last)) this.startRun(d, { at: from, unit: last.unit.map((r) => ({ ...r, yarn })) });
    const { castOn } = d.piece;
    if (castOn && from === start && castOn.n > 0) castOn.yarn ??= yarn;
  }

  /** Phrase qui change de fil, puis `read` pour le reste ; faux si elle n'en change pas. */
  protected yarnStep(s: string, read: (rest: string) => void): boolean {
    const y = YARNS[this.lang];
    const cut = y.cut.exec(s);
    if (this.inCapitals(cut, 1)) {
      const rest = (cut[6] as string).trim();
      if (rest !== '') read(rest);
      return true;
    }
    const head = this.yarnHead(s);
    const tail = head || this.p.castOn.test(s) ? null : y.tail.exec(s);
    const step = head ?? (this.inCapitals(tail, 2) ? { yarn: this.yarnKey(tail, 2), rest: `${tail[1] as string}.` } : undefined);
    if (!step) return false;
    const rest = step.rest.charAt(0).toUpperCase() + step.rest.slice(1);
    if (this.re.rep.test(rest) && !ONE_ROW.test(rest)) {
      this.report('error', 'unparsed-line', `à traduire : « ${this.original ?? s} »`); // les rangs repris ont leurs fils
      return true;
    }
    this.inYarn(step.yarn, () => {
      if (rest !== '') read(rest);
    });
    return true;
  }

  override castOnLine(m: RegExpExecArray): void {
    super.castOnLine(m);
    const d = this.current();
    const { castOn } = d.piece;
    if (!castOn) return;
    // « in Twisted Rib », « with RS facing » ne sont pas des fils
    const said = /\b((?:with|using|in|avec|en)\s+(?:(?!\b(?:with|using|in|avec|en)\b)[^,.;()])*)/gi;
    const yarn = [...(m[2] as string).matchAll(said)].map((x) => this.yarnHead((x[1] as string).trim())).find((x) => x?.rest === '')?.yarn;
    delete castOn.yarn;
    if (yarn === undefined) return;
    castOn.yarn = yarn;
    this.startRun(d, { at: this.offset.get(d) ?? 0, unit: [{ yarn }] });
  }

  override copiedYarn(row: Row): string | undefined {
    this.dye(this.current());
    return this.changing ?? row.yarn;
  }

  override addRows(...args: Parameters<ProseRows['addRows']>): void {
    const [, , ids, n, side, yarn] = args;
    const d = this.current();
    this.startsBack(ids, side);
    const at = this.done();
    // « Next row: … » modifie un rang du motif ; des rangs numerotes en commencent un autre
    if (ids.length > 0 || n > 1) this.leave(d, at);
    if (yarn !== undefined) this.startRun(d, { at, unit: [{ yarn }] });
    super.addRows(...args);
  }

  /** « K 9 rows. Row 1 (RS): … » : le premier rang de point mousse etait donc un rang envers. */
  private startsBack(ids: readonly string[], side: Side | undefined): void {
    const d = this.current();
    const { piece } = d;
    if (ids[0] !== '1' || side === undefined || piece.construction !== 'flat' || piece.firstSide !== undefined || !piece.castOn
      || this.backward.has(d) || d.spans.length === 0 || this.nextSide() === side) return;
    const [first] = unfoldRows(d.spans.map((x) => x.block));
    const garter = unfoldRows(d.spans.map((x) => x.block)).every((r) => plain(r) && JSON.stringify(r.row) === JSON.stringify(first?.row) && r.side === undefined);
    if (!garter) return;
    piece.firstSide = 'WS';
    this.report('warning', 'first-side', `« ${piece.name} » commence par un rang envers, pour que le rang 1 soit sur ${side === 'RS' ? 'l\'endroit' : 'l\'envers'}`);
  }

  protected override fabricRows(text: string, given: number | undefined): boolean {
    const d = this.current();
    const at = this.done();
    const read = super.fabricRows(text, given);
    if (read && this.doneOf(d) > at) this.leave(d, at);
    return read;
  }

  override repLine(m: RegExpExecArray): void {
    const d = this.current();
    this.dye(d);
    const was = d.spans[d.spans.length - 1]?.block;
    super.repLine(m);
    this.repeated(d, was);
  }

  // ----- Rangs teints -----

  /** Ecrit leur fil sur les rangs d'une piece ; une repetition dont les fils changent est depliee. */
  private dye(d: Draft): void {
    let at = this.offset.get(d) ?? 0;
    const seen = new Map<Row, string | undefined>();
    d.spans = d.spans.flatMap((span) => {
      const rows = unfoldRows([span.block]);
      const yarns = rows.map((r, i) => r.yarn ?? this.yarnAt(d, at + i));
      at += rows.length;
      if (yarns.every((y, i) => y === (rows[i] as Row).yarn)) return [span];
      const mine = new Map(seen);
      const alike = rows.every((r, i) => {
        if (mine.has(r)) return mine.get(r) === yarns[i];
        mine.set(r, yarns[i]);
        return true;
      });
      if (alike) {
        for (const [r, y] of mine) {
          seen.set(r, y);
          if (y !== undefined) r.yarn = y;
        }
        return [span];
      }
      const { firstLabel, lastLabel } = span;
      const blocks = foldRows(rows.map((r, i) => ({ ...structuredClone(r), ...(yarns[i] === undefined ? {} : { yarn: yarns[i] }) })));
      return blocks.map((block, i) => ({ block, ...(i === 0 && firstLabel !== undefined ? { firstLabel } : {}),
        ...(i === blocks.length - 1 && lastLabel !== undefined ? { lastLabel } : {}) }));
    });
  }

  /** Fils de toutes les pieces, et une couleur pour ceux que le patron nomme sans la dire. */
  protected dyeAll(): void {
    for (const d of this.drafts) {
      this.dye(d);
      const rows = unfoldRows(d.spans.map((s) => s.block));
      const main = d.piece.yarn ?? d.piece.castOn?.yarn ?? rows[0]?.yarn;
      if (main === undefined || (d.piece.yarn === undefined && rows.some((r) => r.yarn === undefined))) continue;
      d.piece.yarn = main;
      for (const r of new Set(rows)) if (r.yarn === main) delete r.yarn;
      if (d.piece.castOn?.yarn === main) delete d.piece.castOn.yarn;
    }
    const used = new Set([...JSON.stringify(this.drafts.map((d) => [d.piece, d.spans])).matchAll(/"yarn":"([^"]+)"/g)].map((m) => m[1] as string));
    for (const k of used) if (this.tints.has(k)) this.yarns[k] ??= this.tints.get(k) as Yarn;
    const fresh = [...used].filter((k) => !(k in this.yarns)).sort();
    if (fresh.length === 0) return;
    for (const k of fresh) this.yarns[k] = { color: PALETTE[Object.keys(this.yarns).length % PALETTE.length] as string };
    this.report('warning', 'yarn-colour', COLOUR_NOTE + fresh.join(', '));
  }
}
