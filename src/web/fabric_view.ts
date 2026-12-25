// Tricot dessine. Seule la partie visible est peinte, sur une toile qui reste en place pendant que la page defile ; les
// brins sont ranges par couche, par fil et par carreau. La place des mailles se calcule quand on regarde cette vue, et
// s'affine par petits pas pour un grand tricot.

import { EMPTY, describe, siblings, stretchOf, toggle } from '../app/index.ts';
import type { Selection } from '../app/index.ts';
import type { Fabric, Pattern } from '../model/index.ts';
import { BACKING, Relaxation, THICKNESS, backing, buildMesh, drawYarn, groups, mix, pens, spotAt, spotsIn, yarnColor } from '../render/index.ts';
import type { Drawing, Point, Strand } from '../render/index.ts';
import { h } from './dom.ts';
import { pinch } from './pinch.ts';
import { choosesByTouch, currentChart, currentFabric, seesBack, shownYarns, solid } from './store.ts';
import type { State, Store } from './store.ts';

const SCALE_MIN = 1.5;
const SCALE_MAX = 60;
const SCALE_USUAL = 32;
/** En dessous, une maille n'est qu'un trait ; puis un brin sans contour ; puis un brin complet. */
const STRANDS = 5;
const DETAIL = 9;
/** Cote d'un carreau, en largeurs de maille. */
const TILE = 8;
/** Un brin deborde de son carreau d'autant au plus. */
const REACH = 1;
/** Calcul d'un seul tenant, puis par pas, en millisecondes. */
const AT_ONCE = 250;
const SLICE = 40;

interface Tiled {
  layer: number;
  yarn: string | undefined;
  tiles: Map<string, Path2D>;
}

/** Dessin d'une piece, pret a peindre. */
class Picture {
  readonly drawing: Drawing;
  readonly strands: Tiled[];

  constructor(drawing: Drawing) {
    this.drawing = drawing;
    this.strands = groups(drawing.strands).map(({ layer, yarn, strands }) => ({ layer, yarn, tiles: tiles(strands) }));
  }
}

function tiles(strands: readonly Strand[]): Map<string, Path2D> {
  const out = new Map<string, Path2D>();
  for (const { curve: c } of strands) {
    const key = `${Math.floor((c[0] + c[6]) / 2 / TILE)} ${Math.floor((c[1] + c[7]) / 2 / TILE)}`;
    let path = out.get(key);
    if (!path) out.set(key, (path = new Path2D()));
    path.moveTo(c[0], c[1]);
    path.bezierCurveTo(c[2], c[3], c[4], c[5], c[6], c[7]);
  }
  return out;
}

export class FabricView {
  private readonly store: Store;
  private readonly host: HTMLElement;
  private readonly status: (text: string) => void;
  private readonly canvas = h('canvas');
  private readonly sheet = h('div', { className: 'knitted' }, this.canvas);
  private readonly pictures = new WeakMap<Fabric, Picture>();
  private picture: Picture | undefined;
  /** Piece en cours de calcul. */
  private pending: Fabric | undefined;
  private shown: State | undefined;
  /** Repetitions de la derniere selection peinte. */
  private same: { of: Selection; nodes: ReadonlySet<number> } | undefined;
  private painted: Painted | undefined;
  private frame = 0;
  private anchor: Point | undefined;
  private drag: { from: Point; to: Point; base: Selection | undefined; moved: boolean } | undefined;

