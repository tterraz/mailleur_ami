import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cellRuns, describe, dyeYarn, openDocument, reopen, selectCells, selectPath, selectSymbol, siblings, sourceKeys, toggle, wearAs } from '../src/app/index.ts';
import type { PatternDocument, Selection } from '../src/app/index.ts';
import { cellAt, cellOrigin, chartGeometry, legendItems } from '../src/chart/index.ts';
import type { Chart } from '../src/chart/index.ts';
import { getAt, pathKey } from '../src/model/index.ts';
import type { Fabric, Pattern } from '../src/model/index.ts';
import { writeLines, writeText } from '../src/text/index.ts';
import { fixtures, load, text } from './outils.ts';

function piece(doc: PatternDocument, i = 0): { f: Fabric; c: Chart } {
  const f = doc.fabrics[i];
  const c = doc.charts[i];
  assert.ok(f && c);
  return { f, c };
}

const plumes = openDocument('plumes_eventail.json', text('justes', 'plumes_eventail.json'));
const rows = (f: Fabric, s: Selection): number[] => [...new Set([...s.nodes].map((n) => f.nodes[n]?.row ?? -1))];

for (const name of fixtures('justes')) {
  test(`${name} : chaque morceau du texte designe un element du patron, chaque point a son morceau`, () => {
    const p = load('justes', name);
    const doc = openDocument(name, text('justes', name));
    for (const lang of ['fr', 'en'] as const) {
      const segments = writeLines(p, lang).flat();
      const keys = new Set<string>();
      for (const s of segments) {
        if (!s.path) continue;
        assert.notEqual(getAt(p, s.path), undefined, `${s.text} : ${pathKey(s.path)}`);
        keys.add(pathKey(s.path));
      }
      for (const f of doc.fabrics) for (const n of f.nodes) assert.ok(keys.has(pathKey(n.source.path)), pathKey(n.source.path));
    }
  });
}

test('repetitions retrouvees : les morceaux gardent le chemin du rang', () => {
  const p = load('justes', 'cotes_2_2.json');
  const flat = { ...p, pieces: [{ ...p.pieces[0], castOn: { n: 4 }, rows: [{ row: [{ st: 'k' }, { st: 'p' }, { st: 'k' }, { st: 'p' }] }] }] };
  const lines = writeLines(flat as typeof p, 'en', { findRepeats: true });
  assert.match(writeText(flat as typeof p, 'en', { findRepeats: true }), /\*k1, p1; rep from \* to end/);
  for (const s of lines[lines.length - 1] ?? []) assert.equal(pathKey(s.path ?? []), 'pieces/0/rows/0');
});

test('ouverture : JSON, texte, langue reconnue, nom sans dossier ni extension', () => {
  assert.equal(plumes.kind, 'json');
  assert.equal(plumes.name, 'plumes_eventail');
  const fr = openDocument('/tmp/essai.v2.txt', writeText(plumes.pattern as NonNullable<typeof plumes.pattern>, 'fr'));
  assert.deepEqual([fr.kind, fr.lang, fr.name, fr.diagnostics], ['text', 'fr', 'essai.v2', []]);
  assert.equal(piece(fr).f.rows.length, 12);
});

test('ouverture : tailles, taille choisie par son rang', () => {
  const source = '# Test\n\nSizes: S (M, L).\n\nCO 8 (10, 12) sts.\nRow 1: k to end.\n';
  const first = openDocument('t.txt', source);
  assert.deepEqual(first.sizes, ['S', 'M', 'L']);
  assert.equal(piece(first).c.width, 8);
  assert.deepEqual(first.diagnostics.map((d) => d.code), ['size-default']);
  const l = openDocument('t.txt', source, { size: 2 });
  assert.deepEqual([l.pattern?.size, piece(l).c.width, l.diagnostics], ['L', 12, []]);
});

test('ouverture : JSON illisible, patron faux', () => {
  const bad = openDocument('x.json', '{"format": ');
  assert.deepEqual([bad.pattern, bad.charts, bad.diagnostics.map((d) => d.code)], [undefined, [], ['json']]);
  const wrong = openDocument('manque.json', text('faux', 'manque.json'));
  assert.ok(wrong.diagnostics.some((d) => d.severity === 'error' && d.path.length > 0));
});

