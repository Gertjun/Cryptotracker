import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import '../js/financial-fifo.js';
import '../js/financial-cash.js';
import '../js/financial-valuation.js';
import '../js/financial-validation.js';
const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const part=(a,b)=>{const i=app.indexOf(a),j=app.indexOf(b,i);assert.ok(i>=0&&j>i,a);return app.slice(i,j)};
const source=[part('function quoteQuality(','function quoteNotice('),part('function chartValuation(','async function portfolioSeries('),part('function portfolio(){','/* ---------- koersen ---------- */'),part('function snapshot(','// bedragen in de staafdiagrammen'),part('function btcAt(','function money(')].join('\n');
const DAY=864e5,now=1800000000000;
function setup({coins=[],prices={},hist={},chartCache={},estimate=()=>null,unit='EUR',txs=[],fx={btcEur:80000,ts:now}}={}){
 const Date={now:()=>now},data={hist},lastAtOrBefore=(a,t)=>a.findLastIndex(p=>p[0]<=t),priceEst=estimate,coinIds=()=>coins.map(c=>c.coinId),computeCoin=id=>coins.find(c=>c.coinId===id),TX=()=>txs,hasCashTx=()=>false,txTime=t=>t.ts,cashEffect=()=>[0,0],unitNow=()=>unit;
 return Function('DAY','Date','data','prices','chartCache','lastAtOrBefore','priceEst','coinIds','computeCoin','TX','hasCashTx','txTime','cashEffect','unitNow','fx','fixedCashEffect',source+';return {quoteQuality,chartValuation,portfolio,snapshot,K,chU,btcHistoryMissing}')(DAY,Date,data,prices,chartCache,lastAtOrBefore,priceEst,coinIds,computeCoin,TX,hasCashTx,txTime,cashEffect,unitNow,fx,()=>cashEffect);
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

const ledgerSource=[part('function validSaleFee(','/* ---------- brokers'),part('function coinStates(','function lastAtOrBefore('),part('function walletHistoryIssues(','function acctSummary('),part('function noCashPf(','// Een koers blijft'),part('function portfolio(){','/* ---------- koersen ---------- */')].join('\n');
const trade=(id,type,qty,price,date,pf='A',fee=0,acct='X',to='',feeQty=0)=>({id,type,qty,price,date,pf,fee,acct,to,feeQty,coinId:'x'});
const close=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-8, a+' != '+b);
function ledger(txs,{price=160,clock=Date.parse('2026-02-01')}={}){
 const D={now:()=>clock}, TX=()=>txs, txTime=t=>Date.parse(t.date), pfOf=t=>t.pf||'main', isIn=t=>['buy','receive'].includes(t.type),isOther=t=>['receive','transfer'].includes(t), isCash=t=>['deposit','withdraw'].includes(t),hasCashTx=()=>txs.some(t=>isCash(t.type)&&txTime(t)<=clock),curPf=()=> 'A';
 const txTotal=t=>t.qty*t.price+(t.type==='sell'?-1:1)*(t.fee||0);
 const api=Function('TX','data','live','isIn','K','txTime','prices','quoteQuality','chP','chU','pfOf','coinIds','hasCashTx','isOther','Date','txTotal','curPf','isCash',ledgerSource+';return {computeCoin,coinStates,portfolio,walletHistoryIssues,validSaleFee}')(TX,{txs},()=>[],isIn,()=>1,txTime,{x:{price}},q=>({price:q.price,status:'observed'}),()=>null,()=>null,pfOf,()=>['x'],hasCashTx,isOther,D,txTotal,curPf,isCash);
 return {...api,advance:t=>{clock=Date.parse(t)}};
}
function fifoCheck(api,qty,cost,real){
 const c=api.computeCoin('x'),h=api.coinStates('x').at(-1);
 close(c.qty,qty);close(c.cost,cost);close(c.realized,real);close(h[1],qty);close(h[2],cost);close(h[3],real);
}
test('F03 FIFO fees and partial sale',()=>fifoCheck(ledger([trade('a','buy',2,100,'2026-01-01','A',4),trade('b','buy',1,130,'2026-01-02','A',2),trade('c','sell',2.5,150,'2026-01-03','A',5)]),.5,66,100));
test('F04 FIFO portfolios do not consume each other',()=>fifoCheck(ledger([trade('a','buy',1,40000,'2026-01-01'),trade('b','buy',1,60000,'2026-01-02','B'),trade('c','sell',1,70000,'2026-01-03','B')]),1,40000,10000));
test('F05 oversale retains cash but suppresses return',()=>{const a=ledger([{id:'d',type:'deposit',amount:1000,date:'2026-01-01'},trade('b','buy',2,100,'2026-01-02'),trade('c','sell',3,150,'2026-01-03')]);const p=a.portfolio();close(p.cash,1250);assert.equal(p.ret,null);assert.equal(p.retPct,null);assert.ok(Number.isNaN(p.realized));assert.equal(a.coinStates('x').at(-1)[4],true)});
test('F06 transfer cost and remaining basis',()=>fifoCheck(ledger([trade('a','buy',2,100,'2026-01-01'),trade('b','transfer',1,0,'2026-01-02','A',0,'X','Y',.1)]),1.9,190,-10));
test('F07 cash and realized/unrealized reconciliation',()=>{const a=ledger([{type:'deposit',amount:1000,date:'2026-01-01'},trade('a','buy',2,100,'2026-01-02','A',4),trade('b','sell',1,150,'2026-01-03','A',2),{type:'withdraw',amount:100,fee:1,date:'2026-01-04'}]);const p=a.portfolio();close(p.cash,843);close(p.dep,900);close(p.total,1003);close(p.ret,103);close(p.realized,46);close(p.unreal,58);close(p.realized+p.unreal-1,p.ret)});
test('F12 future entries activate at timestamp',()=>{const a=ledger([trade('a','buy',1,100,'2026-01-01'),trade('b','buy',2,100,'2026-02-02')]);fifoCheck(a,1,100,0);a.advance('2026-02-02');fifoCheck(a,3,300,0)});
test('F13 timezone ordering',()=>fifoCheck(ledger([trade('a','buy',1,100,'2026-01-01T10:00:00+02:00'),trade('b','buy',1,200,'2026-01-01T09:00:00Z'),trade('c','sell',1,300,'2026-01-02')]),1,200,200));
test('F17 sale fee boundaries',()=>{const a=ledger([]);for(const [fee,ok] of [[2,true],[100,true],[110,false],[-2,false],[Infinity,false]])assert.equal(a.validSaleFee(trade('a','sell',1,100,'2026-01-01','A',fee)),ok)});
test('F17 invalid sale fee suppresses return',()=>{const a=ledger([trade('a','buy',2,50,'2026-01-01'),trade('b','sell',1,100,'2026-01-02','A',110)]);assert.equal(a.computeCoin('x').incomplete,true);assert.equal(a.portfolio().unrealPct,null);assert.equal(a.coinStates('x').at(-1)[4],true)});
test('F17 historical deficit remains after recovery',()=>{const txs=[trade('a','buy',2,100,'2026-01-01'),trade('b','sell',3,100,'2026-01-02'),trade('c','buy',2,100,'2026-01-03')];const before=JSON.stringify(txs),issues=ledger(txs).walletHistoryIssues(txs);assert.equal(issues.length,1);assert.equal(issues[0].qty,-1);assert.equal(issues[0].tx.id,'b');assert.equal(JSON.stringify(txs),before)});
test('F17 wallet transfer and portfolio isolation',()=>{const txs=[trade('a','buy',2,100,'2026-01-01'),trade('b','transfer',1,0,'2026-01-02','A',0,'X','Y',.1),trade('c','sell',.9,100,'2026-01-03','A',0,'Y')];const a=ledger(txs);assert.equal(a.walletHistoryIssues(txs).length,0);assert.equal(a.walletHistoryIssues([...txs,trade('d','sell',1,100,'2026-01-04','B')])[0].kind,'negative');assert.equal(a.walletHistoryIssues([trade('e','transfer',1,0,'2026-01-01','A',0,'X','Y',1.1)])[0].kind,'invalidTransfer')});

