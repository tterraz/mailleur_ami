import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newPattern } from '../src/base/rectangle.ts';
import { TEXTURES } from '../src/base/textures.ts';
import type { Texture } from '../src/base/textures.ts';
import { weave } from '../src/render/weave.ts';
import { knitPattern } from '../src/model/index.ts';
import type { Fabric } from '../src/model/index.ts';
import { LAYER, LaplacianSolver, buildMesh, drawYarn, fabricSvg, relax, renderFabric, spotAt, spotsIn } from '../src/render/index.ts';
import type { Layout, Mesh } from '../src/render/index.ts';
import { readText } from '../src/text/index.ts';
import { fixtures, knit, load } from './outils.ts';

function fabric(rows: string): Fabric {
  const r = readText(`# t\n\n${rows}`, 'fr');
  assert.ok(r.pattern, JSON.stringify(r.diagnostics));
  const f = knitPattern(r.pattern)[0] as Fabric;
  assert.deepEqual(f.diagnostics, []);
  return f;
}

function lay(f: Fabric): { mesh: Mesh; at: Layout; row: (r: number) => { x: number; y: number }[] } {
  const mesh = buildMesh(f);
  const at = relax(mesh);
  /** Boucles d'un rang, de droite a gauche. */
  const row = (r: number) => (f.rows[r - 1]?.needle ?? []).map((l) => mesh.ofLoop[l] as number).map((i) => ({ x: at.x[i] as number, y: at.y[i] as number }));
  return { mesh, at, row };
}

const close = (a: number, b: number, by: number, what = ''): void => assert.ok(Math.abs(a - b) <= by, `${what} ${a} au lieu de ${b}`);
const PLAIN = 'Rang 1 : m. end. jusqu\'à la fin.\nRang 2 : m. env. jusqu\'à la fin.\n';

test('systeme factorise : solution exacte, chaque morceau garde sa place', () => {
  // Grille 9 x 7 et un segment a part
  const edges: { a: number; b: number }[] = [];
  for (let i = 0; i < 63; i++) {
    if (i % 9 < 8) edges.push({ a: i, b: i + 1 });
    if (i < 54) edges.push({ a: i, b: i + 9 });
  }
  edges.push({ a: 63, b: 64 });
  const [x, y] = [Float64Array.from({ length: 65 }, (_, i) => i % 9), Float64Array.from({ length: 65 }, (_, i) => Math.floor(i / 9))];
  const want = Float64Array.from({ length: 65 }, (_, i) => Math.sin(i * 1.7) * 5);
  const b = new Float64Array(65);
  for (const e of edges) {
    b[e.a]! += want[e.a]! - want[e.b]!;
    b[e.b]! += want[e.b]! - want[e.a]!;
  }
  const v = new Float64Array(65);
  v[0] = want[0]!;
  v[63] = want[63]!;
  new LaplacianSolver(65, edges, x, y).solve(b, v);
  v.forEach((q, i) => close(q, want[i]!, 1e-9, `point ${i}`));
});

test('jersey : rectangle, mailles d\'une unite, rangs de 0,73', () => {
  const { at, row } = lay(fabric(`Monter 12 m.\n${PLAIN}Répéter les rangs 1 à 2 encore 3 fois.\n`));
  close(at.width, 11, 0.01);
  close(at.height, 8 * 0.73, 0.01);
  assert.ok(row(3)[0]!.x > row(3)[11]!.x); // premiere maille d'un rang endroit : a droite
});

test('mousse plus bas que le jersey, cotes plus etroites', () => {
  close(lay(fabric('Monter 10 m.\nRang 1 : m. end. jusqu\'à la fin.\nRang 2 : m. end. jusqu\'à la fin.\nRépéter les rangs 1 à 2 encore 4 fois.\n')).at.height, 0.73 + 9 * 0.5, 0.01);
  assert.ok(lay(knit('justes', 'cotes_2_2.json')).at.width < 22);
});

test('lisieres : au montage et au rabattage, une cote garde sa largeur ; le jersey et le riz aussi', () => {
  /** Ecart moyen entre deux voisines : montage, milieu, rabattage. */
  const steps = (one: string, two: string): number[] => {
    const f = fabric(`Monter 12 m.\nRang 1 : ${one}.\nRang 2 : ${two}.\nRépéter les rangs 1 à 2 encore 3 fois.\nRabattre toutes les mailles.\n`);
    const { points, links } = buildMesh(f);
    const row = (i: number): number => f.nodes[points[i]!.node]?.row ?? 0;
    return [0, 5, 9].map((r) => {
      const own = links.filter((l) => l.dy === 0 && row(l.b) === r);
      return own.reduce((s, l) => s + Math.abs(l.dx), 0) / own.length;
    });
  };
  const rib = '*1 m. end., 1 m. env. ; rép. de * jusqu\'à la fin';
  steps(rib, rib).forEach((d) => close(d, 0.68, 0.001, 'cote'));
  for (const s of [steps('m. end. jusqu\'à la fin', 'm. env. jusqu\'à la fin'), steps(rib, rib.replace('1 m. end., 1 m. env.', '1 m. env., 1 m. end.'))]) s.forEach((d) => close(d, 1, 0.001, 'jersey, riz'));
});

