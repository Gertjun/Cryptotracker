import {test,expect} from '@playwright/test';

test('legacy-adapter geeft een privacyveilig pre-importoverzicht met aantallen',async({page})=>{
  await page.goto('/');
  const result=await page.evaluate(async()=>{
    const {summarizeLegacyData}=await import('/js/core/legacy-adapter.js');
    return summarizeLegacyData({
      txs:[{id:'tx-1'},{id:'tx-2',del:true}],
      watch:[{id:'w-1'},{id:'w-2'}],
      alerts:[{id:'a-1'}],
      hist:{btc:{'2026-01-01':1,'2026-01-02':2},eth:{'2026-01-01':3}},
      deleted:['tx-old'],
      plans:[{id:'p-1',deleted:true}],
    });
  });
  expect(result).toEqual({transactions:2,collections:4,history:3,deletionMarkers:3});
});


test('legacy-adapter behoudt onbekende data en zet verwijderingen om',async({page})=>{
  await page.goto('/');
  const result=await page.evaluate(async()=>{
    const {convertLegacyDeletions,splitLegacySnapshot}=await import('/js/core/legacy-adapter.js');
    const {applyDeletionLedger}=await import('/js/core/deletions.js');
    const source={
      v:1,updated:1700000000000,deleted:['tx-old'],
      txs:[{id:'tx-live',type:'buy',qty:1},{id:'tx-del',del:true,mod:1700000000123}],
      watch:[{id:'watch-del',del:true,updated:1700000000456}],
      futureField:{keep:['a',1]},
    };
    const converted=convertLegacyDeletions(source);
    const split=splitLegacySnapshot({
      data:source,
      settings:{theme:'dark',gh:{token:'secret-token',repo:'Gertjun/SyncData',path:'old.enc.json',branch:'main',pass:'legacy-secret'}},
      prices:{bitcoin:{price:123}},
      visit:{last:'overview'},
      chartCache:{bitcoin:{ts:1700000000000,pts:[[1,2]]}},
      coreDeviceSettings:{autoLockMinutes:15},
    });
    return {
      sourceUnchanged:!source.__pwaSync && source.deleted[0]==='tx-old',
      unknownPreserved:converted.futureField.keep.join(',')==='a,1',
      txDeletion:converted.__pwaSync.deletions['txs:tx-old'],
      legacyDel:converted.__pwaSync.deletions['txs:tx-del'],
      watchDel:converted.__pwaSync.deletions['watch:watch-del'],
      rootLedger:Object.hasOwn(split.payload,'__pwaSync'),
      rootData:Object.hasOwn(split.payload,'txs'),
      nestedData:Object.hasOwn(split.payload,'data'),
      applied:applyDeletionLedger(structuredClone(split.payload)),
      retained:applyDeletionLedger({
        ...structuredClone(split.payload),
        __pwaSync:{
          ...structuredClone(split.payload.__pwaSync),
          devices:{deviceA:{createdAt:1,lastSeenAt:1,acknowledged:{}}},
        },
      }),
      convertedDeletedFlag:converted.txs.find(x=>x.id==='tx-del').deleted===true,
      settings:split.deviceSettings.app.settings,
      deviceSettings:split.deviceSettings,
      payload:split.payload,
    };
  });
  expect(result.sourceUnchanged).toBe(true);
  expect(result.unknownPreserved).toBe(true);
  expect(result.txDeletion).toBe(1700000000000);
  expect(result.legacyDel).toBe(1700000000123);
  expect(result.watchDel).toBe(1700000000456);
  expect(result.rootLedger).toBe(true);
  expect(result.nestedData).toBe(false);
  expect(result.rootData).toBe(true);
  expect(result.applied.txs).toEqual([{id:'tx-live',type:'buy',qty:1}]);
  expect(result.applied.watch).toEqual([]);
  expect(result.convertedDeletedFlag).toBe(true);
  expect(result.retained.txs.find(x=>x.id==='tx-del').deleted).toBe(true);
  expect(result.retained.watch.find(x=>x.id==='watch-del').deleted).toBe(true);
  expect(result.settings).toEqual({theme:'dark'});
  expect(result.deviceSettings.app.prices.bitcoin.price).toBe(123);
  expect(result.deviceSettings.app.visit).toEqual({last:'overview'});
  expect(result.deviceSettings.app.chartCache).toEqual({bitcoin:{ts:1700000000000,pts:[[1,2]]}});
  expect(JSON.stringify(result.payload)).not.toContain('chartCache');
  expect(result.payload.schema).toBe(1);
  expect(result.payload.v).toBe(1);
  expect(result.deviceSettings.autoLockMinutes).toBe(15);
  expect(result.deviceSettings.github.token).toBe('secret-token');
  expect(result.deviceSettings.github.owner).toBe('Gertjun');
  expect(result.deviceSettings.github.repo).toBe('SyncData');
  expect(result.deviceSettings.github.path).toBe('crypto-portfolio.pwa-core-v1.json');
  expect(result.deviceSettings.github).not.toHaveProperty('pass');
  expect(JSON.stringify(result.payload)).not.toContain('secret-token');
  expect(JSON.stringify(result.payload)).not.toContain('legacy-secret');
});

