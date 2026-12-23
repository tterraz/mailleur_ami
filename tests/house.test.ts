// Patrons des marques francaises : texte ramene a une taille (`house.ts`), bords par hauteur (`prose_steps.ts`),
// points cote a cote ou decales (`prose_bands.ts`), sur des patrons inventes.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocument } from '../src/app/index.ts';
import type { PatternDocument } from '../src/app/index.ts';
import type { Fabric } from '../src/model/index.ts';
import { houseSizes, houseText, isHouse } from '../src/text/house.ts';
import { stepsOf } from '../src/text/prose_steps.ts';

const errors = (d: PatternDocument): string[] => d.diagnostics.filter((x) => x.severity === 'error').map((x) => x.message);
const named = (d: PatternDocument, name: string): Fabric | undefined => d.fabrics[d.pattern?.pieces.findIndex((p) => p.name === name) ?? -1];
const counts = (f: Fabric | undefined): number[] => (f?.rows ?? []).map((r) => r.count);
/** Mailles du rang `n`, dans l'ordre ou elles se tricotent. */
const points = (f: Fabric | undefined, n: number): string => (f?.rows[n - 1]?.nodes ?? []).map((i) => f?.nodes[i]?.st).join(' ');

const HEAD = `GILET INVENTE
Tailles : 2 ans 4 ans
Points employés
JERSEY ENDROIT.
Echantillon
Un carré de 10 cm jersey endroit = 20 m. et 30 rgs.
Réalisation
`;
const open = (rest: string, size = 0, head = HEAD): PatternDocument => openDocument('t.txt', head + rest, { pages: [], size });

const VEST = `DOS :
Monter 24-28 m. Tric. 1 cm (4-6 rgs) côtes 1/1. Continuer jersey endroit.
Emmanchures :
A 3-4 cm (8-10 rgs) de haut. tot., rab. de ch. côté ts les 2 rgs :
2 ans : 1 x 2 m., 1 x 1 m.
4 ans : 1 x 3 m., 1 x 1 m.
Cont. sur les 18-20 m. rest.
Epaules et encolure :
A 6-7 cm (16-20 rgs) de haut. tot., rab. de ch. côté ts les 2 rgs : 2 x 2 m.
En même temps que la 1ère dim. d'épaule, rab. les 6-8 m. centrales, cont. ch. côté séparément en rab. côté encolure 1 x 2 m.
`;

test('texte ramene a une taille : listes, lignes par taille, abreviations', () => {
  const text = HEAD + VEST;
  assert.ok(isHouse(text));
  assert.ok(!isHouse('Monter 24 m. Tricoter 4 rangs en jersey.'));
  const found = houseSizes(text.split('\n'));
  assert.deepEqual(found?.labels, ['2 ans', '4 ans']);
  const two = houseText(text, found?.labels ?? [], 1).text;
  assert.match(two, /Monter 28 m\. Tricoter 1 cm \(6 rgs\) côtes 1\/1\./);
  assert.match(two, /A 4 cm \(10 rgs\) de hauteur totale, rabattre de chaque côté tous les 2 rgs : 1 fs 3 m\., 1 fs 1 m\./);
  assert.ok(!two.includes('1 fs 2 m., 1 fs 1 m.'));
  assert.equal(two.split('\n').length, text.split('\n').length); // les numeros de ligne restent justes
});

test('dos : emmanchures, epaules et encolure en meme temps, dans les deux tailles', () => {
  const d = open(VEST);
  assert.deepEqual(errors(d), []);
  assert.deepEqual(d.sizes, ['2 ans', '4 ans']);
  // 8 rangs droits, 2 m. puis 1 m. de chaque cote ; au 17e rang, epaule et centre
  assert.deepEqual(counts(named(d, 'Dos')).slice(0, 17), [24, 24, 24, 24, 24, 24, 24, 24, 22, 20, 19, 18, 18, 18, 18, 18, 10]);
  assert.deepEqual(counts(named(d, 'Dos, côté 1')).at(-1), 0);
  assert.deepEqual(counts(named(d, 'Dos, côté 2')).at(-1), 0);
  assert.equal(points(named(d, 'Dos'), 17), 'bo bo k k k k bo bo bo bo bo bo k k k k k k');
  const big = open(VEST, 1);
  assert.deepEqual(errors(big), []);
  assert.deepEqual(counts(named(big, 'Dos')).slice(9, 15), [28, 25, 22, 21, 20, 20]);
});

