import assert from 'node:assert/strict';
import { test } from 'node:test';
import { floatsByYarn, stitchesByYarn } from '../src/app/index.ts';
import { BASES, BORDERS, PLAIN, basePattern, newPattern } from '../src/base/index.ts';
import type { Base, Style } from '../src/base/index.ts';
import { backChart, layoutChart } from '../src/chart/index.ts';
import { addYarn, applyEdit, copyBlock, makeSingle, pasteBlock, recolorStitches } from '../src/edit/index.ts';
import { backYarns, behind, frontOf, knitPattern, onlyYarn, ownFaces, pairOf, parsePattern } from '../src/model/index.ts';
import type { Fabric, Pattern, RowRecord } from '../src/model/index.ts';
import { blank, placeAll, planMotif, techniqueNotes } from '../src/motif/index.ts';
import type { Face, Motif, Placing } from '../src/motif/index.ts';
import { Dressing, fabricSvg, renderFabric, turnedOut } from '../src/render/index.ts';
import { readText, writeText } from '../src/text/index.ts';
import { pairLines } from '../src/web/double_text.ts';

const DOUBLE: Style = { ...PLAIN, double: '#3f6f8f' };
const GAUGE = { sts: 20, rows: 28 };
const base = (id: string): Base => BASES.find((b) => b.id === id) as Base;
const made = (id: string, style = DOUBLE): Pattern => basePattern(base(id), base(id).sizes.at(-1)?.values ?? {}, GAUGE, {}, style);
/** Un L, qui ne se confond pas avec son miroir. */
const ELL: Motif = { ...blank('L', 3, 3, ['#ffffff', '#c03030']), cells: [1, 1, 1, 1, 0, 0, 1, 0, 0] };
const HOW: Placing = { layout: 'once', first: 3, last: 3, align: 'left', edge: 0, complete: false };

function posed(p: Pattern, m: Motif, how = HOW): { fabrics: Fabric[]; pattern: Pattern; notes: string[] } {
  const fabrics = knitPattern(p);
  const charts = fabrics.map((f) => layoutChart(f));
  const plans = [{ piece: 0, plan: planMotif(charts[0] as (typeof charts)[0], m, how, new Set()) }];
  const r = applyEdit(p, fabrics, 0, new Set(), (q) => placeAll(q, fabrics, m, plans, 'double'), { keep: 'none', strict: false });
  return { fabrics: r.fabrics as Fabric[], pattern: r.pattern, notes: techniqueNotes(charts, plans, 'double') };
}

test('ouvrages reversibles : tout en jersey, sans cotes ni bordure, justes et relus dans les deux langues', () => {
  const able = BASES.filter((b) => b.reversible);
  assert.deepEqual(able.map((b) => b.id), ['hat', 'headband', 'cowl', 'scarf', 'mitts', 'mittens', 'sock', 'toe-up', 'blanket']);
  for (const b of able) {
    for (const size of b.sizes) {
      const p = basePattern(b, size.values, GAUGE, {}, DOUBLE);
      assert.deepEqual(parsePattern(p).diagnostics, [], b.id);
      for (const f of knitPattern(p)) {
        assert.deepEqual(f.diagnostics, [], b.id);
        assert.deepEqual(f.double, ['A', 'B']);
        assert.ok(!layoutChart(f).symbols.includes('p'), b.id);
      }
      assert.doesNotMatch(p.notes ?? '', /point mousse|côtes /i);
    }
    for (const lang of ['fr', 'en'] as const) {
      const p = made(b.id);
      const r = readText(writeText(p, lang), lang);
      assert.deepEqual(r.diagnostics, [], `${b.id} ${lang}`);
      assert.deepEqual([r.pattern?.pieces[0]?.double, r.pattern?.pieces[0]?.yarn, r.pattern?.pieces[0]?.castOn], ['B', 'A', p.pieces[0]?.castOn]);
    }
  }
  assert.throws(() => made('raglan'), /pas de tricot double/);
  assert.ok(BORDERS.has('rib'));
  const flat = newPattern('Carré', 20, 10, 'flat', undefined, '#3f6f8f');
  assert.deepEqual([parsePattern(flat).diagnostics, flat.pieces[0]?.double], [[], 'B']);
});

