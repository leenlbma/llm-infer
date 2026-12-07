const {test}=require('node:test'),assert=require('node:assert/strict');
const {compare}=require('../benchmarks/calibration');
const d=require('../benchmarks/smollm2-m3pro.json');
const fake=(n=6)=>({...d,requests:Array.from({length:n},(_,i)=>({
  id:'r'+i,scenario:'test',inputTokens:4,outputTokens:3,ok:true,startMs:i*40,firstMs:i*40+10,lastMs:i*40+30,endMs:i*40+35
}))});
test('fixed-shape holdout covers each of 400 records once as calibration or evaluation',()=>{
  const g=compare(d);assert.equal(g.length,4);
  for(const s of g){assert.deepEqual([s.trainN,s.testN],[50,50]);assert.ok(s.metrics.outputTPS.observed>0);}
  const m=g[0].metrics;
  assert.equal(m.ttft50.observed,5);assert.equal(m.tpot50.predicted.toFixed(2),'2.90');
  assert.equal(m.outputTPS.observed.toFixed(2),'348.27');assert.equal(m.outputTPS.errorPct.toFixed(2),'-4.08');
});
test('wall clock includes tails and only internal gaps; changing holdout timings cannot change predictions',()=>{
  const a=fake(), ref=compare(a)[0].metrics;
  assert.equal(ref.outputTPS.predicted,9000/115);
  for(const m of Object.values(ref))assert.equal(m.errorPct,0);
  for(const r of a.requests.slice(3)){r.firstMs-=5;r.lastMs-=1;r.endMs-=2;r.evaluatedPromptTokens=0;}
  a.requests.reverse();
  const changed=compare(a)[0].metrics;
  for(const k in ref){assert.equal(changed[k].predicted,ref[k].predicted);assert.notEqual(changed[k].observed,ref[k].observed);}
});
test('unsupported shapes return a reason; zero elapsed time and single token have undefined ratios',()=>{
  for(const [mutate,msg] of [[a=>a.meta={...a.meta,concurrency:2},/串行/],[a=>a.requests[2].startMs-=10,/重叠/],
    [a=>a.requests[1].ok=false,/失败/],[a=>a.requests[5].outputTokens++,/固定/],
    [a=>a.requests[5].inputTokens++,/未见/],[a=>a.requests[1].scenario='other',/交错/],[a=>a.requests.length=3,/不足/]]){
    const a=fake();mutate(a);const r=compare(a)[0];assert.match(r.reason,msg);assert.equal(r.metrics,undefined);
  }
  const a=fake();for(const r of a.requests)Object.assign(r,{outputTokens:1,startMs:0,firstMs:0,lastMs:0,endMs:0});
  const m=compare(a)[0].metrics;
  assert.deepEqual(m.tpot50,{predicted:null,observed:null,errorPct:null});
  assert.equal(m.outputTPS.observed,null);assert.equal(m.ttft50.errorPct,null);
});
