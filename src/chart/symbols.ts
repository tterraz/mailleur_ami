// Symboles des points dans une case de diagramme, d'apres les symboles du Craft Yarn Council (CYC) : endroit = case
// vide, envers = point, jete = rond, diminutions = barres inclinees dans le sens de la diminution, maille glissee =
// V, rabattage = ovale plein, torsades = bandes croisees sur toute leur largeur.

const CABLE = /^(\d)\/(\d)(LC|RC|LPC|RPC)$/;

function n(v: number): string {
  return Number(v.toFixed(2)).toString();
}

/** Figure d'un point dans un rectangle (x, y, w, h), en traits de couleur `ink` sur le fond `paper`. */
export function symbolSvg(id: string, x: number, y: number, w: number, h: number, ink: string, paper: string): string {
  const s = Math.min(w, h);
  const cx = x + w / 2;
  const cy = y + h / 2;
  const sw = n(s * 0.08);
  const P = (u: number, v: number): string => `${n(x + u * w)},${n(y + v * h)}`;
  const line = (pts: string[]): string =>
    `<polyline points="${pts.join(' ')}" fill="none" stroke="${ink}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const dot = (u: number, v: number, r = 0.11): string =>
    `<circle cx="${n(x + u * w)}" cy="${n(y + v * h)}" r="${n(s * r)}" fill="${ink}"/>`;
  const text = (t: string): string =>
    `<text x="${n(cx)}" y="${n(cy + s * 0.15)}" font-size="${n(s * 0.42)}" text-anchor="middle" fill="${ink}" font-family="sans-serif">${t}</text>`;
  const bar = line([P(0.12, 0.1), P(0.12, 0.9)]); // cote du bord
  const twist = (): string =>
    `<path d="M${P(0.38, 0.85)} C${P(0.38, 0.45)} ${P(0.68, 0.2)} ${P(0.5, 0.2)} C${P(0.32, 0.2)} ${P(0.62, 0.45)} ${P(0.62, 0.85)}" `
    + `fill="none" stroke="${ink}" stroke-width="${sw}" stroke-linecap="round"/>`;
  const c = CABLE.exec(id);
  if (c) return cableSvg(Number(c[1]), Number(c[2]), c[3] as string, x, y, w, h, ink, paper, sw);
  switch (id) {
    case 'k': return '';
    case 'p': return dot(0.5, 0.5);
    case 'ktbl': return twist();
    case 'ptbl': return twist() + dot(0.5, 0.92, 0.07);
    case 'k1b': return line([P(0.3, 0.85), P(0.3, 0.35), P(0.4, 0.2), P(0.6, 0.2), P(0.7, 0.35), P(0.7, 0.85)]);
    case 'p1b': return symbolSvg('k1b', x, y, w, h, ink, paper) + dot(0.5, 0.6, 0.08);
    case 'yo': return `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(s * 0.28)}" fill="none" stroke="${ink}" stroke-width="${sw}"/>`;
    case 'k2tog': return line([P(0.2, 0.8), P(0.8, 0.2)]);
    case 'jssk': return line([P(0.2, 0.2), P(0.8, 0.8)]) + bar;
    case 'jk2tog': return line([P(0.2, 0.8), P(0.8, 0.2)]) + bar;
    case 'ssk': return line([P(0.2, 0.2), P(0.8, 0.8)]);
    case 'p2tog': return line([P(0.2, 0.8), P(0.8, 0.2)]) + dot(0.72, 0.72, 0.08);
    case 'ssp': return line([P(0.2, 0.2), P(0.8, 0.8)]) + dot(0.28, 0.72, 0.08);
    case 'k3tog': return line([P(0.15, 0.8), P(0.65, 0.2)]) + line([P(0.4, 0.8), P(0.85, 0.25)]);
    case 'p3tog': return line([P(0.15, 0.8), P(0.65, 0.2)]) + line([P(0.4, 0.8), P(0.85, 0.25)]) + dot(0.8, 0.75, 0.07);
    case 'sk2p': return line([P(0.35, 0.2), P(0.85, 0.8)]) + line([P(0.15, 0.25), P(0.6, 0.8)]);
    case 's2kp': return line([P(0.2, 0.8), P(0.5, 0.2), P(0.8, 0.8)]) + line([P(0.5, 0.2), P(0.5, 0.8)]);
    case 'kfb': return line([P(0.5, 0.85), P(0.5, 0.5)]) + line([P(0.22, 0.18), P(0.5, 0.5), P(0.78, 0.18)]);
    case 'pfb': return line([P(0.5, 0.85), P(0.5, 0.5)]) + line([P(0.22, 0.18), P(0.5, 0.5), P(0.78, 0.18)]) + dot(0.5, 0.25, 0.08);
    case 'kpk': return line([P(0.15, 0.2), P(0.5, 0.85), P(0.85, 0.2)]) + line([P(0.5, 0.85), P(0.5, 0.2)]);
    case 'pkp': return line([P(0.15, 0.2), P(0.5, 0.85), P(0.85, 0.2)]) + line([P(0.5, 0.85), P(0.5, 0.2)]) + dot(0.85, 0.75, 0.07);
    case 'm1l': return line([P(0.25, 0.8), P(0.25, 0.25), P(0.5, 0.55), P(0.75, 0.25), P(0.75, 0.8)]) + line([P(0.1, 0.4), P(0.25, 0.25)]);
    case 'm1r': return line([P(0.25, 0.8), P(0.25, 0.25), P(0.5, 0.55), P(0.75, 0.25), P(0.75, 0.8)]) + line([P(0.9, 0.4), P(0.75, 0.25)]);
    case 'm1p': return line([P(0.25, 0.7), P(0.25, 0.2), P(0.5, 0.48), P(0.75, 0.2), P(0.75, 0.7)]) + dot(0.5, 0.86, 0.07);
    case 'lli': return line([P(0.5, 0.85), P(0.5, 0.2)]) + line([P(0.5, 0.6), P(0.2, 0.3)]);
    case 'lri': return line([P(0.5, 0.85), P(0.5, 0.2)]) + line([P(0.5, 0.6), P(0.8, 0.3)]);
    case 'llip': return line([P(0.5, 0.85), P(0.5, 0.2)]) + line([P(0.5, 0.6), P(0.2, 0.3)]) + dot(0.78, 0.75, 0.07);
    case 'lrip': return line([P(0.5, 0.85), P(0.5, 0.2)]) + line([P(0.5, 0.6), P(0.8, 0.3)]) + dot(0.22, 0.75, 0.07);
    case 'sl':
    case 'sl-wyib': return line([P(0.25, 0.2), P(0.5, 0.82), P(0.75, 0.2)]);
    case 'sl-wyif': return line([P(0.25, 0.15), P(0.5, 0.7), P(0.75, 0.15)]) + line([P(0.2, 0.85), P(0.8, 0.85)]);
    case 'bo': return `<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(s * 0.3)}" ry="${n(s * 0.14)}" fill="${ink}"/>`;
    // petit : il se place entre deux cases (`Cell.yobo`)
    case 'yobo': return `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(s * 0.16)}" fill="${paper}" stroke="${ink}" stroke-width="${sw}"/>`;
    case 'jbo': return `${symbolSvg('bo', x, y, w, h, ink, paper)}${bar}`;
    case 'waste': return `<line x1="${n(x + w * 0.08)}" y1="${n(cy)}" x2="${n(x + w * 0.92)}" y2="${n(cy)}" stroke="${ink}" stroke-width="${n(s * 0.2)}"/>`;
    case 'hold': return line([P(0.25, 0.25), P(0.75, 0.25), P(0.75, 0.75), P(0.25, 0.75), P(0.25, 0.25)]) + dot(0.5, 0.5, 0.07);
    case 'co': return text('CO');
    case 'pu': return text('PU');
    default: return text(id.slice(0, 3));
  }
}

