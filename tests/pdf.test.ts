import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocument } from '../src/app/index.ts';
import { pdfPages, pdfText, paragraphs } from '../src/pdf/index.ts';
import { readProse } from '../src/text/index.ts';
import { JACKET, column, makePdf } from './pdf_maker.ts';

const bytes = (s: string): Uint8Array => new Uint8Array(Buffer.from(s, 'latin1'));
const read = async (pdf: string): Promise<string[]> => paragraphs(await pdfPages(bytes(pdf))).map((p) => (p.heading ? `# ${p.text}` : p.text));

test('paragraphes : retrait, titres, numeros de page', async () => {
  const { text, pages } = await pdfText(bytes(JACKET), 'Jacket');
  const lines = text.split('\n');
  assert.equal(lines[0], '# Jacket');
  assert.ok(lines.includes('### SMALL JACKET') && lines.includes('### Back') && lines.includes('### Sleeve'));
  assert.ok(lines.includes('Row 1 (RS): * K1, p1 *, repeat from * to * to the last st on the needle, k1.'));
  assert.ok(lines.includes('Repeat Rows 1 and 2 until the ribbing measures 4 cm [1½ inches].'));
  assert.ok(!lines.includes('1') && !lines.includes('2'));
  assert.equal(pages[lines.indexOf('### Sleeve')], 2);
  assert.equal(pages.length, lines.length - 1);
});

test('deux et trois colonnes : lues l\'une apres l\'autre, sous un titre qui les traverse', async () => {
  const col = (name: string, x: number, y = 700): ReturnType<typeof column> => column(x, y, Array.from({ length: 6 }, (_, i) => `${name}${i} some more words of text here.`), 24);
  assert.deepEqual((await read(makePdf([[{ x: 60, y: 760, text: 'A long title that runs across the whole width of this page', size: 16 }, ...col('b', 330), ...col('a', 40)]])))
    .map((s) => s.slice(0, 2)), ['A ', 'a0', 'a1', 'a2', 'a3', 'a4', 'a5', 'b0', 'b1', 'b2', 'b3', 'b4', 'b5']);
  const three = await read(makePdf([[...column(40, 760, ['Some words over the full width of the page, before the columns, as in many leaflets.', 'And again a full line of words.']),
    ...col('c', 410, 600), ...col('a', 40, 600), ...col('b', 225, 600)]]));
  assert.deepEqual(three.slice(-18).map((s) => s[0]).join(''), 'aaaaaabbbbbbcccccc');
});

test('titre ecrit deux fois ou a lettres espacees, mot coupe, phrase qui passe a la colonne suivante', async () => {
  const [title, spaced] = [{ x: 60, y: 760, text: 'THE BODY', size: 16 }, { x: 60, y: 730, text: 'S l e e v e', size: 16 }];
  const lines = (x: number, last: string, first = 'Some words of a plain paragraph here.'): ReturnType<typeof column> =>
    column(x, 690, [first, ...Array.from({ length: 5 }, () => 'More words of a plain paragraph here.'), last]);
  const read2 = await read(makePdf([[title, { ...title, x: 60.3 }, spaced, ...lines(40, 'Knit every row until the circu-'), ...lines(330, 'The end of it, circular.', 'lar piece is long and then stop here.')]]));
  assert.deepEqual(read2.slice(0, 2), ['# THE BODY', '# Sleeve']);
  assert.ok(read2.some((s) => s.includes('until the circular piece is long')), read2.join('\n'));
});

test('pieds de page repetes retires ; deux pages qui se ressemblent gardees', async () => {
  const page = (name: string): ReturnType<typeof column> => [...column(40, 700, [`${name} shoulder.`]), ...column(40, 660, ['Row 1: Knit.']),
    ...column(40, 620, [`End of the ${name}.`]), ...column(40, 30, ['(c) Somebody, all rights reserved'])];
  assert.deepEqual(await read(makePdf([page('Right'), page('Left')])),
    ['Right shoulder.', 'Row 1: Knit.', 'End of the Right.', 'Left shoulder.', 'Row 1: Knit.', 'End of the Left.']);
});

test('phrase coupee dans une parenthese par un pied de page numerote', async () => {
  const body = (y: number, text: string): { x: number; y: number; text: string } => ({ x: 50, y, text });
  const foot = (n: number): { x: number; y: number; text: string }[] => [{ x: 20, y: 20, text: n === 1 ? 'AB12 | LAST UPDATED: MAY' : 'AB12' }, { x: 450, y: 20, text: `VEST | KNIT ${n} of 2` }];
  const { text } = await pdfText(bytes(makePdf([
    [body(700, 'Bind off 3 sts at beg of next 2 rows. Work even for 4 rows and then'), body(688, 'dec 1 st each end of next row - 30 (33, 36,'), ...foot(1)],
    [body(700, '37) sts. Bind off all the stitches that are left on the needle now.'), body(688, 'Cut the yarn and weave in every end on the wrong side.'), ...foot(2)]])), 'x');
  assert.match(text, /30 \(33, 36, 37\) sts\. Bind off/);
  assert.doesNotMatch(text, /VEST|AB12/);
});

