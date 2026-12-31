// Wachtwoordregels, synchroniseren bij het verlaten van de app, tabbladen en de gegevensversie
import {test,expect} from '@playwright/test';
import {openApp} from './helpers.mjs';

test.beforeEach(()=>test.skip(test.info().project.name!=='laptop','één keer is genoeg (laptop)'));

// Nep-GitHub: houdt één bestand bij en telt het aantal keer opslaan
function fakeGitHub(state={file:null,puts:0}){
  return async page=>page.route('https://api.github.com/**',async r=>{const q=r.request(),acc=q.headers()['accept']||'';
    if(q.method()==='GET'){if(/\/commits/.test(q.url()))return r.fulfill({json:[]});
      if(!state.file)return r.fulfill({status:404,body:'{}'});if(acc.includes('raw'))return r.fulfill({status:200,body:state.file});
      return r.fulfill({json:{sha:'s'+state.puts,encoding:'base64',content:Buffer.from(state.file).toString('base64')}})}
    if(q.method()==='PUT'){const j=JSON.parse(q.postData());state.file=Buffer.from(j.content,'base64').toString();state.puts++;return r.fulfill({json:{content:{sha:'s'+state.puts}}})}
    return r.continue()})}

test('nieuw versleutelwachtwoord moet minimaal 12 tekens zijn, met indicator en oogje',async({page})=>{
  const st={file:null,puts:0};await fakeGitHub(st)(page);await openApp(page);
  await page.evaluate(()=>openSettings());
  await page.fill('#s_repo','u/r');await page.fill('#s_token','t');
  await page.locator('#s_pass').pressSequentially('kort123');
  await expect(page.locator('#s_pass_str')).toContainText('Te kort');
  await page.locator('[data-act=savesync]').click();
  await expect(page.locator('#s_pass_err')).toContainText('minimaal 12 tekens');
  expect(await page.evaluate(()=>settings.gh.pass)).toBe('');
  // oogje
  await page.locator('[data-act=pweye][data-for=s_pass]').click();
  await expect(page.locator('#s_pass')).toHaveAttribute('type','text');
  await expect(page.locator('[data-act=pweye][data-for=s_pass]')).toHaveAttribute('aria-pressed','true');
  await page.fill('#s_pass','paars konijn op de fiets');
  await expect(page.locator('#s_pass_str')).toHaveText('Sterk');
  await page.locator('[data-act=savesync]').click();
  await page.waitForFunction(()=>syncState.s==='ok');
  expect(st.puts).toBe(1);
});

test('kort wachtwoord mag wel als er al een bestand op GitHub staat',async({page})=>{
  const st={file:'{"v":1}',puts:0};await fakeGitHub(st)(page);await openApp(page);
  await page.evaluate(()=>openSettings());
  await page.fill('#s_repo','u/r');await page.fill('#s_token','t');await page.fill('#s_pass','kort123');
  await page.locator('[data-act=savesync]').click();
  await page.waitForFunction(()=>settings.gh.pass==='kort123');
});

test('wijzigingen gaan samen naar GitHub, en direct bij het verlaten van de app',async({page})=>{
  const st={file:null,puts:0};await fakeGitHub(st)(page);await openApp(page);
  await page.evaluate(()=>{Object.assign(settings.gh,{token:'t',repo:'u/r',pass:'paars konijn op de fiets',branch:'main',path:'p.json'});saveSettings()});
  await page.evaluate(()=>syncNow(false));
  // syncState wordt vlak vóór de finally-afhandeling op 'ok' gezet. Wacht ook
  // op een eventuele samengevoegde follow-up-sync uit de initialisatie.
  await page.waitForFunction(()=>syncState.s==='ok'&&!syncing);
  await page.waitForTimeout(1000);
  await page.waitForFunction(()=>syncState.s==='ok'&&!syncing);
  const before=st.puts;
  await page.evaluate(()=>{for(let i=0;i<3;i++){(data.watch=data.watch||[]).push({id:'w'+i,coinId:'bitcoin',mod:Date.now()+i});saveData()}});
  await page.waitForTimeout(2500);
  expect(st.puts).toBe(before);   // nog niet: er wordt 20 seconden gewacht
  await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'))});
  await expect.poll(()=>st.puts).toBe(before+1);   // één versie voor alle drie
});

