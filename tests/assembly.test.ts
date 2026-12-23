import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assemble, parsePattern } from '../src/model/index.ts';
import type { Assembly, Fabric, Pattern } from '../src/model/index.ts';
import { readText, writeText } from '../src/text/index.ts';
import type { Lang } from '../src/text/index.ts';
import { load } from './outils.ts';

/** Pieces ecrites en anglais, tricotees puis assemblees. */
function made(body: string): Assembly {
  const r = readText(`# T\n\n${body}\n`, 'en');
  assert.ok(r.pattern, JSON.stringify(r.diagnostics));
  return assemble(r.pattern);
}

function codes(a: Assembly): string[] {
  return [...a.fabrics.flatMap((f) => f.diagnostics), ...a.joins].map((d) => `${d.severity} ${d.code}`);
}

/** Ou l'on pique pour chaque maille de depart : [rang de la boucle, place sur l'aiguille de ce rang, de droite a gauche]. */
function origins(a: Assembly, piece: number): ([number, number] | string)[] {
  const f = a.fabrics[piece] as Fabric;
  return f.start.map((l) => {
    const o = f.loops[l]?.origin;
    const st = f.nodes[f.loops[l]?.node as number]?.st as string;
    if (!o) return st;
    const from = a.fabrics[o.piece] as Fabric;
    const row = from.nodes[from.loops[o.loop]?.node as number]?.row as number;
    const needle = row === 0 ? from.start : (from.rows[row - 1]?.needle ?? []);
    return [row, needle.indexOf(o.loop)];
  });
}

const ROW = { row: [{ st: 'k', until: 0 }] };

const seq = (n: number, f: (i: number) => [number, number]): [number, number][] => Array.from({ length: n }, (_, i) => f(i));

test('talon rapporte : boucles du dessous puis pieds du dessus, dans le sens du tour', () => {
  const a = assemble(load('justes', 'chaussette_talon_rapporte.json'));
  assert.deepEqual(codes(a), []);
  assert.deepEqual(origins(a, 1), [
    ...seq(8, (i) => [4, i]), 'pu', // sous le fil : rang 4, de droite a gauche
    ...seq(8, (i) => [5, 7 - i]), 'pu', // au-dessus : mailles du fil, de gauche a droite
  ]);
  assert.deepEqual(a.fabrics[1]?.rows.map((r) => r.count), [18, 14, 10]);
});

test('talon rapporte : une maille de moins ou de plus au-dessus, pas deux', () => {
  const heel = (n: number): Assembly => made(`## a\n\nCO 16 sts and join in the round.\nRnd 1: k to end.\nRnd 2: waste k8, k to end.\n\n`
    + `## b\n\nStart in the round: 8 sts below waste yarn of "a"; ${n} sts above waste yarn of "a".\nRnd 1: k to end.`);
  for (const n of [7, 8, 9]) assert.deepEqual(codes(heel(n)), [], `${n}`);
  for (const n of [6, 10]) assert.deepEqual(codes(heel(n)), ['error waste-count'], `${n}`);
});

test('gilet a steek : releve en dedans du rentre, bas en haut a droite, haut en bas a gauche', () => {
  const a = assemble(load('justes', 'gilet_steek.json'));
  assert.deepEqual(codes(a), []);
  const right = origins(a, 1) as [number, number][];
  const left = origins(a, 2) as [number, number][];
  assert.ok(right.every(([, k]) => k === 2), 'troisieme maille depuis la coupe');
  assert.ok(left.every(([, k]) => k === 17), 'troisieme maille avant la coupe');
  const rows = right.map(([r]) => r);
  assert.equal(new Set(rows).size, 12);
  assert.deepEqual(rows, [...rows].sort((x, y) => x - y));
  assert.deepEqual(left.map(([r]) => r), [...left.map(([r]) => r)].sort((x, y) => y - x));
  assert.ok(rows.every((r) => r >= 1 && r <= 16));
  // L'encolure prend ce que les epaules laissent sur l'aiguille.
  assert.deepEqual(origins(a, 3).map((o) => o[1]), [0, 1, 6, 7, 8, 9, 14, 15]);
});

