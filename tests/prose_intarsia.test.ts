// Intarsia dans un patron publie : la technique que dit le patron, et un dessin en couleurs pose sur une partie des mailles.
// Patrons inventes.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { knitPattern } from '../src/model/index.ts';
import type { Fabric } from '../src/model/index.ts';
import { itemsText, readProse } from '../src/text/index.ts';
import type { Lang, TextResult } from '../src/text/index.ts';
import { saidTechniques } from '../src/text/technique.ts';

const said = (s: string, lang: Lang): string => [...saidTechniques(s, lang)].join(' ');
const errors = (r: TextResult): string[] => r.diagnostics.filter((d) => d.severity === 'error').map((d) => d.message);
const codes = (r: TextResult): string[] => r.diagnostics.map((d) => d.code);

test('technique dite par une phrase, nommee ou decrite', () => {
  for (const s of ['Work the heart in intarsia.', 'Use a separate ball of yarn for each block of color.', 'Wind small bobbins, one for each separate area of colour.',
    'Do not carry yarn across the back of the work.', 'This is not Fair Isle: use the intarsia method.']) assert.equal(said(s, 'en'), 'intarsia', s);
  for (const s of ['Work in Fair Isle, stranding the yarn loosely across the WS.', 'Work chart in stranded knitting, not intarsia.', 'Carry the yarn not in use loosely behind.']) assert.equal(said(s, 'en'), 'stranded', s);
  for (const s of ['Shape each side of the neck with separate balls.', 'Twist yarns at each color change.', '2 balls of each colour']) assert.equal(said(s, 'en'), '', s);
  for (const s of ['Jacquard intarsia : suivre la grille.', 'Prendre 1 peloton par motif et croiser les fils.', 'Utiliser une pelote séparée pour chaque plage de couleur.',
    'Ne pas faire passer les fils derrière le travail.']) assert.equal(said(s, 'fr'), 'intarsia', s);
  for (const s of ['Jacquard norvégien : tisser les fils sur l\'envers.', 'Laisser des fils flottants, au lieu de l\'intarsia.']) assert.equal(said(s, 'fr'), 'stranded', s);
  for (const s of ['Bien croiser les fils à chaque changement de coloris.', 'Tricoter avec 2 pelotes pour ne pas couper les fils.', '1 pelote par coloris', 'Suivre la grille de jacquard.']) assert.equal(said(s, 'fr'), '', s);
});

/** Losange de 5 mailles sur 4 rangs, tel que la lecture du PDF l'ecrit. */
const CHART = {
  en: `### Chart colours: C1 #f0e8d0, C2 #b02020

### Drawn chart: Diamond Chart

Row 1 (RS): k2 in C1, k1 in C2, k2 in C1.

Row 2 (WS): p1 in C1, p4 in C2.

Row 3 (RS): k5 in C2.

Row 4 (WS): p2 in C1, p1 in C2, p2 in C1.
`,
  fr: `### Couleurs des diagrammes : C1 #f0e8d0, C2 #b02020

### Diagramme dessiné : Diagramme losange

Rang 1 : 2 m. end. en C1, 1 m. end. en C2, 2 m. end. en C1.

Rang 2 : 1 m. env. en C1, 4 m. env. en C2.

Rang 3 : 5 m. end. en C2.

Rang 4 : 2 m. env. en C1, 1 m. env. en C2, 2 m. env. en C1.
`,
};
const en = (body: string, notes = 'Work the diamond in intarsia. Twist yarns at each color change.'): TextResult => readProse(`# Diamond\n\n### Materials\n\n2 skeins Cream (MC)\n\n1 skein Red (CC)\n\n### Gauge\n
20 sts and 28 rows = 10 cm\n\n### Notes\n\n${notes}\n\n### Back\n\nWith MC, cast on 11 sts.\n\n${body}\n\nBind off all sts.\n\n${CHART.en}`, 'en');
const fr = (body: string): TextResult => readProse(`# Losange\n\n### Fournitures\n\n2 pelotes écru (A)\n\n1 pelote rouge (B)\n\n### Échantillon\n\n20 m. et 28 rgs = 10 cm\n\n### Points employés\n
Jacquard intarsia : prendre 1 peloton par motif et croiser les fils à chaque changement de coloris.\n\n### Dos\n\nAvec A, monter 11 m.\n\n${body}\n\nRabattre toutes les m.\n\n${CHART.fr}`, 'fr');
/** Mailles du second fil, rang par rang, vues de l'endroit. */
function seen(r: TextResult, ink: string): string[] {
  assert.deepEqual(errors(r), []);
  const f = knitPattern(r.pattern!)[0] as Fabric;
  assert.deepEqual(f.diagnostics.filter((d) => d.severity === 'error'), []);
  return f.rows.slice(0, 4).map((x) => {
    const line = x.nodes.map((id) => (f.loops[f.nodes[id]?.outputs[0] ?? -1]?.yarn === ink ? 'x' : '.'));
    return (x.side === 'RS' ? line.reverse() : line).join('');
  });
}
const PICTURE = ['.....x.....', '....xxxx...', '...xxxxx...', '.....x.....'];

