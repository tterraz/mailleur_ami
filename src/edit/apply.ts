// Applique une modification et rend le patron tenu a jour : cotes et comptes annonces recalcules, selection reportee
// sur les nouvelles mailles, refus d'une modification qui rend le rang choisi intricotable. Les rangs suivants
// peuvent, eux, ne plus tomber juste : c'est souvent une etape (jete, puis diminution), signalee par `warning`.

import { assemble, getAt, pathKey, setAt } from '../model/index.ts';
import type { Assembly, Diagnostic, Fabric, Path, Pattern, Row, Side } from '../model/index.ts';
import { EditRefused } from './refused.ts';

export interface Settled extends Assembly {
  pattern: Pattern;
}

export interface Edited extends Settled {
  /** Selection apres la modification. */
  nodes: Set<number>;
  warning?: string;
}

export type Edit = (p: Pattern, f: Fabric, nodes: ReadonlySet<number>) => Pattern;

export interface ApplyOptions {
  /** Selection : memes noeuds (le tricot n'a pas change), memes places sur le rang d'en dessous, ou aucune. */
  keep: 'nodes' | 'places' | 'none';
  /** Refuser si un rang choisi ne se tricote plus. */
  strict: boolean;
}

/** Erreur de structure qui arrete la piece, s'il y en a une. */
function halt(f: Fabric): Diagnostic | undefined {
  return f.complete ? undefined : f.diagnostics.filter((d) => d.severity === 'error').pop();
}

/** Premier rang en erreur de structure ; Infinity si la piece se tricote jusqu'au bout. */
function brokenRow(f: Fabric): number {
  return f.complete ? Infinity : (halt(f)?.row ?? 0);
}

/** Rangs dont le cote ou le compte annonce etait deja faux : erreurs du patron lu, a laisser visibles. */
function wrongRows(p: Pattern, fabrics: readonly Fabric[]): Set<Row> {
  return new Set(fabrics.flatMap((f) => f.diagnostics.filter((d) => d.code === 'count' || d.code === 'side')
    .map((d) => getAt(p, d.path.slice(0, -1)) as Row)));
}

/** Recalcule cotes et comptes annonces ; retires s'ils different d'un passage a l'autre. */
function refresh(p: Pattern, fabrics: readonly Fabric[], wrong: ReadonlySet<Row>): Pattern {
  let out = p;
  for (const f of fabrics) {
    const seen = new Map<string, { path: Path; counts: Set<number>; sides: Set<Side> }>();
    for (const r of f.rows) {
      if (!r.needle) continue;
      const key = pathKey(r.source.path);
      const s = seen.get(key) ?? { path: r.source.path, counts: new Set<number>(), sides: new Set<Side>() };
      seen.set(key, s);
      s.counts.add(r.count);
      s.sides.add(r.side);
    }
    for (const { path, counts, sides } of seen.values()) {
      const row = getAt(out, path) as Row;
      if (wrong.has(row)) continue;
      const { count, side, ...rest } = row;
      const next: Row = { ...rest };
      if (side !== undefined && sides.size === 1) next.side = [...sides][0] as Side;
      if (count !== undefined && counts.size === 1) next.count = [...counts][0] as number;
      if (next.side !== side || next.count !== count) out = setAt(out, path, next);
    }
  }
  return out;
}

/** Mailles prises au rang d'en dessous avant chaque maille d'un rang. */
function offsets(f: Fabric, row: number): { id: number; at: number; taken: number }[] {
  let at = 0;
  return (f.rows[row - 1]?.nodes ?? []).map((id) => {
    const taken = f.nodes[id]?.inputs.length ?? 0;
    const o = { id, at, taken };
    at += taken;
    return o;
  });
}

/** Mailles de `g` tricotees sur les memes mailles du rang d'en dessous que `nodes` dans `f`. */
function samePlaces(f: Fabric, g: Fabric, nodes: ReadonlySet<number>): Set<number> {
  const out = new Set<number>();
  for (const row of new Set([...nodes].map((id) => f.nodes[id]?.row ?? 0))) {
    const picked = offsets(f, row).filter((o) => nodes.has(o.id));
    const bases = new Set(picked.flatMap((o) => Array.from({ length: o.taken }, (_, i) => o.at + i)));
    const bare = new Set(picked.filter((o) => o.taken === 0).map((o) => o.at));
    for (const o of offsets(g, row)) {
      // Un jete entre deux mailles choisies l'est aussi ; insere juste avant elles, non.
      if (o.taken > 0 ? bases.has(o.at) : bare.has(o.at) || (bases.has(o.at - 1) && bases.has(o.at))) out.add(o.id);
    }
  }
  return out;
}

/** Autre piece ou assemblage que la modification vient de rendre faux : une piece peut partir des mailles de celle-ci. */
function elsewhere(p: Pattern, before: readonly Fabric[], after: Assembly, piece: number): string {
  const wrong = (list: readonly Diagnostic[]): Diagnostic | undefined => list.find((d) => d.severity === 'error');
  for (const [i, f] of after.fabrics.entries()) {
    const d = i === piece ? undefined : wrong(f.diagnostics);
    if (d && !wrong(before[i]?.diagnostics ?? [])) return `Pièce « ${f.piece} » à revoir : ${d.message}.`;
  }
  const d = wrong(after.joins);
  return d && !wrong(assemble(p).joins) ? `Assemblage à revoir : ${d.message}.` : '';
}

/** Patron modifie (`pattern`, tricote en `made`), cotes et comptes annonces recalcules, sauf ceux qui etaient deja faux dans `p`. */
export function settle(p: Pattern, fabrics: readonly Fabric[], pattern: Pattern, made = assemble(pattern)): Settled {
  const fresh = refresh(pattern, made.fabrics, wrongRows(p, fabrics));
  return { pattern: fresh, ...(fresh === pattern ? made : assemble(fresh)) };
}

export function applyEdit(p: Pattern, fabrics: readonly Fabric[], piece: number, nodes: ReadonlySet<number>, edit: Edit,
  opts: ApplyOptions): Edited {
  const f = fabrics[piece];
  if (!f) throw new EditRefused('Aucune pièce.');
  const edited = edit(p, f, nodes);
  const made = assemble(edited);
  const g = made.fabrics[piece] as Fabric;
  const broken = brokenRow(g);
  const why = halt(g)?.message ?? '';
  if (opts.strict && broken < brokenRow(f) && [...nodes].some((id) => f.nodes[id]?.row === broken)) {
    throw new EditRefused(`Rang ${broken} : ${why}.`);
  }
  const after = settle(p, fabrics, edited, made);
  const kept = opts.keep === 'nodes' ? new Set(nodes) : opts.keep === 'places' ? samePlaces(f, after.fabrics[piece] as Fabric, nodes) : new Set<number>();
  const warning = why === '' ? elsewhere(p, fabrics, after, piece) : `Rang ${broken} à revoir : ${why}.`;
  return { ...after, nodes: kept, ...(warning === '' ? {} : { warning }) };
}
