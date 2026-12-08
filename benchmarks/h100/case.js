(function(){
  const id=k=>document.getElementById(k),fmt=(v,n=2)=>v==null?'—':v.toLocaleString('zh-CN',{maximumFractionDigits:n});
  // Carry only comparison and scenario fields back to the handbook.
  const q=new URLSearchParams(location.search),keep=new URLSearchParams();
  for(const k of Object.keys(LLMInfer.scenario.defaults)){
    for(const prefix of ['s_','a_'])if(q.has(prefix+k))keep.set(prefix+k,q.get(prefix+k));
  }
  for(const k of ['cmp_a','cmp_b'])if(q.has(k))keep.set(k,q.get(k));
  if(keep.size)id('back').href='../../index.html?'+keep+'#compare';
  function render(){
    const run=H100Runs[Number(id('run').value)],key='c'+run.concurrency+'_run'+run.repeat;
    id('csv').href='source/requests_'+key+'.csv';id('window').href='source/summary_'+key+'.json';
    const read=k=>id(k).value===''?null:id(k).valueAsNumber;
    const [tt,tp,rent]=['ttft','tpot','rent'].map(read);
    const ok=['ttft','tpot','rent'].map(k=>{
      const good=id(k).validity.valid&&(k==='rent'||read(k)!==null);
      id(k).setAttribute('aria-invalid',String(!good));return good;
    }).every(Boolean);
    const r=H100Case.analyze(run,ok?tt:0,ok?tp:0,ok?rent:null),body=id('metrics');
    body.replaceChildren();
    ['TTFT P50（ms）','TPOT P50（ms）','输出/秒（近似 token）'].forEach((name,i)=>{
      const row=body.insertRow(),h=document.createElement('th');h.scope='row';h.textContent=name;row.append(h);
      for(const s of [fmt(r.predicted[i]),fmt(r.observed[i]),(r.errors[i]>0?'+':'')+fmt(r.errors[i],1)+'%'])row.insertCell().textContent=s;
      row.cells[2].id=['measured-ttft','measured-tpot','measured-rate'][i];
    });
    id('attainment').textContent=!ok?'请填写非负的延迟目标和有效卡价。卡价可留空。':
      '窗口 '+fmt(run.seconds)+' 秒，'+r.good+' / '+r.n+' 个请求达标，失败 '+r.failed+' 个。约 '+fmt(r.goodTokens)+' 个达标输出 token。'+
      (r.goodTokens===0?'没有达标输出，单位成本无法计算。':rent===null?'填入卡价可估算单位成本。':'每百万达标输出 token 约 $'+fmt(r.cost,3)+'。');
  }
  id('run').onchange=render;for(const k of ['ttft','tpot','rent'])id(k).oninput=render;render();
})();
