// Echantillon du patron : ligne des notes, ecrite, relue, tiree d'un patron publie. Patrons inventes.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocument } from '../src/app/index.ts';
import { gaugeNote, stitchesPer10 } from '../src/model/index.ts';
import type { Pattern } from '../src/model/index.ts';
import { readProse, writeText } from '../src/text/index.ts';
import type { Lang, ReadOptions } from '../src/text/index.ts';

/** Petite echarpe precedee de ces lignes d'echantillon. */
const EN = (gauge: string): string => `Plain scarf\n${gauge}\n### Scarf\nCast on 12 sts.\nRow 1: Knit.\nRow 2: Purl.\nBind off.\n`;
const FR = (gauge: string): string => `Echarpe unie\n${gauge}\n### Écharpe\nMonter 12 m.\nRang 1 : m. end.\nRang 2 : m. env.\nRabattre toutes les m.\n`;

function read(text: string, lang: Lang, opts: ReadOptions = {}): Pattern {
  const r = readProse(text, lang, opts);
  assert.ok(r.pattern, JSON.stringify(r.diagnostics));
  return r.pattern;
}
const note = (gauge: string, opts: ReadOptions = {}): string | undefined => read(EN(gauge), 'en', opts).notes;

test('note : mailles et rangs pour 10 cm, une decimale, virgule', () => {
  assert.equal(gaugeNote(20, 28), 'Échantillon : 20 m. et 28 rangs = 10 cm.');
  assert.equal(gaugeNote(24), 'Échantillon : 24 m. = 10 cm.');
  assert.equal(gaugeNote(16.2402, 21.96), 'Échantillon : 16,2 m. et 22 rangs = 10 cm.');
});

test('note relue : celle de l\'outil, ou une ligne ecrite a la main', () => {
  for (const [sts, rows] of [[20, 28], [16.5, 22], [24, undefined], [4, 6], [80, 99]] as const) assert.equal(stitchesPer10(gaugeNote(sts, rows)), sts);
  assert.equal(stitchesPer10(`Laine douce.\n${gaugeNote(17.5, 25)}\nLaver a la main.`), 17.5);
  for (const [line, sts] of [['22 sts x 30 rows = 4"', 22], ['18 stitches = 4 in', 18], ['21 sts = 4”', 21], ['19,5 mailles sur 10 cm', 19.5], ['19.5 m. = 10cm', 19.5]] as const) {
    assert.equal(stitchesPer10(line), sts, line);
  }
});

test('note absente, sans longueur, hors de 4 a 80 mailles : rien', () => {
  for (const line of [undefined, '', 'Laine douce.', '22 sts x 30 rows', '30 rangs = 10 cm', '22 sts\n10 cm', gaugeNote(3.9, 6), gaugeNote(80.1, 99)]) {
    assert.equal(stitchesPer10(line), undefined, line);
  }
});

test('patron publie, francais et anglais : son echantillon devient sa note', () => {
  assert.equal(note('Gauge: 21 sts x 29 rows = 10 cm'), gaugeNote(21, 29));
  assert.equal(read(FR('Échantillon : 19 m. et 26 rangs = 10 cm'), 'fr').notes, gaugeNote(19, 26));
  assert.equal(read(FR('Échantillon : 17,5 m. et 24 rangs = 10 cm'), 'fr').notes, gaugeNote(17.5, 24));
});

test('echantillon sur 4 pouces : converti ; les centimetres, s\'ils y sont, l\'emportent', () => {
  assert.equal(note('Gauge: 18 sts x 24 rows = 4 inches'), 'Échantillon : 17,7 m. et 23,6 rangs = 10 cm.');
  assert.equal(note('Gauge: 18 sts x 24 rows = 4" / 10 cm'), gaugeNote(18, 24));
});

test('demi-maille : lue en entier', () => {
  assert.equal(note('Gauge: 16.5 sts x 23 rows = 10 cm'), 'Échantillon : 16,5 m. et 23 rangs = 10 cm.');
});

test('mailles sans rangs : note sans rangs, meme si la lecture en suppose', () => {
  const r = readProse(EN('Gauge: 24 sts = 4” / 10 cm'), 'en');
  assert.equal(r.pattern?.notes, 'Échantillon : 24 m. = 10 cm.');
  assert.ok(r.diagnostics.some((d) => d.code === 'gauge-rows'));
  assert.ok((r.rowsPer10 ?? 0) > 24);
});

