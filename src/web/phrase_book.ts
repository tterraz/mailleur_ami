// Traductions retenues dans le navigateur, communes a tous les patrons.

import { readPhrases, samePhrase, writePhrases } from '../text/index.ts';
import type { Phrase } from '../text/index.ts';

const KEY = 'mailleur-ami.traductions';

export class PhraseBook {
  private phrases: Phrase[] = [];

  constructor() {
    try {
      this.phrases = readPhrases(localStorage.getItem(KEY) ?? '') ?? [];
    } catch { /* stockage absent : les traductions durent le temps de la page */ }
  }

  get all(): readonly Phrase[] {
    return this.phrases;
  }

  /** Les memes, avec `p` a la place de la traduction precedente de cette phrase. */
  with(p: Phrase): Phrase[] {
    return [...this.phrases.filter((x) => !samePhrase(x, p)), p];
  }

  /** Faux si le navigateur n'a pas pu les garder : elles sont perdues en quittant la page. */
  keep(phrases: Phrase[]): boolean {
    this.phrases = phrases;
    try {
      localStorage.setItem(KEY, writePhrases(phrases));
      return true;
    } catch {
      return false;
    }
  }

  forget(p: Phrase): boolean {
    return this.keep(this.phrases.filter((x) => !samePhrase(x, p)));
  }

  /** Ajoute celles d'un fichier, sans toucher a celles deja donnees ; rend le nombre d'ajouts. */
  add(phrases: readonly Phrase[]): number {
    const added = phrases.filter((p, i) => ![...this.phrases, ...phrases.slice(0, i)].some((x) => samePhrase(x, p)));
    this.keep([...added, ...this.phrases]);
    return added.length;
  }
}
