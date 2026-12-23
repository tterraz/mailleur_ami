// Construction d'un vetement publie (`prose_shape.ts`), mise en forme des rangs (`prose_line.ts`) et tailles
// (`prose_sizes.ts`), sur des patrons inventes : les mailles sont tricotees, pas seulement les comptes.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocument } from '../src/app/index.ts';
import type { PatternDocument } from '../src/app/index.ts';
import type { Fabric } from '../src/model/index.ts';
import { rowLine, sentences } from '../src/text/prose_line.ts';
import { countedSizes, decimals, onlySizes, pickInGroups, pickWays, statedSizes } from '../src/text/prose_sizes.ts';

const errors = (d: PatternDocument): string[] => d.diagnostics.filter((x) => x.severity === 'error').map((x) => x.message);
const codes = (d: PatternDocument): string[] => d.reading.map((x) => x.code);
const fabric = (d: PatternDocument, name: string): Fabric => {
  const f = d.fabrics.find((x) => x.piece === name);
  assert.ok(f, `${name} parmi ${d.fabrics.map((x) => x.piece).join(', ')}`);
  return f;
};
const counts = (f: Fabric): number[] => f.rows.map((r) => r.count);
/** Points d'un rang, dans l'ordre ou ils sont tricotes. */
const points = (f: Fabric, n: number): string => (f.rows[n - 1]?.nodes ?? []).map((i) => f.nodes[i]?.st).join(' ');

// Pull de haut en bas, points separes par des « . », lignes de tailles sans titre « Sizes: … »
const TOP_DOWN = `To fit chest XS/S (M-L-2/3XL)
Materials:
Some yarn, 3 (3-4-4) balls
Gauge: 20 sts x 30 rows = 10 cm
Notes:
• Worked from neck edge down.
With larger needle, cast on 20 (22-24-26) sts. 1st row:(RS). K2. PM. K4. PM. K8 (10-12-14). PM. K4. PM. K2.
2nd and alt rows: Purl.
3rd row: Knit to first marker. *M1. SM. K4. SM. M1.** K to next marker. Rep from * to ** once more. K to end of row. 24 (26-28-30) sts. 5th row: As 3rd row. 28 (30-32-34) sts.
6th row: (WS). Cast on 4 sts (center front). Join to beg working in rnds. 32 (34-36-38) sts.
1st rnd: Knit.
2nd rnd: K to next marker. *M1. SM. K4. SM. M1.** K to next marker. Rep from * to ** once. K to end of rnd. 36 (38-40-42) sts.
Rep last 2 rnds, inc 4 sts every other rnd 1 (2-2-1) time(s) more. 40 (46-48-46) sts.
Sizes 2/3XL only: 1st rnd: Knit.
2nd rnd: (K to next marker. M1. SM. K4. SM) twice. K to end of rnd. (48) sts.
All sizes: Next rnd: Knit to next marker. Remove marker. Slip next 4 sts onto scrap yarn (removing marker). Cast on 2 sts. Knit to next marker. Remove marker. Slip next 4 sts onto scrap yarn (removing marker). Cast on 2 sts. Knit to end of rnd. 36 (42-44-44) sts.
BODY
Knit even in rnds until Body from sleeve divide measures 4 cm.
Next rnd: *P1. K1tbl. Rep from * around.
Rep last rnd (P1. K1tbl) ribbing 2 times more. Cast off in pat.
SLEEVES
Slip 4 sts from scrap yarn onto double-pointed needles. Pick up and knit 2 sts along armhole divide. PM between the 2 picked up sts. Arrange sts on 3 needles and work in rnds. 6 sts.
Knit 3 rnds even.
Next rnd: K2tog. Knit to last 2 sts. ssk. 4 sts.
Cast off.
`;

