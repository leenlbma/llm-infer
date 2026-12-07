(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./models'), require('./hardware'));
  else {
    root.LLMInfer ||= {};
    root.LLMInfer.memory = factory(root.LLMInfer.models, root.LLMInfer.hardware);
  }
})(globalThis, function (models, hardware) {
  'use strict';

  function kvPerToken(model = models.defaultModel, kvBytes = models.bf16Bytes) {
    if (model.mlaElements) return model.layers * model.mlaElements * kvBytes;
    if (!model.kvHeads || !model.headDim) throw new RangeError('KV dimensions unavailable for this model');
    return 2 * model.layers * model.kvHeads * model.headDim * kvBytes;
  }
  function footprint(batch, context, model = models.defaultModel,
                     weightBytes = models.bf16Bytes, kvBytes = models.bf16Bytes) {
    return {weights: model.params * weightBytes, kv: kvPerToken(model, kvBytes) * batch * context};
  }
  function memory(cards, batch, context, {model, gpu = hardware.gpus.h100, weightBytes, kvBytes} = {}) {
    const {weights, kv} = footprint(batch, context, model, weightBytes, kvBytes);
    const capacity = cards * gpu.memoryBytes;
    return {weights, kv, capacity, fits: weights + kv <= capacity};
  }
  return Object.freeze({kvPerToken, footprint, memory});
});