test('EA-02 BTC history warning covers received coins with basis or fees, not zero-cost or future entries',()=>{
 const t=now-DAY,base={type:'receive',coinId:'ethereum',qty:1,ts:t,price:0,fee:0};
 for(const [tx,expected] of [[base,false],[{...base,price:100},true],[{...base,fee:2},true],[{...base,price:100,ts:now+1},false],[{...base,type:'transfer'},false],[{...base,type:'buy',coinId:'bitcoin',price:40000},false]]){
   assert.equal(setup({unit:'BTC',txs:[tx]}).btcHistoryMissing(),expected);
 }
 assert.equal(setup({unit:'BTC',txs:[{...base,price:100}],hist:{bitcoin:{[Math.floor(t/DAY)]:[t,40000]}}}).btcHistoryMissing(),false);
 assert.equal(setup({unit:'EUR',txs:[{...base,price:100}]}).btcHistoryMissing(),false);
});

// W58: a transfer cannot move more than its own portfolio holds, even without network fees.
test('W58 transfer above portfolio holdings suppresses current and historical returns',()=>{
 for(const fee of [0,.1]){
  const txs=[trade('a','buy',1,100,'2026-01-01'),trade('b','buy',5,200,'2026-01-01','B'),trade('c','transfer',2,0,'2026-01-02','A',0,'X','Y',fee)];
  const before=JSON.stringify(txs),api=ledger(txs),c=api.computeCoin('x');
  assert.equal(c.incomplete,true);assert.ok(Number.isNaN(c.realized));assert.ok(Number.isNaN(c.sellInfo.c.pl));assert.equal(api.portfolio().unreal,null);assert.equal(api.coinStates('x').at(-1)[4],true);assert.equal(JSON.stringify(txs),before);
 }
});
test('W58 full-balance transfer without fee remains valid',()=>fifoCheck(ledger([trade('a','buy',1,100,'2026-01-01'),trade('b','transfer',1,0,'2026-01-02','A',0,'X','Y',0)]),1,100,0));