test('legacy-adapter schrijft serieel, flushes en laat opslagfouten door',async({page})=>{
  await page.goto('/');
  const result=await page.evaluate(async()=>{
    const {createLegacyStorageAdapter}=await import('/js/core/legacy-adapter.js');
    const calls=[];
    let current=null, currentDeviceSettings=null;
    const fake={
      async create(password,payload){calls.push('create');current=payload},
      async setData(payload){calls.push('setData');current=payload},
      async setDeviceSettings(settings){calls.push('deviceSettings');currentDeviceSettings=settings},
      async getDeviceSettings(){return structuredClone(currentDeviceSettings)},
      async flush(){calls.push('flush')},
      getStorageStatus(){return {pending:false,requestedRevision:1,persistedRevision:1}},
      getData(){return structuredClone(current)},
      lock(){calls.push('lock')},
    };
    const adapter=createLegacyStorageAdapter(fake);
    const snapshot={data:{v:1,txs:[],deleted:[]},settings:{gh:{token:'t'}},prices:{},visit:null};
    await Promise.all([adapter.create('password',snapshot),adapter.save({...snapshot,data:{v:1,txs:[{id:'a'}],deleted:[]}})]);
    await adapter.flush();
    const loaded=adapter.load();
    await adapter.lock();
    const failed=createLegacyStorageAdapter({...fake,async setData(){throw new Error('quota')}});
    let error='';
    try{await failed.save(snapshot)}catch(e){error=e.message}
    return {calls,loaded,error};
  });
  expect(result.calls).toEqual(['create','deviceSettings','flush','setData','deviceSettings','flush','flush','flush','lock']);
  expect(result.loaded.txs).toEqual([{id:'a'}]);
  expect(result.error).toBe('quota');
});

test('sessielock weigert ontbrekende Web Locks en bezette sessie',async({page})=>{
  await page.goto('/');
  const result=await page.evaluate(async()=>{
    const {withExclusiveSessionLock}=await import('/js/core/legacy-adapter.js');
    let missing='',busy='';
    try{await withExclusiveSessionLock(()=>{},null)}catch(e){missing=e.message}
    try{await withExclusiveSessionLock(()=>{},{
      request:async(name,options,callback)=>callback(null),
    })}catch(e){busy=e.message}
    const ok=await withExclusiveSessionLock(()=>42,{
      request:async(name,options,callback)=>callback({name}),
    });
    return {missing,busy,ok};
  });
  expect(result.missing).toContain('blijft gesloten');
  expect(result.busy).toContain('al actief');
  expect(result.ok).toBe(42);
});


