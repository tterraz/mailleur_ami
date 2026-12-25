// Suivi en tricotant : rang en cours en grand, boutons « Rang fait » et « Revenir », reperes. L'avancement est garde
// avec l'ouvrage (library.ts).

import { addMark, copiesOf, knittingOf, marksOf, progressOf, removeMark, setTimes, steps } from '../app/index.ts';
import type { Mark, Step, Turn } from '../app/index.ts';
import { pathKey } from '../model/index.ts';
import type { Fabric } from '../model/index.ts';
import { writeLines } from '../text/index.ts';
import type { Segment } from '../text/index.ts';
import { h } from './dom.ts';
import { currentFabric } from './store.ts';
import type { State, Store } from './store.ts';
import { pairLines } from './double_text.ts';
import { bobbinsOfRow, joinOfRound } from './yarn_text.ts';

const FOLLOWING = 'mailleur-ami.en-suivi';
/** Reperes annonces a l'avance, en rangs. */
const AHEAD = 10;

/** La page a ete quittee en plein suivi. */
export function wasFollowing(): boolean {
  try {
    return localStorage.getItem(FOLLOWING) === 'oui';
  } catch {
    return false;
  }
}

const plural = (n: number, word: string): string => `${n} ${word}${n > 1 ? 's' : ''}`;
const rank = (n: number): string => (n === 1 ? '1re' : `${n}e`);

export class FollowView {
  private readonly store: Store;
  private readonly host: HTMLElement;
  private readonly now = h('div', { id: 'now' });
  private readonly after = h('div', { id: 'after' });
  private readonly marks = h('div', { id: 'marks' });
  private readonly back = h('button', { id: 'row-back', textContent: '← Revenir', onclick: () => this.move(-1) });
  private readonly next = h('button', { id: 'row-done', onclick: () => this.move(1) });
  private readonly goto = h('input', { id: 'row-goto', type: 'number', min: '0' });
  private readonly times = h('input', { id: 'piece-times', type: 'number', min: '1', max: '99' });
  private readonly markRow = h('input', { id: 'mark-row', type: 'number', min: '1' });
  private readonly markText = h('input', { id: 'mark-text', type: 'text', maxLength: 200, placeholder: 'changer d\'aiguille…' });
  private made: { fabric: Fabric; lang: State['lang']; steps: Step[] } | undefined;
  private lock: WakeLockSentinel | undefined;

  /** `resized` : la place du diagramme a change. */
  constructor(store: Store, host: HTMLElement, resized: () => void) {
    this.store = store;
    this.host = host;
    this.goto.onchange = () => {
      // case vide ou hors de la piece : le rang en cours est remontre
      if (this.goto.value !== '' && this.goto.checkValidity()) this.store.go(Number(this.goto.value));
      else this.draw(this.store.state);
    };
    this.times.onchange = () => {
      const { works, doc, piece } = store.state;
      if (this.times.value !== '' && this.times.checkValidity()) store.set({ works: setTimes(works, doc, piece, Math.round(Number(this.times.value)), Date.now()) });
      else this.draw(store.state);
    };
    const form = h('form', { id: 'mark-form', onsubmit: (e) => this.addMark(e) }, h('label', {}, 'Repère au rang ', this.markRow), this.markText,
      h('button', { textContent: 'Ajouter' }));
    host.append(this.now, h('div', { className: 'big' }, this.back, this.next), this.after,
      h('h2', { textContent: 'Repères' }), this.marks, form,
      h('label', { className: 'goto' }, 'Aller au rang ', this.goto),
      h('label', { className: 'goto', title: 'Exemplaires de cette pièce : deux manches, deux chaussettes…' }, 'Pièce à faire ', this.times, ' fois'),
      h('button', { id: 'follow-text', className: 'tool', textContent: 'Voir le patron écrit', onclick: (e) => {
        const shown = document.body.classList.toggle('with-text');
        (e.currentTarget as HTMLElement).textContent = shown ? 'Cacher le patron écrit' : 'Voir le patron écrit';
        resized();
      } }),
      h('p', { className: 'hint', textContent: 'Toucher une maille du rang en cours marque où on en est. Clavier : ↑, espace ou page suivante = rang fait ; ↓ = revenir.' }));
    store.subscribe((s, p) => this.update(s, p));
    document.addEventListener('visibilitychange', () => void this.awake());
  }

