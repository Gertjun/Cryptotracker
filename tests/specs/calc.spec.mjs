// Berekeningen: cash, inleg, gerealiseerde winst, en dat grafiek en tabel hetzelfde percentage tonen
import {test,expect} from '@playwright/test';
import {openApp,seedTransactions,chartReady} from './helpers.mjs';

test('vaste bedragen uit de test-export',async({page})=>{
  await openApp(page);await seedTransactions(page);
  const r=await page.evaluate(()=>{const p=portfolio();return{n:data.txs.length,cash:+p.cash.toFixed(2),dep:+p.dep.toFixed(2),real:+p.realized.toFixed(2),coins:p.open.length}});
  // Deze getallen hangen alleen van de export af, niet van koersen
  expect(r).toEqual({n:84,cash:439.87,dep:1600,real:47.79,coins:5});
});

test('% per munt in de grafiek = percentage in de tabel Bezittingen',async({page})=>{
  await openApp(page);await seedTransactions(page);
  for(const range of ['1h','7','max']){
    await page.evaluate(r=>{settings.pView='pct';settings.pRange=r;saveSettings();render()},range);await chartReady(page);
    const r=await page.evaluate(()=>{const g=[...document.querySelectorAll('#plegend li')].map(li=>li.textContent.trim().replace(/\s+/g,' '));
      const t=openCoins().slice(0,6).map(c=>symOf(c)+' '+pct1(c.unrealPct));return{g,t}});
    expect(r.g,range).toEqual(r.t);
  }
});

test('% Totaal eindigt op het percentage bij Totaal ongerealiseerd',async({page})=>{
  await openApp(page);await seedTransactions(page);
  await page.evaluate(()=>{settings.pView='ptotal';settings.pRange='30';saveSettings();render()});await chartReady(page);
  const r=await page.evaluate(()=>{const p=portfolio();return{g:document.querySelector('#plegend b').textContent,t:pct1(p.unrealPct)}});
  expect(r.g).toBe(r.t);
});

test('in bitcoin bekeken staat bitcoin op min de kosten',async({page})=>{
  await openApp(page);await seedTransactions(page);
  const pct=await page.evaluate(async()=>{await setUnit('BTC');return inUnit(()=>computeCoin('bitcoin').unrealPct)});
  expect(pct).toBeLessThan(0);expect(pct).toBeGreaterThan(-1);   // alleen de transactiekosten (≈ −0,25%)
});

test('ingevuld formulier: hoogstens 8 decimalen, bedrag met 2 decimalen',async({page})=>{
  await openApp(page);await seedTransactions(page);
  await page.evaluate(()=>openTx({coinId:'bitcoin',type:'buy',total:112.1,fee:0.28}));
  await expect(page.locator('#f_total')).toHaveValue('112,10');
  const q=await page.locator('#f_qty').inputValue();
  expect(q.split(/[.,]/)[1]?.length??0).toBeLessThanOrEqual(8);
});

test('verkoopsimulator: 50% verkopen, FIFO en ingevuld verkoopformulier',async({page})=>{
  await openApp(page);await seedTransactions(page);
  await page.evaluate(()=>{location.hash='#coin/ethereum'});await expect(page.locator('#chart')).toBeVisible();const disclosure=page.locator('#coin-tools-details');if(await disclosure.count())await disclosure.locator('summary').click();await page.locator('.sell-sim').waitFor();
  await page.locator('[data-simpct="50"]').click();
  const r=await page.evaluate(()=>{const c=inEUR(()=>computeCoin('ethereum'));return{half:+(c.qty/2).toFixed(8),out:document.querySelector('#ss_out').innerText}});
  expect(r.out).toContain('Gerealiseerd resultaat');
  expect(r.out.replace(/\./g,'').replace(',','.')).toContain(String(r.half));
  await page.fill('#ss_val','99999');await expect(page.locator('#ss_out')).toContainText('Je hebt maar');
  await page.fill('#ss_val','50');await page.locator('[data-act=simsell]').click();
  await expect(page.locator('#f_total')).toHaveValue(/,\d\d$/);
  expect(await page.evaluate(()=>form.type)).toBe('sell');
});

