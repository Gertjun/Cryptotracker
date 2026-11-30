// Pure quote classification and historical valuation; market data and time are explicit inputs.
(function(root){
  'use strict';
function quoteQuality(q,now=Date.now()){
  if(!Number.isFinite(q?.price)||q.price<=0)return {price:null,status:'unknown',ts:null};
  const stamps=[q.ts,q.sourceTs].filter(t=>Number.isFinite(t)&&t>0&&t<=now);
  const ts=stamps.length?Math.min(...stamps):null;
  return {price:q.price,status:q.unavailable||!ts||now-ts>=15*6e4?'stale':'observed',ts};
}
function chartValuation(id,t,now,series,{prices,hist,chartCache,priceEst,DAY=864e5,lastAtOrBefore}){
  if(t===now)return quoteQuality(prices[id],now);
  let best=null;
  const consider=p=>{if(p&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&p[1]>0&&p[0]<=t&&t-p[0]<=1.5*DAY&&(!best||p[0]>best[0]||(p[0]===best[0]&&p[1]<best[1])))best=p};
  const h=hist?.[id],day=Math.floor(t/DAY);
  if(h)for(let d=day-2;d<=day;d++)consider(h[d]);
  for(const key in chartCache)if(key.startsWith(id+'|')){const pts=chartCache[key].pts;consider(pts[lastAtOrBefore(pts,t)])}
  consider(series[lastAtOrBefore(series,t)]);
  if(best)return {price:best[1],status:'observed',ts:best[0]};
  const estimate=priceEst(id,t);
  return Number.isFinite(estimate)&&estimate>0?{price:estimate,status:'estimated',ts:null}:{price:null,status:'unknown',ts:null};
}
  root.CptFinancialValuation=Object.freeze({quoteQuality,chartValuation});
})(globalThis);
