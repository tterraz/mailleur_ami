// Application : en-tete (patron, piece, taille, fichiers) et mise en place des vues.

import { EMPTY, gift, nameOf, openDocument, openSaved, originOf, progressLine, readLibrary, reopen, reread, saveWork, worksWithout } from '../app/index.ts';
import type { OpenOptions, PackedWork, PatternDocument, PdfData, SavedWork } from '../app/index.ts';
import { newPattern } from '../base/index.ts';
import { motifPart } from '../chart/index.ts';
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
import { VOLUME_SIZE, exportFabricPng, exportFabricSvg, exportJson, exportLibrary, exportPhrases, exportPng, exportSvg, exportText, exportVolumePng, shareWork, sharing } from './files.ts';
import type { Send } from './files.ts';
import { FollowView, wasFollowing } from './follow_view.ts';
import { adoptLegacy, forgetLegacy } from './legacy.ts';
import { Library } from './library.ts';
import { LibraryDialog } from './library_dialog.ts';
import { Panels } from './panels.ts';
import { PdfView } from './pdf.ts';
import { PhraseBook } from './phrase_book.ts';
import { PICTURE, fillPrint } from './print.ts';
import { SheetDialog } from './sheet_dialog.ts';
import { SideView } from './side_view.ts';
import { Store, currentChart, currentFabric, reversible, shownChart, solid, solids, standOf } from './store.ts';
import { KindMenu } from './kind_menu.ts';
import type { PdfFile, State } from './store.ts';
import { TextView } from './text_view.ts';
import { SymbolsDialog } from './symbols_dialog.ts';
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
/** Identifiant d'un ouvrage commence ici : deux projets vides ont la meme source. */
const newId = (): string => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
const blank = (): PatternDocument => openDocument(BLANK.title, BLANK.source, { id: newId(), own: true });
const library = await Library.open();
const earlier = await adoptLegacy(library, book.all);
const [latest] = library.all;
const last = latest && openSaved(latest.doc, book.all, latest.id);
const store = new Store({
  doc: last ?? blank(),
  piece: last && latest.piece < last.fabrics.length ? latest.piece : 0, lang: 'fr', text: 'pattern', pdf: null, view: 'chart', volume: true, worn: true, choosing: false, back: false, motif: null, cell: CELL_USUAL, scale: CELL_USUAL, selection: EMPTY, origin: 'panel',
  works: { ...earlier, ...latest?.progress }, follow: wasFollowing(),
});

const status = byId('status');
let hover = '';
let message = '';
function refreshStatus(): void {
  status.textContent = hover || message || (library.kept ? '' : 'Ouvrages non gardés : ce navigateur refuse le stockage, ou il est plein. Dans « Ouvrages… », faire de la place ou les exporter avant de quitter la page.');
}
function say(text: string): void {
  message = text;
  hover = ''; // un message reste lisible jusqu'au prochain mouvement sur le diagramme
  refreshStatus();
}

library.onkept = () => say('');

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
const byTouch = tool('Sélectionner', 'Glisser le doigt choisit un rectangle de cases ; deux doigts déplacent et agrandissent', () => store.set({ choosing: !store.state.choosing }));
byTouch.classList.add('by-touch');
const backs = [0, 1].map(() => tool('Dos', 'Tricot double : montrer l\'autre face, en couleurs inversées', () => store.set({ back: !store.state.back })));
const alone = tool('Motif seul', 'Une répétition du motif, sans le reste de la pièce ; ou les mailles choisies, si elles forment un rectangle', () => {
  const { motif, selection } = store.state;
  const chart = currentChart(store.state);
  const part = motif || !chart ? undefined : motifPart(chart, selection.nodes);
  store.set({ motif: part ?? null });
  fitChart();
  const crop = shownChart(store.state);
  if (!part || !crop) {
    say('');
    return;
  }
  const word = crop.construction === 'round' ? 'tours' : 'rangs';
  say(`Motif seul : ${crop.width} m. × ${crop.rows.length} ${word}, à partir du ${word.slice(0, -1)} ${crop.rows[0]?.number}. « Exporter » et l'impression le donnent aussi.`);
});
byId('chart-tools').append(byTouch, alone, backs[0] as HTMLElement);
byId('fabric-tools').append(tool('−', 'Réduire', () => knitted().zoom(1 / 1.3)), tool('+', 'Agrandir', () => knitted().zoom(1.3)),
  tool('Recadrer', 'Voir toute la pièce', () => knitted().fit()), choosing, backs[1] as HTMLElement, worn, new KindMenu(store).select);
