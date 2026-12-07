// Local files and the bundled example use the same validation and aggregation path.
(function () {
  'use strict';
  const by=id=>document.getElementById('obs-'+id);
  const meta=by('meta'), status=by('status'), body=by('rows');
  let current=null, source='', generation=0;
  const importNotes=['obs-import-note','cal-import-note'].map(id=>document.getElementById(id));
  function report(message=''){for(const note of importNotes){note.hidden=!message;note.textContent=message;}}
  function failed(e){report('新文件未载入。'+e.message+(current?' 仍显示上一份数据（'+source+'）。':' 尚无已载入的数据。'));}

  const fmt=x=>x===null?'—':x.toFixed(2);
  const labels=['负载','请求 / 失败','TTFT P50 / P99 (ms)','TPOT P50 / P99 (ms)','输出 token/s','达标请求/s','达标比例'];
  const group=document.getElementById('cal-group'), calibrationRows=document.getElementById('cal-rows');
  const calibrationStatus=document.getElementById('cal-status');
  let comparisons=[];
  function compareView(){
    calibrationRows.replaceChildren();
    const c=comparisons[group.selectedIndex];
    if(!c)return;
    const m=current.meta;
    calibrationStatus.textContent=source+' · '+[m.model,m.precision,m.device,m.engine,'并发 '+(m.concurrency??'未知')].join(' · ')+
      '。'+(c.reason??('前 '+c.trainN+' 条拟合，后 '+c.testN+' 条验证，每请求输出 '+c.output+' token。'));
    if(!c.metrics)return;
    for(const [key,label] of [['ttft50','TTFT P50（ms）'],['tpot50','TPOT P50（ms）'],['outputTPS','墙钟输出吞吐（token/s）']]){
      const m=c.metrics[key], row=calibrationRows.insertRow();
      const err=m.errorPct===null?'—':(m.errorPct>0?'+':'')+fmt(m.errorPct)+'%';
      [label,fmt(m.predicted),fmt(m.observed),err].forEach((v,i)=>{
        const td=row.insertCell();td.dataset.k=['指标','预测','实测','相对误差'][i];td.textContent=v;
      });
    }
  }
  group.addEventListener('change',compareView);
  function draw(){
    if(!current)return;
    try{
      const tt=by('ttft').valueAsNumber,tp=by('tpot').valueAsNumber;
      const rows=Observations.summarize(current,tt,tp);
      meta.textContent=source+' · '+[current.meta.model,current.meta.precision,current.meta.engine,current.meta.device].join(' · ');
      body.replaceChildren();
      for(const g of rows){
        const tr=document.createElement('tr');
        const fields=[g.scenario,g.n+' / '+g.failed,fmt(g.ttft50)+' / '+fmt(g.ttft99),
          fmt(g.tpot50)+' / '+fmt(g.tpot99),fmt(g.outputTPS),fmt(g.goodRPS),
          (100*g.passing/g.n).toFixed(1)+'%'];
        fields.forEach((v,i)=>{const td=document.createElement('td');td.dataset.k=labels[i];td.textContent=v;tr.appendChild(td);});
        body.appendChild(tr);
      }
      status.textContent='已汇总 '+current.requests.length+' 次请求、'+rows.length+' 组负载。';
    }catch(e){status.textContent=e.message+(body.rows.length?' 仍显示上次有效 SLO 的汇总。':' 修正后将显示汇总。');}
  }
  function accept(raw,n,name){
    if(n!==generation)return;
    const candidate=Observations.validate(JSON.parse(raw));
    const next=InferenceCalibration.compare(candidate);
    const choices=document.createDocumentFragment();
    for(const c of next)choices.append(new Option(c.scenario,c.scenario));
    // Replace the displayed dataset only after reading, validation and calibration succeed.
    current=candidate;source=name;comparisons=next;
    body.replaceChildren();meta.textContent='';group.replaceChildren(choices);group.disabled=false;
    report();draw();compareView();
  }
  const input=by('file');
  input.addEventListener('change',async()=>{
    if(!input.files.length)return;
    const n=++generation,f=input.files[0];input.value='';report('正在读取 '+f.name+'…');
    try{if(f.size>25*1024*1024)throw Error('文件超过 25 MiB。');accept(await f.text(),n,f.name);}
    catch(e){if(n===generation)failed(e);}
  });
  async function example(){
    if(location.protocol==='file:'){report('请选择 benchmarks 目录里的 smollm2-m3pro.json。');input.click();return;}
    const n=++generation;report('正在读取 M3 Pro 样本…');
    try{const r=await fetch('../../benchmarks/smollm2-m3pro.json');if(!r.ok)throw Error('样本文件不可用。');accept(await r.text(),n,'smollm2-m3pro.json');}
    catch(e){if(n===generation)failed(e);}
  }
  by('example').addEventListener('click',example);
  document.getElementById('cal-example').addEventListener('click',example);
  if(location.hash==='#comparison' && location.protocol!=='file:')example();
  by('ttft').addEventListener('input',draw);by('tpot').addEventListener('input',draw);
})();
