import {COINS,price,chart} from '../mock.mjs';
import '../../js/financial-validation.js';
export const NOW=Date.parse('2026-10-26T12:00:00Z');
const DAY=864e5;
export function fixture(n,coinCount){
  const ids=Object.keys(COINS).slice(0,coinCount);
  const txs=[{id:'perf-cash',type:'deposit',amount:100000000,fee:0,date:new Date(NOW-28*DAY).toISOString(),acct:'Synthetisch',created:1,mod:1}];
  for(let i=1;i<n;i++){
    const id=ids[(i-1)%ids.length],coin=COINS[id],t=NOW-27*DAY+Math.floor(i/n*26*DAY);
    const sell=i>ids.length&&i%5===0,qty=sell?0.1:1,rate=price(id,t);
    // Behoud bestaande kosten waar geldig; alleen ongeldige verkopen
    // krijgen lagere synthetische kosten, maximaal de helft van de opbrengst.
    const fee=sell&&0.01>qty*rate?qty*rate/2:0.01;
    txs.push({id:'perf-'+i,type:sell?'sell':'buy',coinId:id,name:coin.name,symbol:coin.sym,qty,price:rate,fee,date:new Date(t).toISOString(),acct:'Synthetisch',note:i%10===0?'benchmarkneedle':'synthetisch',created:i+1,mod:i+1});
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

export function validateFixture(input){
  const validation=globalThis.CptFinancialValidation;
  const error=validation.backupValidationError(input.data);
  if(error)throw Error('Ongeldige benchmarkfixture: '+error);
  const balances=new Map();
  let cash=0;
  for(const tx of input.data.txs){
    if(tx.type==='deposit'){cash+=tx.amount;continue}
    const before=balances.get(tx.coinId)||0;
    const after=before+(tx.type==='sell'?-tx.qty:tx.qty);
    if(after < -1e-10)throw Error('Onvoldoende synthetische munten bij '+tx.id);
    balances.set(tx.coinId,after);
    cash+=tx.type==='sell'?tx.qty*tx.price-tx.fee:-(tx.qty*tx.price+tx.fee);
    if(cash < -1e-8)throw Error('Onvoldoende synthetische kas bij '+tx.id);
  }
  return input;
}
