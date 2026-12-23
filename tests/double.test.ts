import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocument } from '../src/app/index.ts';
import { chartSvg, layoutChart } from '../src/chart/index.ts';
import { knitPattern } from '../src/model/index.ts';
import type { Fabric } from '../src/model/index.ts';
import { LAYER, buildMesh, drawYarn, relax } from '../src/render/index.ts';
import { readText, writeText } from '../src/text/index.ts';

const FR = `# Essai

Monter 7 m.
Rang 1 : m. end. jusqu'à la fin.
Rang 2 : m. env. jusqu'à la fin.
Rang 3 : 1 m. end., *1 m. endroit double, 1 m. end.*, rép. de * à * jusqu'à la fin.
Rang 4 : 2 m. env., 1 m. double envers, 4 m. env.
`;
const EN = `# Swatch

CO 7 sts.
Row 1: k to end.
Row 2: p to end.
Row 3: k1, *k1 in the row below, k1; rep from * to end.
Row 4: p2, purl 1 below, p4.
`;

const first = (text: string, lang: 'fr' | 'en'): { f: Fabric; pattern: NonNullable<ReturnType<typeof readText>['pattern']> } => {
  const r = readText(text, lang);
  assert.deepEqual(r.diagnostics, []);
  assert.ok(r.pattern);
  return { f: knitPattern(r.pattern)[0] as Fabric, pattern: r.pattern };
};
const points = (f: Fabric, row: number): string => (f.rows[row - 1]?.nodes ?? []).map((n) => f.nodes[n]?.st).join(' ');

test('maille double : lue et ecrite dans les deux langues', () => {
  for (const [text, lang] of [[FR, 'fr'], [EN, 'en']] as const) {
    const { f, pattern } = first(text, lang);
    assert.deepEqual(f.diagnostics, []);
    assert.equal(points(f, 3), 'k k1b k k1b k k1b k');
    assert.equal(points(f, 4), 'p p p1b p p p p');
    for (const to of ['fr', 'en'] as const) assert.deepEqual(readText(writeText(pattern, to), to).pattern?.pieces, pattern.pieces);
  }
});

test('maille double : pas au-dessus du montage', () => {
  const r = readText('# x\n\nMonter 3 m.\nRang 1 : 1 m. end., 1 m. end. double, 1 m. end.\n', 'fr');
  assert.ok(r.pattern);
  assert.deepEqual(knitPattern(r.pattern)[0]?.diagnostics.map((d) => d.code), ['nothing-below']);
});

test('maille double : elle part de la maille d\'en dessous, la maille lachee devient un brin', () => {
  const { f } = first(FR, 'fr');
  const mesh = buildMesh(f);
  const d = drawYarn(f, mesh, relax(mesh));
  const [row2, row3] = [f.rows[1]?.nodes ?? [], f.rows[2]?.nodes ?? []];
  const spot = (n: number | undefined): { tall: number } => {
    const s = d.spots.find((x) => x.node === n);
    assert.ok(s);
    return { tall: s.y1 - s.y0 };
  };
  assert.ok(spot(row3[1]).tall > 1.5 * spot(row3[2]).tall, 'la maille double est plus haute que sa voisine');
  const node = f.nodes[row3[1] as number];
  const dropped = f.loops[node?.inputs[0] as number]?.node as number;
  assert.ok(row2.includes(dropped));
  assert.deepEqual(d.strands.filter((s) => s.node === dropped && s.part !== 'foot').map((s) => [s.part, s.layer]), [['float', LAYER.deep]]);
});

