import type { Fabric } from '../model/fabric.ts';
import { buildMesh } from './mesh.ts';
import { relax } from './relax.ts';
import { drawYarn } from './yarn.ts';
import type { Drawing } from './yarn.ts';

export * from './cholesky.ts';
export * from './dress.ts';
export * from './garments.ts';
export * from './inflate.ts';
export * from './mannequin.ts';
export * from './mesh.ts';
export * from './pick.ts';
export * from './proportion.ts';
export * from './relax.ts';
export * from './svg.ts';
export * from './tube.ts';
export * from './twofold.ts';
export * from './weave.ts';
export * from './yarn.ts';

/** Tricot dessine, vu de l'endroit ; une piece en rond est montree ouverte au debut du tour. `stretch` : `rowStretch`. */
export function renderFabric(f: Fabric, stretch = 1): Drawing {
  const mesh = buildMesh(f, false, stretch);
  return drawYarn(f, mesh, relax(mesh));
}
