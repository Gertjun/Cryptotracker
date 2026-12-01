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

test('W26 immutable EUR reference, legacy unknown, re-follow resets and privacy hides personal watch result',async({page})=>{
 const errors=await openApp(page);
 const x=await page.evaluate(()=>{
  settings.privacy=false;const now=Date.now();
  const old={id:'legacy',name:'Legacy',mod:now-DAY};
  data.watch=[old];prices.legacy={price:20,ts:now};
  const legacy=watchPerformance(old,now),legacyHtml=watchPerformanceHTML(old);
  const w={id:'bitcoin',followedAt:now,followPending:true,mod:now};data.watch.push(w);prices.bitcoin={price:100,ts:now};
  const captured=captureWatchReference(w,now),ref=watchReference(w,now);delete w.followPending;
  prices.bitcoin={price:125,ts:now+1000};const gain=watchPerformance(w,now+1000);
  const immutable=!captureWatchReference(w,now+1000);
  prices.bitcoin={price:75,ts:now+2000};const loss=watchPerformance(w,now+2000);
  const stale=watchPerformance(w,now+DAY);
  const merged=mergeList([w],[{...w,mod:0}])[0];
  settings.privacy=true;const hidden=watchPerformanceHTML(w)+watchReferenceCard('bitcoin');
  return {legacy,legacyHtml,captured,ref,gain,loss,stale,immutable,merged,hidden};
 });
 expect(x.legacy.ref).toBeNull();expect(x.legacyHtml).toContain('geen referentie');expect(x.captured).toBe(true);expect(x.ref.price).toBe(100);expect(x.gain.rate).toBe(25);expect(x.loss.rate).toBe(-25);expect(x.stale.rate).toBeNull();expect(x.immutable).toBe(true);expect(x.merged.followPrice).toBe(100);expect(x.hidden).toBe('');expect(errors).toEqual([]);
});
