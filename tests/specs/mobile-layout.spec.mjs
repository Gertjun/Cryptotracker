import {test,expect} from '@playwright/test';
import {openApp,seedTransactions} from './helpers.mjs';
test('W63.2 navigation and analysis fit a narrow or wide viewport',async({page},testInfo)=>{
 const errors=await openApp(page);await seedTransactions(page);
 const phone=testInfo.project.name==='telefoon';
 if(phone)await page.setViewportSize({width:320,height:568});
 await page.evaluate(()=>{location.hash='#analyse/administratie'});
 const tabs=page.locator('.rep-tabs');
 await expect(tabs).toBeVisible();
 await expect(tabs.getByRole('link',{name:'Administratie'})).toHaveAttribute('aria-current','page');
 await expect(tabs.getByRole('link')).toHaveCount(5);
 const sizes=await tabs.getByRole('link').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().height));
 expect(Math.min(...sizes)).toBeGreaterThanOrEqual(44);
 await tabs.getByRole('link',{name:'Plannen'}).click();
 await expect(tabs.getByRole('link',{name:'Plannen'})).toHaveAttribute('aria-current','page');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 expect(errors).toEqual([]);
});

test('W63.2 device density selection is retained after reload',async({page})=>{
 const errors=await openApp(page);await seedTransactions(page);
 await page.evaluate(()=>{location.hash='#instellingen'});
 const sec=page.locator('[data-setsec=view]');if(await sec.isVisible())await sec.click();
 const select=page.locator('#s_density');
 await expect(select).toBeVisible();
 await select.selectOption('calm');
 await expect(page.locator('html')).toHaveAttribute('data-cpt-density','calm');
 await page.reload();
 await expect(page.locator('html')).toHaveAttribute('data-cpt-density','calm');
 await page.evaluate(()=>{location.hash=''});
 await expect(page.locator('#heroVal')).toBeVisible();
 expect(errors).toEqual([]);
});

test('W63.3 calm overview puts holdings before secondary cards and keeps actions reachable',async({page})=>{
 const errors=await openApp(page);await seedTransactions(page);
 await page.evaluate(()=>{settings.density='calm';render()});
 const secondary=page.locator('#homeSecondary');await expect(secondary).toBeVisible();
 const order=await page.evaluate(()=>{const h=[...document.querySelectorAll('#view .list-head h2')].find(x=>x.textContent==='Bezittingen'),s=document.querySelector('#homeSecondary');return Boolean(h&&s&&(h.compareDocumentPosition(s)&Node.DOCUMENT_POSITION_FOLLOWING))});
 expect(order).toBe(true);
 await expect(secondary).toHaveAttribute('open','');
 await secondary.locator('summary').click();await expect(secondary).not.toHaveAttribute('open','');
 await page.evaluate(()=>render());await expect(secondary).not.toHaveAttribute('open','');
 await secondary.locator('summary').click();await expect(secondary).toHaveAttribute('open','');
 await page.evaluate(()=>{settings.density='full';render()});
 await expect(secondary).toHaveCount(0);await expect(page.locator('.home-primary>.side-col')).toHaveCount(1);
 expect(errors).toEqual([]);
});

test('W63.3 calm mobile holdings keep financial values visible and market details on request',async({page},testInfo)=>{
 test.skip(testInfo.project.name!=='telefoon','Mobile list only');
 const errors=await openApp(page);await seedTransactions(page);
 await page.evaluate(()=>{settings.density='calm';render()});
 const b=page.locator('#homeMarketToggle'),list=page.locator('#homeHoldList'),row=list.locator('.row').first();
 await expect(b).toHaveAttribute('aria-expanded','false');
 await expect(row.locator('.v')).toBeVisible();
 await expect(row.locator('.chg')).toBeVisible();
 await expect(row.locator('.mkt-chg')).toBeHidden();
 await expect(row.locator('.hold-avg')).toBeHidden();
 await b.click();await expect(b).toHaveAttribute('aria-expanded','true');
 await expect(row.locator('.mkt-chg')).toBeVisible();
 await expect(row.locator('.hold-avg')).toBeVisible();
 await page.evaluate(()=>render());await expect(b).toHaveAttribute('aria-expanded','true');
 await b.click();await expect(row.locator('.mkt-chg')).toBeHidden();
 expect(errors).toEqual([]);
});


test('W63.4c coin chart uses a neutral line and hides personal overlays in privacy',async({page})=>{
 const errors=await openApp(page);await seedTransactions(page);
 await page.evaluate(()=>{settings.pMarkers=false;settings.privacy=false;location.hash='#coin/'+encodeURIComponent(data.txs.find(t=>t.type==='buy'&&t.coinId).coinId)});
 const chart=page.locator('#chart'),toggle=page.locator('[data-act=pfmarkers]');
 await expect(chart.locator('.cpt-chart-primary')).toBeVisible();
 await expect(chart.locator('linearGradient')).toHaveCount(0);
 await expect(chart.locator('.buy-dot')).toHaveCount(0);
 await expect(toggle).toHaveAttribute('aria-pressed','false');
 await toggle.click();await expect(toggle).toHaveAttribute('aria-pressed','true');
 await page.evaluate(()=>{settings.privacy=true;render()});
 await expect(chart.locator('.cpt-chart-primary')).toBeVisible();
 await expect(chart.locator('.buy-dot,.avg-lbl,.cpt-key-reference')).toHaveCount(0);
 await expect(chart).not.toHaveAttribute('aria-label',/gemiddelde aankoopprijs/i);
 await expect(toggle).toHaveCount(0);
 expect(errors).toEqual([]);
});


