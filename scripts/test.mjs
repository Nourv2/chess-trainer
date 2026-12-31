// Runs every tests/*.test.mjs. They import a copy of js/ whose library file is chess.js from npm instead of a CDN.
import fs from 'node:fs'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
const root = path.resolve(import.meta.dirname, '..'); const copy = path.join(root, 'tests', 'sitejs');
fs.rmSync(copy, { recursive: true, force: true }); fs.cpSync(path.join(root, 'js'), copy, { recursive: true, dereference: true });
fs.writeFileSync(path.join(copy, 'lib.js'), "export { Chess } from 'chess.js';\nexport const Chessground = null;\n");
let bad = 0;
for (const f of fs.readdirSync(path.join(root, 'tests')).filter((x) => x.endsWith('.test.mjs')).sort()) {
  const r = spawnSync(process.execPath, [path.join(root, 'tests', f)], { encoding: 'utf8', cwd: path.join(root, 'tests') });
  console.log(`${r.status === 0 ? 'ok  ' : 'FAIL'} ${f}`); if (r.status !== 0) { bad += 1; console.log((r.stdout + r.stderr).slice(-1500)); }
}
fs.rmSync(copy, { recursive: true, force: true }); process.exit(bad ? 1 : 0);
