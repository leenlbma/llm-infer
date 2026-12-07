// Optional smoke tests: use an installed Playwright and Chrome.
// BROWSER_CHANNEL=chromium can be used with Playwright's own browser distribution.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path');
const {pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..');
const files=['index.html',...fs.readdirSync(root).filter(p=>p.startsWith('tui-')).map(p=>p+'/index.html')];
async function run() {
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'});
  try {
    const page=await browser.newPage({viewport:{width:390,height:844}});
    await page.route(/^https?:/,r=>r.abort());  // Keep the smoke test offline.
    const errors=[];
    page.on('pageerror',e=>errors.push(String(e)));
    page.setDefaultTimeout(4000);
    const open=async n=>{
      const rel=n===0?'index.html':files.find(f=>f.includes('-di-'+n+'-'));
      await page.goto(pathToFileURL(path.join(root,rel)).href);
    };
    const set=(id,v)=>page.locator('#'+id).evaluate((e,x)=>{e.value=x;e.dispatchEvent(new Event('input',{bubbles:true}));},String(v));
    const value=id=>page.locator('#'+id).innerText();
    const click=id=>page.locator(id).click();
    let ranges=0, buttons=0, links=0;
    for(const file of files) {
      await page.goto(pathToFileURL(path.join(root,file)).href);
      assert.ok(await page.title());
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'mobile overflow '+file);
      for(const link of await page.locator('a[href]').evaluateAll(as=>as.map(a=>a.getAttribute('href')))) {
        if (/^(https?:|mailto:|\/\/)/.test(link))continue;
        const [rel,hash]=link.split('#');let target=rel?path.resolve(root,path.dirname(file),rel):path.join(root,file);
        if(fs.statSync(target).isDirectory())target=path.join(target,'index.html');
        assert.ok(fs.existsSync(target),link);
        if(hash)assert.ok(fs.readFileSync(target,'utf8').includes('id="'+decodeURIComponent(hash)+'"'),link);
        links++;
      }
      for(const r of await page.locator('input[type=range]').all()) {
        for(const a of ['min','max'])await set(await r.getAttribute('id'),await r.getAttribute(a));
        ranges++;
      }
      for(const b of await page.locator('.seg button').all()) {
        await b.evaluate(el=>el.click());buttons++;
      }
      assert.ok(!/\b(?:NaN|Infinity|undefined)\b/.test(await page.locator('body').innerText()),'non-finite '+file);
    }
    await open(0);await page.locator('#sel-cards').selectOption('1');assert.match(await value('num-agg'),/显存不足/);
    await open(1);await set('rng-out',0);assert.equal(await value('num-tpot'),'—');assert.match(await value('num-share'),/^0/);
    await open(2);await set('rng-ctx',7);await set('rng-conc',4);assert.ok(await page.locator('#stk-over').evaluate(e=>parseFloat(e.style.width)>0));
    await click('#seg-model [data-m="m70mha"]');assert.match(await value('num-pertok'),/2.62/);
    await click('#seg-model [data-m="mds"]');assert.match(await value('num-pertok'),/0.069/);
    await open(3);await click('#tile-next');assert.notEqual(await value('acc-l'),'—');
    await open(5);await click('#demo-step');await click('#demo-reset');await page.waitForTimeout(3400);
    assert.match(await value('demo-tok'),/^0\s*\/\s*18/);
    await open(6);assert.match(await value('g-avg'),/^9.0/);
    await click('#seg-mode [data-v="cont"]');assert.match(await value('g-steps'),/^9/);assert.match(await value('g-util'),/^92/);
    // Check the numbers printed in the article against the interactive workload.
    const note=await value('goodput-example');
    for (const batch of [32,64,128]) {
      await set('gp-batch',batch);
      const rate=(await value('gp-good')).match(/^[\d,]+/)[0];
      assert.ok(note.includes(rate),'chapter 6 worked example: '+batch+' → '+rate);
    }
    for (const [slo,batch] of [[30,44],[100,128]]) {
      await set('gp-slo',slo);
      assert.match(await page.locator('#gp-chart').textContent(),new RegExp('峰值 batch='+batch+'\\b'));
    }
    await open(7);await click('#seg-tp-deg [data-v="1"]');assert.match(await value('tp-count'),/^0/);
    await set('pp-p',8);await set('pp-m',64);assert.match(await value('pp-bubble'),/^9.9/);
    await open(8);await set('ratio-prompt',8192);await set('ratio-output',4);await set('ratio-arrival',1);
    const split=(await value('ratio-split')).match(/\d+/g).map(Number);assert.equal(split[0]+split[1],parseInt(await value('ratio-cards')));
    // The static PD table and the controls must use the same effective bandwidth.
    for (const [row,idx] of [[0,2],[1,4],[2,6],[3,8]]) {
      await set('kv-tokens',idx);
      const cells=page.locator('#kv-transfer-examples tbody tr').nth(row).locator('td');
      for (const [column,link] of [[2,450],[3,50],[4,12.5]]) {
        await click('#seg-kv-link [data-v="'+link+'"]');
        assert.equal(await value('kv-move'),await cells.nth(column).innerText(),'chapter 8 row '+row+' at '+link+' GB/s');
      }
    }
    await set('sim-pools',7);assert.match(await value('sim-pools-out'),/Decode 1/);
    await open(9);await click('#workload [data-v="rag"]');assert.match(await value('workload-result'),/冷缓存/);assert.equal(await page.locator('#rp-verdict').count(),0);
    const samplePath=path.join(root,'benchmarks','smollm2-m3pro.json');
    await page.locator('#obs-file').setInputFiles(samplePath);
    await page.waitForFunction(()=>document.getElementById('obs-rows').rows.length===4);
    assert.match(await value('obs-status'),/400 次请求/);
    assert.match(await value('obs-rows'),/33.91 \/ 34.94/);
    await page.locator('#obs-ttft').fill('0');assert.match(await value('obs-rows'),/0.0%/);
    await page.locator('#obs-ttft').fill('');assert.match(await value('obs-status'),/SLO/);
    await page.locator('#obs-ttft').fill('50');assert.equal(await page.locator('#obs-rows tr').count(),4);
    await page.locator('#obs-file').setInputFiles({name:'broken.json',mimeType:'application/json',buffer:Buffer.from('{}')});
    await page.waitForFunction(()=>document.getElementById('obs-status').textContent.includes('读取失败'));
    assert.equal(await page.locator('#obs-rows tr').count(),0);
    // Exercise the Pages-style relative URL and fetch with offline local fixtures.
    const site='https://llm-infer.test/handbook/';
    await page.route(site+'**',async route=>{
      const file=path.join(root,new URL(route.request().url()).pathname.replace('/handbook/',''));
      if(fs.existsSync(file)&&fs.statSync(file).isFile())await route.fulfill({path:file});
      else await route.fulfill({status:404,body:'Missing'});
    });
    await page.goto(site+files.find(f=>f.includes('-di-9-')));await click('#obs-example');
    await page.waitForFunction(()=>document.getElementById('obs-rows').rows.length===4);
    assert.match(await value('obs-meta'),/Metal MTL0/);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'mobile benchmark table overflow');
    await open(10);assert.match(await value('be-cards'),/^4 张/);assert.match(await value('be-apibill'),/2,000/);assert.match(await value('be-selfbill'),/16,403/);
    await set('be-vol',8);assert.match(await value('be-vol-o'),/1000 亿/);
    await click('#cc-cards [data-v="2"]');await set('cc-batch',30);assert.match(await value('cc-verdict'),/20.13/);assert.equal(await value('cc-eff'),'—');
    await set('cc-batch',29);assert.match(await value('cc-verdict'),/935/);
    assert.deepEqual(errors,[]);console.log('PASS:',files.length,'pages,',ranges,'range controls,',buttons,'segmented buttons,',links,'internal links, chapter regressions');
  } finally {await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
