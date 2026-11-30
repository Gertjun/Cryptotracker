// Pure performance methods; amounts in EUR, timestamps in milliseconds.
(function(root){
  'use strict';
  const DAY=864e5,EPS=1e-8;
  function externalFlows(txs,{now,txTime,pfOf,isCash,txTotal}){
    const active=txs.filter(t=>txTime(t)<=now),cash=new Set(active.filter(t=>isCash(t.type)).map(pfOf)),out=[];
    for(const t of active){
      const ts=txTime(t);let amount=0;
      if(t.type==='deposit')amount=t.amount;
      else if(t.type==='withdraw')amount=-t.amount;
      else if(!cash.has(pfOf(t))&&t.type==='buy')amount=txTotal(t);
      else if(!cash.has(pfOf(t))&&t.type==='sell')amount=-txTotal(t);
      if(!Number.isFinite(amount))return null;
      if(amount!==0)out.push({ts,amount});
    }
    return out.sort((a,b)=>a.ts-b.ts);
  }
  function xirr(flows,terminal,now){
    if(!Array.isArray(flows)||!Number.isFinite(terminal)||terminal<0||!Number.isFinite(now))return {rate:null,reason:'invalid'};
    const map=new Map(),add=(ts,v)=>{const d=Math.floor(ts/DAY);map.set(d,(map.get(d)||0)+v)};
    for(const f of flows){if(!Number.isFinite(f.ts)||f.ts>now||!Number.isFinite(f.amount))return {rate:null,reason:'invalid'};add(f.ts,-f.amount)}
    add(now,terminal);
    const a=[...map].sort((a,b)=>a[0]-b[0]).filter(p=>Math.abs(p[1])>EPS);
    if(a.length<2||a[0][1]>=0||!a.some(p=>p[1]>0))return {rate:null,reason:'insufficient'};
    // One sign change guarantees at most one positive discount-factor root.
    // Mixed sign patterns are deliberately not assigned an arbitrary IRR.
    if(a.slice(1).filter((p,i)=>Math.sign(p[1])!==Math.sign(a[i][1])).length!==1)return {rate:null,reason:'ambiguous'};
    const t0=a[0][0],scale=Math.max(...a.map(p=>Math.abs(p[1])));
    const terms=a.map(([d,v])=>[(d-t0)/365,v/scale]);
    // Solve in log(1+r); scale exponentials to avoid overflow at the bounds.
    const f=z=>{const m=Math.max(...terms.map(([t])=>-t*z));return terms.reduce((sum,[t,v])=>sum+v*Math.exp(-t*z-m),0)};
    let lo=-30,hi=30,fl=f(lo),fh=f(hi);
    if(fl===0)return {rate:Math.expm1(lo),reason:null};if(fh===0)return {rate:Math.expm1(hi),reason:null};
    if(Math.sign(fl)===Math.sign(fh))return {rate:null,reason:'out-of-range'};
    for(let i=0;i<120;i++){const mid=(lo+hi)/2,fm=f(mid);if(Math.sign(fm)===Math.sign(fl)){lo=mid;fl=fm}else hi=mid}
    return {rate:Math.expm1((lo+hi)/2),reason:null};
  }
  // Each observation contains the value after the external flow at that timestamp.
  // Flow-at-end convention: (ending value - flow) / opening value.
  // First funding is the opening capital; its execution costs remain in performance.
  function linkedReturn(points){
    if(!Array.isArray(points)||!points.length)return {rate:null,index:[],reason:'insufficient'};
    let prev=0,level=1,started=false,estimated=false;const index=[];
    const fail=reason=>({rate:null,index:[],reason});
    for(let i=0;i<points.length;i++){
      const p=points[i],v=p.value,f=p.flow||0;
      if(!Number.isFinite(p.ts)||i&&p.ts<=points[i-1].ts||!Number.isFinite(v)||!Number.isFinite(p.flow)||v<-EPS||p.unknown)return fail('unknown');
      estimated=estimated||!!p.estimated;
      if(prev>EPS){const factor=(v-f)/prev;if(factor<-EPS)return fail('negative-capital');level*=Math.max(0,factor)}
      else if(f>EPS){if(started&&level===0)return fail('restart-after-total-loss');level*=v/f;started=true}
      else if(Math.abs(v)>EPS||Math.abs(f)>EPS)return fail('no-opening-capital');
      if(!Number.isFinite(level))return fail('invalid');
      if(started)index.push([p.ts,level]);
      prev=Math.max(0,v);
    }
    return started&&index.length>1?{rate:level-1,index,estimated,reason:null}:fail('insufficient');
  }
  function drawdown(index){
    if(!Array.isArray(index)||!index.length)return null;
    let peak=1,peakAt=index[0][0],max=0,current=0;
    for(let i=0;i<index.length;i++){
      const [ts,v]=index[i];if(!Number.isFinite(ts)||!Number.isFinite(v)||v<0||i&&ts<=index[i-1][0])return null;
      if(v>=peak){peak=v;peakAt=ts}current=v/peak-1;max=Math.min(max,current);
    }
    return {current,max,peakAt};
  }
  // Constant annual effective rate, with the same external flows as the portfolio.
  // A withdrawal exceeding the simulated balance cannot be financed without borrowing.
  function benchmark(flows,annualRate,now){
    const fail=reason=>({value:null,reason});
    if(!Array.isArray(flows)||!Number.isFinite(annualRate)||annualRate<=-1||!Number.isFinite(now))return fail('invalid');
    const days=new Map();
    for(const f of flows){
      if(!Number.isFinite(f.ts)||f.ts>now||!Number.isFinite(f.amount))return fail('invalid');
      const day=Math.floor(f.ts/DAY);days.set(day,(days.get(day)||0)+f.amount);
    }
    const ordered=[...days].sort((a,b)=>a[0]-b[0]).filter(p=>Math.abs(p[1])>EPS);
    if(!ordered.length||ordered[0][1]<=0)return fail('insufficient');
    let value=0,last=ordered[0][0];
    const log=Math.log1p(annualRate);
    for(const [day,amount] of ordered){
      value=value*Math.exp(log*(day-last)/365)+amount;
      if(!Number.isFinite(value))return fail('invalid');
      if(value<-EPS)return fail('unfunded-withdrawal');
      value=Math.max(0,value);last=day;
    }
    value*=Math.exp(log*(Math.floor(now/DAY)-last)/365);
    return Number.isFinite(value)?{value,reason:null}:fail('invalid');
  }
  // Price drawdown uses only actual available archive points, not interpolated prices.
  function priceDrawdown(points){
    if(!Array.isArray(points)||points.length<2)return null;
    const first=points[0][1];if(!Number.isFinite(first)||first<=0||points.some(p=>!Number.isFinite(p[1])||p[1]<=0))return null;
    return drawdown(points.map(([ts,price])=>[ts,price/first]));
  }
  function feeSummary(rows){
    const groups=new Map();let total=0,bought=0,buyFees=0,networkCount=0;
    for(const r of rows){
      const fee=r.fee??0,base=r.type==='buy'?r.gross:0;
      if(!Number.isFinite(fee)||fee<0||!Number.isFinite(base)||base<0)return null;
      const key=JSON.stringify([r.year,r.account]),g=groups.get(key)||{year:r.year,account:r.account,total:0,bought:0,buyFees:0};
      g.total+=fee;g.bought+=base;if(r.type==='buy')g.buyFees+=fee;
      groups.set(key,g);total+=fee;bought+=base;if(r.type==='buy')buyFees+=fee;
      if(r.type==='transfer'&&r.feeQty>0)networkCount++;
    }
    return {total,bought,buyFees,networkCount,groups:[...groups.values()]};
  }
  function saleSummary(rows){
    let wins=0,losses=0,flat=0,unknown=0,gain=0,loss=0,best=null,worst=null;
    for(const r of rows){
      if(!Number.isFinite(r.pl)){unknown++;continue}
      if(r.pl>=.005){wins++;gain+=r.pl}else if(r.pl<=-.005){losses++;loss+=r.pl}else flat++;
      if(!best||r.pl>best.pl)best=r;
      if(!worst||r.pl<worst.pl)worst=r;
    }
    return {wins,losses,flat,unknown,avgWin:wins?gain/wins:null,avgLoss:losses?loss/losses:null,best,worst};
  }
  root.CptFinancialPerformance=Object.freeze({externalFlows,xirr,linkedReturn,drawdown,benchmark,priceDrawdown,feeSummary,saleSummary});
})(globalThis);
