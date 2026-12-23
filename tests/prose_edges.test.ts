import assert from 'node:assert/strict';
import { test } from 'node:test';
import { layoutChart } from '../src/chart/layout.ts';
import { openDocument } from '../src/app/index.ts';
import type { PatternDocument } from '../src/app/index.ts';
import { knitPattern, parsePattern } from '../src/model/index.ts';
import type { Fabric, Item, Pattern, Row } from '../src/model/index.ts';
import { readText, writeText } from '../src/text/index.ts';
import { unfoldRows } from '../src/text/row_tools.ts';

const errors = (d: PatternDocument): string[] => d.diagnostics.filter((x) => x.severity === 'error').map((x) => x.message);
const rows = (d: PatternDocument, name: string): Row[] => unfoldRows(d.pattern?.pieces.find((p) => p.name === name)?.rows ?? []);
const fabric = (d: PatternDocument, name: string): Fabric => d.fabrics.find((f) => f.piece === name) as Fabric;

/** Carre de 6 mailles et i-cord de 3 mailles tricote sur son montage, puis 6 mailles relevees sur le bord libre. */
const CORD: Pattern = {
  format: 'mailleur-ami', version: 1, title: 'Bordure', pieces: [
    { name: 'dos', construction: 'flat', castOn: { n: 6 }, rows: [{ row: [{ st: 'k', until: 0 }] }] },
    { name: 'cordon', construction: 'round', cord: true, castOn: { n: 3 }, beside: [{ take: 'bottom-edge', of: 'dos', n: 4, after: 2 }],
      rows: [{ repeat: [{ row: [{ st: 'k', n: 2 }, { st: 'jssk' }] }], times: 4 }, { row: [{ st: 'bo', until: 0 }] }] },
    { name: 'devant', construction: 'flat', start: [{ take: 'right-edge', of: 'cordon', n: 4, rows: [1, 4] }], firstSide: 'WS',
      rows: [{ row: [{ st: 'p', until: 0 }] }] },
  ],
};

test('i-cord sur un bord : une maille du bord a chaque tour, dans l\'ordre, bord libre a relever', () => {
  const p = parsePattern(CORD);
  assert.deepEqual(p.diagnostics, []);
  const [back, cord, front] = knitPattern(p.pattern as Pattern) as [Fabric, Fabric, Fabric];
  assert.deepEqual([back, cord, front].flatMap((f) => f.diagnostics.map((x) => x.message)), []);
  assert.deepEqual(cord.rows.map((r) => r.count), [3, 3, 3, 3, 0]);
  // De gauche a droite, vues de l'endroit, apres les deux premieres
  const picked = cord.beside.map((l) => cord.loops[l]?.origin?.loop);
  assert.deepEqual(picked, [...back.start].reverse().slice(2));
  const joined = cord.nodes.filter((n) => n.st === 'jssk').map((n) => n.inputs[1]);
  assert.deepEqual(joined, cord.beside);
  // Le bord libre est au debut des tours : la premiere maille de chacun
  assert.deepEqual(front.start.map((l) => front.loops[l]?.origin?.loop), cord.rows.slice(0, 4).map((r) => r.needle?.[0]));
  assert.equal(layoutChart(cord).width, 3, 'les mailles du bord n\'ont pas de colonne');
});

test('mailles du bord : trop, trop peu, au-dela du bord', () => {
  const knit = (change: (p: Pattern) => void): string[] => {
    const p = structuredClone(CORD);
    change(p);
    const r = parsePattern(p);
    return [...r.diagnostics, ...(r.pattern ? knitPattern(r.pattern).flatMap((f) => f.diagnostics) : [])].map((x) => x.code);
  };
  assert.ok(knit((p) => { (p.pieces[1]?.rows[0] as { times: number }).times = 5; }).includes('no-edge-loops'));
  assert.ok(knit((p) => { (p.pieces[1]?.rows[0] as { times: number }).times = 3; (p.pieces[2]?.start as { rows: number[] }[])[0]!.rows = [1, 3]; }).includes('edge-left'));
  assert.ok(knit((p) => { (p.pieces[1]?.beside as { after: number }[])[0]!.after = 3; }).includes('not-enough-loops'));
  assert.ok(knit((p) => { p.pieces[1]!.construction = 'flat'; }).includes('cord-flat'));
});

