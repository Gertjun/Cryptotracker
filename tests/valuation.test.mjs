import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const part=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i);assert.ok(i>=0&&j>i,a);return app.slice(i,j)};
const source=[part('function quoteQuality(','function quoteNotice('),part('function chartValuation(','async function portfolioSeries('),part('function portfolio(){','/* ---------- koersen ---------- */'),part('function snapshot(','// bedragen in de staafdiagrammen'),part('function btcAt(','function money(')].join('\n');
const DAY=864e5,now=1800000000000;
function setup({coins=[],prices={},hist={},chartCache={},estimate=()=>null,unit='EUR',txs=[],fx={btcEur:80000,ts:now}}={}){
 const Date={now:()=>now},data={hist},lastAtOrBefore=(a,t)=>a.findLastIndex(p=>p[0]<=t),priceEst=estimate,coinIds=()=>coins.map(c=>c.coinId),computeCoin=id=>coins.find(c=>c.coinId===id),TX=()=>txs,hasCashTx=()=>false,txTime=t=>t.ts,cashEffect=()=>[0,0],unitNow=()=>unit;
 return Function('DAY','Date','data','prices','chartCache','lastAtOrBefore','priceEst','coinIds','computeCoin','TX','hasCashTx','txTime','cashEffect','unitNow','fx',source+';return {quoteQuality,chartValuation,portfolio,snapshot,K,chU}')(DAY,Date,data,prices,chartCache,lastAtOrBefore,priceEst,coinIds,computeCoin,TX,hasCashTx,txTime,cashEffect,unitNow,fx);
}
const a={coinId:'a',qty:10,cost:1000,value:1200,ch24:5,realized:0,quote:{status:'observed'}},b={coinId:'b',qty:5,cost:1000,value:null,ch24:null,realized:0,quote:{status:'unknown'}};
test('F01 incomplete current valuation',()=>{const p=setup({coins:[a,b]}).portfolio();assert.equal(p.value,1200);assert.equal(p.unreal,null);assert.equal(p.unrealPct,null);assert.equal(p.ch24,null)});
test('F02 complete current valuation',()=>{const p=setup({coins:[a,{...b,value:1200,ch24:0,quote:{status:'observed'}}]}).portfolio();assert.equal(p.unreal,400);assert.equal(p.unrealPct,20)});
test('F08 historical estimate never uses current quote',()=>{const q=setup({prices:{a:{price:200,ts:now}},estimate:()=>100}).chartValuation('a',now-DAY,now);assert.equal(q.price,100);assert.equal(q.status,'estimated')});
test('F09 missing historical BTC is not a neutral conversion',()=>assert.ok(Number.isNaN(setup({unit:'BTC'}).K(now-DAY))));
test('F10 BTC return 50 percent',()=>{const t=now-DAY;const api=setup({unit:'BTC',hist:{bitcoin:{[Math.floor(t/DAY)]:[t,40000]}}});assert.equal(api.K(t),2);assert.equal((3000/(1000*api.K(t))-1)*100,50)});
test('F11 stale and omitted quotes',()=>{const {quoteQuality:q}=setup();assert.equal(q({price:100,ts:now-900000}).status,'stale');assert.equal(q({price:100,ts:now,unavailable:true}).status,'stale');assert.equal(q({price:100,ts:now}).status,'observed');assert.equal(q({price:0}).status,'unknown')});
test('F16 historical snapshot equals chart valuation',()=>{const t=now-DAY,api=setup({hist:{a:{[Math.floor(t/DAY)]:[t,120]}}});assert.equal(api.snapshot(t,{a:[[t,10,1000,0]]},now).crypto,10*api.chartValuation('a',t,now).price)});
test('unknown historical value does not become zero or cost',()=>{const o=setup().snapshot(now-DAY,{a:[[now-DAY,1,100,0]]},now);assert.ok(Number.isNaN(o.total));assert.deepEqual(o.unknown,['A'])});
test('future observation not treated as observed',()=>{const t=now-DAY;assert.equal(setup({chartCache:{'a|7':{pts:[[t+1000,200]]}}}).chartValuation('a',t,now).status,'unknown')});
test('incomplete daily reference suppresses total daily result',()=>assert.equal(setup({coins:[{...a,ch24:null}]}).portfolio().ch24,null));