test('twee tabbladen overschrijven elkaars wijzigingen niet',async({context})=>{
  const A=await context.newPage();await openApp(A);
  const B=await context.newPage();await openApp(B);
  const add=(p,id)=>p.evaluate(id=>{data.txs.push({id,type:'deposit',amount:100,fee:0,date:'2026-10-01',created:Date.now(),mod:Date.now()});if(backupTransactionError(data.txs.at(-1)))throw new Error('Ongeldige testtransactie');saveData(false)},id);
  await add(A,'tA');
  await B.waitForFunction(()=>data.txs.some(t=>t.id==='tA'));   // B neemt de wijziging van A over
  await add(B,'tB');
  await A.waitForFunction(()=>data.txs.some(t=>t.id==='tB'));
  const ids=p=>p.evaluate(()=>data.txs.map(t=>t.id).sort());
  expect(await ids(A)).toEqual(['tA','tB']);expect(await ids(B)).toEqual(['tA','tB']);
  expect(await A.evaluate(()=>JSON.parse(localStorage.getItem('cpt.data')).txs.length)).toBe(2);
});

test('gegevens van een nieuwere app-versie: niet synchroniseren, vragen om te vernieuwen',async({page})=>{
  const st={file:null,puts:0};await fakeGitHub(st)(page);await openApp(page);
  // een "nieuwere app" zet gegevens met een hogere gegevensversie op GitHub
  const file=await page.evaluate(async()=>JSON.stringify(await encryptObj({v:DATA_V+1,txs:[],deleted:[],nieuweLijst:[{id:'x'}]},'paars konijn op de fiets')));
  st.file=file;
  await page.evaluate(()=>{Object.assign(settings.gh,{token:'t',repo:'u/r',pass:'paars konijn op de fiets',branch:'main',path:'p.json'});saveSettings()});
  await page.evaluate(()=>syncNow(true));
  await expect(page.locator('#toonew')).toBeVisible();
  await expect(page.locator('#toonew')).toContainText('Vernieuw de app');
  expect(await page.evaluate(()=>syncState.s)).toBe('err');
  expect(st.puts).toBe(0);
  expect(st.file).toBe(file);   // het bestand op GitHub is niet aangeraakt
});

test('samenvoegen bewaart onbekende onderdelen en de gegevensversie',async({page})=>{
  await openApp(page);
  expect(await page.evaluate(()=>{const m=merge({v:1,txs:[],deleted:[]},{txs:[],deleted:[],nieuweLijst:[1]});return [m.v,m.nieuweLijst]})).toEqual([1,[1]]);
});

