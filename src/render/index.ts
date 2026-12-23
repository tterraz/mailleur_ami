import type { Fabric } from '../model/fabric.ts';
import { buildMesh } from './mesh.ts';
import { relax } from './relax.ts';
import { drawYarn } from './yarn.ts';
import type { Drawing } from './yarn.ts';

export * from './cholesky.ts';
export * from './mesh.ts';
export * from './pick.ts';
export * from './relax.ts';
export * from './svg.ts';
export * from './yarn.ts';

/** Tricot dessine, vu de l'endroit ; une piece en rond est montree ouverte au debut du tour. */
export function renderFabric(f: Fabric): Drawing {
  const mesh = buildMesh(f);
  return drawYarn(f, mesh, relax(mesh));
}
