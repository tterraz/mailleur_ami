// Gilet ouvert et finitions des marques francaises (`prose_trims.ts`, `prose_seams.ts`) sur des patrons inventes : boutonnieres,
// coutures de deux devants separes, bordures posees. Les bords cousus sont verifies boucle par boucle.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocument } from '../src/app/index.ts';
import type { PatternDocument } from '../src/app/index.ts';
import { sideLoops } from '../src/model/index.ts';
import type { Fabric, SourceEdge } from '../src/model/index.ts';
import { readText, writeText } from '../src/text/index.ts';
import { holesIn } from '../src/text/prose_trims.ts';

const errors = (d: PatternDocument): string[] => d.diagnostics.filter((x) => x.severity === 'error').map((x) => x.message);
const piece = (d: PatternDocument, name: string): Fabric => d.fabrics.find((f) => f.piece === name) as Fabric;
const points = (f: Fabric, n: number): string => (f.rows[n - 1]?.nodes ?? []).map((i) => f.nodes[i]?.st).join(' ');
const counts = (f: Fabric): number[] => f.rows.map((r) => r.count);
const edges = (d: PatternDocument): SourceEdge[] => (d.pattern?.joins ?? []).flatMap((j) => [j.a, j.b]);
/** Boucles prises sur un bord droit ou gauche par les assemblages. */
const loops = (d: PatternDocument, of: string, take: 'right-edge' | 'left-edge'): number[] => edges(d).filter((s) => s.of === of && s.take === take).flatMap((s) => {
  const all = sideLoops(piece(d, of), take, s.rows?.[0], s.rows?.[1], 0, s.bindOffs);
  return s.after === undefined ? all : all.slice(s.after, s.after + s.n);
});
const sorted = (x: readonly number[]): number[] => [...x].sort((a, b) => a - b);

const HEAD = `GILET INVENTE
Points employés
JERSEY ENDROIT.
Echantillon
Un carré de 10 cm jersey endroit = 20 m. et 30 rgs.
Réalisation
`;
const VEST = `DOS :
Monter 30 m. Tric. 1 cm (4 rgs) côtes 1/1. Continuer jersey endroit.
Emmanchures :
A 7 cm (20 rgs) de haut. tot., rab. de ch. côté ts les 2 rgs : 1 x 2 m., 1 x 1 m.
Epaules et encolure :
A 12 cm (36 rgs) de haut. tot., rab. de ch. côté ts les 2 rgs : 2 x 3 m.
En même temps que la 1ère dim. d'épaule, rab. les 8 m. centrales, cont. ch. côté séparément en rab. côté encolure 1 x 2 m.
FOND DE POCHE :
Monter 5 m. Tric. 2 cm (6 rgs) jersey endroit et laisser les m. en attente.
DEVANT GAUCHE :
Monter 16 m. Tric. 1 cm (4 rgs) côtes 1/1. Continuer jersey endroit.
Emmanchure :
A 7 cm (20 rgs) de haut. tot., rab. à droite ts les 2 rgs : 1 x 2 m., 1 x 1 m.
Encolure :
Entre-temps, à 8 cm (24 rgs) de haut. tot., rab. à gauche : 1 x 3 m., 4 x 1 m. ts les 2 rgs.
Ouverture poche :
A 9 cm (26 rgs) de haut. tot., tric. 2 m., rab. les 5 m. suivantes et les remplacer par celles du fond de poche, et terminer le rg.
Epaule :
A 12 cm (36 rgs) de haut. tot., rab. à droite ts les 2 rgs : 2 x 3 m.
DEVANT DROIT :
Tric. en sens inverse mais sans poche.
BORDURE N° 1 :
Monter 30 m. Tric. 4 rgs jersey endroit et laisser les m. en attente.
BORDURE N° 2 :
Monter 40 m. Tric. 4 rgs jersey endroit et laisser les m. en attente.
BORDURES D'EMMANCHURES :
Monter 26 m. Tric. 1 cm (4 rgs) côtes 1/1 et laisser les m. en attente.
Finitions
Coudre les épaules.
Poser au point de mailles la bordure n° 1 le long du 1er devant et la bordure n° 2 le long de l'autre devant et au bord de l'encolure dos, puis les bordures d'emmanchures au bord des emmanchures.
Assembler les petits côtés des bordures.
Sur le devant gauche, à 3 m. du bord, former 3 boutonnières, la 1ère à 1 cm du bas, la dernière 1 cm avant le début de l'encolure, les autres régulièrement espacées.
Faire les coutures des côtés du gilet.
`;
const open = (text: string): PatternDocument => openDocument('t.txt', HEAD + text, { pages: [], size: 0 });

