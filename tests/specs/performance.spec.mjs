import {test,expect} from '@playwright/test';
import {openApp} from './helpers.mjs';

test('Phase 4 financial adapters reconcile a known portfolio and preserve privacy',async({page})=>{
 const errors=await openApp(page);
 const r=await page.evaluate(()=>{
  const now=Date.now(),start=now-365*864e5;
  data.txs=[
   {id:'p4-buy',type:'buy',coinId:'bitcoin',name:'Bitcoin',symbol:'BTC',qty:2,price:50,fee:2,acct:'Broker A',date:new Date(start).toISOString()},
   {id:'p4-sale',type:'sell',coinId:'bitcoin',name:'Bitcoin',symbol:'BTC',qty:1,price:80,fee:1,acct:'Broker A',date:new Date(now-864e5).toISOString()}
  ];
  settings.pf='main';settings.privacy=false;UNIT_ON=false;
  prices.bitcoin={price:90,ts:now};
  data.hist={bitcoin:{[Math.floor(start/864e5)]:[start,50],[Math.floor((now-864e5)/864e5)]:[now-864e5,100]}};
  const b=performanceBasis(portfolio(),now),box=document.createElement('div');
  box.innerHTML=costsCard(now)+salesCard(now)+coinDrawdownCard(now);
  const fees=box.querySelector('.rep-costs').textContent,sales=box.querySelector('.rep-sales').textContent,draw=box.querySelector('.coin-drawdown').textContent;
  settings.privacy=true;
  box.innerHTML=performanceCard({},portfolio(),now)+costsCard(now)+salesCard(now)+coinDrawdownCard(now)+rateBenchmarkCard();
  const privateValues=box.querySelectorAll('.kv,#rb_savings,table').length;
  return {reason:b.reason,flows:b.flows.map(f=>f.amount),terminal:b.terminal,fees,sales,draw,privateValues};
 });
 expect(r.reason).toBeNull();expect(r.flows).toEqual([102,-79]);expect(r.terminal).toBe(90);
 expect(r.fees).toContain('€ 3,00');expect(r.sales).toContain('1 van 1');expect(r.sales).toContain('€ 28,00');
 expect(r.draw).toContain('−10,00%');expect(r.privateValues).toBe(0);expect(errors).toEqual([]);
});

test('Phase 4 W20 user rates calculate and persist without modifying transactions',async({page})=>{
 const errors=await openApp(page);
 await page.evaluate(()=>{
  const now=Date.now();
  data.txs=[{id:'p4-bench',type:'buy',coinId:'bitcoin',name:'Bitcoin',symbol:'BTC',qty:1,price:1000,fee:0,date:new Date(now-365*864e5).toISOString()}];
  settings.pf='main';settings.privacy=false;prices.bitcoin={price:1150,ts:now};
  location.hash='#analyse/vergelijken';
 });
 await page.locator('#rb_savings').fill('3');await page.evaluate(()=>render());await expect(page.locator('#rb_savings')).toHaveValue('3');
 await page.locator('#rb_inflation').fill('2.5');await page.evaluate(()=>render());await expect(page.locator('#rb_inflation')).toHaveValue('2.5');
 await page.evaluate(()=>{prices.bitcoin={price:1150,ts:Date.now()};render()});await page.locator('#rb_apply').click();
 await expect(page.locator('#rb_result')).toContainText('1.030,00');
 await expect(page.locator('#rb_result')).toContainText('1.025,00');
 await expect(page.locator('#rb_result')).toContainText('120,00');
 expect(await page.evaluate(()=>[settings.benchSavings,settings.benchInflation,data.txs.length,data.txs[0].price])).toEqual([3,2.5,1,1000]);
 await page.evaluate(()=>render());
 await expect(page.locator('#rb_savings')).toHaveValue('3');
 await expect(page.locator('#rb_inflation')).toHaveValue('2.5');
 expect(errors).toEqual([]);
});
