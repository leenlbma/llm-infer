// The same calculations power the offline case page and the command-line report.
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('../../core/scenario'));
  else root.H100Case=factory(root.LLMInfer.scenario);
})(globalThis,function(sc){
  'use strict';
  const median=a=>{if(!a.length)return null;const b=a.slice().sort((x,y)=>x-y),i=Math.floor(b.length/2);return b.length%2?b[i]:(b[i-1]+b[i])/2;};
  const error=(pred,obs)=>pred!==null&&obs>0?100*(pred-obs)/obs:null;
  function cost(windowSeconds,goodTokens,rent,cards=1){
    if(!(Number.isFinite(windowSeconds)&&windowSeconds>0&&Number.isSafeInteger(goodTokens)&&goodTokens>=0&&Number.isSafeInteger(cards)&&cards>0))throw new RangeError('无效的窗口或输出数');
    if(rent!==null&&!(Number.isFinite(rent)&&rent>=0))throw new RangeError('无效的卡价');
    return rent===null||!goodTokens?null:windowSeconds/3600*cards*rent*1e6/goodTokens;
  }
  // Rows contain [input tokens, upstream output count, TTFT ms, TPOT ms, success].
  function analyze(run,ttftLimit,tpotLimit,rent=null){
    if(![ttftLimit,tpotLimit].every(x=>Number.isFinite(x)&&x>=0))throw new RangeError('延迟目标必须为非负数');
    const tt=[],tp=[],pt=[],pp=[];
    let good=0,goodTokens=0,tokens=0,work=0;
    for(const [input,output,t,d,ok] of run.rows){
      if(!ok)continue;
      const p=sc.estimate({...sc.defaults,model:'8b',cards:1,batch:run.concurrency,input,output}).pools;
      tt.push(t);pt.push(p.p*1000);
      if(output>1){tp.push(d);pp.push(p.tpot*1000);}
      if(t<=ttftLimit&&(output===1||d<=tpotLimit)){good++;goodTokens+=output;}
      tokens+=output;work+=p.prefillWork+p.decodeWork;
    }
    const observed=[median(tt),median(tp),tokens/run.seconds],predicted=[median(pt),median(pp),work?tokens/work:null];
    return {n:run.rows.length,failed:run.rows.length-tt.length,good,goodTokens,tokens,observed,predicted,
      errors:predicted.map((v,i)=>error(v,observed[i])),cost:cost(run.seconds,goodTokens,rent)};
  }
  return {analyze,cost};
});
