// Copia fontes (@fontsource) e Chart.js para public/, servidos pela CDN.
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const nm = path.join(root, 'node_modules');
const copy = (from, to) => { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); };

const fonts = { montserrat: [500, 600, 700, 800], inter: [400, 500, 600] };
let n = 0;
for (const [fam, weights] of Object.entries(fonts)) {
  const src = path.join(nm, '@fontsource', fam, 'files');
  for (const f of fs.readdirSync(src)) {
    const m = f.match(new RegExp(`^${fam}-latin-(\\d+)-normal\\.woff2?$`));
    if (m && weights.includes(Number(m[1]))) { copy(path.join(src, f), path.join(root, 'public', 'fonts', fam, 'files', f)); n++; }
  }
}
copy(path.join(nm, 'chart.js', 'dist', 'chart.umd.min.js'), path.join(root, 'public', 'vendor', 'chart.umd.js'));
console.log(`build: ${n} fontes + chart.js copiados para public/`);
