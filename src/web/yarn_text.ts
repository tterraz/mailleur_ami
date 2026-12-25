// Longueur de fil estimee, en clair.

import { MAIN_YARN } from '../edit/index.ts';
import { PASSED, bobbins, rowStrands } from '../model/index.ts';
import type { Knitting } from '../app/index.ts';
import type { Fabric, Pattern, RowRecord } from '../model/index.ts';

export interface YarnNeed {
  yarn: string;
  name: string;
  /** « 120 m », arrondi a la dizaine du dessus. */
  length: string;
}

/** Precision de l'estimation, d'apres de vrais patrons. */
export const ROUGHLY = 'à 20 % près environ';

/** Ce que compte la longueur : « Tout l'ouvrage, la paire ». */
export function counted({ pair, sleeves, ways }: Knitting): string {
  return ["Tout l'ouvrage", ...(pair ? ['la paire'] : []), ...(ways ? ['une seule façon de faire'] : []),
    ...(sleeves ? ['ce qui est décrit pour une seule manche compté deux fois'] : [])].join(', ');
}

/** Longueur de chaque fil, le principal d'abord. */
export function yarnNeeds(metres: ReadonlyMap<string, number>, p: Pattern): YarnNeed[] {
  return [...metres].sort(([a], [b]) => (a === MAIN_YARN ? -1 : b === MAIN_YARN ? 1 : 0)).map(([yarn, m]) => ({
    yarn, name: p.yarns?.[yarn]?.name ?? yarn, length: `${Math.max(10, Math.ceil(m / 10) * 10).toLocaleString('fr-FR')} m`,
  }));
}

const nameOf = (p: Pattern, yarn: string): string => p.yarns?.[yarn]?.name ?? yarn;

/** Pelotes a preparer pour chaque piece en intarsia. */
export function bobbinNeeds(fabrics: readonly Fabric[], p: Pattern): string[] {
  return fabrics.flatMap((f) => {
    if (!f.intarsia) return [];
    const { each, most, row } = bobbins(f.rows.map((r) => rowStrands(f, r, MAIN_YARN)));
    if (most < 2) return [];
    return [`Intarsia${f.piece === '' ? '' : `, ${f.piece}`} : ${[...each].map(([yarn, n]) => `${n} pelote${n > 1 ? 's' : ''} de ${nameOf(p, yarn)}`).join(', ')} ; jusqu'à ${most} à la fois, ${
      f.construction === 'round' ? 'tour' : 'rang'} ${f.rows[row]?.number ?? 0}. Un fil passe derrière ${PASSED} mailles au plus.`];
  });
}

/** Pelotes d'un rang en intarsia, dans l'ordre ; undefined s'il n'en demande qu'une. */
export function bobbinsOfRow(f: Fabric, r: RowRecord, p: Pattern): string | undefined {
  const list = f.intarsia ? rowStrands(f, r, MAIN_YARN) : [];
  if (list.length < 2) return undefined;
  const runs: { yarn: string; n: number }[] = [];
  for (const yarn of list) {
    const last = runs.at(-1);
    if (last?.yarn === yarn) last.n++;
    else runs.push({ yarn, n: 1 });
  }
  return `${list.length} pelotes, dans l'ordre : ${runs.map(({ yarn, n }) => `${n > 1 ? `${n} × ` : ''}${nameOf(p, yarn)}`).join(', ')}. Croiser les deux fils à chaque changement.`;
}
