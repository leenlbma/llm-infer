const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {pages,render}=require('../ui/build-shell.cjs');
const {chapters}=require('../ui/shell.js');
const root=path.resolve(__dirname,'..');

test('every page carries the current static shell, so navigation is in the first paint',()=>{
  assert.equal(pages.length,13);
  for(const page of pages){
    const html=fs.readFileSync(path.join(root,page.file),'utf8');
    assert.equal(html,render(page),'run node ui/build-shell.cjs: '+page.file);
    assert.equal((html.match(/<!-- shell:start -->/g)||[]).length,1,page.file);
    assert.ok(html.indexOf('class="shell-bar"')<html.indexOf('<header')||!html.includes('<header class="hero">'),page.file);
  }
});

test('the rail lists every chapter once and marks only the current one',()=>{
  chapters.forEach((c,i)=>{
    const html=fs.readFileSync(path.join(root,c.path),'utf8');
    const rail=html.match(/<nav class="shell-rail"[\s\S]*?<\/nav>/)[0];
    assert.equal((rail.match(/data-slug=/g)||[]).length,chapters.length);
    assert.equal((rail.match(/aria-current="page"/g)||[]).length,1);
    assert.ok(rail.includes(`data-slug="${c.slug}" aria-current="page"`));
    const index=html.match(/<nav class="shell-index"[\s\S]*?<\/nav>/)[0];
    for(const [,id] of index.matchAll(/href="#([^"]+)"/g))assert.ok(html.includes('id="'+id+'"'),c.slug+' #'+id);
  });
});
