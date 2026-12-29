'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {monthlyComparison} = require('./monthly-comparison.cjs');
function fixture(dates=[202511,202610,202611]) {
  const data = [[3352,11770,2528],[4488,13356,2536],[3680,10990,2091]];
  return new Map(dates.map((ym,i) => [ym,new Map(['seoul','gyeonggi','incheon'].map((region,j) => [region,Array(data[i][j])]))]));
}
test('matches November public tables, including direct trades', () => {
  const input = fixture();
  input.set(202612,input.get(202511));
  const report = monthlyComparison(input, 20261228);
  assert.equal(report.id,'volume-202611');
  assert.deepEqual(report.comparisons[0].mom,{delta:-808,percent:-18});
  assert.deepEqual(report.comparisons[0].yoy,{delta:328,percent:9.8});
  assert.equal(report.comparisons[0].opposite,true);
  assert.equal(report.comparisons[1].opposite,false);
  assert.equal(report.comparisons[3].yoy.delta,-889);
  assert.equal(report.comparisons[3].current,16761);
  assert.equal(monthlyComparison(input,20261229).id,report.id);
});
test('rollover at each end of January', () => {
  for (const [latest,dates] of [[20270101,[202512,202611,202612]],[20270201,[202601,202612,202701]]])
    assert.deepEqual(monthlyComparison(fixture(dates),latest).periods,dates);
});
test('suppress incomplete comparison and impossible dates', () => {
  const input=fixture();
  assert.equal(monthlyComparison(input,20261232),null);
  input.get(202511).set('seoul',[]);
  assert.equal(monthlyComparison(input,20261228),null);
  input.delete(202511);
  assert.equal(monthlyComparison(input,20261228),null);
});
