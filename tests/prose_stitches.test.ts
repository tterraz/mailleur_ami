import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocument } from '../src/app/index.ts';
import type { PatternDocument } from '../src/app/index.ts';
import type { Item } from '../src/model/index.ts';
import { writeText } from '../src/text/index.ts';
import { asTheyAppear, unfoldRows } from '../src/text/row_tools.ts';

const errors = (d: PatternDocument): string[] => d.diagnostics.filter((x) => x.severity === 'error').map((x) => x.message);
const codes = (d: PatternDocument): string[] => d.diagnostics.map((x) => x.code);
const rows = (d: PatternDocument, i: number): Item[][] => unfoldRows(d.pattern?.pieces[i]?.rows ?? []).map((r) => r.row);

// Bonnet invente : bande a torsade, puis mailles relevees sur ses deux grands cotes
const FR = `### Points employés
POINT DE CORDE, aig. n° 5. Sur 8 m.
1er rg (endroit du travail)- 3ème rg : 2 m. envers, 4 m. endroit, 2 m. envers.
2ème rg et tous les rgs pairs : Tricoter les m. comme elles se présentent.
5ème rg : 2 m. envers, 4 m. croisées à droite (= glisser 2 m. sur 1 aig. à torsade derrière le travail, tricoter les 2 m. suivantes endroit, puis les 2 m. de l’aig. à torsade à l’endroit), 2 m. envers.
7ème rg : reprendre au 1er rg.
POINT DE GRAIN, aig. n° 8. Sur un multiple de 4 m. + 2.
1er rg (endroit du travail) et 3ème rg : Envers.
2ème rg : 1 m. envers, * 3 m. ensemble envers, 3 m. dans 1 m. (= 1 m. endroit, 1 m. envers, 1 m. endroit, sans la lâcher entre-temps) *, répéter de * à *, finir par 1 m. envers.
4ème rg : 1 m. envers, * 3 m. dans 1 m., 3 m. ensemble envers *, répéter de * à *, finir par 1 m. envers.
5ème rg : Reprendre au 1er rg.
### Echantillon
Un carré de 10 cm point de grain = 16 m. et 10 rgs.
### Réalisation
BANDE :
Monter 8 m. aig. n° 5. Tricoter point de corde.
A 20 cm (32 rgs) de hauteur totale, rabattre toutes les m.
CALOTTE :
Le long d'un grand côté de la bande, relever 26 m. avec les aig. n° 8.
Tricoter 1 rg endroit sur l’envers du travail, continuer point de grain.
A 8 cm (8 rgs) de hauteur, tricoter 3 m. envers, 10 x 2 m. ensemble envers, 3 m. envers. Tricoter 3 rgs sur les 16 m. restantes.
Au rg suivant, toutes les m. ensemble envers 2 par 2.
Tricoter 1 rg endroit sur les 8 m. restantes, puis passer un fil dans ces m., serrer et arrêter.
Le long du 2ème grand côté de la bande, relever 20 m. avec les aig. n° 5. Tricoter 2 rgs point mousse, rabattre toutes les m.
`;

const EN = `### Stitch patterns
ROPE STITCH, over 8 sts.
Rows 1 (RS) and 3: P2, k4, p2.
Row 2 and all even rows: Work the sts as they appear.
Row 5: P2, 2/2 RC, p2.
Row 7: Repeat from row 1.
GRAIN STITCH, multiple of 4 sts + 2.
Rows 1 (RS) and 3: Purl.
Row 2: P1, *p3tog, (k1, p1, k1) in same st; repeat from * to *, end with p1.
Row 4: P1, *(k1, p1, k1) in same st, p3tog; repeat from * to *, end with p1.
Row 5: Repeat from row 1.
### Gauge
16 sts and 10 rows = 10 cm.
### Band
Cast on 8 sts. Work in rope stitch.
At 20 cm (32 rows), bind off all sts.
### Crown
Pick up and knit 26 sts along one long edge of the band.
Work 1 row in garter stitch on the wrong side, continue in grain stitch.
`;