test('dessin sur une partie des mailles : au milieu, entre des mailles unies, puis « until »', () => {
  for (const body of ['Work Rows 1-4 of Diamond Chart over center 5 sts.', 'Work rows 1 to 4 of chart, centering chart.',
    'Next row (RS): With MC k3, work Row 1 of Diamond Chart over next 5 sts, with MC k3.\n\nCont in this way until all 4 rows of Diamond Chart have been worked.',
    'Row 1 (RS): K3, work Row 1 of Diamond Chart over next 5 sts, knit to end.\n\nRow 2: P3, work Row 2 of chart over next 5 sts, purl to end.\n\nCont in St st, working chart as established, until 4 rows of chart are complete.']) {
    const r = en(body);
    assert.deepEqual(seen(r, 'CC'), PICTURE, body);
    assert.equal(r.pattern?.pieces[0]?.intarsia, true);
    assert.equal(r.pattern?.pieces[0]?.yarn, 'MC');
  }
  for (const body of ['Continuer en jacquard en suivant le diagramme sur les 5 m. centrales.', 'Tricoter les rangs 1 à 4 de la grille sur les 5 m. centrales.',
    'Rang 1 : 3 m. end. en A, tricoter le rang 1 du diagramme losange sur les 5 m. suivantes, 3 m. end. en A.\n\nContinuer ainsi jusqu\'à ce que les 4 rangs du diagramme soient terminés.']) {
    const r = fr(body);
    assert.deepEqual(seen(r, 'B'), PICTURE, body);
    assert.equal(r.pattern?.pieces[0]?.intarsia, true);
  }
});

test('dessin hors du milieu : sa place est gardee sur l\'endroit comme sur l\'envers', () => {
  const r = en('Row 1 (RS): K1, work Row 1 of Diamond Chart over next 5 sts, k5.\n\nCont in this way until 4 rows of chart are complete.');
  assert.deepEqual(seen(r, 'CC'), PICTURE.map((x) => `..${x.slice(0, -2)}`));
});

test('dessin qui ne tient pas : dit, jamais pose ailleurs', () => {
  assert.equal(errors(en('Work Rows 1-4 of Diamond Chart over center 6 sts.')).length, 1);
  assert.equal(errors(en('Work Rows 1-9 of Diamond Chart over center 5 sts.')).length, 1);
  assert.equal(errors(en('Next row (RS): K11.\n\nWork Rows 1-4 of Diamond Chart over center 5 sts.')).length, 1); // le rang 1 du dessin est un rang endroit
  assert.equal(errors(en('Next row (RS): K2tog, k9.\n\nWork Rows 1-4 of Diamond Chart over center 5 sts.')).length, 1); // 10 mailles : pas de milieu
});

test('rangs ecrits : le fil apres ses mailles, sans mot de liaison ; le fil de tout un rang n\'y est pas pris', () => {
  const r = en('Row 1: K3 MC, k5 CC, k3 MC.\n\nRow 2: With MC p3, with CC p5, with MC p3.');
  assert.deepEqual(errors(r), []);
  assert.deepEqual(r.pattern?.pieces[0]?.rows.slice(0, 2).map((b) => ('row' in b ? itemsText(b.row, 'en') : '')), ['k3 in MC, k5 in CC, k3 in MC', 'p3 in MC, p5 in CC, p3 in MC']);
  assert.equal(r.pattern?.pieces[0]?.intarsia, true);
  const whole = en('Row 1: With CC k3, p5, k3.');
  assert.deepEqual([errors(whole), whole.pattern?.pieces[0]?.intarsia], [[], undefined]); // des rayures : une seule couleur par rang
  const [b] = whole.pattern?.pieces[0]?.rows ?? [];
  assert.equal(b && 'yarn' in b ? b.yarn : undefined, 'CC');
});

test('technique : la section d\'une piece passe avant les notes ; les deux a la fois restent en jacquard, et c\'est dit', () => {
  const rows = 'Row 1: K3 MC, k5 CC, k3 MC.';
  assert.equal(en(rows, 'Work in Fair Isle, stranding yarns loosely across the WS.').pattern?.pieces[0]?.intarsia, undefined);
  assert.equal(en(rows, 'Two colors are used.').pattern?.pieces[0]?.intarsia, undefined);
  const both = en(rows, 'The yoke is Fair Isle, the heart is worked in intarsia.');
  assert.deepEqual([both.pattern?.pieces[0]?.intarsia, codes(both).includes('colour-technique')], [undefined, true]);
  const own = en(`${rows}\n\nWork the heart in intarsia.`, 'The hat is worked in Fair Isle.');
  assert.deepEqual([own.pattern?.pieces[0]?.intarsia, codes(own).includes('colour-technique')], [true, false]);
  assert.ok(!en(rows).skipped?.some((x) => /intarsia/.test(x.phrase)));
});
