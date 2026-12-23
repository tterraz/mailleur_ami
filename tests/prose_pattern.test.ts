// Motif forme par ses premiers rangs, suite jusqu'a une longueur, rang en partie dans le motif, passage entre etoiles repris,
// pouce, piece cousue en anneau, echantillon propre a un ouvrage. Patrons inventes.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDocument } from '../src/app/index.ts';
import type { PatternDocument as Opened } from '../src/app/index.ts';
import { readStitch } from '../src/text/index.ts';
import { unfoldRows } from '../src/text/row_tools.ts';

const open = (text: string): Opened => openDocument('patron.pdf', text, { pages: [1] });
const errors = (d: Opened): string[] => d.diagnostics.filter((x) => x.severity === 'error').map((x) => x.message);
const said = (d: Opened): string => d.diagnostics.map((x) => x.message).join('\n');
const rows = (d: Opened, name: string) => unfoldRows(d.pattern?.pieces.find((p) => p.name === name)?.rows ?? []);
const yarns = (d: Opened, name: string): string => {
  const main = d.pattern?.pieces.find((p) => p.name === name)?.yarn ?? '-';
  return rows(d, name).map((r) => r.yarn ?? main).join('');
};
const live = (d: Opened, name: string): number | undefined => d.fabrics[d.pattern?.pieces.findIndex((p) => p.name === name) ?? -1]?.live.length;

const RING = {
  en: `Gauge: 20 sts and 30 rows = 10 cm
### Headband
With A and size U.S. 7 (4.5 mm) needles, cast on 18 sts.
Foundation row: (WS). Purl.
1st row: (RS). Sl1P. (K2. C5B. P1) twice. K1.
2nd and alt rows: Sl1K. (K1. P7) twice. K1.
3rd row: Sl1P. (K7. P1) twice. K1.
4th row: As 2nd row. These 4 rows form Little Rope Pat.
Cont in pat until work from beg measures 10 cm, ending with a WS row. Break A.
With B, work even in pat until piece measures 15 cm, ending with a 2nd row of pat. Bind off all sts.
Seam cast-on and bound-off edges together.`,
  fr: `Échantillon : 20 m. et 30 rangs = 10 cm
### Bandeau
Avec A, monter 18 m.
Rang de base (envers) : m. env.
Rang 1 (endroit) : 1 m. glissée, [2 m. end., tors. 3/2 d., 1 m. env.] 2 fois, 1 m. end.
Rang 2 : 1 m. glissée, [1 m. end., 7 m. env.] 2 fois, 1 m. end.
Rang 3 : 1 m. glissée, [7 m. end., 1 m. env.] 2 fois, 1 m. end.
Rang 4 : 1 m. glissée, [1 m. end., 7 m. env.] 2 fois, 1 m. end.
Ces 4 rangs forment le motif de cordes.
Continuer en motif jusqu'à 10 cm de hauteur totale, en terminant par un rang envers.
Avec B, continuer en motif jusqu'à 15 cm de hauteur totale, en terminant par un 2e rang du motif.
Rabattre toutes les mailles.
Coudre le montage aux mailles rabattues.`,
};

for (const [lang, name] of [['en', 'Headband'], ['fr', 'Bandeau']] as const) {
  test(`motif forme par ses rangs, continue jusqu'a une longueur, puis cousu en anneau (${lang})`, () => {
    const d = open(RING[lang]);
    assert.deepEqual(errors(d), []);
    const [piece] = d.pattern?.pieces ?? [];
    assert.deepEqual([piece?.name, piece?.castOn?.n, piece?.firstSide], [name, 18, 'WS']);
    const all = rows(d, name);
    // 30 rangs, un de plus pour finir sur l'envers ; 45, puis deux de plus pour le 2e rang du motif ; rabattage
    assert.equal(all.length, 31 + 16 + 1);
    assert.match(yarns(d, name), /^A{31}B{17}$/);
    const twist = all.flatMap((r, i) => (JSON.stringify(r.row).includes('3/2RC') ? [i + 1] : []));
    assert.deepEqual(twist, [2, 6, 10, 14, 18, 22, 26, 30, 34, 38, 42, 46]);
    assert.deepEqual(d.pattern?.joins, [{ join: 'sew', a: { take: 'top-edge', of: name, n: 18 }, b: { take: 'bottom-edge', of: name, n: 18 } }]);
  });
}

