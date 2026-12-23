import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocument } from '../src/app/index.ts';
import type { PatternDocument } from '../src/app/index.ts';
import type { Row } from '../src/model/index.ts';
import { readText, writeText } from '../src/text/index.ts';
import { slipMarkers } from '../src/text/prose_heel.ts';

const errors = (d: PatternDocument): string[] => d.diagnostics.filter((x) => x.severity === 'error').map((x) => x.message);
const live = (d: PatternDocument): number[] => d.fabrics.map((f) => f.live.length);

// Chaussettes inventees : de la jambe vers la pointe, puis de la pointe vers la jambe ; deux tailles, deux fils
const DOWN = `Weight: (Thin Weight)(Thick Weight)
Size: sizes are given for (Small, Large);
Finished sizes Small Large Foot Length 6” 8”
Gauge: 30sts (20sts) = 4”/10cm
### Leg
CO (24, 32)(32, 40) sts, join in the round. Work (1, 2)(1, 2)” of [K1, P1] ribbing, or to desired length.
### Heel Flap
Worked flat, in rows, over (12, 16)(16, 20) sts.
Row 1 (RS): [Sl1, K1] a total of (6, 8)(8, 10) times. Turn.
Row 2 (WS): Sl1, P to end. Turn.
Repeat Rows 1 and 2 (5, 7)(7, 9) more times. Repeat Row 1 one more time.
### Heel Turn
Row 1 (WS): Sl1, P(7, 9)(9, 11), P2tog, P1, turn.
Row 2 (RS): Sl1, K5, SSK, K1, turn. The flap now shapes the heel.
Row 3 (WS): Sl1, P to 1 st before gap, P2tog, P1, turn.
Row 4 (RS): Sl1, K to 1 st before gap, SSK, K1, turn.
Repeat Rows 3 & 4 (0, 1)(1, 2) more times. The final repeats will end with the decrease itself. (8, 10)(10, 12) sts remain.
Do not turn at the end.
### Gusset
Pick up and knit (6, 8)(8, 10) sts along the left edge of the heel. PM for the left side (LM).
Knit across the (12, 16)(16, 20) instep sts. PM for the right side (RM).
Pick up and knit (6, 8)(8, 10) sts along the right edge of the heel, then knit (4, 5)(5, 6) sts of the turned heel.
The beginning of round is now here. PM (BOR).
Gusset Round 1: K to 3 sts before LM, K2tog, K1, work to RM, K1, SSK, K to end. 2 sts decreased.
Gusset Round 2: K
Repeat Gusset Rounds 1 & 2 (3, 4)(4, 5) more times. (24, 32)(32, 40) sts remain.
Continue in stockinette (K) until the foot measures 1” less than desired length.
Bind off loosely.
`;

const UP = `Sizes: S (L)
Foot length: 6” 8”
Gauge: 30 sts x 40 rows = 4”
### Toe
Cast on 12 (16) sts total. [6 (8) sts on each needle].
K 1 round.
Toe Round 1: *K1, M1R, K to last st on needle, M1L, K1, rep from * once more. 4 new sts.
Toe Round 2: K all sts.
Repeat Toe Rounds 1 & 2 another 2 (3) more times. 24 (32) sts.
Continue in stockinette (K) until the sock is 2” less than the desired length of the sole.
### Heel
K 12 (16) sts. The heel is worked flat over the next 12 (16) sts:
Row 1 (RS): K9 (13), LLI, K1, turn.
Row 2 (WS): Sl1wyif, DS, P7 (11), LLIp, P1, turn.
Row 3 (RS): Slip 1 st purlwise with yarn in front, DS, K to 2 sts before last duplicated st, LLI, K1, turn.
Row 4 (WS): Slip 1 st purlwise with yarn in front, DS, P to 2 sts before last duplicated st, LLIp, P1, turn.
FOR THE LAST REPEAT OF ROW 4: Slip 1 st purlwise with yarn in front, DS, P to 2 sts before last duplicated st, LLIp, do not turn, P to end, turn.
Heel Row A (RS): Sl1, K to last 3 sts, SSK, K1, turn.
Heel Row B (WS): Sl1, P to last 3 sts, P2tog, P1, turn.
Repeat Heel Rows A & B 1 more times, then Heel Row A once more, do not turn. 11 (15) sts remain.
### Leg
Rejoin the instep sts and work in the round in stockinette (K all sts)
Work 1” in stockinette.
Bind off loosely.
`;

