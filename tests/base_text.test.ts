// Patrons de base ecrits puis relus, en francais et en anglais, avec tous les points, cotes et rayures.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BASES, RIBS, TEXTURES, basePattern } from '../src/base/index.ts';
import type { Texture } from '../src/base/index.ts';
import { assemble } from '../src/model/index.ts';
import type { Pattern } from '../src/model/index.ts';
import { readText, writeText } from '../src/text/index.ts';

/** Tout ce qui se voit du tricot : points, cotes, fils, rangs raccourcis. */
const knitted = (p: Pattern): string => JSON.stringify(assemble(p).fabrics.map((f) =>
  f.rows.map((r) => [r.side, r.turned, r.nodes.map((x) => [f.nodes[x]?.st, f.nodes[x]?.outputs.map((l) => f.loops[l]?.yarn)])])));

for (const [k, b] of BASES.entries()) {
  test(`${b.title} : relu a l'identique`, () => {
    // deux points par ouvrage, qui changent d'un ouvrage a l'autre ; une taille aux mesures modifiees, comme la fenetre la nomme
    for (const turn of [0, 1]) {
      const texture = TEXTURES[(3 * k + 5 * turn) % TEXTURES.length] as Texture;
      const s = b.sizes[(k + 3 * turn) % b.sizes.length];
      const p = basePattern(b, s?.values ?? {}, { sts: 22, rows: 30 }, { size: `${s?.name}${turn === 1 ? ' modifiée' : ''}` },
        { texture, rib: RIBS[turn] as Texture, ...(turn === 1 ? { stripes: { rows: 6, color: '#336699' } } : {}) });
      const expected = knitted(p);
      for (const lang of ['fr', 'en'] as const) {
        const r = readText(writeText(p, lang), lang);
        assert.deepEqual(r.diagnostics.map((d) => d.message), [], `${texture.id}, ${s?.name}, ${lang}`);
        assert.deepEqual([r.pattern?.size, r.pattern?.notes, r.pattern?.joins?.length], [p.size, p.notes, p.joins?.length]);
        assert.ok(knitted(r.pattern as Pattern) === expected, `${texture.id}, ${s?.name}, ${lang}`);
      }
    }
  });
}
