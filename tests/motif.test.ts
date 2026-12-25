import assert from 'node:assert/strict';
import { test } from 'node:test';
import { layoutChart } from '../src/chart/index.ts';
import { BASES, PLAIN, basePattern, newPattern } from '../src/base/index.ts';
import { addYarn, applyEdit } from '../src/edit/index.ts';
import { FORMAT, VERSION, knitPattern, parsePattern } from '../src/model/index.ts';
import type { Fabric, Join, Pattern, Piece, SourceEdge } from '../src/model/index.ts';
import { SAMPLES, STARTERS, blank, colorAt, cropBetween, fill, flipAcross, flipAlong, fromPixels, isBlank, line, longFloats, mirrored, motifFile, paint, placeAll, placeMotif, plainRows, planGarment, planMotif,
  readMotifs, resize, rowColors, rowsFor, shift, takeMotif, withoutColor, writeMotifs } from '../src/motif/index.ts';
import type { Motif, Placing } from '../src/motif/index.ts';
import { readText, writeText } from '../src/text/index.ts';

/** Motif ecrit du haut vers le bas, comme on le voit : « . » le fond, puis les chiffres des teintes. */
function draw(...rows: string[]): Motif {
  const m = blank('essai', rows[0]?.length ?? 0, rows.length, ['#203050', '#f0f0f0', '#c03030']);
  return { ...m, cells: [...rows].reverse().flatMap((r) => [...r].map((c) => (c === '.' ? 0 : Number(c)))) };
}

const seen = (m: Motif): string[] => Array.from({ length: m.height }, (_, i) =>
  Array.from({ length: m.width }, (_, x) => colorAt(m, x, m.height - 1 - i) || '.').join(''));

const DIAMOND = draw('..1..', '.1.1.', '1...1', '.1.1.');
const HOW: Placing = { layout: 'once', first: 1, last: 1, align: 'centre', edge: 0, complete: false };

test('dessin : trait, remplissage, miroirs, decalage, taille', () => {
  assert.deepEqual(line({ x: 0, y: 0 }, { x: 3, y: 1 }).map((p) => `${p.x}${p.y}`), ['00', '10', '21', '31']);
  const frame = draw('111.', '1.1.', '111.');
  assert.deepEqual(seen(fill(frame, { x: 1, y: 1 }, 2)), ['111.', '121.', '111.']);
  assert.deepEqual(seen(fill(frame, { x: 3, y: 0 }, 2)), ['1112', '1.12', '1112']);
  const corner = draw('...', '1..');
  assert.deepEqual([seen(flipAcross(corner)), seen(flipAlong(corner))], [['...', '..1'], ['1..', '...']]);
  assert.deepEqual(seen(shift(corner, -1, 1)), ['..1', '...']);
  assert.deepEqual(seen(paint(blank('', 3, 2, []), mirrored(corner, [{ x: 0, y: 0 }], true, true), 1)), ['1.1', '1.1']);
  assert.deepEqual(seen(resize(corner, 4, 3)), ['....', '....', '1...']);
  assert.deepEqual(seen(resize(corner, 2, 1)), ['1.']);
  assert.deepEqual(seen(paint(corner, [{ x: 9, y: 9 }], 1)), seen(corner));
  const three = withoutColor(draw('12.'), 1);
  assert.deepEqual([seen(three), three.colors.length], [['.1.'], 2]);
  assert.ok(isBlank(blank('', 2, 2, ['#000000'])));
});

test('fichier : relu a l\'identique, motif abime laisse de cote', () => {
  assert.deepEqual(readMotifs(writeMotifs([DIAMOND])), [DIAMOND]);
  assert.equal(readMotifs('{"format":"autre"}'), undefined);
  assert.equal(readMotifs('# Patron'), undefined);
  for (const bad of [{ width: 3 }, { cells: [9] }, { colors: ['red'] }, { colors: [] }, { height: 0 }]) {
    assert.deepEqual(readMotifs(JSON.stringify({ format: 'mailleur-motifs', version: 1, motifs: [{ ...DIAMOND, ...bad }, DIAMOND] })), [DIAMOND]);
  }
});

