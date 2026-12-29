// Ouvrages en volume, portes ou etales : forme, tours refermes, fil devant ou derriere la surface.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BASES, PLAIN, basePattern } from '../src/base/index.ts';
import { assemble, facing, gaugeNote, knitPattern } from '../src/model/index.ts';
import type { Fabric, Pattern } from '../src/model/index.ts';
import { Dressing, buildMesh, garments, relax, roll, standFor, standsFor, dress } from '../src/render/index.ts';
import type { Mesh, Stand, Volume } from '../src/render/index.ts';
import { heightsOf, holesIn } from '../src/render/buttonholes.ts';
import { ground } from '../src/render/dress.ts';
import type { Outfit } from '../src/render/dress.ts';
import type { Shape } from '../src/render/inflate.ts';
import { readText, writeText } from '../src/text/index.ts';
import { load } from './outils.ts';

type V = [number, number, number];
/** Ouvrage mis en place ; `f` et `mesh` : sa premiere piece. */
interface Solid {
  fabrics: Fabric[];
  f: Fabric;
  mesh: Mesh;
  volume: Volume;
}

const [STITCHES, ROUNDS] = [40, 20];
/** Bien plus que les tours permis : au-dela, le calcul ne s'arrete pas. */
const MOST = 1000;

function solid(p: Pattern, stand: Stand | undefined, flat = false): Solid {
  const { fabrics } = assemble(p);
  // Une manche decrite une seule fois laisse des mailles en attente
  assert.deepEqual(fabrics.flatMap((f) => f.diagnostics).filter((d) => d.code !== 'loops-forgotten'), []);
  const f = fabrics[0] as Fabric;
  const job = new Dressing(p, fabrics, stand, flat);
  for (let i = 0; i < MOST && !job.done; i++) job.step();
  assert.ok(job.done, `${p.title} : le calcul ne s'arrete pas`);
  return { fabrics, f, mesh: buildMesh(f, true), volume: job.draw() };
}

function tube(): Pattern {
  const r = readText(`# t\n\nMonter ${STITCHES} m. en rond.\nTour 1 : m. end. jusqu'à la fin.\nRépéter le tour 1 encore ${ROUNDS - 1} fois.\n`, 'fr');
  assert.ok(r.pattern, JSON.stringify(r.diagnostics));
  return r.pattern;
}

function made(id: string, name: string): Pattern {
  const b = BASES.find((x) => x.id === id);
  const s = b?.sizes.find((x) => x.name === name);
  assert.ok(b && s, `${id}, ${name}`);
  return basePattern(b, s.values, { sts: 22, rows: 30 }, { size: name }, PLAIN);
}

const bonnet = load('justes', 'bonnet.json');
const plain = solid(tube(), undefined);
const laid = solid(tube(), undefined, true);
const hat = solid(bonnet, 'head');
const flatHat = solid(bonnet, 'head', true);

const three = (m: ArrayLike<number>, i: number): V => [m[3 * i]!, m[3 * i + 1]!, m[3 * i + 2]!];
const minus = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const far = (a: V, b: V): number => Math.hypot(...minus(a, b));
const mean = (ps: readonly V[]): V => [0, 1, 2].map((k) => ps.reduce((s, p) => s + p[k]!, 0) / ps.length) as V;
const close = (a: number, b: number, by: number, what = ''): void => assert.ok(Math.abs(a - b) <= by, `${what} ${a} au lieu de ${b}`);

/** Milieu d'une maille sur la surface. */
const place = ({ corners }: Volume, i: number): V => mean([0, 1, 2, 3].map((c) => three(corners, 4 * i + c)));
/** Points d'un tour (0 : montage), dans l'ordre du travail. */
const ids = (s: Solid, k: number): number[] => (k === 0 ? s.f.start : s.f.rows[k - 1]?.needle ?? []).map((l) => s.mesh.ofLoop[l] as number);
const round = (s: Solid, k: number): V[] => ids(s, k).map((i) => place(s.volume, i));
/** Distance de chaque maille d'un tour a l'axe vertical qui passe par son milieu. */
function radii(ps: readonly V[]): number[] {
  const c = mean(ps);
  return ps.map((p) => Math.hypot(p[0] - c[0], p[2] - c[2]));
}
/** Etendue en largeur, hauteur et profondeur. */
function size({ corners }: Volume): V {
  const [low, high]: [V, V] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  corners.forEach((x, i) => {
    low[i % 3] = Math.min(low[i % 3]!, x);
    high[i % 3] = Math.max(high[i % 3]!, x);
  });
  return minus(high, low);
}
/** Parts des mailles tournees vers l'oeil et vers le sol. */
function sides({ normal, patches }: Volume): [number, number] {
  const z = patches.map((_, i) => normal[3 * i + 2]!);
  return [z.filter((x) => x > 0.5).length / z.length, z.filter((x) => x < -0.5).length / z.length];
}
/** Nombres finis, une place par maille, un fil sauf pour les `taken`, tout dans la boule annoncee. */
function sound({ patches, corners, normal, tubes, radius }: Volume, nodes: number, taken: ReadonlySet<number> = new Set()): void {
  assert.equal(patches.length, nodes);
  assert.equal(corners.length, 12 * nodes);
  assert.equal(normal.length, 3 * nodes);
  assert.equal(tubes.at.length, 4 * tubes.patch.length);
  assert.equal(tubes.normal.length, 3 * tubes.patch.length);
  for (const m of [corners, normal, tubes.at, tubes.normal]) assert.ok(m.every(Number.isFinite));
  const drawn = new Set(tubes.patch);
  patches.forEach((_, i) => assert.equal(drawn.has(i), !taken.has(i), `fil de la maille ${i}`));
  for (let i = 0; i < 4 * nodes; i++) assert.ok(Math.hypot(...three(corners, i)) <= radius);
}

/** Mailles reprises d'une autre piece, qui n'ont pas de fil a elles : rangs dans tout l'ouvrage. */
const taken = ({ fabrics, volume }: Solid): Set<number> =>
  new Set(volume.patches.flatMap((p, i) => (fabrics[p.piece ?? 0]?.nodes[p.node]?.st === 'take' ? [i] : [])));

test('tube de jersey debout : circonference, hauteur, section ronde', () => {
  for (let k = 0; k <= ROUNDS; k++) {
    const ps = round(plain, k);
    assert.equal(ps.length, STITCHES);
    close(ps.reduce((s, p, i) => s + far(p, ps[(i + 1) % ps.length]!), 0), STITCHES, 0.5, `circonference du tour ${k}`);
    const r = radii(ps);
    assert.ok(Math.max(...r) < 1.08 * Math.min(...r), `tour ${k} : rayons de ${Math.min(...r)} a ${Math.max(...r)}`);
  }
  close(mean(round(plain, ROUNDS))[1] - mean(round(plain, 1))[1], (ROUNDS - 1) * 0.73, 0.1, 'hauteur');
});

test('tube debout : l\'endroit est dehors, le travail avance vers la gauche', () => {
  const { volume: v } = plain;
  for (let k = 0; k <= ROUNDS; k++) {
    const c = mean(round(plain, k));
    for (const i of ids(plain, k)) {
      const p = place(v, i);
      const out: V = [p[0] - c[0], 0, p[2] - c[2]];
      const n = three(v.normal, i);
      close(Math.hypot(...n), 1, 1e-5, 'normale');
      assert.ok(dot(n, out) > 0.9 * Math.hypot(...out), `maille ${i} du tour ${k}`);
    }
    const [a, b] = ids(plain, k) as [number, number];
    assert.ok(dot(minus(place(v, b), place(v, a)), minus(three(v.corners, 4 * a + 1), three(v.corners, 4 * a))) < 0);
  }
});

test('tube etale : deux couches de la moitie des mailles', () => {
  const [width, , depth] = size(laid.volume);
  close(width, STITCHES / 2, 2, 'largeur');
  assert.ok(depth < width / 6, `epaisseur ${depth}`);
  const [front, back] = sides(laid.volume);
  close(front, 0.5, 0.08, 'devant');
  close(back, 0.5, 0.08, 'dos');
});

test('bonnet porte : haut ferme, epais dans les deux sens, endroit dehors', () => {
  assert.equal(standFor(bonnet, hat.fabrics), 'head');
  const top = hat.f.rows.length;
  const [body, last] = [Math.min(...radii(round(hat, 20))), Math.max(...radii(round(hat, top)))];
  assert.ok(last < body / 4, `${last} contre ${body}`);
  assert.ok(mean(round(hat, top))[1] > mean(round(hat, 20))[1] + 3);
  const [width, , depth] = size(hat.volume);
  assert.ok(Math.min(width, depth) > 0.7 * Math.max(width, depth) && depth > 15, `${width} sur ${depth}`);
  for (let k = 0; k <= top; k++) {
    const ps = round(hat, k);
    // Le tour finit un rang plus haut qu'il ne commence ; au sommet, les mailles s'ecartent
    const usual = ps.slice(1).reduce((d, p, j) => d + far(p, ps[j]!), 0) / (ps.length - 1);
    const gap = far(ps[0]!, ps.at(-1)!);
    assert.ok(gap < usual + 1, `tour ${k} : ${gap} contre ${usual}`);
    if (k > 20) continue; // plus haut, l'endroit regarde vers le ciel
    const c = mean(ps);
    const out = ids(hat, k).filter((i, j) => dot(three(hat.volume.normal, i), minus(ps[j]!, c)) > 0);
    assert.equal(out.length, ps.length, `endroit du tour ${k}`);
  }
  assert.ok(ids(hat, top).every((i) => hat.volume.normal[3 * i + 1]! > 0));
});

test('bonnet etale : mince, autant de mailles dessus que dessous', () => {
  const [width, height, depth] = size(flatHat.volume);
  assert.ok(depth < Math.min(width, height) / 8, `${width} x ${height} x ${depth}`);
  const [front, back] = sides(flatHat.volume);
  close(front, 0.5, 0.08, 'devant');
  close(back, 0.5, 0.08, 'dos');
});

test('chaussette et moufle : portees et etalees', () => {
  for (const [id, name, stand] of [['sock', 'Enfant 3 ans', 'foot'], ['mittens', 'Enfant 4 ans', 'hand']] as const) {
    const p = made(id, name);
    for (const flat of [false, true]) {
      const s = solid(p, stand, flat);
      const { fabrics, volume } = s;
      assert.equal(standFor(p, fabrics), stand);
      sound(volume, fabrics.reduce((n, f) => n + buildMesh(f, f.construction === 'round').points.length, 0), taken(s));
      const [width, height, depth] = size(volume);
      assert.equal(depth < Math.min(width, height) / 6, flat, `${id} : ${width} x ${height} x ${depth}`);
    }
  }
});

test('debardeur et pull cousus : dos et devant de part et d\'autre du corps, coutures fermees, portes et etales', () => {
  for (const id of ['vest', 'pull']) {
    const p = made(id, 'Enfant 2 ans');
    for (const flat of [false, true]) {
      const { fabrics, volume } = solid(p, 'torso', flat);
      // sans titre parlant, le col ne fait pas un tour de cou ; en deux moities, un bonnet n'est pas pris pour un pull
      assert.deepEqual([p.title, 'x', 'Bonnet'].map((title) => standFor({ ...p, title } as Pattern, fabrics)), ['torso', 'torso', undefined]);
      const meshes = fabrics.map((f) => buildMesh(f, f.construction === 'round'));
      const first = meshes.map((_, i) => meshes.slice(0, i).reduce((n, m) => n + m.points.length, 0));
      const depth = (i: number): number => mean(meshes[i]!.points.map((_, k) => place(volume, first[i]! + k)))[2];
      assert.ok(depth(1) > depth(0), `${id} : devant contre dos`);
      const open = facing(p, fabrics).filter(([a, b]) => {
        const [i, j] = [a, b].map(([q, l]) => first[q]! + meshes[q]!.ofLoop[l]!) as [number, number];
        return far(place(volume, i), place(volume, j)) > 3; // aux epaules, deux mailles rabattues dos a dos
      });
      assert.deepEqual(open, [], `${id}, etale : ${flat}`);
    }
  }
});

