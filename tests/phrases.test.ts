import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDocument, reopen } from '../src/app/index.ts';
import { PHRASE_EXAMPLES, findPhrase, readPhrases, readProse, writePhrases } from '../src/text/index.ts';
import type { Phrase } from '../src/text/index.ts';

const en = (source: string, text: string): Phrase => ({ lang: 'en', source, text });

test('phrase reconnue mot pour mot, casse, espaces et apostrophes a part', () => {
  const p = { lang: 'fr' as const, source: 'Faites 3 m d’un  coup', text: '3 m. end.' };
  assert.deepEqual(findPhrase([p], 'fr', 'faites 3 m d\'un coup'), { phrase: p, text: '3 m. end.', changed: [], unused: [] });
  assert.equal(findPhrase([p], 'en', p.source), undefined);
  assert.equal(findPhrase([p], 'fr', 'Faites 3 m de deux coups'), undefined);
});

test('autres nombres : la traduction suit, les abreviations restent, le reste est signale', () => {
  const p = en('Dec 2 sts over 34 sts, 7 times', 'k2tog, k30, k34, k 2');
  const m = findPhrase([p], 'en', 'Dec 4 sts over 36 sts, 8 times');
  assert.equal(m?.text, 'k2tog, k30, k36, k 4');
  assert.deepEqual(m?.changed, ['2 → 4', '34 → 36']);
  assert.deepEqual(m?.unused, ['8']);
});

test('un nombre devenu deux nombres differents : pas de traduction devinee', () => {
  const p = en('Work 5 sts, turn, work 5 sts', 'k5, turn');
  assert.equal(findPhrase([p], 'en', 'Work 6 sts, turn, work 6 sts')?.text, 'k6, turn');
  assert.equal(findPhrase([p], 'en', 'Work 6 sts, turn, work 7 sts'), undefined);
});

test('la phrase exacte passe avant une phrase aux autres nombres ; sinon la plus recente', () => {
  const [a, b] = [en('Do 5 sts', 'k5'), en('Do 6 sts', 'p6')];
  assert.equal(findPhrase([a, b], 'en', 'Do 5 sts')?.text, 'k5');
  assert.equal(findPhrase([a, b], 'en', 'Do 7 sts')?.text, 'p7');
});

test('fichier de traductions : relu a l\'identique, autre fichier refuse, entrees fausses ecartees', () => {
  const all = [en('a 1', 'k1\nk2'), en('b', '')];
  assert.deepEqual(readPhrases(writePhrases(all)), all);
  for (const s of ['', '[1]', 'null', '{"format": "autre", "phrases": []}']) assert.equal(readPhrases(s), undefined);
  assert.deepEqual(readPhrases('{"format": "mailleur-ami-traductions", "phrases": [null, 3, {"lang": "de", "source": "a", "text": "b"}]}'), []);
});

test('exemples montres dans la fenetre : lus sans remarque', () => {
  for (const lang of ['fr', 'en'] as const) {
    const source = lang === 'fr' ? 'Faites tout le reste.' : 'Do all the rest.';
    const start = lang === 'fr' ? 'Mailles et aiguilles : voir ci-dessus.\n' : 'Yarn and needles: see above.\n';
    const r = readProse(`${start}${source}\n`, lang, { phrases: [{ lang, source, text: PHRASE_EXAMPLES[lang].join('\n') }] });
    assert.deepEqual(r.diagnostics.filter((d) => d.code !== 'missing-title').map((d) => d.message), [], lang);
    const doc = openDocument('x.txt', `${start}${source}\n`, { lang, phrases: [{ lang, source, text: PHRASE_EXAMPLES[lang].join('\n') }] });
    assert.deepEqual(doc.fabrics.map((f) => [f.start.length, f.rows.length, f.complete]), [[34, 13, true]], lang);
  }
});