test('totaal, aantal en kosten ingevuld: bewaard totaal is precies het ingevulde bedrag',async({page})=>{
  await openApp(page);await seedTransactions(page);
  await page.evaluate(()=>openTx({coinId:'ethereum',type:'buy'}));
  await page.locator('#f_total').fill('29,99');await page.locator('#f_total').dispatchEvent('input');
  await page.locator('#f_qty').fill('0,00897123');await page.locator('#f_qty').dispatchEvent('input');
  await page.locator('#f_fee').fill('0,07');await page.locator('#f_fee').dispatchEvent('input');
  const r=await page.evaluate(()=>{const n=data.txs.length;saveTx();const t=data.txs.find(x=>x.coinId==='ethereum'&&x.qty===0.00897123);
    return{added:data.txs.length-n,total:t&&txTotal(t),warn:dataIssues().some(c=>/geen heel bedrag/.test(c.t))}});
  expect(r.added).toBe(1);expect(Math.abs(r.total-29.99)).toBeLessThan(1e-9);expect(r.warn).toBe(false);
});

test('24U: geïnvesteerd valt binnen de grafiek na een aankoop (D49)',async({page})=>{
  await openApp(page);
  const r=await page.evaluate(()=>{
    const old=settings.pRange,el=document.createElement('div');document.body.append(el);
    const run=(range,pts)=>{settings.pRange=range;const g=paintPf(el,{pts},{my:'t'});return pts.map(p=>[g.Y(p[1]),g.Y(p[2])]).flat().every(y=>y>=0&&y<=g.H)};
    const t=Date.now(),mk=(n,f)=>Array.from({length:n},(_,i)=>f(i,t-(n-1-i)*3600e3));
    // Waarde rond € 293, geïnvesteerd € 350; op het eind € 100 bijgekocht: waarde € 391, geïnvesteerd € 450
    const buy=mk(25,(i,ts)=>i<24?[ts,293+(i%3),350,0]:[ts,391,450,0]);
    // Kleine beweging ver onder geïnvesteerd: daar blijft de schaal op de lijn zelf
    const far=mk(25,(i,ts)=>[ts,293+(i%3)*0.5,450,0]);
    settings.pRange='1';const g=paintPf(el,{pts:far},{my:'u'}),farIn=g.Y(450)>=0&&g.Y(450)<=g.H;
    const out={buy:run('1',buy),farIn};settings.pRange=old;el.remove();return out});
  expect(r).toEqual({buy:true,farIn:false});
});

test('historische koersschatting ververst na wijzigen van een bestaande transactie',async({page})=>{
  await openApp(page);
  const r=await page.evaluate(()=>{
    data.txs=[{id:'estimate-1',coinId:'cache-test',type:'buy',date:'2025-01-01T00:00:00.000Z',price:10,qty:1,created:1}];
    data.hist={};chartCache={};
    const day1=Date.parse('2025-01-01T00:00:00.000Z');
    const before=priceEst('cache-test',day1);
    data.txs[0].price=20;saveData(false);
    const afterPrice=priceEst('cache-test',day1);
    data.txs[0].date='2025-01-02T00:00:00.000Z';data.txs[0].price=30;saveData(false);
    const afterDate=priceEst('cache-test',Date.parse('2025-01-02T00:00:00.000Z'));
    return{before,afterPrice,afterDate,point:knownPts('cache-test')[0]};
  });
  expect(r.before).toBe(10);
  expect(r.afterPrice).toBe(20);
  expect(r.afterDate).toBe(30);
  expect(r.point[0]).toBe(Date.parse('2025-01-02T00:00:00.000Z'));
});

test('FIFO: aankopen op dezelfde dag, handelskosten en netwerkkosten',async({page})=>{
  await openApp(page);
  const r=await page.evaluate(()=>{
    data.txs=[
      {id:'buy-1',coinId:'fifo-test',type:'buy',date:'2025-01-01T10:00:00.000Z',created:1,qty:1,price:10,fee:2},
      {id:'buy-2',coinId:'fifo-test',type:'buy',date:'2025-01-01T10:00:00.000Z',created:2,qty:1,price:20,fee:0},
      {id:'sell-1',coinId:'fifo-test',type:'sell',date:'2025-01-02T10:00:00.000Z',created:3,qty:1.5,price:30,fee:1},
      {id:'transfer-1',coinId:'fifo-test',type:'transfer',date:'2025-01-02T11:00:00.000Z',created:4,qty:0.1,feeQty:0.1}
    ];
    settings.pf='main';settings.unit='EUR';UNIT_ON=false;
    const c=computeCoin('fifo-test');
    return{qty:c.qty,cost:c.cost,realized:c.realized,totalBought:c.totalBought,sell:c.sellInfo['sell-1'],transfer:c.sellInfo['transfer-1']};
  });
  expect(r.qty).toBeCloseTo(0.4,10);
  expect(r.cost).toBeCloseTo(8,10);
  expect(r.realized).toBeCloseTo(20,10);
  expect(r.totalBought).toBeCloseTo(32,10);
  expect(r.sell.cost).toBeCloseTo(22,10);
  expect(r.sell.pl).toBeCloseTo(22,10);
  expect(r.transfer.cost).toBeCloseTo(2,10);
  expect(r.transfer.pl).toBeCloseTo(-2,10);
});