test('texte vers diagramme : un point choisit toutes ses repetitions, un rang repete tous ses rangs', () => {
  const { f, c } = piece(plumes);
  const yarnOver = f.nodes.find((n) => n.st === 'yo');
  assert.ok(yarnOver);
  const sel = selectPath(f, yarnOver.source.path);
  assert.equal(sel.nodes.size, 36); // 6 par motif, 2 motifs, 3 fois
  assert.deepEqual(rows(f, sel), [3, 7, 11]);
  assert.equal(cellRuns(c, sel.nodes).length, 36);
  const row = f.rows[2];
  assert.ok(row);
  assert.equal(selectPath(f, row.source.path).nodes.size, 108);
  assert.equal(describe(f, c, selectPath(f, ['pieces', 0, 'castOn']), 'fr'), 'Montage : 36 mailles');
});

test('chemins : l\'element 1 ne prend pas l\'element 10', () => {
  const many = Array.from({ length: 12 }, () => ({ row: [{ st: 'k', until: 0 }] }));
  const doc = openDocument('x.json', JSON.stringify({ format: 'mailleur-ami', version: 1, title: 'x',
    pieces: [{ name: '', construction: 'flat', castOn: { n: 3 }, rows: many }] }));
  const { f } = piece(doc);
  assert.deepEqual(rows(f, selectPath(f, ['pieces', 0, 'rows', 1])), [2]);
});

test('diagramme vers texte : rectangle, repetitions, description', () => {
  const { f, c } = piece(plumes);
  const sel = selectCells(c, { x: 20, r: 2 }, { x: 18, r: 2 }); // coins dans un ordre quelconque
  assert.equal(sel.nodes.size, 3);
  assert.equal(describe(f, c, sel, 'fr'), 'Rang 3 (endroit), colonnes 16 à 18 : 3 × 2 m. ens. end.');
  assert.equal(sourceKeys(f, sel).size, 1);
  assert.equal(siblings(plumes.pattern as Pattern, f, sel).size, 15); // 3 k2tog x 2 motifs x 3 fois, moins les 3 choisis
  const two = selectCells(c, { x: 0, r: 2 }, { x: 35, r: 3 });
  assert.match(describe(f, c, two, 'fr'), /^Rangs 3, 4, 72 points : /);
  const spread = [1, 3, 5, 7, 9, 11].flatMap((r) => [...selectCells(c, { x: 0, r }, { x: 0, r }).nodes]);
  assert.match(describe(f, c, { nodes: new Set(spread) }, 'fr'), /^Rangs 2, 4, 6, 8, 10, 12, 6 points/);
  const bonnet = piece(openDocument('bonnet.json', text('justes', 'bonnet.json')));
  const odd = bonnet.f.nodes.filter((n) => n.row % 2 === 1).map((n) => n.id);
  assert.match(describe(bonnet.f, bonnet.c, { nodes: new Set(odd) }, 'fr'), /^20 tours, du 1 au 39, \d+ points/);
  assert.equal(describe(f, c, selectCells(c, { x: 35, r: 1 }, { x: 35, r: 1 }), 'en'), 'Rang 2 (envers), colonne 1 : p');
  assert.equal(selectCells(c, { x: -5, r: -3 }, { x: 99, r: 99 }).nodes.size, 432);
});

test('ajouter puis retirer ; symbole de la legende sur les deux cotes', () => {
  const { f, c } = piece(plumes);
  const a = selectCells(c, { x: 0, r: 0 }, { x: 3, r: 0 });
  const b = selectCells(c, { x: 3, r: 0 }, { x: 5, r: 0 });
  const both = toggle(a, b);
  assert.equal(both.nodes.size, 6);
  assert.equal(toggle(both, b).nodes.size, 3);
  // Case vide : endroit des rangs 1 et 3, envers des rangs 2 (vus de l'endroit)
  const k = selectSymbol(f, 'k');
  assert.ok(rows(f, k).includes(1) && rows(f, k).includes(2));
  assert.deepEqual(new Set([...selectSymbol(f, 'p').nodes].map((n) => f.nodes[n]?.st)), new Set(['k']));
  const cells = c.rows.flatMap((r) => r.cells).filter((x) => x.kind === 'stitch' && x.symbol === 'k').length;
  assert.equal(k.nodes.size, cells);
});

test('torsade : figure de quatre cases prise entiere', () => {
  const { f, c } = piece(openDocument('torsade.json', text('justes', 'torsade.json')));
  const r = c.rows.findIndex((row) => row.cells.some((x) => x.kind === 'stitch' && x.span === 4));
  const x = c.rows[r]?.cells.findIndex((v) => v.kind === 'stitch' && v.span === 4) ?? -1;
  const sel = selectCells(c, { x: x + 2, r }, { x: x + 2, r });
  assert.equal(sel.nodes.size, 1);
  assert.deepEqual(cellRuns(c, sel.nodes), [{ r, x0: x, x1: x + 3 }]);
  assert.match(describe(f, c, sel, 'fr'), /colonnes \d+ à \d+ : /);
});