test('pull d\'enfant, calcule par blocs : porte, mailles a leur largeur', () => {
  const p = made('raglan', 'Enfant 2 ans');
  const s = solid(p, 'torso');
  const { fabrics, volume } = s;
  assert.equal(standFor(p, fabrics), 'torso');
  const meshes = fabrics.map((f) => buildMesh(f, f.construction === 'round'));
  const total = meshes.reduce((n, m) => n + m.points.length, 0);
  assert.ok(total > 12_000, String(total));
  sound(volume, total, taken(s));
  /** Longueur des liaisons d'une maille a sa voisine de rang, rapportee au repos. */
  const stretch: number[] = [];
  let first = 0;
  for (const { links, points } of meshes) {
    for (const { a, b, dx, dy } of links) if (dy === 0) stretch.push(far(place(volume, first + a), place(volume, first + b)) / Math.abs(dx));
    first += points.length;
  }
  stretch.sort((a, b) => a - b);
  close(stretch[stretch.length >> 1]!, 1, 0.1, 'longueur mediane');
});

test('piece refermee : le fil passe d\'un tour au suivant ; ouverte : non', () => {
  const { f } = plain;
  for (const closed of [true, false]) {
    const mesh = closed ? buildMesh(f, true) : buildMesh(f);
    const firsts = f.rows.map((r) => mesh.ofLoop[r.needle?.[0] as number] as number);
    firsts.forEach((i, k) => {
      const before = (k === 0 ? f.start : f.rows[k - 1]?.needle ?? []).at(-1) as number;
      const end = mesh.ofLoop[before] as number;
      assert.equal(mesh.points[i]?.before, closed ? end : undefined);
      assert.equal(mesh.links.some((l) => l.dy === 0 && l.a === end && l.b === i), closed, `tour ${k + 1}`);
    });
  }
});

test('volume : tous les nombres sont finis, une place par maille', () => {
  for (const { mesh, volume } of [plain, laid, hat, flatHat]) {
    assert.deepEqual(volume.patches.map((p) => p.node), mesh.points.map((p) => p.node));
    sound(volume, mesh.points.length);
  }
});

test('maille endroit : jambes devant la surface ; envers : derriere', () => {
  const { f, mesh, volume: v } = hat;
  /** Ecart a la surface, selon la normale, des points du fil a mi-hauteur de chaque maille. */
  const legs = mesh.points.map((): number[] => []);
  v.tubes.patch.forEach((i, k) => {
    if (v.tubes.at[4 * k + 3]! < 0) return;
    const [bl, br, tl, tr] = [0, 1, 2, 3].map((c) => three(v.corners, 4 * i + c)) as [V, V, V, V];
    const foot = mean([bl, br]);
    const up = minus(mean([tl, tr]), foot);
    const p = minus([v.tubes.at[4 * k]!, v.tubes.at[4 * k + 1]!, v.tubes.at[4 * k + 2]!], foot);
    const part = dot(p, up) / dot(up, up);
    if (part > 0.3 && part < 0.6) legs[i]!.push(dot(minus(p, up.map((x) => x * part) as V), three(v.normal, i)));
  });
  // Une diminution tire de cote les mailles qu'elle prend : elles et les diminutions ne sont pas mesurees
  const pulled = new Set(f.loops.filter((l) => l.from.length > 1).flatMap((l) => l.from));
  const seen = { knit: 0, purl: 0 };
  mesh.points.forEach((p, i) => {
    const l = f.loops[p.loop ?? -1];
    if (!l || (l.kind !== 'knit' && l.kind !== 'purl') || l.from.length !== 1 || pulled.has(l.id)) return;
    assert.equal(v.patches[i]?.purl, l.kind === 'purl');
    assert.ok(legs[i]!.length > 0, `maille ${i} : pas de jambe`);
    for (const d of legs[i]!) assert.ok(l.kind === 'knit' ? d > 0.03 : d < -0.03, `${l.kind} ${i} : ${d}`);
    seen[l.kind]++;
  });
  assert.equal(seen.purl, 8 * 40);
  assert.ok(seen.knit > 1600, String(seen.knit));
});

test('sommet d\'un bonnet, porte ou etale : le fil passe dans les dernieres mailles et les reunit', () => {
  for (const flat of [false, true]) {
    const { f, mesh, volume } = solid(made('hat', 'Bébé'), 'head', flat);
    const heads = f.live.map((l) => mesh.ofLoop[l] as number).map((i) => mean([three(volume.corners, 4 * i + 2), three(volume.corners, 4 * i + 3)]));
    assert.equal(heads.length, 8);
    const middle = mean(heads);
    assert.ok(heads.every((p) => Math.hypot(p[0] - middle[0], p[1] - middle[1]) < 1), 'a moins d\'une maille du milieu');
  }
});

test('moufle : le pouce de la main sort au trou laisse pour lui, sans creux dessous', () => {
  const { fabrics } = assemble(made('mittens', 'Enfant 12 ans'));
  const job = new Dressing(made('mittens', 'Enfant 12 ans'), fabrics, 'hand');
  while (!job.done) job.step();
  const { links } = job['outfit'];
  const { at, u, v } = job['settling'].shape();
  const out = (i: number): V => {
    const [a, b] = [three(u, i), three(v, i)];
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  };
  // Creux : d'une maille a l'autre, les directions de sortie se rapprochent de plus de 15 degres
  const hollow = links.filter((l) => {
    if (l.dx === 0 && l.dy === 0) return false;
    const d = minus(three(at, l.b), three(at, l.a));
    const turn = minus(out(l.b), out(l.a));
    return (turn[0] * d[0] + turn[1] * d[1] + turn[2] * d[2]) / Math.hypot(...d) < -Math.sin(Math.PI / 12);
  });
  assert.ok(hollow.length < 10, `${hollow.length} liaisons en creux`);
});

test('bonnet et moufles dans un meme patron : deux ouvrages, chacun sur son corps', () => {
  const [hat, hand] = [made('hat', 'Enfant'), made('mittens', 'Enfant 4 ans')];
  const both: Pattern = { ...hat, title: 'Ensemble', pieces: [...hat.pieces, ...hand.pieces], joins: [...(hat.joins ?? []), ...(hand.joins ?? [])] };
  const { fabrics } = assemble(both);
  const all = garments(both, fabrics);
  assert.deepEqual(all.map((g) => [g.pieces, g.stand]), [[[0], 'head'], [hand.pieces.map((_, i) => i + 1), 'hand']]);
  // Meme moufle que seule : ses pieces se retrouvent entre elles
  const alone = solid(hand, 'hand');
  const g = all[1]!;
  const job = new Dressing(g.pattern, g.fabrics, g.stand);
  while (!job.done) job.step();
  assert.deepEqual(job.draw().corners, alone.volume.corners);
  // Un seul ouvrage : le patron tel quel
  assert.equal(garments(hand, alone.fabrics)[0]!.fabrics, alone.fabrics);
});

test('ouvrage reconnu a ses pieces, sans titre parlant', () => {
  const named = (p: Pattern, names: readonly string[]): string | undefined => {
    const { fabrics } = assemble(p);
    return standFor({ ...p, title: 'Modele 12' }, fabrics.map((f, i) => ({ ...f, piece: names[i] ?? f.piece })));
  };
  assert.equal(named(made('raglan', 'Enfant 2 ans'), ['Body', 'Sleeves', 'Sleeves (2)']), 'torso');
  assert.equal(named(made('sock', 'Enfant 3 ans'), ['Cuff', 'Heel Flap', 'Gusset']), 'foot');
  assert.equal(named(made('mittens', 'Enfant 4 ans'), ['Right', 'Thumb']), 'hand');
  assert.equal(named(made('hat', 'Enfant'), ['Body']), undefined, 'une piece seule ne suffit pas');
});

test('types proposes : ce que les pieces peuvent enfiler, quoi que dise le titre', () => {
  const stands = (p: Pattern): readonly string[] => standsFor(p, assemble(p).fabrics);
  const all = ['torso', 'head', 'neck', 'hand', 'foot'];
  assert.deepEqual(stands(tube()), all);
  assert.deepEqual(stands(bonnet), all);
  assert.deepEqual(stands(load('justes', 'torsade.json')), [], 'rien a enfiler');
  assert.deepEqual(stands(made('pull', 'Enfant 2 ans')), ['torso'], 'dos et devant cousus');
  // Un mauvais choix reste un dessin
  for (const stand of standsFor(bonnet, assemble(bonnet).fabrics)) assert.ok(solid(bonnet, stand).volume.corners.every(Number.isFinite), stand);
});

test('pull a epaules tombantes, col inacheve : panneaux droits poses a l\'endroit, col montre jusqu\'ou il est lu', () => {
  const [k, purl, off] = [{ row: [{ st: 'k', until: 0 }] }, { row: [{ st: 'p', until: 0 }] }, { row: [{ st: 'bo', until: 0 }] }];
  const jersey = (times: number): object => ({ repeat: [k, purl], times });
  const side = (of: string, take: string, n: number, more: object = {}): object => ({ take, of, n, ...more });
  // Des cotes serrees en bas : le milieu des rangs les plus larges est au-dessus du milieu du panneau
  const panel = (name: string): object => ({ name, construction: 'flat', castOn: { n: 78 },
    rows: [jersey(10), { row: [{ st: 'k' }, { st: 'm1l' }, { st: 'k', until: 1 }, { st: 'm1r' }, { st: 'k' }] }, purl, jersey(39)] });
  const sleeve = (name: string): object => ({ name, construction: 'flat', castOn: { n: 56 }, rows: [jersey(30), off] });
  // Le haut de la manche se coud du dessous de bras a l'epaule, puis de l'epaule au dessous de bras
  const arm = (name: string, one: string, other: string): object[] => [
    { join: 'sew', a: side(name, 'top-edge', 28, { after: 0 }), b: side(one, 'left-edge', 36, { rows: [65, 100] }) },
    { join: 'sew', a: side(name, 'top-edge', 28, { after: 28 }), b: side(other, 'right-edge', 36, { rows: [65, 100] }) },
    { join: 'sew', a: side(name, 'right-edge', 60, { rows: [1, 60] }), b: side(name, 'left-edge', 60, { rows: [1, 60] }) }];
  const p = { ...bonnet, title: 'Modele 16', notes: '', pieces: [panel('Dos'), panel('Devant'), sleeve('Manche A'), sleeve('Manche B'),
    // Une repetition qui ne tombe pas juste arrete le col a son cinquieme tour
    { name: 'Col', construction: 'round', start: [side('Dos', 'needle', 36, { after: 22 }), side('Devant', 'needle', 36, { after: 22 })],
      rows: [{ repeat: [k], times: 4 }, { row: [{ rep: [{ st: 'k', n: 4 }, { st: 'p', n: 3 }], until: 0 }] }, off] }],
  joins: [...arm('Manche A', 'Dos', 'Devant'), ...arm('Manche B', 'Devant', 'Dos'),
    { join: 'sew', a: side('Devant', 'right-edge', 64, { rows: [1, 64] }), b: side('Dos', 'left-edge', 64, { rows: [1, 64] }) },
    { join: 'sew', a: side('Devant', 'left-edge', 64, { rows: [1, 64] }), b: side('Dos', 'right-edge', 64, { rows: [1, 64] }) },
    { join: 'three-needle', a: side('Devant', 'needle', 22), b: side('Dos', 'needle', 22, { after: 58 }) },
    { join: 'three-needle', a: side('Devant', 'needle', 22, { after: 58 }), b: side('Dos', 'needle', 22) }] } as unknown as Pattern;
  const { fabrics } = assemble(p);
  assert.deepEqual(fabrics.map((f) => f.complete), [true, true, true, true, false]);
  assert.equal(standFor(p, fabrics), 'torso');
  // Une piece du corps inachevee, elle, ne se montre pas portee
  assert.equal(standFor(p, fabrics.map((f, i) => ({ ...f, complete: i !== 1 }))), undefined);
  const job = new Dressing(p, fabrics, 'torso');
  for (let i = 0; i < MOST && !job.done; i++) job.step();
  const volume = job.draw();
  const height = (piece: number, row: number): number => {
    const ys = volume.patches.flatMap((q, i) => (q.piece === piece && fabrics[piece]!.nodes[q.node]?.row === row ? [place(volume, i)[1]] : []));
    return ys.reduce((a, b) => a + b, 0) / ys.length;
  };
  for (const piece of [0, 1]) assert.ok(height(piece, 95) > height(piece, 5) + 30, `${fabrics[piece]!.piece} a l'envers`);
  assert.ok(height(4, 3) > height(0, 95), 'col en haut');
  // Le haut de la couture des cotes part de l'aisselle : plus haut, le bras retient les manches et le panneau
  const { outfit: { links }, settling } = job as unknown as { outfit: Outfit; settling: { shape(): Shape } };
  const { at } = settling.shape();
  const apart = (a: number, b: number): number => Math.hypot(...[0, 1, 2].map((i) => at[3 * a + i]! - at[3 * b + i]!));
  const worst = links.reduce((m, l) => Math.max(m, apart(l.a, l.b) - Math.hypot(l.dx, l.dy)), 0);
  assert.ok(worst < 3, `maille etiree de ${worst}`);
});

