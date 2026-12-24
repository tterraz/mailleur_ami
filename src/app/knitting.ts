// Nombre de fois ou chaque piece se tricote : un patron decrit souvent une seule manche, une seule chaussette.

import type { Fabric, Pattern } from '../model/index.ts';
import { garments, wornOn } from '../render/index.ts';

/** Les bases le disent de tout ouvrage a faire deux fois. */
const PAIR = /En faire deux/;
const SLEEVE = /\bmanches?\b|\bsleeves?\b/i;
/** Bordure d'emmanchure : son nom dit les deux mots. */
const ARMHOLE = /emmanchure|armhole/i;
const BORDER = /bordure|border|edging|\bband|\btrim|finition/i;
/** Piece du corps, meme si son nom parle aussi des manches ou des emmanchures. */
const BODY = /\bcorps\b|\bbody\b|\bdos\b|\bback\b|\bdevants?\b|\bfronts?\b|empi[eè]cement|\byoke\b|encolure|\bneck/i;
const HEEL = /talon|\bheel/i;
/** Seconde piece d'une paire, par son numero ou par son cote. */
const SECOND = /\b2\b|deuxi[eè]me|\bsecond/i;
const LEFT = /gauche|\bleft\b/i;
const RIGHT = /\bdroite?\b|\bright\b/i;

export interface Knitting {
  /** Pour chaque piece ; 0 : autre facon de faire le meme ouvrage, a ne pas compter. */
  times: number[];
  /** Tout l'ouvrage se fait deux fois : chaussettes, moufles. */
  pair: boolean;
  /** Une manche ou une bordure d'emmanchure decrite une fois compte deux fois. */
  sleeves: boolean;
  /** Une seule des facons de faire est comptee. */
  ways: boolean;
}

/** Pieces dont `i` reprend des mailles. */
const sources = (f: Fabric): Set<number> => new Set([...f.start, ...f.beside].flatMap((l) => f.loops[l]?.origin?.piece ?? []));

/** Les deux pieces d'une paire sont decrites. Une piece reprise sur une autre du groupe la continue : son numero ne compte pas. */
function both(fabrics: readonly Fabric[], group: readonly number[]): boolean {
  const names = group.filter((i) => ![...sources(fabrics[i]!)].some((o) => o !== i && group.includes(o))).map((i) => fabrics[i]!.piece);
  return names.some((n) => SECOND.test(n)) || (names.some((n) => LEFT.test(n)) && names.some((n) => RIGHT.test(n)));
}

/** Manches ou bordures d'emmanchures decrites une seule fois, avec ce qui ne se releve que sur elles (poignet). */
function single(fabrics: readonly Fabric[], is: (name: string) => boolean): number[] {
  const group = fabrics.flatMap((f, i) => (is(f.piece) && !BODY.test(f.piece) ? [i] : []));
  if (both(fabrics, group)) return [];
  const own = new Set(group);
  const large = Math.max(0, ...group.map((i) => fabrics[i]!.nodes.length));
  for (let size = 0; size < own.size;) {
    size = own.size;
    fabrics.forEach((f, i) => {
      const from = sources(f);
      if (f.nodes.length < large && from.size > 0 && [...from].every((o) => own.has(o))) own.add(i);
    });
  }
  return [...own];
}

export function knitting(p: Pattern, fabrics: readonly Fabric[]): Knitting {
  const times = fabrics.map(() => 1);
  if (PAIR.test(p.notes ?? '')) return { times: times.map(() => 2), pair: true, sleeves: false, ways: false };

  const once = [...single(fabrics, (n) => SLEEVE.test(n)), ...single(fabrics, (n) => ARMHOLE.test(n) && BORDER.test(n))];
  for (const i of once) times[i] = 2;
  const out: Knitting = { times, pair: false, sleeves: once.length > 0, ways: false };
  // Un haut n'est pas une paire, meme si son titre parle de pied ou de gants
  if (fabrics.some((f) => SLEEVE.test(f.piece) || ARMHOLE.test(f.piece) || /\bcorps\b|\bbody\b/i.test(f.piece))) return out;

  const all = garments(p, fabrics);
  const size = (pieces: readonly number[]): number => pieces.reduce((n, i) => n + fabrics[i]!.nodes.length, 0);
  const main = all.reduce((a, b) => (size(b.pieces) > size(a.pieces) ? b : a), all[0]!);
  const usual = main && wornOn(main.pattern, main.fabrics, all.length === 1);
  for (const kind of ['foot', 'hand'] as const) {
    const same = all.filter((g) => (wornOn(g.pattern, g.fabrics, all.length === 1) ?? usual) === kind);
    if (same.length === 0 || both(fabrics, same.flatMap((g) => g.pieces))) continue;
    out.pair = true;
    for (const g of same) for (const i of g.pieces) times[i] = 2;
    // Une chaussette n'a qu'un talon : plusieurs ouvrages avec talon sont des facons de faire, la plus grande compte
    const whole = same.filter((g) => g.fabrics.some((f) => HEEL.test(f.piece)));
    const kept = whole.reduce((a, b) => (size(b.pieces) > size(a.pieces) ? b : a), whole[0]!);
    for (const g of whole) if (kind === 'foot' && g !== kept) for (const i of g.pieces) times[i] = 0;
    out.ways ||= kind === 'foot' && whole.length > 1;
  }
  return out;
}