test('i-cord et mailles a cote : ecrits et relus en francais et en anglais', () => {
  for (const lang of ['fr', 'en'] as const) {
    const text = writeText(CORD, lang);
    assert.match(text, lang === 'fr' ? /en i-cord\.\nÀ côté : 4 m\. relevées sur le bord bas de « dos », après 2 m\./ : /as i-cord\.\nBeside: 4 sts picked up along bottom edge of "dos", after 2 sts\./);
    const r = readText(text, lang);
    assert.deepEqual(r.diagnostics, []);
    assert.deepEqual(r.pattern?.pieces.map(({ rows: _, ...x }) => x), CORD.pieces.map(({ rows: _, ...x }) => x));
    assert.deepEqual(r.pattern && knitPattern(r.pattern).map((f) => f.rows.length), [1, 5, 1]);
  }
});

// Gilet invente, de haut en bas : dos, epaules sur i-cord, corps, bande de 10 mailles a deux boutonnieres
const EN = `Gauge: 20 sts x 30 rows = 10 cm
### Upper back
Cast on 16 sts.
Row 1 (RS): Knit across.
Row 2 (WS): Purl across.
Repeat Rows 1-2 5 more times.
Break the working yarn and let the sts rest.
### Right shoulder
Cast on 3 sts on a 3 mm / 60 cm circular needle, then on the same needle pick up and knit 5 sts, one for each of the 5 sts furthest to the right on the upper back cast-on edge. Slide everything to the other tip and make the i-cord, RS facing:
Row 1 (RS): * K2, k2tog through the back loop, slide the sts back to the left needle *, rep from * to * until there are 3 sts left, pass the first st over its neighbour, then that one over the last, break the yarn.
RS facing, pick up and knit 5 sts along the i-cord with a 3 mm / 60 cm circular needle.
Purl across 1 row.
Row 1 (RS): K to last 2 sts, M1R, k2.
Row 2 (WS): Purl across.
Work Rows 1-2 a total of 3 times.
Break the working yarn.
### Left shoulder
Cast on 3 sts, then pick up and knit 5 sts, one for each of the 5 sts furthest to the left on the upper back cast-on edge. Make the i-cord, RS facing:
Row 1 (RS): * K2, k2tog through the back loop, slide the sts back to the left needle *, rep from * to * until there are 3 sts left, pass the first st over its neighbour, then that one over the last, break the yarn.
RS facing, pick up and knit 5 sts along the i-cord.
Purl across 1 row.
Row 1 (RS): K2, M1L, k to end.
Row 2 (WS): Purl across.
Work Rows 1-2 a total of 3 times.
### Body
Row 1 (RS): Knit across the left shoulder sts, cast on 2 sts, knit across the upper back sts, cast on 2 sts, knit across the right shoulder sts.
Row 2 (WS): Purl across.
Row 3 (RS): Knit across.
Row 4 (WS): Purl across.
Repeat Rows 3-4 9 more times.
Bind off all sts.
### Sleeves
RS facing, pick up and knit 14 sts around the armhole with a 3 mm / 40 cm circular needle.
Start and end right before the 2 underarm sts. Join in the round, marker at this point.
Round 1: Knit across.
Round 2: Knit across.
Bind off all sts.
### Front band
RS facing, pick up and knit one st in each st along the front edges, neck included.
Break the yarn.
Place 2 markers where the 2 buttonholes will be.
Place the bottom marker 1 cm from the hem and the top one in line with the last shoulder increase.
Join new yarn and cast on 10 sts at the lower right corner, next to the picked-up sts.
Row 1 (RS): * Slip 1 st purlwise with yarn in front, k1 *, work from * to * 4 times, k2tog tbl (meaning the tenth st of the band with one st of the edge). Turn.
Row 2 (WS): * Slip 1 st purlwise with yarn in front, k1 *, repeat from * to * to end. Turn.
Repeat Rows 1 and 2 along the edge until there is only 1 of the picked-up sts left, with the 2 buttonholes on the way.
Bind off from the RS.
### Buttonholes
One buttonhole takes 3 rows, from its marker.
Row 1 (RS): * Slip 1 st purlwise with yarn in front, k1 *, work from * to * 3 times, turn.
Row 2 (WS): Work as row 1
Row 3 (RS): * Slip 1 st purlwise with yarn in front, k1 *, work from * to * 3 times, yarn over, work from * to * 1 times, slip 1 st purlwise with yarn in front, k2tog tbl, turn.
Row 4 (WS): * Slip 1 st purlwise with yarn in front, k1 *, work from * to * 1 times, slip 1 st purlwise with yarn in front, slip 1 st knitwise at the back, slip the yarn over and st back to the left needle and knit them together tbl, insert the left needle under the strand below to form a new yarn over, turn.
Row 5 (RS): * Slip 1 st purlwise with yarn in front, k1 *, work from * to * 1 times, slip 1 st purlwise with yarn in front, k2tog tbl, turn.
Row 6 (WS): * Slip 1 st purlwise with yarn in front, k1 *, work from * to * 1 times, slip 1 st purlwise with yarn in front, slip 1 st knitwise at the back, slip the yarn over and st back to the left needle and knit them together tbl, rep from * to * to end.
### Finishing
Add 2 buttons.
`;

