// Tournures des fils d'un patron publie : « With CB, », « Change to MC. », « Avec la couleur A, », et des rangs annonces
// ensemble, « Rows 1, 3 and 5 », « Rangs 1 et 3 ».

/** Lettres d'un fil : « A », « MC », « CC1 ». */
const KEY = String.raw`[A-Z]{1,3}\d{0,2}`;
/** Ce que ces lettres peuvent vouloir dire d'autre. */
const NOT = String.raw`(?!(?:RS|WS|LH|RH|US|UK|DPNS?|CO|BO|CN|PM|SM|CM|MM|[KPM]\d+|K|P|END|ENV|AIG|DOS)\b)`;

// groupes d'un fil : 1 lettres, 2 « main », 3 ses lettres, 4 « contrast », 5 ses lettres ou son numero
const YARN_EN = String.raw`(?:(?:a\s+)?(?:(?:one|two|1|2|single|double)\s+)?strands?\s+(?:of\s+)?)?(?:the\s+)?(?:(?:(?:yarn|colou?r|shade)\s+)?${NOT}(${KEY})\b|(main)\s+(?:colou?r|yarn|shade)(?:\s*\(?(${KEY})\b\)?)?|(contrast)(?:ing)?\s+(?:colou?r|yarn|shade)(?:\s*\(?(${KEY}|\d)\b\)?)?)`;
const YARN_FR = String.raw`(?:(?:le|la|l['’])\s*)?(?:(?:(?:fil|laine|coul(?:eur|\.)|col(?:oris|\.))\s+)?${NOT}(${KEY})\b|(?:fil|laine|coul(?:eur|\.)|col(?:oris|\.))\s+(principale?)(?:\s*\(?(${KEY})\b\)?)?|(?:fil|laine|coul(?:eur|\.)|col(?:oris|\.))\s+(contrast\w+|de\s+contraste)(?:\s*\(?(${KEY}|\d)\b\)?)?)`;
const NEEDLE_EN = String.raw`(?:[\w./½¼¾]+\s+){0,5}(?:needles?|dpns?)`;
const NEEDLE_FR = String.raw`(?:les?\s+)?(?:petites\s+|grosses\s+)?aig(?:uilles?|\.)(?:\s+n°\s*[\d.,]+)?`;

