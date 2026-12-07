(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.LLMInfer ||= {};
    root.LLMInfer.parallelism = factory();
  }
})(globalThis, function () {
  'use strict';

  // Two all-reduces per layer in the tensor-parallel layout used by the tutorial.
  function collectiveCount(cards, layers) {
    return cards === 1 ? 0 : 2 * layers;
  }
  function tensorCommunication(cards, model, tokens, activationBytes) {
    const count = collectiveCount(cards, model.layers);
    const perCollective = tokens * model.hidden * activationBytes;
    const bytesPerCard = count * perCollective * (2 * (cards - 1) / cards);
    return {count, bytesPerCard};
  }
  // Forward-only pipeline, equal stage times.
  function pipeline(stages, microbatches) {
    const steps = microbatches + stages - 1;
    return {steps, bubbleFraction: (stages - 1) / steps};
  }
  return Object.freeze({collectiveCount, tensorCommunication, pipeline});
});
