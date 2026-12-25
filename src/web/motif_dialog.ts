// Fenetre « Motif jacquard… » : motifs gardes, grille ou l'on dessine, image a reduire, et pose sur une piece.

import { gaugeOf } from '../app/index.ts';
import { EditRefused } from '../edit/index.ts';
import { MAX_COLORS, STARTERS, blank, fill, flipAcross, flipAlong, isBlank, line, longFloats, mirrored, paint, readMotifs, resize, rowColors, sheetMotif, shift, takeMotif,
  withColor, withoutColor } from '../motif/index.ts';
import type { Motif, Point } from '../motif/index.ts';
import { yarnColor } from '../render/index.ts';
import { byId, h } from './dom.ts';
import { exportMotif, exportMotifs } from './files.ts';
import { drawKnit, drawThumb } from './motif_draw.ts';
import { MotifGrid } from './motif_grid.ts';
import { MotifPicture } from './motif_picture.ts';
import { paneTabs } from './panels.ts';
import { PlacePanel } from './motif_place.ts';
import type { Place } from './motif_place.ts';
import { MotifShelf } from './motif_shelf.ts';
import { pastedCells } from './sheet_paste.ts';
import { currentChart, currentPiece } from './store.ts';
import type { Store } from './store.ts';

const HISTORY = 200;
const SIDE = 16;
/** Teintes d'un motif neuf quand le patron n'en a pas. */
const GROUND = '#f4ead5';
const INK = '#23405f';
const NEXT = ['#b03a48', '#d9a441', '#4f7f5b', '#7a5c8e', '#c97b4a', '#6b6b6b'];
const USUAL = { sts: 22, rows: 30 };
const THUMB = 64;
const FLOAT = 5;
/** Hauteur de l'apercu tricote, en pixels. */
const KNIT = 140;
/** Volet du dessin, parmi ceux d'un ecran etroit. */
const DRAWING = 1;

export class MotifDialog {
  private readonly store: Store;
  private readonly dialog = byId('motif') as HTMLDialogElement;
  private readonly name = byId('motif-name') as HTMLInputElement;
  private readonly width = byId('motif-width') as HTMLInputElement;
  private readonly height = byId('motif-height') as HTMLInputElement;
  private readonly file = byId('motif-file') as HTMLInputElement;
  private readonly limit = h('input', { type: 'number', min: '1', max: '50', value: String(FLOAT) });
  private readonly marking = h('input', { type: 'checkbox', checked: true });
  private readonly shelf = new MotifShelf();
  private readonly grid: MotifGrid;
  private readonly picture: MotifPicture;
  private readonly panel: PlacePanel;
  /** Ecran etroit : choisit le volet montre. */
  private readonly pane: (at: number) => void;
  private readonly tools: Record<'pen' | 'fill' | 'across' | 'along' | 'undo' | 'redo', HTMLButtonElement>;

  private motif: Motif | undefined;
  /** Place du motif sur l'etagere ; un motif neuf n'y va qu'une fois dessine. */
  private place: number | undefined;
  private past: Motif[] = [];
  private future: Motif[] = [];
  private color = 1;
  private filling = false;
  private mirror = { across: false, along: false };
  private stroke: { before: Motif; from: Point; color: number } | undefined;
  private removed: { motif: Motif; place: number } | undefined;
  private message = '';

