// Patrons francais de Knitting Fever (Noro, Debbie Bliss…) : notation abregee (« Rab 4 m aux débuts des pro 2 rangs »,
// « Dim rang (end) 1 End, glglEnd, end jusqu'aux dern… ») ramenee, ligne par ligne, aux tournures que lit `prose.ts`.

const HEADS = /^(?:rang\s+\d+|pro\s+rang|(?:dim|augm)[\s-]rang)\b/iu;

/** « Dim rang (end) 1 End, glglEnd… » : le motif de la marque. */
export function isNoro(text: string): boolean {
  return /\b(?:dim|augm)[\s-]rang\b/i.test(text) && /\bdern\s+\d+\s+m\b/i.test(text) && /\bpro\s+(?:\d+\s+)?rangs?\b/i.test(text);
}

/** Points d'un rang. */
const POINTS: [RegExp, string][] = [
  [/glgl\s?end/gu, '1 surjet simple'],
  [/glgl\s?env/gu, '1 surjet simple env.'],
  [/\b([23])\s*ens[\s-]?(end|env)(?!\p{L})/gu, '$1 m. ens. $2.'],
  [/augm1env/gu, '1 augm. intercalaire envers'],
  [/augm1/gu, '1 augm. intercalaire'],
  [/(?<![\p{L}.])(\d+)\s+(end|env)(?!\p{L})/gu, '$1 m. $2.'],
  [/(?<=[,:;]\s*)(end|env)\s+(?=jusqu)/gu, 'm. $1. '],
  // « *2 env, 2 end; rép de * jusqu'aux… » : la fin de la repetition n'est marquee que par le point-virgule
  [/\*([^*;]+?)[.\s]*;\s*rép\s+de\s+\*/gu, '*$1*, rép. de * à *'],
  [/\.\./gu, '.'],
];

const N = String.raw`(\d+(?:\s*\([^)]*\))?)`; // un nombre par taille
const EVERY = String.raw`(?:à\s+)?chaque\s+${N}ème\s+rang\s+encore\s+${N}\s*x`;
const LEFT = String.raw`\s*[—–]\s*${N}\s*m\b\.?`;

/** Tournures entieres. */
const PHRASES: [RegExp, string][] = [
  [/^avec\s+le\s+reste\s+de\s+fil[^,]*,\s*(?=coudre)/iu, ''],
  [new RegExp(String.raw`^(.*?)répéter\s+dim[\s-]rang\s+${EVERY}\s*,?\s*après\s+${EVERY}${LEFT}`, 'iu'), '$1Diminuer de 1 m. de chaque côté tous les $2 rangs $3 fois, puis tous les $4 rangs $5 fois = $6 m.'],
  [new RegExp(String.raw`^(.*?)répéter\s+dim[\s-]rang\s+${EVERY}(?:\s+en\s+plus)?${LEFT}`, 'iu'), '$1Diminuer de 1 m. de chaque côté tous les $2 rangs $3 fois = $4 m.'],
  [new RegExp(String.raw`^(.*?)répéter\s+augm[\s-]rang\s+${EVERY}(?:\s+en\s+plus)?${LEFT}`, 'iu'), '$1Augmenter de 1 m. de chaque côté tous les $2 rangs $3 fois = $4 m.'],
  [new RegExp(String.raw`,\s*dim\s+${N}\s*m\b\.?\s*,?\s*en\s+dern\s+rang${LEFT}`, 'iu'), ', en diminuant $1 m. au dernier rg (= $2 m.)'],
  [new RegExp(String.raw`dim\s+1\s+m\s+à\s+chaque\s+côté\s+(raglan|encolure)\s+à\s+chaque\s+${N}ème\s+rang\s+(?:encore\s+)?${N}\s*(?:x|fois)(?:\s+en\s+plus)?`, 'giu'), 'diminuer 1 m. côté $1 tous les $2 rangs $3 fois'],
  [new RegExp(String.raw`dim\s+1\s+m\s+à\s+chaque\s+côté\s+(raglan|encolure)\s+à\s+chaque\s+rang\s+${N}\s*(?:x|fois)`, 'giu'), 'diminuer 1 m. côté $1 à chaque rang $2 fois'],
  [new RegExp(String.raw`,\s*après\s+à\s+chaque\s+${N}ème\s+rang\s+${N}\s*(?:x|fois)`, 'giu'), ', puis 1 m. tous les $1 rangs $2 fois'],
  [/(?<!\p{L})côté\s+raglan/giu, 'côté emmanchure'],
  [/au\s+même\s+moment\s*,\s*(?=dim)/giu, 'en même temps '],
  [/au\s+même\s+moment/giu, 'en même temps'],
  [new RegExp(String.raw`${LEFT}\s*restantes\s+à\s+chaque\s+côté`, 'iu'), ' — $1 m. de chaque côté'],
  [new RegExp(String.raw`${LEFT}\s*(?:diminu|augment)ées\.?`, 'iu'), ''],
  [/avec\s+les\s+aig\s+les\s+plus\s+(?:grandes|petites)\s*,\s*rabattre\b/giu, 'Rabattre'],
  [/^(.*)rabattre\s*\.\s*$/iu, '$1Rabattre toutes les m.'],
  [/rabattre\s+les\s+m[\s.-]*restantes\s+à\s+chaque\s+côté/giu, 'Rabattre les m. restantes'],
  [/(\d+(?:\s*\([^)]*\))?)\s*m-centrales/giu, '$1 m. centrales'],
  [/jusqu['’]aux\s+m-centrales\s+marquées/giu, 'jusqu\'aux m. centrales'],
];

