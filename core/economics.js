(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./hardware'), require('./roofline'));
  else {
    root.LLMInfer ||= {};
    root.LLMInfer.economics = factory(root.LLMInfer.hardware, root.LLMInfer.roofline);
  }
})(globalThis, function (hardware, roofline) {
  'use strict';

  // GPU rental per million output tokens, Decode only. Utilization and attainment are fractions.
  function outputCost(cards, rent, replicaTPS, utilization, attainment) {
    const raw = cards * rent / (3600 * replicaTPS) * 1e6;
    return {raw, effective: raw / utilization / attainment,
      good: utilization * attainment, idle: (1 - utilization) * attainment, missed: 1 - attainment};
  }

  // Both bills serve the same request shape. 'good' is the SLO attainment fraction.
  function bill({volume, priceIn, priceOut, rent, ops, util, good = 0.9, input = 384,
                 output = 128, batch = 64, cards = hardware.replica.cards}) {
    const w = roofline.request(input, output, batch, cards);
    if (!w.fits) return {fits: false};
    const seconds = w.prefillWork + w.decodeWork, hours = 730;
    const capacity = hours * 3600 * util * good * (input + output) / seconds;
    const replicas = Math.max(1, Math.ceil(volume / capacity)), count = replicas * cards;
    const requests = volume / (input + output), api = requests * (input * priceIn + output * priceOut) / 1e6;
    const self = count * rent * hours + ops;
    const blended = (input * priceIn + output * priceOut) / (input + output);
    return {fits: true, capacity, replicas, cards: count, api, self, threshold: self * 1e6 / blended,
      low: (replicas - 1) * capacity, high: replicas * capacity, inputs: requests * input, outputs: requests * output};
  }
  // Rental for a continuously provisioned fleet under steady load, before SLO filtering.
  function rentalBudget(cards, rent, qps, output) {
    const hourly = cards * rent;
    return {hourly, monthly: 730 * hourly, perMillionOutput: hourly * 1e6 / (3600 * qps * output)};
  }
  function formatTokens(n) {
    const [scale, unit] = n >= 1e12 ? [1e12, '万亿'] : n >= 1e8 ? [1e8, '亿'] :
      n >= 1e4 ? [1e4, '万'] : [1, ''];
    return Number((n / scale).toFixed(2)) + ' ' + unit;
  }
  return Object.freeze({bill, outputCost, rentalBudget, formatTokens});
});
