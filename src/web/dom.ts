// Petites aides pour construire la page.

type Child = Node | string;

/** Cree un element ; les proprietes sont celles du DOM (`className`, `onclick`, `textContent`…). */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: Child[]): HTMLElementTagNameMap[K] {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
}

/** Element de la page par son identifiant ; erreur s'il manque. */
export function byId(id: string): HTMLElement {
  const e = document.getElementById(id);
  if (!e) throw new Error(`element absent : #${id}`);
  return e;
}

export function svgMarkup(width: number, height: number, content: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`
    + `${content}</svg>`;
}
