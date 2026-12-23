// PDF ouvert, montre par le lecteur du navigateur.

import { h } from './dom.ts';
import type { State, Store } from './store.ts';

/** Volet du PDF : le lecteur n'est refait que pour un autre fichier ou une autre page. */
export class PdfView {
  constructor(store: Store, host: HTMLElement) {
    store.subscribe((s: State, p) => {
      host.hidden = s.text !== 'pdf';
      if (s.pdf === (p?.pdf ?? null)) return;
      host.replaceChildren(...(s.pdf ? [h('iframe', { src: `${s.pdf.url}#page=${s.pdf.page}`, title: s.pdf.name })] : []));
      if (p?.pdf && p.pdf.url !== s.pdf?.url) URL.revokeObjectURL(p.pdf.url);
    });
  }
}
