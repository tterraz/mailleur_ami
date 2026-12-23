// Echantillon du patron : une ligne de ses notes, ecrite par les patrons de base et par la lecture des PDF, relue par le tricot en 3D.

const comma = (x: number): string => String(Math.round(x * 10) / 10).replace('.', ',');

/** Ligne des notes ; mailles et rangs pour 10 cm. */
export function gaugeNote(sts: number, rows?: number): string {
  return `Échantillon : ${comma(sts)} m.${rows === undefined ? '' : ` et ${comma(rows)} rangs`} = 10 cm.`;
}

/** Mailles pour 10 cm d'apres les notes, ecrites par l'outil ou a la main (« 22 sts x 30 rows = 4" ») ; undefined si elles n'en disent rien. */
export function stitchesPer10(notes: string | undefined): number | undefined {
  const m = /(\d+(?:[.,]\d+)?)\s*(?:m\.|mailles|sts|stitches)[^\n]{0,40}?(?:10\s*cm|4\s*(?:in|"|”))/i.exec(notes ?? '');
  const v = m ? Number((m[1] as string).replace(',', '.')) : NaN;
  return v >= 4 && v <= 80 ? v : undefined;
}
