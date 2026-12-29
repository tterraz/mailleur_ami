// Patrons anglais ecrits en abrege : « *k to M, M1R, SM**, rep *~** once », « [k1, p1] rep to last 2 sts », « TS: 120 », un rang par
// taille (« Row 1 (RS): Size 1: … »), rangs raccourcis allemands (« Make a DS », « TW »). Ramenes, ligne par ligne, aux
// tournures que lit `prose.ts` ; les numeros de ligne ne changent pas.

import { sizesNamed } from './prose_sizes.ts';

export interface Shorthand {
  text: string;
  /** Remarques collees a un rang, laissees de cote. */
  dropped: { line: number; phrase: string }[];
}

const N = String.raw`\d+(?:\s*\([^)]*\))*`; // un nombre, ou un par taille
const STS = String.raw`(?:sts?|stitch(?:es)?)`;
const LEGS = String.raw`(?:knit|purl)\s+through\s+(?:its\s+both|both\s+its)\s+legs(?:\s+as\s+if\s+it\s+were\s+a\s+single\s+${STS})?`;

const COUNT: Record<string, number> = { once: 1, twice: 2 };
const times = (word: string | undefined): number => COUNT[(word ?? 'once').toLowerCase()] ?? Number.parseInt(word as string, 10);

const FORMS: [RegExp, string | ((all: string, ...g: string[]) => string)][] = [
  [/\btime\(s\)/gi, 'times'],
  [/(?<=\brows?\s+\d+|\brnds?\s+\d+|\brounds?\s+\d+)\s*~\s*(?=\d)/gi, '-'],
  [/^dividing\s+(?=(?:row|rnd|round)\b)/i, 'Next '],
  [new RegExp(String.raw`\b(?:place|transfer|slip)\s+(?:the\s+)?(?:following\s+|next\s+)?(${N})\s+(?:sleeve\s+)?${STS}\s+(?:on|onto|to)\s+(?:a\s+)?(?:st(?:itch)?\s+)?(?:holders?(?:\s+or\s+waste\s+yarn)?|(?:waste|scrap)\s+yarn(?:\s+or\s+(?:a\s+)?holder)?)`, 'gi'), 'place $1 sts on a holder'],
  [new RegExp(String.raw`(\bCO\s+${N}(?:\s+${STS})?)\s+for\s+(?:the\s+)?underarm\b`, 'gi'), '$1'],
  // longueurs : la mesure en centimetres, sans « approx. »
  [/\b(until\s+(?:the\s+)?(?:body|sleeve)\s+measures)\s+approx(?:\.|imately)?\s*(?=\d)/gi, '$1 '],
  [/^then\s+working\s+in\s+the\s+round\s+in\s+\[k1,\s*p1\]\s+ribbing\s+for\s+a\s+total\s+of\s+(?=\d)/i, 'Work in k1, p1 rib for '],
  [/^(?:switch|change)\s+to\s+[^,]*?needles?\s*,\s*knit\s+one\s+row\s+and\s+purl\s+one\s+row\b/i, 'Work 2 rows in stockinette st'],
  [/^with\s+[^,]*?needles?\s*,\s*(?=(?:knit|k)\s+1\s+(?:rnd|round)\b)/i, ''],
  [/^with\s+[^,]*?needles?\s*,?\s+and\s+(?:the\s+)?([A-Z]{1,3}\d?)\s+yarn\s*,\s*(?:and\s+)?(?=(?:with|pick)\b)/i, 'With $1, '],
  [/^then\s+(?=(?:BO|bind\s+off)\b)/i, ''],
  [/^then\s+work\s+with\s+(?:the\s+)?([A-Z]{1,3}\d?)\s+yarn\s*:?$/i, 'Change to $1.'],
  [/^then\s+(?=work\s+\d)/i, ''],
  [/\bst\s?st\b/g, 'stockinette st'],
  [/^(\d+\s*sts\s*x\s*\d+\s*(?:rows|rounds|rnds)\b)/i, 'Gauge: $1'],
  [/\bmeasures\s+[\d¼½¾.]+\s*(?:inches|”|")\s*\/\s*([\d.,]+\s*cm)\b.*?\s(from\s+(?:the\s+)?underarm)\b[^.]*/gi, 'measures $1 $2'],
  [/^(work\s+\d+\s+rounds\s+even)\s+or\b.*$/i, '$1.'],
  [/^all\s+sizes\s*:\s*(work\s+\d+\s+rounds\s+even)\b(?:\s+or\b.*)?$/i, '$1.'],
  [/^((?:row|rnd|round)\s+\d+)\s*\((RS|WS)\s*\/\s*short\s+row\)/i, '$1 ($2)'],
  [/(^|\.\s+)(?:then\s+)?repeat\s+dec(?:rease)?\s+(round|rnd|row)\s+(every\s+\d+(?:st|nd|rd|th)\s+(?:round|rnd|row)\s+\d+)\s+times\s+more\s*\[(\d+)\s*sts\]/gi, '$1Dec $3 times = $4 sts'],
  [/^continue\s+with\s+([A-Z]{1,3}\d?)\s+yarn\s+and\s+place\s+markers\s+as\s+follows\s*(?:\([^)]*\))?\s*:\s*/i, 'Next round with $1: '],
  [new RegExp(String.raw`\b(K\s*${N})\s+for\s+(?:second\s+)?(?:half\s+(?:of\s+)?)?(?:back|front|(?:right|left)\s+sleeve)\b`, 'gi'), '$1'],
  // une maille relevee pour quelques mailles montees, et le compte donne ensuite
  [new RegExp(String.raw`\bpick\s+up\s+and\s+k\s+\d+\s+sts\s+for\s+every\s+\d+\s+cast\s+on\s+sts\.\s*You\s+have\s+(${N})\s+sts\.`, 'i'), 'pick up and knit $1 sts along the cast-on edge.'],
  // bande tricotee en travers
  [/^turn\s+work\s+to\s+(RS|WS)\s*:\s*/i, 'Next Row ($1): '],
  [/\s*\((?:knit\s+the\s+last\s+CO\s+st\s+together|slip\s+the\s+next\s+st\s+and\s+slip\s+the\s+yarn\s+over)[^)]*\)/gi, ''],
  [/\bwith\s+the\s+right-hand\s+needle\s*,\s*lift\s+the\s+strand\s+from\s+below\s+to\s+create\s+a\s+yo\b/gi, 'yo'],
  [/\bk2tog-tbl\b/gi, 'k2tog tbl'],
  [/\bktbl\b/gi, 'k1 tbl'],
  [/\s*\bjoin\s+colou?rs\s+and\s+change\s+to\s+[^.]*\bneedles?\b[^.]*\./gi, ''],
  [new RegExp(String.raw`^(?:once\s+you\s+have\s+finished\s+the\s+chart\s*,?\s*)?you\s+(?:will\s+)?have\s+(${N})\s+sts\b(?:\s+on\s+(?:the\s+)?needles?)?\s*[.:].*$`, 'i'), 'There are now $1 sts.'],
  // tour repete, ou fini par des diminutions sans en-tete
  [/^work\s+this\s+(?:round|row)\s+a\s+total\s+of\s+(\d+)\s+times(?:\s+for\s+all\s+sizes)?/i, (_, n = '1') => `Repeat last round ${Number(n) - 1} more times`],
  [/^work\s+(k2tog)\s+to\s+(?:the\s+)?end\s+of\s+(?:the\s+)?round\b/i, 'Next round: *$1; rep from * to end'],
  [/\bsl(\d+)-wyi([fb])\b/gi, 'sl$1 wyi$2'],
  [/\bM1p[LR]\b/g, 'M1P'],
  [/\b(to|before|after)\s+(?:the\s+)?M\b(?!\d)/g, '$1 marker'],
  // methode de montage, au debut ou au milieu d'un rang
  [/\busing?\s+(?:the\s+)?(?:[\w-]+\s+){1,3}cast[\s-]on\s+method\s*,?\s*(?=CO\b)/gi, ''],
  [/\buse\s+(?:the\s+)?(?:[\w-]+\s+){1,3}cast[\s-]on\s+method\s*,?\s*(?=CO\b)/gi, ''],
  // surjet simple detaille
  [/\bsl(?:ip)?\s*(?:1|one)\s*(?:st(?:itch)?)?\s*(?:knit-?wise)?\s*,\s*k(?:nit)?\s*1\s*,\s*pass\s+(?:the\s+)?slipped\s+st(?:itch)?\s+over(?:\s+(?:the\s+)?knit(?:ted)?\s+st(?:itch)?)?/gi, 'skp'],
  // « *A**, rep *~** 3 more times » ; sans nombre : une fois de plus
  [/\*([^*]+)\*\*\s*,?\s*rep(?:eat)?\s+\*\s*~\s*\*\*(?:\s+(once|twice|\d+)(?:\s+more)?(?:\s+times?)?)?/gi, (_, group = '', n) => `[${group.trim()}] ${times(n) + 1} times`],
  // « [A] rep to last 6 sts », « (A) to end »
  [/(?<!\*\s*)\[([^[\]]+)\]\s*rep(?:eat)?\s+to\s+/gi, '*$1; rep from * to '],
  [/^([^([*]*:\s*)\(([^()]+)\)\s*to\s+end\b/gi, '$1*$2; rep from * to end'],
  // « Rep Rows 1-2, 19 more times, until you have completed Row 40 »
  [new RegExp(String.raw`^(rep(?:eat)?\s+(?:short\s+)?(?:rows?|rnds?|rounds?)\s+\d+(?:\s*(?:-|and)\s*\d+)?)\s*,?\s*(${N})\s+(?:more\s+times?|times?\s+more)\b(?:\s*,?\s*until\s+you\s+have\s+completed\s+(?:row|rnd|round)\s+${N})?`, 'i'), '$1 $2 more times'],
  [/^(rep(?:eat)?\s+(?:short\s+)?(?:rows?|rnds?|rounds?)\s+\d+(?:\s*(?:-|and)\s*\d+)?)\s+(once|twice)\s+again\b/i, (_: string, head = '', n: string | undefined) => `${head} ${times(n)} more times`],
  [/^(work\s+(?:rows?|rnds?|rounds?)\s+\d+\s*(?:-|and)\s*\d+)\s+a\s+total\s+of\s+/i, '$1 '],
  // rangs raccourcis allemands : la maille double, glissee au debut du rang, se tricote ensuite comme une seule
  [new RegExp(String.raw`\b(k|p)(?:nit|url)?\s+to\s+(?:the\s+)?DS\s+from\s+(?:the\s+)?previous\s+(?:odd|even)\s+row\s*,\s*${LEGS}\s*,?\s*(?:then\s+)?[kp]\s*(${N})`, 'gi'), '$1 to $2 sts after gap'],
  [/^(next\s+(?:row|round|rnd)[^:]*:\s*)k(?:nit)?\s+one\s+round\b.*$/i, 'Next round: K to end.'],
  [/^work\s+one\s+round\s+in\s+(?:st\s?st|stockinette\s+st)\b.*$/i, 'Next round: K to end.'],
  // raglan : quatre marqueurs, et le debut du tour au milieu du dos ; un rang envers en passe trois avant celui du devant gauche
  [/\bP\s+to\s+BOR\s+m\s*,\s*sm\s*,\s*P\s+to\s+left\s+front\s+m\b(?:\s*,\s*sm)?\s*[.,]\s*/g, '[p to marker, sm] 4 times, '],
  [/\*([^*]+)\*\s*,\s*repeat\s+from\s+\*\s+to\s+\*\s+once\.\s*K\s+to\s+BOR\s+m\s*,\s*then\s+repeat\s+from\s+\*\s+to\s+\*\s+twice\.\s*/gi, '[$1] 4 times, '],
  [/\*([^*]+)\*\s*,\s*repeat\s+from\s+\*\s+to\s+\*\s+once\.\s*K\s+to\s+BOR\s+m\b/gi, '[$1] 2 times, k to end'],
  [/\*([^*]+?),\s*repeat\s+from\s+\*\s+once\.\s*(?=K\s+\d)/gi, '[$1] 2 times, '],
  [/\bmake\s+(?:a\s+)?DS\b(?:\s*\([^)]*\))?/gi, 'sl1'],
  [/\s*[,.]\s*TW\b/g, ', turn'],
];

/** Lignes coupees par la mise en page : parenthese restee ouverte, « TW » pris pour un titre. */
function rejoined(lines: string[]): void {
  for (let i = 0; i < lines.length; i++) {
    const s = lines[i] as string;
    const next = lines.findIndex((x, k) => k > i && x.trim() !== '');
    const rest = lines[next];
    if (rest === undefined || s.trim() === '' || /^#/.test(s)) continue;
    const open = (s.match(/\(/g) ?? []).length > (s.match(/\)/g) ?? []).length;
    const cut = open && /^[^()]*\)/.test(rest) && !/^#/.test(rest);
    const turn = /,\s*$/.test(s) && /^###\s+TW\s*$/.test(rest);
    if (!cut && !turn) continue;
    lines[i] = `${s.trimEnd()} ${rest.replace(/^###\s+/, '')}`;
    lines[next] = '';
  }
}

const PART = /^(?:instructions|body|hem|(?:sleeves?|cuffs?)(?:\s+\(both\s+alike\))?|neck\s?band|collar|(?:left|right)\s+front\s+band)$/i;

/** Titres de partie sans mise en forme, dans un patron qui donne ses mailles en tout (« TS: »). */
function titles(lines: string[]): void {
  const bare = lines.filter((s) => /\bTS\s*:\s*\d/.test(s)).length >= 3;
  for (const [i, s] of lines.entries()) {
    const name = s.replace(/\s*\((?:[^()]*\bside)\)\s*$/i, '');
    if (/^#/.test(s) ? name !== s : bare && PART.test(name.trim())) lines[i] = /^#/.test(s) ? name : `### ${name.trim()}`;
  }
}

/** « Row 1 (RS): Size 1: A », puis « Size 2: B » : l'en-tete et les points de la taille retenue. */
function sized(lines: string[], labels: readonly string[], size: number): void {
  const said = /^(.*?:\s*)?sizes?\s+([^:]+?)\s*:\s*(.+)$/i;
  for (let i = 0; i < lines.length; i++) {
    const first = said.exec(lines[i] as string);
    const head = first?.[1] ?? '';
    if (!first || !sizesNamed(first[2] as string, labels) || (head !== '' && !/^(?:next\s+)?(?:rows?|rnds?|rounds?)\b/i.test(head))) continue;
    // le groupe : cette ligne, et les suivantes qui commencent par une taille
    const group = [{ at: i, m: first }];
    for (let k = i + 1; k < lines.length; k++) {
      const x = lines[k] as string;
      if (x.trim() === '') continue;
      const m = said.exec(x);
      if (!m || m[1] !== undefined || !sizesNamed(m[2] as string, labels)) break;
      group.push({ at: k, m });
    }
    for (const { at, m } of group) {
      const mine = sizesNamed(m[2] as string, labels)?.includes(size);
      lines[at] = mine ? head + (m[3] as string) : '';
    }
    i = group.at(-1)?.at ?? i;
  }
}

/** Debut du tour marque : tant qu'il n'y a pas d'autre marqueur, « to m » en est la fin. */
function onlyMarker(lines: string[]): void {
  let only = false;
  for (const [i, s] of lines.entries()) {
    if (/\bplace\s+marker\s+for\s+BOR\b|\bpm\s+\(it['’]s\s+the\s+BOR\s+m\)/i.test(s)) only = true;
    else if (/\bplace\s+markers\b|\bpm\b/i.test(s)) only = false;
    else if (only && /^(?:next\s+)?short\s+row\b/i.test(s)) lines[i] = s.replace(/\bto\s+m\b(?:\s*,\s*sm\b)?/g, 'to end');
    else if (only && /^next\s+round\b/i.test(s)) lines[i] = s.replace(/\bto\s+(\d+)\s+sts?\s+before\s+m\b/g, 'to last $1 sts');
  }
}

/** « K to next m, transfer 22 sts to a holder. Cable cast on 6 sts. … K to end. » : un tour. */
function apart(lines: string[]): void {
  for (const [i, s] of lines.entries()) {
    if (!/^K\s+to\s+(?:the\s+)?next\s+m\s*,\s*transfer\b.*\bcast\s+on\b/i.test(s)) continue;
    lines[i] = `Next round: ${s.replace(/\.\s+(?=\p{Lu})/gu, ', ')
      .replace(/\bK\s+to\s+(?:the\s+)?next\s+m\b/gi, 'k to marker, rm')
      .replace(/\bpm\s+new\s+BOR\s+m\b/gi, 'pm')
      .replace(new RegExp(String.raw`\bcable\s+cast\s+on\s+(${N})(?:\s+${STS})?`, 'gi'), 'CO $1 sts')
      // une manche a un marqueur a chaque bout : sans retirer le second, le suivant serait celui-la
      .replace(/,\s*(?=k\s+to\s+(?:marker|end)\b)/gi, ', rm, ')}`;
  }
}

/** « Repeat Rows 3 and 4 » apres « Short Row 4 : … » : les memes rangs. */
function shortNames(lines: string[]): void {
  let short = false;
  for (const [i, s] of lines.entries()) {
    if (/^short\s+row\s+\d/i.test(s)) short = true;
    else if (/^(?:row|rnd|round)\s+\d/i.test(s)) short = false;
    else if (short) lines[i] = s.replace(/^(rep(?:eat)?)\s+rows\s+(?=\d)/i, '$1 Short Rows ');
    lines[i] = (lines[i] as string).replace(/^next\s+short\s+row\b/i, 'Next row');
  }
}

/** Mailles en tout : « TS: 120 », seul ou au bout d'un rang, et la remarque qui le suit. */
function totals(lines: string[], dropped: Shorthand['dropped']): void {
  const re = new RegExp(String.raw`\s*\bTS\s*:\s*(${N})\s*\.?\s*(?:(Note\s*:.*))?$`);
  for (const [i, s] of lines.entries()) {
    const m = re.exec(s);
    if (!m) continue;
    if (m[2]) dropped.push({ line: i + 1, phrase: m[2] });
    lines[i] = `${s.slice(0, m.index)}${m.index > 0 ? ' There are now ' : '(= '}${m[1] as string} sts${m.index > 0 ? '.' : ')'}`;
  }
}

/** Texte ramene aux tournures courantes ; `labels`, `size` : tailles du patron et celle retenue, si elles sont connues. */
export function longhand(text: string, labels: readonly string[], size: number): Shorthand {
  const lines = text.split('\n');
  const dropped: Shorthand['dropped'] = [];
  rejoined(lines);
  if (labels.length > 1) sized(lines, labels, size);
  titles(lines);
  onlyMarker(lines);
  apart(lines);
  shortNames(lines);
  totals(lines, dropped);
  for (const [i, s] of lines.entries()) lines[i] = FORMS.reduce((t, [re, to]) => t.replace(re, to as string), s);
  return { text: lines.join('\n'), dropped };
}