const FRONTS = `FOND DE POCHE :
Monter 4 m. Tric. 1 cm (4 rgs) jersey endroit et laisser les m. en attente.
DEVANT GAUCHE :
Monter 18 m. Tric. 1 cm (4 rgs) côtes 1/1. Continuer jersey endroit.
Emmanchure :
A 3 cm (8 rgs) de haut. tot., rab. à droite ts les 2 rgs : 1 x 2 m., 1 x 1 m.
Encolure :
Pour dim. 1 m. à gauche à 2 m. du bord : tric. jusqu'aux 4 dernières m., 2 m. ens. endroit, 2 m. endroit.
Entre-temps, à 4 cm (10 rgs) de haut. tot., dim. à gauche à 2 m. du bord : 3 x 1 m. ts les 2 rgs.
Ouverture poche :
A 5 cm (14 rgs) de haut. tot., tric. 2 m., rab. les 4 m. suivantes et les remplacer par celles du fond de poche, et terminer le rg.
Epaule :
A 6 cm (18 rgs) de haut. tot., rab. à droite ts les 2 rgs : 2 x 6 m.
DEVANT DROIT :
Tric. en sens inverse mais sans poche.
`;

test('devants : bord diminue, poche ouverte dans un rang, second devant en miroir sans poche', () => {
  const d = open(FRONTS);
  assert.deepEqual(errors(d), []);
  assert.deepEqual(counts(named(d, 'Devant gauche')), [18, 18, 18, 18, 18, 18, 18, 18, 16, 16, 14, 14, 13, 13, 8]);
  assert.equal(points(named(d, 'Devant gauche'), 11), 'bo k k k k k k k k k k k k2tog k k');
  assert.equal(points(named(d, 'Devant gauche'), 15), 'k k bo bo bo bo k k k k2tog k k');
  const top = d.pattern?.pieces.find((p) => p.name === 'Devant gauche – haut');
  assert.deepEqual(top?.start?.map((s) => ('of' in s ? s.of : '')), ['Devant gauche', 'Fond de poche', 'Devant gauche']);
  assert.equal(counts(named(d, 'Devant gauche – haut')).at(-1), 0);
  const right = named(d, 'Devant droit');
  assert.ok(!points(right, 15).includes('bo'));
  assert.equal(points(right, 11).slice(0, 7), 'k k ssk');
  assert.equal(counts(right).at(-1), 0);
});

test('compte annonce faux, rabats impossibles : signales', () => {
  assert.match(errors(open(VEST.replace('18-20 m. rest', '17-20 m. rest')))[0] ?? '', /annonce 17 mailles, la lecture en donne 18/);
  assert.ok(errors(open(VEST.replace('2 x 2 m.\n', '3 x 2 m.\n'))).some((x) => /rabats impossibles|après le dernier rabat/.test(x)));
  assert.ok(errors(open(VEST.replace('6-8 m. centrales', '7-8 m. centrales'))).some((x) => /les deux côtés ne tombent pas juste/.test(x)));
});

test('suites de fois, groupe repete', () => {
  assert.deepEqual(stepsOf('1 fs 3 m., * 1 fs 1 m. tous les 4 rgs, 1 fs 1 m. *, diminuer 2 fois de * à *', 'bo', 2).map((s) => [s.n, s.gap]),
    [[3, 2], [1, 4], [1, 2], [1, 4], [1, 2]]);
});

test('manche : augmentations sur l\'endroit, arrondi, mailles restantes', () => {
  const sleeve = `BORDURE :
Monter 9 m. Tric. 1 cm (4 rgs) côtes 1/1.
MANCHES :
Monter 16 m. Tric. 1 cm (4 rgs) côtes 1/1, en répart. 2 aug. au dernier rg (= 18 m.).
Continuer jersey endroit en augm. de ch. côté à 2 m. du bord : 2 x 1 m. ts les 4 rgs.
A 5 cm (14 rgs) de haut. tot., former l'arrondi en rab. de ch. côté ts les 2 rgs : 1 x 3 m., 2 x 2 m. et les 8 m. restantes.
`;
  const d = open(sleeve);
  assert.deepEqual(errors(d), []);
  const n = counts(named(d, 'Manches'));
  assert.deepEqual(n.slice(0, 16), [16, 16, 16, 18, 18, 18, 18, 18, 20, 20, 20, 20, 22, 22, 19, 16]);
  assert.equal(n.at(-1), 0);
  assert.equal(points(named(d, 'Manches'), 9).split(' ').slice(0, 4).join(' '), 'k k m1r k');
  assert.match(errors(open(sleeve.replace('les 8 m. rest', 'les 9 m. rest')))[0] ?? '', /annonce 9 mailles restantes, la lecture en donne 8/);
});

