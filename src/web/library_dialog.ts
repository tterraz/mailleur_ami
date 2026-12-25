// « Mes ouvrages » : liste des ouvrages gardes dans le navigateur, a rouvrir, recommencer, supprimer ou emporter.

import { nameOf } from '../app/index.ts';
import type { PackedWork, SavedWork } from '../app/index.ts';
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

export class LibraryDialog {
  private readonly dialog = byId('library') as HTMLDialogElement;
  private readonly library: Library;
  private readonly actions: LibraryActions;
  private removed: PackedWork | undefined;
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
    this.dialog.onclose = () => { this.removed = this.naming = undefined; };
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

  private async remove(work: SavedWork): Promise<void> {
    this.removed = await this.library.remove(work);
    this.actions.removed(work);
    this.tell(`« ${nameOf(work)} » supprimé.`);
  }

  private async restore(): Promise<void> {
    const { removed } = this;
    if (!removed) return;
    this.removed = undefined;
    await this.library.unpack(removed);
    this.tell('');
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
    byId('library-list').replaceChildren(...(all.length === 0 ? [h('p', { className: 'empty', textContent: 'Aucun ouvrage gardé : un patron ouvert ou créé se range ici tout seul.' })]
      : all.map((w) => this.row(w))));
    byId('library-restore').hidden = !this.removed;
    (byId('library-export') as HTMLButtonElement).disabled = all.length === 0;
    byId('library-note').textContent = [this.message, this.library.kept ? 'Gardés dans ce navigateur seulement : « Tout exporter » en fait un fichier, à ouvrir sur un autre appareil.'
      : 'Ce navigateur refuse de garder les ouvrages : les exporter avant de quitter la page.'].filter((x) => x !== '').join(' ');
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
      h('button', { className: 'tool', textContent: 'Supprimer', onclick: () => void this.remove(work) }));
  }
}
