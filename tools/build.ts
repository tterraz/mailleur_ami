// Construit l'application en une seule page sans dependance, lisible hors ligne : dist/mailleur_ami.html.
//   node tools/build.ts [--watch]

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { context } from 'esbuild';
import type { BuildResult } from 'esbuild';

const ROOT = join(import.meta.dirname, '..');
const OUT = join(ROOT, 'dist', 'mailleur_ami.html');

function page(r: BuildResult): void {
  if (r.errors.length > 0) return;
  const file = (ext: string): string => r.outputFiles?.find((f) => f.path.endsWith(ext))?.text.trim() ?? '';
  const html = readFileSync(join(ROOT, 'src/web/index.html'), 'utf8')
    .replace('/*STYLE*/', () => file('.css')).replace('/*SCRIPT*/', () => file('.js'));
  mkdirSync(join(ROOT, 'dist'), { recursive: true });
  writeFileSync(OUT, html);
  console.log(`${OUT} (${Math.round(Buffer.byteLength(html) / 1024)} Ko)`);
}

const build = await context({
  absWorkingDir: ROOT, entryPoints: ['src/web/main.ts', 'src/web/style.css'], outdir: 'dist', bundle: true, minify: true, format: 'esm',
  write: false, target: 'es2022', charset: 'utf8', logLevel: 'info',
  plugins: [{ name: 'page', setup: (b) => b.onEnd(page) }],
});
if (process.argv.includes('--watch')) await build.watch();
else {
  await build.rebuild();
  await build.dispose();
}
