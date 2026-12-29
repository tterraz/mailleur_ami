// Format natif d'un patron (JSON). Decrit dans doc/MODELE.md.

export const FORMAT = 'mailleur-ami';
export const VERSION = 1;

export type Side = 'RS' | 'WS';

export interface Pattern {
  format: typeof FORMAT;
  version: typeof VERSION;
  title: string;
  /** Taille retenue, quand le patron en donne plusieurs. */
  size?: string;
  notes?: string;
  /** Fils par cle (« A », « MC »…) ; couleur en #rrggbb. */
  yarns?: Record<string, Yarn>;
  pieces: Piece[];
  /** Assemblages, une fois les pieces tricotees. */
  joins?: Join[];
}

export interface Yarn {
  color: string;
  name?: string;
}

export interface Piece {
  name: string;
  construction: 'flat' | 'round';
  /** Montage ; `method` : methode en texte libre (« tubulaire »…) ; « provisoire » : ses boucles peuvent se reprendre. */
  castOn?: { n: number; yarn?: string; method?: string };
  /**
   * Depart sur des boucles deja tricotees, a la place du montage : de droite a gauche sur l'aiguille, vues de
   * l'endroit.
   */
  start?: Source[];
  /**
   * Mailles d'un bord qui attendent a cote de l'ouvrage et y sont tricotees une a une, dans l'ordre, par les points de
   * jonction (« jssk », « jk2tog », « jbo ») : bordure i-cord, bande de boutonnage.
   */
  beside?: Source[];
  /** I-cord : quelques mailles en rond, glissees d'un bout a l'autre de l'aiguille sans tourner ; il a deux bords. */
  cord?: boolean;
  /** Tricot en rond coupe au debut du tour (steek) : il a alors deux bords. */
  cut?: boolean;
  /** Couleurs en intarsia : une pelote par plage, pas de fil derriere. Sans ce mot, jacquard a fils flottants. */
  intarsia?: boolean;
  /** Tricot double, reversible : l'autre fil. Une maille du patron vaut alors une paire (`double.ts`) ; `yarn` doit etre donne. */
  double?: string;
  /** A plat : cote du premier rang apres le montage (endroit par defaut). */
  firstSide?: Side;
  yarn?: string;
  rows: RowBlock[];
}

/** Bord ou boucles d'une piece plus haut dans le patron. */
export interface SourceEdge {
  take: 'needle' | 'held' | 'cast-on' | 'waste-below' | 'waste-above' | 'right-edge' | 'left-edge' | 'top-edge' | 'bottom-edge';
  /** Nom de la piece. */
  of: string;
  /** Mailles prises. */
  n: number;
  /** Mailles laissees avant la premiere prise (boucles ouvertes ; bords bas et haut : prises alors une a une). */
  after?: number;
  /** Rang des mailles en attente ou du fil de recuperation, s'il y en a plusieurs ; bord bas : mailles montees dans ce rang. */
  row?: number;
  /** Bords : du rang … au rang … ; toute la hauteur par defaut. */
  rows?: [number, number];
  /** Bords droit, gauche et haut : mailles rabattues en escalier comprises (encolure, epaule en biais). */
  bindOffs?: true;
  /** Bords droit et gauche : mailles laissees entre le bord et les mailles relevees (rentre d'un steek). */
  inset?: number;
}

/** Mailles de depart : prises sur une piece, relevees dans un coin (`pick-up`) ou montees (`new`). */
export type Source = SourceEdge | { take: 'pick-up' | 'new'; n: number };

/** Assemblage de deux bords : grafting, rabattage a trois aiguilles, couture. */
export interface Join {
  join: 'graft' | 'three-needle' | 'sew';
  a: SourceEdge;
  b: SourceEdge;
}

export type RowBlock = Row | RowRepeat;

export interface Row {
  row: Item[];
  /** Cote annonce par le patron, compare au cote calcule. */
  side?: Side;
  /** Rang raccourci : on tourne avant la fin. */
  turn?: boolean;
  /** Nombre de mailles annonce en fin de rang, compare au calcul. */
  count?: number;
  yarn?: string;
  /** Bord replie : chaque maille de ce tour se tricote avec une maille du montage. */
  hem?: boolean;
  /** Apres ce tour, l'ouvrage est retourne : l'autre face devient l'endroit. */
  reversed?: boolean;
  note?: string;
}

export interface RowRepeat {
  repeat: RowBlock[];
  times: number;
  note?: string;
}

export type Item = StitchItem | ItemRepeat;

/** Un point fait n fois, ou jusqu'a ce qu'il ne reste que `until` mailles dans le rang. */
export type Before = 'gap' | 'marker';

export interface StitchItem {
  st: string;
  n?: number;
  until?: number;
  /**
   * « until » compte jusqu'au trou du dernier tournant fait dans ce sens (talon ; negatif : au-dela du trou, rangs
   * raccourcis a l'allemande) ou jusqu'au marqueur suivant, pas jusqu'a la fin du rang.
   */
  before?: Before;
  /** Dans une piece double, « B/B » : les deux mailles de la paire dans ce fil (`double.ts`). */
  yarn?: string;
}

/** Groupe de points repete `times` fois, ou jusqu'a ce qu'il ne reste que `until` mailles. */
export interface ItemRepeat {
  rep: Item[];
  times?: number;
  until?: number;
  before?: Before;
}

export function isRepeat(b: RowBlock): b is RowRepeat {
  return 'repeat' in b;
}

export function isItemRepeat(i: Item): i is ItemRepeat {
  return 'rep' in i;
}