test('fichier d\'un seul motif : a son nom, relu comme les autres', () => {
  assert.deepEqual(readMotifs(writeMotifs([DIAMOND])), [DIAMOND]);
  assert.deepEqual(['Fleur de lys', ' Étoile/2 : « bleue » ', '../..', ''].map((name) => motifFile({ ...DIAMOND, name })),
    ['motif_Fleur_de_lys.json', 'motif_Étoile_2_bleue.json', 'motif_5x4.json', 'motif_5x4.json']);
});

test('fils flottants : dans le motif, et d\'un motif au suivant', () => {
  const m = draw('1......1', '11111111', '1.......');
  assert.deepEqual(longFloats(m, 5, false), [{ y: 2, x: 1, length: 6, color: 1 }]);
  assert.deepEqual(longFloats(m, 5, true).map((v) => [v.y, v.x, v.length, v.color]), [[0, 1, 7, 1], [2, 1, 6, 1]]);
  assert.deepEqual(rowColors(m), [[0, 1], [1], [0, 1]]);
});

/** Image d'apres un dessin, une case de `size` points de cote. */
function pixels(m: Motif, size: number, clear = false): { width: number; height: number; data: number[] } {
  const [width, height] = [m.width * size, m.height * size];
  const data = Array.from({ length: width * height }, (_, i) => {
    const c = colorAt(m, Math.floor((i % width) / size), m.height - 1 - Math.floor(i / width / size));
    return [1, 3, 5].map((k) => parseInt((m.colors[c] as string).slice(k, k + 2), 16)).concat(clear && c === 0 ? 0 : 255);
  }).flat();
  return { width, height, data };
}

test('image : dessin et teintes retrouves, fond au bord, transparence, maille isolee', () => {
  const m = draw('.......', '.11122.', '.11122.', '.111...', '.......');
  const r = fromPixels(pixels(m, SAMPLES), 'image', 3, false);
  assert.deepEqual([seen(r), r.colors], [seen(m), m.colors]);
  assert.equal(fromPixels(pixels(m, SAMPLES), '', 2, false).colors.length, 2);
  const clear = fromPixels(pixels(m, SAMPLES, true), '', 3, false);
  assert.deepEqual([seen(clear), clear.colors[0]], [seen(m), '#ffffff']);
  const dot = draw('.....', '..1..', '.....');
  assert.ok(isBlank(fromPixels(pixels(dot, SAMPLES), '', 2, true)));
  assert.deepEqual(seen(fromPixels(pixels(dot, SAMPLES), '', 2, false)), seen(dot));
  assert.equal(rowsFor({ width: 200, height: 100 }, 40, 30 / 22), 27);
});

function put(p: Pattern, piece: number, m: Motif, how: Partial<Placing>, selection: ReadonlySet<number> = new Set()) {
  const fabrics = knitPattern(p);
  const f = fabrics[piece] as Fabric;
  const plan = planMotif(layoutChart(f), m, { ...HOW, ...how }, selection);
  const e = applyEdit(p, fabrics, piece, new Set(plan.colors.keys()), (q, g) => placeMotif(q, g, piece, m, plan), { keep: 'places', strict: true });
  return { ...e, plan, before: f };
}

/** Diagramme colore, du haut vers le bas : « . » pour le fil principal. */
function shown(p: Pattern, piece = 0): string[] {
  return layoutChart(knitPattern(p)[piece] as Fabric).rows.map((r) => r.cells.map((c) =>
    (c.kind !== 'stitch' ? ' ' : c.yarn === undefined || c.yarn === p.pieces[piece]?.yarn ? '.' : c.yarn)).join('')).reverse();
}

