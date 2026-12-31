// The rules of the code's structure, checked: every import (also those loaded on demand) points at a file and a name that
// exist, app/core depends on nothing above it, the chess knowledge never touches the page, and no file grows past a limit.
//   node scripts/structure.mjs <js folder>
import fs from 'node:fs'; import path from 'node:path'; import * as acorn from 'acorn'; import * as walk from 'acorn-walk';
const root = path.resolve(process.argv[2]); const problems = [];
const files = fs.readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.js') && !f.includes('vendor'));
const DATA = /^(lang\/|pack|replies|repertoire|openings-data|puzzles|lessons|games)/; const LIMIT = 800;
const names = new Map(); const asts = new Map();
for (const f of files) {
  const code = fs.readFileSync(path.join(root, f), 'utf8'); const ast = acorn.parse(code, { ecmaVersion: 2024, sourceType: 'module' }); asts.set(f, ast);
  const out = new Set(); names.set(f, out);
  for (const n of ast.body) if (n.type === 'ExportNamedDeclaration') { const d = n.declaration; if (d && d.id) out.add(d.id.name); else if (d) for (const x of d.declarations) { if (x.id.type === 'Identifier') out.add(x.id.name); else for (const p of x.id.properties) out.add(p.value.name); } for (const s of n.specifiers) out.add(s.exported.name); }
  const lines = code.split('\n').length; if (lines > LIMIT && !DATA.test(f)) problems.push(`${f}: ${lines} lines, more than ${LIMIT}`);
}
for (const [f, ast] of asts) {
  const to = (s) => path.posix.normalize(path.posix.join(path.posix.dirname(f), s));
  const need = (s, what) => { if (!s.startsWith('.')) return; const t = to(s); if (!names.has(t)) problems.push(`${f}: ${s} does not exist`); else if (what && !names.get(t).has(what)) problems.push(`${f}: ${t} has no "${what}"`); else if (f.startsWith('app/core/') && t.startsWith('app/') && !t.startsWith('app/core/')) problems.push(`${f}: core may not use ${t}`); else if (!f.startsWith('app/') && f !== 'main.js' && t.startsWith('app/')) problems.push(`${f}: chess knowledge may not use the page (${t})`); };
  walk.simple(ast, {
    ImportDeclaration(n) { if (!n.specifiers.length) need(n.source.value); for (const s of n.specifiers) need(n.source.value, s.imported ? s.imported.name : null); },
    ImportExpression(n) { if (n.source.type === 'Literal') need(n.source.value); },
  });
}
console.log(problems.length ? problems.join('\n') : `structure: ${files.length} files, no problems`); process.exit(problems.length ? 1 : 0);