/** Mots abreges, partout. */
const WORDS: [RegExp, string][] = [
  [/\bjusqu(['’])aux\s+dern\s+(\d+)\s+m(?!\p{L})\.?/giu, 'jusqu$1aux $2 dernières m.'],
  [/\bjusqu(['’])à\s+la\s+dern\s+m(?!\p{L})\.?/giu, 'jusqu$1à la dernière m.'],
  [/\baux\s+débuts\s+des\s+pro\s+(\d+)\s+rangs\b/giu, 'au début des $1 rangs suivants'],
  [/^rép\s+dern\s+(\d+)\s+rangs\s+encore\s+(\d+)\s*x/iu, 'Répéter les $1 derniers rangs encore $2 fois'],
  [/(?<!\p{L})pro\s+rang(?!\p{L})/giu, 'rang suivant'],
  [/(?<!\p{L})rab(?!\p{L})/giu, 'rabattre'],
  [/(?<!\p{L})tric(?!\p{L})/giu, 'tricoter'],
  [/(?<!\p{L})rép(?![\p{L}.])/giu, 'répéter'],
  [/(?<!\p{L})cont(?![\p{L}.])/giu, 'continuer'],
  [/chaque\s+rnds?(?!\p{L})/giu, 'chaque tour'],
  [/(?<!\p{L})rnds?(?!\p{L})/giu, 'tours'],
  [/\brang\(s\)/giu, 'rangs'],
  [/(?<!\p{L})m-restantes/giu, 'm. restantes'],
];

const upperFirst = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** « 4 (4: 4: 5) », « 12ème (10ème: 8ème) » : separateur des tailles. */
const sizes = (s: string): string => s
  .replace(/(\d+)ème\s*\((\d+ème(?:\s*:\s*\d+ème)+)\)/gu, (_, first: string, list: string) => `${first} (${list.replace(/ème/g, '')})ème`)
  .replace(/\(([^()]*:\s[^()]*)\)/gu, (_, list: string) => `(${list.split(/\s*:\s*/).join(/\p{L}/u.test(list) ? ', ' : '-')})`);

function line(raw: string): string {
  let s = sizes(raw).replace(/\bend de l[’']ouv\b/giu, 'endroit').replace(/\benv de l[’']ouv\b/giu, 'envers');
  const head = HEADS.exec(s);
  if (head) {
    const side = /^\s*\((end|env)\)/iu.exec(s.slice(head[0].length));
    let rest = s.slice(head[0].length + (side?.[0].length ?? 0)).trim().toLowerCase();
    for (const [re, to] of POINTS) rest = rest.replace(re, to);
    const name = /^rang\s+\d+/iu.exec(head[0])?.[0] ?? 'Rang suivant';
    s = `${name}${side ? ` (${side[1]?.toLowerCase() === 'end' ? 'endroit' : 'envers'})` : ''} : ${rest}`;
  }
  for (const [re, to] of [...WORDS, ...PHRASES]) s = s.replace(re, to);
  s = s.replace(/(?<=\bm\.\s+)(?:tricoter|marquer)(?=\s+\d|\s+les\b)/gu, upperFirst);
  return upperFirst(s);
}

export const noroText = (text: string): string => text.split('\n').map(line).join('\n');
