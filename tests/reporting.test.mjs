import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/financial-reporting.js';
const {periodSummary,holdingAge,portfolioAge,stakingSummary}=globalThis.CptFinancialReporting;
const DAY=864e5;
const base={start:100,end:200,opening:{value:1000,status:'observed'},closing:{value:1300,status:'observed'},flows:[{ts:100,amount:200},{ts:200,amount:900}],rows:[{ts:100,fee:2},{ts:200,fee:9}],cashBasisKnown:true};
test('W66 half-open period reconciles result and fees without double counting',()=>{
  const r=periodSummary(base);assert.equal(r.result,100);assert.equal(r.net,200);assert.equal(r.fees,2);assert.equal(r.count,1);
});
test('W66 missing historical valuation or cash basis is not zero',()=>{
  assert.equal(periodSummary({...base,closing:{value:null,status:'unknown'}}).result,null);
  assert.equal(periodSummary({...base,cashBasisKnown:false}).result,null);
  assert.equal(periodSummary({...base,flows:null}).result,null);
});
test('W66 estimated value remains labeled',()=>{
  assert.equal(periodSummary({...base,opening:{value:1000,status:'estimated'}}).quality,'estimated');
});
test('W66 network fees separately identified',()=>{
  const r=periodSummary({...base,rows:[{ts:150,type:'transfer',fee:0,feeQty:.1}]});
  assert.equal(r.networkFees,1);assert.equal(r.fees,0);
});
test('W22 only remaining lots contribute; age and old share quantity-weighted',()=>{
  const r=holdingAge([{remaining:1,tx:{ts:0}},{remaining:3,tx:{ts:300*DAY}},{remaining:0,tx:{ts:1}}],{now:400*DAY,txTime:t=>t.ts,anniversary:t=>t+365*DAY});
  assert.equal(r.days,175);assert.equal(r.oldShare,.25);assert.equal(r.qty,4);
});
test('W22 incomplete FIFO and future lots reject age',()=>{
  const opts={now:400*DAY,txTime:t=>t.ts,anniversary:t=>t+365*DAY};
  assert.equal(holdingAge([{remaining:1,tx:{ts:0}}],{...opts,incomplete:true}),null);
  assert.equal(holdingAge([{remaining:1,tx:{ts:401*DAY}}],opts),null);
  assert.equal(holdingAge([],opts),null);
});
test('W22 portfolio uses EUR value weights, requires observed values',()=>{
  const rows=[{value:100,status:'observed',age:{days:100,oldShare:0}},{value:300,status:'observed',age:{days:400,oldShare:1}}];
  assert.deepEqual(portfolioAge(rows),{days:325,oldShare:.75});
  assert.equal(portfolioAge([{...rows[0],status:'stale'},rows[1]]),null);
});
test('W4 only explicitly classified staking counts and missing EUR is unknown',()=>{
  const rows=[{type:'receive',classification:'airdrop',qty:1},{type:'receive',classification:'staking',coinId:'btc',year:2026,qty:2,price:null}];
  const r=stakingSummary(rows);assert.equal(r.length,1);assert.equal(r[0].qty,2);assert.equal(r[0].value,null);
});
test('W4 grouping by year and asset and estimated pricing',()=>{
  const row={type:'receive',classification:'staking',coinId:'btc',year:2026,qty:2,price:10,status:'observed'};
  const r=stakingSummary([row,{...row,qty:1,status:'estimated'},{...row,year:2025}]);
  assert.equal(r.length,2);assert.equal(r[0].value,30);assert.equal(r[0].quality,'estimated');
  assert.equal(r[1].value,20);assert.equal(r[1].quality,'observed');
});
