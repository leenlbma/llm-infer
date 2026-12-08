// Optional smoke tests: use an installed Playwright and Chrome.
// BROWSER_CHANNEL=chromium can be used with Playwright's own browser distribution.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path');
const {pathToFileURL,fileURLToPath}=require('node:url');
const root=path.resolve(__dirname,'..');
const files=['index.html',...fs.readdirSync(path.join(root,'chapters')).filter(p=>p.startsWith('tui-')).map(p=>'chapters/'+p+'/index.html')];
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
        const url=new URL(link,pathToFileURL(path.join(root,file))), hash=url.hash.slice(1);
        let target=fileURLToPath(url);
        if(fs.statSync(target).isDirectory())target=path.join(target,'index.html');
        assert.ok(fs.existsSync(target),link);
        if(hash)assert.ok(fs.readFileSync(target,'utf8').includes('id="'+decodeURIComponent(hash)+'"'),link);
        links++;
      }
      assert.equal(await page.getByRole('slider',{name:'',exact:true}).count(),0,'unnamed slider in '+file);
      for(const r of await page.locator('input[type=range]').all()) {
        for(const a of ['min','max']){
          await set(await r.getAttribute('id'),await r.getAttribute(a));
          assert.ok(await r.evaluate(slider=>{
            const note=document.getElementById(slider.getAttribute('aria-describedby'));
            const mirror=note?.querySelector('[data-from]');
            const source=mirror && document.getElementById(mirror.dataset.from).textContent.trim();
            return slider.getAttribute('aria-valuetext')===slider.labels[0].querySelector('output').textContent.trim() &&
              note?.textContent.trim() && (!mirror || mirror.textContent===(source==='—'?mirror.dataset.empty||source:source));
          }),file+' range feedback '+await r.getAttribute('id'));
        }
        ranges++;
      }
      for(const b of await page.locator('.seg button').all()) {
        await b.evaluate(el=>el.click());buttons++;
      }
      assert.ok(!/\b(?:NaN|Infinity|undefined)\b/.test(await page.locator('body').innerText()),'non-finite '+file);
    }
    await open(0);await click('#sc-editor summary');await click('#sc-more summary');await page.locator('#sc-cards').selectOption('1');assert.match(await value('sc-result-ideal'),/显存不足/);
    const workload={input:'4096',output:'96',batch:'12',qps:'25',ttft:'750',tpot:'65'};
    for(const [k,v] of Object.entries(workload))await page.locator('#sc-'+k).fill(v);
    await page.locator('#sc-weight').selectOption('fp8');
    await page.locator('#sc-kv').selectOption('fp8');
    await click('[data-hardware="h200"]');
    for(const [k,v] of Object.entries({...workload,weight:'fp8',kv:'fp8',rent:'',model:'8b',gpu:'h200',cards:'1'}))
      assert.equal(await page.locator('#sc-'+k).inputValue(),v,k);
    await page.locator('#sc-rent').fill('6.25');await click('[data-hardware="h200"]');
    assert.equal(await page.locator('#sc-rent').inputValue(),'6.25');
    await click('[data-hardware="h100"]');assert.equal(await page.locator('#sc-rent').inputValue(),'');
    await page.locator('#sc-example').selectOption('h200');await click('#sc-load-example');
    for(const [k,v] of Object.entries({input:'512',output:'64',batch:'8',qps:'5',ttft:'500',tpot:'50',weight:'bf16',kv:'bf16'}))
      assert.equal(await page.locator('#sc-'+k).inputValue(),v,k);
    assert.match(await value('sc-result-memory'),/16 GB.*0.6 GB.*141 GB/);
    assert.match(await value('sc-result-ttft'),/20.88 ms/);assert.match(await value('sc-result-hour'),/待输入卡价/);
    await page.locator('#sc-rent').fill('3.5');
    await page.locator('#sc-ttft').fill('10');assert.match(await value('sc-status'),/超过延迟目标/);
    for (const title of ['01 延迟','02 KV 显存','08 PD 配比','10 成本','总览']) {
      await page.locator('#scenario nav').getByText(title,{exact:true}).click();
      assert.equal(await page.locator('#sc-model').inputValue(),'8b');
      assert.equal(await page.locator('#sc-ttft').inputValue(),'10');
      if(!await page.locator('#sc-result-month').isVisible())await click('#sc-more summary');
      assert.equal(await value('sc-result-month'),'$5,110');
    }
    await click('#sc-editor summary');await page.locator('#sc-gpu').selectOption('mi300x');
    assert.match(await value('sc-status'),/尚未录入/);assert.equal(await page.locator('#sc-rent').inputValue(),'');
    assert.equal(await value('sc-result-ttft'),'无法估算');assert.match(await value('sc-result-memory'),/192 GB/);
    const saved=await value('sc-result-memory');
    await page.locator('#sc-qps').fill('0');await page.locator('#sc-input').fill('');
    for (const k of ['qps','input']){
      assert.equal(await page.locator('#sc-'+k).getAttribute('aria-invalid'),'true');
      assert.equal(await page.locator('#sc-'+k).getAttribute('aria-describedby'),'sc-'+k+'-hint');
      assert.ok(await page.locator('#sc-'+k+'-hint').isVisible());
    }
    assert.equal(await value('sc-result-memory'),saved);
    assert.match(await value('sc-status'),/上次有效配置/);
    assert.equal(await value('sc-copy'),'复制上次有效配置');
    assert.equal(new URL(await page.locator('#scenario nav a').first().evaluate(a=>a.href)).searchParams.get('s_qps'),'5');
    await page.locator('#sc-qps').fill('10');
    assert.equal(await page.locator('#sc-qps').getAttribute('aria-invalid'),null);
    await click('#sc-revert');assert.equal(await page.locator('#sc-qps').inputValue(),'5');
    await page.goto(pathToFileURL(path.join(root,'index.html')).href+'?s_gpu=unknown#scenario');
    assert.match(await value('sc-status'),/链接中的配置无效/);assert.equal(await page.locator('#sc-result-hour').count(),0);
    await page.locator('#sc-example').selectOption('h100');await click('#sc-load-example');assert.match(await value('sc-result-memory'),/320 GB/);
    // Mobile and desktop users can reach the topic's numbers without opening all parameters.
    for(const width of [390,1440]){
      await page.setViewportSize({width,height:width===390?844:900});
      await open(0);await page.getByRole('link',{name:'浏览章节目录 ↓'}).click();
      await page.locator('#syllabus .lesson-link').first().click();
      await page.getByRole('link',{name:'← 章节目录',exact:true}).waitFor({state:'visible'});
      await page.locator('a[href="#scenario"]').first().click();
      const panel=page.locator('#scenario');
      const offset=await panel.evaluate(b=>b.querySelector('dl').getBoundingClientRect().top-b.getBoundingClientRect().top);
      assert.ok(offset<600,width+'px: first result '+offset);
      assert.ok(await page.locator('#sc-result-ttft').isVisible());
      assert.equal(await page.locator('#sc-result-mixed').isVisible(),false);
      await click('#sc-more summary');assert.ok(await page.locator('#sc-result-mixed').isVisible());
      await click('#sc-editor summary');await page.locator('#sc-input').fill('256');
      await page.getByRole('button',{name:'收起参数，查看结果'}).click();
      assert.equal(await value('sc-result-ttft'),'23.98 ms');
      // With clipboard permission unavailable, offer a selected, portable URL on file:.
      await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:undefined}));
      await click('#sc-copy');const shared=new URL(await page.getByLabel('当前配置的分享网址').inputValue());
      assert.equal(shared.hostname,'leenlbma.github.io');assert.equal(shared.searchParams.get('s_input'),'256');
      assert.match(shared.pathname,/^\/llm-infer\/chapters\//);assert.equal(shared.hash,'#scenario');
      await page.getByRole('link',{name:'← 章节目录',exact:true}).click();
      assert.equal(new URL(page.url()).hash,'#syllabus');
    }
    for(const width of [390,1440]){
      await page.setViewportSize({width,height:850});
      await open(0);await page.getByRole('link',{name:'比较两个部署方案 ↓'}).click();
      await click('#cmp-pin');assert.match(await value('cmp-diff'),/完全相同/);
      await page.locator('#cmp-bm').selectOption('split');assert.match(await value('cmp-diff'),/混部 → P\/D 分池/);
      await click('#cmp-edit');assert.ok(await page.locator('#sc-editor').evaluate(e=>e.open));
      await page.locator('#sc-cards').selectOption('2');await click('#cmp-back');
      assert.match(await value('cmp-diff'),/每副本卡数 4 → 2/);
      const stored=new URL(await page.locator('#cmp-share').getAttribute('href'));
      assert.equal(stored.hash,'#compare');assert.equal(stored.searchParams.get('a_cards'),'4');
      const url=pathToFileURL(path.join(root,'index.html'));url.search=stored.search;url.hash=stored.hash;
      await page.goto(url.href);assert.equal(await page.locator('#cmp-bm').inputValue(),'split');
      assert.match(await value('cmp-rows'),/4 × H100/);assert.match(await value('cmp-rows'),/2 × H100/);
      await click('#cmp-edit');await page.locator('#sc-input').fill('512');assert.match(await value('cmp-state'),/负载已不同/);
      await page.locator('#sc-input').fill('');assert.equal(await page.locator('#cmp-share').getAttribute('href'),null);
      assert.equal(await page.locator('#cmp-rows tr').count(),0);await click('#sc-revert');assert.equal(await page.locator('#cmp-rows tr').count(),7);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      await click('#cmp-clear');assert.ok(await page.locator('#cmp-active').isHidden());
      await page.getByRole('link',{name:/用 H100 的 800/}).click();
      await page.getByRole('cell',{name:'28.29',exact:true}).waitFor();
      await page.locator('#run').selectOption('3');assert.match(await value('attainment'),/171 \/ 200/);
      assert.match(await value('attainment'),/1.111/);assert.match(await page.locator('#csv').getAttribute('href'),/c8_run2/);
      await page.locator('#ttft').fill('0');assert.match(await value('attainment'),/没有达标输出/);
      await page.locator('#ttft').fill('50');await page.locator('#rent').fill('');assert.match(await value('attainment'),/填入卡价/);
      await page.locator('#rent').fill('0');assert.match(await value('attainment'),/约 \$0/);
      await page.locator('#tpot').fill('-1');assert.match(await value('attainment'),/非负/);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    }
    await page.setViewportSize({width:390,height:844});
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
    const broken={name:'broken.json',mimeType:'application/json',buffer:Buffer.from('{}')};
    await page.locator('#obs-file').setInputFiles(broken);
    await page.waitForFunction(()=>document.getElementById('obs-import-note').textContent.includes('尚无已载入的数据'));
    assert.equal(await page.locator('#obs-rows tr').count(),0);
    await page.locator('#obs-file').setInputFiles(samplePath);
    await page.waitForFunction(()=>document.getElementById('obs-rows').rows.length===4);
    assert.match(await value('obs-status'),/400 次请求/);
    assert.match(await value('obs-rows'),/33.91 \/ 34.94/);
    assert.match(await value('cal-status'),/50 条拟合，后 50 条验证/);
    assert.match(await value('cal-rows'),/334.07/);await page.locator('#cal-group').selectOption('共享前缀 · 允许复用');
    assert.match(await value('cal-rows'),/323.32/);
    await page.locator('#obs-ttft').fill('0');assert.match(await value('obs-rows'),/0.0%/);
    await page.locator('#obs-ttft').fill('');assert.match(await value('obs-status'),/SLO/);
    await page.locator('#obs-ttft').fill('50');assert.equal(await page.locator('#obs-rows tr').count(),4);
    const before=await Promise.all(['obs-rows','cal-rows','cal-status','obs-meta'].map(value));
    await page.locator('#obs-file').setInputFiles(broken);
    await page.waitForFunction(()=>document.getElementById('obs-import-note').textContent.includes('仍显示上一份数据'));
    assert.deepEqual(await Promise.all(['obs-rows','cal-rows','cal-status','obs-meta'].map(value)),before);
    assert.equal(await page.locator('#cal-group').inputValue(),'共享前缀 · 允许复用');
    assert.equal(await value('obs-import-note'),await value('cal-import-note'));
    await page.locator('#obs-ttft').fill('0');assert.match(await value('obs-rows'),/0.0%/);
    const second=JSON.parse(fs.readFileSync(samplePath,'utf8'));
    second.requests=second.requests.filter(row=>row.scenario==='短交互');
    await page.locator('#obs-file').setInputFiles({name:'short.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(second))});
    await page.locator('#obs-import-note').waitFor({state:'hidden'});
    assert.match(await value('obs-meta'),/short.json/);assert.equal(await page.locator('#obs-rows tr').count(),1);
    assert.equal(await page.locator('#cal-group').inputValue(),'短交互');
    // Exercise the Pages-style relative URL and fetch with offline local fixtures.
    const site='https://llm-infer.test/handbook/';
    await page.route(site+'**',async route=>{
      const pathname=new URL(route.request().url()).pathname.slice('/handbook/'.length);
      const old=files.slice(1).map(rel=>rel.split('/')[1]).find(slug=>pathname===slug+'/'||pathname===slug+'/index.html');
      if(old){
        const template=fs.readFileSync(path.join(root,'docs/legacy-links/_chapter-redirect.html'),'utf8');
        return route.fulfill({contentType:'text/html',body:template.replaceAll('{{ page.url }}','/'+old+'/')});
      }
      const file=path.join(root,pathname,pathname.endsWith('/')?'index.html':'');
      if(fs.existsSync(file)&&fs.statSync(file).isFile())await route.fulfill({path:file});
      else await route.fulfill({status:404,body:'Missing'});
    });
    await page.goto(site+'index.html#compare');await click('#cmp-pin');
    await page.locator('#cmp-bm').selectOption('split');await page.reload();
    assert.equal(await page.locator('#cmp-bm').inputValue(),'split');
    await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async txt=>{window.shared=txt;}}}));
    await click('#cmp-copy');assert.equal(new URL(await page.evaluate(()=>window.shared)).searchParams.get('cmp_a'),'mixed');
    await click('#cmp-case');await click('#back');assert.equal(await page.locator('#cmp-bm').inputValue(),'split');
    await click('#cmp-clear');await page.reload();assert.equal(await page.locator('#cmp-active').isHidden(),true);
    await click('#cmp-example');assert.match(await value('cmp-verdict'),/多 \$2,555/);
    assert.match(await value('cmp-rows'),/\$5,110/);assert.equal(await page.locator('#sc-rent').inputValue(),'3.5');
    // Measure the actual select, not the label box that also contains its caption.
    for(const width of [320,390,768,1170]){
      await page.setViewportSize({width,height:820});
      await page.goto(site+'index.html#compare');
      const check=async ids=>{
        const boxes=await Promise.all(ids.map(id=>page.locator('#'+id).boundingBox()));
        const [select,...buttons]=boxes;
        for(const box of boxes)assert.ok(box && box.height>=44 && box.x>=0 && box.x+box.width<=width+1);
        if(width>600){
          for(const button of buttons){
            assert.ok(Math.abs(button.y-select.y)<=1,'control tops at '+width);
            assert.ok(Math.abs(button.y+button.height-select.y-select.height)<=1,'control bottoms at '+width);
          }
        }else{
          boxes.slice(1).forEach((item,i)=>{
            assert.ok(item.y>=boxes[i].y+boxes[i].height && Math.abs(item.x-select.x)<=1 && Math.abs(item.width-select.width)<=1,'stacked controls at '+width);
          });
        }
      };
      await check(['cmp-am','cmp-pin','cmp-example']);await click('#cmp-pin');await check(['cmp-bm','cmp-edit','cmp-clear']);
    }
    await page.setViewportSize({width:390,height:844});
    // Follow a static link while the rest of the page is still loading on a slow connection.
    const slow=await browser.newPage();
    let release;
    const stalled=slow.waitForRequest(site+'core/models.js',{timeout:10000}), resume=new Promise(resolve=>{release=resolve;});
    await slow.route(site+'**',async route=>{
      const name=new URL(route.request().url()).pathname.slice('/handbook/'.length);
      if(name==='core/models.js')await resume;
      if(!route.request().isNavigationRequest() && !fs.existsSync(path.join(root,name)))return route.abort();
      await route.fulfill({path:path.join(root,name)}).catch(()=>{});
    });
    await slow.route(/^https:\/\/fonts\./,r=>r.abort());
    try{
      await slow.goto(site+'index.html?s_gpu=h200#syllabus',{waitUntil:'commit'});
      await stalled;
      assert.equal(await slow.evaluate(()=>document.readyState),'loading');
      const next=slow.locator('#syllabus .lesson-link').first();
      const arrived=slow.waitForURL(u=>u.pathname.includes('/chapters/') && u.searchParams.get('s_gpu')==='h200',{waitUntil:'commit',timeout:5000});
      await next.evaluate(a=>a.click());await arrived;
    }finally{release();await slow.close();}
    const article9=files.find(f=>f.includes('-di-9-')), old9=article9.split('/')[1];
    for(const suffix of ['/','/index.html']){
      await page.goto(site+old9+suffix+'?s_gpu=h200#comparison');
      await page.waitForURL(site+'chapters/'+old9+'/?s_gpu=h200#comparison');
      await page.waitForFunction(()=>document.querySelectorAll('#cal-rows tr').length===3);
    }
    await page.goto(site+article9);await click('#obs-example');
    await page.waitForFunction(()=>document.getElementById('obs-rows').rows.length===4);
    assert.match(await value('obs-meta'),/Metal MTL0/);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'mobile benchmark table overflow');
    const fixture=site+'benchmarks/smollm2-m3pro.json';
    await page.route(fixture,r=>r.fulfill({status:404,body:'Missing test fixture'}));
    await click('#cal-example');await page.waitForFunction(()=>document.getElementById('cal-import-note').textContent.includes('仍显示上一份数据'));
    assert.equal(await page.locator('#obs-rows tr').count(),4);assert.equal(await page.locator('#cal-rows tr').count(),3);
    await page.unroute(fixture);
    await page.goto(site+'index.html?s_model=8b&s_gpu=h200&s_cards=1#scenario');
    await click('#sc-editor summary');await page.locator('#sc-rent').fill('8');
    await page.reload();assert.equal(await page.locator('#sc-rent').inputValue(),'8');
    await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async url=>{window.copied=url;}}}));
    await click('#sc-editor summary');
    const priorUrl=page.url(),priorTTFT=await value('sc-result-ttft');
    await page.locator('#sc-input').fill('');
    await click('#sc-copy');
    assert.equal(new URL(await page.evaluate(()=>window.copied)).searchParams.get('s_input'),'2048');
    assert.equal(page.url(),priorUrl);assert.equal(await value('sc-result-ttft'),priorTTFT);
    await page.locator('#sc-input').fill('1024');
    assert.notEqual(await value('sc-result-ttft'),priorTTFT);assert.equal(await value('sc-copy'),'复制配置链接');
    await click('#sc-copy');
    assert.equal(new URL(await page.evaluate(()=>window.copied)).searchParams.get('s_rent'),'8');
    assert.ok((await value('scenario')).includes('已复制配置链接'));
    await page.locator('#scenario').getByText('查看实测对照',{exact:false}).click();
    await page.waitForFunction(()=>document.querySelectorAll('#cal-rows tr').length===3);
    assert.match(await value('cal-status'),/Apple M3 Pro/);
    assert.match(new URL(page.url()).search,/s_gpu=h200/);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'comparison table overflow');
    // With the thumb centered on a phone, the derived number is visible without scrolling.
    for(const [chapter,slider] of [[6,'gp-batch'],[10,'be-vol']]){
      await open(chapter);
      const r=page.locator('#'+slider);await r.press('ArrowRight');
      const visible=await r.evaluate(el=>{
        el.scrollIntoView({behavior:'instant',block:'center'});
        const b=document.getElementById(el.getAttribute('aria-describedby')).getBoundingClientRect();
        return b.top>=0 && b.bottom<=innerHeight;
      });assert.ok(visible,slider+' mobile readout');
    }
    await open(10);assert.match(await value('be-cards'),/^4 张/);assert.match(await value('be-apibill'),/2,000/);assert.match(await value('be-selfbill'),/16,403/);
    await set('be-vol',8);assert.match(await value('be-vol-o'),/1000 亿/);
    await click('#cc-cards [data-v="2"]');await set('cc-batch',30);assert.match(await value('cc-verdict'),/20.13/);assert.equal(await value('cc-eff'),'—');
    await set('cc-batch',29);assert.match(await value('cc-verdict'),/935/);
    await require('./text-reader.cjs')(browser,root);
    await require('./learning.cjs')(page,root,files);
    assert.deepEqual(errors,[]);console.log('PASS:',files.length,'handbook pages + H100 case,',ranges,'range controls,',buttons,'segmented buttons,',links,'internal links, chapter regressions, 11 guided lessons');
  } finally {await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
