// Inzicht in je portfolio: break-even (W45), bijdrage per munt (W17), meebewegen met bitcoin (W44),
// munten vergelijken (W27) en het Overzicht zelf indelen (W34).
import {test,expect} from '@playwright/test';
import {openApp,seedTransactions,isPhone} from './helpers.mjs';

test('afstand tot break-even bij een munt op verlies (W45)',async({page},testInfo)=>{
  const errors=await openApp(page);await seedTransactions(page);
  const want=await page.evaluate(()=>pct(beNeed(computeCoin('iostoken'))));
  expect(want).toBe('+14,09%');   // IOST staat −12,35% → +14,09% nodig
  await page.evaluate(()=>{location.hash='#coin/iostoken'});
  await expect(page.locator('.be-note')).toContainText(want);
  // munt op winst: geen regel
  await page.evaluate(()=>{location.hash='#coin/bitcoin'});
  await expect(page.locator('#pxMain')).toBeVisible();
  await expect(page.locator('.be-note')).toHaveCount(0);
  if(!isPhone(testInfo)){
    // kolom staat standaard uit en is aan te zetten
    await page.evaluate(()=>{location.hash=''});
    const tbl=page.locator('.hold-tbl:has(caption:text("Bezittingen"))');
    await expect(tbl.locator('thead th',{hasText:'Tot break-even'})).toHaveCount(0);
    await page.locator('[data-act=hcols]').click();
    await page.locator('[data-hcol=be]').check();
    await page.locator('#sheet [data-act=closesheet]').last().click();
    await expect(tbl.locator('thead th',{hasText:'Tot break-even'})).toHaveCount(1);
    await expect(tbl.locator('tbody tr',{hasText:'IOST'})).toContainText(want);
  }
  expect(errors).toEqual([]);
});

test('bijdrage per munt aan je rendement (W17)',async({page})=>{
  const errors=await openApp(page);await seedTransactions(page);
  await page.evaluate(()=>{location.hash='#analyse/rendement'});
  const card=page.locator('.card.ctb');
  await expect(card).toBeVisible();
  await expect(card.locator('.cal-nav b')).toContainText('oktober 2026');
  // Alles: per munt ongerealiseerd + gerealiseerd; samen gelijk aan het totaal van "Beste en slechtste munt"
  await card.getByRole('button',{name:'Alles'}).click();
  const want=await page.evaluate(()=>inEUR(()=>{const r=coinIds().map(computeCoin);return{tot:r.reduce((s,c)=>s+(c.unreal||0)+c.realized,0),
    top:r.map(c=>({s:c.meta.symbol.toUpperCase(),v:(c.unreal||0)+c.realized})).sort((a,b)=>b.v-a.v)[0].s}}));
  const eur=t=>(t.startsWith('−')?-1:1)*+t.replace(/[^0-9,]/g,'').replace(',','.');
  await expect(card.locator('tr:has-text("Samen") td').last()).toHaveText(/€/);
  expect(Math.abs(eur(await card.locator('tr:has-text("Samen") td').last().textContent())-want.tot)).toBeLessThan(0.02);   // FIFO-afronding: hooguit een cent verschil
  await expect(card.locator('tbody tr th').first()).toHaveText(want.top);
  // per kwartaal, bladeren naar het vorige kwartaal en terug
  await card.getByRole('button',{name:'Kwartaal'}).click();
  await expect(card.locator('.cal-nav b')).toContainText('Kwartaal 4 2026');
  await card.getByRole('button',{name:'Vorig kwartaal'}).click();
  await expect(card.locator('.cal-nav b')).toContainText('Kwartaal 3 2026');
  await expect(card.getByRole('button',{name:'Vorig kwartaal'})).toBeFocused();   // focus blijft op de knop
  await card.getByRole('button',{name:'Volgend kwartaal'}).click();
  await expect(card.getByRole('button',{name:'Volgend kwartaal'})).toBeDisabled();
  expect(errors).toEqual([]);
});