test('poncho en deux panneaux : tenu aux epaules, cotes ouverts, col dresse au milieu', () => {
  const [k, purl] = [{ row: [{ st: 'k', until: 0 }] }, { row: [{ st: 'p', until: 0 }] }];
  const panel = (name: string): object => ({ name, construction: 'flat', castOn: { n: 50 }, rows: [{ repeat: [k, purl], times: 40 }] });
  const side = (of: string, take: string, n: number, more: object = {}): object => ({ take, of, n, ...more });
  const p = { ...bonnet, title: 'Modele 15', notes: '', pieces: [panel('Dos'), panel('Devant'),
    { name: 'Col', construction: 'flat', castOn: { n: 44 }, rows: [{ repeat: [k, purl], times: 10 }] }],
  joins: [
    { join: 'three-needle', a: side('Devant', 'needle', 14), b: side('Dos', 'needle', 14, { after: 36 }) },
    { join: 'three-needle', a: side('Devant', 'needle', 14, { after: 36 }), b: side('Dos', 'needle', 14) },
    { join: 'sew', a: side('Col', 'needle', 22), b: side('Devant', 'needle', 22, { after: 14 }) },
    { join: 'sew', a: side('Col', 'needle', 22, { after: 22 }), b: side('Dos', 'needle', 22, { after: 14 }) },
    { join: 'sew', a: side('Col', 'right-edge', 20, { rows: [1, 20] }), b: side('Col', 'left-edge', 20, { rows: [1, 20] }) },
  ] } as unknown as Pattern;
  const { fabrics } = assemble(p);
  assert.equal(standFor(p, fabrics), 'torso');
  // Sans l'une des epaules, ou avec des manches : autre chose
  assert.equal(standFor({ ...p, joins: p.joins!.slice(1) }, fabrics), undefined);
  assert.equal(standFor(p, fabrics.map((f) => (f.piece === 'Col' ? { ...f, piece: 'Manche' } : f))), undefined);
  const { volume } = solid(p, 'torso');
  const meshes = fabrics.map((f) => buildMesh(f));
  const first = meshes.map((_, i) => meshes.slice(0, i).reduce((n, m) => n + m.points.length, 0));
  const of = (piece: number): V[] => meshes[piece]!.points.map((_, i) => place(volume, first[piece]! + i));
  const [back, front, collar] = [0, 1, 2].map((i) => mean(of(i))) as [V, V, V];
  assert.ok(front[2] > back[2] + 5, `devant ${front} contre dos ${back}`);
  close(front[1], back[1], 6, 'hauteur du devant');
  assert.ok(collar[1] > Math.max(front[1], back[1]) + 15 && Math.abs(collar[0]) < 2, `col ${collar}`);
  meshes.forEach((m, i) => {
    const gaps = m.links.map(({ a, b, dx, dy }) => far(place(volume, first[i]! + a), place(volume, first[i]! + b)) - Math.hypot(dx, dy));
    assert.ok(Math.max(...gaps) < 2, `${fabrics[i]!.piece} : maille etiree de ${Math.max(...gaps)}`);
  });
});

test('talon rapporte : le fil de recuperation retire ouvre le talon, sous la cheville', () => {
  const p = made('toe-up', 'Enfant 3 ans');
  const { fabrics } = assemble(p);
  const { volume } = solid(p, 'foot');
  const meshes = fabrics.map((f) => buildMesh(f, f.construction === 'round'));
  const first = meshes.map((_, i) => meshes.slice(0, i).reduce((n, m) => n + m.points.length, 0));
  const [sock, heel] = [1, 2];
  const at = (piece: number, i: number): V => place(volume, first[piece]! + i);
  // Bords de l'ouverture : la poche du talon les ecarte
  const wide = fabrics[sock]!.nodes.filter((n) => n.st === 'waste').map((n) => far(at(sock, meshes[sock]!.ofLoop[n.inputs[0]!]!), at(sock, meshes[sock]!.ofLoop[n.outputs[0]!]!)));
  assert.ok(wide[Math.floor(wide.length / 2)]! > 4, `ouverture de ${wide[Math.floor(wide.length / 2)]}`);
  const gaps = meshes[heel]!.links.map(({ a, b, dx, dy }) => far(at(heel, a), at(heel, b)) - Math.hypot(dx, dy));
  assert.ok(Math.max(...gaps) < 3, `talon etire de ${Math.max(...gaps)}`);
  // Le talon est au milieu de la largeur du pied, pas sur un cote
  const own = (piece: number): V[] => meshes[piece]!.points.map((_, i) => at(piece, i));
  close(mean(own(heel))[0], mean(own(sock))[0], 3, 'talon de cote');
});

test('chaussette depuis la pointe, talon a rabat : le talon sous le pied, son rabat jusqu\'a la jambe', () => {
  const k = { row: [{ st: 'k', until: 0 }] };
  const wider = { row: [{ st: 'k', n: 13 }, { st: 'm1l' }, { st: 'k', until: 1 }, { st: 'm1r' }, { st: 'k' }] };
  // Chaque rang du rabat prend une maille du gousset
  const back = { row: [{ st: 'sl' }, { st: 'p', n: 10 }, { st: 'p2tog' }], turn: true };
  const p = { ...bonnet, title: 'Chaussette', notes: '', joins: [], pieces: [
    { name: 'Pied', construction: 'round', castOn: { n: 24 }, rows: [{ repeat: [k], times: 24 }, { repeat: [wider, k], times: 6 }] },
    { name: 'Talon', construction: 'flat', start: [{ take: 'needle', of: 'Pied', n: 24, after: 12 }], rows: [
      { row: [{ st: 'k', n: 17 }, { st: 'ssk' }], turn: true }, back, { repeat: [{ row: [{ st: 'sl' }, { st: 'k', n: 10 }, { st: 'ssk' }], turn: true }, back], times: 5 }, k] },
    { name: 'Jambe', construction: 'round', start: [{ take: 'needle', of: 'Pied', n: 12 }, { take: 'needle', of: 'Talon', n: 12 }], rows: [{ repeat: [k], times: 20 }, { row: [{ st: 'bo', until: 0 }] }] },
  ] } as unknown as Pattern;
  const { fabrics, volume } = solid(p, 'foot');
  const meshes = fabrics.map((f) => buildMesh(f, f.construction === 'round'));
  const first = meshes.map((_, i) => meshes.slice(0, i).reduce((n, m) => n + m.points.length, 0));
  const heights = (i: number): number[] => meshes[i]!.points.map((_, q) => place(volume, first[i]! + q)[1]);
  const [foot, heel, leg] = [0, 1, 2].map(heights) as [number[], number[], number[]];
  const low = (ys: number[]): number => Math.min(...ys);
  close(low(heel), low(foot), 4, 'talon perche');
  close(Math.max(...heel), low(leg), 2, 'rabat plus haut que la jambe');
  meshes.forEach((m, i) => {
    const gaps = m.links.map(({ a, b, dx, dy }) => far(place(volume, first[i]! + a), place(volume, first[i]! + b)) - Math.hypot(dx, dy));
    assert.ok(Math.max(...gaps) < 1, `${fabrics[i]!.piece} : maille etiree de ${Math.max(...gaps)}`);
  });
});

test('haut commence a plat puis ferme en rond : manches de part et d\'autre, col au-dessus', () => {
  const k = { row: [{ st: 'k', until: 0 }] };
  const more = (times: number): object => ({ row: [{ rep: [{ st: 'k', n: 4 }, { st: 'm1l' }], times }, { st: 'k', until: 0 }] });
  const plain = (times: number): object => ({ repeat: [k], times });
  const sleeve = (name: string, after: number): object => ({ name, construction: 'round', start: [{ take: 'held', of: 'Corps', n: 20, after }], rows: [plain(24), { row: [{ st: 'bo', until: 0 }] }] });
  const p = { ...bonnet, title: 'Modele 12', notes: '', joins: [], pieces: [
    { name: 'Haut', construction: 'flat', castOn: { n: 60 }, rows: [{ repeat: [k, { row: [{ st: 'p', until: 0 }] }], times: 4 }] },
    { name: 'Corps', construction: 'round', start: [{ take: 'needle', of: 'Haut', n: 60 }, { take: 'new', n: 8 }], rows: [plain(2), more(17), plain(4), more(21), plain(4),
      { row: [{ st: 'k', n: 18 }, { st: 'hold', n: 20 }, { st: 'k', n: 30 }, { st: 'hold', n: 20 }, { st: 'k', until: 0 }] }, plain(24), { row: [{ st: 'bo', until: 0 }] }] },
    sleeve('Manche 1', 0), sleeve('Manche 2', 20),
    { name: 'Bordure', construction: 'round', start: [{ take: 'bottom-edge', of: 'Haut', n: 60 }, { take: 'right-edge', of: 'Haut', n: 6 }, { take: 'bottom-edge', of: 'Corps', n: 8 },
      { take: 'left-edge', of: 'Haut', n: 6 }], rows: [plain(5), { row: [{ st: 'bo', until: 0 }] }] },
  ] } as unknown as Pattern;
  const { fabrics } = assemble(p);
  const s = solid(p, standFor(p, fabrics));
  const meshes = fabrics.map((f) => buildMesh(f, f.construction === 'round'));
  const first = meshes.map((_, i) => meshes.slice(0, i).reduce((n, m) => n + m.points.length, 0));
  const at = (i: number): V => mean(meshes[i]!.points.map((_, q) => place(s.volume, first[i]! + q)));
  assert.ok(at(2)[0] * at(3)[0] < 0 && Math.abs(at(2)[0] - at(3)[0]) > 20, `${at(2)} et ${at(3)}`);
  assert.ok(at(4)[1] > at(0)[1] && at(0)[1] > at(1)[1], 'col, haut, corps');
  for (const [i, f] of fabrics.entries()) {
    for (const l of f.start) {
      const o = f.loops[l]?.origin;
      if (o) assert.ok(far(place(s.volume, first[i]! + meshes[i]!.ofLoop[l]!), place(s.volume, first[o.piece]! + meshes[o.piece]!.ofLoop[o.loop]!)) < 5, `${f.piece} detachee`);
    }
  }
});