export const YARNS = {
  en: {
    main: 'MC', contrast: 'CC',
    /** Groupes : 1 a 5 le fil, 6 la suite. */
    head: new RegExp(String.raw`^(?:(?:with|using|(?:then\s+)?(?:change|changing|switch)\s+(?:back\s+)?to|(?:re-?)?join|attach)\s+|in\s+(?!(?:XS|S|M|L|XL|XXL)\b))(?:${NEEDLE_EN}\s*(?:and|,|&)\s*(?:with\s+)?)?${YARN_EN}(?:\s*(?:and|&|,)\s*${NEEDLE_EN})?(?:\s*[.;:]?\s*$|\s*[,;:]\s*(?:and\s+|then\s+)?|\s+(?:and|then)\s+|\s+(?=(?:[kp]\d|knit|purl|work|cast|co|bo|bind|k|p)\b))(.*)$`, 'is'),
    /** « With RS facing and CB, pick up… » ; groupe : ce qui precede le fil. */
    facing: /^(with\s+(?:rs|ws|right\s+side|wrong\s+side)\s+(?:of\s+\w+\s+)?facing)(?:\s*,)?(?:\s+and)?\s+(?:with\s+|using\s+)?/i,
    prefix: 'with ',
    /** « K 4 rows in MC. » ; groupes : 1 l'instruction, 2 a 6 le fil. */
    tail: new RegExp(String.raw`^(.*\b(?:rows?|rnds?|rounds?|off|even|sts|stitches))\s+(?:in|with|using)\s+${YARN_EN}\s*\.?$`, 'i'),
    /** « Break CA and join CB. » ; groupes : 1 a 5 le fil, 6 la suite. */
    cut: new RegExp(String.raw`^(?:break|cut|fasten\s+off|drop)\s+${YARN_EN}(?:\s*[.;,]?\s*$|\s*(?:,|;|\band\b|\bthen\b)\s*(?:and\s+|then\s+)?)(.*)$`, 'is'),
    /** Groupes : 1 mot, 2 numeros, 3 cote et fil, 4 instructions ; ou 1 numeros, 2 mot. */
    rows: /^(rows?|rnds?|rounds?)\s+(\d+(?:\s*(?:,\s*(?:and|&)|,|and|&|to|-|–)\s*\d+)+)(?![\d/])([^:]*):\s*(.*)$/is,
    ordinals: /^((?:\d+(?:st|nd|rd|th)\s*(?:,\s*and|,|and|&)\s*)+\d+(?:st|nd|rd|th))\s+(rows?|rnds?|rounds?)\b([^:]*):\s*(.*)$/is,
    one: /^(?:rows?|rnds?|rounds?)\s+(\d+)\b|^(\d+)(?:st|nd|rd|th)\s+(?:rows?|rnds?|rounds?)\b/i,
    range: /^(?:to|-|–)$/i,
    /** « Rows 7-10: rep Rows 1-4 » ; groupe : les rangs repris. */
    again: /^(?:rep(?:eat)?|(?:work\s+|knit\s+)?(?:as|same\s+as))\s+(?:for\s+)?(?:rows?|rnds?|rounds?)\s+(\d+(?:\s*(?:,\s*(?:and|&)|,|and|&|to|-|–)\s*\d+)*)\s*\.?$/i,
    same: (word: string, n: number): string => `same as ${word} ${n}.`,
  },
  fr: {
    main: 'CP', contrast: 'CC',
    head: new RegExp(String.raw`^(?:(?:avec|prendre|joindre|changer\s+pour|passer\s+(?:au|à)|continuer\s+(?:avec|en))\s+|en\s+(?!(?:XS|S|M|L|XL|XXL)\b))(?:${NEEDLE_FR}\s*(?:et|,)\s*(?:avec\s+)?)?${YARN_FR}(?:\s*(?:et|,)\s*${NEEDLE_FR})?(?:\s*[.;:]?\s*$|\s*[,;:]\s*(?:et\s+|puis\s+)?|\s+(?:et|puis)\s+|\s+(?=(?:tricot|mont|rabat|end|env|\d)))(.*)$`, 'is'),
    facing: /^(sur\s+l['’]endroit(?:\s+de\s+l['’]ouvrage)?)\s*,?\s+(?:et\s+)?avec\s+/i,
    prefix: 'avec ',
    tail: new RegExp(String.raw`^(.*\b(?:rangs?|rgs?|tours?|mailles|m\.?))\s+(?:en|avec)\s+${YARN_FR}\s*\.?$`, 'i'),
    cut: new RegExp(String.raw`^(?:couper|casser|arr[êe]ter)\s+${YARN_FR}(?:\s*[.;,]?\s*$|\s*(?:,|;|\bet\b|\bpuis\b)\s*(?:et\s+|puis\s+)?)(.*)$`, 'is'),
    rows: /^(rangs?|rgs?|tours?|trs?)\s+(\d+(?:\s*(?:,\s*et|,|et|&|à|-|–)\s*\d+)+)(?![\d/])([^:]*):\s*(.*)$/is,
    ordinals: /^((?:\d+(?:ers?|res?|ères?|èmes?|es?)\s*(?:,\s*et|,|et|&)\s*)+\d+(?:ers?|res?|ères?|èmes?|es?))\s+(rangs?|rgs?|tours?)(?![\p{L}])([^:]*):\s*(.*)$/isu,
    one: /^(?:rangs?|rgs?|tours?|trs?)\s+(\d+)\b|^(\d+)(?:er|re|ère|ème|e)\s+(?:rang|rg|tour)\b/i,
    range: /^(?:à|-|–)$/i,
    again: /^(?:r[ée]p(?:[ée]ter|[ée]tez|\.)?|reprendre|(?:tricoter\s+)?comme)\s+(?:les\s+)?(?:rangs?|rgs?|tours?)\s+(\d+(?:\s*(?:,\s*et|,|et|&|à|-|–)\s*\d+)*)\s*\.?$/i,
    same: (word: string, n: number): string => `comme le ${word} ${n}.`,
  },
};

/** Couleurs donnees aux fils dont le patron n'ecrit que les lettres. */
export const PALETTE = ['#b03a48', '#e9dfc9', '#3f6d8e', '#d9a441', '#5d7d4f', '#7a5a86', '#8a8f94', '#3a3a44'];
