// Write the site shell (top bar, chapter rail, on-page index) into every page as
// static HTML, so navigation is part of the first paint and never shifts the
// article. Run after changing chapters or section lists: node ui/build-shell.cjs
// `--check` fails if any page is out of date.
'use strict';
const fs = require('node:fs'), path = require('node:path');
const {chapters, markup} = require('./shell.js');
const root = path.resolve(__dirname, '..');
const START = '<!-- shell:start -->', END = '<!-- shell:end -->';
const pages = [
  {file: 'index.html', prefix: '', chapter: -1, crumb: ''},
  {file: 'benchmarks/h100/index.html', prefix: '../../', chapter: -1, crumb: '实测对照 · 单卡 H100'},
  ...chapters.map((c, i) => ({file: c.path, prefix: '../../', chapter: i, crumb: ''}))
];
const decode = s => s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').trim();
function toc(html) {
  const hero = html.match(/<header class="hero">[\s\S]*?<\/header>/);
  const nav = hero && hero[0].match(/<nav class="toc">([\s\S]*?)<\/nav>/);
  if (!nav) return [];
  return [...nav[1].matchAll(/<a href="(#[^"]+)">(?:<span class="mono">[^<]*<\/span>)?([\s\S]*?)<\/a>/g)].map(m => [m[1], decode(m[2])]);
}
function render(page) {
  let html = fs.readFileSync(path.join(root, page.file), 'utf8');
  const block = START + '\n' + markup({...page, toc: toc(html)}) + '\n' + END;
  if (html.includes(START)) html = html.replace(new RegExp(START + '[\\s\\S]*?' + END), () => block);
  else html = html.replace(/<body([^>]*)>\n?/, (m) => m.trimEnd() + '\n' + block + '\n');
  // The behaviour script runs last; navigation markup does not depend on it.
  const tag = `<script src="${page.prefix}ui/shell.js"></script>`;
  html = html.replace(new RegExp('[ \\t]*' + tag.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') + '\\n?', 'g'), '');
  html = html.replace(/([ \t]*)<\/body>/, (m, ws) => `${ws}  ${tag}\n${m}`);
  if (page.chapter >= 0) html = html.replace(/<body(?: class="[^"]*")?>/, '<body class="has-rail has-index">');
  return html;
}
if (require.main === module) for (const page of pages) {
  const file = path.join(root, page.file), next = render(page);
  if (process.argv.includes('--check')) { if (fs.readFileSync(file, 'utf8') !== next) throw Error('Shell markup out of date: ' + page.file); }
  else fs.writeFileSync(file, next);
}
module.exports = {pages, render};