test('manche decrite une seule fois : dessinee des deux cotes', () => {
  /** Le meme pull sans sa seconde manche. */
  const single = (p: Pattern): Pattern => {
    const [first, second] = p.pieces.map((q) => q.name).filter((n) => /^Manche/.test(n)) as [string, string];
    return { ...p, pieces: p.pieces.filter((q) => q.name !== second).map((q) => (q.name === first ? { ...q, name: 'Manches' } : q)),
      joins: (p.joins ?? []).filter((j) => j.a.of !== second && j.b.of !== second)
        .map((j) => ({ ...j, a: { ...j.a, of: j.a.of === first ? 'Manches' : j.a.of }, b: { ...j.b, of: j.b.of === first ? 'Manches' : j.b.of } })) };
  };
  for (const id of ['raglan', 'pull']) {
    const p = single(made(id, 'Enfant 2 ans'));
    const { fabrics, volume } = solid(p, 'torso');
    const sleeve = fabrics.findIndex((f) => f.piece === 'Manches');
    const own = volume.patches.flatMap((q, i) => (q.piece === sleeve ? [place(volume, i)] : []));
    const [left, right] = [own.filter((q) => q[0] > 0), own.filter((q) => q[0] < 0)];
    // Deux fois les memes mailles, a la meme distance du milieu
    assert.equal(left.length, right.length, id);
    assert.equal(new Set(volume.patches.filter((q) => q.piece === sleeve).map((q) => q.node)).size, own.length / 2);
    const [a, b] = [mean(left), mean(right)];
    assert.ok(Math.abs(a[0] + b[0]) < 0.1 * a[0] && Math.abs(a[1] - b[1]) < 3, `${id} : ${a} et ${b}`);
    // Le corps entier ne change pas de taille : la copie tient a l'emmanchure
    const whole = solid(made(id, 'Enfant 2 ans'), 'torso').volume;
    assert.ok(Math.abs(whole.radius - volume.radius) < 0.05 * whole.radius, `${id} : ${volume.radius} au lieu de ${whole.radius}`);
  }
});

test('gilet a deux devants et poche : chaque devant de son cote, bordure cousue par son dernier rang, fond dessous', () => {
  const jersey = (times: number): object => ({ repeat: [{ row: [{ st: 'k', until: 0 }] }, { row: [{ st: 'p', until: 0 }] }], times });
  const off = { row: [{ st: 'bo', until: 0 }] };
  const front = (name: string): object => ({ name, construction: 'flat', castOn: { n: 22 }, rows: [jersey(30), off] });
  const sew = (a: object, b: object): object => ({ join: 'sew', a, b });
  const side = (of: string, take: string, n: number, more: object = {}): object => ({ take, of, n, ...more });
  const p = { ...bonnet, title: 'Modele 12', notes: '', pieces: [
    { name: 'Dos', construction: 'flat', castOn: { n: 48 }, rows: [jersey(30), off] },
    { name: 'Fond', construction: 'flat', castOn: { n: 8 }, rows: [jersey(6)] },
    { name: 'Devant A', construction: 'flat', castOn: { n: 22 }, rows: [jersey(20), { row: [{ st: 'k', n: 7 }, { st: 'bo', n: 8 }, { st: 'k', until: 0 }] }] },
    { name: 'Haut A', construction: 'flat', firstSide: 'ws', start: [side('Devant A', 'needle', 7), side('Fond', 'needle', 8), side('Devant A', 'needle', 7, { after: 7 })],
      rows: [{ row: [{ st: 'p', until: 0 }] }, jersey(9), off] },
    front('Devant B'),
    { name: 'Bordure', construction: 'flat', castOn: { n: 50 }, rows: [jersey(2)] },
  ], joins: [
    sew(side('Devant A', 'right-edge', 20, { rows: [1, 40] }), side('Dos', 'left-edge', 20, { rows: [1, 40] })),
    sew(side('Devant B', 'left-edge', 20, { rows: [1, 40] }), side('Dos', 'right-edge', 20, { rows: [1, 40] })),
    sew(side('Haut A', 'top-edge', 12, { after: 0 }), side('Dos', 'top-edge', 12, { after: 36 })),
    sew(side('Devant B', 'top-edge', 12, { after: 10 }), side('Dos', 'top-edge', 12, { after: 0 })),
    sew(side('Bordure', 'needle', 50), side('Devant B', 'right-edge', 50, { rows: [1, 60] })),
  ] } as unknown as Pattern;
  const { fabrics } = assemble(p);
  assert.equal(standFor(p, fabrics), 'torso');
  const { volume } = solid(p, 'torso');
  const meshes = fabrics.map((f) => buildMesh(f, false));
  const first = meshes.map((_, i) => meshes.slice(0, i).reduce((n, m) => n + m.points.length, 0));
  const [back, lining, a, , b, band] = meshes.map((m, i) => mean(m.points.map((_, q) => place(volume, first[i]! + q)))) as V[];
  assert.ok(a![0] > 3 && b![0] < -3, `${a} et ${b}`);
  assert.ok(Math.min(a![2], b![2]) > back![2] + 3, 'devants contre dos');
  assert.ok(band![0] > b![0], 'bordure au milieu');
  // Au milieu, le devant droit de qui le porte et sa bordure passent sur le gauche
  const middleOf = (i: number): number => mean(meshes[i]!.points.map((_, q) => place(volume, first[i]! + q)).filter((q) => q[2] > 0 && Math.abs(q[0] - back![0]) < 1.2))[2];
  assert.ok(middleOf(5) > middleOf(2) + 0.4, `bordure a ${middleOf(5)}, devant gauche a ${middleOf(2)}`);
  assert.ok(lining![0] > 0 && lining![2] > back![2] + 3, `fond de poche derriere le devant : ${lining}`);
  for (const [[i, l], [j, m]] of facing(p, fabrics)) {
    assert.ok(far(place(volume, first[i]! + meshes[i]!.ofLoop[l]!), place(volume, first[j]! + meshes[j]!.ofLoop[m]!)) < 5, `${fabrics[i]!.piece} et ${fabrics[j]!.piece}`);
  }
});

test('maille tiree a travers le corps : ramenee d\'abord ou elle etait, puis liberee de l\'autre cote', () => {
  // Un cou de 5 cm de rayon, une maille par cm : elle part devant, ses voisines sont derriere
  const { push } = ground({ distance: (x, _, z) => Math.hypot(x, z) - 5 }, 1, new Int32Array([1]), 0, 1);
  const go = (z: number): [string, number] => {
    const p = new Float64Array([0, 0, z]);
    return [push(0, p), p[2]!];
  };
  assert.deepEqual(go(8), ['free', 8]);
  assert.deepEqual(go(-1), ['back', 8]);
  const rest = Array.from({ length: 20 }, () => go(-1));
  const out = rest.find(([how]) => how === 'out');
  assert.ok(out && out[1] < -5, `encore ramenee apres vingt tours : ${rest[19]!.join(' ')}`);
});

const jersey = (times: number): object => ({ repeat: [{ row: [{ st: 'k', until: 0 }] }, { row: [{ st: 'p', until: 0 }] }], times });

/** Pull sans manches, et un col releve sur l'encolure, a plat ; `closed` : ses deux bouts cousus ensemble. */
function collared(rows: object[], closed: boolean): Pattern {
  const off = { row: [{ st: 'bo', until: 0 }] };
  const panel = (name: string): object => ({ name, construction: 'flat', castOn: { n: 46 }, rows: [jersey(34), off] });
  const sew = (a: object, b: object): object => ({ join: 'sew', a, b });
  const side = (of: string, take: string, n: number, more: object = {}): object => ({ take, of, n, ...more });
  const times = (rows[0] as { times?: number }).times ?? 0;
  return { ...bonnet, title: 'Modele 13', notes: '', pieces: [panel('Dos'), panel('Devant'),
    { name: 'Col', construction: 'flat', start: ['Dos', 'Devant'].map((of) => side(of, 'top-edge', 26, { after: 10, bindOffs: true })), rows: [...rows, off] },
  ], joins: [
    sew(side('Dos', 'left-edge', 44, { rows: [1, 44] }), side('Devant', 'right-edge', 44, { rows: [1, 44] })),
    sew(side('Dos', 'right-edge', 44, { rows: [1, 44] }), side('Devant', 'left-edge', 44, { rows: [1, 44] })),
    sew(side('Dos', 'top-edge', 10, { after: 0, bindOffs: true }), side('Devant', 'top-edge', 10, { after: 36, bindOffs: true })),
    sew(side('Dos', 'top-edge', 10, { after: 36, bindOffs: true }), side('Devant', 'top-edge', 10, { after: 0, bindOffs: true })),
    ...(closed ? [sew(side('Col', 'left-edge', 2 * times), side('Col', 'right-edge', 2 * times))] : []),
  ] } as unknown as Pattern;
}

test('grand col tricote a plat puis referme par une couture : dresse au milieu, pas enfile sur un bras', () => {
  const p = collared([jersey(12)], true);
  const { volume, fabrics } = solid(p, 'torso');
  const meshes = fabrics.map((f) => buildMesh(f, f.construction === 'round'));
  const first = meshes.map((_, i) => meshes.slice(0, i).reduce((n, m) => n + m.points.length, 0));
  const [back, front, collar] = meshes.map((m, i) => mean(m.points.map((_, q) => place(volume, first[i]! + q)))) as V[];
  close(collar![0], (back![0] + front![0]) / 2, 1, 'col de cote :');
  // Panneaux de 69 rangs : le milieu du col est au-dessus de leur bord
  assert.ok(collar![1] > back![1] + 0.35 * 69 * 0.7, `col a ${collar![1]}, dos a ${back![1]}`);
  for (const [[i, l], [j, m]] of facing(p, fabrics)) {
    const gap = far(place(volume, first[i]! + meshes[i]!.ofLoop[l]!), place(volume, first[j]! + meshes[j]!.ofLoop[m]!));
    assert.ok(gap < 3, `${fabrics[i]!.piece} et ${fabrics[j]!.piece} : ${gap}`);
  }
});

/** Par colonne du col, depuis sa maille de l'encolure : distance de la maille du bord libre, et de la plus eloignee. */
function columns(p: Pattern, flat = false): { gap: number; tall: number }[] {
  const { volume, fabrics } = solid(p, 'torso', flat);
  const meshes = fabrics.map((f) => buildMesh(f, f.construction === 'round'));
  const [f, mesh] = [fabrics[2]!, meshes[2]!];
  const first = meshes[0]!.points.length + meshes[1]!.points.length;
  const up = new Map(mesh.links.filter((l) => l.dy !== 0).map((l) => [l.a, l.b]));
  return f.start.map((l) => {
    const own = [mesh.ofLoop[l]!];
    for (let i = up.get(own[0]!); i !== undefined; i = up.get(i)) own.push(i);
    const at = own.map((i) => place(volume, first + i));
    return { gap: far(at[0]!, at.at(-1)!), tall: Math.max(...at.map((q) => far(q, at[0]!))) };
  });
}

