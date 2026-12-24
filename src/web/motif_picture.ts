// Image ouverte pour en tirer un motif : reduite aux mailles et aux couleurs demandees, autant de fois qu'on veut.

import { MAX_SIDE, SAMPLES, cropBetween, fromPixels, rowsFor } from '../motif/index.ts';
import type { Crop, Motif, Point } from '../motif/index.ts';
import { byId, h } from './dom.ts';

const WIDTH = 40;
/** Image montree pour la recadrer : largeur et hauteur au plus, en pixels. */
const SHOWN = [260, 170] as const;
/** Glisse plus court, en pixels : un simple clic, qui ne recadre pas. */
const CLICK = 6;

export class MotifPicture {
  private readonly bar = byId('motif-picture');
  private readonly width = byId('picture-width') as HTMLInputElement;
  private readonly colors = byId('picture-colors') as HTMLInputElement;
  private readonly smooth = byId('picture-smooth') as HTMLInputElement;
  private readonly view = byId('picture-crop') as HTMLCanvasElement;
  private readonly whole = byId('picture-whole') as HTMLButtonElement;
  private image: ImageBitmap | undefined;
  private crop: Crop | undefined;
  private name = '';

  constructor(changed: () => void) {
    this.bar.onchange = () => {
      if ([this.width, this.colors].every((i) => i.checkValidity())) changed();
    };
    this.whole.onclick = () => {
      this.crop = undefined;
      this.show();
      changed();
    };
    this.dragged(changed);
  }

  /** Un rectangle trace a la souris ou au doigt devient la partie gardee. */
  private dragged(changed: () => void): void {
    const { view } = this;
    let from: Point | undefined;
    let before: Crop | undefined;
    const at = (e: PointerEvent): Point => {
      const box = view.getBoundingClientRect();
      const { width = 1, height = 1 } = this.image ?? {};
      return { x: ((e.clientX - box.left) / box.width) * width, y: ((e.clientY - box.top) / box.height) * height };
    };
    view.onpointerdown = (e) => {
      if (!this.image || e.button !== 0) return;
      view.setPointerCapture(e.pointerId);
      [from, before] = [at(e), this.crop];
    };
    view.onpointermove = (e) => {
      if (!from || !this.image) return;
      this.crop = cropBetween(from, at(e), this.image);
      this.show();
    };
    view.onpointerup = (e) => {
      if (!from || !this.image) return;
      const to = at(e);
      const scale = view.getBoundingClientRect().width / this.image.width;
      const drawn = Math.min(Math.abs(to.x - from.x), Math.abs(to.y - from.y)) * scale >= CLICK;
      this.crop = drawn ? cropBetween(from, to, this.image) : before;
      from = undefined;
      this.show();
      if (drawn) changed();
    };
    view.onpointercancel = () => {
      if (from) this.crop = before;
      from = undefined;
      this.show();
    };
  }

  /** Image entiere, ce qui n'est pas garde dans l'ombre. */
  private show(): void {
    const { image, crop, view } = this;
    this.whole.disabled = !crop;
    if (!image) return;
    const scale = Math.min(SHOWN[0] / image.width, SHOWN[1] / image.height);
    const dense = window.devicePixelRatio || 1;
    const [w, high] = [Math.max(1, image.width * scale), Math.max(1, image.height * scale)];
    [view.width, view.height] = [Math.ceil(w * dense), Math.ceil(high * dense)];
    [view.style.width, view.style.height] = [`${w}px`, `${high}px`];
    const c = view.getContext('2d');
    if (!c) return;
    c.scale(dense, dense);
    c.drawImage(image, 0, 0, w, high);
    if (!crop) return;
    const box = [crop.x * scale, crop.y * scale, crop.width * scale, crop.height * scale] as const;
    c.fillStyle = 'rgba(30, 25, 20, .6)';
    c.beginPath();
    c.rect(0, 0, w, high);
    c.rect(...box);
    c.fill('evenodd');
    c.strokeStyle = '#fff';
    c.strokeRect(...box);
  }

  /** Lit l'image dans la page (rien n'est envoye) ; echoue si le navigateur ne la connait pas. */
  async open(file: File): Promise<void> {
    const image = await createImageBitmap(file);
    this.close();
    this.image = image;
    this.name = file.name.replace(/\.[^.]+$/, '').replace(/_/g, ' ');
    this.width.value = String(Math.min(WIDTH, image.width));
    this.bar.hidden = false;
    this.show();
  }

  close(): void {
    this.image?.close();
    this.image = undefined;
    this.crop = undefined;
    this.bar.hidden = true;
  }

  /** `ratio` : largeur d'une maille pour une hauteur de 1. */
  motif(ratio: number): Motif | undefined {
    const { image } = this;
    if (!image) return undefined;
    const crop = this.crop ?? { x: 0, y: 0, width: image.width, height: image.height };
    // Une image tres haute tient dans la grille en perdant de la largeur
    let width = this.width.valueAsNumber;
    while (width > 1 && rowsFor(crop, width, ratio) > MAX_SIDE) width--;
    this.width.value = String(width);
    const [w, high] = [width * SAMPLES, rowsFor(crop, width, ratio) * SAMPLES];
    // Par moities : le navigateur ne regarde que quelques points quand il reduit beaucoup d'un coup
    let from: ImageBitmap | HTMLCanvasElement = this.crop ? this.scaled(image, crop.width, crop.height, crop) : image;
    for (let [a, b] = [crop.width, crop.height]; a > 2 * w && b > 2 * high;) {
      [a, b] = [Math.ceil(a / 2), Math.ceil(b / 2)];
      from = this.scaled(from, a, b);
    }
    const last = this.scaled(from, w, high);
    const data = last.getContext('2d')?.getImageData(0, 0, w, high);
    return data && fromPixels(data, this.name, this.colors.valueAsNumber, this.smooth.checked);
  }

  private scaled(from: ImageBitmap | HTMLCanvasElement, width: number, height: number, part: Crop = { x: 0, y: 0, width: from.width, height: from.height }): HTMLCanvasElement {
    const canvas = h('canvas', { width, height });
    canvas.getContext('2d')?.drawImage(from, part.x, part.y, part.width, part.height, 0, 0, width, height);
    return canvas;
  }
}
