const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const pages=['index.html', ...fs.readdirSync(root).filter(s=>s.startsWith('tui-li-')).map(s=>s+'/index.html')];
test('all twelve static pages have valid scripts, unique IDs and working internal links',()=>{
  assert.equal(pages.length,12);
  for (const rel of pages) {
    const file=path.join(root,rel),s=fs.readFileSync(file,'utf8');
    const ids=[...s.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
    assert.equal(ids.length,new Set(ids).size,rel);
    for(const m of s.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)){
      const src=m[1].match(/src="([^"]+)"/);
      new vm.Script(src?fs.readFileSync(path.resolve(path.dirname(file),src[1]),'utf8'):m[2],{filename:rel});
    }
    for(const [,url] of s.matchAll(/<a\s[^>]*?href="([^"]+)"/g)){
      if(/^(https?:|mailto:|\/\/)/.test(url)) continue;
      const [dest,anchor]=url.split('#');
      const target=dest?path.resolve(path.dirname(file),dest):file;
      assert.ok(fs.statSync(target).isFile(),rel+' → '+url);
      if(anchor)assert.ok(fs.readFileSync(target,'utf8').includes('id="'+decodeURIComponent(anchor)+'"'),url);
    }
  }
});

test('handbook documentation and source index resolve their local Markdown links', () => {
  for (const rel of ['README.md', 'docs/model.md', 'docs/roadmap.md', 'references/README.md', 'benchmarks/README.md']) {
    const file=path.join(root,rel);
    const md=fs.readFileSync(file,'utf8');
    for (const [,href] of md.matchAll(/\[[^\]]+\]\(([^\s)]+)\)/g)) {
      if (/^https?:\/\//.test(href)) continue;
      assert.ok(fs.existsSync(path.resolve(path.dirname(file),href)),rel+' → '+href);
    }
  }
});

test('GitHub README links to every published chapter and its actual simulator anchors', () => {
  const md = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const base = new URL('https://leenlbma.github.io/llm-infer/');
  const linkedPages = new Set();
  for (const [, href] of md.matchAll(/\[[^\]]+\]\(([^\s)]+)\)/g)) {
    if (!href.startsWith(base.href)) continue;
    const url = new URL(href);
    const rel = decodeURIComponent(url.pathname.slice(base.pathname.length));
    const file = rel.endsWith('/') || rel === '' ? rel + 'index.html' : rel;
    assert.ok(fs.statSync(path.join(root, file)).isFile(), href);
    if (file.endsWith('.html')) linkedPages.add(file);
    if (url.hash) {
      const html = fs.readFileSync(path.join(root, file), 'utf8');
      assert.ok(html.includes('id="' + decodeURIComponent(url.hash.slice(1)) + '"'), href);
    }
  }
  assert.deepEqual([...linkedPages].sort(), [...pages].sort());
});
