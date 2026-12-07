(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(
    require('./models'), require('./hardware'), require('./memory'), require('./scheduling'), require('./economics'));
  else root.LLMInfer.scenario = factory(...['models','hardware','memory','scheduling','economics'].map(k => root.LLMInfer[k]));
})(globalThis, function (models, hardware, memory, scheduling, economics) {
  'use strict';
  const defaults = Object.freeze({model:'70b', gpu:'h100', weight:'bf16', kv:'bf16', cards:4,
    input:2048, output:128, batch:32, qps:5, ttft:500, tpot:50, rent:4.59});
  const presets = Object.freeze({h100:defaults,
    h200:Object.freeze({...defaults, model:'8b', gpu:'h200', cards:1, input:512, output:64, batch:8, rent:null})});
  const options = {model:['8b','70b','405b'], gpu:Object.keys(hardware.gpus),
    weight:['bf16','fp8','int4'], kv:['bf16','fp8']};
  const bytes = {bf16:2, fp8:1, int4:0.5};
  const limits = {cards:[1,8], input:[1,1048576], output:[1,1048576], batch:[1,65536],
    qps:[0.000001,1000000], ttft:[0,1e9], tpot:[0,1e9], rent:[0,1e6]};
  const names = {cards:'副本卡数', input:'输入长度', output:'输出长度', batch:'并发', qps:'QPS',
    ttft:'TTFT 目标', tpot:'TPOT 目标', rent:'卡价', model:'模型', gpu:'GPU', weight:'权重精度', kv:'KV 精度'};
  function fieldErrors(s) {
    const errors={};
    for (const [key,choices] of Object.entries(options))
      if (!choices.includes(s[key])) errors[key]=names[key]+'不在支持列表中。';
    for (const [key,[lo,hi]] of Object.entries(limits)) {
      if (key==='rent' && s.rent===null) continue;
      const integer=['cards','input','output','batch'].includes(key);
      if (!Number.isFinite(s[key]) || s[key]<lo || s[key]>hi || (integer && !Number.isInteger(s[key])))
        errors[key]='请输入 '+lo+' 到 '+hi+' 之间的'+(integer?'整数':'数值')+'。';
    }
    if (![1,2,4,8].includes(s.cards)) errors.cards='请选择 1、2、4 或 8 张卡。';
    return errors;
  }
  function validate(s) {
    const entry=Object.entries(fieldErrors(s))[0];
    if(entry) throw new RangeError(names[entry[0]]+' · '+entry[1]);
    return s;
  }
  function read(query) {
    const p = new URLSearchParams(query), s = {...defaults};
    for (const k of Object.keys(defaults)) if (p.has('s_'+k)) {
      const v = p.get('s_'+k);
      s[k] = Object.hasOwn(options,k) ? v : v.trim()==='' ? (k==='rent'?null:NaN) : Number(v);
    }
    if (s.gpu!==defaults.gpu && !p.has('s_rent')) s.rent=null;
    return validate(s);
  }
  function write(s, query='') {
    validate(s);
    const p = new URLSearchParams(query);
    for (const k of Object.keys(defaults)) p.set('s_'+k, s[k]??'');
    return p.toString();
  }
  function estimate(s) {
    validate(s);
    const model=models.presets[s.model], gpu=hardware.gpus[s.gpu];
    const profile={model,gpu,weightBytes:bytes[s.weight],kvBytes:bytes[s.kv]};
    const context=s.input+s.output-1;
    const m=memory.memory(s.cards,s.batch,context,profile);
    const stepBytes=m.weights+m.kv;
    const ideal=m.fits?s.cards*gpu.bandwidth/stepBytes:null;
    const result={memory:m, context, kvPerToken:memory.kvPerToken(model,profile.kvBytes),
      idealSteps:ideal, pools:null, budget:null, mixed:null, withinTarget:null, reason:null};
    if (!m.fits) result.reason='显存不足，当前配置无法运行。';
    else if (!gpu.peak) result.reason='尚未录入该 GPU 的稠密 BF16 算力与时间模型。';
    else if (s.weight!=='bf16' || s.kv!=='bf16') result.reason='缺少该精度的内核时间模型。';
    else {
      const p=result.pools=scheduling.pools(s.input,s.output,s.qps,s.batch,s.cards,profile);
      result.withinTarget=p.p*1000<=s.ttft && (p.tpot===null || p.tpot*1000<=s.tpot);
      const count=s.cards*Math.max(1,Math.ceil(s.qps*(p.prefillWork+p.decodeWork)));
      result.mixed={cards:count, budget:null};
      if (s.rent!==null) {
        result.budget=economics.rentalBudget(p.cards,s.rent,s.qps,s.output);
        result.mixed.budget=economics.rentalBudget(count,s.rent,s.qps,s.output);
      }
    }
    return result;
  }
  return Object.freeze({defaults,presets,options,limits,names,fieldErrors,validate,read,write,estimate});
});
