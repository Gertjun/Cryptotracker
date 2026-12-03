import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,validateFixture} from './benchmarks/fixture.mjs';

for(const [n,coins] of [[40,4],[600,8]]){
  test('WP8.8: synthetische administratie '+n+' records is vooraf geldig en gefinancierd',()=>{
    const input=fixture(n,coins);
    assert.equal(input.data.txs.length,n);
    assert.equal(new Set(input.data.txs.filter(t=>t.coinId).map(t=>t.coinId)).size,coins);
    assert.ok(input.data.txs.some(t=>t.type==='sell'));
    assert.equal(validateFixture(input),input);
    assert.deepEqual(fixture(n,coins),input);
  });
}
test('WP8.8: fixturepoort weigert verkoopkosten groter dan opbrengst',()=>{
  const input=fixture(600,8);
  const sell=input.data.txs.find(t=>t.id==='perf-45');
  assert.equal(sell.type,'sell');
  sell.fee=sell.qty*sell.price+1;
  assert.throws(()=>validateFixture(input),/verkoopkosten/);
});
