import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import '../js/financial-validation.js';
const source=readFileSync(new URL('../js/payload-validation.js',import.meta.url),'utf8').replace("import './financial-validation.js';","");
const {validateCryptotrackerPayload:valid,backupValidationError:backup}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
test('W62 Core and manual import share the same validation implementation',()=>{
 assert.equal(backup,globalThis.CptFinancialValidation.backupValidationError);
 assert.ok(app.includes('function backupValidationError(value){return globalThis.CptFinancialValidation.backupValidationError(value)}'));
 assert.ok(app.includes('function validSaleFee(t){return globalThis.CptFinancialValidation.validSaleFee(t)}'));
});
const tx={id:'one',type:'buy',date:'2025-01-01',coinId:'bitcoin',qty:1,price:100};
const base={schema:1,v:1,txs:[tx],deleted:[],updated:1};
test('EA06 current and legacy valid snapshots',()=>{
 assert.equal(valid(base),true);assert.equal(valid({txs:[]}),true);
 assert.equal(valid({...base,hist:{bitcoin:{'20089':[20089*864e5,100]}}}),true);
 assert.equal(valid({...base,__pwaSync:{version:1,deletions:{'txs:old':1},devices:{dev:{createdAt:1,lastSeenAt:2,acknowledged:{}}}}}),true);
});
test('EA06 reject malformed, future and duplicate records',()=>{
 for(const bad of [null,{}, {...base,v:3},{...base,schema:2},{...base,txs:[tx,tx]},{...base,txs:[{...tx,qty:-1}]},{...base,txs:[{...tx,date:'not a date'}]},{...base,hist:{bitcoin:{'1':[864e5,0]}}},{...base,__pwaSync:{version:1,deletions:{x:-1},devices:{}}}])assert.equal(valid(bad),false);
});
test('EA06 pure validation preserves unknown fields and does not mutate',()=>{
 const data={...base,unknown:{future:'keep'}};const before=structuredClone(data);assert.equal(valid(data),true);assert.deepEqual(data,before);
});

test('EA06 legacy migration fixture accepts consistent day keys and rejects mismatched history',()=>{
 const payload={...base,hist:{bitcoin:{19675:[1700000000000,25000]},ethereum:{19675:[1700000001000,1500]}}};
 assert.equal(valid(payload),true);
 assert.equal(valid({...payload,hist:{bitcoin:{20000:[1700000000000,25000]}}}),false);
 assert.equal(valid({...payload,hist:{ethereum:{1500:[1700000001000,1500]}}}),false);
});

test('W59 manual backup boundary rejects duplicate transaction and collection identifiers',()=>{
 const tx={id:'a',type:'buy',coinId:'bitcoin',qty:1,price:100,date:'2026-01-01'};
 assert.equal(backup({...base,txs:[tx,tx]}),'dubbel transactie-ID');
 assert.equal(backup({...base,watch:[{id:'a'},{id:'a',del:true}]}),'watch · dubbel ID');
 assert.equal(backup({...base,txs:[tx],watch:[{id:'a'}]}),null);
});

test('v2 is explicit and v1 cannot contain extended alerts',()=>{const a={id:'extended',kind:'movement',coinId:'bitcoin',dir:'above',threshold:10};assert.equal(valid({...base,v:2}),true);assert.equal(valid({...base,v:2,alerts:[a]}),true);assert.equal(valid({...base,alerts:[a]}),false)});

test('W26 optional watch reference round-trips in both supported payload versions',()=>{
 const watch=[{id:'bitcoin',mod:1700000000000,followedAt:1700000000000,followPrice:30000,followQuoteAt:1699999999000,followMeasuredAt:1700000000000},{id:'legacy',mod:1},{id:'pending',mod:2,followedAt:2,followPending:true}];
 for(const v of [1,2]){const data={...base,v,watch};const before=structuredClone(data);assert.equal(valid(data),true);assert.equal(backup(data),null);assert.deepEqual(data,before);assert.deepEqual(JSON.parse(JSON.stringify(data)),data)}
});