const HANDS = {
  en: `Gauge: 20 sts and 20 rows = 10 cm
Rope Panel (worked over 8 sts).
1st rnd: P1. C6F. P1. 2nd rnd: P1. K6. P1. These 2 rnds form Rope Panel.
### Right mitt
**With set of double-pointed needles and A, cast on 20 sts. Divide sts onto 3 needles.
1st rnd: *K1. P1. Rep from * around.
Next rnd: Knit. 20 sts.**
1st rnd: Work 1st row of Rope Panel across 8 sts. K12.
2nd rnd: Work row 2 of Rope Panel over next 8 sts, k to end.
Keeping cont of pat, work 2 rnds more. Break A.
1st rnd: With B, Pat across 8 sts. (Kfb) twice. K10. 22 sts.
2nd and alt rnds: Work in pat.
3rd rnd: Work in pat over next 8 sts, kfb, k2, kfb, k to end. 24 sts.
5th rnd: Pat across 8 sts. Place next 6 sts on holder. Cast on 2 sts. K10. 20 sts.
With B, work 3 rnds more. Break B.
With C, work 6 rnds more.
Next rnd: ssk. Pat across 4 sts. K2tog. ssk. K8. K2tog. 16 sts.
Graft 2 sets of 8 sts tog.
***Thumb: With B, knit 6 sts from holder. Pick up and knit 2 sts along the gap. Knit 5 rnds even, changing to C to match hand.
Next rnd: (K2tog) 4 times. Break yarn.***
### Left mitt
Work from ** to ** as given for Right Mitt.
1st rnd: K12. Work 1st row of Rope Panel across 8 sts.
2nd rnd: K10. (Kfb) twice. Pat to end of rnd. 22 sts.
3rd rnd: K10. Place next 6 sts on holder. Cast on 4 sts. Pat to end of rnd. 20 sts.
Thumb: Work from *** to *** as given for Right Mitt.`,
  fr: `Échantillon : 20 m. et 20 rangs = 10 cm
Panneau de corde (sur 8 m.)
Tour 1 : 1 m. env., tors. 3/3 g., 1 m. env.
Tour 2 : 1 m. env., 6 m. end., 1 m. env.
Ces 2 tours forment le panneau.
### Moufle droite
**Avec A, monter 20 m. Répartir les m. sur 3 aiguilles.
Tour 1 : *1 m. end., 1 m. env. ; rép. de * jusqu'à la fin.
Tour suivant : m. end. (20 m.)**
Tour 1 : tricoter le tour 1 du panneau de corde sur 8 m., m. end. jusqu'à la fin.
Tour 2 : tricoter le tour 2 du panneau de corde sur 8 m., m. end. jusqu'à la fin.
En continuant le motif, tricoter encore 2 tours.
Avec B, tricoter encore 5 tours.
Tour suivant : motif sur 8 m., glisser les 6 m. suivantes en attente, monter 2 m., m. end. jusqu'à la fin. (16 m.)
Tricoter encore 3 tours.
Avec C, tricoter encore 6 tours.
### Pouce
Avec B, reprendre les 6 m. en attente. Relever 2 m. à la base du pouce. Tricoter 5 tours, en changeant pour C comme la main.
Tour suivant : [2 m. ens. end.] 4 fois.
### Moufle gauche
Tricoter de ** à ** comme la moufle droite.
Tour suivant : m. end.`,
};