test('legacy-adapter koppelt bestaande passkey aan de Core-datasleutel via de Core-API',async({page})=>{
  await page.goto('/');
  const result=await page.evaluate(async()=>{
    const {createLegacyStorageAdapter}=await import('/js/core/legacy-adapter.js');
    const coreDataKey={marker:'core-data-key'};
    const fakeVault={
      async setData(){}, async flush(){}, getData(){return{}},
      getDataKey(){return coreDataKey},
    };
    const adapter=createLegacyStorageAdapter(fakeVault);
    let received=null;
    const biometric={async enrollExisting(key){received=key;return 'enrolled'}};
    const outcome=await adapter.enrollExistingPasskey(biometric);
    return {sameKey:received===coreDataKey,outcome};
  });
  expect(result).toEqual({sameKey:true,outcome:'enrolled'});
});


test('Cryptotracker merge is deterministic for equal timestamps and preserves disjoint settings edits',async({page})=>{
  await page.goto('/');
  const result=await page.evaluate(()=>{
    const merge=window.CryptoPortfolioLegacy.merge;
    const a={
      v:1,deleted:[],
      txs:[{id:'same-tx',mod:100,note:'from-a'}],
      cfg:{mod:500,theme:'dark',unit:'EUR'},
      watch:[{id:'same-watch',mod:100,name:'A'}],
      goals:[{id:'deleted-goal',mod:100,del:false}],
      hist:{btc:{'2026-01-01':[1767225600000,100]}},
    };
    const b={
      v:1,deleted:[],
      txs:[{id:'same-tx',mod:100,note:'from-b'}],
      cfg:{mod:500,currency:'EUR',unit:'USD'},
      watch:[{id:'same-watch',mod:100,name:'B'}],
      goals:[{id:'deleted-goal',mod:100,del:true}],
      hist:{eth:{'2026-01-01':[1767225600000,200]}},
    };
    const ab=merge(a,b),ba=merge(b,a);
    const select=x=>({
      tx:x.txs.find(t=>t.id==='same-tx'),
      cfg:x.cfg,
      watch:x.watch.find(w=>w.id==='same-watch'),
      goal:x.goals.find(g=>g.id==='deleted-goal'),
      hist:Object.keys(x.hist).sort(),
    });
    return {ab:select(ab),ba:select(ba)};
  });
  expect(result.ab).toEqual(result.ba);
  expect(result.ab.cfg).toMatchObject({theme:'dark',currency:'EUR',mod:500});
  expect(result.ab.cfg.unit).toBe('USD');
  expect(result.ab.goal.del).toBe(true);
  expect(result.ab.hist).toEqual(['btc','eth']);
});

test('Cryptotracker merge never resurrects a deleted transaction',async({page})=>{
  await page.goto('/');
  const result=await page.evaluate(()=>{
    const merge=window.CryptoPortfolioLegacy.merge;
    const local={txs:[],deleted:['gone'],updated:200};
    const remote={txs:[{id:'gone',mod:999,note:'stale device'}],deleted:[],updated:100};
    const ab=merge(local,remote),ba=merge(remote,local);
    return {ab:ab.txs,ba:ba.txs,deletedA:ab.deleted,deletedB:ba.deleted};
  });
  expect(result.ab).toEqual([]);
  expect(result.ba).toEqual([]);
  expect(result.deletedA).toContain('gone');
  expect(result.deletedB).toContain('gone');
});


