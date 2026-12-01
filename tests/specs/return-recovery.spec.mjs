import {test,expect} from '@playwright/test';
import {openApp} from './helpers.mjs';

test('W69 missing opening cash does not hide independent FIFO crypto result',async({page})=>{
  const errors=await openApp(page);
  const x=await page.evaluate(()=>{
    const now=Date.now(),end=pStart('month',now),start=pStart('month',end-1);
    settings.pf='main';settings.privacy=false;UNIT_ON=false;
    data.txs=[{id:'early-buy',type:'buy',coinId:'bitcoin',symbol:'BTC',name:'Bitcoin',qty:1,price:100,fee:0,date:new Date(start+DAY).toISOString()},{id:'late-cash',type:'deposit',amount:50,fee:0,date:new Date(start+2*DAY).toISOString()}];
    data.hist={bitcoin:{[Math.floor((end-1)/DAY)]:[end-1,150]}};chartCache={};prices.bitcoin={price:150,ts:now};
    const before=JSON.stringify(data),series=retSeries('month',3),row=series.find(r=>r.ts===start),box=document.createElement('div');
    box.innerHTML=returnRecoveryHTML(series,'month')+cashRecoveryHTML(now);
    const html=box.textContent,buttons=box.querySelectorAll('[data-act=cashrecover]').length;
    const issues=cashFundingDiagnostics(TX(),now),basis=performanceBasis(portfolio(),now);
    settings.privacy=true;const hidden=returnRecoveryHTML(series,'month')+cashRecoveryHTML(now);
    return {row,html,buttons,minimum:issues[0]?.minimum,reason:basis.reason,hidden,unchanged:before===JSON.stringify(data)};
  });
  expect(x.row.v).toBeNaN();expect(x.row.crypto).toBe(50);expect(x.row.cashUnknown).toBe(true);
  expect(x.reason).toBe('opening-cash');expect(x.minimum).toBe(-100);expect(x.buttons).toBe(1);
  expect(x.html).toContain('Resultaat op crypto (exclusief cash)');expect(x.html).toContain('geen voorgesteld stortingsbedrag');expect(x.hidden).toBe('');expect(x.unchanged).toBe(true);expect(errors).toEqual([]);
});

test('W69 known periods remain visible without false cumulative return',async({page})=>{
  const errors=await openApp(page);
  const x=await page.evaluate(()=>{
    settings.privacy=false;
    const box=document.createElement('div');box.innerHTML=retChart([{v:10,label:'A',title:'A: 10'},{v:NaN,label:'B',title:'B: onbekend'},{v:-5,label:'C',title:'C: -5'}]);
    const partial={bars:box.querySelectorAll('.cb i').length,line:box.querySelectorAll('.cc-line').length,text:box.textContent,finite:!box.innerHTML.includes('NaN')};
    box.innerHTML=retChart([{v:NaN,label:'A'}]);const none=box.textContent;
    box.innerHTML=retChart([{v:10,label:'A'},{v:-5,label:'B'}]);const complete=box.querySelectorAll('.cc-line').length;
    return {partial,none,complete};
  });
  expect(x.partial.bars).toBe(2);expect(x.partial.line).toBe(0);expect(x.partial.finite).toBe(true);expect(x.partial.text).toContain('2 van 3');expect(x.none).toContain('Geen berekenbare perioden');expect(x.complete).toBe(1);expect(errors).toEqual([]);
});

test('W69 history recovery targets only held coins with missing recent boundary quotes',async({page})=>{
  const errors=await openApp(page);
  const x=await page.evaluate(()=>{
    const now=Date.now(),start=pStart('month',now),before=start-10*DAY;
    settings.pf='main';settings.privacy=false;UNIT_ON=false;
    data.txs=['bitcoin','ethereum'].map(id=>({id:'buy-'+id,type:'buy',coinId:id,symbol:id,qty:1,price:100,fee:0,date:new Date(before).toISOString()}));
    data.hist={bitcoin:{[Math.floor((start-1)/DAY)]:[start-1,150]}};chartCache={};
    invalidateEstPts();
    const targets=returnHistoryTargets([{ts:start}],'month',now);
    return {targets};
  });
  expect(x.targets).toEqual(['ethereum']);expect(errors).toEqual([]);
});

