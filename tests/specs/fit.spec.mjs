// Tabellen en grafieken passen op het scherm: geen schuifbalk opzij (op elke schermbreedte en elk scherm).
// Past een tabel niet, dan verdwijnen eerst de minst belangrijke kolommen, met een melding onder de tabel.
import {test,expect} from '@playwright/test';
import {openApp,seedTransactions,isPhone,chartReady} from './helpers.mjs';
const ROUTES=['','#transacties','#analyse/rendement','#analyse/vergelijken','#analyse/risico','#analyse/plannen','#analyse/administratie','#coin/bitcoin','#coin/fetch-ai'];
// alles wat opzij scrolt (behalve de bewust brede dag/week-grafiek in het vergrote scherm op een telefoon)
const overflow=page=>page.evaluate(()=>{const out=[],de=document.documentElement;if(de.scrollWidth>de.clientWidth+1)out.push('pagina');
  for(const el of document.querySelectorAll('body *')){const cs=getComputedStyle(el);if(!/auto|scroll/.test(cs.overflowX)||!el.getClientRects().length)continue;
    if(el.scrollWidth>el.clientWidth+1)out.push((el.id?'#'+el.id:el.className)+' '+el.scrollWidth+'>'+el.clientWidth)}return out});
test('geen schuifbalk opzij bij tabellen en grafieken',async({page},testInfo)=>{
  const widths=isPhone(testInfo)?[null]:[768,1024,1280,1440];
  const errors=await openApp(page);await seedTransactions(page);
  for(const w of widths){if(w)await page.setViewportSize({width:w,height:900});
    for(const r of ROUTES){await page.evaluate(h=>{location.hash=h},r);await page.waitForTimeout(500);
      expect(await overflow(page),`${w||'telefoon'} ${r||'overzicht'}`).toEqual([])}}
  expect(errors).toEqual([]);
});
test('te brede tabel: minst belangrijke kolommen verdwijnen, met melding; op 1440 px past alles',async({page},testInfo)=>{
  test.skip(isPhone(testInfo),'de tabellen staan alleen op de laptop');
  await openApp(page);await seedTransactions(page);
  await page.evaluate(()=>{location.hash='#transacties'});
  const note=page.locator('.fit-note');
  await expect(page.locator('.tbl-wrap.only-d tbody tr').first()).toBeVisible();
  await expect(note).toHaveCount(0);
  await page.setViewportSize({width:1024,height:900});
  await expect(note).toContainText('Broker · notitie');
  // De melding noemt precies welke kolommen op dit scherm zijn verborgen.
  const hiddenLabels=(await note.innerText()).split(/[·,]/).map(s=>s.trim()).filter(Boolean);
  expect(hiddenLabels.length).toBeGreaterThan(0);
  for(const label of hiddenLabels) await expect(page.locator(`.tbl-wrap.only-d thead th:has-text("${label}")`)).toBeHidden();
  // Munt staat als ticker in de tabel, met de volledige naam voor schermlezers
  await expect(page.locator('.tbl-wrap.only-d tbody .coin-cell',{hasText:'BTC'}).first()).toContainText('Bitcoin');
  await page.setViewportSize({width:1440,height:900});
  await expect(note).toHaveCount(0);
});
test('telefoon: koersverandering 1u, 24u, 7d en 30d op één regel onder elke munt (heel smal: twee regels)',async({page},testInfo)=>{
  test.skip(!isPhone(testInfo),'de lijst staat alleen op de telefoon');
  await openApp(page);await seedTransactions(page);
  // W63.3: open the optional market details before measuring actual layout.
  const toggle=page.locator('#homeMarketToggle');
  await expect(toggle).toHaveAttribute('aria-expanded','false');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded','true');
  for(const w of [430,390,375,360,320]){await page.setViewportSize({width:w,height:844});await page.waitForTimeout(300);
    const details=page.locator('#homeHoldList .mkt-chg');
    await expect(details.first()).toBeVisible();
    const res=await page.evaluate(()=>[...document.querySelectorAll('#homeHoldList .mkt-chg')].map(el=>{
      if(!el.getClientRects().length)throw new Error('Market details must be visible before measuring');
      const sp=[...el.children].filter(s=>!s.classList.contains('sr-only'));
      return{labels:sp.map(s=>s.querySelector('abbr').textContent).join(' '),
        lines:new Set(sp.map(s=>Math.round(s.getBoundingClientRect().top))).size,
        fits:sp.every(s=>s.scrollWidth<=s.clientWidth+1&&s.getBoundingClientRect().right<=el.getBoundingClientRect().right+1)}}));
    expect(res.length).toBeGreaterThan(0);
    for(const r of res)expect(r,`${w}px`).toEqual({labels:'1u 24u 7d 30d',lines:w<360?2:1,fits:true})}
});

