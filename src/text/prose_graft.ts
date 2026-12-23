// Grafting : mailles encore sur l'aiguille assemblees une a une. Trois cas : tricot en rond plie en deux (pointe d'une
// chaussette, haut d'une moufle), fin d'une piece contre son montage provisoire, epaules laissees en attente
// (`prose_seams.ts`). Les autres (dessous de bras…) restent parmi les phrases laissees de cote.

import { stitch } from '../model/index.ts';
import type { Fabric, Join, SourceEdge } from '../model/index.ts';
import { GRAFT } from './prose_graft_lexicon.ts';
import { ProseTrims } from './prose_trims.ts';
import type { Draft } from './read.ts';

/** Pli d'un tour : rang de sa premiere maille, et ce qui le donne. */
interface Fold {
  at: number;
  from: 'marks' | 'decreases' | 'round';
}

/** Lignes avant un grafting ou se lisent ses gestes. */
const NEAR = 15;

const mod = (a: number, n: number): number => ((a % n) + n) % n;

/**
 * Bords entre une diminution penchee a droite et la suivante, penchee a gauche : « …k2tog, k1 | k1, ssk… » au dernier
 * tour a diminutions, si aucun tour ne change le compte ensuite.
 */
function sides(f: Fabric): number[] {
  const n = f.live.length;
  const leans = f.rows.map((r) => {
    let at = 0;
    return r.nodes.flatMap((id) => {
      const node = f.nodes[id];
      const from = at;
      at += node?.outputs.length ?? 0;
      const s = node && stitch(node.st);
      const lean = s?.category === 'decrease' ? s.outputs[0]?.lean : undefined;
      return lean === undefined ? [] : [{ lean, from, to: at }];
    });
  });
  const last = leans.reduce((k, x, i) => (x.length > 0 ? i : k), -1);
  const decs = leans[last] ?? [];
  if (decs.length === 0 || f.rows.slice(last).some((r) => r.count !== n)) return [];
  return decs.flatMap((d, i) => {
    const next = decs[(i + 1) % decs.length];
    if (d.lean !== 'right' || next?.lean !== 'left') return [];
    const gap = mod(next.from - d.to, n);
    return gap % 2 === 0 ? [mod(d.to + gap / 2, n)] : [];
  });
}

/** Deux bords a un demi-tour l'un de l'autre ; le premier, s'il n'y a qu'une paire. */
function half(marks: readonly number[], n: number): number | undefined {
  const at = [...new Set(marks.map((m) => mod(m, n)))].sort((a, b) => a - b);
  const found = at.filter((m) => m < n / 2 && at.includes(m + n / 2));
  return found.length === 1 ? found[0] : undefined;
}

/** Pli d'un tricot en rond : par ses reperes, par ses diminutions, sinon au debut du tour. */
export function foldOf(f: Fabric): Fold {
  const n = f.live.length;
  const marks = half([0, ...f.markers], n); // le debut du tour en est un
  if (marks !== undefined) return { at: marks, from: 'marks' };
  const shaped = half(sides(f), n);
  if (shaped !== undefined) return { at: shaped, from: 'decreases' };
  return { at: 0, from: 'round' };
}

/** Assemblage d'un tour plie en `at` : les mailles se font face, de part et d'autre du pli. */
export function folded(of: string, n: number, at: number): Join[] {
  const h = n / 2;
  const take = (lo: number, k: number): SourceEdge => ({ take: 'needle', of, n: k, ...(lo > 0 ? { after: lo } : {}) });
  if (at === 0) return [{ join: 'graft', a: take(0, h), b: take(h, h) }];
  return [{ join: 'graft', a: take(at, at), b: take(0, at) }, { join: 'graft', a: take(2 * at, h - at), b: take(at + h, h - at) }];
}

export abstract class ProseGraft extends ProseTrims {
  private readonly grafted = new Set<Draft>();
  /** Une phrase annonce un montage provisoire. */
  private provisional = false;

  private get gl(): (typeof GRAFT)['en'] | (typeof GRAFT)['fr'] {
    return GRAFT[this.lang];
  }

  protected override facts(s: string): void {
    super.facts(s);
    if (this.gl.provisional.test(s)) this.provisional = true;
  }

  protected override seam(s: string): boolean {
    if (this.started && this.grafting(s)) return true;
    return super.seam(s);
  }

  private grafting(s: string): boolean {
    const { gl } = this;
    const d = this.current();
    if (this.gesture(s)) return true;
    if (!gl.graft.test(s) || gl.aside.test(s) || gl.elsewhere.test(s)) return false;
    return gl.ends.test(s) ? this.endToEnd(d) : gl.open.test(s) && this.close(d, s);
  }

  /** Geste d'un grafting deja lu (« 1. Insert DN into… ») : il n'a plus rien a signaler. */
  protected gesture(s: string): boolean {
    return this.started && this.grafted.has(this.current()) && (this.gl.step.test(s) || /^\d+[.)]$/.test(s));
  }

  /** Phrases laissees de cote juste avant, qui le preparaient. */
  private forget(): void {
    const { gl } = this;
    const left = this.skipped.filter(({ line, phrase }) => line < this.line - NEAR || !(gl.step.test(phrase) || gl.divide.test(phrase) || this.isMark(gl.toMark.exec(phrase)?.[1] ?? '')));
    this.skipped.splice(0, this.skipped.length, ...left);
  }

  private made(d: Draft, what: string, joins: Join[]): boolean {
    this.joins.push(...joins);
    this.grafted.add(d);
    this.forget();
    this.report('warning', 'seam', what);
    return true;
  }

  /** Tricot en rond ferme par le milieu. */
  private close(d: Draft, s: string): boolean {
    if (this.grafted.has(d)) return true;
    if (d.piece.construction !== 'round' || d.spans.length === 0) return false;
    this.settlePlan();
    this.settle();
    const f = this.knit(d);
    const n = f.live.length;
    if (!this.liveOf(d)) return false;
    if (n % 2 !== 0) {
      this.report('error', 'graft', `grafting : ${n} mailles, il en faut un nombre pair (« ${this.original ?? s} »)`);
      return true;
    }
    const { at, from } = foldOf(f);
    const why = { marks: 'pliées aux repères', decreases: 'pliées entre les diminutions', round: 'pliées au début du tour, faute de repères' }[from];
    return this.made(d, `« ${d.piece.name} » fermé par un grafting : ${n / 2} et ${n / 2} mailles, ${why}`, folded(d.piece.name, n, at));
  }

  /** Fin d'une piece contre son montage provisoire. */
  private endToEnd(d: Draft): boolean {
    if (this.grafted.has(d)) return true;
    const { castOn, name } = d.piece;
    if (!castOn || d.spans.length === 0) return false;
    this.settlePlan();
    this.settle();
    const n = this.liveOf(d);
    const said = GRAFT.en.provisional.test(castOn.method ?? '') || GRAFT.fr.provisional.test(castOn.method ?? '');
    if (!n || (!said && !this.provisional)) return false;
    if (n !== castOn.n) {
      this.report('error', 'graft', `grafting : ${n} mailles sur l'aiguille, ${castOn.n} au montage`);
      return true;
    }
    if (!said) castOn.method = castOn.method === undefined ? this.gl.method : `${castOn.method}, ${this.gl.method}`;
    return this.made(d, `« ${name} » : ${n} mailles assemblées à celles du montage provisoire par un grafting`,
      [{ join: 'graft', a: { take: 'needle', of: name, n }, b: { take: 'cast-on', of: name, n } }]);
  }
}
