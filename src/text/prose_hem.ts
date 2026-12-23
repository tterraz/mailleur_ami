// Ourlets d'un tricot en rond : « Purl 1 round, knit 2 rounds 3 times », et rabattage en i-cord (« provisionally CO 3 for
// I-cord BO », « work the I-cord BO ») : une piece de quelques mailles qui prend une a une celles de l'aiguille ou du montage
// provisoire. Ses deux bouts se greffent ensuite (`prose_graft.ts`).

import type { Item, Row, SourceEdge } from '../model/pattern.ts';
import type { Lang } from './lexicon.ts';
import { readNumber } from './lexicon.ts';
import { ProseRaglan } from './prose_raglan.ts';

interface Words {
  /** Mailles de l'i-cord : (1). */
  cast: RegExp;
  provisional: RegExp;
  method: string;
  work: RegExp;
  /** Mailles du col, sur le fil du montage provisoire. */
  neck: RegExp;
  /** (1) point, (2) tours, (3) point, (4) tours, (5) fois. */
  ridges: RegExp;
  purl: RegExp;
  /** Montage en rond et premiers tours dans la meme phrase : (1) fermer en rond, (2) les tours. */
  join: RegExp;
}

const CORD = String.raw`i-?\s?cord`;
const RND = String.raw`(?:rounds?|rnds?)`;
const EACH = String.raw`(k|knit|p|purl)\s+(\w+)\s+${RND}`;
const TR = String.raw`(\w+)\s+tours?\s+(?:[àa]\s+l['’])?(end|env)\p{L}*\.?`;

