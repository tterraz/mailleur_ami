// Patron ouvert dans l'application : source lue (JSON natif ou texte), tricot et diagramme de chaque piece. Sans
// dependance a l'affichage.

import { layoutChart } from '../chart/index.ts';
import type { Chart } from '../chart/index.ts';
import { dyeYarns } from '../edit/create.ts';
import { assemble, readPattern } from '../model/index.ts';
import type { Assembly, Diagnostic, Fabric, Pattern } from '../model/index.ts';
import { STANDS } from '../render/index.ts';
import type { Stand } from '../render/index.ts';
import { colourNote, detectLanguage, readProse, readText, withSymbols } from '../text/index.ts';
import type { AskedLength, Choice, Lang, Phrase, Skipped, Translated } from '../text/index.ts';

/** Type d'ouvrage choisi par l'utilisateur ; `pieces` : montre piece par piece. */
export type Wear = Stand | 'pieces';
export const WEARS: readonly Wear[] = [...STANDS, 'pieces'];

export interface PatternDocument {
  /** Ouvrage dont c'est le patron, dans « Mes ouvrages » : empreinte de la source, sauf pour un ouvrage commence dans l'application. */
  id: string;
  /** Nom du fichier, sans extension. */
  name: string;
  /** Texte du fichier ouvert. */
  source: string;
  kind: 'json' | 'text';
  /** Langue d'un patron ecrit ; francais pour un patron JSON. */
  lang: Lang;
  /** Tailles proposees par un patron ecrit, et rang de la taille lue. */
  sizes: string[];
  size: number;
  /** Grosseurs de fil proposees, et rang de celle lue. */
  variants: string[];
  variant: number;
  /** Autres facons de faire proposees, et celle retenue pour chacune (0 : le texte principal). */
  choices: Choice[];
  ways: readonly number[];
  /** Longueurs que le patron laisse au choix, et celles que l'utilisateur a donnees, en cm, par ligne. */
  asked: AskedLength[];
  lengths: Readonly<Record<number, number>>;
  /** Absent si la source est illisible. */
  pattern?: Pattern;
  /** Une entree par piece du patron. */
  fabrics: Fabric[];
  charts: Chart[];
  /** Diagnostics de la lecture. */
  reading: Diagnostic[];
  /** Lecture puis controle des comptes de chaque piece. */
  diagnostics: Diagnostic[];
  /** Patron tire d'un PDF : page de chaque ligne de `source`. */
  pages?: number[];
  /** Patron publie : phrases laissees de cote, phrases traduites, rangs pour 10 cm qui convertissent les longueurs. */
  skipped?: Skipped[];
  translated?: Translated[];
  rowsPer10?: number;
  /** Rangs pour 10 cm donnes par l'utilisateur, a la place de l'echantillon. */
  gauge?: number;
  /** Teintes choisies par l'utilisateur, par nom de fil ; elles restent quand le patron est relu. */
  dyes?: Record<string, string>;
  /** Types d'ouvrage choisis a la place de ceux devines, par nom de la premiere piece de l'ouvrage ; ils restent aussi. */
  wears?: Record<string, Wear>;
  /** Vrai si le patron a ete modifie depuis l'ouverture : il differe de `source`. */
  edited: boolean;
  /** Commence dans l'application par l'utilisateur, et non lu dans un fichier (`originOf`). */
  own?: true;
}

export interface OpenOptions {
  /** Absent : l'empreinte de la source, si bien qu'un fichier rouvert retrouve son ouvrage. */
  id?: string;
  /** Rang de la taille retenue ; absent : la premiere, avec un avertissement. */
  size?: number;
  /** Rang de la grosseur de fil retenue. */
  variant?: number;
  /** Facon retenue pour chaque choix. */
  ways?: readonly number[];
  /** Longueurs choisies, en cm, par ligne de la phrase. */
  lengths?: Readonly<Record<number, number>>;
  lang?: Lang;
  pages?: number[];
  /** A la place de l'echantillon du patron. */
  rowsPer10?: number;
  /** Teintes choisies, par nom de fil. */
  dyes?: Record<string, string>;
  /** Types d'ouvrage choisis. */
  wears?: Record<string, Wear>;
  /** Traductions retenues, pour un patron publie. */
  phrases?: readonly Phrase[];
  own?: boolean;
}

let last: { source: string; id: string } | undefined;
/** Empreinte d'une source (FNV-1a sur deux moities de 32 bits), sans tiret. */
export function sourceId(source: string): string {
  if (last?.source === source) return last.id;
  let [a, b] = [0x811c9dc5, 0x01000193];
  for (let i = 0; i < source.length; i++) {
    const c = source.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b ^ c, 0x5bd1e995) ^ (b >>> 15);
  }
  last = { source, id: (a >>> 0).toString(36) + (b >>> 0).toString(36) };
  return last.id;
}

