const {test}=require('node:test');
const assert=require('node:assert/strict');
const {validate,summarize}=require('../benchmarks/observations');
const {consume}=require('../benchmarks/replay.cjs');
const sample=require('../benchmarks/smollm2-m3pro.json');
function fixture(){return {schema:sample.schema,meta:sample.meta,requests:[
  {id:'a',scenario:'chat',ok:true,inputTokens:12,outputTokens:3,startMs:0,firstMs:10,lastMs:30,endMs:40},
  {id:'b',scenario:'chat',ok:true,inputTokens:1,outputTokens:1,startMs:20,firstMs:25,lastMs:25,endMs:29},
  {id:'c',scenario:'chat',ok:false,inputTokens:2,startMs:30,endMs:100}
]};}
test('wall clock denominator accounts for overlap, failure and post-token tail',()=>{
  const [g]=summarize(fixture(),10,10);
  assert.deepEqual([g.n,g.failed,g.passing,g.outputTPS,g.goodRPS],[3,1,2,40,20]);
  assert.deepEqual([g.ttft50,g.ttft99,g.tpot50,g.tpot99,g.tpotCount],[5,10,10,10,1]);
  assert.equal(summarize(fixture(),5,0)[0].passing,1);
});
test('empty success set and zero-duration windows have no numeric rates or percentiles',()=>{
  const d=fixture();d.requests=[{...d.requests[2],endMs:30}];
  const [g]=summarize(d,0,0);
  assert.deepEqual([g.failed,g.ttft99,g.tpot50,g.goodRPS,g.outputTPS],[1,null,null,null,null]);
});
test('invalid records, duplicate IDs, unsupported schema and invalid SLO are rejected',()=>{
  for(const mutate of [d=>d.requests[0].lastMs=1,d=>d.requests[0].endMs=NaN,d=>d.requests[1].id='a',d=>d.requests[1].outputTokens=0,d=>d.meta={},d=>d.schema='unknown']){
    const d=fixture();mutate(d);assert.throws(()=>validate(d));
  }
  assert.throws(()=>summarize(fixture(),Infinity,4));
});
test('published observations match the reported conditions and quantiles',()=>{
  const rows=summarize(sample,50,10);
  assert.equal(rows.length,4);assert.equal(sample.requests.length,400);
  for(const g of rows){assert.equal(g.n,100);assert.equal(g.failed,0);}
  const off=sample.requests.filter(r=>r.scenario.includes('禁用')),on=sample.requests.filter(r=>r.scenario.includes('允许'));
  assert.deepEqual(off.map(r=>r.inputTokens),on.map(r=>r.inputTokens));
  assert.ok(off.every(r=>r.evaluatedPromptTokens>=492&&r.outputTokens===24));
  assert.ok(on.every(r=>r.evaluatedPromptTokens<=10&&r.outputTokens===24));
  assert.equal(rows[1].ttft50.toFixed(2),'33.91');assert.equal(rows[2].ttft50.toFixed(2),'4.97');
});
test('SSE parser handles fragmented UTF-8, CRLF, multi-line events and an unterminated final frame',async()=>{
  const raw=new TextEncoder().encode(': keepalive\r\ndata: {"text":\r\ndata: "测试"}\r\n\r\ndata: [DONE]\n\ndata: {"stop":true}');
  const stream=new ReadableStream({start(c){for(const byte of raw)c.enqueue(Uint8Array.of(byte));c.close();}});
  const events=[];await consume(stream,e=>events.push(e));
  assert.deepEqual(events,[{text:'测试'},{stop:true}]);
});
