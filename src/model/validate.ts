// Lecture d'un patron au format natif : verification de la structure, des points et des fils.

import type { Diagnostic } from './diagnostics.ts';
import { onlyYarn, pairOf } from './double.ts';
import type { Path } from './path.ts';
import { FORMAT, VERSION } from './pattern.ts';
import type { Pattern } from './pattern.ts';
import { stitch } from './stitches.ts';

type Obj = Record<string, unknown>;

class Checker {
  readonly diagnostics: Diagnostic[] = [];
  readonly yarnRefs: { key: string; path: Path }[] = [];
  /** Paires de tricot double d'un seul fil. */
  readonly pairs: { key: string; path: Path }[] = [];

  error(path: Path, code: string, message: string): void {
    this.diagnostics.push({ severity: 'error', code, message, path });
  }

  warn(path: Path, code: string, message: string): void {
    this.diagnostics.push({ severity: 'warning', code, message, path });
  }

  object(v: unknown, path: Path, what: string): Obj | undefined {
    if (typeof v === 'object' && v !== null && !Array.isArray(v)) return v as Obj;
    this.error(path, 'type', `${what} : objet attendu`);
    return undefined;
  }

  keys(o: Obj, path: Path, allowed: readonly string[]): void {
    for (const k of Object.keys(o)) {
      if (!allowed.includes(k)) this.warn([...path, k], 'unknown-key', `clé inconnue « ${k} », ignorée`);
    }
  }

  string(o: Obj, key: string, path: Path, required: boolean): void {
    const v = o[key];
    if (v === undefined) {
      if (required) this.error([...path, key], 'missing', `« ${key} » manquant`);
    } else if (typeof v !== 'string') {
      this.error([...path, key], 'type', `« ${key} » : texte attendu`);
    }
  }

  integer(o: Obj, key: string, path: Path, min: number, required: boolean): void {
    const v = o[key];
    if (v === undefined) {
      if (required) this.error([...path, key], 'missing', `« ${key} » manquant`);
    } else if (typeof v !== 'number' || !Number.isInteger(v) || v < min) {
      this.error([...path, key], 'type', `« ${key} » : entier ≥ ${min} attendu`);
    }
  }

  oneOf(o: Obj, key: string, path: Path, values: readonly string[]): void {
    const v = o[key];
    if (v !== undefined && !values.includes(v as string)) {
      this.error([...path, key], 'type', `« ${key} » : ${values.map((x) => `« ${x} »`).join(' ou ')} attendu`);
    }
  }

  boolean(o: Obj, key: string, path: Path): void {
    const v = o[key];
    if (v !== undefined && typeof v !== 'boolean') {
      this.error([...path, key], 'type', `« ${key} » : true ou false attendu`);
    }
  }

  /** `pairs` : « B/B » est permis, la piece le verifie (`checkPiece`). */
  yarn(o: Obj, path: Path, pairs = false): void {
    this.string(o, 'yarn', path, false);
    if (typeof o['yarn'] !== 'string') return;
    const both = pairs ? onlyYarn(o['yarn']) : undefined;
    if (both !== undefined) this.pairs.push({ key: both, path: [...path, 'yarn'] });
    this.yarnRefs.push({ key: both ?? o['yarn'], path: [...path, 'yarn'] });
  }

  array(v: unknown, path: Path, what: string, nonEmpty: boolean): unknown[] | undefined {
    if (!Array.isArray(v)) {
      this.error(path, v === undefined ? 'missing' : 'type', `${what} : liste attendue`);
      return undefined;
    }
    if (nonEmpty && v.length === 0) this.error(path, 'empty', `${what} : liste vide`);
    return v;
  }
}

function checkItems(c: Checker, v: unknown, path: Path): void {
  const items = c.array(v, path, 'points du rang', false);
  items?.forEach((it, i) => checkItem(c, it, [...path, i]));
}

function checkBefore(c: Checker, o: Obj, path: Path): void {
  c.oneOf(o, 'before', path, ['gap', 'marker']);
  if (o['before'] !== undefined && o['until'] === undefined) {
    c.error([...path, 'before'], 'before-without-until', '« before » sans « until »');
  }
}

function checkItem(c: Checker, v: unknown, path: Path): void {
  const o = c.object(v, path, 'point');
  if (!o) return;
  if ('st' in o) {
    c.keys(o, path, ['st', 'n', 'until', 'before', 'yarn']);
    c.string(o, 'st', path, true);
    if (typeof o['st'] === 'string' && !stitch(o['st'])) {
      c.error([...path, 'st'], 'unknown-stitch', `point inconnu « ${o['st']} »`);
    }
    c.integer(o, 'n', path, 1, false);
    c.integer(o, 'until', path, o['before'] === 'gap' ? Number.MIN_SAFE_INTEGER : 0, false);
    if (o['n'] !== undefined && o['until'] !== undefined) {
      c.error(path, 'n-and-until', '« n » et « until » ensemble');
    }
    checkBefore(c, o, path);
    c.yarn(o, path, true);
  } else if ('rep' in o) {
    c.keys(o, path, ['rep', 'times', 'until', 'before']);
    checkBefore(c, o, path);
    const items = c.array(o['rep'], [...path, 'rep'], 'répétition', true);
    items?.forEach((it, i) => checkItem(c, it, [...path, 'rep', i]));
    c.integer(o, 'times', path, 1, false);
    c.integer(o, 'until', path, o['before'] === 'gap' ? Number.MIN_SAFE_INTEGER : 0, false);
    if ((o['times'] === undefined) === (o['until'] === undefined)) {
      c.error(path, 'times-or-until', 'répétition : « times » ou « until » attendu (un seul)');
    }
  } else {
    c.error(path, 'item', 'point : « st » ou « rep » attendu');
  }
}

