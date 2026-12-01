import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/financial-risk.js';
const {returns,correlation,weightedReturns,indexFromReturns,returnRisk,concentration,stress,allocateContribution}=globalThis.CptFinancialRisk;
const near=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-9,String(a)+' != '+b);
const series=rs=>{let v=100;return [[0,v],...rs.map((r,i)=>[i+1,v*=1+r])]};
test('W65 gaps are not zero returns or multi-day returns',()=>assert.deepEqual([...returns([[0,100],[1,110],[3,80],[4,100]])].map(([d,r])=>[d,Math.round(r*100)]),[[1,10],[4,25]]));
test('W65 paired correlation and beta distinguish positive and negative',()=>{const r=Array.from({length:40},(_,i)=>i%2?.02:-.01),a=series(r);near(correlation(a,a).corr,1);near(correlation(a,a).beta,1);near(correlation(series(r.map(x=>-2*x)),a).corr,-1);near(correlation(series(r.map(x=>-2*x)),a).beta,-2)});
test('W65 constant and short histories are not correlation zero',()=>{assert.equal(correlation(series(Array(40).fill(0)),series(Array(40).fill(0))).corr,null);assert.equal(correlation(series([.1]),series([.1])).corr,null)});
test('W65 portfolio requires every weight, no reweighting or gap fill',()=>{const m=weightedReturns([{weight:.75,points:[[0,100],[1,120],[2,100],[3,100],[4,120]]},{weight:.25,points:[[0,100],[1,80],[3,80],[4,100]]}]);assert.deepEqual([...m.keys()],[1,4]);near(m.get(1),.1);near(m.get(4),.2125);assert.deepEqual(indexFromReturns(m).map(x=>x[0]),[3,4]);assert.equal(weightedReturns([{weight:.5,points:[[0,100],[1,110]]}]).size,0)});
test('W43 annual return and risk ratio share exact date boundaries',()=>{const a=series(Array.from({length:365},(_,i)=>i%2?.02:-.01)),r=returnRisk(a,365);near(r.rate,a.at(-1)[1]/100-1);near(r.coverage,1);assert.ok(r.vol>0);near(r.ratio,r.rate/r.vol)});
test('W43 missing endpoints, low coverage and constant prices',()=>{const a=series(Array(365).fill(.001));assert.equal(returnRisk(a.slice(1),365).rate,null);assert.equal(returnRisk(a.filter(([d])=>d%2===0||d===365),365).ratio,null);assert.equal(returnRisk(series(Array(365).fill(0)),365).ratio,null)});
test('W65 concentration uses actual weights',()=>{const r=concentration([50,30,20]);near(r.top,.5);near(r.hhi,.38);near(r.effective,1/.38);assert.equal(concentration([1,-1]),null)});
test('W65 stress retains cash and reconciles each shock',()=>{const r=stress([600,300],100,[-.5,-.2]);near(r.after,640);near(r.change,-360);near(r.rate,-.36);assert.equal(stress([1],0,[-1.01]),null)});

test('W46 allocate solely to underweight asset and reconcile total',()=>{const r=allocateContribution([{value:700,target:.5},{value:300,target:.5}],100);assert.deepEqual(r.rows.map(x=>x.amount),[0,100]);near(r.rows[1].after,400/1100);near(r.total,1100)});
test('W46 balanced portfolio and cash preserve target proportions',()=>{const r=allocateContribution([{value:500,target:.5},{value:300,target:.3},{value:200,target:.2}],100);assert.deepEqual(r.rows.map(x=>x.amount),[50,30,20]);near(r.rows[2].after,.2)});
test('W46 cents reconcile, zero-target excluded, ties deterministic',()=>{const r=allocateContribution([{value:0,target:.5},{value:0,target:.5},{value:0,target:0}],.03);assert.deepEqual(r.rows.map(x=>x.amount),[.02,.01,0]);near(r.rows.reduce((s,x)=>s+x.after,0),1)});
test('W46 normalize tolerated rounding but reject invalid target or amount',()=>{const rows=[{value:100,target:.5001},{value:100,target:.5}];near(allocateContribution(rows,1).rows.reduce((s,x)=>s+x.amount,0),1);assert.equal(allocateContribution([{value:1,target:.9}],1),null);assert.equal(allocateContribution(rows,Infinity),null);assert.equal(allocateContribution(rows,.001),null);assert.equal(allocateContribution([{value:-1,target:1}],1),null)});
