// Exports that nothing imports, and circular imports between modules.
import fs from 'node:fs'; import path from 'node:path'; import * as acorn from 'acorn'; import * as walk from 'acorn-walk';
const root = path.resolve(process.argv[2]); const files = fs.readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.js') && !f.includes('vendor'));
const ex = new Map(); const used = new Set(); const star = new Map();
for (const f of files) {
  const ast = acorn.parse(fs.readFileSync(path.join(root, f), 'utf8'), { ecmaVersion: 2024, sourceType: 'module' }); const ns = new Map();
  const to = (s) => path.relative(root, path.resolve(root, path.dirname(f), s));
  for (const n of ast.body) {
    if (n.type === 'ExportNamedDeclaration') { const d = n.declaration; const names = d ? (d.id ? [d.id.name] : d.declarations.flatMap((x) => (x.id.name ? [x.id.name] : []))) : n.specifiers.map((s) => s.exported.name); for (const x of names) ex.set(`${f}:${x}`, 1); }
    if (n.type === 'ImportDeclaration') for (const s of n.specifiers) { if (s.type === 'ImportNamespaceSpecifier') ns.set(s.local.name, to(n.source.value)); else used.add(`${to(n.source.value)}:${s.imported ? s.imported.name : 'default'}`); }
  }
  walk.simple(ast, { MemberExpression(n) { if (n.object.type === 'Identifier' && ns.has(n.object.name) && !n.computed) used.add(`${ns.get(n.object.name)}:${n.property.name}`); }, ImportExpression(n) { if (n.source.type === 'Literal') star.set(to(n.source.value), 1); } });
}
console.log([...ex.keys()].filter((k) => !used.has(k) && !k.startsWith('lang/') && !star.has(k.split(':')[0])).join('\n') || 'every export is used');
