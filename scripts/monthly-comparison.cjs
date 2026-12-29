'use strict';
// Use the same merged transaction rows as buildReports. No extra API calls.
// Emit one revision per contract month. Do not create daily duplicate URLs.
const regions = ['seoul', 'gyeonggi', 'incheon'];
function previous(ym) {
  return ym % 100 === 1 ? ym - 89 : ym - 1;
}
function change(current, base) {
  const delta = current - base;
  return {delta, percent: Number((delta * 100 / base).toFixed(1))};
}
function monthlyComparison(months, latestContract) {
  if (!Number.isInteger(latestContract) || latestContract < 20230101 || latestContract > 20991231) return null;
  const d = new Date(Date.UTC(Math.floor(latestContract/10000), Math.floor(latestContract/100)%100-1, latestContract%100));
  if (d.toISOString().slice(0,10).replaceAll('-', '') !== String(latestContract)) return null;
  // Last observed month may be partial. Older reports remain subject to corrections.
  const target = previous(Math.floor(latestContract / 100));
  const periods = [target - 100, previous(target), target];
  const counts = regions.map(region => periods.map(ym => months.get(ym)?.get(region)?.length));
  if (!counts.flat().every(n => Number.isSafeInteger(n) && n > 0)) return null;
  counts.push(periods.map((_, i) => counts.reduce((sum, row) => sum + row[i], 0)));
  const comparisons = [...regions, 'all'].map((region,i) => {
    const [yearAgo, prior, current] = counts[i];
    const mom = change(current, prior), yoy = change(current, yearAgo);
    return {region, yearAgo, prior, current, mom, yoy,
      opposite: Math.sign(mom.delta) * Math.sign(yoy.delta) === -1};
  });
  return {id: 'volume-' + target, latestContract, periods, includeDirect: true,
    sources: periods.map(ym => '/market-month-' + ym + '.html'), comparisons};
}
module.exports = {monthlyComparison};