function checkBlocks(c: Checker, v: unknown, path: Path): void {
  const blocks = c.array(v, path, 'rangs', true);
  blocks?.forEach((b, i) => checkBlock(c, b, [...path, i]));
}

function checkBlock(c: Checker, v: unknown, path: Path): void {
  const o = c.object(v, path, 'rang');
  if (!o) return;
  if ('row' in o) {
    c.keys(o, path, ['row', 'side', 'turn', 'count', 'yarn', 'hem', 'reversed', 'note']);
    checkItems(c, o['row'], [...path, 'row']);
    c.oneOf(o, 'side', path, ['RS', 'WS']);
    for (const key of ['turn', 'hem', 'reversed']) c.boolean(o, key, path);
    c.integer(o, 'count', path, 0, false);
    c.yarn(o, path);
    c.string(o, 'note', path, false);
  } else if ('repeat' in o) {
    c.keys(o, path, ['repeat', 'times', 'note']);
    checkBlocks(c, o['repeat'], [...path, 'repeat']);
    c.integer(o, 'times', path, 1, true);
    c.string(o, 'note', path, false);
  } else {
    c.error(path, 'block', 'rang : « row » ou « repeat » attendu');
  }
}

const EDGES = ['needle', 'held', 'cast-on', 'waste-below', 'waste-above', 'right-edge', 'left-edge', 'top-edge', 'bottom-edge'];

/** Champs permis selon l'endroit ou l'on prend les mailles. */
function sourceKeys(take: unknown): string[] {
  switch (take) {
    case 'needle': case 'cast-on': return ['after'];
    case 'held': case 'waste-below': return ['after', 'row'];
    case 'waste-above': return ['row'];
    case 'right-edge': case 'left-edge': return ['rows', 'after', 'inset', 'bindOffs'];
    case 'top-edge': return ['rows', 'after', 'bindOffs'];
    case 'bottom-edge': return ['after', 'row'];
    default: return [];
  }
}

function checkSource(c: Checker, v: unknown, path: Path, start: boolean): void {
  const o = c.object(v, path, 'mailles prises');
  if (!o) return;
  if (o['take'] === undefined) c.error([...path, 'take'], 'missing', '« take » manquant');
  c.oneOf(o, 'take', path, start ? [...EDGES, 'pick-up', 'new'] : EDGES);
  const edge = EDGES.includes(String(o['take']));
  const keys = sourceKeys(o['take']);
  c.keys(o, path, ['take', 'n', ...(edge ? ['of'] : []), ...keys]);
  c.integer(o, 'n', path, 1, true);
  if (edge) c.string(o, 'of', path, true);
  if (keys.includes('after')) c.integer(o, 'after', path, 0, false);
  if (keys.includes('row')) c.integer(o, 'row', path, 1, false);
  if (keys.includes('inset')) c.integer(o, 'inset', path, 0, false);
  if (keys.includes('bindOffs') && o['bindOffs'] !== undefined && o['bindOffs'] !== true) c.error([...path, 'bindOffs'], 'type', '« bindOffs » : true attendu');
  if (keys.includes('rows') && o['rows'] !== undefined) {
    const r = o['rows'];
    if (!Array.isArray(r) || r.length !== 2 || !r.every((x) => Number.isInteger(x) && x >= 1) || r[0] > r[1]) {
      c.error([...path, 'rows'], 'type', '« rows » : [premier rang, dernier rang] attendu');
    }
  }
}

function checkJoin(c: Checker, v: unknown, path: Path): void {
  const o = c.object(v, path, 'assemblage');
  if (!o) return;
  c.keys(o, path, ['join', 'a', 'b']);
  if (o['join'] === undefined) c.error([...path, 'join'], 'missing', '« join » manquant');
  c.oneOf(o, 'join', path, ['graft', 'three-needle', 'sew']);
  for (const side of ['a', 'b']) checkSource(c, o[side], [...path, side], false);
}