test('back-upimport weigert ongeldige transactie types en HTML-uitvoer escapt type',async({page})=>{
  await openApp(page);
  const malicious={id:'xss',type:'buy" onmouseover="window.__xss=1',date:'2026-10-26',coinId:'bitcoin',name:'Bitcoin',symbol:'BTC',qty:1,price:1,fee:0};
  const maliciousDate={...malicious,id:'xss-date',type:'buy',date:'<img src=x onerror="window.__xss=1">'};
  // Date.parse accepteert deze HTML-string verrassend genoeg als 1 januari 2001.
  // De backup-validator moet het formaat zelf strikt controleren.
  expect(await page.evaluate(date=>({
    permissiveParserAccepts:Number.isFinite(Date.parse(date)),
    strictValidatorAccepts:isValidBackupDate(date),
    validIsoDate:isValidBackupDate('2024-02-29T12:30:00.000Z'),
    invalidCalendarDate:isValidBackupDate('2025-02-29')
  }),maliciousDate.date)).toEqual({
    permissiveParserAccepts:true,strictValidatorAccepts:false,
    validIsoDate:true,invalidCalendarDate:false
  });
  await page.evaluate(()=>openSettings());
  for(const tx of [malicious,maliciousDate]){
    const backup={app:'crypto-portfolio',exported:'2026-10-26T12:00:00.000Z',txs:[tx]};
    await page.locator('#s_file').setInputFiles({name:'malicious.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))});
    // importFile leest het bestand asynchroon; wacht op de expliciete afwijzing voordat
    // we controleren dat de transactie niet in het model is opgenomen.
    await expect(page.locator('#toast')).toHaveText('Ongeldig back-upbestand');
    expect(await page.evaluate(id=>data.txs.some(t=>t.id===id),tx.id)).toBe(false);
  }

  // Defense in depth: zelfs als ongeldige data via een andere route in het model komt,
  // mogen type en datum geen HTML-attributen injecteren.
  await page.evaluate(tx=>{data=merge(data,{txs:[tx],deleted:[]});location.hash='#transacties';render()},malicious);
  await page.evaluate(tx=>{data=merge(data,{txs:[tx],deleted:[]});render()},maliciousDate);
  await expect(page.locator('[onmouseover]')).toHaveCount(0);
  await expect(page.locator('[onerror]')).toHaveCount(0);
  expect(await page.evaluate(()=>window.__xss)).toBeUndefined();
});

test('back-up downloaden op de laptop, en inhoud verborgen in de app-wisselaar',async({page})=>{
  await openApp(page);
  const dl=page.waitForEvent('download');await page.evaluate(()=>exportData());
  expect((await dl).suggestedFilename()).toMatch(/^crypto-portfolio-.*\.json$/);
  const vis=h=>page.evaluate(h=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>h});document.dispatchEvent(new Event('visibilitychange'))},h);
  await vis(true);expect(await page.evaluate(()=>document.body.classList.contains('shield'))).toBe(false);   // zonder vergrendeling: niets verbergen
  await page.evaluate(()=>{lockCfg={autoLock:-1}});
  await vis(true);expect(await page.evaluate(()=>document.body.classList.contains('shield'))).toBe(true);
  await vis(false);expect(await page.evaluate(()=>document.body.classList.contains('shield'))).toBe(false);
});


test('versleuteling accepteert alleen bekende PBKDF2-instellingen',async({page})=>{
  await openApp(page);
  const r=await page.evaluate(()=>{
    const valid=[kdfRounds(250000),kdfRounds(600000)];
    const invalid=[0,1,249999,600001,1e9,1.5,'600000'].map(v=>{
      try{kdfRounds(v);return false}catch(e){return /onbekende sleutelinstellingen/.test(e.message)}
    });
    return{valid,invalid};
  });
  expect(r.valid).toEqual([250000,600000]);
  expect(r.invalid.every(Boolean)).toBe(true);
});

test('W59 ongeldige back-up wijzigt geen bestaande administratie',async({page})=>{
  await openApp(page);
  await page.evaluate(()=>{data.txs.push({id:'keep',type:'deposit',amount:100,date:'2026-01-01',fee:0});saveData(false);openSettings()});
  const before=await page.evaluate(()=>JSON.stringify({txs:data.txs,deleted:data.deleted,cfg:data.cfg}));
  const good={id:'valid',type:'buy',coinId:'bitcoin',name:'Bitcoin',symbol:'BTC',qty:1,price:100,date:'2026-01-02'};
  for(const [backup,message] of [
    [{txs:[good,{...good,id:'bad',qty:-1}],deleted:['keep']},'transactie 2 · aantal'],
    [{txs:[good],hist:{bitcoin:{20454:[20454*864e5,0]}},deleted:['keep']},'koershistorie'],
    [{txs:[good],deleted:[42]},'verwijdermarkeringen'],
    [{txs:[good],watch:{}},'watch'],
    [{txs:[good],deleted:['keep'],cfg:{mod:100,_fieldMod:{hcols:-1}}},'configuratie · instellingstijdstempels'],
    [{txs:[good],cfg:{mod:100,_fieldMod:[]}},'configuratie · instellingstijdstempels'],
    [{txs:[good],cfg:{mod:100,_fieldMod:{cgKey:'100'}}},'configuratie · instellingstijdstempels']
  ]){
    await page.locator('#s_file').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))});
    await expect(page.locator('#toast')).toHaveText('Ongeldig back-upbestand: '+message);
    expect(await page.evaluate(()=>JSON.stringify({txs:data.txs,deleted:data.deleted,cfg:data.cfg}))).toBe(before);
  }
  await page.locator('#s_file').setInputFiles({name:'legacy.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({txs:[good]}))});
  await expect(page.locator('#toast')).toHaveText('1 transacties geïmporteerd');
  expect(await page.evaluate(()=>data.txs.map(t=>t.id).sort())).toEqual(['keep','valid']);
});

