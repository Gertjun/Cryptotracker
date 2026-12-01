import {test,expect} from '@playwright/test';
import {openApp} from './helpers.mjs';

test('W25 public global market validates timestamp and EUR cap, labels USD change and dominance points',async({page})=>{
 const errors=await openApp(page);
 const x=await page.evaluate(()=>{
  const now=Date.now(),ts=Math.floor(now/1000)*1000;
  const raw={data:{updated_at:ts/1000,total_market_cap:{eur:2e12},market_cap_percentage:{btc:58},market_cap_change_percentage_24h_usd:2}};
  const p=parseGlobalMarket(raw,now);
  const invalid=parseGlobalMarket({data:{...raw.data,market_cap_percentage:{btc:101}}},now);
  const future=parseGlobalMarket({data:{...raw.data,updated_at:ts/1000+3600}},now);
  globalMarket={received:now,pts:[p,{...p,ts:ts-DAY,btc:60}]};
  const box=document.createElement('div');box.innerHTML=globalMarketCard();
  const text=box.textContent,classes=[...box.querySelectorAll('.kv b')].map(e=>e.className);
  return {p,invalid,future,delta:dominanceChange(globalMarketPoints(now)),text,classes,missing:dominanceChange([p]),layout:homeBlocks().some(b=>b.k==='global')};
 });
 expect(x.p.cap).toBe(2e12);expect(x.invalid).toBeNull();expect(x.future).toBeNull();expect(x.delta.value).toBe(-2);expect(x.missing).toBeNull();expect(x.text).toContain('Marktverandering 24 uur (USD)');expect(x.classes).toContain('m up');expect(x.classes).toContain('m down');expect(x.layout).toBe(true);expect(errors).toEqual([]);
});
