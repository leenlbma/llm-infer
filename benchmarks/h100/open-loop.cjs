// Node 20+. Run against a dedicated, already running vLLM instance (see README).
const {performance}=require('node:perf_hooks'),{setTimeout:sleep}=require('node:timers/promises');
const fs=require('node:fs'),path=require('node:path');
const {validate}=require('../observations');
const MODEL='meta-llama/Llama-3.1-8B-Instruct',ENGINE='0.19.0';
const shapes=[['short',128,64],['long-input',2048,64],['long-output',128,512]];
function generator(seed){
  let v=seed>>>0;return ()=>{v=(Math.imul(1664525,v)+1013904223)>>>0;return 200+Math.floor(v/2**32*30000);};
}
async function request({url,input,output,scenario,id,scheduledMs,fetcher=fetch,clock=()=>performance.now()}){
  const row={id,scenario,scheduledMs,inputTokens:input.length,outputTokens:0,ok:false,startMs:clock()};
  try {
    const resp=await fetcher(url+'/v1/completions',{method:'POST',signal:AbortSignal.timeout(300000),
      headers:{'Content-Type':'application/json'},body:JSON.stringify({model:MODEL,prompt:input,max_tokens:output,
        temperature:0,ignore_eos:true,return_token_ids:true,stream:true,stream_options:{include_usage:true}})});
    if(!resp.ok||!resp.body)throw Error('HTTP '+resp.status);
    const decoder=new TextDecoder(),reader=resp.body.getReader();let buf='',done=false,finish=false,usage=null;
    try {
      while(!done){
        const chunk=await reader.read();if(chunk.done)break;
        buf+=decoder.decode(chunk.value,{stream:true});
        let i;
        while((i=buf.indexOf('\n'))!==-1){
          const line=buf.slice(0,i).trim();buf=buf.slice(i+1);if(!line.startsWith('data:'))continue;
          const data=line.slice(5).trim();
          if(data==='[DONE]'){done=true;break;}
          const obj=JSON.parse(data);if(obj.error)throw Error('server error');
          usage=obj.usage??usage;
          for(const c of obj.choices??[]){
            const ids=c.token_ids??[];
            if(!Array.isArray(ids)||ids.some(x=>!Number.isSafeInteger(x)||x<0))throw Error('invalid token IDs');
            if(ids.length){const now=clock();row.firstMs??=now;row.lastMs=now;row.outputTokens+=ids.length;}
            if(c.finish_reason==='length')finish=true;
          }
        }
      }
    }finally{await reader.cancel().catch(()=>{});}
    if(!done||!finish||row.outputTokens!==output||usage?.completion_tokens!==output||usage?.prompt_tokens!==input.length)
      throw Error('incomplete stream or mismatched token counts');
    row.ok=true;
  }catch(e){row.error=e.name==='TimeoutError'?'timeout':String(e.message).slice(0,160);}
  row.endMs=clock();return row;
}
async function collect({url,revision,out,n,fetcher=fetch}){
  if(!Number.isSafeInteger(n)||n<1||n>10000)throw Error('n must be 1..10000');
  if(!/^[0-9a-f]{40}$/i.test(revision))throw Error('pass the model revision used to start this server (40 hex digits)');
  const version=await (await fetcher(url+'/version')).json();
  if(version.version!==ENGINE)throw Error('Expected vLLM '+ENGINE+', got '+version.version);
  // A new directory avoids overwriting any previous run. Each completed batch is saved.
  fs.mkdirSync(out);
  for(const [kind,input,output] of shapes)for(const rate of [1,4])for(const repeat of [1,2]){
    const scenario=kind+'-'+rate+'rps-run'+repeat,seed=10000+repeat,next=generator(seed),warm=generator(991+repeat);
    const mk=r=>Array.from({length:input},r);
    const w=await request({url,fetcher,scenario,id:'warmup',input:mk(warm),output,scheduledMs:0});
    if(!w.ok)throw Error('Warmup failed: '+w.error);
    const prompts=Array.from({length:n},()=>mk(next)),requests=[],epoch=performance.now(),clock=()=>performance.now()-epoch;
    for(let i=0;i<n;i++){
      const scheduledMs=i*1000/rate,remaining=scheduledMs-clock();if(remaining>0)await sleep(remaining);
      // Open loop: launch at the scheduled time without waiting for the previous response.
      requests.push(request({url,fetcher,scenario,id:scenario+'-'+i,scheduledMs,clock,input:prompts[i],output}));
    }
    const rows=await Promise.all(requests);
    const file=validate({schema:'llm-infer.observations.v1',meta:{model:MODEL,engine:'vLLM '+ENGINE,
      device:'1 × H100 SXM 80GB (operator specified)',precision:'BF16 (operator specified)',revision,
      protocol:'v1/completions SSE, counted token IDs verified by usage, fixed-rate open loop',cards:1,
      qps:rate,repeat,seed,windowMs:Math.max(...rows.map(r=>r.endMs)),input,output},requests:rows});
    fs.writeFileSync(path.join(out,scenario+'.json'),JSON.stringify(file)+'\n',{flag:'wx'});
    console.log(scenario,rows.filter(r=>r.ok).length+'/'+n);
  }
}
if(require.main===module){
  const [out,revision,n='100',url='http://127.0.0.1:8000']=process.argv.slice(2);
  if(!out||!revision){console.error('Usage: node open-loop.cjs NEW_DIRECTORY MODEL_REVISION [REQUESTS_PER_BATCH] [BASE_URL]');process.exitCode=2;}
  else collect({url,revision,out,n:Number(n)}).catch(e=>{console.error(e.message);process.exitCode=1;});
}
module.exports={request,collect,generator,shapes};