test('poser une fois : au centre, au bord, a une colonne ; ce qui depasse est dit', () => {
  const p = newPattern('T', 9, 6, 'flat');
  const e = put(p, 0, DIAMOND, { first: 2 });
  assert.deepEqual(shown(e.pattern), ['.........', '....B....', '...B.B...', '..B...B..', '...B.B...', '.........']);
  assert.deepEqual(e.pattern.yarns, { A: { color: '#203050', name: 'fil principal' }, B: { color: '#f0f0f0' } });
  assert.deepEqual(e.plan.warnings, []);
  assert.equal(shown(put(p, 0, DIAMOND, { first: 1, align: 'left' }).pattern)[4], 'B...B....');
  assert.equal(shown(put(p, 0, DIAMOND, { first: 1, column: 1 }).pattern)[4], '....B...B');
  const out = put(p, 0, DIAMOND, { first: 4, column: 7 });
  assert.match(out.plan.warnings[0] ?? '', /hors de la pièce/);
  assert.deepEqual(shown(out.pattern).slice(0, 3), ['.B.......', '..B......', '.B.......']);
  assert.throws(() => put(p, 0, blank('', 3, 3, ['#000000']), {}), /motif est vide/);
  assert.throws(() => put(p, 0, DIAMOND, { first: 99 }), /Rangs de 1 à 6/);
});

test('en frise, partout, motifs entiers, lisieres : le patron reste court', () => {
  const m = draw('1..', '.1.');
  const flat = put(newPattern('T', 12, 9, 'flat'), 0, m, { layout: 'all', last: 8, align: 'left' });
  assert.deepEqual(shown(flat.pattern).slice(-3), ['.B..B..B..B.', 'B..B..B..B..', '.B..B..B..B.']);
  assert.deepEqual(writeText(flat.pattern, 'fr').split('\n').filter((l) => /^(Rang|Répéter)/.test(l)), [
    'Rang 1 : *1 m. end., 1 m. end. en B, 1 m. end.*, rép. de * à * jusqu\'à la fin.',
    'Rang 2 : *1 m. env. en B, 2 m. env.*, rép. de * à * jusqu\'à la fin.', 'Répéter les rangs 1 à 2 encore 3 fois.', 'Rang 9 : m. end. jusqu\'à la fin.']);
  const band = put(newPattern('T', 11, 4, 'round'), 0, m, { layout: 'band', first: 2, align: 'right' });
  assert.deepEqual(shown(band.pattern), ['...........', '..B..B..B..', 'B..B..B..B.', '...........']);
  assert.match(band.plan.warnings.join(), /Tour de 11 m\. .* reste 2 au raccord/);
  const complete = put(newPattern('T', 11, 5, 'flat'), 0, m, { layout: 'all', last: 5, align: 'left', edge: 1, complete: true });
  assert.deepEqual(shown(complete.pattern), ['...........', '.B..B..B...', '..B..B..B..', '.B..B..B...', '..B..B..B..']);
});

test('dans la selection, et par-dessus un ancien motif : le fond l\'efface', () => {
  const p = put(newPattern('T', 8, 4, 'flat'), 0, draw('1'), { layout: 'all', last: 4 }).pattern;
  assert.deepEqual(shown(p), Array(4).fill('BBBBBBBB'));
  const rows = (knitPattern(p)[0] as Fabric).rows;
  const nodes = new Set([...(rows[1]?.nodes.slice(2, 6) ?? []), ...(rows[2]?.nodes.slice(2, 6) ?? [])]);
  const e = put(p, 0, draw('.2', '2.'), { layout: 'selection' }, nodes);
  assert.deepEqual(shown(e.pattern), ['BBBBBBBB', 'BB.C.CBB', 'BBC.C.BB', 'BBBBBBBB']);
  const again = put(e.pattern, 0, draw('2'), {});
  assert.deepEqual(Object.keys(again.pattern.yarns ?? {}), ['A', 'B', 'C']); // meme teinte, meme fil
});

