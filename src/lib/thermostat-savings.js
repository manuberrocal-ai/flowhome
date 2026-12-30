// USD scenario for the controllable portion of a 12-month heating and cooling bill.
// Keep money in cents and percentages in basis points until the final division.
export const example = { spend: 1200, percent: 8, installed: 240, rebate: 0 };

function hundredths(value, max) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > max) return null;
  const rounded = Math.round(value * 100);
  return rounded / 100 === value ? rounded : null;
}

export function thermostatSavings({ spend, percent, installed, rebate } = {}) {
  const annualCost = hundredths(spend, 1_000_000);
  const reduction = hundredths(percent, 100);
  const quote = hundredths(installed, 1_000_000);
  const credit = hundredths(rebate, 1_000_000);
  if (annualCost === null || reduction === null || quote === null || credit === null) return {status:'invalid'};
  if (credit > quote) return {status:'rebate'};
  const outlay = quote - credit;
  const savings = annualCost * reduction;
  return {
    status: 'ok',
    upfront: outlay / 100,
    annual: savings / 1_000_000,
    net: (3 * savings - outlay * 10_000) / 1_000_000,
    ceiling: Math.floor(3 * savings / 10_000) / 100,
    months: outlay === 0 ? 0 : savings === 0 ? null : Math.ceil(outlay * 120_000 / savings),
  };
}

const usd = new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD'});
const money = value => value > 0 && value < 0.005 ? 'under $0.01' : usd.format(value);

export function describeScenario(input) {
  const result = thermostatSavings(input);
  if (result.status !== 'ok') return null;
  const {upfront, annual, months, net} = result;
  return {
    upfront: money(upfront),
    savings: money(annual),
    time: months === 0 ? 'No upfront cost' : months === null ? 'No payback'
      : months > 1200 ? 'Over 100 years' : months.toLocaleString('en-US') + (months === 1 ? ' month' : ' months'),
    outcome: net === 0 ? 'Break-even after 3 years.' : net > 0
      ? 'Ahead by ' + money(net) + ' after 3 years.'
      : 'Still ' + money(-net) + ' to recover after 3 years.',
    coverage: upfront === 0 ? 0 : Math.min(100, 300 * annual / upfront),
    guidance: annual === 0 ? 'There’s no energy saving in this scenario. Keep your current thermostat if saving money is your only goal.'
      : net < 0 ? 'For a 3-year payback, keep your total after rebates at or below ' + usd.format(result.ceiling) + '.'
      : 'Check the wiring and confirm any rebate before you order.',
  };
}
