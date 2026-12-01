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

test('KT01-06: twee versleutelde Core-kluizen convergeren na kasherstel en herstart',async({page})=>{
  await openApp(page);
  let file=null,sha=0;
  await page.route('https://api.github.com/repos/kt/test/contents/**',async route=>{
    const req=route.request();
    if(req.method()==='GET')return file?route.fulfill({json:{sha:'s'+sha,encoding:'base64',content:file}}):route.fulfill({status:404,json:{}});
    if(req.method()==='PUT'){
      const body=req.postDataJSON();
      if(file&&body.sha!=='s'+sha)return route.fulfill({status:409,json:{}});
      file=body.content;sha++;return route.fulfill({json:{content:{sha:'s'+sha}}});
    }
    return route.fulfill({status:405,json:{}});
  });
  const result=await page.evaluate(async now=>{
    const {createVault}=await import('/js/core/vault-factory.js');
    const {createSync}=await import('/js/core/sync-factory.js');
    const {validateCryptotrackerPayload}=await import('/js/payload-validation.js');
    const {createLegacyStorageAdapter,splitLegacySnapshot}=await import('/js/core/legacy-adapter.js');
    const opts={kdfIterations:600000,validatePayload:validateCryptotrackerPayload};
    const A=createVault({...opts,storagePrefix:'kt-a'}),B=createVault({...opts,storagePrefix:'kt-b'});
    const sa=createSync({vault:A,appName:'KT'}),sb=createSync({vault:B,appName:'KT'});
    const settings={owner:'kt',repo:'test',branch:'main',path:'vault.json',token:'fake'};
    const syncOpts={settings,merge,migrate:d=>d,schemaVersion:1};
    const pw='Test password only';
    const buy={id:'buy',type:'buy',coinId:'bitcoin',qty:1,price:100,date:'2026-10-02',mod:now-3000};
    const deposit={id:'deposit',type:'deposit',amount:100,date:'2026-10-01',mod:now-1000};
    const snapshot=data=>({data,settings:{},prices:{}});
    const old={txs:[buy],deleted:[],updated:now-3000,adminUpdated:now-3000};
    const conflicts=d=>cashFundingDiagnostics(d.txs,now,{includeImplicit:true}).reduce((n,x)=>n+x.conflicts.length,0);
    try{
      await A.create(pw,splitLegacySnapshot(snapshot(old)).payload);
      await sa.syncNow(syncOpts);
      await B.importEnvelope(A.getEnvelope(),pw);
      B.setSyncMeta({sha:A.getSyncMeta().sha,dirty:false});
      const before=conflicts(B.getData());
      await createLegacyStorageAdapter(A).save(snapshot({...old,txs:[buy,deposit],updated:now-1000,adminUpdated:now-1000}),{merge});
      await sa.syncNow(syncOpts);
      await sb.syncNow(syncOpts);
      const adapter=createLegacyStorageAdapter(B);
      await adapter.save(snapshot(old),{dataChanged:false});
      await adapter.save(snapshot({...old,updated:now}),{merge});
      await sb.syncNow(syncOpts);
      await sa.syncNow(syncOpts);
      await B.flush();B.lock();await B.unlockWithPassword(pw);
      return {before,after:conflicts(B.getData()),other:conflicts(A.getData()),ids:B.getData().txs.map(t=>t.id).sort(),admin:administrativeTimestamp(B.getData()),otherAdmin:administrativeTimestamp(A.getData())};
    }finally{await A.dispose();await B.dispose()}
  },NOW);
  expect(result).toEqual({before:1,after:0,other:0,ids:['buy','deposit'],admin:NOW-1000,otherAdmin:NOW-1000});
});
