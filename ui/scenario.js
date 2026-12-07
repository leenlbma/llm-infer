(function () {
  'use strict';
  const api=LLMInfer.scenario, box=document.getElementById('scenario');
  const base=box.dataset.view==='overview'?'':'../../';
  const views=[
    ['overview','总览','index.html'],
    ['latency','01 延迟','chapters/tui-li-jia-su-di-1-pian-man-zai-na/index.html'],
    ['memory','02 KV 显存','chapters/tui-li-jia-su-di-2-pian-kv-cache/index.html'],
    ['pd','08 PD 配比','chapters/tui-li-jia-su-di-8-pian-pd-fen-chi/index.html'],
    ['cost','10 成本','chapters/tui-li-jia-su-di-10-pian-cheng-ben-yu-rong-liang/index.html']
  ];
  const el=(tag,parent,txt)=>{const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;parent.append(e);return e;};
  el('span',box,'跨篇试算').className='sc-tag';
  const view=box.dataset.view;
  const titles={overview:'推理配置试算',latency:'首 token 延迟与生成速度',memory:'权重与 KV 显存',pd:'预填充和解码各需几张卡？',cost:'混部和分池的 GPU 租金'};
  el('h3',box,titles[view]);
  el('p',box,'切换模型和硬件会保留负载与精度。各篇共用当前配置。');
  const nav=el('nav',box);nav.setAttribute('aria-label','带上配置切换章节');
  const links=views.map(([view,title,path])=>{
    const a=el('a',nav,title);if(view===box.dataset.view)a.setAttribute('aria-current','page');
    return [a,base+path];
  });
  const bar=el('div',box);bar.className='sc-tools';
  const pairs=[['h100','70B · 4 × H100'],['h200','8B · 1 × H200']];
  for(const [key,title] of pairs) {
    const b=el('button',bar,'切换至 '+title);b.type='button';b.dataset.hardware=key;
    b.onclick=()=>{
      const preset=api.presets[key];example.value=key;
      if(fields.gpu.value!==preset.gpu)fields.rent.value='';
      for(const k of ['model','gpu','cards'])fields[k].value=preset[k];
      render();
    };
  }
  const editor=el('details',box);editor.id='sc-editor';
  el('summary',editor,'调整模型、负载和卡价');
  const samples=el('div',editor);samples.className='sc-tools';
  const sampleLabel=el('label',samples,'完整示例（含负载、精度与价格）');
  const example=el('select',sampleLabel);example.id='sc-example';
  for(const [key,title] of pairs)el('option',example,title).value=key;
  const apply=el('button',samples,'载入完整示例');apply.type='button';apply.id='sc-load-example';
  apply.onclick=()=>load(api.presets[example.value]);
  const choices={...api.options,cards:[1,2,4,8]};
  const captions={h100:'H100 SXM',h200:'H200 SXM',b200:'B200',mi300x:'MI300X'};
  const fields={}, hints={};
  let lastValid=null;
  for(const [legend,items] of [
    ['模型与硬件',[['model','稠密模型'],['weight','权重精度'],['kv','KV 精度'],['gpu','每卡型号'],['cards','每副本卡数（TP）']]],
    ['负载与服务目标',[['input','输入 token / 请求'],['output','输出 token / 请求'],['batch','每个 Decode 副本的并发'],['qps','总到达率（请求/s）'],['ttft','TTFT 目标（ms）'],['tpot','TPOT 目标（ms）'],['rent','单卡租金（美元/h）']]]
  ]) {
    const fs=el('fieldset',editor);el('legend',fs,legend);const group=el('div',fs);group.className='sc-fields';
    for(const [key,title] of items) {
      const row=el('div',group), label=el('label',row,title), f=fields[key]=el(choices[key]?'select':'input',row);
      f.id='sc-'+key;label.htmlFor=f.id;
      const hint=hints[key]=el('span',row);hint.id=f.id+'-hint';hint.className='sc-field-error';hint.hidden=true;

      if(choices[key]) for(const value of choices[key]) el('option',f,captions[value]??String(value).toUpperCase()).value=value;
      else {
        f.type='number';[f.min,f.max]=api.limits[key];f.step=['input','output','batch'].includes(key)?'1':'any';
        if(key==='rent')f.placeholder='待输入卡价';
      }
      f.addEventListener(choices[key]?'change':'input',()=>{
        if(key==='gpu')fields.rent.value='';
        render();
      });
    }
  }
  const done=el('button',editor,'收起参数，查看结果');done.type='button';
  done.onclick=()=>{editor.open=false;editor.querySelector('summary').focus();};
  if(view==='overview'){
    const back=el('a',editor,'查看 A/B 对比 ↓');back.id='cmp-back';back.href='#compare';back.hidden=true;
  }
  const revert=el('button',editor,'还原上次有效配置');revert.type='button';revert.id='sc-revert';revert.hidden=true;
  revert.onclick=()=>{if(lastValid)load(lastValid);};
  const status=el('p',box);status.className='sc-status';status.id='sc-status';status.setAttribute('role','status');
  const results=el('dl',box);results.className='sc-results';
  const meter=el('meter',box);meter.setAttribute('aria-label','模型权重与 KV 占副本显存的比例');
  const other=el('details',box);other.id='sc-more';
  el('summary',other,'查看其余试算指标');const extra=el('dl',other);extra.className='sc-results';
  const detail=el('details',box);el('summary',detail,'公式、假设及未计入的开销');
  el('p',detail,'显存按权重与整批 KV 相加，假设 TP 均匀分片。末步上下文 = 输入 + 输出 − 1。忽略激活、量化元数据和工作区。带宽上界用末步读取量和标称带宽算，不含内核与通信耗时。');
  el('p',detail,'延迟估算仅支持稠密 BF16 的 H100/H200 SXM。按算力利用率 40%、带宽利用率 80%、多卡每层两次 8 μs 同步。每个 P 副本逐请求预填充，每个 D 副本假设并发可持续形成等大的批。TTFT 和 TPOT 仅含服务时间。');
  el('p',detail,'混部将 P、D 所需时间相加后按副本取整，分池则分别取整。两种部署均不含 KV 传输、排队、故障冗余和容量余量。卡费假设 GPU 全时租用、整月 730 小时、负载稳定，未计主机和运维。没有实测达标率，不能据此算每百万达标输出成本。MoE、混合注意力和多机拓扑尚未建模。');
  const copy=el('button',bar,'复制配置链接');copy.type='button';copy.id='sc-copy';
  const notice=el('span',bar);notice.setAttribute('role','status');
  const manual=el('input',bar);manual.readOnly=true;manual.hidden=true;manual.setAttribute('aria-label','当前配置的分享网址');
  let shareUrl='';
  copy.onclick=async()=>{
    const url=shareUrl;if(!url)return;
    try{
      await navigator.clipboard.writeText(url);
      if(url===shareUrl){notice.textContent=box.dataset.pending?'已复制上次有效配置的链接':'已复制配置链接';manual.hidden=true;}
    }catch{
      if(url!==shareUrl)return;
      manual.value=url;manual.hidden=false;manual.select();notice.textContent='请复制下方已选中的网址。';
    }
  };
  const bench=el('a',box,'查看实测对照（M3 Pro 独立样本）');bench.href=base+'chapters/tui-li-jia-su-di-9-pian-kuang-jia-xuan-xing-shi-zhan/index.html#comparison';
  const fmt=(x,dp=2)=>x.toLocaleString('zh-CN',{maximumFractionDigits:dp});
  const featured={
    overview:['memory','ttft','tpot','pools','month'], latency:['ttft','tpot','decode','latency'],
    memory:['memory','room','kv','ideal'], pd:['pools','ttft','tpot'], cost:['mixed','month','hour','million']
  };
  const metric=(key,title,value)=>{
    const cell=el('div',featured[view].includes(key)?results:extra);cell.className='sc-metric';el('dt',cell,title);el('dd',cell,value).id='sc-result-'+key;
  };
  function notifyComparison(config) {
    if(view==='overview')box.dispatchEvent(new CustomEvent('scenariochange',{detail:config}));
  }
  function invalid(message) {
    notifyComparison(null);
    if(lastValid){
      status.textContent='参数尚未生效。下方读数、跨篇链接和分享均沿用上次有效配置。';
      box.dataset.pending='true';copy.textContent='复制上次有效配置';revert.hidden=false;
    }else{
      status.textContent=message;other.hidden=true;meter.hidden=true;copy.disabled=true;
      links.forEach(([a])=>a.removeAttribute('href'));
    }
    manual.hidden=true;notice.textContent='';
  }
  function render() {
    const s=Object.fromEntries(Object.entries(fields).map(([k,f])=>
      [k,api.options[k]?f.value:k==='rent' && f.value==='' && !f.validity.badInput?null:f.value===''?NaN:Number(f.value)]));
    const errors=api.fieldErrors(s);
    for(const [k,f] of Object.entries(fields)){
      const hint=hints[k];hint.textContent=errors[k]??'';hint.hidden=!errors[k];
      if(errors[k]){f.setAttribute('aria-invalid','true');f.setAttribute('aria-describedby',hint.id);}
      else{f.removeAttribute('aria-invalid');f.removeAttribute('aria-describedby');}
    }
    if(Object.keys(errors).length){invalid('请检查标注的字段，尚无有效结果。');return;}
    const r=api.estimate(s);lastValid=s;delete box.dataset.pending;
    copy.textContent='复制配置链接';revert.hidden=true;
    const q=api.write(s), m=r.memory, p=r.pools, b=r.budget, gb=x=>fmt(x/1e9)+' GB';
    const here=new URL(location.href);here.search=api.write(s,here.search);
    if(location.protocol!=='file:')history.replaceState(null,'',here.href);
    // A copied file: URL contains a private local path and won't open for other readers.
    const publicPage=location.protocol==='file:'?
      new URL(views.find(([key])=>key===view)[2],'https://leenlbma.github.io/llm-infer/'):new URL(location.href);
    publicPage.search=q;publicPage.hash='scenario';shareUrl=publicPage.href;
    copy.disabled=false;manual.hidden=true;notice.textContent='';
    links.forEach(([a,path])=>a.setAttribute('href',path+'?'+q+'#scenario'));
    window.carryInferenceScenario(q);
    status.textContent=s.model.toUpperCase()+' · '+s.cards+' × '+s.gpu.toUpperCase()+' · '+s.input+' 进 / '+s.output+' 出 · 并发 '+s.batch+' · '+s.qps+' 请求/s。'+
      (r.reason||'预计服务时间'+(r.withinTarget?'在适用的延迟目标内。':'超过延迟目标。'))+' 线上达标率尚未测量。';
    results.replaceChildren();extra.replaceChildren();other.hidden=false;meter.hidden=!['overview','memory'].includes(view);meter.max=m.capacity;meter.value=Math.min(m.capacity,m.weights+m.kv);
    const summary={
      memory(){
        metric('memory','权重 + 整批 KV / 副本容量',gb(m.weights)+' + '+gb(m.kv)+' / '+gb(m.capacity));
        metric('room',m.fits?'账面剩余显存':'显存缺口',gb(Math.abs(m.capacity-m.weights-m.kv)));
        metric('kv','每 token KV / 末步上下文',fmt(r.kvPerToken/1024)+' KiB / '+fmt(r.context)+' token');
        metric('perRequest','末步单请求 KV / 每请求带宽上界',gb(m.kv/s.batch)+' / '+(r.idealSteps===null?'显存不足':fmt(r.idealSteps,1)+' token/s'));
        metric('read','末步读取权重和 KV',gb(m.weights+m.kv));
        metric('ideal','末步整副本输出吞吐 · 理想带宽上界',r.idealSteps===null?'显存不足':fmt(r.idealSteps*s.batch,1)+' token/s');
      },
      latency(){
        metric('ttft','TTFT · 估计首 token 服务时间',p?fmt(p.p*1000)+' ms':'无法估算');
        metric('tpot','TPOT · 估计平均生成间隔',!p?'无法估算':p.tpot===null?'单 token 无间隔':fmt(p.tpot*1000)+' ms');
        metric('decode','Decode 整副本吞吐 · 假设满批',p?.tpot?fmt(s.batch/p.tpot,1)+' token/s':'无估算值');
        metric('latency','单请求生成耗时 · 不含排队',p?fmt(p.latency*1000)+' ms':'无法估算');
      },
      pd(){
        metric('pools','P 池 + D 池 / 总卡数',p?p.pCards+' + '+p.dCards+' / '+p.cards+' 张':'无法估算');
      },
      cost(){
        const absent=p?'待输入卡价':'无法报价';
        metric('mixed','混部的 GPU 卡数 / 月租',r.mixed?r.mixed.cards+' 张 / '+(r.mixed.budget?'$'+fmt(r.mixed.budget.monthly):absent):absent);
        metric('hour','两池 GPU 租金 / 小时',b?'$'+fmt(b.hourly):absent);
        metric('month','两池 GPU 租金 / 月',b?'$'+fmt(b.monthly):absent);
        metric('million','GPU 租金 / 百万输出 token',b?'$'+fmt(b.perMillionOutput):absent);
      }
    };
    const first=view;
    const sequence=['memory','latency','pd','cost'];
    if(summary[first]){summary[first]();sequence.filter(k=>k!==first).forEach(k=>summary[k]());}
    else sequence.forEach(k=>summary[k]());
    notifyComparison(s);
  }
  function load(s){
    for(const k of Object.keys(fields))fields[k].value=s[k]??'';
    if(Object.hasOwn(api.presets,s.gpu)) example.value=s.gpu;
    render();
  }
  if(view==='overview')box.addEventListener('scenarioload',e=>load(api.validate(e.detail)));
  try {load(api.read(location.search));} catch(e) {
    editor.open=true;invalid('链接中的配置无效。'+e.message+' 请选择并载入完整示例重新开始。');
    for(const f of Object.values(fields)) f.value='';
  }
})();