for (const [id, sts] of [['pull', 12], ['raglan', 12], ['sock', 24], ['triangle', 14], ['hat', 14]] as const) {
  test(`${id} de base : seules les couleurs voulues changent, le texte se relit`, () => {
    const base = BASES.find((b) => b.id === id);
    assert.ok(base);
    const p = basePattern(base, base.sizes[1]?.values ?? {}, { sts, rows: Math.round(sts * 1.3) }, {}, PLAIN);
    knitPattern(p).slice(0, 4).forEach((f, piece) => {
      const chart = layoutChart(f);
      const e = put(p, piece, DIAMOND, { layout: 'all', first: plainRows(chart)?.first ?? 1, last: chart.rows.length, edge: 1 });
      const g = e.fabrics[piece] as Fabric;
      const where = `pièce ${piece}`;
      assert.deepEqual(g.nodes.map((n) => n.st), f.nodes.map((n) => n.st), where);
      for (const n of g.nodes) {
        const loop = g.loops[n.outputs[0] ?? -1];
        if (!loop || loop.kind === 'slip') continue; // une maille glissee garde la couleur du rang d'en dessous
        assert.equal(loop.yarn === 'B', e.plan.colors.get(n.id) === 1, `${where}, maille ${n.id}`);
      }
      assert.deepEqual(parsePattern(e.pattern).diagnostics, [], where);
      const back = readText(writeText(e.pattern, 'fr'), 'fr').pattern as Pattern;
      assert.deepEqual(shown(back, piece), shown(e.pattern, piece), where);
    });
  });
}

/** Patron de base a gros echantillon, ses pieces tricotees et leurs diagrammes. */
function garment(id: string, sts: number) {
  const base = BASES.find((b) => b.id === id);
  assert.ok(base);
  const p = basePattern(base, base.sizes[2]?.values ?? {}, { sts, rows: Math.round(sts * 1.3) }, {}, PLAIN);
  const fabrics = knitPattern(p);
  return { p, fabrics, charts: fabrics.map(layoutChart) };
}

/** Motif ou chaque maille a sa teinte : colonne dans l'un, rang dans l'autre. */
const COLUMNS: Motif = { ...blank('', 7, 1, Array(7).fill('#000000')), cells: [0, 1, 2, 3, 4, 5, 6] };
const ROWS7: Motif = { ...blank('', 1, 7, Array(7).fill('#000000')), cells: [0, 1, 2, 3, 4, 5, 6] };

for (const [id, sts, joined, plain, jump] of [
  ['pull', 12, ['Devant, second côté < Devant'], ['Col'], false],
  ['raglan', 12, ['Manche 1 < Empiècement et corps', 'Manche 2 < Empiècement et corps'], [], false],
  ['raglan-up', 12, ['Empiècement < Corps', 'Empiècement < Manche 1', 'Empiècement < Manche 2'], [], true],
  ['sock', 24, ['Pied < Jambe'], [], false],
] as const) {
  test(`toutes les pièces, ${id} : le motif se prolonge d'une piece a l'autre`, () => {
    const { fabrics, charts } = garment(id, sts);
    const across = planGarment(fabrics, charts, COLUMNS, 'all', 0);
    const along = planGarment(fabrics, charts, ROWS7, 'all', 0);
    const colors = (plan: typeof across, piece: number, node: number | undefined) => plan.plans.find((x) => x.piece === piece)?.plan.colors.get(node ?? -1);
    const seen = new Map<string, { same: number; other: number }>();
    fabrics.forEach((f, i) => {
      for (const id of f.rows[0]?.nodes ?? []) {
        const origin = f.nodes[id]?.inputs.map((l) => f.loops[l]).find((l) => l?.origin && f.nodes[l.node]?.st === 'take')?.origin;
        if (!origin) continue;
        const from = fabrics[origin.piece]?.loops[origin.loop]?.node;
        const [a, b, c, d] = [colors(across, i, id), colors(across, origin.piece, from), colors(along, i, id), colors(along, origin.piece, from)];
        if (a === undefined || b === undefined || c === undefined || d === undefined) continue;
        const key = `${f.piece} < ${fabrics[origin.piece]?.piece}`;
        const n = seen.get(key) ?? { same: 0, other: 0 };
        seen.set(key, n);
        if (a === b && c === (d + 1) % 7) n.same++;
        else n.other++;
      }
    });
    for (const key of joined) {
      const n = seen.get(key);
      // Les manches s'inserent entre devant et dos : le motif du corps ne peut suivre que d'un cote, et c'est dit
      const half = jump && key.endsWith('Corps');
      assert.ok(n && (half ? n.same >= n.other : n.same > 2 * n.other), `${key} : ${JSON.stringify(n)}`);
    }
    assert.equal(/en face de celui de « Corps »/.test(across.notes.join()), jump);
    for (const name of plain) assert.match(across.notes[0] ?? '', new RegExp(`Sans motif : .*${name}`));
  });
}

