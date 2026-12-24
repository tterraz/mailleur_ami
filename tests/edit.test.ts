import assert from 'node:assert/strict';
import { test } from 'node:test';
import { layoutChart } from '../src/chart/index.ts';
import { BASES, basePattern, newPattern } from '../src/base/index.ts';
import { EditRefused, addYarn, applyEdit, consumedBy, copyBlock, detach, duplicateStitches, pasteBlock, recolorStitches,
  related, removeRows, removeStitches, repeatAcross, repeatRows, replaceStitches, wholeRows } from '../src/edit/index.ts';
import type { ApplyOptions, Edit, Edited } from '../src/edit/index.ts';
import { knitPattern, parsePattern } from '../src/model/index.ts';
import type { Fabric, Pattern } from '../src/model/index.ts';
import { readText, writeText } from '../src/text/index.ts';
import type { Lang } from '../src/text/index.ts';
import { fixtures, load } from './outils.ts';

const PLACES: ApplyOptions = { keep: 'places', strict: true };
const ROWS: ApplyOptions = { keep: 'none', strict: false };

function pattern(body: string): Pattern {
  const r = readText(`# T\n\n${body}\n`, 'en');
  assert.ok(r.pattern, JSON.stringify(r.diagnostics));
  assert.deepEqual(r.diagnostics, []);
  return r.pattern;
}

/** Patron ecrit, sans titre ni ligne vide. */
function lines(p: Pattern): string[] {
  return writeText(p, 'en').trim().split('\n').slice(2);
}

function knitOne(p: Pattern): Fabric {
  return knitPattern(p)[0] as Fabric;
}

/** Mailles d'un rang, par leur numero d'ordre dans le travail (0 = premiere tricotee). */
function pick(p: Pattern, row: number, ...at: number[]): Set<number> {
  const nodes = knitOne(p).rows[row - 1]?.nodes ?? [];
  return new Set(at.map((i) => nodes[i] as number));
}

function rowsOf(p: Pattern, ...rows: number[]): Set<number> {
  return new Set(knitOne(p).rows.filter((r) => rows.includes(r.number)).flatMap((r) => [...r.nodes]));
}

function run(p: Pattern, nodes: ReadonlySet<number>, edit: Edit, opts = PLACES): Edited {
  return applyEdit(p, knitPattern(p), 0, nodes, edit, opts);
}

const put = (st: string): Edit => (p, f, n) => replaceStitches(p, f, n, st);
const across: Edit = repeatAcross;
const rowOp = (times: number): Edit => (p, f, n) => (times > 0 ? repeatRows(p, f, wholeRows(f, n) as Set<number>, times)
  : removeRows(p, f, wholeRows(f, n) as Set<number>));

function shape(p: Pattern): string[] {
  return knitPattern(p).map((f) => f.rows.map((r) => `${r.nodes.map((n) => f.nodes[n]?.st).join(' ')} = ${r.count}`).join('\n'));
}

test('remplacer : une maille au milieu, pres du debut ou de la fin d\'un « jusqu\'a »', () => {
  const p = pattern('CO 10 sts.\nRow 1: k to end. (10 sts)');
  assert.deepEqual(lines(run(p, pick(p, 1, 2), put('p')).pattern), ['CO 10 sts.', 'Row 1: k2, p1, k to end. (10 sts)']);
  assert.deepEqual(lines(run(p, pick(p, 1, 8), put('p')).pattern), ['CO 10 sts.', 'Row 1: k to last 2 sts, p1, k1. (10 sts)']);
  assert.deepEqual(lines(run(p, pick(p, 1, 9), put('p')).pattern), ['CO 10 sts.', 'Row 1: k to last st, p1. (10 sts)']);
  assert.deepEqual(lines(run(p, rowsOf(p, 1), put('p')).pattern), ['CO 10 sts.', 'Row 1: p to end. (10 sts)']);
});

