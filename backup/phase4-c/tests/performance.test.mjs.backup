import test from 'node:test';
import assert from 'node:assert/strict';
import '../js/financial-performance.js';
const {externalFlows,xirr,linkedReturn,drawdown,benchmark}=globalThis.CptFinancialPerformance;
const D=864e5,t=Date.UTC(2024,0,1),near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,String(a)+' != '+b);
test('W39 annual XIRR: independently known 10 percent',()=>near(xirr([{ts:t,amount:1000}],1100,t+365*D).rate,.1));
test('W39 unequal investment dates: terminal value compounds both flows',()=>near(xirr([{ts:t,amount:1000},{ts:t+365*D,amount:500}],1760,t+730*D).rate,.1));
test('W39 negative return',()=>near(xirr([{ts:t,amount:1000}],800,t+365*D).rate,-.2));
test('W39 same day flows aggregate; zero duration unavailable',()=>assert.equal(xirr([{ts:t,amount:100}],110,t+1000).rate,null));
test('W39 multiple possible IRRs are not guessed',()=>assert.equal(xirr([{ts:t,amount:100},{ts:t+365*D,amount:-230},{ts:t+730*D,amount:132}],0,t+730*D).reason,'ambiguous'));
test('W64 mixed portfolios, fees, internal trades and future flows',()=>{
 const rows=[{ts:t,pf:'a',type:'deposit',amount:100,fee:2},{ts:t,pf:'a',type:'buy',qty:1,price:50,fee:1},{ts:t+1,pf:'b',type:'buy',qty:2,price:10,fee:1},{ts:t+2,pf:'b',type:'sell',qty:1,price:15,fee:1},{ts:t+3,pf:'a',type:'withdraw',amount:10,fee:1},{ts:t+4,pf:'a',type:'receive'},{ts:t+5,pf:'a',type:'transfer'},{ts:t+100,pf:'a',type:'deposit',amount:999}];
 assert.deepEqual(externalFlows(rows,{now:t+10,txTime:x=>x.ts,pfOf:x=>x.pf,isCash:x=>['deposit','withdraw'].includes(x),txTotal:x=>x.qty*x.price+(x.type==='sell'?-1:1)*x.fee}),[{ts:t,amount:100},{ts:t+1,amount:21},{ts:t+2,amount:-14},{ts:t+3,amount:-10}]);
});
const pt=(d,value,flow=0,extra={})=>({ts:t+d*D,value,flow,...extra});
test('W64 TWR neutral to deposits and withdrawals',()=>{const r=linkedReturn([pt(0,100,100),pt(1,110),pt(2,210,100),pt(3,189),pt(4,139,-50)]);near(r.rate,-.01);near(drawdown(r.index).current,-.1)});
test('W64 initial costs remain in return',()=>near(linkedReturn([pt(0,98,100),pt(1,98)]).rate,-.02));
test('W64 full withdrawal then reinvestment, no fictitious return',()=>near(linkedReturn([pt(0,100,100),pt(1,110),pt(2,0,-110),pt(3,200,200),pt(4,220)]).rate,.21));
test('W64 missing values and capital errors block the full chain',()=>{assert.equal(linkedReturn([pt(0,100,100),pt(1,110,0,{unknown:true})]).rate,null);assert.equal(linkedReturn([pt(0,100,0),pt(1,120)]).reason,'no-opening-capital');assert.equal(linkedReturn([pt(0,100,100),pt(1,-1)]).rate,null)});
test('W64 estimated input retained',()=>assert.equal(linkedReturn([pt(0,100,100),pt(1,110,0,{estimated:true})]).estimated,true));
test('W21 peak date, current and maximum drawdown',()=>{const d=drawdown([[t,1],[t+D,1.25],[t+2*D,1],[t+3*D,1.125]]);near(d.max,-.2);near(d.current,-.1);assert.equal(d.peakAt,t+D)});

test('W20 benchmark compounds unequal funding dates',()=>near(benchmark([{ts:t,amount:1000},{ts:t+365*D,amount:500}],.1,t+730*D).value,1760));
test('W20 benchmark withdrawal after interest',()=>near(benchmark([{ts:t,amount:1000},{ts:t+365*D,amount:-100}],.1,t+730*D).value,1100));
test('W20 zero and negative rate',()=>{near(benchmark([{ts:t,amount:100}],0,t+365*D).value,100);near(benchmark([{ts:t,amount:100}],-.1,t+365*D).value,90)});
test('W20 cannot fund withdrawals beyond benchmark balance',()=>assert.equal(benchmark([{ts:t,amount:100},{ts:t+D,amount:-150}],0,t+2*D).reason,'unfunded-withdrawal'));
test('W20 invalid rates and future flows rejected',()=>{assert.equal(benchmark([{ts:t,amount:100}],-1,t+D).value,null);assert.equal(benchmark([{ts:t+D,amount:100}],.1,t).value,null)});
test('W20 same UTC day flows are netted',()=>near(benchmark([{ts:t,amount:100},{ts:t+1000,amount:-50}],.1,t+365*D).value,55));