test('pull de haut en bas : rangs a points, rangs alternes, passage en rond, manches en attente', () => {
  const d = openDocument('pull.txt', TOP_DOWN);
  assert.deepEqual(d.sizes, ['XS/S', 'M', 'L', '2/3XL']);
  assert.deepEqual(errors(d), []);
  const [yoke, body, sleeve] = [d.fabrics[0] as Fabric, d.fabrics[1] as Fabric, fabric(d, 'Sleeves')];
  assert.deepEqual(counts(yoke), [20, 20, 24, 24, 28]);
  assert.deepEqual([2, 4].map((n) => new Set(points(yoke, n).split(' '))), [new Set(['p']), new Set(['p'])]);
  assert.equal(points(yoke, 3), 'k k m1l k k k k m1l k k k k k k k k m1l k k k k m1l k k');
  // 28 mailles et 4 montees ; 2 fois 4 augmentations ; 8 mailles en attente, 4 montees
  assert.equal(body.start.length, 32);
  assert.deepEqual(counts(body).slice(0, 5), [32, 36, 36, 40, 36]);
  // 4 cm depuis la separation, ce rang-la compris : 12 rangs ; puis 3 rangs de cotes
  assert.equal(body.rows.filter((r) => r.count === 36).length, 2 + 12 + 3);
  assert.match(points(body, body.rows.length - 1), /^p ktbl p ktbl/);
  assert.deepEqual([sleeve.start.length, ...counts(sleeve)], [6, 6, 6, 6, 4, 0]);
  // le debut du tour est entre les deux mailles relevees
  const held = new Set(body.nodes.filter((n) => n.st === 'hold').flatMap((n) => n.inputs));
  assert.deepEqual(sleeve.start.map((l) => held.has(sleeve.loops[l]?.origin?.loop ?? -1)), [false, true, true, true, true, false]);
  assert.ok(['joined', 'held'].every((c) => codes(d).includes(c)));
});

test('passage reserve a une taille : lu dans celle-la seulement', () => {
  const [medium, large] = [1, 3].map((size) => openDocument('pull.txt', TOP_DOWN, { size })) as [PatternDocument, PatternDocument];
  assert.deepEqual([errors(medium), errors(large)], [[], []]);
  assert.deepEqual(counts(medium.fabrics[1] as Fabric).slice(0, 7), [34, 38, 38, 42, 42, 46, 42]);
  assert.deepEqual(counts(large.fabrics[1] as Fabric).slice(0, 7), [38, 42, 42, 46, 46, 48, 44]);
});

test('compte faux dans le patron : signale, pas corrige en silence', () => {
  const d = openDocument('pull.txt', TOP_DOWN.replace('to end of rnd. 36 (42-44-44)', 'to end of rnd. 38 (42-44-44)'));
  assert.ok(errors(d).some((m) => /38 mailles/.test(m)), errors(d).join('\n'));
});

test('tour qui passe son debut : arrete a sa fin ; un compte faux est montre comme tel', () => {
  const past = (n: number): PatternDocument =>
    openDocument('pull.txt', TOP_DOWN.replace('Cast on 2 sts. Knit to end of rnd. 36 (42-44-44)', `Cast on 2 sts. K20. ${n} (42-44-44)`));
  assert.deepEqual(errors(past(36)), []);
  assert.ok(past(36).reading.some((x) => /« k20 » passe le début du tour/.test(x.message)));
  assert.match(errors(past(34)).join('\n'), /annonce 34 mailles, le calcul en donne 36/);
});

// Pull de bas en haut : corps en rond, deux manches, reunion par les nombres du tour
const BOTTOM_UP = `### TAILLES
S (M) L.
Échantillon : 20 m x 30 rangs = 10 cm
CORPS (DEVANT ET DOS)
Commencez par monter 24 (28) 32 mailles (m) sur une aiguille circulaire.
Placez un marqueur (pm) au début du tour. Réalisez des côtes 1/1 : 1 m end, 1 m env. Tricotez 4 (4) 6 tours. Poursuivez en point jersey jusqu’à ce que le corps du pull mesure 4 cm.
Tour suivant : rabattez 2 m de chaque côté du corps = 20 (24) 28 m.
MANCHES
Montez 10 m. Placez un marqueur de maille (pm) au début du tour.
Réalisez des côtes 1/1 : 1 m end, 1 m env. Tricotez 3 tours. Poursuivez ensuite en point jersey et réalisez 2 augmentations (aug), réparties uniformément sur le tour suivant.
Continuez à tricoter en point jersey en réalisant 2 aug tous les 4 tr. Continuez à réaliser des aug 1 (2) 3 fois = 14 (16) 18 m en tout.
Tricotez 1 tr. Rabattez 1 m avant le marqueur de maille et 1 m après. Procédez de la même manière pour la deuxième manche.
ASSEMBLAGE DES MANCHES ET DU CORPS Glissez l’ensemble des mailles sur l’aiguille circulaire et tricotez comme suit : 1 m end, pm, 10 (12) 14 m end (manche gauche), pm, 1 m end, pm, 10 (12) 14 m end (devant), pm, 1 m end, pm, 10 (12) 14 m end (manche droite), pm, 1 m end, pm, 10 (12) 14 m end (dos), pm (= 1 tr complet).
Tricotez 2 tours en côtes 1/1.
Rabattez toutes les mailles.
`;

