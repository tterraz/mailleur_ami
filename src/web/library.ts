// Ouvrages gardes dans le navigateur (IndexedDB), un enregistrement chacun, et leurs PDF a part : un rang fait ne les
// recrit pas. Tout est aussi en memoire, ou la page le lit sans attendre.

import type { PackedWork, PdfData, SavedWork } from '../app/index.ts';

const NAME = 'mailleur-ami';
const WORKS = 'ouvrages';
const PDFS = 'pdf';

/** Ce que les autres onglets doivent savoir. */
type News = { put: SavedWork } | { removed: string };

function done<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((ok, fail) => {
    request.onsuccess = () => ok(request.result);
    request.onerror = () => fail(request.error);
  });
}

export class Library {
  private readonly db: IDBDatabase | undefined;
  private readonly works: Map<string, SavedWork>;
  private readonly tabs = new BroadcastChannel(NAME);
  /** Faux si le navigateur n'a pas pu garder le dernier changement : il est perdu en quittant la page. */
  kept: boolean;
  /** `kept` a change. */
  onkept: () => void = () => undefined;
  /** Ouvrage change dans un autre onglet. */
  onnews: (work: SavedWork) => void = () => undefined;

  private constructor(db: IDBDatabase | undefined, works: readonly SavedWork[]) {
    this.db = db;
    this.kept = db !== undefined;
    this.works = new Map(works.map((w) => [w.id, w]));
    this.tabs.onmessage = ({ data }: MessageEvent<News>) => {
      if ('removed' in data) this.works.delete(data.removed);
      else {
        this.works.set(data.put.id, data.put);
        this.onnews(data.put);
      }
    };
  }

  /** Sans stockage (navigation privee, refus), les ouvrages durent le temps de la page. */
  static async open(): Promise<Library> {
    try {
      const request = indexedDB.open(NAME, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore(WORKS, { keyPath: 'id' });
        request.result.createObjectStore(PDFS);
      };
      const db = await done(request);
      db.onversionchange = () => db.close(); // une version suivante de la page, dans un autre onglet
      return new Library(db, await done<SavedWork[]>(db.transaction(WORKS).objectStore(WORKS).getAll()));
    } catch {
      return new Library(undefined, []);
    }
  }

  /** Le dernier ouvert d'abord. */
  get all(): SavedWork[] {
    return [...this.works.values()].sort((a, b) => b.when - a.when);
  }

  get(id: string): SavedWork | undefined {
    return this.works.get(id);
  }

  /** Ouvrage le plus recent tire de ce fichier. */
  from(source: string): SavedWork | undefined {
    return this.all.find((w) => w.doc['source'] === source);
  }

  /** L'ecriture part aussitot : fermer la page juste apres ne la perd pas. */
  async put(work: SavedWork): Promise<boolean> {
    this.works.set(work.id, work);
    this.tell({ put: work });
    return this.note(await this.write(WORKS, (s) => s.put(work)));
  }

  private note(kept: boolean): boolean {
    if (kept !== this.kept) {
      this.kept = kept;
      this.onkept();
    }
    return kept;
  }

  /** De la place vient de se faire : range ce que le navigateur avait refuse. */
  private async retry(): Promise<void> {
    if (!this.kept) this.note(await this.write(WORKS, (s) => { for (const w of this.works.values()) s.put(w); }));
  }

  putPdf(id: string, pdf: PdfData): Promise<boolean> {
    return this.write(PDFS, (s) => s.put(pdf, id));
  }

  async pdf(id: string): Promise<PdfData | undefined> {
    try {
      return this.db && await done<PdfData | undefined>(this.db.transaction(PDFS).objectStore(PDFS).get(id));
    } catch {
      return undefined;
    }
  }

  async copyPdf(from: string, to: string): Promise<void> {
    const pdf = await this.pdf(from);
    if (pdf) await this.putPdf(to, pdf);
  }

  /** Octets de chaque PDF garde, lus un a un. */
  async pdfSizes(): Promise<Map<string, number>> {
    const sizes = new Map<string, number>();
    if (!this.db) return sizes;
    const request = this.db.transaction(PDFS).objectStore(PDFS).openCursor();
    return new Promise((end) => {
      request.onerror = () => end(sizes);
      request.onsuccess = () => {
        const at = request.result;
        if (!at) {
          end(sizes);
          return;
        }
        sizes.set(String(at.key), (at.value as PdfData).bytes.length);
        at.continue();
      };
    });
  }

  /** L'ouvrage reste, sans son PDF ; rend de quoi le remettre. */
  async removePdf(id: string): Promise<PdfData | undefined> {
    const pdf = await this.pdf(id);
    await this.write(PDFS, (s) => s.delete(id));
    await this.retry();
    return pdf;
  }

  async pack(work: SavedWork): Promise<PackedWork> {
    return { work, pdf: await this.pdf(work.id) };
  }

  async unpack({ work, pdf }: PackedWork): Promise<void> {
    await this.put(work);
    if (pdf) await this.putPdf(work.id, pdf);
  }

  /** Rend de quoi le retablir. */
  async remove(work: SavedWork): Promise<PackedWork> {
    const packed = await this.pack(work);
    this.works.delete(work.id);
    this.tell({ removed: work.id });
    await this.write(WORKS, (s) => s.delete(work.id));
    await this.write(PDFS, (s) => s.delete(work.id));
    await this.retry();
    return packed;
  }

  private tell(news: News): void {
    this.tabs.postMessage(news);
  }

  private async write(store: string, act: (s: IDBObjectStore) => void): Promise<boolean> {
    if (!this.db) return false;
    try {
      const t = this.db.transaction(store, 'readwrite');
      act(t.objectStore(store));
      return await new Promise((end) => {
        t.oncomplete = () => end(true);
        t.onabort = () => end(false); // stockage plein
      });
    } catch {
      return false;
    }
  }
}
