(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./models'), require('./hardware'), require('./memory'), require('./parallelism'));
  else {
    root.LLMInfer ||= {};
    root.LLMInfer.roofline = factory(root.LLMInfer.models, root.LLMInfer.hardware, root.LLMInfer.memory, root.LLMInfer.parallelism);
  }
})(globalThis, function (models, hardware, memory, parallelism) {
  'use strict';

  const model = models.defaultModel;
  const gpu = hardware.gpus.h100;
  const replica = hardware.replica;

  function stepTime(flops, bytes, cards) {
    const compute = flops / (cards * gpu.peak * replica.computeUse);
    const read = bytes / (cards * gpu.bandwidth * replica.bandwidthUse);
    const sync = parallelism.collectiveCount(cards, model.layers) * hardware.links.nvlink.syncSeconds;
    return Math.max(compute, read) + sync;
  }
  // Causal QK and AV work for N(N+1)/2 pairs, plus linear projections.
  function prefill(tokens, cards = replica.cards) {
    const {weights, kv} = memory.footprint(1, tokens);
    const attention = 2 * model.layers * model.hidden * tokens * (tokens + 1);
    return stepTime(2 * model.params * tokens + attention, weights + kv, cards);
  }
  function decode(batch, context, cards = replica.cards) {
    const m = memory.memory(cards, batch, context);
    const flops = batch * (2 * model.params + 4 * model.layers * model.hidden * context);
    const seconds = stepTime(flops, m.weights + m.kv, cards);
    return {memory: m, seconds, replicaTPS: batch / seconds, perGpuTPS: batch / seconds / cards};
  }
  function request(input, output, batch = 1, cards = replica.cards) {
    const gaps = Math.max(0, output - 1);
    const step = decode(batch, input + gaps / 2, cards);
    const p = prefill(input, cards), d = gaps * step.seconds;
    return {fits: memory.memory(cards, batch, input + gaps).fits, p, d, gaps,
      tpot: gaps ? step.seconds : null, latency: p + d, prefillWork: p, decodeWork: d / batch};
  }
  return Object.freeze({prefill, decode, request});
});
