// Node 20+, llama-server native /tokenize and streaming /completion. No dependencies.
const {performance}=require('node:perf_hooks');
const {parseArgs}=require('node:util'),fs=require('node:fs');
const {validate}=require('../core/observations');
const prefix=' Inventory reference. Store A sells red pens, green folders and white paper. Store B sells black pens and blue folders.'.repeat(20);
const cases=[
  {name:'短交互',max:24,cache:false,text:i=>'Give a short tip about organizing a desk. Item '+i+':'},
  {name:'共享前缀 · 禁用复用',max:24,cache:false,text:i=>prefix+'\nQuestion '+i+': name one item in store A.'},
  {name:'共享前缀 · 允许复用',max:24,cache:true,text:i=>prefix+'\nQuestion '+i+': name one item in store A.'},
  {name:'长输出',max:128,cache:false,text:i=>'Write a numbered list of tips for organizing a desk. Version '+i+':'}
];
async function consume(stream,onEvent){
  const reader=stream.getReader(),dec=new TextDecoder();let buf='',data=[];
  function line(s){
    if(s.endsWith('\r'))s=s.slice(0,-1);
    if(s===''){if(data.length){const x=data.join('\n');if(x!=='[DONE]')onEvent(JSON.parse(x));data=[];}}
    else if(s.startsWith('data:'))data.push(s.slice(5).trimStart());
  }
  function drain(){let j;while((j=buf.indexOf('\n'))>=0){line(buf.slice(0,j));buf=buf.slice(j+1);}}
  try {
    for(;;){const {value,done}=await reader.read();if(done)break;buf+=dec.decode(value,{stream:true});drain();}
    buf+=dec.decode();drain();if(buf)line(buf);line('');
  } finally {reader.releaseLock();}
}
async function run(v) {
  const count=Number(v.repeats||12);
  if(!Number.isSafeInteger(count)||count<1||count>1000)throw Error('repeats must be 1–1000');
  const url=new URL(v.url||'http://127.0.0.1:8080');
  const post=async(route,payload)=>{
    const res=await fetch(new URL(route,url),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(120000)});
    if(!res.ok)throw Error(route+' HTTP '+res.status); return res;
  };
  const tokenize=async text=>(await (await post('/tokenize',{content:text,add_special:true})).json()).tokens;
  const start=performance.now(),clock=()=>+(performance.now()-start).toFixed(3);
  async function generate(c,ids,id){
    const r={id,scenario:c.name,inputTokens:ids.length,startMs:clock(),ok:false};
    try {
      const res=await post('/completion',{prompt:ids,n_predict:c.max,temperature:0,seed:42,cache_prompt:c.cache,ignore_eos:true,stream:true,return_tokens:true,id_slot:0});
      let final,seen=0;
      await consume(res.body,e=>{
        if(e.error)throw Error('inference error');
        if(e.stop){final=e;return;}
        if(Array.isArray(e.tokens)&&e.tokens.length){
          const t=clock();if(!seen)r.firstMs=t;r.lastMs=t;seen+=e.tokens.length;
        }
      });
      if(!final||!seen||final.tokens_predicted!==seen)throw Error('incomplete stream or token count mismatch');
      Object.assign(r,{outputTokens:seen,ok:true});
      if(Number.isFinite(final.timings?.prompt_n))r.evaluatedPromptTokens=final.timings.prompt_n;
    }catch(e){r.error=String(e.message).slice(0,140);}
    r.endMs=clock();return r;
  }
  const requests=[];
  for(const c of cases){
    const inputs=await Promise.all(Array.from({length:count},(_,i)=>tokenize(c.text(i))));
    const primer=await generate(c,await tokenize(c.text(-1)),'warmup');
    if(!primer.ok)throw Error('warmup failed: '+primer.error);
    for(let i=0;i<count;i++)requests.push(await generate(c,inputs[i],c.name+'-'+(i+1)));
  }
  const report={schema:'llm-infer.observations.v1',meta:{model:v.model,engine:v.engine,device:v.device,precision:v.precision,
    protocol:'llama.cpp native SSE; serial fixed-length decoding; one excluded warm-up per scenario',
    repeats:count,concurrency:1,temperature:0,seed:42,ignoreEOS:true},requests};
  validate(report);fs.writeFileSync(v.out,JSON.stringify(report,null,2)+'\n');
  console.log(requests.length+' observations, '+requests.filter(x=>!x.ok).length+' failed.');
  if(requests.some(x=>!x.ok))process.exitCode=1;
}
if(require.main===module){
  const {values:v}=parseArgs({options:Object.fromEntries(['url','model','engine','device','precision','out','repeats'].map(k=>[k,{type:'string'}]))});
  if(['model','engine','device','precision','out'].some(k=>!v[k]))throw Error('Required: --model --engine --device --precision --out');
  run(v).catch(e=>{console.error(e.message);process.exitCode=1;});
}
module.exports={consume};