function checkPiece(c: Checker, v: unknown, path: Path, names: Set<string>): void {
  const o = c.object(v, path, 'pièce');
  if (!o) return;
  c.keys(o, path, ['name', 'construction', 'castOn', 'start', 'beside', 'cord', 'cut', 'intarsia', 'double', 'firstSide', 'yarn', 'rows']);
  c.string(o, 'name', path, true);
  if (typeof o['name'] === 'string') {
    if (names.has(o['name'])) c.error([...path, 'name'], 'duplicate-piece', `pièce « ${o['name']} » en double`);
    names.add(o['name']);
  }
  if (o['construction'] === undefined) c.error([...path, 'construction'], 'missing', '« construction » manquant');
  c.oneOf(o, 'construction', path, ['flat', 'round']);
  if (o['castOn'] !== undefined && o['start'] !== undefined) c.error([...path, 'start'], 'cast-on-and-start', '« castOn » et « start » ensemble');
  c.boolean(o, 'cut', path);
  c.boolean(o, 'intarsia', path);
  c.string(o, 'double', path, false);
  if (typeof o['double'] === 'string') {
    c.yarnRefs.push({ key: o['double'], path: [...path, 'double'] });
    if (o['yarn'] === undefined) c.error([...path, 'double'], 'double-yarn', '« double » : le fil principal de la pièce doit être nommé');
  }
  c.boolean(o, 'cord', path);
  if (o['cord'] === true && o['construction'] === 'flat') c.error([...path, 'cord'], 'cord-flat', '« cord » : un i-cord se tricote en rond');
  if (o['beside'] !== undefined) {
    c.array(o['beside'], [...path, 'beside'], 'mailles à côté', true)?.forEach((s, i) => checkSource(c, s, [...path, 'beside', i], true));
  }
  if (o['cut'] === true && o['construction'] === 'flat') c.error([...path, 'cut'], 'cut-flat', '« cut » : pour un tricot en rond');
  if (o['start'] !== undefined) {
    c.array(o['start'], [...path, 'start'], 'départ', true)?.forEach((s, i) => checkSource(c, s, [...path, 'start', i], true));
  }
  const co = o['start'] !== undefined ? undefined : c.object(o['castOn'], [...path, 'castOn'], 'montage');
  if (co) {
    c.keys(co, [...path, 'castOn'], ['n', 'yarn', 'method']);
    c.string(co, 'method', [...path, 'castOn'], false);
    c.integer(co, 'n', [...path, 'castOn'], 0, true);
    c.yarn(co, [...path, 'castOn']);
  }
  c.oneOf(o, 'firstSide', path, ['RS', 'WS']);
  if (o['construction'] === 'round' && o['firstSide'] === 'WS') {
    c.warn([...path, 'firstSide'], 'round-ws', 'en rond, le premier tour se fait sur l\'endroit');
  }
  c.yarn(o, path);
  const known = c.pairs.length;
  checkBlocks(c, o['rows'], [...path, 'rows']);
  for (const r of c.pairs.slice(known)) {
    if (o['double'] === undefined || (r.key !== o['yarn'] && r.key !== o['double'])) {
      c.error(r.path, 'pair-yarn', `« ${pairOf(r.key, r.key)} » : seulement dans une pièce en tricot double, avec un de ses deux fils`);
    }
  }
}

export interface ParseResult {
  pattern?: Pattern;
  diagnostics: Diagnostic[];
}

/** Verifie un patron deja lu en JSON ; le patron n'est rendu que s'il n'a aucune erreur. */
export function parsePattern(v: unknown): ParseResult {
  const c = new Checker();
  const o = c.object(v, [], 'patron');
  if (!o) return { diagnostics: c.diagnostics };
  c.keys(o, [], ['format', 'version', 'title', 'size', 'notes', 'yarns', 'pieces', 'joins']);
  c.string(o, 'size', [], false);
  if (o['format'] !== FORMAT) c.error(['format'], 'format', `« format » : « ${FORMAT} » attendu`);
  if (o['version'] !== VERSION) c.error(['version'], 'version', `version ${String(o['version'])} non prise en charge`);
  c.string(o, 'title', [], true);
  c.string(o, 'notes', [], false);
  const yarns = new Set<string>();
  if (o['yarns'] !== undefined) {
    const y = c.object(o['yarns'], ['yarns'], 'fils');
    for (const [key, val] of Object.entries(y ?? {})) {
      const p = ['yarns', key];
      const yo = c.object(val, p, `fil « ${key} »`);
      if (!yo) continue;
      yarns.add(key);
      c.keys(yo, p, ['color', 'name']);
      c.string(yo, 'color', p, true);
      if (typeof yo['color'] === 'string' && !/^#[0-9a-fA-F]{6}$/.test(yo['color'])) {
        c.error([...p, 'color'], 'color', `couleur « ${yo['color']} » : #rrggbb attendu`);
      }
      c.string(yo, 'name', p, false);
    }
  }
  const pieces = c.array(o['pieces'], ['pieces'], 'pièces', true);
  const names = new Set<string>();
  pieces?.forEach((p, i) => checkPiece(c, p, ['pieces', i], names));
  if (o['joins'] !== undefined) c.array(o['joins'], ['joins'], 'assemblages', false)?.forEach((j, i) => checkJoin(c, j, ['joins', i]));
  for (const r of c.yarnRefs) {
    if (!yarns.has(r.key)) c.error(r.path, 'unknown-yarn', `fil inconnu « ${r.key} »`);
  }
  const ok = !c.diagnostics.some((d) => d.severity === 'error');
  return ok ? { pattern: v as Pattern, diagnostics: c.diagnostics } : { diagnostics: c.diagnostics };
}
