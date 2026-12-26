// Run from a clean Git checkout after installing vr and tests/browser dependencies.
// Full hardware run only. Focused diagnostics stay available through vr/test/e2e/run.mjs.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync, appendFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const vr = join(root, 'vr');
const git = (...args) => execFileSync('git', args, {cwd: root, encoding: 'utf8'}).trim();
const commit = git('rev-parse', 'HEAD');
const changes = () => git('status', '--porcelain', '--untracked-files=no');
if (changes()) throw Error('Start from a clean checkout of the commit being tested.');
const results = join(vr, 'test-results');
mkdirSync(results, {recursive: true});
const out = mkdtempSync(join(results, 'gpu-' + commit.slice(0, 8) + '-'));
const log = join(out, 'run.log');
const env = { ...process.env, E2E_GPU: '1', E2E_OUT: out, NODE_PATH: join(root, 'tests/browser/node_modules') };
// A leftover filter from a debugging session must never count as a full run.
for (const key of ['E2E_PART', 'E2E_ONLY', 'E2E_GROUP', 'E2E_SKIP_STORY', 'E2E_DISTRICTS']) delete env[key];
const started = new Date().toISOString();
console.log('Recording', log);
writeFileSync(log, [commit, started, process.platform, process.arch, process.version].join(' ') + '\n');

async function run(script) {
  const child = spawn(process.execPath, [script], {cwd: vr, env, stdio: ['ignore', 'pipe', 'pipe']});
  for (const stream of [child.stdout, child.stderr]) {
    stream.on('data', chunk => {
      process.stdout.write(chunk);
      appendFileSync(log, chunk);
    });
  }
  return new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', code => resolve(code === 0));
  });
}

const built = await run('scripts/build.mjs');
const finished = built && await run('test/e2e/run.mjs');
const lines = readFileSync(log, 'utf8').split(/\r?\n/);
const select = pattern => lines.filter(line => pattern.test(line));
const renderers = select(/^Chromium .* · (full suite|allocation)$/);
const failures = select(/^FAIL /);
const passed = select(/^PASS /).length;
const unchanged = git('rev-parse', 'HEAD') === commit && !changes();
const passedSuite = finished && unchanged && passed > 0 && !failures.length &&
  renderers.some(line => line.endsWith(' · full suite')) &&
  renderers.some(line => line.endsWith(' · allocation')) &&
  lines.some(line => line.startsWith(passed + ' passed, 0 failed.'));
const report = {
  commit, started, ended: new Date().toISOString(), platform: process.platform, arch: process.arch,
  node: process.version, built, unchanged, renderers, passed, failures,
  skipped: select(/^skipped: .*checks in all/),
  measurements: select(/^PASS .* (cpu |kB in play|geometries, )/),
  passedSuite, manualReview: 'PS4 Pro, phone, Quest 2, newer Quest and five first visits require separate records.'
};
writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
console.log(passedSuite ? 'Hardware emulator checks passed.' : 'Hardware emulator checks incomplete or failed.', out);
if (!passedSuite) process.exitCode = 1;
