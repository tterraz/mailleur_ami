// Chemins JSON dans un patron.

export type Path = readonly (string | number)[];

export function pathKey(p: Path): string {
  return p.join('/');
}

/** Vrai si `path` est `owner` ou un de ses descendants. */
export function within(path: Path, owner: Path): boolean {
  return owner.every((p, i) => p === path[i]);
}

/** Element designe par un chemin ; undefined s'il n'existe pas. */
export function getAt(root: unknown, path: Path): unknown {
  return path.reduce<unknown>((v, k) => (v as Record<string | number, unknown> | undefined)?.[k], root);
}

/** Copie de `root` ou l'element designe est remplace ; tout ce qui n'est pas sur le chemin est partage. */
export function setAt<T>(root: T, path: Path, value: unknown): T {
  const [k, ...rest] = path;
  if (k === undefined) return value as T;
  const child = setAt((root as Record<string | number, unknown>)[k], rest, value);
  if (Array.isArray(root)) return root.map((x, i) => (i === k ? child : x)) as T;
  return { ...root, [k]: child };
}
