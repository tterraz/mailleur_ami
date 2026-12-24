// Longueur de fil estimee : mailles comptees par fil, ordre de grandeur.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { floatsByYarn, gaugeOf, knitting, stitchesByYarn, yardage } from '../src/app/index.ts';
import { BASES, basePattern } from '../src/base/index.ts';
import { FORMAT, VERSION, assemble } from '../src/model/index.ts';
import type { Pattern, Piece } from '../src/model/index.ts';

const knit = (...pieces: Piece[]): ReturnType<typeof assemble>['fabrics'] => assemble({ format: FORMAT, version: VERSION, title: '', pieces }).fabrics;
const all = (st: string): { st: string; until: number } => ({ st, until: 0 });

test('chaque maille compte pour le fil qui la tricote ; glissee ou en attente, elle n\'en prend pas', () => {
  const body: Piece = { name: 'a', construction: 'flat', castOn: { n: 10 }, yarn: 'A', rows: [
    { row: [all('k')] }, { row: [all('p')], yarn: 'B' }, { row: [{ st: 'sl', n: 4 }, all('k')], yarn: 'B' }, { row: [{ st: 'bo', n: 6 }, { st: 'hold', n: 4 }] }] };
  const top: Piece = { name: 'b', construction: 'flat', yarn: 'A', start: [{ take: 'held', of: 'a', n: 4 }], rows: [{ row: [all('k')] }] };
  const n = stitchesByYarn(knit(body, top));
  // montage 10, un rang de 10, 6 rabattues, 4 reprises et tricotees
  assert.deepEqual([n.get('B'), n.get('A')], [16, 30]);
});

test('un carre de 10 cm en 22 mailles et 30 rangs : une douzaine de metres', () => {
  const m = yardage(knit({ name: '', construction: 'flat', castOn: { n: 22 }, rows: [{ repeat: [{ row: [all('k')] }, { row: [all('p')] }], times: 15 }] }), { sts: 22, rows: 30 });
  assert.deepEqual([...m.keys()], ['A']);
  assert.ok((m.get('A') as number) > 11 && (m.get('A') as number) < 16, String(m.get('A')));
});

test('jacquard : le fil qui passe derriere compte, sauf la ou il serait coupe', () => {
  const k = (n: number, yarn: string): { st: string; n: number; yarn: string } => ({ st: 'k', n, yarn });
  const f = knit({ name: '', construction: 'flat', castOn: { n: 40 }, yarn: 'A', rows: [{ row: [k(1, 'A'), k(3, 'B'), k(1, 'A'), k(30, 'B'), k(5, 'A')] }] });
  assert.deepEqual([...floatsByYarn(f, 100)].sort(), [['A', 33], ['B', 1]]);
  assert.deepEqual([...floatsByYarn(f, 20)].sort(), [['A', 3], ['B', 1]]);
  const gauge = { sts: 20, rows: 28 };
  const plain = knit({ name: '', construction: 'flat', castOn: { n: 40 }, yarn: 'A', rows: [{ row: [k(2, 'A'), k(33, 'B'), k(5, 'A')] }] });
  const more = (yardage(f, gauge).get('A') as number) - (yardage(plain, gauge).get('A') as number);
  assert.ok(Math.abs(more - (3 * 0.5 * 1.1) / 100) < 1e-9, String(more)); // 3 mailles de 0,5 cm
});

test('echantillon d\'un patron ouvert : les rangs donnes a la main l\'emportent', () => {
  const pattern = { format: FORMAT, version: VERSION, title: '', pieces: [], notes: 'Échantillon : 22 m. et 30 rangs = 10 cm.' } as const;
  assert.deepEqual(gaugeOf({ pattern: { ...pattern, pieces: [] } }), { sts: 22, rows: 30 });
  assert.deepEqual(gaugeOf({ pattern: { ...pattern, pieces: [] }, rowsPer10: 28 }), { sts: 22, rows: 28 });
  assert.equal(gaugeOf({ pattern: { ...pattern, pieces: [], notes: '' } }), undefined);
});

