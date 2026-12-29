// Ecriture d'un patron en texte (francais ou anglais), sous la forme canonique que `readText` relit a
// l'identique. Les notes de rang (`note`) ne sont pas ecrites. Chaque morceau de texte garde le chemin de l'element
// du patron qu'il ecrit (`writeLines`), pour la selection partagee entre le texte et le diagramme.

import { onlyYarn, yarnsIn } from '../model/double.ts';
import type { Path } from '../model/path.ts';
import { isItemRepeat, isRepeat } from '../model/pattern.ts';
import type { Before, Item, Pattern, Piece, Row, RowBlock, Side, Source, StitchItem } from '../model/pattern.ts';
import { stitchText } from './lexicon.ts';
import type { Lang } from './lexicon.ts';
import { joinHead, sourceText } from './sources.ts';
import { findRepeats } from './repeats.ts';

export interface WriteOptions {
  /** Retrouver les repetitions des rangs ecrits maille par maille (« *2 m. end., 2 m. env.* »). */
  findRepeats?: boolean;
}

/** Morceau de texte et chemin (JSON) de l'element du patron le plus precis qu'il ecrit ; absent pour l'en-tete. */
export interface Segment {
  text: string;
  path?: Path;
}

const WORDS = {
  en: {
    row: 'Row', rows: 'Rows', rnd: 'Rnd', rnds: 'Rnds', side: { RS: 'RS', WS: 'WS' } as Record<Side, string>,
    in: 'in', times: (t: number) => `${t} times`, turn: 'turn', colon: ':',
    count: (n: number) => `(${n} ${n === 1 ? 'st' : 'sts'})`, range: (a: number, b: number) => `${a}-${b}`,
    repRows: (w: string, a: number, b: number, k: number) =>
      `Rep ${w.toLowerCase()} ${a}-${b} ${k === 1 ? 'once more' : `${k} more times`}.`,
    boAll: 'BO all sts.', hem: 'Folded hem: each st of this round is worked together with a cast-on st.', reversed: 'Work turned inside out: the other side is now the right side.',
    castOn: (n: number) => `CO ${n} ${n === 1 ? 'st' : 'sts'}`, join: ' and join in the round', cord: ', as i-cord',
    start: (round: boolean, cord: boolean) => (cord ? 'Start as i-cord: ' : round ? 'Start in the round: ' : 'Start: '), beside: 'Beside: ', between: '; ',
    cut: 'Steek cut at start of round.', intarsia: 'Colours worked in intarsia.', back: 'Colours worked in intarsia: in the round, work these rounds back and forth, joined at the start of the round.',
    double: (y: string, same: readonly string[]) => `Double knitting with ${y}: each stitch is a pair, one stitch per face, the back one in the other yarn${same.length === 0 ? '' : `; ${same.map((s) => `"${s}"`).join(' or ')}: both stitches in that yarn`}.`,
    mainYarn: (y: string) => `Main yarn: ${y}.`, yarn: 'Yarn',
  },
  fr: {
    row: 'Rang', rows: 'Rangs', rnd: 'Tour', rnds: 'Tours', side: { RS: 'end.', WS: 'env.' } as Record<Side, string>,
    in: 'en', times: (t: number) => `${t} fois`, turn: 'tourner', colon: ' :',
    count: (n: number) => `(${n} m.)`, range: (a: number, b: number) => `${a} à ${b}`,
    repRows: (w: string, a: number, b: number, k: number) => `Répéter les ${w.toLowerCase()} ${a} à ${b} encore ${k === 1 ? 'une' : k} fois.`,
    boAll: 'Rabattre toutes les m.', hem: 'Bord replié : chaque m. de ce tour se tricote avec une m. du montage.', reversed: 'Ouvrage retourné : l\'autre face devient l\'endroit.',
    castOn: (n: number) => `Monter ${n} m.`, join: ' et fermer en rond', cord: ', en i-cord',
    start: (round: boolean, cord: boolean) => (cord ? 'Départ en i-cord : ' : round ? 'Départ en rond : ' : 'Départ : '), beside: 'À côté : ', between: ' ; ',
    cut: 'Tricot coupé au début du tour.', intarsia: 'Couleurs en intarsia.', back: 'Couleurs en intarsia : en rond, tricoter ces tours en aller et retour, reliés au début du tour.',
    double: (y: string, same: readonly string[]) => `Tricot double avec ${y} : chaque maille est une paire, une maille par face, celle du dos dans l'autre fil${same.length === 0 ? '' : ` ; ${same.map((s) => `« ${s} »`).join(' ou ')} : les deux mailles dans ce fil`}.`,
    mainYarn: (y: string) => `Fil principal : ${y}.`, yarn: 'Fil',
  },
};

