// Rangs decrits un par un (`prose_walk.ts`), sur des patrons inventes : chaque cote de l'encolure apres l'autre, ouverture du
// devant dont les cotes sont inegaux, bordures posees autour d'elle.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocument } from '../src/app/index.ts';
import type { PatternDocument } from '../src/app/index.ts';
import { sideLoops } from '../src/model/index.ts';
import type { Fabric, SourceEdge } from '../src/model/index.ts';
import { opsOf } from '../src/text/prose_walk.ts';

const errors = (d: PatternDocument): string[] => d.diagnostics.filter((x) => x.severity === 'error').map((x) => x.message);
const piece = (d: PatternDocument, name: string): Fabric => d.fabrics.find((f) => f.piece === name) as Fabric;
const counts = (d: PatternDocument, name: string, from = 1): number[] => piece(d, name).rows.slice(from - 1).map((r) => r.count);
const edges = (d: PatternDocument): SourceEdge[] => (d.pattern?.joins ?? []).flatMap((j) => [j.a, j.b]);
const sorted = (x: readonly number[]): number[] => [...x].sort((a, b) => a - b);
/** Boucles prises sur un bord droit ou gauche par les assemblages. */
const loops = (d: PatternDocument, of: string, take: 'right-edge' | 'left-edge'): number[] => edges(d).filter((s) => s.of === of && s.take === take).flatMap((s) => {
  const all = sideLoops(piece(d, of), take, s.rows?.[0], s.rows?.[1], 0, s.bindOffs);
  return s.after === undefined ? all : all.slice(s.after, s.after + s.n);
});

const HEAD = `DEBARDEUR INVENTE
Fournitures
Prune = 2 pel.,
Olive = 1 pel.
Points employés
JERSEY ENDROIT.
Echantillon
Un carré de 10 cm jersey endroit = 20 m. et 30 rgs.
Réalisation
`;
const BACK = `DOS :
Avec les aig. n° 3, monter 41 m.
Olive. Tric. 1 cm (4 rgs) en côtes 1/1.
Prendre les aig. n° 4 et tricoter en jersey endroit Prune.
Emmanchures :
A 4 cm (12 rgs) de hauteur totale, rabattre 3 m. et finir le rg.
Au rg suivant, rabattre 3 m., puis finir le rg.
Continuer en rabattant : 2 m. au début de chacun des 2 rgs suivants, puis 1 m. au début des 4 rgs suivants.
Continuer sur les 27 m. restantes.
Epaules et encolure :
A 8 cm de hauteur d'emmanchures (36 rgs de hauteur totale) : rabattre 4 m., tricoter 4 m., rabattre les 11 m. suivantes et terminer le rg.
Après ce rg, le travail se sépare en deux parties, finies l'une puis l'autre.
Au rg suivant, rabattre 4 m., tricoter jusqu'aux m. rabattues, laisser les m. restantes en attente.
Tricoter 1 rg sur les 4 m.
Au rg suivant, rabattre les 4 m.
Reprendre les 4 m. en attente et tricoter 1 rg sur ces m.
Au rg suivant, rabattre toutes les m.
`;
const FRONT = `DEVANT :
Avec les aig. n° 3, monter 41 m. Olive. Tric. 1 cm (4 rgs) en côtes 1/1.
Tricoter en jersey endroit.
Emmanchures :
A 4 cm (12 rgs) de haut. tot., rabattre de chaque côté comme au dos.
Après la dernière diminution d'emmanchure, commencer l'ouverture.
Ouverture :
Tricoter 15 m., laisser les 12 m. restantes en attente.
Après ce rg, le travail se sépare en deux parties, finies l'une puis l'autre.
Encolure :
A environ 5 cm de hauteur d'emmanchure (29 rgs de hauteur totale) sur l'envers du travail, rabattre 3 m. et terminer le rg.
Tricoter 1 rg sur les 12 m.
Rabattre côté encolure tous les 2 rgs : 1 fs 2 m., 2 fs 1 m.
Epaule :
Au rg suivant, rabattre tous les 2 rgs côté emmanchure 2 fs 4 m.
Reprendre les 12 m. en attente et tricoter en jersey endroit.
Encolure :
A environ 5 cm de hauteur d'emmanchure (30 rgs de hauteur totale) sur l'endroit du travail, rabattre côté encolure tous les 2 rgs : 1 fs 2 m., 2 fs 1 m.
Tricoter 2 rgs sur les 8 m. restantes.
Epaule :
Au rg suivant, rabattre tous les 2 rgs côté emmanchure 2 fs 4 m.
`;
const TRIMS = `BORDURE D'ENCOLURE :
Monter 36 m. Tric. 1 cm (4 rgs) côtes 1/1 et laisser les m. en attente.
BORDURE D'OUVERTURE :
Monter 9 m. Tric. 1 cm (4 rgs) côtes 1/1 et laisser les m. en attente.
BORDURES D'EMMANCHURES :
Monter 40 m. Tric. 1 cm (4 rgs) côtes 1/1 et laisser les m. en attente.
Finitions
Coudre les épaules.
Poser les bordures au bord des emmanchures, au bord de l'encolure et au bord droit de l'ouverture.
Coudre les côtés.
`;
const open = (text: string): PatternDocument => openDocument('t.txt', HEAD + text, { pages: [], size: 0 });

