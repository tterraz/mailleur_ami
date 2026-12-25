// Partage (`src/app/share.ts`) : a qui est un patron, ce qui part chez un ami, l'avancement en une phrase.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gift, moveTo, openDocument, openSaved, originOf, progressLine, readLibrary, reopen, saveWork, withPattern, writeLibrary } from '../src/app/index.ts';
import type { PatternDocument } from '../src/app/index.ts';
import { newPattern } from '../src/base/index.ts';
import { writePattern } from '../src/model/index.ts';

const PLAIN = writePattern(newPattern('Echarpe', 10, 8, 'flat'));
const mine = (): PatternDocument => openDocument('Echarpe', PLAIN, { id: 'moi', own: true });
const kept = (d: PatternDocument): PatternDocument => openSaved(structuredClone(saveWork(d, {}, 1).doc), [], d.id) as PatternDocument;

test('origine : commence ici, lu dans un patron publie, ou inconnue ; elle reste a la relecture', () => {
  assert.equal(originOf(mine()), 'own');
  assert.equal(originOf(kept(mine())), 'own');
  assert.equal(originOf(reopen(mine(), {})), 'own');
  assert.equal(originOf(openDocument('Echarpe.json', PLAIN)), 'unknown', 'un export peut venir d\'un patron publie');
  assert.equal(originOf(kept(openDocument('x.pdf', 'CO 10 sts.\nRow 1: K.', { pages: [1, 1] }))), 'read');
  assert.equal(originOf(openDocument('x.txt', 'CO 10 sts.\nRow 1: K.')), 'read', 'texte publie sans PDF');
});

test('ouvrage donne : modifications comprises, sans avancement, sous un autre identifiant, et pas une creation de l\'ami', () => {
  const doc = mine();
  assert.ok(doc.pattern);
  const edited = withPattern(doc, { ...doc.pattern, title: 'Echarpe bleue' });
  const file = writeLibrary([{ work: gift(edited, 'don', 5, 'Pour toi') }], []);
  const [got] = readLibrary(file)?.works ?? [];
  assert.ok(got);
  assert.deepEqual([got.work.id, got.work.title, got.work.label, got.work.done, got.work.progress, got.pdf], ['don', 'Echarpe bleue', 'Pour toi', 0, {}, undefined]);
  const opened = openSaved(got.work.doc, [], got.work.id);
  assert.ok(opened);
  assert.equal(originOf(opened), 'unknown');
  assert.deepEqual(opened.pattern, edited.pattern);
});

test('avancement en une phrase', () => {
  const doc = mine();
  assert.equal(progressLine(doc, {}, 0), 'Echarpe : 0 rang sur 8 (0 %)');
  assert.equal(progressLine(doc, moveTo({}, doc, 0, 3, 0, 1), 0, 'Noël'), 'Noël : 2 rangs sur 8 (25 %)');
  const two = openDocument('x.txt', '# Deux\n\n## Dos\n\nMonter 8 m.\nRangs 1 à 6 : m. end. jusqu\'à la fin.\n\n## Devant\n\nMonter 8 m.\nRangs 1 à 4 : m. end. jusqu\'à la fin.\n');
  assert.equal(progressLine(two, moveTo({}, two, 1, 2, 0, 1), 1), 'Deux : 1 rang sur 10 (10 %) ; Devant, rang 1 sur 4');
});