test('remplacer puis revenir : meme texte', () => {
  const p = pattern('CO 10 sts.\nRow 1: k to end.\nRow 2: p3, k4, p3.');
  for (const [row, at] of [[1, 2], [1, 8], [2, 4], [2, 0]] as const) {
    const st = row === 1 ? 'k' : at === 4 ? 'p' : 'k'; // aspect vu de l'endroit du point d'origine
    const a = run(p, pick(p, row, at), put(st === 'k' ? 'p' : 'k'));
    assert.notDeepEqual(lines(a.pattern), lines(p));
    const b = applyEdit(a.pattern, a.fabrics, 0, a.nodes, put(st), PLACES);
    assert.deepEqual(lines(b.pattern), lines(p));
  }
});

test('remplacer : meme prise au rang d\'en dessous, refus sinon', () => {
  const p = pattern('CO 10 sts.\nRow 1: k to end. (10 sts)');
  const two = run(p, pick(p, 1, 2, 3, 4, 5), put('k2tog'));
  assert.deepEqual(lines(two.pattern), ['CO 10 sts.', 'Row 1: k2, [k2tog] 2 times, k to end. (8 sts)']);
  assert.equal(two.nodes.size, 2);
  const back = applyEdit(two.pattern, two.fabrics, 0, two.nodes, put('k'), PLACES);
  assert.deepEqual(lines(back.pattern), lines(p));
  assert.throws(() => run(p, pick(p, 1, 2, 3, 4), put('k2tog')), /se tricote sur 2 mailles : la sélection en couvre 3/);
  assert.deepEqual(lines(run(p, pick(p, 1, 3, 4, 5, 6), put('2/2LC')).pattern)[1], 'Row 1: k3, 2/2 LC, k to end. (10 sts)');
  assert.throws(() => run(p, new Set(), put('p')), EditRefused);
});

test('dentelle : jete insere avant les mailles, puis diminution sur elles ; la selection reste dessus', () => {
  const p = pattern('CO 10 sts.\nRow 1: k to end.\nRow 2: p10. (10 sts)');
  const a = run(p, pick(p, 1, 4, 5), put('yo'));
  assert.equal(lines(a.pattern)[1], 'Row 1: k4, yo, k to end.');
  assert.match(a.warning ?? '', /^Rang 2 à revoir/);
  assert.equal(a.nodes.size, 2);
  const b = applyEdit(a.pattern, a.fabrics, 0, a.nodes, put('k2tog'), PLACES);
  assert.deepEqual(lines(b.pattern), ['CO 10 sts.', 'Row 1: k4, yo, k2tog, k to end.', 'Row 2: p10. (10 sts)']);
  assert.equal(b.warning, undefined);
  const yo = pick(b.pattern, 1, 4);
  assert.throws(() => run(b.pattern, yo, put('k')), /ne prend aucune maille/);
  assert.equal(lines(run(b.pattern, yo, put('m1l')).pattern)[1], 'Row 1: k4, M1L, k2tog, k to end.');
  assert.equal(lines(run(b.pattern, pick(b.pattern, 1, 4, 5), put('k')).pattern)[1], 'Row 1: k to end.');
  assert.equal(lines(run(b.pattern, yo, removeStitches).pattern)[1], 'Row 1: k4, k2tog, k to end.');
});

test('rang envers : le point pose a l\'aspect choisi sur le diagramme', () => {
  const p = pattern('CO 6 sts.\nRow 1: k to end.\nRow 2: p to end.');
  assert.equal(lines(run(p, pick(p, 2, 1), put('p')).pattern)[2], 'Row 2: p1, k1, p to end.');
  assert.equal(lines(run(p, pick(p, 2, 1, 2), put('ssk')).pattern)[2], 'Row 2: p1, ssp, p to end.');
});

test('repetitions : la modification touche tout le motif, les mailles liees sont celles qui changent', () => {
  const p = pattern('CO 12 sts.\nRow 1 (RS): *k3, p1; rep from * to end. (12 sts)\nRow 2 (WS): *k1, p3; rep from * to end.\nRep rows 1-2 2 more times.');
  const nodes = pick(p, 3, 5);
  const f = knitOne(p);
  assert.equal(related(p, f, nodes).size, 9); // 3 motifs, 3 fois ; pas les voisines du meme « k3 »
  const r = run(p, nodes, put('p'));
  assert.equal(lines(r.pattern)[1], 'Row 1 (RS): *k1, p1, k1, p1; rep from * to end. (12 sts)');
  const changed = r.fabrics[0]?.nodes.filter((n) => n.st !== f.nodes[n.id]?.st).map((n) => n.id);
  assert.deepEqual(new Set(changed), related(p, f, nodes));
});

