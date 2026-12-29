// Lecture d'un patron ecrit (francais ou anglais). Lecture tolerante : la forme canonique de `writeText` et
// les variantes courantes ; ce qui n'est pas compris est signale (ligne, expression) et laisse de cote.

import { isEdge } from '../model/assembly.ts';
import type { Diagnostic } from '../model/diagnostics.ts';
import { FORMAT, VERSION, isRepeat } from '../model/pattern.ts';
import type { Before, Item, ItemRepeat, Join, Pattern, Piece, Row, RowBlock, Side, Source, Yarn } from '../model/pattern.ts';
import { parsePattern } from '../model/validate.ts';
import { key, readBeforeTail, readNumber, readStitch, readUntilName, readUntilTail } from './lexicon.ts';
import type { Lang } from './lexicon.ts';
import type { Phrase } from './phrases.ts';
import { readJoinHead, readSource, splitSources } from './sources.ts';

/** Phrase laissee de cote. */
export interface Skipped {
  line: number;
  phrase: string;
}

/** Phrase lue par une traduction de l'utilisateur (`phrases.ts`). */
export interface Translated extends Skipped {
  text: string;
  /** Phrase pour laquelle la traduction a ete donnee. */
  from: string;
}

/** Choix que laisse un patron : partie concernee, et facons de la faire autrement que dans le texte principal. */
export interface Choice {
  part: string;
  ways: string[];
}

/** Longueur que le patron laisse au choix : ligne de la phrase, et valeur employee, absente s'il faut la donner. */
export interface AskedLength {
  line: number;
  label: string;
  cm?: number;
}

export interface TextResult {
  /** Patron lu, sans ce qui n'a pas ete compris ; absent si sa structure est fausse. */
  pattern?: Pattern;
  diagnostics: Diagnostic[];
  /** Tailles annoncees par le patron (« Sizes: S (M, L) »). */
  sizes?: string[];
  /** Grosseurs de fil, quand le patron donne ses nombres pour chacune (`readProse`). */
  variants?: string[];
  /** Autres facons de faire (« Pour une variante cintree… », `readProse`). */
  choices?: Choice[];
  /** Longueurs laissees au choix (`readProse`). */
  lengths?: AskedLength[];
  /** Phrases sans instruction reconnue, laissees de cote (`readProse`). */
  skipped?: Skipped[];
  translated?: Translated[];
  /** Rangs pour 10 cm employes pour convertir les longueurs (`readProse`). */
  rowsPer10?: number;
}

type Token =
  | { t: 'text'; s: string }
  | { t: 'star'; n: number }
  | { t: 'open' }
  | { t: 'close' }
  | { t: 'sep' };

export interface Span {
  block: RowBlock;
  /** Etiquettes du premier et du dernier rang (« 3 », « decreasing a ») ; absentes pour un rang sans numero. */
  firstLabel?: string;
  lastLabel?: string;
  /** Etiquette du rang ou finit une repetition : « rangs 13 à 14 encore 2 fois » finit au rang 18. */
  reached?: string;
}

export interface Draft {
  piece: Piece;
  spans: Span[];
  /** Numero attendu du prochain rang numerote, en rangs tricotes. */
  next: number;
  /** Dernier numero ecrit : « Rep rows 4-5 3 times. Row 6: … » numerote les rangs ecrits, pas les rangs tricotes. */
  written: number;
  /** Rangs par etiquette, pour « repeat row 1 one more time ». */
  labels: Map<string, Row>;
  castOn: boolean;
  line: number;
}

export interface ReadOptions {
  /** Taille retenue : rang dans la liste des tailles (0 = premiere) ou son nom. */
  size?: number | string;
  /** Variante : rang du groupe entre parentheses quand il y en a un par grosseur de fil, « (…)(…)(…) ». */
  variant?: number;
  /** Facon retenue pour chaque choix du patron : 0, celle du texte principal, puis `ways` dans l'ordre (`readProse`). */
  ways?: readonly number[];
  /** Longueurs choisies, en cm, par ligne de la phrase qui les demande (`readProse`). */
  lengths?: Readonly<Record<number, number>>;
  /** Rangs pour 10 cm, a la place de l'echantillon du patron (`readProse`). */
  rowsPer10?: number;
  /** Traductions retenues (`readProse`). */
  phrases?: readonly Phrase[];
}

const SIDE_EN = String.raw`(?:[([,]\s*(rs|ws)\s*[)\]]?)?`;
const SIDE_FR = String.raw`(?:\(\s*(end(?:\.|roit)?|env(?:\.|ers)?)[^)]*\))?`;
const YARN_EN = String.raw`(?:(?:in|with)\s+([A-Z][A-Za-z0-9]*))?`;
const YARN_FR = String.raw`(?:en\s+([A-Z][A-Za-z0-9]*))?`;
const PREFIX = String.raw`(?:([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ ]*?)\s+)?`;