test('pied « page 2 », et liste de tailles coupee entre « 0 » et « (4, 5) »', async () => {
  const body = (y: number, text: string): { x: number; y: number; text: string } => ({ x: 50, y, text });
  const { text } = await pdfText(bytes(makePdf([1, 2].map((n) => [body(700, `Knit the ${n === 1 ? 'front' : 'back'} in stockinette stitch, then work even for a total of 0`),
    body(688, `(4, 5) rows. Bind off all the ${n === 1 ? 'front' : 'back'} stitches that are left on the needle.`), body(20, `VEST page ${n}`)]))), 'x');
  assert.equal(text.match(/total of 0 \(4, 5\) rows\./g)?.length, 2);
  assert.doesNotMatch(text, /VEST/);
});

test('grands titres d\'une colonne a la hauteur des lignes de l\'autre : les colonnes ne se melent pas', async () => {
  const lines = (name: string, n: number, x: number, y: number, more: string): ReturnType<typeof column> => column(x, y, Array.from({ length: n }, (_, i) => `${name} ${i} ${more}`), 24);
  const all = await read(makePdf([[{ x: 310, y: 653, text: 'Big sleeve', size: 32 }, { x: 310, y: 617, text: 'Cuffs', size: 32 },
    ...lines('right', 10, 310, 580, 'some more words of text.'), ...lines('left', 12, 40, 700, 'some more words of a longer line of text, up to it a.')]]));
  const names = (name: string, n: number): string[] => Array.from({ length: n }, (_, i) => `${name} ${i}`);
  assert.deepEqual(all.map((s) => s.split(' ').slice(0, 2).join(' ')), [...names('left', 12), '# Big', '# Cuffs', ...names('right', 10)]);
});

test('titres a lettres espacees : leurs mots retrouves dans le sommaire, sur une ligne ou deux', async () => {
  const contents = column(40, 700, ['The left sleeve ........ 2', 'Body ........ 3', 'From cuff to elbow ........ 4'], 24);
  const page = (...titles: string[]): ReturnType<typeof column> => [...titles.map((text, i) => ({ x: 60, y: 760 - 24 * i, text, size: 18 })),
    ...column(40, 680, ['Some words of a plain paragraph here.', 'More words of a plain paragraph here.', 'The last words of it are written here.'])];
  const heads = (await read(makePdf([contents, page('T h e l e f t s l e e v e'), page('B o d y'), page('F r o m c u f f', 't o e l b o w')]))).filter((s) => s.startsWith('#'));
  assert.deepEqual(heads, ['# The left sleeve', '# Body', '# From cuff to elbow']);
});

test('fleches, traits et comptes sans point : un paragraphe chacun', async () => {
  const lines = ['Work 3 repeats of rows 1 and 2 as they are written below this line:', '-->Row 1 (RS): Knit all the stitches that are on the needle, then turn', '-->Row 2 (WS): purl',
    '--------------------', 'Then knit across the whole row until there are no more than 24 sts', 'Purl one row over all of them, without any other change, and turn.'];
  assert.deepEqual(await read(makePdf([column(40, 700, lines, 12)])), lines);
});

test('pied de page a une hauteur differente sur chaque page ; valeurs par taille coupees par un changement de page', async () => {
  const foot = 'Somebody and the others, a yarn shop by the sea';
  const page = (i: number, text: string[]): ReturnType<typeof column> => [...column(40, 700, text), ...column(40, 30 + 9 * i, [`${foot} ${i}`])];
  const all = await read(makePdf([page(1, ['Continue in the round for (10;12) [14;16]']), page(2, ['{18;20} rounds, then bind off all the stitches.']), page(3, ['The end of the pattern.'])]));
  assert.deepEqual(all, ['Continue in the round for (10;12) [14;16] {18;20} rounds, then bind off all the stitches.', 'The end of the pattern.']);
});

test('PDF sans texte, ou qui n\'en est pas un : refuse', async () => {
  await assert.rejects(pdfText(bytes(makePdf([[]])), 'x'), /aucun texte/);
  await assert.rejects(pdfText(bytes('%PDF-1.4 rien'), 'x'));
});

test('gilet entier : pieces, longueurs en rangs, tri des phrases', async () => {
  const { text, pages } = await pdfText(bytes(JACKET), 'Jacket');
  for (const [size, sts, rows, sleeve] of [[0, 21, 60, 30], [1, 25, 66, 32], [3, 33, 78, 36]] as const) {
    const doc = openDocument('jacket.pdf', text, { pages, size });
    assert.deepEqual(doc.sizes, ['S', 'M', 'L', 'XL']);
    assert.deepEqual(doc.fabrics.map((f) => [f.piece, f.construction, f.start.length, f.rows.length, f.live.length, f.complete]),
      [['Back', 'flat', sts, rows + 1, 0, true], ['Sleeve', 'round', sleeve, 31, 0, true]]);
    assert.deepEqual(doc.fabrics.flatMap((f) => f.diagnostics), []);
    assert.deepEqual(doc.reading.filter((d) => d.severity === 'error').map((d) => d.message),
      ['à traduire : « Work 2 sts together in a random place of the back. »']);
    assert.deepEqual(doc.reading.filter((d) => d.severity === 'warning').map((d) => d.code), ['measure-rows', 'measure-rows', 'picked-up', 'measure-rows']);
    const left = (doc.skipped ?? []).map((s) => s.phrase);
    assert.ok(left.some((l) => l.startsWith('Wrap your left shoe')) && left.some((l) => l.startsWith('k2tog: knit')));
    assert.ok(!left.some((l) => /^(Row|Round|Cast|Pick|Bind|Continue)/.test(l)), left.join('\n'));
  }
  assert.equal(openDocument('jacket.pdf', text, { pages, size: 0, rowsPer10: 40 }).fabrics[0]?.rows.length, 81);
});