  /** Avance ou recule d'un rang ; on revient d'abord au debut d'un rang commence. */
  move(by: 1 | -1): void {
    const s = this.store.state;
    const { done, within } = progressOf(s.works, s.doc, s.piece);
    this.store.go(by === -1 && within > 0 ? done : done + by);
  }

  private steps(s: State): Step[] {
    const f = currentFabric(s);
    if (!f || !s.doc.pattern) return [];
    if (this.made?.fabric !== f || this.made.lang !== s.lang) this.made = { fabric: f, lang: s.lang, steps: steps(s.doc.pattern, f, s.piece, s.lang) };
    return this.made.steps;
  }

  private update(s: State, p: State | undefined): void {
    if (s.follow !== p?.follow) {
      if (p) this.keep(s.follow);
      document.body.classList.toggle('following', s.follow);
      this.host.hidden = !s.follow;
      void this.awake();
    }
    if (!s.follow) return;
    if (!p?.follow || s.doc !== p.doc || s.piece !== p.piece || s.lang !== p.lang || s.works !== p.works || s.selection !== p.selection) this.draw(s);
  }

  private keep(follow: boolean): void {
    try {
      localStorage.setItem(FOLLOWING, follow ? 'oui' : 'non');
    } catch { /* la page rouverte montrera l'accueil */ }
  }

  /** Ecran garde allume pendant le suivi, si le navigateur le permet ; le verrou tombe quand la page est cachee. */
  private async awake(): Promise<void> {
    const on = this.store.state.follow && document.visibilityState === 'visible';
    try {
      if (on && (!this.lock || this.lock.released)) this.lock = await navigator.wakeLock.request('screen');
      else if (!on) await this.lock?.release();
    } catch { /* sans effet : l'ecran s'eteint comme d'habitude */ }
  }

  private draw(s: State): void {
    const list = this.steps(s);
    const f = currentFabric(s);
    const { done, within, rows, before = 0 } = progressOf(s.works, s.doc, s.piece);
    const { times } = copiesOf(s.works, s.doc, s.piece);
    const step = list[done];
    const word = f?.construction === 'round' ? 'Tour' : 'Rang';
    const total = list.length - 1;
    this.back.disabled = done === 0 && within === 0 && before === 0;
    this.times.value = String(Math.max(1, times));
    this.next.disabled = !step;
    this.next.textContent = step?.row === 0 ? '✓ Départ fait' : `✓ ${word} fait`;
    this.goto.max = this.markRow.max = String(Math.max(0, total));
    this.goto.value = step ? String(step.row) : '';
    if (document.activeElement !== this.markRow) this.markRow.value = String(Math.min(total, Math.max(1, step?.row ?? total)));
    const cards: HTMLElement[] = [];
    if (step && (times > 1 || before > 0)) cards.push(h('p', { className: 'copy', textContent: `Exemplaire ${before + 1} sur ${Math.max(times, before + 1)}` }));
    if (f && rows !== f.rows.length) {
      cards.push(h('p', { className: 'card warn', textContent: `Cette pièce avait ${plural(rows, 'rang')} quand l'avancement a été noté, elle en a ${f.rows.length} : vérifier le rang.` }));
    }
    const unread = s.doc.diagnostics.filter((d) => d.severity === 'error').length;
    if (unread > 0) cards.push(h('p', { className: 'card bad', textContent: `Patron incomplet : ${plural(unread, 'erreur')} ou passage${unread > 1 ? 's' : ''} à traduire, voir le Contrôle hors du suivi.` }));
    this.now.replaceChildren(...cards, ...(!f || list.length === 0 ? [h('p', { className: 'empty', textContent: 'Aucun rang à suivre.' })]
      : step ? this.current(s, f, step, within, word, total) : this.finished(s, word, total)));
    this.after.replaceChildren(...this.coming(s, list, done, word), ...this.jump(s, f, done, word));
    this.marks.replaceChildren(...marksOf(s.works, s.doc, s.piece).map((m) => this.mark(m, word, step?.row ?? total + 1)));
  }

