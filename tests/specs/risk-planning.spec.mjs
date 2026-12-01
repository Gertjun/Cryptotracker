import {test,expect} from '@playwright/test';
import {openApp} from './helpers.mjs';

test('Phase 5 W65 and W43 risk cards reconcile observed quotes and hide private data',async({page})=>{
 const errors=await openApp(page);
 const x=await page.evaluate(()=>{
  const now=Date.now(),day=Math.floor(now/DAY),date=new Date(now-365*DAY).toISOString();
  settings.pf='main';settings.privacy=false;UNIT_ON=false;
  data.txs=[{id:'p5-a',type:'buy',coinId:'bitcoin',symbol:'BTC',name:'Bitcoin',qty:1,price:500,fee:0,date},{id:'p5-b',type:'buy',coinId:'ethereum',symbol:'ETH',name:'Ethereum',qty:1,price:300,fee:0,date}];
  data.hist={bitcoin:{},ethereum:{}};
  for(let i=0;i<365;i++){const d=day-365+i,v=100+i+(i%2?2:0);data.hist.bitcoin[d]=[d*DAY,v];data.hist.ethereum[d]=[d*DAY,2*v]}
  prices.bitcoin={price:600,ts:now};prices.ethereum={price:400,ts:now};
  const box=document.createElement('div');box.innerHTML=riskExtraCard()+stressCard();
  const risk=box.querySelector('.risk-extra').textContent,stress=box.querySelector('.stress-card').textContent;
  settings.privacy=true;box.innerHTML=riskExtraCard()+stressCard()+riskCard()+betaCard()+whatIfCard();
  return {risk,stress,privateTables:box.querySelectorAll('table,input').length};
 });
 expect(x.risk).toContain('365/365');expect(x.risk).toContain('BTC / ETH');
 expect(x.stress).toContain('800,00');expect(x.stress).toContain('500,00');expect(x.stress).toContain('700,00');
 expect(x.privateTables).toBe(0);expect(errors).toEqual([]);
});

test('Phase 5 W46 contribution preview reconciles cents and preserves source records',async({page})=>{
 const errors=await openApp(page);
 const x=await page.evaluate(()=>{
  const now=Date.now(),date=new Date(now-DAY).toISOString();
  settings.pf='main';settings.privacy=false;UNIT_ON=false;
  data.txs=[{id:'p5-a',type:'buy',coinId:'bitcoin',symbol:'BTC',name:'Bitcoin',qty:1,price:700,fee:0,date},{id:'p5-b',type:'buy',coinId:'ethereum',symbol:'ETH',name:'Ethereum',qty:1,price:300,fee:0,date}];
  prices.bitcoin={price:700,ts:now};prices.ethereum={price:300,ts:now};
  data.allocs=[{id:'alloc-main',items:{bitcoin:50,ethereum:50},mod:now}];rebMode='buy';rebIn='100';
  const before=JSON.stringify(data);$('#view').innerHTML=allocCard();initAlloc();
  const text=$('#rebOut').textContent,buttons=[...$('#rebOut').querySelectorAll('[data-act=rebtx]')].map(b=>[b.dataset.coinId,b.dataset.total,b.dataset.rtype]);
  rebIn='100oops';fillReb();const invalid=$('#rebOut').textContent;
  settings.privacy=true;const hidden=allocCard();
  return {text,buttons,invalid,hidden,unchanged:before===JSON.stringify(data)};
 });
 expect(x.text).toContain('Na inleg');expect(x.text).toContain('36,4%');expect(x.text).toContain('1.100,00');
 expect(x.buttons).toEqual([['ethereum','100','buy']]);expect(x.invalid).toContain('geldig positief bedrag');
 expect(x.hidden).not.toContain('reb_in');expect(x.unchanged).toBe(true);expect(errors).toEqual([]);
});

test('Phase 5 W23 portfolio comparison is independent of selection and blocks stale valuations',async({page})=>{
 const errors=await openApp(page);
 const x=await page.evaluate(()=>{
  const now=Date.now(),date=new Date(now-365*DAY).toISOString();
  settings.pf='empty';settings.privacy=false;UNIT_ON=false;
  data.portfolios=[{id:'partner',name:'Partner',mod:now},{id:'empty',name:'Leeg',mod:now}];
  data.txs=[{id:'p5-main',type:'buy',coinId:'bitcoin',symbol:'BTC',name:'Bitcoin',qty:1,price:1000,fee:0,date},{id:'p5-partner',pf:'partner',type:'buy',coinId:'ethereum',symbol:'ETH',name:'Ethereum',qty:1,price:200,fee:0,date}];
  prices.bitcoin={price:1100,ts:now};prices.ethereum={price:180,ts:now};
  const before=JSON.stringify(data),rows=portfolioComparisonRows(now);
  prices.ethereum.ts=now-20*60e3;const stale=portfolioComparisonRows(now).find(r=>r.id==='partner');
  const box=document.createElement('div');box.innerHTML=portfolioComparisonCard();const table=box.textContent;
  settings.privacy=true;box.innerHTML=portfolioComparisonCard();
  return {rows,stale,table,privateTables:box.querySelectorAll('table').length,selection:settings.pf,unchanged:before===JSON.stringify(data)};
 });
 const main=x.rows.find(r=>r.id==='main'),partner=x.rows.find(r=>r.id==='partner'),empty=x.rows.find(r=>r.id==='empty');
 expect([main.net,main.value,main.result]).toEqual([1000,1100,100]);expect(main.annual).toBeCloseTo(.1,10);
 expect([partner.net,partner.value,partner.result]).toEqual([200,180,-20]);expect(partner.annual).toBeCloseTo(-.1,10);
 expect([empty.net,empty.value,empty.annual]).toEqual([0,0,null]);
 expect([x.stale.net,x.stale.value,x.stale.result,x.stale.annual]).toEqual([200,null,null,null]);
 expect(x.table).toContain('Koers verouderd');expect(x.privateTables).toBe(0);expect(x.selection).toBe('empty');expect(x.unchanged).toBe(true);expect(errors).toEqual([]);
});