test('grand col : rabattu sur lui-meme jusqu\'a l\'encolure ; etale au sol, deplie', () => {
  // 60 rangs de jersey : 44 largeurs de maille, donc 22 rabattues
  const p = collared([jersey(30)], true);
  for (const { gap, tall } of columns(p)) {
    assert.ok(gap < 5, `bord libre a ${gap} de l'encolure`);
    close(tall, 20, 4, 'pli');
  }
  const flat = columns(p, true);
  assert.ok(flat.every(({ gap }) => gap > 35), 'col plie au sol');
});

test('col roule tricote avec l\'empiecement : rabattu, l\'encolure au cou et les emmanchures aux bras, comme avec un col ras du cou', () => {
  for (const id of ['raglan', 'raglan-up', 'round-yoke']) {
    const base = BASES.find((x) => x.id === id)!;
    const { values } = base.sizes.find((x) => x.name === 'Enfant 2 ans')!;
    /** Haut des manches et haut du pull, depuis le bas ; etirement le plus grand. */
    const worn = (collar: number): { sleeve: number; longest: number; high: number } => {
      const p = basePattern(base, { ...values, collar }, { sts: 13, rows: 18 }, {}, PLAIN);
      const { volume, fabrics } = solid(p, 'torso');
      const meshes = fabrics.map((f) => buildMesh(f, true));
      const first = meshes.map((_, i) => meshes.slice(0, i).reduce((n, m) => n + m.points.length, 0));
      const at = (i: number, q: number): V => place(volume, first[i]! + q);
      const arm = fabrics.findIndex((f) => f.piece.startsWith('Manche'));
      const heights = meshes.flatMap((m, i) => m.points.map((_, q) => at(i, q)[1]));
      return {
        sleeve: Math.max(...meshes[arm]!.points.map((_, q) => at(arm, q)[1])) - Math.min(...heights),
        longest: Math.max(...meshes.flatMap((m, i) => m.links.map((l) => far(at(i, l.a), at(i, l.b)) - Math.hypot(l.dx, l.dy)))),
        high: Math.max(...heights) - Math.min(...heights),
      };
    };
    const [low, tall] = [worn(2), worn(20)];
    close(tall.sleeve, low.sleeve, 4, `${id}, haut des manches`);
    // Le fil qui saute les mailles en attente sous le bras compte dans les deux
    assert.ok(tall.longest < low.longest + 1, `${id} : maille etiree de ${tall.longest}, ${low.longest} avec un col bas`);
    // 20 cm font 26 largeurs de maille ; rabattu, le col en montre la moitie
    const more = tall.high - low.high;
    assert.ok(more > 5 && more < 15, `${id} : col plus haut de ${more}`);
  }
});

test('col chale : rabattu dans la nuque, a plat aux deux bouts', () => {
  // Rangs raccourcis, une maille de plus a chaque fois de chaque cote, puis quelques rangs entiers
  const short = Array.from({ length: 33 }, (_, i) => ({ row: [{ st: i % 2 === 0 ? 'p' : 'k', n: 16 + i }], turn: true }));
  const own = columns(collared([{ row: [{ st: 'k', n: 34 }], turn: true }, ...short, { row: [{ st: 'k', until: 0 }] }, { row: [{ st: 'p', until: 0 }] }, jersey(6)], false));
  const middle = own[26]!;
  assert.ok(middle.gap < 0.35 * middle.tall && middle.tall > 10, `milieu : bord libre a ${middle.gap}, pli a ${middle.tall}`);
  for (const { gap, tall } of [own[0]!, own.at(-1)!]) close(gap, tall, 0.5, 'bout plie');
});

test('gilet commence par les epaules : corps ouvert devant sous le dos et les devants, deux manches, bande le long des bords', () => {
  const jersey = (times: number): object => ({ repeat: [{ row: [{ st: 'k', until: 0 }] }, { row: [{ st: 'p', until: 0 }] }], times });
  const off = { row: [{ st: 'bo', until: 0 }] };
  const side = (of: string, take: string, n: number, more: object = {}): object => ({ take, of, n, ...more });
  const cord = (name: string, after: number): object => ({ name, construction: 'round', cord: true, castOn: { n: 3 }, beside: [side('Dos', 'bottom-edge', 16, { after })],
    rows: [{ repeat: [{ row: [{ st: 'k', n: 2 }, { st: 'jssk' }] }], times: 16 }, off] });
  const front = (name: string, from: string): object => ({ name, construction: 'flat', start: [side(from, 'right-edge', 16, { rows: [1, 16] })], rows: [jersey(20)] });
  const pair = { rep: [{ st: 'sl-wyif' }, { st: 'k' }], times: 4 };
  const p = { ...bonnet, title: 'Modele 13', notes: '', pieces: [
    { name: 'Dos', construction: 'flat', castOn: { n: 48 }, rows: [jersey(20)] },
    cord('Cordon B', 0),
    front('Devant B', 'Cordon B'),
    cord('Cordon A', 32),
    front('Devant A', 'Cordon A'),
    { name: 'Corps', construction: 'flat', start: [side('Devant A', 'needle', 16), side('Dos', 'needle', 48), side('Devant B', 'needle', 16)], rows: [jersey(20), off] },
    { name: 'Manches', construction: 'round', start: [side('Devant A', 'left-edge', 28), side('Dos', 'right-edge', 28)], rows: [{ repeat: [{ row: [{ st: 'k', until: 0 }] }], times: 40 }, off] },
    { name: 'Bande', construction: 'flat', castOn: { n: 8 }, beside: [side('Corps', 'left-edge', 40, { rows: [1, 40] }), side('Devant B', 'left-edge', 40, { rows: [1, 40] }),
      side('Dos', 'bottom-edge', 16, { after: 16 }), side('Devant A', 'right-edge', 40, { rows: [1, 40] }), side('Corps', 'right-edge', 40, { rows: [1, 40] })],
      rows: [{ repeat: [{ row: [{ rep: [{ st: 'sl-wyif' }, { st: 'k' }], times: 3 }, { st: 'sl-wyif' }, { st: 'jssk' }] }, { row: [pair] }], times: 176 }, off] },
  ], joins: [] } as unknown as Pattern;
  const { fabrics } = assemble(p);
  assert.deepEqual(fabrics.flatMap((f) => f.diagnostics), []);
  assert.equal(standFor(p, fabrics), 'torso');
  const { volume } = solid(p, 'torso');
  const meshes = fabrics.map((f) => buildMesh(f, f.construction === 'round'));
  const first = meshes.map((_, i) => meshes.slice(0, i).reduce((n, m) => n + m.points.length, 0));
  const at = (piece: number, loop: number): V => place(volume, first[piece]! + meshes[piece]!.ofLoop[loop]!);
  const [back, , b, , a, body] = meshes.map((m, i) => mean(m.points.map((_, q) => place(volume, first[i]! + q)))) as V[];
  assert.ok(a![0] > 3 && b![0] < -3, `${a} et ${b}`);
  assert.ok(Math.min(a![2], b![2]) > back![2] + 3, 'devants contre dos');
  assert.ok(body![1] < Math.min(back![1], a![1], b![1]) - 10, 'corps sous les epaules');
  const low = fabrics[5]!.rows[20]!.needle!;
  assert.ok(at(5, low[0]!)[0] > 0 && at(5, low.at(-1)!)[0] < 0 && Math.min(at(5, low[0]!)[2], at(5, low.at(-1)!)[2]) > body![2], 'ouvert devant');
  // La seconde manche, dessinee de l'autre cote
  const sleeve = volume.patches.flatMap((q, i) => (q.piece === 6 ? [place(volume, i)[0]] : []));
  assert.equal(sleeve.filter((x) => x > 0).length, sleeve.filter((x) => x < 0).length);
  // Tricot double : deux rangs font un tour, la bande a la longueur du bord
  const long = (f: Fabric): number => Math.max(...relax(buildMesh(f)).y);
  close(long(fabrics[7]!), 4 * long(fabrics[0]!) + 16, 20, 'longueur de la bande');
  for (const [i, f] of fabrics.entries()) {
    for (const l of f.start) {
      const o = f.loops[l]!.origin;
      if (o) assert.ok(far(at(i, l), at(o.piece, o.loop)) < 3, `${f.piece} et ${fabrics[o.piece]!.piece}`);
    }
    for (const n of f.nodes) for (const l of n.inputs.filter((q) => f.beside.includes(q))) {
      const o = f.loops[l]!.origin!;
      if (n.outputs[0] !== undefined) assert.ok(far(at(i, n.outputs[0]), at(o.piece, o.loop)) < 3, `${f.piece} le long de ${fabrics[o.piece]!.piece}`);
    }
  }
});

test('gilet de haut en bas : chaque bande en tricot double suit son devant, la droite de qui le porte passe sur la gauche', () => {
  const p = structuredClone(made('cardigan', 'Enfant 4 ans')) as unknown as { pieces: object[] };
  p.pieces.splice(3); // sans ses bandes relevees
  const [body] = assemble(p as unknown as Pattern).fabrics as [Fabric];
  const rows = body.rows.length - 1;
  const pair = [{ row: [{ rep: [{ st: 'k' }, { st: 'sl-wyif' }], times: 4 }, { st: 'jssk' }] }, { row: [{ st: 'sl-wyif' }, { rep: [{ st: 'k' }, { st: 'sl-wyif' }], times: 4 }] }];
  const n = Math.floor(0.75 * rows);
  const band = (name: string, take: string): object => ({ name, construction: 'flat', castOn: { n: 9 }, beside: [{ take, of: body.piece, n, rows: [1, rows] }],
    rows: [{ repeat: pair, times: n }, { row: [{ st: 'bo', until: 0 }] }] });
  p.pieces.push(band('Bande droite', 'left-edge'), band('Bande gauche', 'right-edge'));
  const pattern = p as unknown as Pattern;
  const { fabrics } = assemble(pattern);
  assert.deepEqual(fabrics.flatMap((f) => f.diagnostics.filter((d) => d.severity === 'error')), []);
  const { lap, offset, meshes, start: { at, u, v } } = dress(pattern, fabrics, 'torso');
  for (const [name, side] of [['Bande droite', -1], ['Bande gauche', 1]] as const) {
    const i = fabrics.findIndex((f) => f.piece === name);
    const own = meshes[i]!.points.map((_, q) => offset[i]! + q);
    assert.ok(own.every((q) => lap![q] === side), `${name} : cote`);
    // Couchee sur le devant : aucune maille ne montre son envers, ni ne s'ecarte du milieu
    const front = own.filter((q) => at[3 * q + 2]! > 0);
    const back = front.filter((q) => u[3 * q]! * v[3 * q + 1]! - u[3 * q + 1]! * v[3 * q]! < 0).length;
    assert.ok(front.length === own.length && back === 0, `${name} : ${back} mailles retournees, ${own.length - front.length} derriere`);
    for (const m of fabrics[i]!.nodes) for (const l of m.inputs.filter((q) => fabrics[i]!.beside.includes(q))) {
      const o = fabrics[i]!.loops[l]!.origin!;
      const [a, b] = [offset[i]! + meshes[i]!.ofLoop[m.outputs[0]!]!, offset[o.piece]! + meshes[o.piece]!.ofLoop[o.loop]!];
      assert.ok(far(three(at, a), three(at, b)) < 2, `${name} : loin de son bord`);
    }
  }
});

