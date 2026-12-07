(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./scenario'));
  else root.LLMInfer.comparison=factory(root.LLMInfer.scenario);
})(globalThis,function(sc){
  'use strict';
  const modes={mixed:'混部',split:'P/D 分池'};
  const labels={model:'模型',gpu:'GPU',weight:'权重精度',kv:'KV 精度',cards:'每副本卡数',input:'输入长度',output:'输出长度',batch:'Decode 并发',qps:'请求/s',ttft:'TTFT 目标',tpot:'TPOT 目标',rent:'美元/卡时'};
  function checkMode(m){if(!Object.hasOwn(modes,m))throw new RangeError('未知部署方式');return m;}
  function plan(s,mode) {
    checkMode(mode);
    const r=sc.estimate(s),split=mode==='split',b=split?r.budget:r.mixed?.budget;
    return {memory:r.memory.weights+r.memory.kv,capacity:r.memory.capacity,reason:r.reason,
      ttft:r.pools?r.pools.p*1000:null,tpot:r.pools?.tpot!=null?r.pools.tpot*1000:null,
      cards:(split?r.pools:r.mixed)?.cards??null,monthly:b?.monthly??null,within:r.withinTarget};
  }
  function diff(a,b,am,bm){
    return [...(am===bm?[]:[['部署方式',modes[am],modes[bm]]]),
      ...Object.keys(labels).filter(k=>a[k]!==b[k]).map(k=>[labels[k],a[k],b[k]])];
  }
  function write(a,b,am,bm){
    const p=new URLSearchParams(sc.write(b));
    for(const [k,v] of new URLSearchParams(sc.write(a)))p.set('a_'+k.slice(2),v);
    p.set('cmp_a',checkMode(am));p.set('cmp_b',checkMode(bm));return p.toString();
  }
  function read(query){
    const p=new URLSearchParams(query);
    if(![...p.keys()].some(k=>k.startsWith('cmp_')||k.startsWith('a_')))return null;
    const ap=new URLSearchParams();
    for(const k of Object.keys(sc.defaults)){
      if(!p.has('a_'+k)||!p.has('s_'+k))throw new RangeError('缺少比较参数');
      ap.set('s_'+k,p.get('a_'+k));
    }
    return {a:sc.read(ap),b:sc.read(p),am:checkMode(p.get('cmp_a')),bm:checkMode(p.get('cmp_b'))};
  }
  return Object.freeze({modes,plan,diff,read,write});
});
