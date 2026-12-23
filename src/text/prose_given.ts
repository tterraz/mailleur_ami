// Passage delimite par des etoiles, repris par une autre piece : « **Cast on… 44 sts.** », puis « Work from ** to ** as given
// for Right Mitten. ». Les etoiles sont retirees du texte ; le passage est relu dans la section qui le cite.

import type { Lang } from './lexicon.ts';
import { ProseThumb } from './prose_thumb.ts';

/** Renvoi : (1) ses etoiles, les memes aux deux bouts. */
const GIVEN: Record<Lang, RegExp> = {
  en: /^(?:work|rep(?:eat)?|knit)\s+(?:as\s+(?:given\s+)?)?from\s+(\*{2,})\s+to\s+\1(?!\*)/i,
  fr: /^(?:tricote[rz]|r[ée]p[ée]t(?:er|ez)|reprendre|reprenez)\s+(?:comme\s+)?(?:de|depuis)\s+(\*{2,})\s+(?:à|jusqu['’]à)\s+\1(?!\*)/i,
};

/** Titre colle avant le renvoi : « Thumb: Work from *** to ***… ». */
const TITLE = /^\p{Lu}[^:.]{2,40}:\s*/u;

export abstract class ProseGiven extends ProseThumb {
  /** Lignes de chaque passage (la premiere, la derniere, comptees depuis 1), par ses etoiles. */
  private readonly marked = new Map<string, [number, number]>();
  private text: string[] = [];
  private rereading = false;

  /** Texte sans les etoiles des passages repris plus loin. */
  protected withoutStars(source: string): string {
    const lines = source.split(/\r?\n/);
    const cited = new Set(lines.map((x) => GIVEN[this.lang].exec(x.trim().replace(TITLE, ''))?.[1]).filter((x) => x !== undefined));
    for (const stars of cited) {
      const [open, close] = [new RegExp(String.raw`^(\s*)\*{${stars.length}}(?!\*)\s*`), new RegExp(String.raw`(?<!\*)\*{${stars.length}}(\s*)$`)];
      const first = lines.findIndex((x) => open.test(x));
      const last = first < 0 ? -1 : lines.findIndex((x, i) => i >= first && close.test(x));
      if (last < 0) continue;
      lines[first] = (lines[first] as string).replace(open, '$1');
      lines[last] = (lines[last] as string).replace(close, '$1');
      this.marked.set(stars, [first + 1, last + 1]);
    }
    this.text = lines;
    return lines.join('\n');
  }

  protected override opened(s: string): boolean {
    return this.given(s) || super.opened(s);
  }

  private given(s: string): boolean {
    const stars = GIVEN[this.lang].exec(s)?.[1];
    if (stars === undefined) return false;
    const range = this.marked.get(stars);
    const { line, section } = this;
    if (!range || range[1] >= line || this.rereading) return this.lost(s);
    const [told, left] = [this.diagnostics.length, this.skipped.length];
    this.rereading = true;
    for (let k = range[0]; k <= range[1]; k++) {
      this.line = k;
      this.resolved = false;
      this.lineOf(this.text[k - 1] as string);
    }
    this.rereading = false;
    this.line = line;
    // le passage a deja ete lu une fois : ses remarques aussi
    const known = new Set(this.diagnostics.slice(0, told).map((d) => `${d.line} ${d.message}`));
    this.diagnostics.push(...this.diagnostics.splice(told).filter((d) => !known.has(`${d.line} ${d.message}`)));
    this.skipped.length = left;
    this.report('warning', 'copied', `${section === undefined ? '' : `« ${section} » : `}lignes ${range[0]} à ${range[1]} du patron tricotées de nouveau`);
    return true;
  }
}