const FR = `Échantillon : 20 m x 30 rangs = 10 cm
### Dos
Montez 16 m.
Rang 1 (endroit) : Tricotez à l'endroit
Rang 2 (envers) : Tricotez à l'envers
Répétez les rangs 1-2 encore 5 fois.
Cassez le fil et laissez les mailles en attente.
### Épaule droite
Montez 3 m, puis relevez sur la même aiguille 5 m sur les 5 m les plus à droite du rang de montage du dos. Bordure i-cord, l'endroit devant vous :
Rang 1 (endroit) : * 2 m end, 2 m ens end torse, glissez les m sur l’aiguille gauche *, répéter de * à * jusqu’aux 3 dernières m, passez la première m par-dessus sa voisine, puis celle-ci par-dessus la dernière, coupez le fil.
Relevez, du côté endroit, 5 m le long de la bordure i-cord.
Travaillez 1 rang en maille envers.
Rang 1 (endroit) : M end jusqu’aux 2 dernières m, AugD, 2 m end
Rang 2 (envers) : Tricotez à l'envers
Travaillez les rangs 1 à 2 : 3 fois en tout.
Cassez le fil.
### Épaule gauche
Montez 3 m, puis relevez sur la même aiguille 5 m sur les 5 m les plus à gauche du rang de montage du dos. Bordure i-cord, l'endroit devant vous :
Rang 1 (endroit) : * 2 m end, 2 m ens end torse, glissez les m sur l’aiguille gauche *, répéter de * à * jusqu’aux 3 dernières m, passez la première m par-dessus sa voisine, puis celle-ci par-dessus la dernière, coupez le fil.
Relevez, du côté endroit, 5 m le long de la bordure i-cord.
Travaillez 1 rang en maille envers.
Rang 1 (endroit) : 2 m end, AugG, m end jusqu’à la fin
Rang 2 (envers) : Tricotez à l'envers
Travaillez les rangs 1 à 2 : 3 fois en tout.
### Corps
Rang 1 (endroit) : M end les mailles de l’épaule gauche, montez 2 m, m end les mailles du dos, montez 2 m, m end les mailles de l’épaule droite
Rang 2 (envers) : Tricotez à l'envers
Rang 3 (endroit) : Tricotez à l'endroit
Rang 4 (envers) : Tricotez à l'envers
Répétez les rangs 3-4 encore 9 fois.
Rabattez toutes les m.
### Manches
Relevez, sur l'endroit, 14 m autour de l’emmanchure.
Placez un marqueur sous l’emmanchure : le tour commence là.
Travaillez les manches en rond :
Tour 1 : Tricotez à l'endroit
Tour 2 : Tricotez à l'endroit
Rabattez toutes les m.
### Bande de boutonnage
Relevez une maille sur chaque maille le long des bords du devant, encolure comprise.
Cassez le fil.
Placez 2 marqueurs pour les boutonnières.
Placez la première boutonnière à 1 cm du bas, et l'autre au niveau de la dernière augmentation de l'épaule.
Joignez un nouveau fil et montez 10 m à côté des mailles relevées.
Rang 1 (endroit) : * Glissez 1 m à l'envers, fil tenu devant, 1 m end *, répétez de * à * 4 fois, glissez 1 m à l'envers, fil tenu devant, 2 m ens end torse (la dixième maille de la bande avec une maille du bord). Tournez.
Rang 2 (envers) : * Glissez 1 m à l'envers, fil tenu devant, 1 m end *, répétez de * à * jusqu’à la fin du rang. Tournez.
Répétez les rangs 1 et 2 en montant le long du bord : à la fin il reste 1 seule maille relevée ; faites les 2 boutonnières au passage.
Rabattez sur l’endroit.
### Boutonnières
Rang 1 (endroit) : * Glissez 1 m à l'envers, fil tenu devant, 1 m end *, travaillez de * à * 3 fois, tournez.
Rang 2 (envers) : Comme le rang 1
Rang 3 (endroit) : * Glissez 1 m à l'envers, fil tenu devant, 1 m end *, travaillez de * à * 3 fois, faites 1 jeté, travaillez de * à * 1 fois, glissez 1 m à l'envers, fil tenu devant, 2 m ens end torse, tournez
Rang 4 (envers) : * Glissez 1 m à l'envers, fil tenu devant, 1 m end *, travaillez de * à * 1 fois, glissez 1 m à l'envers, fil tenu devant, glissez la maille end sans la tricoter, glissez le jeté de même, replacez les deux sur l’aiguille gauche et tricotez-les ensemble endroit torse, avec l’aiguille gauche, prenez le brin horizontal du dessous : c'est un nouveau jeté, tournez
Rang 5 (endroit) : * Glissez 1 m à l'envers, fil tenu devant, 1 m end *, travaillez de * à * 1 fois, glissez 1 m à l'envers, fil tenu devant, 2 m ens end torse, tournez
Rang 6 (envers) : * Glissez 1 m à l'envers, fil tenu devant, 1 m end *, travaillez de * à * 1 fois, glissez 1 m à l'envers, fil tenu devant, glissez la maille end sans la tricoter, glissez le jeté de même, replacez les deux sur l’aiguille gauche et tricotez-les ensemble endroit torse, répétez de * à * jusqu’à la fin
### Finition
Coudre les 2 boutons.
`;