test('cotes : les colonnes envers sont au fond ; ni le riz, ni le mousse, ni une bande envers large', () => {
  const low = (texture: Texture): number => {
    const f = knitPattern(newPattern('Essai', 17, 12, 'flat', texture))[0] as Fabric;
    return weave(f, buildMesh(f)).hollow.filter(Boolean).length;
  };
  const of = (id: string): Texture => TEXTURES.find((t) => t.id === id) as Texture;
  assert.equal(low(of('rib1')), 8 * 12);
  for (const id of ['jersey', 'garter', 'seed']) assert.equal(low(of(id)), 0, id);
  assert.equal(low({ id: 'large', title: 'Large', rows: [['k', 'k', 'p', 'p', 'p', 'p', 'p', 'p']] }), 0);
});

test('une diminution penche les colonnes, un jete les ecarte', () => {
  const f = fabric(`Monter 14 m.\n${PLAIN}Rang 3 : 3 m. end., 2 m. ens. à l'end., 1 jeté, 4 m. end., 1 jeté, surjet simple, 3 m. end.\nRang 4 : m. env. jusqu'à la fin.\nRépéter les rangs 3 à 4 encore 4 fois.\n`);
  const { mesh, at, row } = lay(f);
  // Les colonnes entre bord et diminution restent, le milieu (4 m.) garde sa largeur
  const top = row(12);
  close(top[5]!.x - top[8]!.x, 3, 0.3);
  // Symetrie gauche et droite
  for (let i = 0; i < 7; i++) close(top[i]!.x + top[13 - i]!.x, top[0]!.x + top[13]!.x, 0.05, `colonne ${i}`);
  // La maille du dessus d'une diminution a droite vient de la gauche (elle penche a droite), et passe devant
  const d = drawYarn(f, mesh, at);
  assert.equal(d.strands.filter((s) => s.layer === LAYER.legOver).length, 2 * 10);
});

test('plumes et eventail : les rangs ondulent, crete aux jetes', () => {
  const top = lay(knit('justes', 'plumes_eventail.json')).row(12);
  const [valley, crest] = [top[18]!.y, top[9]!.y];
  assert.ok(crest - valley > 2, `${crest - valley}`);
});

test('bonnet ouvert : le haut se resserre', () => {
  const { row } = lay(knit('justes', 'bonnet.json'));
  const width = (r: { x: number; y: number }[]): number => Math.hypot(r[0]!.x - r.at(-1)!.x, r[0]!.y - r.at(-1)!.y);
  assert.ok(width(row(39)) < width(row(20)) / 2);
});

test('torsade : les mailles de devant passent sur la couche avant et resserrent le tricot', () => {
  const f = knit('justes', 'torsade.json');
  const { mesh, at, row } = lay(f);
  const d = drawYarn(f, mesh, at);
  assert.equal(d.strands.filter((s) => s.layer >= LAYER.cable && s.layer < LAYER.front).length, 4 * 2 * 2); // 4 torsades, 2 mailles, 2 jambes
  const span = (r: number): number => row(r)[4]!.x - row(r)[7]!.x;
  assert.ok(span(5) < span(3));
});

test('dessus et dessous : une maille endroit sort devant la tete d\'en dessous et passe derriere ses jambes, une maille envers l\'inverse', () => {
  const f = fabric('Monter 3 m.\nRang 1 : 1 m. end., 1 m. env., 1 m. end.\nRang 2 : 1 m. env., 1 m. end., 1 m. env.\nRang 3 : 1 m. end., 1 m. env., 1 m. end.\n');
  const { strands } = renderFabric(f);
  const layers = (row: number, i: number, part: string): number[] => strands.filter((s) => s.part === part && s.node === f.rows[row - 1]?.nodes[i]).map((s) => s.layer);
  // Colonne de bord : endroit ; colonne du milieu : envers
  assert.ok(Math.max(...layers(2, 0, 'leg')) > Math.max(...layers(1, 2, 'head')));
  assert.ok(Math.max(...layers(2, 0, 'foot')) < Math.max(...layers(1, 2, 'leg')));
  assert.ok(Math.max(...layers(2, 1, 'leg')) < Math.min(...layers(1, 1, 'head')));
  // Le pied sort devant dans sa colonne ; son bout passe derriere la voisine endroit
  assert.ok(Math.max(...layers(2, 1, 'foot')) > Math.max(...layers(1, 1, 'leg'), ...layers(1, 1, 'head')));
  assert.equal(Math.min(...layers(2, 1, 'foot')), LAYER.deep);
});

