import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { knitPattern, readPattern } from '../src/model/index.ts';
import type { Fabric, Pattern } from '../src/model/index.ts';

export const DIR = join(import.meta.dirname, 'patrons');

export function fixtures(kind: 'justes' | 'faux'): string[] {
  return readdirSync(join(DIR, kind)).filter((f) => f.endsWith('.json')).sort();
}

export function text(kind: 'justes' | 'faux', name: string): string {
  return readFileSync(join(DIR, kind, name), 'utf8');
}

/** Patron sans erreur de lecture ; echec sinon. */
export function load(kind: 'justes' | 'faux', name: string): Pattern {
  const r = readPattern(text(kind, name));
  if (!r.pattern) throw new Error(`${name} : ${JSON.stringify(r.diagnostics)}`);
  return r.pattern;
}

export function knit(kind: 'justes' | 'faux', name: string): Fabric {
  const f = knitPattern(load(kind, name));
  return f[0] as Fabric;
}
