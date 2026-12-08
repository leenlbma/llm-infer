const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {articles}=require('../chapters/text/build.cjs');
module.exports=async function testTextReader(browser,root){
  const context=await browser.newContext({javaScriptEnabled:false,viewport:{width:320,height:740},acceptDownloads:true});
  try{
    const page=await context.newPage(),external=[];
    await page.route(/^https?:/,r=>{external.push(r.request().url());return r.abort();});
    const dir=path.join(root,'chapters/text'),file=f=>pathToFileURL(path.join(dir,f)).href;
    await page.goto(file('index.html'));
    assert.equal(await page.locator('article').count(),11);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    for(const [i,name] of articles.entries()){
      const id='#ch'+name.slice(0,2);
      await page.locator('.toc a[href="'+id+'"]').click();assert.equal(new URL(page.url()).hash,id);
      const section=page.locator(id),body=await section.locator('h2,h3,p').allTextContents();
      assert.equal(body.join('\n\n'),fs.readFileSync(path.join(dir,name+'.txt'),'utf8').trim());
      if(i===0){const download=page.waitForEvent('download');await section.getByText('下载本篇 TXT').click();
        assert.equal((await download).suggestedFilename(),name+'.txt');}
      await section.getByText('回目录').click();
    }
    const pending=page.waitForEvent('download');await page.getByText('下载 TXT 全集').click();
    const d=await pending;assert.equal(d.suggestedFilename(),'大模型推理加速手册-纯文字版.txt');
    assert.deepEqual(fs.readFileSync(await d.path()),fs.readFileSync(path.join(dir,'handbook.txt')));
    assert.deepEqual(external,[],'reader should not request remote resources');
  }finally{await context.close();}
};
