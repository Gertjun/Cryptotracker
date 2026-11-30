// App-specifieke, synchrone validatie voor de PWA-Core opslaggrens.
// Financiële regels afkomstig uit de bestaande backupvalidatie; pariteit wordt getest.
const isCash=t=>t==='deposit'||t==='withdraw';
function validSaleFee(t){const fee=t.fee??0,gross=t.qty*t.price;return t.type!=='sell'||(Number.isFinite(fee)&&fee>=0&&Number.isFinite(gross)&&gross>0&&fee<=gross+1e-8)}
const BACKUP_TX_TYPES=Object.freeze(['buy','sell','deposit','withdraw','receive','transfer']);
// Date.parse() is bewust niet voldoende: browsers accepteren ook niet-datums zoals
// "<img src=x onerror=...>" als een datum (bijvoorbeeld als januari 2001).
function isValidBackupDate(value){
  if(typeof value!=='string')return false;
  const m=/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2})?)?$/.exec(value);
  if(!m)return false;
  const [,year,month,day,hour='00',minute='00',second='00',fraction='',zone]=m;
  const y=+year,mo=+month,d=+day,h=+hour,mi=+minute,s=+second;
  if(mo<1||mo>12||d<1||d>new Date(Date.UTC(y,mo,0)).getUTCDate()||h>23||mi>59||s>59)return false;
  if(zone&&zone!=='Z'){
    const [,zh,zm]=/^[+-](\d{2}):(\d{2})$/.exec(zone)||[];
    if(+zh>23||+zm>59)return false;
  }
  return Number.isFinite(Date.parse(value));
}
const backupObject=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
const backupKey=v=>typeof v==='string'&&v.trim()!==''&&!['__proto__','constructor','prototype'].includes(v);
const backupNumber=v=>typeof v==='number'&&Number.isFinite(v);
const backupPositive=v=>backupNumber(v)&&v>0;
const backupNonnegative=v=>backupNumber(v)&&v>=0;
function backupTransactionError(t){
  if(!backupObject(t)||!backupKey(t.id)||!BACKUP_TX_TYPES.includes(t.type)||!isValidBackupDate(t.date))return 'record';
  if(t.fee!==undefined&&!backupNonnegative(t.fee))return 'kosten';
  for(const k of ['created','mod'])if(t[k]!==undefined&&!backupNonnegative(t[k]))return 'tijdstempel';
  for(const k of ['pf','acct','to','name','symbol','image','note','dev'])if(t[k]!==undefined&&typeof t[k]!=='string')return 'tekstveld';
  if(t.pf!==undefined&&!backupKey(t.pf))return 'portefeuille';
  if(isCash(t.type))return backupPositive(t.amount)?null:'bedrag';
  if(!backupKey(t.coinId))return 'munt';
  if(!backupPositive(t.qty))return 'aantal';
  if(t.type==='buy'||t.type==='sell'){
    if(!backupPositive(t.price)||!Number.isFinite(t.qty*t.price))return 'koers';
    if(!validSaleFee(t))return 'verkoopkosten';
    if(!Number.isFinite(t.qty*t.price+(t.fee??0)))return 'totaalbedrag';
  }else if(t.type==='receive'){
    if(t.price!==undefined&&!backupNonnegative(t.price))return 'koers';
  }else if(t.type==='transfer'){
    const fee=t.feeQty??0;
    if(!backupNonnegative(fee)||fee>=t.qty)return 'netwerkkosten';
    if(typeof t.acct!=='string'||!t.acct.trim()||typeof t.to!=='string'||!t.to.trim()||t.acct.trim()===t.to.trim())return 'bron/bestemming';
    if(t.price!==undefined&&!backupNonnegative(t.price))return 'koers';
  }
  return null;
}
function isValidBackupTransaction(t){return backupTransactionError(t)===null}
function validConfigClocks(clocks){
  return backupObject(clocks)&&Object.entries(clocks).every(([k,v])=>backupKey(k)&&k!=='mod'&&k!=='_fieldMod'&&Number.isSafeInteger(v)&&v>=0&&v<Number.MAX_SAFE_INTEGER);
}
function backupValidationError(j){
  if(!backupObject(j)||!Array.isArray(j.txs))return 'bestand';
  if(j.app!==undefined&&j.app!=='crypto-portfolio')return 'app';
  if(j.v!==undefined&&(!Number.isSafeInteger(j.v)||j.v<0))return 'gegevensversie';
  if(j.updated!==undefined&&!backupNonnegative(j.updated))return 'tijdstempel';
  const txIds=new Set();
  for(let i=0;i<j.txs.length;i++){
    const err=backupTransactionError(j.txs[i]);
    if(err)return err==='record'?'bestand':'transactie '+(i+1)+' · '+err;
    if(txIds.has(j.txs[i].id))return 'dubbel transactie-ID';
    txIds.add(j.txs[i].id);
  }
  if(j.deleted!==undefined&&(!Array.isArray(j.deleted)||!j.deleted.every(backupKey)))return 'verwijdermarkeringen';
  if(j.cfg!==undefined&&(!backupObject(j.cfg)||Object.keys(j.cfg).some(k=>!backupKey(k))||(j.cfg.mod!==undefined&&!backupNonnegative(j.cfg.mod))))return 'configuratie';
  if(j.cfg?._fieldMod!==undefined&&!validConfigClocks(j.cfg._fieldMod))return 'configuratie · instellingstijdstempels';
  for(const k of ['watch','alerts','goals','plans','portfolios','allocs']){
    if(j[k]===undefined)continue;
    if(!Array.isArray(j[k]))return k;
    const ids=new Set();
    for(const v of j[k]){
      if(!backupObject(v)||!backupKey(v.id)||Object.keys(v).some(k=>!backupKey(k))||(v.mod!==undefined&&!backupNonnegative(v.mod))||(v.pf!==undefined&&!backupKey(v.pf)))return k;
      if(ids.has(v.id))return k+' · dubbel ID';
      ids.add(v.id);
      if(v.del)continue;
      if(k==='alerts'&&(!backupKey(v.coinId)||!backupPositive(v.price)))return k;
      if(k==='goals'&&!backupPositive(v.target))return k;
      if(k==='plans'&&(!backupKey(v.coinId)||!backupPositive(v.amount)||(v.done!==undefined&&!backupObject(v.done))))return k;
      if(k==='allocs'&&(!backupObject(v.items)||Object.entries(v.items).some(([id,p])=>!backupKey(id)||!backupNonnegative(p)||p>100)))return k;
    }
  }
  if(j.hist!==undefined){
    if(!backupObject(j.hist))return 'koershistorie';
    for(const [id,days] of Object.entries(j.hist)){
      if(!backupKey(id)||!backupObject(days))return 'koershistorie';
      for(const [day,p] of Object.entries(days)){
        if(!/^\d+$/.test(day)||!Number.isSafeInteger(+day)||!Array.isArray(p)||p.length!==2||!backupNonnegative(p[0])||!backupPositive(p[1])||Math.abs(p[0]-Number(day)*864e5)>864e5+60000)return 'koershistorie';
      }
    }
  }
  return null;
}

const safeMap=(value,check)=>backupObject(value)&&Object.entries(value).every(([key,v])=>backupKey(key)&&check(v));
const uniqueIds=records=>new Set(records.map(r=>r.id)).size===records.length;
function validSyncMetadata(state){
  return backupObject(state)&&state.version===1&&safeMap(state.deletions,backupNonnegative)&&
    safeMap(state.devices,d=>backupObject(d)&&backupNonnegative(d.createdAt)&&backupNonnegative(d.lastSeenAt)&&
      (d.deactivatedAt===undefined||backupNonnegative(d.deactivatedAt))&&safeMap(d.acknowledged,backupNonnegative));
}
export function validateCryptotrackerPayload(data){
  if(backupValidationError(data)!==null)return false;
  if(data.schema!==undefined&&data.schema!==1)return false;
  if(data.v!==undefined&&data.v>1)return false;
  if(!uniqueIds(data.txs))return false;
  for(const key of ['watch','alerts','goals','plans','portfolios','allocs']){
    if(data[key]!==undefined&&!uniqueIds(data[key]))return false;
  }
  if(data.__pwaSync!==undefined&&!validSyncMetadata(data.__pwaSync))return false;
  return true;
}
export {backupValidationError,backupTransactionError};
