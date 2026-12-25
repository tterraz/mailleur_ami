// Longueur de fil estimee, en clair.

import { MAIN_YARN } from '../edit/index.ts';
import { PASSED, busiest, rowStrands } from '../model/index.ts';
import { bobbinLengths } from '../app/index.ts';
import type { Knitting } from '../app/index.ts';
import type { Fabric, Pattern, RowRecord } from '../model/index.ts';

export interface YarnNeed {
  yarn: string;
  name: string;
  /** « 120 m », arrondi a la dizaine du dessus. */
  length: string;
}

/** Pelotes d'un meme fil dont les longueurs sont donnees une a une. */
const LISTED = 4;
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

/** Longueur a preparer : au demi-metre du dessus, puis au metre, puis a cinq metres. */
function prepared(m: number): string {
  const step = m < 5 ? 0.5 : m < 20 ? 1 : 5;
  return (Math.ceil(m / step) * step).toLocaleString('fr-FR');
}

/** « 9 m », « 9 et 2 m », ou « de 1 a 3 m » quand elles sont nombreuses. */
function lengths(list: readonly number[]): string {
  const all = list.map(prepared);
  const [long, short] = [all[0]!, all.at(-1)!];
  if (long === short) return `${long} m${all.length > 1 ? ' chacune' : ''}`;
  return all.length > LISTED ? `de ${short} à ${long} m` : `${all.slice(0, -1).join(' ; ')} et ${short} m`;
}

/** Pelotes a preparer pour chaque piece en intarsia, et leur longueur si l'echantillon est connu. */
export function bobbinNeeds(fabrics: readonly Fabric[], p: Pattern, gauge?: { sts: number; rows: number }): string[] {
  return fabrics.flatMap((f) => {
    if (!f.intarsia) return [];
    const { most, row } = busiest(f.rows.map((r) => rowStrands(f, r, MAIN_YARN)));
    if (most < 2) return [];
    const [round, number] = [f.construction === 'round', f.rows[row]?.number ?? 0];
    const each = [...bobbinLengths(f, gauge ?? { sts: 20, rows: 28 })].map(([yarn, list]) =>
      `${list.length} pelote${list.length > 1 ? 's' : ''} de ${nameOf(p, yarn)}${gauge ? ` (${lengths(list)})` : ''}`);
    const how = !round ? '' : f.rows.some((r) => r.back) ? ' Tours à plusieurs pelotes : en aller et retour, reliés au début du tour (détail dans le suivi).'
      : ' En rond, ces tours ont des points qui ne se font pas sur l\'envers : tricoter la pièce à plat, ou le motif en jacquard.';
    return [`Intarsia${f.piece === '' ? '' : `, ${f.piece}`} : ${each.join(', ')} ; jusqu'à ${most} à la fois, ${round ? 'tour' : 'rang'} ${number}. Un fil passe derrière ${PASSED} mailles au plus.${how}`];
  });
}

/** Ce qui relie un tour d'intarsia a son debut, quand il faut tourner ; undefined pour les autres. */
export function joinOfRound(f: Fabric, r: RowRecord): string | undefined {
  const next = f.rows[f.rows.indexOf(r) + 1];
  if (!r.back && !next?.back) return undefined;
  return `${r.back ? 'Tour tricoté sur l\'envers, de gauche à droite sur le diagramme. ' : ''}Avant la première maille, 1 jeté ; à la fin, tricoter la dernière maille avec ce jeté (${
    r.back ? '2 m. ens. env.' : '1 surjet simple'}) pour fermer le tour, puis tourner.`;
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
