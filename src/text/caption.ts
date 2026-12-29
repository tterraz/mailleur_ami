// Legende d'un diagramme : « k on RS; p on WS », « RS: knit; WS: purl », « sl 1, k2tog, psso », « no stitch ».

import { baseStitches, stitch } from '../model/index.ts';
import { key, readStitch, readUntilName } from './lexicon.ts';

export type Caption =
  | { rs: string; ws?: string }
  | 'none'
  /** Cadre du motif, marqueur : pas un point. */
  | 'frame';

const NONE = /^(?:no st|no stitch|pas de m|aucune m|sans m|absence de m)/;
const FRAME = /\b(?:repeat|rep|marker|repet\w*|motif|marqueur|repere|stitch(?:es)? count)\b/;
/** Cotes, ramenes a deux mots. */
const SIDES: [RegExp, string][] = [
  [/\b(?:on |in )?(?:the )?(?:right[- ]side|rs)(?: rows?)?\b/g, ' @r '], [/\b(?:on |in )?(?:the )?(?:wrong[- ]side|ws)(?: rows?)?\b/g, ' @w '],
  [/\bsur (?:l'|les rangs? )end(?:roit)?\b|\brangs? end(?:roit)?\b/g, ' @r '], [/\bsur (?:l'|les rangs? )env(?:ers)?\b|\brangs? env(?:ers)?\b/g, ' @w '],
];
/** Gestes ecrits en long. */
const LONG: [RegExp, string][] = [
  [/^sl(?:ip)? ?(?:1|one)(?: st)?(?: as if to k(?:nit)?| k(?:nit)?wise)? k(?:nit)? ?(?:2|two) ?tog(?:ether)? (?:psso|pass (?:the )?(?:sl(?:ipped)?|slip) st(?:itch)? over)/, 'sk2p'],
  [/^sl(?:ip)? ?(?:2|two)(?: sts?)?(?: tog(?:ether)?)?(?: as if to k2tog| k(?:nit)?wise)? k(?:nit)? ?(?:1|one) (?:p2sso|psso|pass (?:the )?(?:2 |two )?sl(?:ipped|ip)? st(?:itche)?s over)/, 's2kp'],
  [/^sl(?:ip)? ?(?:1|one)(?: st)?(?: as if to k(?:nit)?| k(?:nit)?wise)? k(?:nit)? ?(?:1|one) (?:psso|pass (?:the )?(?:sl(?:ipped)?|slip) st(?:itch)? over)/, 'ssk'],
  [/^k1 p1 k1 (?:all )?in(?:to)? (?:the )?(?:next|same|1|one)\b/, 'kpk'], [/^p1 k1 p1 (?:all )?in(?:to)? (?:the )?(?:next|same|1|one)\b/, 'pkp'],
  [/^k(?:nit)? ?1? (?:st )?(?:through|thru|in|into) (?:the )?(?:back loop|tbl)/, 'ktbl'], [/^p(?:url)? ?1? (?:st )?(?:through|thru|in|into) (?:the )?(?:back loop|tbl)/, 'ptbl'],
  [/^k(?:nit)? (?:in|into) (?:the )?front and back/, 'kfb'], [/^(?:bind|cast) off(?: 1)?(?: st)?$/, 'bo'],
  [/^sl(?:ip)?(?: ?1)?(?: st)?(?: p(?:url)?wise)? (?:with yarn in|wy?i?) ?b(?:ack)?$/, 'sl-wyib'], [/^sl(?:ip)?(?: ?1)?(?: st)?(?: p(?:url)?wise)? (?:with yarn in|wy?i?) ?f(?:ront)?$/, 'sl-wyif'],
  [/^sl(?:ip)?(?: st)?(?: p(?:url)?wise)?$/, 'sl'],
];
/** « sl 2 sts to cn, hold in back, k2, k2 from cn » : (1) en attente, (2) devant ou derriere, (3, 4) points, (5, 6) ceux de l'aiguille auxiliaire. */
const CROSS = /^(?:sl|slip|place|put) (?:next )?(\d) (?:sts? )?(?:on)?to (?:a )?(?:cn|cable needle).*?\b(front|back)\b.*? (k|p)(?:nit|url)? ?(\d).*? (k|p)(?:nit|url)? ?(\d) (?:sts? )?from (?:cn|cable needle)/;

let names: Map<string, string> | undefined;

/** Point nomme ou decrit ; undefined si inconnu. */
function stitchNamed(text: string): string | undefined {
  const s = text.replace(/ (?:sts?|stitch(?:es)?)$/, '').trim();
  names ??= new Map(baseStitches().flatMap((d) => [d.en, d.fr].flatMap((n) => [n.abbr, n.name].map((x): [string, string] => [plain(x), d.id]))));
  const cross = CROSS.exec(s);
  if (cross) {
    const [, held, where, first, n, last, back] = cross as unknown as [string, string, string, string, string, string, string];
    const [over, under] = where === 'front' ? [last, first] : [first, last];
    const id = `${where === 'front' ? held : n}/${where === 'front' ? n : held}${where === 'front' ? 'L' : 'R'}${under === 'p' ? 'P' : ''}C`;
    return over === 'k' && held === back && stitch(id) ? id : undefined;
  }
  const one = readStitch(s, 'en') ?? readStitch(s, 'fr');
  return (one?.n === 1 ? one.st : undefined) ?? readUntilName(s, 'en') ?? readUntilName(s, 'fr') ?? names.get(s) ?? LONG.find(([re]) => re.test(s))?.[1];
}

const plain = (s: string): string => key(s.replace(/\([^)]*\)?/g, ' ').replace(/[[\],;*]/g, ' '));

/** Sens d'une ligne de legende ; undefined si elle n'est pas comprise. */
export function readCaption(text: string): Caption | undefined {
  let s = plain(text);
  if (NONE.test(s)) return 'none';
  for (const [re, mark] of SIDES) s = s.replace(re, mark);
  s = s.replace(/[:=/]| and (?=@)| et (?=@)/g, ' ').replace(/\s+/g, ' ').trim();
  const m = /^@r (.+) @w (.+)$/.exec(s) ?? /^([^@]+) @r ([^@]+) @w$/.exec(s);
  if (m) {
    const [rs, ws] = [m[1], m[2]].map((x) => stitchNamed((x as string).replace(/^and |^et |[ -]+$/g, ''))) as [string | undefined, string | undefined];
    return rs !== undefined && ws !== undefined ? { rs, ws } : undefined;
  }
  const rs = stitchNamed(s.replace(/^@r /, '').replace(/ @r$/, ''));
  if (rs !== undefined) return { rs };
  return FRAME.test(s) ? 'frame' : undefined;
}
