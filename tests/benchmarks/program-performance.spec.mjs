import {test,expect} from '@playwright/test';
import {createHash} from 'node:crypto';
import {COINS,price,chart,routeCG,routeFng} from '../mock.mjs';
import {NOW} from '../specs/helpers.mjs';

const DAY=864e5;
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
function fixture(n,coinCount){
  const ids=Object.keys(COINS).slice(0,coinCount);
  const txs=[{id:'perf-cash',type:'deposit',amount:100000000,fee:0,date:new Date(NOW-28*DAY).toISOString(),acct:'Synthetisch',created:1,mod:1}];
  for(let i=1;i<n;i++){
    const id=ids[(i-1)%ids.length],coin=COINS[id],t=NOW-27*DAY+Math.floor(i/n*26*DAY);
    txs.push({id:'perf-'+i,type:i>ids.length&&i%5===0?'sell':'buy',coinId:id,name:coin.name,symbol:coin.sym,qty:i>ids.length&&i%5===0?0.1:1,price:price(id,t),fee:0.01,date:new Date(t).toISOString(),acct:'Synthetisch',note:i%10===0?'benchmarkneedle':'synthetisch',created:i+1,mod:i+1});
  }
  const hist={},prices={},cache={};
  for(const id of ids){
    hist[id]=Object.fromEntries(Array.from({length:365},(_,i)=>{
      const t=NOW-(364-i)*DAY;return [Math.floor(t/DAY),[t,price(id,t)]];
    }));
    prices[id]={price:price(id,NOW),ch24:(price(id,NOW)/price(id,NOW-DAY)-1)*100,ts:NOW,image:''};
    for(const range of [1,7,30,90,365])cache[id+'|'+range]={ts:NOW,pts:chart(id,range,NOW)};
  }
  return {data:{v:1,txs,deleted:[],updated:NOW,adminUpdated:NOW,hist},
    prices,cache,settings:{theme:'dark',unit:'EUR',privacy:true,pView:'profit',pRange:'30',range:'30',fng:false,pMarkers:false}};
}

