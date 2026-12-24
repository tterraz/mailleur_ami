// Motifs de depart, dessines pour l'outil : petites figures geometriques, deux couleurs par rang et fils flottants courts.

import type { Motif } from './motif.ts';

const COLORS = ['#f4ead5', '#23405f', '#b03a48'];

/** Dessin du haut vers le bas : « . » le fond, puis les chiffres des teintes. */
function drawn(name: string, ...rows: string[]): Motif {
  const cells = [...rows].reverse().flatMap((r) => [...r].map((c) => (c === '.' ? 0 : Number(c))));
  return { name, width: rows[0]?.length ?? 0, height: rows.length, colors: COLORS.slice(0, Math.max(...cells) + 1), cells };
}

export const STARTERS: readonly Motif[] = [
  drawn('Damier', '11..', '11..', '..11', '..11'),
  drawn('Points semés', '1...', '....', '..1.', '....'),
  drawn('Petites croix', '.1..', '111.', '.1..', '....'),
  drawn('Croisillons', '1.....', '.1...1', '..1.1.', '...1..', '..1.1.', '.1...1'),
  drawn('Losanges', '..1...', '.111..', '11111.', '.111..', '..1...', '.....1'),
  drawn('Chevrons', '..11..', '.1111.', '11..11', '1....1'),
  drawn('Dents de scie', '1111', '.111', '..11', '...1'),
  drawn('Vagues', '..11..', '.1..1.', '1....1'),
  drawn('Cœurs', '.1.1..', '11111.', '11111.', '.111..', '..1...', '......'),
  drawn('Sapins', '..1...', '.111..', '..1...', '.111..', '11111.', '..1...', '......'),
  drawn('Frise bicolore', '1111', '....', '.2..', '222.', '.2..', '....', '1111'),
];