test('rang en partie dans le motif, mailles unies qui changent, pouce aux fils de la main, passages repris', () => {
  const d = open(HANDS.en);
  assert.deepEqual(errors(d), []);
  assert.deepEqual(d.pattern?.pieces.map((p) => p.name), ['Right mitt', 'Thumb', 'Left mitt', 'Thumb 2']);
  const hand = rows(d, 'Right mitt');
  assert.match(yarns(d, 'Right mitt'), /^A{6}B{8}C{7}$/);
  assert.equal(live(d, 'Right mitt'), 16);
  // le croisement un tour sur deux, sans rupture ; coupe par les diminutions, il se tricote sans croiser
  const twist = hand.flatMap((r, i) => (JSON.stringify(r.row).includes('3/3LC') ? [i + 1] : []));
  assert.deepEqual(twist, [3, 5, 7, 9, 11, 13, 15, 17, 19]);
  const [thumb, , left] = [d.pattern?.pieces[1], 0, d.pattern?.pieces[3]];
  assert.deepEqual(thumb?.start, [{ take: 'held', of: 'Right mitt', n: 6, row: 11 }, { take: 'bottom-edge', of: 'Right mitt', n: 2, row: 11 }]);
  assert.match(yarns(d, 'Thumb'), /^BBBCCC$/);
  // ailleurs, les mailles relevees ne sont pas en meme nombre que les mailles montees
  assert.deepEqual(left?.start, [{ take: 'held', of: 'Left mitt', n: 6, row: 5 }, { take: 'pick-up', n: 2 }]);
  assert.match(said(d), /« Left mitt » : lignes 5 à 7 du patron tricotées de nouveau/);
  assert.match(said(d), /« Left mitt » ne prend pas le fil C à cette hauteur/);
});

test('les memes tournures en francais', () => {
  const d = open(HANDS.fr);
  assert.deepEqual(errors(d), []);
  assert.deepEqual(d.pattern?.pieces.map((p) => p.name), ['Moufle droite', 'Pouce', 'Moufle gauche']);
  assert.match(yarns(d, 'Moufle droite'), /^A{6}B{9}C{6}$/);
  assert.match(yarns(d, 'Pouce'), /^BBBCCC$/);
  assert.equal(live(d, 'Moufle droite'), 16);
  assert.equal(rows(d, 'Moufle gauche').length, 3);
});

test('motif sur trop de mailles : signale, le rang n\'est pas invente', () => {
  const d = open(HANDS.en.replace('Pat across 8 sts. (Kfb)', 'Pat across 30 sts. (Kfb)'));
  assert.match(errors(d).join('\n'), /Pat across 30 sts/);
});

test('repetition avec un point de trop : tricotee sans lui si elle donne alors les mailles annoncees', () => {
  const text = (row: string): string => `### Cap\nWith A, cast on 27 sts. Join to work in the round.\nRnd 1: Knit.\nRnd 2: ${row}`;
  const good = open(text('*K2tog. P2. K7. Rep from * around. 24 sts.'));
  assert.deepEqual(errors(good), []);
  assert.match(said(good), /ne tombe pas juste sur 27 mailles : tricoté sans « p × 2 »/);
});

test('deux points de trop possibles : rien n\'est choisi', () => {
  const d = open('### Cap\nWith A, cast on 24 sts. Join to work in the round.\nRnd 1: Knit.\nRnd 2: *K2tog. K1. P1. K5. Rep from * around. 21 sts.');
  assert.doesNotMatch(said(d), /tricoté sans/);
  assert.notDeepEqual(errors(d), []);
});

test('un echantillon par ouvrage : chaque longueur a le sien', () => {
  const d = open(`Cap: 20 sts and 20 rows = 10 cm in stocking st.
Mitts: 20 sts and 40 rows = 10 cm in stocking st.
### CAP
With A, cast on 20 sts. Join to work in the round.
Work in stockinette for 10 cm.
### MITTS
### RIGHT MITT
With A, cast on 10 sts. Join to work in the round.
Work in stockinette for 10 cm.`);
  assert.deepEqual([rows(d, 'Cap').length, rows(d, 'Right mitt').length, Math.round(d.rowsPer10 ?? 0)], [20, 40, 20]);
});

test('montage non compris : une erreur, jamais une piece perdue en silence', () => {
  const d = open('### Cap\nWith A, cast on 20 sts.\nRow 1: Knit.\n### Band\nOnce the cap is dry, cast on 12 sts.');
  assert.match(errors(d).join('\n'), /montage à traduire : « Once the cap is dry/);
});

test('torsades sur un nombre impair de mailles : une de plus devant', () => {
  assert.deepEqual(['C3B', 'C3F', 'C5B', 'C5F', 'C6B'].map((x) => readStitch(x, 'en')?.st), ['2/1RC', '2/1LC', '3/2RC', '3/2LC', '3/3RC']);
});
