// Writes the import lines of the modules under app/ from the names they use. Run it after moving a function to another file.
//   node scripts/imports.mjs <js folder>
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import * as acorn from 'acorn';
const scope = createRequire(import.meta.url)('eslint-scope');
const root = path.resolve(process.argv[2]); const files = fs.readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.js') && !f.startsWith('lang') && !f.includes('vendor'));
const NAMESPACE = { Coach: 'coach.js', Plan: 'plan.js', Outside: 'chesscom.js', Report: 'report.js', Path: 'lessons.js', Friend: 'friend.js', Arena: 'arena.js', Depth: 'depth.js', Save: 'save.js', Teach: 'teach.js', Openings: 'openings.js', Course: 'course.js', Show: 'show.js', Progress: 'progress.js', Playout: 'playout.js', Punish: 'punish.js', Timing: 'timing.js', Keep: 'keep.js' };
const ALIAS = { T: ['i18n.js', 't as T'], W: ['i18n.js', 'L as W'], cloudConfigured: ['cloud.js', 'configured as cloudConfigured'] };
const KNOWN = new Map(); const parsed = new Map();
const parse = (code) => acorn.parse(code, { ecmaVersion: 2024, sourceType: 'module', ranges: true });
for (const f of files) {
  const code = fs.readFileSync(path.join(root, f), 'utf8'); const ast = parse(code); parsed.set(f, [code, ast]);
  for (const n of ast.body) if (n.type === 'ExportNamedDeclaration' && n.declaration) for (const d of n.declaration.id ? [n.declaration.id] : n.declaration.declarations.flatMap((x) => (x.id.type === 'Identifier' ? [x.id] : x.id.properties.map((p) => p.value)))) {
    if (f.startsWith('app/') || ['lib.js', 'i18n.js', 'analysis.js', 'bots.js', 'engine.js', 'store.js', 'cloud.js', 'puzzles.js', 'quiet.js'].includes(f)) { if (KNOWN.has(d.name) && f.startsWith('app/') && KNOWN.get(d.name).startsWith('app/')) console.error('exported twice:', d.name, f, KNOWN.get(d.name)); if (!KNOWN.has(d.name) || f.startsWith('app/')) KNOWN.set(d.name, f); }
  }
}
for (const [f, [code, ast]] of parsed) {
  if (!f.startsWith('app/')) continue;
  const imports = ast.body.filter((n) => n.type === 'ImportDeclaration');
  let body = code; for (const n of [...imports].reverse()) body = body.slice(0, n.start) + body.slice(body[n.end] === '\n' ? n.end + 1 : n.end);
  const sm = scope.analyze(parse(body), { ecmaVersion: 2024, sourceType: 'module' });
  const free = [...new Set(sm.globalScope.through.map((r) => r.identifier.name))];
  const by = new Map(); const star = [];
  const put = (from, what) => { if (!by.has(from)) by.set(from, []); by.get(from).push(what); };
  const side = imports.filter((n) => !n.specifiers.length).map((n) => n.source.value);
  for (const x of free) { if (NAMESPACE[x]) star.push([NAMESPACE[x], x]); else if (ALIAS[x]) put(...ALIAS[x]); else if (KNOWN.has(x) && KNOWN.get(x) !== f) put(KNOWN.get(x), x); }
  const rel = (to) => { const r = path.posix.relative(path.posix.dirname(f), to); return r.startsWith('.') ? r : `./${r}`; };
  const lines = [...star.map(([to, x]) => [to, `import * as ${x} from '${rel(to)}';`]), ...[...by].map(([to, xs]) => [to, `import { ${xs.sort().join(', ')} } from '${rel(to)}';`])]
    .sort((a, b) => (a[0].startsWith('app/') - b[0].startsWith('app/')) || (a[0] < b[0] ? -1 : 1)).map((x) => x[1]);
  const m = /^(\/\/ .*\n)+/.exec(body); const head = m ? m[0] : '';
  const next = `${head}${lines.length || side.length ? `\n${[...side.map((s) => `import '${s}';`), ...lines].join('\n')}\n` : ''}\n${body.slice(head.length).replace(/^\n+/, '')}`;
  if (next !== code) fs.writeFileSync(path.join(root, f), next);
}