/** Ouvrage de pieces de 10 mailles et 2 rangs, ou reprises sur une autre ; nombre de fois ou chacune se tricote. */
function times(title: string, ...names: (string | [string, string])[]): { times: number[]; pair: boolean; sleeves: boolean; ways: boolean } {
  const pieces = names.map((x): Piece => {
    const rows = [{ row: [all('k')] }];
    return typeof x === 'string' ? { name: x, construction: 'round', castOn: { n: 10 }, rows: [...rows, ...rows] }
      : { name: x[0], construction: 'round', start: [{ take: 'needle', of: x[1], n: 10 }], rows };
  });
  const p: Pattern = { format: FORMAT, version: VERSION, title, pieces };
  return knitting(p, knit(...pieces));
}

test('une manche decrite une fois compte deux fois, avec son poignet ; deux manches decrites, une fois chacune', () => {
  assert.deepEqual(times('Pull', 'Corps', 'Manches', ['Poignet', 'Manches'], ['Col', 'Corps']).times, [1, 2, 2, 1]);
  assert.deepEqual(times('Pull', 'Back', 'Front', 'Left sleeve').times, [1, 1, 2]);
  assert.deepEqual(times('Gilet', 'Dos', "Bordures d'emmanchures", 'Bordure').times, [1, 2, 1]);
  for (const two of [['Manche 1', 'Manche 2'], ['Sleeves', 'Sleeves (2)'], ['Manche gauche', 'Manche droite']]) {
    assert.deepEqual(times('Pull', 'Corps', ...two).times, [1, 1, 1], two.join());
  }
  // le corps parle aussi des manches ; la suite d'une manche n'est pas la seconde
  assert.deepEqual(times('Pull', 'From neckline to armhole', 'Assemblage des manches et du corps').times, [1, 1]);
  assert.deepEqual(times('Pull', 'Corps', 'Manche', ['Manche 2', 'Manche']).times, [1, 2, 2]);
});

test('une chaussette ou une moufle decrite une fois compte pour la paire', () => {
  assert.deepEqual(times('Chaussettes', 'Jambe', ['Talon', 'Jambe'], ['Pied', 'Talon']), { times: [2, 2, 2], pair: true, sleeves: false, ways: false });
  assert.deepEqual(times('', 'Bonnet', 'Mitten', ['Thumb', 'Mitten']).times, [1, 2, 2]);
  assert.deepEqual(times('', 'Right mitten', 'Left mitten').times, [1, 1]);
  assert.deepEqual(times('Socks', 'Left sock', 'Right sock').times, [1, 1]);
  // un haut dont le titre parle de pied ou de gants ; un bonnet
  assert.deepEqual(times('Débardeur pied-de-poule', 'Tricot').times, [1]);
  assert.deepEqual(times('Snood élégant', 'Tricot').times, [1]);
  assert.deepEqual(times('Bonnet', 'Bonnet').times, [1]);
});

test('deux facons de faire la meme chaussette : une seule compte, la plus grande', () => {
  const n = times('Socks', 'Cuff', ['Heel Flap', 'Cuff'], 'Toe', ['Heel Turn', 'Toe'], ['Ankle', 'Heel Turn']);
  assert.deepEqual(n, { times: [0, 0, 2, 2, 2], pair: true, sleeves: false, ways: true });
});

test('les patrons de base decrivent leurs deux manches, et une chaussette ou une moufle sur deux', () => {
  for (const b of BASES) {
    const p = basePattern(b, b.sizes[0]!.values, { sts: 22, rows: 30 });
    const { times: n, pair } = knitting(p, assemble(p).fabrics);
    assert.equal(pair, /En faire deux/.test(p.notes ?? ''), b.id);
    assert.ok(n.every((x) => x === (pair ? 2 : 1)), `${b.id} : ${n.join()}`);
  }
});

test('la longueur et les fils flottants suivent le nombre de fois', () => {
  const k = (n: number, yarn: string): { st: string; n: number; yarn: string } => ({ st: 'k', n, yarn });
  const f = knit({ name: '', construction: 'flat', castOn: { n: 40 }, yarn: 'A', rows: [{ row: [k(1, 'A'), k(3, 'B'), k(36, 'A')] }] });
  const gauge = { sts: 20, rows: 28 };
  const [one, two] = [yardage(f, gauge), yardage(f, gauge, [2])];
  for (const [yarn, m] of one) assert.ok(Math.abs((two.get(yarn) as number) - 2 * m) < 1e-9);
  assert.equal(yardage(f, gauge, [0]).size, 0);
});