test('montage provisoire : boucles du montage reprises de gauche a droite', () => {
  const a = made('## a\n\nCO 6 sts (provisional).\nRow 1: k to end.\n\n## b\n\nStart: 6 sts from provisional cast-on of "a".\nRow 1: k to end.');
  assert.deepEqual(codes(a), []);
  assert.deepEqual(origins(a, 1), seq(6, (i) => [0, 5 - i]));
});

test('montage ordinaire : pas de boucles a reprendre, mais un bord ou relever', () => {
  const b = (take: string): Assembly => made(`## a\n\nCO 6 sts.\nRow 1: k to end.\n\n## b\n\nStart: 6 sts ${take} of "a".\nRow 1: k to end.`);
  assert.deepEqual(codes(b('from provisional cast-on')), ['error not-provisional']);
  assert.deepEqual(codes(b('picked up along bottom edge')), []);
});

test('mailles en attente : de droite a gauche, que le rang soit endroit ou envers', () => {
  for (const [row, more] of [[1, ''], [2, 'Row 1: k to end.\n']] as const) {
    const a = made(`## a\n\nCO 10 sts.\n${more}Row ${row}: k2, hold 3 sts, k5.\n\n## b\n\nStart: 3 sts on hold from "a".\nRow 1: k to end.`);
    assert.deepEqual(codes(a), [], `rang ${row}`);
    // rang envers : la premiere maille tricotee est a gauche
    assert.deepEqual(origins(a, 1).map((o) => o[1]), row === 1 ? [2, 3, 4] : [5, 6, 7], `rang ${row}`);
    assert.equal(a.fabrics[0]?.live.length, 7);
  }
});

test('mailles en attente a plusieurs rangs : le rang est a preciser', () => {
  const b = (where: string): Assembly => made('## a\n\nCO 10 sts.\nRow 1: k7, hold 3 sts.\nRow 2: k4, hold 3 sts.\n\n'
    + `## b\n\nStart: 3 sts on hold from "a"${where}.\nRow 1: k to end.`);
  assert.deepEqual(codes(b('')).filter((c) => c.startsWith('error')), ['error ambiguous-row']);
  assert.deepEqual(codes(b(', row 2')), ['warning loops-forgotten']);
});

test('erreurs : piece inconnue, trop de mailles, mailles reprises deux fois, tricot en rond non coupe', () => {
  const b = (start: string, a = 'CO 6 sts.\nRow 1: k to end.'): string[] =>
    codes(made(`## a\n\n${a}\n\n## b\n\nStart: ${start}.\nRow 1: k to end.`));
  assert.deepEqual(b('3 sts from needle of "c"'), ['error unknown-piece']);
  assert.deepEqual(b('7 sts from needle of "a"'), ['error not-enough-loops']);
  assert.deepEqual(b('3 sts from needle of "a", after 4 sts'), ['error not-enough-loops']);
  assert.deepEqual(b('4 sts from needle of "a"; 3 sts from needle of "a", after 3 sts'), ['error already-taken']);
  assert.deepEqual(b('3 sts on hold from "a"'), ['error no-source']);
  assert.deepEqual(b('1 st picked up along right edge of "a"', 'CO 6 sts and join in the round.\nRnd 1: k to end.'), ['error not-cut']);
  assert.deepEqual(b('3 sts picked up along right edge of "a"'), ['warning dense-pickup']);
  assert.deepEqual(b('3 sts picked up along top edge of "a"'), ['error no-source']);
  assert.deepEqual(b('6 sts picked up along top edge of "a"', 'CO 6 sts.\nRow 1: k to end.\nBO all sts.'), []);
});

test('piece fausse : celle qui en part le dit et s\'arrete', () => {
  const a = made('## a\n\nCO 6 sts.\nRow 1: k7.\n\n## b\n\nStart: 6 sts from needle of "a".\nRow 1: k to end.');
  assert.deepEqual(codes(a), ['error not-enough-loops', 'error source-incomplete']);
  assert.equal(a.fabrics[1]?.complete, false);
});