test('pull de bas en haut : emmanchures, augmentations regulieres, corps et manches reunis', () => {
  for (const [size, body, sleeve, total] of [[0, 24, 12, 44], [2, 32, 16, 60]] as const) {
    const d = openDocument('pull.txt', BOTTOM_UP, { size });
    assert.deepEqual(d.sizes, ['S', 'M', 'L']);
    assert.deepEqual(errors(d), []);
    const f = fabric(d, 'Corps (devant et dos)');
    assert.equal(f.start.length, body);
    assert.deepEqual([f.construction, f.rows.length, f.rows[f.rows.length - 1]?.count], ['round', 13, body - 4]);
    // rabattues au debut du tour et a sa moitie
    const off = points(f, 13).split(' ').flatMap((st, i) => (st === 'bo' ? [i] : []));
    assert.deepEqual(off, [0, 1, body / 2, body / 2 + 1]);
    const arms = ['Manches', 'Manches (2)'].map((n) => fabric(d, n));
    assert.deepEqual(arms.map((x) => x.live.length), [sleeve, sleeve]);
    const yoke = d.fabrics[3] as Fabric;
    assert.equal(yoke.start.length, total);
    // une maille de manche de chaque cote de chaque manche, le corps en deux moities
    const from = yoke.start.map((l) => yoke.loops[l]?.origin?.piece);
    const runs = from.filter((x, i) => x !== from[i - 1]).map((x) => [x, 0] as [typeof x, number]);
    let at = -1;
    from.forEach((x, i) => { if (x !== from[i - 1]) at++; (runs[at] as [typeof x, number])[1]++; });
    assert.deepEqual(runs.map((r) => r[1]), [sleeve, (body - 4) / 2, sleeve, (body - 4) / 2]);
  }
});

test('reunion dont les nombres ne tombent pas juste, instructions non lues : erreurs', () => {
  const wrong = openDocument('pull.txt', BOTTOM_UP.replace('10 (12) 14 m end (devant)', '11 (12) 14 m end (devant)'));
  assert.ok(errors(wrong).some((m) => /ne correspondent pas aux 20 mailles du corps/.test(m)), errors(wrong).join('\n'));
  const open = openDocument('pull.txt', BOTTOM_UP.replace('Tricotez 2 tours en côtes 1/1.', 'Finissez en côtes 1/1 jusqu’à la hauteur voulue. Réalisez ces diminutions jusqu’à ce qu’il reste 20 m.'));
  assert.equal(errors(open).filter((m) => /à traduire/.test(m)).length, 2, errors(open).join('\n'));
});

test('point annonce : introduit des rangs ecrits, sert au nombre de rangs qui suit, ou reste a traduire', () => {
  const cast = '### Back\nCast on 10 sts.\nContinue in garter stitch.\n';
  assert.deepEqual(errors(openDocument('a.txt', `${cast}Row 1: Knit.\nRow 2: Knit.\nBind off all sts.\n`)), []);
  const used = openDocument('b.txt', `${cast}Work 4 rows.\nBind off all sts.\n`);
  assert.deepEqual([errors(used), counts(fabric(used, 'Back'))], [[], [10, 10, 10, 10, 0]]);
  assert.ok(errors(openDocument('c.txt', `${cast}### Front\nCast on 10 sts.\nRow 1: Knit.\nBind off all sts.\n`)).some((m) => /Continue in garter stitch/.test(m)));
});

test('derniers rangs repetes : fois, nombre de mailles, longueur et cote du dernier rang', () => {
  const read = (last: string): Fabric => {
    const d = openDocument('a.txt', `Gauge: 20 sts x 30 rows = 10 cm\n### Piece\nCast on 6 sts.\nRow 1 (RS): K1, m1, knit to last st, m1, k1.\nRow 2 (WS): Purl.\n${last}\n`);
    assert.deepEqual(errors(d), [], last);
    return fabric(d, 'Piece');
  };
  assert.deepEqual(counts(read('Rep last 2 rows 2 times more.')), [8, 8, 10, 10, 12, 12]);
  assert.deepEqual(counts(read('Rep last 2 rows until there are 14 sts.')), [8, 8, 10, 10, 12, 12, 14, 14]);
  assert.equal(read('Rep last 2 rows until piece measures 3 cm, end with WS row.').rows.length, 10);
  assert.ok(errors(openDocument('a.txt', '### Piece\nCast on 6 sts.\nRow 1: K1, m1, knit to last st, m1, k1.\nRow 2: Purl.\nRep last 2 rows until there are 13 sts.\n')).some((m) => /13 mailles/.test(m)));
});

