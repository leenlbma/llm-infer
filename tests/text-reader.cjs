const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const http=require('node:http');
const {pathToFileURL}=require('node:url');
const {articles}=require('../chapters/text/build.cjs');
module.exports=async function testTextReader(browser,root){
  const context=await browser.newContext({javaScriptEnabled:false,viewport:{width:320,height:740},acceptDownloads:true});
  let server;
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
      await section.getByText('回目录').click();
    }
    // file: documents have opaque origins; Chromium may display TXT instead of downloading.
    await page.goto(file('01-latency.txt'));
    assert.equal((await page.locator('body').innerText()).trim(),fs.readFileSync(path.join(dir,'01-latency.txt'),'utf8').trim());
    assert.deepEqual(external,[],'offline reading should not request remote resources');

    // Exercise a real same-origin HTTP download. Intercepted downloads can be
    // cancelled by Chromium without asking Playwright to fulfill their request.
    const allowed=new Set(['index.html','reading.css','handbook.txt',...articles.map(n=>n+'.txt')]);
    server=http.createServer((req,res)=>{
      const name=req.url.slice(1);
      if(!allowed.has(name)){res.writeHead(404);res.end();return;}
      const type=name.endsWith('.html')?'text/html':name.endsWith('.css')?'text/css':'text/plain';
      res.writeHead(200,{'Content-Type':type+'; charset=utf-8'});res.end(fs.readFileSync(path.join(dir,name)));
    });
    await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
    const site='http://127.0.0.1:'+server.address().port+'/';
    await page.unroute(/^https?:/);
    await page.goto(site+'index.html');
    for(const [link,name,fileName] of [[page.getByText('下载 TXT 全集'),'handbook.txt','大模型推理加速手册-纯文字版.txt'],
      [page.locator('#ch01').getByText('下载本篇 TXT'),articles[0]+'.txt',articles[0]+'.txt']]){
      const [d]=await Promise.all([page.waitForEvent('download'),link.click()]);
      assert.equal(d.suggestedFilename(),fileName);
      assert.deepEqual(fs.readFileSync(await d.path()),fs.readFileSync(path.join(dir,name)));
    }
  }finally{await context.close();if(server?.listening)await new Promise(resolve=>server.close(resolve));}
};