test('frise dans un empiecement rond : motif suivi maille a maille malgre les diminutions', () => {
  const { fabrics, charts } = garment('round-yoke', 18);
  const i = fabrics.findIndex((f) => f.piece === 'Empiècement');
  const [f, chart] = [fabrics[i] as Fabric, charts[i] as (typeof charts)[0]];
  // Apres un tour de diminutions, avant le suivant
  const row = f.rows.findIndex((r, k) => k > 5 && r.count < (f.rows[0]?.count ?? 0) && [0, 1, 2].every((d) => f.rows[k + d]?.nodes.every((n) => f.nodes[n]?.st === 'k'))) + 1;
  assert.ok(row > 1 && (f.rows[row - 1]?.count ?? 0) < chart.width);
  const m: Motif = { ...COLUMNS, height: 3, cells: Array.from({ length: 21 }, (_, k) => k % 7) };
  const plan = planMotif(chart, m, { ...HOW, layout: 'band', first: row, align: 'right' }, new Set());
  for (const r of f.rows.slice(row - 1, row + 2)) {
    const colors = r.nodes.map((n) => plan.colors.get(n) as number);
    assert.equal(colors.length, r.count);
    assert.ok(colors.every((c, k) => k === 0 || c === ((colors[k - 1] as number) + 6) % 7), `tour ${r.number}`); // de droite a gauche
  }
  const count = f.rows[row - 1]?.count ?? 0;
  assert.equal(plan.warnings.some((w) => w.startsWith(`Tour de ${count} m.`)), count % 7 !== 0);
  const across = planMotif(chart, { ...COLUMNS, height: chart.rows.length, cells: Array.from({ length: 7 * chart.rows.length }, (_, k) => k % 7) }, { ...HOW, layout: 'band' }, new Set());
  assert.match(across.warnings.join(), /se décale à partir du rang/);
  const all = planMotif(chart, COLUMNS, { ...HOW, layout: 'all', last: chart.rows.length }, new Set());
  assert.match(all.warnings.join(), /préférer des frises/);
});

test('manches cousues : au meme rang du motif que le corps a l\'emmanchure', () => {
  const { p, fabrics, charts } = garment('pull', 18);
  const at = (piece: string) => fabrics.findIndex((f) => f.piece === piece);
  const seam = p.joins?.find((j) => j.a.of === 'Manche 1' && j.b.of === 'Dos');
  assert.ok(seam?.a.rows && seam.b.rows);
  const [sleeve, back] = [seam.a.rows[0], seam.b.rows[0]];
  const colorOf = (plan: ReturnType<typeof planGarment>, piece: string, row: number): number | undefined => {
    const i = at(piece);
    const colors = plan.plans.find((x) => x.piece === i)?.plan.colors;
    return fabrics[i]?.rows[row - 1]?.nodes.map((n) => colors?.get(n)).find((c) => c !== undefined);
  };
  let moved = 0;
  for (const height of [5, 6, 7]) {
    const m: Motif = { ...blank('', 1, height, Array(7).fill('#000000')), cells: Array.from({ length: height }, (_, y) => y) };
    const [sewn, apart] = [planGarment(fabrics, charts, m, 'all', 0, p.joins), planGarment(fabrics, charts, m, 'all', 0)];
    for (const name of ['Manche 1', 'Manche 2']) for (const up of [-3, 0, 4]) assert.equal(colorOf(sewn, name, sleeve + up), colorOf(sewn, 'Dos', back + up), `${name}, ${height}, ${up}`);
    if (colorOf(apart, 'Manche 1', sleeve) !== colorOf(apart, 'Dos', back)) moved++;
    assert.equal(colorOf(sewn, 'Devant', 40), colorOf(sewn, 'Dos', 40));
  }
  assert.ok(moved > 0);
});

