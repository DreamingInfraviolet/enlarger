import { cp, mkdir, rm } from 'node:fs/promises';

import { build } from 'esbuild';

await rm('dist', { recursive: true, force: true });
await mkdir('dist', { recursive: true });

await Promise.all([
  build({
    entryPoints: ['src/main.ts'],
    bundle: true,
    format: 'esm',
    outfile: 'dist/main.js',
    sourcemap: true,
    target: 'es2022',
  }),
  build({
    entryPoints: ['src/worker/optics.worker.ts'],
    bundle: true,
    format: 'esm',
    outfile: 'dist/optics.worker.js',
    sourcemap: true,
    target: 'es2022',
  }),
]);

await Promise.all([
  cp('index.html', 'dist/index.html'),
  cp('src/styles.css', 'dist/styles.css'),
]);
