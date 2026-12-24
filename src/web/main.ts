// Application : en-tete (patron, piece, taille, fichiers) et mise en place des vues.

import { EMPTY, openDocument, reopen } from '../app/index.ts';
import type { OpenOptions, PatternDocument } from '../app/index.ts';
import { newPattern } from '../base/index.ts';
import { writePattern } from '../model/index.ts';
import { readMotifs } from '../motif/index.ts';
import { pdfText } from '../pdf/index.ts';
import { readPhrases } from '../text/index.ts';
import { ChartView } from './chart_view.ts';
import { CreateDialog } from './create_dialog.ts';
import { byId, h } from './dom.ts';
import { Editor } from './editor.ts';
import { MotifDialog } from './motif_dialog.ts';
import { FabricView } from './fabric_view.ts';
import { VOLUME_SIZE, exportFabricPng, exportFabricSvg, exportJson, exportPhrases, exportPng, exportSvg, exportText, exportVolumePng, recall, remember } from './files.ts';
import { FollowView, recallWorks } from './follow_view.ts';
import { Panels } from './panels.ts';
import { PdfView } from './pdf.ts';
import { PhraseBook } from './phrase_book.ts';
import { PICTURE, fillPrint } from './print.ts';
import { SideView } from './side_view.ts';
import { Store, solid, solids, standOf } from './store.ts';
import { KindMenu } from './kind_menu.ts';
import type { State } from './store.ts';
import { TextView } from './text_view.ts';
import { ToolsView } from './tools_view.ts';
import { TranslateDialog } from './translate.ts';
import { VolumeView } from './volume_view.ts';
import { Welcome } from './welcome.ts';
import type { Choice } from './welcome.ts';

const CELL_READABLE = 12;
const CELL_USUAL = 22;
/** En suivi, la page se lit de plus loin. */
const CELL_FOLLOW = 30;

const book = new PhraseBook();
/** Projet vide : une grille de jersey, dont toutes les cases sont blanches. */
const BLANK = { title: 'Sans titre', source: writePattern(newPattern('Sans titre', 20, 20, 'flat')) };
const last = recall(book.all);
const store = new Store({
  doc: last ?? openDocument(BLANK.title, BLANK.source),
  piece: 0, lang: 'fr', text: 'pattern', pdf: null, view: 'chart', volume: true, worn: true, choosing: false, cell: CELL_USUAL, scale: CELL_USUAL, selection: EMPTY, origin: 'panel',
  ...recallWorks(),
});

const status = byId('status');
let hover = '';
let message = '';
function refreshStatus(): void {
  status.textContent = hover || message;
}
function say(text: string): void {
  message = text;
  hover = ''; // un message reste lisible jusqu'au prochain mouvement sur le diagramme
  refreshStatus();
}

new TextView(store, byId('text-tabs'), byId('text'));
new PdfView(store, byId('pdf'));
function point(text: string): void {
  hover = text;
  refreshStatus();
}
const chartView = new ChartView(store, byId('chart-tools'), byId('chart'), point);
const flatView = new FabricView(store, byId('fabric'), point);
const volumeView = new VolumeView(store, byId('fabric'), point);
const knitted = (): FabricView | VolumeView => (solid(store.state) ? volumeView : flatView);
const tool = (textContent: string, title: string, onclick: () => void): HTMLButtonElement => h('button', { className: 'tab', textContent, title, onclick });
const worn = tool('Porté', 'L\'ouvrage tel qu\'il se porte, ou étalé à plat sur le sol', () => store.set({ worn: !store.state.worn }));
const choosing = tool('Sélectionner', 'Glisser choisit les mailles d\'un rectangle ; en 3D, Maj + glisser fait alors tourner', () => store.set({ choosing: !store.state.choosing }));
byId('fabric-tools').append(tool('−', 'Réduire', () => knitted().zoom(1 / 1.3)), tool('+', 'Agrandir', () => knitted().zoom(1.3)),
  tool('Recadrer', 'Voir toute la pièce', () => knitted().fit()), choosing, worn, new KindMenu(store).select);
