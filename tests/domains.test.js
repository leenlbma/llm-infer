const test = require('node:test');
const assert = require('node:assert/strict');
const {presets} = require('../core/models');
const {gpus} = require('../core/hardware');
const {kvPerToken, footprint} = require('../core/memory');
const {tensorCommunication, pipeline} = require('../core/parallelism');
const {simulateBatching} = require('../core/scheduling');

test('overview and KV chapter use the same SI units and distinguish GQA, MHA and MLA', () => {
  assert.equal(gpus.h100.memoryBytes, 80e9);
  assert.equal(gpus.h100.peak / gpus.h100.bandwidth, 989 / 3.35);
  assert.deepEqual(footprint(4, 2048, presets['70b'], 1, 2), {weights: 70e9, kv: 327680 * 4 * 2048});
  assert.equal(kvPerToken(presets['70b-mha']), 8 * kvPerToken(presets['70b']));
  assert.equal(kvPerToken(presets['deepseek-v2'], 1), 60 * 576);
  assert.throws(() => kvPerToken(presets.v3), /KV dimensions/);
});

test('TP1 is communication-free, TP8 uses ring bytes per rank, pipeline uses forward steps', () => {
  assert.deepEqual(tensorCommunication(1, presets['70b'], 10, 2), {count: 0, bytesPerCard: 0});
  assert.deepEqual(tensorCommunication(8, presets['70b'], 10, 2),
    {count: 160, bytesPerCard: 160 * 10 * 8192 * 2 * 14 / 8});
  assert.deepEqual(pipeline(8, 64), {steps: 71, bubbleFraction: 7 / 71});
  assert.equal(pipeline(1, 4).bubbleFraction, 0);
});

test('continuous batching reuses a freed slot while a static batch waits for its slowest request', () => {
  const reqs = [{id:'C', arr:2, out:1}, {id:'A', arr:0, out:5}, {id:'B', arr:0, out:1}];
  const a = simulateBatching(reqs, 2, 'static'), b = simulateBatching(reqs, 2, 'continuous');
  assert.deepEqual(a.per.C, {start:5, finish:6});
  assert.deepEqual(b.per.C, {start:2, finish:3});
  assert.deepEqual([a.steps, b.steps], [6, 5]);
  assert.deepEqual([a.utilization, b.utilization], [7 / 12, 7 / 10]);
  assert.deepEqual([a.meanLatency, b.meanLatency], [14 / 3, 7 / 3]);
  assert.equal(reqs[0].id, 'C');
});

test('batch scheduler handles an empty queue, idle arrivals and invalid input', () => {
  for (const policy of ['static', 'continuous']) {
    assert.equal(simulateBatching([], 4, policy).meanLatency, null);
    assert.deepEqual(simulateBatching([{id:'x', arr:8, out:3}], 1, policy).per.x, {start:8, finish:11});
    assert.throws(() => simulateBatching([], 0, policy), RangeError);
    assert.throws(() => simulateBatching([{id:'a',arr:0,out:0}], 4, policy), RangeError);
  }
});

test('per-million output bill separates successful work, idle time and missed SLOs', () => {
  const {outputCost} = require('../core/economics');
  const r = outputCost(4, 4.5, 1000, 0.5, 0.8);
  assert.equal(r.raw, 5);
  assert.equal(r.effective, 12.5);
  assert.equal(r.good + r.idle + r.missed, 1);
  assert.equal(r.effective * r.good, r.raw);
});