/* W58: exercise the actual mixed-portfolio cash classification, not a stub. */
function mixedCash(txs,selection,clock){
 const data={txs},curPf=()=>selection,pfOf=t=>t.pf||'main',isCash=t=>['deposit','withdraw'].includes(t),isOther=t=>['receive','transfer'].includes(t),txTime=t=>globalThis.Date.parse(t.date),Date={now:()=>clock};
 const txTotal=t=>t.qty*t.price+(t.type==='sell'?-1:1)*(t.fee||0);
 const src=part('function noCashPf(','// Een koers blijft');
 return Function('data','curPf','pfOf','isCash','isOther','txTime','Date','txTotal',src+';return {cashEffect,noCashPf}')(data,curPf,pfOf,isCash,isOther,txTime,Date,txTotal);
}
test('W58 mixed portfolios preserve independent cash and direct investment',()=>{
 const txs=[{pf:'A',type:'deposit',amount:1000,date:'2026-01-01'},trade('a','buy',2,100,'2026-01-02','A',4),trade('b','buy',1,200,'2026-01-02','B',2),trade('c','sell',.5,300,'2026-01-03','B',1)];
 const api=mixedCash(txs,'__all',Date.parse('2026-02-01'));
 const flows=txs.map(api.cashEffect);
 assert.deepEqual(flows,[[1000,1000],[-204,0],[0,202],[0,-149]]);
 close(flows.reduce((s,f)=>s+f[0],0),796);
 close(flows.reduce((s,f)=>s+f[1],0),1053);
 // Independent reference: A value 796+2*160, B value .5*160.
 close(796+2*160+.5*160-1053,143);
});
test('W58 future cash record cannot change current mixed portfolio classification',()=>{
 const buy=trade('a','buy',1,100,'2026-01-01','A',2),future={pf:'A',type:'deposit',amount:500,date:'2026-03-01'};
 assert.deepEqual(mixedCash([buy,future],'__all',Date.parse('2026-02-01')).cashEffect(buy),[0,102]);
 assert.deepEqual(mixedCash([buy,future],'__all',Date.parse('2026-04-01')).cashEffect(buy),[-102,0]);
});

test('W58 mixed monthly goal inflow includes direct trades in cashless portfolios',()=>{
 const txs=[{pf:'A',type:'deposit',amount:1000,date:'2026-01-01'},trade('a','buy',2,100,'2026-01-02','A',4),trade('b','buy',1,200,'2026-01-02','B',2),trade('c','sell',.5,300,'2026-01-03','B',1)];
 const clock=Date.parse('2026-01-31T12:00:00Z'),cash=mixedCash(txs,'__all',clock),D=class extends Date{static now(){return clock}};
 const fn=Function('TX','hasCashTx','Date','pStart','txTime','isCash','noCashPf','cashEffect','txTotal',part('function monthlyInflow(','function goalsHTML(')+';return monthlyInflow')(()=>txs,()=>true,D,()=>Date.parse('2026-01-01'),t=>Date.parse(t.date),t=>['deposit','withdraw'].includes(t),cash.noCashPf,cash.cashEffect,t=>t.qty*t.price);
 close(fn(),1053);
});

