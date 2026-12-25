// Fenetre de traduction d'une phrase du patron. Une traduction n'est retenue que si l'outil la comprend.

import { reopen } from '../app/index.ts';
import type { PatternDocument } from '../app/index.ts';
import { PHRASE_EXAMPLES, findPhrase } from '../text/index.ts';
import type { Phrase } from '../text/index.ts';
import { byId, h } from './dom.ts';
import type { PhraseBook } from './phrase_book.ts';
import type { Store } from './store.ts';

const LANGUAGE = { fr: 'français', en: 'anglais' };

export class TranslateDialog {
  private readonly store: Store;
  private readonly book: PhraseBook;
  private readonly say: (text: string) => void;
  private readonly reread: (doc: PatternDocument) => boolean;
  private readonly dialog = byId('translate') as HTMLDialogElement;
  private readonly text = byId('translate-text') as HTMLTextAreaElement;
  private readonly problems = byId('translate-problems');
  private readonly forgetButton = byId('translate-forget');
  private phrase = '';

  /** `reread` montre le patron relu ; vrai s'il devient un autre ouvrage. */
  constructor(store: Store, book: PhraseBook, say: (text: string) => void, reread: (doc: PatternDocument) => boolean) {
    this.store = store;
    this.book = book;
    this.say = say;
    this.reread = reread;
    (byId('translate-form') as HTMLFormElement).onsubmit = (e) => {
      e.preventDefault(); // la fenetre reste ouverte tant que la traduction n'est pas comprise
      this.accept(this.text.value.trim());
    };
    byId('translate-cancel').onclick = () => this.dialog.close();
    byId('translate-ignore').onclick = () => this.accept('');
    this.forgetButton.onclick = () => this.forget();
  }

  open(phrase: string): void {
    const { lang } = this.store.state.doc;
    const known = findPhrase(this.book.all, lang, phrase);
    this.phrase = phrase;
    byId('translate-phrase').textContent = phrase;
    byId('translate-lang').textContent = LANGUAGE[lang];
    byId('translate-examples').textContent = PHRASE_EXAMPLES[lang].join('\n');
    this.text.value = known?.text || phrase;
    this.forgetButton.hidden = !known;
    this.problems.replaceChildren();
    this.dialog.showModal();
    this.text.focus();
  }

  private accept(text: string): void {
    const p: Phrase = { lang: this.store.state.doc.lang, source: this.phrase, text };
    const phrases = this.book.with(p);
    const doc = reopen(this.store.state.doc, { phrases });
    const errors = doc.reading.filter((d) => d.severity === 'error' && d.phrase === this.phrase);
    if (errors.length > 0) {
      this.problems.replaceChildren(...errors.map((d) => h('p', { className: 'card bad', textContent: d.message })));
      return;
    }
    const kept = this.book.keep(phrases);
    this.dialog.close();
    this.show(doc, `${text === '' ? 'Phrase laissée de côté' : 'Traduction retenue'}${
      kept ? '' : ' pour cette page seulement (le navigateur ne garde rien) : l\'exporter'}`);
  }

  private forget(): void {
    const { lang } = this.store.state.doc;
    const known = findPhrase(this.book.all, lang, this.phrase);
    if (known) this.book.forget(known.phrase);
    this.dialog.close();
    this.show(reopen(this.store.state.doc, { phrases: this.book.all }), 'Traduction oubliée');
  }

  /** Montre le patron relu sans quitter l'onglet ni la piece. */
  show(doc: PatternDocument, message: string): void {
    const { text, lang } = this.store.state;
    const apart = this.reread(doc);
    this.store.set({ lang, text: text === 'pattern' && !doc.pattern ? 'source' : text });
    const errors = doc.reading.filter((d) => d.severity === 'error').length;
    this.say(`${message} ; ${errors === 0 ? 'plus rien à traduire' : `encore ${errors} passage${errors > 1 ? 's' : ''} à traduire`}${
      apart ? '. Relu dans un nouvel ouvrage : le précédent reste dans « Mes ouvrages », avec tes modifications' : ''}`);
  }
}
