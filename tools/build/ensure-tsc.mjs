// TypeScript 7 runs a native compiler shipped in a per-platform package
// (@typescript/typescript-<os>-<cpu>). npm sometimes skips that optional package on the
// Expo build servers, and then `tsc` fails with "Unable to resolve @typescript/typescript-linux-x64".
// Run before building the engine: if this machine's package is missing, fetch the matching
// version from npm and unpack it into node_modules. Does nothing when it is already there.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = process.cwd();
const tsPkg = join(root, 'node_modules', 'typescript', 'package.json');
if (!existsSync(tsPkg)) process.exit(0);
const { version } = JSON.parse(readFileSync(tsPkg, 'utf8'));
if (Number(version.split('.')[0]) < 7) process.exit(0); // TypeScript 6 and older are plain JavaScript

const dir = `typescript-${process.platform}-${process.arch}`;
const name = `@typescript/${dir}`;
const target = join(root, 'node_modules', '@typescript', dir);
if (existsSync(join(target, 'package.json'))) process.exit(0);

console.log(`ensure-tsc: ${name} is missing, fetching ${version}`);
const work = mkdtempSync(join(tmpdir(), 'tsc-native-'));
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const out = execFileSync(npm, ['pack', `${name}@${version}`, '--silent'], { cwd: work, encoding: 'utf8', shell: process.platform === 'win32' });
const file = out.trim().split('\n').pop();
execFileSync('tar', ['-xzf', file], { cwd: work });
mkdirSync(join(root, 'node_modules', '@typescript'), { recursive: true });
renameSync(join(work, 'package'), target);
rmSync(work, { recursive: true, force: true });
console.log(`ensure-tsc: installed ${name}@${version}`);