test('W69 late history response cannot write into another active vault',async({page})=>{
  const errors=await openApp(page);
  const x=await page.evaluate(async()=>{
    const oldCg=cg,oldData=data,oldCache=chartCache,oldLocked=locked;
    let resolve;cg=()=>new Promise(r=>resolve=r);
    try{
      locked=false;data={txs:[],hist:{},updated:0};chartCache={};
      const pending=fetchChart0('w69-late','365',true).then(()=>false,()=>true);
      data={txs:[],hist:{},updated:0};chartCache={};
      resolve({ok:true,json:async()=>({prices:[[Date.now()-DAY,42]]})});
      const rejected=await pending;
      return {rejected,hist:Object.keys(data.hist),cache:Object.keys(chartCache)};
    }finally{cg=oldCg;data=oldData;chartCache=oldCache;locked=oldLocked;}
  });
  expect(x.rejected).toBe(true);expect(x.hist).toEqual([]);expect(x.cache).toEqual([]);expect(errors).toEqual([]);
});

test('zero opening cash exposes each worsening transaction and restores result colours',async({page})=>{
 const errors=await openApp(page);
 const x=await page.evaluate(()=>{
  settings.pf='main';settings.privacy=false;UNIT_ON=false;const now=Date.now(),start=pStart('month',now);
  data.txs=[{id:'buy1',type:'buy',coinId:'bitcoin',qty:1,price:50,fee:0,date:new Date(now-4*DAY).toISOString()},{id:'buy2',type:'buy',coinId:'bitcoin',qty:1,price:20,fee:0,date:new Date(now-3*DAY).toISOString()},{id:'deposit',type:'deposit',amount:100,fee:0,date:new Date(now-2*DAY).toISOString()}];
  const before=JSON.stringify(data),issues=cashFundingDiagnostics(TX(),now),box=document.createElement('div');
  box.innerHTML=cashRecoveryHTML(now)+returnRecoveryHTML([{ts:start,v:NaN,crypto:10,cashUnknown:true,unknownCoins:[],estimatedCoins:[]},{ts:start+DAY,v:NaN,crypto:-5,cashUnknown:true,unknownCoins:[],estimatedCoins:[]}],'day');
  document.body.append(box);const cells=[...box.querySelectorAll('.return-recovery td')],colors=cells.map(c=>getComputedStyle(c).color),classes=cells.map(c=>c.className);const refs=['down','up'].map(k=>{const e=document.createElement('span');e.className=k;box.append(e);return getComputedStyle(e).color});
  const links=[...box.querySelectorAll('.cash-conflicts [data-tx]')].map(e=>e.dataset.tx);box.remove();
  return {conflicts:issues[0].conflicts.map(c=>[c.tx.id,c.before,c.delta,c.after]),links,colors,classes,refs,unchanged:JSON.stringify(data)===before};
 });
 expect(x.conflicts).toEqual([['buy1',0,-50,-50],['buy2',-50,-20,-70]]);expect(x.links).toEqual(['buy1','buy2']);expect(x.classes).toEqual(['m down','m up']);expect(x.colors[0]).not.toBe(x.colors[1]);expect(x.colors).toEqual(x.refs);expect(x.unchanged).toBe(true);expect(errors).toEqual([]);
});