test('gilet ouvert : epaules, cotes, bordures ; chaque bord pris une fois', () => {
  const d = open(VEST);
  assert.deepEqual(errors(d), []);
  const joins = d.pattern?.joins ?? [];
  // epaule droite du dos contre celle du devant droit, a son bord gauche
  const tops = joins.filter((j) => j.a.take === 'top-edge' && j.a.of.startsWith('Devant'));
  assert.deepEqual([...new Set(tops.map((j) => j.a.of))].sort(), ['Devant droit', 'Devant gauche – haut']);
  for (const name of ['Devant droit', 'Devant gauche – haut']) assert.equal(tops.filter((j) => j.a.of === name).reduce((t, j) => t + j.a.n, 0), 6);
  // milieu : la bordure prend tout le bord, encolure comprise, une seule fois
  for (const [of, take] of [['Devant gauche', 'left-edge'], ['Devant gauche – haut', 'left-edge'], ['Devant droit', 'right-edge']] as const) {
    assert.deepEqual(sorted(loops(d, of, take)), sorted(sideLoops(piece(d, of), take, 1, undefined, 0, true)), `${of}, ${take}`);
  }
  // cote : les 20 rangs sous l'emmanchure, plus le bord que prend la bordure de l'emmanchure gauche
  const under = joins.filter((j) => j.a.of.startsWith('Devant') && j.b.of === 'Dos' && j.a.rows?.[0] === 1 && j.a.take !== 'top-edge');
  assert.deepEqual(under.map((j) => [j.a.of, j.a.take, j.b.take, j.a.rows?.[1]]), [['Devant gauche', 'right-edge', 'left-edge', 20], ['Devant droit', 'left-edge', 'right-edge', 21]]);
  const front = piece(d, 'Devant gauche');
  assert.deepEqual(sorted(loops(d, 'Devant gauche', 'right-edge')), sorted([...sideLoops(front, 'right-edge', 1, 20), ...sideLoops(front, 'right-edge', 21, undefined, 0, true)]));
  // toutes les mailles des bordures sont cousues
  for (const [of, n] of [['Bordure n° 1', 30], ['Bordure n° 2', 40], ["Bordures d'emmanchures", 26]] as const) {
    assert.equal(edges(d).filter((s) => s.of === of && s.take === 'needle').reduce((t, s) => t + s.n, 0), n);
  }
  assert.ok(joins.some((j) => j.a.of === 'Bordure n° 1' && j.a.take === 'left-edge' && j.b.of === 'Bordure n° 2' && j.b.take === 'right-edge'));
  for (const lang of ['fr', 'en'] as const) assert.deepEqual(readText(writeText(d.pattern as NonNullable<typeof d.pattern>, lang), lang).pattern?.joins, joins, `relu en ${lang}`);
});

test('bordure : elle longe le bord dans l\'autre sens, du bas du devant gauche a l\'epaule', () => {
  const first = open(VEST).pattern?.joins?.filter((j) => j.a.of === 'Bordure n° 1' && j.a.take === 'needle') ?? [];
  assert.deepEqual(first.map((j) => j.b.of), ['Devant gauche', 'Devant gauche – haut']);
  assert.deepEqual(first.map((j) => j.a.after ?? 0), [0, 20]);
});

