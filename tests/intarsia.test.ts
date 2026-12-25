import assert from 'node:assert/strict';
import { test } from 'node:test';
import { floatsByYarn, yardage } from '../src/app/index.ts';
import { layoutChart } from '../src/chart/index.ts';
import { applyEdit } from '../src/edit/index.ts';
import { FORMAT, VERSION, bobbins, knitPattern, parsePattern, rowStrands, strands } from '../src/model/index.ts';
import type { Pattern } from '../src/model/index.ts';
import { blank, placeAll, planMotif, techniqueNotes } from '../src/motif/index.ts';
import type { Placing, Technique } from '../src/motif/index.ts';
import { readText, writeText } from '../src/text/index.ts';
import { bobbinNeeds, bobbinsOfRow } from '../src/web/yarn_text.ts';

const all = (st: string) => ({ st, until: 0 });
const swatch = (construction: 'flat' | 'round'): Pattern => ({ format: FORMAT, version: VERSION, title: 'Essai', yarns: { A: { name: 'écru', color: '#ffffff' } }, pieces: [{ name: 'Dos', construction, castOn: { n: 30 }, yarn: 'A',
  rows: construction === 'flat' ? [{ repeat: [{ row: [all('k')] }, { row: [all('p')] }], times: 6 }] : [{ repeat: [{ row: [all('k')] }], times: 12 }] }] });
/** Carre plein de 10 mailles sur 4 rangs. */
const SQUARE = { ...blank('carré', 10, 4, ['#ffffff', '#c03030']), cells: Array.from({ length: 40 }, () => 1) };
const HOW: Placing = { layout: 'once', first: 5, last: 5, align: 'centre', edge: 0, complete: false };

function placed(construction: 'flat' | 'round', technique: Technique) {
  const p = swatch(construction);
  const fabrics = knitPattern(p);
  const charts = fabrics.map((f) => layoutChart(f));
  const plans = [{ piece: 0, plan: planMotif(charts[0] as (typeof charts)[0], SQUARE, HOW, new Set()) }];
  return { notes: techniqueNotes(charts, plans, technique), ...applyEdit(p, fabrics, 0, new Set(), (q) => placeAll(q, fabrics, SQUARE, plans, technique), { keep: 'none', strict: false }) };
}

test('pelotes d\'un rang : une par plage, sauf si le fil passe derriere trois mailles au plus', () => {
  assert.deepEqual(strands([...'aaabbbaaa']), ['a', 'b']);
  assert.deepEqual(strands([...'aaabbbbaaa']), ['a', 'b', 'a']);
  assert.deepEqual(strands(['a', undefined, 'a']), ['a']);
  const { each, most, row } = bobbins([['a'], ['a', 'b', 'a'], ['a', 'b']]);
  assert.deepEqual([[...each], most, row], [[['a', 2], ['b', 1]], 3, 1]);
});

test('motif pose en intarsia : pelotes comptees, aucun fil derriere, moins de fil qu\'en jacquard', () => {
  const [one, two] = [placed('flat', 'intarsia'), placed('flat', 'stranded')];
  assert.deepEqual([one.pattern.pieces[0]?.intarsia, two.pattern.pieces[0]?.intarsia], [true, undefined]);
  assert.deepEqual(parsePattern(one.pattern).diagnostics, []);
  assert.deepEqual(one.notes, ["Intarsia : jusqu'à 3 pelotes à la fois (rang 5)."]);
  const [f, g] = [one.fabrics[0], two.fabrics[0]];
  assert.ok(f && g);
  assert.deepEqual(rowStrands(f, f.rows[5] as (typeof f.rows)[0], 'A'), ['A', 'B', 'A']);
  assert.deepEqual([floatsByYarn([f], 100).size, floatsByYarn([g], 100).get('A')], [0, 40]);
  const gauge = { sts: 20, rows: 28 };
  assert.ok((yardage([f], gauge).get('A') as number) < (yardage([g], gauge).get('A') as number));
  assert.equal(yardage([f], gauge).get('B'), yardage([g], gauge).get('B'));
  assert.match(bobbinNeeds([f], one.pattern)[0] as string, /^Intarsia, Dos : 2 pelotes de écru, 1 pelote de .+ ; jusqu'à 3 à la fois, rang 5\./);
  assert.match(bobbinsOfRow(f, f.rows[4] as (typeof f.rows)[0], one.pattern) as string, /^3 pelotes, dans l'ordre : écru, .+, écru\./);
  assert.equal(bobbinsOfRow(f, f.rows[0] as (typeof f.rows)[0], one.pattern), undefined);
  assert.deepEqual([bobbinNeeds([g], two.pattern), bobbinsOfRow(g, g.rows[4] as (typeof g.rows)[0], two.pattern)], [[], undefined]);
});

test('intarsia en rond : signale', () => {
  assert.match(placed('round', 'intarsia').notes.join(' '), /se tricote à plat/);
});

test('intarsia : ecrit et relu dans les deux langues ; une pose en jacquard l\'enleve', () => {
  const { pattern, fabrics } = placed('flat', 'intarsia');
  for (const lang of ['fr', 'en'] as const) {
    const text = writeText(pattern, lang);
    assert.match(text, lang === 'fr' ? /^Couleurs en intarsia\.$/m : /^Colours worked in intarsia\.$/m);
    const r = readText(text, lang);
    assert.deepEqual([r.diagnostics, r.pattern?.pieces[0]?.intarsia], [[], true]);
  }
  const plan = planMotif(layoutChart(fabrics[0] as (typeof fabrics)[0]), SQUARE, HOW, new Set());
  assert.equal('intarsia' in (placeAll(pattern, fabrics, SQUARE, [{ piece: 0, plan }]).pieces[0] as object), false);
});
