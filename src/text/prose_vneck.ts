// Encolure en V d'un pull de haut en bas : bordure relevee tout autour, a raison de tant de mailles pour tant de rangs, en
// cotes, avec une maille endroit au centre du V et des diminutions de part et d'autre.

import type { Item, Row, Source } from '../model/pattern.ts';
import { ProseFlow } from './prose_flow.ts';
import type { Opening } from './prose_flow.ts';
import { foldItems, merged } from './row_tools.ts';

type Rib = 'k' | 'p';

export abstract class ProseVneck extends ProseFlow {
  /** Mailles relevees par rang, d'apres la bordure decrite. */
  protected neckRate: number | undefined;

  protected override opened(s: string): boolean {
    return super.opened(s) || this.vneck(s);
  }

  /** Un autre col garde ses proportions. */
  protected override setAside(s: string): void {
    super.setAside(s);
    const m = this.fw.neck.exec(s.trim());
    if (m) this.neckRate = Number(m[1]) / Number(m[2]);
  }

  /** « Relever des mailles le long de l'encolure (environ 3 mailles pour 4 rangs…), cotes torses 1/1… » */
  private vneck(s: string): boolean {
    const { fw } = this;
    const text = s.trim();
    const m = fw.neck.exec(text);
    const { closedTop } = this;
    if (!m || !closedTop) return false;
    const every = fw.every.exec(text);
    if (!every || !fw.rib.test(text) || !fw.centre.test(text)) return this.lost(text);
    const rate = Number(m[1]) / Number(m[2]);
    const picked = this.around(closedTop, rate);
    if (!picked) return this.lost(text);
    const { start, before, after } = picked;
    const n = Number(every[2]);
    const d = this.from(start, true, 0);
    this.add(ribbing(before, after, n, fw.twisted.test(text)));
    const total = before + 1 + after;
    const less = Math.floor(n / 2);
    this.report('warning', 'picked-up', `« ${d.piece.name} » : ${total} mailles relevées le long de l'encolure (${start.map((x) => x.n).join(' + ')}), comptées par l'outil à raison de ${m[1] as string} pour ${m[2] as string} rangs`);
    this.report('warning', 'placed', `centre du V : ${less} diminutions de chaque côté, aux tours pairs, ${total - 2 * less} mailles à la fin ; tours et sens choisis par l'outil`);
    return true;
  }

  /**
   * Mailles relevees depuis le bout droit du montage : son bord, un cote de l'ouverture, le centre du V, l'autre cote ;
   * `before` et `after` : mailles avant et apres celle du centre. Leur somme avec elle est paire, pour des cotes 1/1.
   */
  private around({ top, body, cast }: Opening, rate: number): { start: Source[]; before: number; after: number } | undefined {
    const back = top.piece.castOn?.n;
    const side = Math.round(this.rowsIn(top).length * rate);
    if (back === undefined || side < 2 || cast > 1) return undefined;
    const of = top.piece.name;
    // sans maille montee au milieu, le centre est la derniere maille du premier cote
    const before = back + side - (cast === 0 ? 1 : 0);
    const after = side - ((before + 1 + side) % 2);
    const start: Source[] = [{ take: 'bottom-edge', of, n: back, after: 0 }, { take: 'right-edge', of, n: side },
      ...(cast === 1 ? [{ take: 'bottom-edge' as const, of: body.piece.name, n: 1, after: 0 }] : []), { take: 'left-edge', of, n: after }];
    return { start, before, after };
  }
}

/** `n` tours de cotes 1/1 autour d'une maille endroit ; aux tours pairs, une diminution de chaque cote d'elle. */
function ribbing(before: number, after: number, n: number, twisted: boolean): Row[] {
  const plain = (r: Rib): Item => ({ st: twisted ? `${r}tbl` : r });
  /** Colonnes comptees depuis le centre, qui est a l'endroit. */
  const column = (i: number): Rib => (i % 2 === 0 ? 'p' : 'k');
  const left = Array.from({ length: before }, (_, i) => column(i)).reverse();
  const right = Array.from({ length: after }, (_, i) => column(i));
  const rows: Row[] = [];
  for (let k = 1; k <= n; k++) {
    if (k % 2 === 1) {
      rows.push({ row: foldItems(merged([...left.map(plain), plain('k'), ...right.map(plain)])) });
      continue;
    }
    // la maille la plus proche du centre passe sous sa voisine, qui garde sa colonne
    left.pop();
    right.shift();
    const [one, two] = [left[left.length - 1], right[0]];
    rows.push({ row: foldItems([...left.slice(0, -1).map(plain), { st: one === 'k' ? 'k2tog' : 'p2tog' }, plain('k'),
      { st: two === 'k' ? 'ssk' : 'p2tog' }, ...right.slice(1).map(plain)]) });
  }
  return rows;
}