const errors = (text: string, lang: 'fr' | 'en' = 'en', opts = {}): string[] => readProse(text, lang, opts).diagnostics
  .filter((d) => d.severity === 'error' && d.code !== 'missing-title').map((d) => d.code);

test('compte annonce faux, echantillon absent, longueur inconnue : signales, jamais devines', () => {
  assert.deepEqual(errors('Cast on 20 sts.\nPurl across 1 row. There are now a total of 22 sts on the needle.'), ['count-check']);
  assert.deepEqual(errors('Cast on 20 sts.\nRow 1: Knit.\nRepeat Row 1 until work measures 10 cm.'), ['gauge-missing', 'measure']);
  assert.deepEqual(errors('Gauge: 20 sts x 30 rows = 10 cm\nCast on 20 sts.\nRow 1: Knit.\nRepeat Row 1 until work measures 2 cm less than the total desired length.'), ['measure']);
});

test('echantillon en pouces, sans hauteur de rang : suppose et signale', () => {
  const r = readProse('Gauge: 32sts = 4"\nCO 40 sts and join in the round.\nWork [K1, P1] ribbing for 1".', 'en');
  assert.deepEqual(r.diagnostics.map((d) => d.code), ['gauge-rows', 'measure-rows', 'missing-title']);
  assert.equal(Math.round(r.rowsPer10 ?? 0), 42);
});

test('echantillon sans longueur, a cote de la grosseur des aiguilles : 10 cm supposes', () => {
  const { rowsPer10, diagnostics } = readProse('Worked on 4 mm needles, with 20 sts and 27 rows in stockinette stitch.\nCast on 8 sts.\nRow 1: Knit.\n', 'en');
  assert.equal(rowsPer10, 27);
  assert.deepEqual(diagnostics.map((d) => d.code).filter((c) => c.startsWith('gauge')), ['gauge-rows']);
});

test('cotes a plat : chaque maille suit celle d\'en dessous, quel que soit le reste', () => {
  for (const [sts, rib] of [[20, 'k2, p2'], [21, 'k2, p2'], [23, 'k2, p2'], [15, 'k1, p1'], [17, 'k3, p2']] as const) {
    const doc = openDocument('x.txt', `Gauge: 20 sts x 30 rows = 10 cm\nCast on ${sts} sts.\nWork 2 cm in rib (${rib}).\n`);
    const f = doc.fabrics[0];
    assert.ok(f?.complete && f.rows.length === 6 && f.live.length === sts, `${sts} ${rib}`);
    const front = (r: number): string[] => {
      const row = f.rows[r];
      const seen = (row?.nodes ?? []).map((n) => ((f.nodes[n]?.st === 'k') === (row?.side === 'RS') ? 'k' : 'p'));
      return row?.side === 'RS' ? seen : seen.reverse();
    };
    for (let r = 1; r < 6; r++) assert.deepEqual(front(r), front(0), `${sts} ${rib}, rang ${r + 1}`);
  }
});

test('francais : memes regles', () => {
  const text = `Échantillon : 20 m x 30 rangs = 10 x 10 cm en jersey sur aiguilles de 4 mm
### DOS
Montez 21 m avec l’aiguille circulaire de 4 mm (80 cm).
Rang 1 (endroit) : *1 m end, 1 m env*, rép. de * à * jusqu’à la dernière m, 1 m end
Rang 2 (envers) : *1 m env, 1 m end*, rép. de * à * jusqu’à la dernière m, 1 m env
Répétez les rangs 1 et 2 jusqu’à ce que les côtes mesurent 4 cm.
Continuez en jersey jusqu’à ce que le travail mesure 20 cm.
Cassez le fil et laissez les mailles en attente.
### Manche
Relevez, du côté endroit et avec l'aiguille circulaire de 4 mm (60 ou 80 cm), 30 m le long de l’emmanchure.
Travaillez 1 rang en maille envers.
`;
  assert.deepEqual(errors(text, 'fr'), []);
  const doc = openDocument('x.txt', text);
  assert.deepEqual([doc.lang, ...doc.fabrics.map((f) => [f.piece, f.start.length, f.rows.length, f.rows[0]?.side, f.complete])],
    ['fr', ['Dos', 21, 60, 'RS', true], ['Manche', 30, 1, 'WS', true]]);
});
