// WP8.9/WP9.4: echte HTTPS-upgrade en versleutelde administratieve gegevens.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, extname, join, sep } from 'node:path';
import { createServer } from 'node:https';
import { execFileSync } from 'node:child_process';
import { fixture, validateFixture, NOW } from './benchmarks/fixture.mjs';
import { routeCG, routeFng } from './mock.mjs';

assert.ok(process.argv[2],'Vaste baseline-checkout vereist');
let root=resolve(process.argv[2]);
const candidate=resolve('..');
const temp=await mkdtemp(join(tmpdir(),'cpt-upgrade-'));
let browser,context,server;
try{
  const key=join(temp,'key.pem'),cert=join(temp,'cert.pem');
  execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-keyout',key,'-out',cert,'-days','1','-subj','/CN=localhost','-addext','subjectAltName=DNS:localhost'],{stdio:'ignore'});
  const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.webp':'image/webp','.ico':'image/x-icon'};
  server=createServer({key:await readFile(key),cert:await readFile(cert)},async(req,res)=>{
    const path=new URL(req.url,'https://localhost').pathname;
    if(path==='/crypto/test-install.html')return res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'}).end('<!doctype html><title>Synthetic installation</title>');
    if(!path.startsWith('/crypto/'))return res.writeHead(404).end();
    const relative=path.slice('/crypto/'.length)||'index.html',file=resolve(root,relative);
    if(!file.startsWith(root+sep)||!types[extname(file)])return res.writeHead(404).end();
    try{const bytes=await readFile(file);res.writeHead(200,{'Content-Type':types[extname(file)],'Cache-Control':'no-store'}).end(bytes)}
    catch{res.writeHead(404).end()}
  });
  await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok)});
  const origin='https://localhost:'+server.address().port,scope=origin+'/crypto/';
  // Alleen deze geïsoleerde synthetische context gebruikt de lokale testcertificaat-uitzondering.
  browser=await chromium.launch({args:['--ignore-certificate-errors']});
  context=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'allow',ignoreHTTPSErrors:true,colorScheme:'dark'});
  await context.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const page=await context.newPage(),errors=[],github=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(r.url().startsWith('https://api.github.com/'))github.push(r.method())});
  page.setDefaultTimeout(15000);
  await page.clock.setFixedTime(NOW);
  await page.addInitScript(()=>{globalThis.__cgFast=true});
  await routeCG(page,null,NOW);await routeFng(page,NOW);
  const oldCache='crypto-portfolio-5.7.0-core1.5.0',newCache='crypto-portfolio-5.8.0-core1.6.0',sibling='shell:/sibling/:1.0.0';
  const password='Synthetic encrypted upgrade password 42';
  await page.goto(scope+'test-install.html');
  await page.evaluate(async()=>{await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'})});
  await page.waitForFunction(async()=>{const r=await navigator.serviceWorker.getRegistration();return !!(r?.active?.state==='activated'&&navigator.serviceWorker.controller&&!r.installing&&!r.waiting)},null,{timeout:30000});
  await page.goto(scope);
  await page.waitForFunction(()=>window.PWACoreV1?.runtime&&!window.PWACoreV1.runtime.isActive());
  const input=validateFixture(fixture(40,4));input.settings.privacy=false;
  await page.evaluate(async({input,password})=>{
    const {vault,legacyAdapter}=window.PWACoreV1;
    const {payload,deviceSettings}=legacyAdapter.splitLegacySnapshot({data:input.data,settings:input.settings,prices:input.prices,chartCache:input.cache,coreDeviceSettings:{syncEnabled:false,autoLockMinutes:5}});
    await vault.create(password,payload);await vault.setDeviceSettings(deviceSettings);await vault.flush();vault.lock();
  },{input,password});
  await page.reload();
  const unlock=async()=>{
    await page.locator('#core-unlock-password').fill(password);
    await page.locator('#core-unlock-form button[type=submit]').click();
    await page.waitForFunction(()=>window.PWACoreV1?.runtime?.isActive()===true);
    await page.locator('#pchart .pc-plot').waitFor();
  };
  const snapshot=async()=>page.evaluate(async()=>{
    const {vault,runtime}=window.PWACoreV1;await vault.flush();const d=vault.getData();
    return {txs:d.txs,deleted:d.deleted,admin:d.adminUpdated,integrity:transactionIntegrityError(),sync:runtime.getSyncInfo().enabled,core:runtime.getInfo().coreVersion};
  });
  const comparable=({core,...data})=>data;
  await unlock();await page.waitForFunction(()=>APP_VERSION.startsWith('5.7.0 '));
  const before=await snapshot();assert.equal(before.integrity,null);assert.equal(before.sync,false);assert.equal(before.admin,input.data.adminUpdated);assert.deepEqual(before.txs,input.data.txs);
  await page.evaluate(async name=>{const c=await caches.open(name);await c.put('/sibling/index.html',new Response('sibling-marker'))},sibling);
  assert.ok((await page.evaluate(()=>caches.keys())).includes(oldCache));
  root=candidate;
  await page.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();await r.update()});
  await page.waitForFunction(async({oldCache,newCache,sibling})=>{const keys=await caches.keys();return !keys.includes(oldCache)&&keys.includes(newCache)&&keys.includes(sibling)},{oldCache,newCache,sibling},{timeout:30000});
  const update=page.locator('button.app-ver.upd:visible, #upd button[data-act=reload]:visible').first();
  await update.waitFor();await update.click();
  await page.locator('#core-unlock-password').waitFor();
  await page.waitForFunction(()=>APP_VERSION.startsWith('5.8.0 '));
  assert.equal(await page.evaluate(async name=>(await (await caches.open(name)).match('/sibling/index.html')).text(),sibling),'sibling-marker');
  await unlock();const upgraded=await snapshot();assert.equal(upgraded.core,'1.6.0');assert.deepEqual(comparable(upgraded),comparable(before));
  await page.evaluate(()=>window.PWACoreV1.runtime.lock());await page.locator('#core-unlock-password').waitFor();
  await context.setOffline(true);
  await page.reload({waitUntil:'load'});await unlock();assert.deepEqual(comparable(await snapshot()),comparable(before));
  // Echte administratieve mutatie via normale formulierbediening, niet via test-legacy.
  await page.locator('[data-act=addcash]:visible').first().click();
  await page.locator('#f_amount').fill('123,45');
  await page.locator('#f_note').fill('Synthetische offline storting');
  await page.locator('[data-act=savetx]').click();
  await page.waitForFunction(()=>data.txs.some(t=>t.note==='Synthetische offline storting'));
  const after=await snapshot();assert.equal(after.txs.length,before.txs.length+1);assert.equal(after.integrity,null);assert.equal(after.sync,false);
  for(const tx of before.txs)assert.deepEqual(after.txs.find(t=>t.id===tx.id),tx);
  const added=after.txs.find(t=>t.note==='Synthetische offline storting');assert.equal(added.type,'deposit');assert.equal(added.amount,123.45);
  await page.evaluate(()=>window.PWACoreV1.runtime.lock());await page.locator('#core-unlock-password').waitFor();
  await page.reload({waitUntil:'load'});await unlock();assert.deepEqual(await snapshot(),after);
  assert.deepEqual(errors,[]);assert.deepEqual(github,[]);
  console.log('PASS WP9.4 Crypto: 5.7.0/Core1.5.0 → 5.8.0/Core1.6.0, echte HTTPS-update, versleutelde administratie, siblingcache, offline storting en heropening');
}finally{
  await context?.close();await browser?.close();
  if(server?.listening)await new Promise(r=>server.close(r));
  await rm(temp,{recursive:true,force:true});
}