test('W61 cash opening diagnostic is portfolio-specific and ignores future cash',()=>{
 const txs=[trade('a','buy',1,100,'2026-01-01','A'),{id:'d',type:'deposit',pf:'A',amount:500,date:'2026-02-01'},trade('b','buy',1,200,'2026-01-01','B'),{id:'e',type:'deposit',pf:'B',amount:500,date:'2026-04-01'},{id:'f',type:'deposit',pf:'C',amount:500,date:'2026-01-01'},trade('c','buy',1,200,'2026-01-02','C')];
 const before=JSON.stringify(txs),fn=Function('txTime','isCash','pfOf',part('function cashOpeningIssues(','function dataIssues(')+';return cashOpeningIssues')(t=>Date.parse(t.date),t=>['deposit','withdraw'].includes(t),t=>t.pf||'main');
 assert.deepEqual(fn(txs,Date.parse('2026-03-01')).map(x=>[x.pf,x.trade.id,x.cash.id]),[['A','a','d']]);
 assert.equal(JSON.stringify(txs),before);
});

test('W62 pure FIFO preserves source records and uses identical final historical balances',()=>{
 const txs=[trade('b','sell',.5,150,'2026-01-02'),trade('a','buy',1,100,'2026-01-01')];const before=JSON.stringify(txs);
 const api=globalThis.CptFinancialFifo.reduceFifo(txs,{now:Date.parse('2026-02-01'),txTime:t=>Date.parse(t.date),pfOf:t=>t.pf,isIn:t=>t.type==='buy',K:()=>1,validSaleFee:()=>true,history:true});
 close(api.qty,.5);close(api.cost,50);close(api.realized,25);assert.deepEqual(api.states.at(-1).slice(1),[api.qty,api.cost,api.realized,false]);assert.equal(JSON.stringify(txs),before);
});

test('W62 cash basis and valuation dates are separate and preserve mixed portfolio reconciliation',()=>{
 const txs=[{pf:'A',type:'deposit',amount:1000,date:'2026-01-01'},trade('a','buy',2,100,'2026-01-02','A',4),trade('b','buy',1,200,'2026-01-02','B',2),trade('c','sell',.5,300,'2026-01-03','B',1),{pf:'B',type:'deposit',amount:500,date:'2026-03-01'}];
 const txTime=t=>Date.parse(t.date),pfOf=t=>t.pf,isCash=t=>t==='deposit'||t==='withdraw',isOther=t=>t==='receive'||t==='transfer',txTotal=t=>t.qty*t.price+(t.type==='sell'?-1:1)*(t.fee||0);
 const core=globalThis.CptFinancialCash,basis=core.createCashBasis(txs,{selection:'__all',asOf:Date.parse('2026-02-01'),txTime,pfOf,isCash});
 const effect=x=>core.cashEffect(x,{noCashPf:basis.noCashPf,txTotal,isOther});
 assert.deepEqual(core.cashAt(txs,{at:Date.parse('2026-01-02'),txTime,effect}),{cash:796,dep:1202});
 assert.deepEqual(core.cashAt(txs,{at:Date.parse('2026-02-01'),txTime,effect}),{cash:796,dep:1053});
 assert.equal(basis.noCashPf(txs[2]),true);
 const later=core.createCashBasis(txs,{selection:'__all',asOf:Date.parse('2026-04-01'),txTime,pfOf,isCash});
 assert.equal(later.noCashPf(txs[2]),false);
 assert.equal(basis.noCashPf(txs[2]),true);
});

test('W62 cash timeline reconciles with point-in-time balance, including same-day and out-of-order transactions',()=>{
 const txs=[trade('s','sell',.5,300,'2026-01-03','B',1),trade('b','buy',1,200,'2026-01-02','B',2),{pf:'A',type:'deposit',amount:1000,date:'2026-01-01'},trade('a','buy',2,100,'2026-01-02','A',4),{pf:'B',type:'deposit',amount:500,date:'2026-03-01'}];
 const txTime=t=>Date.parse(t.date),at=Date.parse('2026-02-01'),effect=mixedCash(txs,'__all',at).cashEffect,core=globalThis.CptFinancialCash;
 const timeline=core.cashTimeline(txs,{at,txTime,effect});
 for(const date of ['2025-12-31','2026-01-01','2026-01-02','2026-01-03','2026-02-01']){const ts=Date.parse(date);assert.deepEqual(timeline(ts),core.cashAt(txs,{at:ts,txTime,effect}));}
 assert.deepEqual(timeline(at),{cash:796,dep:1053});
});

