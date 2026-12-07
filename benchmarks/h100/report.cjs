const fs=require('node:fs'),obs=require('../observations'),{cost}=require('./analysis');
function report(data,ttft,tpot,rent){
  obs.validate(data);
  const meta=data.meta,rs=data.requests;
  if(meta.cards!==1||!Number.isFinite(meta.windowMs)||meta.windowMs<=0||
    rs.some(r=>r.scenario!==rs[0].scenario||!Number.isFinite(r.scheduledMs)||r.scheduledMs<0||r.endMs>meta.windowMs))throw Error('Expected one complete open-loop batch');
  const [s]=obs.summarize(data,ttft,tpot);
  let goodTokens=0,tokens=0;
  for(const r of rs){
    if(!r.ok)continue;
    tokens+=r.outputTokens;
    if(r.firstMs-r.startMs<=ttft && (r.outputTokens===1||(r.lastMs-r.firstMs)/(r.outputTokens-1)<=tpot))goodTokens+=r.outputTokens;
  }
  const seconds=meta.windowMs/1000;
  return {scenario:s.scenario,requests:s.n,failed:s.failed,passing:s.passing,goodTokens,
    windowSeconds:seconds,outputTokensPerSecond:tokens/seconds,ttftP50:s.ttft50,tpotP50:s.tpot50,
    maxDispatchLagMs:Math.max(...rs.map(r=>Math.max(0,r.startMs-r.scheduledMs))),usdPerMillionGoodTokens:cost(seconds,goodTokens,rent)};
}
if(require.main===module){
  const [file,a,b,c]=process.argv.slice(2);
  if(!file||a===undefined||b===undefined)throw Error('Usage: node report.cjs FILE TTFT_MS TPOT_MS [USD_PER_CARD_HOUR]');
  console.log(JSON.stringify(report(JSON.parse(fs.readFileSync(file,'utf8')),Number(a),Number(b),c===undefined?null:Number(c)),null,2));
}
module.exports={report};
