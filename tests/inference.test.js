const test=require('node:test');
const assert=require('node:assert/strict');
const models = require('../core/models');
const hardware = require('../core/hardware');
const memory = require('../core/memory');
const roofline = require('../core/roofline');
const scheduling = require('../core/scheduling');
const economics = require('../core/economics');
const rates={volume:5e8,priceIn:2,priceOut:10,rent:4.59,ops:3000,util:0.5};
test('70B BF16 needs 140 GB; TP2 at context 2048 fits batch 29, not 30',()=>{
  assert.equal(memory.kvPerToken(),327680);
  assert.equal(memory.memory(1,1,1).fits,false);
  assert.equal(memory.memory(2,29,2048).fits,true);
  assert.equal(memory.memory(2,30,2048).fits,false);
  assert.equal(memory.memory(2,30,2048).kv,20132659200);
});
test('one output token has no Decode interval; long context includes quadratic attention',()=>{
  const w=roofline.request(2000,1);
  assert.equal(w.gaps,0); assert.equal(w.tpot,null); assert.equal(w.latency,w.p);
  const z=roofline.request(2000,13); assert.equal(z.gaps,12); assert.equal(z.d,z.tpot*12);
  assert.ok(roofline.prefill(131072)>2*roofline.prefill(65536));
});
test('Decode compares bandwidth and compute; throughput is per replica',()=>{
  const s=roofline.decode(29,2048,2);
  assert.ok(Math.abs(s.replicaTPS-934.57)<0.01);
  assert.equal(s.perGpuTPS,s.replicaTPS/2);
  const b=512,t=1,est=roofline.decode(b,t);
  const compute=b*(2*models.defaultModel.params+4*models.defaultModel.layers*models.defaultModel.hidden*t)/(4*hardware.gpus.h100.peak*hardware.replica.computeUse);
  assert.ok(Math.abs(est.seconds-compute-0.00128)<1e-10);
});
test('PD sizing rounds whole pools separately and changes with effective batch',()=>{
  for(const p of [100,1500,8192])for(const o of [1,4,129])for(const b of [1,16,64]){
    const w=scheduling.pools(p,o,20,b); assert.equal(w.pCards+w.dCards,w.cards);
    assert.equal(w.cards%4,0); assert.ok(w.pCards/4>=20*w.prefillWork);
    assert.ok(w.dCards/4>=20*w.decodeWork);
  }
  assert.ok(scheduling.pools(1500,129,20,1).dCards>scheduling.pools(1500,129,20,16).dCards);
});
test('same workload for API and self-hosting, default 4-card replica',()=>{
  const r=economics.bill(rates);
  assert.equal(r.inputs,375e6);assert.equal(r.outputs,125e6);
  assert.equal(r.api,2000);assert.equal(r.cards,4);assert.ok(Math.abs(r.self-16402.8)<0.01);
  assert.ok(r.capacity>0);assert.equal(economics.bill({...rates,cards:1}).fits,false);
});
test('capacity boundary changes the entire replica bill and the applicable crossover',()=>{
  const {capacity}=economics.bill(rates);
  const a=economics.bill({...rates,volume:capacity}),b=economics.bill({...rates,volume:capacity+1});
  assert.equal(a.replicas,1);assert.equal(b.replicas,2);assert.equal(b.low,capacity);
  assert.ok(Math.abs((b.self-a.self)-4*rates.rent*730)<1e-8);assert.ok(b.threshold>a.threshold);
});
test('Chinese numeral boundaries are calculated from tokens',()=>{
  for (const [n,txt] of [[1e4,'1 万'],[1e8,'1 亿'],[1e10,'100 亿'],[1e11,'1000 亿'],[1e12,'1 万亿']])
    assert.equal(economics.formatTokens(n),txt);
});