for(const [n,coins] of [[40,4],[600,8]]){
test('WP8.8: vergelijk exacte 5.7.0 met harmonisatie op '+n+' transacties',async({browser},info)=>{
  const profile=info.project.use;
  const opts=Object.fromEntries(['viewport','deviceScaleFactor','isMobile','hasTouch','userAgent','screen'].filter(k=>profile[k]!==undefined).map(k=>[k,profile[k]]));
  const measure=async(variant,input,iteration)=>{
    const label=info.project.name+' n='+n+' '+variant+' #'+(iteration+1);
    console.log('WP8.8 SAMPLE begin '+label);
    const context=await browser.newContext({...opts,baseURL:'http://localhost:4173',serviceWorkers:'block',colorScheme:'dark'});
    let stage='context',failed=false,page,errors=[],requests=[];
    const step=async(name,fn)=>{
      stage=name;
      console.log('WP8.8 STAGE '+label+' '+name);
      return await test.step(label+' '+name,fn,{timeout:15000});
    };
    try{
      page=await context.newPage();
      page.setDefaultTimeout(10000);
      page.setDefaultNavigationTimeout(15000);
      page.on('pageerror',e=>errors.push(e.message));
      page.on('request',r=>requests.push(new URL(r.url()).origin+new URL(r.url()).pathname));
      // Geen live API of GitHub. De bekende mocks krijgen voorrang op
      // deze algemene blokkade doordat ze later geregistreerd worden.
      await page.route('**/*',r=>new URL(r.request().url()).origin==='http://localhost:4173'?r.continue():r.abort());
      await routeCG(page,null,NOW);await routeFng(page,NOW);
      await page.clock.setFixedTime(NOW);
      await page.addInitScript(input=>{
        globalThis.__CPT_TEST_LEGACY__=true;globalThis.__cgFast=true;
        localStorage.setItem('cpt.data',JSON.stringify(input.data));
        localStorage.setItem('cpt.settings',JSON.stringify(input.settings));
        localStorage.setItem('cpt.prices',JSON.stringify(input.prices));
        localStorage.setItem('cpt.charts',JSON.stringify(input.cache));
      },input);
      const t=performance.now();
      await step('app load and first chart',async()=>{
        const response=await page.goto(variant==='baseline'?'/.perf-baseline/index.html':'/index.html',{waitUntil:'load'});
        expect(response?.ok()).toBe(true);
        await expect(page.locator('#pchart .pc-plot')).toBeVisible({timeout:10000});
      });
      const startupMs=performance.now()-t;
      await step('settled startup queue',async()=>{
        await page.waitForFunction(()=>!priceBusy&&!cgActive&&!Object.keys(chartInflight).length,null,{timeout:10000});
        expect(await page.evaluate(()=>transactionIntegrityError())).toBeNull();
      });
      const startupRequests=requests.length,startupExternal=requests.filter(u=>!u.startsWith('http://localhost:4173/')).length;
      const stats=await step('valuation, historical series and warm render',()=>page.evaluate(async()=>{
        const timed=fn=>{const t=performance.now(),value=fn();void document.querySelector('#view').offsetHeight;return {value,ms:performance.now()-t}};
        const valuation=timed(()=>inEUR(portfolio));
        const start=performance.now(),series=await portfolioSeries('30',false),seriesMs=performance.now()-start;
        const p=valuation.value,financial=Object.fromEntries(['value','cost','unreal','unrealPct','realized','cash','dep','total','ret','retPct','missing','incomplete'].map(k=>[k,p[k]]));
        const warm=timed(()=>render());
        return {valuationMs:valuation.ms,seriesMs,warmRenderMs:warm.ms,financial,series,
          gridNodes:document.querySelector('#view').querySelectorAll('*').length,
          transactions:data.txs.length};
      }));
      await step('warm chart ready',()=>expect(page.locator('#pchart .pc-plot')).toBeVisible({timeout:10000}));
      const z=performance.now();
      await step('zoom',async()=>{
        await page.evaluate(()=>renderPfZoom());
        await expect(page.locator('#pzchart .pc-plot')).toBeVisible({timeout:10000});
      });
      const zoomMs=performance.now()-z;
      await page.evaluate(()=>closeZoom());
      const list=await step('transaction list and filter',()=>page.evaluate(()=>{
        const timed=fn=>{const t=performance.now();fn();void document.querySelector('#view').offsetHeight;return performance.now()-t};
        const listMs=timed(()=>inEUR(renderTxs));
        const listNodes=document.querySelector('#txOut').querySelectorAll('*').length;
        const filterMs=timed(()=>{txf.q='benchmarkneedle';txLimit=100;fillTxs()});
        return {listMs,listNodes,filterMs,filtered:Number(document.querySelector('.tx-sum .stat .val').textContent),
          filterNodes:document.querySelector('#txOut').querySelectorAll('*').length,txs:data.txs};
      }));
      stage='equivalence assertions';
      const expected=input.data.txs.filter(t=>t.note==='benchmarkneedle').length;
      expect(list.filtered).toBe(expected);
      expect(stats.transactions).toBe(input.data.txs.length);
      expect(stats.series.unknown).toBe(false);
      expect(stats.series.btcUnknown).toBe(false);
      expect(stats.series.pts.length).toBeGreaterThan(100);
      expect(stats.financial.missing).toBe(false);
      expect(stats.financial.incomplete).toBe(false);
      expect(errors).toEqual([]);
      expect(list.txs).toEqual(input.data.txs);
      const {financial,series,...numbers}=stats;
      const {txs,...listNumbers}=list;
      console.log('WP8.8 SAMPLE complete '+label+' '+JSON.stringify({startupMs,zoomMs,valuationMs:numbers.valuationMs,seriesMs:numbers.seriesMs,transactions:numbers.transactions}));
      return {...numbers,...listNumbers,startupMs,zoomMs,startupRequests,startupExternal,
        actionRequests:requests.length-startupRequests,
        actionExternal:requests.filter(u=>!u.startsWith('http://localhost:4173/')).length-startupExternal,
        financialDigest:digest({financial,series}),txDigest:digest(txs),points:series.pts.length};
    }catch(error){
      failed=true;
      console.error('WP8.8 SAMPLE failed '+label+' stage='+stage+' errors='+JSON.stringify(errors)+' requests='+JSON.stringify(requests.slice(-12)));
      // Behoud de oorspronkelijke fout. Een gesloten context mag deze niet maskeren.
      if(page&&!page.isClosed()){
        try{
          const diagnostic=await Promise.race([page.evaluate(()=>({
            url:location.pathname,integrity:document.querySelector('#integrity-recovery')?.textContent,
            gate:document.querySelector('#core-bootstrap-error,#core-gate')?.textContent,
            chart:document.querySelector('#pchart .chart-msg')?.textContent,
            busy:typeof priceBusy==='undefined'?null:priceBusy,
            active:typeof cgActive==='undefined'?null:cgActive,
            inflight:typeof chartInflight==='undefined'?null:Object.keys(chartInflight)
          })),new Promise(r=>setTimeout(()=>r({diagnostic:'unavailable'}),2000))]);
          console.error('WP8.8 DIAGNOSTIC '+JSON.stringify(diagnostic));
        }catch(e){console.error('WP8.8 DIAGNOSTIC unavailable '+e.message)}
      }
      throw error;
    }finally{
      try{await context.close()}catch(e){if(!failed)throw e;console.warn('WP8.8 cleanup: '+e.message)}
    }
  };
  const out=[];
  {
    const input=fixture(n,coins),samples={baseline:[],candidate:[]};
    for(let i=0;i<5;i++){
      for(const variant of i%2===0?['baseline','candidate']:['candidate','baseline']){
        samples[variant].push(await measure(variant,input,i));
      }
    }
    const a=samples.baseline[0],b=samples.candidate[0];
    for(const r of [...samples.baseline,...samples.candidate]){
      expect(r.financialDigest).toBe(a.financialDigest);
      expect(r.txDigest).toBe(a.txDigest);
      expect(r.points).toBe(a.points);
      expect(r.filtered).toBe(a.filtered);
    }
    const summary={};
    for(const variant of ['baseline','candidate']){
      summary[variant]={};
      for(const key of Object.keys(a).filter(k=>typeof a[k]==='number')){
        const vals=samples[variant].map(r=>r[key]).sort((a,b)=>a-b);
        summary[variant][key]={min:vals[0],median:vals[2],max:vals[4]};
      }
    }
    const reviewRequired=Object.keys(summary.baseline).filter(k=>{
      const a=summary.baseline[k].median,b=summary.candidate[k].median;
      return k.endsWith('Ms')?b>a*1.1:/Requests$|External$/.test(k)?b>a:false;
    });
    out.push({n,coins,points:a.points,financialDigest:a.financialDigest,summary,reviewRequired,samples});
  }
  console.log('WP8.8 PERF '+JSON.stringify({profile:info.project.name,results:out.map(({samples,...r})=>r)}));
  await info.attach('program-performance',{body:JSON.stringify(out,null,2),contentType:'application/json'});
});
}