test('W63.4c coin chart keyboard navigation exposes public quotes in privacy',async({page})=>{
 const errors=await openApp(page);await seedTransactions(page);
 await page.evaluate(()=>{settings.privacy=true;location.hash='#coin/'+encodeURIComponent(data.txs.find(t=>t.type==='buy'&&t.coinId).coinId)});
 const plot=page.locator('#chart [role=slider]');await expect(plot).toBeVisible();
 await plot.focus();await plot.press('Home');await expect(plot).toHaveAttribute('aria-valuenow','0');
 await expect(plot).toHaveAttribute('aria-valuetext',/€/);
 await plot.press('End');const max=await plot.getAttribute('aria-valuemax');await expect(plot).toHaveAttribute('aria-valuenow',max);
 await plot.press('Home');await plot.press('Escape');await expect(plot).toHaveAttribute('aria-valuenow',max);
 await expect(page.locator('#chart .avg-lbl,#chart .buy-dot')).toHaveCount(0);
 expect(errors).toEqual([]);
});


test('W63.4c coin chart six widths and all periods',async({page})=>{
 const errors=await openApp(page);await seedTransactions(page);
 await page.evaluate(()=>{settings.pMarkers=false;settings.privacy=false;location.hash='#coin/'+encodeURIComponent(data.txs.find(t=>t.type==='buy'&&t.coinId).coinId)});
 const plot=page.locator('#chart [role=slider]');await expect(plot).toBeVisible();
 for(const width of [320,393,768,1024,1920,3840]){await page.setViewportSize({width,height:900});await expect(plot).toBeVisible();expect(await page.evaluate(()=>{const p=document.querySelector('#chart .pc-plot').getBoundingClientRect(),c=document.querySelector('#chart').getBoundingClientRect();return p.left>=c.left-1&&p.right<=c.right+1&&p.width>0})).toBe(true)}
 for(const range of ['1','7','30','90','365','max']){await page.locator('[data-range="'+range+'"]').click();await expect(plot).toBeVisible();await expect(page.locator('#chart .cpt-chart-primary')).toBeVisible()}
 expect(errors).toEqual([]);
});


test('W63.4c controlled quote timestamps, gaps and currency conversion',async({page})=>{
 const errors=await openApp(page);await seedTransactions(page);
 await page.evaluate(()=>{settings.unit='EUR';settings.privacy=true;settings.range='1';location.hash='#coin/ethereum'});
 const plot=page.locator('#chart [role=slider]');await expect(plot).toBeVisible();
 const result=await page.evaluate(async()=>{
   const now=Date.now(),a=now-3600000,b=a+300000,c=b+300000,z=now-120000;
   const originalFetch=fetchChart,originalK=K,originalFx=fx,originalPrices=prices.ethereum;
   try{
     fetchChart=async()=>[[a,2000],[b,2100],[c,2200],[now+60000,999999]];
     prices.ethereum={...originalPrices,price:2400,ts:z,sourceTs:z,unavailable:false};
     fx={btcEur:60000,btcUsd:66000,ts:now};
     const out={};
     for(const unit of ['EUR','USD','BTC']){
       settings.unit=unit;K=()=>2;
       await drawChart(computeCoin('ethereum'));
       const p=document.querySelector('#chart [role=slider]');
       out[unit]={last:p.getAttribute('aria-valuetext'),max:p.getAttribute('aria-valuemax'),path:document.querySelector('#chart .cpt-chart-primary').getAttribute('d')};
     }
     settings.unit='BTC';K=()=>NaN;await drawChart(computeCoin('ethereum'));out.missing=document.querySelector('#chart').textContent;
     settings.unit='EUR';prices.ethereum={...originalPrices,price:2400,ts:now-3600000,sourceTs:now-3600000,unavailable:true};
     fetchChart=async()=>[[a,1e-14],[b,2e-14],[c,3e-14]];await drawChart(computeCoin('ethereum'));
     out.tiny=document.querySelector('#chart [role=slider]').getAttribute('aria-valuetext');out.stale=document.querySelector('#chart').textContent;
     return out;
   }finally{fetchChart=originalFetch;K=originalK;fx=originalFx;prices.ethereum=originalPrices;settings.unit='EUR'}
 });
 expect(result.EUR.last).toContain('€ 2.400,00');expect(result.USD.last).toContain('$ 2.640,00');expect(result.BTC.last).toContain('₿ 0,08');
 expect(result.EUR.max).toBe('3');expect((result.EUR.path.match(/M/g)||[]).length).toBeGreaterThan(1);
 expect(result.missing).toContain('historische Bitcoin-koersen ontbreken');
 expect(result.tiny).toContain('3.000e-14');expect(result.stale).toContain('Laatste grafiekwaarneming');
 expect(errors).toEqual([]);
});


