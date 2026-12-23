// Patrons de base : comptes justes dans toutes les tailles, dimensions finies, refus expliques.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BASES, PLAIN, RIBS, TEXTURES, basePattern } from '../src/base/index.ts';
import type { Base, Gauge, Style, Texture, Values } from '../src/base/index.ts';
import { EditRefused } from '../src/edit/index.ts';
import { assemble, facing } from '../src/model/index.ts';
import type { Fabric, Pattern } from '../src/model/index.ts';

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
    // beaucoup de tailles : un echantillon sur deux a chacune
    const [few, fine] = [b.sizes.length <= 12, { sts: 28, rows: 38 }];
    for (const [i, s] of b.sizes.entries()) for (const g of few ? [DK, fine] : [i % 2 === 0 ? DK : fine]) knitted(basePattern(b, s.values, g, { size: s.name }));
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

test('raglan de bas en haut : memes dimensions, mailles reunies, dessous de bras greffes', () => {
  for (const s of base('raglan-up').sizes) {
    const v = s.values as Record<'chest' | 'ease' | 'neck' | 'yoke' | 'body' | 'arm' | 'sleeve' | 'wrist' | 'rise' | 'rib', number>;
    const p = basePattern(base('raglan-up'), v, DK);
    const [body, one, two, yoke] = knitted(p).map(counts) as [number[], number[], number[], number[]];
    near(body[0] as number, DK.sts, v.chest + v.ease, 1, `${s.name}, corps`);
    near(body.length, DK.rows, v.body, 0.5, `${s.name}, longueur du corps`);
    assert.deepEqual(one, two);
    near(one[0] as number, DK.sts, v.wrist, 1, `${s.name}, poignet`);
    near(one.at(-2) as number, DK.sts, v.arm, 1, `${s.name}, haut de manche`);
    near(one.length, DK.rows, v.sleeve, 0.5, `${s.name}, longueur de manche`);
    assert.equal(yoke[0], (body.at(-1) as number) + 2 * (one.at(-1) as number));
    near(yoke.at(-2) as number, DK.sts, v.neck, 1, `${s.name}, encolure`);
    const turned = 2 * Math.floor(Math.round(v.rise * 3) / 2);
    near(yoke.length - 1 - Math.round((v.rib / 2) * 3) - turned, DK.rows, v.yoke, 0.5, `${s.name}, empiecement`);
    assert.ok(yoke.slice(1).every((x, i) => i === yoke.length - 2 || [0, 4, 8].includes((yoke[i] as number) - x)), s.name);
    // les mailles en attente du corps et des manches se greffent toutes
    const under = (body[0] as number) - (body.at(-1) as number);
    assert.equal((p.joins ?? []).reduce((t, j) => t + j.a.n, 0), under);
    assert.equal(2 * ((one.at(-2) as number) - (one.at(-1) as number)), under);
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

// ----- Point, rayures, manches et col -----

const styled = (id: string, over: Partial<Style> = {}): Style => ({ texture: TEXTURES.find((t) => t.id === id) as Texture, rib: RIBS[0] as Texture, ...over });

test('tous les points dans tous les ouvrages, sans compte faux', () => {
  for (const [k, b] of BASES.entries()) for (const [i, t] of TEXTURES.entries()) {
    const s = b.sizes[(k + i) % b.sizes.length];
    // un tiers des points par ouvrage ici ; le controle au hasard couvre les autres
    if ((k + i) % 3 === 0) knitted(basePattern(b, s?.values ?? {}, DK, {}, styled(t.id, i % 2 === 0 ? { stripes: { rows: 4, color: '#336699' } } : {})));
  }
});

test('manches et col : le premier choix laisse les mesures, les autres donnent un ouvrage', () => {
  for (const b of BASES) for (const v of b.variants ?? []) {
    const values = b.sizes[Math.floor(b.sizes.length / 2)]?.values ?? {};
    assert.deepEqual(v.options[0]?.change(values), values);
    for (const o of v.options.slice(1)) {
      const changed = o.change(values);
      assert.notDeepEqual(changed, values, `${b.title}, ${o.title}`);
      knitted(basePattern(b, changed, DK));
    }
  }
});

/** Sur l'envers comme sur l'endroit, maille endroit ou envers vue de l'endroit, de droite a gauche ; '.' : autre point. */
function seen(f: Fabric, row: number): string {
  const r = f.rows[row];
  const cells = (r?.nodes ?? []).map((x) => f.nodes[x]?.st ?? '');
  const right = (st: string): string => (st === 'k' ? 'k' : st === 'p' ? 'p' : '.');
  return (r?.side === 'WS' ? cells.reverse().map((st) => (st === 'k' ? 'p' : st === 'p' ? 'k' : '.')) : cells.map(right)).join('');
}

test('le damier se suit : carres entiers sur tout le corps, du bas de l\'empiecement au corps', () => {
  for (const id of ['raglan', 'raglan-up', 'round-yoke']) {
    const fabrics = assemble(basePattern(base(id), sized(base(id), 'Femme M'), DK, {}, styled('check'))).fabrics;
    const body = fabrics[0] as Fabric;
    const at = id === 'raglan' ? body.rows.length - 40 : 40;
    const row = seen(body, at);
    assert.equal(row.length % 8, 0, id);
    // en rond : que des carres de 4, sans maille isolee
    assert.match(row + row, /^(k{1,4}|p{1,4})((kkkk|pppp))+(k{1,4}|p{1,4})$/, `${id} : ${row}`);
    assert.ok([0, 1, 2, 3].some((x) => /^(kkkkpppp)+$/.test((row + row).slice(x, x + row.length)) || /^(ppppkkkk)+$/.test((row + row).slice(x, x + row.length))), id);
  }
});

test('empiecement rond : le damier commence des les mailles reunies, dans toutes les tailles', () => {
  for (const [i, s] of base('round-yoke').sizes.entries()) {
    if (i % 3 > 0) continue;
    const yoke = assemble(basePattern(base('round-yoke'), s.values, DK, {}, styled('check'))).fabrics[3] as Fabric;
    assert.match(seen(yoke, 3), /^(k{0,4}|p{0,4})(kkkk|pppp)+(k{0,4}|p{0,4})$/, s.name);
    assert.ok(seen(yoke, 3).includes('kkkkppppkkkkpppp'), s.name);
  }
});

test('gilet : augmentations sur l\'endroit tant qu\'il y a la place, bandes et boutonnieres', () => {
  const [whole, , , holes, plain] = made('cardigan', 'Femme M') as [Fabric, Fabric, Fabric, Fabric, Fabric];
  const n = counts(whole);
  const split = whole.rows.findIndex((r) => r.nodes.some((x) => whole.nodes[x]?.st === 'hold'));
  const wrong = whole.rows.slice(0, split).filter((r, i) => i > 0 && r.side === 'WS' && r.count !== n[i - 1]).length;
  const right = whole.rows.slice(0, split).filter((r, i) => i > 0 && r.side === 'RS' && r.count !== n[i - 1]).length;
  assert.ok(wrong <= 2 && right >= 25, `${right} rangs endroit, ${wrong} rangs envers`);
  assert.equal(counts(holes)[0], counts(plain)[0]);
  assert.equal(holes.nodes.filter((x) => x.st === 'yo').length, 8);
});

test('pull cousu et debardeur : dos et devant de meme hauteur, carrure, encolure', () => {
  for (const id of ['pull', 'vest']) {
    const v = sized(base(id), 'Femme M') as Record<'chest' | 'ease' | 'body' | 'armhole', number>;
    const [back, front, other] = made(id, 'Femme M') as [Fabric, Fabric, Fabric];
    near((counts(back)[0] as number) - 2, DK.sts, (v.chest + v.ease) / 2, 1, `${id}, dos`);
    assert.equal(back.rows.length, front.rows.length);
    near(back.rows.length - 1, DK.rows, v.body + v.armhole, 1, `${id}, hauteur`);
    const divided = front.rows.findIndex((r) => r.nodes.some((x) => front.nodes[x]?.st === 'hold'));
    assert.equal(front.rows.length - divided, other.rows.length);
  }
});

test('pull cousu : tout le tour des emmanchures et des tetes de manche est cousu', () => {
  for (const size of ['Enfant 2 ans', 'Femme M', 'Homme XL']) {
    const p = basePattern(base('pull'), sized(base('pull'), size), DK, {}, PLAIN);
    const fabrics = knitted(p);
    const sewn = facing(p, fabrics).flat().map(String);
    for (const name of ['Manche 1', 'Manche 2']) {
      const i = fabrics.findIndex((f) => f.piece === name);
      const f = fabrics[i] as Fabric;
      const top = f.nodes.filter((n) => n.st === 'bo').flatMap((n) => n.inputs);
      assert.deepEqual(top.filter((l) => !sewn.includes(String([i, l]))), [], `${size}, ${name}`);
    }
  }
});

test('mitaines, moufles, chaussette depuis la pointe, poncho', () => {
  const [hand, thumb] = made('mittens', 'Femme M') as [Fabric, Fabric];
  const n = counts(hand)[0] as number;
  near(n, DK.sts, 19, 1.5, 'tour de main');
  assert.ok(Math.max(...counts(hand)) > n + 8 && counts(thumb)[0] as number >= 8);
  near(counts(hand).length, DK.rows, 24.5, 0.5, 'hauteur');
  for (const g of [{ sts: 10, rows: 14 }, { sts: 14, rows: 20 }]) for (const s of base('mittens').sizes.slice(3)) made('mittens', s.name, g); // gros fils
  near(counts(made('mitts', 'Femme M')[0]).length - 1, DK.rows, 7 + 6.5 + 4.5, 0.5, 'mitaine');
  const g = { sts: 30, rows: 42 };
  const [, sock, heel] = made('toe-up', 'Femme moyenne', g) as [Fabric, Fabric, Fabric];
  near(counts(sock).at(-2) as number, g.sts, 20.5 * 0.9, 0.7, 'tour de jambe');
  assert.equal(counts(heel)[0], (counts(sock).at(-2) as number) + 2);
  const poncho = counts(made('poncho', 'Femme S M')[0]);
  assert.ok(poncho.every((c) => c % 4 === 0));
  near(poncho.at(-2) as number, DK.sts, 164, 2, 'tour du bas');
  near(poncho[60] as number, DK.sts, 116, 6, 'aux epaules'); // vite jusque-la, lentement ensuite
});

test('rayures : deux fils, cotes dans le premier, corps et manches raccordes au dessous de bras', () => {
  const p = basePattern(base('raglan-up'), sized(base('raglan-up'), 'Femme M'), DK, {}, styled('jersey', { stripes: { rows: 4, color: '#336699' } }));
  assert.deepEqual([Object.keys(p.yarns ?? {}), p.yarns?.['B']?.color], [['A', 'B'], '#336699']);
  const yarns = knitted(p).map((f) => f.rows.map((r) => f.loops[r.nodes.flatMap((x) => f.nodes[x]?.outputs ?? [])[0] ?? -1]?.yarn ?? 'A'));
  const [body, arm] = yarns as [string[], string[]];
  assert.ok(body.slice(0, 15).every((y) => y === 'A') && body.includes('B'));
  assert.deepEqual(body.slice(-40, -1), arm.slice(-40, -1));
});
