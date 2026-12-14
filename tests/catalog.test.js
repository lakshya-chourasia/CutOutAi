import test from 'node:test';
import assert from 'node:assert/strict';
import { TOOLS, TOOL_MAP } from '../src/data/toolsCatalog.js';
import { companions } from '../src/data/companions.js';
import { calculators } from '../src/utils/calculators.js';

test('every route has a distinct, reachable companion', () => {
  assert.equal(Object.keys(companions).length, TOOLS.length);
  for (const tool of TOOLS) {
    assert.ok(TOOL_MAP[companions[tool.id]], tool.id);
    assert.notEqual(companions[tool.id], tool.id);
    if (tool.engine === 'biz-calc') assert.ok(calculators[tool.id], tool.id);
  }
});

const cases = {
  'percentage-calc': 180, 'percentage-change': 25, 'ratio-calc': '16 : 9',
  'tip-calculator': 467.5, 'unit-price-comparison': 2,
  'profit-margin-calc': 40, 'markup-calc': 200/3, 'break-even-calc': 60,
  'revenue-calc': 2400, 'commission-calc': 2500, 'hourly-annual-salary': 104000,
  'roi-calculator': 30, 'roas-calculator': 4.4, 'conversion-rate-calc': 3.5,
  'ctr-calculator': 2.5, 'cpm-calculator': 50, 'cpc-calculator': 2,
  'freelance-rate-calc': 550, 'discount-calculator': 960, 'vat-gst-tax': 1180,
  'aspect-ratio-calc': '16 : 9', 'simple-interest': 4000, 'compound-interest': 14898.457083,
  'cagr-calculator': 8.44717712, 'rule-of-72': 9, 'inflation-calculator': 133.82255776,
  'savings-goal-calc': 7500, 'logarithm-calc': 2, 'modulo-calc': 2,
};
for (const [id, config] of Object.entries(calculators)) {
  test(id, () => {
    assert.ok(TOOL_MAP[id]);
    const result = config.compute(...Object.values(config.inputs));
    if (typeof result === 'string') assert.equal(result, cases[id]);
    else assert.ok(Math.abs(result - cases[id]) < 0.00001, String(result));
  });
}

test('invalid denominators and unattainable break-even are rejected', () => {
  assert.ok(!Number.isFinite(calculators['percentage-change'].compute(0, 10)));
  assert.ok(Number.isNaN(calculators['break-even-calc'].compute(500, 1, 2)));
  assert.ok(Number.isNaN(calculators['ratio-calc'].compute(0, 0)));
});