test('W63.4c actual historical BTC lookup and transaction marker privacy',async({page})=>{
 const errors=await openApp(page);await seedTransactions(page);
 await page.evaluate(()=>{settings.unit='EUR';settings.privacy=false;settings.range='1';location.hash='#coin/ethereum'});
 const plot=page.locator('#chart [role=slider]');await expect(plot).toBeVisible();
 const result=await page.evaluate(async()=>{
   const now=Date.now(),a=now-3600000,b=now-1800000;
   const oldFetch=fetchChart,oldFx=fx,oldPrices=prices.ethereum,oldCache=chartCache,oldHist=data.hist,oldTx=data.txs;
   const oldSettings={unit:settings.unit,privacy:settings.privacy,pMarkers:settings.pMarkers};
   try{
     fetchChart=async()=>[[a,2000],[b,3000]];
     fx={btcEur:60000,btcUsd:66000,ts:now};
     prices.ethereum={...oldPrices,price:3000,ts:b,sourceTs:b,unavailable:true};
     data.hist={};chartCache={'bitcoin|1':{ts:now,pts:[[a,40000],[b,50000]]}};
     settings.unit='BTC';settings.privacy=true;
     await drawChart(computeCoin('ethereum'));
     const p=document.querySelector('#chart [role=slider]');
     const last=p.getAttribute('aria-valuetext');p.dispatchEvent(new KeyboardEvent('keydown',{key:'Home',bubbles:true}));const first=p.getAttribute('aria-valuetext');
     chartCache={};await drawChart(computeCoin('ethereum'));const missing=document.querySelector('#chart').textContent;
     settings.unit='EUR';settings.privacy=false;settings.pMarkers=true;
     const base={coinId:'ethereum',name:'Ethereum',symbol:'ETH',sym:'eth',acct:'Testbroker',qty:1,fee:10,created:now,mod:now};
     data.txs=[{...base,id:'chart-buy',type:'buy',price:2000,date:new Date(a).toISOString()},{...base,id:'chart-sell',type:'sell',price:3000,date:new Date(b).toISOString()}];
     await drawChart(computeCoin('ethereum'));
     const buy=document.querySelector('#chart .buy-dot:not(.sell)')?.title,sell=document.querySelector('#chart .buy-dot.sell')?.title;
     settings.pMarkers=false;await drawChart(computeCoin('ethereum'));const hidden=document.querySelectorAll('#chart .buy-dot').length;
     settings.pMarkers=true;settings.privacy=true;await drawChart(computeCoin('ethereum'));const privateCount=document.querySelectorAll('#chart .buy-dot,#chart .avg-lbl').length;
     return {first,last,missing,buy,sell,hidden,privateCount};
   }finally{fetchChart=oldFetch;fx=oldFx;prices.ethereum=oldPrices;chartCache=oldCache;data.hist=oldHist;data.txs=oldTx;Object.assign(settings,oldSettings)}
 });
 expect(result.first).toContain('₿ 0,05');expect(result.last).toContain('₿ 0,06');
 expect(result.missing).toContain('historische Bitcoin-koersen ontbreken');
 expect(result.buy).toContain('Aankoop');expect(result.buy).toContain('incl. kosten');
 expect(result.sell).toContain('Verkoop');expect(result.sell).toContain('bruto koers');
 expect(result.hidden).toBe(0);expect(result.privateCount).toBe(0);
 expect(errors).toEqual([]);
});


test('W63.4d integrated comparison charts fit six widths in both themes',async({page})=>{
 const errors=await openApp(page);await seedTransactions(page);
 await page.evaluate(()=>{settings.privacy=false;location.hash='#analyse/vergelijken'});
 await expect(page.locator('.cmp-chart')).toBeVisible();
 await page.evaluate(()=>{const now=Date.now();const host=document.createElement('section');host.id='w634d-check';host.className='card';document.querySelector('#view').prepend(host);const original=benchData;try{benchData=()=>({you:120,bench:100,pts:[[now-864e5,90,90],[now,120,100]]});host.innerHTML=benchCard()+retChart([{v:120,label:'jan',title:'jan: 120'},{v:-20,label:'feb',title:'feb: -20'}],{h:210})}finally{benchData=original}});
 const result=await page.evaluate(()=>{const original=settings.theme;const colors=[];try{for(const theme of ['light','dark']){settings.theme=theme;applyTheme();const p=document.querySelector('#w634d-check .bench-chart .cpt-chart-primary');const c=document.querySelector('#w634d-check .cc-line polyline');colors.push({primary:getComputedStyle(p).stroke,cumulative:getComputedStyle(c).stroke})}return colors}finally{settings.theme=original;applyTheme()}});
 for(const c of result){expect(c.primary).toBe(c.cumulative);expect(c.primary).not.toBe('none')}
 for(const theme of ['light','dark']){
   await page.evaluate(v=>{settings.theme=v;applyTheme()},theme);
   for(const width of [320,393,768,1024,1920,3840]){
     await page.setViewportSize({width,height:900});
     const sizes=await page.evaluate(()=>[...document.querySelectorAll('#w634d-check .bench-chart,#w634d-check .cc,.cmp-chart')].map(e=>{const b=e.getBoundingClientRect();return {width:b.width,height:b.height,left:b.left,right:b.right,viewport:innerWidth}}));
     expect(sizes.length).toBeGreaterThanOrEqual(3);
     for(const b of sizes){expect(b.width).toBeGreaterThan(0);expect(b.height).toBeGreaterThan(0);expect(b.left).toBeGreaterThanOrEqual(-1);expect(b.right).toBeLessThanOrEqual(b.viewport+1)}
   }
 }
 expect(errors).toEqual([]);
});


