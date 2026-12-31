// Packs the readable source into the few small files that a visitor loads: assets/app.js, assets/app.css and one file
// for each part that is only wanted sometimes (a language, the puzzle pack, famous games, the opening trees).
//   node bundle.mjs <folder of the site>        The folder's index.html is changed to load the packed files.
import fs from 'node:fs'; import path from 'node:path'; import * as esbuild from 'esbuild';
const dir = path.resolve(process.argv[2]); const at = (f) => path.join(dir, f);
fs.rmSync(at('assets'), { recursive: true, force: true });
const { metafile, warnings } = await esbuild.build({
  entryPoints: { app: at('js/main.js') }, outdir: at('assets'), chunkNames: '[name]-[hash]', bundle: true, splitting: true, format: 'esm', target: ['safari16.4', 'chrome110', 'firefox113'],
  minify: true, metafile: true, legalComments: 'inline', charset: 'utf8', external: ['https://*'], logLevel: 'error', absWorkingDir: dir,
});
if (warnings.length) { console.error(warnings); process.exit(1); }
await esbuild.build({ entryPoints: { app: at('css/app.css') }, outdir: at('assets'), bundle: true, minify: true, charset: 'utf8', external: ['*.woff2', 'data:*', 'http*'], logLevel: 'error' });
const first = Object.entries(metafile.outputs).find(([, o]) => o.entryPoint === 'js/main.js')[1];
const early = first.imports.filter((i) => i.kind === 'import-statement' && !i.external).map((i) => i.path); // needed at once: fetched together, not one after the other
let html = fs.readFileSync(at('index.html'), 'utf8');
const swap = (from, to) => { if (html.split(from).length !== 2) throw new Error(`index.html: expected one ${from}`); html = html.replace(from, () => to); };
swap('<script type="module" src="js/main.js"></script>', '<script type="module" src="assets/app.js"></script>');
swap('href="css/app.css"', 'href="assets/app.css"');
swap('</head>', `${['assets/app.js', ...early].map((f) => `<link rel="modulepreload" href="${f}">`).join('\n')}\n</head>`);
fs.writeFileSync(at('index.html'), html);
const size = (f) => fs.statSync(at(f)).size; const all = Object.keys(metafile.outputs);
console.log(`packed: ${all.length} files; at the start ${Math.round((size('assets/app.js') + early.reduce((a, f) => a + size(f), 0)) / 1024)} KB of code in ${1 + early.length}`);
