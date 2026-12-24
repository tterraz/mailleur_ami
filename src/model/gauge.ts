// Echantillon du patron : une ligne de ses notes, ecrite par les patrons de base et par la lecture des PDF, relue par le tricot en 3D.
// Un ensemble (bonnet et moufles) en a une par ouvrage, qui le nomme.

const comma = (x: number): string => String(Math.round(x * 10) / 10).replace('.', ',');

/** Ligne des notes ; mailles et rangs pour 10 cm. `work` : ouvrage dont c'est l'echantillon, s'ils n'ont pas tous le meme. */
export function gaugeNote(sts: number, rows?: number, work?: string): string {
  return `Échantillon${work === undefined ? '' : ` (${work})`} : ${comma(sts)} m.${rows === undefined ? '' : ` et ${comma(rows)} rangs`} = 10 cm.`;
}

/** Mots d'un nom, au singulier. */
const words = (s: string): string => s.toLowerCase().split(/[^\p{L}]+/u).filter((w) => w !== '').map((w) => w.replace(/s$/, '')).join(' ');

/** Une piece ou une section de ce nom fait partie de l'ouvrage `work` : « Right mitten », de « Mittens ». */
export function partOf(work: string, name: string): boolean {
  return ` ${words(name)} `.includes(` ${words(work)} `);
}

const GAUGE = /(\d+(?:[.,]\d+)?)\s*(?:m\.|mailles|sts|stitches)[^\n]{0,40}?(?:10\s*cm|4\s*(?:in|"|”))/i;
const ROWS = /(\d+(?:[.,]\d+)?)\s*(?:rangs|tours|rows|rnds|rounds)/i;
const WORK = /^\s*échantillon\s*\(([^()]+)\)\s*:/i;

/**
 * Mailles pour 10 cm d'apres les notes, ecrites par l'outil ou a la main (« 22 sts x 30 rows = 4" ») ; undefined si elles n'en disent rien.
 * `pieces` : l'ouvrage qu'elles font, qui a parfois son echantillon ; sinon celui de tous, sinon le premier.
 */
export function stitchesPer10(notes: string | undefined, pieces: readonly string[] = []): number | undefined {
  const told = (notes ?? '').split('\n').flatMap((line) => {
    const m = GAUGE.exec(line);
    const sts = m ? Number((m[1] as string).replace(',', '.')) : NaN;
    return sts >= 4 && sts <= 80 ? [{ sts, work: WORK.exec(line)?.[1] }] : [];
  });
  const own = told.find(({ work }) => work !== undefined && pieces.some((name) => partOf(work, name)));
  return (own ?? told.find(({ work }) => work === undefined) ?? told[0])?.sts;
}

/** Rangs pour 10 cm d'apres la premiere ligne d'echantillon des notes ; undefined si elle ne les dit pas. */
export function rowsPer10(notes: string | undefined): number | undefined {
  const line = (notes ?? '').split('\n').find((x) => GAUGE.test(x));
  const rows = Number(ROWS.exec(line ?? '')?.[1]?.replace(',', '.') ?? NaN);
  return rows >= 4 && rows <= 120 ? rows : undefined;
}
