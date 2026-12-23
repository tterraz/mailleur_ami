// Lecture et ecriture du format natif (texte JSON).

import type { Diagnostic } from './diagnostics.ts';
import type { Pattern } from './pattern.ts';
import { parsePattern } from './validate.ts';
import type { ParseResult } from './validate.ts';

/** Lit un patron depuis son texte JSON. */
export function readPattern(text: string): ParseResult {
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch (e) {
    const d: Diagnostic = { severity: 'error', code: 'json', message: `JSON illisible : ${(e as Error).message}`,
      path: [] };
    return { diagnostics: [d] };
  }
  return parsePattern(v);
}

const WIDTH = 120;

function entries(v: object): [string, unknown][] {
  return Object.entries(v).filter(([, x]) => x !== undefined);
}

/** JSON sur une ligne, avec une espace apres les virgules et les deux-points. */
function inline(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(inline).join(', ')}]`;
  if (typeof v === 'object' && v !== null) {
    return `{${entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${inline(x)}`).join(', ')}}`;
  }
  return JSON.stringify(v) ?? 'null';
}

/** JSON indente, chaque valeur courte sur une ligne (un rang tient d'ordinaire sur une ligne). */
function format(v: unknown, indent: string, prefix = 0): string {
  const flat = inline(v);
  if (typeof v !== 'object' || v === null || indent.length + prefix + flat.length <= WIDTH) return flat;
  const inner = `${indent}  `;
  if (Array.isArray(v)) {
    return `[\n${v.map((x) => inner + format(x, inner)).join(',\n')}\n${indent}]`;
  }
  const fields = entries(v).map(([k, x]) => {
    const key = `${JSON.stringify(k)}: `;
    return inner + key + format(x, inner, key.length);
  });
  return `{\n${fields.join(',\n')}\n${indent}}`;
}

/** Ecrit un patron en texte JSON lisible, fin de ligne comprise. */
export function writePattern(p: Pattern): string {
  return `${format(p, '')}\n`;
}
