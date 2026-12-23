// Points des ouvrages droits : aspect vu de l'endroit, a plat et en rond, texte relu a l'identique.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BASES, RIBS, TEXTURES, basePattern, newPattern } from '../src/base/index.ts';
import type { Base, Style, Texture } from '../src/base/index.ts';
import { motifWidth } from '../src/base/textures.ts';
import { rsSymbol } from '../src/chart/index.ts';
import { EditRefused } from '../src/edit/index.ts';
import { assemble, knitPattern } from '../src/model/index.ts';
import type { Fabric, Pattern } from '../src/model/index.ts';
import { readText, writeText } from '../src/text/index.ts';

const DK = { sts: 22, rows: 30 };
const base = (id: string): Base => BASES.find((b) => b.id === id) as Base;
const texture = (id: string): Texture => TEXTURES.find((t) => t.id === id) as Texture;
const plain = (t: Texture): Style => ({ texture: t, rib: RIBS[0] as Texture });
const messages = (p: Pattern): string[] => { const a = assemble(p); return [...a.fabrics.flatMap((f) => f.diagnostics), ...a.joins].map((d) => d.message); };
/** Rangs vus de l'endroit, de droite a gauche ; b, q : mailles doubles, endroit et envers. */
function seen(f: Fabric): string[] {
  return f.rows.map((r) => {
    const cells = r.nodes.map((x) => f.nodes[x]).map((x) => (x ? rsSymbol(x.st, x.side) : '?')).map((x) => (x === 'k1b' ? 'b' : x === 'p1b' ? 'q' : x));
    return (r.side === 'WS' ? cells.reverse() : cells).join('');
  });
}
const rect = (id: string, n: number, rows: number, construction: 'flat' | 'round'): string[] =>
  seen(knitPattern(newPattern('T', n, rows, construction, texture(id)))[0] as Fabric);

test('point mousse : tout a l\'endroit a plat, un tour sur deux a l\'envers en rond', () => {
  assert.deepEqual(rect('garter', 5, 3, 'flat'), ['kkkkk', 'ppppp', 'kkkkk']);
  assert.deepEqual(rect('garter', 5, 3, 'round'), ['kkkkk', 'ppppp', 'kkkkk']);
  assert.deepEqual(newPattern('T', 5, 8, 'flat', texture('garter')).pieces[0]?.rows, [{ repeat: [{ row: [{ st: 'k', until: 0 }] }], times: 8 }]);
});

test('point de riz : decale a chaque rang ; point de ble : tous les deux rangs', () => {
  assert.deepEqual(rect('seed', 5, 3, 'flat'), ['kpkpk', 'pkpkp', 'kpkpk']);
  assert.deepEqual(rect('seed', 6, 3, 'flat'), ['kpkpkp', 'pkpkpk', 'kpkpkp']);
  assert.deepEqual(rect('seed', 6, 3, 'round'), ['kpkpkp', 'pkpkpk', 'kpkpkp']);
  for (const c of ['flat', 'round'] as const) assert.deepEqual(rect('moss', 6, 5, c), ['kpkpkp', 'kpkpkp', 'pkpkpk', 'pkpkpk', 'kpkpkp']);
  assert.deepEqual(rect('moss', 5, 4, 'flat'), ['kpkpk', 'kpkpk', 'pkpkp', 'pkpkp']);
});

test('point d\'abeille : mailles doubles en quinconce sur des rangs de mailles envers, jamais sur le montage', () => {
  assert.deepEqual(rect('bee', 7, 7, 'flat'), ['kkkkkkk', 'ppppppp', 'kbkbkbk', 'ppppppp', 'kkbkbkk', 'ppppppp', 'kbkbkbk']);
  assert.deepEqual(rect('bee', 6, 5, 'flat'), ['kkkkkk', 'pppppp', 'kbkbkk', 'pppppp', 'kkbkbk']);
  assert.deepEqual(rect('bee', 6, 5, 'round'), ['kkkkkk', 'pppppp', 'kbkbkb', 'pppppp', 'bkbkbk']);
});

test('cotes, point de ble double, damier : motifs plus larges', () => {
  for (const c of ['flat', 'round'] as const) {
    assert.deepEqual(rect('rib1', 6, 2, c), ['kpkpkp', 'kpkpkp']);
    assert.deepEqual(rect('rib2', 8, 2, c), ['kkppkkpp', 'kkppkkpp']);
    assert.deepEqual(rect('moss2', 8, 5, c), ['kkppkkpp', 'kkppkkpp', 'ppkkppkk', 'ppkkppkk', 'kkppkkpp']);
    assert.deepEqual(rect('check', 8, 13, c), [...Array.from({ length: 6 }, () => 'kkkkpppp'), ...Array.from({ length: 6 }, () => 'ppppkkkk'), 'kkkkpppp']);
  }
  assert.deepEqual(rect('rib2', 10, 2, 'flat'), ['kkppkkppkk', 'kkppkkppkk']);
});

