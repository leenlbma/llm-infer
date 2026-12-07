// Local files and the bundled example use the same validation and aggregation path.
(function () {
  'use strict';
  const by=id=>document.getElementById('obs-'+id);
  const meta=by('meta'), status=by('status'), body=by('rows');
  let current=null, generation=0;
  const fmt=x=>x===null?'—':x.toFixed(2);
  const labels=['负载','请求 / 失败','TTFT P50 / P99 (ms)','TPOT P50 / P99 (ms)','输出 token/s','达标请求/s','达标比例'];
  function clear(msg){current=null;meta.textContent='';body.replaceChildren();status.textContent=msg;}
  function draw(){
    if(!current)return;
    try{
      const tt=by('ttft').valueAsNumber,tp=by('tpot').valueAsNumber;
      const rows=Observations.summarize(current,tt,tp);
      meta.textContent=[current.meta.model,current.meta.precision,current.meta.engine,current.meta.device].join(' · ');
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
    }catch(e){body.replaceChildren();status.textContent=e.message;}
  }
  function accept(raw,n){if(n!==generation)return;current=Observations.validate(JSON.parse(raw));draw();}
  const input=by('file');
  input.addEventListener('change',async()=>{
    if(!input.files.length)return;
    const n=++generation,f=input.files[0];clear('正在读文件…');
    try{if(f.size>25*1024*1024)throw Error('文件超过 25 MiB。');accept(await f.text(),n);}
    catch(e){if(n===generation)clear('读取失败。'+e.message);}
    input.value='';
  });
  by('example').addEventListener('click',async()=>{
    if(location.protocol==='file:'){status.textContent='在文件选择器中选择仓库 benchmarks 目录里的 smollm2-m3pro.json。';input.click();return;}
    const n=++generation; clear('正在读取随仓库提供的样本…');
    try{const r=await fetch('../benchmarks/smollm2-m3pro.json');if(!r.ok)throw Error('样本文件不可用。');accept(await r.text(),n);}
    catch(e){if(n===generation)clear('读取失败。'+e.message);}
  });
  by('ttft').addEventListener('input',draw);by('tpot').addEventListener('input',draw);
})();
