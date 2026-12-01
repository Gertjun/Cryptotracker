import {test,expect} from '@playwright/test';
import {openApp} from './helpers.mjs';
test('typed alerts are EUR scoped and fail closed for absent portfolio or stale quotes',async({page})=>{
 const errors=await openApp(page);
 const x=await page.evaluate(()=>{
  const now=Date.now();settings.pf='main';settings.privacy=false;UNIT_ON=false;
  data.txs=[{id:'a',type:'buy',coinId:'bitcoin',symbol:'BTC',name:'Bitcoin',qty:1,price:100,fee:0,date:new Date(now-3*DAY).toISOString()}];
  prices.bitcoin={price:150,ts:now,ch24:10};
  const pos={kind:'position',coinId:'bitcoin',pf:'main',dir:'above',threshold:50};
  const move={kind:'movement',coinId:'bitcoin',dir:'above',threshold:10};
  const val={kind:'portfolio-value',pf:'main',dir:'above',threshold:150};
  const before=JSON.stringify(data),p=extendedAlertValue(pos,now),m=extendedAlertValue(move,now),v=extendedAlertValue(val,now),missing=extendedAlertValue({...pos,pf:'nonexistent'},now);
  prices.bitcoin.ts=now-20*60000;
  return {p,m,v,missing,stale:extendedAlertValue(pos,now),unchanged:before===JSON.stringify(data),scope:settings.pf};
 });
 expect(x).toEqual({p:50,m:10,v:150,missing:null,stale:null,unchanged:true,scope:'main'});expect(errors).toEqual([]);
});
