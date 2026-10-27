import { readFileSync, existsSync } from 'node:fs';

const tag = process.argv[2] || process.env.RELEASE_TAG;
const match = /^(desktop-)?v(\d+\.\d+\.\d+)$/.exec(tag || '');
if (!match) {
  console.error('Expected a release tag such as v1.9.0 or desktop-v0.1.11.');
  process.exit(1);
}

const version = match[2];
const packages = match[1] ? ['desktop'] : ['server', 'web'];
for (const directory of packages) {
  const manifest = JSON.parse(readFileSync(new URL(`../${directory}/package.json`, import.meta.url), 'utf8'));
  const lock = JSON.parse(readFileSync(new URL(`../${directory}/package-lock.json`, import.meta.url), 'utf8'));
  if ([manifest.version, lock.version, lock.packages?.['']?.version].some((value) => value !== version)) {
    console.error(`${directory}: tag ${tag} does not match package and lockfile versions.`);
    process.exit(1);
  }
}
if (!existsSync(new URL(`../docs/releases/${tag}.md`, import.meta.url))) {
  console.error(`Missing release notes: docs/releases/${tag}.md`);
  process.exit(1);
}
console.log(`Verified ${tag}: ${packages.join(', ')} versions and release notes match.`);
