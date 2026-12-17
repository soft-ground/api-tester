// Fail the build if a packaged app is missing the files it cannot start without, or if the
// database cannot start from the packaged template.
//
// embedded-postgres ships its Postgres binaries as per-platform *optional* npm dependencies
// (@embedded-postgres/<platform>-<arch>). npm treats a failed optional install as non-fatal, so a
// flaky install produces an installer that builds, uploads and publishes fine — and then fails at
// every launch ("Cannot find package '@embedded-postgres/windows-x64'"). That happened once: the
// 0.1.8 Windows installer was 30 MB smaller than 0.1.7 and nothing in CI noticed. Because the
// updater only starts after a successful boot, such a release cannot even update itself — so the
// check has to happen before it is published.
//
// Checks every unpacked app under release/: the platform package must exist, with the actual
// postgres binary inside it, and match the architecture of the folder it was built for.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const releaseDir = join(here, '..', 'release');

// electron-builder's unpacked output folder -> [where node_modules lives, expected engine package]
const TARGETS = [
  { dir: 'win-unpacked', app: 'resources/app', pkg: 'windows-x64', bin: 'postgres.exe' },
  { dir: 'linux-unpacked', app: 'resources/app', pkg: 'linux-x64', bin: 'postgres' },
  { dir: 'mac', app: 'API Tester.app/Contents/Resources/app', pkg: 'darwin-x64', bin: 'postgres' },
  { dir: 'mac-arm64', app: 'API Tester.app/Contents/Resources/app', pkg: 'darwin-arm64', bin: 'postgres' },
];

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

// Boot the packaged postgres from a copy of the packaged template, prepared the way db.ts does it.
// Only possible when the template matches the machine running the build.
async function verifyTemplateBoots(resources, binDir) {
  const template = join(resources, 'pg-template');
  const tagFile = join(template, 'ARCH_TAG');
  const { archTag, preparePgDataDir } = await import(
    pathToFileURL(join(here, '..', 'dist', 'db.js')).href
  );
  if (!existsSync(tagFile) || readFileSync(tagFile, 'utf8').trim() !== archTag()) return;

  const work = mkdtempSync(join(tmpdir(), 'pg-verify-'));
  const data = join(work, 'data');
  const logFile = join(work, 'postgres.log');
  const pgCtl = join(binDir, process.platform === 'win32' ? 'pg_ctl.exe' : 'pg_ctl');
  try {
    cpSync(template, data, { recursive: true });
    preparePgDataDir(data);
    const port = await freePort();
    // pg_ctl rather than postgres directly: it also works from an elevated Windows CI runner.
    // Unix sockets are off because their default directory may not be writable.
    const options =
      `-p ${port} -c io_method=sync` +
      (process.platform === 'win32' ? '' : " -c unix_socket_directories=''");
    execFileSync(pgCtl, ['start', '-w', '-t', '60', '-D', data, '-l', logFile, '-o', options], {
      stdio: 'ignore',
    });
    execFileSync(pgCtl, ['stop', '-w', '-m', 'fast', '-D', data], { stdio: 'ignore' });
    console.log(`[verify-package] database starts from the packaged template (${archTag()})`);
  } catch (e) {
    const output = existsSync(logFile) ? readFileSync(logFile, 'utf8') : e.message;
    problems.push(`database does not start from the packaged template:\n${output}`);
  } finally {
    rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  }
}

const checked = [];
const problems = [];
for (const t of TARGETS) {
  const root = join(releaseDir, t.dir);
  if (!existsSync(root)) continue;
  const base = join(root, t.app, 'node_modules', '@embedded-postgres', t.pkg);
  const bin = join(base, 'native', 'bin', t.bin);
  checked.push(t.dir);
  if (!existsSync(base)) {
    problems.push(`${t.dir}: missing @embedded-postgres/${t.pkg} (${base})`);
  } else if (!existsSync(bin)) {
    problems.push(`${t.dir}: @embedded-postgres/${t.pkg} is present but ${t.bin} is missing`);
  } else {
    await verifyTemplateBoots(join(root, dirname(t.app)), dirname(bin));
  }
}

if (checked.length === 0) {
  console.error(`[verify-package] no unpacked app found under ${releaseDir} — nothing was verified`);
  process.exit(1);
}
if (problems.length) {
  console.error('[verify-package] FAILED — the package would not start:');
  for (const p of problems) console.error('  - ' + p);
  process.exit(1);
}
console.log(`[verify-package] ok: ${checked.join(', ')}`);
