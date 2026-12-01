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
  console.log('W67 timings '+info.project.name+' '+JSON.stringify(rows));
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

test('W50 expired cached coin chart renders without waiting for network',async({page})=>{
  await openApp(page);
  const x=await page.evaluate(async()=>{
    settings.range='7';settings.privacy=false;settings.unit='EUR';
    const id='w50-cache',now=Date.now();
    data.txs=[{id:'cached-buy',type:'buy',coinId:id,name:'Cachetest',symbol:'CT',qty:1,price:10,fee:0,date:new Date(now-3*DAY).toISOString()}];
    prices[id]={price:12,ts:now};
    chartCache[id+'|7']={ts:now-DAY,pts:[[now-3*DAY,10],[now-DAY,11]]};
    const original=fetchChart;let release,calls=0;
    try{
      fetchChart=()=>{calls++;return new Promise(r=>release=r)};
      location.hash='#coin/'+id;
      renderCoin(id);
      // renderCoin starts drawChart synchronously; do not wait for the pending request.
      const cached=!!document.querySelector('#chart .pc-plot');
      const notice=document.querySelector('#chart')?.textContent.includes('Opgeslagen grafiek');
      const pending=calls>0;
      chartToken++;
      if(release)release([[now-DAY,11],[now,12]]);
      return {cached,notice,pending};
    }finally{fetchChart=original}
  });
  expect(x).toEqual({cached:true,notice:true,pending:true});
});

test('W50 offline expired chart uses saved points without network',async({page,context})=>{
  await openApp(page);
  await context.setOffline(true);
  const x=await page.evaluate(()=>{
    const id='offline-cache',now=Date.now();
    settings.range='7';settings.unit='EUR';settings.privacy=false;
    data.txs=[{id:'offline-buy',type:'buy',coinId:id,name:'Offline',symbol:'OFF',qty:1,price:10,fee:0,date:new Date(now-4*DAY).toISOString()}];
    prices[id]={price:11,ts:now-DAY};
    chartCache[id+'|7']={ts:now-DAY,pts:[[now-3*DAY,10],[now-DAY,11]]};
    const original=fetchChart;let calls=0;
    try{
      fetchChart=()=>{calls++;return Promise.reject(Error('offline'))};
      inUnit(()=>renderCoin(id));
      return {online:navigator.onLine,plot:!!document.querySelector('#chart .pc-plot'),notice:document.querySelector('#chart').textContent.includes('Opgeslagen grafiek'),calls};
    }finally{fetchChart=original}
  });
  expect(x).toEqual({online:false,plot:true,notice:true,calls:0});
});
test('W50 empty market chart response cannot erase a usable cache',async({page})=>{
  await openApp(page);
  const x=await page.evaluate(async()=>{
    const id='empty-response',key=id+'|7',now=Date.now(),saved={ts:now-DAY,pts:[[now-DAY,10]]};
    chartCache[key]=saved;
    const original=cg;
    try{
      cg=async()=>({ok:true,json:async()=>({prices:[]})});
      const result=await fetchChart0(id,'7',false);
      return {same:chartCache[key]===saved,points:result,expected:saved.pts};
    }finally{cg=original}
  });
  expect(x.same).toBe(true);expect(x.points).toEqual(x.expected);
});
