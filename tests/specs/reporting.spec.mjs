import {test,expect} from '@playwright/test';
import {openApp} from './helpers.mjs';

test('W66 half-open closing and return series reconcile on actual app data',async({page})=>{
  const errors=await openApp(page);
  const x=await page.evaluate(()=>{
    const now=Date.now(),end=pStart('month',now),start=pStart('month',end-1);
    settings.pf='main';settings.privacy=false;UNIT_ON=false;
    const tx=(id,ts,qty)=>({id,type:'buy',coinId:'bitcoin',symbol:'BTC',name:'Bitcoin',qty,price:100,fee:0,date:new Date(ts).toISOString()});
    data.txs=[tx('before',start-2*DAY,1),tx('start',start,1),tx('end',end,1)];
    data.hist={bitcoin:{}};chartCache={};
    for(const ts of [start-1,end-1])data.hist.bitcoin[Math.floor(ts/DAY)]=[ts,150];
    const r=reportingPeriod(start,end,now).summary,series=retSeries('month',3).find(r=>r.ts===start);
    return {r,series};
  });
  expect(x.r.count).toBe(1);expect(x.r.net).toBe(100);expect(x.r.opening).toBe(150);expect(x.r.closing).toBe(300);expect(x.r.result).toBe(50);expect(x.series.v).toBe(50);expect(errors).toEqual([]);
});

test('W4 explicit staking and W22 remaining FIFO positions respect privacy',async({page})=>{
  const errors=await openApp(page);
  const x=await page.evaluate(()=>{
    const now=Date.now(),old=now-400*DAY,young=now-10*DAY;
    settings.pf='main';settings.privacy=false;UNIT_ON=false;
    const tx=(id,type,qty,ts,more={})=>({id,type,coinId:'bitcoin',symbol:'BTC',name:'Bitcoin',qty,price:type==='receive'?0:100,fee:0,date:new Date(ts).toISOString(),...more});
    data.txs=[tx('old','buy',2,old),tx('sale','sell',1,old+DAY),tx('stake','receive',1,young,{note:receiveNote('staking','reward')}),tx('air','receive',1,young,{note:receiveNote('airdrop','gift')}),tx('legacy','receive',1,young,{note:'Staking'})];
    data.hist={bitcoin:{[Math.floor(young/DAY)]:[young,200]}};prices.bitcoin={price:200,ts:now};
    const before=JSON.stringify(data),box=document.createElement('div');box.innerHTML=stakingCard()+holdingAgeCard();
    const stake=box.querySelector('.staking-report').textContent,age=box.querySelector('.holding-age').textContent;
    settings.privacy=true;box.innerHTML=stakingCard()+holdingAgeCard()+closingCard()+monthlyClosingCard();
    return {stake,age,privateTables:box.querySelectorAll('table').length,unchanged:before===JSON.stringify(data),note:receiveNote('staking','reward'),legacy:receiveClassification('Staking')};
  });
  expect(x.stake).toContain('200,00');expect(x.stake).toContain('1 niet-ingedeelde');expect(x.age).toContain('25%');expect(x.age).toContain('108 dagen');expect(x.privateTables).toBe(0);expect(x.unchanged).toBe(true);expect(x.note).toBe('[staking] reward');expect(x.legacy).toBe('');expect(errors).toEqual([]);
});

test('W10 month card dismissal is portfolio and month scoped',async({page})=>{
  const errors=await openApp(page);
  const x=await page.evaluate(()=>{
    const now=Date.now(),end=pStart('month',now);
    settings.pf='main';settings.privacy=false;settings.closingSeen=[];UNIT_ON=false;
    data.txs=[{id:'m',type:'buy',coinId:'bitcoin',symbol:'BTC',name:'Bitcoin',qty:1,price:100,fee:0,date:new Date(end-2*DAY).toISOString()}];
    const first=monthlyClosingCard();
    settings.closingSeen=[JSON.stringify(['main',end])];
    const dismissed=monthlyClosingCard();
    settings.closingSeen=[JSON.stringify(['main',pStart('month',end-1)])];
    const previous=monthlyClosingCard();
    settings.privacy=true;
    return {first,dismissed,previous,privateCard:monthlyClosingCard()};
  });
  expect(x.first).toContain('Maandafsluiting');expect(x.dismissed).toBe('');expect(x.previous).toContain('Maandafsluiting');expect(x.privateCard).toBe('');expect(errors).toEqual([]);
});
