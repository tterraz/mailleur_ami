// Ecran etroit : un seul volet a la fois, choisi par la barre du bas, pour que la page elle-meme ne defile jamais (style.css).
// Sur un grand ecran, tout est visible et rien d'ici ne se voit.

import { byId, h } from './dom.ts';
import type { State, Store } from './store.ts';

/** Volets : patron ecrit, vue du milieu, outils sous cette vue. */
type Panel = 'text' | 'view' | 'side';
/** Ecran etroit ou bas : meme condition que style.css. */
const NARROW = window.matchMedia('(max-width: 900px), (max-height: 500px)');
/** Reglages de l'en-tete a replier sous le bouton, le premier d'abord, quand la ligne deborde sur un grand ecran. */
const FOLDABLE = ['#ways', 'label:has(#gauge)', 'label:has(#variants)', '#new', '#export', '#open', '#works'] as const;
const VIEWS = { chart: 'Diagramme', fabric: 'Tricot' } as const;

/** Onglets d'un ecran etroit : `away` marque les volets non choisis, que seul cet ecran cache. Rend de quoi en choisir un. */
export function paneTabs(bar: HTMLElement, panes: readonly (readonly [string, HTMLElement])[], shown: () => void = () => undefined): (at: number) => void {
  const pick = (at: number): void => {
    panes.forEach(([, pane], i) => {
      tabs[i]?.classList.toggle('on', i === at);
      pane.classList.toggle('away', i !== at);
    });
    shown();
  };
  const tabs = panes.map(([textContent], i) => h('button', { className: 'tab', textContent, onclick: () => pick(i) }));
  bar.append(...tabs);
  pick(0);
  return pick;
}

export class Panels {
  private readonly store: Store;
  private readonly bar = new Map<Panel | State['view'], HTMLButtonElement>();
  private panel: Panel = 'view';

  constructor(store: Store) {
    this.store = store;
    const item = (key: Panel | State['view'], textContent: string, onclick: () => void): void => {
      this.bar.set(key, h('button', { textContent, onclick }));
    };
    item('text', 'Patron', () => this.show('text'));
    for (const view of ['chart', 'fabric'] as const) {
      item(view, VIEWS[view], () => {
        this.show('view');
        store.set({ view });
      });
    }
    // Toucher de nouveau rend toute la hauteur a la vue
    item('side', 'Outils', () => this.show(this.panel === 'side' ? 'view' : 'side'));
    byId('panels').append(...this.bar.values());
    this.sideTabs();
    this.header();
    this.show('view');
    store.subscribe((s, p) => this.update(s, p));
  }

  private show(panel: Panel): void {
    this.panel = panel;
    document.body.dataset['panel'] = panel;
    this.mark();
  }

  private mark(): void {
    for (const [key, b] of this.bar) {
      const on = key === this.panel || (this.panel !== 'text' && key === this.store.state.view);
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    }
  }

  private update(s: State, p: State | undefined): void {
    if (s.view !== p?.view) this.mark();
    if (!p) return;
    if (s.follow !== p.follow || s.doc.source !== p.doc.source) this.show(this.panel === 'text' || s.follow !== p.follow ? 'view' : this.panel);
    // Passage du patron montre depuis le volet Controle
    else if (this.panel === 'side' && s.doc === p.doc && (s.text !== p.text || s.line !== p.line)) this.show('text');
  }

  /** Rubriques des outils : un titre, puis son contenu. */
  private sideTabs(): void {
    const titles = [...byId('side').querySelectorAll<HTMLElement>(':scope > h2')];
    paneTabs(byId('side-tabs'), titles.map((t) => [t.textContent ?? '', t.nextElementSibling as HTMLElement]));
  }

  /** Tient l'en-tete sur une ligne : replie juste assez de reglages (`fold`). A rappeler quand son contenu ou la largeur change.
      Tout est mesure d'un trait, sur une ligne forcee : ni etat intermediaire a l'ecran, ni hauteur qui bouge. */
  fitHeader(): void {
    const header = document.querySelector('header') as HTMLElement;
    const parts = FOLDABLE.map((selector) => header.querySelector(selector) as HTMLElement);
    const focused = document.activeElement;
    header.classList.remove('tight');
    for (const part of parts) part.classList.remove('fold');
    if (NARROW.matches) return;
    header.classList.add('measuring');
    const end = header.getBoundingClientRect().right - parseFloat(getComputedStyle(header).paddingRight);
    const overflows = (): boolean => Math.max(...[...header.children].map((e) => e.getBoundingClientRect().right)) > end + 0.01;
    for (const part of parts) {
      if (!overflows()) break;
      header.classList.add('tight');
      part.classList.add('fold');
    }
    header.classList.remove('measuring');
    // Une commande repliee ne garde pas le clavier : il passe au bouton qui la montre
    if (!header.classList.contains('open') && parts.some((e) => e.classList.contains('fold') && e.contains(focused))) byId('menu-toggle').focus();
  }

  /** Taille, fil, fichiers : replies sous un bouton. */
  private header(): void {
    const [toggle, header] = [byId('menu-toggle'), document.querySelector('header') as HTMLElement];
    const open = (on: boolean): void => {
      header.classList.toggle('open', on);
      toggle.setAttribute('aria-expanded', String(on));
    };
    toggle.onclick = () => open(!header.classList.contains('open'));
    document.addEventListener('click', (e) => {
      if (!header.contains(e.target as Node)) open(false);
    });
    for (const id of ['works', 'new', 'open', 'jacquard', 'follow-toggle', 'export-menu']) byId(id).addEventListener('click', () => open(false));
    window.addEventListener('resize', () => this.fitHeader());
  }
}
