// Ouvrages gardes (« Mes ouvrages ») : ce qu'on retient d'un patron ouvert pour le rouvrir ou on en etait, et le fichier
// qui les porte d'un appareil a l'autre. Sans stockage ni affichage : src/web/library.ts.

import { readPattern, writePattern } from '../model/index.ts';
import type { Pattern } from '../model/index.ts';
import { readPhrases, writePhrases } from '../text/index.ts';
import type { Phrase } from '../text/index.ts';
import { WEARS, openDocument, withPattern } from './document.ts';
import type { PatternDocument, Wear } from './document.ts';
import { carry, copiesOf, progressOf, readWorks, started, workKey, worksOf } from './follow.ts';
import type { Works } from './follow.ts';

export interface SavedWork {
  id: string;
  /** Date de la derniere ouverture ou modification, en millisecondes. */
  when: number;
  /** Titre du patron ; `label` : nom donne par l'utilisateur, montre a sa place. */
  title: string;
  label?: string;
  /** Piece montree. */
  piece: number;
  /** Taille retenue, telle que le patron la nomme ; vide s'il n'en a qu'une. */
  size: string;
  /** Rangs de toutes les pieces, chacune autant de fois qu'elle se tricote, et ceux deja faits. */
  rows: number;
  done: number;
  edited: boolean;
  /** Source et reglages (`saved`) ; verifies a l'ouverture (`openSaved`). */
  doc: Readonly<Record<string, unknown>>;
  /** Avancement dans chaque taille. */
  progress: Works;
}

/** PDF dont le patron est tire. */
export interface PdfData {
  name: string;
  bytes: Uint8Array<ArrayBuffer>;
}

export interface PackedWork {
  work: SavedWork;
  pdf?: PdfData | undefined;
}

let written: { pattern: Pattern; json: string } | undefined;
/** Le patron modifie s'ecrit une fois : un rang fait ne le change pas. */
function patternJson(pattern: Pattern): string {
  if (written?.pattern !== pattern) written = { pattern, json: writePattern(pattern) };
  return written.json;
}

function saved(doc: PatternDocument): SavedWork['doc'] {
  const { name, source, size, variant, ways, lengths, lang, pages, gauge, dyes, wears } = doc;
  return { name, source, size, variant, ways, lengths, lang, ...(pages ? { pages } : {}), ...(gauge === undefined ? {} : { gauge }), ...(dyes ? { dyes } : {}),
    ...(wears ? { wears } : {}), ...(doc.own ? { own: true } : {}), ...(doc.edited && doc.pattern ? { edited: patternJson(doc.pattern) } : {}) };
}

export const nameOf = (work: SavedWork): string => work.label ?? work.title;

export function saveWork(doc: PatternDocument, works: Works, when: number, { piece = 0, label }: { piece?: number; label?: string | undefined } = {}): SavedWork {
  let [rows, done] = [0, 0];
  doc.fabrics.forEach((f, i) => {
    const p = progressOf(works, doc, i);
    const made = (p.before ?? 0) * f.rows.length + Math.min(f.rows.length, Math.max(0, p.done - 1));
    rows += Math.max(made, copiesOf(works, doc, i).times * f.rows.length);
    done += made;
  });
  return { id: doc.id, when, title: doc.pattern?.title || doc.name, ...(label === undefined ? {} : { label }), piece, size: doc.sizes[doc.size] ?? '', rows, done, edited: doc.edited,
    doc: saved(doc), progress: worksOf(works, doc.id) };
}

export interface Reread {
  doc: PatternDocument;
  works: Works;
  /** L'ouvrage d'avant reste tel quel, a cote de celui-ci. */
  apart: boolean;
}

/**
 * Suite d'un patron relu (`next`) avec une autre taille, un autre echantillon, une traduction… La relecture perd les modifications, et une autre
 * taille, un autre fil ou une autre facon ont leur propre avancement : un ouvrage modifie, ou commence, n'est pas remplace ; `next` en devient
 * un autre, `id`. A la meme taille, l'avancement l'y suit.
 */
export function reread(works: Works, doc: PatternDocument, next: PatternDocument, id: string, when: number): Reread {
  const same = workKey(doc) === workKey(next);
  if (!doc.edited && (same || !started(works, doc) || started(works, next))) return { doc: next, works: carry(works, doc, next, when), apart: false };
  const [from, to] = [{ ...doc, id }, { ...next, id }];
  const progress = works[workKey(doc)];
  return { doc: to, works: same && progress ? carry({ ...works, [workKey(to)]: progress }, from, to, when) : works, apart: true };
}