test('portfolio-grafiek blijft binnen het paneel',async({page},testInfo)=>{
  const errors=await openApp(page);await seedTransactions(page);await chartReady(page);
  const bounds=await page.evaluate(()=>{const panel=document.querySelector('#pchart')?.closest('.panel'),chart=document.querySelector('#pchart'),svg=chart?.querySelector('svg');if(!panel||!chart||!svg)return null;
    const p=panel.getBoundingClientRect(),c=chart.getBoundingClientRect(),s=svg.getBoundingClientRect();
    return {panel:{left:p.left,right:p.right},chart:{left:c.left,right:c.right},svg:{left:s.left,right:s.right},viewport:document.documentElement.clientWidth}});
  expect(bounds, 'grafiek en paneel moeten bestaan').not.toBeNull();
  expect(bounds.chart.left).toBeGreaterThanOrEqual(bounds.panel.left-1);
  expect(bounds.chart.right).toBeLessThanOrEqual(bounds.panel.right+1);
  expect(bounds.svg.left).toBeGreaterThanOrEqual(bounds.chart.left-1);
  expect(bounds.svg.right).toBeLessThanOrEqual(bounds.chart.right+1);
  expect(errors).toEqual([]);
});
test('hoofdbalk toont appnaam, logo, versie en synchronisatiestatus',async({page},testInfo)=>{
  await openApp(page);
  const ver=await page.evaluate(()=>APP_VERSION.split(' ')[0]);   // geen vast nummer: volgt elke release
  const brand=isPhone(testInfo)?page.locator('#topbar'):page.locator('.app-nav-brand');   // laptop: merk in de zijbalk van PWA-Core (D67)
  await expect(brand.locator('img').first()).toBeVisible();
  await expect(brand).toContainText('Crypto Portfolio');
  await expect(brand).toContainText(ver);
  await expect(page.locator('#topbar .header-sync')).toBeVisible();
  await expect(page.locator('#topbar .app-screen-title')).toHaveText('Overzicht');
});


test('portefeuille tijdas past bij smalle en brede schermen, ook in zoom',async({page},testInfo)=>{
  await openApp(page);await seedTransactions(page);await chartReady(page);
  const check=async id=>{
    const labels=page.locator(id+' :is(.pc-x,.pc-xr)>span:visible');
    const rects=await labels.evaluateAll(els=>els.map(e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right}}));
    expect(rects.length).toBeGreaterThanOrEqual(3);
    for(let i=1;i<rects.length;i++)expect(rects[i].left).toBeGreaterThanOrEqual(rects[i-1].right-1);
  };
  for(const w of (isPhone(testInfo)?[320,393]:[768,1024,1920,3840])){
    await page.setViewportSize({width:w,height:900});await check('#pchart');
    await page.locator('[data-act=pzoom]').click();await expect(page.locator('#pzchart .pc-plot')).toBeVisible();await check('#pzchart');
    await page.locator('#zoom [data-act=zoomclose]').click();
  }
  await page.locator('#topbar [data-act=privacy]').click();await chartReady(page);
  await expect(page.locator('#pchart .pc-axis')).toBeHidden();
  await page.locator('[data-act=pzoom]').click();await expect(page.locator('#pzchart .pc-plot')).toBeVisible();
  await expect(page.locator('#pzchart .pc-axis')).toBeHidden();
  await expect(page.locator('#pzInfo')).toContainText('Bedragen verborgen');
  await expect(page.locator('#pzInfo')).not.toContainText(/€|₿|\\$/);
});