test('points cote a cote ; croisement, reprise au 3e rang', () => {
  const head = HEAD.replace('Echantillon\n', `TORSADE A. Sur 6 m.
1er rg (endroit du travail) : 1 m. envers, 4 m. endroit, 1 m. envers.
2ème-4ème et 6ème rgs : tricoter comme les m. se présentent.
3ème rg : 1 m. envers, 2 m. croisées à droite sur 2 m. endroit (= glisser 2 m. sur l'aig. auxiliaire derrière le travail), 1 m. envers.
5ème rg : 1 m. envers, 4 m. endroit, 1 m. envers.
7ème rg : reprendre au 3ème rg.
Echantillon
`);
  const d = open(`DOS :
Monter 14 m. Tric. 1 cm (4 rgs) côtes 1/1.
Cont. sur les 14 m. obtenues en tric. 4 m. point mousse, 6 m. torsade A, 4 m. jersey endroit.
A 5 cm (12 rgs) de haut. tot., rab. de ch. côté ts les 2 rgs : 1 x 2 m.
A 6 cm (16 rgs) de haut. tot., rab. de ch. côté ts les 2 rgs : 1 x 5 m.
`, 0, head);
  assert.deepEqual(errors(d), []);
  assert.equal(points(d.fabrics[0], 5), 'k k k k p k k k k p k k k k');
  assert.equal(points(d.fabrics[0], 6), 'p p p p k p p p p k k k k k');
  assert.match(points(d.fabrics[0], 7), /^k k k k p 2\/2RC/);
  assert.match(points(d.fabrics[0], 11), /^k k k k p 2\/2RC/); // le 7e rang reprend au 3e
  assert.match(errors(open('DOS :\nMonter 14 m. Tric. 1 cm (4 rgs) côtes 1/1. Cont. en tric. 4 m. point mousse, 6 m. côtes 1/1, 5 m. jersey endroit.\nA 5 cm (12 rgs) de haut. tot., rab. de ch. côté : 1 x 2 m.\nA 6 cm (16 rgs) de haut. tot., rab. de ch. côté : 1 x 5 m.\n'))[0] ?? '',
    /les bandes de ce rang font 15 mailles, il y en a 14/);
});

test('point decale : « en commençant par 3 m. envers au lieu de 2 », « comme l\'explication »', () => {
  const head = HEAD.replace('Echantillon\n', `CÔTES FANTAISIES. Multiple de 3 m. + 2.
1er rg (endroit du travail) : * 2 m. envers, 1 m. endroit *, rép. de * à *, finir par 2 m. envers.
2ème rg : * 2 m. endroit, 1 m. envers *, rép. de * à *, finir par 2 m. endroit.
3ème rg : reprendre au 1er rg.
Echantillon
`);
  const piece = (how: string): PatternDocument => open(`DOS :
Monter 10 m. Tric. 2 cm (4 rgs) côtes fantaisies en commençant ${how}.
A 5 cm (12 rgs) de haut. tot., rab. de ch. côté ts les 2 rgs : 1 x 2 m.
A 6 cm (16 rgs) de haut. tot., rab. de ch. côté ts les 2 rgs : 1 x 3 m.
`, 0, head);
  const d = piece(': par 3 m. envers au lieu de 2');
  assert.deepEqual(errors(d), []);
  assert.equal(points(d.fabrics[0], 1), 'p p p k p p k p p k');
  assert.equal(points(d.fabrics[0], 2), 'p k k p k k p k k k');
  assert.equal(points(piece('et en terminant par 1 m. endroit').fabrics[0], 1), 'k p p k p p k p p k');
  assert.equal(points(piece('comme l\'explication').fabrics[0], 1), 'p p k p p k p p k p');
  assert.ok(errors(piece('par 2 m. endroit au lieu de 1')).length > 0);
});

test('couleurs nommees et rayures', () => {
  const head = `${HEAD.replace('Tailles', 'Hosta 111.222 Nougat 333.444\nTailles').replace('Echantillon\n', 'JERSEY ENDROIT RAYÉ.\nTric. 2 rgs Hosta, 2 rgs Nougat. Répéter ces 4 rgs.\nEchantillon\n')}`;
  const d = open(`DOS :
Monter 12 m. Nougat. Tric. 1 cm (4 rgs) côtes 1/1. Tricoter en jersey endroit rayé.
A 4 cm (10 rgs) de haut. tot., rab. de ch. côté ts les 2 rgs : 1 x 2 m.
A 5 cm (14 rgs) de haut. tot., rab. de ch. côté ts les 2 rgs : 1 x 4 m.
`, 0, head);
  assert.deepEqual(errors(d), []);
  const f = d.fabrics[0];
  const names = f?.rows.slice(0, 10).map((r) => d.pattern?.yarns?.[f.loops[r.needle?.[0] ?? -1]?.yarn ?? '']?.name);
  assert.deepEqual(names, ['Nougat', 'Nougat', 'Nougat', 'Nougat', 'Hosta', 'Hosta', 'Nougat', 'Nougat', 'Hosta', 'Hosta']);
});
