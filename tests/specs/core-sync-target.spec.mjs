import {test,expect} from '@playwright/test';

test('WP8.2: bestemmingswissel wacht op vrije sync, wist oude bevestiging en behoudt gelijktijdige save',async({page})=>{
  const pw='synthetic connection test password';
  const calls=[], files=new Map();
  let blockOld=false, oldReadBlocked=false, releaseOld;
  const oldGate=new Promise(resolve=>{releaseOld=resolve});
  let failNew=true;
  await page.route('https://api.coingecko.com/**',r=>r.fulfill({json:{}}));
  await page.route('https://api.alternative.me/**',r=>r.fulfill({json:{data:[]}}));
  await page.route('https://api.github.com/**',async route=>{
    const req=route.request(),u=new URL(req.url()), method=req.method();
    const headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET, PUT, OPTIONS',
      'access-control-allow-headers':'authorization,accept,x-github-api-version,content-type'};
    if(method==='OPTIONS')return route.fulfill({status:204,headers});
    const repo=u.pathname.split('/')[3];
    expect(['old','new']).toContain(repo);
    expect(u.pathname).toBe('/repos/synthetic/'+repo+'/contents/crypto-portfolio.pwa-core-v1.json');
    calls.push({repo,method});
    if(repo==='old'&&method==='GET'&&blockOld){oldReadBlocked=true;await oldGate}
    if(repo==='new'&&failNew)return route.fulfill({status:403,headers,json:{message:'synthetic refusal'}});
    const current=files.get(repo);
    if(method==='GET')return current
      ? route.fulfill({headers,json:{sha:current.sha,encoding:'base64',content:current.content}})
      : route.fulfill({status:404,headers,json:{}});
    if(method==='PUT'){
      const body=req.postDataJSON();
      if((body.sha||null)!==(current?.sha||null))return route.fulfill({status:409,headers,json:{}});
      const sha=repo+'-'+((current?.version||0)+1);
      files.set(repo,{sha,content:body.content,version:(current?.version||0)+1});
      return route.fulfill({headers,json:{content:{sha}}});
    }
    return route.fulfill({status:405,headers,json:{}});
  });
  await page.goto('/index.html');
  await page.locator('#core-password').fill(pw);
  await page.locator('#core-password-confirm').fill(pw);
  await page.locator('[data-core-action=empty]').click();
  await page.waitForFunction(()=>window.PWACoreV1?.runtime?.isActive()===true);
  const old={owner:'synthetic',repo:'old',token:'fake-old',branch:'main'};
  const next={owner:'synthetic',repo:'new',token:'fake-new',branch:'main'};
  await page.evaluate(c=>window.PWACoreV1.runtime.updateGitHub(c),old);
  const meta=()=>page.evaluate(()=>window.PWACoreV1.vault.getSyncMeta());
  const first=await meta();
  expect(first.sha).toMatch(/^old-/);
  expect(first.lastSyncAt).toBeGreaterThan(0);

  blockOld=true;
  await page.evaluate(()=>{window.__oldSync=window.PWACoreV1.runtime.syncNow(true)});
  try{
    await expect.poll(()=>oldReadBlocked).toBe(true);
    const rejected=await page.evaluate(async c=>{
      try{await window.PWACoreV1.runtime.updateGitHub(c);return ''}catch(e){return e.message}
    },next);
    expect(rejected).toContain('Probeer de instellingen daarna opnieuw');
    expect(calls.some(c=>c.repo==='new')).toBe(false);
    expect(await page.evaluate(async()=> (await window.PWACoreV1.vault.getDeviceSettings()).github.repo)).toBe('old');
  }finally{blockOld=false;releaseOld()}
  await page.evaluate(()=>window.__oldSync);
  const afterOld=calls.length;
  const changed=await page.evaluate(async c=>{
    const {runtime,vault}=window.PWACoreV1;
    const snapshot=window.CryptoPortfolioLegacy.snapshot();
    const now=Date.now();
    snapshot.data.txs.push({id:'switch-deposit',type:'deposit',amount:123,date:'2026-10-01',mod:now});
    snapshot.data.updated=now;snapshot.data.adminUpdated=now;
    const [change,save]=await Promise.allSettled([runtime.updateGitHub(c),runtime.save(snapshot)]);
    await vault.flush();
    const persisted=await vault.getDeviceSettings();
    return {change:change.status,save:save.status,repo:persisted.github.repo,
      meta:vault.getSyncMeta(),info:runtime.getSyncInfo(),ids:vault.getData().txs.map(t=>t.id),
      admin:vault.getData().adminUpdated,expectedAdmin:now};
  },next);
  expect(changed.change).toBe('rejected');
  expect(changed.save).toBe('fulfilled');
  expect(changed.repo).toBe('new');
  expect(changed.meta).toMatchObject({sha:null,lastSyncAt:null,dirty:true});
  expect(changed.info).toMatchObject({lastSyncAt:null,dirty:true});
  expect(changed.ids).toContain('switch-deposit');
  expect(changed.admin).toBe(changed.expectedAdmin);
  expect(calls.slice(afterOld).every(c=>c.repo==='new')).toBe(true);
  expect(calls.slice(afterOld).filter(c=>c.method==='PUT')).toHaveLength(0);

  failNew=false;
  await page.evaluate(()=>window.PWACoreV1.runtime.syncNow(false));
  const synced=await meta();
  expect(synced.sha).toMatch(/^new-/);
  expect(synced.dirty).toBe(false);
  expect(synced.lastSyncAt).toBeGreaterThan(0);
  expect(files.has('new')).toBe(true);
  expect(calls.slice(afterOld).every(c=>c.repo==='new')).toBe(true);
  const remote=await page.evaluate(async raw=>window.PWACoreV1.vault.decryptRemote(JSON.parse(raw)),Buffer.from(files.get('new').content,'base64').toString());
  expect(remote.txs.map(t=>t.id)).toContain('switch-deposit');
  expect(remote.adminUpdated).toBe(changed.expectedAdmin);

  // Alleen het token wisselen is geen nieuwe bestemming. Een mislukte
  // verbinding mag de laatst geldige bevestiging van diezelfde bestemming bewaren.
  failNew=true;
  const tokenResult=await page.evaluate(async c=>{
    try{await window.PWACoreV1.runtime.updateGitHub({...c,token:'fake-renewed'});return 'ok'}catch{return 'error'}
  },next);
  expect(tokenResult).toBe('error');
  expect(await meta()).toMatchObject({sha:synced.sha,lastSyncAt:synced.lastSyncAt,dirty:false});
});
