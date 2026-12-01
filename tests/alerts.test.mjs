import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/financial-alerts.js';
import '../js/financial-validation.js';
const A=globalThis.CptFinancialAlerts,V=globalThis.CptFinancialValidation;
test('W8 position return uses remaining FIFO cost and fresh quote',()=>{
  const p={qty:2,cost:100,value:150,quoteStatus:'observed',incomplete:false};
  assert.equal(A.positionPct(p),50);assert.equal(A.positionPct({...p,value:80}),-20);
  for(const bad of [{cost:0},{qty:0},{quoteStatus:'stale'},{incomplete:true},{value:null}])assert.equal(A.positionPct({...p,...bad}),null);
});
test('W28 market movement requires current observed quote',()=>{
  assert.equal(A.movementPct({change:-10,quoteStatus:'observed'}),-10);
  assert.equal(A.movementPct({change:10,quoteStatus:'stale'}),null);
  assert.equal(A.movementPct({change:null,quoteStatus:'observed'}),null);
});
test('W16 value and 24h change fail closed on missing basis or flows',()=>{
  const p={value:5000,missing:false,incomplete:false,stale:false,cashKnown:true};
  assert.equal(A.portfolioValue(p),5000);
  for(const bad of [{missing:true},{incomplete:true},{stale:true},{cashKnown:false}])assert.equal(A.portfolioValue({...p,...bad}),null);
  const c={opening:100,closing:95,complete:true,unchanged:true};
  assert.equal(A.portfolioChange(c),-5);assert.equal(A.portfolioChange({...c,unchanged:false}),null);assert.equal(A.portfolioChange({...c,complete:false}),null);
});
test('alerts trigger at inclusive thresholds, never on null or invalid direction',()=>{
  assert.equal(A.reached(50,50,'above'),true);assert.equal(A.reached(-20,-20,'below'),true);assert.equal(A.reached(null,0,'below'),false);assert.equal(A.reached(0,0,'invalid'),false);
});
test('legacy alerts and explicitly typed alerts share validation',()=>{
  const legacy={id:'a',coinId:'bitcoin',price:100,dir:'above'};
  const typed={id:'b',kind:'position',coinId:'bitcoin',pf:'main',dir:'below',threshold:-20};
  assert.equal(V.backupValidationError({v:2,txs:[],alerts:[legacy,typed]}),null);
  for(const bad of [{threshold:-101},{pf:undefined},{kind:'other'},{dir:'other'},{threshold:NaN}])assert.equal(V.backupValidationError({v:2,txs:[],alerts:[{...typed,...bad}]}),'alerts');
  assert.equal(V.validAlert({kind:'portfolio-value',pf:'main',dir:'above',threshold:5000}),true);
});

test('new alerts cannot enter a v1 payload',()=>{const a={id:'a',kind:'movement',coinId:'bitcoin',dir:'above',threshold:5};assert.equal(V.backupValidationError({v:1,txs:[],alerts:[a]}),'alerts');assert.equal(V.backupValidationError({v:2,txs:[],alerts:[a]}),null)});
