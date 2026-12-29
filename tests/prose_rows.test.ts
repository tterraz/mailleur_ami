import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocument } from '../src/app/index.ts';
import type { PatternDocument } from '../src/app/index.ts';
import { knitPattern } from '../src/model/index.ts';
import type { Pattern, Row } from '../src/model/index.ts';
import { readProse, readText, writeText } from '../src/text/index.ts';
import { firstStitches, foldRows, merged, unfoldRows } from '../src/text/row_tools.ts';

const errors = (d: PatternDocument): string[] => d.diagnostics.filter((x) => x.severity === 'error').map((x) => x.message);
const codes = (d: PatternDocument): string[] => d.reading.map((x) => x.code);

test('debut d\'un rang : points coupes a la bonne maille, sinon rien', () => {
  const row = [{ st: 'sl', n: 2 }, { st: 'pm' }, { st: 'k', until: 0 }];
  assert.deepEqual(firstStitches(row, 1), [{ st: 'sl' }]);
  assert.deepEqual(firstStitches(row, 5), [{ st: 'sl', n: 2 }, { st: 'pm' }, { st: 'k', n: 3 }]);
  assert.deepEqual(firstStitches([{ rep: [{ st: 'k' }, { st: 'p' }], until: 0 }], 3), [{ st: 'k' }, { st: 'p' }, { st: 'k' }]);
  assert.equal(firstStitches([{ st: 'k2tog', until: 0 }], 3), undefined);
  assert.equal(firstStitches([{ st: 'k', n: 2 }], 3), undefined);
  assert.deepEqual(merged([{ st: 'k', n: 2 }, { st: 'k' }, { st: 'p' }, { st: 'p', until: 0 }]), [{ st: 'k', n: 3 }, { st: 'p' }, { st: 'p', until: 0 }]);
});

test('repetitions retrouvees : memes rangs une fois deplies', () => {
  const row = (c: string): Row => ({ row: [{ st: 'k', n: c.charCodeAt(0) }] });
  for (const s of ['', 'a', 'ababab', 'ababcababcab', 'aaabaaab', 'abcabdabcabd', 'xaaaaay']) {
    const rows = [...s].map(row);
    assert.deepEqual(unfoldRows(foldRows(rows)), rows, s);
  }
  assert.equal(foldRows([...'ababcababc'].map(row)).length, 1);
});

test('mailles reprises de l\'aiguille : leurs marqueurs suivent, pas ceux des bords', () => {
  const p = (start: object[]): Pattern => ({ format: 'mailleur-ami', version: 1, title: 't', pieces: [
    { name: 'a', construction: 'flat', castOn: { n: 10 }, rows: [{ row: [{ st: 'pm' }, { st: 'k', n: 4 }, { st: 'pm' }, { st: 'k', until: 0 }] }] },
    { name: 'b', construction: 'flat', start, rows: [{ row: [{ st: 'k', until: 0, before: 'marker' }, { st: 'sm' }, { st: 'p', until: 0 }] }] }] } as Pattern);
  const knits = (start: object[]): number => {
    const f = knitPattern(p(start))[1];
    assert.deepEqual(f?.diagnostics, []);
    return f?.nodes.filter((n) => n.row === 1 && n.st === 'k').length ?? -1;
  };
  assert.equal(knits([{ take: 'needle', of: 'a', n: 10 }]), 4);
  assert.equal(knits([{ take: 'new', n: 3 }, { take: 'needle', of: 'a', n: 9, after: 1 }]), 6);
});

const VEST = `Sizes: S (M) L (XL)
Gauge: 20 sts x 20 rows = 10 cm
### Back
Cast on 20 (22) 24 (26) sts.
Row 1 (RS): K9 (10) 11 (12), place marker, knit to end of row.
Row 2 (WS): Purl across.
Break the yarn and let the sts rest.
### Left front
Cast on 8 (9) 10 (11) sts.
Row 1 (RS): Knit across.
Row 2 (WS): Purl across.
Break the yarn and let the sts rest.
### Right front
Cast on 7 (8) 9 (10) sts.
Row 1 (RS): Knit across.
Row 2 (WS): Purl across.
### Body
Row 1 (RS): Knit across the left front, place marker, cast on 2 new sts using a loop, continue across the back sts and knit to marker, slip marker, k2tog, knit to end of row, place marker, cast on 2 new sts using a loop, knit across the right front. There are now a total of 38 (42) 46 (50) sts on the needle.
Row 2 (WS): Purl across.
Work Rows 1 and 2 of nothing.
`.replace('Work Rows 1 and 2 of nothing.\n', '');