test('epaules sur i-cord : mailles prises aux deux bouts du montage du dos', () => {
  const d = openDocument('gilet.txt', EN);
  assert.deepEqual(errors(d), []);
  assert.deepEqual(d.pattern?.pieces.map((p) => p.name), ['Upper back', 'Right shoulder (i-cord)', 'Right shoulder', 'Left shoulder (i-cord)',
    'Left shoulder', 'Body', 'Sleeves', 'Front band']);
  const at = (i: number): unknown => d.pattern?.pieces[i]?.beside?.[0];
  assert.deepEqual(at(1), { take: 'bottom-edge', of: 'Upper back', n: 5, after: 0 });
  assert.deepEqual(at(3), { take: 'bottom-edge', of: 'Upper back', n: 5, after: 11 });
  assert.equal(rows(d, 'Right shoulder (i-cord)').length, 6);
  assert.equal(fabric(d, 'Body').start.length, 8 + 16 + 8);
});

test('bande : tout le tour des devants, boutonnieres placees, derniere maille au rabattage', () => {
  const d = openDocument('gilet.txt', EN);
  const band = d.pattern?.pieces.find((p) => p.name === 'Front band');
  // corps 22 rangs, epaule 7, encolure 16 - 5 - 5
  assert.deepEqual(band?.beside?.map((s) => s.n), [22, 7, 6, 7, 22]);
  const r = rows(d, 'Front band');
  // 64 mailles, une tous les 2 rangs sauf la derniere ; chaque boutonniere ajoute 2 rangs ; rabattage
  assert.equal(r.length, 63 * 2 + 2 * 2 + 1);
  const f = fabric(d, 'Front band');
  assert.ok(f.complete && f.live.length === 0 && f.diagnostics.length === 0);
  assert.equal(f.nodes.filter((n) => n.st === 'jssk').length, 63);
  assert.equal(f.nodes.filter((n) => n.st === 'jbo').length, 1);
  // Premiere a 1 cm (3 rangs), seconde a la derniere augmentation (avant-dernier rang de l'epaule)
  const holes = r.flatMap((x, i) => (x.row.some((it) => 'st' in it && it.st === 'yo') && !x.row.some((it, k) => k === 0 && 'st' in it && it.st === 'yo') ? [i] : []));
  assert.deepEqual(holes, [3 * 2 + 2, 23 * 2 + 2 + 2]);
  const said = d.diagnostics.find((x) => x.code === 'band')?.message ?? '';
  assert.match(said, /64 mailles du bord : 131 rangs ; 2 boutonnières, après 3, 23 mailles/);
  assert.equal(layoutChart(f).width, 11, 'dix mailles, et le jete de la boutonniere');
});

test('maille oubliee par le patron : completee d\'apres le motif, et signalee', () => {
  const d = openDocument('gilet.txt', EN);
  const first = rows(d, 'Front band')[0]?.row as Item[];
  assert.deepEqual(first.slice(1), [{ st: 'sl-wyif' }, { st: 'jssk' }]);
  assert.ok(d.diagnostics.some((x) => x.code === 'completed' && /9 des 10 mailles/.test(x.message)));
  const full = EN.replace('* 4 times, k2tog tbl', '* 4 times, slip 1 st purlwise with yarn in front, k2tog tbl');
  const e = openDocument('gilet.txt', full);
  assert.ok(!e.diagnostics.some((x) => x.code === 'completed'));
  assert.deepEqual(rows(e, 'Front band'), rows(d, 'Front band'));
});

