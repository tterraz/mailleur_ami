// Fiche d'un patron (`src/edit/sheet.ts`, `src/app/sheet.ts`) : titre, notes, pieces, montage.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addMark, fileSheet, marksOf, moveTo, openDocument, progressOf, wearAs } from '../src/app/index.ts';
import type { PatternDocument, Works } from '../src/app/index.ts';
import { EditRefused, applySheet, sheetOf } from '../src/edit/index.ts';
import type { Sheet } from '../src/edit/index.ts';
import { readPattern, writePattern } from '../src/model/index.ts';
import { fixtures, text } from './outils.ts';

const ROWS = 'Rangs 1 à 4 : m. end. jusqu\'à la fin.';
const open = (...pieces: [string, string][]): PatternDocument =>
  openDocument('t.txt', `# Pull\n\n${pieces.map(([name, body]) => `## ${name}\n\n${body}\n`).join('\n')}`);
const three = (): PatternDocument => open(['Dos', `Monter 8 m.\n${ROWS}`], ['Col', `Monter 5 m.\n${ROWS}`], ['Manche', `Monter 6 m.\n${ROWS}`]);
const file = (doc: PatternDocument, change: (s: Sheet) => void, works: Works = {}) => {
  assert.ok(doc.pattern);
  const sheet = sheetOf(doc.pattern);
  change(sheet);
  const r = fileSheet(works, doc, sheet, 5);
  assert.ok(r?.doc.pattern);
  return { ...r, pattern: r.doc.pattern };
};

test('fiche non modifiee : patrons d\'essai inchanges', () => {
  for (const name of fixtures('justes')) {
    const { pattern } = openDocument(name, text('justes', name));
    assert.ok(pattern);
    const doc = openDocument(name, text('justes', name));
    assert.deepEqual(applySheet(pattern, doc.fabrics, sheetOf(pattern)).pattern, pattern, name);
  }
});

test('titre, notes, montage ; piece ajoutee, comptes justes et patron valide', () => {
  const r = file(three(), (s) => {
    s.title = ' Pull bleu ';
    s.notes = 'Échantillon : 20 m. et 28 rangs = 10 cm.';
    s.pieces[0] = { from: 0, name: 'Dos', stitches: 12 };
    s.pieces.push({ name: 'Poche', stitches: 7, rows: 6, construction: 'flat' });
  });
  assert.deepEqual([r.pattern.title, r.pattern.notes, r.warning], ['Pull bleu', 'Échantillon : 20 m. et 28 rangs = 10 cm.', undefined]);
  assert.deepEqual(r.doc.fabrics.map((f) => [f.piece, f.start.length, f.rows.length]), [['Dos', 12, 4], ['Col', 5, 4], ['Manche', 6, 4], ['Poche', 7, 6]]);
  assert.equal(r.doc.edited, true);
  assert.deepEqual(readPattern(writePattern(r.pattern)).diagnostics, []);
});

test('montage qui ne va plus avec un rang : dit, pas refuse', () => {
  const r = file(open(['Dos', 'Monter 8 m.\nRang 1 : 8 m. end.']), (s) => { s.pieces[0] = { from: 0, name: 'Dos', stitches: 9 }; });
  assert.match(r.warning ?? '', /« Dos » à revoir : /);
});

test('piece renommee ou retiree : departs, assemblages, avancement, reperes et type suivent', () => {
  let doc = three();
  doc = wearAs(doc, 'Manche', 'pieces');
  let works = moveTo(moveTo({}, doc, 1, 2, 0, 1), doc, 2, 4, 1, 1);
  works = addMark(works, doc, { piece: 2, row: 3, text: 'fil B' }, 1);
  const r = file(doc, (s) => { s.pieces = [s.pieces[0]!, { from: 2, name: 'Manche gauche', stitches: 6 }]; }, works);
  assert.deepEqual(r.moved, [0, undefined, 1]);
  assert.deepEqual(progressOf(r.works, r.doc, 1), { done: 4, within: 1, rows: 4 });
  assert.deepEqual(marksOf(r.works, r.doc, 1).map((m) => m.text), ['fil B']);
  assert.deepEqual(r.doc.wears, { 'Manche gauche': 'pieces' });

  const linked = openDocument('gilet_steek.json', text('justes', 'gilet_steek.json'));
  const [first] = linked.fabrics;
  const s = file(linked, (x) => { x.pieces[0] = { ...x.pieces[0]!, name: 'tronc' }; });
  assert.ok(first && s.doc.diagnostics.every((d) => d.severity !== 'error'));
  assert.ok(!writePattern(s.pattern).includes(`"of": "${first.piece}"`));
});

test('refus : piece dont une autre part, noms vides ou en double, aucune piece', () => {
  const linked = openDocument('gilet_steek.json', text('justes', 'gilet_steek.json'));
  const refused = (doc: PatternDocument, change: (s: Sheet) => void, why: RegExp): void =>
    assert.throws(() => file(doc, change), (e) => e instanceof EditRefused && why.test(e.message));
  refused(linked, (s) => { s.pieces.shift(); }, /part des mailles de/);
  refused(three(), (s) => { s.pieces[1] = { from: 1, name: 'Dos', stitches: 5 }; }, /Deux pièces/);
  refused(three(), (s) => { s.pieces[1] = { from: 1, name: '', stitches: 5 }; }, /doit avoir un nom/);
  refused(three(), (s) => { s.pieces = []; }, /au moins une pièce/);
  refused(three(), (s) => { s.title = ' '; }, /titre/);
  refused(three(), (s) => { s.pieces[0] = { from: 0, name: 'Dos', stitches: NaN }; }, /mailles/);
});
