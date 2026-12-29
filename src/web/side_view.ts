// Panneau de droite : selection en clair, controle des comptes, legende du diagramme (un symbole choisit ses mailles).

import { describe, gaugeOf, knitting, selectPath, selectSymbol, stitchesByYarn, toggle, yardage } from '../app/index.ts';
import { legendItems } from '../chart/index.ts';
import { formatDiagnostic } from '../model/index.ts';
import type { Diagnostic } from '../model/index.ts';
import { yarnColor } from '../render/index.ts';
import { chartSymbols } from '../text/index.ts';
import { h, svgMarkup } from './dom.ts';
import { currentChart, currentFabric } from './store.ts';
import type { State, Store } from './store.ts';
import { ROUGHLY, bobbinNeeds, counted, yarnNeeds } from './yarn_text.ts';

const SYMBOL = 20;
/** Diagnostics montres d'un coup : le texte libre d'un patron publie en donne des centaines. */
const SHOWN = 60;

/** Choix faits par la lecture d'un patron publie, a verifier. */
const GUESSES = new Set(['bands', 'measure-rows', 'gauge-rows', 'picked-up', 'resumed', 'joined', 'placed', 'heel', 'foot-length', 'as-appear', 'band', 'completed', 'translated',
  'sizes-counted', 'ambiguous-times', 'shaping', 'held', 'bare-row', 'copied', 'panel', 'panel-width', 'short-list', 'halves', 'seam', 'drawn', 'border', 'pattern-on', 'yarn-colour', 'first-side',
  'mended', 'yarn-change', 'flat-round', 'long-list', 'split', 'neck', 'told-below', 'twice', 'evened', 'colour-technique']);

export interface SideHosts {
  selection: HTMLElement;
  check: HTMLElement;
  yarn: HTMLElement;
  legend: HTMLElement;
}

export class SideView {
  private readonly store: Store;
  private readonly hosts: SideHosts;
  private readonly translate: (phrase: string) => void;

  private readonly symbols: () => void;

  /** `translate`, `symbols` : ouvrent la fenetre de traduction d'une phrase, celle des symboles d'un diagramme. */
  constructor(store: Store, hosts: SideHosts, translate: (phrase: string) => void, symbols: () => void) {
    this.symbols = symbols;
    this.translate = translate;
    this.store = store;
    this.hosts = hosts;
    store.subscribe((s, p) => this.update(s, p));
  }

  private update(s: State, p: State | undefined): void {
    const moved = !p || s.doc !== p.doc || s.piece !== p.piece;
    if (moved || s.selection !== p.selection || s.lang !== p.lang) this.selection(s);
    if (moved) this.check(s);
    if (!p || s.doc !== p.doc) this.yarn(s);
    if (moved || s.lang !== p.lang) this.legend(s);
  }

  private selection(s: State): void {
    const f = currentFabric(s);
    const chart = currentChart(s);
    const text = f && chart ? describe(f, chart, s.selection, s.lang) : '';
    this.hosts.selection.replaceChildren(text === ''
      ? h('p', { className: 'hint', textContent: s.selection.path ? 'Aucune maille tricotée par cet élément.'
        : 'Cliquer une maille du diagramme ou du tricot, ou un morceau du texte ; glisser pour un rectangle.' })
      : h('p', { className: 'card pick', textContent: text }));
  }

  private check(s: State): void {
    const out: HTMLElement[] = [];
    const f = currentFabric(s);
    const { diagnostics } = s.doc;
    const errors = diagnostics.filter((d) => d.severity === 'error').length;
    if (f) {
      const counts = f.rows.filter((r) => r.needle).map((r) => r.count);
      const [lo, hi] = [Math.min(...counts), Math.max(...counts)];
      const rows = `${counts.length} ${f.construction === 'round' ? 'tour' : 'rang'}${counts.length > 1 ? 's' : ''}`;
      const width = counts.length === 0 ? '' : lo === hi ? `, ${lo} m.` : `, de ${lo} à ${hi} m.`;
      const own = f.diagnostics.some((d) => d.severity === 'error');
      const verdict = own ? (f.complete ? 'compte annoncé faux' : 'calcul arrêté sur une erreur') : 'comptes justes';
      out.push(h('p', { className: `card ${own ? 'bad' : 'good'}`, textContent: `${rows}${width} : ${verdict}` }));
    } else if (errors > 0) {
      out.push(h('p', { className: 'card bad', textContent: 'Patron illisible' }));
    }
    const drawn = chartSymbols(s.doc.source).length;
    if (drawn > 0) {
      out.push(h('div', { className: 'card diag guess' }, h('span', { textContent: `${drawn} symbole${drawn > 1 ? 's' : ''} de diagramme que l'outil ne connaît pas de lui-même` }),
        h('button', { className: 'act', textContent: 'Symboles…', onclick: () => this.symbols() })));
    }
    const ordered = [...diagnostics].sort((a, b) => Number(a.severity === 'warning') - Number(b.severity === 'warning'));
    out.push(...ordered.slice(0, SHOWN).map((d) => {
      const className = `card diag ${d.severity === 'error' ? 'bad' : GUESSES.has(d.code) ? 'guess' : 'warn'}`;
      const props = { textContent: this.label(s, d), onclick: () => this.show(d) };
      return d.phrase === undefined ? h('button', { className, ...props })
        : h('div', { className }, h('button', { className: 'words', ...props }), this.translateButton(d.phrase));
    }));
    if (ordered.length > SHOWN) out.push(h('p', { className: 'hint', textContent: `… et ${ordered.length - SHOWN} autres (onglet Original).` }));
    const { translated = [], skipped = [] } = s.doc;
    const plural = (n: number): string => (n > 1 ? 's' : '');
    out.push(...this.phrases(`${translated.length} phrase${plural(translated.length)} traduite${plural(translated.length)}`,
      translated.map((t) => ({ ...t, note: t.text === '' ? 'laissée de côté' : t.text }))));
    out.push(...this.phrases(`${skipped.length} phrase${plural(skipped.length)} sans instruction reconnue`, skipped));
    this.hosts.check.replaceChildren(...out);
  }

