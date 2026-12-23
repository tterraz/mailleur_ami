// Type d'ouvrage, dans la barre de l'onglet Tricot : celui que l'application devine, ou celui que l'utilisateur choisit quand
// elle se trompe. La liste ne propose que ce que les pieces permettent d'enfiler.

import { wearAs } from '../app/index.ts';
import type { Wear } from '../app/index.ts';
import { h } from './dom.ts';
import { kindOf } from './store.ts';
import type { State, Store } from './store.ts';

const LABELS: Record<Wear, string> = {
  torso: 'Haut', head: 'Bonnet', neck: 'Tour de cou', hand: 'Moufle ou gant', foot: 'Chaussette', pieces: 'Pièce par pièce',
};
const AUTO = 'auto';

export class KindMenu {
  readonly select = h('select', { id: 'kind', className: 'tab', title: 'Type d\'ouvrage : sur quel corps le montrer' });
  private readonly store: Store;
  private listed = '';

  constructor(store: Store) {
    this.store = store;
    this.select.onchange = () => this.choose(this.select.value);
    store.subscribe((s, p) => {
      if (s.doc !== p?.doc || s.piece !== p.piece || s.volume !== p.volume) this.update(s);
    });
  }

  private choose(value: string): void {
    const s = this.store.state;
    const kind = kindOf(s);
    if (kind) this.store.commit(wearAs(s.doc, kind.piece, value === AUTO ? undefined : value as Wear), s.selection.nodes);
  }

  private update(s: State): void {
    const kind = s.volume ? kindOf(s) : undefined;
    this.select.hidden = !kind || kind.stands.length === 0;
    if (!kind) return;
    const auto = `Auto : ${LABELS[kind.guess ?? 'pieces'].toLowerCase()}`;
    const listed = [auto, ...kind.stands].join();
    if (listed !== this.listed) {
      this.listed = listed;
      this.select.replaceChildren(h('option', { value: AUTO, textContent: auto }),
        ...[...kind.stands, 'pieces' as const].map((value) => h('option', { value, textContent: LABELS[value] })));
    }
    this.select.value = kind.chosen ?? AUTO;
  }
}