/** Gilet d'enfant a col droit en cotes, une bande en tricot double le long de chaque devant et du bout du col. */
function upstanding(): Pattern {
  const p = structuredClone(made('cardigan', 'Enfant 4 ans')) as unknown as { pieces: { name: string; construction: string; start?: { take: string; of?: string; n: number }[] }[] };
  p.pieces.splice(3);
  const pattern = (): Pattern => p as unknown as Pattern;
  const [body] = assemble(pattern()).fabrics as [Fabric];
  const rows = body.rows.length - 1;
  const rib = { row: [{ rep: [{ st: 'k' }, { st: 'p' }], until: 0 }] };
  const n = 2 * Math.floor(body.start.length / 2);
  p.pieces.push({ name: 'Col', construction: 'flat', start: [{ take: 'bottom-edge', of: body.piece, n }], rows: [{ repeat: [rib], times: 15 }, { row: [{ st: 'bo', until: 0 }] }] } as never);
  const pair = [{ row: [{ rep: [{ st: 'k' }, { st: 'sl-wyif' }], times: 4 }, { st: 'jssk' }] }, { row: [{ st: 'sl-wyif' }, { rep: [{ st: 'k' }, { st: 'sl-wyif' }], times: 4 }] }];
  const [along, up] = [Math.floor(0.75 * rows), 12];
  const front = (take: string): object => ({ take, of: body.piece, n: along, rows: [1, rows] });
  const collar = (take: string): object => ({ take, of: 'Col', n: up, rows: [1, 16] });
  const band = (name: string, beside: object[]): object => ({ name, construction: 'flat', castOn: { n: 9 }, beside, rows: [{ repeat: pair, times: along + up }, { row: [{ st: 'bo', until: 0 }] }] });
  p.pieces.push(band('Bande droite', [front('left-edge'), collar('right-edge')]) as never, band('Bande gauche', [collar('left-edge'), front('right-edge')]) as never);
  return pattern();
}

test('gilet a col droit : les bandes montent droit le long de ses bouts, l\'une sur l\'autre', () => {
  const p = upstanding();
  const { fabrics } = assemble(p);
  assert.deepEqual(fabrics.flatMap((f) => f.diagnostics.filter((d) => d.severity === 'error')), []);
  const job = new Dressing(p, fabrics, 'torso');
  for (let i = 0; i < MOST && !job.done; i++) job.step();
  const { outfit: { meshes, offset }, settling } = job as unknown as { outfit: Outfit; settling: { shape(): Shape } };
  const { at } = settling.shape();
  // A la hauteur du bout du col, d'un cote a l'autre : chaque bande couvre l'autre
  const [col, right, left] = ['Col', 'Bande droite', 'Bande gauche'].map((name) => fabrics.findIndex((f) => f.piece === name)) as [number, number, number];
  const tip = meshes[col]!.points.flatMap((q, i) => (fabrics[col]!.nodes[q.node]!.row === 14 ? [offset[col]! + i] : []));
  const high = (at[3 * tip[0]! + 1]! + at[3 * tip.at(-1)! + 1]!) / 2;
  const [a, b] = [right, left].map((i) => {
    const own = meshes[i]!.points.flatMap((_, q) => (Math.abs(at[3 * (offset[i]! + q) + 1]! - high) < 1.5 ? [at[3 * (offset[i]! + q)]!] : []));
    return [Math.min(...own), Math.max(...own)];
  }) as [[number, number], [number, number]];
  const shared = (Math.min(a[1], b[1]) - Math.max(a[0], b[0])) / (Math.max(a[1], b[1]) - Math.min(a[0], b[0]));
  assert.ok(shared > 0.8, `bandes superposees a ${shared.toFixed(2)} en haut du col`);
});

test('gilet a col droit, etale : chaque bout du col monte droit, les bandes jusqu\'en haut', () => {
  const { fabrics, volume } = solid(upstanding(), 'torso', true);
  const col = fabrics.findIndex((f) => f.piece === 'Col');
  const spots = (piece: number): { row: number; node: number; p: V }[] =>
    volume.patches.flatMap((q, i) => (q.piece === piece ? [{ row: fabrics[piece]!.nodes[q.node]!.row, node: q.node, p: place(volume, i) }] : []));
  const own = spots(col);
  const rows = [3, 14].map((row) => own.filter((q) => q.row === row).sort((a, b) => a.node - b.node));
  // Les rangs vont et viennent : l'un des deux est lu a l'envers
  const [low, high] = [rows[0]!, [...rows[1]!].reverse()] as const;
  for (const end of [0, -1]) {
    const [a, b] = [low.at(end)!.p, high.at(end)!.p];
    assert.ok(Math.abs(a[0] - b[0]) < 0.3 && b[1] - a[1] > 5, `bout du col : de ${a.map(Math.round)} a ${b.map(Math.round)}`);
  }
  const top = Math.max(high[0]!.p[1], high.at(-1)!.p[1]);
  for (const name of ['Bande droite', 'Bande gauche']) {
    const band = spots(fabrics.findIndex((f) => f.piece === name));
    const reach = Math.max(...band.map(({ p }) => p[1]));
    assert.ok(Math.abs(reach - top) < 2.5, `${name} : ${reach.toFixed(1)}, col ${top.toFixed(1)}`);
    // Au milieu de la bande, aucun rang etire la ou elle quitte le devant pour le col
    const height = new Map<number, number[]>();
    for (const { row, p } of band) height.set(row, [...(height.get(row) ?? []), p[1]]);
    const levels = [...height].sort(([a], [b]) => a - b).map(([, all]) => all.sort((a, b) => a - b)[all.length >> 1]!);
    const steps = levels.slice(3, -2).map((y, i) => Math.abs(y - levels[i + 2]!));
    const usual = [...steps].sort((a, b) => a - b)[steps.length >> 1]!;
    assert.ok(Math.max(...steps) < 2 * usual, `${name} : un rang de ${Math.max(...steps).toFixed(2)}, les autres ${usual.toFixed(2)}`);
  }
});

test('gilet boutonne : les deux bandes se recouvrent de l\'encolure a l\'ourlet', () => {
  const p = made('cardigan', 'Enfant 4 ans');
  const { fabrics } = assemble(p);
  const job = new Dressing(p, fabrics, 'torso');
  for (let i = 0; i < MOST && !job.done; i++) job.step();
  const { outfit: { lap, meshes, offset }, settling } = job as unknown as { outfit: Outfit; settling: { shape(): Shape } };
  const { at } = settling.shape();
  // A chaque hauteur, jusqu'ou chaque bande va vers l'autre cote
  const past = new Map<number, [number, number]>();
  for (const i of [3, 4]) {
    for (let q = offset[i]!; q < offset[i]! + meshes[i]!.points.length; q++) {
      const level = past.get(Math.round(at[3 * q + 1]! / 3)) ?? [-Infinity, -Infinity];
      past.set(Math.round(at[3 * q + 1]! / 3), level);
      const side = lap![q]! < 0 ? 0 : 1;
      level[side] = Math.max(level[side], -lap![q]! * at[3 * q]!);
    }
  }
  const open = [...past.values()].filter(([a, b]) => a + b < 0).length;
  assert.ok(past.size > 20 && open <= 1, `${open} hauteurs ouvertes sur ${past.size}`);
});

/** Hauteurs de depart ou un devant tient a l'autre, de bas en haut. */
function buttons(p: Pattern): number[] {
  const { ties, links, lap, start: { at } } = dress(p, assemble(p).fabrics, 'torso');
  const tied = new Set(ties.map((t) => t.join()));
  return links.filter(({ a, b, dx, dy }) => dx === 0 && dy === 0 && !tied.has(`${a},${b}`) && lap![a] === -1 && lap![b] === 1)
    .map(({ a }) => at[3 * a + 1]!).sort((a, b) => a - b);
}

test('gilet boutonne : les devants tiennent de la premiere a la derniere boutonniere, a chacune et entre elles', () => {
  const p = made('cardigan', 'Enfant 4 ans');
  const { fabrics } = assemble(p);
  const index = fabrics.findIndex((f) => f.piece === 'Bande à boutonnières');
  const { meshes, offset, start } = dress(p, fabrics, 'torso');
  const holes = meshes[index]!.points.flatMap(({ node }, i) => (fabrics[index]!.nodes[node]!.st === 'yo' ? [start.at[3 * (offset[index]! + i) + 1]!] : [])).sort((a, b) => a - b);
  assert.ok(holes.length > 2);
  const own = buttons(p);
  for (const y of holes) assert.ok(own.some((q) => Math.abs(q - y) < 1.5), `boutonniere a ${y.toFixed(1)} : ${own.map((q) => q.toFixed(1)).join(' ')}`);
  assert.ok(Math.abs(own[0]! - holes[0]!) < 1.5 && Math.abs(own.at(-1)! - holes.at(-1)!) < 1.5, 'libre au-dela des boutonnieres');
  assert.ok(own.every((y, i) => i === 0 || y - own[i - 1]! < 8), 'rien ne baille entre deux boutons');
  // La meme bande sans trou : attachee jusqu'en haut
  const bare = buttons({ ...p, pieces: p.pieces.map((q, i) => (i === index ? { ...p.pieces[index + 1]!, name: q.name, start: q.start! } : q)) });
  assert.ok(bare.at(-1)! > own.at(-1)! + 1.5 && bare[0]! < own[0]!, `${bare[0]} a ${bare.at(-1)}`);
});

test('gilet a col droit : attache jusqu\'en haut si le col porte une boutonniere, libre au-dela sinon', () => {
  const plain = upstanding();
  /** Boutonnieres de la bande droite, qui monte de l'ourlet au bout du col, apres tant de paires de rangs. */
  const top = (...after: number[]): number => {
    const p = structuredClone(plain) as unknown as { pieces: { name: string; rows: { repeat: object[]; times: number }[] }[] };
    const band = p.pieces.find((q) => q.name === 'Bande droite')!;
    const { repeat, times } = band.rows[0]!;
    const noted = [{ ...repeat[0], note: 'boutonnière' }, repeat[1]!];
    band.rows.splice(0, 1, ...Array.from({ length: times }, (_, i) => ({ repeat: after.includes(i) ? noted : repeat, times: 1 })));
    return buttons(p as unknown as Pattern).at(-1)!;
  };
  const pairs = (plain.pieces.find((q) => q.name === 'Bande droite')!.rows[0] as { times: number }).times;
  const whole = buttons(plain).at(-1)!;
  assert.ok(Math.abs(top(4, pairs - 6) - whole) < 1.5, 'une boutonniere dans le col');
  assert.ok(top(4, 20) < whole - 5, 'la derniere au-dessous');
});

test('boutonnieres : notees sur un rang du devant, tricotees sur plusieurs rangs ; pas un point ajoure', () => {
  assert.deepEqual(heightsOf([30, 10, 12, 11, 50]), [11, 30, 50]);
  assert.deepEqual(heightsOf([10, 12, 14, 16, 18, 20]), []);
  const k = { row: [{ st: 'k', until: 0 }] };
  const lace = { row: [{ st: 'k', n: 3 }, { st: 'yo' }, { st: 'k2tog' }, { st: 'k', until: 0 }] };
  const p = { ...bonnet, title: '', notes: '', joins: [], pieces: [{ name: 'Devant', construction: 'flat', castOn: { n: 10 },
    rows: [k, { ...k, note: 'boutonnière à former après coup' }, k, lace, k] }] } as unknown as Pattern;
  const f = assemble(p).fabrics[0]!;
  const rows = (band: boolean): number[] => holesIn(p.pieces[0]!, f, band).map(([n]) => f.nodes[n!]!.row);
  assert.deepEqual(rows(false), [f.rows[1]!.number]);
  assert.deepEqual(rows(true), [f.rows[1]!.number, f.rows[3]!.number]);
});