test('gilet : devant a poche et devant a epaule plus haute, au meme rang du motif que le dos', () => {
  const plain = (rows: number): Piece['rows'] => Array.from({ length: rows }, (_, i) => ({ row: [{ st: i % 2 === 0 ? 'k' : 'p', until: 0 }] }));
  const flat = (name: string, n: number, rows: Piece['rows'], start?: Piece['start']): Piece => ({ name, construction: 'flat', ...(start ? { start } : { castOn: { n } }), rows });
  const opening = { row: [{ st: 'k', n: 5 }, { st: 'bo', n: 14 }, { st: 'k', n: 5 }] };
  const pieces = [
    flat('Dos', 48, plain(41)),
    flat('Fond de poche', 14, plain(8)),
    flat('Devant gauche', 24, [...plain(20), opening]),
    { ...flat('Haut', 0, [{ row: [{ st: 'p', until: 0 }] }, ...plain(19)], [
      { take: 'needle', of: 'Devant gauche', n: 5 }, { take: 'needle', of: 'Fond de poche', n: 14 }, { take: 'needle', of: 'Devant gauche', n: 5, after: 5 }]), firstSide: 'WS' as const },
    flat('Devant droit', 24, plain(42)),
  ];
  const side = (of: string, take: 'left-edge' | 'right-edge'): SourceEdge => ({ take, of, n: 21, rows: [1, 21] });
  const joins: Join[] = [
    // l'epaule du devant droit, un rang plus haute que celle du dos, avant son cote
    { join: 'sew', a: { take: 'top-edge', of: 'Devant droit', n: 10, rows: [42, 42] }, b: { take: 'top-edge', of: 'Dos', n: 10, rows: [41, 41] } },
    { join: 'sew', a: side('Devant gauche', 'right-edge'), b: side('Dos', 'left-edge') },
    { join: 'sew', a: side('Devant droit', 'left-edge'), b: side('Dos', 'right-edge') },
  ];
  const fabrics = knitPattern({ format: FORMAT, version: VERSION, title: '', pieces });
  assert.deepEqual(fabrics.flatMap((f) => f.diagnostics), []);
  const height = 6;
  const m: Motif = { ...blank('', 1, height, Array(height).fill('#000000')), cells: [0, 1, 2, 3, 4, 5] };
  const { plans } = planGarment(fabrics, fabrics.map(layoutChart), m, 'all', 0, joins);
  const color = (name: string, row: number): number | undefined => {
    const i = pieces.findIndex((x) => x.name === name);
    const colors = plans.find((x) => x.piece === i)?.plan.colors;
    return fabrics[i]?.rows[row - 1]?.nodes.map((n) => colors?.get(n)).find((c) => c !== undefined);
  };
  for (const row of [1, 8, 20]) for (const name of ['Devant gauche', 'Devant droit']) assert.equal(color(name, row), color('Dos', row), `${name}, rang ${row}`);
  for (const row of [1, 12]) assert.equal(color('Haut', row), color('Dos', 21 + row), `Haut, rang ${row}`);
  // le fond de poche arrive au haut au meme rang du motif
  assert.equal(color('Fond de poche', 8), color('Devant gauche', 21));
});

/** Colonnes dont le motif saute, a chaque rang `up` au-dessus du dessous de bras, de la manche 1 au dos. */
function jumpsAtArmhole(g: ReturnType<typeof garment>, plan: ReturnType<typeof planGarment>, width: number, ups: readonly number[]): number[] {
  const seam = g.p.joins?.find((j) => j.a.of === 'Manche 1' && j.b.of === 'Dos');
  assert.ok(seam?.a.rows && seam.b.rows);
  /** Colonne du motif sous la quatrieme maille du bord : les diminutions du bord n'y touchent pas. */
  const column = (piece: string, row: number, k: number): number => {
    const i = g.fabrics.findIndex((f) => f.piece === piece);
    const xs = g.charts[i]?.rows[row - 1]?.cells.flatMap((c, x) => (c.kind === 'stitch' ? [x] : [])) ?? [];
    return (xs.at(k) as number) - (plan.plans.find((x) => x.piece === i)?.plan.origin?.x as number);
  };
  const [sleeve, back] = [seam.a.rows[0], seam.b.rows[0]];
  return ups.map((up) => {
    // De la quatrieme maille de la manche a la quatrieme du dos : trois mailles de chaque cote, dont une dans la couture
    const off = Math.abs(column('Dos', back + up, 3) - column('Manche 1', sleeve + up, -4) - 5) % width;
    return Math.min(off, width - off);
  });
}