test('W62 pure historical valuation is deterministic across source order and does not mutate market data',()=>{
 const ts=now-DAY,series=[[ts,120]],hist={x:{[Math.floor(ts/DAY)]:[ts,130]}},chartCache={'x|7':{pts:[[ts,110],[ts+1000,90]]}},prices={x:{price:150,ts:now}};
 const inputs={prices,hist,chartCache,priceEst:()=>99,lastAtOrBefore:(a,t)=>a.findLastIndex(p=>p[0]<=t)},before=JSON.stringify({prices,hist,chartCache,series}),core=globalThis.CptFinancialValuation;
 assert.deepEqual(core.chartValuation('x',ts,now,series,inputs),{price:110,status:'observed',ts});
 assert.deepEqual(core.chartValuation('x',now,now,series,inputs),{price:150,status:'observed',ts:now});
 assert.deepEqual(core.chartValuation('x',ts-DAY,now,series,inputs),{price:99,status:'estimated',ts:null});
 assert.equal(JSON.stringify({prices,hist,chartCache,series}),before);
});

// Differential check against the frozen phase-1 implementation, including per-sale and lot metadata.
test('W62 FIFO matches phase-1 current calculations over deterministic varied ledgers',()=>{
 const original=readFileSync(new URL('../backup/app.js.pre-W62-fifo',import.meta.url),'utf8');
 const start=original.indexOf('function computeCoin('),end=original.indexOf('/* ---------- brokers',start);
 assert.ok(start>=0&&end>start);
 const source=original.slice(start,end);
 const txTime=t=>Date.parse(t.date),pfOf=t=>t.pf||'main',isIn=t=>['buy','receive'].includes(t.type),validSaleFee=t=>t.type!=='sell'||t.fee<=t.qty*t.price+1e-8,clock=Date.parse('2026-02-01');
 let seed=84621;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 for(const unit of [false,true])for(let n=0;n<40;n++){
   const txs=Array.from({length:24},(_,i)=>{const type=['buy','buy','receive','sell','transfer'][Math.floor(rand()*5)],pf=rand()<.5?'A':'B',qty=(1+Math.floor(rand()*20))/4,price=type==='receive'||type==='transfer'?0:20+Math.floor(rand()*200),date=new Date(Date.UTC(2026,0,1+Math.floor(rand()*33))).toISOString();return trade('t'+i,type,qty,price,date,pf,type==='buy'||type==='sell'?1:0,'X','Y',type==='transfer'?.1:0)});
   const K=(ts)=>unit?1+(ts%604800000)/604800000:1;
   const old=Function('TX','txTime','pfOf','isIn','K','validSaleFee','Date','data','live','prices','quoteQuality','chP','chU',source+';return computeCoin("x")')(()=>txs,txTime,pfOf,isIn,K,validSaleFee,{now:()=>clock},{},()=>[],{x:{price:160}},q=>({price:q.price,status:'observed'}),()=>null,()=>null);
   const fresh=globalThis.CptFinancialFifo.reduceFifo(txs,{now:clock,txTime,pfOf,isIn,K,validSaleFee,history:true});
   for(const k of ['qty','cost','realized','totalBought','incomplete','lotMap','sellInfo','txs'])assert.deepEqual(fresh[k],old[k],k+' ledger '+n);
   if(fresh.states.length)assert.deepEqual(fresh.states.at(-1).slice(1),[fresh.qty,fresh.cost,fresh.realized,fresh.incomplete]);
 }
});

// WP8.7: behoudscontract tijdens PWA-harmonisatie; bewuste herijking vereist
// bij een afzonderlijk goedgekeurde financiële wijziging.
test('WP8.7 financiële rekenmodules en payloadvalidator blijven byte-identiek',async()=>{
 const {createHash}=await import('node:crypto');
 const expected={
  "js/financial-alerts.js": "0e4a641b26438ebd2fe6a4cd21249ddae89c7c3f",
  "js/financial-cash.js": "904d9454aed72e4119070364b054f78a5ef0a597",
  "js/financial-fifo.js": "829cd268e26218f5336419a8d46825550e91ba60",
  "js/financial-performance.js": "8e04b0dfda3fe588c3efa74bd91b9a6d02e961a6",
  "js/financial-reporting.js": "72e62a73bb3813770742d5846a0a934ddbf75625",
  "js/financial-risk.js": "3d690a35aa77f51c8b7b88b3808c6314edf202ad",
  "js/financial-validation.js": "6282e7c32181b576c2edd3cc6872ac08b5fafc1c",
  "js/financial-valuation.js": "727ab91e30329a513150062be718d480fbe32e5c",
  "js/payload-validation.js": "1a3b34f8839efa434232404dbe6ab8c3cafadf55"
};
 for(const [path,sha] of Object.entries(expected)){
  const bytes=readFileSync(new URL('../'+path,import.meta.url));
  const actual=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
  assert.equal(actual,sha,path+' gewijzigd: financiële equivalentie en herijking vereisen beoordeling');
 }
});
