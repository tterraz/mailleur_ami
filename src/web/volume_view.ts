// Tricot en volume, porte ou etale au sol, qu'on fait tourner. Memes gestes de choix que sur le tricot a plat ; glisser
// le tourne, Maj + glisser prend les mailles visibles d'un rectangle ; bouton « Selectionner » : l'inverse.

import { EMPTY, describe, siblings, toggle } from '../app/index.ts';
import type { Selection } from '../app/index.ts';
import type { Fabric, Pattern } from '../model/index.ts';
import { Dressing, turnedOut, yarnColor } from '../render/index.ts';
import type { Volume } from '../render/index.ts';
import { h } from './dom.ts';
import { EYE, Scene, project } from './scene.ts';
import type { Camera } from './scene.ts';
import { currentChart, currentFabric, solid } from './store.ts';
import type { Solid, State, Store } from './store.ts';

/** Pixels par largeur de maille ; en dessous de `STRANDS`, la surface seule est peinte. */
const [SCALE_MIN, SCALE_MAX, STRANDS] = [0.5, 90, 6];
/** Calcul d'un seul tenant, puis par pas, en millisecondes. */
const AT_ONCE = 250;
const SLICE = 30;
/** Forme du moment montree de temps en temps pendant un long calcul. */
const PREVIEW = 2500;
/** Image trop lente : la surface seule est peinte pendant qu'on tourne. */
const SLOW = 90;
/** Un clic tombe sur une maille a moins de tant de largeurs de maille. */
const REACH = 0.8;
/** Marge autour d'une image de l'ouvrage, en part de son plus grand cote. */
const MARGIN = 0.02;
/** Le fil deborde d'autant des coins des mailles, en largeurs de maille. */
const OVERHANG = 1;
const PICKED: Rgb = [21, 101, 192];
const SAME: Rgb = [240, 160, 30];

type Rgb = [number, number, number];
interface Spot {
  x: number;
  y: number;
}
interface Drag {
  mode: 'turn' | 'move' | 'choose';
  from: Spot;
  to: Spot;
  base: Selection | undefined;
  moved: boolean;
}

function rgb(color: string): Rgb {
  const v = parseInt(color.slice(1), 16);
  return Number.isNaN(v) ? [227, 214, 189] : [v >> 16, (v >> 8) & 255, v & 255];
}

const blend = (a: Rgb, b: Rgb, part: number): Rgb => [0, 1, 2].map((k) => Math.round(a[k]! * (1 - part) + b[k]! * part)) as Rgb;

/** Orientation de depart : le pied et la main se regardent de cote ; au sol, l'oeil est au-dessus. */
function facing({ as, stand }: Solid): [number, number] {
  return as === 'laid' ? [0, 0] : [stand === 'foot' ? -1 : stand === 'hand' ? 0.9 : 0, 0.25];
}

/** Facon de montrer un ouvrage : porte ou etale, et par quel corps. */
const posture = ({ as, stand }: Solid): string => `${as} ${stand ?? ''}`;
/** Meme forme a montrer. */
const alike = (a: Solid, b: Solid): boolean => a.fabrics === b.fabrics && a.back === b.back && posture(a) === posture(b);

/** Rotation d'une vue. */
function turned(yaw: number, pitch: number): number[] {
  const [c, s, p, q] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
  return [c, 0, s, q * s, p, -q * c, -p * s, q, p * c];
}