/** Lit un patron (JSON s'il commence par une accolade, texte sinon), le tricote et met en page ses diagrammes. */
export function openDocument(fileName: string, source: string, opts: OpenOptions = {}): PatternDocument {
  const name = fileName.replace(/^.*[\\/]/, '').replace(/\.[^.]*$/, '');
  const kind = /^\uFEFF?\s*\{/.test(source) ? 'json' : 'text';
  const doc: PatternDocument = { id: opts.id ?? sourceId(source), name, source, kind, lang: opts.lang ?? 'fr', sizes: [], size: opts.size ?? 0, variants: [], variant: opts.variant ?? 0,
    choices: [], ways: opts.ways ?? [], asked: [], lengths: opts.lengths ?? {}, fabrics: [], charts: [], reading: [], diagnostics: [], edited: false, ...(opts.pages ? { pages: opts.pages } : {}),
    ...(opts.rowsPer10 === undefined ? {} : { gauge: opts.rowsPer10 }), ...(opts.dyes ? { dyes: opts.dyes } : {}),
    ...(opts.wears ? { wears: opts.wears } : {}), ...(opts.own ? { own: true as const } : {}) };
  if (kind === 'json') {
    const r = readPattern(source.replace(/^\uFEFF/, ''));
    doc.reading = r.diagnostics;
    if (r.pattern) doc.pattern = r.pattern;
  } else {
    doc.lang = opts.lang ?? detectLanguage(source);
    // L'outil ecrit toujours « # Titre » : un texte sans titre vient d'ailleurs, il est lu comme un patron publie.
    const read = opts.pages || !/^#\s/m.test(source) ? readProse : readText;
    const r = read(withSymbols(source, opts.phrases ?? [], doc.lang), doc.lang, { ...(opts.size === undefined ? {} : { size: opts.size }),
      ...(opts.variant === undefined ? {} : { variant: opts.variant }), ...(opts.ways ? { ways: opts.ways } : {}), ...(opts.lengths ? { lengths: opts.lengths } : {}),
      ...(opts.rowsPer10 === undefined ? {} : { rowsPer10: opts.rowsPer10 }),
      ...(opts.phrases ? { phrases: opts.phrases } : {}) });
    if (r.skipped) doc.skipped = r.skipped;
    if (r.translated) doc.translated = r.translated;
    if (r.rowsPer10 !== undefined) doc.rowsPer10 = r.rowsPer10;
    doc.reading = r.diagnostics;
    doc.sizes = r.sizes ?? [];
    doc.variants = r.variants ?? [];
    doc.choices = r.choices ?? [];
    doc.asked = r.lengths ?? [];
    // Sans titre, le patron exporte en texte ne se relirait pas
    if (r.pattern) doc.pattern = r.pattern.title ? r.pattern : { ...r.pattern, title: name };
  }
  if (opts.dyes) {
    const { dyes } = opts;
    doc.reading = doc.reading.flatMap((d) => colourNote(d, dyes));
    if (doc.pattern) doc.pattern = dyeYarns(doc.pattern, dyes);
  }
  return doc.pattern ? { ...knitted(doc, doc.pattern, assemble(doc.pattern)), edited: false } : { ...doc, diagnostics: doc.reading };
}

/** Relit la source d'un patron en changeant sa taille, une facon de faire, une longueur, son echantillon ou les traductions ; ses modifications n'y sont plus. */
export function reopen(doc: PatternDocument, change: OpenOptions): PatternDocument {
  return { ...openDocument(doc.name, doc.source, { id: doc.id, size: doc.size, variant: doc.variant, ways: doc.ways, lengths: doc.lengths, lang: doc.lang, ...(doc.pages ? { pages: doc.pages } : {}),
    ...(doc.gauge === undefined ? {} : { rowsPer10: doc.gauge }), ...(doc.dyes ? { dyes: doc.dyes } : {}),
    ...(doc.wears ? { wears: doc.wears } : {}), ...(doc.own ? { own: true } : {}), ...change }), name: doc.name };
}

function knitted(doc: PatternDocument, pattern: Pattern, { fabrics, joins }: Assembly): PatternDocument {
  return { ...doc, pattern, fabrics, charts: fabrics.map(layoutChart), edited: true,
    diagnostics: [...doc.reading, ...fabrics.flatMap((f) => f.diagnostics), ...joins] };
}

/** Meme document avec un patron modifie ; `made` : son tricot, s'il est deja calcule. */
export function withPattern(doc: PatternDocument, pattern: Pattern, made = assemble(pattern)): PatternDocument {
  return knitted(doc, pattern, made);
}

/** Change la teinte d'un fil. Ce n'est pas une modification du patron : les mailles, donc tricot et diagramme, restent les memes. */
export function dyeYarn(doc: PatternDocument, yarn: string, color: string): PatternDocument {
  if (!doc.pattern) return doc;
  const dyes = { ...doc.dyes, [yarn]: color };
  const pattern = dyeYarns(doc.pattern, dyes);
  const next = { ...doc, dyes, pattern, reading: doc.reading.flatMap((d) => colourNote(d, dyes)), diagnostics: doc.diagnostics.flatMap((d) => colourNote(d, dyes)) };
  // un fil qui n'avait pas de nom en prend un : chaque boucle le porte
  return pattern.pieces === doc.pattern.pieces ? next : { ...knitted(next, pattern, assemble(pattern)), edited: doc.edited };
}

/** Choisit le type de l'ouvrage qui commence par cette piece ; sans `wear`, il est de nouveau devine. Le patron ne change pas. */
export function wearAs(doc: PatternDocument, piece: string, wear?: Wear): PatternDocument {
  const { [piece]: _, ...others } = doc.wears ?? {};
  return { ...doc, wears: wear ? { ...others, [piece]: wear } : others };
}
