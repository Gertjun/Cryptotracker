// Pure reporting reducers. Inputs are supplied by the existing financial modules.
(function reporting(root){
  'use strict';
  const finite=Number.isFinite, DAY=864e5;
  function periodSummary({start,end,opening,closing,flows,rows,cashBasisKnown}){
    if(!finite(start)||!finite(end)||end<=start||!Array.isArray(rows))return null;
    const validFlows=Array.isArray(flows)&&flows.every(f=>finite(f.ts)&&finite(f.amount));
    const selected=rows.filter(r=>finite(r.ts)&&r.ts>=start&&r.ts<end);
    const net=validFlows?flows.filter(f=>f.ts>=start&&f.ts<end).reduce((s,f)=>s+f.amount,0):null;
    const fees=selected.every(r=>finite(r.fee)&&r.fee>=0)?selected.reduce((s,r)=>s+r.fee,0):null;
    const networkFees=selected.filter(r=>r.type==='transfer'&&r.feeQty>0).length;
    const usable=x=>x&&finite(x.value)&&['observed','estimated'].includes(x.status);
    const known=cashBasisKnown===true&&usable(opening)&&usable(closing)&&finite(net);
    const result=known?closing.value-opening.value-net:null;
    return {start,end,opening:usable(opening)?opening.value:null,closing:usable(closing)?closing.value:null,net,fees,networkFees,count:selected.length,result,quality:result===null?'unknown':opening.status==='estimated'||closing.status==='estimated'?'estimated':'observed'};
  }
  function holdingAge(lots,{now,txTime,anniversary, incomplete=false}){
    if(!finite(now)||incomplete||!Array.isArray(lots))return null;
    let qty=0,days=0,old=0;
    for(const l of lots){
      if(!finite(l.remaining)||l.remaining<0)return null;
      if(l.remaining===0)continue;
      const ts=txTime(l.tx);
      if(!finite(ts)||ts>now)return null;
      const threshold=anniversary(ts);
      if(!finite(threshold)||threshold<ts)return null;
      qty+=l.remaining;days+=l.remaining*(now-ts)/DAY;
      if(now>=threshold)old+=l.remaining;
    }
    return qty>0?{qty,days:days/qty,oldShare:old/qty}:null;
  }
  function portfolioAge(rows){
    if(!Array.isArray(rows)||!rows.length)return null;
    let total=0,days=0,old=0;
    for(const r of rows){
      if(!r.age||!finite(r.age.days)||r.age.days<0||!finite(r.age.oldShare)||r.age.oldShare<0||r.age.oldShare>1||!finite(r.value)||r.value<=0||r.status!=='observed')return null;
      total+=r.value;days+=r.value*r.age.days;old+=r.value*r.age.oldShare;
    }
    return total>0?{days:days/total,oldShare:old/total}:null;
  }
  function stakingSummary(rows){
    const groups=new Map();
    for(const r of rows){
      if(r.type!=='receive'||r.classification!=='staking')continue;
      if(!r.coinId||!Number.isInteger(r.year)||!finite(r.qty)||r.qty<=0)return null;
      const key=JSON.stringify([r.coinId,r.year]),g=groups.get(key)||{coinId:r.coinId,year:r.year,qty:0,value:0,unknown:0,estimated:0};
      g.qty+=r.qty;
      if(!finite(r.price)||r.price<=0||!['observed','estimated'].includes(r.status))g.unknown++;
      else {g.value+=r.qty*r.price;if(r.status==='estimated')g.estimated++}
      groups.set(key,g);
    }
    return [...groups.values()].map(g=>({...g,value:g.unknown?null:g.value,quality:g.unknown?'unknown':g.estimated?'estimated':'observed'}));
  }
  root.CptFinancialReporting=Object.freeze({periodSummary,holdingAge,portfolioAge,stakingSummary});
})(globalThis);