test('cotes anglaises : la maille double d\'un cote, puis de l\'autre, sur un rang deja tricote ; bords simples a plat', () => {
  assert.deepEqual(rect('fisherman', 7, 5, 'flat'), ['kpkpkpk', 'kqkqkqk', 'kpbpbpk', 'kqkqkqk', 'kpbpbpk']);
  assert.deepEqual(rect('fisherman', 6, 5, 'round'), ['kpkpkp', 'kqkqkq', 'bpbpbp', 'kqkqkq', 'bpbpbp']);
});

test('toutes les largeurs et hauteurs : comptes justes, relu a l\'identique dans les deux langues', () => {
  for (const t of TEXTURES) for (const c of ['flat', 'round'] as const) for (let n = 4; n <= 14; n++) {
    const w = motifWidth(t);
    if (n < w || (c === 'round' && n % w > 0)) {
      assert.throws(() => newPattern('T', n, 8, c, t), (x) => x instanceof EditRefused && /nombre (pair|multiple de [48]) de mailles|8 mailles au moins/.test(x.message));
      continue;
    }
    for (let rows = 1; rows <= 13; rows++) {
      const p = newPattern('T', n, rows, c, t);
      const f = knitPattern(p)[0] as Fabric;
      assert.deepEqual([messages(p), f.rows.length], [[], rows], `${t.id} ${c} ${n} × ${rows}`);
      if (rows % 4 !== 1) continue;
      for (const lang of ['fr', 'en'] as const) {
        const r = readText(writeText(p, lang), lang);
        assert.deepEqual(r.diagnostics, []);
        assert.deepEqual(seen(knitPattern(r.pattern as Pattern)[0] as Fabric), seen(f), `${t.id} ${c} ${n} × ${rows} ${lang}`);
      }
    }
  }
});

test('echarpe et tour de cou : le point entre les bordures, dans toutes les tailles', () => {
  for (const id of ['scarf', 'cowl']) for (const t of TEXTURES) for (const s of base(id).sizes) for (const g of [DK, { sts: 27, rows: 39 }]) {
    const p = basePattern(base(id), s.values, g, { size: s.name }, plain(t));
    assert.deepEqual(messages(p), [], `${id} ${t.id} ${s.name}`);
    const f = assemble(p).fabrics.map(seen);
    assert.equal(f[0]?.length, assemble(basePattern(base(id), s.values, g)).fabrics[0]?.rows.length);
    if (g === DK && s === base(id).sizes[0]) for (const lang of ['fr', 'en'] as const) {
      const r = readText(writeText(p, lang), lang);
      assert.deepEqual([r.diagnostics, r.pattern?.notes], [[], p.notes]);
      assert.deepEqual(assemble(r.pattern as Pattern).fabrics.map(seen), f);
    }
  }
  // l'echarpe finit comme elle commence, a quelques mailles de la largeur demandee
  for (const t of TEXTURES.filter((x) => x.rest !== undefined)) {
    const row = seen(assemble(basePattern(base('scarf'), { width: 22, length: 40 }, DK, {}, plain(t))).fabrics[0] as Fabric)[8] ?? '';
    assert.equal(row, [...row].reverse().join(''), t.id);
    assert.ok(Math.abs(row.length - 48) <= motifWidth(t) / 2, t.id);
  }
  const rows = seen(assemble(basePattern(base('scarf'), { width: 7, length: 10 }, DK, {}, plain(texture('bee')))).fabrics[0] as Fabric);
  // bordure au point mousse : endroit sur l'endroit, envers sur l'envers
  assert.deepEqual(rows.slice(5, 11), ['p'.repeat(15), 'kkkkbkbkbkbkkkk', 'p'.repeat(15), 'kkkkkbkbkbkkkkk', 'p'.repeat(15), 'kkkkbkbkbkbkkkk']);
});

test('point : refus et note', () => {
  assert.throws(() => newPattern('T', 3, 8, 'flat', texture('bee')), /4 mailles au moins/);
  assert.match(basePattern(base('cowl'), base('cowl').sizes[0]?.values ?? {}, DK, {}, plain(texture('moss'))).notes ?? '', /Échantillon à mesurer au point de blé\./);
});