test('W59 JSON-export vereist bevestiging en annuleren verandert laatste back-up niet',async({page})=>{
  await openApp(page);
  await page.evaluate(()=>openSettings());
  await page.locator('[data-setsec=data]').click();
  const before=await page.evaluate(()=>settings.lastExport??null);
  const btn=page.locator('[data-act=export]');
  await expect(btn).toBeVisible({timeout:5000});
  let downloads=0;page.on('download',()=>downloads++);
  page.once('dialog',async d=>{expect(d.message()).toContain('versleutelde PWA-Core-kluis');await d.dismiss()});
  await btn.click();
  expect(downloads).toBe(0);
  expect(await page.evaluate(()=>settings.lastExport??null)).toBe(before);
  page.once('dialog',async d=>{await d.accept()});
  const dl=page.waitForEvent('download',{timeout:5000});await btn.click();
  expect((await dl).suggestedFilename()).toMatch(/^crypto-portfolio-.*\.json$/);
  expect(await page.evaluate(()=>settings.lastExport)).toBeGreaterThan(0);
});

test('W59 PDF en volledige CSV respecteren annuleren en bevestigen',async({page})=>{
  await openApp(page);
  await page.evaluate(()=>{data.txs.push({id:'p',type:'deposit',amount:100,date:'2026-01-01',fee:0});window.__prints=0;window.print=()=>{window.__prints++;window.dispatchEvent(new Event('afterprint'))};location.hash='#analyse/administratie';render()});
  const pdf=page.locator('[data-act=printyear]'),csv=page.locator('[data-act=csvall]');
  await expect(pdf).toBeVisible();
  page.once('dialog',async d=>{expect(d.message()).toContain('jaaroverzicht');await d.dismiss()});await pdf.click();
  expect(await page.evaluate(()=>window.__prints)).toBe(0);
  page.once('dialog',async d=>{await d.accept()});await pdf.click();
  await expect.poll(()=>page.evaluate(()=>window.__prints)).toBe(1);
  let downloads=0;page.on('download',()=>downloads++);
  page.once('dialog',async d=>{await d.dismiss()});await csv.click();expect(downloads).toBe(0);
  page.once('dialog',async d=>{await d.accept()});const dl=page.waitForEvent('download');await csv.click();expect((await dl).suggestedFilename()).toMatch(/\.csv$/);
});

test('W61 gegevenscontrole meldt ongeldige records zonder gegevens te wijzigen',async({page})=>{
  await openApp(page);
  const r=await page.evaluate(()=>{
    const tx={id:'bad-qty',type:'buy',coinId:'bitcoin',qty:-1,price:100,date:'2026-01-01'};
    data.txs=[tx];data.updated=Date.now();
    const before=JSON.stringify(data.txs),issues=dataIssues();
    return{issues,before,after:JSON.stringify(data.txs)};
  });
  expect(r.before).toBe(r.after);
  expect(r.issues).toEqual(expect.arrayContaining([expect.objectContaining({lvl:'warn',tx:'bad-qty',t:expect.stringContaining('aantal')})]));
});

