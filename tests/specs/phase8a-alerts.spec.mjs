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

test('extended alerts trigger once, skip private mode and preserve legacy thresholds',async({page})=>{
 const errors=await openApp(page);
 const x=await page.evaluate(()=>{
  const now=Date.now(),oldNotify=notify,oldSave=saveData,notices=[];let saves=0;
  try{
   notify=(title,body)=>notices.push([title,body]);saveData=()=>{saves++};
   settings.pf='main';settings.privacy=false;UNIT_ON=false;data.v=2;
   data.txs=[{id:'a',type:'buy',coinId:'bitcoin',symbol:'BTC',name:'Bitcoin',qty:1,price:100,fee:0,date:new Date(now-3*DAY).toISOString()}];
   data.alerts=[{id:'p',kind:'position',coinId:'bitcoin',pf:'main',dir:'above',threshold:50},{id:'m',kind:'movement',coinId:'bitcoin',dir:'below',threshold:-5},{id:'l',coinId:'bitcoin',name:'Bitcoin',dir:'above',price:150}];
   prices.bitcoin={price:150,ts:now,ch24:-5};
   settings.privacy=true;checkAlerts();const privateHits=data.alerts.map(a=>!!a.hit);
   settings.privacy=false;checkAlerts();const hits=data.alerts.map(a=>a.hit);checkAlerts();
   return {privateHits,all:hits.every(Number.isFinite),same:data.alerts.every((a,i)=>a.hit===hits[i]),notices,saves};
  }finally{notify=oldNotify;saveData=oldSave;}
 });
 expect(x.privateHits).toEqual([false,false,true]);expect(x.all).toBe(true);expect(x.same).toBe(true);expect(x.notices).toHaveLength(3);expect(x.notices[0][0]).toBe('Prijsalert bereikt');expect(x.saves).toBe(2);expect(errors).toEqual([]);
});

test('W16 24h change uses matching EUR market quotes and rejects intervening funding',async({page})=>{
 const errors=await openApp(page);
 const x=await page.evaluate(()=>{
  const now=Date.now();settings.pf='main';settings.privacy=false;UNIT_ON=false;
  data.txs=[{id:'a',type:'buy',coinId:'bitcoin',symbol:'BTC',qty:1,price:100,fee:0,date:new Date(now-3*DAY).toISOString()}];
  prices.bitcoin={price:110,ts:now,ch24:10};data.hist={};chartCache={};
  const alert={kind:'portfolio-change',pf:'main',dir:'above',threshold:5};
  const change=extendedAlertValue(alert,now);
  prices.bitcoin.ch24=null;const missing=extendedAlertValue(alert,now);
  prices.bitcoin.ch24=10;data.txs.push({id:'b',type:'buy',coinId:'bitcoin',qty:1,price:100,fee:0,date:new Date(now-DAY/2).toISOString()});
  return {change,missing,withTrade:extendedAlertValue(alert,now)};
 });
 expect(x.change).toBeCloseTo(10,8);expect(x.missing).toBeNull();expect(x.withTrade).toBeNull();expect(errors).toEqual([]);
});
