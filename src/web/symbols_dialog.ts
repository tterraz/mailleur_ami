// Fenetre « Symboles… » : sens des symboles d'un diagramme en image que l'outil ne connait pas.

import { reopen } from '../app/index.ts';
import type { PatternDocument } from '../app/index.ts';
import { baseStitches, produces, stitch } from '../model/index.ts';
import { GRAIN, cellsOf, chartSymbols, spotsOf, symbolMeaning, symbolPhrase } from '../text/index.ts';
import type { ChartSymbol, Phrase } from '../text/index.ts';
import { byId, h, svgMarkup } from './dom.ts';
import type { PhraseBook } from './phrase_book.ts';
import type { Store } from './store.ts';

const [UNKNOWN, NOTHING] = ['?', ''];
const SIDE = 36;

/** Croisements de `n` mailles : `a` devant ou derriere les autres, sur fond endroit ou envers. */
const cables = (n: number): string[] => Array.from({ length: n - 1 }, (_, i) => i + 1)
  .flatMap((a) => ['LC', 'RC', 'LPC', 'RPC'].map((t) => `${a}/${n - a}${t}`)).filter((id) => stitch(id) !== undefined);

function picture({ sign, cells }: ChartSymbol): HTMLElement {
  const [dot, width] = [SIDE / GRAIN, SIDE * cells];
  const e = h('span', { className: 'figure' });
  e.innerHTML = svgMarkup(width + 2, SIDE + 2, `<rect x="1" y="1" width="${width}" height="${SIDE}" fill="${sign.startsWith('g') ? '#ccc' : '#fff'}" stroke="#999"/>`
    + spotsOf(sign).map(([x, y]) => `<rect x="${1 + x * dot}" y="${1 + y * dot}" width="${dot}" height="${dot}"/>`).join(''));
  return e;
}

export class SymbolsDialog {
  private readonly store: Store;
  private readonly book: PhraseBook;
  private readonly reread: (doc: PatternDocument, message: string) => void;
  private readonly dialog = byId('symbols') as HTMLDialogElement;
  private asked: { symbol: ChartSymbol; known: Phrase | undefined; select: HTMLSelectElement }[] = [];

  /** `reread` montre le patron relu, et ce qu'il y reste a traduire. */
  constructor(store: Store, book: PhraseBook, reread: (doc: PatternDocument, message: string) => void) {
    this.store = store;
    this.book = book;
    this.reread = reread;
    byId('symbols-cancel').onclick = () => this.dialog.close();
    (byId('symbols-form') as HTMLFormElement).onsubmit = () => this.accept();
  }

  open(): void {
    this.asked = chartSymbols(this.store.state.doc.source).map((symbol) => {
      const known = symbolMeaning(this.book.all, symbol.sign);
      return { symbol, known, select: this.list(symbol, known?.text ?? UNKNOWN) };
    });
    byId('symbols-list').replaceChildren(...this.asked.map(({ symbol, select }) =>
      h('label', {}, picture(symbol), h('span', { className: 'hint', textContent: `${symbol.uses} fois` }), select)));
    this.dialog.showModal();
  }

  private list({ sign }: ChartSymbol, value: string): HTMLSelectElement {
    const cells = cellsOf(sign);
    const option = (id: string): HTMLOptionElement => h('option', { value: id, textContent: `${stitch(id)?.fr.abbr} : ${stitch(id)?.fr.name}` });
    const base = baseStitches().filter((d) => d.category !== 'marker' && !d.beside).map((d) => d.id);
    const fits = [...cells > 1 ? cables(cells) : [], ...base.filter((id) => produces(stitch(id)!) === cells)];
    const select = h('select', { ariaLabel: 'Sens du symbole' }, h('option', { value: UNKNOWN, textContent: 'sens inconnu' }), h('option', { value: NOTHING, textContent: 'pas de maille' }),
      h('optgroup', { label: cells === 1 ? 'Une maille' : `${cells} mailles` }, ...fits.map(option)),
      h('optgroup', { label: 'Autres' }, ...base.filter((id) => !fits.includes(id)).map(option)));
    if (value !== UNKNOWN && value !== NOTHING && !select.querySelector(`option[value="${value}"]`)) select.append(option(value));
    select.value = value;
    return select;
  }

  private accept(): void {
    const { doc } = this.store.state;
    let given = 0;
    let kept = true;
    for (const { symbol, known, select } of this.asked) {
      if (select.value === (known?.text ?? UNKNOWN)) continue;
      given++;
      kept = (select.value !== UNKNOWN ? this.book.keep(this.book.with(symbolPhrase(doc.lang, symbol.sign, select.value, known)))
        : known === undefined || this.book.forget(known)) && kept;
    }
    if (given > 0) this.reread(reopen(doc, { phrases: this.book.all }), `Symboles retenus${kept ? '' : ' pour cette page seulement (le navigateur ne garde rien)'}`);
  }
}
