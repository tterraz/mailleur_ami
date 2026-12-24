// Encolures et epaules a deux pelotes (`prose_halves.ts`, `halves.ts`), sur des patrons inventes.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocument } from '../src/app/index.ts';
import type { PatternDocument } from '../src/app/index.ts';
import type { Fabric } from '../src/model/index.ts';
import { Field, cells, halfRow } from '../src/text/halves.ts';
import type { Half } from '../src/text/halves.ts';

const errors = (d: PatternDocument): string[] => d.diagnostics.filter((x) => x.severity === 'error').map((x) => x.message);
const counts = (f: Fabric | undefined): number[] => (f?.rows ?? []).map((r) => r.count);
const points = (f: Fabric | undefined, n: number): string => (f?.rows[n - 1]?.nodes ?? []).map((i) => f?.nodes[i]?.st).join(' ');
const named = (d: PatternDocument, name: string): Fabric | undefined => d.fabrics.find((x) => x.piece === name);

const EN = (neck: string): string => `Small tank
Gauge: 20 sts x 30 rows = 10 cm
BACK:
CO 24 sts.
Row 1 (RS): K3, P2, K14, P2, K3.
Row 2: P3, K2, P14, K2, P3.
Rep rows 1-2 once more.
${neck}
`;

test('epaules et encolure en meme temps, bords comptes des deux cotes', () => {
  const d = openDocument('t.txt', EN(`Back neck and Shoulder shaping:
Next row (RS): BO 3 sts, work to center marked 6 sts and join a second ball of yarn; BO center 6 sts, work to end. Working both sides at same time with separate balls of yarn, BO 3 sts at the beg of the next 3 shoulder edges, then BO 2 sts on the last 2 shoulder edges; and at same time, BO 1 st from each neck edge once.
FRONT:
Work same as for Back until Front measures 1 cm, end with a WS row.
Next row (RS): K10, join a second ball of yarn, BO center 4 sts, k to end.
BO.`));
  assert.deepEqual(errors(d), []);
  assert.deepEqual(d.fabrics.map((f) => f.piece).slice(0, 4), ['Back', 'Back – side 1', 'Back – side 2', 'Front']);
  // cote 1 : encolure sur l'envers, epaule sur l'endroit ; cote 2 : l'inverse
  assert.deepEqual(counts(named(d, 'Back – side 1')), [5, 2, 2, 0]);
  assert.deepEqual(counts(named(d, 'Back – side 2')), [6, 5, 2, 2, 0]);
  assert.equal(points(named(d, 'Back'), 5), 'bo bo bo p p k k k k bo bo bo bo bo bo k k k k p p k k k');
  assert.equal(points(named(d, 'Back – side 1'), 1), 'bo p p p k k', 'les cotes continuent');
  assert.equal(counts(named(d, 'Front'))[0], 24, 'le devant reprend le dos entier');
  assert.deepEqual(d.fabrics.slice(-2).map((f) => [f.start.length, counts(f).at(-1)]), [[10, 0], [10, 0]], 'rabattu des deux cotes');
});

test('encolure seule, compte de chaque cote, hauteur, puis epaules', () => {
  const d = openDocument('t.txt', EN(`Neckline shaping:
Next row (RS): K10, join a second ball of yarn, BO center 4 sts, k to end.
Working each side with separate balls, BO 2 sts at EACH neck edge once; then dec 1 st at each neck edge every other row twice—6 sts rem each side.
Working both sides at same time, work even until Back measures 4 cm, end with WS row.
Shoulder shaping:
BO 3 sts from each shoulder once, then BO rem 3 sts on last shoulder edge.`));
  assert.deepEqual(errors(d), []);
  const [one, two] = [counts(named(d, 'Back – side 1')), counts(named(d, 'Back – side 2'))];
  assert.deepEqual(one.slice(0, 6), [8, 8, 8, 7, 7, 6]);
  assert.deepEqual(two.slice(0, 6), [10, 8, 8, 7, 7, 6]);
  assert.deepEqual([one.at(-1), two.at(-1)], [0, 0]);
  assert.match(points(named(d, 'Back – side 1'), 4), /k2tog k$/);
  // 11 rangs, 4 cm = 12 rangs en tout ; rabats de l'epaule 1 sur l'endroit
  assert.deepEqual(one.slice(6), [6, 3, 3, 0]);
});

test('deux pelotes en francais : rang, phrase sans rang, listes « 2 x 3 m. »', () => {
  const FR = (cut: string): string => `Petit débardeur
Échantillon : 20 m x 30 rangs = 10 cm
DOS
Monter 24 m.
Rang 1 (end.) : end.
Rang 2 : env.
Répéter les rangs 1 et 2 une fois.
${cut}
Rabattre côté encolure tous les 2 rangs : 1 x 2 m., 2 x 1 m.
Continuer les deux côtés en même temps, tout droit pendant 2 rangs.
Pour les épaules, rabattre tous les 2 rangs 2 x 3 m.
`;
  for (const cut of ['Rang suivant (end.) : tricoter 10 m., joindre une 2e pelote, rabattre les 4 m. centrales, terminer le rang.',
    'Rabattre les 4 m. centrales et continuer chaque côté séparément.']) {
    const d = openDocument('t.txt', FR(cut));
    assert.deepEqual(errors(d), [], cut);
    assert.deepEqual(d.fabrics.map((f) => f.piece), ['Dos', 'Dos, côté 1', 'Dos, côté 2']);
    assert.deepEqual(counts(d.fabrics[1]), [8, 8, 7, 7, 6, 6, 6, 6, 6, 3, 3, 0], cut);
    assert.equal(counts(d.fabrics[2]).at(-1), 0);
  }
});