/** Entrees d'un objet relu dont la cle et la valeur conviennent. */
function entries<T>(v: unknown, fits: (key: string, value: unknown) => boolean): Record<string, T> {
  return typeof v !== 'object' || v === null ? {} : Object.fromEntries(Object.entries(v).filter(([k, x]) => fits(k, x))) as Record<string, T>;
}

/** Patron garde, avec ses modifications ; undefined s'il est illisible. */
export function openSaved(v: SavedWork['doc'], phrases: readonly Phrase[], id?: string): PatternDocument | undefined {
  try {
    if (typeof v['name'] !== 'string' || typeof v['source'] !== 'string' || typeof v['size'] !== 'number') return undefined;
    const doc = openDocument(`${v['name']}.txt`, v['source'], { size: v['size'], phrases, ...(id === undefined ? {} : { id }),
      ...(v['lang'] === 'fr' || v['lang'] === 'en' ? { lang: v['lang'] } : {}),
      ...(typeof v['variant'] === 'number' ? { variant: v['variant'] } : {}),
      ...(Array.isArray(v['ways']) ? { ways: v['ways'].map((w) => (typeof w === 'number' ? w : 0)) } : {}),
      lengths: entries<number>(v['lengths'], (k, x) => /^\d+$/.test(k) && typeof x === 'number' && x > 0),
      ...(Array.isArray(v['pages']) ? { pages: v['pages'] as number[] } : {}),
      ...(typeof v['gauge'] === 'number' ? { rowsPer10: v['gauge'] } : {}),
      dyes: entries<string>(v['dyes'], (_, x) => typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x)),
      wears: entries<Wear>(v['wears'], (_, x) => WEARS.includes(x as Wear)), own: v['own'] === true });
    const edited = typeof v['edited'] === 'string' ? readPattern(v['edited']).pattern : undefined;
    return edited ? withPattern(doc, edited) : doc;
  } catch {
    return undefined;
  }
}

// ----- Fichier -----

const FORMAT = 'mailleur-ami/ouvrages';
/** Octets convertis d'un coup : au-dela, trop d'arguments pour un appel. */
const CHUNK = 0x8000;

function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += CHUNK) s += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  return btoa(s);
}

/** Ouvrages et traductions (un patron publie se relit avec elles), en un seul fichier. */
export function writeLibrary(works: readonly PackedWork[], phrases: readonly Phrase[]): string {
  return `${JSON.stringify({ format: FORMAT, version: 1, phrases: writePhrases(phrases),
    works: works.map(({ work, pdf }) => ({ ...work, ...(pdf ? { pdf: { name: pdf.name, data: toBase64(pdf.bytes) } } : {}) })) })}\n`;
}

function readPdf(v: unknown): PdfData | undefined {
  const { name, data } = (v ?? {}) as Record<string, unknown>;
  if (typeof name !== 'string' || typeof data !== 'string') return undefined;
  try {
    return { name, bytes: Uint8Array.from(atob(data), (c) => c.charCodeAt(0)) };
  } catch {
    return undefined;
  }
}

function readWork(v: unknown): PackedWork | undefined {
  const { id, when, title, label, piece, size, rows, done, edited, doc, progress, pdf } = (v ?? {}) as Record<string, unknown>;
  if (typeof id !== 'string' || !/^\w+$/.test(id) || typeof when !== 'number' || typeof title !== 'string' || typeof piece !== 'number' || typeof size !== 'string'
    || typeof rows !== 'number' || typeof done !== 'number' || typeof edited !== 'boolean' || typeof doc !== 'object' || doc === null) return undefined;
  return { work: { id, when, title, ...(typeof label === 'string' ? { label } : {}), piece, size, rows, done, edited, doc: doc as SavedWork['doc'], progress: worksOf(readWorks(JSON.stringify(progress ?? {})), id) }, pdf: readPdf(pdf) };
}

/** Contenu d'un fichier d'ouvrages ; undefined si ce n'en est pas un. Les ouvrages abimes sont laisses de cote. */
export function readLibrary(text: string): { works: PackedWork[]; phrases: Phrase[] } | undefined {
  try {
    const v = JSON.parse(text) as Record<string, unknown> | null;
    if (v?.['format'] !== FORMAT || !Array.isArray(v['works'])) return undefined;
    return { works: v['works'].flatMap((w) => readWork(w) ?? []), phrases: readPhrases(String(v['phrases'])) ?? [] };
  } catch {
    return undefined;
  }
}
