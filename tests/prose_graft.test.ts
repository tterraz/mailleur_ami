// Grafting lu dans un patron (`prose_graft.ts`), sur des patrons inventes : quelles mailles se font face.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocument } from '../src/app/index.ts';
import type { PatternDocument } from '../src/app/index.ts';
import type { Join, SourceEdge } from '../src/model/index.ts';
import { readText, writeText } from '../src/text/index.ts';
import { folded } from '../src/text/prose_graft.ts';

const open = (text: string): PatternDocument => openDocument('t.txt', text, { pages: [], size: 0 });
const errors = (d: PatternDocument): string[] => d.diagnostics.filter((x) => x.severity === 'error').map((x) => x.message);
const left = (d: PatternDocument): string[] => (d.skipped ?? []).map((x) => x.phrase);
const said = (d: PatternDocument): string[] => d.diagnostics.filter((x) => x.code === 'seam').map((x) => x.message);
/** Mailles de l'aiguille prises par un bord, dans l'ordre du tour. */
const places = (e: SourceEdge): number[] => Array.from({ length: e.n }, (_, i) => (e.after ?? 0) + i);
/** Paires assemblees : les deux bords, face a face, vont en sens contraire. */
const pairs = (joins: readonly Join[]): string[] => joins.flatMap((j) => {
  const back = places(j.b).reverse();
  return places(j.a).map((x, i) => [x, back[i] as number].sort((p, q) => p - q).join('-'));
}).sort();

const MITTEN = (dec: string, finish: string): string => `Plain mitten
HAND
CO 24 sts. Join to work in the round.
Knit 10 rounds.
Next round: ${dec}
Next round: Knit.
${finish}
`;
const CENTRED = 'k1, ssk, k6, k2tog, k2, ssk, k6, k2tog, k1.';

test('tour plie en deux : chaque maille face a sa voisine de l\'autre cote du pli', () => {
  assert.deepEqual(pairs(folded('x', 8, 0)), ['0-7', '1-6', '2-5', '3-4']);
  // pli entre les mailles 1 et 2, et entre 5 et 6
  assert.deepEqual(pairs(folded('x', 8, 2)), ['0-3', '1-2', '4-7', '5-6']);
  assert.deepEqual(pairs(folded('x', 8, 1)), ['0-1', '2-7', '3-6', '4-5']);
});

test('haut d\'une moufle : plie entre les diminutions', () => {
  const d = open(MITTEN(CENTRED, 'Divide sts evenly on two needles.\nGraft top closed using Kitchener stitch. Weave in ends.'));
  assert.deepEqual(errors(d), []);
  assert.deepEqual(d.pattern?.joins, folded('Hand', 20, 0));
  assert.match(said(d)[0] as string, /10 et 10 mailles, pliées entre les diminutions/);
  assert.deepEqual(left(d).filter((x) => /needles|Graft/.test(x)), []);
  // diminutions decalees dans le tour : le pli les suit
  const moved = open(MITTEN('k5, k2tog, k2, ssk, k6, k2tog, k2, ssk, k1.', 'Graft remaining sts.'));
  assert.deepEqual(moved.pattern?.joins, folded('Hand', 20, 7));
});

test('pointe : pliee aux reperes, sinon au debut du tour, et dit', () => {
  const marked = open(MITTEN('k5, pm, k12, pm, k7.', 'Graft all sts together.'));
  assert.deepEqual(marked.pattern?.joins, folded('Hand', 24, 5));
  assert.match(said(marked)[0] as string, /pliées aux repères/);
  const plain = open(MITTEN('knit.', 'Graft all sts together.'));
  assert.deepEqual(plain.pattern?.joins, folded('Hand', 24, 0));
  assert.match(said(plain)[0] as string, /faute de repères/);
});

test('grafting decrit geste par geste : une seule fois, sans gestes laisses', () => {
  const d = open(MITTEN(CENTRED, `Grafting
Break yarn with a long tail and thread onto a tapestry needle. Hold the two needles parallel:
1. Insert needle into 1st st on front needle purlwise, leaving st on needle.
2. Insert needle into 1st st on rear needle knitwise.
Repeat Steps 1 and 2 until all sts are grafted together. Weave in all ends.`));
  assert.deepEqual(errors(d), []);
  assert.equal(d.pattern?.joins?.length, 1);
  assert.deepEqual(left(d).filter((x) => /needle|\d\./.test(x)), []);
  assert.ok(left(d).some((x) => /Weave in/.test(x)));
});