function untilTail(u: number, lang: Lang, before?: Before): string {
  if (before !== undefined) {
    const sts = (n: number): string => (lang === 'en' ? `${n} ${n === 1 ? 'st' : 'sts'}` : `${n} m.`);
    const what = { gap: lang === 'en' ? 'gap' : 'le trou', marker: lang === 'en' ? 'marker' : 'le marqueur' }[before];
    if (lang === 'en') return u === 0 ? `to ${what}` : `to ${sts(Math.abs(u))} ${u > 0 ? 'before' : 'after'} ${what}`;
    if (u === 0) return before === 'gap' ? 'jusqu\'au trou' : 'jusqu\'au marqueur';
    return `jusqu'à ${sts(Math.abs(u))} ${u > 0 ? 'avant' : 'après'} ${what}`;
  }
  if (lang === 'en') return u === 0 ? 'to end' : u === 1 ? 'to last st' : `to last ${u} sts`;
  return u === 0 ? 'jusqu\'à la fin' : u === 1 ? 'jusqu\'à la dernière m.' : `jusqu'aux ${u} dernières m.`;
}

class RowWriter {
  readonly lang: Lang;
  stars = 0;

  constructor(lang: Lang) {
    this.lang = lang;
  }

  /** Points d'une liste ; `owner` : chemin du rang ou de la repetition, `path` : chemin de la liste. */
  items(list: readonly Item[], owner: Path, path: Path): Segment[] {
    return list.flatMap((it, i) => [...(i > 0 ? [{ text: ', ', path: owner }] : []), ...this.item(it, [...path, i])]);
  }

  item(it: Item, path: Path): Segment[] {
    if (!isItemRepeat(it)) return [{ text: this.stitch(it), path }];
    const around = (open: string, close: string): Segment[] => {
      const body = this.items(it.rep, path, [...path, 'rep']);
      return [{ text: open, path }, ...body, { text: close, path }];
    };
    if (it.until === undefined) return around('[', `] ${WORDS[this.lang].times(it.times ?? 1)}`);
    const s = '*'.repeat(++this.stars);
    const tail = untilTail(it.until, this.lang, it.before);
    return around(s, this.lang === 'en' ? `; rep from ${s} ${tail}` : `${s}, rép. de ${s} à ${s} ${tail}`);
  }

  stitch(it: StitchItem): string {
    const w = WORDS[this.lang];
    const t = stitchText(it.st, this.lang);
    const yarn = it.yarn !== undefined ? ` ${w.in} ${it.yarn}` : '';
    if (it.until !== undefined) return `${t.until} ${untilTail(it.until, this.lang, it.before)}${yarn}`;
    const n = it.n ?? 1;
    if (n === 1) return t.one + yarn;
    if (t.many) return t.many(n) + yarn;
    return `[${t.one}${yarn}] ${w.times(n)}`;
  }
}

/** Points d'un rang, en texte. */
export function itemsText(items: readonly Item[], lang: Lang): string {
  return new RowWriter(lang).items(items, [], []).map((s) => s.text).join('');
}

function isBindOffAll(r: Row): boolean {
  const it = r.row[0];
  return r.row.length === 1 && it !== undefined && !isItemRepeat(it) && it.st === 'bo' && it.until === 0
    && it.yarn === undefined && r.side === undefined && r.yarn === undefined && r.turn !== true;
}

class PieceWriter {
  readonly lang: Lang;
  readonly piece: Piece;
  readonly path: Path;
  readonly opts: WriteOptions;
  readonly lines: Segment[][] = [];
  next = 1;

  constructor(lang: Lang, piece: Piece, path: Path, opts: WriteOptions) {
    this.lang = lang;
    this.piece = piece;
    this.path = path;
    this.opts = opts;
  }