test('geometrie : le centre de chaque case rend la case ; numeros a cote de la grille', () => {
  for (const name of ['plumes_eventail.json', 'bonnet.json']) { // a plat, en rond
    const { c } = piece(openDocument(name, text('justes', name)));
    for (const title of ['', 'Titre']) {
      const g = chartGeometry(c, { cell: 17, title });
      for (const ref of [{ x: 0, r: 0 }, { x: c.width - 1, r: c.rows.length - 1 }, { x: 3, r: 5 }]) {
        const o = cellOrigin(g, ref.x, ref.r);
        assert.deepEqual(cellAt(g, o.x + 8, o.y + 8), ref);
      }
      const o = cellOrigin(g, c.width, 4);
      assert.deepEqual(cellAt(g, o.x + 5, o.y + 5), { x: c.width, r: 4 });
      assert.equal(cellAt(g, 50, -1), undefined);
    }
  }
});

test('legende : cases sans maille et en attente seulement s\'il y en a', () => {
  const texts = (n: string): string[] => legendItems(piece(openDocument(n, text('justes', n))).c, 'fr').filter((x) => x.symbol === undefined)
    .map((x) => x.text);
  assert.deepEqual(texts('plumes_eventail.json'), []);
  assert.deepEqual(texts('bonnet.json'), ['pas de maille']);
  assert.ok(texts('rangs_raccourcis.json').includes('maille en attente (rang raccourci)'));
});

const STRIPED = 'Scarf\nSizes: S (M)\nGauge: 20 sts x 30 rows = 10 cm\nSCARF:\nWith CA, cast on 10 (14) sts.\nRow 1: With CA, knit.\nRow 2: With CB, purl.\nBind off.\n';

test('teintes : celles de l\'utilisateur restent dans une autre taille, la remarque s\'efface', () => {
  const notes = (d: PatternDocument): string[] => d.diagnostics.filter((x) => x.code === 'yarn-colour').map((x) => x.message.replace(/^.* : /, ''));
  const doc = openDocument('scarf.txt', STRIPED, { pages: [], size: 0 });
  assert.deepEqual(notes(doc), ['CA, CB']);
  const one = dyeYarn(doc, 'CB', '#336699');
  assert.deepEqual(notes(one), ['CA']);
  assert.equal(one.pattern?.yarns?.['CB']?.color, '#336699');
  assert.equal(one.pattern?.yarns?.['CA']?.color, doc.pattern?.yarns?.['CA']?.color);
  assert.equal(one.edited, false);
  assert.equal(one.fabrics, doc.fabrics, 'mailles inchangees');
  assert.equal(doc.pattern?.yarns?.['CB']?.color === '#336699', false, 'document d\'avant intact');
  const big = reopen(dyeYarn(one, 'CA', '#112233'), { size: 1 });
  assert.equal(big.fabrics[0]?.rows[0]?.count, 14);
  assert.deepEqual([big.pattern?.yarns?.['CA']?.color, big.pattern?.yarns?.['CB']?.color, notes(big)], ['#112233', '#336699', []]);
});

test('teinte d\'un patron a un seul fil : il prend le nom A, comme en ajoutant un fil', () => {
  const doc = openDocument('bonnet.json', text('justes', 'bonnet.json'));
  assert.equal(doc.pattern?.yarns, undefined);
  const dyed = dyeYarn(doc, 'A', '#336699');
  assert.equal(dyed.pattern?.yarns?.['A']?.color, '#336699');
  assert.ok(dyed.fabrics[0]?.loops.every((l) => l.yarn === 'A'));
  assert.equal(dyed.edited, false);
  assert.deepEqual(reopen(dyed, {}).pattern, dyed.pattern);
  assert.equal(dyeYarn(dyed, 'A', '#aabbcc').pattern?.yarns?.['A']?.color, '#aabbcc');
  assert.match(writeText(dyed.pattern as Pattern, 'fr'), /#336699/);
});

test('type d\'ouvrage choisi : garde dans une autre taille, le patron ne change pas', () => {
  const doc = openDocument('scarf.txt', STRIPED, { pages: [], size: 0 });
  const chosen = wearAs(doc, 'Scarf', 'neck');
  assert.deepEqual([chosen.wears, chosen.edited, doc.wears], [{ Scarf: 'neck' }, false, undefined]);
  assert.equal(chosen.fabrics, doc.fabrics);
  assert.deepEqual(reopen(chosen, { size: 1 }).wears, { Scarf: 'neck' });
  assert.deepEqual(wearAs(chosen, 'Scarf').wears, {});
});