test('rang qui reunit des pieces : depart sur leurs mailles, dans l\'ordre, marqueur du dos repris', () => {
  for (const [size, n] of [[0, 38], [1, 42], [3, 50]] as const) {
    const d = openDocument('x.txt', VEST, { size });
    assert.deepEqual(errors(d), []);
    assert.ok(codes(d).includes('joined'));
    const body = d.fabrics[3];
    assert.deepEqual([body?.piece, body?.rows.map((r) => r.count), body?.complete], ['Body', [n, n], true]);
    assert.deepEqual(d.pattern?.pieces[3]?.start?.map((s) => 'of' in s && s.of), ['Left front', 'Back', 'Right front']);
    const dec = body?.nodes.find((x) => x.st === 'k2tog');
    const origins = dec?.inputs.map((i) => body?.loops[i]?.origin);
    // Le marqueur du dos est apres 9 (10, 12) mailles : la diminution prend les deux suivantes
    const back = d.fabrics[0]?.live ?? [];
    const at = 9 + size;
    assert.deepEqual(origins, [{ piece: 0, loop: back[at] }, { piece: 0, loop: back[at + 1] }]);
  }
});

test('le patron ecrit d\'un corps reuni se relit a l\'identique, dans les deux langues', () => {
  const d = openDocument('x.txt', VEST, { size: 0 });
  assert.ok(d.pattern);
  for (const lang of ['fr', 'en'] as const) {
    const back = readText(writeText({ ...d.pattern, title: 'Gilet' }, lang), lang);
    assert.deepEqual(back.diagnostics.filter((x) => x.severity === 'error'), []);
    assert.deepEqual(back.pattern?.pieces[3]?.rows, d.pattern.pieces[3]?.rows, lang);
    assert.deepEqual(back.pattern?.pieces[3]?.start, d.pattern.pieces[3]?.start, lang);
  }
});

test('rang envers qui reunit : ordre inverse sur l\'aiguille', () => {
  const d = openDocument('x.txt', `### One
Cast on 5 sts.
Row 1 (WS): Purl across.
Break the yarn.
### Two
Cast on 7 sts.
Row 1 (WS): Purl across.
### Both
Row 1 (WS): Purl across the one sts, purl across the two sts.
`);
  assert.deepEqual(errors(d), []);
  assert.deepEqual(d.pattern?.pieces[2]?.start, [{ take: 'needle', of: 'Two', n: 7 }, { take: 'needle', of: 'One', n: 5 }]);
  assert.equal(d.pattern?.pieces[2]?.firstSide, 'WS');
});

test('piece citee inconnue : rang a traduire, rien de reuni a moitie', () => {
  const d = openDocument('x.txt', VEST.replace('across the right front', 'across the left hood'), { size: 0 });
  assert.ok(!codes(d).includes('joined'));
  assert.ok(codes(d).includes('unparsed-row') && codes(d).includes('resumed'));
});

test('francais : pieces reunies, compte entre parentheses, une maille de moins au hasard', () => {
  const d = openDocument('x.txt', `Échantillon : 20 m x 20 rangs = 10 cm
### Dos
Montez 20 m.
Rang 1 (endroit) : Tricotez à l'endroit
Rang 2 (envers) : Tricotez à l'envers
Cassez le fil et laissez les mailles en attente.
### Devant gauche
Montez 8 m.
Rang 1 (endroit) : Tricotez à l'endroit
Rang 2 (envers) : Tricotez à l'envers
### Corps
Rang 1 (endroit) : M end les mailles du devant gauche, montez 2 m, m end les mailles du dos (= 30 m)
Rang 2 (envers) : Tricotez à l'envers
Rang 3 (endroit) : Tricotez à l'endroit
Rang 4 (envers) : Tricotez à l'envers
Répétez les rangs 3 et 4 jusqu’à ce que le travail mesure 6 cm. Au dernier rang envers, une maille de moins : 2 m ensemble, au hasard (= 29 m).
`, { lang: 'fr' });
  assert.deepEqual(errors(d), []);
  // 6 cm = 12 rangs depuis le montage du dos : 2 du dos, 10 du corps
  assert.deepEqual(d.fabrics[2]?.rows.map((r) => r.count), [...Array(9).fill(30), 29]);
  assert.ok(codes(d).includes('placed'));
});

