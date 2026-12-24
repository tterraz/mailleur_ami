// Pose d'un motif sur toutes les pieces d'un ouvrage : du jersey d'apres les cotes a celui d'avant les suivantes. Une
// piece qui part des mailles d'une autre (second cote d'un devant, manche d'un raglan) en prolonge le motif ; une manche
// cousue le reprend, a l'emmanchure, au meme rang que le corps, et reste centree : sur un motif ou entre deux, selon ce qui
// prolonge le mieux celui du corps.

import type { Chart } from '../chart/index.ts';
import type { Fabric, Join } from '../model/index.ts';
import type { Motif } from './motif.ts';
import { plainRows, planMotif } from './place.ts';
import type { Origin, PiecePlan, Placing, Plan } from './place.ts';
import { isLevel, jumpAcross, seamsOf } from './seams.ts';

export interface GarmentPlan {
  plans: PiecePlan[];
  /** Ce qu'il faut en dire. */
  notes: string[];
}

/** Mailles reprises d'une autre piece : `x`, `y` a ajouter a l'origine du motif sur `parent` pour l'avoir ici. */
interface Link extends Origin {
  parent: number;
  loops: number;
}

/** Colonne et rang (depuis 0) de chaque maille du diagramme. */
function spots(chart: Chart): Map<number, Origin> {
  const out = new Map<number, Origin>();
  chart.rows.forEach((r, y) => r.cells.forEach((c, x) => {
    if (c.kind === 'stitch' && c.part === 0) out.set(c.node, { x, y });
  }));
  return out;
}

/**
 * Pieces dont `f` reprend les mailles, celle qu'elle prolonge d'abord : a plat, celle qui lui donne ses deux bords (un fond de
 * poche, meme large, reste au milieu) ; sinon la mieux representee.
 */
function linksOf(f: Fabric, own: ReadonlyMap<number, Origin>, fabrics: readonly Fabric[], all: readonly ReadonlyMap<number, Origin>[]): Link[] {
  const user = new Map<number, number>(); // maille qui tricote chaque boucle
  for (const n of f.nodes) for (const l of n.inputs) if (!user.has(l)) user.set(l, n.id);
  const found = new Map<string, Link>();
  for (const l of f.start) {
    const loop = f.loops[l];
    if (!loop?.origin || f.nodes[loop.node]?.st !== 'take') continue; // un bord releve commence autre chose
    const { piece: parent, loop: from } = loop.origin;
    const there = all[parent]?.get(fabrics[parent]?.loops[from]?.node ?? -1);
    const here = own.get(user.get(l) ?? -1);
    if (!there || !here) continue;
    const link = { parent, x: here.x - there.x, y: -(there.y + 1) };
    const key = `${parent} ${link.x} ${link.y}`;
    found.set(key, { ...link, loops: (found.get(key)?.loops ?? 0) + 1 });
  }
  const parentAt = (l: number | undefined): number | undefined => f.loops[l ?? -1]?.origin?.piece;
  const [one, two] = [parentAt(f.start[0]), parentAt(f.start.at(-1))];
  const around = f.construction === 'flat' && one === two ? one : undefined;
  return [...found.values()].sort((a, b) => +(b.parent === around) - +(a.parent === around) || b.loops - a.loops);
}

/**
 * Motif repete sur toutes les pieces en jersey : `all`, partout ; `band`, une frise au-dessus des cotes de chaque piece qui
 * a son montage. `gap` : rangs laisses unis avant lui ; `joins` : coutures du patron.
 */
