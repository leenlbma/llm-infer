const {test}=require('node:test'), assert=require('node:assert/strict');
const sc=require('../core/scenario');
const {presets:{h100,h200},estimate}=sc;
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7*Math.max(1,Math.abs(b)),a+' vs '+b);
test('H200 hand calculation uses 8B dimensions, one card, one pool of each kind and the entered rent',()=>{
  const r=estimate({...h200,rent:3.5}), p=r.pools;
  assert.deepEqual(r.memory,{weights:16e9, kv:131072*8*575, capacity:141e9, fits:true});
  near(p.p,(2*8e9*512+2*32*4096*512*513)/(989e12*0.4));
  near(p.tpot,(16e9+131072*8*(512+63/2))/(4.8e12*0.8));
  assert.deepEqual([p.pCards,p.dCards,p.cards],[1,1,2]);
  assert.deepEqual([r.mixed.cards,r.mixed.budget.monthly],[1,2555]);
  assert.equal(r.budget.monthly,5110);near(r.budget.perMillionOutput,7e6/(3600*5*64));
  assert.equal(estimate(h200).budget,null);
  const busy=estimate({...h200,qps:100,rent:3.5});
  assert.deepEqual([busy.pools.pCards,busy.pools.dCards],[3,4]);
  assert.equal(busy.budget.hourly,24.5);
});
test('capacity, timing profile, SLO and blank or zero rent omit only the affected numbers',()=>{
  for (const [patch,reason] of [[{cards:1},/显存/],[{gpu:'mi300x'},/算力/],[{gpu:'b200'},/算力/],
    [{weight:'int4'},/精度/],[{kv:'fp8'},/精度/]]) {
    const r=estimate({...h100,...patch});assert.match(r.reason,reason);assert.equal(r.pools,null);assert.equal(r.budget,null);
    assert.equal(r.idealSteps===null,!r.memory.fits);
  }
  assert.equal(estimate({...h200,weight:'int4'}).memory.weights,4e9);
  assert.equal(estimate({...h200,kv:'fp8'}).memory.kv,estimate(h200).memory.kv/2);
  const one=estimate({...h200,rent:0,output:1,ttft:21,tpot:0});
  assert.equal(one.pools.dCards,0);assert.equal(one.pools.tpot,null);
  assert.equal(one.withinTarget,true);assert.equal(one.budget.monthly,0);
  assert.equal(estimate({...h200,ttft:20}).withinTarget,false);
});
test('scenario URLs round-trip, accept no silent model fallback and preserve unrelated query parameters',()=>{
  for(const s of [h100,h200,{...h100,input:1,rent:0,tpot:0}])assert.deepEqual(sc.read(sc.write(s,'debug=1')),s);
  assert.equal(new URLSearchParams(sc.write(h200,'debug=1')).get('debug'),'1');
  assert.equal(sc.read('s_gpu=h200').rent,null);
  for(const q of ['s_model=v3','s_gpu=constructor','s_weight=bogus','s_batch=1.2','s_qps=0','s_input=','s_cards=3','s_tpot=Infinity','s_rent=-1'])
    assert.throws(()=>sc.read(q),RangeError);
});

test('all invalid fields get individual messages; blank rent is optional and valid zero targets survive',()=>{
  assert.deepEqual(sc.fieldErrors({...h200,rent:null,ttft:0,tpot:0}),{});
  const invalid={...h200,input:NaN,output:2.5,batch:-1,gpu:'unknown',qps:0};
  assert.deepEqual(Object.keys(sc.fieldErrors(invalid)).sort(),['batch','gpu','input','output','qps']);
  assert.match(sc.fieldErrors(invalid).input,/整数/);
});