/** Place que prend le tricot, a un pixel par largeur de maille : gauche, droite, bas, haut. */
function extent(v: Volume, turn: readonly number[]): [number, number, number, number] {
  const flat: Camera = { turn, scale: 1, x: 0, y: 0 };
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (let i = 0; i < v.corners.length; i += 3) {
    const [x, y] = project(flat, v.radius, v.corners[i]!, v.corners[i + 1]!, v.corners[i + 2]!);
    [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
  }
  return [x0, x1, y0, y1];
}

/** Couleur du fil de chaque maille. */
function dyed(v: Volume, yarns: Pattern['yarns']): (patch: number) => Rgb {
  const known = new Map<string | undefined, Rgb>();
  return (i) => {
    const { yarn } = v.patches[i]!;
    let c = known.get(yarn);
    if (!c) known.set(yarn, (c = rgb(yarnColor(yarns, yarn))));
    return c;
  };
}

/** Forme du moment, chaque maille rattachee a sa piece du patron ouvert. */
function drawn(job: Dressing, { pieces }: Solid): Volume {
  const volume = job.draw();
  for (const p of volume.patches) if (p.piece !== undefined) p.piece = pieces[p.piece]!;
  return volume;
}

function advance(job: Dressing, span: number): void {
  const end = performance.now() + span;
  while (!job.done && performance.now() < end) job.step();
}

export class VolumeView {
  private readonly store: Store;
  private readonly host: HTMLElement;
  private readonly status: (text: string) => void;
  private readonly canvas = h('canvas', { className: 'volume' });
  private readonly frame_ = h('div', { className: 'choice', hidden: true });
  private readonly scene: Scene | undefined;
  /** Formes deja calculees. */
  private readonly volumes = new WeakMap<readonly Fabric[], Map<string, Volume>>();
  /** Les memes, retournees. */
  private readonly turned = new WeakMap<Volume, Volume>();
  private volume: Volume | undefined;
  private pending: Solid | undefined;
  private subject: Solid | undefined;
  private shown: State | undefined;
  private same: { of: Selection; nodes: ReadonlySet<number> } | undefined;
  /** Orientation : autour de l'axe du tricot, puis bascule vers l'oeil, en radians. */
  private yaw = 0;
  private pitch = 0.25;
  private camera: Omit<Camera, 'turn'> = { scale: 10, x: 0, y: 0 };
  /** L'utilisateur a choisi sa vue : la forme qui change ne la recadre plus. */
  private held = false;
  private frame = 0;
  private slow = false;
  private last = 0;
  private anchor: Spot | undefined;
  private drag: Drag | undefined;
  /** Doigts poses, par numero de pointeur. */
  private readonly fingers = new Map<number, Spot>();

  constructor(store: Store, host: HTMLElement, status: (text: string) => void) {
    this.store = store;
    this.host = host;
    this.status = status;
    this.scene = Scene.on(this.canvas);
    host.append(this.canvas, this.frame_);
    if (!this.scene) store.set({ volume: false });
    const { canvas } = this;
    new ResizeObserver(() => {
      if (!this.held && host.clientHeight > 0) this.fit();
      this.paintSoon();
    }).observe(host);
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.zoom(Math.exp(-Math.sign(e.deltaY) * Math.min(0.3, Math.abs(e.deltaY) / 400 + 0.05)), this.at(e));
    }, { passive: false });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    canvas.addEventListener('pointerup', (e) => this.up(e));
    canvas.addEventListener('pointercancel', (e) => this.up(e, true));
    canvas.addEventListener('pointerleave', () => status(''));
    store.subscribe((s) => this.update(s));
  }

  // ----- Vue -----

  private view(): Camera {
    return { turn: turned(this.yaw, this.pitch), ...this.camera };
  }

  zoom(by: number, about: Spot = { x: 0, y: 0 }): void {
    this.held = true;
    const { scale, x, y } = this.camera;
    const to = Math.min(SCALE_MAX, Math.max(SCALE_MIN, scale * by));
    const r = to / scale;
    this.camera = { scale: to, x: about.x + (x - about.x) * r, y: about.y + (y - about.y) * r };
    this.paintSoon();
  }

  /** Cadre tout l'ouvrage dans la vue. */
  fit(): void {
    const v = this.volume;
    if (!v) return;
    const [x0, x1, y0, y1] = extent(v, turned(this.yaw, this.pitch));
    const scale = Math.min(SCALE_MAX, Math.max(SCALE_MIN, 0.94 * Math.min(this.host.clientWidth / (x1 - x0), this.host.clientHeight / (y1 - y0))));
    this.camera = { scale, x: (-scale * (x0 + x1)) / 2, y: (-scale * (y0 + y1)) / 2 };
    this.paintSoon();
  }

  private update(s: State): void {
    const subject = s.view === 'fabric' ? solid(s) : undefined;
    this.canvas.hidden = !subject;
    if (!subject) return;
    const p = this.shown;
    this.shown = s;
    if (!this.subject || !alike(subject, this.subject)) {
      const { subject: q } = this;
      const moved = !p || !q || s.doc.source !== p.doc.source || posture(subject) !== posture(q) || String(subject.pieces) !== String(q.pieces);
      if (moved) this.anchor = undefined;
      if (moved) [this.yaw, this.pitch] = facing(subject);
      this.subject = subject;
      this.load(subject, moved);
      return;
    }
    if (!p) return;
    if (s.selection !== p.selection || s.piece !== p.piece || s.doc !== p.doc) this.color();
    if (s.selection !== p.selection && s.origin !== 'fabric') this.reveal(s.selection);
    this.paintSoon();
  }

  // ----- Forme -----

  private known(subject: Solid): Volume | undefined {
    const front = this.volumes.get(subject.fabrics)?.get(posture(subject));
    return front && this.faced(front, subject);
  }

  /** La face demandee de cette forme. */
  private faced(front: Volume, { back }: Solid): Volume {
    if (!back) return front;
    const out = this.turned.get(front) ?? turnedOut(front);
    this.turned.set(front, out);
    return out;
  }

  private keep(subject: Solid, volume: Volume): void {
    const all = this.volumes.get(subject.fabrics) ?? new Map<string, Volume>();
    this.volumes.set(subject.fabrics, all.set(posture(subject), volume));
  }

  private job({ as, stand, pattern, fabrics }: Solid): Dressing | undefined {
    return fabrics.some((f) => f.nodes.length > 0) ? new Dressing(pattern, fabrics, stand, as === 'laid') : undefined;
  }

  private load(subject: Solid, moved: boolean): void {
    if (moved) this.held = false;
    this.pending = undefined;
    const known = this.known(subject);
    const job = known ? undefined : this.job(subject);
    if (!job) {
      this.show(known);
      return;
    }
    this.pending = subject;
    let cost = 0;
    const finish = (): void => {
      const start = performance.now();
      const volume = drawn(job, subject);
      cost = performance.now() - start;
      if (job.done) {
        this.keep(subject, volume);
        this.pending = undefined;
      }
      this.show(this.faced(volume, subject));
    };
    advance(job, AT_ONCE);
    finish();
    if (job.done) return;
    this.status('Le tricot prend sa forme…');
    let seen = performance.now();
    const later = (): void => {
      if (this.pending !== subject) return; // autre piece, ou patron modifie entre-temps
      advance(job, SLICE);
      if (!job.done) {
        if (performance.now() - seen > Math.max(PREVIEW, 10 * cost)) {
          finish();
          seen = performance.now();
        }
        setTimeout(later);
        return;
      }
      finish();
      this.status('');
    };
    setTimeout(later);
  }

  /** Attend que l'ouvrage ait sa forme, sans figer la page ; faux s'il n'y a rien a montrer. */
  async shape(subject: Solid): Promise<boolean> {
    let job: Dressing | undefined;
    while (!this.known(subject)) {
      // L'onglet calcule peut-etre deja cette forme
      if (!this.pending || !alike(this.pending, subject)) {
        job ??= this.job(subject);
        if (!job) return false;
        this.status('Le tricot prend sa forme…');
        advance(job, SLICE);
        if (job.done) this.keep(subject, drawn(job, subject));
      }
      await new Promise((r) => setTimeout(r));
    }
    if (job) this.status('');
    return true;
  }

  /** Image de tout l'ouvrage sur fond blanc, `size` pixels au plus grand cote, tourne comme dans l'onglet s'il y est ; rien si sa
   * forme n'est pas encore connue (`shape`). */
  picture(subject: Solid, size: number): HTMLCanvasElement | undefined {
    const v = this.known(subject);
    if (!v) return undefined;
    // Patron modifie depuis : l'onglet garderait lui aussi son orientation
    const here = this.subject && posture(this.subject) === posture(subject) && String(this.subject.pieces) === String(subject.pieces)
      && this.shown?.doc.source === this.store.state.doc.source;
    const turn = here ? turned(this.yaw, this.pitch) : turned(...facing(subject));
    const [x0, x1, y0, y1] = extent(v, turn).map((e, i) => e + (i % 2 === 0 ? -OVERHANG : OVERHANG)) as [number, number, number, number];
    const scale = (size * (1 - 2 * MARGIN)) / Math.max(x1 - x0, y1 - y0);
    const side = (length: number): number => Math.round(length * scale + 2 * MARGIN * size);
    const canvas = h('canvas', { width: side(x1 - x0), height: side(y1 - y0) });
    const scene = Scene.on(canvas);
    if (!scene) return undefined;
    scene.load(v);
    scene.paint(dyed(v, subject.pattern.yarns));
    scene.draw({ turn, scale, x: (-scale * (x0 + x1)) / 2, y: (-scale * (y0 + y1)) / 2 }, 1, scale >= STRANDS, true);
    // Copie : l'image survit a la carte graphique rendue
    const copy = h('canvas', { width: canvas.width, height: canvas.height });
    copy.getContext('2d')?.drawImage(canvas, 0, 0);
    scene.release();
    return copy;
  }

  private show(volume: Volume | undefined): void {
    this.volume = volume;
    if (volume) {
      this.scene?.load(volume);
      this.color();
    }
    if (!this.held) this.fit();
    this.paintSoon();
  }

  /** Couleur des mailles : fil, selection et ses repetitions. */
  private color(): void {
    const s = this.store.state;
    const [f, v, pattern] = [currentFabric(s), this.volume, s.doc.pattern];
    if (!f || !v) return;
    const { nodes } = s.selection;
    if (pattern && this.same?.of !== s.selection) this.same = { of: s.selection, nodes: nodes.size === 0 ? new Set() : siblings(pattern, f, s.selection) };
    const same = this.same?.nodes;
    const own = dyed(v, pattern?.yarns);
    this.scene?.paint((i) => {
      const p = v.patches[i]!;
      const c = own(i);
      if (p.piece !== undefined && p.piece !== s.piece) return c;
      return nodes.has(p.node) ? blend(c, PICKED, 0.6) : same?.has(p.node) ? blend(c, SAME, 0.5) : c;
    });
  }

  private paintSoon(): void {
    if (this.frame !== 0 || this.canvas.hidden) return;
    this.frame = requestAnimationFrame((now) => {
      this.frame = 0;
      this.paint(now);
    });
  }

  private paint(now: number): void {
    const { host, canvas } = this;
    const ratio = window.devicePixelRatio;
    const [width, height] = [Math.round(host.clientWidth * ratio), Math.round(host.clientHeight * ratio)];
    if (width === 0 || height === 0) return;
    if (canvas.width !== width || canvas.height !== height) {
      [canvas.width, canvas.height] = [width, height];
      [canvas.style.width, canvas.style.height] = [`${host.clientWidth}px`, `${host.clientHeight}px`];
    }
    const turning = this.drag?.moved === true && this.drag.mode !== 'choose';
    // Deux images de suite pendant qu'on tourne : leur ecart dit si la machine suit
    if (turning && this.last > 0 && now - this.last > SLOW && now - this.last < 2000) this.slow = true;
    this.last = turning ? now : 0;
    this.scene?.draw(this.view(), ratio, this.camera.scale >= STRANDS && !(turning && this.slow));
  }

  // ----- Selection -----

  /** Milieu de chaque maille sur la toile, et si on la voit de l'endroit. */
  private spots(visit: (node: number, piece: number, x: number, y: number, near: number, front: boolean) => void): void {
    const v = this.volume;
    if (!v) return;
    const { doc, piece: current } = this.store.state;
    const c = this.view();
    const t = c.turn;
    v.patches.forEach((p, i) => {
      const piece = p.piece ?? current;
      if ((doc.fabrics[piece]?.nodes[p.node]?.row ?? 0) === 0) return; // le montage ne se choisit pas
      const mid = (k: number): number => (v.corners[12 * i + k]! + v.corners[12 * i + 3 + k]! + v.corners[12 * i + 6 + k]! + v.corners[12 * i + 9 + k]!) / 4;
      const [x, y, near] = project(c, v.radius, mid(0), mid(1), mid(2));
      const facing = [0, 1, 2].map((r) => t[3 * r]! * v.normal[3 * i]! + t[3 * r + 1]! * v.normal[3 * i + 1]! + t[3 * r + 2]! * v.normal[3 * i + 2]!);
      const [px, py] = [(x - c.x) / c.scale, (y - c.y) / c.scale];
      visit(p.node, piece, x, y, near, facing[2]! * EYE * v.radius - facing[0]! * px - facing[1]! * py > 0);
    });
  }

  /** Maille sous le pointeur : la plus proche de l'oeil. */
  private under(at: Spot): { node: number; piece: number } | undefined {
    const reach = REACH * this.camera.scale;
    const near: { node: number; piece: number; far: number; depth: number }[] = [];
    this.spots((node, piece, x, y, depth) => {
      const far = Math.hypot(x - at.x, y - at.y);
      if (far < reach) near.push({ node, piece, far, depth });
    });
    const top = near.reduce((m, s) => Math.max(m, s.depth), -Infinity);
    return near.filter((s) => s.depth > top - 1.5).sort((a, b) => a.far - b.far)[0];
  }

  /** Mailles de la piece vues de l'endroit, et que rien ne cache. */
  private visible(visit: (node: number, x: number, y: number) => void): void {
    const { piece: current } = this.store.state;
    const size = Math.max(4, this.camera.scale);
    const cell = (x: number, y: number): string => `${Math.round(x / size)} ${Math.round(y / size)}`;
    const top = new Map<string, number>();
    const own: { node: number; x: number; y: number; near: number }[] = [];
    this.spots((node, piece, x, y, near, front) => {
      const c = cell(x, y);
      top.set(c, Math.max(top.get(c) ?? -Infinity, near));
      if (front && piece === current) own.push({ node, x, y, near });
    });
    for (const { node, x, y, near } of own) if (near > top.get(cell(x, y))! - 2) visit(node, x, y);
  }

  private inside(a: Spot, b: Spot): Set<number> {
    const [x0, x1, y0, y1] = [Math.min(a.x, b.x), Math.max(a.x, b.x), Math.min(a.y, b.y), Math.max(a.y, b.y)];
    const out = new Set<number>();
    this.visible((node, x, y) => {
      if (x >= x0 && x <= x1 && y >= y0 && y <= y1) out.add(node);
    });
    return out;
  }

  /** Tourne la piece vers la premiere maille choisie si on ne la voit pas. */
  private reveal(sel: Selection): void {
    const v = this.volume;
    if (!v || sel.nodes.size === 0) return;
    let seen = false;
    const [w, height] = [this.host.clientWidth / 2, this.host.clientHeight / 2];
    this.visible((node, x, y) => {
      seen ||= sel.nodes.has(node) && Math.abs(x) < w && Math.abs(y) < height;
    });
    if (seen) return;
    const { piece } = this.store.state;
    const i = v.patches.findIndex((p) => (p.piece ?? piece) === piece && sel.nodes.has(p.node));
    if (i < 0) return;
    const [x, y, z] = [v.normal[3 * i]!, v.normal[3 * i + 1]!, v.normal[3 * i + 2]!];
    this.yaw = -Math.atan2(x, z);
    this.pitch = Math.atan2(y, Math.hypot(x, z));
    this.held = true;
    this.fit();
  }

  /** Pointeur sur la toile, depuis son centre, y vers le haut. */
  private at(e: MouseEvent): Spot {
    const box = this.canvas.getBoundingClientRect();
    return { x: e.clientX - box.left - box.width / 2, y: box.top + box.height / 2 - e.clientY };
  }

  private down(e: PointerEvent): void {
    if (e.button > 2) return;
    e.preventDefault();
    this.canvas.setPointerCapture(e.pointerId);
    const from = this.at(e);
    this.fingers.set(e.pointerId, from);
    if (this.fingers.size > 1) {
      if (this.drag) this.drag = { ...this.drag, mode: 'move', moved: true };
      this.outline();
      return;
    }
    const mode = e.button > 0 ? 'move' : e.shiftKey !== this.store.state.choosing ? 'choose' : 'turn';
    this.drag = { mode, from, to: from, base: e.ctrlKey || e.metaKey ? this.store.state.selection : undefined, moved: false };
  }

  private move(e: PointerEvent): void {
    const p = this.at(e);
    const { drag } = this;
    if (!drag) {
      if (!this.pending) this.hover(p);
      return;
    }
    if (this.fingers.size > 1) {
      this.pinch(e.pointerId, p);
      return;
    }
    // Un clic qui tremble reste un clic.
    if (!drag.moved && Math.hypot(p.x - drag.from.x, p.y - drag.from.y) < 5) return;
    if (!drag.moved && drag.mode === 'choose' && !drag.base) this.enter(drag.from);
    drag.moved = true;
    if (drag.mode !== 'choose') this.held = true;
    const [dx, dy] = [p.x - drag.to.x, p.y - drag.to.y];
    drag.to = p;
    this.fingers.set(e.pointerId, p);
    if (drag.mode === 'choose') {
      const box = this.inside(drag.from, p);
      this.outline(drag.from, p);
      this.store.select({ nodes: drag.base ? new Set([...drag.base.nodes, ...box]) : box }, 'fabric');
      return;
    }
    if (drag.mode === 'move') this.camera = { ...this.camera, x: this.camera.x + dx, y: this.camera.y + dy };
    else {
      // Une largeur de vue : un demi-tour
      const by = Math.PI / Math.max(200, Math.min(this.host.clientWidth, 700));
      this.yaw += dx * by;
      this.pitch = Math.min(Math.PI / 2, Math.max(-Math.PI / 2, this.pitch - dy * by));
    }
    this.paintSoon();
  }

  /** Rectangle commence sur une autre piece : il choisit dans celle-la. */
  private enter(from: Spot): void {
    const at = this.under(from);
    if (at && at.piece !== this.store.state.piece) this.store.set({ piece: at.piece, selection: EMPTY, origin: 'fabric' });
  }

  /** Deux doigts : deplacer et agrandir. */
  private pinch(id: number, p: Spot): void {
    const old = this.fingers.get(id);
    const other = [...this.fingers].find(([k]) => k !== id)?.[1];
    if (!old || !other) return;
    this.fingers.set(id, p);
    this.camera = { ...this.camera, x: this.camera.x + (p.x - old.x) / 2, y: this.camera.y + (p.y - old.y) / 2 };
    const [a, b] = [Math.hypot(old.x - other.x, old.y - other.y), Math.hypot(p.x - other.x, p.y - other.y)];
    this.zoom(b / Math.max(1, a), { x: (p.x + other.x) / 2, y: (p.y + other.y) / 2 });
  }

  private hover(p: Spot): void {
    const s = this.store.state;
    const at = this.under(p);
    const [chart, f] = [currentChart(s, at?.piece), s.doc.fabrics[at?.piece ?? -1]];
    this.status(!at || !chart || !f ? '' : describe(f, chart, { nodes: new Set([at.node]) }, s.lang));
  }

  private up(e: PointerEvent, cancelled = false): void {
    const { drag } = this;
    this.fingers.delete(e.pointerId);
    if (this.fingers.size > 0 || !drag) return;
    this.drag = undefined;
    this.outline();
    if (!drag.moved && !cancelled && e.button === 0) this.pick(drag.from, e);
    this.paintSoon();
  }

  /** Clic : une maille (Maj : rectangle depuis la derniere cliquee, Ctrl : ajouter ou retirer). */
  private pick(p: Spot, e: MouseEvent): void {
    const at = this.under(p);
    if (at && at.piece !== this.store.state.piece && !e.shiftKey) {
      // Maille d'une autre piece : le texte et le diagramme passent a elle
      this.anchor = p;
      this.store.set({ piece: at.piece, selection: { nodes: new Set([at.node]) }, origin: 'fabric' });
      return;
    }
    const more: Selection = { nodes: e.shiftKey && this.anchor ? this.inside(this.anchor, p) : new Set(at ? [at.node] : []) };
    if (!e.shiftKey) this.anchor = p;
    const add = e.ctrlKey || e.metaKey;
    this.store.select(add ? toggle(this.store.state.selection, more) : more.nodes.size > 0 ? more : EMPTY, 'fabric');
  }

  /** Cadre du rectangle en cours ; sans coins, il disparait. */
  private outline(a?: Spot, b?: Spot): void {
    const { style } = this.frame_;
    this.frame_.hidden = !a || !b;
    if (!a || !b) return;
    const [cx, cy] = [this.host.clientWidth / 2, this.host.clientHeight / 2];
    [style.left, style.top] = [`${cx + Math.min(a.x, b.x)}px`, `${cy - Math.max(a.y, b.y)}px`];
    [style.width, style.height] = [`${Math.abs(a.x - b.x)}px`, `${Math.abs(a.y - b.y)}px`];
  }
}
