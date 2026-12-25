// Names used but never defined, imported but not there, or defined twice, in every file of src/. Opening the app does not show these: a name is only missed when its line runs.
// It borrows what is on the Mac already: the TypeScript inside VS Code, and the Node inside the test browser's Python package. Nothing is installed and nothing is written.
// Run:  ~/.venvs/stroom-e2e/lib/python3.*/site-packages/playwright/driver/node tools/check-names.cjs      (TS=path names another typescript.js)
const fs = require('fs'), path = require('path'), root = path.resolve(__dirname, '..');
const ts = require(process.env.TS || '/Applications/Visual Studio Code.app/Contents/Resources/app/extensions/node_modules/typescript/lib/typescript.js');
const F = [], walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (/\.m?js$/.test(f.name)) F.push(p); } }; walk(path.join(root, 'src'));
const P = ts.createProgram(F, { allowJs: true, checkJs: true, noEmit: true, target: 99, module: 99, moduleResolution: 2, moduleDetection: 3, lib: ['lib.esnext.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts', 'lib.webworker.d.ts'], skipLibCheck: true, types: [] });
// not found, not exported, defined twice, a member or a field twice; and whatever cannot be read at all (under 2000)
const NAMES = new Set([2304, 2552, 2305, 2614, 2724, 2459, 2460, 2613, 18004, 2300, 2451, 2393, 1117]), out = [];
for (const f of P.getSourceFiles()) if (F.includes(f.fileName)) for (const d of [...P.getSyntacticDiagnostics(f), ...P.getSemanticDiagnostics(f)]) if (d.code < 2000 ? P.getSyntacticDiagnostics(f).includes(d) || NAMES.has(d.code) : NAMES.has(d.code)) { const q = f.getLineAndCharacterOfPosition(d.start); out.push(`FAIL ${path.relative(root, f.fileName)}:${q.line + 1}  ${ts.flattenDiagnosticMessageText(d.messageText, ' ').slice(0, 160)}`); }
console.log([...new Set(out), `${out.length ? 'FAIL' : 'PASS'} ${F.length} files, ${out.length} names wrong`].join('\n')); process.exit(out.length ? 1 : 0);
