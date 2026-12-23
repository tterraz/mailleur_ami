import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readPattern, writePattern } from '../src/model/index.ts';
import { fixtures, text } from './outils.ts';

for (const kind of ['justes', 'faux'] as const) {
  for (const name of fixtures(kind)) {
    const r = readPattern(text(kind, name));
    if (!r.pattern) continue;
    const pattern = r.pattern;
    test(`${kind}/${name} : fichier ecrit sous la forme canonique, aller-retour identique`, () => {
      const out = writePattern(pattern);
      assert.equal(out, text(kind, name));
      assert.deepEqual(readPattern(out).pattern, pattern);
    });
  }
}

test('texte avec virgules et guillemets conserve', () => {
  const p = JSON.parse(text('justes', 'rabattage.json'));
  p.notes = 'Rang 1 : « rab. 5 m.,"puis" end. » : {x: 1}';
  const r = readPattern(writePattern(p));
  assert.equal(r.pattern?.notes, p.notes);
});
