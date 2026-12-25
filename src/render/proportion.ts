// Proportions du tricot a plat : la hauteur des rangs suit l'echantillon du patron. L'echantillon se mesure dans le point
// de l'ouvrage, celui de sa plus grande piece : au point mousse, ses rangs serres sont deja ceux du maillage.

import type { Fabric } from '../model/fabric.ts';
import { buildMesh } from './mesh.ts';

/** Au-dela, l'echantillon est faux, ou celui d'un autre point. */
const [LEAST, MOST] = [0.7, 1.4];

const mean = (x: readonly number[]): number => x.reduce((a, b) => a + b, 0) / x.length;

/** Facteur a donner aux rangs (`renderFabric`, `buildMesh`) pour que `sts` mailles et `rows` rangs fassent un carre. */
export function rowStretch(fabrics: readonly Fabric[], gauge: { sts: number; rows: number } | undefined): number {
  const largest = fabrics.reduce<Fabric | undefined>((a, b) => (a && a.nodes.length >= b.nodes.length ? a : b), undefined);
  if (!largest || !gauge) return 1;
  const { links } = buildMesh(largest);
  const [wide, tall] = [links.filter((l) => l.dy === 0).map((l) => Math.abs(l.dx)), links.filter((l) => l.dy > 0).map((l) => l.dy)];
  if (wide.length === 0 || tall.length === 0) return 1;
  return Math.min(MOST, Math.max(LEAST, (gauge.sts / gauge.rows) / (mean(tall) / mean(wide))));
}
