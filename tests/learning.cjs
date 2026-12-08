const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),path=require('node:path');
module.exports=async function checkLearning(page,root,files){
  const url=name=>pathToFileURL(path.join(root,name)).href;
  const chapter=i=>files.find(f=>i===11?f.includes('-fan-wai-'):f.includes('-di-'+i+'-'));
  const get=n=>page.locator(n);
  for(const width of [390,1170]){
    await page.setViewportSize({width,height:850});
    await page.goto(url('index.html'));
    assert.equal(await get('#learn ol a').count(),11);
    await get('.first-lesson').click();await get('#learn-goal a').first().click();
    assert.equal(new URL(page.url()).hash,'#practice');
    await get('.practice-run').waitFor();
    assert.ok(await get('.practice-run').isDisabled());
    // Fresh documents allow us to test both first-time readers and customized lab settings.
    for(const i of (width===390?[1,2,3,4,5,6,7,8,9,10,11]:[1,6,9])){
      await page.goto(url(chapter(i))+'#learn-goal');
      await get('#learn-goal a').first().click();
      const p=get('#practice'),radios=p.getByRole('radio'),verify=p.locator('.practice-run');
      if(i===1)await page.locator('#rng-in').evaluate(e=>{e.value='5';e.dispatchEvent(new Event('input'));});
      const readState=()=>p.evaluate(el=>Object.keys(JSON.parse(el.dataset.controls)).map(id=>{
        const c=document.getElementById(id);return c.matches('input,select')?c.value:c.querySelector('[aria-pressed=true]').textContent;
      }));
      const prev=await readState(),answer=Number(await p.getAttribute('data-answer'));
      await radios.nth(1-answer).check();await verify.click();
      assert.match(await p.locator('.practice-status').innerText(),/读数和预测不同/);
      assert.deepEqual(await readState(),prev,'trial must restore controls on chapter '+i);
      await radios.nth(answer).check();assert.ok(await p.locator('.practice-result').isHidden());
      await verify.click();assert.match(await p.locator('.practice-status').innerText(),/预测和读数一致/);
      const rows=await p.locator('tbody tr').evaluateAll(rs=>rs.map(r=>[r.cells[1].textContent,r.cells[2].textContent]));
      assert.ok(rows.every(pair=>pair.every(x=>x!==''&&!/NaN|undefined|^—$/.test(x))),JSON.stringify([i,rows]));
      assert.ok(rows.some(([a,b])=>a!==b),'trial must change a readout '+i);
      if(i===1){assert.equal(rows[0][0],rows[0][1]);assert.notEqual(rows[1][0],rows[1][1]);}
      if(i===4)assert.deepEqual(rows[0],['140 GB','35.0 GB']);
      if(i===6){assert.match(rows[1][0],/2,149/);assert.match(rows[1][1],/1,768/);}
      if(i===7)assert.deepEqual(rows[0],['42.9%','15.8%']);
      if(i===9)assert.deepEqual(rows[0],['28.29','38.06']);
      if(i===11)assert.equal(rows[1][1],'不适用');
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+i);
      await p.locator('summary').press('Enter');assert.ok(await p.locator('details p').isVisible());
      await p.locator('.practice-explore').click();const atEnd=await readState();
      const current=await p.locator('tbody tr').evaluateAll(rs=>rs.map(r=>document.getElementById(r.dataset.read).textContent.trim()));
      assert.deepEqual(current,rows.map(pair=>pair[1]),'free-form experiment agrees with guided readout '+i);
      assert.ok(atEnd.length);assert.ok(await page.evaluate(()=>document.activeElement.matches('input,button,select')));
    }
  }
};