test('dessiner la forme du moment ne change pas la suite du calcul', () => {
  // Assez de mailles pour chercher la forme par blocs ; leur derniere phase travaille sur la forme elle-meme
  const p = made('cardigan', 'Enfant 8 ans');
  const { fabrics } = assemble(p);
  const job = new Dressing(p, fabrics, 'torso');
  const { settling } = job as unknown as { settling: { rough?: { done: boolean }; shape(): Shape } };
  assert.ok(settling.rough, 'grand ouvrage');
  while (!settling.rough.done) job.step();
  job.step();
  const before = settling.shape().at.slice();
  job.draw();
  assert.equal(settling.shape().at.filter((x, i) => x !== before[i]).length, 0);
});

/** Gilet adulte commence par les epaules, tombantes, sans bande. */
function dropped(): Pattern {
  const [k, purl, off] = [{ row: [{ st: 'k', until: 0 }] }, { row: [{ st: 'p', until: 0 }] }, { row: [{ st: 'bo', until: 0 }] }];
  const jersey = (times: number): object => ({ repeat: [k, purl], times });
  const side = (of: string, take: string, n: number, more: object = {}): object => ({ take, of, n, ...more });
  const cord = (name: string, after: number): object => ({ name, construction: 'round', cord: true, castOn: { n: 3 }, beside: [side('Dos', 'bottom-edge', 36, { after })],
    rows: [{ repeat: [{ row: [{ st: 'k', n: 2 }, { st: 'jssk' }] }], times: 36 }, off] });
  const front = (name: string, from: string): object => ({ name, construction: 'flat', start: [side(from, 'right-edge', 36, { rows: [1, 36] })], rows: [jersey(46)] });
  const gap = { until: -2, before: 'gap' };
  return { ...bonnet, title: 'Modele 14', notes: '', joins: [], pieces: [
    // Les rangs raccourcis donnent leur pente aux epaules
    { name: 'Dos', construction: 'flat', castOn: { n: 120 }, rows: [{ row: [{ st: 'sl', n: 36 }, { st: 'k', n: 48 }], turn: true }, { row: [{ st: 'p', until: 36 }], turn: true },
      { repeat: [{ row: [{ st: 'k', ...gap }], turn: true }, { row: [{ st: 'p', ...gap }], turn: true }], times: 16 }, jersey(28)] },
    cord('Cordon B', 0), front('Devant B', 'Cordon B'), cord('Cordon A', 84), front('Devant A', 'Cordon A'),
    { name: 'Corps', construction: 'flat', start: [side('Devant A', 'needle', 36), side('Dos', 'needle', 120), side('Devant B', 'needle', 36)], rows: [jersey(30), off] },
    { name: 'Manches', construction: 'round', start: [side('Devant A', 'left-edge', 60), side('Dos', 'right-edge', 38)], rows: [{ repeat: [k], times: 80 }, off] },
  ] } as unknown as Pattern;
}

test('epaules tombantes, taille adulte : aucune maille ne reste accrochee au bras, le corps continue le dos sans pli', () => {
  const p = dropped();
  const { fabrics } = assemble(p);
  assert.deepEqual(fabrics.flatMap((f) => f.diagnostics), []);
  const { volume } = solid(p, 'torso');
  const meshes = fabrics.map((f) => buildMesh(f, f.construction === 'round'));
  const first = meshes.map((_, i) => meshes.slice(0, i).reduce((n, m) => n + m.points.length, 0));
  meshes.forEach((m, i) => {
    const gaps = m.links.map(({ a, b, dx, dy }) => far(place(volume, first[i]! + a), place(volume, first[i]! + b)) - Math.hypot(dx, dy));
    assert.ok(Math.max(...gaps) < 2.5, `${fabrics[i]!.piece} : maille etiree de ${Math.max(...gaps)}`);
  });
  // Milieu du dos : cinq rangs au-dessus et au-dessous de la reunion, dans le meme plan
  const slope = (piece: number, low: number, high: number): V => {
    const of = (row: number): V => {
      const n = fabrics[piece]!.rows[row]!.needle!;
      return mean(n.slice(n.length / 2 - 10, n.length / 2 + 10).map((l) => place(volume, first[piece]! + meshes[piece]!.ofLoop[l]!)));
    };
    const d = minus(of(low), of(high));
    return d.map((x) => x / Math.hypot(...d)) as V;
  };
  const last = fabrics[0]!.rows.length - 1;
  assert.ok(dot(slope(0, last, last - 5), slope(5, 5, 0)) > Math.cos(0.12), 'charniere sous le dos');
});

test('epaules tombantes : au depart, un devant va du buste au bras, ses mailles a leur largeur', () => {
  const p = dropped();
  const { fabrics } = assemble(p);
  const { links, offset, meshes, start: { at } } = dress(p, fabrics, 'torso');
  fabrics.forEach((f, i) => {
    if (!f.piece.startsWith('Devant')) return;
    const own = links.filter(({ a, dx, dy }) => a >= offset[i]! && a < offset[i]! + meshes[i]!.points.length && dx !== 0 && dy === 0);
    const packed = own.filter(({ a, b, dx }) => far(three(at, a), three(at, b)) < 0.5 * Math.abs(dx)).length;
    // Repoussees par le bras, elles s'entassaient au creux de l'epaule : le pli y restait
    assert.ok(own.length > 1000 && packed < 0.01 * own.length, `${f.piece} : ${packed} mailles entassees sur ${own.length}`);
  });
});

test('le corps suit l\'echantillon : le meme pull en mailles deux fois plus larges habille un corps plus grand', () => {
  const p = made('pull', 'Enfant 4 ans');
  const { fabrics } = assemble(p);
  /** Hauteur de l'encolure au-dessus du sol a la pose, en cm. */
  const neck = (sts: number): number => {
    const notes = (p.notes ?? '').replace(gaugeNote(22, 30), gaugeNote(sts, 30));
    assert.ok(notes.includes(gaugeNote(sts, 30)));
    const { outfit } = new Dressing({ ...p, notes }, fabrics, 'torso') as unknown as { outfit: Outfit };
    return outfit.start.at.reduce((m, y, i) => (i % 3 === 1 ? Math.max(m, y) : m), -Infinity) / (sts / 10);
  };
  // Le corps d'un enfant, puis d'un adulte : un echantillon non lu mettrait la seconde encolure deux fois plus haut que la premiere
  close(neck(22), 98, 10, 'encolure du pull d\'enfant');
  close(neck(11), 154, 10, 'encolure en mailles deux fois plus larges');
});

test('ensemble : chaque ouvrage a le corps de son echantillon', () => {
  const [hat, hand] = [made('hat', 'Enfant'), made('mittens', 'Enfant 4 ans')];
  const start = (p: Pattern, i: number): Float64Array => {
    const g = garments(p, assemble(p).fabrics)[i]!;
    return (new Dressing(g.pattern, g.fabrics, g.stand) as unknown as { outfit: Outfit }).outfit.start.at;
  };
  const both: Pattern = { ...hat, pieces: [...hat.pieces, ...hand.pieces], joins: [...(hat.joins ?? []), ...(hand.joins ?? [])],
    notes: [gaugeNote(11, 15, 'Bonnet'), gaugeNote(22, 30, 'Moufles')].join('\n') };
  assert.deepEqual(start(both, 1), start(hand, 0), 'moufles');
  assert.deepEqual(start(both, 0), start({ ...hat, notes: gaugeNote(11, 15) }, 0), 'bonnet');
});

/** Liaisons d'un ouvrage porte et places de ses mailles, le calcul fini. */
function settled(p: Pattern): Shape & { links: Outfit['links'] } {
  const { fabrics } = assemble(p);
  assert.deepEqual(fabrics.flatMap((f) => f.diagnostics), []);
  const job = new Dressing(p, fabrics, standFor(p, fabrics));
  for (let i = 0; i < MOST && !job.done; i++) job.step();
  const { outfit: { links }, settling } = job as unknown as { outfit: Outfit; settling: { shape(): Shape } };
  return { ...settling.shape(), links };
}

/** Creux de l'ouvrage porte : liaisons ou le tricot se plie vers le corps de plus de 15 degres d'une maille a l'autre. */
function hollows(p: Pattern): number {
  const { links, at, u, v } = settled(p);
  const normal = (i: number): V => {
    const [a, b] = [three(u, i), three(v, i)];
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  };
  return links.filter(({ a, b, dx, dy }) => {
    const [m, n] = [normal(a), normal(b)];
    return (dx !== 0 || dy !== 0) && dot(m, n) < Math.cos(Math.PI / 12) && dot(minus(n, m), minus(three(at, b), three(at, a))) < 0;
  }).length;
}

test('bordure d\'emmanchure tricotee a plat, decrite une fois : elle suit le bord, sans pli', () => {
  const vest = made('vest', 'Enfant 2 ans');
  const name = 'Bord d\'emmanchure 1';
  const sources = vest.pieces.find((q) => q.name === name)!.start as { n: number }[];
  let after = 0;
  // Cousue au bord par son dernier rang, puis refermee : une manche, a sa seule forme
  const seams = sources.map((b) => ({ join: 'sew', a: { take: 'needle', of: name, n: b.n, after: (after += b.n) - b.n }, b }));
  const band = { name, construction: 'flat', castOn: { n: after }, rows: [{ repeat: [{ row: [{ st: 'k', until: 0 }] }, { row: [{ st: 'p', until: 0 }] }], times: 4 }] };
  const end = (take: string): object => ({ take, of: name, n: 8, rows: [1, 8] });
  const p = { ...vest, pieces: vest.pieces.filter((q) => q.name !== 'Bord d\'emmanchure 2').map((q) => (q.name === name ? band : q)),
    joins: [...vest.joins!, ...seams, { join: 'sew', a: end('right-edge'), b: end('left-edge') }] } as unknown as Pattern;
  const n = hollows(p);
  assert.ok(n < 10, `${n} creux`);
});

test('debardeur : l\'epaule repose sur le corps jusqu\'au bord d\'emmanchure, sans se relever', () => {
  const { fabrics: [back], volume } = solid(made('vest', 'Femme S'), 'torso');
  const mesh = buildMesh(back!);
  // Epaule gauche, rabattue la derniere, du cou vers le bras
  const row = back!.rows.at(-1)!.number;
  const seam = mesh.points.flatMap((q, i) => (back!.nodes[q.node]!.row >= row - 1 && place(volume, i)[0] > 0 ? [place(volume, i)] : [])).sort((a, b) => a[0] - b[0]);
  assert.ok(seam.length > 10, `${seam.length} mailles`);
  const rise = seam.at(-1)![1] - Math.min(...seam.map((p) => p[1]));
  assert.ok(rise < 0.5, `bout de l'epaule releve de ${rise} mailles`);
});

test('manche cousue : au depart, elle ne passe pas sous le bord de l\'emmanchure', () => {
  const p = made('pull', 'Femme S');
  const { fabrics } = assemble(p);
  const { outfit: { links }, settling } = new Dressing(p, fabrics, 'torso') as unknown as { outfit: Outfit; settling: { shape(): Shape } };
  const { at } = settling.shape();
  const nodes = fabrics.flatMap((f) => buildMesh(f, f.construction === 'round').points.map((q) => ({ piece: f.piece, row: f.nodes[q.node]?.row ?? 0 })));
  const middle = (piece: string, row: number): V => mean(nodes.flatMap((n, i) => (n.piece === piece && n.row === row ? [three(at, i)] : [])));
  const out = ['Manche 1', 'Manche 2'].flatMap((name) => {
    // Vers la main, le long du bras ; de combien chaque maille de la manche y depasse celle du bord ou elle se coud
    const arm = minus(middle(name, 1), middle(name, 20));
    return links.filter((l) => (nodes[l.a]!.piece === name) !== (nodes[l.b]!.piece === name)).map(({ a, b }) => {
      const [sleeve, edge] = nodes[a]!.piece === name ? [a, b] : [b, a];
      return dot(minus(three(at, sleeve), three(at, edge)), arm) / Math.hypot(...arm);
    });
  });
  assert.ok(out.length > 100);
  assert.ok(Math.min(...out) > -0.1, `manche de ${-Math.min(...out)} sous le bord`);
});

