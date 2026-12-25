// Suivi d'un ouvrage (`src/app/follow.ts`) et feuilles d'un grand diagramme.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addMark, carry, copiesOf, marksOf, moveTo, nextCopy, openDocument, progressOf, readWorks, removeMark, setTimes, started, steps, workKey } from '../src/app/index.ts';
import type { PatternDocument, Works } from '../src/app/index.ts';
import { chartParts, chartSvg } from '../src/chart/index.ts';
import { fixtures, text } from './outils.ts';

const doc = (body: string): PatternDocument => openDocument('essai.txt', `# Essai\n\n${body}\n`);
const read = (d: PatternDocument, piece = 0): ReturnType<typeof steps> => (d.pattern && d.fabrics[piece] ? steps(d.pattern, d.fabrics[piece], piece, 'fr') : []);
const line = (s: ReturnType<typeof steps>[number] | undefined): string => s?.lines.map((l) => l.map((x) => x.text).join('')).join(' | ') ?? '';

test('etapes : depart, rangs, reprises imbriquees', () => {
  const s = read(doc('Monter 8 m.\nRang 1 : m. end. jusqu\'à la fin.\nRang 2 : m. env. jusqu\'à la fin.\nRépéter les rangs 1 à 2 encore 2 fois.\nRang 7 : *2 m. end., 2 m. env.*, rép. de * à * jusqu\'à la fin.\nRabattre toutes les m.'));
  assert.deepEqual(s.map((x) => x.row), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal(line(s[0]), 'Monter 8 m.');
  assert.deepEqual(s.slice(1, 5).map((x) => x.turns), [
    [{ time: 1, times: 3, row: 1, rows: 2 }], [{ time: 1, times: 3, row: 2, rows: 2 }], [{ time: 2, times: 3, row: 1, rows: 2 }], [{ time: 2, times: 3, row: 2, rows: 2 }]]);
  assert.equal(line(s[7]), '*2 m. end., 2 m. env.*, rép. de * à * jusqu\'à la fin');
  assert.equal(line(s[8]), 'Rabattre toutes les m.');
  assert.deepEqual(s.map((x) => x.count), [8, 8, 8, 8, 8, 8, 8, 8, 0]);
  assert.deepEqual(s.slice(0, 3).map((x) => x.side), [undefined, 'RS', 'WS']);
});

test('etapes de tous les patrons d\'essai : une par rang, instructions jamais vides, reprises coherentes', () => {
  for (const name of fixtures('justes')) {
    const d = openDocument(name, text('justes', name));
    d.fabrics.forEach((f, i) => {
      const s = read(d, i);
      assert.equal(s.length, f.rows.length + 1, name);
      for (const x of s) {
        assert.ok(line(x).length > 0, `${name}, rang ${x.row}`);
        for (const t of x.turns) assert.ok(t.time <= t.times && t.row <= t.rows, `${name}, rang ${x.row} : ${JSON.stringify(t)}`);
      }
    });
  }
});

test('avancement : garde par patron et par taille, borne aux rangs de la piece', () => {
  const sized = 'Tailles : S (M).\n\nMonter 8 (12) m.\nRangs 1 à 4 : m. end. jusqu\'à la fin.';
  const small = openDocument('t.txt', `# T\n\n${sized}\n`, { size: 0 });
  const large = openDocument('t.txt', `# T\n\n${sized}\n`, { size: 1 });
  assert.notEqual(workKey(small), workKey(large));
  let w: Works = moveTo({}, small, 0, 3, 5, 1);
  assert.deepEqual(progressOf(w, small, 0), { done: 3, within: 5, rows: 4 });
  assert.deepEqual(progressOf(w, large, 0), { done: 0, within: 0, rows: 4 });
  w = moveTo(w, small, 0, 99, 0, 2);
  assert.equal(progressOf(w, small, 0).done, 5, 'piece finie : depart et quatre rangs');
  assert.equal(progressOf(moveTo(w, small, 0, -3, 0, 3), small, 0).done, 0);
  assert.deepEqual(readWorks(JSON.stringify(w)), w);
  assert.deepEqual(readWorks('{"a":{"name":"x"}}'), {});
  assert.deepEqual(readWorks('pas du json'), {});
});

test('deux manches : un exemplaire apres l\'autre, nombre corrige par l\'utilisateur', () => {
  const d = doc('## Corps\n\nMonter 8 m.\nRangs 1 à 2 : m. end. jusqu\'à la fin.\n\n## Manche\n\nMonter 6 m.\nRangs 1 à 4 : m. end. jusqu\'à la fin.');
  assert.deepEqual(d.fabrics.map((f) => f.piece), ['Corps', 'Manche']);
  assert.deepEqual([0, 1].map((i) => copiesOf({}, d, i)), [{ times: 1, made: 0 }, { times: 2, made: 0 }]);
  let w = moveTo({}, d, 1, 5, 0, 1);
  assert.deepEqual(copiesOf(w, d, 1), { times: 2, made: 1 });
  w = nextCopy(w, d, 1, 2);
  assert.deepEqual(progressOf(w, d, 1), { done: 0, within: 0, rows: 4, before: 1 });
  assert.equal(progressOf(moveTo(w, d, 1, 3, 0, 3), d, 1).before, 1, 'avancer garde le compte');
  assert.deepEqual(progressOf(moveTo(w, d, 1, -1, 0, 3), d, 1), { done: 5, within: 0, rows: 4, before: 0 }, 'revenir rend le premier, fini');
  assert.deepEqual(copiesOf(moveTo(w, d, 1, 5, 0, 3), d, 1), { times: 2, made: 2 });
  assert.equal(copiesOf(setTimes(w, d, 1, 3, 4), d, 1).times, 3);
  assert.deepEqual(readWorks(JSON.stringify(setTimes(w, d, 1, 3, 4))), setTimes(w, d, 1, 3, 4));
  assert.deepEqual([started({}, d), started(setTimes({}, d, 1, 1, 1), d), started(w, d)], [false, false, true]);
});

test('patron modifie : avancement et reperes suivent leurs rangs', () => {
  const base = doc('Monter 8 m.\nRangs 1 à 4 : m. end. jusqu\'à la fin.\nRangs 5 à 8 : m. env. jusqu\'à la fin.');
  const edited = (body: string): PatternDocument => ({ ...doc(body), id: base.id, source: base.source });
  const longer = edited('Monter 8 m.\nRangs 1 à 6 : m. end. jusqu\'à la fin.\nRangs 7 à 10 : m. env. jusqu\'à la fin.');
  let w = addMark(moveTo({}, base, 0, 6, 3, 1), base, { piece: 0, row: 7, text: 'fil B' }, 1);
  w = addMark(w, base, { piece: 0, row: 2, text: 'marqueur' }, 1);
  const after = carry(w, base, longer, 2);
  assert.deepEqual(progressOf(after, longer, 0), { done: 8, within: 3, rows: 10 }, 'rang 6 devenu rang 8');
  assert.deepEqual(marksOf(after, longer, 0).map((m) => [m.row, m.text]), [[2, 'marqueur'], [9, 'fil B']]);
  assert.deepEqual(progressOf(carry(after, longer, base, 3), base, 0), { done: 6, within: 3, rows: 8 }, 'annule : revenu');
  // rangs ajoutes apres le rang en cours : rien ne bouge
  assert.equal(progressOf(carry(moveTo({}, base, 0, 3, 0, 1), base, longer, 2), longer, 0).done, 3);
  assert.equal(carry(w, base, doc('Monter 9 m.\nRang 1 : m. end. jusqu\'à la fin.'), 2), w, 'autre patron');
  assert.deepEqual(marksOf(removeMark(w, base, { piece: 0, row: 7, text: 'fil B' }, 2), base, 0).map((m) => m.row), [2]);
});

test('grand diagramme : feuilles sans trou ni recouvrement, numeros gardes', () => {
  const d = doc('Monter 100 m.\nRangs 1 à 130 : m. end. jusqu\'à la fin.');
  const chart = d.charts[0];
  assert.ok(chart);
  const parts = chartParts(chart, 36, 50);
  assert.deepEqual(parts.slice(0, 3), [{ x0: 64, x1: 99, r0: 0, r1: 49 }, { x0: 28, x1: 63, r0: 0, r1: 49 }, { x0: 0, x1: 27, r0: 0, r1: 49 }]);
  assert.equal(parts.reduce((n, p) => n + (p.x1 - p.x0 + 1) * (p.r1 - p.r0 + 1), 0), 100 * 130);
  const labels = (svg: string): string[] => [...svg.matchAll(/<text[^>]*>([^<]*)</g)].map((m) => m[1] as string);
  const svg = chartSvg(chart, { part: { x0: 28, x1: 63, r0: 50, r1: 99 } });
  assert.deepEqual(labels(svg).slice(0, 2), ['51', '52']);
  assert.deepEqual(labels(svg).slice(50), ['70', '65', '60', '55', '50', '45', '40']);
  // un reste court rejoint la feuille d'avant
  assert.equal(chartParts(chart, 90, 110).length, 1);
});
