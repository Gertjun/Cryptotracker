// Versleutelde GitHub-synchronisatie tussen twee apparaten (met een nep-GitHub)
import {test,expect} from '@playwright/test';
import {openApp,seedTransactions} from './helpers.mjs';

test.describe.configure({mode:'serial'});
test.beforeEach(()=>test.skip(test.info().project.name!=='laptop','één keer is genoeg (laptop)'));

function fakeGitHub(){let file=null,sha=0;
  return async page=>page.route('https://api.github.com/**',async r=>{const q=r.request(),acc=q.headers()['accept']||'';
    if(q.method()==='GET'){if(/\/commits/.test(q.url()))return r.fulfill({json:[]});
      if(!file)return r.fulfill({status:404,body:'{}'});if(acc.includes('raw'))return r.fulfill({status:200,body:file});
      return r.fulfill({json:{sha:'s'+sha,encoding:'base64',content:Buffer.from(file).toString('base64')}})}
    if(q.method()==='PUT'){const j=JSON.parse(q.postData());file=Buffer.from(j.content,'base64').toString();sha++;return r.fulfill({json:{content:{sha:'s'+sha}}})}
    return r.continue()})}
async function syncSettled(page){
 await page.waitForFunction(()=>!syncing&&!syncAgain);
 await page.evaluate(async()=>{clearTimeout(syncTimer);syncTimer=null;await syncNow(false)});
 await page.waitForFunction(()=>!syncing&&!syncAgain&&syncState.s==='ok');
}
const GH={token:'t',repo:'u/r',pass:'geheim123',branch:'main',path:'portfolio.json'};

test('transacties, portefeuilles en verwijderen komen op het andere apparaat aan',async({browser})=>{
  const gh=fakeGitHub();
  const dev=async()=>{const ctx=await browser.newContext({viewport:{width:1280,height:800}});const p=await ctx.newPage();await gh(p);await openApp(p);
    await p.evaluate(g=>{Object.assign(settings.gh,g);saveSettings()},GH);return p};
  const A=await dev();await seedTransactions(A);
  await A.evaluate(()=>{data.portfolios=[{id:'pP',name:'Partner',mod:Date.now()}];
    data.txs.push({id:'pt1',pf:'pP',type:'buy',coinId:'ethereum',name:'Ethereum',symbol:'eth',qty:0.1,price:3000,fee:1,date:'2026-10-01',created:Date.now(),mod:Date.now()});saveData()});
  await syncSettled(A);
  // Check the actual remote snapshot, not a prior green status.
  expect(await A.evaluate(async()=>{const remote=await CryptoPortfolioLegacy.readLegacyRemote();return {n:remote?.txs?.length,partner:remote?.portfolios?.some(p=>p.id==='pP'&&!p.del)}})).toEqual({n:85,partner:true});
  // het bestand op GitHub is versleuteld
  const B=await dev();await syncSettled(B);
  expect(await B.evaluate(()=>({n:data.txs.length,pfs:pfList().map(p=>p.name),partner:withPf('pP',()=>TX().length)}))).toEqual({n:85,pfs:['Mijn portefeuille','Partner'],partner:1});
  // verwijderen op A komt ook op B aan
  A.once('dialog',d=>d.accept());await A.evaluate(()=>delPf('pP'));await syncSettled(A);
  await syncSettled(B);
  expect(await B.evaluate(()=>({n:data.txs.length,pfs:pfList().length}))).toEqual({n:84,pfs:1});
});

test('nieuw apparaat koppelen met koppelcode en pincode',async({browser})=>{
  const gh=fakeGitHub();
  const dev=async()=>{const ctx=await browser.newContext({viewport:{width:1280,height:800}});const p=await ctx.newPage();await gh(p);await openApp(p);return p};
  const A=await dev();await A.evaluate(g=>{Object.assign(settings.gh,g);saveSettings()},GH);await seedTransactions(A);
  await syncSettled(A);
  await A.evaluate(()=>openSettings());await A.locator('[data-act=pairout]').click();
  const code=await A.locator('#pair_out').inputValue(),pin=await A.locator('.pair-pin').textContent();
  expect(code).toMatch(/^PWA-CORE-PAIR-2:/);expect(code).not.toContain('geheim123');
  expect(pin.replace(/-/g,'')).toMatch(/^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{16}$/);
  const syncFields=await A.evaluate(async({code,pin})=>Object.keys((await readPairCode(code,pin)).syncConfig).sort(),{code,pin});
  expect(syncFields).toEqual(['branch','owner','path','repo','token']);
  const expiry=await A.evaluate(async({code,pin})=>{try{await readPairCode(code,pin,Date.now()+180000);return false}catch(e){return /verlopen/.test(e.message)}},{code,pin});
  expect(expiry).toBe(true);
  const legacy=await A.evaluate(async pin=>{try{await readPairCode('CPK1.legacy',pin);return false}catch(e){return /oude koppelcode wordt niet meer geaccepteerd/.test(e.message)}},pin);
  expect(legacy).toBe(true);
  const B=await dev();
  await B.locator('[data-act=pairopen]').click();
  const wrongPinRejected=await B.evaluate(async code=>{
    try{await readPairCode(code,'AAAA-AAAA-AAAA-AAAA');return false}
    catch(error){return /pincode klopt niet/i.test(error.message)}
  },code);
  expect(wrongPinRejected).toBe(true);
  await B.fill('#pair_in',code);
  await B.fill('#pair_pin',pin.toLowerCase());await B.fill('#pair_pass',GH.pass);await B.locator('[data-act=pairin]').click();
  await B.waitForFunction(()=>syncState.s==='ok'&&data.txs.length===84);
  expect(await B.evaluate(()=>({repo:settings.gh.repo,pass:settings.gh.pass}))).toEqual({repo:GH.repo,pass:GH.pass});
});


test('wijziging van een bestaande historische koersdag wordt herkend',async({page})=>{
  await openApp(page);
  const r=await page.evaluate(()=>{
    const a={txs:[],deleted:[],hist:{bitcoin:{20000:[20000*86400000,100]}}};
    const b={txs:[],deleted:[],hist:{bitcoin:{20000:[20000*86400000,101]}}};
    return{before:sig(a),after:sig(b),different:sig(a)!==sig(b)};
  });
  expect(r.different).toBe(true);
  expect(r.before).not.toBe(r.after);
});

test('W60 koershistorie convergeert bij gelijke tijdstippen en verschillende mergevolgorde',async({page})=>{
  await openApp(page);
  const r=await page.evaluate(()=>{
    const d=20000,t=d*86400000;
    const a={txs:[],deleted:[],hist:{bitcoin:{[d]:[t,110]}}},b={txs:[],deleted:[],hist:{bitcoin:{[d]:[t,100]}}},c={txs:[],deleted:[],hist:{bitcoin:{[d]:[t+60000,90],[d+1]:[t+86400000,120]}}};
    const ab=merge(a,b),ba=merge(b,a),abc=merge(ab,c),cba=merge(c,ba);
    data.hist={};addHist('bitcoin',[[t,110],[t,100]]);
    return{ab:ab.hist,ba:ba.hist,abc:abc.hist,cba:cba.hist,repeat:merge(abc,abc).hist,local:data.hist.bitcoin[d]};
  });
  expect(r.ab).toEqual(r.ba);expect(r.abc).toEqual(r.cba);expect(r.abc).toEqual(r.repeat);
  expect(r.abc.bitcoin[20000][1]).toBe(100);expect(r.abc.bitcoin[20001][1]).toBe(120);expect(r.local[1]).toBe(100);
});
