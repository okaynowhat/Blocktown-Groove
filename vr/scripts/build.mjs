// Builds the app into dist/: one hashed script, the hashed online worker (signatures for online play,
// src/net/worker.ts) and index.html. With --dev, rebuilds on change and serves it.
import { build, context } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const dev = process.argv.includes('--dev');
const version = (await readFile(join(root, 'VERSION'), 'utf8')).trim();

const options = {
  entryPoints: [join(root, 'src/main.ts')],
  bundle: true,
  format: 'iife',
  target: ['chrome110', 'firefox115', 'safari16'],
  minify: !dev,
  sourcemap: dev ? 'inline' : false,
  legalComments: 'eof',
  define: { __VERSION__: JSON.stringify(version), __NET_WORKER__: '"net-worker.js"' },
  logLevel: 'warning',
  write: false,
};

async function writeHtml(script) {
  const html = (await readFile(join(root, 'src/index.html'), 'utf8')).replace('__SCRIPT__', script);
  await writeFile(join(dist, 'index.html'), html.replace('<title>', `<meta name="version" content="${version}">\n<title>`));
}

async function writeOutput(js) {
  const name = `app-${createHash('sha256').update(js).digest('hex').slice(0, 10)}.js`;
  await writeFile(join(dist, name), js);
  await writeHtml(name);
  return name;
}

/** The online worker: built first, so the app knows its hashed name. */
async function buildWorker() {
  const result = await build({ ...options, entryPoints: [join(root, 'src/net/worker.ts')], define: { __VERSION__: JSON.stringify(version) } });
  const js = result.outputFiles[0].contents;
  const name = dev ? 'net-worker.js' : `net-${createHash('sha256').update(js).digest('hex').slice(0, 10)}.js`;
  await writeFile(join(dist, name), js);
  return { name, size: js.length };
}

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });
const worker = await buildWorker();
options.define.__NET_WORKER__ = JSON.stringify(worker.name);

if (!dev) {
  const result = await build(options);
  const js = result.outputFiles[0].contents;
  const name = await writeOutput(js);
  console.log(`built dist/${name} (${(js.length / 1024).toFixed(0)} KiB), dist/${worker.name} (${(worker.size / 1024).toFixed(0)} KiB) and dist/index.html, version ${version}`);
} else {
  // Dev: esbuild writes dist/app.js on every change and serves dist/ (it waits for a rebuild to finish).
  const ctx = await context({ ...options, write: true, outfile: join(dist, 'app.js') });
  await writeHtml('app.js');
  await ctx.watch();
  const { port } = await ctx.serve({ servedir: dist, port: Number(process.env.PORT ?? 8080) });
  console.log(`dev server: http://localhost:${port}/ (rebuilds on change; Ctrl+C to stop)`);
}
