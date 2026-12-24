// Longueurs que le patron laisse au choix (« 1.5 inches less than desired sleeve length ») : demandees a l'utilisateur, avec une
// valeur de depart quand il y en a une sure. Envergure d'un chale qui part du milieu de son grand bord.

import { isItemRepeat } from '../model/pattern.ts';
import type { Item } from '../model/pattern.ts';
import { stitch } from '../model/stitches.ts';
import { flat } from './halves.ts';
import { LENGTH } from './prose_lexicon.ts';
import { LENGTHS, SLEEVE_CM } from './prose_lengths_lexicon.ts';
import type { LengthWords } from './prose_lengths_lexicon.ts';
import { centimetres } from './prose_rows.ts';
import { ProseShawl } from './prose_shawl.ts';
import type { AskedLength } from './read.ts';

const cm = (text: string): number => centimetres(LENGTH.exec(text) as RegExpExecArray);
const tenth = (x: number): number => Math.round(x * 10) / 10;
const shown = (x: number): string => String(tenth(x)).replace('.', ',');
/** Mailles du bord ou chercher l'augmentation d'une lisiere. */
const EDGE = 4;

export abstract class ProseLengths extends ProseShawl {
  protected readonly asked: AskedLength[] = [];

  private get ln(): LengthWords {
    return LENGTHS[this.lang];
  }

  /** Vrai si la phrase va jusqu'a une longueur laissee au choix : tricotee si on la connait, demandee sinon. */
  protected chosenLength(s: string): boolean {
    const m = this.ln.chosen.exec(s.replace(/[.\s]+$/, ''));
    if (!m || !this.started) return false;
    const d = this.current();
    const { ln } = this;
    const where = [m[2] ?? '', s, d.piece.name, this.section ?? ''];
    const part = where.map((x) => (ln.sleeve.test(x) ? 'sleeve' : ln.foot.test(x) ? 'foot' : ln.leg.test(x) ? 'leg' : undefined)).find((x) => x !== undefined);
    const label = part === 'sleeve' ? 'Longueur de manche' : part === 'leg' ? 'Hauteur de jambe' : part === 'foot' ? 'Longueur du pied' : `Longueur, ${d.piece.name || 'pièce'}`;
    const usual = part === 'sleeve' ? this.usualSleeve() : part === 'leg' ? this.legElsewhere() : undefined;
    const given = this.opts.lengths?.[this.line];
    const total = given ?? usual?.cm;
    if (!this.asked.some((x) => x.line === this.line)) this.asked.push({ line: this.line, label, ...(total === undefined ? {} : { cm: tenth(total) }) });
    if (total === undefined) {
      this.report('error', 'length-asked', `${label.toLowerCase()} laissée au choix par le patron : à donner en haut de la page`);
      return true;
    }
    if (this.rows === undefined) return this.rowsFor(`${total} cm`, (n) => ({ rows: n, say: '' })) !== undefined || true;
    const rest = m[1] === undefined ? 0 : cm(m[1]);
    const done = this.unfoldedRows(d);
    const wanted = Math.round((total - rest) * this.rows / 10);
    const more = Math.max(0, wanted - done);
    const from = given !== undefined ? 'choisie' : `laissée au choix par le patron, ${usual?.from as string} (à changer en haut de la page)`;
    this.report('warning', 'length-asked', `${label.toLowerCase()} : ${shown(total)} cm, ${from}${rest > 0 ? `, moins ${shown(rest)}` : ''} = ${wanted} rangs : ${done} déjà tricotés, ${
      more > 0 ? `${more} de plus` : `aucun de plus${done > wanted ? `, la pièce fera ${shown(done * 10 / this.rows + rest)} cm` : ''}`}`);
    if (more > 0) this.sentence(ln.even(more, d.piece.construction === 'round'));
    return true;
  }

  /** Longueur courante pour la taille retenue, si son nom est une taille d'adulte. */
  private usualSleeve(): { cm: number; from: string } | undefined {
    const name = (this.sizes?.[this.size ?? 0] ?? '').toUpperCase().replace(/^(\d)X$/, '$1XL').replace(/^X(X+)L$/, (_, x: string) => `${x.length + 1}XL`);
    const usual = SLEEVE_CM[name];
    return usual === undefined ? undefined : { cm: usual, from: `valeur courante en ${name}` };
  }

  /** Hauteur que donne une autre version du patron, dans la section de la jambe. */
  private legElsewhere(): { cm: number; from: string } | undefined {
    let title = '';
    for (const raw of this.lines) {
      const t = /^###\s+(.*)$/.exec(raw)?.[1];
      if (t !== undefined) title = t;
      else if (this.ln.leg.test(title)) {
        const m = this.ln.whole.exec(this.quietly(raw));
        if (m) return { cm: cm(m[1] as string), from: 'celle de l\'autre version' };
      }
    }
    return undefined;
  }

  // ----- Envergure -----

  override untilMeasure(text: string, unit: number, done: number): number | undefined {
    const m = this.ln.across.exec(text);
    return m ? this.span(m[1] as string, unit) : super.untilMeasure(text, unit, done);
  }

  /**
   * Repetitions a ajouter pour l'envergure `text`. Le chale part du milieu de son grand bord et augmente aux deux lisieres et de
   * part et d'autre du milieu : chaque lisiere, en biais, fait la moitie du grand bord. Undefined pour une autre forme.
   */
  private span(text: string, unit: number): number | undefined {
    const d = this.current();
    const sts = this.stitchesPer10();
    const f = this.knit(d);
    const n = f.rows.length;
    const [now, before] = [f.rows[n - 1]?.count, f.rows[n - 1 - unit]?.count];
    if (this.rows === undefined || sts === undefined || now === undefined || before === undefined || now <= before || d.piece.construction !== 'flat') return undefined;
    if (!this.rowsIn(d).slice(-unit).some((r) => fourWays(r.row))) return undefined;
    const start = f.start.length;
    // chaque quart des augmentations ecarte la lisiere de la verticale
    const side = (k: number): number => Math.hypot((n + k * unit) * 10 / (this.rows as number), (now + k * (now - before) - start) / 4 * 10 / sts);
    const wide = (k: number): number => 2 * side(k) + start * 10 / sts;
    const wanted = cm(text);
    let k = 0;
    while (Math.abs(wide(k + 1) - wanted) < Math.abs(wide(k) - wanted)) k++;
    this.report('warning', 'span', `« ${text} » d'envergure = ${k} répétitions de plus : ${shown(wide(k))} cm sur ${shown(side(k))} de profondeur, d'après l'échantillon`);
    return k;
  }
}

/** Rang qui augmente a ses deux lisieres et de part et d'autre des marqueurs du milieu. */
function fourWays(row: readonly Item[]): boolean {
  const grows = (i: Item | undefined): boolean => i !== undefined && !isItemRepeat(i) && (stitch(i.st)?.consumes ?? 1) < (stitch(i.st)?.outputs.length ?? 0);
  const marks = row.flatMap((i, k) => (!isItemRepeat(i) && i.st === 'sm' ? [k] : []));
  const [a, b] = [marks[0], marks.at(-1)];
  if (a === undefined || b === undefined) return false;
  const ends = [row.slice(0, a), row.slice(b + 1)];
  return grows(row[a - 1]) && grows(row[b + 1]) && ends.every((x, k) => {
    const plain = x.filter((i) => !isItemRepeat(i));
    const near = k === 0 ? plain.slice(0, EDGE) : plain.slice(-EDGE);
    return x.length > 1 && near.filter(grows).length > 0 && flat(near).length > 1;
  });
}
