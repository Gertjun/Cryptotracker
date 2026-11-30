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
 await expect(tabs.getByRole('link')).toHaveCount(4);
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
