// Image ouverte pour en tirer un motif : reduite aux mailles et aux couleurs demandees, autant de fois qu'on veut.

import { MAX_SIDE, SAMPLES, fromPixels, rowsFor } from '../motif/index.ts';
import type { Motif } from '../motif/index.ts';
import { byId, h } from './dom.ts';

const WIDTH = 40;

export class MotifPicture {
  private readonly bar = byId('motif-picture');
  private readonly width = byId('picture-width') as HTMLInputElement;
  private readonly colors = byId('picture-colors') as HTMLInputElement;
  private readonly smooth = byId('picture-smooth') as HTMLInputElement;
  private image: ImageBitmap | undefined;
  private name = '';

  constructor(changed: () => void) {
    this.bar.onchange = () => {
      if ([this.width, this.colors].every((i) => i.checkValidity())) changed();
    };
  }

  /** Lit l'image dans la page (rien n'est envoye) ; echoue si le navigateur ne la connait pas. */
  async open(file: File): Promise<void> {
    const image = await createImageBitmap(file);
    this.close();
    this.image = image;
    this.name = file.name.replace(/\.[^.]+$/, '').replace(/_/g, ' ');
    this.width.value = String(Math.min(WIDTH, image.width));
    this.bar.hidden = false;
  }

  close(): void {
    this.image?.close();
    this.image = undefined;
    this.bar.hidden = true;
  }

  /** `ratio` : largeur d'une maille pour une hauteur de 1. */
  motif(ratio: number): Motif | undefined {
    const { image } = this;
    if (!image) return undefined;
    // Une image tres haute tient dans la grille en perdant de la largeur
    let width = this.width.valueAsNumber;
    while (width > 1 && rowsFor(image, width, ratio) > MAX_SIDE) width--;
    this.width.value = String(width);
    const [w, high] = [width * SAMPLES, rowsFor(image, width, ratio) * SAMPLES];
    // Par moities : le navigateur ne regarde que quelques points quand il reduit beaucoup d'un coup
    let from: ImageBitmap | HTMLCanvasElement = image;
    for (let [a, b] = [image.width, image.height]; a > 2 * w && b > 2 * high;) {
      [a, b] = [Math.ceil(a / 2), Math.ceil(b / 2)];
      from = this.scaled(from, a, b);
    }
    const last = this.scaled(from, w, high);
    const data = last.getContext('2d')?.getImageData(0, 0, w, high);
    return data && fromPixels(data, this.name, this.colors.valueAsNumber, this.smooth.checked);
  }

  private scaled(from: ImageBitmap | HTMLCanvasElement, width: number, height: number): HTMLCanvasElement {
    const canvas = h('canvas', { width, height });
    canvas.getContext('2d')?.drawImage(from, 0, 0, width, height);
    return canvas;
  }
}