test('W63.4e allocation legend uses shared palette and hides proportions in privacy',async({page})=>{
 const errors=await openApp(page);await seedTransactions(page);
 await page.evaluate(()=>{settings.privacy=false;location.hash='';render()});
 const card=page.locator('.cpt-allocation');await expect(card).toBeVisible();await expect(card.locator('.cpt-allocation-legend li').first()).toBeVisible();
 const result=await page.evaluate(()=>{const card=document.querySelector('.cpt-allocation'),bars=[...card.querySelectorAll('.alloc-bar>div')],keys=[...card.querySelectorAll('.cpt-allocation-legend li')],sum=keys.reduce((s,k)=>s+Number(k.querySelector('b').textContent.replace('%','').replace(',','.')),0);return {count:bars.length,keys:keys.length,sum,same:bars.every((b,i)=>b.style.background===keys[i].querySelector('i').style.background),palette:PAL[0]}});
 expect(result.count).toBe(result.keys);expect(result.count).toBeGreaterThan(0);expect(Math.abs(result.sum-100)).toBeLessThan(0.5);expect(result.same).toBe(true);
 await page.setViewportSize({width:320,height:900});await expect(card).toBeVisible();expect(await card.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
 await page.evaluate(()=>{settings.privacy=true;render()});await expect(card).toContainText('verborgen in privacymodus');await expect(card.locator('.alloc-bar,.cpt-allocation-legend')).toHaveCount(0);expect(errors).toEqual([]);
});


test('W63.4f portfolio pointer and touch cancellation synchronize accessible value',async({page})=>{
 const errors=await openApp(page);await seedTransactions(page);
 await page.evaluate(()=>{settings.privacy=false;settings.pView='total';location.hash='';render()});
 const plot=page.locator('#pchart [role=slider]');await expect(plot).toBeVisible();
 const result=await plot.evaluate(el=>{const r=el.getBoundingClientRect();el.dispatchEvent(new MouseEvent('mousemove',{clientX:r.left,clientY:r.top+10,bubbles:true}));const first=el.getAttribute('aria-valuenow');el.dispatchEvent(new Event('touchcancel',{bubbles:true}));return {first,last:el.getAttribute('aria-valuenow'),max:el.getAttribute('aria-valuemax')}});
 expect(result.first).toBe('0');expect(result.last).toBe(result.max);
 await page.evaluate(()=>{settings.privacy=true;render()});await expect(page.locator('#view [data-act=pfmarkers]')).toHaveCount(0);await expect(page.locator('#pperiod')).not.toContainText('Rendement');expect(errors).toEqual([]);
});


test('W63.4f private portfolio hover does not render historical amounts and percentages',async({page})=>{
 const errors=await openApp(page);await seedTransactions(page);await page.evaluate(()=>{settings.privacy=true;settings.pView='total';location.hash='';render()});const plot=page.locator('#pchart [role=slider]');await expect(plot).toBeVisible();await plot.focus();await plot.press('Home');await expect(page.locator('#heroVal')).toHaveText('Bedragen verborgen');await expect(page.locator('#heroPl')).not.toContainText('%');await expect(page.locator('#heroSub')).toHaveText('Persoonlijke gegevens verborgen');await expect(plot).toHaveAttribute('aria-valuetext',/bedragen verborgen/);expect(errors).toEqual([]);
});

test('W63.4f primary chart and axis contrast across all six themes',async({page})=>{
 const errors=await openApp(page);const result=await page.evaluate(()=>{const old=settings.theme,probe=document.createElement('div');document.body.append(probe);const get=v=>{probe.style.color='var('+v+')';const color=getComputedStyle(probe).color,m=color.match(/^rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)(?:\s*,\s*1(?:\.0+)?)?\s*\)$/);if(!m)throw new Error('Unsupported computed color for '+v+': '+color);return m.slice(1,4).map(Number)};const contrast=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};try{return THEMES.map(([theme])=>{settings.theme=theme;applyTheme();const bg=get('--card');return {theme,primary:contrast(get('--cpt-chart-primary'),bg),reference:contrast(get('--cpt-chart-reference'),bg),axis:contrast(get('--cpt-chart-axis'),bg)}})}finally{settings.theme=old;applyTheme();probe.remove()}});for(const r of result){expect(r.primary,r.theme+' primary').toBeGreaterThanOrEqual(3);expect(r.reference,r.theme+' reference').toBeGreaterThanOrEqual(3);expect(r.axis,r.theme+' axis').toBeGreaterThanOrEqual(4.5)}expect(errors).toEqual([]);
});


test('W63.5 coin detail has named groups and retains existing actions',async({page})=>{
 const errors=await openApp(page);await seedTransactions(page);await page.evaluate(()=>{location.hash='#coin/bitcoin'});
 await page.evaluate(()=>{settings.density='full';render()});
 for(const name of ['Positie','Markt','Tools','Transacties'])await expect(page.getByRole('heading',{name,exact:true})).toBeVisible();
 await expect(page.getByRole('region',{name:'Markt',exact:true})).toBeVisible();await expect(page.getByRole('region',{name:'Tools',exact:true})).toBeVisible();await expect(page.getByRole('region',{name:'Transacties',exact:true})).toBeVisible();await expect(page.locator('#chart')).toBeVisible();await expect(page.locator('.coin-txs [data-tx]').first()).toBeAttached();await expect(page.locator('.coin-head [data-act=watch]')).toBeVisible();expect(errors).toEqual([]);
});


test('W63.5 calm coin details disclose market and tools and retain state on render',async({page})=>{
 const errors=await openApp(page);await seedTransactions(page);await page.evaluate(()=>{settings.density='calm';location.hash='#coin/ethereum'});
 const market=page.locator('#coin-market-details'),tools=page.locator('#coin-tools-details');await expect(market).toBeVisible();await expect(tools).toBeVisible();await expect(market).not.toHaveAttribute('open','');await expect(tools).not.toHaveAttribute('open','');await expect(page.locator('#chart')).toBeVisible();await expect(page.locator('.coin-txs')).toBeVisible();await expect(page.locator('[data-act=addalert]')).toBeHidden();await market.locator('summary').click();await expect(page.locator('[data-act=addalert]')).toBeVisible();await tools.locator('summary').click();await expect(page.locator('.sell-sim')).toBeVisible();await page.evaluate(()=>render());await expect(market).toHaveAttribute('open','');await expect(tools).toHaveAttribute('open','');await tools.locator('summary').click();await expect(page.locator('.sell-sim')).toBeHidden();await page.evaluate(()=>{settings.density='full';render()});await expect(market).toHaveCount(0);await expect(page.locator('.sell-sim')).toBeVisible();expect(errors).toEqual([]);
});