const sleeve = (more: string): string => `Gauge: 20 sts x 20 rows = 10 cm
### Sleeve
Cast on 30 sts.
Work in the round as follows:
Round 1: Slip 2 sts purlwise with yarn in back, k to end.
Round 2: Knit across.
Work Rounds 1 and 2 until sleeve measures 15 cm, and at the same time decrease on every ${more}
`;

test('« en meme temps » : diminutions aux bons rangs, debut du rang ordinaire garde', () => {
  const d = openDocument('x.txt', sleeve('7th round a total of 4 times as follows: work 3 sts according to pattern, k2tog, k to last 3 sts, skp, k1. There are now 22 sts.'));
  assert.deepEqual(errors(d), []);
  const f = d.fabrics[0];
  const less = f?.rows.filter((r, i) => r.count < (f.rows[i - 1]?.count ?? 30)).map((r) => r.number);
  assert.deepEqual([f?.rows.length, less, f?.live.length], [30, [7, 14, 21, 28], 22]);
  const starts = f?.rows.map((r) => f.nodes[r.nodes[0] as number]?.st);
  assert.deepEqual(starts, Array.from({ length: 30 }, (_, i) => (i % 2 === 0 ? 'sl-wyib' : 'k')));
});

test('« en meme temps » impossible a tenir, ou incompris : signale', () => {
  assert.match(errors(openDocument('x.txt', sleeve('10th round a total of 4 times as follows: k2tog, knit to the last 2 sts of the round, skp.')))[0] ?? '',
    /4 rangs modifiés demandés.* 3 seulement/);
  assert.ok(codes(openDocument('x.txt', sleeve('10th round a total of 2 times as follows: frob gently, knit to the end.'))).includes('meanwhile'));
});

test('francais : « en meme temps », diminutions placees par rapport aux bords', () => {
  const d = openDocument('x.txt', `Échantillon : 20 m x 20 rangs = 10 cm
### Manches
Montez 30 m.
Travaillez en rond comme suit :
Tour 1 : Glissez 2 m comme à l’envers, fil tenu à l’arrière, m end jusqu’à la fin
Tour 2 : Tricotez à l'endroit
Répétez les tours 1 et 2 jusqu’à ce que la manche mesure 15 cm, et en même temps, diminuez tous les 7 tours 4 fois, comme suit : 2 m ens après les 3 premières m du tour et sjs avant la dernière m du tour (= 22 m).
`, { lang: 'fr' });
  assert.deepEqual(errors(d), []);
  const f = d.fabrics[0];
  assert.deepEqual([f?.rows.length, f?.live.length], [30, 22]);
  const row = f?.rows[6]?.nodes.map((n) => f.nodes[n]?.st) ?? [];
  assert.deepEqual([row.indexOf('k2tog'), row.length - 1 - row.indexOf('ssk')], [3, 1]);
});

test('« commencer par un rang endroit » : les rangs qui suivent sont lus, le cote compare', () => {
  const read = (body: string, lang: 'en' | 'fr' = 'en') => {
    const r = readProse(lang === 'en' ? `# T\n\n### Gauge\n\n20 sts and 28 rows = 10 cm\n\n### Back\n\nCast on 11 sts.\n\n${body}\n\nBind off all sts.\n`
      : `# T\n\n### Échantillon\n\n20 m. et 28 rgs = 10 cm\n\n### Dos\n\nMonter 11 m.\n\n${body}\n\nRabattre toutes les m.\n`, lang);
    assert.deepEqual(r.diagnostics.filter((d) => d.severity === 'error'), []);
    return { rows: knitPattern(r.pattern!)[0]?.rows.length, first: r.pattern?.pieces[0]?.firstSide, said: r.diagnostics.some((d) => d.code === 'first-side') };
  };
  // le rabattage fait un rang de plus
  assert.deepEqual(read('Beg with a RS row, work 6 rows in St st.'), { rows: 7, first: undefined, said: false });
  assert.deepEqual(read('Beg with a P row, work 5 rows in St st.'), { rows: 6, first: 'WS', said: false });
  assert.deepEqual(read('Work 6 rows in St st.\n\nBeg with a WS row, work 4 rows in St st.'), { rows: 11, first: undefined, said: true });
  assert.equal(read('En commençant par un rang endroit, tricoter 6 rangs en jersey endroit.', 'fr').rows, 7);
});