  body(r: Row, path: Path): Segment[] {
    const w = new RowWriter(this.lang);
    // Repetitions retrouvees : les points n'ont plus leur chemin d'origine, celui du rang les remplace.
    const out = this.opts.findRepeats
      ? w.items(findRepeats(r.row, r.turn !== true), path, []).map((s) => ({ text: s.text, path }))
      : w.items(r.row, path, [...path, 'row']);
    return r.turn ? [...out, { text: `, ${WORDS[this.lang].turn}`, path }] : out;
  }

  /** Ce qui se fait pendant ou apres un rang, en phrases a la suite. */
  after(r: Row, path: Path): Segment[] {
    const w = WORDS[this.lang];
    return [...(r.hem ? [{ text: w.hem, path }] : []), ...(r.reversed ? [{ text: w.reversed, path }] : [])];
  }

  head(word: string, num: string, r: Row, first: boolean): string {
    const w = WORDS[this.lang];
    let side = r.side;
    if (first && side === undefined && this.piece.construction === 'flat' && this.piece.firstSide === 'WS') side = 'WS';
    const s = side !== undefined ? ` (${w.side[side]})` : '';
    const y = r.yarn !== undefined ? ` ${w.in} ${r.yarn}` : '';
    return `${word} ${num}${s}${y}${w.colon} `;
  }

  tail(r: Row, body: readonly Segment[]): string {
    const dot = body[body.length - 1]?.text.endsWith('.') ? '' : '.';
    return `${dot}${r.count !== undefined ? ` ${WORDS[this.lang].count(r.count)}` : ''}`;
  }

  /** Nombre de rangs tricotes par des blocs (repetitions depliees). */
  static span(blocks: readonly RowBlock[]): number {
    return blocks.reduce((s, b) => s + (isRepeat(b) ? b.times * PieceWriter.span(b.repeat) : 1), 0);
  }

  /** Ligne d'un rang ou d'une plage de rangs. */
  line(word: string, num: string, r: Row, first: boolean, path: Path): void {
    const body = this.body(r, path);
    this.lines.push([{ text: this.head(word, num, r, first), path }, ...body, { text: this.tail(r, body), path }]);
  }

  blocks(list: readonly RowBlock[], at: Path): void {
    const w = WORDS[this.lang];
    const round = this.piece.construction === 'round';
    list.forEach((b, i) => {
      const path = [...at, i];
      if (!isRepeat(b)) {
        if (isBindOffAll(b)) this.lines.push([{ text: w.boAll, path: [...path, 'row', 0] }]);
        else this.line(round ? w.rnd : w.row, String(this.next), b, this.next === 1, path);
        this.lines.push(...this.after(b, path).map((x) => [x]));
        this.next++;
        return;
      }
      const only = b.repeat[0];
      if (b.repeat.length === 1 && only !== undefined && !isRepeat(only) && !only.hem && !only.reversed && b.times > 1) {
        const a = this.next;
        const z = a + b.times - 1;
        const r = { ...only };
        delete r.side; // les cotes alternent dans une plage de rangs ; « (env.) » au debut de la piece est celui du premier
        this.line(round ? w.rnds : w.rows, w.range(a, z), r, a === 1, [...path, 'repeat', 0]);
        this.next = z + 1;
        return;
      }
      const a = this.next;
      this.blocks(b.repeat, [...path, 'repeat']);
      const z = this.next - 1;
      if (b.times > 1) {
        this.lines.push([{ text: w.repRows(round ? w.rnds : w.rows, a, z, b.times - 1), path }]);
        this.next = z + 1 + (z - a + 1) * (b.times - 1);
      }
    });
  }