/** Bandeau et mitaines, chacun avec ces mailles. */
const SET = (gauge: string): string => `Frost set\n${gauge}\n### Headband\nCast on 80 sts. Join in round.\nRnd 1: Knit.\nBind off.\n### Mitts\nCast on 40 sts. Join in round.\nRnd 1: Knit.\nBind off.\n`;
const TWO = 'Headband: 15 sts and 21 rows = 10 cm in stocking st.\nMitts: 26 sts and 35 rows = 10 cm in stocking st.';

test('un echantillon par ouvrage : une ligne pour chacun, qui le nomme', () => {
  const p = openDocument('ensemble.txt', SET(TWO), { lang: 'en' }).pattern!;
  assert.deepEqual(p.pieces.map((q) => q.name), ['Headband', 'Mitts']);
  assert.equal(p.notes, 'Échantillon (Headband) : 15 m. et 21 rangs = 10 cm.\nÉchantillon (Mitts) : 26 m. et 35 rangs = 10 cm.');
  assert.equal(read(SET(TWO), 'en', { rowsPer10: 30 }).notes, [gaugeNote(15, 30, 'Headband'), gaugeNote(26, 30, 'Mitts')].join('\n'));
  // Exporte puis rouvert
  for (const lang of ['fr', 'en'] as const) assert.equal(openDocument('copie.txt', writeText(p, lang), { lang }).pattern?.notes, p.notes, lang);
});

test('echantillons de deux points, ou d\'un ouvrage que le patron ne tricote pas : le premier, sans nom', () => {
  assert.equal(note('Cap: 20 sts and 27 rows = 10 cm in stocking st.\nMitts: 25 sts and 34 rows = 10 cm in stocking st.'), gaugeNote(20, 27));
  assert.equal(read(SET('Headband: 15 sts and 21 rows = 10 cm in stocking st.\nRibbing: 19 sts and 23 rows = 10 cm.'), 'en').notes, gaugeNote(15, 21));
  assert.equal(read(SET('Gauge: 18 sts and 25 rows = 10 cm.\nMitts: 26 sts and 35 rows = 10 cm.'), 'en').notes, [gaugeNote(18, 25), gaugeNote(26, 35, 'Mitts')].join('\n'));
});

test('note relue pour un ouvrage : la sienne, sinon celle de tous, sinon la premiere', () => {
  const [head, hand] = [gaugeNote(15, 21, 'Bonnet'), gaugeNote(26, 35, 'Moufles')];
  assert.equal(stitchesPer10(`${head}\n${hand}`, ['Moufle droite', 'Pouce']), 26);
  assert.equal(stitchesPer10(`${head}\n${hand}`, ['Bonnet']), 15);
  assert.equal(stitchesPer10(`${head}\n${hand}`, ['Echarpe']), 15);
  assert.equal(stitchesPer10(`${head}\n${gaugeNote(20, 27)}`, ['Echarpe']), 20);
  assert.equal(stitchesPer10(`${head}\n${hand}`), 15);
});

test('rangs donnes par l\'utilisateur : ils remplacent ceux de la note', () => {
  assert.equal(note('Gauge: 21 sts x 29 rows = 10 cm', { rowsPer10: 33 }), gaugeNote(21, 33));
  assert.equal(note('Gauge: 21 sts = 10 cm', { rowsPer10: 33 }), gaugeNote(21, 33));
});

test('aucun echantillon : pas de note, meme si les rangs sont donnes', () => {
  assert.equal(note('A quick project.'), undefined);
  assert.equal(note('A quick project.', { rowsPer10: 33 }), undefined);
});

test('patron lu sans titre, exporte puis rouvert : le nom du fichier fait le titre, la note reste', () => {
  const p = openDocument('echarpe.txt', EN('Gauge: 16.5 sts x 23 rows = 10 cm')).pattern!;
  assert.equal(p.title, 'echarpe');
  for (const lang of ['fr', 'en'] as const) {
    const again = openDocument('copie.txt', writeText(p, lang), { lang });
    assert.deepEqual(again.reading, [], lang);
    assert.equal(again.pattern?.title, 'echarpe', lang);
    assert.equal(again.pattern?.notes, gaugeNote(16.5, 23), lang);
  }
});
