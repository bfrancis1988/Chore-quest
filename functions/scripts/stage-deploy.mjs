// Stage a self-contained deploy folder at functions/dist (firebase.json "source").
// Cloud Build runs `npm install` on the uploaded folder and can't see npm workspaces, so the workspace
// dependency @chore-legends/engine is vendored as a local file: dependency next to the compiled code.
//
// functions/dist/
//   package.json        main lib/index.js, deps: firebase-admin, firebase-functions, engine -> file:vendor/engine
//   lib/                tsc output (copied from functions/lib)
//   vendor/engine/      packages/engine/dist + a minimal package.json
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const functionsDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const engineDir = join(functionsDir, '..', 'packages', 'engine');
const out = join(functionsDir, 'dist');

const pkg = JSON.parse(readFileSync(join(functionsDir, 'package.json'), 'utf8'));
const enginePkg = JSON.parse(readFileSync(join(engineDir, 'package.json'), 'utf8'));

if (!existsSync(join(functionsDir, 'lib', 'index.js'))) throw new Error('functions/lib/index.js missing: run tsc first');
if (!existsSync(join(engineDir, 'dist', 'index.js'))) throw new Error('packages/engine/dist missing: run `npm run -w @chore-legends/engine build`');

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'vendor', 'engine'), { recursive: true });
cpSync(join(functionsDir, 'lib'), join(out, 'lib'), { recursive: true });
cpSync(join(engineDir, 'dist'), join(out, 'vendor', 'engine', 'dist'), { recursive: true });
writeFileSync(
  join(out, 'vendor', 'engine', 'package.json'),
  JSON.stringify({ name: enginePkg.name, version: enginePkg.version, private: true, main: enginePkg.main, types: enginePkg.types }, null, 2) + '\n',
);

const deps = { ...pkg.dependencies, [enginePkg.name]: 'file:vendor/engine' };
writeFileSync(
  join(out, 'package.json'),
  JSON.stringify({ name: pkg.name, version: pkg.version, private: true, main: pkg.main, engines: pkg.engines, dependencies: deps }, null, 2) + '\n',
);
console.log(`staged ${out}`);
