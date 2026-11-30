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
