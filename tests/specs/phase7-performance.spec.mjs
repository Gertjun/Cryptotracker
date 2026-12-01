import {test,expect} from '@playwright/test';
import {openApp} from './helpers.mjs';

test('W67 indexed valuation matches full cache at all reference points',async({page},info)=>{
  await openApp(page);
  const rows=await page.evaluate(()=>{
    const results=[],now=Date.now();
    for(const n of [10,25,50]){
      const cache=Object.create(null),ids=Array.from({length:n},(_,i)=>'synthetic-'+i);
      for(const id of ids)for(const d of [1,7,30,365]){
        cache[id+'|'+d]={pts:Array.from({length:500},(_,j)=>[now-(500-j)*3600e3,j+d])};
      }
      const idx=indexChartCache(cache),api=globalThis.CptFinancialValuation;
      const run=lookup=>{
        const out=[];
        for(let j=0;j<500;j++)for(const id of ids){
          out.push(api.chartValuation(id,now-(500-j)*3600e3,now,[],{prices:{},hist:{},chartCache:lookup(id),priceEst:()=>null,lastAtOrBefore}));
        }
        return out;
      };
      const a=performance.now(),old=run(()=>cache),b=performance.now(),fresh=indexChartCache(cache),next=run(id=>fresh[id]),c=performance.now();
      results.push({n,oldMs:b-a,indexedMs:c-b,equal:JSON.stringify(old)===JSON.stringify(next),keys:Object.keys(idx).length});
    }
    return results;
  });
  for(const row of rows){expect(row.equal).toBe(true);expect(row.keys).toBe(row.n)}
  await info.attach('valuation-timings',{body:JSON.stringify(rows),contentType:'application/json'});
});

test('W50 foreground joins and promotes an existing background chart request',async({page})=>{
  await openApp(page);
  const result=await page.evaluate(async()=>{
    const orig=fetchChart0;let calls=0,release,priority;
    try{
      fetchChart0=(id,days,low)=>{calls++;priority=low;return new Promise(r=>release=r)};
      const bg=fetchChart('w50-synthetic','7',true);
      const before=priority();
      const fg=fetchChart('w50-synthetic','7',false);
      const after=priority();
      release([[Date.now(),1]]);
      const both=await Promise.all([bg,fg]);
      return {calls,before,after,equal:JSON.stringify(both[0])===JSON.stringify(both[1]),clean:!chartInflight['w50-synthetic|7']};
    }finally{fetchChart0=orig}
  });
  expect(result).toEqual({calls:1,before:true,after:false,equal:true,clean:true});
});
