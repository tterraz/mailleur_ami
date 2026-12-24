// Rangs a trous d'un panneau : mailles rabattues au milieu du rang, la derniere tricotee avec la suivante, puis remontees
// au rang d'apres. Ramene ces phrases aux points de l'outil, et accorde la fin du rang avec « to last 5 sts ».

import { isItemRepeat } from '../model/pattern.ts';
import type { Item } from '../model/pattern.ts';
import { used } from './panel.ts';
import { made } from './row_tools.ts';

const S = String.raw`st(?:s|itch(?:es)?)?`;
const OFF = String.raw`(?:bo|bound[\s-]off)`;

/** « BO 3 sts…, sl last BO st to LH needle and K it tog with next st » : (1) mailles, (2) endroit ou envers. */
const JOINED = new RegExp(String.raw`\b(?:bo|bind\s+off|cast\s+off)\s+(\d+)\s+${S}\b[^*():]*?\b(?:sl|slip)\s+(?:the\s+)?last\s+${OFF}\s+${S}\s+(?:back\s+)?(?:to|onto)\s+(?:the\s+)?(?:lh|left)\s+needle\s+and\s+([kp])(?:nit|url)?\s+it\s+tog(?:ether)?(?:\s+\w+ly)?\s+with\s+(?:the\s+)?(?:first|next)\s+(?:\w+\s+)?${S}(?:\s*\([^)]*\))?`, 'gi');
/** « using backward loops, CO 4 sts above BO sts » : (1) mailles. */
const ABOVE = new RegExp(String.raw`(?:\busing\s+[\w\s-]*loops?\s*,\s*)?\b(?:co|cast\s+on)\s+(\d+)\s+${S}\s+(?:above|over)\s+(?:the\s+)?${OFF}\s+${S}`, 'gi');
const REST = new RegExp(String.raw`\b([kp]\s?\d+)\s+rem(?:aining)?\s+(?:\w+\s+)?${S}\b`, 'gi');
const BACK = new RegExp(String.raw`\s*[—–-]+\s*(?:return|back)\s+to\s+\d+\s+${S}(?:\s+panel)?\s*\.?\s*$`, 'i');

/** Texte d'un rang a trous avec les points de l'outil ; tout autre rang est rendu tel quel. */
export function holeText(s: string): string {
  const out = s.replace(JOINED, (_, n: string, st: string) => `bo ${n}, ${st.toLowerCase()}2tog`).replace(ABOVE, 'co $1');
  return out === s ? s : out.replace(REST, '$1').replace(BACK, '').replace(/([,;])\s*then\s+/gi, '$1 ');
}

/**
 * Rang dont la fin ne fait pas les mailles laissees par la repetition : les mailles montees y sont comptees, ou une maille
 * simple est de trop apres un rabat. Undefined si rien n'est a changer, ou si aucun des deux cas ne l'explique.
 */
export function holeEnd(items: readonly Item[]): { items: Item[]; why: string } | undefined {
  const at = items.findIndex((i) => i.until !== undefined);
  const group = items[at];
  if (!group || group.until === undefined || group.before !== undefined) return undefined;
  const tail = items.slice(at + 1);
  const has = (st: string): boolean => tail.some((i) => !isItemRepeat(i) && i.st === st);
  const width = used(tail);
  if (width === undefined || width === group.until) return undefined;
  if (has('co') && made(tail) === group.until) {
    return { items: [...items.slice(0, at), { ...group, until: width }, ...tail], why: `les « ${group.until} dernières mailles » comptent celles que l'on monte` };
  }
  const last = tail.at(-1);
  if (!has('bo') || !last || isItemRepeat(last) || !/^[kp]$/.test(last.st) || (last.n ?? 1) !== 1 || width - 1 !== group.until) return undefined;
  return { items: items.slice(0, -1), why: 'la dernière maille du texte est de trop : déjà prise avec le rabat' };
}