test('W63.5 integral coin detail layout across six widths and both densities',async({page})=>{
 const errors=await openApp(page);await seedTransactions(page);
 await page.evaluate(()=>{location.hash='#coin/ethereum'});
 await expect(page.locator('#chart')).toBeVisible();
 for(const width of [320,393,768,1024,1920,3840]){
  await page.setViewportSize({width,height:900});
  for(const density of ['calm','full']){
   await page.evaluate(density=>{settings.density=density;applyDensity();render()},density);
   const plot=page.locator('#chart');await expect(plot).toBeVisible();
   await expect(page.locator('.coin-txs')).toBeVisible();
   if(density==='calm'){
    for(const key of ['market','tools']){
     const details=page.locator('#coin-'+key+'-details'),summary=details.locator('summary');
     await expect(summary).toBeVisible();
     expect((await summary.boundingBox()).height).toBeGreaterThanOrEqual(44);
     if(await details.getAttribute('open')===null)await summary.click();
     await expect(details).toHaveAttribute('open','');
    }
   }
   for(const selector of ['[data-act=addalert]','.sell-sim','.avg-calc','.coin-head [data-act=watch]'])await expect(page.locator(selector)).toBeVisible();
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+' '+density).toBe(true);
   const ids=await page.locator('.coin-page [id]').evaluateAll(nodes=>nodes.map(n=>n.id));
   expect(new Set(ids).size).toBe(ids.length);
  }
 }
 expect(errors).toEqual([]);
});

test('W63.5 coin detail handles held, closed and watch-only positions',async({page})=>{
 const errors=await openApp(page);await seedTransactions(page);
 await page.evaluate(()=>{settings.density='full';location.hash='#coin/ethereum'});
 await expect(page.locator('.pl-card')).toBeVisible();
 await expect(page.locator('.sell-sim')).toBeVisible();
 await page.evaluate(()=>{
  const id='ethereum',original=data.txs.find(t=>t.coinId===id&&t.type==='buy');
  const buy={...original,id:'w635-buy',qty:1,price:100,fee:0,date:'2025-01-01T10:00:00'};
  const sell={...buy,id:'w635-sell',type:'sell',price:120,date:'2025-01-02T10:00:00'};
  data.txs=[buy,sell];data.updated=Date.now()+1;render();
 });
 await expect(page.locator('.coin-side')).toContainText('Positie gesloten');
 await expect(page.locator('.sell-sim,.avg-calc')).toHaveCount(0);
 await expect(page.locator('.coin-txs')).toBeVisible();
 // A coin without transactions remains routable only while it is watched.
 if(!await page.evaluate(()=>isWatched('ethereum')))await page.locator('.coin-head [data-act=watch]').click();
 expect(await page.evaluate(()=>isWatched('ethereum'))).toBe(true);
 await page.evaluate(()=>{data.txs=[];data.updated=Date.now()+2;render()});
 await expect(page.locator('.coin-head [data-act=watch]')).toHaveText('★ Volg je');
 await expect(page.locator('[data-act=addbuy]')).toBeVisible();
 await expect(page.locator('.coin-txs')).toHaveCount(0);
 await expect(page.locator('[data-act=addalert]')).toBeVisible();
 await expect(page.locator('.coin-head [data-act=watch]')).toBeVisible();
 expect(errors).toEqual([]);
});


test('W63.6 transaction filters reset search and selections without modifying data',async({page})=>{
 const errors=await openApp(page);await seedTransactions(page);await page.evaluate(()=>{location.hash='#transacties'});
 const q=page.locator('#tf_q'),reset=page.locator('#txReset');await expect(q).toBeVisible();await expect(reset).toBeHidden();const before=await page.evaluate(()=>JSON.stringify(data.txs));
 const filter=page.locator('.filt-btn');if(await filter.isVisible())await filter.click();
 await page.locator('#tf_coin').selectOption('ethereum');await page.locator('[data-tf=buy]').click();await expect(page.locator('[data-tf=buy]')).toHaveAttribute('aria-pressed','true');await q.fill('no-match-w636');await expect(page.locator('#txOut')).toContainText('Geen transacties gevonden');await expect(reset).toBeVisible();await reset.click();await expect(q).toBeFocused();await expect(q).toHaveValue('');await expect(page.locator('#tf_coin')).toHaveValue('all');await expect(page.locator('[data-tf=all]')).toHaveAttribute('aria-pressed','true');await expect(reset).toBeHidden();expect(await page.evaluate(()=>JSON.stringify(data.txs))).toBe(before);expect(errors).toEqual([]);
});

test('W63.6 transaction controls remain reachable across six widths and both densities',async({page})=>{
 const errors=await openApp(page);await seedTransactions(page);
 await page.evaluate(()=>{location.hash='#transacties'});
 await expect(page.locator('#tf_q')).toBeVisible();
 const before=await page.evaluate(()=>JSON.stringify(data.txs));
 for(const width of [320,393,768,1024,1920,3840]){
  await page.setViewportSize({width,height:900});
  for(const density of ['calm','full']){
   await page.evaluate(density=>{settings.density=density;applyDensity();render()},density);
   const search=page.locator('#tf_q'),filter=page.locator('.filt-btn');
   await expect(search).toBeVisible();
   if(await filter.isVisible()&&await filter.getAttribute('aria-expanded')==='false')await filter.click();
   for(const selector of ['#tf_q','#tf_coin','#tf_year','[data-tf=all]']){
    const control=page.locator(selector);await expect(control).toBeVisible();
    expect((await control.boundingBox()).height).toBeGreaterThanOrEqual(44);
   }
   await expect(page.locator('[data-act=csvfiltered]')).toBeVisible();
   await search.fill('no-match-w636-layout');
   await expect(page.locator('#txOut')).toContainText('Geen transacties gevonden');
   await expect(page.locator('#txReset')).toBeVisible();
   await page.locator('#txReset').click();
   await expect(search).toHaveValue('');
   await expect(page.locator('#txOut [data-tx]').first()).toBeAttached();
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+' '+density).toBe(true);
  }
 }
 expect(await page.evaluate(()=>JSON.stringify(data.txs))).toBe(before);
 expect(errors).toEqual([]);
});

