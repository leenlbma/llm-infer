// A within-run empirical baseline for repetitions of the same serial, fixed-output workload.
(function (root, factory) {
  if (typeof module==='object' && module.exports) module.exports=factory(require('./observations'));
  else root.InferenceCalibration=factory(root.Observations);
})(globalThis, function (obs) {
  'use strict';
  const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
  const p50=xs=>xs.length?[...xs].sort((a,b)=>a-b)[Math.ceil(xs.length/2)-1]:null;
  const error=(p,a)=>p===null||a===null||a===0?null:100*(p-a)/a;

  // No evaluation clock or cache hit counter is accepted by predict().
  function fit(train) {
    const byLength=new Map(), output=train[0].outputTokens;
    for (const r of train) {
      if(!byLength.has(r.inputTokens))byLength.set(r.inputTokens,{tt:[],tp:[]});
      const bucket=byLength.get(r.inputTokens);
      bucket.tt.push(r.firstMs-r.startMs);
      if(output>1) bucket.tp.push((r.lastMs-r.firstMs)/(output-1));
    }
    const stats=new Map([...byLength].map(([n,b])=>[n,{tt:p50(b.tt),tp:p50(b.tp)}]));
    const tail=mean(train.map(r=>r.endMs-r.lastMs));
    const gap=mean(train.slice(1).map((r,i)=>r.startMs-train[i].endMs));
    return {output,stats,tail,gap};
  }
  function predict(model,inputLengths) {
    const tt=[],tp=[];
    let ms=(inputLengths.length-1)*model.gap;
    for(const n of inputLengths) {
      const b=model.stats.get(n);
      if(!b)return null;
      tt.push(b.tt);if(b.tp!==null)tp.push(b.tp);
      ms+=b.tt+(model.output-1)*(b.tp??0)+model.tail;
    }
    return {ttft50:p50(tt),tpot50:p50(tp),outputTPS:ms>0?1000*model.output*inputLengths.length/ms:null};
  }
  function compare(data) {
    obs.validate(data);
    const ordered=[...data.requests].sort((a,b)=>a.startMs-b.startMs);
    const groups=new Map();
    ordered.forEach((r,i)=>{
      if(!groups.has(r.scenario))groups.set(r.scenario,[]);
      groups.get(r.scenario).push({r,i});
    });
    const serial=data.meta.concurrency===1 && ordered.every((r,i)=>!i||r.startMs>=ordered[i-1].endMs);
    return [...groups].map(([scenario,entries])=>{
      const rs=entries.map(e=>e.r), split=Math.floor(rs.length/2);
      const result={scenario,trainN:split,testN:rs.length-split};
      const skip=reason=>({...result,reason});
      if(!serial)return skip('仅支持声明并发为 1 且实际无重叠的串行记录。');
      if(entries.at(-1).i-entries[0].i+1!==entries.length)return skip('此负载与其他组交错，墙钟窗口不可直接比较。');
      if(split<2)return skip('样本不足，拟合与验证各需至少两个请求。');
      if(rs.some(r=>!r.ok))return skip('含失败请求，未对失败耗时建模。请参考全量实测汇总。');
      if(rs.some(r=>r.outputTokens!==rs[0].outputTokens))return skip('仅支持组内固定生成长度。');
      const train=rs.slice(0,split), test=rs.slice(split), model=fit(train);
      const predicted=predict(model,test.map(r=>r.inputTokens));
      if(!predicted)return skip('验证集中有拟合时未见的输入长度。');
      const g=obs.summarize({...data,requests:test},0,0)[0];
      const metrics={};
      for(const key of Object.keys(predicted))metrics[key]={
        predicted:predicted[key], observed:g[key], errorPct:error(predicted[key],g[key])};
      return {...result,output:model.output,metrics};
    });
  }
  return Object.freeze({compare});
});
