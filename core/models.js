(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.LLMInfer ||= {};
    root.LLMInfer.models = factory();
  }
})(globalThis, function () {
  'use strict';

  // Rounded parameter counts used in the handbook. The MHA variant is hypothetical.
  const dense = (params, layers, kvHeads, headDim, hidden) =>
    Object.freeze({params, layers, kvHeads, headDim, hidden});
  const presets = Object.freeze({
    '8b': dense(8e9, 32, 8, 128, 4096),
    '70b': dense(70e9, 80, 8, 128, 8192),
    '405b': dense(405e9, 126, 8, 128, 16384),
    '70b-mha': dense(70e9, 80, 64, 128, 8192),
    'deepseek-v2': Object.freeze({params: 236e9, layers: 60, mlaElements: 576}),
    'v3': Object.freeze({params: 671e9, activeParams: 37e9, layers: 61, hidden: 7168})
  });
  return Object.freeze({presets, defaultModel: presets['70b'], bf16Bytes: 2});
});
