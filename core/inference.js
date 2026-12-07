// Decimal SI units. This module runs in a browser without a build and in Node tests.
(function (root, factory) {
  const model = factory();
  if (typeof module === 'object' && module.exports) module.exports = model;
  else root.Inference = model;
})(globalThis, function () {
  'use strict';
  const base = Object.freeze({params:70e9, layers:80, hidden:8192, kvHeads:8, dim:128,
    bytes:2, gpuBytes:80e9, bandwidth:3.35e12, peak:989e12, cards:4,
    computeUse:0.4, bandwidthUse:0.8, syncSeconds:0.000008});
  const kvPerToken = (layers=base.layers, heads=base.kvHeads, dim=base.dim, bytes=2) =>
    2 * layers * heads * dim * bytes;
  const sync = cards => cards > 1 ? 2 * base.layers * base.syncSeconds : 0;
  function memory(cards, batch, context) {
    const weights = base.params * base.bytes, kv = kvPerToken() * batch * context;
    const capacity = cards * base.gpuBytes;
    return {weights, kv, capacity, fits: weights + kv <= capacity};
  }
  // Causal QK and AV work for N(N+1)/2 pairs. Linear projections are in 2PN.
  function prefill(tokens, cards=base.cards) {
    const attention = 2 * base.layers * base.hidden * tokens * (tokens + 1);
    const compute = (2*base.params*tokens + attention)/(cards*base.peak*base.computeUse);
    const read = (base.params*base.bytes + kvPerToken()*tokens)/(cards*base.bandwidth*base.bandwidthUse);
    return Math.max(compute, read) + sync(cards);
  }
  function decode(batch, context, cards=base.cards) {
    const m = memory(cards,batch,context);
    const read = (m.weights+m.kv)/(cards*base.bandwidth*base.bandwidthUse);
    const compute = batch*(2*base.params + 4*base.layers*base.hidden*context)/(cards*base.peak*base.computeUse);
    const seconds = Math.max(read,compute) + sync(cards);
    return {memory:m, seconds, replicaTPS:batch/seconds, perGpuTPS:batch/seconds/cards};
  }
  function request(input, output, batch=1, cards=base.cards) {
    const gaps = Math.max(0,output-1);
    const step = decode(batch, input+gaps/2, cards);
    const p = prefill(input,cards), d = gaps*step.seconds;
    return {fits:memory(cards,batch,input+gaps).fits, p, d, gaps, tpot:gaps?step.seconds:null,
      latency:p+d, prefillWork:p, decodeWork:d/batch};
  }
  function pools(input,output,arrival,batch,cards=base.cards) {
    const w=request(input,output,batch,cards);
    const p=Math.max(1,Math.ceil(arrival*w.prefillWork));
    const d=w.gaps?Math.max(1,Math.ceil(arrival*w.decodeWork)):0;
    return {...w,pCards:p*cards,dCards:d*cards,cards:(p+d)*cards};
  }
  // The two cost models serve the same request shape. 'good' is the fraction of
  // completed requests meeting the SLO, uniform lengths assumed in this exercise.
  function bill({volume,priceIn,priceOut,rent,ops,util,good=0.9,input=384,output=128,batch=64,cards=base.cards}) {
    const w=request(input,output,batch,cards);
    if (!w.fits) return {fits:false};
    const seconds=w.prefillWork+w.decodeWork, hours=730;
    const capacity=hours*3600*util*good*(input+output)/seconds;
    const replicas=Math.max(1,Math.ceil(volume/capacity)), count=replicas*cards;
    const requests=volume/(input+output), api=requests*(input*priceIn+output*priceOut)/1e6;
    const self=count*rent*hours+ops;
    const blended=(input*priceIn+output*priceOut)/(input+output);
    return {fits:true,capacity,replicas,cards:count,api,self,threshold:self*1e6/blended,
      low:(replicas-1)*capacity,high:replicas*capacity,inputs:requests*input,outputs:requests*output};
  }
  function formatTokens(n) {
    const [scale,unit]=n>=1e12?[1e12,'万亿']:n>=1e8?[1e8,'亿']:n>=1e4?[1e4,'万']:[1,''];
    return Number((n/scale).toFixed(2))+' '+unit;
  }
  return Object.freeze({base,kvPerToken,memory,prefill,decode,request,pools,bill,formatTokens});
});
