// Lecture d'un patron publie, tel qu'il sort d'un PDF : instructions melees aux explications, longueurs a convertir en
// rangs, mailles relevees. S'appuie sur la lecture des rangs (`read.ts`, `prose_rows.ts`) et trie le reste phrase par
// phrase : lue, a traduire (erreur), ou sans instruction (laissee de cote, `skipped`). Une traduction de l'utilisateur
// (`phrases.ts`) passe avant les regles.

import { isRepeat } from '../model/pattern.ts';
import type { Item, RowBlock } from '../model/pattern.ts';
import { key } from './lexicon.ts';
import type { Lang } from './lexicon.ts';
import { findPhrase } from './phrases.ts';
import { HEEL, LENGTH, STITCHES } from './prose_lexicon.ts';
import { passages, rowLine, sentences } from './prose_line.ts';
import type { Alternate } from './prose_line.ts';
import { houseSizes, houseText, isHouse } from './house.ts';
import { isNoro, noroText } from './noro.ts';
import { longhand } from './shorthand.ts';
import { ProseLengths } from './prose_lengths.ts';
import { SHAPE } from './prose_shape_lexicon.ts';
import { allSizes, bustSizes, countedSizes, onlySentences, onlySizes, statedSizes, titleSizes } from './prose_sizes.ts';
import { YARNS } from './prose_yarns_lexicon.ts';
import { SLIP_FIRST, sizeLabels } from './read.ts';
import { unfoldRows } from './row_tools.ts';
import { isColoured, saidTechniques, techniques } from './technique.ts';
import type { Draft, ReadOptions, TextResult, Translated } from './read.ts';

class ProseReader extends ProseLengths {
  /** Section sans instruction (abreviations, fournitures…). */
  private about = false;
  /** Vrai si c'est une liste (abreviations, materiel), ou un rang n'a pas sa place. */
  private listed = false;
  /** Paragraphe qui annonce la suite (« … as follows: ») : ses phrases expliquent. */
  private intro = false;
  /** « 2nd and alt rows: Purl. » : rangs de la piece en cours a ecrire entre ceux que donne le patron. */
  private alternate: (Alternate & { draft: Draft }) | undefined;
  readonly translated: Translated[] = [];
  /** Noms des fils que le patron ne designe pas par une lettre. */
  private dyeNames: ReadonlyMap<string, string> = new Map();

  override begin(): Draft {
    this.heading ??= this.section;
    return super.begin();
  }

  protected between(n: number): boolean {
    const a = this.alternate;
    return a !== undefined && a.draft === this.current() && n % 2 === a.parity;
  }

  /** Rang annonce avec d'autres semblables : ecrit avant le rang `next`, si le patron le saute. */
  private missing(next: number): void {
    const a = this.alternate;
    const d = this.current();
    if (!a || a.draft !== d || next !== d.written + 2 || d.written % 2 === a.parity) return;
    const row = `${a.word.replace(/s$/i, '')} ${d.written + 1}: ${a.text}`;
    if (!this.patternRow(row)) super.lineOf(row);
  }