  write(withHeader: boolean): Segment[][] {
    const w = WORDS[this.lang];
    const p = this.piece;
    if (withHeader) this.lines.push([{ text: `## ${p.name}`, path: this.path }], []);
    const taken = (head: string, key: 'start' | 'beside', list: readonly Source[]): void => {
      const at = [...this.path, key];
      this.lines.push([{ text: head, path: at }, ...list.flatMap((s, i) => [
        ...(i > 0 ? [{ text: w.between, path: at }] : []), { text: sourceText(s, this.lang), path: [...at, i] }]),
      ...(sourceText(list[list.length - 1] as Source, this.lang).endsWith('.') ? [] : [{ text: '.', path: at }])]);
    };
    if (p.start) taken(w.start(p.construction === 'round', p.cord === true), 'start', p.start);
    else if (p.castOn) {
      let co = w.castOn(p.castOn.n);
      if (p.castOn.yarn !== undefined) co += ` ${w.in} ${p.castOn.yarn}`;
      if (p.castOn.method !== undefined) co += ` (${p.castOn.method})`;
      if (p.cord) co += w.cord;
      else if (p.construction === 'round') co += w.join;
      this.lines.push([{ text: co.endsWith('.') ? co : `${co}.`, path: [...this.path, 'castOn'] }]);
    }
    if (p.beside) taken(w.beside, 'beside', p.beside);
    if (p.cut) this.lines.push([{ text: w.cut, path: [...this.path, 'cut'] }]);
    if (p.intarsia) this.lines.push([{ text: p.construction === 'round' ? w.back : w.intarsia, path: [...this.path, 'intarsia'] }]);
    if (p.double !== undefined) this.lines.push([{ text: w.double(p.double, [...new Set(yarnsIn(p.rows))].filter((y) => onlyYarn(y) !== undefined).sort()), path: [...this.path, 'double'] }]);
    if (p.yarn !== undefined) this.lines.push([{ text: w.mainYarn(p.yarn), path: [...this.path, 'yarn'] }]);
    this.blocks(p.rows, [...this.path, 'rows']);
    return this.lines;
  }
}

/** Instructions d'un seul rang, sans son numero ; `path` : chemin du rang dans le patron. */
export function rowSegments(p: Pattern, path: Path, lang: Lang): Segment[] {
  const row = path.reduce<unknown>((v, k) => (v as Record<string | number, unknown> | undefined)?.[k], p) as Row | undefined;
  const piece = p.pieces[Number(path[1])];
  if (!row || !piece) return [];
  if (isBindOffAll(row)) return [{ text: WORDS[lang].boAll, path: [...path, 'row', 0] }];
  const yarn = row.yarn === undefined ? [] : [{ text: `${WORDS[lang].in} ${row.yarn}${WORDS[lang].colon} `, path }];
  const writer = new PieceWriter(lang, piece, path.slice(0, 2), {});
  return [...yarn, ...writer.body(row, path), ...writer.after(row, path).map((s) => ({ ...s, text: `. ${s.text.replace(/\.$/, '')}` }))];
}

/** Lignes du depart d'une piece : montage ou mailles reprises, bord pris a cote, fil principal. */
export function startLines(p: Pattern, piece: number, lang: Lang): Segment[][] {
  const one = p.pieces[piece];
  return one ? new PieceWriter(lang, { ...one, rows: [] }, ['pieces', piece], {}).write(false) : [];
}

/** Patron en lignes de morceaux de texte rattaches aux elements du patron. */
export function writeLines(p: Pattern, lang: Lang, opts: WriteOptions = {}): Segment[][] {
  const w = WORDS[lang];
  const out: Segment[][] = [];
  const add = (...lines: string[]): void => {
    for (const text of lines) out.push(text === '' ? [] : [{ text }]);
  };
  add(`# ${p.title}`, '');
  if (p.size !== undefined) add(`${lang === 'en' ? 'Size:' : 'Taille :'} ${p.size}.`, '');
  if (p.notes !== undefined) add(...p.notes.split('\n'), '');
  const yarns = Object.entries(p.yarns ?? {});
  for (const [k, y] of yarns) add(`${w.yarn} ${k}${w.colon} ${y.name !== undefined ? `${y.name}, ` : ''}${y.color}.`);
  if (yarns.length > 0) add('');
  const header = p.pieces.length > 1 || p.pieces[0]?.name !== '';
  p.pieces.forEach((piece, i) => {
    if (i > 0) add('');
    out.push(...new PieceWriter(lang, piece, ['pieces', i], opts).write(header));
  });
  if (p.joins && p.joins.length > 0) add('');
  p.joins?.forEach((j, i) => {
    const path = ['joins', i];
    const b = sourceText(j.b, lang);
    out.push([{ text: joinHead(j, lang), path }, { text: sourceText(j.a, lang), path: [...path, 'a'] }, { text: w.between, path },
      { text: b, path: [...path, 'b'] }, ...(b.endsWith('.') ? [] : [{ text: '.', path }])]);
  });
  return out;
}

/** Patron en texte, fin de ligne comprise. */
export function writeText(p: Pattern, lang: Lang, opts: WriteOptions = {}): string {
  return `${writeLines(p, lang, opts).map((l) => l.map((s) => s.text).join('')).join('\n')}\n`;
}