const RE = {
  en: {
    // groupes : 1 prefixe (rang nomme), 2 mot, 3 premier, 4 dernier, 5 cote, 6 fil, 7 instructions
    row: new RegExp(String.raw`^${PREFIX}(rows?|rnds?|rounds?|r)\s*(\w+)(?:\s*(?:-|–|to|and|&)\s*(\w+))?\s*${SIDE_EN}\s*${YARN_EN}\s*:\s*(.*)$`, 'i'),
    // groupes : 1 prefixe, 2 mot, 3 premier, 4 dernier, 5 fin
    rep: new RegExp(String.raw`^(?:rep(?:eat)?|work)\s+${PREFIX}(rows?|rnds?|rounds?)\s+(\w+)(?:\s*(?:-|–|to|and|&)\s*(\w+))?\s*(.*?)\.?$`, 'i'),
    // groupes : 1 mot, 2 cote, 3 fil, 4 instructions
    next: new RegExp(String.raw`^next\s+(row|rnd|round)\s*${SIDE_EN}\s*${YARN_EN}\s*[:,]\s*(.*)$`, 'i'),
    // groupes : 1 verbe, 2 nombre, 3 mot
    plain: /^(knit|purl|k|p)\s+(?:across\s+)?(\w+)\s+(rows?|rounds?|rnds?)(?:\s+(?:even|plain))?\.?$/i,
    size: /^sizes?(?:\s+available)?\s*:\s*(.*)$/i,
    castOn: /^(?:co|cast on)\s+(\d+)\b(.*)$/i,
    // « Using your favorite stretchy cast on, CO 60 stitches… » : montage au milieu d'une phrase
    castOnLoose: /^(.*?)\b(?:co|cast on)\s+(\d+)\b(.*)$/i,
    join: /\bjoin\b.*\b(round|rnd)/i,
    joinLine: /^join\b.*\b(round|rnd)/i,
    boAll: /^(?:bo|bind off|cast off)\b(?:\s+all)?(?:\s+(?:rem(?:aining)?\s+)?(?:sts|stitches))?(?:\s+(?:loosely|knitwise|purlwise|in (?:pattern|rib)))*\s*\.?$/i,
    yarn: /^yarn\s+([A-Za-z0-9]+)\s*:\s*(?:(.*?),\s*)?(#[0-9a-fA-F]{6})\.?$/i,
    mainYarn: /^main yarn\s*:\s*([A-Za-z0-9]+)\.?$/i,
    count: /\s*(?:[([]\s*=?\s*(\d+)\s*(?:sts?|stitches)\s*[)\]]|[—–-]\s*(\d+)\s*(?:sts?|stitches))\s*\.?\s*$/i,
    repFrom: /rep(?:eat)?\s+from\s+(\*+)/gi,
    yarnSuffix: /\s+(?:in|with)\s+([A-Z][A-Za-z0-9]*(?:\/[A-Z][A-Za-z0-9]*)?)$/,
    timesSuffix: /^(.*?)\s+(?:(\w+)\s+times|x\s*(\d+)|(once|twice))$/i,
    until: /^(.+?)\s+((?:to|until|across|around|back)\b.*)$/i,
    turn: /^(turn|w&t|wrap and turn|w and t)$/i,
  },
  fr: {
    row: new RegExp(String.raw`^${PREFIX}(rangs?|rgs?|tours?|tr)\s*(\w+)(?:\s*(?:-|–|à|a|et)\s*(\w+))?\s*${SIDE_FR}\s*${YARN_FR}\s*:\s*(.*)$`, 'i'),
    rep: new RegExp(String.raw`^(?:r[ée]p(?:[ée]t(?:er|ez)|\.)?|travaill(?:er|ez)|tricot(?:er|ez))\s+(?:les\s+|le\s+)?${PREFIX}(rangs?|rgs?|tours?)\s+(\w+)(?:\s*(?:à|a|-|–|et)\s*(\w+))?\s*(.*?)\.?$`, 'i'),
    next: new RegExp(String.raw`^(?:au\s+|le\s+)?(rang|rg|tour|tr)\s+suivant\s*${SIDE_FR}\s*${YARN_FR}\s*[:,]\s*(.*)$`, 'i'),
    // groupes : 1 nombre, 2 mot, 3 verbe, 4 mailles restantes
    plain: /^(?:tricot|travaill)(?:er|ez)\s+(\w+)\s+(rangs?|rgs?|tours?|trs?)(?:\s+(?:à\s+l'|a\s+l'|en\s+mailles?\s+)?(endroit|envers|end\.?|env\.?))?(?:\s+sur\s+les\s+(\d+)\s+m(?:\.|ailles)?(?:\s+restantes)?)?\.?$/i,
    size: /^tailles?\s*:\s*(.*)$/i,
    castOn: /^mont(?:er|ez)\s+(\d+)\b(.*)$/i,
    castOnLoose: /^(.*?)\bmont(?:er|ez)\s+(\d+)\b(.*)$/i,
    join: /\b(?:fermer|joindre|tricoter)\s+en\s+rond\b/i,
    joinLine: /^(?:fermer|joindre|tricoter)\s+en\s+rond\b/i,
    boAll: /^rabattre\s+(?:souplement\s+)?(?:toutes\s+les|les)\s+(?:m\.?|mailles)(?:\s+restantes)?[^,;]*\.?$/i,
    yarn: /^fil\s+([A-Za-z0-9]+)\s*:\s*(?:(.*?),\s*)?(#[0-9a-fA-F]{6})\.?$/i,
    mainYarn: /^fil principal\s*:\s*([A-Za-z0-9]+)\.?$/i,
    count: /\s*(?:[([]\s*=?\s*(\d+)\s*(?:m\.?|mailles?)\s*[)\]]|[—–=-]\s*(\d+)\s*(?:m\.?|mailles?))\s*\.?\s*$/i,
    repFrom: /r[ée]p(?:[ée]ter|\.)?\s+(?:de\s+)?(\*+)\s+(?:à|a)\s+\*+/gi,
    yarnSuffix: /\s+en\s+([A-Z][A-Za-z0-9]*(?:\/[A-Z][A-Za-z0-9]*)?)$/,
    timesSuffix: /^(.*?)\s+(?:(\w+)\s+fois|x\s*(\d+))$/i,
    until: /^(.+?)\s+(jusqu.*)$/i,
    turn: /^(tourner|tourner le travail)$/i,
  },
};

const MEASURE = /\bmeasures?\b|\bmesure\b|\b\d+(?:[.,]\d+)?\s*(?:cm|mm|in(?:ches)?)\b|\d\s*["”]|\bà \d+(?:[.,]\d+)? ?cm\b/i;

// Tailles : « 16[18, 18, 20] », « 86 (94-102) », « (40, 48, 64, 72)(32, 40, 48, 56) ».
const NUM = String.raw`\d+(?:[.,]\d+)?`;
const GROUP = String.raw`[([]\s*${NUM}(?:\s*[,\-–/]\s*${NUM})*\s*[)\]]`;
const SIZED = new RegExp(String.raw`(?<![\d.,])(?:(${NUM})\s*)?((?:${GROUP}\s*)+)`, 'g');

function groupValues(s: string): string[][] {
  return [...s.matchAll(/[([]([^)\]]*)[)\]]/g)].map((g) => (g[1] as string).split(/\s*[,\-–/]\s*/).map((v) => v.trim()));
}

/** Noms des tailles : « S (M, L, XL) », « 2 (4-6-8) ans », « … given for (Baby, Child, Adult) ». */
export function sizeLabels(text: string): string[] {
  // « XXS (XS) S (M) L (XL) » : une taille sur deux entre parentheses
  const alt = [...text.trim().matchAll(/\(\s*([^()\s,]+)\s*\)|([^()\s,]+)/g)];
  if (alt.length >= 3 && alt.every((m, i) => (i % 2 === 1) === (m[1] !== undefined))) {
    return alt.map((m) => (m[1] ?? m[2]) as string);
  }
  // « newborn (toddler) kid small (kid large) grown » : de meme, en plusieurs mots
  if (/^[^()\d]+(?:\([^()\d,]+\)[^()\d,]+){2,}(?:\([^()\d,]+\))?$/.test(text)) return text.split(/[()]/).map((v) => v.trim().replace(/\.$/, '')).filter(Boolean);
  // « XS (S, M, L) (XL, XXL) » : plusieurs groupes de suite
  const more = /^\s*([^()\s,]+)\s*((?:\([^()]*,[^()]*\)\s*){2,})\.?\s*$/.exec(text);
  if (more) return [more[1] as string, ...groupValues(more[2] as string).flat()];
  // « XS/S (M-L-2/3XL) » : la barre separe les tailles si rien d'autre ne le fait
  const inner = /[([]([^)\]]*)/.exec(text)?.[1] ?? text;
  const sep = /,/.test(inner) ? /\s*,\s*/ : /[-–]/.test(inner) ? /\s*[-–]\s*/ : /\s*\/\s*/;
  const split = (s: string): string[] => s.split(sep).map((v) => v.trim().replace(/\.$/, '')).filter(Boolean);
  const g = /^\s*([^([]*?)\s*[([]([^)\]]+)[)\]]/.exec(text);
  if (g) {
    const first = (g[1] as string).trim();
    const rest = split(g[2] as string);
    return first !== '' && first.split(/\s+/).length <= 3 ? [first, ...rest] : rest;
  }
  return split(text);
}

/**
 * Lignes logiques d'un texte tire d'un PDF mis en page : une ligne en retrait de 6 blancs ou plus, ou qui commence
 * par une minuscule, un chiffre ou une parenthese apres une ligne sans ponctuation finale, hors titre, continue la precedente (« Rang 1 (envers) :    Travaillez 27 m env, …\n                     25 m env, … ») ; un numero de page
 * seul sur sa ligne est retire. Rend le numero de la premiere ligne de chaque ligne logique.
 */
function joinLines(text: string): [number, string][] {
  const out: [number, string][] = [];
  let prev: [number, string] | undefined;
  text.split(/\r?\n/).forEach((raw, i) => {
    if (/^\s+\d+\s*$/.test(raw)) return;
    const cont = prev !== undefined && prev[1].trim() !== '' && raw.trim() !== ''
      && (/^\s{6,}\S/.test(raw) || (/^\s*[a-zà-ÿ0-9(]/.test(raw) && !/^###\s|[.:;!?]\s*$/.test(prev[1])));
    if (prev && cont) {
      prev[1] = `${prev[1].trimEnd()} ${raw.trim()}`;
      return;
    }
    prev = [i + 1, raw.replace(/(\S)\s{2,}/g, '$1 ')];
    out.push(prev);
  });
  return out;
}

/**
 * Valeurs par taille ecrites en alternance, une sur deux entre parentheses (« 120 (124) 132 (138) 144 »), pour n
 * tailles.
 */
function alternating(n: number): RegExp {
  const parts = Array.from({ length: n }, (_, i) => (i % 2 === 0 ? `(${NUM})` : String.raw`\(\s*(${NUM})\s*\)`));
  return new RegExp(String.raw`(?<![\d.,(])${parts.join(String.raw`\s*`)}(?!\d|[.,]\d|\s*\(\s*\d)`, 'g');
}

// Formes developpees des patrons publies, ramenees aux formes courtes avant la lecture d'un rang.
const Q = '[\'’]';
const LONG: Record<Lang, [RegExp, string][]> = {
  en: [
    [/\s*\((?:meaning|i\.e\.)[^)]*\)/gi, ''],
    [/\(\s*\d+\s*(?:sts?|stitch(?:es)?)\s+(?:has|have)\s+been\s+(?:increased|decreased)\s*\)/gi, ''],
    [/\b(?:repeat|work)\s+from\s+\*\s+to\s+\*/gi, 'rep from *'],
    [/\bslip\s+(\d+)\s+(?:sts?|stitch(?:es)?)\s+purl-?wise\s+with\s+(?:the\s+)?yarn\s+(?:held\s+)?in\s+back(?:\s+of\s+(?:the\s+)?work)?/gi, 'sl$1 wyib'],
    [/\bslip\s+(\d+)\s+(?:sts?|stitch(?:es)?)\s+purl-?wise\s+with\s+(?:the\s+)?yarn\s+(?:held\s+)?in\s+front(?:\s+of\s+(?:the\s+)?work)?/gi, 'sl$1 wyif'],
    [/\bslip\s+(\d+)\s+(?:sts?|stitch(?:es)?)\s+purl-?wise\b/gi, 'sl$1'],
    [/\buntil\s+there\s+are\s+(\d+)\s+(?:sts?|stitch(?:es)?)\s+(?:left|remaining)\s+on\s+the\s+(?:left\s+)?needle\b/gi, 'to last $1 sts'],
    [/\bto\s+the\s+last\s+(\d+)\s+(?:sts?|stitch(?:es)?)\s+on\s+the\s+(?:left\s+)?needle\b/gi, 'to last $1 sts'],
    [/\bto\s+the\s+last\s+(?:st|stitch)\s+on\s+the\s+(?:left\s+)?needle\b/gi, 'to last st'],
    [/\bto\s+(\d+)\s+(?:sts?|stitch(?:es)?)\s+after\s+the\s+last\s+(?:[rw]s\s+)?turn\b/gi, 'to $1 sts after gap'],
    [/\bto\s+end\s+of\s+(?:the\s+)?(?:row|round|rnd)\b/gi, 'to end'],
    [/\s+tightly\b/gi, ''],
    [/\b(?:yo|yarn\s+over)\s*(?:,\s*(?:then\s+)?|\s(?:and|then)\s+)(?:(?:bind|cast)\s+off|bo)\s+(?:the\s+|that\s+)?(?:yo|yarn\s+over)\b/gi, '1 bound-off yo'],
    [/\b(?:(?:bind|cast)\s+off|bo)\s+(?:the\s+)?rem(?:aining)?\s+(?:sts?|stitch(?:es)?)\b/gi, 'BO to end'],
  ],
  fr: [
    [/\s*\(c['’]est-à-dire[^)]*\)/gi, ''],
    [/\(\s*(?:augmentation|diminution)s?\s+de\s+\d+\s*m(?:ailles?)?\.?\s*\)/gi, ''],
    [/\b(?:répétez|répéter|travaillez)\s+de\s+\*\s+à\s+\*/gi, 'rép. de * à *'],
    [new RegExp(String.raw`\bglissez\s+(\d+)\s+m(?:ailles?)?\s+(?:comme\s+)?à\s+l${Q}envers,?\s+(?:le\s+)?fil\s+tenu\s+(?:vers\s+l${Q}arrière|à\s+l${Q}arrière|derrière)`, 'gi'), 'gl. $1 m. fil derr.'],
    [new RegExp(String.raw`\bglissez\s+(\d+)\s+m(?:ailles?)?\s+(?:comme\s+)?à\s+l${Q}envers,?\s+(?:le\s+)?fil\s+tenu\s+(?:vers\s+l${Q}avant|à\s+l${Q}avant|devant)`, 'gi'), 'gl. $1 m. fil dev.'],
    [new RegExp(String.raw`\bglissez\s+(\d+)\s+m(?:ailles?)?\s+(?:comme\s+)?à\s+l${Q}envers\b`, 'gi'), 'gl. $1 m.'],
    [new RegExp(String.raw`\bjusqu${Q}à\s+ce\s+qu${Q}il\s+(?:vous\s+)?reste\s+(\d+)\s+m(?:ailles?)?(?:\s+sur\s+l${Q}aiguille(?:\s+gauche)?)?`, 'gi'), 'jusqu\'aux $1 dernières m.'],
    [new RegExp(String.raw`,?\s*il\s+vous\s+reste\s+\d+\s+m(?:ailles?)?\s+sur\s+l${Q}aiguille(?:\s+gauche)?`, 'gi'), ''],
    [new RegExp(String.raw`\bjusqu${Q}à\s+la\s+fin\s+du\s+(?:rang|tour)\b`, 'gi'), 'jusqu\'à la fin'],
    [new RegExp(String.raw`\bjusqu${Q}à\s+(\d+)\s+m(?:ailles?)?\s+après\s+le\s+dernier\s+tour\b`, 'gi'), 'jusqu\'à $1 m. après le trou'],
    [/\s+bien\s+serrée?\b/gi, ''],
    [/\b(?:1\s+)?jeté\s*(?:,\s*(?:puis\s+)?|\s(?:et|puis)\s+)(?:rabatt(?:re|ez)|rab\.)\s+(?:le|ce|1)\s+jeté/gi, '1 jeté rabattu'],
    [/\b(?:rabatt(?:re|ez)|rab\.)\s+(?:les\s+)?(?:m\.?|mailles)\s+restantes/gi, 'rab. jusqu\'à la fin'],
    [/\b(?:travaillez|tricotez)\s+(?:en\s+)?/gi, ''],
    [/\b(?:faites|puis)\s+/gi, ''],
    [/\btournez\b/gi, 'tourner'],
    [/\bplacez\b/gi, 'placer'],
    [/\b(?:glissez|glisser)\s+le\s+marqueur\b/gi, 'glisser le marqueur'],
    [/\b(?:retirez|enlevez)\s+le\s+marqueur\b/gi, 'retirer le marqueur'],
  ],
};

/** Phrases d'information sans instruction, lues sans diagnostic. */
const INFO: Record<Lang, RegExp> = {
  en: new RegExp(String.raw`^(?:(?:the\s+)?next\s+(?:row|round|rnd)\s+is\s+(?:a|the)\s+(?:rs|ws)\s+(?:row|round)`
    + String.raw`|break\s+the\s+(?:working\s+)?yarn\b.*|join\s+(?:a\s+)?new\s+yarn(?:\s+and\s+work\s+as\s+follows)?\s*:?)\.?$`, 'i'),
  fr: new RegExp(String.raw`^(?:le\s+(?:rang|tour)\s+suivant\s+est\s+(?:du|sur\s+le)\s+côté\s+(?:endroit|envers)`
    + String.raw`|cassez\s+le\s+fil\b.*|joignez\s+un\s+nouveau\s+fil(?:\s+et\s+travaillez\s+comme\s+suit)?\s*:?)\.?$`, 'i'),
};

/** « Glissez les premières 30 m de l'aiguille gauche vers l'aiguille droite (…) » : debut du rang suivant. */
export const SLIP_FIRST: Record<Lang, RegExp> = {
  en: /^slip\s+the\s+first\s+(\d+)\s+(?:sts?|stitch(?:es)?)\s+from\s+the\s+left\s+to\s+the\s+right\s+needle\b.*$/i,
  fr: /^glissez\s+les\s+(?:premières\s+(\d+)|(\d+)\s+premières)\s+m(?:ailles?)?\s+de\s+l['’]aiguille\s+gauche\s+(?:vers|sur)\s+l['’]aiguille\s+droite\b.*$/i,
};

const REPFROM = '\u0001REP';

export class Reader {
  readonly lang: Lang;
  readonly re: (typeof RE)['en'] | (typeof RE)['fr'];
  readonly diagnostics: Diagnostic[] = [];
  line = 0;
  title: string | undefined;
  notes: string[] = [];
  yarns: Record<string, Yarn> = {};
  drafts: Draft[] = [];
  joins: Join[] = [];
  started = false;
  readonly opts: ReadOptions;
  sizes: string[] | undefined;
  size: number | undefined;
  sizeLabel: string | undefined;
  heading: string | undefined;
  /** Points a mettre en tete du prochain rang (mailles glissees sans etre tricotees). */
  lead: Item[] = [];

  constructor(lang: Lang, opts: ReadOptions) {
    this.lang = lang;
    this.re = RE[lang];
    this.opts = opts;
    if (typeof opts.size === 'number') this.size = opts.size;
  }

  report(severity: Diagnostic['severity'], code: string, message: string): void {
    this.diagnostics.push({ severity, code, message, path: [], line: this.line });
  }

  draft(name: string): Draft {
    const d: Draft = { piece: { name, construction: 'flat', castOn: { n: 0 }, rows: [] }, spans: [], next: 1, written: 0,
      labels: new Map(), castOn: false, line: this.line };
    this.drafts.push(d);
    return d;
  }

  current(): Draft {
    return this.drafts[this.drafts.length - 1] ?? this.draft('');
  }

  // ----- Corps d'un rang -----

  tokens(body: string): Token[] {
    const re = new RegExp(this.re.repFrom.source, 'gi');
    const s = body.replace(re, (_m, stars: string) => ` ${REPFROM}${stars.length} `);
    const out: Token[] = [];
    let text = '';
    const flush = (): void => {
      if (text.trim() !== '') out.push({ t: 'text', s: text.trim() });
      text = '';
    };
    for (let i = 0; i < s.length; i++) {
      const c = s[i] as string;
      if (c === '*') {
        flush();
        let n = 1;
        while (s[i + 1] === '*') { n++; i++; }
        out.push({ t: 'star', n });
      } else if (c === '[' || c === '(') {
        flush();
        out.push({ t: 'open' });
      } else if (c === ']' || c === ')') {
        flush();
        out.push({ t: 'close' });
      } else if (c === ',' || c === ';') {
        flush();
        out.push({ t: 'sep' });
      } else {
        text += c;
      }
    }
    flush();
    return out;
  }

  /** Nombre de passages d'une repetition : « 3 times », « 3 more times », « encore 2 fois »… */
  times(k: string): { times?: number; until?: number; before?: Before } | undefined {
    const u = readUntilTail(k, this.lang);
    if (u !== undefined) return { until: u };
    const b = readBeforeTail(k, this.lang);
    if (b !== undefined) return b;
    const more = this.lang === 'en'
      ? /^(?:(\w+) more times?|(\w+) times? more|(once|twice) more)$/.exec(k)
      : /^(?:encore (\w+) fois|(\w+) fois de plus)$/.exec(k);
    if (more) {
      const n = readNumber((more[1] ?? more[2] ?? more[3]) as string);
      return n === undefined ? undefined : { times: n + 1 };
    }
    const total = this.lang === 'en' ? /^(?:(?:a total of )?(\w+) times?|x ?(\d+)|(once|twice))$/.exec(k)
      : /^(?:(\w+) fois(?: en tout)?|x ?(\d+))$/.exec(k);
    if (total) {
      const n = readNumber((total[1] ?? total[2] ?? total[3]) as string);
      return n === undefined ? undefined : { times: n };
    }
    return undefined;
  }

  applyTimes(rep: ItemRepeat, tail: { times?: number; until?: number; before?: Before }): Item {
    if (tail.until !== undefined) {
      return tail.before ? { rep: rep.rep, until: tail.until, before: tail.before } : { rep: rep.rep, until: tail.until };
    }
    const times = tail.times ?? 1;
    const only = rep.rep[0];
    if (rep.rep.length === 1 && only !== undefined && !('rep' in only) && only.until === undefined) {
      return { ...only, n: (only.n ?? 1) * times };
    }
    return { rep: rep.rep, times };
  }

  /** Une expression : point, point « jusqu'a », point en n fois, fil. */
  phrase(raw: string): Item | undefined {
    let s = raw.trim().replace(/\.$/, '');
    let yarn: string | undefined;
    const y = this.re.yarnSuffix.exec(s);
    if (y) {
      yarn = y[1];
      s = s.slice(0, y.index);
    }
    const withYarn = (it: Item): Item => (yarn !== undefined && !('rep' in it) ? { ...it, yarn } : it);
    // « toutes les m. a l'end. »
    if (this.lang === 'fr') {
      const all = /^(?:tricoter )?(?:toutes les m(?:ailles)?|tout) (a l'end(?:roit)?|a l'env(?:ers)?|end(?:roit)?|env(?:ers)?)$/
        .exec(key(s));
      if (all) return withYarn({ st: /env/.test(all[1] as string) ? 'p' : 'k', until: 0 });
    }
    if (this.lang === 'fr') s = s.replace(/^(?:tricoter|terminer (?:le r(?:an)?g )?par)\s+/i, '');
    const u = this.re.until.exec(s);
    if (u) {
      const st = readUntilName(u[1] as string, this.lang);
      const tail = readUntilTail(key(u[2] as string), this.lang);
      if (st !== undefined && tail !== undefined) return withYarn({ st, until: tail });
      const b = readBeforeTail(key(u[2] as string), this.lang);
      if (st !== undefined && b !== undefined) return withYarn({ st, ...b });
    }
    let mult = 1;
    const pre = this.lang === 'fr' ? /^(\w+) (?:fois|x) (.+)$/.exec(s) : null;
    if (pre && readNumber((pre[1] as string).toLowerCase()) !== undefined) {
      mult = readNumber((pre[1] as string).toLowerCase()) as number;
      s = pre[2] as string;
    }
    const t = this.re.timesSuffix.exec(s);
    const direct = readStitch(s, this.lang);
    if (!direct && t) {
      const n = readNumber(((t[2] ?? t[3] ?? t[4]) as string).toLowerCase());
      if (n !== undefined) {
        mult = n;
        s = t[1] as string;
      }
    }
    const st = direct ?? readStitch(s, this.lang);
    if (!st) return undefined;
    const n = st.n * mult;
    const it: Item = n === 1 ? { st: st.st } : { st: st.st, n };
    return withYarn(it);
  }

  /** Suite de points jusqu'a la fin ou jusqu'au crochet fermant. */
  seq(tokens: Token[], pos: { i: number }, inner: boolean, out: { turn: boolean }): Item[] {
    const items: Item[] = [];
    const marks: { n: number; at: number }[] = [];
    let pending: { rep: ItemRepeat; at: number; n: number } | undefined;
    const closePending = (): void => {
      if (!pending) return;
      this.report('error', 'repeat-tail', 'répétition entre astérisques sans nombre de fois ni « jusqu\'à »');
      items[pending.at] = this.applyTimes(pending.rep, { times: 1 });
      pending = undefined;
    };
    while (pos.i < tokens.length) {
      const tok = tokens[pos.i++] as Token;
      if (tok.t === 'sep') continue;
      if (tok.t === 'close') {
        if (inner) break;
        this.report('error', 'bracket', 'crochet ou parenthèse fermant sans ouvrant');
        continue;
      }
      if (tok.t === 'star') {
        const top = marks[marks.length - 1];
        if (top && top.n === tok.n) {
          closePending();
          marks.pop();
          const rep: ItemRepeat = { rep: items.splice(top.at), times: 1 };
          pending = { rep, at: items.length, n: tok.n };
          items.push(rep);
        } else {
          marks.push({ n: tok.n, at: items.length });
        }
        continue;
      }
      if (tok.t === 'open') {
        closePending();
        const body = this.seq(tokens, pos, true, out);
        const next = tokens[pos.i];
        const tail = next?.t === 'text' ? this.times(key(next.s)) : undefined;
        if (tail) pos.i++;
        else this.report('error', 'bracket-tail', 'groupe entre crochets sans nombre de fois');
        items.push(this.applyTimes({ rep: body, times: 1 }, tail ?? { times: 1 }));
        continue;
      }
      // texte
      const s = tok.s;
      if (s.startsWith(REPFROM)) {
        const n = Number(/^\u0001REP(\d+)/.exec(s)?.[1]);
        const tail = this.times(key(s.replace(/^\u0001REP\d+/, '')));
        if (!tail) this.report('error', 'repeat-tail', `fin de répétition non comprise : « ${s.replace(/^\u0001REP\d+/, '').trim()} »`);
        if (pending && pending.n === n) {
          items[pending.at] = this.applyTimes(pending.rep, tail ?? { times: 1 });
          pending = undefined;
          continue;
        }
        const k = marks.map((m) => m.n).lastIndexOf(n);
        if (k < 0) {
          this.report('error', 'repeat-mark', `« rép. » sans astérisque ${'*'.repeat(n)} ouvrant`);
          continue;
        }
        const m = marks[k] as { n: number; at: number };
        marks.splice(k);
        items.push(this.applyTimes({ rep: items.splice(m.at), times: 1 }, tail ?? { times: 1 }));
        continue;
      }
      if (pending) {
        const tail = this.times(key(s));
        if (tail) {
          items[pending.at] = this.applyTimes(pending.rep, tail);
          pending = undefined;
          continue;
        }
        closePending();
      }
      if (this.re.turn.test(s.replace(/\.$/, '').trim())) {
        out.turn = true;
        if (/w/i.test(s) && this.lang === 'en') {
          this.report('warning', 'wrap', 'enroulement (w&t) non représenté : on tourne simplement');
        }
        continue;
      }
      if (this.lang === 'fr') {
        const pre = /^(\w+) fois$/.exec(key(s));
        const nextTok = tokens[pos.i];
        if (pre && nextTok?.t === 'open' && readNumber(pre[1] as string) !== undefined) {
          pos.i++;
          const body = this.seq(tokens, pos, true, out);
          items.push(this.applyTimes({ rep: body, times: 1 }, { times: readNumber(pre[1] as string) as number }));
          continue;
        }
      }
      const it = this.phrase(s);
      if (it) items.push(it);
      else this.report('error', 'unknown-phrase', `« ${s} » non compris`);
    }
    closePending();
    for (const m of marks) this.report('error', 'repeat-mark', `astérisque ${'*'.repeat(m.n)} sans « rép. »`);
    return items;
  }

  /**
   * Phrases qui suivent les instructions d'un rang : « Turn. », « 84 sts. », « 2 sts decreased. » ; les autres
   * sont signalees et laissees.
   */
  sentences(text: string): { body: string; turn: boolean; count?: number } {
    const cut = this.lang === 'en' ? /\.\s+(?=[A-Z0-9(])/ : /\.\s+(?=[A-ZÀ-Ý(])/;
    const parts = text.split(cut);
    const out: { body: string; turn: boolean; count?: number } = { body: parts[0] ?? '', turn: false };
    for (const raw of parts.slice(1)) {
      const p = raw.trim().replace(/\.$/, '');
      const c = /^\(?(\d+)\s*(?:sts?|stitches|m|mailles)(?:\s+(?:remain|rem|restantes))?\)?$/i.exec(p);
      if (this.re.turn.test(p) || /^(?:tournez|tourner)$/i.test(p)) out.turn = true;
      else if (INFO[this.lang].test(p)) {
        // « Next row is a RS row. » : sans instruction
      }
      else if (c) out.count = Number(c[1]);
      else if (/^\(?\d+\s*(?:sts?|stitches|m|mailles)\s+(?:decreased|increased|dec|inc|diminuées|augmentées)\)?$/i.test(p)) {
        // variation du nombre de mailles : le controle des comptes la retrouve
      } else this.report('warning', 'sentence', `phrase laissée : « ${p} »`);
    }
    return out;
  }

  body(text: string): { items: Item[]; turn: boolean; count?: number } {
    let s = text.trim();
    for (const [re, to] of LONG[this.lang]) s = s.replace(re, to);
    s = s.replace(
      /\(\s*\d+\s*(?:sts?|stitches|m\.?|mailles)\s+(?:decreased|increased|dec|inc|diminuées|augmentées)\s*\)/gi, '');
    let count: number | undefined;
    const c = this.re.count.exec(s);
    if (c) {
      count = Number(c[1] ?? c[2]);
      s = s.slice(0, c.index);
    }
    const sent = this.sentences(s.trim());
    s = sent.body.trim();
    if (this.lang === 'en') {
      s = s.replace(/\bsl\s*1\s*,\s*k\s*1\s*,\s*psso\b/gi, 'skp').replace(/\bsl\s*1\s*,\s*k2tog\s*,\s*psso\b/gi, 'sk2p')
        .replace(/\bsl\s*2\s*,\s*k\s*1\s*,\s*p2sso\b/gi, 's2kp');
    }
    s = s.trim();
    const out = { turn: sent.turn };
    if (count === undefined && sent.count !== undefined) count = sent.count;
    const tokens = this.tokens(s);
    // Rang d'un seul verbe sans nombre (« Knit. », « Rang 2 : envers. ») : tout le rang.
    const only = tokens[0];
    if (tokens.length === 1 && only?.t === 'text' && !/\d/.test(only.s)) {
      const st = readUntilName(only.s.replace(/\.$/, ''), this.lang);
      if (st !== undefined && st !== 'bo') return this.withCount({ items: [{ st, until: 0 }], turn: out.turn }, count);
    }
    const items = this.seq(tokens, { i: 0 }, false, out);
    return this.withCount({ items, turn: out.turn }, count);
  }

  withCount(b: { items: Item[]; turn: boolean }, count: number | undefined): { items: Item[]; turn: boolean; count?: number } {
    return count === undefined ? b : { ...b, count };
  }

  // ----- Tailles -----

  sizeLine(text: string): void {
    this.setSizes(sizeLabels(text));
  }

  setSizes(labels: string[]): void {
    this.sizes = labels;
    const want = this.opts.size;
    let i = 0;
    if (typeof want === 'number') i = want;
    else if (typeof want === 'string') i = labels.findIndex((l) => key(l) === key(want));
    else if (labels.length > 1) {
      this.report('warning', 'size-default', `taille « ${labels[0] ?? ''} » retenue (${labels.length} tailles : ${labels.join(', ')})`);
    }
    if (i < 0 || i >= labels.length) {
      this.report('error', 'size', `taille « ${String(want)} » absente (${labels.join(', ')})`);
      i = 0;
    }
    this.size = i;
    if (labels[i] !== undefined) this.sizeLabel = labels[i];
  }

  /** Remplace les nombres donnes par taille par celui de la taille retenue. */
  resolve(s: string): string {
    if (this.size === undefined || (this.sizes !== undefined && this.sizes.length <= 1 && this.opts.size === undefined)) return s;
    const i = this.size;
    let missing = false;
    const pick = (list: string[] | undefined): string => {
      const v = list?.[i];
      if (v === undefined) {
        missing = true;
        return list?.[0] ?? '';
      }
      return v;
    };
    const space = (m: string): string => (/\s$/.test(m) ? ' ' : '');
    const n = this.sizes?.length;
    if (n !== undefined && n >= 3) s = s.replace(alternating(n), (...m: string[]) => m[i + 1] ?? '');
    const out = s.replace(SIZED, (m, first: string | undefined, groups: string) => {
      const g = groupValues(groups);
      const one = g.length === 1 ? g[0] : undefined;
      // « 86 (94-102) » : premiere taille avant la parenthese ; sinon une valeur par taille dans chaque groupe,
      // un groupe par variante (« (40, 48)(32, 40) »), le nombre qui precede etant etranger aux tailles.
      if (first !== undefined && one && (n === undefined || one.length === n - 1)) return pick([first, ...one]) + space(m);
      return (first !== undefined ? `${first} ` : '') + pick(g[this.opts.variant ?? 0] ?? g[0]) + space(m);
    });
    if (missing) this.report('warning', 'size-missing', `pas de valeur pour la taille ${i + 1} : « ${s} »`);
    return out;
  }

  // ----- Lignes -----

  label(prefix: string | undefined, id: string): string {
    return key(`${prefix ?? ''} ${id}`);
  }

  ids(a: string, b: string | undefined): string[] {
    if (b === undefined) return [a];
    if (/^\d+$/.test(a) && /^\d+$/.test(b)) {
      return Array.from({ length: Math.max(0, Number(b) - Number(a) + 1) }, (_, k) => String(Number(a) + k));
    }
    if (/^[a-z]$/i.test(a) && /^[a-z]$/i.test(b)) {
      const c = a.toLowerCase().charCodeAt(0);
      return Array.from({ length: Math.max(0, b.toLowerCase().charCodeAt(0) - c + 1) }, (_, k) => String.fromCharCode(c + k));
    }
    return [a, b];
  }

  sideOf(s: string | undefined): Side | undefined {
    if (s === undefined) return undefined;
    return /^(rs|right|end)/i.test(s) ? 'RS' : 'WS';
  }

  /**
   * Ajoute un rang ou une plage de rangs identiques. `ids` : numeros ou etiquettes (rang nomme si `prefix`) ;
   * vide : rang sans numero (« Next row », « K 1 round »), `n` fois.
   */
  addRows(word: string, prefix: string | undefined, ids: string[], n: number, side: Side | undefined,
    yarn: string | undefined, body: { items: Item[]; turn: boolean; count?: number }): void {
    const d = this.current();
    if (/^(rnds?|rounds?|tours?|trs?)$/i.test(word) && d.piece.construction === 'flat') {
      if (d.spans.length > 0) this.report('warning', 'construction', 'tours après des rangs : pièce lue en rond');
      d.piece.construction = 'round';
    }
    const numbered = prefix === undefined && ids.length > 0 && ids.every((x) => /^\d+$/.test(x));
    if (numbered) {
      const a = Number(ids[0]);
      if (a !== d.next && a !== d.written + 1) {
        if (a === 1) d.labels.clear(); // nouvelle partie, numerotee depuis 1
        else this.report('warning', 'row-number', `rang ${a} lu, rang ${d.next} attendu`);
      }
    }
    const count = ids.length > 0 ? ids.length : n;
    if (count < 1) {
      this.report('error', 'row-range', 'plage de rangs vide ou à l\'envers');
      return;
    }
    const row: Row = { row: this.lead.length > 0 ? [...this.lead, ...body.items] : body.items };
    this.lead = [];
    if (side !== undefined && count === 1) row.side = side;
    if (body.turn) row.turn = true;
    if (body.count !== undefined) row.count = body.count;
    if (yarn !== undefined) row.yarn = yarn;
    if (this.heading !== undefined) {
      row.note = this.heading;
      this.heading = undefined;
    }
    if ((numbered ? ids[0] === '1' : ids.length === 0) && side === 'WS' && d.piece.construction === 'flat' && d.spans.length === 0) {
      d.piece.firstSide = 'WS';
    }
    const labels = ids.map((x) => this.label(prefix, x));
    for (const l of labels) d.labels.set(l, row);
    const span: Span = { block: count === 1 ? row : { repeat: [row], times: count } };
    if (labels.length > 0) {
      span.firstLabel = labels[0] as string;
      span.lastLabel = labels[labels.length - 1] as string;
    }
    d.spans.push(span);
    d.next = numbered ? Number(ids[ids.length - 1]) + 1 : d.next + count;
    if (numbered) d.written = Number(ids[ids.length - 1]);
  }

  rowLine(m: RegExpExecArray): void {
    const prefix = m[1]?.trim();
    const ids = this.ids(m[3] as string, m[4]);
    const copy = (this.lang === 'en'
      ? /^(?:work\s+)?(?:as|same as)\s+(?:for\s+)?(?:row|rnd|round)\s+(\w+)\.?$/i
      : /^(?:travaillez\s+|tricotez\s+)?comme\s+(?:le|au)\s+(?:rang|rg|tour)\s+(\w+)\.?$/i).exec((m[7] as string).trim());
    let body: { items: Item[]; turn: boolean; count?: number };
    const from = copy ? this.current().labels.get(this.label(undefined, copy[1] as string)) : undefined;
    if (copy && from) {
      body = { items: structuredClone(from.row), turn: from.turn === true };
    } else {
      if (copy) this.report('error', 'repeat-rows', `rang « ${copy[1] as string} » introuvable`);
      body = this.body(m[7] as string);
    }
    this.addRows(m[2] as string, prefix === '' ? undefined : prefix, ids, 0, this.sideOf(m[5]), m[6] ?? (from && this.copiedYarn(from)), body);
  }

  /** Fil d'un rang ecrit « comme le rang 1 » : celui de la piece, sauf dans un patron publie. */
  copiedYarn(_row: Row): string | undefined {
    return undefined;
  }

  nextLine(m: RegExpExecArray): void {
    this.addRows(m[1] as string, undefined, [], 1, this.sideOf(m[2]), m[3], this.body(m[4] as string));
  }

  plainLine(m: RegExpExecArray): void {
    const en = this.lang === 'en';
    const n = readNumber(((en ? m[2] : m[1]) as string).toLowerCase());
    const verb = en ? (m[1] as string) : m[3];
    if (n === undefined || verb === undefined) {
      this.report('error', 'plain-rows', 'nombre de rangs ou point non compris (point à préciser : endroit, envers)');
      return;
    }
    const st = /^(k|knit|end)/i.test(verb) ? 'k' : 'p';
    const body: { items: Item[]; turn: boolean; count?: number } = { items: [{ st, until: 0 }], turn: false };
    if (!en && m[4] !== undefined) body.count = Number(m[4]);
    this.addRows((en ? m[3] : m[2]) as string, undefined, [], n, undefined, undefined, body);
  }

  /** Dernier rang tricote, sorti de la plage de rangs identiques dont il fait partie. */
  lastAlone(): Row | undefined {
    const { spans } = this.current();
    const last = spans[spans.length - 1];
    if (!last) return undefined;
    if (!isRepeat(last.block)) return last.block;
    const { repeat, times } = last.block;
    const only = repeat[0];
    if (repeat.length !== 1 || !only || isRepeat(only)) return undefined;
    const row = structuredClone(only);
    const { lastLabel, ...before } = last;
    spans.splice(-1, 1, ...(times > 1 ? [{ ...before, block: times > 2 ? { repeat, times: times - 1 } : only }] : []), { block: row, ...(lastLabel === undefined ? {} : { lastLabel }) });
    return row;
  }

  static unfolded(blocks: readonly RowBlock[]): number {
    return blocks.reduce((s, b) => s + (isRepeat(b) ? b.times * Reader.unfolded(b.repeat) : 1), 0);
  }

  /**
   * Repetitions a ajouter pour atteindre une longueur (« until the work measures 25 cm ») ; ici, jamais connu.
   * `unit` : rangs d'une repetition ; `done` : rangs de ce motif deja tricotes.
   */
  untilMeasure(_text: string, _unit: number, _done: number): number | undefined {
    return undefined;
  }

  repLine(m: RegExpExecArray): void {
    const d = this.current();
    const prefix = m[1]?.trim() || undefined;
    // Explications entre parentheses et phrases suivantes laissees ; « : 15 fois en tout » → « 15 fois ».
    let tailText = (m[5] as string).replace(/\s*\([^)]*\)/g, '').split(/\.\s+/)[0] as string;
    const total = /\b(?:a total of|en tout)\b/i.test(tailText) || /^(?:work|travaill|tricot)/i.test(m[0]);
    tailText = tailText.replace(/^:\s*/, '').replace(/\s+en tout\b/i, '').replace(/^another\s+/i, '').trim();
    // « …, until 60 sts rem » : compte apres les repetitions, non garde
    tailText = tailText.replace(/,?\s*(?:until\s+)?\d+\s+(?:sts?|stitches)\s+rem(?:ain)?(?:ing)?\.?$/i, '').trim();
    const labels = this.ids(m[3] as string, m[4]).map((x) => this.label(prefix, x));
    const first = labels[0] as string;
    const last = labels[labels.length - 1] as string;
    let k = d.spans.length - 1;
    while (k >= 0 && d.spans[k]?.firstLabel !== first) k--;
    const end = d.spans[d.spans.length - 1];
    const before = k >= 0 && (end?.lastLabel === last || end?.reached === last); // ces rangs viennent juste avant
    let tail: { times?: number } | undefined;
    if (/\buntil\b|jusqu/i.test(tailText)) {
      const more = this.untilMeasure(m[5] as string, labels.length, before ? Reader.unfolded(d.spans.slice(k).map((g) => g.block)) : 0);
      if (more === undefined) {
        this.report('error', 'measure', `répétition jusqu'à une condition non lue : « ${m[5] as string} » (nombre de fois à donner)`);
        return;
      }
      tail = { times: more + 1 };
    } else tail = this.times(key(tailText));
    if (!tail || tail.times === undefined) {
      this.report('error', 'repeat-rows', `répétition de rangs non comprise : « ${m[5] as string} »`);
      return;
    }
    if (!total && !/more|plus|encore|another|until|jusqu/i.test(m[5] as string)) {
      this.report('warning', 'ambiguous-times', this.lang === 'en'
        ? `« ${m[5] as string} » lu comme ${tail.times} fois en tout (« more times » : en plus)`
        : `« ${m[5] as string} » lu comme ${tail.times} fois en tout (« encore n fois » : en plus)`);
    }
    const more = tail.times - 1;
    if (before) {
      const group = d.spans.splice(k);
      const blocks = group.map((g) => g.block);
      d.next += Reader.unfolded(blocks) * more;
      d.spans.push({ block: { repeat: blocks, times: more + 1 }, firstLabel: first, lastLabel: last, reached: this.label(prefix, String(d.next - 1)) });
      return;
    }
    // Rangs ecrits plus haut : on en tricote de nouveau une copie.
    const rows = labels.map((l) => d.labels.get(l));
    if (rows.some((r) => r === undefined)) {
      this.report('error', 'repeat-rows', `rangs « ${labels.join(', ')} » introuvables`);
      return;
    }
    if (more < 1) return;
    const copies = rows.map((r) => structuredClone(r) as Row);
    const only = copies[0];
    d.spans.push({ block: copies.length === 1 && more === 1 && only ? only : { repeat: copies, times: more } });
    d.next += copies.length * more;
  }

  /** Piece qui commence : celle de la derniere section, ou une nouvelle si elle est deja montee. */
  begin(): Draft {
    let d = this.current();
    if (d.castOn) d = this.draft('');
    // Piece sans nom : titre de la section ou elle est montee (« Dos », « Épaule droite »).
    if (d.piece.name === '' && this.heading !== undefined) {
      const base = this.heading;
      let name = base;
      for (let k = 2; this.drafts.some((x) => x.piece.name === name); k++) name = `${base} ${k}`;
      d.piece.name = name;
      this.heading = undefined;
    }
    d.castOn = true;
    return d;
  }

  /** « 8 m. sous le fil de recuperation de « pied » ; 1 m. relevee. » */
  sources(text: string): Source[] {
    return splitSources(text).flatMap((x) => {
      const s = readSource(x.replace(/\.$/, ''), this.lang);
      if (!s) this.report('error', 'unknown-source', `mailles à prendre non comprises : « ${x} »`);
      return s ? [s] : [];
    });
  }

  /** Depart sur une autre piece, tricot coupe, assemblage ; faux si la ligne n'en est pas un. */
  assemblyLine(s: string): boolean {
    const fr = this.lang === 'fr';
    const m = (fr ? /^départ(\s+en\s+(?:rond|i-cord))?\s*:\s*(.*)$/i : /^start(\s+(?:in\s+the\s+(?:round|rnd)|as\s+i-cord))?\s*:\s*(.*)$/i).exec(s);
    if (m) {
      const start = this.sources(m[2] as string);
      const d = this.begin();
      if (m[1]) d.piece.construction = 'round';
      if (/i-cord/i.test(m[1] ?? '')) d.piece.cord = true;
      delete d.piece.castOn;
      d.piece.start = start;
      return true;
    }
    const beside = (fr ? /^à\s+côté\s*:\s*(.*)$/i : /^beside\s*:\s*(.*)$/i).exec(s);
    if (beside) {
      this.current().piece.beside = this.sources(beside[1] as string);
      return true;
    }
    if (fr ? /^tricot\s+coupé\s+au\s+début\s+du\s+tour\.?$/i.test(s) : /^steek\s+cut\s+at\s+(?:the\s+)?start\s+of\s+(?:the\s+)?(?:round|rnd)\.?$/i.test(s)) {
      this.current().piece.cut = true;
      return true;
    }
    if (fr ? /^couleurs\s+en\s+intarsia\s*(?::.*|\.)?$/i.test(s) : /^colou?rs\s+worked\s+in\s+intarsia\s*(?::.*|\.)?$/i.test(s)) {
      this.current().piece.intarsia = true;
      return true;
    }
    const on = (fr ? /^bord\s+replié\s*:/i : /^folded\s+hem\s*:/i).test(s) ? 'hem' : (fr ? /^ouvrage\s+retourné\s*:/i : /^work\s+turned\s+inside\s+out\s*:/i).test(s) ? 'reversed' : undefined;
    const row = on && this.lastAlone();
    if (on && row) {
      row[on] = true;
      return true;
    }
    const double = (fr ? /^tricot\s+double\s+avec\s+([A-Za-z0-9]+)\s*(?::.*|\.)?$/i : /^double\s+knitting\s+with\s+([A-Za-z0-9]+)\s*(?::.*|\.)?$/i).exec(s);
    if (double) {
      this.current().piece.double = double[1] as string;
      return true;
    }
    const j = readJoinHead(s, this.lang);
    if (!j) return false;
    const [a, b, ...more] = this.sources(j.rest);
    if (a && b && more.length === 0 && isEdge(a) && isEdge(b)) this.joins.push({ join: j.join, a, b });
    else this.report('error', 'join', `assemblage : deux bords attendus, séparés par « ; » : « ${s} »`);
    return true;
  }

  castOnLine(m: RegExpExecArray): void {
    const d = this.begin();
    const cast: NonNullable<Piece['castOn']> = { n: Number(m[1]) };
    d.piece.castOn = cast;
    const rest = m[2] as string;
    const y = (this.lang === 'en' ? /\b(?:in|with)\s+(?:yarn\s+)?([A-Z][A-Za-z0-9]*)\b/ : /\ben\s+([A-Z][A-Za-z0-9]*)\b/)
      .exec(rest);
    if (y) cast.yarn = y[1] as string;
    const meth = /\((?![^)]*\d\s*(?:mm|cm|in|"|”))([^)]*)\)/.exec(rest) ?? (this.lang === 'en' ? /\busing (?:the )?(.+?)(?: method)?(?:\s*cast[- ]on)?\s*(?:,|\.|$| and)/i
      : /\bavec (?:le |un )?(montage .+?)\s*(?:,|\.|$| et)/i).exec(rest);
    if (meth) cast.method = (meth[1] as string).trim();
    if (/,\s*(?:en|as)\s+i-cord\.?$/i.test(rest)) {
      d.piece.construction = 'round';
      d.piece.cord = true;
    } else if (this.re.join.test(rest)) d.piece.construction = 'round';
  }

  boAllLine(): void {
    const d = this.current();
    d.spans.push({ block: { row: [{ st: 'bo', until: 0 }] } });
    d.next++;
  }

  lineOf(raw: string): void {
    // Une ligne peut enchainer des phrases de repetition : « Repeat Rows 1 and 2 9 more times. Repeat Row 1 once more. »
    const parts = raw.trim().split(/(?<=\.)\s+(?=(?:rep(?:eat)?|r[ée]p[ée]ter)\b)/i);
    if (parts.length > 1) {
      for (const p of parts) this.lineOf(p);
      return;
    }
    let s = raw.trim();
    if (s === '') return;
    let m: RegExpExecArray | null;
    if ((m = this.re.size.exec(s))) {
      this.sizeLine(m[1] as string);
      return;
    }
    s = this.resolve(s);
    // Phrases d'information (« Next row is a RS row. ») retirees de la ligne
    s = s.split(/(?<=\.)\s+/).filter((x) => !INFO[this.lang].test(x)).join(' ');
    if (s === '') return;
    if ((m = SLIP_FIRST[this.lang].exec(s))) {
      this.lead.push({ st: 'sl', n: Number(m[1] ?? m[2]) });
      return;
    }
    // « 1er rg », « 3ème rang » → « rg 1 », « rang 3 »
    if (this.lang === 'fr') s = s.replace(/^(\d+)\s*(?:er|re|ère|e|ème)\s+(rangs?|rgs?|tours?|tr)\b/i, '$2 $1');
    if ((m = /^#\s+(.+)$/.exec(s))) {
      if (this.title !== undefined) this.report('warning', 'title', 'second titre ignoré');
      else this.title = (m[1] as string).trim();
      return;
    }
    if ((m = /^###\s+(.+)$/.exec(s))) {
      this.heading = (m[1] as string).trim();
      return;
    }
    if ((m = /^##\s*(.*)$/.exec(s))) {
      this.started = true;
      const d = this.drafts[this.drafts.length - 1];
      if (d && !d.castOn && d.spans.length === 0 && d.piece.name === '') d.piece.name = (m[1] as string).trim();
      else this.draft((m[1] as string).trim());
      return;
    }
    if (this.assemblyLine(s)) {
      this.started = true;
      return;
    }
    if ((m = this.re.mainYarn.exec(s))) {
      this.started = true;
      this.current().piece.yarn = m[1] as string;
      return;
    }
    if ((m = this.re.yarn.exec(s))) {
      this.started = true;
      const y: Yarn = { color: (m[3] as string).toLowerCase() };
      if (m[2] !== undefined && m[2] !== '') y.name = m[2];
      this.yarns[m[1] as string] = y;
      return;
    }
    if ((m = this.re.castOn.exec(s))) {
      this.started = true;
      this.castOnLine(m);
      return;
    }
    if (this.re.joinLine.test(s)) {
      this.current().piece.construction = 'round';
      return;
    }
    if ((m = this.re.rep.exec(s))) {
      this.started = true;
      this.repLine(m);
      return;
    }
    if (this.re.boAll.test(s)) {
      this.started = true;
      this.boAllLine();
      return;
    }
    if ((m = this.re.next.exec(s))) {
      this.started = true;
      this.nextLine(m);
      return;
    }
    if ((m = this.re.plain.exec(s))) {
      this.started = true;
      this.plainLine(m);
      return;
    }
    if ((m = this.re.row.exec(s))) {
      this.started = true;
      this.rowLine(m);
      return;
    }
    if ((m = this.re.castOnLoose.exec(s))) {
      this.started = true;
      const prefix = m[1] as string;
      this.castOnLine([m[0], m[2], m[3]] as unknown as RegExpExecArray);
      const meth = /\busing (?:the |a |an |your )?(.+?)\s*cast[- ]on\b/i.exec(prefix);
      const d = this.current();
      if (meth && d.piece.castOn && d.piece.castOn.method === undefined) d.piece.castOn.method = (meth[1] as string).trim();
      return;
    }
    const heading = /^[A-ZÀ-Ý][\p{L} &'’-]{0,40}$/u.test(s) && s.split(/\s+/).length <= 4;
    if (!this.started && this.title !== undefined) {
      this.notes.push(raw.trim());
      if (heading) this.heading = s;
      return;
    }
    if (heading) {
      this.heading = s; // titre de section : nom de la piece montee ensuite, ou note du rang suivant
      return;
    }
    if (MEASURE.test(s)) {
      this.report('error', 'measure', `mesure non lue (nombre de rangs à donner) : « ${s} »`);
      return;
    }
    if (/:\s*$/.test(s)) {
      this.report('warning', 'intro', `texte d'introduction laissé : « ${s} »`);
      return;
    }
    this.report('error', 'unparsed-line', `ligne non comprise : « ${s} »`);
  }

  /** Fin de la lecture, avant l'assemblage du patron. */
  finish(): void {}

  read(text: string): TextResult {
    for (const [n, line] of joinLines(text)) {
      this.line = n;
      this.lineOf(line);
    }
    if (this.title === undefined) {
      this.line = 1;
      this.report('error', 'missing-title', 'titre manquant (« # Titre »)');
    }
    this.finish();
    for (const d of this.drafts) {
      if (!d.castOn) {
        this.diagnostics.push({ severity: 'error', code: 'missing-cast-on', message: 'montage manquant', path: [],
          line: d.line, piece: d.piece.name });
      }
      d.piece.rows = d.spans.map((s) => s.block);
    }
    // Cles dans l'ordre du format natif : titre, notes, fils, pieces.
    const p: Record<string, unknown> = { format: FORMAT, version: VERSION, title: this.title ?? '' };
    if (this.sizeLabel !== undefined) p['size'] = this.sizeLabel;
    if (this.notes.length > 0) p['notes'] = this.notes.join('\n');
    if (Object.keys(this.yarns).length > 0) p['yarns'] = this.yarns;
    p['pieces'] = this.drafts.map((d) => d.piece);
    if (this.joins.length > 0) p['joins'] = this.joins;
    const v = parsePattern(p);
    const r: TextResult = { diagnostics: [...this.diagnostics, ...v.diagnostics] };
    if (v.pattern) r.pattern = v.pattern;
    if (this.sizes !== undefined) r.sizes = this.sizes;
    return r;
  }
}

/** Lit un patron ecrit en francais ou en anglais, dans une taille (`opts.size`). */
export function readText(text: string, lang: Lang, opts: ReadOptions = {}): TextResult {
  return new Reader(lang, opts).read(text);
}

/** Langue probable d'un patron ecrit. */
export function detectLanguage(text: string): Lang {
  const fr = (text.match(/\b(rang|tour|monter|m\.|end\.|env\.|jusqu)/gi) ?? []).length;
  const en = (text.match(/\b(row|rnd|co|k\d|p\d|sts|rep)\b/gi) ?? []).length;
  return fr > en ? 'fr' : 'en';
}
