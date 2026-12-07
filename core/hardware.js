(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.LLMInfer ||= {};
    root.LLMInfer.hardware = factory();
  }
})(globalThis, function () {
  'use strict';

  // Decimal bytes, bytes/s and dense BF16 FLOP/s. SXM dense BF16 peak (without structured sparsity).
  const gpus = Object.freeze({
    h100: Object.freeze({memoryBytes: 80e9, bandwidth: 3.35e12, peak: 989e12}),
    h200: Object.freeze({memoryBytes: 141e9, bandwidth: 4.8e12, peak: 989e12}),
    b200: Object.freeze({memoryBytes: 192e9, bandwidth: 8e12}),
    mi300x: Object.freeze({memoryBytes: 192e9, bandwidth: 5.3e12})
  });
  // Teaching assumptions. These fractions and collective latencies are not GPU specifications.
  const replica = Object.freeze({cards: 4, computeUse: 0.4, bandwidthUse: 0.8});
  const links = Object.freeze({
    nvlink: Object.freeze({bandwidth: 450e9, syncSeconds: 8e-6}),
    infiniband: Object.freeze({bandwidth: 50e9, syncSeconds: 15e-6})
  });
  return Object.freeze({gpus, replica, links});
});