test('W63.7 mobile settings categories are reachable without replacing unsaved fields',async({page})=>{
 const errors=await openApp(page);await seedTransactions(page);
 await page.setViewportSize({width:393,height:852});
 await page.evaluate(()=>{location.hash='#instellingen'});
 const nav=page.locator('#setNav');await expect(nav).toBeVisible();
 await expect(nav.locator('button')).toHaveCount(7);
 const repo=page.locator('#s_repo');await expect(repo).toBeVisible();
 await repo.fill('example/unsaved');
 await nav.locator('[data-setsec=view]').click();
 await expect(nav.locator('[data-setsec=view]')).toHaveAttribute('aria-current','true');
 await expect(nav.locator('[data-setsec=view]')).toHaveAttribute('aria-controls','set-pane-view');
 await expect(repo).toBeHidden();
 await expect(page.locator('.set-pane:visible')).toHaveCount(1);
 await expect(page.locator('#st_view')).toBeInViewport();
 await page.locator('#s_density').scrollIntoViewIfNeeded();
 await expect(page.locator('#s_density')).toBeInViewport();
 await nav.locator('[data-setsec=sync]').click();
 await expect(repo).toBeVisible();
 await expect(repo).toHaveValue('example/unsaved');
 await expect(page.locator('#st_view')).toBeHidden();
 await expect(page.locator('.set-pane:visible')).toHaveCount(1);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 expect(errors).toEqual([]);
});

