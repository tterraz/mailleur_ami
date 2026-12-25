// Palette des points et outils d'edition.

import { rsSymbol, symbolSvg } from '../chart/index.ts';
import { MAIN_YARN, wholeRows } from '../edit/index.ts';
import { stitch } from '../model/index.ts';
import { yarnColor } from '../render/index.ts';
import { h, svgMarkup } from './dom.ts';
import type { Editor } from './editor.ts';
import { currentFabric, currentPiece } from './store.ts';
import type { State, Store } from './store.ts';

/** Points de la palette, vus de l'endroit. */
const PALETTE = ['k', 'p', 'yo', 'k2tog', 'ssk', 'k3tog', 'sk2p', 's2kp', 'm1l', 'm1r', 'kfb', 'ktbl', 'k1b', 'sl', 'sl-wyif', 'bo', 'p2tog',
  '1/1LC', '1/1RC', '2/2LC', '2/2RC', '2/1LPC', '2/1RPC', '3/3LC', '3/3RC', 'waste', 'hold'];
const SIZE = 24;

export class ToolsView {
  private readonly editor: Editor;
  private readonly yarns = h('div', { className: 'yarns' });
  private readonly palette = new Map<string, HTMLButtonElement>();
  private readonly undo: HTMLButtonElement;
  private readonly redo: HTMLButtonElement;
  private readonly repeat: HTMLButtonElement;
  private readonly times = h('input', { type: 'number', min: '2', max: '999', value: '2', title: 'Nombre de fois' });
  private readonly needy: HTMLButtonElement[] = [];

  constructor(store: Store, editor: Editor, host: HTMLElement, motif: { host: HTMLElement; open(): void; take(): void }, sheet: () => void) {
    this.editor = editor;
    const palette = h('div', { className: 'palette' });
    for (const id of PALETTE) {
      const d = stitch(id);
      if (!d) continue;
      const cells = d.category === 'cable' ? d.consumes : 1;
      const b = h('button', { className: 'st', title: d.fr.name, onclick: () => editor.put(id) });
      b.style.gridColumn = `span ${Math.max(1, Math.ceil(cells / 2))}`;
      b.setAttribute('aria-label', d.fr.name);
      b.innerHTML = svgMarkup(SIZE * cells * (cells > 1 ? 0.6 : 1), SIZE, symbolSvg(id, 0, 0, SIZE * cells * (cells > 1 ? 0.6 : 1), SIZE, '#000', '#fff'));
      this.palette.set(id, b);
      palette.append(b);
    }
    const tool = (textContent: string, title: string, onclick: () => void, needy = true): HTMLButtonElement => {
      const b = h('button', { className: 'tool', textContent, title, onclick });
      if (needy) this.needy.push(b);
      return b;
    };
    this.undo = tool('↶ Annuler', 'Ctrl+Z', () => editor.undo(), false);
    this.redo = tool('↷ Refaire', 'Ctrl+Y', () => editor.redo(), false);
    this.repeat = tool('', '', () => editor.repeat(Number(this.times.value)));
    host.append(palette, this.yarns, h('div', { className: 'tools' }, this.undo, this.redo,
      tool('Copier', 'Ctrl+C', () => editor.copy()), tool('Coller', 'Ctrl+V : coin bas droit du bloc sur la maille choisie', () => editor.paste()),
      tool('Doubler', 'Colonnes (depuis le premier rang) ou rangs entiers', () => editor.duplicate()),
      tool('Supprimer', 'Suppr : jetés, colonnes (depuis le premier rang) ou rangs entiers', () => editor.remove()),
      h('span', { className: 'group' }, this.repeat, this.times),
      tool('Détacher', 'Séparer ces mailles de leurs répétitions (en jaune) : la suite ne changera plus qu\'elles', () => editor.detach()),
      tool('Fiche…', 'Titre, notes, pièces et mailles montées du patron', sheet, false)));
    motif.host.append(h('div', { className: 'tools' },
      tool('Motif jacquard…', 'Dessiner un motif de couleurs, ou le tirer d\'une image, et le poser sur une pièce', () => motif.open(), false),
      tool('En faire un motif', 'Reprendre les couleurs des mailles choisies comme motif de jacquard, à poser ailleurs', () => motif.take())),
      h('p', { className: 'hint', textContent: 'Motif jacquard : choisir ou dessiner un motif, puis le poser sur la pièce. En faire un motif : reprendre les couleurs des mailles choisies. '
        + 'Maille par maille : choisir des mailles, puis un fil dans Points.' }));
    store.subscribe((s, p) => this.update(store, s, p));
  }

  private update(store: Store, s: State, p: State | undefined): void {
    if (!p || s.doc !== p.doc || s.piece !== p.piece) this.showYarns(s);
    const f = currentFabric(s);
    const { nodes } = s.selection;
    const some = nodes.size > 0;
    for (const b of [...this.needy, ...this.palette.values()]) b.disabled = !some;
    this.undo.disabled = !store.canUndo;
    this.redo.disabled = !store.canRedo;
    const rows = f && some ? wholeRows(f, nodes) : undefined;
    this.times.hidden = !rows;
    this.repeat.textContent = rows ? 'Répéter les rangs ×' : 'Répéter sur le rang';
    this.repeat.title = rows ? 'Tricoter ces rangs plusieurs fois de suite' : 'Reprendre ce motif sur toute la largeur, lisières gardées';
    const used = new Set([...nodes].map((id) => f?.nodes[id]).map((n) => (n ? rsSymbol(n.st, n.side) : '')));
    for (const [id, b] of this.palette) b.classList.toggle('on', used.size === 1 && used.has(id));
  }

  private showYarns(s: State): void {
    if (!s.doc.pattern) {
      this.yarns.replaceChildren();
      return;
    }
    const main = currentPiece(s)?.yarn;
    const picker = (title: string, value: string, chosen: (color: string) => void): HTMLInputElement => {
      const i = h('input', { type: 'color', value, title });
      i.onchange = () => chosen(i.value);
      return i;
    };
    const dye = (key: string, title: string, value: string): HTMLInputElement => picker(title, value, (c) => this.editor.dye(key, c));
    const yarns = Object.entries(s.doc.pattern.yarns ?? {});
    const only = yarns.length > 0 ? [] : [h('label', { className: 'tool' }, 'fil', dye(MAIN_YARN, 'Teinte du fil', yarnColor(undefined, undefined)))];
    this.yarns.replaceChildren(...only, ...yarns.map(([key, y]) => {
      const b = h('button', { className: 'yarn', textContent: key, title: `Fil ${key}${y.name ? ` : ${y.name}` : ''}${key === main ? ' (principal)' : ''}`,
        onclick: () => this.editor.recolor(key) });
      b.style.setProperty('--yarn', y.color);
      return h('span', { className: 'dye' }, b, h('label', {}, '✎', dye(key, `Changer la teinte du fil ${key}`, y.color)));
    }), h('label', { className: 'tool' }, '+ fil', picker('Ajouter un fil de cette couleur', '#b03a48', (c) => this.editor.addYarn(c))));
  }
}
