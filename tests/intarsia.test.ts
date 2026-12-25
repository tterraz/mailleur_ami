import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bobbinLengths, floatsByYarn, steps, yardage } from '../src/app/index.ts';
import { chartGeometry, layoutChart, startsRight } from '../src/chart/index.ts';
import { applyEdit } from '../src/edit/index.ts';
import { FORMAT, VERSION, busiest, knitPattern, parsePattern, rowStrands, strands, traceBobbins, workOrder } from '../src/model/index.ts';
import type { Fabric, Item, Pattern, RowRecord } from '../src/model/index.ts';
import { blank, placeAll, planMotif, techniqueNotes } from '../src/motif/index.ts';
import type { Placing, Technique } from '../src/motif/index.ts';
import { readText, writeText } from '../src/text/index.ts';
import { bobbinNeeds, bobbinsOfRow, joinOfRound } from '../src/web/yarn_text.ts';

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
  assert.deepEqual(strands(['a', ...Array.from({ length: 9 }, () => undefined), 'a']), ['a']); // mailles en attente : le meme fil
  assert.deepEqual(busiest([['a'], ['a', 'b', 'a'], ['a', 'b']]), { most: 3, row: 1 });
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

/** Piece en intarsia dessinee par ses couleurs, premier rang en bas : une lettre par maille, de droite a gauche. */
function drawn(rows: readonly string[], construction: 'flat' | 'round' = 'flat'): Fabric {
  const items = (line: string, st: string): Item[] => [...line].map((yarn) => ({ st, yarn }));
  const p: Pattern = { format: FORMAT, version: VERSION, title: 'Essai', yarns: { A: { color: '#ffffff' }, B: { color: '#c03030' } }, pieces: [{ name: 'Dos', construction, intarsia: true, yarn: 'A',
    castOn: { n: rows[0]!.length }, rows: rows.map((line, i) => ({ row: construction === 'round' || i % 2 === 0 ? items(line, 'k') : items([...line].reverse().join(''), 'p') })) }] };
  const [f] = knitPattern(p);
  assert.deepEqual(f?.diagnostics, []);
  return f as Fabric;
}
const traced = (rows: readonly string[]): string[] => traceBobbins(drawn(rows), 'A').map((b) => `${b.yarn} ${b.stitches}/${b.passed} rangs ${b.from}-${b.to}`);

test('chaque pelote est suivie de rang en rang', () => {
  // un carre : le fond se separe en deux, une seule pelote continue au-dessus
  assert.deepEqual(traced(['AAAAAAAAAA', 'AAABBBBAAA', 'AAABBBBAAA', 'AAAAAAAAAA']), ['A 36/0 rangs 0-4', 'B 8/0 rangs 2-3', 'A 6/0 rangs 2-3']);
  // une diagonale reste la meme pelote ; un motif plus loin en demande une autre
  assert.deepEqual(traced(['BBAAAAAAAA', 'ABBAAAAAAA', 'AABBAAAAAA', 'AAABBAAAAA']).filter((x) => x.startsWith('B')), ['B 8/0 rangs 1-4']);
  assert.deepEqual(traced(['BBAAAAAABB', 'BBAAAAAABB']).filter((x) => x.startsWith('B')), ['B 4/0 rangs 1-2', 'B 4/0 rangs 1-2']);
  // repris au meme endroit apres quatre rangs d'attente, pas apres cinq
  const gap = (n: number): string[] => ['BBB', ...Array.from({ length: n }, () => 'AAA'), 'BBB'];
  assert.equal(traced(gap(4)).filter((x) => x.startsWith('B')).length, 1);
  assert.equal(traced(gap(5)).filter((x) => x.startsWith('B')).length, 2);
  // trois mailles : le fil passe derriere
  assert.deepEqual(traced(['BBAAABB']), ['A 10/0 rangs 0-1', 'B 4/3 rangs 1-1']);
});

