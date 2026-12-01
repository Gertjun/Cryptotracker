// Pure risk calculations: day numbers in UTC, prices positive, no synthetic flat days.
(function(root){
  'use strict';
  const MIN=30,EPS=1e-12;
  function observations(points){
    const map=new Map();
    for(const [d,p] of points)if(Number.isInteger(d)&&Number.isFinite(p)&&p>0)map.set(d,p);
    return [...map].sort((a,b)=>a[0]-b[0]);
  }
  function returns(points){
    const a=observations(points),out=new Map();
    for(let i=1;i<a.length;i++)if(a[i][0]===a[i-1][0]+1){const v=a[i][1]/a[i-1][1]-1;if(Number.isFinite(v)&&v>-1)out.set(a[i][0],v)}
    return out;
  }
  function moments(a){
    if(a.length<MIN)return {mean:null,sd:null};
    const mean=a.reduce((s,x)=>s+x,0)/a.length;
    return {mean,sd:Math.sqrt(a.reduce((s,x)=>s+(x-mean)**2,0)/(a.length-1))};
  }
  function correlation(a,b){
    const A=returns(a),B=returns(b),pairs=[...A].filter(([d])=>B.has(d)).map(([d,r])=>[r,B.get(d)]);
    const n=pairs.length;
    if(n<MIN)return {n,corr:null,beta:null};
    const x=moments(pairs.map(p=>p[0])),y=moments(pairs.map(p=>p[1]));
    const cv=pairs.reduce((s,[u,v])=>s+(u-x.mean)*(v-y.mean),0)/(n-1);
    return {n,corr:x.sd>EPS&&y.sd>EPS?Math.max(-1,Math.min(1,cv/(x.sd*y.sd))):null,beta:y.sd>EPS?cv/(y.sd*y.sd):null};
  }
  // Constant-weight hypothetical daily returns; all constituent observations required.
  function weightedReturns(series){
    if(!series.length||series.some(x=>!Number.isFinite(x.weight)||x.weight<0))return new Map();
    const active=series.filter(x=>x.weight>0),total=active.reduce((s,x)=>s+x.weight,0);
    if(!active.length||!Number.isFinite(total)||Math.abs(total-1)>1e-8)return new Map();
    const maps=active.map(x=>({w:x.weight,m:returns(x.points)})),out=new Map();
    for(const [d] of maps[0].m)if(maps.every(x=>x.m.has(d)))out.set(d,maps.reduce((s,x)=>s+x.w*x.m.get(d),0));
    return out;
  }
  // Only latest contiguous segment; never bridge an unknown return.
  function indexFromReturns(map){
    const rows=[...map].sort((a,b)=>a[0]-b[0]);let out=[],level=1;
    for(const [d,r] of rows){
      if(!Number.isFinite(r)||r<=-1){out=[];level=1;continue}
      if(!out.length||out[out.length-1][0]!==d-1){out=[[d-1,1]];level=1}
      level*=1+r;if(!Number.isFinite(level)){out=[];level=1;continue}out.push([d,level]);
    }
    return out;
  }
  // W43: exact common 365-day window for comparable annual return; sample vol of observed
  // daily log returns, at least 30, at least 80% coverage; no risk-free-rate subtraction.
  function returnRisk(points,end,days=365){
    if(!Number.isInteger(end)||!Number.isInteger(days)||days<MIN)return {n:0,coverage:0,rate:null,vol:null,ratio:null};
    const start=end-days,a=observations(points).filter(([d])=>d>=start&&d<=end),m=new Map(a);
    const r=[...returns(a).values()].map(x=>Math.log1p(x)),n=r.length,coverage=n/days;
    const {sd}=moments(r);
    const vol=n>=MIN&&coverage>=.8&&Number.isFinite(sd)?sd*Math.sqrt(365):null;
    const rate=m.has(start)&&m.has(end)?Math.expm1(Math.log(m.get(end)/m.get(start))*365/days):null;
    return {n,coverage,rate:Number.isFinite(rate)?rate:null,vol,ratio:Number.isFinite(rate)&&vol>EPS?rate/vol:null};
  }
  function concentration(values){
    if(!values.length||values.some(v=>!Number.isFinite(v)||v<0))return null;
    const total=values.reduce((s,v)=>s+v,0);if(!Number.isFinite(total)||total<=0)return null;
    const weights=values.map(v=>v/total).sort((a,b)=>b-a),hhi=weights.reduce((s,w)=>s+w*w,0);
    return {top:weights[0],top3:weights.slice(0,3).reduce((s,w)=>s+w,0),hhi,effective:1/hhi};
  }
  // Price shocks only; cash unchanged. No selling or fee assumptions.
  function stress(values,cash,shocks){
    if(!Number.isFinite(cash)||cash<0||values.length!==shocks.length||values.some(v=>!Number.isFinite(v)||v<0)||shocks.some(s=>!Number.isFinite(s)||s< -1))return null;
    const before=cash+values.reduce((s,v)=>s+v,0),after=cash+values.reduce((s,v,i)=>s+v*(1+shocks[i]),0);
    return Number.isFinite(before)&&Number.isFinite(after)?{before,after,change:after-before,rate:before>0?after/before-1:null}:null;
  }
  // Allocate integer cents to positive target deficits after the proposed contribution.
  // Existing targets accepted within the editor's tolerance are normalized, never rewritten.
  function allocateContribution(rows,amount){
    if(!Array.isArray(rows)||!rows.length||!Number.isFinite(amount)||amount<=0||!Number.isSafeInteger(Math.round(amount*100))||rows.some(r=>!Number.isFinite(r.value)||r.value<0||!Number.isFinite(r.target)||r.target<0||r.target>1))return null;
    const cents=Math.round(amount*100),sum=rows.reduce((s,r)=>s+r.target,0),total=rows.reduce((s,r)=>s+r.value,0);
    if(cents<1||Math.abs(sum-1)>=.0005||!Number.isFinite(total)||!Number.isFinite(total+cents/100))return null;
    const A=cents/100,T=total+A,targets=rows.map(r=>r.target/sum);
    const deficits=rows.map((r,i)=>Math.max(0,targets[i]*T-r.value)),D=deficits.reduce((s,v)=>s+v,0);
    if(!(D>0)||!Number.isFinite(D))return null;
    const raw=deficits.map(v=>v/D*cents),parts=raw.map(Math.floor);
    const remain=cents-parts.reduce((s,v)=>s+v,0);
    if(remain<0||remain>parts.length)return null;
    const order=raw.map((v,i)=>({i,f:v-parts[i]})).sort((a,b)=>b.f-a.f||a.i-b.i);
    for(let i=0;i<remain;i++)parts[order[i].i]++;
    return {amount:A,total:T,rows:rows.map((r,i)=>({amount:parts[i]/100,target:targets[i],after:(r.value+parts[i]/100)/T}))};
  }
  root.CptFinancialRisk=Object.freeze({observations,returns,moments,correlation,weightedReturns,indexFromReturns,returnRisk,concentration,stress,allocateContribution});
})(globalThis);
