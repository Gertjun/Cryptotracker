import {test,expect} from '@playwright/test';
import {openApp,NOW} from './helpers.mjs';

test('KT01-05: kascorrectie blijft behouden bij verouderde lokale snapshot',async({page})=>{
  await openApp(page);
  const result=await page.evaluate(async(now)=>{
    const {createLegacyStorageAdapter,splitLegacySnapshot}=await import('/js/core/legacy-adapter.js');
    const buy={id:'buy',type:'buy',coinId:'bitcoin',qty:1,price:100,date:'2026-10-02',mod:now-3000};
    const deposit={id:'deposit',type:'deposit',amount:100,date:'2026-10-01',mod:now-1000};
    const old={txs:[buy],deleted:[],updated:now-3000,adminUpdated:now-3000};
    const fixed={txs:[buy,deposit],deleted:[],updated:now-1000,adminUpdated:now-1000};
    const snapshot=d=>({data:d,settings:{},prices:{}});
    let current=splitLegacySnapshot(snapshot(fixed)).payload, writes=0, device={};
    const adapter=createLegacyStorageAdapter({getData:()=>structuredClone(current),setData:async d=>{writes++;current=structuredClone(d)},flush:async()=>{},getDeviceSettings:async()=>device,setDeviceSettings:async d=>{device=structuredClone(d)}});
    const conflicts=d=>cashFundingDiagnostics(d.txs,now,{includeImplicit:true}).reduce((n,x)=>n+x.conflicts.length,0);
    const before=conflicts(old);
    await adapter.save(snapshot(old),{dataChanged:false});
    const localWrites=writes;
    await adapter.save(snapshot({...old,updated:now,hist:{bitcoin:{20750:[20750*864e5,100]}}}),{merge});
    await adapter.flush();
    const merged=adapter.load();
    return {before,after:conflicts(merged),ids:merged.txs.map(t=>t.id).sort(),localWrites,admin:administrativeTimestamp(merged),updated:merged.updated};
  },NOW);
  expect(result).toEqual({before:1,after:0,ids:['buy','deposit'],localWrites:0,admin:NOW-1000,updated:NOW});
});

test('KT05-07: wolk opent details en handmatige sync ververst status',async({page})=>{
  await openApp(page);
  await page.evaluate(now=>{
    const runtime={save:async()=>{},saveChartCache:async()=>{},getInfo:()=>({}),getSyncInfo:()=>({enabled:true,configured:true,lastSyncAt:now}),syncNow:async()=>{globalThis.__manualSyncCalls=(globalThis.__manualSyncCalls||0)+1;CryptoPortfolioLegacy.setSyncStatus('ok')}};
    CryptoPortfolioLegacy.setRuntime(runtime);
    CryptoPortfolioLegacy.activateCore({txs:[],deleted:[],updated:now-1000,adminUpdated:now-2000},{app:{settings:{},prices:{}}});
    globalThis.__manualSyncCalls=0;
  },NOW);
  await page.locator('.header-sync').click();
  await expect(page.locator('#syncDetails')).toContainText('Laatste bekende administratieve wijziging');
  await expect(page.locator('#syncDetails')).toContainText('Laatste geslaagde synchronisatie');
  await expect(page.locator('#syncDetails')).toContainText('Kasconflicten');
  const before=await page.evaluate(()=>globalThis.__manualSyncCalls);
  await page.locator('[data-act=syncmanual]').click();
  expect(await page.evaluate(()=>globalThis.__manualSyncCalls)).toBe(before+1);
  await page.evaluate(()=>CryptoPortfolioLegacy.setSyncError('Testfout'));
  await expect(page.locator('#syncDetails')).toContainText('Synchronisatie mislukt');
  await expect(page.locator('#syncDetails')).toContainText('Testfout');
});

test('KT07: lokale opslag wist eerdere administratieve opslagfout niet',async({page})=>{
  await openApp(page);
  const result=await page.evaluate(async()=>{
    const {createLegacyStorageAdapter}=await import('/js/core/legacy-adapter.js');
    let current={},settings={},fail=true;
    const adapter=createLegacyStorageAdapter({getData:()=>current,setData:async d=>{if(fail)throw Error('opslagfout');current=d},flush:async()=>{},getDeviceSettings:async()=>settings,setDeviceSettings:async d=>{settings=d}});
    const snapshot={data:{txs:[],deleted:[],updated:1},settings:{},prices:{}};
    await adapter.save(snapshot).catch(()=>{});
    await adapter.save(snapshot,{dataChanged:false});
    let blocked=false;
    try{await adapter.flush()}catch(e){blocked=e.message==='opslagfout'}
    fail=false;await adapter.save(snapshot);await adapter.flush();
    return blocked;
  });
  expect(result).toBe(true);
});
