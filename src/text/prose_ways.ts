// Facons de faire au choix : « Pour une variante cintree… », jusqu'au trait ou au titre suivant. Le passage choisi remplace ce
// qu'il propose de faire autrement, plus haut dans sa section ; les autres sont laisses de cote.

import type { Lang } from './lexicon.ts';
import { ProseGiven } from './prose_given.ts';
import { WAYS } from './prose_ways_lexicon.ts';
import type { Choice, Draft } from './read.ts';

/** Endroit ou le patron propose plusieurs facons : lignes `from` a `to` du texte principal, ou un des passages `ways`. */
export interface Fork {
  part: string;
  from: number;
  to: number;
  ways: { name: string; line: number }[];
}

/** Ce qu'une ligne commence : une piece, une suite de rangs numerotes. */
type Start = 'piece' | 'rows' | undefined;

const TITLE = /^(?:###\s+(.+?)\s*:?|(\p{Lu}[\p{Lu}\s'’()&/-]{2,}?)\s*:?|(\p{Lu}[\p{L} '’&-]{2,30}?)\s*:)$/u;
const RULE = /^-{3,}$/;
const ROW = /^(?:rows?|rnds?|rounds?|rangs?|rgs?|tours?)\s*(\d+)/i;

/** Ligne sans la fleche de sa liste. */
const unmarked = (raw: string): string => raw.trim().replace(/^(?:-+>|→)\s*/, '');

/** Autre facon qu'annonce cette ligne, et l'instruction qui suit son nom ; `neck` : apres une bordure d'encolure. */
function announced(s: string, lang: Lang, neck: boolean): { name: string; rest: string } | undefined {
  const w = WAYS[lang];
  const m = w.way.exec(s) ?? (neck ? w.shawl.exec(s) : null);
  if (!m) return undefined;
  const words = (m[1] as string).split(/(?<=\s)/);
  const end = words.findIndex((x, i) => i > 0 && w.stop.test(x.trim()));
  const name = (end < 0 ? words : words.slice(0, end)).join('');
  return { name: name.trim(), rest: s.slice(m[0].length - (m[1] as string).length + name.length).replace(w.glue, '') };
}

/**
 * Choix d'un patron. Un passage qui commence une piece ou une suite de rangs remplace la section depuis celle qu'elle
 * commencait ; un autre, la derniere instruction avant lui. Rien a remplacer, ou des rangs en plus : ce n'est pas un choix.
 */
export function forksOf(lines: readonly string[], lang: Lang, step: RegExp): Fork[] {
  const { starts, neck, adds } = WAYS[lang];
  const startOf = (s: string): Start => (starts.test(s) ? 'piece' : ROW.exec(s)?.[1] === '1' ? 'rows' : undefined);
  const out: Fork[] = [];
  let part = '';
  let main: { line: number; start: Start; neck: boolean }[] = [];
  let way: { name: string; line: number; start: Start } | undefined;
  const close = (): void => {
    if (!way) return;
    const { name, line, start } = way;
    way = undefined;
    const from = (main.filter((x) => x.start === start).at(-1) ?? (start === 'piece' ? undefined : main.at(-1)))?.line;
    const known = out.find((f) => f.from === from);
    if (known) known.ways.push({ name, line });
    else if (from !== undefined) out.push({ part, from, to: line - 1, ways: [{ name, line }] });
  };
  lines.forEach((raw, i) => {
    const s = unmarked(raw);
    const found = announced(s, lang, main.some((x) => x.neck));
    const title = found ? undefined : TITLE.exec(s);
    if (found || title || RULE.test(s)) close();
    if (found && adds.test(found.rest)) return;
    if (title) {
      part = (title[1] ?? title[2] ?? title[3]) as string;
      main = [];
    } else if (found) way = { name: found.name, line: i + 1, start: startOf(found.rest) };
    else if (way) way.start ??= startOf(s);
    else if (/\d/.test(s) && (step.test(s) || ROW.test(s) || starts.test(s))) main.push({ line: i + 1, start: startOf(s), neck: starts.test(s) && neck.test(s) });
  });
  close();
  return out;
}

export abstract class ProseWays extends ProseGiven {
  private forks: Fork[] = [];
  /** Vrai dans un passage laisse de cote. */
  private aside = false;
  /** Facon choisie, en cours : piece et rangs a son debut. */
  private taken: { draft: Draft; rows: number } | undefined;
  /** Derniere ligne d'annonce lue. */
  private entered = 0;
  /** Debut du texte principal que remplace la facon choisie. */
  private gone = '';

  protected override scan(text: string): void {
    super.scan(text);
    this.forks = forksOf(this.lines, this.lang, this.p.verb);
  }

  protected get choices(): Choice[] {
    return this.forks.map(({ part, ways }) => ({ part, ways: ways.map((w) => w.name) }));
  }

  protected override sectionEnds(): void {
    this.wayEnds();
    super.sectionEnds();
  }

  override finish(): void {
    this.wayEnds();
    super.finish();
  }

  /** Trait, titre ou autre facon : le passage est fini. */
  protected wayEnds(): void {
    const { taken } = this;
    this.aside = false;
    this.taken = undefined;
    if (taken && taken.draft === this.current()) this.wayDone(this.unfoldedRows(taken.draft) - taken.rows);
  }

  /** La facon choisie a donne `rows` rangs a la piece en cours. */
  protected wayDone(_: number): void {}

  /** Phrase du texte principal que remplace la facon choisie. */
  protected setAside(_: string): void {}

  /** Facon choisie pour cet endroit ; undefined : le texte principal. */
  private wayTaken(f: Fork): Fork['ways'][number] | undefined {
    return f.ways[(this.opts.ways?.[this.forks.indexOf(f)] ?? 0) - 1];
  }

  /** « Pour une version longue : » n'est pas le titre d'une piece. */
  protected announces(s: string): boolean {
    return WAYS[this.lang].way.test(s);
  }

  /** Vrai si cette ligne annonce une autre facon de faire, ou n'est pas a tricoter. */
  protected otherWay(s: string): boolean {
    const { line } = this;
    const main = this.forks.find((f) => line >= f.from && line <= f.to && this.wayTaken(f));
    if (main) {
      if (line === main.from) this.gone = s;
      this.setAside(s);
      this.skip(s);
      return true;
    }
    const fork = this.forks.find((f) => f.ways.some((w) => w.line === line));
    const found = this.entered === line ? undefined : announced(s, this.lang, fork !== undefined);
    if (found) {
      this.entered = line;
      this.wayEnds();
      if (fork && this.wayTaken(fork)?.line === line) return this.enter(found.name, found.rest);
      this.aside = true;
      this.report('warning', 'variant', fork ? `« ${found.name} » : autre façon de faire, au choix en haut de la page (${fork.part})`
        : `« ${found.name} » : autre façon de faire, laissée de côté jusqu'à la fin du passage`);
    }
    if (this.aside) this.skip(s);
    return this.aside;
  }

  private enter(name: string, rest: string): boolean {
    this.taken = { draft: this.current(), rows: this.unfoldedRows(this.current()) };
    this.report('warning', 'variant', `« ${name} » choisie, à la place de « ${brief(this.gone)} »`);
    if (rest !== '' && !this.opened(rest)) this.sentence(rest);
    return true;
  }
}

/** Debut d'une phrase. */
function brief(s: string, most = 60): string {
  const text = s.trim().replace(/\s*:$/, '');
  return text.length <= most ? text : `${text.slice(0, text.lastIndexOf(' ', most))}…`;
}
