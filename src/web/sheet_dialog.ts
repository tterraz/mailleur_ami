// Fenetre « Fiche… » : titre, notes, pieces et mailles montees du patron ouvert.

import { fileSheet } from '../app/index.ts';
import { EditRefused, sheetOf } from '../edit/index.ts';
import type { NewPiece, PieceSheet, Sheet } from '../edit/index.ts';
import { byId, h } from './dom.ts';
import type { Store } from './store.ts';

interface Line {
  row: HTMLElement;
  read(): PieceSheet | NewPiece;
}

const count = (value: number, min: number): HTMLInputElement => h('input', { type: 'number', min: String(min), max: '2000', value: String(value), required: true });

export class SheetDialog {
  private readonly store: Store;
  private readonly say: (text: string) => void;
  private readonly dialog = byId('sheet') as HTMLDialogElement;
  private readonly title = byId('sheet-title') as HTMLInputElement;
  private readonly notes = byId('sheet-notes') as HTMLTextAreaElement;
  private readonly refusal = byId('sheet-refusal');
  private lines: Line[] = [];

  constructor(store: Store, say: (text: string) => void) {
    this.store = store;
    this.say = say;
    byId('sheet-add').onclick = () => {
      const line = this.fresh();
      this.lines.push(line);
      this.show();
      line.row.querySelector('input')?.focus();
    };
    byId('sheet-cancel').onclick = () => this.dialog.close();
    (byId('sheet-form') as HTMLFormElement).onsubmit = (e) => {
      e.preventDefault(); // un refus laisse la fenetre ouverte
      this.accept();
    };
  }

  open(): void {
    const { pattern } = this.store.state.doc;
    if (!pattern) {
      this.say('Aucun patron ouvert.');
      return;
    }
    const sheet = sheetOf(pattern);
    this.title.value = sheet.title;
    this.notes.value = sheet.notes;
    this.refusal.textContent = '';
    this.lines = sheet.pieces.map((p) => this.known(p as PieceSheet));
    this.show();
    this.dialog.showModal();
  }

  private known({ from, name, stitches }: PieceSheet): Line {
    const label = this.name(name);
    const sts = stitches === undefined ? undefined : count(stitches, 0);
    return this.line(label, sts ? [h('label', {}, 'Monter ', sts, ' m.')] : [h('span', { className: 'hint', textContent: 'part d\'une autre pièce' })],
      () => ({ from, name: label.value.trim(), ...(sts ? { stitches: sts.valueAsNumber } : {}) }));
  }

  private fresh(): Line {
    const label = this.name('');
    const [sts, rows] = [count(20, 1), count(20, 1)];
    const construction = h('select', { ariaLabel: 'Tricot' }, h('option', { value: 'flat', textContent: 'à plat' }), h('option', { value: 'round', textContent: 'en rond' }));
    return this.line(label, [h('label', {}, 'Monter ', sts, ' m.'), h('label', {}, rows, ' rangs'), construction],
      () => ({ name: label.value.trim(), stitches: sts.valueAsNumber, rows: rows.valueAsNumber, construction: construction.value as NewPiece['construction'] }));
  }

  private name(value: string): HTMLInputElement {
    return h('input', { className: 'piece-name', value, placeholder: 'Nom de la pièce', maxLength: 80, ariaLabel: 'Nom de la pièce' });
  }

  private line(name: HTMLInputElement, fields: HTMLElement[], read: Line['read']): Line {
    const line: Line = { read, row: h('div', { className: 'piece' }, name, ...fields, h('button', { type: 'button', className: 'tool', textContent: 'Retirer', onclick: () => {
      this.lines = this.lines.filter((x) => x !== line);
      this.show();
    } })) };
    return line;
  }

  private show(): void {
    byId('sheet-pieces').replaceChildren(...this.lines.map((l) => l.row));
  }

  private accept(): void {
    const { works, doc, piece } = this.store.state;
    const sheet: Sheet = { title: this.title.value, notes: this.notes.value, pieces: this.lines.map((l) => l.read()) };
    try {
      const filed = fileSheet(works, doc, sheet, Date.now());
      this.dialog.close();
      if (!filed) return;
      const added = sheet.pieces.findIndex((x) => !('from' in x));
      this.store.commit(filed.doc, new Set(), added >= 0 ? added : filed.moved[piece] ?? 0, filed.works);
      this.say(filed.warning ?? '');
    } catch (e) {
      if (!(e instanceof EditRefused)) throw e;
      this.refusal.textContent = e.message;
    }
  }
}