  private current(s: State, f: Fabric, step: Step, within: number, word: string, total: number): HTMLElement[] {
    const side = step.side === undefined || step.row === 0 ? '' : step.side === 'RS' ? 'sur l\'endroit' : 'sur l\'envers';
    const sts = (a: number, b: number): number => f.rows.slice(a, b).reduce((n, r) => n + r.nodes.length, 0);
    const [made, all] = [sts(0, Math.max(0, step.row - 1)) + within, sts(0, f.rows.length)];
    const node = within > 0 ? f.nodes[step.nodes[within] ?? -1] : undefined;
    const here = node && pathKey(node.source.path);
    const depth = f.rows[step.row - 1]?.source.iter.length ?? 0;
    const inner = node?.source.iter.slice(depth) ?? [];
    return [
      h('p', { className: 'where' }, h('strong', { textContent: step.row === 0 ? 'Départ' : `${word} ${step.row}` }), h('span', { textContent: `sur ${total}` }),
        h('span', { className: 'side', textContent: side })),
      ...step.turns.filter((t) => t.times > 1).map((t) => h('p', { className: 'turn', textContent: this.turn(t, word) })),
      ...marksOf(s.works, s.doc, s.piece).filter((m) => m.row === step.row).map((m) => h('p', { className: 'card remind', textContent: m.text })),
      ...this.strands(s, f, step),
      ...(step.note === undefined ? [] : [h('p', { className: 'card pick', textContent: step.note })]),
      ...(step.lines.some((l) => l.length > 0) ? step.lines.map((l) => this.line(l, here))
        : [h('p', { className: 'card bad', textContent: 'Instructions non comprises : les lire dans le patron d\'origine.' })]),
      h('p', { className: 'count', textContent: f.double ? `${plural(step.count, 'paire')} à la fin, soit ${2 * step.count} mailles` : `${plural(step.count, 'maille')} à la fin` }),
      ...(within === 0 ? [] : [h('p', { className: 'within', textContent: `${plural(within, 'point')} fait${within > 1 ? 's' : ''} sur ${step.nodes.length}`
        + `${inner.length > 0 ? `, répétition ${inner.map((t) => t + 1).join(' › ')}` : ''}` })]),
      h('progress', { max: Math.max(1, all), value: made, title: `${Math.floor((100 * made) / Math.max(1, all))} % des points de la pièce` }),
    ];
  }

  /** Pelotes du rang en intarsia, ou paires d'un tricot double. */
  private strands({ doc: { pattern } }: State, f: Fabric, step: Step): HTMLElement[] {
    const row = f.rows[step.row - 1];
    const pairs = row && pattern ? pairLines(f, row, pattern) : [];
    if (pairs.length > 0) return [h('div', { className: 'card pick pairs' }, ...pairs.map((textContent) => h('p', { textContent })))];
    return row && pattern ? [bobbinsOfRow(f, row, pattern), joinOfRound(f, row)].flatMap((textContent) => (textContent ? [h('p', { className: 'card pick', textContent })] : [])) : [];
  }

  private turn(t: Turn, word: string): string {
    return `${rank(t.time)} fois sur ${t.times}${t.rows > 1 ? `, ${word.toLowerCase()} ${t.row} sur ${t.rows} du motif` : ''}`;
  }

  private line(line: readonly Segment[], here?: string): HTMLElement {
    return h('p', { className: 'instructions' }, ...line.map(({ text, path }) =>
      h('span', { textContent: text, className: here !== undefined && path && pathKey(path) === here ? 'here' : '' })));
  }

