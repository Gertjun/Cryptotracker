// Pure cash accounting. Basis date is explicit and independent of valuation date.
(function(root){
  'use strict';
  function createCashBasis(transactions,{selection,asOf,txTime,pfOf,isCash}){
    const cashPortfolios=new Set(transactions.filter(t=>isCash(t.type)&&txTime(t)<=asOf).map(pfOf));
    return Object.freeze({asOf,noCashPf:t=>selection==='__all'&&!cashPortfolios.has(pfOf(t))});
  }
  function cashEffect(x,{noCashPf,txTotal,isOther}){
    const f=x.fee||0;
    if((x.type==='buy'||x.type==='sell')&&noCashPf(x))return[0,x.type==='buy'?txTotal(x):-txTotal(x)];
    if(x.type==='deposit')return[x.amount-f,x.amount];
    if(x.type==='withdraw')return[-(x.amount+f),-x.amount];
    if(x.type==='buy')return[-(x.qty*x.price+f),0];
    if(isOther(x.type))return[0,0];
    return[x.qty*x.price-f,0];
  }
  function cashAt(transactions,{at,txTime,effect,convert=()=>1}){
    let cash=0,dep=0;
    for(const x of transactions){const ts=txTime(x);if(ts>at)continue;const [c,d]=effect(x);cash+=c;dep+=d===0?0:d*convert(ts);}
    return {cash:Math.round(cash*1e8)/1e8,dep:Math.round(dep*1e8)/1e8};
  }
  // Precompute the cash events once for a fixed accounting basis, then walk a sorted time grid.
  function cashTimeline(transactions,{at,txTime,effect,convert=()=>1}){
    const events=transactions.map(x=>({ts:txTime(x),x})).filter(e=>e.ts<=at).sort((a,b)=>a.ts-b.ts).map(({ts,x})=>{
      const [c,d]=effect(x);return [ts,c,d===0?0:d*convert(ts)];
    });
    let cash=0,dep=0;
    const points=events.map(([ts,c,d])=>{cash+=c;dep+=d;return [ts,cash,dep]});
    return function balanceAt(ts){
      let lo=0,hi=points.length-1,idx=-1;
      while(lo<=hi){const mid=(lo+hi)>>1;if(points[mid][0]<=ts){idx=mid;lo=mid+1}else hi=mid-1}
      const p=points[idx];return {cash:Math.round((p?.[1]??0)*1e8)/1e8,dep:Math.round((p?.[2]??0)*1e8)/1e8};
    };
  }
  root.CptFinancialCash=Object.freeze({createCashBasis,cashEffect,cashAt,cashTimeline});
})(globalThis);
