// Diagramme d'un patron (JSON natif, ou texte .txt en francais ou en anglais) en SVG, une piece par fichier ; avec
// --tricot, le tricot dessine (`--cell` : largeur d'une maille).
//   node src/cli/diagramme.ts patron.json [--tricot] [--lang fr|en] [--size M] [--cell 20] [--out dossier]

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { parseArgs } from 'node:util';
import { stretchOf } from '../app/index.ts';
import { chartSvg, layoutChart } from '../chart/index.ts';
import { formatDiagnostic, knitPattern, readPattern } from '../model/index.ts';
import type { Pattern } from '../model/index.ts';
import { fabricSvg, renderFabric } from '../render/index.ts';
import { detectLanguage, readText } from '../text/index.ts';
import type { Lang } from '../text/index.ts';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { tricot: { type: 'boolean' }, lang: { type: 'string' }, size: { type: 'string' }, cell: { type: 'string' }, out: { type: 'string' } },
});
const file = positionals[0];
if (file === undefined) {
  console.error('usage : diagramme.ts patron.json|patron.txt [--tricot] [--lang fr|en] [--size M] [--cell 20] [--out dossier]');
  process.exit(2);
}
const text = readFileSync(file, 'utf8');
let pattern: Pattern | undefined;
let lang = values.lang as Lang | undefined;
if (file.endsWith('.json')) {
  const r = readPattern(text);
  for (const d of r.diagnostics) console.error(formatDiagnostic(d));
  pattern = r.pattern;
} else {
  const l = lang ?? detectLanguage(text);
  lang ??= l;
  const size = values.size === undefined ? undefined : /^\d+$/.test(values.size) ? Number(values.size) : values.size;
  const r = readText(text, l, size === undefined ? {} : { size });
  for (const d of r.diagnostics) console.error(formatDiagnostic(d));
  pattern = r.pattern;
}
if (!pattern) process.exit(1);
const dir = values.out ?? '.';
mkdirSync(dir, { recursive: true });
const stem = basename(file).replace(/\.[^.]*$/, '');
const fabrics = knitPattern(pattern);
for (const f of fabrics) {
  for (const d of f.diagnostics) console.error(formatDiagnostic(d));
  const svg = values.tricot ? fabricSvg(renderFabric(f, stretchOf({ pattern, fabrics })), { scale: Number(values.cell ?? 24), ...(pattern.yarns ? { yarns: pattern.yarns } : {}) })
    : chartSvg(layoutChart(f), { cell: Number(values.cell ?? 20), lang: lang ?? 'fr', yarns: pattern.yarns,
    title: f.piece === '' ? pattern.title : `${pattern.title} — ${f.piece}`, ...(pattern.yarns ? { yarns: pattern.yarns } : {}) });
  const name = join(dir, `${stem}${f.piece === '' ? '' : `_${f.piece.replace(/[^\p{L}\p{N}]+/gu, '_')}`}${values.tricot ? '_tricot' : ''}.svg`);
  writeFileSync(name, svg);
  console.log(name);
}