test('Core deletion ledger retains tombstones for offline devices and rejects stale resurrection',async({page})=>{
  await page.goto('/');
  const result=await page.evaluate(async()=>{
    const {reconcileData,allDevicesAcknowledged,deactivateDevice,applyDeletionLedger}=await import('/js/core/deletions.js');
    const key='txs:deleted-on-another-device';
    const state={
      version:1,
      deletions:{[key]:100},
      devices:{
        active:{createdAt:1,lastSeenAt:200,acknowledged:{[key]:100}},
        offline:{createdAt:2,lastSeenAt:50,acknowledged:{}},
      },
    };
    const local={txs:[],deleted:[],__pwaSync:state};
    const staleRemote={txs:[{id:'deleted-on-another-device',mod:999,note:'stale offline copy'}],deleted:[]};
    const merged=reconcileData(local,staleRemote,(a,b)=>window.CryptoPortfolioLegacy.merge(a,b));
    const before=allDevicesAcknowledged(merged.__pwaSync,key);
    const afterDeactivation=deactivateDevice(merged.__pwaSync,'offline',300);
    const after=allDevicesAcknowledged(afterDeactivation,key);
    const cleaned=applyDeletionLedger({
      txs:[{id:'deleted-on-another-device',deleted:true,updatedAt:100}],
      __pwaSync:afterDeactivation,
    });
    return {mergedTxs:merged.txs,before,after,cleanedTxs:cleaned.txs};
  });
  expect(result.mergedTxs).toEqual([]);
  expect(result.before).toBe(false);
  expect(result.after).toBe(true);
  expect(result.cleanedTxs).toEqual([]);
});


test('legacy-adapter bewaart grafiekcache uitsluitend in versleutelde Core-device-settings',async({page})=>{
  await page.goto('/');
  const result=await page.evaluate(async()=>{
    const {createLegacyStorageAdapter}=await import('/js/core/legacy-adapter.js');
    let settings={autoLockMinutes:5,app:{settings:{theme:'dark'},prices:{bitcoin:{price:1}}}};
    const calls=[];
    const vault={
      async setDeviceSettings(value){settings=structuredClone(value);calls.push('write')},
      async getDeviceSettings(){return structuredClone(settings)},
      async flush(){calls.push('flush')},
      getStorageStatus(){return {pending:false,requestedRevision:2,persistedRevision:2}},
      getData(){return {txs:[]}},
      async setData(){},
    };
    const adapter=createLegacyStorageAdapter(vault);
    const chartCache={bitcoin:{ts:1700000000000,pts:[[1,2]]}};
    const stored=await adapter.saveChartCache(chartCache);
    return {stored,settings,calls};
  });
  expect(result.stored).toEqual({bitcoin:{ts:1700000000000,pts:[[1,2]]}});
  expect(result.settings.app.chartCache).toEqual(result.stored);
  expect(result.settings.app.settings).toEqual({theme:'dark'});
  expect(result.calls).toEqual(['write','flush']);
});

test('W60 onafhankelijke instellingenwijzigingen en reset blijven behouden',async({page})=>{
  await page.goto('/');
  const r=await page.evaluate(()=>{
    const base={mod:100,cgKey:'old',hcols:{order:['a']}};
    const a=updateConfigField(base,'hcols',{order:['b']},200);
    const b=updateConfigField(base,'cgKey','new',300);
    const ab=mergeConfig(a,b),ba=mergeConfig(b,a);
    const reset=updateConfigField(ab,'hcols',undefined,400);
    const x=mergeConfig(reset,a),y=mergeConfig(a,reset);
    const old={mod:100,cgKey:'old',hcols:{order:['a']}};
    return{ab,ba,x,y,legacy:mergeConfig(reset,old),repeat:mergeConfig(ab,ab),changed:sig({txs:[],cfg:ab})!==sig({txs:[],cfg:{...ab,cgKey:'different'}})};
  });
  expect(r.ab).toEqual(r.ba);expect(r.ab).toEqual(r.repeat);
  expect(r.ab.cgKey).toBe('new');expect(r.ab.hcols.order).toEqual(['b']);
  expect(r.x).toEqual(r.y);expect(r.x).not.toHaveProperty('hcols');expect(r.legacy).not.toHaveProperty('hcols');
  expect(r.changed).toBe(true);
});
