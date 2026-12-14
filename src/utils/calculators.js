function ratio(a, b) {
  if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || !b) return NaN;
  let x = a;
  let y = b;
  while (y) [x, y] = [y, x % y];
  return [a / x, b / x].join(' : ');
}

export const calculators = {
  'percentage-calc': {
    inputs: { Amount: 1200, 'Percentage (%)': 15 },
    output: 'Percentage of amount', compute: (amount, rate) => amount * rate / 100,
  },
  'percentage-change': {
    inputs: { Original: 80, Current: 100 },
    output: 'Change (%)', compute: (before, after) => (after - before) / before * 100,
  },
  'ratio-calc': {
    inputs: { 'First integer': 1920, 'Second integer': 1080 },
    output: 'Simplified ratio', compute: ratio,
  },
  'tip-calculator': {
    inputs: { Bill: 850, 'Tip (%)': 10, People: 2 },
    output: 'Total per person with tip',
    compute: (bill, tip, people) => Number.isSafeInteger(people) ? bill * (1 + tip / 100) / people : NaN,
  },
  'unit-price-comparison': {
    inputs: { 'Price A': 90, 'Quantity A': 3, 'Price B': 140, 'Quantity B': 5 },
    output: 'Unit price A minus unit price B',
    hint: 'Use the same units. A negative difference means A costs less.',
    compute: (a, unitsA, b, unitsB) => a / unitsA - b / unitsB,
  },
  'profit-margin-calc': {
    inputs: { Revenue: 100, Cost: 60 },
    output: 'Profit margin (%)', compute: (revenue, cost) => (revenue - cost) / revenue * 100,
  },
  'markup-calc': {
    inputs: { Cost: 60, 'Selling price': 100 },
    output: 'Markup (%)', compute: (cost, price) => (price - cost) / cost * 100,
  },
  'break-even-calc': {
    inputs: { 'Fixed costs': 2400, 'Price per unit': 100, 'Variable cost per unit': 60 },
    output: 'Whole units required', hint: 'Price must exceed variable cost.',
    compute: (fixed, price, cost) => price > cost ? Math.ceil(fixed / (price - cost)) : NaN,
  },
  'revenue-calc': {
    inputs: { 'Unit price': 100, 'Units sold': 24 },
    output: 'Gross revenue', compute: (price, units) => price * units,
  },
  'commission-calc': {
    inputs: { Sales: 50000, 'Commission (%)': 5 },
    output: 'Commission earned', compute: (sales, rate) => sales * rate / 100,
  },
  'hourly-annual-salary': {
    inputs: { 'Hourly pay': 50, 'Hours per week': 40, 'Paid weeks': 52 },
    output: 'Gross annual pay', compute: (pay, hours, weeks) => pay * hours * weeks,
  },
  'roi-calculator': {
    inputs: { 'Initial cost': 1000, 'Final value': 1300 },
    output: 'Return on investment (%)', compute: (cost, value) => (value - cost) / cost * 100,
  },
  'roas-calculator': {
    inputs: { 'Attributed revenue': 2200, 'Ad spend': 500 },
    output: 'Return on ad spend (×)', compute: (revenue, spend) => revenue / spend,
  },
  'conversion-rate-calc': {
    inputs: { Conversions: 35, Visitors: 1000 },
    output: 'Conversion rate (%)', compute: (conversions, visitors) => conversions / visitors * 100,
  },
  'ctr-calculator': {
    inputs: { Clicks: 250, Impressions: 10000 },
    output: 'Click-through rate (%)', compute: (clicks, impressions) => clicks / impressions * 100,
  },
  'cpm-calculator': {
    inputs: { 'Ad spend': 500, Impressions: 10000 },
    output: 'Cost per 1,000 impressions', compute: (spend, impressions) => spend / impressions * 1000,
  },
  'cpc-calculator': {
    inputs: { 'Ad spend': 500, Clicks: 250 },
    output: 'Cost per click', compute: (spend, clicks) => spend / clicks,
  },
  'freelance-rate-calc': {
    inputs: { 'Target annual income': 600000, 'Annual expenses': 60000, 'Billable hours per week': 25, 'Working weeks': 48 },
    output: 'Hourly rate before taxes',
    compute: (income, expenses, hours, weeks) => (income + expenses) / (hours * weeks),
  },
  'discount-calculator': {
    inputs: { 'Original price': 1200, 'Discount (%)': 20 },
    output: 'Discounted price', compute: (price, discount) => discount <= 100 ? price * (1 - discount / 100) : NaN,
  },
  'vat-gst-tax': {
    inputs: { 'Pre-tax price': 1000, 'Tax rate (%)': 18 },
    output: 'Total including tax', compute: (price, tax) => price * (1 + tax / 100),
  },
  'aspect-ratio-calc': {
    inputs: { Width: 1920, Height: 1080 },
    output: 'Aspect ratio', compute: (w, h) => w > 0 ? ratio(w, h) : NaN,
  },
  'simple-interest': {
    inputs: { Principal: 10000, 'Annual rate (%)': 8, Years: 5 },
    output: 'Interest earned', compute: (principal, rate, years) => principal * rate * years / 100,
  },
  'compound-interest': {
    inputs: { Principal: 10000, 'Annual rate (%)': 8, Years: 5, 'Periods per year': 12 },
    output: 'Ending balance', compute: (principal, rate, years, periods) =>
      Number.isInteger(periods) && periods > 0 ? principal * (1 + rate / (100 * periods)) ** (years * periods) : NaN,
  },
  'cagr-calculator': {
    inputs: { 'Starting value': 10000, 'Ending value': 15000, Years: 5 },
    output: 'Annual growth (%)', compute: (start, end, years) => start && years ? ((end / start) ** (1 / years) - 1) * 100 : NaN,
  },
  'rule-of-72': {
    inputs: { 'Annual growth (%)': 8 },
    output: 'Approximate years to double', compute: rate => 72 / rate,
  },
  'inflation-calculator': {
    inputs: { 'Price today': 100, 'Annual inflation (%)': 6, Years: 5 },
    output: 'Projected price', compute: (price, inflation, years) => price * (1 + inflation / 100) ** years,
  },
  'savings-goal-calc': {
    inputs: { Target: 100000, 'Already saved': 10000, Months: 12 },
    output: 'Monthly savings without interest', compute: (target, current, months) => Math.max(0, target - current) / months,
  },
  'logarithm-calc': {
    inputs: { Number: 100, Base: 10 },
    output: 'Logarithm', compute: (value, base) => base > 0 && base !== 1 ? Math.log(value) / Math.log(base) : NaN,
  },
  'modulo-calc': {
    inputs: { Dividend: 17, Divisor: 5 },
    output: 'Remainder', compute: (a, b) => a % b,
  },
};