test('point de riz : grains en quinconce, mailles endroit en creux, rangs entre mousse et jersey', () => {
  const made = (id: string): Fabric => knitPattern(newPattern('Essai', 13, 12, 'flat', TEXTURES.find((t) => t.id === id)))[0] as Fabric;
  const height = (id: string): number => lay(made(id)).at.height;
  assert.ok(height('garter') < height('seed') && height('seed') < height('jersey'));
  const d = renderFabric(made('seed'));
  const purls = d.spots.filter((s) => s.purl);
  assert.ok(Math.abs(purls.length - 6 * 13) <= 6);
  const sunk = new Set(d.strands.filter((s) => s.layer === LAYER.sunk).map((s) => s.node));
  assert.ok(sunk.size > 5 * 11 && purls.every((p) => !sunk.has(p.node)));
  assert.ok(renderFabric(made('jersey')).strands.every((s) => s.layer !== LAYER.sunk));
});

test('maille glissee : une seule boucle allongee, son fil et le fil qui passe derriere', () => {
  const f = knit('justes', 'jacquard_mosaique.json');
  const { mesh, at } = lay(f);
  const d = drawYarn(f, mesh, at);
  const floats = d.strands.filter((s) => s.layer === LAYER.floatBehind);
  assert.equal(floats.length, 4);
  assert.ok(floats.every((s) => s.yarn === 'B'));
  const slips = f.nodes.filter((n) => n.st === 'sl-wyib').map((n) => n.id);
  assert.ok(slips.every((id) => d.strands.filter((s) => s.node === id).length === 1));
});

test('tous les patrons justes : chaque point tricote a une place, sans valeur absurde', () => {
  for (const name of fixtures('justes')) {
    for (const f of knitPattern(load('justes', name))) {
      const d = renderFabric(f);
      const seen = new Set(d.spots.map((s) => s.node));
      const beside = new Set(f.beside.map((l) => f.loops[l]?.node));
      for (const n of f.nodes) assert.ok(seen.has(n.id) || n.st === 'hold' || beside.has(n.id), `${name} ${f.piece} ${n.st} rang ${n.row}`);
      for (const { curve } of d.strands) for (const v of curve) assert.ok(v > -1 && v < Math.max(d.width, d.height) + 1, `${name} : ${v}`);
    }
  }
});

test('patron faux : dessin arrete avant le rang en erreur', () => {
  const f = knit('faux', 'manque.json');
  const last = f.rows.at(-1)!;
  assert.equal(last.needle, undefined);
  assert.ok(renderFabric(f).spots.every((s) => (f.nodes[s.node]?.row ?? 0) < last.number));
});

test('maille sous le pointeur et dans un rectangle', () => {
  const f = fabric(`Monter 6 m.\n${PLAIN}`);
  const d = renderFabric(f);
  const spot = d.spots.find((s) => f.nodes[s.node]?.row === 2)!;
  const [x, y] = [(spot.x0 + spot.x1) / 2, (spot.y0 + spot.y1) / 2];
  assert.equal(spotAt(d, { x, y }), spot.node);
  assert.equal(spotAt(d, { x: -3, y: -3 }), undefined);
  assert.equal(spotAt(d, { x, y }, (n) => f.nodes[n]?.row === 1), f.nodes.find((n) => n.row === 1 && f.nodes[spot.node]?.inputs[0] === n.outputs[0])?.id);
  assert.equal(spotsIn(d, { x: 0, y: 0 }, { x: d.width, y: d.height }, (n) => (f.nodes[n]?.row ?? 0) > 0).size, 12);
});

test('SVG : couleurs des fils', () => {
  const p = load('justes', 'jacquard_mosaique.json');
  const svg = fabricSvg(renderFabric(knitPattern(p)[0] as Fabric), { yarns: p.yarns! });
  assert.match(svg, /stroke="#1f3a5f"/);
  assert.match(svg, /stroke="#f2e8cf"/);
  assert.doesNotMatch(svg, /NaN/);
});