test('longueur de chaque pelote : bouts compris, la plus longue d\'abord ; en clair', () => {
  const gauge = { sts: 20, rows: 28 };
  const { fabrics: [f], pattern } = placed('flat', 'intarsia');
  const all = bobbinLengths(f as Fabric, gauge);
  assert.deepEqual([...all].map(([yarn, list]) => [yarn, list.length]), [['A', 2], ['B', 1]]);
  const [long, short] = all.get('A') as [number, number];
  assert.ok(long > short && short > 0.3);
  // ensemble : la longueur du fil, plus deux bouts de 15 cm par pelote
  const whole = yardage([f as Fabric], gauge);
  for (const [yarn, list] of all) assert.ok(Math.abs(list.reduce((a, b) => a + b, 0) - 0.3 * list.length - (whole.get(yarn) as number)) < 1e-9, yarn);
  assert.match(bobbinNeeds([f as Fabric], pattern, gauge)[0] as string, /^Intarsia, Dos : 2 pelotes de écru \([\d,]+ et [\d,]+ m\), 1 pelote de .+ \(1,5 m\) ; /);
});

test('intarsia en rond : un tour sur deux au retour, relie au debut du tour', () => {
  const { notes, fabrics: [f], pattern } = placed('round', 'intarsia');
  assert.match(notes.join(' '), /en aller et retour/);
  const round = f as Fabric;
  assert.deepEqual(round.rows.filter((r) => r.back).map((r) => r.number), [6, 8]); // motif : tours 5 a 8
  const at = (n: number): RowRecord => round.rows[n - 1] as RowRecord;
  assert.deepEqual([4, 5, 6, 8, 9].map((n) => joinOfRound(round, at(n))?.includes('surjet')), [undefined, true, false, false, undefined]);
  assert.deepEqual(workOrder(at(6)), [...at(6).nodes].reverse());
  const list = steps(pattern, round, 0, 'fr');
  assert.deepEqual([list[5]?.side, list[6]?.side], [undefined, 'WS']);
  assert.match(list[6]?.lines[0]?.map((x) => x.text).join('') ?? '', /^10 m\. env\., 10 m\. env\. en B, 10 m\. env\.$/);
  // sur le diagramme, son numero passe a gauche
  const chart = layoutChart(round);
  assert.deepEqual([5, 6].map((n) => startsRight(chart, chart.rows[n - 1]!)), [true, false]);
  assert.equal(chartGeometry(chart, { cell: 10 }).left, 20);
  assert.match(bobbinNeeds([round], pattern)[0] as string, /aller et retour/);
  assert.match(writeText(pattern, 'fr'), /^Couleurs en intarsia : en rond, /m);
  for (const lang of ['fr', 'en'] as const) assert.deepEqual([readText(writeText(pattern, lang), lang).diagnostics, readText(writeText(pattern, lang), lang).pattern?.pieces[0]?.intarsia], [[], true]);
});

test('intarsia en rond : les tours a l\'envers evitent les augmentations ; sinon, la piece se tricote a plat', () => {
  const lines = (at: readonly number[]): Fabric => {
    const p: Pattern = { format: FORMAT, version: VERSION, title: 'Essai', yarns: { A: { color: '#ffffff' }, B: { color: '#c03030' } }, pieces: [{ name: '', construction: 'round', intarsia: true, yarn: 'A', castOn: { n: 12 },
      rows: [{ row: [all('k')] }, ...[1, 2, 3, 4].map((i) => ({ row: [...(at.includes(i) ? [{ st: 'm1l' }] : []), { st: 'k', n: 4 }, { st: 'k', n: 4, yarn: 'B' }, all('k')] }))] }] };
    const [f] = knitPattern(p);
    assert.deepEqual(f?.diagnostics, []);
    return f as Fabric;
  };
  const back = (f: Fabric): number[] => f.rows.filter((r) => r.back).map((r) => r.number);
  assert.deepEqual([back(lines([])), back(lines([1, 3])), back(lines([2, 4])), back(lines([1, 2]))], [[3, 5], [3, 5], [2, 4], []]);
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
