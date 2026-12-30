// Turns prototype.dc.html + screens.json into one file per screen.  npm run design
//   out/index.html              every screen on one page; open it in a browser
//   out/project/*.dc.html       the same screens, ready to publish to a Claude Design canvas
//   out/project/canvas.json     that canvas's layout
//   out/project/support.js      local viewing only; a canvas brings its own
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (...p) => fs.readFileSync(path.join(here, ...p), 'utf8').replace(/\r\n/g, '\n');
const out = path.join(here, 'out');
const project = path.join(out, 'project');
const { pages, screens } = JSON.parse(read('screens.json'));
const template = read('prototype.dc.html');

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(project, { recursive: true });

for (const s of screens) {
  const html = template.replace(/%%(\w+)%%/g, (_, k) => {
    if (s[k] === undefined) throw new Error(`${s.file}: "${k}" is missing in screens.json`);
    return s[k];
  });
  fs.writeFileSync(path.join(project, `${s.file}.dc.html`), html);
}

const boards = Object.fromEntries(screens.map(({ file, x, y, w, h, title, page }) => [`${file}.dc.html`, { x, y, w, h, title, page, is_interactive: true }]));
const canvas = {
  v: 3,
  createdOnFiles: { v: 1, at: new Date().toISOString() },
  title: 'Vehicle Log mockups',
  launch: { view: 'canvas', page: pages[0].id },
  pages,
  boards,
  order: Object.keys(boards),
  notes: {},
  designSystems: [],
};
fs.writeFileSync(path.join(project, 'canvas.json'), JSON.stringify(canvas, null, 1));

const umd = (pkg, file) => read('..', '..', 'node_modules', pkg, 'umd', file);
fs.writeFileSync(path.join(project, 'support.js'), [umd('react', 'react.production.min.js'), umd('react-dom', 'react-dom.production.min.js'), read('runtime.js')].join('\n'));

const zoom = (s) => (s.w > 1000 ? 0.5 : s.w > 500 ? 0.6 : 0.8);
const card = (s) => `<figure style="width:${s.w * zoom(s)}px"><div style="height:${s.h * zoom(s)}px"><iframe loading="lazy" title="${s.title}" src="project/${s.file}.dc.html" style="width:${s.w}px;height:${s.h}px;transform:scale(${zoom(s)})"></iframe></div><figcaption><a href="project/${s.file}.dc.html">${s.title}</a> <code>${s.file}</code></figcaption></figure>`;
fs.writeFileSync(path.join(out, 'index.html'), `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Vehicle Log mockups</title>
<style>body{margin:32px;font:15px/1.4 system-ui,sans-serif;background:#e4e5ec;color:#191d2e}section{display:flex;flex-wrap:wrap;gap:28px;margin-bottom:48px}figure{margin:0}figure div{overflow:hidden;border-radius:14px}iframe{border:0;transform-origin:0 0}figcaption{margin-top:8px}a{color:inherit}code{color:#5d6276}</style></head>
<body><h1>Vehicle Log mockups</h1>
${pages.map((p) => `<h2>${p.name}</h2><section>${screens.filter((s) => s.page === p.id).map(card).join('')}</section>`).join('\n')}
</body></html>
`);
console.log(`${screens.length} screens. Open ${path.join(out, 'index.html')}`);
