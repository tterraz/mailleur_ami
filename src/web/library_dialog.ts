// « Mes ouvrages » : liste des ouvrages gardes dans le navigateur, a rouvrir, recommencer, supprimer ou emporter ;
// « Faire de la place… » en montre la taille, et en supprime plusieurs a la fois, ou seulement leurs PDF.

import { nameOf } from '../app/index.ts';
import type { PackedWork, PdfData, SavedWork } from '../app/index.ts';
import { byId, h } from './dom.ts';
import type { Library } from './library.ts';

export interface LibraryActions {
  open(work: SavedWork): void;
  /** Meme patron d'origine, sans modifications ni avancement. */
  again(work: SavedWork): void;
  removed(work: SavedWork): void;
  renamed(): void;
  import(): void;
  export(): Promise<void>;
  /** Ouvrage montre dans la page. */
  current(): string;
}

const DAY = new Intl.DateTimeFormat('fr', { day: 'numeric', month: 'long', year: 'numeric' });

function facts({ size, edited, done, rows, when }: SavedWork): string {
  return [size === '' ? '' : `taille ${size}`, edited ? 'modifié' : '',
    done === 0 ? '' : done === rows ? 'tricoté' : `${done} rang${done > 1 ? 's' : ''} sur ${rows}`, DAY.format(when)].filter((x) => x !== '').join(' · ');
}

const several = (n: number, word: string): string => `${n} ${word}${n > 1 ? 's' : ''}`;
const weight = (bytes: number): string => (bytes < 1e5 ? `${Math.max(1, Math.round(bytes / 1e3))} Ko` : `${(bytes / 1e6).toFixed(1).replace('.', ',')} Mo`);

/** Choix des ouvrages a supprimer. */
interface Cleaning {
  chosen: Set<string>;
  /** Octets de chaque PDF. */
  pdfs: ReadonlyMap<string, number>;
}

export class LibraryDialog {
  private readonly dialog = byId('library') as HTMLDialogElement;
  private readonly library: Library;
  private readonly actions: LibraryActions;
  /** Rend ce qui vient d'etre supprime. */
  private undo: (() => Promise<void>) | undefined;
  private cleaning: Cleaning | undefined;
  private message = '';
  /** Ouvrage dont le nom est en cours de changement. */
  private naming: string | undefined;

  constructor(library: Library, actions: LibraryActions) {
    this.library = library;
    this.actions = actions;
    byId('library-close').onclick = () => this.close();
    byId('library-import').onclick = () => actions.import();
    byId('library-export').onclick = async () => {
      this.tell('Préparation du fichier…');
      await actions.export();
      this.tell('');
    };
    byId('library-restore').onclick = () => void this.restore();
    byId('library-clean').onclick = () => void this.clean();
    byId('library-done').onclick = () => {
      this.cleaning = undefined;
      this.tell('');
    };
    byId('library-all').onclick = () => {
      const { all } = this.library;
      const { chosen } = this.cleaning as Cleaning;
      const whole = this.chosen().length === all.length;
      for (const w of all) if (whole) chosen.delete(w.id); else chosen.add(w.id);
      this.show();
    };
    byId('library-drop').onclick = () => void this.remove(this.chosen());
    byId('library-drop-pdf').onclick = () => void this.removePdfs(this.withPdf());
    this.dialog.onclose = () => { this.undo = this.naming = this.cleaning = undefined; };
  }

  open(message = ''): void {
    this.tell(message);
    if (!this.dialog.open) this.dialog.showModal();
  }

  close(): void {
    this.dialog.close();
  }

  private tell(message: string): void {
    this.message = message;
    this.show();
  }

  private async remove(works: readonly SavedWork[]): Promise<void> {
    const [first] = works;
    if (!first) return;
    const packs: PackedWork[] = [];
    for (const w of works) {
      packs.push(await this.library.remove(w));
      this.actions.removed(w);
    }
    this.undo = async () => { for (const p of packs) await this.library.unpack(p); };
    await this.weigh();
    this.tell(works.length === 1 ? `« ${nameOf(first)} » supprimé.` : `${several(works.length, 'ouvrage')} supprimés.`);
  }

  /** Patrons, modifications et avancement restent. */
  private async removePdfs(works: readonly SavedWork[]): Promise<void> {
    const pdfs: { id: string; pdf: PdfData | undefined }[] = [];
    for (const { id } of works) pdfs.push({ id, pdf: await this.library.removePdf(id) });
    this.undo = async () => { for (const { id, pdf } of pdfs) if (pdf) await this.library.putPdf(id, pdf); };
    await this.weigh();
    this.tell(`${works.length} PDF enlevé${works.length > 1 ? 's' : ''} ; ouvrir de nouveau le fichier le remet.`);
  }

  private async restore(): Promise<void> {
    const { undo } = this;
    this.undo = undefined;
    await undo?.();
    await this.weigh();
    this.tell('');
  }

  private async clean(): Promise<void> {
    this.naming = undefined;
    this.cleaning = { chosen: new Set(), pdfs: await this.library.pdfSizes() };
    this.tell('');
  }

  /** Apres un changement, la place prise et ce qui reste choisi. */
  private async weigh(): Promise<void> {
    if (this.cleaning) await this.clean();
  }

  private chosen(): SavedWork[] {
    return this.library.all.filter((w) => this.cleaning?.chosen.has(w.id));
  }

  private withPdf(): SavedWork[] {
    return this.chosen().filter((w) => this.pdfSize(w) > 0);
  }

  private pdfSize({ id }: SavedWork): number {
    return this.cleaning?.pdfs.get(id) ?? 0;
  }

  private size(work: SavedWork): number {
    return JSON.stringify(work).length + this.pdfSize(work);
  }

