// Menu d'accueil, montre a l'ouverture de la page : reprendre, nouveau patron, ouvrir un fichier, projet vide.

import { byId, h } from './dom.ts';

export interface Choice {
  id: string;
  title: string;
  hint: string;
  run(): void;
  /** Le menu reste derriere : l'ouverture d'un fichier peut etre abandonnee. */
  stays?: boolean;
}

export class Welcome {
  private readonly dialog = byId('welcome') as HTMLDialogElement;

  constructor(choices: readonly Choice[]) {
    byId('welcome-choices').append(...choices.map((c) => h('button', { type: 'button', id: `welcome-${c.id}`, onclick: () => {
      if (!c.stays) this.close();
      c.run();
    } }, h('b', { textContent: c.title }), h('span', { textContent: c.hint }))));
  }

  open(): void {
    this.dialog.showModal();
  }

  close(): void {
    this.dialog.close();
  }
}