test('W63.4d total return uses one neutral line without changing the values',async({page})=>{
 await openApp(page);await seedTransactions(page);
 const result=await page.evaluate(()=>{const el=document.createElement('div'),now=Date.now();const res={pts:[[now-864e5,90,100,0,{inv:100,v:90}],[now,110,100,0,{inv:100,v:110}]]};const g=paintAssets(el,res,{pct:true,tot:true});const values=g.S[0].v;const count=el.querySelectorAll('path.cpt-chart-primary').length,clips=el.querySelectorAll('clipPath').length,stroke=el.querySelector('path.cpt-chart-primary').style.stroke;const absent=paintAssets(el,{pts:res.pts.map(p=>[p[0],0,0,0,{inv:0,v:0}])},{pct:true,tot:true});return {values,count,clips,stroke,absent:absent===null}});
 expect(result.values).toEqual([-10,10]);expect(result.count).toBe(1);expect(result.clips).toBe(0);expect(result.stroke).toBe('var(--cpt-chart-primary)');expect(result.absent).toBe(true);
});

test('Overzicht per munt: solid coloured lines and legend in both chart sizes',async({page})=>{
 await openApp(page);await seedTransactions(page);
 const results=await page.evaluate(()=>{
   const now=Date.now(),el=document.createElement('div'),legend=document.createElement('div');
   const res={pts:[0,1].map(i=>[now-(1-i)*864e5,100+i*10,100,0,{coins:{bitcoin:60+i*5,ethereum:40+i*5},costs:{bitcoin:50,ethereum:35},cash:0}])};
   return [false,true].flatMap(pct=>[false,true].map(big=>{
     const g=paintAssets(el,res,{pct,big});legend.innerHTML=assetLegend(g,1);
     const lines=[...el.querySelectorAll('.pc-plot path')],keys=[...legend.querySelectorAll('path')];
     return {count:lines.length,keys:keys.length,dashed:[...lines,...keys].some(p=>!!p.getAttribute('stroke-dasharray')),colors:new Set(lines.map(p=>p.style.stroke)).size};
   }));
 });
 for(const r of results)expect(r).toEqual({count:2,keys:2,dashed:false,colors:2});
});

test('absolute profit: cash flows, realized profit and unknown values',async({page})=>{
 await openApp(page);
 const result=await page.evaluate(()=>absoluteProfitSeries({pts:[[1,12000,10000,0],[2,17000,15000,0],[3,18000,15000,0],[4,17000,14000,0],[5,80,100,30],[6,null,100,0]]})[0].v);
 expect(result).toEqual([2000,2000,3000,3000,10,null]);
});
test('absolute profit: zero crossing, privacy and both chart sizes',async({page})=>{
 await openApp(page);
 const results=await page.evaluate(()=>{
   const el=document.createElement('div'),now=Date.now(),res={pts:[[now-864e5,90,100,0],[now,110,100,0]]};
   const old=settings.privacy;
   try{return [false,true].flatMap(big=>[false,true].map(privacy=>{
     settings.privacy=privacy;const g=paintAssets(el,res,{big,profit:true});
     return {big,privacy,values:g.S[0].v,zero:g.Y(0)>0&&g.Y(0)<g.H,positive:el.querySelectorAll('path.positive').length,negative:el.querySelectorAll('path.negative').length,neutral:el.querySelectorAll('path.cpt-chart-primary').length,legend:assetLegend(g,1)};
   }))}finally{settings.privacy=old}
 });
 for(const r of results){expect(r.values).toEqual([-10,10]);expect(r.zero).toBe(true);expect(r.positive).toBe(r.privacy?0:1);expect(r.negative).toBe(r.privacy?0:1);expect(r.neutral).toBe(r.privacy?1:0);if(r.privacy)expect(r.legend).not.toContain('10');}
});
test('absolute profit: selectable overview and no page overflow',async({page})=>{
 await openApp(page);await seedTransactions(page);
 await page.locator('[data-act=pview][data-v=profit]').click();await chartReady(page);
 const r=await page.evaluate(()=>({selected:settings.pView,legend:document.querySelector('#plegend b')?.textContent,overflow:document.documentElement.scrollWidth>innerWidth}));
 expect(r.selected).toBe('profit');expect(r.legend).toContain('Winst/verlies');expect(r.overflow).toBe(false);
});