store.subscribe((s) => {
  worn.hidden = !s.volume || !standOf(s);
  worn.classList.toggle('on', s.worn);
  choosing.classList.toggle('on', s.choosing);
  byId('fabric').classList.toggle('choosing', s.choosing);
});
const editor = new Editor(store, say);
const motifs = new MotifDialog(store, (plans, m, notes) => editor.place(plans, m, notes));
byId('jacquard').onclick = () => motifs.open();
new ToolsView(store, editor, byId('tools'), { host: byId('jacquard-tools'), open: () => motifs.open(), take: () => {
  const refused = motifs.take();
  if (refused !== undefined) say(refused);
} });
const translator = new TranslateDialog(store, book, say);
new SideView(store, { selection: byId('selection'), check: byId('check'), yarn: byId('yarn-need'), legend: byId('legend') }, (phrase) => translator.open(phrase));

const follow = new FollowView(store, byId('follow'), say, refit);
const followToggle = byId('follow-toggle');
followToggle.onclick = () => store.set({ follow: !store.state.follow, view: 'chart', selection: EMPTY });
store.subscribe((s, p) => {
  if (s.follow === p?.follow && (!s.follow || s.piece === p.piece)) return;
  followToggle.textContent = s.follow ? 'Quitter le suivi' : 'Suivre';
  fitChart();
});
/** Place changee pendant le suivi (tablette tournee, patron ecrit montre) : rang en cours de nouveau en vue. */
function refit(): void {
  if (!store.state.follow) return;
  fitChart();
  chartView.revealRow(store.state);
}
window.addEventListener('resize', refit);

// ----- Ouverture -----

function open(name: string, source: string, opts: OpenOptions = {}, piece = 0): void {
  const doc = openDocument(name, source, { phrases: book.all, ...opts });
  store.open(doc, piece);
  say('');
}

/** Toute la largeur si les cases restent lisibles, sans depasser la taille usuelle. */
function fitChart(): void {
  const { follow: following } = store.state;
  chartView.zoom(Math.min(following ? CELL_FOLLOW : CELL_USUAL, Math.max(CELL_READABLE, chartView.fit())));
  if (!following) chartView.home();
}

/** Lit le texte du PDF dans la page (rien n'est envoye) ; le PDF reste ouvert a cote du patron. */
async function openPdf(file: File): Promise<void> {
  say(`${file.name} : lecture…`);
  try {
    const { text, pages } = await pdfText(new Uint8Array(await file.arrayBuffer()), file.name.replace(/\.pdf$/i, '').replace(/_/g, ' '));
    const pdf = { name: file.name, url: URL.createObjectURL(new Blob([file], { type: 'application/pdf' })), page: 1 };
    store.open(openDocument(file.name, text, { pages, phrases: book.all }), 0, pdf);
    fitChart();
    const errors = store.state.doc.reading.filter((d) => d.severity === 'error').length;
    say(`${file.name} : ${errors === 0 ? 'tout est lu' : `${errors} passage${errors > 1 ? 's' : ''} à traduire`} (volet Contrôle)`);
  } catch (e) {
    say(`${file.name} : PDF illisible (${(e as Error).message})`);
  }
}

async function openFile(file: File): Promise<void> {
  welcome.close();
  const head = await file.slice(0, 5).text();
  if (head === '%PDF-') {
    await openPdf(file);
    return;
  }
  const source = await file.text();
  const phrases = readPhrases(source);
  if (phrases) {
    const added = book.add(phrases);
    if (added > 0 && store.state.doc.skipped) reread({});
    say(`${file.name} : ${added} traduction${added > 1 ? 's' : ''} ajoutée${added > 1 ? 's' : ''} sur ${phrases.length}`);
    return;
  }
  const drawn = readMotifs(source);
  if (drawn) {
    motifs.open(drawn);
    return;
  }
  open(file.name, source);
  fitChart();
}

const input = byId('file') as HTMLInputElement;
input.onchange = () => {
  const file = input.files?.[0];
  if (file) void openFile(file);
  input.value = ''; // le meme fichier peut etre rouvert apres correction
};
byId('open').onclick = () => input.click();
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => {
  e.preventDefault();
  const file = e.dataTransfer?.files[0];
  if (file) void openFile(file);
});

const create = new CreateDialog((p) => {
  open(p.title, writePattern(p));
  fitChart();
});
byId('new').onclick = () => create.open();

