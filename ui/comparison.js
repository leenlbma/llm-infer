(function(){
  'use strict';
  const api=LLMInfer.comparison, id=k=>document.getElementById(k), field=k=>id('cmp-'+k);
  const fmt=(v,n=2)=>v.toLocaleString('zh-CN',{maximumFractionDigits:n});
  let a=null,b=null,badLink=false;
  try{
    const saved=api.read(location.search);
    if(saved){a=saved.a;field('am').value=saved.am;field('bm').value=saved.bm;}
  }catch{badLink=true;}
  function sync(query){
    if(location.protocol==='file:')return;
    const url=new URL(location.href);
    for(const k of [...url.searchParams.keys()])if(k.startsWith('a_')||k.startsWith('cmp_'))url.searchParams.delete(k);
    for(const [k,v] of new URLSearchParams(query))url.searchParams.set(k,v);
    history.replaceState(history.state,'',url);
  }
  function render(){
    field('manual').hidden=true;field('notice').textContent='';field('copy').disabled=!b;
    field('case').setAttribute('href','benchmarks/h100/index.html'+(b?'?'+LLMInfer.scenario.write(b):''));
    field('example').hidden=!!a;
    field('active').hidden=!a;field('am').disabled=!!a;field('pin').hidden=!!a;field('pin').disabled=!b;
    id('cmp-back').hidden=!a;
    field('bm').disabled=!b;
    if(!a){
      field('state').textContent=badLink?'对比链接不完整，未还原方案 A。可从有效配置重新开始。':b?'当前配置为 '+b.model.toUpperCase()+' · '+b.cards+' × '+b.gpu.toUpperCase()+'。':'请先在上方填写有效配置。';
      return;
    }
    if(!b){
      field('state').textContent='方案 B 的参数无效。请修正后再比较。';
      field('share').removeAttribute('href');field('rows').replaceChildren();field('diff').textContent=field('verdict').textContent='';return;
    }
    const am=field('am').value,bm=field('bm').value,plans=[api.plan(a,am),api.plan(b,bm)];
    const same=['input','output','qps'].every(k=>a[k]===b[k]);
    const sameGoals=['ttft','tpot'].every(k=>a[k]===b[k]);
    field('state').textContent=!same?'两边的业务负载已不同，月租不可直接比较。':!sameGoals?'两边的延迟目标不同，请先对齐目标再选型。':'两边的输入、输出长度、到达率和延迟目标相同。';
    const changes=api.diff(a,b,am,bm);
    field('diff').textContent=changes.length?'改动项　'+changes.map(([k,x,y])=>k+' '+(x??'未填')+' → '+(y??'未填')).join('；'):'A 和 B 完全相同。现在可以更改 B。';
    const formatting=(s,m,p)=>[s.model.toUpperCase()+' · '+s.cards+' × '+s.gpu.toUpperCase()+' · '+api.modes[m],
      fmt(p.memory/1e9)+' / '+fmt(p.capacity/1e9)+' GB',p.ttft==null?'无法估算':fmt(p.ttft)+' ms',
      p.ttft==null?'无法估算':p.tpot==null?'单 token 无间隔':fmt(p.tpot)+' ms',
      p.cards==null?'无法估算':p.cards+' 张',p.monthly==null?(p.cards==null?'无法报价':'待填卡价'):'$'+fmt(p.monthly),
      p.reason??(p.within?'服务时间在目标内':'服务时间超过目标')];
    const columns=[formatting(a,am,plans[0]),formatting(b,bm,plans[1])],body=field('rows');
    body.replaceChildren();
    ['部署','显存占用 / 副本容量','TTFT','TPOT','部署总卡数','GPU 月租','估算适用性'].forEach((label,i)=>{
      const row=body.insertRow(),th=document.createElement('th');th.scope='row';th.textContent=label;row.append(th);
      columns.forEach(c=>row.insertCell().textContent=c[i]);
    });
    const [pa,pb]=plans;
    const delta=pa.monthly!=null&&pb.monthly!=null?pb.monthly-pa.monthly:null;
    field('verdict').textContent=!same||!sameGoals?'对齐业务条件后再比较成本。':delta===null?'缺少可比报价。':delta===0?'两种方案的估算月租相同。':'按所填卡价，B 每月'+(delta<0?'少':'多')+' $'+fmt(Math.abs(delta))+'。';
    const query=api.write(a,b,am,bm);sync(query);field('case').href='benchmarks/h100/index.html?'+query;
    const url=new URL(location.protocol==='file:'?'https://leenlbma.github.io/llm-infer/':location.href);url.search=query;url.hash='compare';field('share').href=url.href;
  }
  id('scenario').addEventListener('scenariochange',e=>{b=e.detail;render();});
  field('pin').onclick=()=>{if(!b)return;a={...b};field('bm').value=field('am').value;badLink=false;render();field('bm').focus();};
  field('example').onclick=()=>{
    const sample={...LLMInfer.scenario.presets.h200,rent:3.5};
    a={...sample};badLink=false;field('am').value='mixed';field('bm').value='split';
    id('scenario').dispatchEvent(new CustomEvent('scenarioload',{detail:sample}));field('bm').focus();
  };
  field('clear').onclick=()=>{a=null;badLink=false;sync('');render();(b?field('pin'):id('sc-editor').querySelector('summary')).focus();};
  field('bm').onchange=render;
  field('copy').onclick=async()=>{
    const url=field('share').href;
    try{await navigator.clipboard.writeText(url);if(url===field('share').href)field('notice').textContent='已复制两份方案。';}
    catch{if(url!==field('share').href)return;field('manual').value=url;field('manual').hidden=false;field('manual').select();field('notice').textContent='请复制已选中的网址。';}
  };
  field('edit').onclick=()=>{id('sc-editor').open=true;(id('sc-editor').querySelector('[aria-invalid=true]')||id('sc-cards')).focus();};
})();
