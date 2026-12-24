// Notation francaise de Knitting Fever (`noro.ts`), sur un pull raglan d'essai aux nombres inventes.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocument } from '../src/app/index.ts';
import type { PatternDocument } from '../src/app/index.ts';
import { isNoro, noroText } from '../src/text/noro.ts';

const SWEATER = `### Pull d'essai
### Tailles
Small (Medium).
### Échantillon
14 m et 20 rangs = 10 cm en Jersey Endroit.
### Dos
Avec les aig les plus grandes, monter 40 (44) m.
Rang 1 (end) 1 Env, *2 end, 2 env; rép de * jusqu’aux dern 3 m, 2 end, 1 env.
Rang 2 1 End, *2 env, 2 end; rép de * jusqu’aux dern 3 m, 2 env, 1 end.
Rép dern 2 rangs encore 1x, dim 0 (2) m, en dern rang—40 (42) m.
Tric en Jersey Endroit jusqu’à ce que la pièce mesure 10 cm, finir à l’env de l’ouv.
### Emmanchures Raglan
Rab 3 m aux débuts des pro 2 rangs—34 (36) m.
Tric 2 rangs.
Dim rang (end) 2 End, glglEnd, end jusqu’aux dern 4 m, 2 ensend, 2 end.
Rép dim-rang chaque 4ème rang encore 2 (1) x, après à chaque 2ème rang encore 4 (6) x—20 m.
Tric 1 rang, puis rabattre.
### Devant
Tric comme pour le dos jusqu’à l’emmanchure.
### Emmanchures Raglan
Rab 3 m aux débuts des pro 2 rangs—34 (36) m.
Tric 2 rangs.
Dim rang (end) 2 End, glglEnd, end jusqu’aux dern 4 m, 2 ensend, 2 end —2 m diminuées.
Rép dim-rang chaque 4ème rang encore 2 (1) x, après à chaque 2ème rang encore 0 (2) x—28 m. Tric 1 rang. Marquer les 8 m-centrales.
### Encolure
Pro rang (end) 1 End, glglEnd, end jusqu’aux m-centrales marquées, joindre 2ème pelote du fil et rab les 8 m-centrales, end jusqu’aux dern 3 m, 2 ens-end, 1 end—9 m-restantes à chaque côté.
Tric les 2 côtés au même moment, dim 1 m à chaque côté encolure à chaque rang 3 x, après à chaque 2ème rang 1x, au même moment, dim 1 m à chaque côté raglan à chaque 2ème rang encore 3 x—2 m-restantes à chaque côté.
Rabattre les m-restantes à chaque côté.
### Manches
Monter 24 m. Tric 4 rangs en Jersey Endroit.
Augm rang (end) 2 End, Augm1, end jusqu’aux dern 2 m, Augm1, 2 end.
Rép Augm-Rang chaque 4ème rang encore 2 x en plus—30 m.
### Raglan
Rab 3 m aux débuts des pro 2 rangs—24 m.
Tric 2 rangs.
Dim rang (end) 2 End, glglEnd, end jusqu’aux dern 4 m, 2 ensend, 2 end —2 m diminuées.
Rép dim rang chaque 4ème rang encore 2 x, après chaque 2ème rang encore 4 x—10 m. Tric 1 rang. Rabattre.
### Finitions
Coudre les raglans des manches dans les emmanchures raglans. Fermer les côtés et les manches.
`;

const open = (text: string, size = 0): PatternDocument => openDocument('t.txt', text, { pages: [], size });
const errors = (d: PatternDocument): string[] => d.diagnostics.filter((x) => x.severity === 'error').map((x) => x.message);

test('la notation est reconnue a ses abreviations ; un autre patron francais n\'est pas touche', () => {
  assert.equal(isNoro(SWEATER), true);
  assert.equal(isNoro('Monter 20 m.\nRang 1 (end) : 1 m. end., *2 m. env., 2 m. end.*'), false);
});

test('tailles et rangs abreges, ramenes aux tournures lues', () => {
  assert.match(noroText('Rab 4 (4: 5) m aux débuts des pro 2 rangs—48 (54: 60) m.'), /^Rabattre 4 \(4-5\) m au début des 2 rangs suivants/);
  assert.match(noroText('Dim rang (end) 1 End, glglEnd, end jusqu’aux dern 3 m, 2 ensend, 1 end.'), /^Rang suivant \(endroit\) : 1 m\. end\., 1 surjet simple, m\. end\. .*2 m\. ens\. end\./);
});

test('raglan entier : comptes, encolure en deux cotes, chaque raglan cousu', () => {
  for (const [size, cast, body] of [[0, 40, 40], [1, 44, 42]] as const) {
    const d = open(SWEATER, size);
    assert.deepEqual(errors(d), []);
    const back = d.fabrics.find((f) => f.piece === 'Dos');
    assert.equal(back?.start.length, cast);
    assert.equal(back?.rows[3]?.nodes.length, body);
    assert.ok(d.fabrics.every((f) => f.complete || f.live.length > 0));
    // le dos finit par 20 mailles rabattues, une manche par 10
    const last = (piece: string): number | undefined => d.fabrics.find((f) => f.piece === piece)?.rows.at(-1)?.nodes.length;
    assert.equal(last('Dos'), 20);
    assert.equal(last('Manches') ?? last('Manche'), 10);
    const joined = new Set((d.pattern?.joins ?? []).flatMap((j) => [j.a.of, j.b.of]));
    assert.ok(['Dos', 'Manches'].every((x) => joined.has(x)), [...joined].join(', '));
    assert.deepEqual((d.skipped ?? []).filter((x) => /raglan|côtés/i.test(x.phrase)), []);
  }
});

test('centre rabattu trop large : les mailles marquees, si elles donnent le compte annonce', () => {
  const text = (off: number, marked = 8): string => SWEATER.replace('rab les 8 m-centrales', `rab les ${off} m-centrales`).replace('Marquer les 8 m', `Marquer les ${marked} m`);
  const d = open(text(10));
  assert.deepEqual(errors(d), []);
  assert.deepEqual(d.reading.filter((x) => x.code === 'center').map((x) => x.severity), ['warning']);
  const shape = (x: PatternDocument): number[][] => x.fabrics.map((f) => f.rows.map((r) => r.count));
  assert.deepEqual(shape(d), shape(open(SWEATER)));
  // rien ne le justifie : le texte est garde et le compte signale
  const kept = open(text(10, 10));
  assert.ok(errors(kept).some((x) => /annonce 9 mailles de chaque côté/.test(x)));
  assert.ok(!kept.reading.some((x) => x.code === 'center'));
});

test('compte faux dans le patron : signale, pas arrange', () => {
  assert.ok(errors(open(SWEATER.replace('—20 m.', '—22 m.'))).some((x) => /annonce 22 mailles/.test(x)));
});
