// Departs sur d'autres pieces et assemblages, en texte : « Départ : 30 m. sous le fil de récupération de « pied » ;
// 1 m. relevée. », « Grafting : … ; …. ».

import { isEdge } from '../model/index.ts';
import type { Join, Source, SourceEdge } from '../model/index.ts';
import { key, readNumber } from './lexicon.ts';
import type { Lang } from './lexicon.ts';

type Take = SourceEdge['take'];

/** Endroit ou l'on prend les mailles, apres « n m. » et avant le nom de la piece. */
const PLACE: Record<Lang, Record<Take, string>> = {
  fr: {
    needle: 'de l\'aiguille de', held: 'en attente de', 'cast-on': 'du montage provisoire de',
    'waste-below': 'sous le fil de récupération de', 'waste-above': 'au-dessus du fil de récupération de',
    'right-edge': 'relevées sur le bord droit de', 'left-edge': 'relevées sur le bord gauche de',
    'top-edge': 'relevées sur le bord haut de', 'bottom-edge': 'relevées sur le bord bas de',
  },
  en: {
    needle: 'from needle of', held: 'on hold from', 'cast-on': 'from provisional cast-on of',
    'waste-below': 'below waste yarn of', 'waste-above': 'above waste yarn of',
    'right-edge': 'picked up along right edge of', 'left-edge': 'picked up along left edge of',
    'top-edge': 'picked up along top edge of', 'bottom-edge': 'picked up along bottom edge of',
  },
};

const JOIN: Record<Lang, Record<Join['join'], string>> = {
  fr: { graft: 'Grafting', 'three-needle': 'Rabattage à trois aiguilles', sew: 'Couture' },
  en: { graft: 'Graft', 'three-needle': 'Three-needle bind-off', sew: 'Sew' },
};

export function sourceText(s: Source, lang: Lang): string {
  const sts = lang === 'fr' ? `${s.n} m.` : `${s.n} ${s.n === 1 ? 'st' : 'sts'}`;
  if (!isEdge(s)) {
    const plural = s.n > 1 ? 's' : '';
    if (s.take === 'pick-up') return lang === 'fr' ? `${sts} relevée${plural}` : `${sts} picked up`;
    return lang === 'fr' ? `${sts} montée${plural}` : `${sts} cast on`;
  }
  const more: string[] = [];
  // Bords : « apres 0 m. » (une a une depuis le bout) n'est pas l'absence de « apres » (reparties)
  const after = s.take.endsWith('-edge') ? s.after !== undefined : Boolean(s.after);
  if (lang === 'fr') {
    if (s.row !== undefined) more.push(`rang ${s.row}`);
    if (s.rows) more.push(`rangs ${s.rows[0]} à ${s.rows[1]}`);
    if (after) more.push(`après ${s.after} m.`);
    if (s.inset) more.push(`à ${s.inset} m. du bord`);
    if (s.bindOffs) more.push('rabats compris');
    return [`${sts} ${PLACE.fr[s.take]} « ${s.of} »`, ...more].join(', ');
  }
  if (s.row !== undefined) more.push(`row ${s.row}`);
  if (s.rows) more.push(`rows ${s.rows[0]}-${s.rows[1]}`);
  if (after) more.push(`after ${s.after} ${s.after === 1 ? 'st' : 'sts'}`);
  if (s.bindOffs) more.push('bind-offs included');
  if (s.inset) more.push(`${s.inset} ${s.inset === 1 ? 'st' : 'sts'} in`);
  return [`${sts} ${PLACE.en[s.take]} "${s.of}"`, ...more].join(', ');
}

export function joinHead(j: Join, lang: Lang): string {
  return `${JOIN[lang][j.join]}${lang === 'fr' ? ' :' : ':'} `;
}

/** Morceaux separes par des points-virgules, hors des guillemets. */
export function splitSources(s: string): string[] {
  return (s.match(/(?:«[^»]*»|"[^"]*"|[^;«"])+/g) ?? []).map((x) => x.trim()).filter((x) => x !== '');
}

/** Prise de mailles lue ; undefined si elle n'est pas comprise. */
export function readSource(text: string, lang: Lang): Source | undefined {
  const named = /«\s*([^»]*?)\s*»|"\s*([^"]*?)\s*"/.exec(text);
  const k = key(named ? text.replace(named[0], '#') : text);
  const m = (lang === 'fr' ? /^(\w+) (?:m|mailles?) (.*)$/ : /^(\w+) (?:sts?|stitch(?:es)?) (.*)$/).exec(k);
  const n = m ? readNumber(m[1] as string) : undefined;
  if (!m || n === undefined || n < 1) return undefined;
  const rest = m[2] as string;
  if (!named) {
    if (lang === 'fr' ? /^relevees?$/.test(rest) : /^picked up$/.test(rest)) return { take: 'pick-up', n };
    if (lang === 'fr' ? /^montees?$/.test(rest) : /^cast on$/.test(rest)) return { take: 'new', n };
    return undefined;
  }
  const [where, ...more] = rest.split(/\s*,\s*/) as [string, ...string[]];
  const singular = (t: string): string => key(t).replace('relevees', 'relevee');
  const take = (Object.keys(PLACE[lang]) as Take[]).find((t) => singular(where) === `${singular(PLACE[lang][t])} #`);
  if (!take) return undefined;
  const s: SourceEdge = { take, of: (named[1] ?? named[2]) as string, n };
  for (const x of more) {
    let r: RegExpExecArray | null;
    if ((r = /^(?:rang|tour|row|rnd|round) (\d+)$/.exec(x))) s.row = Number(r[1]);
    else if ((r = /^(?:rangs|tours|rows|rnds|rounds) (\d+) ?(?:-|–|a|to) ?(\d+)$/.exec(x))) s.rows = [Number(r[1]), Number(r[2])];
    else if ((r = /^(?:apres|after) (\d+) (?:m|mailles?|sts?|stitch(?:es)?)$/.exec(x))) s.after = Number(r[1]);
    else if ((r = /^a (\d+) (?:m|mailles?) du bord$|^(\d+) (?:sts?|stitch(?:es)?) in$/.exec(x))) s.inset = Number(r[1] ?? r[2]);
    else if (/^rabats compris$|^bind-offs included$/.test(x)) s.bindOffs = true;
    else return undefined;
  }
  return s;
}

/** Genre d'assemblage annonce en tete de ligne, et la suite de la ligne. */
export function readJoinHead(text: string, lang: Lang): { join: Join['join']; rest: string } | undefined {
  const m = /^([^:«"]+?)\s*:\s*(.*)$/.exec(text);
  const k = m && key(m[1] as string);
  const alias: Record<string, Join['join']> = lang === 'fr' ? { greffe: 'graft' } : { kitchener: 'graft', 'kitchener stitch': 'graft', seam: 'sew' };
  const join = (Object.keys(JOIN[lang]) as Join['join'][]).find((j) => k === key(JOIN[lang][j])) ?? (k ? alias[k] : undefined);
  return m && join ? { join, rest: m[2] as string } : undefined;
}