test('augmentations et diminutions de chaque cote, en deux temps', () => {
  const d = openDocument('a.txt', '### Sleeve\nCast on 10 sts.\nRow 1 (RS): Knit.\nRow 2 (WS): Purl.\nInc 1 st each side every 4th row 2 times, then every 2nd row 1 time.\n');
  assert.deepEqual(errors(d), []);
  const f = fabric(d, 'Sleeve');
  // sur l'endroit : 4 puis 4 puis 2 rangs plus loin que le rang 1
  assert.deepEqual(f.rows.filter((r, i) => r.count !== (f.rows[i - 1]?.count ?? 10)).map((r) => [r.number % 2, r.count]), [[1, 12], [1, 14], [1, 16]]);
  assert.ok(codes(d).includes('shaping'));
  const fr = openDocument('a.txt', '### Manche\nMonter 12 m.\nRang 1 (end.) : m. end. jusqu\'à la fin.\nRang 2 (env.) : m. env. jusqu\'à la fin.\nDiminuer de 1 m de chaque côté tous les 4 rangs 2 fois.\n');
  assert.deepEqual(errors(fr), []);
  assert.equal(fr.fabrics[0]?.live.length, 8);
});

test('rang : en-tetes, rangs alternes, doubles asterisques', () => {
  assert.deepEqual(rowLine('2nd and alt rows: Purl.', 'en').alternate, { parity: 0, word: 'row', text: 'Purl.' });
  assert.equal(rowLine('1st row:(RS). K1. PM. K2.', 'en').text, 'Row 1 (RS): K1, PM, K2.');
  assert.equal(rowLine('Row 5, cable cross row: P1, k2.', 'en').text.replace(/\s+/g, ' ').replace(' :', ':'), 'Row 5: P1, k2.');
  assert.match(rowLine('2nd rnd: *K1. P1.** K3. Rep from * twice more, then from * to ** once. K2.', 'en').text, /\[K1, P1, K3\] 3 times, K1, P1/);
  assert.equal(rowLine('Row 7: As Row 5. 60 sts.', 'en').count, 60);
  assert.equal(rowLine('Next rnd: SM, K3, P3; rep from *.', 'en').star, true);
  assert.deepEqual(sentences('Rep last rnd (K1. P1) ribbing twice more. Cast off.'), ['Rep last rnd (K1. P1) ribbing twice more.', 'Cast off.']);
});

test('tailles : nommees ou comptees, valeurs en plusieurs groupes, passages reserves', () => {
  assert.deepEqual(statedSizes(['Pull', 'S (M) L.'])?.labels, ['S', 'M', 'L']);
  assert.deepEqual(statedSizes(['In sizes: (XS;S) [M;L] {XL}'])?.labels, ['XS', 'S', 'M', 'L', 'XL']);
  assert.equal(statedSizes(['A simple pull (see page 2)']), undefined);
  assert.equal(countedSizes('12 (14) 16 m, 20 (22) 24 m, 4 (4) 6 tours'), 3);
  assert.equal(countedSizes('Knit 12 (see below). Row 1 (RS)'), undefined);
  assert.equal(pickInGroups('cast on (67;69) [65;67] {71} sts', 5, 3), 'cast on 67 sts');
  assert.equal(pickWays('inc 1 (dec 2, inc 0) sts', 3, 1), 'dec 2 sts');
  // « inc 0 » : le rang se tricote quand meme, les rangs suivants restent du bon cote
  const zero = openDocument('p.txt', `Scarf
Sizes: S (M)
Instructions:
CO 20 (22) sts.
Row 1 (RS): Knit.
P next WS row, inc 2 (inc 0) sts evenly—22 (22) sts.
Next row (RS): K.
BO.
`, { size: 1 });
  assert.deepEqual(errors(zero), []);
  assert.deepEqual(zero.fabrics[0]?.rows.map((r) => r.side), ['RS', 'WS', 'RS', 'WS']);
  assert.equal(points(zero.fabrics[0] as Fabric, 2), Array(22).fill('p').join(' '));
  assert.equal(decimals('8½ cm, ¾ in'), '8.5 cm, 0.75 in');
  assert.deepEqual(onlySizes('Sizes M and L only: Knit.', ['S', 'M', 'L']), { sizes: [1, 2], rest: 'Knit.' });
  assert.equal(onlySizes('Sizes M and Q only: Knit.', ['S', 'M', 'L']), undefined);
});