test('detacher : meme tricot, mailles seules ; la modification ne touche plus qu\'elles', () => {
  const p = pattern('CO 12 sts.\nRow 1 (RS): *k3, p1; rep from * to end. (12 sts)\nRow 2 (WS): *k1, p3; rep from * to end.\nRep rows 1-2 4 more times.');
  const nodes = pick(p, 5, 5);
  const d = run(p, nodes, detach, { keep: 'nodes', strict: false });
  assert.deepEqual(shape(d.pattern), shape(p));
  assert.equal(related(d.pattern, d.fabrics[0] as Fabric, nodes).size, 1);
  assert.deepEqual(lines(d.pattern), ['CO 12 sts.',
    'Row 1 (RS): *k3, p1; rep from * to end. (12 sts)', 'Row 2 (WS): *k1, p3; rep from * to end.', 'Rep rows 1-2 once more.',
    'Row 5 (RS): k3, p1, k3, p1, *k3, p1; rep from * to end. (12 sts)', 'Row 6 (WS): *k1, p3; rep from * to end.',
    'Row 7 (RS): *k3, p1; rep from * to end. (12 sts)', 'Row 8 (WS): *k1, p3; rep from * to end.', 'Rep rows 7-8 once more.']);
  const r = applyEdit(d.pattern, d.fabrics, 0, nodes, put('p'), PLACES);
  assert.equal(r.fabrics[0]?.nodes.filter((n) => n.st !== knitOne(p).nodes[n.id]?.st).length, 1);
});

test('detacher le dernier motif d\'un rang dont la longueur change', () => {
  const p = pattern('CO 8 sts.\nRows 1-4: k1, yo, k to last st, yo, k1.\nRow 5: *k1, p1; rep from * to end.');
  const last = pick(p, 5, 14, 15);
  const d = run(p, last, detach, { keep: 'nodes', strict: false });
  assert.equal(lines(d.pattern)[2], 'Row 5: *k1, p1; rep from * to last 2 sts, k1, p1.');
  const row3 = run(p, pick(p, 3, 1), detach, { keep: 'nodes', strict: false });
  assert.deepEqual(shape(row3.pattern), shape(p));
  assert.equal(related(row3.pattern, row3.fabrics[0] as Fabric, pick(p, 3, 1)).size, 1);
});

