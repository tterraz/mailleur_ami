import assert from 'node:assert/strict';
import { test } from 'node:test';
import { knitPattern, readPattern } from '../src/model/index.ts';
import type { Diagnostic } from '../src/model/index.ts';
import { knit, text } from './outils.ts';

function brief(d: Diagnostic): [string, string, number | undefined] {
  return [d.severity, d.code, d.row];
}

test('cotes 2/2 sur 26 mailles : la repetition ne tombe pas juste au rang 1', () => {
  const f = knit('faux', 'cotes_26.json');
  assert.deepEqual(f.diagnostics.map(brief), [['error', 'repeat-uneven', 1]]);
  assert.match(f.diagnostics[0]?.message ?? '', /4 mailles sur 26 : il reste 2 mailles/);
  assert.deepEqual(f.diagnostics[0]?.path, ['pieces', 0, 'rows', 0, 'row', 0]);
  assert.equal(f.complete, false);
});

test('mailles qui manquent : signale au rang 2, sur le point en cause', () => {
  const f = knit('faux', 'manque.json');
  assert.deepEqual(f.diagnostics.map(brief), [['error', 'not-enough-loops', 2]]);
  assert.deepEqual(f.diagnostics[0]?.path, ['pieces', 0, 'rows', 1, 'row', 2]);
  assert.equal(f.rows.length, 2);
});

test('mailles non tricotees en fin de rang', () => {
  const f = knit('faux', 'restantes.json');
  assert.deepEqual(f.diagnostics.map(brief), [['error', 'loops-left', 1]]);
  assert.match(f.diagnostics[0]?.message ?? '', /^2 mailles non tricotées/);
});

test('compte annonce faux : signale, le calcul continue', () => {
  const f = knit('faux', 'compte_faux.json');
  assert.deepEqual(f.diagnostics.map(brief), [['error', 'count', 4]]);
  assert.match(f.diagnostics[0]?.message ?? '', /annonce 8 mailles, le calcul en donne 7/);
  assert.ok(f.complete);
  assert.equal(f.rows.length, 5);
});

test('diminutions repetees trop de fois : rang 7, dans la 4e repetition', () => {
  const f = knit('faux', 'diminutions_epuisees.json');
  assert.deepEqual(f.diagnostics.map(brief), [['error', 'until-past', 7]]);
  assert.deepEqual(f.rows.map((r) => r.count), [8, 8, 6, 6, 4, 4, 4]);
  const n = f.rows[6]?.source;
  assert.deepEqual(n?.iter, [3]);
  assert.deepEqual(f.diagnostics[0]?.path, ['pieces', 0, 'rows', 0, 'repeat', 0, 'row', 2]);
});

test('cote annonce faux : avertissement', () => {
  const f = knit('faux', 'cote_annonce.json');
  assert.deepEqual(f.diagnostics.map(brief), [['warning', 'side', 2]]);
  assert.ok(f.complete);
});

test('point et fil inconnus : refuses a la lecture, avec leur chemin', () => {
  const r = readPattern(text('faux', 'inconnus.json'));
  assert.equal(r.pattern, undefined);
  assert.deepEqual(r.diagnostics.map((d) => [d.code, d.path.join('/')]), [
    ['unknown-stitch', 'pieces/0/rows/0/row/1/st'],
    ['unknown-yarn', 'pieces/0/rows/0/row/2/yarn'],
  ]);
});

test('structure fausse : erreurs de lecture', () => {
  const cases: [unknown, string[]][] = [
    ['{', ['json']],
    [{ format: 'autre', version: 2, title: 't', pieces: [] }, ['format', 'version', 'empty']],
    [{ format: 'mailleur-ami', version: 1, title: 't', pieces: [{ name: 'a', construction: 'plat', castOn: { n: -1 },
      rows: [{ row: [{ st: 'k', n: 2, until: 0 }, { rep: [{ st: 'k' }] }, { x: 1 }] }, { foo: 1 }] }] },
    ['type', 'type', 'n-and-until', 'times-or-until', 'item', 'block']],
  ];
  for (const [v, codes] of cases) {
    const r = readPattern(typeof v === 'string' ? v : JSON.stringify(v));
    assert.equal(r.pattern, undefined);
    assert.deepEqual(r.diagnostics.filter((d) => d.severity === 'error').map((d) => d.code), codes);
  }
});

test('cle inconnue : avertissement seul, patron accepte', () => {
  const r = readPattern(JSON.stringify({ format: 'mailleur-ami', version: 1, title: 't', auteur: 'x',
    pieces: [{ name: 'a', construction: 'flat', castOn: { n: 2 }, rows: [{ row: [{ st: 'k', n: 2 }] }] }] }));
  assert.ok(r.pattern);
  assert.deepEqual(r.diagnostics.map((d) => [d.severity, d.code]), [['warning', 'unknown-key']]);
  assert.deepEqual(knitPattern(r.pattern)[0]?.diagnostics, []);
});