test('points definis une fois, cites par leur nom avec une hauteur', () => {
  const d = openDocument('bonnet.txt', FR);
  assert.deepEqual(errors(d), []);
  assert.deepEqual(d.fabrics.map((f) => f.live.length), [0, 8, 0]);
  const band = rows(d, 0);
  assert.deepEqual(band[4], [{ st: 'p', n: 2 }, { st: '2/2RC' }, { st: 'p', n: 2 }]);
  assert.deepEqual(band[1], [{ st: 'k', n: 2 }, { st: 'p', n: 4 }, { st: 'k', n: 2 }]);
  assert.deepEqual(band[6], band[0], 'reprise au premier rang');
  assert.equal(band.filter((r) => r.some((i) => 'st' in i && i.st === '2/2RC')).length, 5);
});

test('mailles relevees sur un grand cote nomme, hauteur comptee depuis le releve', () => {
  const d = openDocument('bonnet.txt', FR);
  const [band, crown, hem] = d.pattern?.pieces ?? [];
  assert.equal(band?.name, 'Bande');
  assert.deepEqual(crown?.start, [{ take: 'right-edge', of: 'Bande', n: 26 }]);
  assert.deepEqual(hem?.start, [{ take: 'left-edge', of: 'Bande', n: 20 }]);
  const r = rows(d, 1);
  // releve + 7 rangs = 8 ; puis diminutions, 3 rangs, 2 par 2, 1 rang
  assert.equal(r.length, 7 + 1 + 3 + 1 + 1);
  assert.deepEqual(r[7], [{ st: 'p', n: 3 }, { st: 'p2tog', n: 10 }, { st: 'p', n: 3 }]);
  assert.ok(codes(d).includes('as-appear') && codes(d).includes('picked-up'));
});

test('le meme bonnet en anglais, puis relu depuis le texte de l\'outil', () => {
  const d = openDocument('hat.txt', EN);
  assert.deepEqual(errors(d).filter((m) => !/hauteur/.test(m)), []);
  assert.ok(errors(d).some((m) => /hauteur non trouvée/.test(m)), 'hauteur de la calotte jamais donnee');
  assert.deepEqual(rows(d, 0), rows(openDocument('bonnet.txt', FR), 0));
  const fr = openDocument('bonnet.txt', FR);
  for (const lang of ['fr', 'en'] as const) {
    const again = openDocument('relu.txt', writeText({ ...(fr.pattern as NonNullable<typeof fr.pattern>), title: 'Bonnet' }, lang));
    assert.deepEqual(errors(again), []);
    assert.deepEqual(again.fabrics.map((f) => f.rows.length), fr.fabrics.map((f) => f.rows.length));
  }
});

test('ce qui manque est signale : rang de point illisible, nombre de mailles faux, hauteur absente', () => {
  assert.ok(errors(openDocument('a.txt', FR.replace('5ème rg : 2 m. envers, 4 m. croisées', '5ème rg : 2 m. envers, 4 m. zigzaguées'))).length > 0);
  assert.ok(errors(openDocument('b.txt', FR.replace('relever 26 m.', 'relever 27 m.'))).some((m) => /multiple de 4 \+ 2/.test(m)));
  assert.ok(errors(openDocument('c.txt', FR.replace('A 20 cm (32 rgs) de hauteur totale, rabattre', 'Rabattre'))).some((m) => /hauteur non trouvée/.test(m)));
  // une introduction aux rangs ecrits ensuite n'est pas une hauteur manquante
  const intro = '### Back\nCast on 10 sts.\nWork back and forth in stockinette stitch with increases on every 4th row. Work as follows:\nRow 1 (RS): Knit across.\nRow 2 (WS): Purl across.\nBind off all sts.\n';
  assert.deepEqual(errors(openDocument('d.txt', intro)), []);
});

test('mailles comme elles se presentent', () => {
  const row: Item[] = [{ st: 'k', n: 2 }, { rep: [{ st: 'p' }, { st: 'k', n: 3 }], until: 1 }, { st: 'p' }];
  assert.deepEqual(asTheyAppear(row, true), [{ st: 'k' }, { rep: [{ st: 'p', n: 3 }, { st: 'k' }], until: 2 }, { st: 'p', n: 2 }]);
  assert.deepEqual(asTheyAppear(row, false), row);
  assert.deepEqual(asTheyAppear([{ st: 'k', until: 0 }], true), [{ st: 'p', until: 0 }]);
  assert.equal(asTheyAppear([{ st: 'k', until: 0, before: 'marker' }, { st: 'p' }], true), undefined);
});
