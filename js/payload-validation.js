// Core-specific envelope validation; shared financial rules are loaded before use.
import './financial-validation.js';
const {backupObject,backupKey,backupNonnegative,backupValidationError,backupTransactionError}=globalThis.CptFinancialValidation;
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
  if(data.v!==undefined&&data.v>2)return false;
  if((data.alerts||[]).some(a=>!a.del&&a.kind&&a.kind!=='price')&&data.v!==2)return false;
  if(!uniqueIds(data.txs))return false;
  for(const key of ['watch','alerts','goals','plans','portfolios','allocs']){
    if(data[key]!==undefined&&!uniqueIds(data[key]))return false;
  }
  if(data.__pwaSync!==undefined&&!validSyncMetadata(data.__pwaSync))return false;
  return true;
}
export {backupValidationError,backupTransactionError};