test('talon a rabat : piece a plat, tournant qui finit sur la diminution, reprise en rond, reperes', () => {
  for (const [size, variant, cuff, turn, ring] of [[0, 0, 24, 8, 32], [1, 0, 32, 10, 42], [0, 1, 32, 10, 42], [1, 1, 40, 12, 52]] as const) {
    const d = openDocument('x.txt', DOWN, { size, variant });
    assert.deepEqual(errors(d), [], `${size} ${variant}`);
    assert.deepEqual(d.pattern?.pieces.map((p) => [p.name, p.construction]), [['Leg', 'round'], ['Heel Flap', 'flat'], ['Gusset', 'round']]);
    assert.deepEqual([d.fabrics[0]?.live.length, d.fabrics[1]?.live.length, d.fabrics[2]?.start.length], [cuff, turn, ring]);
    // Autant de mailles sur le pied que sur la jambe avant de rabattre
    assert.equal(d.fabrics[2]?.rows.at(-2)?.count, cuff);
  }
});

test('mailles relevees sur les rangs du rabat seulement, dans l\'ordre du tour', () => {
  const d = openDocument('x.txt', DOWN, { size: 0, variant: 0 });
  assert.deepEqual(d.pattern?.pieces[2]?.start, [
    { take: 'needle', of: 'Heel Flap', n: 4, after: 4 }, { take: 'left-edge', of: 'Heel Flap', n: 6, rows: [1, 13] },
    { take: 'needle', of: 'Leg', n: 12, after: 12 }, { take: 'right-edge', of: 'Heel Flap', n: 6, rows: [1, 13] },
    { take: 'needle', of: 'Heel Flap', n: 4 }]);
  // Diminutions de part et d'autre du dessus du pied, qui garde ses 12 mailles
  const f = d.fabrics[2];
  const second = f?.rows[1]?.nodes.map((n) => f.nodes[n]?.st).filter((s) => s !== 'pm' && s !== 'sm') ?? [];
  assert.deepEqual([second.indexOf('k2tog'), second.indexOf('ssk'), second.length], [7, 7 + 1 + 1 + 12 + 1, 30]);
});

test('longueur du pied : taille du patron moins la pointe, comptee depuis le dessous du talon', () => {
  const d = openDocument('x.txt', DOWN, { size: 0, variant: 0 });
  // 6 - 1 = 5 pouces a 40 rangs pour 10 cm = 51 rangs, dont 4 du tournant ; puis le rabattage
  assert.equal(d.fabrics[2]?.rows.length, 51 - 4 + 1);
  assert.ok(d.reading.some((x) => x.code === 'foot-length' && /6”/.test(x.message)));
  const without = openDocument('x.txt', DOWN.replace(/^Finished.*\n/m, ''), { size: 0, variant: 0 });
  assert.match(errors(without).join(), /à traduire : « Continue in stockinette/);
});

test('grosseurs de fil : proposees, la premiere par defaut ; chacune a son echantillon', () => {
  const d = openDocument('x.txt', DOWN);
  assert.deepEqual([d.variants, d.variant], [['Thin', 'Thick'], 0]);
  assert.ok(d.reading.some((x) => x.code === 'variant-default'));
  const thick = openDocument('x.txt', DOWN, { size: 0, variant: 1 });
  assert.deepEqual([Math.round(d.rowsPer10 ?? 0), Math.round(thick.rowsPer10 ?? 0)], [40, 27]);
  assert.ok(!thick.reading.some((x) => x.code === 'variant-default'));
});

test('de la pointe a la jambe : aiguilles, augmentations levees, dernier rang remplace, reprise', () => {
  for (const [size, n] of [[0, 24], [1, 32]] as const) {
    const d = openDocument('x.txt', UP, { size });
    assert.deepEqual(errors(d), [], String(size));
    assert.deepEqual(d.pattern?.pieces.map((p) => p.name), ['Toe', 'Heel', 'Leg']);
    const [toe, heel, leg] = d.fabrics;
    assert.equal(toe?.live.length, n);
    // 4 augmentations, 5 diminutions
    assert.deepEqual([heel?.start.length, heel?.live.length, heel?.rows.length], [n / 2, n / 2 - 1, 9]);
    assert.equal(leg?.start.length, n - 1);
    // Les augmentations de la pointe : deux de chaque cote du marqueur
    const row = toe?.rows[1]?.nodes.map((i) => toe.nodes[i]?.st) ?? [];
    const half = row.length / 2;
    assert.deepEqual([row[1], row.slice(0, half)], ['m1r', row.slice(half)]);
  }
});

test('« turn » garde seulement sur les rangs raccourcis', () => {
  const d = openDocument('x.txt', UP, { size: 0 });
  const rows = d.pattern?.pieces[1]?.rows as Row[];
  assert.deepEqual(rows.slice(0, 4).map((r) => r.turn), [true, true, true, undefined]);
});