const resume: Choice[] = last ? [{ id: 'resume', title: 'Reprendre', hint: last.pattern?.title || last.name, run: () => undefined }] : [];
const welcome = new Welcome([
  ...resume,
  { id: 'new', title: 'Nouveau…', hint: 'Un ouvrage calculé d\'après une taille et un échantillon', run: () => create.open() },
  { id: 'open', title: 'Ouvrir un patron…', hint: 'Fichier PDF, texte ou JSON', run: () => input.click(), stays: true },
  { id: 'blank', title: 'Projet vide', hint: 'Une grille de 20 mailles et 20 rangs, à remplir', run: () => {
    open(BLANK.title, BLANK.source);
    fitChart();
  } },
]);
if (!store.state.follow) welcome.open(); // une page rechargee en plein suivi y reste

// ----- Vue du milieu -----

const views = { chart: 'Diagramme', fabric: 'Tricot' } as const;
const viewTabs = (Object.keys(views) as State['view'][]).map((view) =>
  h('button', { className: 'tab', textContent: views[view], onclick: () => store.set({ view }) }));
byId('view-tabs').append(...viewTabs);
store.subscribe((s, p) => {
  if (s.view === p?.view) return;
  (Object.keys(views) as State['view'][]).forEach((view, i) => {
    viewTabs[i]?.classList.toggle('on', s.view === view);
    byId(view).classList.toggle('away', s.view !== view);
    byId(`${view}-tools`).hidden = s.view !== view;
  });
});

const panels = new Panels(store);

// ----- En-tete -----

const pieces = byId('pieces') as HTMLSelectElement;
pieces.onchange = () => store.set({ piece: Number(pieces.value), selection: EMPTY });
const sizes = byId('sizes') as HTMLSelectElement;
const variants = byId('variants') as HTMLSelectElement;
const ways = byId('ways');
const gauge = byId('gauge') as HTMLInputElement;
/** Relit le meme patron dans une autre taille, un autre fil ou avec un autre echantillon. */
function reread(change: OpenOptions): void {
  const { doc, piece, pdf } = store.state;
  store.open(reopen(doc, { phrases: book.all, ...change }), piece, pdf);
  say('');
}
sizes.onchange = () => reread({ size: Number(sizes.value) });
variants.onchange = () => reread({ variant: Number(variants.value) });
gauge.onchange = () => {
  if (gauge.value !== '' && gauge.checkValidity()) reread({ rowsPer10: Number(gauge.value) });
};

/** Une liste par choix que laisse le patron : le texte principal, ou une autre facon de faire. */
function wayLists({ choices: list, ways: taken }: PatternDocument): HTMLElement[] {
  return list.map(({ part, ways: names }, i) => {
    const select = h('select', { onchange: () =>
      reread({ ways: list.map((_, k) => (k === i ? Number(select.value) : taken[k] ?? 0)) }) });
    choices(select, ['texte principal', ...names], taken[i] ?? 0);
    select.title = `Le patron propose une autre façon de faire. Choix : ${select.title}`;
    return h('label', { textContent: `${part || 'Façon'} ` }, select);
  });
}

/** Un champ par longueur que le patron laisse au choix ; vide : la valeur de depart revient. */
function lengthFields({ asked, lengths }: PatternDocument): HTMLElement[] {
  return asked.map(({ line, label, cm }) => {
    const input = h('input', { type: 'number', min: '1', max: '200', step: '0.5', value: cm === undefined ? '' : String(cm), onchange: () => {
      if (!input.checkValidity()) return;
      const { [line]: _, ...others } = lengths;
      reread({ lengths: input.value === '' ? others : { ...others, [line]: Number(input.value) } });
    } });
    return h('label', { title: `Longueur que le patron laisse au choix (ligne ${line})${cm === undefined ? ' : à donner' : ''}` }, `${label} `, input, ' cm');
  });
}

function choices(select: HTMLSelectElement, labels: readonly string[], current: number): void {
  select.replaceChildren(...labels.map((textContent, i) => h('option', { textContent, value: String(i) })));
  select.value = String(current);
  select.title = labels[current] ?? ''; // la liste peut etre trop etroite pour le montrer
  const label = select.closest('label');
  if (label) label.hidden = labels.length < 2;
}

