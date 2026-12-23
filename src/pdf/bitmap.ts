// Image en niveaux de gris, avec ses pixels colores a part.

export interface Bitmap {
  width: number;
  height: number;
  /** 0 noir, 255 blanc. */
  gray: Uint8Array;
  /** 1 : pixel colore (un cadre rouge, pas un trait noir ou gris). */
  color: Uint8Array;
  /** Rouge, vert, bleu de chaque pixel ; absent d'une image en gris. */
  rgb?: Uint8Array;
}

/** Pixels en RVB (3 octets), RVBA (4) ou gris (1) ; le transparent est blanc. */
export function bitmap(width: number, height: number, data: Uint8Array | Uint8ClampedArray, channels: 1 | 3 | 4): Bitmap {
  const n = width * height;
  const gray = new Uint8Array(n);
  const color = new Uint8Array(n);
  const rgb = new Uint8Array(channels === 1 ? 0 : 3 * n);
  if (channels === 1) for (let i = 0; i < n; i++) gray[i] = data[i] as number;
  else for (let i = 0, p = 0; i < n; i++, p += channels) {
    const r = data[p] as number;
    const g = data[p + 1] as number;
    const b = data[p + 2] as number;
    const a = channels === 4 ? (data[p + 3] as number) / 255 : 1;
    gray[i] = Math.round((0.299 * r + 0.587 * g + 0.114 * b) * a + 255 * (1 - a));
    if (a > 0.5 && Math.max(r, g, b) - Math.min(r, g, b) > 90) color[i] = 1;
    [r, g, b].forEach((v, k) => { rgb[3 * i + k] = Math.round(v * a + 255 * (1 - a)); });
  }
  return { width, height, gray, color, ...(channels === 1 ? {} : { rgb }) };
}

/** Vrai si l'image a assez de blanc pour etre un diagramme ; une photo n'est pas convertie. */
export function mostlyPaper(data: ArrayLike<number>, channels: 1 | 3 | 4): boolean {
  let [white, all] = [0, 0];
  for (let p = 0; p + channels <= data.length; p += 101 * channels) {
    all++;
    const clear = channels === 4 && (data[p + 3] as number) < 128;
    if (clear || Math.min(data[p] as number, data[p + (channels === 1 ? 0 : 1)] as number, data[p + (channels === 1 ? 0 : 2)] as number) > 225) white++;
  }
  return white > 0.25 * all;
}

/** Rectangle de pixels, bornes de droite et du bas exclues. */
export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Part des pixels d'un rectangle qui verifient `test`. */
export function share(b: Bitmap, r: Box, test: (i: number) => boolean): number {
  let [hit, all] = [0, 0];
  for (let y = Math.max(0, Math.round(r.y0)); y < Math.min(b.height, Math.round(r.y1)); y++) {
    for (let x = Math.max(0, Math.round(r.x0)); x < Math.min(b.width, Math.round(r.x1)); x++) {
      all++;
      if (test(y * b.width + x)) hit++;
    }
  }
  return all === 0 ? 0 : hit / all;
}