const HEM: Record<Lang, Words> = {
  en: {
    cast: new RegExp(String.raw`^(?:(?:with|using)\b.*?)?(?:provisionally\s+)?(?:co|cast\s+on)\s+(\d+)\s*(?:sts?\s+|stitches\s+)?for\s+(?:the\s+|an?\s+)?${CORD}`, 'i'),
    provisional: /\bprovisional/i,
    method: 'provisional',
    work: new RegExp(String.raw`\b(?:work|make)\s+(?:the\s+|an?\s+)?${CORD}\s+(?:bo|bind[\s-]?off|cast[\s-]?off)\b`, 'i'),
    neck: /^(?:transfer|place|slip|put|return)\s+(?:the\s+)?neck\s+(?:sts|stitches)\s+from\s+(?:the\s+)?(?:waste|scrap)\s+yarn\b/i,
    ridges: new RegExp(String.raw`^${EACH}\s*,?\s*(?:(?:and|then)\s+)?${EACH}\s*,?\s*(\w+)\s+times\.?$`, 'i'),
    purl: /^p/i,
    join: new RegExp(String.raw`^(.*\bjoin\b.*\bin\s+the\s+round),?\s+and\s+((?:k|knit|p|purl)\s+\w+\s+${RND})\.?$`, 'i'),
  },
  fr: {
    cast: new RegExp(String.raw`^(?:avec\b.*?)?mont(?:er|ez)\s+(\d+)\s*m(?:ailles?)?\.?\s.*\bpour\s+(?:le\s+rabattage\s+en\s+|l['’]\s*)?${CORD}`, 'i'),
    provisional: /\bprovisoire/i,
    method: 'montage provisoire',
    work: new RegExp(String.raw`\b(?:rabatt(?:re|ez)|rabattage)\b.*\ben\s+${CORD}\b`, 'i'),
    neck: /^(?:reprendre|reprenez|remett(?:re|ez))\s+les\s+m(?:ailles)?\.?\s+(?:de\s+l['’]encolure|du\s+col)\b.*\b(?:provisoire|fil)\b/i,
    ridges: new RegExp(String.raw`^${TR}\s*,?\s*(?:puis\s+)?${TR}\s*,?\s*(\w+)\s+fois\.?$`, 'iu'),
    purl: /^env/i,
    join: /^(.*\b(?:joindre|fermer|fermez)\s+en\s+rond),?\s+et\s+((?:tricoter|tricotez)\s+\w+\s+tours?\s+(?:[àa]\s+l['’])?end\w*\.?)\.?$/i,
  },
};

export abstract class ProseHem extends ProseRaglan {
  /** I-cord annonce, pas encore tricote. */
  private cord: { n: number; method?: string } | undefined;
  /** Mailles du montage provisoire remises sur l'aiguille. */
  private neck: SourceEdge | undefined;

  protected override edgeStep(s: string): boolean {
    return this.joinAndKnit(s) || this.cordCast(s) || (this.started && (this.neckBack(s) || this.cordOff(s) || this.ridges(s))) || super.edgeStep(s);
  }

  /** « Join to work in the round and knit one round. » : deux instructions. */
  private joinAndKnit(s: string): boolean {
    const m = this.started ? HEM[this.lang].join.exec(s) : null;
    if (!m) return false;
    for (const x of [m[1], m[2]] as string[]) this.sentence(`${x.charAt(0).toUpperCase()}${x.slice(1).replace(/\.$/, '')}.`);
    return true;
  }

  // ----- Rabattage en i-cord -----

  private cordCast(s: string): boolean {
    const w = HEM[this.lang];
    const m = this.started ? w.cast.exec(s) : null;
    if (!m) return false;
    this.cord = { n: Number(m[1]), ...(w.provisional.test(s) ? { method: w.method } : {}) };
    return true;
  }

  private neckBack(s: string): boolean {
    if (!HEM[this.lang].neck.test(s)) return false;
    const from = this.drafts.find((d) => d.piece.cord !== true && /provi/i.test(d.piece.castOn?.method ?? ''));
    if (!from) return this.lost(s);
    this.neck = { take: 'cast-on', of: from.piece.name, n: from.piece.castOn?.n ?? 0 };
    return true;
  }

  /** Une maille de l'aiguille tricotee avec la derniere de l'i-cord, a chaque rang. */
  private cordOff(s: string): boolean {
    if (!HEM[this.lang].work.test(s)) return false;
    const { cord } = this;
    const from = this.current();
    const live = this.neck ? undefined : this.live();
    if (from.piece.name === '') from.piece.name = this.lang === 'fr' ? 'Début' : 'Start';
    const beside: SourceEdge | undefined = this.neck ?? (live ? { take: 'needle', of: from.piece.name, n: live } : undefined);
    if (!cord || cord.n < 2 || !beside) return this.lost(s);
    const base = `${this.section ?? from.piece.name} (i-cord)`;
    const d = this.begin();
    let name = base;
    for (let k = 2; this.drafts.some((x) => x !== d && x.piece.name === name); k++) name = `${base} ${k}`;
    d.piece = { ...d.piece, name, construction: 'round', cord: true, castOn: { n: cord.n, ...(cord.method === undefined ? {} : { method: cord.method }) }, beside: [beside] };
    this.heading = undefined;
    const row: Item[] = [{ st: 'k', n: cord.n - 1 }, { st: 'jssk' }];
    d.spans.push({ block: { repeat: [{ row }], times: beside.n } });
    d.next = beside.n + 1;
    this.closed = true;
    this.cord = this.neck = undefined;
    this.report('warning', 'cord-off', `« ${name} » : ${beside.n} mailles ${beside.take === 'needle' ? `de « ${beside.of} »` : `du montage provisoire de « ${beside.of} »`
    } rabattues par un i-cord de ${cord.n} mailles, une par rang, avec un surjet`);
    return true;
  }

  // ----- Tours repetes -----

  private ridges(s: string): boolean {
    const w = HEM[this.lang];
    const m = w.ridges.exec(s);
    if (!m || this.current().piece.construction !== 'round') return false;
    const en = this.lang === 'en';
    const [st1, n1, st2, n2] = (en ? [m[1], m[2], m[3], m[4]] : [m[2], m[1], m[4], m[3]]) as [string, string, string, string];
    const [a, b, times] = [n1, n2, m[5] as string].map((x) => readNumber(x.toLowerCase())) as [number?, number?, number?];
    if (!a || !b || !times) return false;
    const rows = (st: string, n: number): Row[] => Array.from({ length: n }, () => ({ row: [{ st: w.purl.test(st) ? 'p' : 'k', until: 0 }] }));
    this.add(Array.from({ length: times }, () => [...rows(st1, a), ...rows(st2, b)]).flat());
    this.report('warning', 'ambiguous-times', `« ${s} » lu comme ${times} fois les ${a + b} tours ensemble, ${times * (a + b)} tours en tout`);
    return true;
  }
}