store.subscribe((s: State, p) => {
  if (s.doc !== p?.doc) {
    if (p) remember(s.doc);
    const title = s.doc.pattern?.title || s.doc.name;
    byId('title').textContent = title;
    byId('title').title = title;
    document.title = `${title} — Mailleur ami`;
    choices(sizes, s.doc.sizes, s.doc.size);
    choices(variants, s.doc.variants, s.doc.variant);
    const fields = (): HTMLElement[] => [...ways.querySelectorAll<HTMLElement>('select, input')];
    const focused = fields().findIndex((e) => e === document.activeElement);
    ways.replaceChildren(...wayLists(s.doc), ...lengthFields(s.doc));
    fields()[focused]?.focus();
    (gauge.parentElement as HTMLElement).hidden = !s.doc.skipped;
    gauge.value = s.doc.rowsPer10 === undefined ? '' : String(Math.round(s.doc.rowsPer10 * 10) / 10);
  }
  if (s.doc !== p?.doc || s.piece !== p.piece) {
    choices(pieces, s.doc.fabrics.map((f, i) => f.piece || `pièce ${i + 1}`), s.piece);
  }
  if (s.doc !== p?.doc || s.piece !== p.piece || s.follow !== p.follow) panels.fitHeader();
});

// ----- Export -----

const menu = byId('export') as HTMLDetailsElement;
const printed = byId('print');
const preparePrint = (s: State): void => fillPrint(s, printed, solids(s).flatMap((g) => volumeView.picture(g, PICTURE) ?? []));

/** Le tricot tel que l'onglet le montre : ouvrage en volume, ou piece a plat. */
async function exportKnitted(s: State): Promise<void> {
  const subject = solid(s);
  if (!subject) return exportFabricPng(s);
  if (!await volumeView.shape(subject)) return;
  const picture = volumeView.picture(subject, VOLUME_SIZE);
  if (!picture) throw new Error('le navigateur refuse une image en volume de plus');
  await exportVolumePng(s, subject, picture);
}

const FLAT_SVG = 'Tricot SVG';
const exports: [string, (s: State) => void | Promise<void>][] = [
  ['Patron (JSON)', exportJson], ['Texte', exportText], ['Diagramme SVG', exportSvg], ['Diagramme PNG', exportPng],
  [FLAT_SVG, exportFabricSvg], ['Tricot PNG', exportKnitted],
  ['Traductions (JSON)', () => exportPhrases(book.all)],
  ['Imprimer, PDF…', async () => {
    // Le patron peut changer pendant le calcul : on imprime celui qui est montre a la fin
    for (let s: State | undefined; s?.doc !== store.state.doc || s.worn !== store.state.worn;) {
      s = store.state;
      for (const g of solids(s)) await volumeView.shape(g);
    }
    window.print(); // la page se remplit a `beforeprint`
  }],
];
byId('export-menu').append(...exports.map(([textContent, run]) => h('button', { textContent, onclick: async () => {
  menu.open = false;
  try {
    await run(store.state);
  } catch (e) {
    say(`Export impossible : ${(e as Error).message}`);
  }
} })));
window.addEventListener('beforeprint', () => preparePrint(store.state));
// Un ouvrage en volume n'a pas de dessin en traits
const flatSvg = [...byId('export-menu').children].find((b) => b.textContent === FLAT_SVG) as HTMLButtonElement;
store.subscribe((s) => { flatSvg.hidden = solid(s) !== undefined; });
document.addEventListener('click', (e) => {
  if (!menu.contains(e.target as Node)) menu.open = false;
});

document.addEventListener('keydown', (e) => {
  const { target } = e;
  if (document.querySelector('dialog[open]') || target instanceof HTMLInputElement || target instanceof HTMLSelectElement) return;
  if (e.key === 'Escape') store.select(EMPTY, 'panel');
  else if (store.state.follow) {
    // Aucune modification en suivi ; espace et entree gardent leur role sur un bouton.
    const pressed = target instanceof HTMLElement && target.closest('button, summary') !== null;
    if (['ArrowUp', 'PageDown'].includes(e.key) || (!pressed && [' ', 'Enter'].includes(e.key))) follow.move(1);
    else if (['ArrowDown', 'PageUp', 'Backspace'].includes(e.key)) follow.move(-1);
    else return;
  }
  else if (e.key === 'Delete' || e.key === 'Backspace') editor.remove();
  else if ((e.ctrlKey || e.metaKey) && !e.altKey) {
    const key = e.key.toLowerCase();
    // Du texte choisi dans la page se copie comme partout.
    const words = !(window.getSelection()?.isCollapsed ?? true);
    if (key === 'z' && !e.shiftKey) editor.undo();
    else if (key === 'y' || key === 'z') editor.redo();
    else if (key === 'c' && !words) editor.copy();
    else if (key === 'v') editor.paste();
    else return;
  } else return;
  e.preventDefault();
});
