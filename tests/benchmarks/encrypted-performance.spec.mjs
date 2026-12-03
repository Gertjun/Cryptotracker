import {test,expect} from '@playwright/test';
import {createHash} from 'node:crypto';
import {routeCG,routeFng} from '../mock.mjs';
import {NOW,fixture,validateFixture} from './fixture.mjs';

const password='synthetic encrypted benchmark password';
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const metrics=['gateMs','unlockMs','warmUnlockMs','lockMs','gateRequests','unlockRequests','warmUnlockRequests','externalRequests'];

for(const [n,coins] of [[40,4],[600,8]]){
  test('WP8.8: versleutelde kluis en wachtwoordheropening op '+n+' transacties',async({browser},info)=>{
    const input=validateFixture(fixture(n,coins)), expected=digest(input.data.txs);
    const profile=info.project.use;
    const opts=Object.fromEntries(['viewport','deviceScaleFactor','isMobile','hasTouch','userAgent','screen'].filter(k=>profile[k]!==undefined).map(k=>[k,profile[k]]));
    const samples={baseline:[],candidate:[]};
    for(let i=0;i<5;i++){
      for(const variant of i%2===0?['baseline','candidate']:['candidate','baseline']){
        const label=info.project.name+' n='+n+' '+variant+' #'+(i+1);
        console.log('WP8.8 ENCRYPTED SAMPLE '+label);
        const context=await browser.newContext({...opts,baseURL:'http://localhost:4173',serviceWorkers:'block',colorScheme:'dark'});
        let failed=false;
        try{
          const path=variant==='baseline'?'/.perf-baseline/index.html':'/index.html';
          const requests=[], errors=[];
          const openPage=async()=>{
            const page=await context.newPage();
            page.setDefaultTimeout(15000);
            page.on('pageerror',e=>errors.push(e.message));
            page.on('request',r=>requests.push(new URL(r.url()).origin+new URL(r.url()).pathname));
            await page.route('**/*',r=>new URL(r.request().url()).origin==='http://localhost:4173'?r.continue():r.abort());
            await routeCG(page,null,NOW);await routeFng(page,NOW);
            await page.clock.setFixedTime(NOW);
            await page.addInitScript(()=>{globalThis.__cgFast=true});
            return page;
          };
          const seed=await openPage();
          await seed.goto(path);
          await seed.waitForFunction(()=>window.PWACoreV1?.runtime&&!window.PWACoreV1.runtime.isActive());
          // Seed uitsluitend buiten de meting, via de officiële versleutelde
          // vault-API. Geen legacy-testmodus, geen echte accounts/remote data.
          await seed.evaluate(async({input,password})=>{
            const {vault,legacyAdapter}=window.PWACoreV1;
            const {payload,deviceSettings}=legacyAdapter.splitLegacySnapshot({
              data:input.data,settings:input.settings,prices:input.prices,chartCache:input.cache,
              coreDeviceSettings:{syncEnabled:false,autoLockMinutes:5}
            });
            await vault.create(password,payload);
            await vault.setDeviceSettings(deviceSettings);
            await vault.flush();
            vault.lock();
          },{input,password});
          await seed.close();
          requests.length=0;
          const page=await openPage();
          const start=performance.now();
          await page.goto(path,{waitUntil:'load'});
          await expect(page.locator('#core-unlock-password')).toBeVisible();
          await page.waitForFunction(()=>window.PWACoreV1?.runtime&&!window.PWACoreV1.vault.isUnlocked());
          const gateMs=performance.now()-start,gateRequests=requests.length;
          const unlock=async()=>{
            await page.locator('#core-unlock-password').fill(password);
            const before=performance.now(),count=requests.length;
            await page.locator('#core-unlock-form button[type=submit]').click();
            await page.waitForFunction(()=>window.PWACoreV1?.runtime?.isActive()===true);
            await expect(page.locator('#pchart .pc-plot')).toBeVisible();
            const elapsed=performance.now()-before;
            await page.waitForFunction(()=>!priceBusy&&!cgActive&&!Object.keys(chartInflight).length);
            const snapshot=await page.evaluate(async()=>{
              const {vault,runtime}=window.PWACoreV1;
              await vault.flush();
              const data=vault.getData();
              return {txs:data.txs,admin:data.adminUpdated,unlocked:vault.isUnlocked(),sync:runtime.getSyncInfo(),integrity:transactionIntegrityError()};
            });
            expect(snapshot.unlocked).toBe(true);
            expect(snapshot.sync.enabled).toBe(false);
            expect(snapshot.integrity).toBeNull();
            expect(snapshot.admin).toBe(input.data.adminUpdated);
            expect(digest(snapshot.txs)).toBe(expected);
            return {elapsed,requests:requests.length-count};
          };
          const first=await unlock();
          const lockedAt=performance.now();
          await page.evaluate(()=>window.PWACoreV1.runtime.lock());
          await expect(page.locator('#core-unlock-password')).toBeVisible();
          expect(await page.evaluate(()=>window.PWACoreV1.vault.isUnlocked())).toBe(false);
          const lockMs=performance.now()-lockedAt;
          const warm=await unlock();
          expect(errors).toEqual([]);
          expect(requests.some(url=>url.startsWith('https://api.github.com/'))).toBe(false);
          samples[variant].push({gateMs,unlockMs:first.elapsed,warmUnlockMs:warm.elapsed,lockMs,
            gateRequests,unlockRequests:first.requests,warmUnlockRequests:warm.requests,
            externalRequests:requests.filter(url=>!url.startsWith('http://localhost:4173/')).length});
        }catch(error){failed=true;console.error('WP8.8 ENCRYPTED failed '+label+' '+error.message);throw error}
        finally{try{await context.close()}catch(e){if(!failed)throw e}}
      }
    }
    const summary={};
    for(const variant of ['baseline','candidate']){
      summary[variant]={};
      for(const key of metrics){
        const values=samples[variant].map(row=>row[key]).sort((a,b)=>a-b);
        summary[variant][key]={min:values[0],median:values[2],max:values[4]};
      }
    }
    const reviewRequired=metrics.filter(k=>summary.candidate[k].median>summary.baseline[k].median*(k.endsWith('Ms')?1.1:1));
    const result={profile:info.project.name,n,txDigest:expected,summary,reviewRequired,samples};
    console.log('WP8.8 ENCRYPTED '+JSON.stringify({...result,samples:undefined}));
    await info.attach('encrypted-performance',{body:JSON.stringify(result,null,2),contentType:'application/json'});
  });
}