test('assemblages : autant de mailles des deux cotes, mailles ouvertes', () => {
  const j = (line: string): string[] => codes(made(`## a\n\nCO 6 sts.\nRow 1: k to end.\n\n## b\n\nCO 8 sts.\nRow 1: k to end.\n\n${line}`));
  assert.deepEqual(j('Graft: 6 sts from needle of "a"; 6 sts from needle of "b".'), []);
  assert.deepEqual(j('Graft: 6 sts from needle of "a"; 8 sts from needle of "b".'), ['error join-count']);
  assert.deepEqual(j('Three-needle bind-off: 6 sts from needle of "a"; 6 sts picked up along bottom edge of "b".'), ['error join-closed']);
  assert.deepEqual(j('Sew: 6 sts picked up along bottom edge of "a"; 8 sts picked up along bottom edge of "b".'), []);
  assert.deepEqual(j('Graft: 4 sts from needle of "a"; 4 sts from needle of "a".'), ['error already-taken']);
});

test('format : champs refuses et bords mal ecrits', () => {
  const b = (piece: object, joins?: unknown): string[] => parsePattern({ format: 'mailleur-ami', version: 1, title: 't',
    pieces: [{ name: 'a', construction: 'flat', castOn: { n: 4 }, rows: [ROW] }, { name: 'b', construction: 'flat', rows: [ROW], ...piece }],
    ...(joins === undefined ? {} : { joins }) }).diagnostics.map((d) => `${d.path.join('.')} ${d.code}`);
  const edge = { take: 'needle', of: 'a', n: 4 };
  assert.deepEqual(b({ start: [edge] }), []);
  assert.deepEqual(b({ start: [edge], castOn: { n: 2 } }), ['pieces.1.start cast-on-and-start']);
  assert.deepEqual(b({ start: [edge], cut: true }), ['pieces.1.cut cut-flat']);
  assert.equal(b({ start: [] }).length, 1);
  assert.equal(b({ start: [{ ...edge, inset: 2 }] }).length, 1);
  assert.equal(b({ start: [{ take: 'right-edge', of: 'a', n: 2, rows: [3, 1] }] }).length, 1);
  assert.equal(b({ start: [edge] }, [{ join: 'graft', a: { take: 'new', n: 3 }, b: edge }]).length > 0, true);
  assert.equal(b({ start: [edge] }, [{ join: 'graft', a: edge }]).length, 1);
});

for (const name of ['chaussette_talon_rapporte.json', 'gilet_steek.json', 'montage_provisoire.json']) {
  test(`${name} : ecrit puis relu a l'identique`, () => {
    const p = load('justes', name);
    for (const lang of ['fr', 'en'] as Lang[]) {
      const r = readText(writeText(p, lang), lang);
      assert.deepEqual(r.diagnostics, []);
      assert.deepEqual(r.pattern, p as Pattern);
    }
  });
}

test('toutes les prises, ecrites puis relues dans les deux langues', () => {
  const p: Pattern = { format: 'mailleur-ami', version: 1, title: 't', pieces: [
    { name: 'dos ; "x"', construction: 'round', castOn: { n: 4 }, cut: true, rows: [ROW] },
    { name: 'b', construction: 'flat', rows: [ROW], start: [
      { take: 'held', of: 'dos', n: 1, after: 1, row: 3 }, { take: 'waste-below', of: 'dos', n: 2, row: 4 },
      { take: 'waste-above', of: 'dos', n: 1, row: 4 }, { take: 'left-edge', of: 'dos', n: 5, rows: [2, 9], inset: 1 },
      { take: 'right-edge', of: 'dos', n: 1 }, { take: 'top-edge', of: 'dos', n: 3 }, { take: 'bottom-edge', of: 'dos', n: 3 },
      { take: 'cast-on', of: 'dos', n: 1 }, { take: 'new', n: 1 }, { take: 'new', n: 6 }, { take: 'pick-up', n: 2 }] }],
  joins: [{ join: 'sew', a: { take: 'left-edge', of: 'b', n: 4 }, b: { take: 'top-edge', of: 'dos', n: 1, rows: [5, 6] } }] };
  for (const lang of ['fr', 'en'] as Lang[]) {
    const r = readText(writeText(p, lang), lang);
    assert.deepEqual(r.diagnostics, []);
    assert.deepEqual(r.pattern, p);
  }
});