test('patron lu, ecrit puis relu : memes pieces, dans les deux langues', () => {
  for (const text of [DOWN, UP]) {
    const d = openDocument('x.txt', text, { size: 1, variant: 0 });
    for (const lang of ['fr', 'en'] as const) {
      const back = readText(writeText({ ...d.pattern!, title: 'Socks' }, lang), lang);
      assert.deepEqual(back.diagnostics.filter((x) => x.severity === 'error'), [], lang);
      const again = openDocument('x.txt', writeText({ ...d.pattern!, title: 'Socks' }, lang), { lang });
      assert.deepEqual(live(again), live(d), lang);
      assert.deepEqual(back.pattern?.pieces.map((p) => p.start), d.pattern?.pieces.map((p) => p.start), lang);
    }
  }
});

test('ce qui ne colle pas est signale', () => {
  const at = (a: string, b: string): string => errors(openDocument('x.txt', DOWN.replace(a, b), { size: 0, variant: 0 })).join(' | ');
  assert.match(at('Knit across the (12, 16)(16, 20) instep', 'Knit across the (11, 16)(16, 20) instep'), /11 mailles à reprendre, il en reste 12/);
  assert.match(at('Knit across the (12, 16)(16, 20) instep sts. ', ''), /non citées/);
  assert.match(at('(8, 10)(10, 12) sts remain', '(9, 10)(10, 12) sts remain'), /annonce 9 mailles, la lecture en donne 8/);
  // « K 12 sts. » sans partie a plat derriere : pas oublie
  assert.match(errors(openDocument('x.txt', UP.replace(/^The heel is.*$/m, '').replace(' The heel is worked flat over the next 12 (16) sts:', ''), { size: 0 })).join(' | '),
    /à traduire : « K 12 sts\. »/);
  assert.match(errors(openDocument('x.txt', UP.replace(' [6 (8) sts on each needle].', ''), { size: 0 })).join(' | '), /mailles par aiguille inconnues/);
});

test('« to the last n sts on the needle » hors d\'une repetition par aiguille : fin du rang', () => {
  const d = openDocument('x.txt', `Gauge: 20 sts x 28 rows = 10 cm
### Back
Cast on 12 sts.
Row 1 (RS): K1, k2tog, knit to the last 3 sts on the needle, skp, k1.
Row 2 (WS): Purl to the last st on needle, k1.
`);
  assert.deepEqual(errors(d), []);
  assert.deepEqual(d.pattern?.pieces[0]?.rows[0], { row: [{ st: 'k' }, { st: 'k2tog' }, { st: 'k', until: 3 }, { st: 'ssk' }, { st: 'k' }], side: 'RS' });
});

test('marqueur glisse la ou les points y arrivent', () => {
  const k = (until: number) => ({ st: 'k', until, before: 'marker' as const });
  assert.deepEqual(slipMarkers([k(3), { st: 'k2tog' }, { st: 'k' }, k(0), { st: 'k' }]),
    [k(3), { st: 'k2tog' }, { st: 'k' }, { st: 'sm' }, k(0), { st: 'sm' }, { st: 'k' }]);
  assert.deepEqual(slipMarkers([k(0), { st: 'sm' }, { st: 'k' }]), [k(0), { st: 'sm' }, { st: 'k' }]);
  assert.deepEqual(slipMarkers([k(1), { st: 'k2tog' }]), [k(1), { st: 'k2tog' }]);
});

test('francais : talon a plat et reprise en rond', () => {
  const d = openDocument('x.txt', `Échantillon : 20 m x 28 rangs = 10 cm
### Jambe
Montez 24 m.
Travaillez en rond comme suit :
Tour 1 : Travaillez en maille endroit
### Talon
Le talon se tricote à plat, en allers-retours, sur 12 m.
Rang 1 (endroit) : Tricotez à l'endroit
Rang 2 (envers) : Tricotez à l'envers
Répétez les rangs 1 et 2 encore 5 fois.
### Pied
Relevez 6 m le long du côté gauche du talon. Placez un marqueur (MG).
Tricotez les 12 m du dessus du pied. Placez un marqueur (MD).
Relevez 6 m le long du côté droit du talon, puis tricotez 6 m du talon.
Tour 1 : m. end. jusqu'à 3 m. avant MG, 2 m. ens. à l'end., 1 m. end., tricoter jusqu'à MD, 1 m. end., 1 surjet simple, m. end. jusqu'à la fin.
`, { lang: 'fr' });
  assert.deepEqual(errors(d), []);
  assert.deepEqual(d.pattern?.pieces.map((p) => p.name), ['Jambe', 'Talon', 'Pied']);
  assert.deepEqual([d.fabrics[2]?.start.length, d.fabrics[2]?.live.length], [36, 34]);
});