  /** Un rang : une seule erreur s'il est surtout incompris ; un rang sans rien de lu est tricote uni, a corriger. */
  protected row(raw: string): void {
    raw = this.coded(this.toLastMarker(raw));
    const ring = this.ringRow(raw);
    if (ring) {
      this.row(ring.row);
      for (const x of ring.rest) this.sentence(x);
      return;
    }
    if (this.grouped(raw)) return;
    const yarn = this.rowYarn(raw);
    if (yarn) {
      this.inYarn(yarn.yarn, () => this.row(yarn.rest));
      return;
    }
    this.closeRing();
    if (this.lastRow(raw) || this.edgeRow(raw) || this.separated(raw) || this.colourRow(raw) || this.joinRow(raw)) return;
    const line = rowLine(raw, this.lang);
    const s = line.text;
    const said0 = this.re.row.exec(s);
    if (said0) this.introduced();
    else this.unusedStuff();
    if (said0 && said0[1] === undefined && /^\d+$/.test(said0[3] as string)) this.missing(Number(said0[3]));
    const steps = s.slice(s.indexOf(':') + 1).trim();
    if (this.joinRound(steps.split(/\.\s+(?=[(=]?\s*\d+\s*(?:sts|m)\b)/i)[0] as string)) {
      this.checkCount(steps.split(/\.\s+/).pop() as string);
      return;
    }
    const after = this.apartRow(raw);
    if (after !== undefined) {
      if (after !== '') for (const x of sentences(after)) this.sentence(x);
      return;
    }
    if (this.patternRow(raw)) {
      if (line.alternate) this.alternate = { ...line.alternate, draft: this.current() };
      return;
    }
    if (this.oneTooMany(raw) || this.divideRow(raw) || this.panelRow(raw) || this.shapedPanelRow(raw) || this.chartRow(s) || this.boBetween(s) || this.evenly(s) || this.assembled(s)) return;
    this.titleSince = false;
    const at = this.diagnostics.length;
    // « There are now a total of 238 sts on the needle. » : compte verifie apres le rang
    const said = /\.\s+(there are (?:now )?[^.]*)\.?$/i.exec(s);
    const text = said ? s.slice(0, said.index + 1) : s;
    const cast = text.replace(this.p.castOnIn, this.p.castOnAs);
    super.lineOf(this.joined(cast) ?? cast);
    this.bandRow();
    this.pastEnd();
    if (line.star) this.report('warning', 'bare-row', 'répétition sans « * » ouvrant : prise au début du rang');
    if (line.alternate) this.alternate = { ...line.alternate, draft: this.current() };
    if (line.count !== undefined) this.checkCount(`(${line.count} ${this.lang === 'en' ? 'sts' : 'm'})`);
    this.repeatedAhead();
    const mine = this.diagnostics.splice(at);
    const lost = mine.filter((x) => x.severity === 'error');
    if (lost.length > 1) {
      this.report('error', 'unparsed-row', this.inTranslation ? `rang « ${text} » non compris` : `rang à traduire : « ${this.original ?? text} »`);
      this.diagnostics.push(...mine.filter((x) => x.severity !== 'error'));
    } else this.diagnostics.push(...mine);
    const d = this.current();
    const count = Number(this.p.count.exec(said?.[1] ?? '')?.[1] ?? /\(\s*=\s*(\d+)\s*m/.exec(s)?.[1]);
    if (lost.length > 1 && count > 0 && this.section !== undefined && d.piece.name !== this.section) this.resumed(count);
    else if (said) this.checkCount(said[1] as string);
    if (this.p.closed.test(s)) this.closed = true;
  }

  /** Rang qui reunit plusieurs pieces, non lu : la suite repart des mailles qu'il annonce. */
  private resumed(n: number): void {
    this.current().spans.pop();
    const before = this.done();
    const d = this.begin();
    d.piece.castOn = { n, method: this.lang === 'fr' ? 'mailles reprises' : 'stitches from other pieces' };
    this.offset.set(d, before + 1);
    this.backward.add(d);
    d.next = 2;
    d.written = 1;
    this.report('warning', 'resumed', `« ${d.piece.name} » repart des ${n} mailles annoncées : les pièces réunies par ce rang ne sont pas reliées`);
  }

  override finish(): void {
    this.sweep();
    super.finish();
    this.unusedStuff();
    this.unusedPanels();
    this.closeRing();
    this.stitchLeft();
    this.bandEnds();
    this.pastBindOff();
    this.fullRows((d) => this.turnedRows(d));
    for (const d of this.drafts) {
      if (this.backward.has(d) && d.piece.construction === 'flat') d.piece.firstSide = 'WS';
      for (const s of d.spans) solid(s.block);
    }
    this.drafts = this.drafts.filter((d) => {
      if (d.spans.length > 0) return true;
      this.line = d.line;
      this.report('warning', 'empty-piece', `« ${d.piece.name} » : aucun rang lu, pièce laissée`);
      return false;
    });
    this.dyeAll();
    this.techniques();
    for (const [k, name] of this.dyeNames) if (this.yarns[k]) this.yarns[k].name = name;
  }

  /** Pieces en intarsia : ce que dit leur section, sinon le reste du patron ; les deux techniques a la fois ne tranchent rien. */
  private techniques(): void {
    const coloured = this.drafts.filter((d) => isColoured(d.piece, d.spans.map((s) => s.block)));
    if (coloured.length === 0) return;
    const said = techniques(this.lines, this.lang, new Set(this.drafts.map((d) => key(d.piece.name))));
    for (const d of coloured) {
      const mine = said.get(key(d.piece.name)) ?? said.get('');
      if (!mine?.has('intarsia')) continue;
      if (!mine.has('stranded')) d.piece.intarsia = true;
      else this.report('warning', 'colour-technique', `« ${d.piece.name} » : le patron parle de jacquard et d'intarsia, lu en jacquard`);
    }
    if (coloured.some((d) => d.piece.intarsia)) this.skipped.splice(0, Infinity, ...this.skipped.filter((x) => !saidTechniques(x.phrase, this.lang).has('intarsia')));
  }

  /** Rangs ranges dans une piece deja rabattue : l'instruction qui commence la suivante n'a pas ete comprise. */
  private pastBindOff(): void {
    for (const d of this.drafts) {
      const end = d.spans.findIndex(({ block }) => !isRepeat(block) && block.row.length === 1 && block.row.every((i) => 'st' in i && i.st === 'bo' && i.until === 0));
      if (end < 0 || end === d.spans.length - 1) continue;
      const n = unfoldRows(d.spans.splice(end + 1).map((x) => x.block)).length;
      this.line = d.line;
      this.report('error', 'past-bind-off', `« ${d.piece.name} » : ${n} rang${n > 1 ? 's' : ''} lu${n > 1 ? 's' : ''} après le rabattage de toutes ses mailles, laissé${
        n > 1 ? 's' : ''} de côté (début de la pièce suivante non compris ?)`);
    }
  }

  /** Mailles relevees : une piece a part, montee sur ce nombre de mailles. */
  private pickedUp(n: number, s: string): void {
    const hole = this.armhole(n, s);
    const d = this.begin();
    if (hole) {
      delete d.piece.castOn;
      d.piece.start = hole.start;
    } else d.piece.castOn = { n, method: this.lang === 'fr' ? 'mailles relevées' : 'stitches picked up' };
    this.backward.add(d);
    this.closed = false;
    if (hole) {
      this.report('warning', 'picked-up', `« ${d.piece.name} » : ${hole.words}`);
      return;
    }
    this.report('warning', 'picked-up', `${n} mailles relevées : pièce à part, non reliée au bord où elles sont prises`);
    this.neckPicked(s);
  }

  // ----- Paragraphes et phrases -----

  /** Morceau d'une phrase : une phrase, ou les points d'un rang. */
  private again(part: string): void {
    const s = part.trim();
    if (STITCHES[this.lang].points.test(s) && !this.p.bindOff.test(s)) this.row(`${STITCHES[this.lang].nextRow} ${s}`);
    else this.sentence(s);
  }

  /** « Repeat Body Rows 1-4 » dans la section « Body », dont les rangs n'ont que leur numero : « Repeat Rows 1-4 ». */
  private ownRows(s: string): string {
    const prefix = this.re.rep.exec(s)?.[1]?.trim();
    if (!prefix || !this.section || key(prefix) !== key(this.section.replace(/\s*:\s*$/, '')) || !this.started) return s;
    if ([...this.current().labels.keys()].some((x) => x.startsWith(`${key(prefix)} `))) return s;
    return s.replace(new RegExp(`\\b${prefix}\\s+`), '');
  }

  /** « Beg with a WS row, work 5 rows… » : le cote du prochain rang, puis l'instruction, qui est rendue. */
  private beginning(s: string): string {
    const m = this.started ? SHAPE[this.lang].beginWith.exec(s) : null;
    if (!m) return s;
    const d = this.current();
    const side = m[1] === undefined ? 'WS' : 'RS';
    if (d.piece.construction === 'flat' && this.nextSide() !== side) {
      if (d.spans.length === 0 && d.piece.castOn && !this.backward.has(d)) d.piece.firstSide = side;
      else this.report('warning', 'first-side', `« ${d.piece.name} » : le patron annonce un rang ${side === 'RS' ? 'endroit' : 'envers'}, la lecture en est à un rang ${side === 'RS' ? 'envers' : 'endroit'}`);
    }
    const rest = m[2] as string;
    return rest.charAt(0).toUpperCase() + rest.slice(1);
  }

  /** Une phrase hors d'un rang ; faux si elle ne donne rien a tricoter. */
  protected sentence(s: string): void {
    const { p } = this;
    s = this.beginning(this.ownRows(this.formed(s)));
    if (p.verb.test(s) || this.re.rep.test(s)) this.sweep();
    if (this.yarnStep(s, (rest) => this.sentence(rest))) return;
    if (this.started && !this.re.rep.test(s) && this.along(s)) return;
    if (this.edgeStep(s)) return;
    if (this.started && this.shapeStep(s)) return;
    if (this.started && this.heel(s)) return;
    if (this.stitchStep(s, (part) => this.again(part))) return;
    if (HEEL[this.lang].noKnit.test(s)) {
      this.skip(s);
      return;
    }
    if (this.started && p.verb.test(s)) this.closeRing();
    s = this.footLength(s);
    if (this.chosenLength(s)) return;
    const plain = s.replace(/[.:]\s*$/, '');
    if (p.keep.test(s)) this.closed = false;
    let m: RegExpExecArray | null;
    if (this.started && p.approx.test(s)) {
      this.skip(s);
      return;
    }
    if (SLIP_FIRST[this.lang].test(s)) {
      super.lineOf(s);
      return;
    }
    // « Repeat rows A & B 8 more times, then row A once more »
    const then = this.re.rep.test(s) ? /^(.*?\btimes),?\s*then\s+(?:repeat\s+)?(.*?)\s+once more\b/i.exec(s) : null;
    if (this.started && then) {
      super.lineOf(then[1] as string);
      super.lineOf(`Repeat ${then[2] as string} one more time.`);
      return;
    }
    if (this.started && this.re.rep.test(s) && !/:\s*$/.test(s)) {
      const top = Number(/^\d+$/.exec(this.re.rep.exec(s)?.[4] ?? '')?.[0]);
      if (top > 0) this.missing(top + 1);
      if (!this.atTheSameTime(s)) super.lineOf(s);
      if (/\(\s*=/.test(s)) this.checkCount(s);
      return;
    }
    const cast = p.castOn.exec(plain);
    m = p.pickUp.exec(s);
    if (cast) {
      super.lineOf(s.replace(/^.*?(?=\b(?:cast on|co|mont(?:er|ez))\s+\d)/i, ''));
      this.closed = false;
      const { castOn } = this.current().piece;
      this.bandStarts(this.current());
      if (m && castOn) {
        castOn.n += Number(m[1]);
        this.report('warning', 'picked-up', `${cast[1] as string} mailles montées et ${m[1] as string} relevées, comptées ensemble`);
      }
      return;
    }
    if (m && Number(m[1]) > 2 && (this.closed || this.titleSince || !this.current().castOn)) {
      this.started = true;
      // « pick up 63 sts along the back neck, then pick up 87 sts along the front — 150 sts »
      const neck = this.pickedParts(s);
      const more = neck?.slice(1).map((x) => x.n) ?? [...s.slice(m.index + m[0].length).matchAll(new RegExp(p.pickUp.source, 'gi'))].map((x) => Number(x[1]));
      this.pickedUp((neck ? undefined : this.pickedTotal(s)) ?? more.reduce((t, x) => t + x, Number(m[1])), s);
      if (neck && this.current().piece.castOn) this.collar(neck);
      return;
    }
    if (this.lostCastOn(s)) return;
    if (!this.started) {
      this.skip(s);
      return;
    }
    const d = this.current();
    if (p.round.test(s) && d.spans.length === 0) {
      d.piece.construction = 'round';
      if (!LENGTH.test(s)) return;
    }
    if (p.bindOff.test(plain) && !/:\s*$/.test(s)) {
      this.boAllLine();
      this.closed = true;
      return;
    }
    if (this.plainFabric(s) || this.plainStuff(s)) return;
    if (this.re.plain.test(s)) {
      super.lineOf(s);
      return;
    }
    if (this.loseOne(s)) {
      this.checkCount(s);
      return;
    }
    if (this.checkCount(s)) return;
    if (this.bareRow(rowLine(s, this.lang).text)) return;
    if (p.closed.test(s) && !p.keep.test(s)) {
      if (p.offSome.test(s) && !this.intro) {
        this.lost(s); // des mailles rabattues, pas toutes : l'ouvrage continue
        return;
      }
      this.closed = true;
      if (!this.inTranslation) this.skip(s);
      return;
    }
    // Un verbe de tricot et un nombre ou un repere : une instruction que l'outil n'a pas comprise
    if (p.verb.test(s) && /\d|\bneedle|marker|marqueur|aiguille/i.test(s.replace(/\b\d+(?:[.,]\d+)?\s*mm\b/gi, '')) && !this.intro) {
      this.report('error', 'unparsed-line', this.inTranslation ? `« ${s} » non compris` : `à traduire : « ${this.original ?? s} »`);
      return;
    }
    this.skip(s);
  }

  /** Montage non compris : toute une piece manquerait, ou se confondrait avec la precedente ; jamais laisse sans erreur. */
  private lostCastOn(s: string): boolean {
    if (this.intro || !this.re.castOnLoose.test(s)) return false;
    this.report('error', 'cast-on', this.inTranslation ? `montage non compris : « ${s} »` : `montage à traduire : « ${this.original ?? s} »`);
    return true;
  }

  protected translationOf(phrase: string): string | undefined {
    const m = this.opts.phrases ? findPhrase(this.opts.phrases, this.lang, phrase) : undefined;
    if (m) this.translated.push({ line: this.line, phrase, text: m.text, from: m.phrase.source });
    return m?.text;
  }

  /** Lit `phrase` par la traduction retenue pour elle, s'il y en a une. */
  private translate(phrase: string): boolean {
    const m = this.inTranslation || !this.opts.phrases ? undefined : findPhrase(this.opts.phrases, this.lang, phrase);
    if (!m) return false;
    this.translated.push({ line: this.line, phrase, text: m.text, from: m.phrase.source });
    if (m.text.trim() === '') return true;
    if (m.changed.length + m.unused.length > 0) {
      this.report('warning', 'translated', `traduction reprise avec d'autres nombres : « ${m.text} »${
        m.changed.length > 0 ? ` (${m.changed.join(', ')})` : ''}${
        m.unused.length > 0 ? ` ; ${m.unused.join(', ')} n'y figure${m.unused.length > 1 ? 'nt' : ''} pas` : ''}`);
    }
    const at = this.diagnostics.length;
    const { intro, resolved } = this;
    this.inTranslation = true;
    this.intro = this.resolved = false;
    for (const line of m.text.split('\n')) {
      if (line.trim() !== '' && !this.titled(line.trim())) this.passage(line.trim());
    }
    this.inTranslation = false;
    this.intro = intro;
    this.resolved = resolved;
    for (const d of this.diagnostics.slice(at)) if (d.severity === 'error') d.message = `traduction : ${d.message}`;
    return true;
  }

  /** Lit une phrase du patron : par sa traduction, sinon par `read`. */
  private one(phrase: string, read: () => void): void {
    if (this.inTranslation) {
      read();
      return;
    }
    this.original = phrase;
    this.phraseBegins();
    if (!this.translate(phrase)) read();
    this.original = undefined;
  }

  /** Titre de section ; faux si la ligne n'en est pas un. */
  private titled(s: string): boolean {
    const g = SHAPE[this.lang];
    const step = this.inTranslation ? undefined : g.step.exec(s)?.[1];
    if (step !== undefined) {
      this.heading = step;
      return true;
    }
    const plain = /^###\s+(.+)$/.exec(s)?.[1];
    // « BODY », « CORPS (DEVANT ET DOS) », « bORDURE : » (lettrine) ; « Set up: », « Body: »
    const capitals = plain === undefined && /^(?=(?:.*\p{Lu}){3})(?:(?:DOS|COL|HAT)\s*:?$|\p{L}[\p{Lu}\s'’()&/-]{3,}:?$)/u.test(s) && (/:$/.test(s) || /^\p{Lu}(?:.*\p{Lu}){3}/u.test(s) || /^(?:DOS|COL|HAT)$/.test(s)) ? s.replace(/\s*:$/, '').toUpperCase() : undefined;
    const labelled = /^(\p{Lu}[\p{L} '’&-]{2,38}?)\s*:$/u.exec(s)?.[1];
    const short = labelled !== undefined && labelled.split(' ').length <= 5 && !this.announces(s) && !g.noTitle.test(labelled)
      && (g.nameless.test(labelled) || !this.p.verb.test(labelled)) ? labelled : undefined;
    const name = (plain ?? capitals ?? short ?? (this.started && g.bare.test(s) ? s : undefined))?.replace(/\s*:$/, '');
    if (name === undefined || (plain === undefined && this.inTranslation)) return false;
    if (/\(both\s+alike\)/i.test(name)) return this.alike(name);
    if (STITCHES[this.lang].noTitle.test(name)) return true;
    this.defining = STITCHES[this.lang].section.test(name);
    this.sweep();
    this.sectionEnds();
    this.unusedStuff();
    this.about = this.p.about.test(name) || g.about.test(name);
    this.listed = g.listed.test(name);
    this.titleSince = true;
    this.useGauge(name);
    if (this.holeSection(name)) this.about = false;
    else if (g.nameless.test(name)) {
      this.heading = undefined;
      if (!this.started) this.section = undefined;
    }
    else if (!this.about) this.heading = this.section = name === name.toUpperCase() ? name.charAt(0) + name.slice(1).toLowerCase() : name;
    return true;
  }

  /** « Sleeves (both alike) » : une manche lue, l'autre copiee. */
  private alike(name: string): boolean {
    const plain = name.replace(/\s*\(both\s+alike\)/i, '');
    if (/^sleeves?$/i.test(plain)) this.bothAlike = true;
    return this.titled(`### ${plain}`);
  }

  /** « CO 42 (42, 46, 46, 50) sts » pour six tailles : la valeur d'ou les augmentations qui suivent donnent le compte annonce. */
  protected override either(a: string, b: string): string | undefined {
    if (!this.p.castOn.test(this.lines[this.line - 1]?.trim() ?? '')) return undefined;
    for (const x of this.lines.slice(this.line, this.line + 20)) {
      const s = this.peek(x);
      const from = this.changedFrom(s);
      if (from !== undefined) return [a, b].find((v) => Number(v) === from);
      if (this.p.castOn.test(s)) return undefined;
    }
    return undefined;
  }

  /** Texte dans la taille retenue, sans signaler les valeurs qui manquent. */
  private peek(s: string): string {
    const at = this.diagnostics.length;
    const text = this.plain(this.resolve(s));
    this.diagnostics.splice(at);
    return text;
  }

  /** Paragraphe d'instructions : un rang, ou des phrases. */
  private passage(raw: string): void {
    const whole = this.resolve(raw);
    this.resolved = true;
    this.facts(whole);
    if (this.started && !this.inTranslation && this.opened(this.plain(whole))) {
      this.resolved = false;
      return;
    }
    if (this.defining) {
      this.one(whole, () => {
        if (!this.define(this.plain(whole))) this.skip(whole);
      });
      this.resolved = false;
      return;
    }
    const parts = passages(whole, this.lang);
    if (parts.length > 1 && !this.inTranslation) {
      for (const x of parts) this.steps(x);
    } else this.steps(whole);
    this.resolved = false;
  }

  /** Un rang, ou des phrases. */
  private steps(whole: string): void {
    const text = this.plain(whole);
    const named = this.namedRow(text);
    if (named && !this.inTranslation) {
      this.one(whole, () => {
        this.started = true;
        this.row(named.text);
        named.keep();
      });
      return;
    }
    const headed = rowLine(this.rowYarn(text)?.rest ?? text, this.lang).text;
    if (!this.walking(text) && (this.re.row.test(headed) || this.re.next.test(headed) || YARNS[this.lang].ordinals.test(text))) {
      this.one(whole, () => {
        if (this.inTranslation) this.started = true;
        if (this.started) this.row(text);
        else this.skip(text);
      });
    } else {
      for (const x of sentences(whole)) this.one(x.trim(), () => this.sentence(this.plain(x).trim()));
    }
  }

  /** Titre en tete d'un paragraphe : « Neckband: With RS facing… », « ASSEMBLAGE DES MANCHES Glissez… » ; rend la suite. */
  private inlineTitle(s: string): string {
    const { p } = this;
    // « FINISHING-Cowl: Sew… »
    const end = /^(?:finishing|finitions?)\s*[-–:]\s*(\p{L}[\p{L} '’]{2,24}):\s+(.*)$/iu.exec(s);
    if (end) return this.titled(`### ${end[1] as string}`) ? end[2] as string : s;
    const m = /^((?:\p{Lu}[\p{Lu}'’]+\s+(?:\p{Lu}[\p{Lu}'’]*\s+)+))(?=\p{Lu}\p{Ll})(.*)$/u.exec(s)
      ?? /^(\p{Lu}[\p{L} '’&-]{2,38}):\s+((?:With|Next|CO|Cast|Pick|Using|Work|Keeping|Bind|BO|Dec|Rabattre|Avec|Mont|Relev|Tour|Rang|Au|Tricot|\d+(?:st|nd|rd|th|er|e|ème)\s).*)$/u.exec(s);
    const name = (m?.[1] ?? '').trim();
    if (!m || name.split(/\s+/).length > (name === name.toUpperCase() ? 10 : 6) || (name !== name.toUpperCase() && p.verb.test(name)) || p.about.test(name) || SHAPE[this.lang].noTitle.test(name)
      || this.re.row.test(s) || this.re.next.test(s) || /^(?:next|rang|tour|row|rnd|round)\b/i.test(name)) return s;
    return this.titled(`### ${name}`) ? m[2] as string : s;
  }

  /** « BODY CABLE CHART: mult of 13 sts plus 6. SLEEVE: » : titre colle a la fin d'un autre paragraphe. */
  override lineOf(raw: string): void {
    const tail = /^(.*[.!?])\s+((?:\p{Lu}{3,}\s?)+:)$/u.exec(raw.trim());
    if (tail) {
      this.paragraph(tail[1] as string);
      this.paragraph(tail[2] as string);
      return;
    }
    // « …p2, k1. Sizes S (M, L) only » : la suite est reservee a ces tailles
    const cut = /(?<=[.)])\s+(?=(?:for\s+|pour\s+)?(?:the\s+|les\s+)?(?:sizes?|tailles?)\s[^:.]+?\s(?:only|seulement|uniquement)\s*:?$)/i.exec(raw.trim());
    if (cut) {
      this.paragraph(raw.trim().slice(0, cut.index));
      this.paragraph(raw.trim().slice(cut.index));
    } else this.paragraph(raw);
  }

  private paragraph(raw: string): void {
    let s = raw.trim().replace(/^(?:-+>|→)\s*/, '');
    if (/^-{3,}$/.test(s)) this.wayEnds();
    if (s === '' || /^-+$/.test(s)) return;
    if (/^#\s/.test(s)) {
      super.lineOf(s);
      return;
    }
    if (this.definitionLine(s)) return;
    // abreviation au milieu des instructions : la mise en page a coupe la liste en deux colonnes
    if (this.started && !this.about && /^[\p{L}\d]{1,6}(?:\(\p{L}+\))?\s?=\s?\p{Lu}\p{L}/u.test(s)) {
      this.skip(s);
      return;
    }
    if (this.titled(s)) {
      this.only = titleSizes(s, this.sizes?.length ?? 0); // un passage reserve a quelques tailles s'arrete au titre suivant
      return;
    }
    if (this.p.about.test(s)) {
      this.about = true;
      this.listed = SHAPE[this.lang].listed.test(s);
    }
    const { sizes = [] } = this;
    const everyone = this.only && allSizes(s);
    if (everyone !== undefined) {
      this.only = undefined;
      s = everyone;
    } else {
      const some = onlySizes(s, sizes);
      if (some) {
        this.only = some.sizes;
        s = some.rest;
        if (some.sizes.length === 0) {
          this.only = undefined;
          this.report('error', 'sizes-only', `tailles non reconnues : « ${raw.trim()} », la suite est lue pour toutes les tailles`);
          return;
        }
      }
      if (this.only && !this.only.includes(this.size ?? 0)) return; // passage d'autres tailles
    }
    s = this.inlineTitle(onlySentences(s, sizes, this.size ?? 0));
    if (s === '') return;
    // « [9¾ (10) 10 (10½) inches] » : la meme longueur, dans l'autre unite
    s = s.replace(/\s*\[[^\]]*(?:inch(?:es)?|\bUS|yds|\d\)?\s*cm\b)[^\]]*\]/g, '');
    for (const re of this.p.drop) s = s.replace(re, '');
    this.intro = /:\s*$/.test(s);
    if (this.re.size.test(s) && !/:\s*$/.test(s) && this.sizes === undefined) {
      super.lineOf(s);
      return;
    }
    const weights = this.p.weights.exec(s);
    if (weights && !this.started) {
      this.variants = [...(weights[1] as string).matchAll(/\(([^()]+)\)/g)].map((m) => (m[1] as string).replace(/\s+weight$/i, '').trim());
      if (this.opts.variant === undefined) {
        this.report('warning', 'variant-default', `fil « ${this.variants[0] as string} » retenu (le patron en donne ${this.variants.length} : ${this.variants.join(', ')})`);
      }
      return;
    }
    if (this.p.gauge.test(s) || (!this.started && this.gaugeOf(s) !== undefined) || (this.rows === undefined && !this.started && !this.p.castOn.test(s) && this.p.row.test(s) && this.p.stitch.test(s) && LENGTH.test(s))) {
      s = this.resolve(s);
      this.readGauge(s);
      return;
    }
    // Des rangs dans la liste des abreviations ou du materiel : le texte autour en a coupe la suite
    if (this.about && this.started && this.listed && /^\d/.test(this.re.row.exec(rowLine(this.peek(s), this.lang).text)?.[3] ?? '')) this.about = false;
    if (this.about && this.p.castOn.test(this.peek(s))) this.about = false; // les notes sont finies
    // « K 1 round increasing 4 sts », sans signe egal : la suite de l'ouvrage, pas une abreviation
    if (this.about && this.started && this.listed && !s.includes('=') && SHAPE[this.lang].knitted.test(s)) this.about = false;
    if (this.about) {
      const parts = this.started ? sentences(this.peek(s)) : [];
      const left = parts.filter((x) => !this.seam(x)).filter((x) => !this.gesture(x));
      if (left.length < parts.length) s = left.join(' ');
      if (s !== '') this.one(s, () => this.skip(s));
      return;
    }
    this.passage(s);
  }

  /** Tailles quand aucune ligne « Sizes: … » ne les donne : nommees ailleurs, ou comptees d'apres les nombres. */
  private findSizes(text: string): void {
    const lines = text.split(/\r?\n/);
    if (lines.some((x) => this.re.size.test(x) && !/:\s*$/.test(x))) return;
    const stated = statedSizes(lines);
    const n = stated ? undefined : countedSizes(text);
    if (!stated && n === undefined) return;
    this.line = (stated?.line ?? 0) + 1;
    const bust = stated ? undefined : bustSizes(lines, n as number);
    this.setSizes(stated?.labels ?? bust ?? Array.from({ length: n as number }, (_, i) => String(i + 1)));
    if (!stated) this.report('warning', 'sizes-counted', `tailles non nommées : ${n as number} d'après les nombres du patron${bust ? ', désignées par leur tour de poitrine' : ''}`);
  }

  /** Patron d'une marque francaise : son texte dans une seule taille. */
  private housed(text: string): string {
    if (this.lang !== 'fr' || !isHouse(text)) return text;
    this.house = true;
    const found = houseSizes(text.split(/\r?\n/));
    if (found) {
      this.line = found.line + 1;
      this.setSizes(found.labels);
    }
    const r = houseText(text, found?.labels ?? [''], this.size ?? 0);
    this.skipped.push(...r.dropped);
    this.dyeNames = r.yarns;
    return r.text;
  }

  /** Patron anglais abrege, ramene aux tournures courantes. */
  private unabridged(text: string): string {
    const line = text.split(/\r?\n/).map((s) => this.re.size.exec(s)?.[1]).find((x) => x !== undefined && x !== '');
    const labels = this.sizes ?? (line === undefined ? [] : sizeLabels(line));
    const { size = 0 } = this.opts;
    const at = typeof size === 'number' ? size : labels.findIndex((x) => x.toLowerCase() === size.toLowerCase());
    const r = longhand(text, labels, this.size ?? Math.max(0, at));
    this.skipped.push(...r.dropped);
    return r.text;
  }

  override read(source: string): TextResult {
    let text = this.withoutStars(this.lang === 'fr' && isNoro(source) ? noroText(source) : this.housed(source));
    if (!this.house) this.findSizes(text);
    if (this.lang === 'en') text = this.unabridged(text);
    this.scan(text);
    const r = super.read(text);
    return { ...r, skipped: this.skipped, translated: this.translated, ...(this.variants.length > 0 ? { variants: this.variants } : {}),
      ...(this.choices.length > 0 ? { choices: this.choices } : {}),
      ...(this.asked.length > 0 ? { lengths: this.asked } : {}),
      ...(this.rows === undefined ? {} : { rowsPer10: this.firstGauge ?? this.rows }) };
  }
}

/** Retire les groupes vides laisses par des instructions incomprises ; un rang vide est tricote uni (l'erreur est signalee). */
function solid(b: RowBlock): void {
  if (isRepeat(b)) {
    b.repeat.forEach(solid);
    return;
  }
  const full = (items: Item[]): Item[] => items.flatMap((i): Item[] => {
    if (!('rep' in i)) return [i];
    i.rep = full(i.rep);
    return i.rep.length > 0 ? [i] : [];
  });
  b.row = full(b.row);
  if (b.row.length === 0) b.row.push({ st: 'k', until: 0 });
}

/** Lit un patron publie : un paragraphe par ligne, titres de section en « ### » (voir `src/pdf/`). */
export function readProse(text: string, lang: Lang, opts: ReadOptions = {}): TextResult {
  return new ProseReader(lang, opts).read(text);
}