test('colonnes : doubler et supprimer depuis le premier rang, le montage suit', () => {
  const p = pattern('CO 8 sts.\nRow 1 (RS): k3, p2, k3. (8 sts)\nRow 2 (WS): p to last 3 sts, k1, p2.');
  const f = knitOne(p);
  // Colonne de la 3e maille du rang 1 : 6e du rang 2, tricote dans l'autre sens
  const column = new Set([...pick(p, 1, 2), ...pick(p, 2, 5)]);
  assert.equal(f.nodes[[...pick(p, 2, 5)][0] as number]?.st, 'k');
  const more = run(p, column, duplicateStitches, { keep: 'none', strict: true });
  assert.deepEqual(lines(more.pattern), ['CO 9 sts.', 'Row 1 (RS): k4, p2, k3. (9 sts)', 'Row 2 (WS): p to last 4 sts, k2, p2.']);
  const less = run(p, column, removeStitches, { keep: 'none', strict: true });
  assert.deepEqual(lines(less.pattern), ['CO 7 sts.', 'Row 1 (RS): k2, p2, k3. (7 sts)', 'Row 2 (WS): p to last 2 sts, p2.'].map((x) =>
    (x.startsWith('Row 2') ? 'Row 2 (WS): p to end.' : x)));
  assert.throws(() => run(p, pick(p, 2, 5), removeStitches, { keep: 'none', strict: true }), /Rang 2 : le rang d'en dessous garde ses mailles/);
});

test('rangs : supprimer et repeter, passages entiers ou partie de motif', () => {
  const p = pattern('CO 6 sts.\nRow 1 (RS): k to end.\nRow 2 (WS): p to end.\nRep rows 1-2 3 more times.\nRow 9: k6.');
  const f = knitOne(p);
  assert.equal(wholeRows(f, pick(p, 1, 0)), undefined);
  assert.deepEqual(wholeRows(f, rowsOf(p, 3, 4)), new Set([3, 4]));
  assert.deepEqual(lines(run(p, rowsOf(p, 3, 4), rowOp(0), ROWS).pattern).slice(3), ['Rep rows 1-2 2 more times.', 'Row 7: k6.']);
  assert.deepEqual(lines(run(p, rowsOf(p, 3, 4), rowOp(3), ROWS).pattern).slice(3), ['Rep rows 1-2 5 more times.', 'Row 13: k6.']);
  // Un rang du motif : retire de chaque passage ; les cotes annonces, qui alternent, disparaissent
  assert.deepEqual(lines(run(p, rowsOf(p, 4), rowOp(0), ROWS).pattern), ['CO 6 sts.', 'Rows 1-4: k to end.', 'Row 5: k6.']);
  assert.deepEqual(lines(run(p, rowsOf(p, 9), rowOp(2), ROWS).pattern).slice(4), ['Rows 9-10: k6.']);
  assert.throws(() => run(p, rowsOf(p, 1, 2, 3, 4, 5, 6, 7, 8, 9), rowOp(0), ROWS), /aucun rang/);
  assert.throws(() => run(p, rowsOf(p, 8, 9), rowOp(2), ROWS), /ne se suivent pas/);
  assert.deepEqual(lines(run(p, rowsOf(p, 1, 2, 3, 4, 5, 6, 7, 8, 9), rowOp(2), ROWS).pattern).at(-1), 'Rep rows 1-9 once more.');
});

test('repeter un motif sur le rang, lisieres gardees', () => {
  const p = pattern('CO 14 sts.\nRow 1: k3, p2, k9.\nRow 2: p to end.');
  const a = run(p, pick(p, 1, 1, 2, 3, 4), across);
  assert.equal(lines(a.pattern)[1], 'Row 1: k1, *k2, p2; rep from * to last st, k1.');
  assert.throws(() => run(p, pick(p, 1, 0, 1, 2, 3, 4, 5, 6, 7), across), /ne tient qu'une fois/);
  assert.throws(() => run(p, pick(p, 1, 1, 3), across), /plusieurs morceaux/);
  assert.equal(lines(run(p, pick(p, 1, 3), across).pattern)[1], 'Row 1: p to end.');
  const short = pattern('CO 14 sts.\nRow 1: k1, p1, k6, turn.\nRow 2: p to end.');
  assert.equal(lines(run(short, pick(short, 1, 0, 1), across).pattern)[1], 'Row 1: [k1, p1] 4 times, turn.');
});

test('copier, coller : aspect garde d\'un cote a l\'autre, rangs ecrits ensemble detaches', () => {
  const p = newPattern('T', 12, 8, 'flat');
  let e = run(p, pick(p, 1, 0), put('p'));
  assert.equal(lines(e.pattern)[1], 'Row 1: p1, k to end.');
  // Damier 2 x 2 sur les rangs 1 et 2
  const q = pattern('CO 6 sts.\nRow 1: p1, k5.\nRow 2: p4, k1, p1.\nRow 3: k6.\nRow 4: p6.\nRow 5: k6.');
  const chart = layoutChart(knitOne(q));
  const clip = copyBlock(q, knitOne(q), chart, new Set([...pick(q, 1, 0, 1), ...pick(q, 2, 4, 5)]));
  assert.deepEqual(clip.rows.map((r) => r?.units.map((u) => u.st)), [['k', 'p'], ['p', 'k']]);
  const at = (row: number, n: number): Edited => run(q, pick(q, row, n), (x, f, nodes) => pasteBlock(x, f, layoutChart(f), nodes, clip));
  assert.deepEqual(lines(at(3, 2).pattern).slice(3, 5), ['Row 3: k2, p1, k3.', 'Row 4: p2, k1, p3.']);
  assert.deepEqual(lines(at(4, 3).pattern).slice(4), ['Row 4: p3, k1, p2.', 'Row 5: k3, p1, k2.']);
  assert.throws(() => at(5, 0), /dépasse/);
  // Sur « rangs 1-2 repetes 4 fois » : le bloc de quatre rangs ne peut s'ecrire qu'a part
  const four = copyBlock(q, knitOne(q), chart, new Set([1, 2, 3, 4].flatMap((r) => [...pick(q, r, ...(r % 2 === 1 ? [0, 1] : [4, 5]))])));
  e = run(p, pick(p, 3, 0), (x, f, nodes) => pasteBlock(x, f, layoutChart(f), nodes, four));
  assert.deepEqual(lines(e.pattern), ['CO 12 sts.', 'Row 1: k to end.', 'Row 2: p to end.', 'Row 3: p1, k to end.',
    'Row 4: p to last 2 sts, k1, p1.', 'Row 5: k to end.', 'Row 6: p to end.', 'Row 7: k to end.', 'Row 8: p to end.']);
});

/** Point et fil de chaque maille d'une piece, par numero ; le fil principal n'est pas nomme. */
function look(p: Pattern, piece: number): string[] {
  const f = knitPattern(p)[piece] as Fabric;
  return f.nodes.map((n) => {
    const yarn = f.loops[n.outputs[0] ?? -1]?.yarn;
    return `${n.st} ${yarn === undefined || yarn === p.pieces[piece]?.yarn ? '' : yarn}`;
  });
}

/** Damier de deux couleurs, `w` mailles sur `h` rangs, copie d'un autre patron. */
function checks(w: number, h: number) {
  const { pattern: p } = addYarn(newPattern('Motif', w, h, 'round'), '#aa0000');
  const f = knitOne(p);
  const odd = new Set(f.rows.flatMap((r) => r.nodes.filter((_, i) => (r.number + i) % 2 === 1)));
  const q = run(run(p, odd, detach, { keep: 'nodes', strict: false }).pattern, odd, (x, g, n) => recolorStitches(x, g, n, 'B')).pattern;
  const g = knitOne(q);
  return copyBlock(q, g, layoutChart(g), new Set(g.rows.flatMap((r) => r.nodes)));
}

test('coller sur des rangs repetes : seule la place choisie change, le fil manquant est ajoute', () => {
  const base = BASES.find((b) => b.title === 'Pull à plat, cousu');
  assert.ok(base);
  const values = Object.values(base.sizes)[2]?.values;
  assert.ok(values);
  const p = basePattern(base, values, { sts: 22, rows: 30 });
  assert.equal(p.yarns, undefined);
  for (const [w, h] of [[1, 1], [4, 2], [4, 4], [12, 24]] as const) {
    const clip = checks(w, h);
    for (const [piece, row] of [[0, 41], [0, 3], [3, 41]] as const) {
      const fabrics = knitPattern(p);
      const f = fabrics[piece] as Fabric;
      const at = new Set([f.rows[row - 1]?.nodes[20] as number]);
      const e = applyEdit(p, fabrics, piece, at, (x, g, n) => pasteBlock(x, g, layoutChart(g), n, clip), PLACES);
      const [before, after] = [look(p, piece), look(e.pattern, piece)];
      const changed = f.nodes.filter((n) => before[n.id] !== after[n.id]);
      const red = f.nodes.filter((n) => after[n.id]?.endsWith(' B'));
      const where = `${w} x ${h}, piece ${piece}, rang ${row}`;
      assert.equal(after.length, before.length, where);
      assert.equal(red.length, Math.ceil((w * h) / 2), where);
      assert.ok(changed.every((n) => n.row >= row && n.row < row + h), where);
      if (row === 41) assert.deepEqual(changed, red, where); // sur du jersey, seule la couleur change
      assert.deepEqual(Object.keys(e.pattern.yarns ?? {}), ['A', 'B']);
      assert.deepEqual(parsePattern(e.pattern).diagnostics, [], where);
    }
  }
});

test('coller : un fil deja nomme garde sa teinte, les autres pieces ne changent pas', () => {
  const p = addYarn(newPattern('T', 12, 8, 'flat'), '#00aa00').pattern;
  const e = run(p, pick(p, 1, 3), (x, f, n) => pasteBlock(x, f, layoutChart(f), n, checks(2, 2)));
  assert.equal(e.pattern.yarns?.['B']?.color, '#00aa00');
  const plain = newPattern('T', 12, 8, 'flat');
  const own = copyBlock(plain, knitOne(plain), layoutChart(knitOne(plain)), pick(plain, 1, 0, 1));
  assert.equal(run(plain, pick(plain, 3, 3), (x, f, n) => pasteBlock(x, f, layoutChart(f), n, own)).pattern.yarns, undefined);
});

test('fils : ajouter, colorer, revenir', () => {
  const p = newPattern('T', 6, 2, 'round');
  const { pattern: q, key } = addYarn(p, '#aa0000');
  assert.deepEqual([key, Object.keys(q.yarns ?? {}), q.pieces[0]?.yarn], ['B', ['A', 'B'], 'A']);
  const red = run(q, pick(q, 1, 2), (x, f, n) => recolorStitches(x, f, n, 'B'));
  assert.match(lines(red.pattern).join('\n'), /Rnds 1-2: k2, k1 in B, k to end\./);
  assert.deepEqual(run(red.pattern, red.nodes, (x, f, n) => recolorStitches(x, f, n, undefined)).pattern, q);
});

test('rayure : une maille reprend le fil de la piece ; copiee, elle garde la couleur du rang', () => {
  const base = addYarn(newPattern('T', 6, 4, 'round'), '#aa0000').pattern;
  const [piece] = base.pieces;
  assert.ok(piece);
  const row = (yarn?: string) => ({ row: [{ st: 'k', until: 0 }], ...(yarn ? { yarn } : {}) });
  const p: Pattern = { ...base, pieces: [{ ...piece, rows: [row(), row('B'), row()] }] };
  const e = run(p, pick(p, 2, 1), (x, f, n) => recolorStitches(x, f, n, undefined));
  assert.match(lines(e.pattern).join('\n'), /k1, k1 in A, k to end/);
  assert.deepEqual(run(e.pattern, pick(p, 2, 1), (x, f, n) => recolorStitches(x, f, n, 'B')).pattern, p);
  const clip = copyBlock(p, knitOne(p), layoutChart(knitOne(p)), pick(p, 2, 1));
  assert.deepEqual(clip.rows[0]?.units, [{ st: 'k', yarn: 'B' }]);
});

test('comptes annonces : recalcules, sauf ceux qui etaient deja faux', () => {
  const p = readText('# T\n\nCO 10 sts.\nRow 1: k to end. (12 sts)\nRow 2: p to end. (10 sts)\n', 'en').pattern as Pattern;
  assert.deepEqual(lines(run(p, pick(p, 2, 0, 1), put('k2tog')).pattern).slice(1), ['Row 1: k to end. (12 sts)', 'Row 2: p2tog, p to end. (9 sts)']);
});

/** Generateur pseudo-aleatoire a graine (mulberry32). */
function random(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

for (const name of fixtures('justes')) {
  test(`${name} : modifications tirees au hasard, patron toujours valide et relu a l'identique`, () => {
    const rnd = random(name.length * 7919);
    const int = (n: number): number => Math.floor(rnd() * n);
    const symbols = ['k', 'p', 'yo', 'k2tog', 'ssk', 'k3tog', 'kfb', 'm1l', 'sl', '2/2LC', 'bo'];
    let done = 0;
    let p = load('justes', name);
    for (let step = 0; step < 150; step++) {
      if (step % 10 === 0) p = load('justes', name);
      const f = knitOne(p);
      const row = f.rows[int(f.rows.length)];
      if (!row || row.nodes.length === 0) continue;
      const a = int(row.nodes.length);
      const nodes = new Set(row.nodes.slice(a, a + 1 + int(5)));
      const whole = new Set(row.nodes);
      const symbol = symbols[int(symbols.length)] as string;
      const [target, edit, opts]: [Set<number>, Edit, ApplyOptions] = ([
        [nodes, put(symbol), PLACES], [nodes, put(symbol), PLACES], [nodes, detach, { keep: 'nodes', strict: false }],
        [nodes, removeStitches, { keep: 'none', strict: true }], [nodes, duplicateStitches, { keep: 'none', strict: true }],
        [nodes, across, PLACES], [whole, rowOp(0), ROWS], [whole, rowOp(2), ROWS],
      ] as [Set<number>, Edit, ApplyOptions][])[int(8)] as [Set<number>, Edit, ApplyOptions];
      let r: Edited;
      try {
        r = run(p, target, edit, opts);
      } catch (e) {
        assert.ok(e instanceof EditRefused, (e as Error).stack);
        continue;
      }
      done++;
      assert.deepEqual(parsePattern(JSON.parse(JSON.stringify(r.pattern))).diagnostics, [], JSON.stringify(r.pattern));
      if (edit === detach) {
        assert.deepEqual(shape(r.pattern), shape(p));
        assert.equal(related(r.pattern, r.fabrics[0] as Fabric, nodes).size, nodes.size);
      }
      const g = r.fabrics[0] as Fabric;
      const lowest = Math.min(...[...related(p, f, target)].map((id) => f.nodes[id]?.row ?? 0));
      if (opts.keep === 'places' && edit !== across && g.rows[lowest - 1]?.needle) {
        const taken = (x: Fabric): number => consumedBy(x, x.rows[lowest - 1]?.nodes ?? []);
        assert.equal(taken(g), taken(f), 'le rang prend les memes mailles');
      }
      for (const lang of ['fr', 'en'] as Lang[]) {
        const back = readText(writeText(r.pattern, lang), lang);
        assert.deepEqual(back.diagnostics, [], writeText(r.pattern, lang));
        assert.deepEqual(shape(back.pattern as Pattern), shape(r.pattern));
      }
      p = r.pattern;
      if (!g.complete) p = load('justes', name);
    }
    assert.ok(done > 40, `${done} modifications faites`);
  });
}

test('modifier une piece dont une autre part : la piece ou l\'assemblage a revoir est annonce', () => {
  const sock = load('justes', 'chaussette_talon_rapporte.json');
  const edit = (p: Pattern, row: number, at: number[], st: string): Edited => {
    const f = knitOne(p);
    return applyEdit(p, knitPattern(p), 0, new Set(at.map((i) => f.rows[row - 1]?.nodes[i] as number)), put(st), PLACES);
  };
  assert.match(edit(sock, 5, [0], 'k').warning ?? '', /^Pièce « talon » à revoir/);
  assert.equal(edit(sock, 2, [0], 'p').warning, undefined);
  // rangs repetes : la bande entiere changerait ; un dernier rang a part ne touche que l'assemblage
  const ring = pattern('## a\n\nCO 6 sts (provisional).\nRow 1: k to end.\nRow 2: p to end.\n\n'
    + 'Graft: 6 sts from needle of "a"; 6 sts from provisional cast-on of "a".');
  assert.match(edit(ring, 2, [0, 1], 'k2tog').warning ?? '', /^Assemblage à revoir/);
});

test('piece partie d\'une autre : doubler une colonne depuis le premier rang est refuse', () => {
  const p = pattern('## a\n\nCO 6 sts.\nRow 1: k to end.\n\n## b\n\nStart: 6 sts from needle of "a".\nRow 1: k to end.');
  const f = knitPattern(p);
  const first = new Set([f[1]?.rows[0]?.nodes[2] as number]);
  assert.throws(() => applyEdit(p, f, 1, first, duplicateStitches, ROWS), (e) => e instanceof EditRefused && /autre pièce/.test(e.message));
});