test('manches cousues : centrees, de la facon qui prolonge le mieux le motif du corps', () => {
  const sum = (list: readonly number[]): number => list.reduce((s, x) => s + x, 0);
  const ups = [2, 3, 4, 5, 6, 7, 8, 9];
  let shifted = 0;
  for (const sts of [18, 22]) {
    const g = garment('pull', sts);
    const at = (piece: string): number => g.fabrics.findIndex((f) => f.piece === piece);
    for (const width of [4, 5, 8, 16, 24]) {
      const m = blank('', width, 1, ['#000000', '#ffffff']);
      const where = `${sts} m., motif de ${width}`;
      const [sewn, apart] = [planGarment(g.fabrics, g.charts, m, 'all', 0, g.p.joins), planGarment(g.fabrics, g.charts, m, 'all', 0)];
      const x = (plan: typeof sewn, piece: string): number => plan.plans.find((q) => q.piece === at(piece))?.plan.origin?.x as number;
      for (const piece of ['Dos', 'Devant', 'Devant, second côté']) assert.equal(x(sewn, piece), x(apart, piece), `${where}, ${piece}`);
      const move = x(sewn, 'Manche 1') - x(apart, 'Manche 1');
      assert.ok(move === 0 || move === Math.ceil(width / 2), where);
      assert.equal(x(sewn, 'Manche 2'), x(sewn, 'Manche 1'), where); // les deux manches restent pareilles
      // Autant de mailles du motif coupe des deux cotes, a une pres
      const wide = g.charts[at('Manche 1')]?.width as number;
      const [left, right] = [x(sewn, 'Manche 1') % width, (((wide - x(sewn, 'Manche 1')) % width) + width) % width];
      assert.ok([0, 1, width - 1].includes(Math.abs(left - right)), `${where} : ${left} et ${right}`);
      const [now, before] = [sum(jumpsAtArmhole(g, sewn, width, ups)), sum(jumpsAtArmhole(g, apart, width, ups))];
      assert.ok(move === 0 ? now === before : now < before, `${where} : ${before} puis ${now}`);
      if (move !== 0) shifted++;
    }
    const [band, alone] = [planGarment(g.fabrics, g.charts, DIAMOND, 'band', 0, g.p.joins), planGarment(g.fabrics, g.charts, DIAMOND, 'band', 0)];
    assert.deepEqual(band.plans.map((q) => q.plan.origin), alone.plans.map((q) => q.plan.origin));
  }
  assert.ok(shifted > 0);
});

