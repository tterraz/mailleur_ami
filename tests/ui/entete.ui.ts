// En-tete d'un grand ecran : une seule ligne ; ce qui ne tient pas passe sous le bouton, et rien d'autre.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { capture, centre, click, drop, enter, page, sample, text } from './harness.ts';

/** Patron invente : deux fils, deux facons de faire, longueurs en cm. */
const TWO_WAYS = `Sizes: Small (Medium, Large)

Weights: (Worsted weight) (Bulky weight)

Gauge: 20 (16) sts = 10 cm

### Lower body

Cast on 40 (44, 48) sts.

Knit until piece measures 10 cm.

Knit 8 rows.

For a narrow shaped version, knit 6 rows.

Bind off all sts.

### Upper collar

Cast on 20 (22, 24) sts.

Knit 6 rows.

For a tall folded collar version, knit 14 rows.

Bind off all sts.
`;
const ALWAYS = ['pieces', 'sizes', 'follow-toggle', 'jacquard'];
const ALL = ['pieces', 'sizes', 'variants', 'ways', 'gauge', 'follow-toggle', 'works', 'new', 'open', 'jacquard', 'export'];

interface Header {
  /** Commandes visibles ; `ways` : toutes ses listes. */
  shown: string[];
  height: number;
  button: boolean;
  /** Commandes qui sortent de l'ecran. */
  beyond: string[];
}
const header = (): Promise<Header> => page.eval(`(() => {
  const seen = (e) => e.checkVisibility(); const top = document.querySelector('header');
  const parts = ${JSON.stringify(ALL)}.map((id) => [id, id === 'ways' ? [...document.querySelectorAll('#ways select')] : [document.getElementById(id)]]);
  return { shown: parts.filter(([, l]) => l.length > 0 && l.every(seen)).map(([id]) => id), height: top.clientHeight, button: seen(document.getElementById('menu-toggle')),
    beyond: [...top.querySelectorAll('button, select, input, summary')].filter(seen)
      .filter((e) => { const b = e.getBoundingClientRect(); return b.left < 0 || b.right > innerWidth; }).map((e) => e.id || e.textContent) }; })()`);
/** Change la largeur, puis attend l'image suivante : la page est prevenue juste avant de se dessiner. */
const widen = async (width: number): Promise<void> => {
  await page.resize(width, 830);
  await page.eval('new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(null))))');
};
const ONE_LINE = 50;
const focus = (): Promise<string> => page.eval('document.activeElement.id || document.activeElement.closest("#ways, body").id');

test('deux facons de faire : une seule ligne a toutes les largeurs, le reste sous le bouton', async () => {
  await enter();
  await drop('Seaside boxy top with a very long name.txt', TWO_WAYS);
  assert.equal(await page.eval('document.querySelectorAll("#ways select").length'), 2);
  assert.deepEqual(await page.eval('["variants", "gauge"].filter((id) => document.getElementById(id).closest("label").hidden)'), []);
  for (const width of [2400, 1500, 1280, 1100, 901]) {
    await widen(width);
    const closed = await header();
    await capture(`entete_${width}`);
    assert.ok(closed.height < ONE_LINE, `${width} : ${closed.height}`);
    assert.deepEqual(ALWAYS.filter((id) => !closed.shown.includes(id)), [], `${width}`);
    assert.deepEqual([closed.beyond, closed.button], [[], closed.shown.length < ALL.length], `${width}`);
    if (!closed.button) continue;
    await click('#menu-toggle');
    const open = await header();
    await capture(`entete_${width}_ouvert`);
    assert.deepEqual([open.shown, open.beyond], [ALL, []], `${width}, ouvert`);
    await click('#menu-toggle');
    assert.deepEqual(await header(), closed, `${width}, referme`);
  }
  await widen(2400);
  assert.deepEqual((await header()).shown, ALL, 'tout revient avec la place');
});

test('ligne ouverte : une facon choisie garde le clavier et la ligne ouverte', async () => {
  await widen(1100);
  await click('#menu-toggle');
  assert.equal(await page.eval('document.getElementById("menu-toggle").getAttribute("aria-expanded")'), 'true');
  await page.eval(`(() => { const s = document.querySelector('#ways select'); s.focus(); s.value = '1'; s.dispatchEvent(new Event('change')); return null; })()`);
  assert.equal(await page.eval('document.querySelector("#ways select").value'), '1');
  assert.equal(await focus(), 'ways');
  assert.match(await page.eval('document.querySelector("#ways select").title'), /narrow shaped version/);
  assert.deepEqual((await header()).shown, ALL);
  await page.eval('document.getElementById("menu-toggle").click()');
});

test('commande repliee pendant qu\'elle a le clavier : il passe au bouton', async () => {
  await widen(2400);
  await page.eval('document.getElementById("gauge").focus()');
  await widen(1100);
  assert.equal(await focus(), 'menu-toggle');
});

test('menu Exporter deplie sur la seconde ligne : entier dans l\'ecran', async () => {
  await widen(901);
  await click('#menu-toggle');
  await click('#export summary');
  const { beyond } = await header();
  assert.deepEqual(beyond, []);
  await page.press(await centre('#views'));
  assert.equal((await header()).height < ONE_LINE, true);
});

test('suivi : une ligne, sans bouton', async () => {
  await widen(1100);
  await click('#follow-toggle');
  const { height, button, shown } = await header();
  assert.deepEqual([height < ONE_LINE, button, shown], [true, false, ['pieces', 'follow-toggle']]);
  await click('#follow-toggle');
  assert.ok((await header()).button);
});

test('patron simple : tout reste visible, sans bouton', async () => {
  await sample('bonnet');
  assert.match(await text('#title'), /Bonnet/);
  for (const width of [1500, 1280, 1100]) {
    await widen(width);
    const { height, button, shown, beyond } = await header();
    await capture(`entete_simple_${width}`);
    assert.deepEqual([height < ONE_LINE, button, beyond], [true, false, []], `${width}`);
    assert.deepEqual(['follow-toggle', 'works', 'new', 'open', 'jacquard', 'export'].filter((id) => !shown.includes(id)), [], `${width}`);
  }
});
