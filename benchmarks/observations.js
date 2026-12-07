// Request timestamps are milliseconds on one monotonic client clock, relative to run start.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports=factory();
  else root.Observations=factory();
})(globalThis, function () {
  'use strict';
  const finite=x=>typeof x==='number' && Number.isFinite(x) && x>=0;
  const natural=x=>Number.isSafeInteger(x)&&x>=0;
  const label=x=>typeof x==='string'&&x.trim().length>0&&x.length<=300;
  function check(ok,msg){if(!ok)throw new Error(msg);}
  function validate(d){
    check(d && d.schema==='llm-infer.observations.v1','文件需要使用 llm-infer.observations.v1 格式。');
    check(d.meta && ['model','engine','device','precision','protocol'].every(k=>label(d.meta[k])),'缺少模型、引擎、设备、精度或采集方法。');
    check(Array.isArray(d.requests)&&d.requests.length>0&&d.requests.length<=100000,'请求数必须在 1 到 100,000 之间。');
    const ids=new Set();
    for(const [i,r] of d.requests.entries()){
      const msg='第 '+(i+1)+' 条请求的字段或时间顺序有误。';
      check(r && label(r.id)&&!ids.has(r.id)&&label(r.scenario),msg);ids.add(r.id);
      check(finite(r.startMs)&&finite(r.endMs)&&r.endMs>=r.startMs&&natural(r.inputTokens),msg);
      check(r.ok===true||r.ok===false,msg);
      if(r.ok)check(natural(r.outputTokens)&&r.outputTokens>=1&&finite(r.firstMs)&&finite(r.lastMs)&&r.startMs<=r.firstMs&&r.firstMs<=r.lastMs&&r.lastMs<=r.endMs,msg);
    }
    return d;
  }
  function quantile(sorted,p){return sorted.length?sorted[Math.max(0,Math.ceil(sorted.length*p)-1)]:null;}
  function summarize(d,ttftLimit,tpotLimit){
    validate(d);
    check(finite(ttftLimit)&&finite(tpotLimit),'SLO 必须为非负有限数。');
    const groups=new Map();
    for(const r of d.requests){
      if(!groups.has(r.scenario)) groups.set(r.scenario,[]);
      groups.get(r.scenario).push(r);
    }
    return [...groups].map(([scenario,rs])=>{
      let first=Infinity,last=-Infinity,tokens=0,passing=0;
      const tt=[],tp=[];
      for(const r of rs){
        first=Math.min(first,r.startMs);last=Math.max(last,r.endMs);
        if (!r.ok)continue;
        const a=r.firstMs-r.startMs,b=r.outputTokens>1?(r.lastMs-r.firstMs)/(r.outputTokens-1):null;
        tt.push(a);if(b!==null)tp.push(b);tokens+=r.outputTokens;
        if(a<=ttftLimit&&(b===null||b<=tpotLimit))passing++;
      }
      tt.sort((a,b)=>a-b);tp.sort((a,b)=>a-b);
      const secs=(last-first)/1000;
      return {scenario,n:rs.length,failed:rs.length-tt.length,passing,tpotCount:tp.length,
        ttft50:quantile(tt,.5),ttft99:quantile(tt,.99),tpot50:quantile(tp,.5),tpot99:quantile(tp,.99),
        durationSeconds:secs,outputTPS:secs?tokens/secs:null,goodRPS:secs?passing/secs:null};
    });
  }
  return Object.freeze({validate,summarize});
});