store.subscribe((s) => {
  worn.hidden = !s.volume || !standOf(s);
  const chart = currentChart(s);
  alone.hidden = s.follow || !chart || (!s.motif && !motifPart(chart, s.selection.nodes));
  alone.classList.toggle('on', s.motif !== null);
  alone.setAttribute('aria-pressed', String(s.motif !== null));
  worn.classList.toggle('on', s.worn);
  for (const b of backs) {
    b.hidden = !currentFabric(s)?.double;
    b.classList.toggle('on', s.back);
    b.setAttribute('aria-pressed', String(s.back));
  }
  const subject = solid(s);
  if (subject) (backs[1] as HTMLElement).hidden = !reversible(subject.fabrics);
  for (const b of [choosing, byTouch]) {
    b.classList.toggle('on', s.choosing);
    b.setAttribute('aria-pressed', String(s.choosing));
  }
  byId('views').classList.toggle('choosing', s.choosing);
});
const editor = new Editor(store, say);
const motifs = new MotifDialog(store, (plans, m, notes, technique, face) => {
  store.set({ motif: null });
  editor.place(plans, m, notes, technique, face);
});
byId('jacquard').onclick = () => motifs.open();
const sheet = new SheetDialog(store, say);
new ToolsView(store, editor, byId('tools'), { host: byId('jacquard-tools'), open: () => motifs.open(), take: () => {
  const refused = motifs.take();
  if (refused !== undefined) say(refused);
} }, () => sheet.open());
const translator = new TranslateDialog(store, book, say, show);
const symbols = new SymbolsDialog(store, book, (doc, message) => translator.show(doc, message));
new SideView(store, { selection: byId('selection'), check: byId('check'), yarn: byId('yarn-need'), legend: byId('legend') }, (phrase) => translator.open(phrase), () => symbols.open());

const follow = new FollowView(store, byId('follow'), refit);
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

/** Ouvrage commence dans l'application. */
function start(doc: PatternDocument, works = store.state.works): void {
  store.open(doc, 0, null, works);
  fitChart();
  say('');
}

/** Rouvre un ouvrage ou il en etait ; `pdf` : deja lu, sinon celui qui est garde viendra. */
function openWork(work: SavedWork, pdf: PdfFile | null = null): boolean {
  const doc = openSaved(work.doc, book.all, work.id);
  if (!doc) {
    say(`« ${nameOf(work)} » : ouvrage illisible`);
    return false;
  }
  store.open(doc, work.piece, pdf, { ...store.state.works, ...work.progress });
  fitChart();
  say('');
  return true;
}

const KNOWN = 'déjà dans « Mes ouvrages », repris où il en était';
/** Ouvre un fichier ; le meme fichier retrouve son dernier ouvrage. Vrai s'il y etait deja. */
function openSource(name: string, source: string, opts: OpenOptions = {}, pdf: PdfFile | null = null): boolean {
  const known = library.from(source);
  if (known && openWork(known, pdf)) return true;
  store.open(openDocument(name, source, { phrases: book.all, ...opts }), 0, pdf);
  fitChart();
  return false;
}

/** Toute la largeur si les cases restent lisibles, sans depasser la taille usuelle. */
function fitChart(): void {
  const { follow: following, motif } = store.state;
  chartView.zoom(Math.min(following || motif ? CELL_FOLLOW : CELL_USUAL, Math.max(CELL_READABLE, chartView.fit())));
  if (!following) chartView.home();
}

const pdfFile = ({ name, bytes }: PdfData): PdfFile => ({ name, url: URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })), page: 1 });

/** Lit le texte du PDF dans la page (rien n'est envoye) ; le PDF reste ouvert a cote du patron. */
async function openPdf(file: File): Promise<void> {
  say(`${file.name} : lecture…`);
  const bytes = async (): Promise<PdfData['bytes']> => new Uint8Array(await file.arrayBuffer());
  try {
    const { text, pages } = await pdfText(await bytes(), file.name.replace(/\.pdf$/i, '').replace(/_/g, ' '));
    const known = openSource(file.name, text, { pages }, pdfFile({ name: file.name, bytes: await bytes() }));
    const { id } = store.state.doc;
    const errors = store.state.doc.reading.filter((d) => d.severity === 'error').length;
    say(`${file.name} : ${errors === 0 ? 'tout est lu' : `${errors} passage${errors > 1 ? 's' : ''} à traduire`} (volet Contrôle)${known ? ` ; ${KNOWN}` : ''}`);
    if (!await library.putPdf(id, { name: file.name, bytes: await bytes() }) && library.kept) say(`${file.name} : patron gardé, mais pas son PDF (stockage plein ou refusé)`);
  } catch (e) {
    say(`${file.name} : PDF illisible (${(e as Error).message})`);
  }
}

