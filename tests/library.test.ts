// Ouvrages gardes (`src/app/library.ts`) : rouverts ou on en etait, portes par un fichier.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addMark, dyeYarn, moveTo, nameOf, nextCopy, openDocument, openSaved, progressOf, readLibrary, reopen, reread, saveWork, wearAs, withPattern, workKey, worksOf, worksWithout, writeLibrary } from '../src/app/index.ts';
import type { PatternDocument, SavedWork, Works } from '../src/app/index.ts';
import { writePattern } from '../src/model/index.ts';
import { fixtures, text } from './outils.ts';

const SIZED = 'Tailles : S (M).\n\nMonter 8 (12) m.\nRangs 1 à 4 : m. end. jusqu\'à la fin.';
const open = (size = 0, body = SIZED): PatternDocument => openDocument('t.txt', `# T\n\n${body}\n`, { size });
/** Ouvrage passe par le stockage, qui ne garde que des donnees. */
const stored = (w: SavedWork): SavedWork => structuredClone(w);
const back = (w: SavedWork): PatternDocument => {
  const doc = openSaved(stored(w).doc, [], w.id);
  assert.ok(doc);
  return doc;
};

test('ouvrage rouvert : taille, modifications, teintes, type et avancement', () => {
  let doc = open(1);
  assert.ok(doc.pattern);
  doc = withPattern(doc, { ...doc.pattern, title: 'A moi' });
  doc = wearAs(dyeYarn(doc, 'A', '#336699'), '', 'pieces');
  const works = addMark(moveTo({}, doc, 0, 3, 2, 1), doc, { piece: 0, row: 4, text: 'fil B' }, 2);
  const w = saveWork(doc, works, 5);
  assert.deepEqual([w.title, w.size, w.rows, w.done, w.edited, w.when], ['A moi', 'M', 4, 2, true, 5]);
  const again = back(w);
  assert.deepEqual(again, doc);
  assert.deepEqual(progressOf(w.progress, again, 0), { done: 3, within: 2, rows: 4 });
});

test('patrons d\'essai : chacun se rouvre pareil', () => {
  for (const name of fixtures('justes')) {
    const doc = openDocument(name, text('justes', name));
    const again = back(saveWork(doc, {}, 1));
    assert.equal(again.id, doc.id, name);
    assert.equal(again.pattern && writePattern(again.pattern), doc.pattern && writePattern(doc.pattern), name);
    assert.equal(again.edited, false, name);
  }
});

test('meme fichier, meme ouvrage ; un ouvrage commence dans l\'application a le sien', () => {
  assert.equal(open(0).id, open(1).id);
  assert.notEqual(open(0).id, open(0, `${SIZED}\nRang 5 : m. env. jusqu'à la fin.`).id);
  const [a, b] = ['un', 'deux'].map((id) => openDocument('t.json', open().source, { id })) as [PatternDocument, PatternDocument];
  const works = moveTo({}, a, 0, 3, 0, 1);
  assert.equal(progressOf(works, b, 0).done, 0, 'deux projets vides ne partagent pas leur avancement');
  assert.equal(reopen(a, { size: 1 }).id, 'un', 'relu dans une autre taille');
});

test('nom donne, piece montree et exemplaires', () => {
  const d = open(0, '## Corps\n\nMonter 8 m.\nRangs 1 à 2 : m. end. jusqu\'à la fin.\n\n## Manche\n\nMonter 6 m.\nRangs 1 à 4 : m. end. jusqu\'à la fin.');
  const works = moveTo(nextCopy(moveTo({}, d, 1, 5, 0, 1), d, 1, 2), d, 1, 3, 0, 3);
  const w = saveWork(d, works, 4, { piece: 1, label: 'Pull de Zoé' });
  assert.deepEqual([nameOf(w), w.title, w.piece, w.done, w.rows], ['Pull de Zoé', 'T', 1, 4 + 2, 2 + 2 * 4]);
  assert.deepEqual(readLibrary(writeLibrary([{ work: w }], []))?.works[0]?.work, w);
  assert.equal(nameOf(saveWork(d, works, 4)), 'T');
});