test('motif repris du tricot : une seule repetition, le fil de la piece pour fond', () => {
  const { p, fabrics, charts } = garment('round-yoke', 18);
  const i = fabrics.findIndex((f) => f.piece === 'Corps');
  const plan = planMotif(charts[i] as (typeof charts)[0], DIAMOND, { ...HOW, layout: 'band', first: 30, align: 'right' }, new Set());
  const r = applyEdit(p, fabrics, i, new Set(), () => placeAll(p, fabrics, DIAMOND, [{ piece: i, plan }]), { keep: 'none', strict: false });
  const f = r.fabrics[i] as Fabric;
  const chart = layoutChart(f);
  const color = (yarn: string | undefined): string => r.pattern.yarns?.[yarn ?? 'A']?.color ?? '#ffffff';
  const main = color(r.pattern.pieces[i]?.yarn);
  const nodes = (from: number, to: number, width: number) => new Set(f.rows.slice(from - 1, to).flatMap((x) => x.nodes.slice(0, width)));
  const got = takeMotif(chart, nodes(30, 33, 20), main, color);
  assert.deepEqual([seen(got.motif), got.width, got.rows], [seen(DIAMOND), 20, [30, 33]]);
  assert.deepEqual(got.motif.colors, [main, DIAMOND.colors[1]]);
  assert.equal(takeMotif(chart, nodes(30, 33, 8), main, color).motif.width, 8); // moins de deux repetitions : tel quel
  assert.throws(() => takeMotif(chart, new Set(), main, color), /Choisir d'abord/);
  assert.throws(() => takeMotif(chart, nodes(10, 12, 9), main, color), /même couleur/);
});

test('motifs de depart : lisibles, deux couleurs par rang, fils flottants courts', () => {
  assert.deepEqual(readMotifs(writeMotifs(STARTERS)), STARTERS);
  assert.equal(new Set(STARTERS.map((m) => m.name)).size, STARTERS.length);
  for (const m of STARTERS) {
    assert.deepEqual(longFloats(m, 5, true), [], m.name);
    assert.ok(rowColors(m).every((c) => c.length <= 2), m.name);
    assert.ok(!isBlank(m), m.name);
  }
});

test('recadrage : dans tous les sens, jamais hors de l\'image ni vide', () => {
  const image = { width: 100, height: 50 };
  assert.deepEqual(cropBetween({ x: 60.4, y: 40 }, { x: 10.6, y: 5.2 }, image), { x: 10, y: 5, width: 51, height: 35 });
  assert.deepEqual(cropBetween({ x: -20, y: -5 }, { x: 300, y: 90 }, image), { x: 0, y: 0, width: 100, height: 50 });
  assert.deepEqual(cropBetween({ x: 100, y: 50 }, { x: 100, y: 50 }, image), { x: 99, y: 49, width: 1, height: 1 });
});

test('toutes les pièces : pose en une fois, rangs unis, frise au-dessus des cotes', () => {
  const { p, fabrics, charts } = garment('pull', 12);
  const all = planGarment(fabrics, charts, DIAMOND, 'all', 3);
  const r = applyEdit(p, fabrics, 0, new Set(), () => placeAll(p, fabrics, DIAMOND, all.plans), { keep: 'none', strict: false });
  assert.deepEqual(parsePattern(r.pattern).diagnostics, []);
  assert.deepEqual(Object.keys(r.pattern.yarns ?? {}), ['A', 'B']);
  r.fabrics.forEach((g, i) => {
    assert.deepEqual(g.nodes.map((n) => n.st), fabrics[i]?.nodes.map((n) => n.st));
    const red = g.nodes.filter((n) => n.row > 0 && g.loops[n.outputs[0] ?? -1]?.yarn === 'B').map((n) => n.row);
    assert.equal(red.length > 0, g.piece !== 'Col', g.piece);
    if (['Dos', 'Manche 1'].includes(g.piece)) assert.equal(Math.min(...red), (plainRows(charts[i] as (typeof charts)[0])?.first ?? 0) + 3);
  });
  const band = planGarment(fabrics, charts, DIAMOND, 'band', 0);
  assert.deepEqual(band.plans.map((x) => fabrics[x.piece]?.piece), ['Dos', 'Devant', 'Manche 1', 'Manche 2']);
  assert.throws(() => placeAll(p, fabrics, blank('', 2, 2, ['#000000']), all.plans.slice(0, 0)), /motif est vide/);
});

test('un fil deja nomme de la meme teinte sert ; le fil de la piece, jamais', () => {
  const { pattern } = addYarn(newPattern('T', 6, 4, 'flat'), '#F0F0F0');
  assert.deepEqual(Object.keys(put(pattern, 0, DIAMOND, {}).pattern.yarns ?? {}), ['A', 'B']);
  const white = { ...pattern, yarns: { A: { color: '#f0f0f0' } } };
  assert.deepEqual(Object.keys(put(white, 0, DIAMOND, {}).pattern.yarns ?? {}), ['A', 'B']);
});
