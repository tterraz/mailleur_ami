// Couleurs nommees par un patron (« Dark Blue », « gris argent ») rapprochees des teintes de ses diagrammes : le fil « O »
// (Orange) est le rouge-orange du dessin.

type Colour = readonly [number, number, number];

/** Un de ces mots entiers ; « \b » ne voit pas la fin de « foncé » ni le debut d'« écru ». */
const named = (words: string): RegExp => new RegExp(String.raw`(?<!\p{L})(?:${words})(?!\p{L})`, 'iu');

/** Couleur approchee de chaque mot, anglais et francais. */
const WORDS: readonly [RegExp, Colour][] = [
  [named(String.raw`dark\s+blue|navy|bleu\s+(?:marine|fonc[ée]|nuit)|marine`), [25, 45, 110]],
  [named(String.raw`light\s+blue|sky|bleu\s+(?:ciel|clair)|ciel`), [140, 185, 225]],
  [named(String.raw`turquoise|teal|aqua|canard`), [30, 140, 150]],
  [named(String.raw`blue|bleue?`), [40, 90, 170]],
  [named(String.raw`gr[ea]y|silver|charcoal|grise?|argent|anthracite`), [150, 150, 150]],
  [named(String.raw`yellow|gold|mustard|jaune|or|moutarde`), [220, 185, 60]],
  [named(String.raw`orange|rust|rouille|coral|corail`), [215, 95, 45]],
  [named(String.raw`burgundy|wine|maroon|bordeaux`), [110, 25, 45]],
  [named(String.raw`red|rouge`), [190, 35, 40]],
  [named(String.raw`pink|rose`), [230, 140, 165]],
  [named(String.raw`purple|violet|lavender|violette?|lavande|prune`), [115, 65, 140]],
  [named(String.raw`green|olive|verte?`), [85, 135, 65]],
  [named(String.raw`brown|chocolate|brune?|marron|chocolat`), [105, 70, 45]],
  [named(String.raw`beige|tan|camel|sand|sable`), [205, 180, 145]],
  [named(String.raw`black|noire?`), [25, 25, 25]],
  [named(String.raw`white|cream|ecru|ivory|natural|blanc(?:he)?|[ée]cru|ivoire|naturel`), [240, 235, 220]],
];

const parsed = (h: string): Colour => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as unknown as Colour;

/** Ecart entre deux couleurs : la teinte d'abord, puis la clarte ; une couleur grise n'a pas de teinte. */
function apart(a: Colour, b: Colour): number {
  const [x, y] = [a, b].map(([r, g, u]) => {
    const [hi, lo] = [Math.max(r, g, u), Math.min(r, g, u)];
    const vivid = (hi - lo) / Math.max(1, hi);
    // composantes opposees : la direction donne la teinte, la longueur la vivacite
    const [p, q] = [r - (g + u) / 2, (Math.sqrt(3) / 2) * (g - u)];
    return { light: (hi + lo) / 2, vivid, hue: (Math.atan2(q, p) * 180) / Math.PI };
  }) as [{ light: number; vivid: number; hue: number }, { light: number; vivid: number; hue: number }];
  const grey = [x, y].map((c) => c.vivid < 0.2);
  const light = Math.abs(x.light - y.light) / 4;
  if (grey[0] && grey[1]) return light;
  if (grey[0] !== grey[1]) return 120 + light;
  const turn = Math.abs(x.hue - y.hue) % 360;
  return Math.min(turn, 360 - turn) + light;
}

/** Au-dela, deux couleurs n'ont rien a voir. */
const FARTHEST = 75;

/** Couleur dite par un texte : la plus precise nommee, et son mot. */
export function saidColours(text: string): { word: string; colour: Colour }[] {
  let left = text;
  return WORDS.flatMap(([re, colour]) => {
    const m = re.exec(left);
    if (!m) return [];
    left = left.replace(m[0], ' '); // « dark blue » n'est pas aussi « blue »
    return [{ word: m[0], colour }];
  });
}

/** Fil de chaque teinte d'un diagramme, chacun une fois, les plus proches d'abord. `yarns` : lettres du fil → ce qu'en dit le patron. */
export function matchYarns(shades: ReadonlyMap<string, string>, yarns: ReadonlyMap<string, string>): Map<string, { key: string; word: string }> {
  const pairs = [...shades].flatMap(([shade, hex]) => [...yarns].flatMap(([key, text]) => saidColours(text)
    .map(({ word, colour }) => ({ shade, key, word, d: apart(parsed(hex), colour) })))).filter((p) => p.d < FARTHEST).sort((a, b) => a.d - b.d);
  const out = new Map<string, { key: string; word: string }>();
  const used = new Set<string>();
  for (const { shade, key, word } of pairs) {
    if (out.has(shade) || used.has(key)) continue;
    out.set(shade, { key, word });
    used.add(key);
  }
  return out;
}
