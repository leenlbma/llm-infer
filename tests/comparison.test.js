const {test}=require('node:test'),assert=require('node:assert/strict');
const cmp=require('../core/comparison'),sc=require('../core/scenario');
test('snapshot, both modes and unknown versus zero rent survive sharing',()=>{
  const a={...sc.presets.h200,rent:3.5},b={...a,rent:0};
  const p=cmp.plan(a,'mixed'),q=cmp.plan(a,'split');
  assert.deepEqual([p.cards,q.cards,p.monthly,q.monthly],[1,2,2555,5110]);assert.equal(p.ttft,q.ttft);
  assert.equal(cmp.plan(b,'mixed').monthly,0);assert.equal(cmp.plan({...b,rent:null},'mixed').monthly,null);
  assert.deepEqual(cmp.read(cmp.write(a,b,'mixed','split')),{a,b,am:'mixed',bm:'split'});
  assert.deepEqual(cmp.diff(a,b,'mixed','split'),[['部署方式','混部','P/D 分池'],['美元/卡时',3.5,0]]);
  assert.equal(cmp.read(sc.write(b)),null);
  for(const key of ['s_qps','a_input','cmp_a','cmp_b']){
    const qs=new URLSearchParams(cmp.write(a,b,'mixed','split'));qs.delete(key);assert.throws(()=>cmp.read(qs),RangeError);
  }
  assert.throws(()=>cmp.plan(a,'constructor'),RangeError);
});
test('memory shortfall, unsupported precision and one-token outputs are distinct',()=>{
  for(const s of [{...sc.defaults,cards:1},{...sc.defaults,kv:'fp8'}]){
    const p=cmp.plan(s,'split');assert.ok(p.reason);assert.equal(p.ttft,null);assert.equal(p.cards,null);assert.ok(p.memory>0);
  }
  const single=cmp.plan({...sc.presets.h200,output:1},'split');assert.ok(single.ttft>0);assert.equal(single.tpot,null);
});
