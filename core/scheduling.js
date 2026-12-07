(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./hardware'), require('./roofline'));
  else {
    root.LLMInfer ||= {};
    root.LLMInfer.scheduling = factory(root.LLMInfer.hardware, root.LLMInfer.roofline);
  }
})(globalThis, function (hardware, roofline) {
  'use strict';

  // Independent prefill and decode pools, each rounded to whole replicas.
  function pools(input, output, arrival, batch, cards = hardware.replica.cards, profile) {
    const w = roofline.request(input, output, batch, cards, profile);
    const p = Math.max(1, Math.ceil(arrival * w.prefillWork));
    const d = w.gaps ? Math.max(1, Math.ceil(arrival * w.decodeWork)) : 0;
    return {...w, pCards: p * cards, dCards: d * cards, cards: (p + d) * cards};
  }

  // A slot produces one token per step. In a static batch slots free together.
  // Continuous batching assigns the next waiting request to the first free slot.
  function simulateBatching(requests, slots, mode) {
    if (!Number.isSafeInteger(slots) || slots < 1 || !['static', 'continuous'].includes(mode))
      throw new RangeError('Invalid slot count or policy');
    const queue = requests.slice().sort((a, b) => a.arr - b.arr);
    const ids = new Set();
    for (const r of queue) {
      if (typeof r.id !== 'string' || !r.id || ids.has(r.id) || !Number.isSafeInteger(r.arr) || r.arr < 0 ||
          !Number.isSafeInteger(r.out) || r.out < 1) throw new RangeError('Invalid request');
      ids.add(r.id);
    }
    const per = Object.create(null);
    let steps = 0;
    if (mode === 'static') {
      for (let i = 0; i < queue.length;) {
        const start = Math.max(steps, queue[i].arr);
        let end = i + 1;
        while (end < queue.length && end - i < slots && queue[end].arr <= start) end++;
        const batch = queue.slice(i, end);
        steps = start + batch.reduce((max, r) => Math.max(max, r.out), 0);
        for (const r of batch) per[r.id] = {start, finish: steps};
        i = end;
      }
    } else {
      const free = Array(Math.min(slots, queue.length)).fill(0);
      for (const r of queue) {
        let slot = 0;
        for (let i = 1; i < free.length; i++) if (free[i] < free[slot]) slot = i;
        const start = Math.max(free[slot], r.arr), finish = start + r.out;
        per[r.id] = {start, finish};
        free[slot] = finish;
        steps = Math.max(steps, finish);
      }
    }
    const tokens = queue.reduce((sum, r) => sum + r.out, 0);
    const elapsed = queue.reduce((sum, r) => sum + per[r.id].finish - r.arr, 0);
    return {per, steps, utilization: steps ? tokens / (steps * slots) : 0,
      meanLatency: queue.length ? elapsed / queue.length : null};
  }
  return Object.freeze({pools, simulateBatching});
});