test('maille double : un symbole a elle, le meme sur les deux faces', () => {
  const { f } = first(FR, 'fr');
  const chart = layoutChart(f);
  assert.equal(chart.width, 7);
  assert.match(chartSvg(chart), /maille endroit double, piquée dans la maille du rang d'en dessous/);
});

/** Poncho invente : memes tournures que les patrons des marques, autres mailles et autres hauteurs. */
const HOUSE = `PONCHO D'ESSAI
Taille unique
Bruyère 101.202 3 Mousse 101.203 2
Points employés
POINT MOUSSE.
POINT NID. Nombre impair de m.
1er rg (endroit du travail) : Endroit.
2ème et 4ème rgs : 2 m. endroit, * 1 m. endroit double (= piquer l'aig. droite dans la m. du dessous, faire 1 m. endroit et lâcher la m.), 1 m. endroit *, répéter de * à *, finir par 2 m. endroit au lieu d'1. 3ème et 5ème rgs : 1 m. envers, * 1 m. envers double (= piquer dessous, tricoter à l'envers), 1 m. envers *, répéter de * à *.
6ème rg : Reprendre au 2ème rg.
POINT NID RAYÉ.
Tricoter 2 rgs Bruyère, 1 rg Mousse. Répéter ces 3 rgs.
DOS :
Monter 21 m. Bruyère. Tricoter 4 m. point mousse, 13 m. côtes 1/1, 4 m. point mousse. A 2 cm (4 rgs) de haut, continuer en tricotant 4 m. point mousse, 13 m. point nid rayé, 4 m. point mousse.
Epaules et encolure :
A 10 cm (20 rgs) de hauteur totale, laisser en
Taille unique
2 boutons bois réf. 11.22 à 3,50 € l'unité attente les 7 premières m., rabattre les 7 m. centrales pour l'encolure, puis laisser en attente les 7 m. restantes.
DEVANT :
Commencer comme le dos.
Encolure :
A 7 cm (14 rgs) de hauteur totale, rabattre les 3 m. centrales et continuer chaque côté séparément en rabattant côté encolure 1 fs 2 m.
Epaule :
A 10 cm (20 rgs) de hauteur totale, laisser les 7 m. restantes en attente.
COL :
Monter 21 m. Bruyère. Tricoter 8 cm (16 rgs) point nid rayé et laisser les m. en attente.
FINITIONS
Assembler les épaules en chaînette.
Poser le col au bord de l'encolure et assembler les côtés du col.
`;

const open = (text: string): ReturnType<typeof openDocument> => openDocument('t.txt', text, { pages: [], size: 0 });
const errors = (d: ReturnType<typeof openDocument>): string[] => d.diagnostics.filter((x) => x.severity === 'error').map((x) => x.message);

test('poncho : point en mailles doubles raye entre deux bordures unies', () => {
  const d = open(HOUSE);
  assert.deepEqual(errors(d), []);
  const f = d.fabrics[0] as Fabric;
  assert.equal(f.rows.length, 21);
  assert.equal(points(f, 5), Array.from({ length: 21 }, () => 'k').join(' '));
  assert.equal(points(f, 6), `k k k k k k ${'k1b k '.repeat(5)}k k k k k`);
  assert.equal(points(f, 7), `k k k k p ${'p1b p '.repeat(6)}k k k k`);
  // deux rangs du premier fil, un du second, sur le point seul
  const main = d.pattern?.pieces[0]?.yarn;
  const yarns = (row: number): string => (f.rows[row - 1]?.nodes ?? []).map((n) => f.loops[f.nodes[n]?.outputs[0] as number]?.yarn ?? main).join('');
  assert.deepEqual([5, 6, 7, 8, 9, 10].map(yarns), [5, 6, 7, 8, 9, 10].map((r) => (r % 3 === 1 ? `AAAA${'B'.repeat(13)}AAAA` : 'A'.repeat(21))));
  assert.equal(points(f, 21), [...Array.from({ length: 7 }, () => 'hold'), ...Array.from({ length: 7 }, () => 'bo'), ...Array.from({ length: 7 }, () => 'hold')].join(' '));
});

test('poncho : epaules en attente rabattues ensemble, col pose et ferme', () => {
  const d = open(HOUSE);
  const joins = d.pattern?.joins ?? [];
  const three = joins.filter((j) => j.join === 'three-needle');
  assert.deepEqual(three.map((j) => [j.a.take, j.b.take, j.a.n, j.b.n, j.b.after ?? 0]), [['needle', 'held', 7, 7, 7], ['needle', 'held', 7, 7, 0]]);
  const collar = joins.filter((j) => j.join === 'sew' && j.a.of === 'Col');
  assert.equal(collar.filter((j) => j.a.take === 'needle').reduce((t, j) => t + j.a.n, 0), 21);
  assert.deepEqual(collar.filter((j) => j.b.of === 'Col').map((j) => [j.a.take, j.b.take, j.a.n]), [['right-edge', 'left-edge', 16]]);
});

test('poncho : comptes faux et rayures non lues signales', () => {
  assert.ok(errors(open(HOUSE.replace('les 7 m. centrales pour', 'les 8 m. centrales pour'))).some((x) => /7, 8 et 7 mailles, il y en a 21/.test(x)));
  assert.ok(errors(open(HOUSE.replace('Tricoter 2 rgs Bruyère, 1 rg Mousse.', 'Rayures au choix.'))).some((x) => /Point nid rayé » : définition non lue/i.test(x)));
  assert.ok(errors(open(HOUSE.replace('13 m. point nid rayé', '12 m. point nid rayé').replace('4 m. point mousse, 12', '5 m. point mousse, 12'))).some((x) => /multiple de 2 \+ 1/.test(x)));
  // « au lieu de 2 » alors que la repetition finit par 1 maille
  assert.ok(errors(open(HOUSE.replace("au lieu d'1", 'au lieu de 2'))).length > 0);
});

test('« ending with k2 instead of k1 », nombre impair de mailles', () => {
  const d = open(`TEST SCARF
STITCH PATTERNS
Seed Rib Stitch (odd number of sts)
Row 1 (RS): Knit.
Row 2: K2, *k1 below, k1; rep from *, ending with k2 instead of k1.
SCARF
Cast on 9 sts.
Work 4 rows in Seed Rib Stitch.
Bind off.
`);
  assert.deepEqual(errors(d), []);
  assert.equal(points(d.fabrics[0] as Fabric, 2), 'k k k1b k k1b k k1b k k');
});

test('montage et hauteur dans la meme ligne : pas un echantillon', () => {
  const d = open('(4 rgs) (5 rgs) (6 rgs)\nRéalisation\nDOS :\nMonter 21 m. Tricoter 2 cm (4 rgs) point mousse.\n');
  assert.deepEqual(errors(d), []);
  assert.equal(d.fabrics[0]?.rows.length, 4);
});
