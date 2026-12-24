// Motifs gardes dans le navigateur, communs a tous les patrons.

import { STARTERS, readMotifs, writeMotifs } from '../motif/index.ts';
import type { Motif } from '../motif/index.ts';

const KEY = 'mailleur-ami.motifs';

export class MotifShelf {
  private motifs: Motif[] = [];
  /** Faux si le navigateur n'a pas pu garder les derniers changements : ils sont perdus en quittant la page. */
  kept = true;
  /** Rien n'y a encore ete range : elle ne montre que les motifs de depart. */
  untouched = false;

  constructor() {
    try {
      const stored = localStorage.getItem(KEY);
      this.untouched = stored === null;
      this.motifs = stored === null ? [...STARTERS] : readMotifs(stored) ?? [];
    } catch {
      this.kept = false;
    }
  }

  get all(): readonly Motif[] {
    return this.motifs;
  }

  set(i: number, m: Motif): void {
    this.keep(this.motifs.map((x, k) => (k === i ? m : x)));
  }

  /** Range des motifs a la place `i`. */
  insert(i: number, ...motifs: readonly Motif[]): void {
    this.keep([...this.motifs.slice(0, i), ...motifs, ...this.motifs.slice(i)]);
  }

  remove(i: number): void {
    this.keep(this.motifs.filter((_, k) => k !== i));
  }

  private keep(motifs: Motif[]): void {
    this.motifs = motifs;
    this.untouched = false;
    try {
      localStorage.setItem(KEY, writeMotifs(motifs));
      this.kept = true;
    } catch {
      this.kept = false;
    }
  }
}
