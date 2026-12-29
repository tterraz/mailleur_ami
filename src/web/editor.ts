// Commandes d'edition : chacune part de la selection, change le patron et entre dans l'historique ; un refus est dit
// dans la ligne d'etat.

import { currentPiece, seesBack } from './store.ts';
import type { State, Store } from './store.ts';
import { dyeYarn, withPattern } from '../app/index.ts';
import { placeAll } from '../motif/index.ts';
import type { Face, Motif, PiecePlan, Technique } from '../motif/index.ts';
import { EditRefused, addYarn, applyEdit, copyBlock, detach, duplicateStitches, pasteBlock, recolorStitches, removeRows, removeStitches,
  repeatAcross, repeatRows, replaceStitches, wholeRows } from '../edit/index.ts';
import type { ApplyOptions, Clip, Edit } from '../edit/index.ts';

const PLACES: ApplyOptions = { keep: 'places', strict: true };
const COLUMNS: ApplyOptions = { keep: 'none', strict: true };
const ROWS: ApplyOptions = { keep: 'none', strict: false };

export class Editor {
  private readonly store: Store;
  private readonly say: (text: string) => void;
  private clip: Clip | undefined;

  constructor(store: Store, say: (text: string) => void) {
    this.store = store;
    this.say = say;
  }

  /** Remplace les mailles choisies par le point dessine `symbol`. */
  put(symbol: string): void {
    this.apply((p, f, nodes) => replaceStitches(p, f, nodes, symbol), PLACES);
  }

  remove(): void {
    this.apply((p, f, nodes) => {
      const rows = wholeRows(f, nodes);
      return rows ? removeRows(p, f, rows) : removeStitches(p, f, nodes);
    }, this.rows() ? ROWS : COLUMNS);
  }

  duplicate(): void {
    this.apply((p, f, nodes) => {
      const rows = wholeRows(f, nodes);
      return rows ? repeatRows(p, f, rows, 2) : duplicateStitches(p, f, nodes);
    }, this.rows() ? ROWS : COLUMNS);
  }

  /** Rangs entiers : tricotes `times` fois ; sinon, motif repete sur tout le rang. */
  repeat(times: number): void {
    const rows = this.rows();
    if (rows) this.apply((p, f) => repeatRows(p, f, rows, times), ROWS);
    else this.apply(repeatAcross, PLACES);
  }

  detach(): void {
    this.apply(detach, { keep: 'nodes', strict: false }, 'Ces mailles étaient déjà seules.');
  }

  /** Fil des mailles choisies ; celui de la piece s'il est le fil principal. */
  recolor(yarn: string): void {
    const main = currentPiece(this.store.state)?.yarn;
    this.apply((p, f, nodes) => recolorStitches(p, f, nodes, yarn === main ? undefined : yarn), PLACES);
  }

  /** Teinte d'un fil, partout ou il sert. */
  dye(yarn: string, color: string): void {
    const { doc, selection } = this.store.state;
    this.store.commit(dyeYarn(doc, yarn, color), selection.nodes);
    this.say(`Fil ${yarn} : nouvelle teinte.`);
  }

  addYarn(color: string): void {
    this.attempt((s) => {
      if (!s.doc.pattern) return;
      const { pattern, key } = addYarn(s.doc.pattern, color);
      this.store.commit(withPattern(s.doc, pattern), s.selection.nodes);
      this.say(`Fil ${key} ajouté.`);
    });
  }

  copy(): void {
    this.attempt((s) => {
      const { f, chart, pattern } = this.current(s);
      this.clip = copyBlock(pattern, f, chart, s.selection.nodes);
      const { length } = this.clip.rows;
      this.say(`Bloc copié : ${length} rang${length > 1 ? 's' : ''}. Choisir la maille du coin bas droit, puis coller.`);
    });
  }

  paste(): void {
    const { clip } = this;
    if (!clip) {
      this.say('Rien à coller : copier d\'abord un bloc.');
      return;
    }
    this.apply((p, f, nodes) => pasteBlock(p, f, this.current(this.store.state).chart, nodes, clip), PLACES);
  }

  /** Pose un motif sur une piece, qui est alors montree, ou sur plusieurs ; rend la raison d'un refus. */
  place(plans: readonly PiecePlan[], m: Motif, notes: readonly string[], technique: Technique, face: Face = 'both'): string | undefined {
    const { doc } = this.store.state;
    if (!doc.pattern) return 'Aucun patron ouvert.';
    try {
      // Les points ne changent pas : rien a refuser, et la selection tombe
      const r = applyEdit(doc.pattern, doc.fabrics, plans[0]?.piece ?? 0, new Set(), (p) => placeAll(p, doc.fabrics, m, plans, technique, face), ROWS);
      const only = plans.length === 1 ? plans[0]?.piece : undefined;
      if (only !== undefined && only !== this.store.state.piece) this.store.set({ piece: only, selection: { nodes: new Set() } });
      this.store.commit(withPattern(doc, r.pattern, r), new Set());
      this.say([`Motif posé${plans.length > 1 ? ` sur ${plans.length} pièces` : ''}${m.name === '' ? '' : ` : ${m.name}`}. Ctrl+Z pour l'enlever.`, ...notes].join(' '));
      return undefined;
    } catch (e) {
      if (!(e instanceof EditRefused)) throw e;
      return e.message;
    }
  }

  undo(): void {
    this.say(this.store.undo() ? 'Annulé.' : 'Rien à annuler.');
  }

  redo(): void {
    this.say(this.store.redo() ? 'Refait.' : 'Rien à refaire.');
  }

  private rows(): Set<number> | undefined {
    const s = this.store.state;
    const f = s.doc.fabrics[s.piece];
    return f && wholeRows(f, s.selection.nodes);
  }

  private current(s: State) {
    const f = s.doc.fabrics[s.piece];
    const chart = s.doc.charts[s.piece];
    if (!f || !chart || !s.doc.pattern) throw new EditRefused('Aucun patron ouvert.');
    return { f, chart, pattern: s.doc.pattern };
  }

  private apply(edit: Edit, opts: ApplyOptions, same = 'Rien à changer.'): void {
    this.attempt((s) => {
      if (seesBack(s)) throw new EditRefused('Le dos se regarde seulement : revenir à l\'avant (bouton « Dos ») pour modifier.');
      const { pattern } = this.current(s);
      const r = applyEdit(pattern, s.doc.fabrics, s.piece, s.selection.nodes, edit, opts);
      if (JSON.stringify(r.pattern) === JSON.stringify(pattern)) {
        this.say(same);
        return;
      }
      this.store.commit(withPattern(s.doc, r.pattern, r), r.nodes);
      this.say(r.warning ?? '');
    });
  }

  private attempt(run: (s: State) => void): void {
    try {
      run(this.store.state);
    } catch (e) {
      if (!(e instanceof EditRefused)) throw e;
      this.say(e.message);
    }
  }
}
