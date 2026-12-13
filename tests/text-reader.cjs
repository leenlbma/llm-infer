const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const http=require('node:http');
const {pathToFileURL}=require('node:url');
const {articles}=require('../chapters/text/build.cjs');
module.exports=async function testTextReader(browser,root){
  const context=await browser.newContext({javaScriptEnabled:false,reducedMotion:"reduce",viewport:{width:320,height:740},acceptDownloads:true});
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
      const section=page.locator(id), fig=section.locator('.chapter-figure');
      await fig.locator('summary').press('Enter');
      assert.ok(await fig.locator('li').first().isVisible());
      const img=fig.getByRole('img');
      const declared=Number(fs.readFileSync(path.resolve(dir,'../diagrams',name+'.svg'),'utf8').match(/viewBox="0 0 (\d+) /)[1]);
      assert.equal(await img.evaluate(async image=>{await image.decode();return image.naturalWidth;}),declared);
      const body=await section.locator(':scope > :is(h2,h3,p,figure)').evaluateAll(nodes=>nodes.map(el=>{
        if(el.tagName!=='FIGURE')return el.textContent;
        return ['架构图｜'+el.querySelector('figcaption strong').textContent,el.querySelector('.figure-insight').textContent,
          ...Array.from(el.querySelectorAll('li'),li=>li.textContent)].join('\n');
      }));
      assert.equal(body.join('\n\n'),fs.readFileSync(path.join(dir,name+'.txt'),'utf8').trim());
      await section.getByText('回目录').click();
    }
    // Every original must zoom as a vector, with labels fitting its viewBox.
    await page.locator('a[href="#ch06"]').first().click();
    await page.locator('#fig-06 .figure-tools a').click();
    assert.equal(new URL(page.url()).pathname.split('/').pop(),articles[5]+'.svg');
    for(const name of articles){
      await page.goto(file('../diagrams/'+name+'.svg'));
      const issues=await page.evaluate(()=>{
        const svg=document.documentElement, v=svg.viewBox.baseVal;
        const labels=Array.from(svg.querySelectorAll('text'),e=>({s:e.textContent,b:e.getBBox()})),issues=[];
        for(const [i,{s,b}] of labels.entries()){
          if(b.x<0||b.y<0||b.x+b.width>v.width+1||b.y+b.height>v.height+1)issues.push(s);
          for(const {s:t,b:c} of labels.slice(i+1)){
            const dx=Math.min(c.x+c.width,b.x+b.width)-Math.max(c.x,b.x);
            const dy=Math.min(c.y+c.height,b.y+b.height)-Math.max(c.y,b.y);
            if(dx>2&&dy>3)issues.push(s+' overlaps '+t);
          }
        }
        return issues;
      });
      assert.deepEqual(issues,[],name+' SVG labels');
    }
    // file: documents have opaque origins; Chromium may display TXT instead of downloading.
    await page.goto(file('01-latency.txt'));
    assert.equal((await page.locator('body').innerText()).trim(),fs.readFileSync(path.join(dir,'01-latency.txt'),'utf8').trim());
    assert.deepEqual(external,[],'offline reading should not request remote resources');

    // Exercise a real same-origin HTTP download. Intercepted downloads can be
    // cancelled by Chromium without asking Playwright to fulfill their request.
    const allowed=new Map(['index.html','reading.css','handbook.txt',...articles.map(n=>n+'.txt')].map(n=>['text/'+n,path.join(dir,n)]));
    for(const n of ['figure.css',...articles.map(n=>n+'.svg')])allowed.set('diagrams/'+n,path.resolve(dir,'../diagrams',n));
    server=http.createServer((req,res)=>{
      const name=req.url.slice(1);
      if(!allowed.has(name)){res.writeHead(404);res.end();return;}
      const type=name.endsWith('.html')?'text/html':name.endsWith('.css')?'text/css':name.endsWith('.svg')?'image/svg+xml':'text/plain';
      res.writeHead(200,{'Content-Type':type+'; charset=utf-8'});res.end(fs.readFileSync(allowed.get(name)));
    });
    await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
    const site='http://127.0.0.1:'+server.address().port+'/text/';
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