  /** Piece finie : la suivante, ou les coutures quand toutes le sont. */
  private finished(s: State, word: string, total: number): HTMLElement[] {
    const { doc, works } = s;
    const { times, made } = copiesOf(works, doc, s.piece);
    // Une paire se fait l'une apres l'autre, piece par piece ; deux manches, de suite
    const order = (i: number): number => (knittingOf(doc).pair ? copiesOf(works, doc, i).made : i === s.piece ? 0 : 1);
    const left = doc.fabrics.map((f, i) => ({ i, f })).filter(({ i }) => copiesOf(works, doc, i).made < copiesOf(works, doc, i).times)
      .sort((a, b) => order(a.i) - order(b.i));
    const joins = left.length > 0 || !doc.pattern ? [] : writeLines(doc.pattern, s.lang).filter((l) => l[0]?.path?.[0] === 'joins');
    return [h('p', { className: 'where' }, h('strong', { textContent: times > 1 ? `Exemplaire ${made} sur ${Math.max(times, made)} fini` : 'Pièce finie' }), h('span', { textContent: `${total} ${word.toLowerCase()}${total > 1 ? 's' : ''}` })),
      ...left.map(({ i, f }) => (i === s.piece ? h('button', { id: 'copy-next', className: 'tool', textContent: `Commencer l'exemplaire ${made + 1}`, onclick: () => this.store.again() }) : h('button', { className: 'tool', textContent: `Passer à : ${f.piece || `pièce ${i + 1}`}`, onclick: () => this.store.set({ piece: i }) }))),
      ...(joins.length === 0 ? [] : [h('p', { className: 'turn', textContent: 'Assemblage' }), ...joins.map((l) => this.line(l))]),
      h('button', { className: 'tool', textContent: 'Recommencer cette pièce', onclick: () => this.store.go(0) })];
  }

  private coming(s: State, list: readonly Step[], done: number, word: string): HTMLElement[] {
    const step = list[done + 1];
    if (!step) return [];
    const mark = marksOf(s.works, s.doc, s.piece).find((m) => m.row > (list[done]?.row ?? 0) && m.row <= (list[done]?.row ?? 0) + AHEAD);
    return [h('p', { className: 'coming', textContent: `Ensuite, ${word.toLowerCase()} ${step.row} : ${step.lines.map((l) => l.map((x) => x.text).join('')).join(' ')}` }),
      ...(mark ? [h('p', { className: 'coming', textContent: `Repère au ${word.toLowerCase()} ${mark.row} : ${mark.text}` })] : [])];
  }

  /** Mailles choisies dans un autre rang (diagramme ou texte) : proposer d'y reprendre. */
  private jump(s: State, f: Fabric | undefined, done: number, word: string): HTMLElement[] {
    const rows = [...s.selection.nodes].map((n) => f?.nodes[n]?.row ?? 0);
    if (rows.length === 0) return [];
    const row = rows.reduce((a, b) => Math.min(a, b));
    if (row === done) return [];
    return [h('button', { id: 'row-jump', className: 'tool', textContent: row === 0 ? 'Reprendre au départ' : `Reprendre au ${word.toLowerCase()} ${row}`,
      onclick: () => this.store.go(row) })];
  }

  private mark(m: Mark, word: string, row: number): HTMLElement {
    return h('p', { className: `mark${m.row < row ? ' past' : ''}` }, h('span', { textContent: `${word} ${m.row} : ${m.text}` }),
      h('button', { className: 'act', textContent: 'Retirer', onclick: () => {
        const { works, doc } = this.store.state;
        this.store.set({ works: removeMark(works, doc, m, Date.now()) });
      } }));
  }

  private addMark(e: Event): void {
    e.preventDefault();
    const text = this.markText.value.trim();
    const { works, doc, piece } = this.store.state;
    if (text === '' || this.markRow.value === '') return;
    this.markText.value = '';
    this.store.set({ works: addMark(works, doc, { piece, row: Number(this.markRow.value), text }, Date.now()) });
  }
}