test('le second fil doit exister, et le fil principal etre nomme', () => {
  const p = made('scarf');
  const codes = (q: unknown): string[] => parsePattern(q).diagnostics.map((d) => d.code);
  assert.deepEqual(codes({ ...p, pieces: p.pieces.map((x) => ({ ...x, double: 'Z' })) }), ['unknown-yarn']);
  assert.deepEqual(codes({ ...p, pieces: p.pieces.map(({ yarn: _, ...x }) => x) }), ['double-yarn']);
});

test('chaque maille prend des deux fils, rien ne flotte', () => {
  const { fabrics } = posed(newPattern('Carré', 20, 10, 'flat', undefined, '#3f6f8f'), ELL);
  const n = stitchesByYarn(fabrics);
  assert.equal(n.get('A'), 20 * 11); // montage compris
  assert.equal(n.get('B'), 20 * 11);
  assert.equal(floatsByYarn(fabrics, 100).size, 0);
});

test('pose : une piece double garde ses deux fils ; trois couleurs refusees ; cotes signalees', () => {
  const p = newPattern('Carré', 20, 10, 'flat', undefined, '#3f6f8f');
  const { pattern, notes } = posed(p, ELL);
  assert.deepEqual([Object.keys(pattern.yarns ?? {}), notes], [['A', 'B'], []]);
  const three: Motif = { ...ELL, colors: [...ELL.colors, '#00aa00'], cells: [1, 2, 1, 1, 0, 0, 1, 0, 0] };
  assert.throws(() => posed(p, three), /deux couleurs seulement/);
  // une autre couleur ailleurs dans la piece
  const { pattern: more, key } = addYarn(p, '#00aa00');
  const [f] = knitPattern(more) as [Fabric];
  const green = recolorStitches(more, f, new Set([f.rows[8]?.nodes[4] as number]), key);
  assert.throws(() => posed(green, ELL), /en a déjà d'autres/);
  // piece simple a cotes : elle devient double, le motif donne les fils
  const hat = posed(made('hat', PLAIN), ELL, { ...HOW, first: 20 });
  assert.deepEqual([hat.pattern.pieces[0]?.double, hat.pattern.yarns?.['B']?.color], ['B', '#c03030']);
  assert.match(hat.notes.join(' '), /Les côtes et les mailles envers restent/);
  const back = makeSingle(hat.pattern, 0);
  assert.deepEqual([back.pieces[0]?.double, back.pieces[0]?.castOn, back.notes], [undefined, made('hat', PLAIN).pieces[0]?.castOn, made('hat', PLAIN).notes]);
});

test('dos : en miroir, couleurs echangees, diminutions penchees de l\'autre cote', () => {
  const { fabrics: [f], pattern } = posed(newPattern('Carré', 7, 6, 'flat', undefined, '#3f6f8f'), ELL);
  const front = layoutChart(f as Fabric);
  const back = backChart(front);
  const seen = (c: typeof front, yarns: Pattern['yarns']): string[] => c.rows.map((r) => r.cells.map((x) => (x.kind === 'stitch' && yarns?.[x.yarn ?? 'A']?.color === '#3f6f8f' ? 'x' : '.')).join(''));
  assert.deepEqual(seen(front, pattern.yarns).slice(2, 5), ['xxx....', 'x......', 'x......']);
  assert.deepEqual(seen(back, backYarns(pattern.yarns, ['A', 'B'])).slice(2, 5), ['xxxx...', 'xxxxxx.', 'xxxxxx.']);
  assert.deepEqual([front.rows[0]?.side, back.rows[0]?.side], ['RS', 'WS']);
  assert.deepEqual(backChart(back), front);
  const hat = layoutChart(knitPattern(made('hat'))[0] as Fabric);
  assert.deepEqual([hat.symbols, backChart(hat).symbols], [['k', 'k2tog'], ['k', 'ssk']]);
  assert.deepEqual([behind(['A', 'B']), behind(['A', 'B'], 'B')], ['B', 'A']);
});

test('suivi : la paire detaillee, dans l\'ordre ou elle se presente', () => {
  const { fabrics: [f], pattern } = posed(newPattern('Carré', 20, 10, 'flat', undefined, '#3f6f8f'), ELL);
  const lines = (g: Fabric, p: Pattern, row: number): string[] => pairLines(g, g.rows[row - 1] as RowRecord, p).slice(1);
  const edge = 'Première et dernière paire : leurs 2 mailles ensemble, avec les deux fils.';
  assert.deepEqual(lines(f as Fabric, pattern, 1), ['Maille en fil principal : 1 m. end. en fil principal, 1 m. env. en second fil.', edge]);
  // rang envers : il commence a gauche, par le motif, et la maille du dos passe la premiere
  assert.deepEqual(lines(f as Fabric, pattern, 4), ['Maille en second fil : 1 m. end. en fil principal, 1 m. env. en second fil.',
    'Maille en fil principal : 1 m. end. en second fil, 1 m. env. en fil principal.', edge]);
  const hat = made('hat');
  const [g] = knitPattern(hat) as [Fabric];
  const crown = lines(g, hat, g.rows.length).join(' ');
  assert.match(crown, /mettre côte à côte les mailles de chaque face, puis 2 m\. ens\. end\. en fil principal, 2 m\. ens\. env\. en second fil/);
  assert.doesNotMatch(crown, /Première et dernière/);
  const scarf = made('scarf');
  const [h] = knitPattern(scarf) as [Fabric];
  assert.match(lines(h, scarf, h.rows.length).join(' '), /^Rabattre : /);
  assert.deepEqual(pairLines({ ...h, double: undefined } as never, h.rows[0] as RowRecord, scarf), []);
});

test('moufle : poignet garde en jersey ; pouce mis en attente et repris par paires ; chaque face fermee avec son fil', () => {
  const [p, plain] = [made('mittens'), made('mittens', PLAIN)];
  const [hand, thumb] = knitPattern(p) as [Fabric, Fabric];
  const single = knitPattern(plain);
  assert.deepEqual([hand.rows.length, thumb.rows.length], single.map((f) => f.rows.length));
  const split = hand.rows.find((r) => r.nodes.some((id) => hand.nodes[id]?.st === 'hold')) as RowRecord;
  const lines = pairLines(hand, split, p).join('\n');
  assert.match(lines, /En attente : les 2 mailles de chaque paire/);
  assert.match(lines, /Mailles montées : une paire par maille/);
  assert.match(p.notes ?? '', /de poignet ;[^]*greffer celles du dedans, puis celles du dehors[^]*couper les deux fils/);
  assert.doesNotMatch(p.notes ?? '', /couper le fil,/);
  const [hat, plainHat] = [made('hat').notes ?? '', made('hat', PLAIN).notes ?? ''];
  assert.match(hat, /Pour finir : couper les deux fils, passer chacun dans les mailles de sa face/);
  assert.match(plainHat, /Pour finir : couper le fil, le passer dans les 8 mailles restantes et serrer\./);
  assert.doesNotMatch(made('mitts').notes ?? '', /greffer|couper/);
  assert.match(plain.notes ?? '', /de côtes ;[^]*couper le fil,/);
});

test('chaussettes : memes comptes qu\'en simple, talon sans mailles glissees de renfort, tout repris et ferme par paires', () => {
  for (const id of ['sock', 'toe-up']) {
    const [p, plain] = [made(id), made(id, PLAIN)];
    const [two, one] = [knitPattern(p), knitPattern(plain)];
    assert.deepEqual(two.map((f) => f.rows.map((r) => r.count)), one.map((f) => f.rows.map((r) => r.count)), id);
    assert.deepEqual(p.joins, plain.joins);
    assert.match(p.notes ?? '', /elle ne serre pas[^]*relever une maille avec chaque fil[^]*greffer celles du dedans, puis celles du dehors/);
    assert.doesNotMatch(p.notes ?? '', /côtes/);
    assert.match(plain.notes ?? '', /côtes/);
  }
  const p = made('sock');
  const heel = knitPattern(p)[1] as Fabric;
  const lines = (row: number): string => pairLines(heel, heel.rows[row] as RowRecord, p).slice(1).join('\n');
  for (const r of heel.rows) assert.ok(r.nodes.filter((id) => heel.nodes[id]?.st === 'sl').length <= 1);
  assert.match(lines(0), /^Maille glissée : les 2 mailles de la paire ensemble[^]*\nDernière paire : /);
  const turn = heel.rows.findIndex((r) => r.turned);
  assert.ok(turn > 0);
  assert.match(lines(turn + 1), /2 m\. ens\. end\. en second fil, 2 m\. ens\. env\. en fil principal/);
  assert.doesNotMatch(lines(turn), /dernière paire/i);
  const up = made('toe-up');
  const sock = knitPattern(up)[1] as Fabric;
  const marked = sock.rows.find((r) => r.nodes.some((id) => sock.nodes[id]?.st === 'waste')) as RowRecord;
  assert.match(pairLines(sock, marked, up).join('\n'), /Fil de récupération : un fil par face/);
});

test('volume : une seconde epaisseur dans l\'autre fil, tournee vers l\'interieur ; retourne, le dos est dehors et en miroir', () => {
  const small = (style: Style): Pattern => basePattern(base('hat'), base('hat').sizes[0]?.values ?? {}, GAUGE, {}, style);
  const { fabrics, pattern } = posed(small(DOUBLE), ELL, { ...HOW, first: 20 });
  const job = new Dressing(pattern, fabrics, 'head');
  while (!job.done) job.step();
  const v = job.draw();
  const n = v.patches.length / 2;
  assert.equal(n, job['outfit'].meshes[0]?.points.length);
  const yarns = (from: number): (string | undefined)[] => v.patches.slice(from, from + n).map((p) => p.yarn);
  assert.ok(yarns(0).includes('B'));
  assert.deepEqual(yarns(n), yarns(0).map((y) => behind(['A', 'B'], y)));
  // le dos est a l'interieur, et regarde vers lui
  const middle = (i: number): number[] => [0, 1, 2].map((k) => [0, 3, 6, 9].reduce((s, c) => s + (v.corners[12 * i + c + k] as number), 0) / 4);
  for (let i = 0; i < n; i += 97) {
    const [out, inn] = [middle(i), middle(n + i)];
    const side = (j: number): number[] => [...v.normal.slice(3 * j, 3 * j + 3)];
    const deep = side(i).reduce((s, x, k) => s + x * (out[k]! - inn[k]!), 0);
    assert.ok(deep > 0.5 && deep < 1, `ecart ${deep}`);
    assert.ok(side(i).every((x, k) => Math.abs(x + side(n + i)[k]!) < 1e-6));
  }
  const back = turnedOut(v);
  assert.deepEqual(back.patches.map((p) => p.yarn), v.patches.map((p) => p.other));
  assert.ok(back.corners.every((x, i) => x === (i % 3 === 0 ? -(v.corners[i] as number) : v.corners[i])));
  assert.deepEqual(turnedOut(back), v);
  // un ouvrage simple n'a qu'une epaisseur
  const plain = small(PLAIN);
  const one = new Dressing(plain, knitPattern(plain), 'head');
  assert.equal(one.draw().patches.length, one['outfit'].meshes[0]?.points.length);
});

test('moufle double etalee : l\'epaisseur du dedans ne perce pas', () => {
  const b = base('mittens');
  const p = basePattern(b, b.sizes[0]?.values ?? {}, GAUGE, {}, DOUBLE);
  const job = new Dressing(p, knitPattern(p), 'hand', true);
  while (!job.done) job.step();
  const v = job.draw();
  const middle = (i: number): number[] => [0, 1, 2].map((k) => [0, 3, 6, 9].reduce((s, c) => s + (v.corners[12 * i + c + k] as number), 0) / 4);
  // Pieces l'une apres l'autre, chacune son avant puis son dos
  const own = [0, 1].map((piece) => v.patches.flatMap((q, i) => (q.piece === piece ? [i] : [])));
  const front = own.flatMap((x) => x.slice(0, x.length / 2)).map((i) => ({ i, at: middle(i) }));
  const through = own.flatMap((x) => x.slice(x.length / 2)).filter((i) => {
    const c = middle(i);
    const far = (at: number[]): number => at.reduce((s, x, k) => s + (x - c[k]!) ** 2, 0);
    const near = front.reduce((a, q) => (far(q.at) < far(a.at) ? q : a));
    return near.at.reduce((s, x, k) => s + (c[k]! - x) * v.normal[3 * near.i + k]!, 0) > 0;
  });
  assert.ok(front.length > 1000 && through.length < 0.02 * front.length, `${through.length} mailles sur ${front.length}`);
});

test('dessin du dos : le meme, en miroir', () => {
  const { fabrics: [f] } = posed(newPattern('Carré', 7, 6, 'flat', undefined, '#3f6f8f'), ELL);
  const d = renderFabric(f as Fabric);
  const [front, back] = [fabricSvg(d), fabricSvg(d, { mirror: true })];
  assert.match(back, /<g fill="none" transform="matrix\(-1 0 0 1 \d+ 0\)">/);
  assert.equal(back.replace(/ transform="[^"]*"/, ''), front);
});

/** Motif pose sur une face, son plan fait sur le diagramme de cette face. */
function posedOn(p: Pattern, m: Motif, face: Face, how = HOW): { fabrics: Fabric[]; pattern: Pattern; notes: string[] } {
  const fabrics = knitPattern(p);
  const charts = fabrics.map((f) => (face === 'back' ? backChart(layoutChart(f)) : layoutChart(f)));
  const plans = [{ piece: 0, plan: planMotif(charts[0] as (typeof charts)[0], m, how, new Set()) }];
  const r = applyEdit(p, fabrics, 0, new Set(), (q) => placeAll(q, fabrics, m, plans, 'double', face), { keep: 'none', strict: false });
  return { fabrics: r.fabrics as Fabric[], pattern: r.pattern, notes: techniqueNotes(charts, plans, 'double', face) };
}
/** Mailles du second fil, vues de chaque face. */
function faces(f: Fabric): { front: string[]; back: string[] } {
  const front = layoutChart(f);
  const second = (c: typeof front, of: (yarn: string) => string): string[] => c.rows.map((r) => r.cells.map((x) => (x.kind === 'stitch' && of(x.yarn ?? 'A') === 'B' ? 'x' : '.')).join(''));
  return { front: second(front, frontOf), back: second(backChart(front), (y) => behind(['A', 'B'], y)) };
}
const BAR: Motif = { ...blank('Barre', 2, 2, ['#ffffff', '#c03030']), cells: [1, 1, 1, 1] };
const SMALL = (): Pattern => newPattern('Carré', 7, 6, 'flat', undefined, '#3f6f8f');

test('paire d\'un seul fil : son nom, ses deux faces', () => {
  assert.deepEqual([pairOf('A', 'B'), pairOf('B', 'A'), pairOf('B', 'B')], ['A', 'B', 'B/B']);
  assert.deepEqual([onlyYarn('B'), onlyYarn('B/B'), frontOf('B/B'), behind(['A', 'B'], 'B/B'), behind(['A', 'B'], 'A/A')], [undefined, 'B', 'B', 'B', 'A']);
  const yarns = { A: { color: '#111111' }, B: { color: '#222222' } };
  assert.deepEqual(backYarns(yarns, ['A', 'B']), { A: yarns.B, B: yarns.A, 'A/A': yarns.A, 'B/B': yarns.B });
});

test('un motif par face : chacun ne change que la sienne, relu dans les deux langues', () => {
  const p = SMALL();
  const plain = faces(knitPattern(p)[0] as Fabric);
  const one = posedOn(p, ELL, 'front');
  const f1 = faces(one.fabrics[0] as Fabric);
  assert.deepEqual(f1.front.slice(2, 5), ['xxx....', 'x......', 'x......']);
  assert.deepEqual(f1.back, plain.back);
  const two = posedOn(one.pattern, BAR, 'back');
  const f2 = faces(two.fabrics[0] as Fabric);
  assert.deepEqual(f2.front, f1.front);
  assert.deepEqual(f2.back.slice(2, 5), ['..xxxxx', '..xxxxx', 'xxxxxxx']); // dessin dans le fil principal, a gauche vu du dos
  assert.ok(ownFaces(two.fabrics[0] as Fabric) && !ownFaces(knitPattern(p)[0] as Fabric));
  assert.match(two.notes.join(' '), /Au dos, le dessin est dans le fil principal[^]*un seul fil/);
  for (const lang of ['fr', 'en'] as const) {
    const text = writeText(two.pattern, lang);
    assert.match(text, lang === 'fr' ? /« A\/A » ou « B\/B » : les deux mailles dans ce fil/ : /"A\/A" or "B\/B": both stitches in that yarn/);
    const r = readText(text, lang);
    assert.deepEqual(r.diagnostics, [], lang);
    assert.deepEqual(r.pattern?.pieces[0]?.rows, two.pattern.pieces[0]?.rows, lang);
    assert.doesNotMatch(writeText(p, lang), /both stitches|les deux mailles/);
  }
  // sur les deux faces, le motif reprend toute la paire
  const both = faces(posed(two.pattern, ELL).fabrics[0] as Fabric);
  assert.deepEqual(both.back.slice(2, 5).map((r) => r.slice(-3)), ['...', 'xx.', 'xx.']);
});

test('piece simple : elle devient double par le motif d\'une seule face', () => {
  const p = newPattern('Carré', 7, 6, 'flat');
  const { fabrics: [f], pattern } = posedOn(p, ELL, 'back');
  assert.deepEqual([pattern.pieces[0]?.double, parsePattern(pattern).diagnostics], ['B', []]);
  const { front, back } = faces(f as Fabric);
  assert.ok(front.every((r) => !r.includes('x')));
  assert.deepEqual(back.slice(2, 5), ['...xxxx', '.xxxxxx', '.xxxxxx']);
  const single = makeSingle(pattern, 0);
  assert.deepEqual([parsePattern(single).diagnostics, JSON.stringify(single).includes('/A"')], [[], false]);
});

test('paire d\'un seul fil : seulement en tricot double, avec un de ses fils', () => {
  const { pattern } = posedOn(SMALL(), ELL, 'front');
  const codes = (q: unknown): string[] => [...new Set(parsePattern(q).diagnostics.map((d) => d.code))];
  assert.deepEqual(codes(pattern), []);
  assert.deepEqual(codes({ ...pattern, pieces: pattern.pieces.map(({ double: _, ...x }) => x) }), ['pair-yarn']);
  const third = JSON.parse(JSON.stringify(pattern).replaceAll('B/B', 'C/C'));
  assert.deepEqual(codes({ ...third, yarns: { ...third.yarns, C: { color: '#00aa00' } } }), ['pair-yarn']);
});

test('un motif par face : recolorer l\'avant garde le dos ; fil compte par face, l\'autre passe entre les epaisseurs', () => {
  const { pattern, fabrics } = posedOn(SMALL(), ELL, 'front');
  const f = fabrics[0] as Fabric;
  const n = stitchesByYarn(fabrics);
  assert.deepEqual([[...n.keys()].sort(), n.get('A'), n.get('B')], [['A', 'B'], 7 * 7 - 5, 7 * 7 + 5]);
  assert.equal(floatsByYarn(fabrics, 100).size, 0); // le motif touche le bord : rien n'est a rejoindre
  const node = f.rows[4]?.nodes[3] as number;
  const more = recolorStitches(pattern, f, new Set([node]), 'B');
  const after = faces(knitPattern(more)[0] as Fabric);
  assert.deepEqual(after.back, faces(f).back);
  assert.equal(after.front.join('').split('x').length - 1, 6);
  assert.ok((floatsByYarn(knitPattern(more), 100).get('A') ?? 0) > 0);
  assert.deepEqual(faces(knitPattern(recolorStitches(more, knitPattern(more)[0] as Fabric, new Set([node]), undefined))[0] as Fabric), faces(f));
});

test('un motif par face : volume et suivi', () => {
  const { pattern, fabrics } = posedOn(SMALL(), ELL, 'front');
  const f = fabrics[0] as Fabric;
  assert.match(pairLines(f, f.rows[2] as RowRecord, pattern).join('\n'),
    /Maille en second fil sur les deux faces \(« B\/B »\) : 1 m\. end\. en second fil, 1 m\. env\. en second fil ; l'autre fil passe entre les deux épaisseurs\./);
  const round = posedOn(newPattern('Tube', 24, 12, 'round', undefined, '#3f6f8f'), ELL, 'front', { ...HOW, layout: 'band' });
  const job = new Dressing(round.pattern, round.fabrics, undefined);
  while (!job.done) job.step();
  const v = job.draw();
  const half = v.patches.length / 2;
  assert.ok(v.patches.every((x) => x.yarn === undefined || x.yarn === 'A' || x.yarn === 'B'));
  assert.ok(v.patches.slice(half).every((x) => x.yarn === 'B'));
  assert.ok(v.patches.slice(0, half).some((x) => x.yarn === 'B'));
  assert.ok(turnedOut(v).patches.slice(0, half).every((x) => x.yarn === 'B'));
});

test('bloc copie : la paire d\'un seul fil reste dans une piece double, une maille de ce fil ailleurs', () => {
  const { pattern, fabrics: [f] } = posedOn(SMALL(), ELL, 'front');
  const chart = layoutChart(f as Fabric);
  const clip = copyBlock(pattern, f as Fabric, chart, new Set(f?.rows[2]?.nodes.slice(4)));
  const pasted = (q: Pattern): string => {
    const g = knitPattern(q)[0] as Fabric;
    const out = pasteBlock(q, g, layoutChart(g), new Set([g.rows[0]?.nodes[0] as number]), clip);
    assert.deepEqual(parsePattern(out).diagnostics, []);
    return JSON.stringify(out.pieces);
  };
  assert.match(pasted(SMALL()), /"B\/B"/);
  const simple = pasted(newPattern('Carré', 7, 6, 'flat'));
  assert.match(simple, /"yarn":"B"/);
  assert.doesNotMatch(simple, /B\/B/);
});