test('francais : pointe, ecrite puis relue dans les deux langues', () => {
  const d = open(`Moufle simple
MAIN
Monter 24 m. Joindre en rond.
Tricoter 10 tours endroit.
Tour suivant : 5 m. end., 2 m. ens. end., 2 m. end., 1 surjet simple, 6 m. end., 2 m. ens. end., 2 m. end., 1 surjet simple, 1 m. end.
Répartir les m. sur 2 aiguilles.
Fermer la pointe en greffage.
`);
  assert.deepEqual(errors(d), []);
  assert.deepEqual(d.pattern?.joins, folded('Main', 20, 7));
  assert.ok(d.pattern);
  for (const lang of ['fr', 'en'] as const) assert.deepEqual(readText(writeText(d.pattern, lang), lang).pattern?.joins, d.pattern.joins);
});

const COWL = (cast: string, last: string): string => `Lace cowl
COWL
${cast}
Row 1 (RS): Knit.
Row 2: Purl.
Rep Rows 1 and 2 five more times.
${last}
`;

test('tour de cou : la fin contre le montage provisoire', () => {
  const d = open(COWL('Using a provisional cast on, CO 20 sts.', 'Graft the live sts to the cast-on sts using Kitchener stitch.'));
  assert.deepEqual(errors(d), []);
  assert.deepEqual(d.pattern?.joins, [{ join: 'graft', a: { take: 'needle', of: 'Cowl', n: 20 }, b: { take: 'cast-on', of: 'Cowl', n: 20 } }]);
  // montage ordinaire : ses mailles sont fermees, rien n'est assemble
  const closed = open(COWL('CO 20 sts.', 'Graft the live sts to the cast-on sts.'));
  assert.equal(closed.pattern?.joins, undefined);
  assert.ok(left(closed).some((x) => /Graft/.test(x)));
});

test('rien n\'est assemble sans certitude', () => {
  const odd = open(MITTEN('k1, ssk, k to end.', 'Graft remaining sts.'));
  assert.ok(errors(odd).some((x) => /23 mailles, il en faut un nombre pair/.test(x)));
  assert.equal(odd.pattern?.joins, undefined);
  for (const phrase of ['Graft underarm sts together.', 'See our video for how to graft the remaining sts.']) {
    const d = open(MITTEN(CENTRED, phrase));
    assert.equal(d.pattern?.joins, undefined, phrase);
    assert.ok(left(d).includes(phrase));
  }
  const flat = open(COWL('CO 20 sts.', 'Graft remaining sts.'));
  assert.equal(flat.pattern?.joins, undefined);
});

test('epaules laissees en attente : grafting au lieu d\'une couture', () => {
  const d = open(`PONCHO D'ESSAI
(4 rgs) (5 rgs) (6 rgs)
Réalisation
DOS :
Monter 21 m. Tricoter 2 cm (4 rgs) point mousse.
A 5 cm (10 rgs) de hauteur totale, laisser en attente les 7 premières m., rabattre les 7 m. centrales pour l'encolure, puis laisser en attente les 7 m. restantes.
DEVANT :
Commencer comme le dos.
Encolure :
A 3 cm (6 rgs) de hauteur totale, rabattre les 3 m. centrales et continuer chaque côté séparément en rabattant côté encolure 1 fs 2 m.
Epaule :
A 5 cm (10 rgs) de hauteur totale, laisser les 7 m. restantes en attente.
FINITIONS
Grafter les épaules.
`);
  assert.deepEqual(errors(d), []);
  assert.deepEqual(d.pattern?.joins?.map((j) => [j.join, j.a.take, j.b.take, j.a.n, j.b.n]), [['graft', 'needle', 'held', 7, 7], ['graft', 'needle', 'held', 7, 7]]);
});

test('point mousse continue en point mousse, sur une hauteur comme jusqu\'aux bords', () => {
  const d = open('PULL\n(4 rgs) (5 rgs) (6 rgs)\nRéalisation\nDOS :\nMonter 21 m. Tricoter 2 cm (4 rgs) point mousse.\nA 5 cm (10 rgs) de hauteur totale, rabattre toutes les m.\nFINITIONS\n');
  const f = d.fabrics[0];
  assert.equal(f?.rows.length, 11);
  assert.ok(f?.rows.slice(0, 10).every((r) => r.nodes.every((n) => f.nodes[n]?.st === 'k')));
});
