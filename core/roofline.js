(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./models'), require('./hardware'), require('./memory'), require('./parallelism'));
  else {
    root.LLMInfer ||= {};
    root.LLMInfer.roofline = factory(root.LLMInfer.models, root.LLMInfer.hardware, root.LLMInfer.memory, root.LLMInfer.parallelism);
  }
})(globalThis, function (models, hardware, memory, parallelism) {
  'use strict';

  const baseline = Object.freeze({model: models.defaultModel, gpu: hardware.gpus.h100, weightBytes: 2, kvBytes: 2});
  const replica = hardware.replica;

  function stepTime(flops, bytes, cards, {gpu, model, weightBytes, kvBytes}) {
    if (!gpu.peak || !model.hidden || model.activeParams || weightBytes !== 2 || kvBytes !== 2)
      throw new RangeError("No dense BF16 timing profile for this configuration");
    const compute = flops / (cards * gpu.peak * replica.computeUse);
    const read = bytes / (cards * gpu.bandwidth * replica.bandwidthUse);
    const sync = parallelism.collectiveCount(cards, model.layers) * hardware.links.nvlink.syncSeconds;
    return Math.max(compute, read) + sync;
  }
  // Causal QK and AV work for N(N+1)/2 pairs, plus linear projections.
  function prefill(tokens, cards = replica.cards, profile = baseline) {
    const {model, weightBytes, kvBytes} = profile;
    const {weights, kv} = memory.footprint(1, tokens, model, weightBytes, kvBytes);
    const attention = 2 * model.layers * model.hidden * tokens * (tokens + 1);
    return stepTime(2 * model.params * tokens + attention, weights + kv, cards, profile);
  }
  function decode(batch, context, cards = replica.cards, profile = baseline) {
    const {model} = profile;
    const m = memory.memory(cards, batch, context, profile);
    const flops = batch * (2 * model.params + 4 * model.layers * model.hidden * context);
    const seconds = stepTime(flops, m.weights + m.kv, cards, profile);
    return {memory: m, seconds, replicaTPS: batch / seconds, perGpuTPS: batch / seconds / cards};
  }
  function request(input, output, batch = 1, cards = replica.cards, profile = baseline) {
    const gaps = Math.max(0, output - 1);
    const step = decode(batch, input + gaps / 2, cards, profile);
    const p = prefill(input, cards, profile), d = gaps * step.seconds;
    return {fits: memory.memory(cards, batch, input + gaps, profile).fits, p, d, gaps,
      tpot: gaps ? step.seconds : null, latency: p + d, prefillWork: p, decodeWork: d / batch};
  }
  return Object.freeze({prefill, decode, request});
});