test('EA-03 valideert instellingstijdstempels en behoudt legacy en resets',async({page})=>{
  await openApp(page);
  const r=await page.evaluate(()=>{
    const configs=[{mod:100,hcols:{order:['a']}},{mod:200,_fieldMod:{hcols:200}},{mod:200,cgKey:'example',_fieldMod:{cgKey:100,hcols:200}},
      {_fieldMod:null},{_fieldMod:[]},{_fieldMod:{cgKey:1.5}},{_fieldMod:{cgKey:Infinity}},{_fieldMod:{cgKey:Number.MAX_SAFE_INTEGER}},{_fieldMod:JSON.parse('{"__proto__":1}')},{_fieldMod:{mod:1}},{_fieldMod:{_fieldMod:1}}];
    return configs.map(cfg=>backupValidationError({txs:[],cfg}));
  });
  expect(r.slice(0,3)).toEqual([null,null,null]);
  expect(r.slice(3).every(x=>x==='configuratie · instellingstijdstempels')).toBe(true);
});

test('EA-05 beschadigde transactie blokkeert financiële schermen en blijft ongewijzigd',async({page})=>{
  await openApp(page);
  const before=await page.evaluate(()=>{
    data.txs=[{id:'bad-ea',type:'buy',coinId:'bitcoin',qty:-1,price:100,date:'2026-01-01'}];data.updated=Date.now();
    const before=JSON.stringify(data);render();return before;
  });
  await expect(page.locator('#integrity-recovery')).toBeVisible();
  await expect(page.locator('#integrity-recovery')).toContainText('aantal');
  await page.evaluate(()=>{location.hash='#analyse/rendement';render()});
  await expect(page.locator('#integrity-recovery')).toBeVisible();
  await expect(page.locator('.card.ctb')).toHaveCount(0);
  expect(await page.evaluate(()=>JSON.stringify(data))).toBe(before);
  await page.evaluate(()=>{data.txs=[];data.updated=Date.now();location.hash='';render()});
  await expect(page.locator('#integrity-recovery')).toHaveCount(0);
});
test('ontbrekende oude kluis blijft gesloten',async({page})=>{
  await openApp(page);

  const result=await page.evaluate(async()=>{
    localStorage.removeItem(LS_VAULT);
    locked=true;
    DEK=null;
    dekRaw=null;

    const before=JSON.stringify(data);
    let error='';

    try{
      await openVault(rnd(32));
    }catch(e){
      error=e.message;
    }

    return {
      error,
      locked,
      keyAbsent:DEK===null&&dekRaw===null,
      dataUnchanged:JSON.stringify(data)===before,
      vaultAbsent:localStorage.getItem(LS_VAULT)===null
    };
  });

  expect(result).toEqual({
    error:'De oude versleutelde kluis ontbreekt. Herstel is vereist.',
    locked:true,
    keyAbsent:true,
    dataUnchanged:true,
    vaultAbsent:true
  });
});

test('ongeldige oude kluis blijft gesloten',async({page})=>{
  await openApp(page);

  const result=await page.evaluate(async()=>{
    const raw=rnd(32);
    const key=await importAes(raw);
    const encrypted=JSON.stringify(
      await aesEnc(key,enc.encode('null'))
    );

    localStorage.setItem(LS_VAULT,encrypted);
    locked=true;
    DEK=null;
    dekRaw=null;

    const before=JSON.stringify(data);
    let error='';

    try{
      await openVault(raw);
    }catch(e){
      error=e.message;
    }

    return {
      error,
      locked,
      keyAbsent:DEK===null&&dekRaw===null,
      dataUnchanged:JSON.stringify(data)===before,
      vaultUnchanged:localStorage.getItem(LS_VAULT)===encrypted
    };
  });

  expect(result).toEqual({
    error:'De oude versleutelde kluis is ongeldig.',
    locked:true,
    keyAbsent:true,
    dataUnchanged:true,
    vaultUnchanged:true
  });
});