test('morceaux d\'un rang ; rien si un mot n\'est pas compris', () => {
  assert.deepEqual(opsOf('rabattre 4 m., tricoter 4 m., rabattre les 11 m. suivantes et terminer le rg.'),
    [{ kind: 'bo', n: 4 }, { kind: 'k', n: 4 }, { kind: 'bo', n: 11 }, { kind: 'end', n: 0 }]);
  assert.equal(opsOf('rabattre 4 m., glisser 2 m. et terminer le rg.'), undefined);
});

test('dos : emmanchures rang par rang, un cote de l\'encolure apres l\'autre', () => {
  const d = open(BACK + FRONT);
  assert.deepEqual(errors(d), []);
  assert.deepEqual(counts(d, 'Dos', 12), [41, 38, 35, 33, 31, 30, 29, 28, 27, ...Array.from({ length: 16 }, () => 27), 12]);
  // le cote droit, tricote en second, est rabattu un rang plus tot
  assert.deepEqual([counts(d, 'Dos, côté 1'), counts(d, 'Dos, côté 2')], [[4, 0], [4, 4, 0]]);
});

test('couleur en tete de phrase, apres les aiguilles', () => {
  const yarn = (f: Fabric, row: number): string[] => [...new Set((f.rows[row - 1]?.nodes ?? []).flatMap((n) => f.nodes[n]?.outputs ?? []).map((l) => String(f.loops[l]?.yarn)))];
  const d = open(BACK + FRONT);
  assert.deepEqual(Object.values(d.pattern?.yarns ?? {}).map((y) => y.name).sort(), ['Olive', 'Prune']);
  const keyOf = (name: string): string | undefined => Object.entries(d.pattern?.yarns ?? {}).find(([, y]) => y.name === name)?.[0];
  assert.deepEqual([yarn(piece(d, 'Dos'), 1), yarn(piece(d, 'Dos'), 5), yarn(piece(d, 'Devant'), 1)], [[keyOf('Olive')], [keyOf('Prune')], [keyOf('Olive')]]);
});

test('devant ouvert : cotes inegaux, encolure et epaules a leurs rangs', () => {
  const d = open(BACK + FRONT);
  assert.equal(piece(d, 'Devant').rows.length, 20);
  assert.deepEqual(counts(d, 'Devant, côté 1'), [15, 15, 15, 15, 15, 15, 15, 15, 15, 12, 12, 10, 10, 9, 9, 8, 4, 4, 0]);
  assert.deepEqual(counts(d, 'Devant, côté 2'), [12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 10, 10, 9, 9, 8, 8, 8, 4, 4, 0]);
});

test('bordures autour de l\'ouverture : chaque bord pris une fois', () => {
  const d = open(BACK + FRONT + TRIMS);
  assert.deepEqual(errors(d), []);
  const [one, two] = ['Devant, côté 1', 'Devant, côté 2'] as const;
  // encolure et ouverture ; le bord gauche de l'ouverture reste libre
  assert.deepEqual(sorted(loops(d, two, 'right-edge')), sorted([...sideLoops(piece(d, two), 'right-edge', 1, 10, 0, true), ...sideLoops(piece(d, two), 'right-edge', 11, undefined, 0, true)]));
  assert.deepEqual(sorted(loops(d, one, 'left-edge')), sorted(sideLoops(piece(d, one), 'left-edge', 10, undefined, 0, true)));
  for (const [of, n] of [["Bordure d'encolure", 36], ["Bordure d'ouverture", 9], ["Bordures d'emmanchures", 40]] as const) {
    assert.equal(edges(d).filter((s) => s.of === of && s.take === 'needle').reduce((t, s) => t + s.n, 0), n, of);
  }
  // le col va d'un bord de l'ouverture a l'autre
  // Celle des emmanchures fait le tour : ses petits cotes se cousent, meme si le patron ne le dit pas ; pas ceux de l'encolure ouverte
  const closed = (d.pattern?.joins ?? []).filter((j) => j.a.of === j.b.of && j.a.of.startsWith('Bordure'));
  assert.deepEqual(closed.map((j) => [/emmanchure/.test(j.a.of), j.a.take, j.b.take]), [[true, 'right-edge', 'left-edge']]);
  const neck = (d.pattern?.joins ?? []).filter((j) => j.a.of === "Bordure d'encolure").map((j) => j.b.of);
  assert.deepEqual([neck[0], neck.at(-1)], [one, two]);
  const tops = edges(d).filter((s) => s.take === 'top-edge' && s.of.startsWith('Devant'));
  assert.equal(tops.reduce((t, s) => t + s.n, 0), 16);
});

test('comptes et faces faux : signales', () => {
  assert.match(errors(open(BACK.replace('sur les 4 m.', 'sur les 5 m.') + FRONT))[0] ?? '', /annonce 5 mailles, la lecture en donne 4/);
  assert.match(errors(open(BACK + FRONT.replace("sur l'envers du travail", "sur l'endroit du travail")))[0] ?? '', /rang 30 sur l'endroit/);
  assert.match(errors(open(BACK + FRONT.replace('laisser les 12 m.', 'laisser les 13 m.')))[0] ?? '', /15 mailles tricotées et 13 en attente, il y en a 27/);
  // second cote jamais repris
  const cut = BACK.slice(0, BACK.indexOf('Reprendre'));
  assert.match(errors(open(cut + FRONT)).join('\n'), /après le dernier rabat, il reste .*4/);
});

test('second cote repris dans un autre point : la phrase est signalee', () => {
  const d = open(BACK + FRONT.replace('en attente et tricoter en jersey endroit', 'en attente et tricoter en point mousse'));
  assert.ok(errors(d).some((x) => /Reprendre les 12 m\./.test(x)));
});
