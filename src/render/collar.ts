// Col droit d'un gilet etale au sol. De vraies cotes se resserrent et montent droit ; le calcul, lui, garde leur largeur a chaque maille et
// couche le col en travers. Il est donc laisse hors du calcul, comme le haut des bandes de boutonnage qui montent a ses bouts : au dessin,
// chaque colonne monte tout droit de l'encolure, une fois celle-ci en place.

import type { Shape } from './inflate.ts';

/** Point du col : entre deux mailles de l'encolure, `share` du chemin de l'une a l'autre, `high` au-dessus d'elles. */
export interface Rising {
  i: number;
  from: number;
  share: number;
  high: number;
}

/**
 * Point d'une bande : a `share` du chemin de `foot`, maille de sa colonne au dernier rang qui tient au devant, jusqu'en haut du col : a `across`
 * (vers la droite) de `onto`, maille du bout du col, et `over` au-dessus d'elle. Ce dernier rang est penche : la pente se perd en montant.
 * `way` : 1 si la bande se tricote vers le haut.
 */
export interface Beside {
  i: number;
  onto: number;
  foot: number;
  across: number;
  share: number;
  over: number;
  way: 1 | -1;
}

export interface Raised {
  /** Mailles de l'encolure ou le col est releve, de sa gauche a sa droite. */
  rim: number[];
  collar: Rising[];
  bands: Beside[];
}

/** De part et d'autre, tant de mailles de l'encolure donnent la ligne que suit le col ; il la rejoint en tant de rangs. */
const [REACH, EASE] = [3, 3];

/** Dresse le col et le haut des bandes, en place. */
export function raise({ at, u, v }: Shape, { rim, collar, bands }: Raised): void {
  const last = rim.length - 1;
  const place = (q: number, k: number): number => at[3 * rim[q]! + k]!;
  const line = rim.map((_, q) => {
    const reach = Math.min(REACH, q, last - q);
    return [0, 1, 2].map((k) => Array.from({ length: 2 * reach + 1 }, (_, j) => place(q - reach + j, k)).reduce((a, b) => a + b, 0) / (2 * reach + 1));
  });
  const own = rim.map((_, q) => [0, 1, 2].map((k) => place(q, k)));
  for (const { i, from, share, high } of collar) {
    const ease = Math.min(1, high / EASE);
    for (let k = 0; k < 3; k++) {
      const [a, b] = [from, from + 1].map((q) => own[q]![k]! + ease * (line[q]![k]! - own[q]![k]!)) as [number, number];
      at[3 * i + k] = a + share * (b - a) + (k === 1 ? high : 0);
    }
    const [a, b] = [line[Math.max(0, from - 1)]!, line[Math.min(last, from + 2)]!];
    const long = Math.hypot(b[0]! - a[0]!, b[2]! - a[2]!) || 1;
    u.set([(b[0]! - a[0]!) / long, 0, (b[2]! - a[2]!) / long], 3 * i);
    v.set([0, 1, 0], 3 * i);
  }
  for (const { i, onto, foot, across, share, over, way } of bands) {
    const [x, y] = [at[3 * foot]!, at[3 * foot + 1]!];
    at.set([x + share * (at[3 * onto]! + across - x), y + share * (at[3 * onto + 1]! + over - y), at[3 * onto + 2]!], 3 * i);
    u.set([way, 0, 0], 3 * i);
    v.set([0, way, 0], 3 * i);
  }
}