  /** Un nom vide rend celui du patron. */
  private async rename(work: SavedWork, name: string): Promise<void> {
    this.naming = undefined;
    // L'ouvrage a pu avancer dans un autre onglet ; la date bouge a peine : l'ordre reste, et l'import voit le changement
    const { label: _, ...rest } = this.library.get(work.id) ?? work;
    await this.library.put({ ...rest, when: rest.when + 1, ...(name === '' || name === work.title ? {} : { label: name }) });
    this.actions.renamed();
    this.show();
  }

  private show(): void {
    const { all } = this.library;
    const { cleaning } = this;
    for (const x of this.dialog.querySelectorAll<HTMLElement>('.cleaning')) x.hidden = !cleaning;
    for (const x of this.dialog.querySelectorAll<HTMLElement>('.keeping')) x.hidden = cleaning !== undefined;
    byId('library-restore').hidden = !this.undo;
    if (cleaning && all.length > 0) {
      const sized = all.map((work) => ({ work, size: this.size(work) })).sort((a, b) => b.size - a.size);
      byId('library-list').replaceChildren(...sized.map(({ work, size }) => this.choice(work, size, cleaning)));
      this.showChosen();
      return;
    }
    byId('library-list').replaceChildren(...(all.length === 0 ? [h('p', { className: 'empty', textContent: 'Aucun ouvrage gardé : un patron ouvert ou créé se range ici tout seul.' })]
      : all.map((w) => this.row(w))));
    if (cleaning) this.showChosen();
    (byId('library-clean') as HTMLButtonElement).disabled = all.length === 0;
    (byId('library-export') as HTMLButtonElement).disabled = all.length === 0;
    if (!cleaning) byId('library-note').textContent = [this.message, this.library.kept ? 'Gardés dans ce navigateur seulement : « Tout exporter » en fait un fichier, à ouvrir sur un autre appareil.'
      : 'Ce navigateur refuse de garder les ouvrages, ou il est plein : faire de la place, ou les exporter avant de quitter la page.'].filter((x) => x !== '').join(' ');
  }

  /** Ouvrage a cocher, le plus lourd d'abord. */
  private choice(work: SavedWork, size: number, { chosen }: Cleaning): HTMLElement {
    const box = h('input', { type: 'checkbox', checked: chosen.has(work.id), onchange: () => {
      if (box.checked) chosen.add(work.id);
      else chosen.delete(work.id);
      this.showChosen();
    } });
    const pdf = this.pdfSize(work);
    return h('label', { className: 'work work-pick' }, box, h('div', { className: 'work-open' }, h('b', { textContent: nameOf(work) }),
      h('span', { textContent: `${weight(size)}${pdf > 0 ? `, dont PDF ${weight(pdf)}` : ''} · ${work.id === this.actions.current() ? 'ouvert · ' : ''}${facts(work)}` })));
  }

  /** Ce que les cases cochees permettent, et la place qu'elles rendent. */
  private showChosen(): void {
    const { all } = this.library;
    const [chosen, pdfs] = [this.chosen(), this.withPdf()];
    const total = (works: readonly SavedWork[], of: (w: SavedWork) => number): string => weight(works.reduce((t, w) => t + of(w), 0));
    const button = (id: string, disabled: boolean, textContent: string): void => { Object.assign(byId(id), { disabled, textContent }); };
    button('library-all', all.length === 0, all.length > 0 && chosen.length === all.length ? 'Ne rien choisir' : 'Tout choisir');
    button('library-drop-pdf', pdfs.length === 0, pdfs.length === 0 ? 'Enlever les PDF' : `Enlever ${pdfs.length} PDF (${total(pdfs, (w) => this.pdfSize(w))})`);
    button('library-drop', chosen.length === 0, chosen.length === 0 ? 'Supprimer' : `Supprimer ${several(chosen.length, 'ouvrage')} (${total(chosen, (w) => this.size(w))})`);
    byId('library-note').textContent = [this.message, all.length === 0 ? 'Plus aucun ouvrage gardé.' : `${several(all.length, 'ouvrage')}, ${total(all, (w) => this.size(w))}.`,
      'Sans son PDF, un ouvrage garde son patron, ses modifications et son avancement.', '« Rétablir » annule la dernière suppression tant que cette fenêtre est ouverte.'].filter((x) => x !== '').join(' ');
  }

  private row(work: SavedWork): HTMLElement {
    if (work.id === this.naming) {
      const name = h('input', { value: nameOf(work), maxLength: 100, ariaLabel: 'Nom de l\'ouvrage' });
      const form = h('form', { className: 'work', onsubmit: (e) => {
        e.preventDefault();
        void this.rename(work, name.value.trim());
      } }, name, h('button', { className: 'tool', textContent: 'Renommer' }));
      queueMicrotask(() => name.select());
      return form;
    }
    const current = work.id === this.actions.current();
    return h('div', { className: `work${current ? ' on' : ''}` },
      h('button', { className: 'work-open', onclick: () => this.actions.open(work) }, h('b', { textContent: nameOf(work) }),
        h('span', { textContent: `${current ? 'ouvert · ' : ''}${facts(work)}` })),
      h('button', { className: 'tool', textContent: '✎', title: 'Renommer', ariaLabel: 'Renommer', onclick: () => {
        this.naming = work.id;
        this.show();
      } }),
      h('button', { className: 'tool', textContent: 'Recommencer à neuf', title: 'Un autre exemplaire du patron d\'origine, sans les modifications ni l\'avancement ; celui-ci reste',
        onclick: () => this.actions.again(work) }),
      h('button', { className: 'tool', textContent: 'Supprimer', onclick: () => void this.remove([work]) }));
  }
}
