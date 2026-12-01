// Pure threshold evaluation. Missing or stale data never triggers an alert.
(function(root){
  'use strict';
  const finite=Number.isFinite;
  function positionPct({qty,cost,value,quoteStatus,incomplete}){
    if(incomplete||quoteStatus!=='observed'||![qty,cost,value].every(finite)||qty<=0||cost<=0||value<0)return null;
    const r=(value-cost)/cost*100;return finite(r)?r:null;
  }
  function movementPct({change,quoteStatus}){
    return quoteStatus==='observed'&&finite(change)&&change>=-100?change:null;
  }
  function portfolioValue({value,missing,incomplete,stale,cashKnown}){
    return !missing&&!incomplete&&!stale&&cashKnown===true&&finite(value)&&value>=0?value:null;
  }
  // 24-hour return uses the same fixed opening holdings and cash at both ends.
  // Until a reliable flow-adjusted calculation is available, changes in holdings/cash block evaluation.
  function portfolioChange({opening,closing,complete,unchanged}){
    if(complete!==true||unchanged!==true||!finite(opening)||opening<=0||!finite(closing)||closing<0)return null;
    const r=(closing-opening)/opening*100;return finite(r)?r:null;
  }
  function reached(value,threshold,dir){
    return finite(value)&&finite(threshold)&&(dir==='above'?value>=threshold:dir==='below'?value<=threshold:false);
  }
  root.CptFinancialAlerts=Object.freeze({positionPct,movementPct,portfolioValue,portfolioChange,reached});
})(globalThis);