  constructor(store: Store, host: HTMLElement, status: (text: string) => void) {
    this.store = store;
    this.host = host;
    this.status = status;
    host.append(this.sheet);
    host.addEventListener('scroll', () => this.paintSoon());
    new ResizeObserver(() => this.paintSoon()).observe(host);
    host.addEventListener('wheel', (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      this.zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15);
    }, { passive: false });
    this.sheet.addEventListener('pointerdown', (e) => this.down(e));
    this.sheet.addEventListener('pointermove', (e) => this.move(e));
    this.sheet.addEventListener('pointerup', () => this.up());
    this.sheet.addEventListener('pointercancel', () => this.up());
    this.sheet.addEventListener('pointerleave', () => status(''));
    this.sheet.addEventListener('click', (e) => {
      if ((e as PointerEvent).pointerType === 'touch' && !choosesByTouch(this.store.state)) this.pick(e);
    });
    pinch(host, () => store.state.scale, (scale) => {
      if (!this.sheet.hidden) this.scaleTo(scale);
    });
    store.subscribe((s) => this.update(s));
  }

  /** Echelle qui montre toute la piece. */
  private whole(): number {
    const d = this.picture?.drawing;
    return d ? Math.min((this.host.clientWidth - 2) / d.width, (this.host.clientHeight - 2) / d.height) : SCALE_USUAL;
  }

  private scaleTo(scale: number): void {
    this.store.set({ scale: Math.min(SCALE_MAX, Math.max(SCALE_MIN, scale)) });
  }

  zoom(by: number): void {
    this.scaleTo(this.store.state.scale * by);
  }

  fit(): void {
    this.scaleTo(this.whole());
  }

  private update(s: State): void {
    const flat = s.view === 'fabric' && !solid(s);
    this.sheet.hidden = !flat;
    if (!flat) return;
    const p = this.shown;
    this.shown = s;
    const f = currentFabric(s);
    if (!p || f !== currentFabric(p)) {
      const moved = !p || s.doc.source !== p.doc.source || s.piece !== p.piece;
      if (moved) this.anchor = undefined;
      this.drag = undefined;
      this.load(f, moved);
      return;
    }
    if (s.scale !== p.scale) this.resize(p.scale);
    if (s.selection !== p.selection && s.origin !== 'fabric') this.reveal(s.selection);
    this.paintSoon();
  }

  // ----- Place des mailles -----

  private load(f: Fabric | undefined, moved: boolean): void {
    this.pending = undefined;
    const known = f && this.pictures.get(f);
    if (!f || known) {
      this.show(known, moved);
      return;
    }
    const mesh = buildMesh(f, false, stretchOf(this.store.state.doc));
    if (mesh.points.length === 0) {
      this.show(undefined, moved);
      return;
    }
    this.pending = f;
    const relaxation = new Relaxation(mesh);
    const run = (span: number): void => {
      const end = performance.now() + span;
      while (!relaxation.done && performance.now() < end) relaxation.step();
    };
    const draw = (): Picture => new Picture(drawYarn(f, mesh, relaxation.layout()));
    const finish = (first: boolean): void => {
      const picture = draw();
      if (relaxation.done) {
        this.pictures.set(f, picture);
        this.pending = undefined;
      }
      this.show(picture, first && moved);
    };
    run(AT_ONCE);
    finish(true);
    if (relaxation.done) return;
    this.status('Le tricot prend sa forme…');
    const later = (): void => {
      if (this.pending !== f) return; // autre piece, ou patron modifie entre-temps
      run(SLICE);
      if (!relaxation.done) {
        setTimeout(later);
        return;
      }
      finish(false);
      this.status('');
    };
    setTimeout(later);
  }

  private show(picture: Picture | undefined, moved: boolean): void {
    this.picture = picture;
    this.resize(this.store.state.scale);
    if (moved && picture) this.scaleTo(Math.min(SCALE_USUAL, this.whole()));
    this.paintSoon();
  }

  /** Taille de la feuille ; le milieu de la vue reste en place. */
  private resize(old: number): void {
    const { scale } = this.store.state;
    const { host, sheet } = this;
    const [x, y] = [host.scrollLeft + host.clientWidth / 2, host.scrollTop + host.clientHeight / 2];
    const d = this.picture?.drawing;
    sheet.style.width = d ? `${d.width * scale}px` : '';
    sheet.style.height = d ? `${d.height * scale}px` : '';
    const ratio = scale / old;
    host.scrollTo({ left: x * ratio - host.clientWidth / 2, top: y * ratio - host.clientHeight / 2 });
  }

  // ----- Peinture -----

  /** Coin haut gauche du tricot dans la vue, en pixels ; une piece plus petite que la vue est centree. */
  private origin(d: Drawing): Point {
    const { scale } = this.store.state;
    const { host } = this;
    return { x: Math.max(0, (host.clientWidth - d.width * scale) / 2) - host.scrollLeft,
      y: Math.max(0, (host.clientHeight - d.height * scale) / 2) - host.scrollTop };
  }

  private paintSoon(): void {
    if (this.frame !== 0 || this.sheet.hidden) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.paint();
    });
  }

  private paint(): void {
    const { host, canvas, picture } = this;
    const s = this.store.state;
    const ratio = window.devicePixelRatio;
    const [width, height] = [host.clientWidth, host.clientHeight];
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      [canvas.width, canvas.height] = [Math.round(width * ratio), Math.round(height * ratio)];
      [canvas.style.width, canvas.style.height] = [`${width}px`, `${height}px`];
    }
    const c = canvas.getContext('2d');
    if (!c) return;
    if (!picture) {
      this.painted = undefined;
      c.setTransform(ratio, 0, 0, ratio, 0, 0);
      c.clearRect(0, 0, width, height);
      c.fillStyle = '#766c60';
      c.font = '14px system-ui, sans-serif';
      c.fillText('Pas de tricot à montrer : aucun rang lu.', 12, 26);
      return;
    }
    const o = this.origin(picture.drawing);
    const now: Painted = { picture, scale: s.scale, selection: s.selection, yarns: s.doc.pattern?.yarns, back: seesBack(s), width, height, ratio, o,
      ...(this.drag?.moved ? { drag: this.drag.to } : {}) };
    const strips = this.scrolled(c, now) ?? [{ x: 0, y: 0, width, height }];
    this.painted = now;
    for (const r of strips) this.paintRegion(c, picture, r, o, ratio, s);
  }

  /** Vue seulement defilee : l'image est deplacee ; rend les bandes decouvertes, seules a peindre. */
  private scrolled(c: CanvasRenderingContext2D, now: Painted): Box[] | undefined {
    const old = this.painted;
    if (!old || old.drag || now.drag || (['picture', 'scale', 'selection', 'yarns', 'back', 'width', 'height', 'ratio'] as const).some((k) => old[k] !== now[k])) return undefined;
    const [dx, dy] = [now.o.x - old.o.x, now.o.y - old.o.y];
    const { width, height, ratio } = now;
    const whole = (v: number): boolean => Math.abs(v * ratio - Math.round(v * ratio)) < 1e-3;
    if (!whole(dx) || !whole(dy) || Math.abs(dx) >= width || Math.abs(dy) >= height) return undefined;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'copy';
    c.drawImage(this.canvas, Math.round(dx * ratio), Math.round(dy * ratio));
    c.globalCompositeOperation = 'source-over';
    const out: Box[] = [];
    if (dx !== 0) out.push({ x: dx > 0 ? 0 : width + Math.floor(dx), y: 0, width: Math.ceil(Math.abs(dx)), height });
    if (dy !== 0) out.push({ x: 0, y: dy > 0 ? 0 : height + Math.floor(dy), width, height: Math.ceil(Math.abs(dy)) });
    return out;
  }

  private paintRegion(c: CanvasRenderingContext2D, picture: Picture, r: Box, o: Point, ratio: number, s: State): void {
    const d = picture.drawing;
    const { scale } = s;
    c.save();
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    c.beginPath();
    c.rect(r.x, r.y, r.width, r.height);
    c.clip();
    c.clearRect(r.x, r.y, r.width, r.height);
    // Unites du dessin : largeurs de maille, y vers le haut ; le dos est en miroir
    const back = seesBack(s);
    c.setTransform((back ? -1 : 1) * ratio * scale, 0, 0, -ratio * scale, ratio * (o.x + (back ? d.width * scale : 0)), ratio * (o.y + d.height * scale));
    const [a, b] = [(r.x - o.x) / scale, (r.x + r.width - o.x) / scale];
    const view = { x0: back ? d.width - b : a, x1: back ? d.width - a : b,
      y0: d.height - (r.y + r.height - o.y) / scale, y1: d.height - (r.y - o.y) / scale };
    if (scale < STRANDS) this.paintSmall(c, d, view, s);
    else this.paintStrands(c, picture, view, s);
    this.paintSelection(c, d, view, s);
    if (this.drag?.moved) {
      const { from, to } = this.drag;
      c.strokeStyle = '#1565c0';
      c.lineWidth = 1.5 / scale;
      c.strokeRect(Math.min(from.x, to.x), Math.min(from.y, to.y), Math.abs(to.x - from.x), Math.abs(to.y - from.y));
    }
    c.restore();
  }

  private paintStrands(c: CanvasRenderingContext2D, picture: Picture, view: View, s: State): void {
    const yarns = shownYarns(s);
    const keys: string[] = [];
    for (let i = Math.floor((view.x0 - REACH) / TILE); i <= (view.x1 + REACH) / TILE; i++) {
      for (let j = Math.floor((view.y0 - REACH) / TILE); j <= (view.y1 + REACH) / TILE; j++) keys.push(`${i} ${j}`);
    }
    this.paintBacking(c, picture.drawing, view, s);
    for (const { layer, yarn, tiles: all } of picture.strands) {
      const paths = keys.map((k) => all.get(k)).filter((p) => p !== undefined);
      for (const pen of pens(yarnColor(yarns, yarn), layer, s.scale >= DETAIL)) {
        c.strokeStyle = pen.color;
        c.lineWidth = pen.width;
        c.lineCap = pen.round ? 'round' : 'butt';
        c.globalAlpha = pen.opacity ?? 1;
        for (const p of paths) c.stroke(p);
      }
      c.globalAlpha = 1;
    }
  }

  /** Fond sombre entre les brins ; les jours et les boucles ouvertes restent clairs. */
  private paintBacking(c: CanvasRenderingContext2D, d: Drawing, view: View, s: State): void {
    const yarns = shownYarns(s);
    const paths = new Map<string | undefined, Path2D>();
    for (const t of d.spots) {
      if (t.open || !inside(view, t.x1, t.y1)) continue;
      let p = paths.get(t.yarn);
      if (!p) paths.set(t.yarn, (p = new Path2D()));
      p.moveTo(t.x0, t.y0);
      p.lineTo(t.x1, t.y1);
    }
    c.lineCap = 'butt';
    c.lineWidth = BACKING;
    for (const [yarn, p] of paths) {
      c.strokeStyle = backing(yarnColor(yarns, yarn));
      c.stroke(p);
    }
  }

  /** De loin : un trait par maille, plus sombre pour une maille envers. */
  private paintSmall(c: CanvasRenderingContext2D, d: Drawing, view: View, s: State): void {
    const yarns = shownYarns(s);
    const paths = new Map<string, Path2D>();
    for (const t of d.spots) {
      if (!inside(view, t.x1, t.y1)) continue;
      const color = yarnColor(yarns, t.yarn);
      const shade = t.purl ? mix(color, 0, 0.16) : color;
      let p = paths.get(shade);
      if (!p) paths.set(shade, (p = new Path2D()));
      p.moveTo(t.x0, t.y0);
      p.lineTo(t.x1, t.y1);
    }
    c.lineCap = 'butt';
    for (const [width, darken] of [[1.12, 0.3], [1 - THICKNESS / 2, 0]] as const) {
      c.lineWidth = width;
      for (const [color, p] of paths) {
        c.strokeStyle = mix(color, 0, darken);
        c.stroke(p);
      }
    }
  }

  private paintSelection(c: CanvasRenderingContext2D, d: Drawing, view: View, s: State): void {
    const f = currentFabric(s);
    if (!f || !s.doc.pattern || s.selection.nodes.size === 0) return;
    if (this.same?.of !== s.selection) this.same = { of: s.selection, nodes: siblings(s.doc.pattern, f, s.selection) };
    const same = this.same.nodes;
    const [picked, others] = [new Path2D(), new Path2D()];
    for (const t of d.spots) {
      const p = s.selection.nodes.has(t.node) ? picked : same.has(t.node) ? others : undefined;
      if (!p || !inside(view, t.x1, t.y1)) continue;
      p.moveTo(t.x0, t.y0);
      p.lineTo(t.x1, t.y1);
    }
    c.lineCap = 'round';
    c.lineWidth = 0.75;
    c.strokeStyle = 'rgba(240, 160, 30, .36)';
    c.stroke(others);
    c.strokeStyle = 'rgba(21, 101, 192, .42)';
    c.stroke(picked);
  }

  // ----- Selection -----

  /** Fait defiler jusqu'a la premiere maille choisie si aucune n'est visible. */
  private reveal(sel: Selection): void {
    const d = this.picture?.drawing;
    if (!d) return;
    const { scale } = this.store.state;
    const { host } = this;
    const o = this.origin(d);
    const at = d.spots.filter((t) => sel.nodes.has(t.node)).map((t) => ({ x: o.x + (seesBack(this.store.state) ? d.width - t.x1 : t.x1) * scale, y: o.y + (d.height - t.y1) * scale }));
    const first = at[0];
    if (!first || at.some(({ x, y }) => x > 0 && x < host.clientWidth && y > 0 && y < host.clientHeight)) return;
    host.scrollBy({ left: first.x - host.clientWidth / 2, top: first.y - host.clientHeight / 2 });
  }

  /** Point du dessin sous le pointeur. */
  private at(e: MouseEvent): Point | undefined {
    const d = this.picture?.drawing;
    if (!d) return undefined;
    const box = this.host.getBoundingClientRect();
    const o = this.origin(d);
    const { scale } = this.store.state;
    const x = (e.clientX - box.left - o.x) / scale;
    return { x: seesBack(this.store.state) ? d.width - x : x, y: d.height - (e.clientY - box.top - o.y) / scale };
  }

  /** Le montage ne se choisit pas, comme sur le diagramme. */
  private readonly worked = (node: number): boolean => (currentFabric(this.store.state)?.nodes[node]?.row ?? 0) > 0;

  private down(e: PointerEvent): void {
    if (e.pointerType === 'touch' && !e.isPrimary) this.drag = undefined; // un second doigt : on pince
    if (e.button !== 0 || (e.pointerType === 'touch' && (!e.isPrimary || !choosesByTouch(this.store.state)))) return;
    e.preventDefault();
    const p = this.pick(e);
    if (!p) return;
    const from = e.shiftKey && this.anchor ? this.anchor : p;
    this.drag = { from, to: p, base: e.ctrlKey || e.metaKey ? this.store.state.selection : undefined, moved: false };
    this.sheet.setPointerCapture(e.pointerId);
  }

  /** Clic : une maille (Maj : rectangle depuis la derniere cliquee, Ctrl : ajouter ou retirer). */
  private pick(e: MouseEvent): Point | undefined {
    const d = this.picture?.drawing;
    const p = this.at(e);
    if (!d || !p) return undefined;
    const node = spotAt(d, p, this.worked);
    const more: Selection = { nodes: e.shiftKey && this.anchor ? spotsIn(d, this.anchor, p, this.worked) : new Set(node === undefined ? [] : [node]) };
    if (!e.shiftKey) this.anchor = p;
    const add = e.ctrlKey || e.metaKey;
    this.store.select(add ? toggle(this.store.state.selection, more) : more.nodes.size > 0 ? more : EMPTY, 'fabric');
    return p;
  }

  private move(e: PointerEvent): void {
    const s = this.store.state;
    const d = this.picture?.drawing;
    const [chart, f, p] = [currentChart(s), currentFabric(s), this.at(e)];
    if (!d || !chart || !f || !p) return;
    if (!this.drag || !e.isPrimary) {
      if (this.pending || !e.isPrimary) return;
      const node = spotAt(d, p, this.worked);
      this.status(node === undefined ? '' : describe(f, chart, { nodes: new Set([node]) }, s.lang));
      return;
    }
    const { drag } = this;
    // Un clic qui tremble reste un clic.
    if (!drag.moved && Math.hypot(p.x - drag.from.x, p.y - drag.from.y) * s.scale < 5) return;
    drag.moved = true;
    drag.to = p;
    const box = spotsIn(d, drag.from, p, this.worked);
    this.store.select({ nodes: drag.base ? new Set([...drag.base.nodes, ...box]) : box }, 'fabric');
    this.paintSoon();
  }

  private up(): void {
    this.drag = undefined;
    this.paintSoon();
  }
}

/** Ce que montre la toile, pour savoir ce qui en reste bon. */
interface Painted {
  picture: Picture;
  scale: number;
  selection: Selection;
  yarns: Pattern['yarns'];
  back: boolean;
  width: number;
  height: number;
  ratio: number;
  o: Point;
  drag?: Point;
}

/** Partie de la vue, en pixels. */
interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Partie du dessin a peindre, en largeurs de maille. */
interface View {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

function inside(v: View, x: number, y: number): boolean {
  return x > v.x0 - 2 && x < v.x1 + 2 && y > v.y0 - 2 && y < v.y1 + 2;
}