test('raglan de haut en bas : le bras porte la manche jusqu\'au bas de l\'empiecement, sans bourrelet', () => {
  const n = hollows(made('raglan', 'Enfant 2 ans'));
  assert.ok(n < 15, `${n} creux`);
});

test('empiecement de bas en haut : les mailles greffees sous le bras gardent leur largeur, le fil qui les saute ne les fronce pas', () => {
  for (const base of ['round-yoke', 'raglan-up']) {
    const { links, at } = settled(made(base, 'Enfant 2 ans'));
    const over = links.reduce((m, l) => Math.max(m, far(three(at, l.a), three(at, l.b)) - Math.hypot(l.dx, l.dy)), 0);
    assert.ok(over < 1.5, `${base} : maille etiree de ${over}`);
  }
});

/** Pull de haut en bas a manches etroites : 264 mailles de buste, 58 de manche ; `sts` mailles pour 10 cm. */
function narrow(sts: number): Pattern {
  const [plain, all] = [{ row: [{ st: 'k', until: 0 }] }, (n: number): object => ({ st: 'k', n })];
  const more = [2, 3, 4, 5, 6, 7].flatMap((n) => [{ repeat: [plain], times: 6 }, { row: [{ rep: [all(n), { st: 'm1l' }], until: 0 }] }]);
  const sleeve = (name: string, after: number): object => ({ name, construction: 'round', rows: [{ repeat: [plain], times: 40 }],
    start: [{ take: 'pick-up', n: 1 }, { take: 'held', of: 'Corps', n: 56, after }, { take: 'pick-up', n: 1 }] });
  return { ...bonnet, title: 'Pull', notes: gaugeNote(sts, 1.25 * sts), pieces: [
    { name: 'Corps', construction: 'round', castOn: { n: 94 }, rows: [...more, { row: [all(132), { st: 'hold', n: 56 }, all(132), { st: 'hold', n: 56 }] }, { repeat: [plain], times: 40 }] },
    sleeve('Manche 1', 0), sleeve('Manche 2', 56)], joins: [] } as unknown as Pattern;
}

test('tres grande taille : le corps suit le buste du tricot, sans creux entre le buste et le bras', () => {
  // 189 cm de tour, sur un corps de 176 : reste a 150, il laissait 165 creux
  const n = hollows(narrow(14));
  assert.ok(n < 110, `${n} creux`);
});

test('manche etroite sur un grand buste : le bras n\'est pas plus gros qu\'elle', () => {
  const p = narrow(16); // 165 cm de buste, 36 de manche
  const { links, at } = settled(p);
  const { fabrics } = assemble(p);
  const nodes = fabrics.flatMap((f) => buildMesh(f, true).points.map((q) => ({ piece: f.piece, row: f.nodes[q.node]?.row ?? 0 })));
  const own = links.filter((l) => l.dx !== 0 && [l.a, l.b].every((i) => nodes[i]!.piece === 'Manche 1' && nodes[i]!.row > 2 && nodes[i]!.row < 14));
  const wide = own.reduce((m, l) => m + far(three(at, l.a), three(at, l.b)), 0) / own.length;
  assert.ok(own.length > 500 && wide < 1.12, `mailles de la manche larges de ${wide}`);
});

test('raglan de haut en bas, manche etroite : l\'empiecement contourne le bras, meme s\'il y a un vide avant lui', () => {
  const b = BASES.find((x) => x.id === 'raglan')!;
  const { name, values } = b.sizes.at(-1)!;
  const { links, at } = settled(basePattern(b, { ...values, arm: 0.7 * (values as { arm: number }).arm }, { sts: 12, rows: 16 }, { size: name }, PLAIN));
  const over = links.reduce((m, l) => Math.max(m, far(three(at, l.a), three(at, l.b)) - Math.hypot(l.dx, l.dy)), 0);
  assert.ok(over < 2, `maille etiree de ${over} : le bras traverse la manche`);
});

/** Angles des mailles de l'aiguille apres chaque rang (0 : montage), dans l'ordre du tricot vu de l'endroit, pour une piece a plat enroulee. */
function rolled(castOn: number, rows: object[]): number[][] {
  const [f] = knitPattern({ ...bonnet, pieces: [{ name: 'Piece', construction: 'flat', castOn: { n: castOn }, rows }], joins: [] } as unknown as Pattern) as [Fabric];
  assert.deepEqual(f.diagnostics, []);
  const mesh = buildMesh(f, false);
  const { angle } = roll(f, mesh, 2 * Math.PI);
  return [f.start, ...f.rows.map((r) => r.needle ?? [])].map((n) => n.map((l) => angle[mesh.ofLoop[l]!]!));
}

test('manche a plat, grosse torsade au milieu : les bords restent aux deux bouts du tour', () => {
  const purl = { row: [{ st: 'p', until: 0 }] };
  const gain = (n: number): object => ({ row: [{ st: 'k' }, { st: 'm1l' }, { st: 'k', n: n / 2 - 5 }, { st: '4/4LC' }, { st: 'k', n: n / 2 - 5 }, { st: 'm1r' }, { st: 'k' }] });
  const rows = rolled(20, Array.from({ length: 12 }, (_, i) => [gain(20 + 2 * i), purl]).flat());
  assert.equal(rows.at(-1)!.length, 44);
  rows.forEach((a, k) => {
    const [first, last] = [a[0]!, a.at(-1)!];
    const inner = a.slice(1, -1);
    assert.ok(first > Math.max(...inner) && last < Math.min(...inner), `rang ${k} : bords a ${first} et ${last}, mailles de ${Math.min(...inner)} a ${Math.max(...inner)}`);
    // Un tour entier, moins une maille
    close(first - last, 2 * Math.PI * (1 - 1 / a.length), 1e-6, `largeur du rang ${k}`);
  });
});

test('piece a plat, encolure rabattue au milieu : le trou reste a sa place', () => {
  const [k, purl] = [{ row: [{ st: 'k', until: 0 }] }, { row: [{ st: 'p', until: 0 }] }];
  const rows = rolled(40, [k, purl, { row: [{ st: 'k', n: 15 }, { st: 'bo', n: 10 }, { st: 'k', until: 0 }] }, purl, k, purl]);
  const before = rows[2]!;
  const kept = [...before.slice(0, 15), ...before.slice(25)];
  for (const a of rows.slice(3)) {
    assert.equal(a.length, 30);
    a.forEach((x, i) => close(x, kept[i]!, 1e-6, `maille ${i}`));
  }
});

test('piece a plat, rang a trous : le tricot garde sa largeur, chaque maille au-dessus de la sienne', () => {
  const [k, purl] = [{ row: [{ st: 'k', until: 0 }] }, { row: [{ st: 'p', until: 0 }] }];
  const off = { row: [{ st: 'k' }, { st: 'm1l' }, { st: 'k', n: 9 }, { rep: [{ st: 'bo', n: 3 }, { st: 'k2tog' }, { st: 'k', n: 5 }], times: 3 }, { st: 'k', n: 9 }, { st: 'm1r' }, { st: 'k' }] };
  const on = { row: [{ st: 'p', n: 11 }, { rep: [{ st: 'p', n: 6 }, { st: 'co', n: 4 }], times: 3 }, { st: 'p', n: 11 }] };
  const rows = rolled(50, [k, purl, off, on, k, purl]);
  assert.deepEqual(rows.map((a) => a.length), [50, 50, 50, 40, 52, 52, 52]);
  // d'un bord a l'autre, le tour moins une maille, trous compris ; les deux bords a la meme distance du milieu
  rows.forEach((a, i) => close(a[0]! - a.at(-1)!, 2 * Math.PI * (1 - 1 / (i < 3 ? 50 : 52)), 0.05, `largeur du rang ${i}`));
  rows.slice(3).forEach((a, i) => close(a[0]!, -a.at(-1)!, 0.2, `milieu du rang ${i + 3}`));
});

test('bord replie et ouvrage retourne : relus, releves par-dessus la suite, colonnes face a face', () => {
  const written = `# Bonnet

Monter 40 m. et fermer en rond.
Tours 1 à 12 : m. end. jusqu'à la fin.
Tour 13 : m. end. jusqu'à la fin.
Bord replié : chaque m. de ce tour se tricote avec une m. du montage.
Tours 14 à 16 : m. end. jusqu'à la fin.
Ouvrage retourné : l'autre face devient l'endroit.
Tours 17 à 34 : m. end. jusqu'à la fin.
Tours 35 à 36 : *2 m. ens. end., rép. de * à * jusqu'à la fin.
`;
  const { pattern, diagnostics } = readText(written, 'fr');
  assert.deepEqual(diagnostics, []);
  const p = pattern as Pattern;
  for (const lang of ['fr', 'en'] as const) assert.deepEqual(readText(writeText(p, lang), lang).pattern?.pieces, p.pieces);
  const { fabrics } = assemble(p);
  const [f] = fabrics as [Fabric];
  assert.deepEqual(f.diagnostics, []);
  assert.deepEqual([f.rows[12]?.hem, f.rows[15]?.reversed], [true, true]);
  const job = new Dressing(p, fabrics, 'head');
  while (!job.done) job.step();
  const volume = job.draw();
  const { ofLoop } = job['outfit'].meshes[0]!;
  const place = (row: number, column: number): V => {
    const i = ofLoop[(row === 0 ? f.castOn : f.rows[row - 1]?.needle ?? [])[column] as number] as number;
    return [6, 7, 8].map((k) => (volume.corners[12 * i + k]! + volume.corners[12 * i + 3 + k]!) / 2) as V;
  };
  const span = (a: V, b: V): number => Math.hypot(...minus(a, b));
  for (const c of [0, 7, 22, 39]) {
    assert.ok(span(place(10, c), place(22, 39 - c)) < 2.2, `revers, colonne ${c}`);
    assert.ok(span(place(0, c), place(13, c)) < 1.6, `montage, colonne ${c}`);
    assert.ok(span(place(16, c), place(17, 39 - c)) < 1.6, `pli du bas, colonne ${c}`);
  }
  const height = (r: number): number => place(r, 5)[1];
  assert.ok(height(6) > height(16) + 5 && height(30) > height(6), 'le revers monte, la couronne depasse');
});

test('bord replie : autant de mailles qu\'au montage, et en rond', () => {
  const codes = (text: string): string[] => assemble(readText(text, 'fr').pattern as Pattern).fabrics.flatMap((f) => f.diagnostics.map((d) => d.code));
  const hem = 'Bord replié : chaque m. de ce tour se tricote avec une m. du montage.';
  assert.deepEqual(codes(`Monter 6 m. et fermer en rond.\nTour 1 : 2 m. ens. end., 4 m. end.\nTour 2 : m. end. jusqu'à la fin.\n${hem}\n`), ['hem-count']);
  assert.deepEqual(codes(`Monter 6 m.\nRang 1 : m. end. jusqu'à la fin.\n${hem}\n`), ['hem-flat']);
});