  constructor(store: Store, place: Place) {
    this.store = store;
    this.grid = new MotifGrid(byId('motif-grid'), { begin: (at, erase) => this.begin(at, erase), extend: (at) => this.extend(at), end: () => this.end(),
      drop: () => this.drop(), zoom: (by) => this.zoom(by) });
    this.picture = new MotifPicture(() => this.reduce());
    this.panel = new PlacePanel(store, place, () => this.dialog.close());

    const part = (name: string): HTMLElement => this.dialog.querySelector(`.motif-${name}`) as HTMLElement;
    // Un volet cache n'a pas de largeur : ce qu'il dessine se refait quand on le montre
    this.pane = paneTabs(byId('motif-tabs'), [['Motifs', part('shelf')], ['Dessin', part('draw')], ['Poser', part('place')]], () => {
      if (this.dialog.open) this.show();
    });

    const tool = (textContent: string, title: string, onclick: () => void): HTMLButtonElement => h('button', { className: 'tool', textContent, title, onclick });
    const change = (f: (m: Motif) => Motif) => (): void => this.change(f);
    this.tools = {
      pen: tool('Crayon', 'Dessiner ; bouton droit : effacer', () => this.pick({ filling: false })),
      fill: tool('Remplir', 'Remplir une zone d\'une seule couleur', () => this.pick({ filling: true })),
      across: tool('Symétrie ↔', 'Dessiner aussi de l\'autre côté du milieu', () => this.pick({ across: !this.mirror.across })),
      along: tool('Symétrie ↕', 'Dessiner aussi de l\'autre côté du rang du milieu', () => this.pick({ along: !this.mirror.along })),
      undo: tool('↶ Annuler', 'Ctrl+Z', () => this.step(this.past, this.future)),
      redo: tool('↷ Refaire', 'Ctrl+Y', () => this.step(this.future, this.past)),
    };
    const { pen, fill: pot, across, along, undo, redo } = this.tools;
    const group = (...x: HTMLElement[]): HTMLElement => h('span', { className: 'group' }, ...x);
    byId('motif-tools').append(group(pen, pot), group(across, along), group(undo, redo),
      group(tool('Retourner ↔', 'Miroir gauche-droite', change(flipAcross)), tool('Retourner ↕', 'Miroir haut-bas', change(flipAlong))),
      group(tool('←', 'Décaler ; ce qui sort rentre de l\'autre côté', change((m) => shift(m, -1, 0))), tool('→', 'Décaler', change((m) => shift(m, 1, 0))),
        tool('↑', 'Décaler', change((m) => shift(m, 0, 1))), tool('↓', 'Décaler', change((m) => shift(m, 0, -1)))),
      group(tool('−', 'Réduire la grille', () => this.zoom(1 / 1.5)), tool('+', 'Agrandir la grille', () => this.zoom(1.5))),
      h('label', { className: 'group', title: 'Le fil qui ne tricote pas passe derrière : trop long, il accroche' }, this.marking, 'souligner les fils flottants de plus de', this.limit, 'm.'));
    this.limit.oninput = this.marking.onchange = () => this.show();
    byId('place-form').addEventListener('change', () => this.sketch()); // repete ou non, les fils flottants changent

    byId('motif-close').onclick = () => this.dialog.close();
    byId('motif-new').onclick = () => {
      this.fresh();
      this.pane(DRAWING);
    };
    byId('motif-copy').onclick = () => this.duplicate();
    byId('motif-delete').onclick = () => this.remove();
    byId('motif-restore').onclick = () => this.restore();
    byId('motif-starters').onclick = () => this.receive(STARTERS);
    byId('motif-image').onclick = () => this.browse('image/*');
    byId('motif-import').onclick = () => this.browse('.json');
    byId('motif-export').onclick = () => exportMotifs(this.shelf.all);
    byId('motif-give').onclick = () => { if (this.motif) exportMotif(this.motif); };
    this.file.onchange = () => {
      const file = this.file.files?.[0];
      if (file) void this.openFile(file);
      this.file.value = ''; // le meme fichier peut etre repris
    };
    this.name.onchange = () => this.change((m) => ({ ...m, name: this.name.value.trim() }));
    for (const input of [this.width, this.height]) {
      input.onchange = () => {
        if (this.width.checkValidity() && this.height.checkValidity()) this.change((m) => resize(m, this.width.valueAsNumber, this.height.valueAsNumber));
        else this.show();
      };
    }
    this.dialog.onkeydown = (e) => this.key(e);
    // sans champ choisi, le navigateur colle dans la page, pas dans la fenetre
    document.addEventListener('paste', (e) => {
      if (this.dialog.open && this.paste(e.clipboardData?.getData('text/html') ?? '')) e.preventDefault();
    });
    // Un fichier depose sur la fenetre ouverte y reste
    this.dialog.ondrop = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const file = e.dataTransfer?.files[0];
      if (file) void this.openFile(file);
    };
    window.addEventListener('resize', () => { if (this.dialog.open) this.show(); });
  }

  /** Ouvre la fenetre ; `added` : motifs d'un fichier, a ranger d'abord. */
  open(added: readonly Motif[] = []): void {
    this.pane(DRAWING);
    this.dialog.showModal();
    this.panel.open();
    if (added.length > 0 || (!this.motif && !this.shelf.untouched)) this.receive(added);
    else if (!this.motif) this.fresh();
    else this.show();
  }

  /** Ouvre la fenetre sur le motif des mailles choisies ; rend la raison d'un refus. */
  take(): string | undefined {
    const { state } = this.store;
    const [chart, piece] = [currentChart(state), currentPiece(state)];
    if (!chart || !piece) return 'Aucun patron ouvert.';
    const { yarns } = state.doc.pattern ?? {};
    try {
      const { motif, width, rows: [first, last] } = takeMotif(chart, state.selection.nodes, yarnColor(yarns, piece.yarn), (yarn) => yarnColor(yarns, yarn));
      const place = `${chart.piece}${chart.piece === '' ? '' : ', '}${first === last ? `rang ${first}` : `rangs ${first} à ${last}`}`;
      this.open([{ ...motif, name: place.slice(0, this.name.maxLength) }]);
      this.panel.band();
      this.tell(motif.width < width ? `Motif de ${motif.width} m., répété sur les ${width} m. choisies.` : `Motif des ${width} m. choisies.`);
      return undefined;
    } catch (e) {
      if (!(e instanceof EditRefused)) throw e;
      return e.message;
    }
  }

  // ----- Motif montre -----

  /** Largeur d'une maille pour une hauteur de 1, d'apres l'echantillon du patron. */
  private get ratio(): number {
    const { sts, rows } = this.gauge;
    return rows / sts;
  }

  private get gauge(): { sts: number; rows: number } {
    return gaugeOf(this.store.state.doc) ?? USUAL;
  }

  /** Montre un autre motif ; son histoire commence la. */
  private load(m: Motif, place: number | undefined): void {
    this.picture.close();
    [this.motif, this.place, this.past, this.future] = [m, place, [], []];
    this.color = Math.min(this.color, m.colors.length - 1) || Math.min(1, m.colors.length - 1);
    this.show();
  }

  private fresh(): void {
    const { pattern } = this.store.state.doc;
    const main = pattern?.pieces[this.store.state.piece]?.yarn;
    const known = Object.entries(pattern?.yarns ?? {});
    const ground = known.find(([k]) => k === main)?.[1].color ?? GROUND;
    const others = known.filter(([k]) => k !== main).map(([, y]) => y.color).slice(0, MAX_COLORS - 1);
    this.message = '';
    this.load(blank('', SIDE, SIDE, [ground, ...(others.length > 0 ? others : [INK])]), undefined);
  }

  /** Change le motif : retenu dans l'histoire et garde sur l'etagere. */
  private change(f: (m: Motif) => Motif, before = this.motif): void {
    if (!before || !this.motif) return;
    const next = f(this.motif);
    if (JSON.stringify(next) !== JSON.stringify(before)) {
      this.past = [...this.past.slice(-HISTORY + 1), before];
      this.future = [];
      this.message = '';
      this.keep(next);
    }
    this.show();
  }

  private keep(m: Motif): void {
    this.motif = m;
    if (this.place !== undefined) this.shelf.set(this.place, m);
    else if (!isBlank(m)) {
      this.place = this.shelf.all.length;
      this.shelf.insert(this.place, m);
    }
  }

  private step(from: Motif[], to: Motif[]): void {
    const m = from.pop();
    if (!m || !this.motif) return;
    to.push(this.motif);
    this.keep(m);
    this.show();
  }

  private key(e: KeyboardEvent): void {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.target instanceof HTMLInputElement) return;
    const key = e.key.toLowerCase();
    if (key === 'z' && !e.shiftKey) this.step(this.past, this.future);
    else if (key === 'y' || key === 'z') this.step(this.future, this.past);
    else return;
    e.preventDefault();
  }

  // ----- Dessin -----

  private pick(tools: { filling?: boolean; across?: boolean; along?: boolean }): void {
    this.filling = tools.filling ?? this.filling;
    this.mirror = { across: tools.across ?? this.mirror.across, along: tools.along ?? this.mirror.along };
    this.show();
  }

  private zoom(by: number): void {
    this.grid.zoom(by);
    this.show();
  }

  private draw(m: Motif, points: readonly Point[], color: number): Motif {
    const all = mirrored(m, points, this.mirror.across, this.mirror.along);
    return this.filling ? all.reduce((x, p) => fill(x, p, color), m) : paint(m, all, color);
  }

  private begin(at: Point, erase: boolean): void {
    if (!this.motif) return;
    this.stroke = { before: this.motif, from: at, color: erase ? 0 : this.color };
    this.motif = this.draw(this.motif, [at], this.stroke.color);
    this.sketch();
  }

  private extend(at: Point): void {
    const { stroke, motif } = this;
    if (!stroke || !motif || this.filling || (at.x === stroke.from.x && at.y === stroke.from.y)) return;
    this.motif = this.draw(motif, line(stroke.from, at), stroke.color);
    stroke.from = at;
    this.sketch();
  }

  /** Le trait entier s'annule d'un coup. */
  private end(): void {
    const before = this.stroke?.before;
    this.stroke = undefined;
    if (before) this.change((m) => m, before);
  }

  private drop(): void {
    if (this.stroke) this.motif = this.stroke.before;
    this.stroke = undefined;
    this.sketch();
  }

  // ----- Etagere -----

  private browse(accept: string): void {
    this.file.accept = accept;
    this.file.click();
  }

  private async openFile(file: File): Promise<void> {
    this.pane(DRAWING);
    if (file.type.startsWith('image/')) {
      try {
        await this.picture.open(file);
      } catch {
        this.tell(`${file.name} : image illisible par ce navigateur.`);
        return;
      }
      [this.motif, this.place, this.past, this.future] = [blank('', 1, 1, [GROUND, INK]), undefined, [], []];
      this.message = '';
      this.reduce();
      this.past = []; // avant l'image, il n'y a rien a retrouver
      this.show();
      return;
    }
    const motifs = readMotifs(await file.text());
    if (motifs) this.receive(motifs);
    else this.tell(`${file.name} : ce n'est pas un fichier de motifs.`);
  }

  /** Range le motif d'une grille copiee d'un tableur ; faux si ce n'en est pas une. */
  private paste(html: string): boolean {
    const cells = pastedCells(html);
    if (!cells) return false;
    this.pane(DRAWING);
    try {
      const m = sheetMotif(cells, 'Grille collée');
      this.receive([m]);
      this.tell(`Grille collée : ${m.width} mailles × ${m.height} rangs, ${m.colors.length} couleurs.`);
    } catch (e) {
      if (!(e instanceof EditRefused)) throw e;
      this.tell(e.message);
    }
    return true;
  }

  /** Refait le motif d'apres l'image ouverte, aux reglages demandes. */
  private reduce(): void {
    const m = this.picture.motif(this.ratio);
    if (!m) return;
    this.color = Math.min(1, m.colors.length - 1);
    this.change((old) => ({ ...m, name: old.name || m.name }));
  }

  /** Range des motifs d'un fichier et montre le premier ; ceux qu'on a deja ne sont pas repetes. */
  private receive(motifs: readonly Motif[]): void {
    const known = new Set(this.shelf.all.map((m) => JSON.stringify(m)));
    const added = motifs.filter((m) => !known.has(JSON.stringify(m)));
    const place = this.shelf.all.length;
    if (added.length > 0) this.shelf.insert(place, ...added);
    const same = this.shelf.all.findIndex((m) => JSON.stringify(m) === JSON.stringify(motifs[0]));
    const shown = added.length > 0 ? place : same >= 0 ? same : place - 1;
    const m = this.shelf.all[shown];
    if (m) this.load(m, shown);
    else this.fresh();
    if (motifs.length > 0) this.tell(`${added.length} motif${added.length > 1 ? 's' : ''} ajouté${added.length > 1 ? 's' : ''} sur ${motifs.length}.`);
  }

  private duplicate(): void {
    if (!this.motif || this.place === undefined) return;
    const m = { ...this.motif, name: this.motif.name === '' ? '' : `${this.motif.name} (copie)` };
    this.shelf.insert(this.place + 1, m);
    this.load(m, this.place + 1);
  }

  private remove(): void {
    if (!this.motif || this.place === undefined) return;
    this.removed = { motif: this.motif, place: this.place };
    this.shelf.remove(this.place);
    const next = Math.min(this.place, this.shelf.all.length - 1);
    const m = this.shelf.all[next];
    if (m) this.load(m, next);
    else this.fresh();
  }

  private restore(): void {
    const { removed } = this;
    if (!removed) return;
    this.removed = undefined;
    const place = Math.min(removed.place, this.shelf.all.length);
    this.shelf.insert(place, removed.motif);
    this.load(removed.motif, place);
  }

  // ----- Affichage -----

  private tell(text: string): void {
    this.message = text;
    this.show();
  }

  private get repeated(): boolean {
    return (byId('place-form') as HTMLFormElement)['layout'].value !== 'once';
  }

  /** Pendant un trait : la grille et le tricot seulement. */
  private sketch(): void {
    const { motif } = this;
    if (!motif) return;
    const limit = this.limit.valueAsNumber || FLOAT;
    const free = this.panel.technique !== 'stranded'; // pas de fil derriere
    const floats = free || isBlank(motif) ? [] : longFloats(motif, limit, this.repeated);
    this.grid.draw(motif, this.ratio, this.marking.checked ? floats : []);
    const knit = byId('motif-knit') as HTMLCanvasElement;
    drawKnit(knit, motif, this.ratio, knit.parentElement?.clientWidth ?? 260, KNIT);
    const longest = Math.max(0, ...floats.map((f) => f.length));
    const rows = new Set(floats.map((f) => f.y)).size;
    const many = free ? [] : rowColors(motif).flatMap((c, y) => (c.length > 2 ? [y + 1] : []));
    byId('motif-floats').textContent = [this.message, this.shelf.kept ? '' : 'Ce navigateur ne garde pas les motifs : les exporter avant de quitter la page.',
      floats.length === 0 ? '' : `Fil flottant sur plus de ${limit} m. dans ${rows} rang${rows > 1 ? 's' : ''} (jusqu'à ${longest} m.) : à croiser en route.`,
      many.length === 0 ? '' : `Plus de deux couleurs dans ${many.length === 1 ? `le rang ${many[0]}` : `${many.length} rangs`}.`,
      `Mailles aux proportions de l'échantillon : ${this.gauge.sts} m. et ${this.gauge.rows} rangs pour 10 cm.`].filter((x) => x !== '').join(' ');
  }

  private show(): void {
    const { motif } = this;
    if (!motif) return;
    [this.name.value, this.width.value, this.height.value] = [motif.name, String(motif.width), String(motif.height)];
    const { pen, fill: pot, across, along, undo, redo } = this.tools;
    for (const [b, on] of [[pen, !this.filling], [pot, this.filling], [across, this.mirror.across], [along, this.mirror.along]] as const) {
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    }
    undo.disabled = this.past.length === 0;
    redo.disabled = this.future.length === 0;
    for (const id of ['motif-copy', 'motif-delete', 'motif-give']) (byId(id) as HTMLButtonElement).disabled = this.place === undefined;
    (byId('motif-export') as HTMLButtonElement).disabled = this.shelf.all.length === 0;
    byId('motif-restore').hidden = !this.removed;
    this.showColors(motif);
    this.showShelf();
    this.sketch();
    this.panel.show(motif, this.gauge);
  }

  private showColors(m: Motif): void {
    const label = (i: number): string => (i === 0 ? 'Fond : le fil de la pièce' : `Couleur ${i}`);
    const swatches = m.colors.map((color, i) => {
      const b = h('button', { className: `yarn${i === this.color ? ' on' : ''}`, textContent: i === 0 ? 'fond' : String(i), title: label(i), onclick: () => {
        this.color = i;
        this.show();
      } });
      b.style.setProperty('--yarn', color);
      const dye = h('input', { type: 'color', value: color, title: `Changer la teinte : ${label(i)}`, onchange: () => this.change((x) => withColor(x, i, dye.value)) });
      return h('span', { className: 'dye' }, b, h('label', {}, '✎', dye));
    });
    const add = h('button', { className: 'tool', textContent: '+ couleur', disabled: m.colors.length >= MAX_COLORS, onclick: () => {
      this.color = m.colors.length;
      this.change((x) => ({ ...x, colors: [...x.colors, NEXT.find((c) => !x.colors.includes(c)) ?? INK] }));
    } });
    const drop = h('button', { className: 'tool', textContent: '− couleur', title: 'Retirer la couleur choisie : ses mailles reviennent au fond',
      disabled: this.color === 0 || m.colors.length <= 2, onclick: () => {
        const gone = this.color;
        this.color = Math.max(1, gone - 1);
        this.change((x) => withoutColor(x, gone));
      } });
    byId('motif-colors').replaceChildren(...swatches, add, drop);
  }

  private showShelf(): void {
    const list = byId('motif-list');
    list.replaceChildren(...this.shelf.all.map((m, i) => {
      const canvas = h('canvas');
      drawThumb(canvas, m, this.ratio, THUMB);
      return h('button', { className: i === this.place ? 'on' : '', title: `${m.name || 'Sans nom'}, ${m.width} m. × ${m.height} rangs`, onclick: () => {
        this.message = '';
        this.load(m, i);
        this.pane(DRAWING);
      } }, canvas, h('span', { textContent: m.name || 'Sans nom' }));
    }));
    // Le motif montre reste en vue dans la liste
    const shown = list.querySelector('.on')?.getBoundingClientRect();
    const box = list.getBoundingClientRect();
    if (shown && shown.bottom > box.bottom) list.scrollTop += shown.bottom - box.bottom + 2;
    else if (shown && shown.top < box.top) list.scrollTop -= box.top - shown.top + 2;
  }
}