async function openFile(file: File): Promise<void> {
  welcome.close();
  shelf.close();
  const head = await file.slice(0, 5).text();
  if (head === '%PDF-') {
    await openPdf(file);
    return;
  }
  const source = await file.text();
  const phrases = readPhrases(source);
  if (phrases) {
    const added = book.add(phrases);
    if (added > 0 && store.state.doc.skipped) change({});
    say(`${file.name} : ${added} traduction${added > 1 ? 's' : ''} ajoutée${added > 1 ? 's' : ''} sur ${phrases.length}`);
    return;
  }
  const drawn = readMotifs(source);
  if (drawn) {
    motifs.open(drawn);
    return;
  }
  const packed = readLibrary(source);
  if (packed) {
    await importWorks(packed.works, packed.phrases);
    return;
  }
  say(openSource(file.name, source) ? `${file.name} : ${KNOWN}` : '');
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
  start(openDocument(p.title, writePattern(p), { id: newId(), own: true }));
});
byId('new').onclick = () => create.open();

// ----- Mes ouvrages -----

/** Avancement qui n'est pas a ranger : recu d'un autre onglet, ou sans l'ouvrage supprime. */
let settled: State['works'] | undefined;
store.subscribe((s, p) => {
  const other = s.doc.id !== p?.doc.id;
  if (other && !s.pdf) void showPdf(s.doc.id);
  if (!p || (s.doc === p.doc && s.piece === p.piece && (s.works === p.works || s.works === settled))) return;
  // Un projet vide n'est range qu'une fois touche
  if (other && s.doc.source === BLANK.source && !library.get(s.doc.id)) return;
  void library.put(saveWork(s.doc, s.works, Date.now(), { piece: s.piece, label: library.get(s.doc.id)?.label }));
});
library.onnews = (work) => {
  if (work.id !== store.state.doc.id) return;
  settled = { ...store.state.works, ...work.progress };
  store.set({ works: settled });
};

/** PDF garde avec l'ouvrage montre. */
async function showPdf(id: string): Promise<void> {
  const pdf = await library.pdf(id);
  if (pdf && store.state.doc.id === id && !store.state.pdf) store.set({ pdf: pdfFile(pdf) });
}

/** Ajoute les ouvrages d'un fichier ; de deux etats du meme, le plus recent reste. */
async function importWorks(works: readonly PackedWork[], phrases: ReturnType<typeof readPhrases>): Promise<void> {
  book.add(phrases ?? []);
  const news = works.filter(({ work }) => (library.get(work.id)?.when ?? -1) < work.when);
  for (const w of news) await library.unpack(w);
  const shown = news.find(({ work }) => work.id === store.state.doc.id);
  if (shown) openWork(shown.work);
  const same = works.length - news.length;
  shelf.open(`${news.length} ouvrage${news.length > 1 ? 's' : ''} importé${news.length > 1 ? 's' : ''}${same > 0 ? `, ${same} déjà à jour` : ''}.`);
}

const shelf = new LibraryDialog(library, {
  open: (work) => {
    if (work.id !== store.state.doc.id && !openWork(work)) return;
    shelf.close();
    welcome.close();
  },
  again: async (work) => {
    const { edited: _, ...original } = work.doc;
    const doc = openSaved(original, book.all, newId());
    if (!doc) return;
    await library.copyPdf(work.id, doc.id);
    start(doc);
    shelf.close();
    welcome.close();
  },
  removed: ({ id }) => {
    forgetLegacy(id);
    settled = worksWithout(store.state.works, id);
    if (id === store.state.doc.id) start(blank(), settled);
    else store.set({ works: settled });
  },
  renamed: () => showTitle(store.state),
  import: () => input.click(),
  export: async () => {
    const works: PackedWork[] = [];
    for (const w of library.all) works.push(await library.pack(w));
    exportLibrary(works, book.all);
  },
  current: () => store.state.doc.id,
});
byId('works').onclick = () => shelf.open();

