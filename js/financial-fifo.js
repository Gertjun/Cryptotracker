// Pure financial FIFO reducer. Inputs are never modified; conversion is injected.
(function(root){
  'use strict';
  function reduceFifo(transactions,{now,txTime,pfOf,isIn,K,validSaleFee,history=false}){
    const txs=transactions.slice().sort((a,b)=>txTime(a)-txTime(b)||(a.created||0)-(b.created||0)||String(a.id).localeCompare(String(b.id)));
    const lots=[],sellInfo={},states=[];let realized=0,totalBought=0,incomplete=false;
    const quantity=()=>lots.reduce((s,l)=>s+l.remaining,0);
    const basis=()=>lots.reduce((s,l)=>s+(l.remaining>0?l.remaining*l.unit:0),0);
    function consume(t,amount){
      let left=amount,cost=0;
      for(const l of lots){
        if(left<=1e-12)break;
        if(pfOf(l.tx)!==pfOf(t)||l.remaining<=0)continue;
        const take=Math.min(l.remaining,left);
        l.remaining-=take;left-=take;cost+=take*l.unit;
        if(l.remaining<1e-12)l.remaining=0;
      }
      return {left,cost};
    }
    for(const t of txs){
      const ts=txTime(t);if(ts>now)continue;
      const fee=t.fee||0;
      if(isIn(t)){
        const pr=t.price||0,zero=pr===0&&fee===0,k=K(ts,t);
        lots.push({tx:t,remaining:t.qty,unit:zero?0:(t.qty*pr+fee)/t.qty*k});
        totalBought+=zero?0:(t.qty*pr+fee)*k;
      }else if(t.type==='transfer'){
        const available=lots.reduce((s,l)=>s+(pfOf(l.tx)===pfOf(t)?l.remaining:0),0);
        const {left,cost}=consume(t,t.feeQty||0),oversold=left>1e-12||t.qty>available+1e-12;
        if(oversold)incomplete=true;
        realized-=cost;
        sellInfo[t.id]={pl:oversold?NaN:cost?-cost:null,cost,pct:null,transfer:true,oversold};
      }else{
        const {left,cost}=consume(t,t.qty),matched=t.qty-left;
        const proceeds=(matched*t.price-fee*(t.qty?matched/t.qty:1))*K(ts,t);
        const pl=proceeds-cost,oversold=left>1e-12,invalidFee=!validSaleFee(t);
        if(oversold||invalidFee)incomplete=true;
        realized+=pl;
        sellInfo[t.id]={pl:oversold||invalidFee?NaN:pl,cost,pct:!oversold&&!invalidFee&&cost>0?(proceeds/cost-1)*100:null,oversold,invalidFee};
      }
      if(history)states.push([ts,quantity(),basis(),incomplete?NaN:realized,incomplete]);
    }
    const lotMap={};lots.forEach(l=>lotMap[l.tx.id]=l);
    return {txs,lotMap,sellInfo,qty:quantity(),cost:basis(),realized:incomplete?NaN:realized,totalBought,incomplete,states};
  }
  root.CptFinancialFifo=Object.freeze({reduceFifo});
})(globalThis);