test('mailles du centre en attente ; ce qui ne colle pas est signale', () => {
  const cut = 'Next row (RS): Work 10 sts, slip center 4 sts to a holder, join a second ball of yarn, work to end.';
  const held = openDocument('t.txt', EN(cut));
  assert.deepEqual(errors(held), []);
  assert.equal(points(held.fabrics[0], 5).split(' ').filter((x) => x === 'hold').length, 4);
  const odd = openDocument('t.txt', EN('Next row (RS): work to center 5 sts and join a second ball of yarn, BO center 5 sts, work to end.'));
  assert.match(errors(odd)[0] ?? '', /ne tombent pas juste/);
  const after = (s: string): string[] => errors(openDocument('t.txt', EN(`${cut}\n${s}`)));
  assert.match(after('Working both sides at same time, BO 4 sts at each neck edge 3 times.')[0] ?? '', /rabats impossibles/);
  assert.match(after('BO 4 sts from each shoulder once, then BO rem 4 sts on last shoulder edge.')[0] ?? '', /il reste 2 et 2 mailles/);
  assert.match(after('BO 2 sts at each neck edge twice—7 sts rem each side.')[0] ?? '', /annonce 7 mailles de chaque côté/);
  for (const s of ['BO 1 st at each neck edge every row 3 times.', 'BO 2 sts at each neck edge twice for sizes 3 and 4.', 'BO 2 sts at each neck edge every 3rd row twice.']) {
    assert.match(after(s)[0] ?? '', /à traduire/, s);
  }
});

test('champ : croisement coupe tricote sans croiser, colonnes du bon cote', () => {
  assert.deepEqual(cells([{ st: 'yo' }, { st: 'k2tog' }, { st: 'k' }], 3)?.map((c) => c.n), [2, 1]);
  assert.equal(cells([{ st: 'yo' }, { st: 'k' }], 1), undefined);
  const f = new Field(8, 'RS', (s) => (s === 'RS' ? [{ st: 'p', n: 2 }, { st: '2/2LC' }, { st: 'k', n: 2 }] : [{ st: 'p', n: 6 }, { st: 'k', n: 2 }]));
  assert.ok(f.advance());
  assert.deepEqual(f.part(0, 6), [{ st: 'p', n: 2 }, { st: '2/2LC' }]);
  assert.deepEqual(f.part(0, 4), [{ st: 'p', n: 2 }, { st: 'k', n: 2 }]);
  assert.ok(f.advance());
  assert.deepEqual(f.part(0, 4), [{ st: 'p', n: 2 }, { st: 'k', n: 2 }], 'sur l\'envers, depuis l\'encolure');
  const h: Half = { from: 0, to: 4, neckLast: true, neck: [{ way: 'bo', n: 1, gap: 2 }], outer: [], last: { neck: -9, outer: -9 }, off: { neck: 0, outer: 0 } };
  assert.deepEqual(halfRow(f, h, 1), [{ st: 'bo', n: 1 }, { st: 'p' }, { st: 'k', n: 2 }]);
  assert.deepEqual([h.from, h.to], [0, 3]);
});

test('trou dans un rang coupe en deux : fait s\'il tient entier loin des bords, remonte au rang suivant, uni sinon', () => {
  // 3 mailles rabattues, la derniere prise avec la suivante, puis 4 remontees
  const off = [{ st: 'p', n: 6 }, { st: 'bo', n: 3 }, { st: 'k2tog' }, { st: 'k', n: 9 }];
  const on = [{ st: 'p', n: 10 }, { st: 'co', n: 4 }, { st: 'k', n: 6 }];
  const rows = (): Field => new Field(20, 'RS', (s) => (s === 'RS' ? off : on));
  const half = (to: number, neck: Half['neck'] = []): Half => ({ from: 0, to, neckLast: true, neck, outer: [], last: { neck: -99, outer: -99 }, off: { neck: 0, outer: 0 } });
  const two = (h: Half): { rows: unknown[]; missed: number } => {
    const f = rows();
    const out = [1, 2].map((i) => (f.advance() ? halfRow(f, h, i) : undefined));
    return { rows: out, missed: f.missed };
  };
  assert.deepEqual(two(half(15)), { missed: 0, rows: [
    [{ st: 'p', n: 6 }, { st: 'bo', n: 3 }, { st: 'k2tog' }, { st: 'k', n: 4 }],
    [{ st: 'p', n: 5 }, { st: 'co', n: 4 }, { st: 'k', n: 6 }]] });
  // trop pres du bord, ou d'un rabat a venir : les deux rangs gardent leurs mailles
  for (const h of [half(12), half(15, [{ way: 'bo', n: 4, gap: 2, at: 2 }])]) {
    const { rows: list, missed } = two(h);
    assert.equal(missed, 1);
    assert.ok(list.every((r) => r !== undefined && !JSON.stringify(r).includes('co')));
  }
});