export function planGarment(fabrics: readonly Fabric[], charts: readonly Chart[], m: Motif, layout: 'all' | 'band', gap: number, joins: readonly Join[] = []): GarmentPlan {
  const plain = charts.map(plainRows);
  const at = charts.map(spots);
  const links = fabrics.map((f, i) => linksOf(f, at[i] as Map<number, Origin>, fabrics, at).filter((l) => plain[l.parent]));
  const seams = fabrics.map((_, i) => seamsOf(i, fabrics, joins));
  const plan = (i: number, origin?: Origin): Plan | undefined => {
    const [chart, rows] = [charts[i], plain[i]];
    if (!chart || !rows) return undefined;
    const flat = chart.construction === 'flat';
    const first = rows.first + (links[i]?.length ? 0 : gap);
    const how: Placing = { layout, first, last: rows.last, align: flat ? 'centre' : 'right', edge: flat ? 1 : 0, complete: false, ...(origin ? { origin } : {}) };
    return first > rows.last ? undefined : planMotif(chart, m, how, new Set());
  };
  const plans = new Map<number, Plan>();
  const settled = new Set<number>(); // pieces dont le motif est deja lie a celui d'une autre
  fabrics.forEach((_, i) => {
    const [first, ...others] = links[i] ?? [];
    if (first && layout === 'band') return;
    const parent = first && plans.get(first.parent)?.origin;
    let own = plan(i, first && parent && { x: parent.x + first.x, y: parent.y + first.y });
    if (!own) return;
    // Une couture de cote ou d'emmanchure met les rangs face a face ; une epaule, bout a bout : a defaut seulement
    const facings = first || layout === 'band' ? [] : seams[i]?.filter((x) => x.other !== i && plans.get(x.other)?.origin) ?? [];
    const seam = facings.find(isLevel) ?? facings[0];
    const facing = seam && plans.get(seam.other)?.origin;
    if (seam && facing && own.origin) own = plan(i, { x: own.origin.x, y: facing.y + seam.here - seam.there }) ?? own;
    plans.set(i, own);
    if (!first || !parent || !own.origin) return;
    settled.add(i).add(first.parent);
    // Les autres pieces reunies ici (manches d'un empiecement) se calent sur lui, pour y arriver au meme rang du motif
    for (const l of others) {
      if (settled.has(l.parent) || !plans.has(l.parent)) continue;
      settled.add(l.parent);
      const fitted = plan(l.parent, { x: own.origin.x - l.x, y: own.origin.y - l.y });
      if (fitted) plans.set(l.parent, fitted);
    }
  });
  // Manches cousues, fermees par leur propre couture : decalees d'un demi-motif, elles restent centrees. Toutes le sont, ou aucune.
  const origins = new Map([...plans].flatMap(([i, { origin }]) => (origin ? [[i, origin] as const] : [])));
  const sleeves = layout === 'all' ? [...origins.keys()].filter((i) => !links[i]?.length && !settled.has(i) && seams[i]?.some((s) => s.other === i)) : [];
  const half = Math.ceil(m.width / 2);
  const jump = (dx: number): number => sleeves.reduce((s, i) => s + jumpAcross(i, dx, seams[i] ?? [], charts, origins, m.width), 0);
  if (jump(half) < jump(0)) {
    for (const i of sleeves) {
      const { x, y } = origins.get(i) as Origin;
      plans.set(i, plan(i, { x: x + half, y }) as Plan);
    }
  }
  const name = (i: number): string => fabrics[i]?.piece || `pièce ${i + 1}`;
  const said = new Map<string, string[]>();
  for (const [i, { warnings }] of plans) for (const w of warnings) said.set(w, [...(said.get(w) ?? []), name(i)]);
  // Raccords ou le motif saute : les nombres de mailles ou de rangs ne sont pas des multiples du motif
  for (const [i, { origin }] of plans) {
    for (const parent of new Set(layout === 'band' ? [] : links[i]?.map((l) => l.parent))) {
      const from = plans.get(parent)?.origin;
      if (!origin || !from) continue;
      const off = (a: number, n: number): boolean => a % n !== 0;
      const loops = (links[i] ?? []).filter((l) => l.parent === parent && (off(from.x + l.x - origin.x, m.width) || off(from.y + l.y - origin.y, m.height)))
        .reduce((s, l) => s + l.loops, 0);
      if (loops >= m.width) said.set(`le motif ne tombe pas en face de celui de « ${name(parent)} » sur ${loops} m.`, [name(i)]);
    }
  }
  const left = fabrics.flatMap((_, i) => (plans.has(i) ? [] : [name(i)]));
  return { plans: [...plans].map(([piece, x]) => ({ piece, plan: x })), notes: [
    ...(plans.size === 0 ? ['Aucune pièce en jersey : poser le motif pièce par pièce.'] : left.length > 0 ? [`Sans motif : ${left.join(', ')}.`] : []),
    ...[...said].map(([w, names]) => `${names.join(', ')} : ${w}`)] };
}