  /** Fil a prevoir pour l'ouvrage entier, couleur par couleur. */
  private yarn(s: State): void {
    const { pattern, fabrics } = s.doc;
    if (!pattern || fabrics.length === 0) {
      this.hosts.yarn.replaceChildren();
      return;
    }
    const gauge = gaugeOf(s.doc);
    const work = knitting(pattern, fabrics);
    const list = gauge ? yarnNeeds(yardage(fabrics, gauge, work.times), pattern)
      : [...stitchesByYarn(fabrics, work.times)].map(([yarn, n]) => ({ yarn, name: pattern.yarns?.[yarn]?.name ?? yarn, length: `${n.toLocaleString('fr-FR')} mailles` }));
    const line = ({ yarn, name, length }: (typeof list)[number]): HTMLElement => {
      const dot = h('span', { className: 'swatch' });
      dot.style.background = yarnColor(pattern.yarns, yarn);
      return h('p', { className: 'need' }, dot, h('span', { textContent: name }), h('b', { textContent: length }));
    };
    this.hosts.yarn.replaceChildren(...list.map(line), ...bobbinNeeds(fabrics, pattern, gauge).map((textContent) => h('p', { className: 'card pick', textContent })), h('p', { className: 'hint', textContent: gauge
      ? `${counted(work)}, fils flottants compris. Estimation d'après l'échantillon (${gauge.sts} m. et ${Math.round(gauge.rows * 10) / 10} rangs pour 10 cm), ${ROUGHLY} : si le patron annonce davantage, le suivre.`
      : `${counted(work)}. Échantillon inconnu : pas de longueur.` }));
  }

  private translateButton(phrase: string): HTMLElement {
    return h('button', { className: 'act', textContent: 'Traduire…', onclick: () => this.translate(phrase) });
  }

  /** Liste repliee de phrases du patron, a relire et a traduire ; rien si elle est vide. */
  private phrases(title: string, list: readonly { line: number; phrase: string; note?: string }[]): HTMLElement[] {
    if (list.length === 0) return [];
    return [h('details', { className: 'card phrases' }, h('summary', { textContent: title }),
      ...list.map(({ line, phrase, note }) => h('div', {}, h('button', { className: 'words', textContent: phrase,
        onclick: () => this.store.set({ text: 'source', line }) }), ...(note === undefined ? [] : [h('p', { className: 'note', textContent: note })]),
      this.translateButton(phrase))))];
  }

  /** Une ligne tiree d'un PDF est donnee par sa page. */
  private label(s: State, d: Diagnostic): string {
    const page = d.line === undefined ? undefined : s.doc.pages?.[d.line - 1];
    if (!page) return formatDiagnostic(d);
    const { line: _, ...rest } = d;
    return `p. ${page}, ${formatDiagnostic(rest)}`;
  }

  /** Montre l'endroit d'un diagnostic : page du PDF ouvert, ligne du texte d'origine, ou element du patron reecrit. */
  private show(d: Diagnostic): void {
    if (d.line !== undefined) {
      const { doc, pdf } = this.store.state;
      const page = doc.pages?.[d.line - 1];
      if (pdf && page) {
        this.store.set({ text: 'pdf', line: d.line, pdf: { ...pdf, page } });
        return;
      }
      this.store.set({ text: 'source', line: d.line });
      return;
    }
    if (d.path[0] === 'joins') {
      this.store.set({ text: 'pattern', selection: { nodes: new Set(), path: d.path }, origin: 'panel' });
      return;
    }
    const piece = Number(d.path[1]);
    const f = this.store.state.doc.fabrics[piece];
    if (!f) return;
    // « count » et « side » n'ont pas de texte a eux : le rang entier est choisi.
    const last = d.path[d.path.length - 1];
    const path = last === 'count' || last === 'side' ? d.path.slice(0, -1) : d.path;
    this.store.set({ text: 'pattern', piece, selection: selectPath(f, path), origin: 'panel' });
  }

  private legend(s: State): void {
    const chart = currentChart(s);
    const f = currentFabric(s);
    if (!chart || !f) {
      this.hosts.legend.replaceChildren();
      return;
    }
    this.hosts.legend.replaceChildren(...legendItems(chart, s.lang).map((it) => {
      const figure = h('span', { className: 'figure' });
      figure.innerHTML = svgMarkup(SYMBOL * it.cells + 2, SYMBOL + 2, it.draw(1, 1, SYMBOL));
      const row = h('button', { className: 'symbol' }, figure, h('span', { textContent: it.text }));
      const { symbol } = it;
      if (symbol === undefined) row.disabled = true;
      else {
        row.title = 'Choisir toutes ces mailles';
        row.onclick = (e) => {
          const more = selectSymbol(f, symbol);
          this.store.select(e.ctrlKey || e.metaKey ? toggle(this.store.state.selection, more) : more, 'panel');
        };
      }
      return row;
    }));
  }
}
