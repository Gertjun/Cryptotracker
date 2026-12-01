import {test,expect} from '@playwright/test';
import {openApp} from './helpers.mjs';

test('W33 repeats a transaction as a separate unsaved draft',async({page})=>{
  const errors=await openApp(page);
  const x=await page.evaluate(()=>{
    settings.privacy=false;settings.pf='main';
    const t={id:'repeat-source',type:'buy',coinId:'bitcoin',symbol:'BTC',name:'Bitcoin',qty:2,price:50,fee:1,acct:'Testbroker',date:'2026-01-01T10:00',note:'old reference',ext:'old-external'};
    data.txs=[t];prices.bitcoin={price:100,ts:Date.now()};
    const before=JSON.stringify(data.txs);
    openTx({txId:t.id});
    const button=document.querySelector('[data-act="repeattx"]');
    button.click();readForm();
    return {id:form.id,coin:form.coin.id,acct:form.acct,total:num(form.total),date:form.date,now:nowLocal(),note:form.note,unchanged:JSON.stringify(data.txs)===before,save:document.querySelector('[data-act="savetx"]').textContent};
  });
  expect(x.id).toBeUndefined();expect(x.coin).toBe('bitcoin');expect(x.acct).toBe('Testbroker');expect(x.total).toBe(101);expect(x.date).toBe(x.now);expect(x.note).toBe('');expect(x.unchanged).toBe(true);expect(x.save).toBe('Toevoegen');expect(errors).toEqual([]);
});

test('W6 short history refinement preserves coverage and falls back on failure',async({page})=>{
  await openApp(page);
  const x=await page.evaluate(async()=>{
    const now=Date.now(),base=[[now-5*DAY,1],[now-4*DAY,2],[now,3]],fine=Array.from({length:121},(_,i)=>[now-5*DAY+i*3600e3,2]);
    const original=fetchChart;let calls=[];
    try{
      fetchChart=async(id,days)=>{calls.push(days);return fine};
      const good=await refineYoungChart('young','365',base,now);
      const short=await refineYoungChart('young','30',base,now);
      fetchChart=async()=>{throw Error('offline')};
      const fallback=await refineYoungChart('young','max',base,now);
      return {calls,good:good.pts.length,from:good.from,first:base[0][0],short:short.pts.length,fallback:fallback.pts,base,long:youngChartDays('365',[[now-100*DAY,1],[now,2]],now)};
    }finally{fetchChart=original}
  });
  expect(x.calls).toEqual(['6']);expect(x.good).toBe(121);expect(x.from).toBe(x.first);expect(x.short).toBe(3);expect(x.fallback).toEqual(x.base);expect(x.long).toBeNull();
});