test('meebewegen met bitcoin (W44)',async({page})=>{
  const errors=await openApp(page);await seedTransactions(page);
  await page.evaluate(()=>{location.hash='#analyse/risico'});
  const card=page.locator('.card.beta');
  await expect(card).toBeVisible();
  await expect(card.locator('.risk-lead')).toContainText('Als bitcoin 10% daalt, daalt je crypto gemiddeld',{timeout:15000});
  const detail=card.locator('.rep-details');if(!(await detail.evaluate(el=>el.open)))await detail.locator('summary').click();
  // bitcoin zelf beweegt precies mee
  await expect(card.locator('tr',{hasText:'(zelf)'})).toContainText('−10,0%');
  await expect(card.locator('tr',{hasText:'(zelf)'})).toContainText('sterk');
  // Vergelijk DOM en rekenkern binnen dezelfde browsertaak; een koersupdate kan
  // anders tussen page.evaluate en de locator-assertie een nieuw resultaat tekenen.
  await expect.poll(()=>page.evaluate(()=>{
    const card=document.querySelector('.card.beta');
    if(!card||riskQ||card.textContent.includes('Koersen van het afgelopen jaar ophalen…'))return {ready:false,match:false};
    const B=new Map(dailySeries('bitcoin')),beta=btcBeta(dailySeries('ethereum'),B).beta;
    const row=[...card.querySelectorAll('tr')].find(r=>r.querySelector('th')?.textContent.trim()==='ETH');
    const want=Number.isFinite(beta)?pct1(-beta*10):null;
    return {ready:Boolean(want&&row),match:Boolean(want&&row?.cells[1]?.textContent.trim()===want)};
  }),{timeout:30000}).toEqual({ready:true,match:true});
  expect(errors).toEqual([]);
});

test('munten vergelijken in één grafiek (W27)',async({page})=>{
  const errors=await openApp(page);await seedTransactions(page);
  await page.evaluate(()=>{location.hash='#analyse/vergelijken'});
  const card=page.locator('.card.cmp');
  await expect(card).toBeVisible();
  await expect(card.locator('.cmp-legend li')).toHaveCount(2);   // standaard je twee grootste munten
  // een derde munt die je niet hebt (eerst op de volglijst)
  await page.evaluate(()=>{setWatch({id:'polkadot',name:'Polkadot',symbol:'dot'},true)});
  await page.evaluate(()=>{location.hash='#analyse/rendement'});await page.evaluate(()=>{location.hash='#analyse/vergelijken'});
  await card.getByLabel('Munt 3 (mag leeg)').focus();await card.getByLabel('Munt 3 (mag leeg)').selectOption('polkadot');
  await expect(card.locator('.cmp-legend li')).toHaveCount(3);
  await expect(card.locator('.cmp-legend')).toContainText('Polkadot');
  await expect(card.getByLabel('Munt 3 (mag leeg)')).toBeFocused();
  // laatste waarde = koersverandering over de periode
  await card.getByRole('button',{name:'1J'}).click();
  await expect(card.getByRole('button',{name:'1J'})).toHaveClass(/on/);
  await page.waitForFunction(()=>['polkadot','bitcoin','ethereum'].every(id=>chartCache[id+'|365']));
  await expect(card.locator('.cmp-legend li')).toHaveCount(3);
  const want=await page.evaluate(()=>{const p=chartCache['polkadot|365'].pts,b=chartCache['bitcoin|365'].pts,e=chartCache['ethereum|365'].pts,t0=Math.max(p[0][0],b[0][0],e[0][0]);
    const f=p.filter(q=>q[0]>=t0);return pct1((f[f.length-1][1]/f[0][1]-1)*100)});
  await expect(card.locator('.cmp-legend li',{hasText:'Polkadot'})).toContainText(want);
  // keuze blijft bewaard (per apparaat)
  expect(await page.evaluate(()=>settings.cmpIds[2])).toBe('polkadot');
  expect(errors).toEqual([]);
});