const resume: Choice[] = last ? [{ id: 'resume', title: 'Reprendre', hint: nameOf(latest), run: () => undefined }] : [];
const welcome = new Welcome([
  ...resume,
  ...(library.all.length > 1 ? [{ id: 'works', title: 'Mes ouvrages…', hint: `${library.all.length} ouvrages gardés dans ce navigateur`, run: () => shelf.open(), stays: true }] : []),
  { id: 'new', title: 'Nouveau…', hint: 'Un ouvrage calculé d\'après une taille et un échantillon', run: () => create.open() },
  { id: 'open', title: 'Ouvrir un patron…', hint: 'Fichier PDF, texte ou JSON', run: () => input.click(), stays: true },
  { id: 'blank', title: 'Projet vide', hint: 'Une grille de 20 mailles et 20 rangs, à remplir', run: () => {
    start(blank());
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
/** Montre le meme patron, relu autrement ; vrai s'il devient un autre ouvrage, a cote de celui d'avant (`reread`). */
function show(next: PatternDocument): boolean {
  const { doc: before, piece, pdf, works } = store.state;
  const r = reread(works, before, next, newId(), Date.now());
  if (r.apart) void library.copyPdf(before.id, r.doc.id);
  store.open(r.doc, piece, pdf, r.works);
  return r.apart;
}

/** Relit le meme patron dans une autre taille, un autre fil ou avec un autre echantillon. */
function change(opts: OpenOptions): void {
  const apart = show(reopen(store.state.doc, { phrases: book.all, ...opts }));
  say(apart ? 'Nouvel ouvrage : le précédent reste dans « Mes ouvrages », avec ses modifications et son avancement' : '');
}
sizes.onchange = () => change({ size: Number(sizes.value) });
variants.onchange = () => change({ variant: Number(variants.value) });
gauge.onchange = () => {
  if (gauge.value !== '' && gauge.checkValidity()) change({ rowsPer10: Number(gauge.value) });
};

/** Une liste par choix que laisse le patron : le texte principal, ou une autre facon de faire. */
function wayLists({ choices: list, ways: taken }: PatternDocument): HTMLElement[] {
  return list.map(({ part, ways: names }, i) => {
    const select = h('select', { onchange: () =>
      change({ ways: list.map((_, k) => (k === i ? Number(select.value) : taken[k] ?? 0)) }) });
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
      change({ lengths: input.value === '' ? others : { ...others, [line]: Number(input.value) } });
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

function showTitle({ doc }: State): void {
  const title = library.get(doc.id)?.label ?? (doc.pattern?.title || doc.name);
  byId('title').textContent = title;
  byId('title').title = title;
  document.title = `${title} — Mailleur ami`;
}

store.subscribe((s: State, p) => {
  if (s.doc !== p?.doc) {
    showTitle(s);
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
const preparePrint = (s: State): void => fillPrint(s, printed, solids(s).flatMap((g) => (reversible(g.fabrics) ? [false, true] : [false])
  .flatMap((back) => volumeView.picture({ ...g, back }, PICTURE) ?? [])));

/** Le tricot tel que l'onglet le montre : ouvrage en volume, ou piece a plat. */
async function exportKnitted(s: State, send?: Send): Promise<void> {
  const subject = solid(s);
  if (!subject) return exportFabricPng(s, send);
  if (!await volumeView.shape(subject)) return;
  const picture = volumeView.picture(subject, VOLUME_SIZE);
  if (!picture) throw new Error('le navigateur refuse une image en volume de plus');
  await exportVolumePng(s, subject, picture, send);
}

const SAVED = 'fichier téléchargé, à joindre à un message';
/** Un ouvrage commence ici part en entier ; un patron publie reste chez qui l'a. */
async function sharePattern({ doc }: State): Promise<void> {
  const origin = originOf(doc);
  if (origin === 'read') {
    say('Patron tiré d\'un document publié : il n\'est pas partagé. « Partager mon avancement » envoie une image du tricot');
    return;
  }
  if (origin === 'unknown' && !window.confirm('Ce patron vient d\'un fichier. Est-ce ta création, ou un patron que tu as le droit de donner ?')) return;
  const sent = await shareWork(gift(doc, newId(), Date.now(), library.get(doc.id)?.label));
  if (sent !== 'cancelled') say(sent === 'sent' ? 'Patron partagé' : `Patron : ${SAVED}`);
}

/** L'image du tricot, et ou il en est. */
async function shareProgress(s: State): Promise<void> {
  const line = progressLine(s.doc, s.works, s.piece, library.get(s.doc.id)?.label);
  await exportKnitted(s, sharing(line, (r) => {
    if (r !== 'cancelled') say(r === 'sent' ? 'Avancement partagé' : `${line} : image téléchargée, à joindre à un message`);
  }));
}

const FLAT_SVG = 'Tricot SVG';
const exports: [string, (s: State) => void | Promise<void>][] = [
  ['Partager le patron…', sharePattern], ['Partager mon avancement…', shareProgress],
  ['Patron (JSON)', exportJson], ['Texte', exportText], ['Diagramme SVG', exportSvg], ['Diagramme PNG', exportPng],
  [FLAT_SVG, exportFabricSvg], ['Tricot PNG', (s) => exportKnitted(s)],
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
