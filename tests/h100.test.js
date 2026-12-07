const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {analyze,cost}=require('../benchmarks/h100/analysis'),{collect,bundle}=require('../benchmarks/h100/build.cjs');
const {request,generator}=require('../benchmarks/h100/open-loop.cjs'),{report}=require('../benchmarks/h100/report.cjs');
const dir=path.join(__dirname,'../benchmarks/h100');
test('pinned CSV observations yield original P50s in four complete windows',()=>{
  const runs=collect();
  assert.equal(fs.readFileSync(path.join(dir,'runs.js'),'utf8'),bundle(runs));
  const shas=['0ca8f01f9715ce52f525b90e4098896958756e2a','bdd8fc6314c66bd5621d8bdafef01eed61bb454a','6d74084eebbba5e94ec483ca63843fbcae49a881','b8e4b8868bf2c9988e86bf488851b13ab4effffd'];
  runs.forEach((run,i)=>{
    const key='c'+run.concurrency+'_run'+run.repeat;
    const blob=fs.readFileSync(path.join(dir,'source/requests_'+key+'.csv'));
    assert.equal(crypto.createHash('sha1').update('blob '+blob.length+'\0').update(blob).digest('hex'),shas[i]);
    const s=JSON.parse(fs.readFileSync(path.join(dir,'source/summary_'+key+'.json')));
    const r=analyze(run,50,7,4);assert.equal(r.n,200);assert.equal(r.failed,0);
    assert.ok(Math.abs(r.observed[0]-s.ttft_p50_ms)<1e-8);assert.ok(Math.abs(r.observed[1]-s.tpot_p50_ms)<1e-8);
    assert.equal(r.good,[198,200,187,171][i]);assert.equal(r.errors[0]<0,true);
  });
  const r=analyze(runs[3],50,7,4);assert.equal(r.goodTokens,43776);assert.ok(Math.abs(r.cost-1.11148593)<1e-7);
});
test('only joint passing output receives credit, failed time is included, undefined cost stays absent',()=>{
  const r=analyze({concurrency:1,seconds:36,rows:[[128,4,5,20,1],[128,8,15,4,1],[128,2,5,4,1],[32,1,5,0,1],[32,0,0,0,0]]},10,10,3);
  assert.deepEqual([r.n,r.failed,r.good,r.goodTokens,r.tokens],[5,1,2,3,15]);assert.equal(r.cost,10000);
  assert.equal(cost(3,0,0),null);assert.equal(cost(3,20,0),0);assert.equal(cost(3,20,null),null);
  assert.throws(()=>cost(1,20,-1));assert.throws(()=>analyze({rows:[]},-1,2,1));
});
test('open-loop collector requires token IDs, usage and a clean end; coalesced tokens count individually',async()=>{
  const stream=(s)=>new Response('data: '+s.join('\n\ndata: ')+'\n\n');
  const events=[JSON.stringify({choices:[{token_ids:[11,12]}]}),JSON.stringify({choices:[{token_ids:[13],finish_reason:'length'}]}),
    JSON.stringify({choices:[],usage:{prompt_tokens:5,completion_tokens:3}}),'[DONE]'];
  let ts=0;
  const opts={url:'http://localhost',id:'1',scenario:'mock',input:[1,2,3,4,5],output:3,scheduledMs:0,clock:()=>++ts};
  const go=e=>request({...opts,fetcher:async(url,init)=>{
    assert.equal(JSON.parse(init.body).return_token_ids,true);return stream(e);
  }});
  const row=await go(events);assert.equal(row.ok,true);assert.equal(row.outputTokens,3);
  for(const ev of [events.slice(0,-1),[...events.slice(0,2),events[3]],[...events.slice(1)],['{','[DONE]']])assert.equal((await go(ev)).ok,false);
  const bad={...row,id:'2',ok:false,outputTokens:2,endMs:100};const data={schema:'llm-infer.observations.v1',
    meta:{model:'m',engine:'e',device:'d',precision:'BF16',protocol:'mock',windowMs:100,cards:1},requests:[row,bad]};
  const r=report(data,10,10,4);assert.equal(r.goodTokens,3);assert.equal(r.failed,1);assert.equal(r.outputTokensPerSecond,30);
  assert.equal(r.usdPerMillionGoodTokens,cost(.1,3,4));assert.equal(report(data,0,0,4).usdPerMillionGoodTokens,null);
  assert.equal(generator(42)(),generator(42)());
});
test('complete acquisition protocol writes 12 importable batches and never counts warmups',async t=>{
  const os=require('node:os'),{collect:acquire}=require('../benchmarks/h100/open-loop.cjs');
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'llm-h100-protocol-')),out=path.join(temp,'samples');t.after(()=>fs.rmSync(temp,{recursive:true,force:true}));
  let calls=0;
  const fetcher=async(url,opts)=>{
    if(url.endsWith('/version'))return Response.json({version:'0.19.0'});
    calls++;
    const {prompt,max_tokens:n}=JSON.parse(opts.body),events=[{choices:[{token_ids:Array(n).fill(5),finish_reason:'length'}]},
      {choices:[],usage:{prompt_tokens:prompt.length,completion_tokens:n}}];
    return new Response(events.map(e=>'data: '+JSON.stringify(e)+'\n\n').join('')+'data: [DONE]\n\n');
  };
  const opts={url:'http://test.invalid',revision:'a'.repeat(40),out,n:1,fetcher};
  await acquire(opts);assert.equal(calls,24);assert.equal(fs.readdirSync(out).length,12);
  for(const file of fs.readdirSync(out)){
    const batch=JSON.parse(fs.readFileSync(path.join(out,file)));
    assert.equal(batch.requests.length,1);assert.equal(batch.requests[0].ok,true);
    assert.equal(report(batch,10000,10000,4).goodTokens,batch.meta.output);
  }
  await assert.rejects(acquire(opts),/EEXIST/);
});