test('Overzicht zelf indelen: blokken verbergen en verplaatsen, per apparaat (W34)',async({page})=>{
  const errors=await openApp(page);await seedTransactions(page);
  const heads=()=>page.locator('#view > .list-head h2, #view > details.closed summary').allTextContents();
  expect((await heads()).map(t=>t.replace(/\s*\(.*$/,''))).toEqual(['Bezittingen','Volglijst']);
  await page.locator('[data-act=homeblocks]').click();
  await expect(page.locator('#sheet h2')).toHaveText('Overzicht indelen');
  // Volglijst boven Bezittingen; focus blijft op de knop
  const up=page.getByRole('button',{name:'Volglijst omhoog'});
  await up.click();
  await expect(page.getByRole('button',{name:'Volglijst omhoog'})).toBeFocused();
  await page.getByRole('button',{name:'Volglijst omhoog'}).click();
  await expect(page.getByRole('button',{name:'Volglijst omhoog'})).toBeDisabled();
  // Cash en Marktsentiment verbergen
  await page.locator('[data-hblk=cash]').uncheck();
  await page.locator('[data-hblk=fng]').uncheck();
  await page.locator('#sheet [data-act=closesheet]').last().click();
  expect(await heads()).toEqual(['Volglijst','Bezittingen']);
  await expect(page.locator('#fngCard')).toHaveCount(0);
  await expect(page.locator('.side-col [data-act=addcash]')).toHaveCount(0);
  expect(await page.evaluate(()=>settings.fng)).toBe(false);   // zelfde instelling als in Instellingen
  // blijft bewaard na herladen
  await page.reload();await expect(page.locator('#heroVal')).toBeVisible();
  expect(await heads()).toEqual(['Volglijst','Bezittingen']);
  // standaard herstellen via Instellingen › Weergave
  await page.evaluate(()=>{location.hash='#instellingen'});
  const sec=page.locator('[data-setsec=view]');if(await sec.isVisible())await sec.click();
  await page.getByRole('button',{name:'Overzicht indelen'}).click();
  await page.locator('[data-act=hblkreset]').click();
  await page.locator('#sheet [data-act=closesheet]').last().click();
  await page.evaluate(()=>{location.hash=''});
  await expect(page.locator('#heroVal')).toBeVisible();
  expect(await heads()).toEqual(['Bezittingen','Volglijst']);
  await expect(page.locator('#fngCard')).toBeVisible();
  expect(errors).toEqual([]);
});

test('EA-01 bijdrage per munt toont ontbrekende waardering als onbekend',async({page})=>{
  await openApp(page);
  const result=await page.evaluate(()=>{
    const now=Date.now();
    data.txs=[{id:'ea-known',type:'buy',coinId:'bitcoin',name:'Bitcoin',symbol:'BTC',qty:1,price:100,date:'2026-01-01'},{id:'ea-missing',type:'buy',coinId:'missing-ea',name:'Missing',symbol:'MISS',qty:1,price:100,date:'2026-01-01'}];
    data.updated=now;prices.bitcoin={price:120,ts:now};delete prices['missing-ea'];settings.ctbU='all';
    const rows=inEUR(()=>coinContrib(Date.parse('2025-12-31'),now,now));
    return {rows,html:inEUR(()=>ctbCard())};
  });
  expect(result.rows.find(r=>r.id==='bitcoin').v).toBe(20);
  expect(result.rows.find(r=>r.id==='missing-ea').v).toBeNull();
  expect(result.html).toContain('Bijdrage onvolledig');expect(result.html).toContain('Onbekend');
  expect(result.html).not.toContain('width:NaN');
});


test('W63.4d comparison chart guards non-overlapping histories and exposes a summary',async({page})=>{
 const errors=await openApp(page);await seedTransactions(page);
 await page.evaluate(()=>{location.hash='#analyse/vergelijken'});
 await expect(page.locator('.cmp-chart')).toBeVisible();
 const result=await page.evaluate(()=>{const old=chartCache,ids=settings.cmpIds,r=settings.cmpR;const now=Date.now();try{settings.cmpIds=['bitcoin','ethereum'];settings.cmpR='30';chartCache={'bitcoin|30':{ts:now,pts:[[now-4000,100],[now-3000,120]]},'ethereum|30':{ts:now,pts:[[now-2000,100],[now-1000,90]]}};const missing=cmpCard();chartCache['ethereum|30'].pts=[[now-4000,100],[now-3000,90]];const box=document.createElement('div');box.innerHTML=cmpCard();return{missing,summary:box.querySelector('.cmp-chart').getAttribute('aria-label'),grid:box.querySelectorAll('.cmp-chart .pc-grid').length,series:box.querySelectorAll('.cmp-chart path').length}}finally{chartCache=old;settings.cmpIds=ids;settings.cmpR=r}});
 expect(result.missing).toContain('Onvoldoende overlappende koersgegevens');expect(result.summary).toContain('Bitcoin');expect(result.summary).toContain('Ethereum');expect(result.grid).toBeGreaterThan(0);expect(result.series).toBe(2);expect(errors).toEqual([]);
});


test('W63.4d benchmark uses shared line styles and hides private comparison',async({page})=>{
 const errors=await openApp(page);await seedTransactions(page);
 const result=await page.evaluate(()=>{const original=benchData,oldPrivacy=settings.privacy,now=Date.now();try{benchData=()=>({you:120,bench:100,pts:[[now-864e5,90,90],[now,120,100]]});settings.privacy=false;const box=document.createElement('div');box.innerHTML=benchCard();const graph=box.querySelector('.bench-chart');const summary=graph.getAttribute('aria-label'),primary=graph.querySelectorAll('.cpt-chart-primary').length,reference=graph.querySelector('.cpt-chart-reference').getAttribute('stroke-dasharray'),grid=graph.querySelectorAll('.pc-grid').length;settings.privacy=true;box.innerHTML=benchCard();return{summary,primary,reference,grid,privateGraph:box.querySelectorAll('.bench-chart').length,privateText:box.textContent}}finally{benchData=original;settings.privacy=oldPrivacy}});
 expect(result.summary).toContain('120');expect(result.primary).toBe(1);expect(result.reference).toBe('5 4');expect(result.grid).toBeGreaterThan(0);expect(result.privateGraph).toBe(0);expect(result.privateText).toContain('verborgen in privacymodus');expect(errors).toEqual([]);
});


test('W63.4d periodic return chart retains signed bars and protects chart privacy',async({page})=>{
 const errors=await openApp(page);await seedTransactions(page);
 const result=await page.evaluate(()=>{const old=settings.privacy,box=document.createElement('div'),items=[{v:120,label:'jan',title:'jan: 120'},{v:-20,label:'feb',title:'feb: -20'}];try{settings.privacy=false;box.innerHTML=retChart(items);const positive=box.querySelectorAll('.cb i.u').length,negative=box.querySelectorAll('.cb i.d').length,stroke=box.querySelector('.cc-line polyline').getAttribute('stroke'),last=box.querySelector('.cc-last').textContent;box.innerHTML=retChart(items,{h:360,id:'zchart'});const zoom=box.querySelector('#zchart .cc-line polyline').getAttribute('stroke');settings.privacy=true;box.innerHTML=retChart(items);return {positive,negative,stroke,last,zoom,privateText:box.textContent,privateChart:box.querySelectorAll('.cc,.sr-only,[title]').length}}finally{settings.privacy=old}});
 expect(result.positive).toBe(1);expect(result.negative).toBe(1);expect(result.stroke).toBe('var(--cpt-chart-primary)');expect(result.zoom).toBe(result.stroke);expect(result.last).toContain('100');expect(result.privateChart).toBe(0);expect(result.privateText).toContain('verborgen in privacymodus');expect(errors).toEqual([]);
});


test('W63.4e contribution chart uses shared primary color and hides private amounts',async({page})=>{
 const errors=await openApp(page);await seedTransactions(page);
 const result=await page.evaluate(()=>{const old=settings.privacy,host=document.createElement('div'),items=[{v:120,label:'jan',title:'jan: 120'},{v:-20,label:'feb',title:'feb: -20'}];document.body.append(host);try{settings.privacy=false;host.innerHTML=bars(items,true);const positive=host.querySelectorAll('.bar i.n').length,negative=host.querySelectorAll('.bar i.d').length,color=getComputedStyle(host.querySelector('.bar i.n')).backgroundColor;const ref=document.createElement('div');ref.style.background='var(--cpt-chart-primary)';host.append(ref);const primary=getComputedStyle(ref).backgroundColor;const summary=host.querySelector('.sr-only').textContent;host.innerHTML=bars([{v:NaN,label:'jan'}],true);const missing=host.textContent;settings.privacy=true;host.innerHTML=bars(items,true);return{positive,negative,color,primary,summary,missing,privateText:host.textContent,privateChart:host.querySelectorAll('.bars,.sr-only,[title]').length}}finally{settings.privacy=old;host.remove()}});
 expect(result.positive).toBe(1);expect(result.negative).toBe(1);expect(result.color).toBe(result.primary);expect(result.summary).toContain('100');expect(result.missing).toContain('gegevens onvolledig');expect(result.privateChart).toBe(0);expect(result.privateText).toContain('verborgen in privacymodus');expect(errors).toEqual([]);
});


test('W63.4e calendar, goals and public sentiment respect privacy and semantics',async({page})=>{
 const errors=await openApp(page);await seedTransactions(page);
 const result=await page.evaluate(()=>{const oldPrivacy=settings.privacy,oldGoals=data.goals,oldPts=fng.pts,oldOn=settings.fng,box=document.createElement('div');try{settings.privacy=false;data.goals=[{id:'w634e-goal',name:'Testdoel',target:100000,date:'2027-12',mod:Date.now()}];settings.fng=true;fng.pts=[[Date.now(),62,'Greed']];box.innerHTML=fngCard();const meter=box.querySelector('[role=meter]');const value=meter.getAttribute('aria-valuenow');box.innerHTML=goalsHTML(false);const progress=box.querySelector('[role=progressbar]');const goal=progress?.getAttribute('aria-label');box.innerHTML=calCard();const calendar=box.querySelectorAll('.cal .cd').length;settings.privacy=true;box.innerHTML=calCard()+goalsHTML(false)+fngCard();return{value,goal,calendar,privateCalendar:box.querySelectorAll('.cal,.gbar,[data-goal]').length,privateText:box.textContent,publicValue:box.querySelector('[role=meter]').getAttribute('aria-valuenow')}}finally{settings.privacy=oldPrivacy;data.goals=oldGoals;fng.pts=oldPts;settings.fng=oldOn}});
 expect(result.value).toBe('62');expect(result.goal).toBe('Testdoel');expect(result.calendar).toBeGreaterThan(0);expect(result.privateCalendar).toBe(0);expect(result.privateText).not.toContain('Testdoel');expect(result.privateText).toContain('verborgen in privacymodus');expect(result.publicValue).toBe('62');expect(errors).toEqual([]);
});
