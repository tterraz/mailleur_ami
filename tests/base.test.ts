// Patrons de base : comptes justes dans toutes les tailles, dimensions finies, refus expliques.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BASES, basePattern } from '../src/base/index.ts';
import type { Base, Gauge, Values } from '../src/base/index.ts';
import { EditRefused } from '../src/edit/index.ts';
import { assemble } from '../src/model/index.ts';
import type { Fabric, Pattern } from '../src/model/index.ts';
import { readText, writeText } from '../src/text/index.ts';

const DK: Gauge = { sts: 22, rows: 30 };
const base = (id: string): Base => BASES.find((b) => b.id === id) as Base;
const sized = (b: Base, name: string): Values => b.sizes.find((s) => s.name === name)?.values as Values;
/** Pieces tricotees, sans aucune erreur ni avertissement. */
function knitted(p: Pattern): Fabric[] {
  const { fabrics, joins } = assemble(p);
  assert.deepEqual([...fabrics.flatMap((f) => f.diagnostics), ...joins].map((d) => d.message), [], p.title);
  return fabrics;
}
const made = (id: string, name: string, g = DK, change: Values = {}): Fabric[] =>
  knitted(basePattern(base(id), { ...sized(base(id), name), ...change }, g));
const counts = (f: Fabric | undefined): number[] => (f?.rows ?? []).map((r) => r.count);
const near = (n: number, by: number, cm: number, tolerance: number, what: string): void =>
  assert.ok(Math.abs((n * 10) / by - cm) <= tolerance, `${what} : ${(n * 10) / by} cm pour ${cm}`);

test('toutes les tailles, en fil fin et moyen : aucun compte faux', () => {
  for (const b of BASES) {
    for (const s of b.sizes) for (const g of [DK, { sts: 28, rows: 38 }]) knitted(basePattern(b, s.values, g, b.title, s.name));
  }
});

test('ecrits puis relus, en francais et en anglais : le meme tricot', () => {
  for (const b of BASES) {
    for (const [i, s] of b.sizes.entries()) {
      // une taille sur deux aux mesures modifiees, comme la fenetre la nomme
      const p = basePattern(b, s.values, { sts: 28, rows: 38 }, b.title, i % 2 === 0 ? s.name : `${s.name} modifiée`);
      const expected = assemble(p).fabrics.map(counts);
      for (const lang of ['fr', 'en'] as const) {
        const r = readText(writeText(p, lang), lang);
        assert.deepEqual(r.diagnostics.map((d) => d.message), [], `${b.title}, ${s.name}, ${lang}`);
        assert.deepEqual([r.pattern?.size, r.pattern?.notes], [p.size, p.notes]);
        assert.deepEqual(assemble(r.pattern as Pattern).fabrics.map(counts), expected);
      }
    }
  }
});

test('raglan : dimensions finies du corps, de l\'empiecement et des manches', () => {
  for (const s of base('raglan').sizes) {
    const v = s.values as Record<'chest' | 'ease' | 'neck' | 'yoke' | 'body' | 'arm' | 'sleeve' | 'wrist' | 'rise', number>;
    const [whole, ...arms] = made('raglan', s.name);
    const n = counts(whole);
    const split = (whole?.rows ?? []).findIndex((r) => r.nodes.some((x) => whole?.nodes[x]?.st === 'hold'));
    near(n[0] as number, DK.sts, v.neck, 1, `${s.name}, encolure`);
    near(n[split] as number, DK.sts, v.chest + v.ease, 1, `${s.name}, corps`);
    near(n.length - 1 - split - 1, DK.rows, v.body, 0.5, `${s.name}, longueur du corps`);
    assert.equal(arms.length, 2);
    for (const a of arms) {
      const m = counts(a);
      near(m[0] as number, DK.sts, v.arm, 1, `${s.name}, haut de manche`);
      near(m.at(-2) as number, DK.sts, v.wrist, 1, `${s.name}, poignet`);
      near(m.length - 1, DK.rows, v.sleeve, 0.5, `${s.name}, longueur de manche`);
    }
    // l'empiecement n'augmente que de 4 ou de 8 mailles a la fois
    const steps = new Set(n.slice(1, split).map((x, i) => x - (n[i] as number)));
    assert.ok([...steps].every((x) => [0, 4, 8].includes(x)), `${s.name} : ${[...steps].join(' ')}`);
  }
});

test('raglan : le dos monte de quelques rangs, ou pas', () => {
  const v = sized(base('raglan'), 'Femme M');
  const turns = (rise: number): number => (made('raglan', 'Femme M', DK, { rise })[0]?.rows ?? []).filter((r) => r.turned).length;
  assert.equal(v['rise'], 2);
  assert.deepEqual([turns(0), turns(2)], [0, 6]);
});

test('chaussette : gousset ramene au tour de la jambe, pointe fermee, longueur du pied', () => {
  for (const s of base('sock').sizes) {
    const g = { sts: 30, rows: 42 };
    const [leg, heel, foot] = made('sock', s.name, g);
    const [n, m] = [counts(leg)[0] as number, counts(foot)];
    near(n, g.sts, (s.values['foot'] as number) * 0.9, 0.7, `${s.name}, tour`);
    assert.ok(m.includes(n) && Math.max(...m) === m[0] && (m[0] as number) > n, s.name);
    const flap = n / 2;
    near(m.length + counts(heel).length - flap, g.rows, (s.values['length'] as number) - 1, 0.5, `${s.name}, pied`);
    assert.equal((m.at(-1) as number) % 4, 0);
  }
});

test('bonnet, tour de cou, echarpe, chales', () => {
  const hat = counts(made('hat', 'Femme')[0]);
  assert.equal(hat.at(-1), 8);
  near(hat[0] as number, DK.sts, 51, 2, 'tour du bonnet');
  near(hat.length, DK.rows, 22, 0.5, 'hauteur du bonnet');
  near(counts(made('cowl', 'Enfant')[0]).length - 1, DK.rows, 18, 0.5, 'tour de cou');
  const scarf = counts(made('scarf', 'Adulte')[0]);
  near(scarf[0] as number, DK.sts, 22, 0.5, 'largeur');
  near(scarf.length - 1, DK.rows, 170, 0.5, 'longueur');
  const triangle = counts(made('triangle', 'Petit')[0]).slice(0, -1);
  assert.ok(triangle.every((c, i) => c === 11 + 4 * Math.floor(i / 2)));
});

test('mesures ou echantillon impossibles : un refus, avec sa raison', () => {
  const refused = (id: string, name: string, change: Values, g: Gauge, why: RegExp): void =>
    assert.throws(() => basePattern(base(id), { ...sized(base(id), name), ...change }, g), (x) => x instanceof EditRefused && why.test(x.message));
  refused('hat', 'Femme', { height: 9 }, DK, /Hauteur trop petite : la couronne prend/);
  refused('raglan', 'Femme M', { yoke: 7 }, DK, /Empiècement trop court/);
  refused('raglan', 'Femme M', { wrist: 45 }, DK, /poignet est plus large/);
  refused('sock', 'Enfant 5 ans', {}, { sts: 8, rows: 11 }, /fil plus fin/);
  refused('hat', 'Femme', { head: 500 }, DK, /Tour de tête : de 20 à 80 cm/);
  refused('hat', 'Femme', { head: Number.NaN }, DK, /Tour de tête/);
  refused('hat', 'Femme', {}, { sts: Number.NaN, rows: 30 }, /Échantillon/);
});