test('W63.7 integral settings layout across six widths and both densities',async({page})=>{
 test.setTimeout(120000);
 const errors=await openApp(page);await seedTransactions(page);
 await page.evaluate(()=>{location.hash='#instellingen'});
 const nav=page.locator('#setNav');await expect(nav).toBeVisible();
 const before=await page.evaluate(()=>JSON.stringify(data.txs));
 await nav.locator('[data-setsec=sync]').click();
 await page.locator('#s_repo').fill('example/w637-unsaved');
 const groups=[['sync','st_sync'],['view','st_view'],['pf','st_pf'],['sec','st_sec'],['cg','st_cg'],['data','st_bak'],['about','st_about']];
 for(const width of [320,393,768,1024,1920,3840]){
  await page.setViewportSize({width,height:900});
  for(const density of ['calm','full']){
   await page.evaluate(density=>{settings.density=density;applyDensity();render()},density);
   await expect(nav.locator('button')).toHaveCount(7);
   for(const [key,heading] of groups){
    const button=nav.locator('[data-setsec='+key+']');
    await expect(button).toBeVisible();
    expect((await button.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await button.click();
    await expect(button).toHaveAttribute('aria-current','true');
    await expect(button).toHaveAttribute('aria-controls','set-pane-'+key);
    await expect(page.locator('#'+heading)).toBeVisible();
    await expect(page.locator('.set-pane:visible')).toHaveCount(1);
    await expect(nav.locator('[aria-current=true]')).toHaveCount(1);
    const layout=await page.evaluate(()=>({viewport:innerWidth,scrollWidth:document.documentElement.scrollWidth,overflow:[...document.querySelectorAll('#setView *')].filter(e=>e.getClientRects().length&&e.getBoundingClientRect().right>innerWidth+1).slice(0,12).map(e=>({tag:e.tagName,id:e.id,cls:String(e.className),right:Math.round(e.getBoundingClientRect().right)}))}));
    expect(layout.scrollWidth,width+' '+density+' '+key+' '+JSON.stringify(layout)).toBeLessThanOrEqual(layout.viewport+1);
   }
   const ids=await page.locator('#setView [id]').evaluateAll(nodes=>nodes.map(n=>n.id));
   expect(new Set(ids).size).toBe(ids.length);
   await nav.locator('[data-setsec=sync]').click();
   await expect(page.locator('#s_repo')).toHaveValue('example/w637-unsaved');
  }
 }
 expect(await page.evaluate(()=>JSON.stringify(data.txs))).toBe(before);
 expect(errors).toEqual([]);
});

test('W63.8 analysis sections have a consistent heading and preserve existing routes and add risk',async({page})=>{
 const errors=await openApp(page);await seedTransactions(page);
 await page.evaluate(()=>{location.hash='#analyse/rendement'});
 const tabs=page.locator('.rep-tabs');await expect(tabs).toBeVisible();
 for(const label of ['Rendement','Vergelijken','Risico','Plannen','Administratie']){
  const link=tabs.getByRole('link',{name:label,exact:true});
  await link.click();
  await expect(link).toHaveAttribute('aria-current','page');
  await expect(page.locator('#rep-section-title')).toHaveText(label);
  await expect(page.getByRole('region',{name:label,exact:true})).toBeVisible();
  await expect(page.locator('.rep-intro .hint')).not.toBeEmpty();
  await expect(page.locator('.rep-grid .card').first()).toBeVisible();
 }
 await expect(tabs.getByRole('link')).toHaveCount(5);
 expect(errors).toEqual([]);
});

test('W63.8 risk and comparison keep separate existing tools',async({page})=>{
 const errors=await openApp(page);await seedTransactions(page);
 await page.evaluate(()=>{location.hash='#analyse/risico'});
 await expect(page.locator('.card.beta')).toBeVisible();
 await expect(page.locator('.card.risk:not(.beta)')).toBeVisible();
 await expect(page.locator('.what-if')).toBeVisible();
 await expect(page.locator('.card.cmp')).toHaveCount(0);
 await page.locator('.rep-tabs a[href="#analyse/vergelijken"]').click();
 await expect(page.locator('.card.cmp')).toBeVisible();
 await expect(page.locator('.card.beta,.what-if')).toHaveCount(0);
 await page.locator('.rep-tabs a[href="#analyse/risico"]').click();
 await expect(page.locator('.card.beta')).toBeVisible();
 expect(errors).toEqual([]);
});

test('W63.8 risk details are optional in calm and expanded in full without changing tables',async({page})=>{
 const errors=await openApp(page);await seedTransactions(page);
 await page.evaluate(()=>{settings.density='calm';location.hash='#analyse/risico';render()});
 const risk=page.locator('[data-rep-detail=risk-table]'),beta=page.locator('[data-rep-detail=beta-table]');
 await expect(risk).toBeVisible();await expect(beta).toBeVisible();
 await expect(risk.locator('table')).toBeHidden();await expect(beta.locator('table')).toBeHidden();
 await expect(page.locator('.card.risk:not(.beta) .risk-lead')).toBeVisible();
 await risk.locator('summary').click();await expect(risk.locator('table')).toBeVisible();
 await page.evaluate(()=>render());await expect(risk.locator('table')).toBeVisible();await expect(beta.locator('table')).toBeHidden();
 await page.evaluate(()=>{settings.density='full';render()});await expect(risk.locator('table')).toBeVisible();await expect(beta.locator('table')).toBeVisible();
 expect(errors).toEqual([]);
});

test('W63.8 return tables disclose independently of zoom and keep the total visible',async({page})=>{
 const errors=await openApp(page);await seedTransactions(page);
 await page.evaluate(()=>{settings.density='calm';settings.repRet='month';location.hash='#analyse/rendement';render()});
 const periods=page.locator('[data-rep-detail=return-periods]'),years=page.locator('[data-rep-detail=return-years]');
 await expect(periods.locator('table')).toBeHidden();await expect(years.locator('table')).toBeHidden();
 await expect(page.locator('.rep-return .rep-total')).toBeVisible();
 await expect(page.locator('.rep-return .cc')).toBeVisible();
 await periods.locator('summary').click();await expect(periods.locator('table')).toBeVisible();
 await expect(page.locator('#zoom')).toHaveCount(0);
 await page.evaluate(()=>render());await expect(periods.locator('table')).toBeVisible();await expect(years.locator('table')).toBeHidden();
 await page.locator('.rep-return [data-act=zoomret]').click();await expect(page.locator('#zoom')).toBeVisible();await page.locator('#zoom [data-act=zoomclose]').click();
 await page.evaluate(()=>{settings.density='full';render()});await expect(periods.locator('table')).toBeVisible();await expect(years.locator('table')).toBeVisible();
 expect(errors).toEqual([]);
});

test('W63.8 analysis navigation fits six widths in both densities with unchanged transactions',async({page})=>{
 test.setTimeout(120000);
 const errors=await openApp(page);await seedTransactions(page);
 const before=await page.evaluate(()=>JSON.stringify(data.txs));
 for(const width of [320,393,768,1024,1920,3840]){
  await page.setViewportSize({width,height:900});
  for(const density of ['calm','full']){
   await page.evaluate(d=>{settings.density=d;applyDensity();render()},density);
   for(const [key,label] of [['rendement','Rendement'],['vergelijken','Vergelijken'],['risico','Risico'],['plannen','Plannen'],['administratie','Administratie']]){
    await page.evaluate(k=>{location.hash='#analyse/'+k},key);
    await expect(page.locator('#rep-section-title')).toHaveText(label);
    await expect(page.locator('.rep-tabs [aria-current=page]')).toHaveCount(1);
    const links=page.locator('.rep-tabs a');await expect(links).toHaveCount(5);
    for(let i=0;i<5;i++)await expect(links.nth(i)).toBeVisible();
    await expect.poll(()=>links.evaluateAll(nodes=>nodes.length===5?Math.min(...nodes.map(n=>n.getBoundingClientRect().height)):0),{message:width+' '+density+' '+key+' minimum target height'}).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+' '+density+' '+key).toBe(true);
    const ids=await page.locator('#view [id]').evaluateAll(nodes=>nodes.map(n=>n.id));expect(new Set(ids).size).toBe(ids.length);
   }
  }
 }
 expect(await page.evaluate(()=>JSON.stringify(data.txs))).toBe(before);expect(errors).toEqual([]);
});
test('W37 financial explanations are reachable with keyboard and touch without changing data',async({page})=>{
 const errors=await openApp(page);await seedTransactions(page);await page.evaluate(()=>{location.hash='#analyse/rendement'});
 const help=page.locator('.finance-help').filter({hasText:'Gerealiseerd en ongerealiseerd'});await expect(help).toBeVisible();
 const summary=help.locator('summary');await summary.focus();await summary.press('Enter');await expect(help.locator('p')).toBeVisible();await summary.press('Enter');await expect(help.locator('p')).toBeHidden();
 await summary.click();await expect(help.locator('p')).toBeVisible();expect(errors).toEqual([]);
});

test('W63.8 fixed contribution detail retains result and table contents across densities',async({page})=>{
 const errors=await openApp(page);await seedTransactions(page);
 await page.evaluate(()=>{settings.density='calm';location.hash='#analyse/vergelijken';render()});
 const d=page.locator('[data-rep-detail=dca-table]');await expect(d).toBeVisible();await expect(d.locator('table')).toBeHidden();
 const result=page.locator('.rep-dca .note-after');await expect(result).toBeVisible();
 await d.locator('summary').click();await expect(d.locator('table')).toBeVisible();
 await page.evaluate(()=>render());await expect(d.locator('table')).toBeVisible();
 await page.evaluate(()=>{settings.density='full';render()});await expect(d.locator('table')).toBeVisible();await expect(result).toBeVisible();expect(errors).toEqual([]);
});
test('W37 explanations remain open on render and are available on coin and risk pages',async({page})=>{
 const errors=await openApp(page);await seedTransactions(page);const before=await page.evaluate(()=>JSON.stringify(data.txs));
 for(const [route,label] of [['#coin/ethereum','Ongerealiseerd resultaat'],['#analyse/vergelijken','Benchmark'],['#analyse/risico','Correlatie en bèta']]){
  await page.evaluate(r=>{location.hash=r},route);
  const h=page.locator('.finance-help').filter({has:page.locator('summary',{hasText:label})});await expect(h).toBeVisible();
  await h.locator('summary').click();await expect(h.locator('p')).toBeVisible();await page.evaluate(()=>render());await expect(h.locator('p')).toBeVisible();
  await h.locator('summary').focus();await h.locator('summary').press('Enter');await expect(h.locator('p')).toBeHidden();await page.evaluate(()=>render());await expect(h.locator('p')).toBeHidden();await expect(h.locator('summary')).toBeFocused();
  // Simulate a redraw in the same task as the native state change, before toggle dispatch.
  await h.evaluate(el=>{el.open=true;render()});await expect(h.locator('p')).toBeVisible();
 }
 expect(await page.evaluate(()=>JSON.stringify(data.txs))).toBe(before);expect(errors).toEqual([]);
});

test('W68 portfolio result colors follow stepped contribution reference and privacy',async({page})=>{
 const errors=await openApp(page);await seedTransactions(page);
 const result=await page.evaluate(()=>{const w=document.createElement('div');document.body.append(w);try{
  const oldPrivacy=settings.privacy,oldRange=settings.pRange;settings.pRange='max';settings.privacy=false;
  try{const pts=[[1,80,100,0],[2,120,100,0],[3,120,140,0],[4,110,140,0],[5,140,140,0]];
   const direct=pfResultPaths(pts,x=>x,y=>y);const neutral=pfResultPaths([[1,100,100,0],[2,100,100,0]],x=>x,y=>y);
   paintPf(w,{pts},{big:false});const normal=w.querySelectorAll('.cpt-pf-result').length,normalPrimary=w.querySelectorAll('.cpt-chart-primary').length;
   paintPf(w,{pts},{big:true});const zoom=w.querySelectorAll('.cpt-pf-result').length,zoomPrimary=w.querySelectorAll('.cpt-chart-primary').length;
   const legend=pfLegend();settings.privacy=true;paintPf(w,{pts},{big:true});
   return {direct,neutral,normal,normalPrimary,zoom,zoomPrimary,legend,privateCount:w.querySelectorAll('.cpt-pf-result').length,privatePrimary:w.querySelectorAll('.cpt-chart-primary').length,privateLegend:pfLegend()};
  }finally{settings.privacy=oldPrivacy;settings.pRange=oldRange}
 }finally{w.remove()}});
 expect(result.direct).toContain('M1.000 80.000L1.500 100.000');expect(result.direct).toContain('M1.500 100.000L2.000 120.000');expect(result.direct).toContain('M3.000 120.000L4.000 110.000');expect(result.neutral).toContain('class="cpt-pf-result neutral"');expect(result.neutral).toContain('M1.000 100.000L2.000 100.000');expect(result.normal).toBe(2);expect(result.zoom).toBe(2);expect(result.normalPrimary).toBe(0);expect(result.zoomPrimary).toBe(0);expect(result.legend).not.toContain('cpt-key-primary');expect(result.privatePrimary).toBe(1);expect(result.privateLegend).toContain('cpt-key-primary');expect(result.legend).toContain('Boven inleg');expect(result.legend).toContain('Onder inleg');expect(result.privateCount).toBe(0);expect(result.privateLegend).not.toContain('Boven inleg');expect(errors).toEqual([]);
});


test('v5.2.1 dark theme uses vivid semantic colors and other themes retain their palette',async({page})=>{
 const errors=await openApp(page);
 const result=await page.evaluate(()=>{
  const original=settings.theme,rows=[];
  const rgb=h=>h.match(/[0-9a-f]{2}/gi).map(x=>parseInt(x,16));
  const lum=h=>rgb(h).map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4}).reduce((s,x,i)=>s+x*[.2126,.7152,.0722][i],0);
  const contrast=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
  try{for(const [theme] of THEMES){settings.theme=theme;applyTheme();const s=getComputedStyle(document.documentElement),get=k=>s.getPropertyValue(k).trim();const colors=['--bg','--card','--green','--red','--accent'].map(get);
   rows.push({theme,colors,preview:themeOf(theme)[3],contrast:theme==='dark'?colors.slice(2).map(c=>contrast(c,colors[1])):[],filled:theme==='dark'?contrast(get('--cpt-dark-on-accent'),colors[4]):null});
  }return rows}finally{settings.theme=original;applyTheme()}
 });
 expect(result.map(r=>[r.theme,...r.colors])).toEqual([
 ['dark','#101722','#192330','#22d483','#ff6a70','#6da8ff'],
 ['black','#000000','#0e1014','#1fd17a','#ff5a5f','#4f8cff'],
 ['navy','#0a1020','#111a2e','#22d483','#ff6a70','#62a0ff'],
 ['light','#f4f6f9','#ffffff','#17633f','#b84343','#38659b'],
 ['soft','#f3ede3','#fffaf2','#046b4b','#b02e2b','#1d58c4'],
 ['contrast','#ffffff','#ffffff','#00592c','#9e0f17','#0035a0']]);
 const dark=result[0];expect(dark.preview).toBe(dark.colors[4]);for(const c of dark.contrast)expect(c).toBeGreaterThanOrEqual(4.5);expect(dark.filled).toBeGreaterThanOrEqual(4.5);
 expect(errors).toEqual([]);
});