test('boutonniere mal lue : signalee, aucune posee', () => {
  const d = openDocument('gilet.txt', EN.replace('Row 5 (RS): * Slip 1 st purlwise', 'Row 5 (RS): * Frobnicate 1 st wildly'));
  assert.ok(errors(d).some((m) => /à traduire/.test(m)));
  assert.ok(errors(d).some((m) => /2 boutonnières non placées/.test(m)));
  assert.ok(fabric(d, 'Front band').complete);
  assert.ok(!fabric(d, 'Front band').nodes.some((n) => n.st === 'yo'));
});

test('gilet relu depuis le texte de l\'outil, dans les deux langues', () => {
  const d = openDocument('gilet.txt', EN);
  const p = { ...(d.pattern as Pattern), title: 'Gilet' };
  for (const lang of ['fr', 'en'] as const) {
    const again = openDocument('relu.txt', writeText(p, lang));
    assert.deepEqual(errors(again), []);
    assert.deepEqual(again.pattern?.pieces.map((x) => [x.start, x.beside]), p.pieces.map((x) => [x.start, x.beside]));
    assert.deepEqual(again.fabrics.map((f) => [f.piece, f.rows.length, f.live.length]), d.fabrics.map((f) => [f.piece, f.rows.length, f.live.length]));
  }
});

test('le meme gilet en francais donne les memes mailles', () => {
  const [en, fr] = [openDocument('gilet.txt', EN), openDocument('gilet.txt', FR)];
  assert.equal(fr.lang, 'fr');
  assert.deepEqual(errors(fr), []);
  const knitted = (d: PatternDocument): unknown => d.fabrics.map((f) => [f.start.length, f.beside.length, f.rows.map((r) => r.count)]);
  assert.deepEqual(knitted(fr), knitted(en));
  assert.deepEqual(rows(fr, 'Bande de boutonnage'), rows(en, 'Front band'));
});

test('manche : le tour de l\'emmanchure, depuis le dessous du bras', () => {
  const d = openDocument('gilet.txt', EN);
  const sleeve = d.pattern?.pieces.find((p) => p.name === 'Sleeves');
  assert.equal(sleeve?.construction, 'round');
  // epaule 7 rangs, dos 12 : 12 mailles pour 19 rangs
  assert.deepEqual(sleeve?.start, [{ take: 'bottom-edge', of: 'Body', n: 2, row: 1, after: 2 },
    { take: 'left-edge', of: 'Left shoulder', n: 4 }, { take: 'right-edge', of: 'Upper back', n: 8 }]);
  const [f, body, front, back] = ['Sleeves', 'Body', 'Left shoulder', 'Upper back'].map((n) => fabric(d, n)) as [Fabric, Fabric, Fabric, Fabric];
  assert.ok(f.complete && f.diagnostics.length === 0);
  const into = f.start.map((l) => f.loops[l]?.origin?.loop as number);
  // Les deux mailles montees entre l'epaule gauche et le dos : de gauche a droite, donc la derniere montee d'abord
  const cast = body.nodes.filter((n) => n.row === 1 && n.st === 'co').slice(0, 2).map((n) => n.outputs[0]);
  assert.deepEqual(into.slice(0, 2), cast.reverse());
  // Puis on monte le long de l'epaule, et on redescend le long du dos
  const row = (x: Fabric, l: number): number => x.nodes[x.loops[l]?.node ?? 0]?.row ?? 0;
  const up = into.slice(2, 6).map((l) => row(front, l));
  const down = into.slice(6).map((l) => row(back, l));
  assert.deepEqual(up, [...up].sort((a, b) => b - a));
  assert.deepEqual(down, [...down].sort((a, b) => a - b));
  assert.ok(!d.diagnostics.some((x) => /non représenté|non reliée/.test(x.message)));
});

test('manche : nombre de mailles sans rapport avec les bords, piece a part', () => {
  const d = openDocument('gilet.txt', EN.replace('pick up and knit 14 sts around', 'pick up and knit 60 sts around'));
  const sleeve = d.pattern?.pieces.find((p) => p.name === 'Sleeves');
  assert.equal(sleeve?.castOn?.n, 60);
  assert.ok(d.diagnostics.some((x) => /non reliée/.test(x.message)));
});

test('mailles montees dans un rang : aucune a ce rang', () => {
  const p = structuredClone(CORD);
  p.pieces[1]!.beside = [{ take: 'bottom-edge', of: 'dos', n: 4, row: 1 }];
  const r = parsePattern(p);
  assert.deepEqual(r.diagnostics, []);
  assert.ok(knitPattern(r.pattern as Pattern).some((f) => f.diagnostics.some((x) => x.code === 'no-source')));
});
