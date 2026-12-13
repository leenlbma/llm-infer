const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {articles,render}=require('../chapters/text/build.cjs'),dir=path.join(__dirname,'../chapters/text');
const article=n=>fs.readFileSync(path.join(dir,articles[n-1]+'.txt'),'utf8');
test('all eleven original plain-text articles are included intact and in order in the portable book',()=>{
  const outputs=render();
  for(const [name,body] of Object.entries(outputs))assert.equal(fs.readFileSync(path.join(dir,name),'utf8'),body);
  assert.equal(articles.length,11);let end=0;
  for(const [i,name] of articles.entries()){
    const body=article(i+1).trim(),book=outputs['handbook.txt'];
    assert.equal(name.slice(0,2),String(i+1).padStart(2,'0'));
    const start=book.indexOf(body);assert.ok(start>end);end=start+body.length;
    assert.ok(!/<(?:script|img|table|input)\b|!\[[^\]]*\]|拖动滑杆|点击按钮/.test(body));
  }
  assert.match(outputs['handbook.txt'],/Copyright \(c\) 2026 Leen Ma/);
  assert.doesNotMatch(outputs['index.html'],/<(?:script|iframe|canvas|svg|form|table)\b/i);
});
test('worked examples agree with the handbook model and source measurement windows',()=>{
  const roof=require('../core/roofline'),mem=require('../core/memory'),par=require('../core/parallelism');
  const short=roof.request(1024,50,1,4),long=roof.request(1024,500,1,4);
  const includes=(n,v)=>assert.ok(article(n).includes(v),articles[n-1]+' missing '+v);
  includes(1,Math.round(short.p*1000)+' ms');includes(1,Math.round(short.latency*1000)+' ms');includes(1,long.latency.toFixed(2)+' 秒');
  for(const len of [8192,131072])includes(2,(mem.kvPerToken()*len/1e9).toFixed(2)+' GB');
  for(const len of [4096,8192])includes(3,String(2*len*len/2**20)+' MiB');
  for(const micro of [4,16])includes(7,(100*par.pipeline(4,micro).bubbleFraction).toFixed(1)+'%');
  const runs=require('../benchmarks/h100/build.cjs').collect(),analyze=require('../benchmarks/h100/analysis').analyze;
  for(const run of runs.filter(r=>r.repeat===2)){
    const r=analyze(run,50,7,4);
    includes(9,r.observed[0].toFixed(2)+' ms');includes(9,r.observed[2].toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})+' token/s');
    if(run.concurrency===8){includes(10,r.good+' 条同时达标');includes(10,r.goodTokens.toLocaleString('en-US'));includes(10,r.cost.toFixed(2)+' 美元');}
  }
});

test('each edition embeds the matching standalone architecture diagram and its offline text key',()=>{
  const outputs=render(), web=outputs['index.html'];
  assert.equal((web.match(/<img /g)||[]).length,articles.length);
  for(const [i,name] of articles.entries()){
    const id='fig-'+name.slice(0,2), raw=article(i+1);
    const diagram=raw.split(/\n\s*\n/).find(s=>s.startsWith('架构图｜'));
    const [title,note,...steps]=diagram.split('\n');
    assert.ok(steps.length>=2 && note.length>=12);
    const rel=Object.keys(outputs).find(key=>key.includes(i===10?'-fan-wai-':'-di-'+(i+1)+'-'));
    const graphic=web.match(new RegExp('<figure class="chapter-figure" id="'+id+'">[\\s\\S]*?</figure>'))[0];
    assert.ok(outputs[rel].includes(graphic) && graphic.includes('<details>'));
    assert.ok(graphic.includes('alt="'+title.slice(4)+'"') && graphic.includes('src="../diagrams/'+name+'.svg"'));
    const svg=fs.readFileSync(path.resolve(dir,'../diagrams',name+'.svg'),'utf8');
    assert.doesNotMatch(svg,/<(?:script|image|foreignObject)\b|(?:href|src)=["']https?:/i);
    assert.match(svg,/role="img" aria-labelledby="title description"/);
    assert.equal(steps.length,(graphic.match(/<li>/g)||[]).length);
  }
});

test('architecture diagrams match their generator',()=>{
  const {figures}=require('../chapters/diagrams/draw.cjs');
  assert.deepEqual(Object.keys(figures),articles);
  for(const [name,draw] of Object.entries(figures))
    assert.equal(fs.readFileSync(path.resolve(dir,'../diagrams',name+'.svg'),'utf8'),draw(),'run node chapters/diagrams/draw.cjs: '+name);
});