test('boutonnieres formees apres coup : rangs notes sur le devant, au-dessous de l\'encolure', () => {
  const d = open(VEST);
  const said = d.diagnostics.find((x) => /boutonnières à former après coup/.test(x.message))?.message ?? '';
  assert.match(said, /3 boutonnières .* « Devant gauche », à 3 mailles .* rangs 3, 12, 21/);
  assert.equal(JSON.stringify(d.pattern?.pieces.find((p) => p.name === 'Devant gauche')).split('boutonnière à former').length - 1, 3);
});

test('bordure dont la longueur ne va pas, ou inconnue : rien n\'est cousu a moitie', () => {
  const long = open(VEST.replace('Monter 30 m. Tric. 4 rgs', 'Monter 90 m. Tric. 4 rgs'));
  assert.ok(!edges(long).some((s) => /^Bordure n/.test(s.of)));
  assert.ok(long.skipped?.some((x) => /^Poser au point de mailles la bordure n° 1/.test(x.phrase)));
});

test('rang de boutonnieres : jete et diminution, motif garde ; rangs suivants', () => {
  assert.deepEqual(holesIn('tricoter 5 m., * 1 jeté et 2 m. ensemble envers (= 1 boutonnière), tricoter 3 m. *, tricoter encore 1 fois de * à *, puis tricoter les 2 dernières m.'),
    { holes: [{ at: 5, n: 2, st: 'p2tog' }, { at: 10, n: 2, st: 'p2tog' }], live: 17 });
  assert.equal(holesIn('tricoter 5 m., faire 1 boutonnière, tricoter 5 m.'), undefined);
  const band = `BORDURE :
Monter 14 m. Tric. 1 cm (4 rgs) côtes 1/1.
A 1 cm (4 rgs) de haut, tric. 3 m., * 1 jeté et 2 m. ens. endroit (= 1 boutonnière), tric. 3 m. *, tric. encore 1 fois de * à *, puis tric. la 1 dernière m.
Tric. encore 3 rgs sur toutes les m. et les laisser en attente.
FOND :
Monter 4 m. Tric. 1 cm (4 rgs) jersey endroit et laisser les m. en attente.
`;
  const good = open(band.replace(', puis tric. la 1 dernière m.', ', tric. 1 m.'));
  assert.deepEqual(errors(good), []);
  assert.deepEqual(counts(piece(good, 'Bordure')), [14, 14, 14, 14, 14, 14, 14, 14]);
  assert.equal(points(piece(good, 'Bordure'), 5), 'k p k yo k2tog p k p yo k2tog k p k p');
  assert.equal(points(piece(good, 'Bordure'), 6), 'k p k p k p k p k p k p k p');
  assert.match(errors(open(band.replace(', puis tric. la 1 dernière m.', ', tric. 2 m.')))[0] ?? '', /compte 15 mailles, il y en a 14/);
});

test('boutonnieres a mi-hauteur : rabattues, puis remontees', () => {
  const d = open(`BORDURE :
Monter 17 m. Tric. 2 cm (6 rgs) côtes 1/1 et laisser les m. en attente, mais à mi-hauteur, former 2 boutonnières de 2 m., la 1ère à 4 m. du bord, les autres espacées de 5 m.
FOND :
Monter 4 m. Tric. 1 cm (4 rgs) jersey endroit. Tric. 1 cm (4 rgs) jersey endroit.
`);
  assert.deepEqual(errors(d), []);
  const f = piece(d, 'Bordure');
  assert.deepEqual(counts(f), [17, 17, 17, 13, 17, 17]);
  assert.equal(points(f, 4).split(' ').map((x) => (x === 'bo' ? 'o' : '-')).join(''), '----oo-----oo----');
  assert.equal(points(f, 5).split(' ').map((x) => (x === 'co' ? 'o' : '-')).join(''), '----oo-----oo----');
});