const TEXT = `Sizes: S (M) L (XL)
Cast on 20 (22) 24 (26) sts.
Row 1 (RS): Knit.
Row 2 (WS): Purl.
Decrease 2 (2) 3 (3) sts over the next row somehow. Work the thing twice.
Row 4 (WS): Purl.
Bind off.
`;
const HARD = 'Decrease 2 sts over the next row somehow.';

test('patron : phrase signalee, traduite, reprise dans une autre taille', () => {
  const plain = openDocument('x.txt', TEXT, { size: 0 });
  assert.deepEqual(plain.reading.filter((d) => d.severity === 'error').map((d) => d.phrase), [HARD]);
  const phrases = [en(HARD, 'Row 3 (RS): *k2tog; rep from * 2 times, k to end.')];
  const doc = reopen(plain, { phrases });
  assert.deepEqual(doc.diagnostics.filter((d) => d.severity === 'error'), []);
  assert.deepEqual(doc.translated, [{ line: 5, phrase: HARD, text: phrases[0]?.text, from: HARD }]);
  assert.deepEqual(doc.fabrics[0]?.rows.slice(0, 4).map((r) => r.count), [20, 20, 18, 18]);
  const same = reopen(doc, { phrases, size: 1 });
  assert.ok(!same.reading.some((d) => d.code === 'translated'));
  assert.equal(same.fabrics[0]?.rows[3]?.count, 20);
  const large = reopen(doc, { phrases, size: 2 });
  assert.match(large.reading.find((d) => d.code === 'translated')?.message ?? '', /2 → 3/);
  assert.equal(large.fabrics[0]?.rows[3]?.count, 21);
});

test('traduction vide : phrase laissee de cote ; incomprise : erreur sur la phrase d\'origine', () => {
  const ignored = openDocument('x.txt', TEXT, { size: 0, phrases: [en(HARD, '')] });
  assert.deepEqual(ignored.reading.filter((d) => d.severity === 'error'), []);
  for (const text of ['frob the knob', 'Row 3 (RS): frob 3, k to end.', 'Row 3 (RS): k to end.\nThen be happy.']) {
    const r = openDocument('x.txt', TEXT, { size: 0, phrases: [en(HARD, text)] }).reading.filter((d) => d.severity === 'error');
    assert.ok(r.length > 0 && r.every((d) => d.phrase === HARD && d.message.startsWith('traduction : ')), text);
  }
});

test('une phrase laissee de cote se traduit aussi, meme avant le montage ou dans une section sans tricot', () => {
  const text = 'The band begins with 12 sts.\n### Notes\nThe band is 1 row high.\n';
  const phrases = [en('The band begins with 12 sts.', 'Cast on 12 sts.'), en('The band is 1 row high.', 'Row 1 (RS): k to end.')];
  assert.equal(openDocument('x.txt', text).skipped?.length, 2);
  const doc = openDocument('x.txt', text, { phrases });
  assert.deepEqual([doc.skipped, doc.fabrics.map((f) => [f.start.length, f.rows.length])], [[], [[12, 1]]]);
});

test('relire garde l\'echantillon donne, le nom et l\'avertissement d\'un echantillon suppose', () => {
  const doc = openDocument('a.b.txt', 'Gauge: 20 sts = 10 cm\nCast on 20 sts.\nWork 4 cm in stockinette stitch.\n');
  assert.ok(reopen(doc, {}).reading.some((d) => d.code === 'gauge-rows'));
  const given = reopen(reopen(doc, { rowsPer10: 50 }), {});
  assert.deepEqual([given.name, given.gauge, given.fabrics[0]?.rows.length], ['a.b', 50, 20]);
});

test('echantillon juste sous son titre : le chiffre ne continue pas le titre', () => {
  const d = openDocument('t.txt', `### Écharpe\n### Échantillon\n14 m. et 20 rangs = 10 cm.\n### Dos\nMonter 20 m.\nTricoter 10 cm en jersey endroit.\n`, { pages: [], size: 0 });
  assert.deepEqual(d.diagnostics.filter((x) => x.severity === 'error').map((x) => x.message), []);
  assert.equal(d.fabrics[0]?.rows.length, 20);
});