test('historical cash conflict permits only explicitly provisional XIRR after cash recovery',async({page})=>{
 const errors=await openApp(page);
 const x=await page.evaluate(()=>{
  settings.pf='main';settings.privacy=false;UNIT_ON=false;const now=Date.now();
  data.txs=[{id:'buy',type:'buy',coinId:'bitcoin',symbol:'BTC',name:'Bitcoin',qty:1,price:50,fee:0,date:new Date(now-10*DAY).toISOString()},{id:'deposit',type:'deposit',amount:100,fee:0,date:new Date(now-8*DAY).toISOString()}];
  prices.bitcoin={price:60,ts:now};invalidateEstPts();
  const before=JSON.stringify(data),S={bitcoin:coinStates('bitcoin')},p=portfolio(),r=performanceReport(S,p,now),html=performanceCard(S,p,now),unchanged=before===JSON.stringify(data);
  data.txs[1].amount=20;invalidateEstPts();
  const blocked=performanceReport({bitcoin:coinStates('bitcoin')},portfolio(),now);
  return {rate:r.xirr.rate,provisional:r.xirr.provisional,twr:r.twr.rate,draw:r.draw,conflict:r.cashConflict,html,unchanged,blocked:blocked.xirr.rate};
 });
 expect(x.rate).toBeCloseTo(Math.pow(1.1,365/8)-1,5);expect(x.provisional).toBe(true);expect(x.twr).toBeNull();expect(x.draw).toBeNull();expect(x.conflict).toBe(true);expect(x.html).toContain('XIRR · per jaar (voorlopig)');expect(x.unchanged).toBe(true);expect(x.blocked).toBeNull();expect(errors).toEqual([]);
});

test('partial TWR begins after final cash recovery without modifying recorded flows',async({page})=>{
 const errors=await openApp(page);
 const x=await page.evaluate(()=>{
  settings.pf='main';settings.privacy=false;UNIT_ON=false;const now=Date.now(),day=Math.floor(now/DAY)*DAY,first=day-3*DAY;
  data.txs=[{id:'buy',type:'buy',coinId:'bitcoin',symbol:'BTC',name:'Bitcoin',qty:1,price:50,fee:0,date:new Date(first-2*DAY).toISOString()},{id:'deposit',type:'deposit',amount:100,fee:0,date:new Date(first-DAY/2).toISOString()}];
  data.hist={bitcoin:{}};for(let ts=first;ts<=day;ts+=DAY)data.hist.bitcoin[Math.floor(ts/DAY)]=[ts,50];
  chartCache={};prices.bitcoin={price:60,ts:now};invalidateEstPts();
  const before=JSON.stringify(data),S={bitcoin:coinStates('bitcoin')},p=portfolio(),r=performanceReport(S,p,now),html=performanceCard(S,p,now),unchanged=before===JSON.stringify(data);
  data.txs[1].amount=20;invalidateEstPts();const blocked=partialPerformanceAfterConflict({bitcoin:coinStates('bitcoin')},now);
  return {first,actual:r.partial?.first,rate:r.partial?.twr.rate,full:r.twr.rate,html,unchanged,blocked};
 });
 expect(x.actual).toBe(x.first);expect(x.rate).toBeCloseTo(.1,8);expect(x.full).toBeNull();expect(x.html).toContain('Rendement na kasconflict (voorlopig)');expect(x.unchanged).toBe(true);expect(x.blocked).toBeNull();expect(errors).toEqual([]);
});

test('calendar and period chart share half-open periods and keep crypto fallback explicitly separate',async({page})=>{
 const errors=await openApp(page);
 const x=await page.evaluate(()=>{
  settings.pf='main';settings.privacy=false;UNIT_ON=false;settings.calU='day';const now=Date.now(),day=pStart('day',now),before=pStart('day',day-1);
  data.txs=[{id:'buy',type:'buy',coinId:'bitcoin',symbol:'BTC',name:'Bitcoin',qty:1,price:50,fee:0,date:new Date(before).toISOString()},{id:'deposit',type:'deposit',amount:100,fee:0,date:new Date(day).toISOString()}];
  data.hist={bitcoin:{}};data.hist.bitcoin[Math.floor((day-1)/DAY)]=[day-1,55];prices.bitcoin={price:60,ts:now};chartCache={};invalidateEstPts();
  const series=retSeries('day',2),range=retRange('day',before,day,now),box=document.createElement('div');box.innerHTML=calCard();
  return {same:JSON.stringify(series)===JSON.stringify(range),values:range.map(r=>r.crypto),unknown:range.every(r=>!Number.isFinite(r.v)),text:box.textContent};
 });
 expect(x.same).toBe(true);expect(x.unknown).toBe(true);expect(x.values).toEqual([5,5]);expect(x.text).toContain('Cryptoresultaat exclusief cash (FIFO)');expect(errors).toEqual([]);
});