test('patron relu : un ouvrage modifie ou commence n\'est pas remplace', () => {
  const [s, m] = [open(0), open(1)];
  assert.ok(s.pattern);
  const edited = withPattern(s, s.pattern);
  const other = (works: Works, d: PatternDocument, next: PatternDocument): string => reread(works, d, next, 'autre', 9).doc.id;
  assert.equal(other({}, s, m), s.id, 'rien de fait : la taille change');
  assert.equal(other({}, edited, m), 'autre');
  const works = moveTo({}, s, 0, 2, 0, 1);
  assert.equal(other(works, s, m), 'autre');
  assert.equal(other(moveTo(works, m, 0, 1, 0, 1), s, m), s.id, 'deja commence dans l\'autre taille, avant les ouvrages');
  const denser = reopen(edited, { rowsPer10: 30 });
  assert.equal(other(works, s, reopen(s, { rowsPer10: 30 })), s.id, 'meme taille : seules les modifications se perdraient');
  const r = reread(works, edited, denser, 'autre', 9);
  assert.deepEqual([r.apart, r.doc.edited, progressOf(r.works, r.doc, 0).done, progressOf(r.works, edited, 0).done], [true, false, 2, 2], 'l\'avancement suit');
  assert.equal(progressOf(reread(works, s, m, 'autre', 9).works, m, 0).done, 0);
});

test('avancement par ouvrage : toutes ses tailles, sans les autres', () => {
  const [s, m, other] = [open(0), open(1), open(0, 'Monter 3 m.\nRang 1 : m. end. jusqu\'à la fin.')];
  const works: Works = [s, m, other].reduce<Works>((w, d) => moveTo(w, d, 0, 1, 0, 1), {});
  assert.deepEqual(Object.keys(worksOf(works, s.id)), [workKey(s), workKey(m)]);
  assert.deepEqual(Object.keys(worksWithout(works, s.id)), [workKey(other)]);
  assert.equal(saveWork(s, moveTo(works, s, 0, 99, 0, 2), 3).done, 4, 'piece finie : le depart ne compte pas');
});

test('fichier d\'ouvrages : PDF et traductions compris', () => {
  const doc = open();
  const work = saveWork(doc, moveTo({}, doc, 0, 2, 0, 1), 7);
  const bytes = Uint8Array.from({ length: 70_000 }, (_, i) => i % 256);
  const phrases = [{ lang: 'en' as const, source: 'Knit on.', text: 'Row 1: k to end.' }];
  const read = readLibrary(writeLibrary([{ work, pdf: { name: 't.pdf', bytes } }, { work: { ...work, id: 'autre', progress: {} } }], phrases));
  assert.ok(read);
  assert.deepEqual(read.works[0], { work, pdf: { name: 't.pdf', bytes } });
  assert.equal(read.works[1]?.pdf, undefined);
  assert.deepEqual(read.phrases, phrases);
});

test('fichier abime ou d\'autre sorte : ecarte', () => {
  assert.equal(readLibrary('pas du json'), undefined);
  assert.equal(readLibrary('{"format":"mailleur-ami/motifs","motifs":[]}'), undefined);
  const good = JSON.parse(writeLibrary([{ work: saveWork(open(), {}, 1) }], [])) as { works: Record<string, unknown>[] };
  const [w] = good.works;
  const read = readLibrary(JSON.stringify({ ...good, works: [null, 3, { ...w, id: '../x-1' }, { ...w, when: 'hier' }, { ...w, pdf: { name: 'x', data: '***' } }, w] }));
  assert.equal(read?.works.length, 2);
  assert.ok(read.works.every((x) => x.pdf === undefined));
  assert.equal(openSaved({ name: 'x' }, []), undefined);
});
