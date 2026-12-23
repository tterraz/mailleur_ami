// Patron ecrit : texte reecrit depuis le modele, dont chaque morceau choisit ses points, ou texte du fichier ouvert
// avec les lignes signalees.

import { EMPTY, progressOf, selectPath, sourceKeys, toggle } from '../app/index.ts';
import { pathKey, within } from '../model/index.ts';
import type { Path } from '../model/index.ts';
import { writeLines } from '../text/index.ts';
import { h } from './dom.ts';
import type { State, Store } from './store.ts';

/** Morceau affiche et chemin de l'element du patron qu'il ecrit. */
interface Piece {
  element: HTMLElement;
  path: Path;
}

export class TextView {
  private readonly store: Store;
  private readonly host: HTMLElement;
  private readonly tabs: Record<'fr' | 'en' | 'source' | 'pdf', HTMLButtonElement>;
  private pieces: Piece[] = [];

  constructor(store: Store, tabs: HTMLElement, host: HTMLElement) {
    this.store = store;
    this.host = host;
    const tab = (textContent: string, title: string, change: Partial<State>): HTMLButtonElement =>
      h('button', { className: 'tab', textContent, title, onclick: () => store.set(change) });
    this.tabs = {
      fr: tab('FR', 'Patron en français', { lang: 'fr', text: 'pattern' }),
      en: tab('EN', 'Patron en anglais', { lang: 'en', text: 'pattern' }),
      source: tab('Original', 'Texte du fichier ouvert', { text: 'source' }),
      pdf: tab('PDF', 'PDF ouvert', { text: 'pdf' }),
    };
    tabs.append(this.tabs.fr, this.tabs.en, this.tabs.source, this.tabs.pdf);
    host.onclick = (e) => this.click(e);
    store.subscribe((s, p) => this.update(s, p));
  }

  private update(s: State, p: State | undefined): void {
    this.tabs.pdf.hidden = !s.pdf;
    this.host.hidden = s.text === 'pdf';
    const redraw = !p || s.doc !== p.doc || s.lang !== p.lang || s.text !== p.text;
    if (redraw) {
      const scroll = this.host.scrollTop;
      const on = s.text === 'pattern' ? s.lang : s.text;
      for (const [k, b] of Object.entries(this.tabs)) b.classList.toggle('on', k === on);
      this.tabs.fr.disabled = this.tabs.en.disabled = !s.doc.pattern;
      this.pieces = [];
      this.host.replaceChildren(...(s.text === 'source' ? this.source(s) : s.text === 'pdf' ? [] : this.pattern(s)));
      // Une modification garde la page en place ; un autre patron repart du debut.
      this.host.scrollTop = p && s.doc.source === p.doc.source && s.text === p.text ? scroll : 0;
    }
    if (!p || s.doc.source !== p.doc.source || s.piece !== p.piece) this.showPiece(s.piece);
    if (redraw || s.selection !== p?.selection || s.piece !== p.piece || s.works !== p.works || s.follow !== p.follow) this.highlight(s);
    if (s.text === 'source' && s.line !== undefined && (redraw || s.line !== p?.line)) {
      this.host.children[s.line - 1]?.scrollIntoView({ block: 'center' });
    }
  }

  /** Fait defiler jusqu'au debut de la piece s'il est hors de vue (notes longues d'un patron publie). */
  private showPiece(piece: number): void {
    const start = this.pieces.find(({ path }) => path[1] === piece)?.element.parentElement;
    if (!start) return;
    const [box, line] = [this.host.getBoundingClientRect(), start.getBoundingClientRect()];
    if (line.bottom > box.bottom || line.top < box.top) this.host.scrollTop += line.top - box.top - 10;
  }

  private source(s: State): HTMLElement[] {
    const marks = new Map<number, string[]>();
    for (const d of s.doc.diagnostics) {
      if (d.line !== undefined) marks.set(d.line, [...(marks.get(d.line) ?? []), d.message]);
    }
    return s.doc.source.split(/\r?\n/).map((line, i) => {
      const notes = marks.get(i + 1);
      return h('div', { className: `source${notes ? ' marked' : ''}`, textContent: line, title: notes?.join('\n') ?? '' });
    });
  }

  private pattern(s: State): HTMLElement[] {
    if (!s.doc.pattern) return [];
    const faults = s.doc.diagnostics.filter((d) => d.path.length > 0);
    return writeLines(s.doc.pattern, s.lang).map((line) => {
      const row = h('div', { className: 'line' });
      for (const { text, path } of line) {
        const title = /^#+ /.exec(text);
        const e = h(title ? 'strong' : 'span', { textContent: title ? text.slice(title[0].length) : text });
        row.append(e);
        if (!path) continue;
        e.dataset['piece'] = String(this.pieces.length);
        this.pieces.push({ element: e, path });
        const notes = faults.filter((d) => within(d.path, path) && !this.finer(d.path, path, line.map((x) => x.path)));
        if (notes.length === 0) continue;
        e.classList.add(notes.some((d) => d.severity === 'error') ? 'error' : 'warning');
        e.title = notes.map((d) => d.message).join('\n');
      }
      return row;
    });
  }

  /** Vrai si un autre morceau de la ligne ecrit plus precisement l'element `path` que `owner`. */
  private finer(path: Path, owner: Path, others: readonly (Path | undefined)[]): boolean {
    return others.some((o) => o !== undefined && o.length > owner.length && within(path, o));
  }

  private highlight(s: State): void {
    const f = s.doc.fabrics[s.piece];
    const sel = s.selection;
    const keys = f ? sourceKeys(f, sel) : new Set<string>();
    let first: HTMLElement | undefined;
    const lines = new Set<HTMLElement>();
    for (const { element, path } of this.pieces) {
      const on = sel.path ? within(path, sel.path) : keys.has(pathKey(path));
      element.classList.toggle('on', on);
      const line = element.parentElement;
      if (!on || !line) continue;
      first ??= element;
      lines.add(line);
    }
    const row = s.follow ? f?.rows[progressOf(s.works, s.doc, s.piece).done - 1]?.source.path : undefined;
    const now = row && this.pieces.find(({ path }) => pathKey(path) === pathKey(row))?.element.parentElement;
    for (const line of this.host.children) {
      line.classList.toggle('current', lines.has(line as HTMLElement));
      line.classList.toggle('now', line === now);
    }
    if (first && s.origin !== 'text') first.scrollIntoView({ block: 'nearest' });
  }

  private click(e: MouseEvent): void {
    const target = (e.target as HTMLElement).closest<HTMLElement>('[data-piece]');
    const piece = target ? this.pieces[Number(target.dataset['piece'])] : undefined;
    const s = this.store.state;
    if (!piece) {
      if (s.text === 'pattern') this.store.select(EMPTY, 'text');
      return;
    }
    if (piece.path[0] !== 'pieces') return;
    const index = Number(piece.path[1]);
    const f = s.doc.fabrics[index];
    if (!f) return;
    const sel = selectPath(f, piece.path);
    const add = (e.ctrlKey || e.metaKey || e.shiftKey) && index === s.piece;
    this.store.set({ piece: index, selection: add ? toggle(s.selection, sel) : sel, origin: 'text' });
  }
}
