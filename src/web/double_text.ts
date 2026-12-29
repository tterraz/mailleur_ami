// Tricot double : ce que veut dire chaque maille d'un rang, une fois la paire detaillee.

import { behind, frontOf, onlyYarn, stitch, yarnNamed } from '../model/index.ts';
import type { Fabric, Pattern, RowRecord } from '../model/index.ts';

const worded = (st: string): string => {
  const d = stitch(st);
  return d?.category === 'base' ? `1 m. ${d.fr.abbr}` : d?.fr.abbr ?? st;
};

/** Mailles laissees, montees, glissees ou marquees : le trou du pouce, le talon d'une chaussette. */
const ASIDE: Readonly<Record<string, string>> = {
  hold: 'En attente : les 2 mailles de chaque paire, dans l\'ordre, sur le même fil d\'attente.',
  co: 'Mailles montées : une paire par maille, une boucle de chaque fil, en alternant.',
  sl: 'Maille glissée : les 2 mailles de la paire ensemble, sans les tricoter.',
  waste: 'Fil de récupération : un fil par face. Tricoter les paires avec eux, les remettre sur l\'aiguille gauche, puis les retricoter avec les deux fils de l\'ouvrage.',
};

/** La meme maille vue de l'autre face. */
const reverse = (st: string): string | undefined => (st === 'm1l' || st === 'm1r' ? 'm1p' : stitch(st)?.wsEquivalent);

/** Paires differentes du rang, dans l'ordre ou l'on y arrive ; sur l'envers, la maille du dos se presente la premiere. */
export function pairLines(f: Fabric, r: RowRecord, p: Pattern): string[] {
  const { double } = f;
  if (!double) return [];
  const name = (yarn: string): string => yarnNamed(p.yarns, yarn)?.name ?? frontOf(yarn);
  const lines = new Map<string, string>();
  let closing = false;
  for (const id of r.nodes) {
    const n = f.nodes[id];
    const d = n && stitch(n.st);
    if (!n || !d || d.category === 'marker') continue;
    if (d.closes) closing = true;
    if (d.category === 'edge' || d.category === 'slip') {
      const aside = ASIDE[n.st];
      if (aside !== undefined) lines.set(n.st, aside);
      if (d.closes) lines.set('closes', 'Rabattre : tricoter les 2 mailles de chaque paire ensemble, puis rabattre comme une seule maille.');
      continue;
    }
    const yarn = f.loops[n.outputs[0] ?? -1]?.yarn ?? double[0];
    const key = `${n.st} ${yarn}`;
    if (lines.has(key)) continue;
    const only = onlyYarn(yarn) !== undefined;
    const other = reverse(n.st);
    const front = `${worded(n.st)} en ${name(yarn)}`;
    const back = `${other === undefined ? 'la même diminution à l\'envers' : worded(other)} en ${name(behind(double, yarn))}`;
    lines.set(key, `${d.category === 'base' ? `Maille en ${name(yarn)}${only ? ` sur les deux faces (« ${yarn} »)` : ''}` : front} : ${d.consumes > 1 ? 'mettre côte à côte les mailles de chaque face, puis ' : ''}${
      (r.side === 'WS' ? [back, front] : [front, back]).join(', ')}${only ? ' ; l\'autre fil passe entre les deux épaisseurs' : ''}.`);
  }
  if (lines.size === 0) return [];
  // Une lisiere va d'un bout a l'autre : ni un rang raccourci, ni la paire glissee du debut
  const slipped = f.nodes[r.nodes[0] ?? -1]?.st === 'sl';
  const edge = f.construction !== 'flat' || closing || r.turned ? [] : [slipped ? 'Dernière paire : ses 2 mailles ensemble, avec les deux fils.'
    : 'Première et dernière paire : leurs 2 mailles ensemble, avec les deux fils.'];
  return ['Tricot double, une maille écrite = une paire. Les deux fils derrière pour une maille endroit, devant pour une maille envers.', ...lines.values(), ...edge];
}