/**
 * Torsade a/b sur a+b cases : la bande des a mailles du dessus passe devant. LC : elles partent de la droite vers la
 * gauche ; RC : de la gauche vers la droite. LPC, RPC : mailles du dessous a l'envers (points).
 */
function cableSvg(a: number, b: number, type: string, x: number, y: number, w: number, h: number, ink: string,
  paper: string, sw: string): string {
  const u = w / (a + b);
  const left = type === 'LC' || type === 'LPC';
  const purl = type === 'LPC' || type === 'RPC';
  // bande : bas [x0, x0 + k u], haut [x1, x1 + k u]
  const band = (bx: number, tx: number, k: number, fill: string): string => {
    const pts = [[bx, y + h], [bx + k * u, y + h], [tx + k * u, y], [tx, y]].map(([px, py]) => `${n(px as number)},${n(py as number)}`);
    return `<polygon points="${pts.join(' ')}" fill="${fill}" stroke="none"/>`
      + `<line x1="${n(bx)}" y1="${n(y + h)}" x2="${n(tx)}" y2="${n(y)}" stroke="${ink}" stroke-width="${sw}"/>`
      + `<line x1="${n(bx + k * u)}" y1="${n(y + h)}" x2="${n(tx + k * u)}" y2="${n(y)}" stroke="${ink}" stroke-width="${sw}"/>`;
  };
  // LC : dessus (a) du bas a droite vers le haut a gauche ; dessous (b) du bas a gauche vers le haut a droite.
  const back = left ? band(x, x + a * u, b, paper) : band(x + a * u, x, b, paper);
  const front = left ? band(x + b * u, x, a, paper) : band(x, x + b * u, a, paper);
  let dots = '';
  if (purl) {
    const r = n(Math.min(u, h) * 0.09);
    const bx = left ? x + a * u + (b * u) / 2 : x + (b * u) / 2;
    dots = `<circle cx="${n(bx)}" cy="${n(y + h * 0.22)}" r="${r}" fill="${ink}"/>`;
  }
  return back + dots + front;
}
