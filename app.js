'use strict';
/* ---------- opslag ---------- */
const LS_DATA='cpt.data', LS_SET='cpt.settings', LS_PRICES='cpt.prices', LS_LOCK='cpt.lock', LS_VAULT='cpt.vault', LS_CHARTS='cpt.charts', LS_VCHARTS='cpt.vcharts', LS_CORE_CHARTS='cpt:charts';
const API='https://api.coingecko.com/api/v3';
const CUR='eur';
const APP_VERSION='5.8.1 (28 dec 2026)';
if(navigator.standalone)document.documentElement.classList.add('ios-standalone');   // oudere iOS kent display-mode: standalone niet
// Versienummer naast de appnaam; is er een nieuwe versie klaar, dan wordt het de knop "update beschikbaar"
let updReady=false;
const appVerHTML=()=>updReady?'<button type="button" class="app-ver upd" data-act="reload" title="Klik om de nieuwe versie te laden">update beschikbaar</button>':`<span class="app-ver">v${APP_VERSION.split(' ')[0]}</span>`;
function load(k,d){try{const v=JSON.parse(localStorage.getItem(k));return v?Object.assign(d,v):d}catch(e){return d}}
let data=load(LS_DATA,{txs:[],deleted:[],updated:0});
let settings=load(LS_SET,{privacy:false,plMode:'total',sort:'value',range:'30',pRange:'30',gh:{token:'',repo:'',path:'crypto-portfolio.enc.json',branch:'main',pass:''}});
let prices=load(LS_PRICES,{});
// weergave: thema. 'auto' volgt de lichte of donkere stand van het apparaat, met per stand een eigen thema (themeD/themeL)
const THEMES=[['dark','Donker','#101722','#6da8ff'],['black','Zwart','#000000','#4f8cff'],['navy','Nachtblauw','#0a1020','#62a0ff'],['light','Licht','#f4f6f9','#38659b',1],['soft','Zacht','#f3ede3','#1d58c4',1],['contrast','Hoog contrast','#ffffff','#0035a0',1]];
const themeOf=k=>THEMES.find(x=>x[0]===k);
const mqLight=window.matchMedia?matchMedia('(prefers-color-scheme: light)'):null;
function curTheme(){
  const t=settings.theme||'auto';
  if(t!=='auto')return themeOf(t)||THEMES[0];
  const want=mqLight?.matches?(settings.themeL||'light'):(settings.themeD||'dark'),th=themeOf(want);
  return th&&!!th[4]===!!mqLight?.matches?th:themeOf(mqLight?.matches?'light':'dark');
}
function applyTheme(){
  const th=curTheme(),r=document.documentElement;
  r.classList.toggle('light',!!th[4]);
  for(const [k] of THEMES)if(k!=='dark'&&k!=='light')r.classList.toggle('th-'+k,th[0]===k);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content',th[2]);
}
applyTheme();mqLight?.addEventListener?.('change',applyTheme);
// Density is a device preference, not part of the shared financial payload.
function applyDensity(){document.documentElement.dataset.cptDensity=['calm','full'].includes(settings.density)?settings.density:'auto'}
applyDensity();
let syncState={s:'off',msg:''},cgState={s:'off',msg:''};
let syncTimer=null;
let lockCfg=(()=>{try{return JSON.parse(localStorage.getItem(LS_LOCK))}catch(e){return null}})();
let DEK=null,dekRaw=null,locked=!!lockCfg,vaultQ=Promise.resolve();
let coreMode=false,coreGateActive=true,coreHandoffPending=false,coreRuntime=null;

// Met vergrendeling aan staan transacties, koersen en GitHub-gegevens alleen versleuteld in de 'vault'.
function persist(dataChanged=true){
  if(!locked&&transactionIntegrityError())return;
  if(coreMode){
    const snapshot={data:structuredClone(data),settings:structuredClone(settings),prices:structuredClone(prices),visit:settings.visit??null,chartCache:structuredClone(chartCache)};
    coreRuntime?.save(snapshot,{dataChanged}).catch(e=>setSync('err',e.message||'Opslaan in Core mislukt'));
    return;
  }
  if(lockCfg){
    localStorage.setItem(LS_SET,JSON.stringify({...settings,visit:undefined,gh:{path:settings.gh.path,branch:settings.gh.branch,token:'',repo:'',pass:''}}));
    if(!DEK)return;
    const k=DEK,snap=enc.encode(JSON.stringify({data,gh:settings.gh,prices,visit:settings.visit}));
    vaultQ=vaultQ.then(()=>aesEnc(k,snap)).then(o=>localStorage.setItem(LS_VAULT,JSON.stringify(o))).catch(()=>{});
  }else{
    localStorage.setItem(LS_SET,JSON.stringify(settings));localStorage.setItem(LS_DATA,JSON.stringify(data));localStorage.setItem(LS_PRICES,JSON.stringify(prices));
  }
}
// Gegevensversie: verhoog DATA_V als een nieuwe app-versie gegevens bewaart die een oudere versie niet begrijpt
// (bijvoorbeeld een nieuwe lijst). Een oudere app ziet dan een hogere versie en stopt met synchroniseren.
const DATA_V=2;
// Keep v1 on ordinary saves; only explicit activation or a v2 import raises the floor.
const extendedAlertsEnabled=()=>data.v===2;
const requiredDataVersion=d=>d.v===2||live(d.alerts).some(a=>a.kind&&a.kind!=='price')?2:1;
let tooNew=false;
const isTooNew=d=>(d?.v||0)>DATA_V;
let estPts={},estRevision=0,estCacheRevision=-1;
function invalidateEstPts(){estRevision++;estPts={}}
function saveData(sync=true,administrative=true){invalidateEstPts();data.updated=Math.max(Date.now(),data.updated||0);if(administrative)data.adminUpdated=Math.max(data.updated,administrativeTimestamp(data));if(!isTooNew(data))data.v=requiredDataVersion(data);persist();if(sync)scheduleSync()}
function saveSettings(){persist(false)}
function savePrices(){persist(false)}

/* ---------- helpers ---------- */
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// kleurhulpjes: kies wit of zwart, afhankelijk van wat het meeste contrast geeft op een achtergrond
function hexRgb(h){h=h.replace('#','');if(h.length===3)h=h.split('').map(c=>c+c).join('');return [0,2,4].map(i=>parseInt(h.slice(i,i+2),16))}
function lum(c){const f=x=>{x/=255;return x<=0.03928?x/12.92:((x+0.055)/1.055)**2.4};return 0.2126*f(c[0])+0.7152*f(c[1])+0.0722*f(c[2])}
function bestText(c){const l=lum(c);return 1.05/(l+0.05)>=(l+0.05)/0.05?'#ffffff':'#000000'}
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
function num(s){s=String(s??'').trim().replace(/\s/g,'').replace(/€/g,'');if(s.includes(',')&&s.includes('.'))s=s.replace(/\./g,'');s=s.replace(',','.');const n=parseFloat(s);return isFinite(n)?n:NaN}
function decFor(v){const a=Math.abs(v);return !a||a>=1?2:Math.min(20,Math.ceil(-Math.log10(a))+3)}
/* ---------- weergave in euro, dollar of bitcoin (wens W13) ---------- */
// Alles blijft in euro opgeslagen en berekend. Alleen de schermen Overzicht, Munt en Transacties tonen (via money())
// de gekozen eenheid; formulieren, rapporten en het jaaroverzicht blijven altijd in euro.
// Dollar: omgerekend tegen de huidige koers. Bitcoin: huidige waarden tegen de bitcoinkoers van nu, maar aankopen,
// verkopen en stortingen tegen de bitcoinkoers van dat moment. Zo laat 'winst' in bitcoin zien of je beter deed dan
// gewoon bitcoin aanhouden. Intern: bedragen op moment t × K(t) = euro-equivalent van de bitcoin van toen, tegen de koers van nu.
let UNIT_ON=false,fx=load('cpt.fx',{});
const unitNow=()=>UNIT_ON&&settings.unit&&settings.unit!=='EUR'&&fx.btcEur>0&&fx.btcUsd>0?settings.unit:'EUR';
function inUnit(fn){const o=UNIT_ON;UNIT_ON=true;try{return fn()}finally{UNIT_ON=o}}
function inEUR(fn){const o=UNIT_ON;UNIT_ON=false;try{return fn()}finally{UNIT_ON=o}}
// Gebruik uitsluitend een beschikbare koers rond het gevraagde tijdstip.
function btcAt(ts){const now=Date.now(),q=ts<=now&&now-ts<15*6e4?quoteQuality({price:fx.btcEur,ts:fx.ts},now):chartValuation('bitcoin',ts,now),p=q.status==='observed'?q.price:null;return Number.isFinite(p)&&p>0?p:null}
function btcHistoryMissing(){return unitNow()==='BTC'&&TX().some(t=>txTime(t)<=Date.now()&&t.type!=='transfer'&&(t.type!=='receive'||(t.price||0)!==0||(t.fee||0)!==0)&&!Number.isFinite(K(txTime(t),t)))}
function btcHistoryNotice(){return btcHistoryMissing()?'<p class="hint">Historische Bitcoin-koersen ontbreken; bedragen en resultaten die daarvan afhangen zijn onbekend.</p>':''}
// 7/30-dagenverandering; in bitcoin-weergave ten opzichte van bitcoin over dezelfde periode
function chP(ch,days){if(ch==null||unitNow()!=='BTC')return ch??null;const b0=btcAt(Date.now()-days*864e5);return b0>0&&fx.btcEur?((1+ch/100)/(fx.btcEur/b0)-1)*100:null}
function K(ts,trade){if(unitNow()!=='BTC')return 1;const b=trade?.coinId==='bitcoin'&&['buy','sell'].includes(trade.type)&&Number.isFinite(trade.price)&&trade.price>0?trade.price:btcAt(ts);return b>0?fx.btcEur/b:NaN}
const atT=(v,t)=>v==null||v===0?v:v*K(typeof t==='number'?t:txTime(t),typeof t==='number'?null:t);
const chU=ch=>ch==null||unitNow()!=='BTC'?ch:fx.btcCh24==null?null:((1+ch/100)/(1+fx.btcCh24/100)-1)*100;   // 24-uursverandering t.o.v. bitcoin
function money(v,d){if(v==null||!isFinite(v))return '–';const u=unitNow();
  if(u==='BTC'){v=v/fx.btcEur;if(Math.abs(v)<1e-13)v=0;const a=Math.abs(v),dd=d!=null&&d<=2?8:a>=1?4:Math.min(12,Math.max(4,decFor(v)));
    return (v<0?'-':'')+'₿ '+new Intl.NumberFormat('nl-NL',{minimumFractionDigits:Math.min(2,dd),maximumFractionDigits:dd}).format(a)}
  if(u==='USD')v=v*fx.btcUsd/fx.btcEur;
  if(Math.abs(v)<1e-9)v=0;d=d??decFor(v);return new Intl.NumberFormat('nl-NL',{style:'currency',currency:u==='USD'?'USD':'EUR',currencyDisplay:'narrowSymbol',minimumFractionDigits:Math.min(2,d),maximumFractionDigits:d}).format(v)}
function signed(v,d){if(v==null||!isFinite(v))return '–';d=d??2;if(Math.abs(v)<0.5*10**-d)v=0;return (v>=0?'+':'−')+money(Math.abs(v),d)}
function pct(p){if(p==null||!isFinite(p))return '–';if(Math.abs(p)<0.005)p=0;return (p>=0?'+':'−')+Math.abs(p).toFixed(2).replace('.',',')+'%'}
function qtyf(q){return new Intl.NumberFormat('nl-NL',{maximumFractionDigits:20}).format(+(+q).toPrecision(15))}
function plainNum(v){if(v==null||!isFinite(v))return '';return new Intl.NumberFormat('en-US',{maximumFractionDigits:20,useGrouping:false}).format(+(+v).toPrecision(15)).replace('.',',')}
// ingevoerde koers per munt: precies zoals ingevoerd tonen, met minimaal 2 decimalen
// Koers tonen: exact als het getal kort is (≤ 6 significante cijfers, zoals je het zelf intypt),
// anders afgerond (≥ € 1: 2 decimalen, < € 1: 4 significante cijfers) met ≈ ervoor. Opgeslagen waarde blijft exact.
function priceR(v){const a=Math.abs(v),d=(plainNum(v).split(',')[1]||'').length;
  const sig6=a>=1?Math.max(0,6-String(Math.floor(a)).length):Math.ceil(-Math.log10(a))+5;
  if(d<=Math.max(2,sig6))return {s:money(v,Math.max(2,Math.min(20,d))),r:false};
  return {s:money(v,decFor(v)),r:true}}
function priceF(v){if(v==null||!isFinite(v))return '–';if(unitNow()!=='EUR')return money(v);const o=priceR(v);return (o.r?'≈ ':'')+o.s}
function priceH(v){if(v==null||!isFinite(v))return '–';if(unitNow()!=='EUR')return money(v);const o=priceR(v);return o.r?`<span class="approx" title="Exacte koers: € ${plainNum(v)}"><span class="muted">≈ </span>${o.s}</span>`:`<span class="nowrap">${o.s}</span>`}
const cls=v=>v==null||!isFinite(v)||Math.abs(v)<1e-9?'flat':v>0?'up':'down';
function fmtDate(s){const d=new Date(s);if(isNaN(d))return esc(s);return d.toLocaleDateString('nl-NL',{day:'numeric',month:'short',year:'numeric'})+(s.length>10?' · '+d.toLocaleTimeString('nl-NL',{hour:'2-digit',minute:'2-digit'}):'')}
function nowLocal(){const d=new Date();return new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,16)}
function toast(msg){const t=$('#toast'),host=[...document.querySelectorAll('dialog[open]')].pop()||document.body;if(t.parentNode!==host)host.appendChild(t);t.textContent='';setTimeout(()=>{t.textContent=msg},40);   // even leegmaken, zodat een schermlezer ook een herhaalde melding voorleest
  t.classList.add('show');clearTimeout(t._h);t._h=setTimeout(()=>t.classList.remove('show'),2600)}
function coinIcon(m,size){const img=prices[m.coinId]?.image||m.image;return img?`<img class="coin-img" src="${esc(img)}" alt="" width="${size||36}" height="${size||36}" loading="lazy" decoding="async"${size?` style="width:${size}px;height:${size}px"`:''}>`:`<div class="coin-ph">${esc((m.symbol||'?').slice(0,3).toUpperCase())}</div>`}
const ICONS={
  eye:'<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  eyeOff:'<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18M10.6 5.1A10.6 10.6 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.8 8.3 2 12 2 12s3.5 7 10 7c1.7 0 3.2-.5 4.5-1.2M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>',
  gear:'<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  home:'<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
  list:'<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01"/></svg>',
  reps:'<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
  plus:'<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  lock:'<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
  key:'<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="15" r="4"/><path d="M10.8 12.2L20 3M16 7l3 3M18 5l2 2"/></svg>',
  back:'<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>'
};

/* ---------- berekeningen (FIFO per transactie) ---------- */
/* ---------- meerdere portefeuilles (wens W14) ---------- */
// Alles blijft in één (versleuteld) bestand. Transacties, doelen en vaste-inlegplannen hebben een label 'pf'
// (zonder label = 'main', je eerste portefeuille). TX() geeft de transacties van de gekozen portefeuille, of van
// alles samen. Volglijst, prijsalerts, instellingen en het koersarchief zijn gedeeld.
const pfOf=x=>x.pf||'main';
const pfOthers=()=>live(data.portfolios).filter(p=>p.id!=='main');
const multiPf=()=>pfOthers().length>0;
function pfList(){const m=(data.portfolios||[]).find(p=>p.id==='main');return [{id:'main',name:m?.name||'Mijn portefeuille'},...pfOthers()]}
function curPf(){const p=settings.pf||'main';if(p==='__all')return multiPf()?p:'main';return p==='main'||pfOthers().some(x=>x.id===p)?p:'main'}
const pfName=id=>id==='__all'?'Alles samen':(pfList().find(p=>p.id===id)?.name||'Mijn portefeuille');
const pfMatch=x=>curPf()==='__all'||pfOf(x)===curPf();
const pfNew=()=>curPf()==='__all'?'main':curPf();   // nieuw item zonder keuze: in de huidige portefeuille
let _tx={k:'',src:null,v:[]};
function TX(){const pf=curPf();if(pf==='__all'||!multiPf())return data.txs;const k=pf+'|'+data.txs.length+'|'+data.updated;
  if(_tx.k!==k||_tx.src!==data.txs)_tx={k,src:data.txs,v:data.txs.filter(t=>pfOf(t)===pf)};return _tx.v}
function withPf(id,fn){const o=settings.pf;settings.pf=id;try{return fn()}finally{settings.pf=o}}
function pfStats(id){return withPf(id,()=>{const n=TX().length;if(!n)return{n,v:null};const v=visitNow();return{n,v:v.missing?null:v.total}})}
function pfBarHTML(){if(!multiPf())return '';
  return `<div class="pf-bar"><button type="button" class="pf-btn" data-act="pfpick" aria-haspopup="dialog"><span class="label">Portefeuille</span> <b>${esc(pfName(curPf()))}</b> <span aria-hidden="true">▾</span></button></div>`}
function openPfPick(){
  const opts=[...pfList().map(p=>p.id),'__all'];
  openSheet(`<h2 class="h3">Portefeuille kiezen</h2><ul class="pf-list">${inUnit(()=>opts.map(id=>{const st=pfStats(id),on=curPf()===id;
    return `<li><button type="button" class="pf-opt${on?' on':''}" data-act="pfset" data-id="${esc(id)}" aria-pressed="${on}"><span><b>${esc(pfName(id))}</b><span class="label note-sm">${st.n} ${st.n===1?'transactie':'transacties'}</span></span><span class="num m">${st.n?(st.v==null?'…':money(st.v)):''}</span></button></li>`}).join(''))}</ul>
  <button type="button" class="btn sec" data-act="pfmanage">Portefeuilles beheren</button>`);
}
function setPf(id){
  if(id!=='__all'&&id!=='main'&&!pfOthers().some(p=>p.id===id))id='main';
  if(curPf()===id)return;saveVisit();settings.pf=id;saveSettings();
  txf={q:'',type:'all',coin:'all',year:'all',acct:'all'};lastView=null;prevVisit=getVisit(id)?{...getVisit(id)}:null;sinceDismissed=false;
  if(/^#coin\//.test(location.hash))location.hash='';render();
}
function pfSettingsHTML(){
  return `<section class="card" aria-labelledby="st_pf"><h2 class="h3" id="st_pf">Portefeuilles</h2>
  <p class="mt-0 hint">Houd aparte portefeuilles bij, bijvoorbeeld voor je partner of een zakelijke rekening. Elke portefeuille heeft eigen transacties, cash, doelen, plannen en analyse. Volglijst en prijsalerts gelden voor alle portefeuilles.</p>
  <ul class="pf-list">${pfList().map(p=>`<li class="pf-row"><b>${esc(p.name)}</b><button type="button" class="link" data-act="pfedit" data-id="${esc(p.id)}">Wijzig<span class="sr-only"> ${esc(p.name)}</span></button></li>`).join('')}</ul>
  <button type="button" class="btn sec" data-act="pfedit" data-id="">+ Portefeuille toevoegen</button></section>`}
function openPfEdit(id){
  const p=id?pfList().find(x=>x.id===id):null;
  openSheet(`<h2 class="h3">${p?'Portefeuille wijzigen':'Nieuwe portefeuille'}</h2><form class="js-form" novalidate>
  <div class="field"><label for="pf_name">Naam</label><input type="text" id="pf_name" value="${esc(p?.name||'')}" placeholder="bijv. Partner" maxlength="40"></div>
  <button type="submit" class="btn" data-act="pfsave" data-id="${esc(p?.id||'')}">Opslaan</button><button type="button" class="btn sec" data-act="settings">Annuleren</button></form>
  ${p&&p.id!=='main'?`<button type="button" class="btn danger" data-act="pfdel" data-id="${esc(p.id)}">Portefeuille verwijderen</button>`:''}`);
  $('#pf_name').focus();
}
function savePf(id){
  const name=$('#pf_name').value.trim();if(!name)return fieldErr('pf_name','Vul een naam in');
  if(pfList().some(p=>p.id!==id&&p.name.toLowerCase()===name.toLowerCase()))return fieldErr('pf_name','Die naam bestaat al');
  const L=data.portfolios||(data.portfolios=[]),now=Date.now();let e=id&&L.find(x=>x.id===id);
  if(e)Object.assign(e,{name,mod:now});else if(id==='main')L.push({id:'main',name,mod:now});
  else{e={id:uid(),name,mod:now};L.push(e);saveData();toast('Portefeuille “'+name+'” gemaakt');closeSheet();setPf(e.id);return}
  saveData();render();toast('Opgeslagen');openSettings();
}
function delPf(id){
  const p=pfOthers().find(x=>x.id===id);if(!p)return;const tx=data.txs.filter(t=>pfOf(t)===id);
  if(!confirm(`Portefeuille “${p.name}” verwijderen?${tx.length?` De ${tx.length} ${tx.length===1?'transactie':'transacties'} erin worden ook verwijderd, op al je apparaten.`:''}`))return;
  const now=Date.now(),ids=new Set(tx.map(t=>t.id));data.txs=data.txs.filter(t=>!ids.has(t.id));data.deleted.push(...ids);
  for(const k of ['goals','plans','allocs'])for(const x of data[k]||[])if(pfOf(x)===id&&!x.del){x.del=true;x.mod=now}
  p.del=true;p.mod=now;if(settings.pf===id){settings.pf='main';saveSettings();prevVisit=getVisit('main')?{...getVisit('main')}:null}
  saveData();lastView=null;render();toast('Portefeuille verwijderd');openSettings();
}
function coinIds(){return [...new Set(TX().filter(t=>t.coinId).map(t=>t.coinId))]}
// Volglijst en prijsalerts: lijsten met 'del'-markering, zodat verwijderen ook via sync naar andere apparaten gaat
const live=a=>(a||[]).filter(x=>!x.del);
// Gelijke tijdstippen krijgen een vaste tie-breaker, zodat merge(a,b) en merge(b,a) hetzelfde resultaat geven.
function canonicalValue(value){
  if(Array.isArray(value))return '['+value.map(canonicalValue).join(',')+']';
  if(value&&typeof value==='object')return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonicalValue(value[k])).join(',')+'}';
  return JSON.stringify(value);
}
function preferMergeRecord(candidate,current){
  const cm=Number(candidate?.mod)||0,om=Number(current?.mod)||0;
  if(cm!==om)return cm>om?candidate:current;
  if(!!candidate?.del!==!!current?.del)return candidate.del?candidate:current;
  return canonicalValue(candidate)>canonicalValue(current)?candidate:current;
}
function mergeList(a,b){const m=new Map();for(const x of [...(a||[]),...(b||[])]){const e=m.get(x.id);m.set(x.id,e?preferMergeRecord(x,e):x)}return[...m.values()]}
// Per instelling een wijzigingstijd; afwezig met tijdstempel betekent expliciet verwijderd.
function configFields(cfg){
  const clocks=cfg?._fieldMod||{},keys=new Set([...Object.keys(cfg||{}),...Object.keys(clocks)]);
  keys.delete('mod');keys.delete('_fieldMod');
  return [...keys].filter(k=>!['__proto__','constructor','prototype'].includes(k));
}
function configTime(cfg,k){
  const v=cfg?._fieldMod?.[k]??cfg?.mod??0;
  return Number.isFinite(v)&&v>=0?v:0;
}
function mergeConfig(a,b){
  const out={},clocks={};
  for(const k of new Set([...configFields(a),...configFields(b)])){
    const has=(c)=>Object.hasOwn(c||{},k)||Object.hasOwn(c?._fieldMod||{},k);
    const aa=has(a),bb=has(b),at=configTime(a,k),bt=configTime(b,k);
    let winner;
    if(!aa)winner=b;else if(!bb)winner=a;
    else if(at!==bt)winner=at>bt?a:b;
    else if(Object.hasOwn(a,k)!==Object.hasOwn(b,k))winner=Object.hasOwn(a,k)?b:a;
    else winner=canonicalValue(a[k])>=canonicalValue(b[k])?a:b;
    clocks[k]=configTime(winner,k);
    if(Object.hasOwn(winner,k))out[k]=winner[k];
  }
  out.mod=Math.max(Number(a?.mod)||0,Number(b?.mod)||0,...Object.values(clocks));
  out._fieldMod=clocks;
  return out;
}
function updateConfigField(cfg,k,value,now=Date.now()){
  const out=mergeConfig(cfg||{},{}),ts=Math.max(now,configTime(out,k)+1);
  if(value===undefined)delete out[k];else out[k]=value;
  out._fieldMod[k]=ts;out.mod=Math.max(out.mod,ts);return out;
}
const isWatched=id=>live(data.watch).some(w=>w.id===id);
const watchOnly=()=>{const held=new Set(coinIds().filter(id=>computeCoin(id).qty>1e-12));return live(data.watch).filter(w=>!held.has(w.id))};   // munten die je al hebt staan al bij Bezittingen
function priceIds(){const active=live(data.alerts).filter(a=>!a.hit),scoped=active.filter(a=>a.pf&&alertScopeExists(a.pf)).flatMap(a=>withPf(a.pf,coinIds));return [...new Set([...coinIds(),...scoped,...live(data.watch).map(w=>w.id),...active.map(a=>a.coinId).filter(Boolean)])]}
// Totaal = aantal × koers + kosten (verkoop: − kosten). Ontvangen/overboeking kosten geen euro's.
const txTotal=t=>t.type==='receive'||t.type==='transfer'?0:t.qty*t.price+(t.type==='sell'?-1:1)*(t.fee||0);
const isIn=t=>t.type==='buy'||t.type==='receive';   // voegt munten toe met een aankoopprijs (ontvangen = € 0)
const isOther=t=>t==='receive'||t==='transfer';
function totalF(t){if(isOther(t.type))return '–';const v=txTotal(t),off=unitNow()==='EUR'&&Math.abs(v*100-Math.round(v*100))>1e-6;
  return (off?`<span class="warn-mark" title="Geen hele centen (${plainNum(v)}): controleer aantal, betaald bedrag en kosten met je afschrift">≈ </span>`:'')+money(atT(v,t),2)}
const isCash=t=>t==='deposit'||t==='withdraw';
const TYPE_L={buy:'Koop',sell:'Verkoop',deposit:'Storting',withdraw:'Opname',receive:'Ontvangen',transfer:'Overboeking'};
const hasCashTx=()=>TX().some(t=>txTime(t)<=Date.now()&&isCash(t.type));
// Effect van een transactie op je cash en op 'netto gestort' (stortingen − opnames)
// 'Alles samen': in een portefeuille zonder cash-transacties telt een aankoop als inleg (en een verkoop als opname),
// net zoals die portefeuille los wordt getoond; anders zou zijn aankoop de cash van een andere portefeuille verlagen.
function noCashPf(x){return globalThis.CptFinancialCash.createCashBasis(data.txs,{selection:curPf(),asOf:Date.now(),txTime,pfOf,isCash}).noCashPf(x)}
function cashEffect(x){return globalThis.CptFinancialCash.cashEffect(x,{noCashPf,txTotal,isOther})}
function fixedCashEffect(asOf=Date.now()){
  const basis=globalThis.CptFinancialCash.createCashBasis(data.txs,{selection:curPf(),asOf,txTime,pfOf,isCash});
  return x=>globalThis.CptFinancialCash.cashEffect(x,{noCashPf:basis.noCashPf,txTotal,isOther});
}
// Een koers blijft offline bruikbaar, maar is na 15 minuten niet meer actueel.
// 'ts' is het lokale ontvangsttijdstip; 'sourceTs' is optioneel de oudere bronwaarneming.
function quoteQuality(q,now=Date.now()){return globalThis.CptFinancialValuation.quoteQuality(q,now)}
function quoteNotice(q){
  if(q.status!=='stale')return '';
  return 'Laatst bekende koers'+(q.ts?' ('+fmtDate(new Date(q.ts).toISOString())+')':' (tijdstip onbekend)');
}
// Verkoopkosten mogen de bruto-opbrengst niet overschrijden; een netto-opbrengst van nul is geldig.
function validSaleFee(t){return globalThis.CptFinancialValidation.validSaleFee(t)}
function computeCoin(coinId){
  const {txs,lotMap,sellInfo,qty,cost,realized,totalBought,incomplete}=globalThis.CptFinancialFifo.reduceFifo(TX().filter(t=>t.coinId===coinId),{now:Date.now(),txTime,pfOf,isIn,K,validSaleFee});
  const last=txs[txs.length-1]||{};
  const w=live(data.watch).find(x=>x.id===coinId)||live(data.alerts).find(x=>x.coinId===coinId)||{};
  const meta={coinId,name:last.name||w.name,symbol:last.symbol||w.symbol,image:last.image||w.image};
  const P=prices[coinId],quote=quoteQuality(P);const price=quote.price;
  const value=price!=null?qty*price:null;
  const unreal=value!=null&&!incomplete?value-cost:null;
  return{coinId,meta,txs,lotMap,sellInfo,qty,cost,avg:qty>1e-12?cost/qty:null,price,quote,ch1h:chP(P?.m?.ch1h,1/24),ch24:chU(P?.ch24),ch7:chP(P?.m?.ch7,7),ch30:chP(P?.m?.ch30,30),ch1y:chP(P?.m?.ch1y,365),value,unreal,unrealPct:cost>0&&unreal!=null?unreal/cost*100:null,realized,totalBought,incomplete};
}
/* ---------- brokers en wallets ---------- */
const accounts=()=>[...new Set(TX().flatMap(t=>[t.acct,t.to]).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
// Bezit en cash per broker/wallet. Overboeking: 'aantal' gaat eruit bij Van, (aantal − netwerkkosten) komt binnen bij Naar.
// Historische controle per portefeuille, broker/wallet en munt; geen mutatie van de administratie.
function walletHistoryIssues(txs,now=Date.now()){
  const balances=new Map(),issues=[];
  const ordered=txs.filter(t=>t.coinId&&Number.isFinite(txTime(t))&&txTime(t)<=now).sort((a,b)=>txTime(a)-txTime(b)||(a.created||0)-(b.created||0)||String(a.id).localeCompare(String(b.id)));
  for(const t of ordered){
    const fee=t.feeQty??0;
    if(t.type==='transfer'&&(!Number.isFinite(fee)||fee<0||fee>=t.qty||!t.acct||!t.to||t.acct===t.to)){
      issues.push({kind:'invalidTransfer',tx:t});continue;
    }
    const change=(acct,delta)=>{
      const key=JSON.stringify([pfOf(t),acct||'',t.coinId]),old=balances.get(key)||0,next=old+delta;
      balances.set(key,next);
      if(next<-1e-9&&next<old-1e-9)issues.push({kind:'negative',tx:t,acct:acct||'',qty:next});
    };
    if(t.type==='transfer'){change(t.acct,-t.qty);change(t.to,t.qty-fee)}
    else if(isIn(t))change(t.acct,t.qty);
    else if(t.type==='sell')change(t.acct,-t.qty);
  }
  return issues;
}
function acctSummary(){
  const m={},A=n=>m[n||'']||(m[n||'']={name:n||'',coins:{},cash:0,hasCash:false});
  for(const t of TX()){
    if(txTime(t)>Date.now())continue;
    const a=A(t.acct);
    if(isCash(t.type)){a.hasCash=true;a.cash+=cashEffect(t)[0];continue}
    if(t.type==='transfer'){a.coins[t.coinId]=(a.coins[t.coinId]||0)-t.qty;const b=A(t.to);b.coins[t.coinId]=(b.coins[t.coinId]||0)+t.qty-(t.feeQty||0);continue}
    a.coins[t.coinId]=(a.coins[t.coinId]||0)+(isIn(t)?t.qty:-t.qty);
    a.cash+=cashEffect(t)[0];
  }
  return Object.values(m).map(a=>{let v=0,miss=false;const coins=Object.entries(a.coins).filter(([,q])=>Math.abs(q)>1e-12).map(([id,q])=>{const pr=prices[id]?.price;if(pr==null)miss=true;else v+=q*pr;const c=data.txs.find(t=>t.coinId===id)||{};return{id,qty:q,value:pr!=null?q*pr:null,name:c.name,symbol:c.symbol,image:c.image}}).sort((x,y)=>(y.value??0)-(x.value??0));
    const cash=Math.round(a.cash*1e8)/1e8;return{...a,coins,crypto:v,cash,total:v+cash,miss}}).filter(a=>a.coins.length||Math.abs(a.cash)>0.005||a.hasCash).sort((x,y)=>y.total-x.total);
}
// eenmalig: als je de broker als notitie had ingevuld, wordt dat de broker/wallet van de transactie
function migrateAccounts(){
  const known=['eToro','Coinbase','Binance','Kraken','Bybit','Bitpanda','Bitstamp','Crypto.com','OKX','Ledger','Trezor','MetaMask'];let ch=false;
  for(const t of data.txs){if(t.acct)continue;const k=known.find(n=>n.toLowerCase()===(t.note||'').trim().toLowerCase());if(k){t.acct=k;t.note='';t.mod=Date.now();ch=true}}
  if(ch)saveData();
}
function portfolio(){
  const coins=coinIds().map(computeCoin).filter(c=>!c.txs||c.txs.some(t=>txTime(t)<=Date.now()));
  const open=coins.filter(c=>c.qty>1e-12),closed=coins.filter(c=>c.qty<=1e-12);
  let value=0,cost=0,ch=0,missing=false,realized=0,chMissing=false;const stale=open.filter(c=>c.quote.status==='stale');
  for(const c of coins){realized+=c.realized}
  for(const c of open){cost+=c.cost;if(c.value==null){missing=true;continue}value+=c.value;if(Number.isFinite(c.ch24)&&c.ch24>-100)ch+=c.value-c.value/(1+c.ch24/100);else chMissing=true}
  const incomplete=coins.some(c=>c.incomplete);const unreal=missing||incomplete?null:value-cost;
  const hasCash=hasCashTx();let cash=0,dep=0;
  if(hasCash){const now=Date.now();({cash,dep}=globalThis.CptFinancialCash.cashAt(TX(),{at:now,txTime,effect:fixedCashEffect(now),convert:K}));}
  const total=value+cash,ret=missing||incomplete?null:total-dep;
  return{open,closed,value,cost,unreal,unrealPct:!missing&&!incomplete&&cost>0?unreal/cost*100:null,ch24:missing||incomplete||stale.length||chMissing?null:ch,ch24Pct:!missing&&!incomplete&&!stale.length&&!chMissing&&value-ch>0?ch/(value-ch)*100:null,realized,missing,stale,incomplete,
    hasCash,cash,dep,total,ret,retPct:!missing&&!incomplete&&dep>0?ret/dep*100:null};
}

/* ---------- koersen ---------- */
// Alle CoinGecko-verzoeken gaan via één wachtrij (max. 2 tegelijk). Bij een weigering (429, of een
// geblokkeerd antwoord zonder CORS-header) wacht de app en probeert het automatisch opnieuw.
let cgActive=0;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
// fetch met tijdslimiet: bij slecht of geen netwerk krijg je binnen enkele seconden een melding in plaats van na een minuut
function fetchT(url,opt={},ms=12000){const c=new AbortController(),t=setTimeout(()=>c.abort(),ms);
  return fetch(url,{...opt,signal:c.signal}).catch(e=>{throw new Error(navigator.onLine?'Geen antwoord (verbinding te traag)':'Geen internetverbinding')}).finally(()=>clearTimeout(t))}
// Alle CoinGecko-verzoeken gaan via deze wachtrij: hooguit 2 tegelijk, met een vaste tussenpoos tussen de starts
// en een 'emmer' die zich vanzelf bijvult volgens de limieten van CoinGecko: zonder sleutel 6 verzoeken direct en daarna
// 15 per minuut, met een gratis Demo-sleutel 10 direct en daarna 30 per minuut:
// een paar verzoeken bij het openen gaan direct, een lange reeks wordt rustig gespreid. Bij 'te veel verzoeken' (429)
// pauzeert de hele wachtrij zo lang als CoinGecko vraagt, in plaats van dat elk verzoek los opnieuw probeert.
const mono=()=>performance.now();   // monotone klok voor wachttijden (verandert niet als de systeemtijd verspringt)
let cgTok=6,cgTokAt=mono(),cgPauseUntil=0;
const cgKeyed=()=>!!(data.cfg?.cgKey||'').trim(),cgFast=()=>globalThis.__cgFast===true,   // __cgFast: alleen voor de automatische tests (nep-CoinGecko kent geen limiet)
  cgRate=()=>cgFast()?50:cgKeyed()?0.5:0.25,cgCap=()=>cgFast()?50:cgKeyed()?10:6;   // verzoeken per seconde, emmergrootte
function cgTake(){const now=mono();cgTok=Math.min(cgCap(),cgTok+(now-cgTokAt)/1000*cgRate());cgTokAt=now;
  if(cgTok>=1){cgTok--;return 0}const w=(1-cgTok)/cgRate()*1000;cgTok--;return w}
// low=true: achtergrondwerk (grafieken voor de kolom 4 uur, koersarchief, risico). Dat wacht zolang er gewone
// verzoeken zijn en neemt alleen een verzoek uit de emmer als er een klaarligt. Zo schuift een koersupdate er altijd
// vóór, ook als er al een lange rij achtergrondwerk wacht (3.23.3).
let cgHigh=0;
async function cg(path,low){
  const high=!low;
  if(high)cgHigh++;
  try{return await cg0(path,low)}finally{if(high)cgHigh--}}
async function cgGo(low){   // wacht op een vrije plek (hooguit 2 tegelijk) en op een verzoek uit de emmer
  for(;;){
    const pz=cgPauseUntil-mono();if(pz>0){await sleep(pz);continue}
    const background=typeof low==='function'?low():low;
    if(cgActive>=2||(background&&cgHigh>0)){await sleep(background?400:50);continue}
    if(background){const now=mono();cgTok=Math.min(cgCap(),cgTok+(now-cgTokAt)/1000*cgRate());cgTokAt=now;
      if(cgTok<1){await sleep(Math.min(2000,(1-cgTok)/cgRate()*1000));continue}
      cgTok--;cgActive++;return}
    cgActive++;const w=cgTake();if(w>0)await sleep(w);return}}
async function cg0(path,low){
  const key=(data.cfg?.cgKey||'').trim();
  const url=API+path+(key?(path.includes('?')?'&':'?')+'x_cg_demo_api_key='+encodeURIComponent(key):'');
  for(let i=0;;i++){
    if(!navigator.onLine)throw new Error('Geen internetverbinding');
    await cgGo(low);let r=null;
    try{r=await fetchT(url)}catch(e){if(!navigator.onLine||i>=2)throw new Error(navigator.onLine?'Geen antwoord van CoinGecko (verbinding of te veel verzoeken)':'Geen internetverbinding')}
    finally{cgActive--}
    if(r&&r.status===429){const ra=+r.headers.get('retry-after');cgPauseUntil=Math.max(cgPauseUntil,mono()+(ra>0?Math.min(ra,120)*1000:(i?30000:15000)))}
    if(r&&(r.status!==429||i>=2))return r;
    if(!r)await sleep([4000,10000][i]);
  }
}
const BUSY='CoinGecko is even druk; de app probeert het zo opnieuw';

let priceBusy=false;
async function refreshFx(){   // bitcoinkoers in euro en dollar (alleen nodig als je niet in euro kijkt)
  if(!settings.unit||settings.unit==='EUR'||locked)return;
  try{const r=await cg('/simple/price?ids=bitcoin&vs_currencies=eur,usd&include_24hr_change=true');if(!r.ok)return;const j=await r.json();
    if(j.bitcoin?.eur>0&&j.bitcoin?.usd>0){fx={btcEur:j.bitcoin.eur,btcUsd:j.bitcoin.usd,btcCh24:j.bitcoin.eur_24h_change??null,ts:Date.now()};try{localStorage.setItem('cpt.fx',JSON.stringify(fx))}catch(e){}}}catch(e){}}
async function ensureBtcHist(){   // bitcoinkoersen van vroeger, voor de weergave in bitcoin
  if(settings.unit!=='BTC'||locked)return;const h=data.hist?.bitcoin,first=Math.min(...data.txs.map(txTime).filter(isFinite));
  const have=h?Object.keys(h).length:0;if(have>=300||(have&&first>=Date.now()-have*DAY))return;
  try{await fetchChart('bitcoin','365')}catch(e){}}
// Valuta wisselen vanaf het Overzicht: tik op het valutateken bij de totale waarde
const UNITS=[['EUR','Euro','€'],['USD','Dollar','$'],['BTC','Bitcoin','₿']];
function heroValHTML(v){const u=unitNow(),[,name,sym]=UNITS.find(x=>x[0]===u)||UNITS[0],s=money(v,2),num=s.replace(sym,'').replace(/^[\s\u00a0]+/,'');
  if(settings.privacy)return `<button type="button" class="unit-btn private-unit" data-act="unitmenu" popovertarget="unitMenu" aria-haspopup="menu" aria-label="Bedragen verborgen. Valuta: ${name}. Wijzigen">Bedragen verborgen</button>`;
  return `<button type="button" class="unit-btn" data-act="unitmenu" popovertarget="unitMenu" aria-haspopup="menu" aria-label="Valuta: ${name}. Wijzigen">${sym}<span class="unit-caret" aria-hidden="true">▾</span></button> <span class="m">${num}</span>`}
function unitMenuHTML(){const u=settings.unit||'EUR';
  return `<div id="unitMenu" class="unit-menu" popover role="menu" aria-label="Bedragen tonen in">${UNITS.map(([k,n,sy])=>`<button type="button" role="menuitemradio" aria-checked="${u===k}" data-unit="${k}" class="${u===k?'on':''}"><span class="unit-sym" aria-hidden="true">${sy}</span>${n}</button>`).join('')}</div>`}
const hasPopover=typeof HTMLElement!=='undefined'&&HTMLElement.prototype.hasOwnProperty('popover');
// De knop wordt bij het bewegen over de grafiek opnieuw getekend: zoek hem dus pas op bij het openen
function placeUnitMenu(){const m=$('#unitMenu');if(!m)return;
  m.addEventListener('toggle',e=>{const b=$('#heroVal .unit-btn');if(e.newState!=='open'||!b)return;const r=b.getBoundingClientRect(),w=m.offsetWidth;
    m.style.top=Math.round(r.bottom+6)+'px';m.style.left=Math.round(Math.max(8,Math.min(innerWidth-w-8,r.left+r.width/2-w/2)))+'px';
    (m.querySelector('[aria-checked=true]')||m.querySelector('button'))?.focus()})}
async function setUnit(u,btn){settings.unit=u;saveSettings();updSetNav();document.querySelectorAll('[data-unit]').forEach(b=>b.classList.toggle('on',b.dataset.unit===u));
  if(u!=='EUR'){toast('Koers ophalen…');await refreshFx();if(u==='BTC')await ensureBtcHist();if(!(fx.btcEur>0)){toast('Koers niet beschikbaar; bedragen blijven in euro tot de koers binnen is')}}
  const fromMenu=!!btn?.closest?.('#unitMenu');try{$('#unitMenu')?.hidePopover?.()}catch(e){}
  render();if(fromMenu)$('.unit-btn')?.focus();toast(u==='EUR'?'Bedragen in euro':u==='USD'?'Bedragen in dollar':'Bedragen in bitcoin')}
async function refreshPrices(force){
  if(locked||transactionIntegrityError())return;
  const ids=priceIds();if(locked||priceBusy)return;if(!ids.length){checkAlerts();return;}const owner=data;
  priceBusy=true;cgState={s:'busy',msg:''};updBadges();
  try{
    const r=await cg(`/coins/markets?vs_currency=${CUR}&ids=${encodeURIComponent(ids.join(','))}&per_page=250&price_change_percentage=1h,24h,7d,30d,1y`);
    if(!r.ok)throw new Error(r.status===429?BUSY:r.status===401?'CoinGecko-sleutel ongeldig':'Koersen ophalen mislukt ('+r.status+')');
    const arr=await r.json();if(locked||data!==owner)return;
    // koers + marktinformatie (zelfde aanvraag, dus geen extra verzoeken)
    const received=new Set(),requested=new Set(ids);
    for(const c of arr){if(!requested.has(c.id)||!Number.isFinite(c.current_price)||c.current_price<=0)continue;received.add(c.id);prices[c.id]={price:c.current_price,sourceTs:Date.parse(c.last_updated)||null,ch24:c.price_change_percentage_24h,image:c.image,ts:Date.now(),
      m:{ch1h:c.price_change_percentage_1h_in_currency,ch7:c.price_change_percentage_7d_in_currency,ch30:c.price_change_percentage_30d_in_currency,ch1y:c.price_change_percentage_1y_in_currency,cap:c.market_cap,rank:c.market_cap_rank,vol:c.total_volume,
         hi:c.high_24h,lo:c.low_24h,ath:c.ath,athPct:c.ath_change_percentage,athDate:c.ath_date,atl:c.atl,atlDate:c.atl_date,circ:c.circulating_supply,max:c.max_supply}}}
    for(const id of ids)if(!received.has(id)&&prices[id])prices[id]={...prices[id],unavailable:true};
    cgState={s:received.size===ids.length?'ok':'err',msg:received.size===ids.length?'':'Niet alle koersen beschikbaar'};capturePendingWatchReferences(Date.now(),received);savePrices();checkAlerts();await refreshFx();render();saveVisit();
  }catch(e){cgState={s:'err',msg:e.message||'Geen verbinding'};updBadges();if(force)toast(e.message||'Geen verbinding')}
  finally{priceBusy=false}
}
/* ---------- marktsentiment: angst- en hebzuchtmeter van alternative.me (W24, D41) ---------- */
// Publieke gegevens (geen account, geen sleutel). Eén verzoek per uur; mislukt het, dan na 10 minuten opnieuw.
const FNG_URL='https://api.alternative.me/fng/?limit=8',LS_FNG='cpt.fng';
const FNG_NL={'Extreme Fear':'Extreme angst','Fear':'Angst','Neutral':'Neutraal','Greed':'Hebzucht','Extreme Greed':'Extreme hebzucht'};
let fng=load(LS_FNG,{ts:0,pts:[]}),fngBusy=false,fngTried=-1e9;
const fngOn=()=>settings.fng!==false;
const fngLabel=p=>FNG_NL[p[2]]||(p[1]<25?'Extreme angst':p[1]<47?'Angst':p[1]<55?'Neutraal':p[1]<76?'Hebzucht':'Extreme hebzucht');
async function refreshFng(){
  if(!fngOn()||locked||fngBusy||!navigator.onLine)return;
  if(Date.now()-fng.ts<3600e3&&fng.pts.length)return;
  if(mono()-fngTried<10*60e3)return;
  fngBusy=true;fngTried=mono();
  try{const r=await fetchT(FNG_URL);if(!r.ok)return;const j=await r.json();
    const pts=(Array.isArray(j?.data)?j.data:[]).map(d=>[+d.timestamp*1000,Math.round(+d.value),String(d.value_classification||'')])
      .filter(p=>isFinite(p[0])&&p[0]>0&&isFinite(p[1])&&p[1]>=0&&p[1]<=100).sort((a,b)=>b[0]-a[0]);
    if(!pts.length)return;
    fng={ts:Date.now(),pts};try{localStorage.setItem(LS_FNG,JSON.stringify(fng))}catch(e){}
    const el=$('#fngCard');if(el)el.outerHTML=fngCard();else if($('.home-grid'))render();
  }catch(e){}finally{fngBusy=false}}
function fngCard(){
  if(!fngOn()||!fng.pts.length)return '';
  const now=fng.pts[0],t0=now[0],near=d=>fng.pts.find(p=>Math.abs(p[0]-(t0-d*DAY))<12*3600e3);
  const dt=t=>new Date(t).toLocaleDateString('nl-NL',{day:'numeric',month:'short'});
  const arrow=p=>{const d=now[1]-p[1];return d?` <span class="label">(nu ${d>0?'+':'−'}${Math.abs(d)})</span>`:''};
  const hist=[['Gisteren',near(1)],['Vorige week',near(7)]].filter(x=>x[1]);
  return `<section class="card fng" id="fngCard" aria-labelledby="fngH"><div class="fng-h"><h2 class="h3" id="fngH">Marktsentiment</h2><span class="label">${Date.now()-t0>2*DAY?'stand van ':''}${dt(t0)}</span></div>
  <p class="fng-now"><b class="fng-v">${now[1]}</b> <span><b>${fngLabel(now)}</b><span class="label">op een schaal van 0 (angst) tot 100 (hebzucht)</span></span></p>
  <div class="fng-bar" role="meter" aria-label="Marktsentiment" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.max(0,Math.min(100,now[1]))}" aria-valuetext="${esc(now[1]+' van 100: '+fngLabel(now))}"><i style="left:${Math.max(0,Math.min(100,now[1]))}%"></i></div>
  ${hist.length?`<dl class="fng-hist">${hist.map(([l,p])=>`<div><dt class="label">${l}</dt><dd>${p[1]} · ${fngLabel(p)}${arrow(p)}</dd></div>`).join('')}</dl>`:''}
  <p class="hint fng-src">Stemming in de cryptomarkt volgens <a href="https://alternative.me/crypto/fear-and-greed-index/" target="_blank" rel="noopener noreferrer">alternative.me</a>. Geen voorspelling.</p></section>`}
/* ---------- W25: publieke wereldmarkt ---------- */
const LS_GLOBAL_MARKET='cpt.global-market',MARKET_TTL=3600e3;
let globalMarket=load(LS_GLOBAL_MARKET,{pts:[],received:0}),globalMarketBusy=false,globalMarketTried=-1e9;
function validGlobalPoint(p,now=Date.now()){
  return !!p&&Number.isFinite(p.ts)&&p.ts>0&&p.ts<=now&&Number.isFinite(p.cap)&&p.cap>0&&Number.isFinite(p.btc)&&p.btc>=0&&p.btc<=100&&(p.change===null||Number.isFinite(p.change)&&p.change>=-100);
}
function parseGlobalMarket(j,now=Date.now()){
  const d=j?.data;if(!d)return null;
  const p={ts:Number.isFinite(d.updated_at)?d.updated_at*1000:null,cap:d.total_market_cap?.eur,btc:d.market_cap_percentage?.btc,change:Number.isFinite(d.market_cap_change_percentage_24h_usd)&&d.market_cap_change_percentage_24h_usd>=-100?d.market_cap_change_percentage_24h_usd:null};
  return validGlobalPoint(p,now)?p:null;
}
function globalMarketPoints(now=Date.now()){
  return (Array.isArray(globalMarket?.pts)?globalMarket.pts:[]).filter(p=>validGlobalPoint(p,now)).sort((a,b)=>b.ts-a.ts);
}
function dominanceChange(pts){
  if(!pts.length)return null;
  const current=pts[0],target=current.ts-DAY;
  const prior=pts.slice(1).filter(p=>Math.abs(p.ts-target)<=MARKET_TTL/2).sort((a,b)=>Math.abs(a.ts-target)-Math.abs(b.ts-target)||b.ts-a.ts)[0];
  return prior?{value:current.btc-prior.btc,hours:(current.ts-prior.ts)/3600e3}:null;
}
function globalMarketOn(){return !homeBlocks().find(x=>x.k==='global')?.hide}
async function refreshGlobalMarket(){
  if(locked||!globalMarketOn()||globalMarketBusy||!navigator.onLine||document.hidden)return;
  if(mono()-globalMarketTried<MARKET_TTL||(Number.isFinite(globalMarket.received)&&globalMarket.received<=Date.now()&&Date.now()-globalMarket.received<MARKET_TTL))return;
  globalMarketBusy=true;globalMarketTried=mono();const owner=data;
  try{
    const r=await cg('/global',true);if(!r.ok)return;const j=await r.json();if(locked||owner!==data)return;
    const now=Date.now(),point=parseGlobalMarket(j,now);if(!point)return;
    const old=globalMarketPoints(now);if(old.length&&point.ts<old[0].ts)return;
    globalMarket={received:now,pts:[point,...old.filter(p=>p.ts!==point.ts&&p.ts>=now-3*DAY)].slice(0,96)};
    try{localStorage.setItem(LS_GLOBAL_MARKET,JSON.stringify(globalMarket))}catch(e){}
    const el=$('#globalMarketCard');if(el&&globalMarketOn())el.outerHTML=globalMarketCard();
  }catch(e){}finally{globalMarketBusy=false}
}
function globalMarketCard(){
  const pts=globalMarketPoints(),p=pts[0],delta=dominanceChange(pts),stale=p&&(!navigator.onLine||Date.now()-p.ts>=2*MARKET_TTL);
  const number=v=>v.toLocaleString('nl-NL',{minimumFractionDigits:2,maximumFractionDigits:2});
  const body=p?`<div class="kv"><div><span class="label">Totale marktwaarde (EUR)</span><b class="m">${inEUR(()=>bigEur(p.cap))}</b></div><div><span class="label">Marktverandering 24 uur (USD)</span><b class="m ${cls(p.change)}">${pct(p.change)}</b></div><div><span class="label">Bitcoin-dominantie</span><b class="m">${number(p.btc)}%</b></div><div><span class="label">Dominantieverschil ≈ 24 uur</span><b class="m ${cls(delta?.value)}">${delta?(delta.value>0?'+':delta.value<0?'−':'')+number(Math.abs(delta.value))+' pp':'–'}</b></div></div><p class="hint">${stale?'Laatst bekende stand: ':'Meetmoment: '}${esc(fmtTs(p.ts))}.${delta?' Vergelijking over '+number(delta.hours)+' uur.':' Nog geen vergelijkbare dominantiemeting.'}</p>`:'<p class="hint">Marktgegevens nog niet beschikbaar.</p>';
  return `<section class="card global-market" id="globalMarketCard" aria-labelledby="globalMarketH"><h2 class="h3" id="globalMarketH">Totale cryptomarkt</h2>${body}<p class="hint">Bron: <a href="https://www.coingecko.com/" target="_blank" rel="noopener noreferrer">CoinGecko</a>. Marktverandering is door CoinGecko in USD berekend; marktwaarde in EUR.</p></section>`;
}
async function fetchPrice(id){
  const owner=data;if(locked)return null;
  try{const r=await cg(`/simple/price?ids=${encodeURIComponent(id)}&vs_currencies=${CUR}&include_24hr_change=true`);const j=await r.json();if(locked||data!==owner)return null;if(r.ok&&Number.isFinite(j[id]?.[CUR])&&j[id][CUR]>0){prices[id]=Object.assign(prices[id]||{},{price:j[id][CUR],ch24:j[id][CUR+'_24h_change'],ts:Date.now(),sourceTs:null,unavailable:false});capturePendingWatchReferences(Date.now(),new Set([id]));savePrices();return j[id][CUR]}}catch(e){}
  return null;
}
// Koersgeschiedenis wordt bewaard (versleuteld als de app-vergrendeling aan staat) en pas opnieuw
// opgehaald als hij verouderd is: 24U na 5 min, 1W na 15 min, 1M na 1 uur, langer na 6 uur.
let chartCache=lockCfg?{}:load(LS_CHARTS,{});
// Hoe lang een opgehaalde grafiek vers blijft (korter bij korte periodes, waar de laatste koersen er meer toe doen)
const chartTtl=d=>+d<=1?5*6e4:+d<=7?30*6e4:+d<=30?3*3600e3:12*3600e3;
function thin(pts,max=500){
  const step=Math.max(1,Math.ceil(pts.length/max)),out=[];
  for(let i=0;i<pts.length;i+=step)out.push(pts[i]);
  if(pts.length&&out[out.length-1]!==pts[pts.length-1])out.push(pts[pts.length-1]);
  return out.map(([t,v])=>[Math.round(t/6e4)*6e4,+(+v).toPrecision(7)]);
}
let chartSaveT=null;
function saveCharts(){clearTimeout(chartSaveT);chartSaveT=setTimeout(()=>{
  const now=Date.now();let pruned=false;for(const k in chartCache)if(now-chartCache[k].ts>7*864e5){delete chartCache[k];pruned=true}if(pruned)invalidateEstPts();
  try{
    if(coreMode){coreRuntime?.saveChartCache(structuredClone(chartCache)).catch(e=>setSync('err',e.message||'Grafiekcache opslaan in Core mislukt'));return}
    if(lockCfg){if(!DEK)return;const k=DEK,snap=enc.encode(JSON.stringify(chartCache));
      vaultQ=vaultQ.then(()=>aesEnc(k,snap)).then(o=>localStorage.setItem(LS_VCHARTS,JSON.stringify(o))).catch(()=>{})}
    else localStorage.setItem(LS_CHARTS,JSON.stringify(chartCache));
  }catch(e){/* opslag vol: cache blijft alleen in het geheugen */}
},1500)}
// Eigen koersarchief: per munt één koers per dag (zo dicht mogelijk bij 00:00 UTC), voorgoed bewaard
// in data.hist en dus ook versleuteld gesynchroniseerd. Zo reikt 'Max' na verloop van tijd verder dan
// de 365 dagen die de gratis CoinGecko-API teruggeeft.
const DAY=864e5;
let histT=null;
function histDirty(){clearTimeout(histT);histT=setTimeout(()=>{if(!locked)saveData(true,false)},3000)}
// Eerder dagpunt wint; bij gelijke tijdstippen wint de laagste koers als vaste tie-break.
// De tie-break is geen oordeel over de werkelijke marktkoers.
function preferHistoryPoint(candidate,current){
  const valid=p=>Array.isArray(p)&&p.length===2&&Number.isFinite(p[0])&&p[0]>=0&&Number.isFinite(p[1])&&p[1]>0;
  if(!valid(candidate))return valid(current)?current:null;
  if(!valid(current))return candidate;
  return candidate[0]<current[0]||(candidate[0]===current[0]&&candidate[1]<current[1])?candidate:current;
}
function addHist(id,pts){
  if(!pts?.length)return;
  const h=((data.hist||(data.hist={}))[id])||(data.hist[id]={});let ch=false;
  for(const [t,v] of pts){
    if(!Number.isFinite(t)||t<0||!Number.isFinite(v)||v<=0)continue;
    const d=Math.floor(t/DAY),e=h[d],p=[Math.round(t/6e4)*6e4,+(+v).toPrecision(7)];
    if(preferHistoryPoint(p,e)===p){h[d]=p;ch=true}
  }
  if(ch){invalidateEstPts();histDirty()}
}
function withHist(id,pts){   // archiefpunten toevoegen vóór het begin van de opgehaalde reeks
  const h=data.hist?.[id];if(!h)return pts;
  const start=pts.length?pts[0][0]:Infinity;
  const old=Object.values(h).filter(e=>e[0]<start-36e5).sort((a,b)=>a[0]-b[0]);
  return old.length?[...old,...pts]:pts;
}
async function collectHistory(){
  if(locked||transactionIntegrityError())return;
  if(locked)return;
  const today=Math.floor(Date.now()/DAY);
  for(const id of coinIds()){
    const h=data.hist?.[id]||{},days=Object.keys(h).map(Number),n=days.length,last=n?Math.max(...days):-1;
    // Verkochte munt: alleen aanvullen tot de dag van de laatste transactie, daarna is de koers niet meer nodig
    const st=coinStates(id),end=st.length&&st[st.length-1][1]<=1e-12?Math.floor(st[st.length-1][0]/DAY):today-1;
    if(n>=300&&last>=end)continue;   // archief is al bij: geen verzoek
    // eerste keer een heel jaar, daarna alleen de dagen sinds de laatste keer (hooguit een maand); op de achtergrond
    const gap=today-last;
    try{await fetchChart(id,n<300?'365':gap<=2?'2':gap<=7?'7':'30',true)}catch(e){}
  }
}
const chartInflight={};   // dezelfde grafiek die tegelijk op twee plekken nodig is, maar één keer ophalen
function fetchChart(id,days,low){const key=id+'|'+days,c=chartCache[key];
  if(c&&Date.now()-c.ts<chartTtl(days))return Promise.resolve(c.pts);
  const existing=chartInflight[key];
  if(existing){
    if(!low&&existing.low){existing.low=false;cgHigh++;return existing.promise.finally(()=>{cgHigh--})}
    return existing.promise;
  }
  const entry={low:!!low,promise:null};chartInflight[key]=entry;
  entry.promise=fetchChart0(id,days,low?()=>entry.low:false).finally(()=>{delete chartInflight[key]});
  return entry.promise}
async function fetchChart0(id,days,low){
  const key=id+'|'+days,c=chartCache[key],owner=data,cacheOwner=chartCache;
  try{
    let r=await cg(`/coins/${encodeURIComponent(id)}/market_chart?vs_currency=${CUR}&days=${days}`,low);
    if(!r.ok&&r.status!==429&&days==='max')r=await cg(`/coins/${encodeURIComponent(id)}/market_chart?vs_currency=${CUR}&days=365`,low);
    if(!r.ok)throw new Error(r.status===429?BUSY:r.status===401?'CoinGecko-sleutel ongeldig':'Grafiek niet beschikbaar');
    const j=await r.json(),points=(Array.isArray(j.prices)?j.prices:[]).filter(p=>Array.isArray(p)&&Number.isFinite(p[0])&&p[0]>=0&&p[0]<=Date.now()&&Number.isFinite(p[1])&&p[1]>0).sort((a,b)=>a[0]-b[0]);
    if(!points.length)throw new Error('Geen koersdata');
    if(locked||data!==owner||chartCache!==cacheOwner)throw new Error('Actieve administratie gewijzigd');
    addHist(id,points);chartCache[key]={ts:Date.now(),pts:thin(points)};invalidateEstPts();saveCharts();return chartCache[key].pts;
  }catch(e){if(!locked&&data===owner&&chartCache===cacheOwner&&c)return c.pts;throw e}   // bij een fout: laatst bekende grafiek tonen
}

/* ---------- weergave ---------- */
// Na het opnieuw opbouwen van het scherm de toetsenbordfocus terugzetten op hetzelfde element
function focusKey(e){if(!e||e===document.body)return null;if(e.id)return '#'+CSS.escape(e.id);
  if(e.matches?.('summary')){const p=e.parentElement;for(const k of ['financeHelp','repDetail'])if(p?.dataset[k]!=null)return `[data-${k==='financeHelp'?'finance-help':'rep-detail'}="${CSS.escape(p.dataset[k])}"]>summary`}
  if(e.dataset?.act==='ctbnav')return `[data-act="ctbnav"][data-d="${CSS.escape(e.dataset.d)}"]`;
  if(e.dataset?.act==='pview')return `[data-act="pview"][data-v="${CSS.escape(e.dataset.v)}"]`;
  for(const k of ['setsec','act','sort','wsort','prange','range','tf','rp','theme','cal','type'])if(e.dataset?.[k]!=null)return `[data-${k}="${CSS.escape(e.dataset[k])}"]`;
  if(e.getAttribute?.('href'))return `a[href="${CSS.escape(e.getAttribute('href'))}"]`;
  const row=e.closest?.('[data-tx],[data-coin],[data-goal]');if(row){const k=row.dataset.tx!=null?'tx':row.dataset.coin!=null?'coin':'goal';return `[data-${k}="${CSS.escape(row.dataset[k])}"] .rowlink`}
  return null}
function keepFocus(fn){const k=focusKey(document.activeElement);fn();if(k&&(document.activeElement===document.body||!document.activeElement)){const el=[...document.querySelectorAll(k)].find(x=>x.getClientRects().length);if(el)el.focus({preventScroll:true})}}
function render(){if($('#core-gate')||$('#core-bootstrap-error'))return;keepFocus(()=>inUnit(renderInner));fitTables();setTimeout(markScrollers,0)}
// Een beschadigde administratie blijft intact; geen financiële schermen of automatische mutaties.
function transactionIntegrityError(d=data){
  if(!Array.isArray(d?.txs))return 'Transactielijst ontbreekt of is ongeldig.';
  const ids=new Set();
  for(let i=0;i<d.txs.length;i++){
    const t=d.txs[i],err=backupTransactionError(t);
    if(err)return 'Transactie '+(i+1)+' · '+err;
    if(ids.has(t.id))return 'Dubbel transactie-ID op positie '+(i+1);
    ids.add(t.id);
  }
  return null;
}
function renderIntegrityRecovery(err){
  closeSheet();closeZoom();
  $('#topbar').textContent='Cryptotracker · Gegevenscontrole';
  $('#view').innerHTML='<section class="card" role="alert" id="integrity-recovery"><h2 class="h3">Administratie vereist herstel</h2><p>'+esc(err)+'</p><p>Financiële schermen zijn geblokkeerd. De oorspronkelijke gegevens zijn niet verwijderd of aangepast. Bewaar een kopie voordat je herstel uitvoert.</p><button type="button" class="btn sec" data-act="integrityexport">Herstelkopie exporteren</button><button type="button" class="btn sec" data-act="reload">Opnieuw laden</button>'+(coreMode||lockCfg?'<button type="button" class="btn sec" data-act="lock">Vergrendelen</button>':'')+'</section>';
  lastView=null;
}
function exportIntegrityCopy(){
  if(!confirmPlainExport('Herstelkopie (mogelijk inclusief CoinGecko-sleutel)'))return;
  download('crypto-portfolio-herstel-'+new Date().toISOString().slice(0,10)+'.json',new Blob([JSON.stringify({app:'crypto-portfolio',...data},null,2)],{type:'application/json'}),'application/json');
}
function renderInner(){
  applyDensity();
  if(locked)return renderLock();
  const integrityError=transactionIntegrityError();if(integrityError)return renderIntegrityRecovery(integrityError);
  document.body.classList.toggle('private',!!settings.privacy);
  const m=location.hash.match(/^#coin\/(.+)$/);
  const cid=m&&(TX().some(t=>t.coinId===decodeURIComponent(m[1]))||isWatched(decodeURIComponent(m[1])))?decodeURIComponent(m[1]):null;
  fixOldHash();
  const isTx=location.hash==='#transacties',isRep=/^#analyse(\/|$)/.test(location.hash),isSet=location.hash==='#instellingen';
  const bar=()=>{if(multiPf())$('#view').insertAdjacentHTML('afterbegin',pfBarHTML())};
  document.body.classList.toggle('on-set',isSet);
  if(isSet){
    // Instellingen alleen opnieuw opbouwen als het moet (openSettings), anders zou een koersupdate half ingevulde velden wissen
    if(lastView==='set'&&$('#setView'))$('#topbar').innerHTML=setTopbarHTML();else renderSettings();
    lastView='set';
  }
  else if(isRep){inEUR(renderReports);bar();lastView='rep'}
  else if(isTx){
    if(lastView==='tx'&&$('#txOut')){$('#topbar').innerHTML=topbarHTML(null,'Transacties');fillTxs()}  // focus in zoekveld behouden
    else{renderTxs();bar()}
    lastView='tx';
  }else{
    if(cid)renderCoin(cid);else{renderHome();const closing=inEUR(monthlyClosingCard);if(closing)$('#view').insertAdjacentHTML('afterbegin',closing);bar()}
    lastView=cid?'coin':'home';
  }
  syncCoreNav(isSet?'settings':isRep?'reps':isTx?'txs':'home');
  clearTimeout(window._fabR);window._fabR=setTimeout(()=>{const f=$('#btnAdd');if(f)f.classList.toggle('away',fabCovers()||(f.classList.contains('away')&&scrollY>60))},150);
}
let lastView=null;
// Navigatie: js/core/nav.js van PWA-Core (D67), aangemaakt in js/bootstrap.js als window.coreNav.
// De app bepaalt via de hash-route welk scherm actief is; syncCoreNav() zet de navigatie daarop.
const NAV_HASH={home:'#',txs:'#transacties',reps:'#analyse'};
function syncCoreNav(id){
  const n=window.coreNav;if(!n)return;
  if(id==='settings'){if(n.current!=='settings')n.showSettings();return}
  n.hideSettings();
  if(n.screen!==id){window.__navSync=true;try{n.select(id)}finally{window.__navSync=false}}
}
const eyeBtn=()=>`<button type="button" class="icon-btn" data-act="privacy" aria-label="Bedragen verbergen" aria-pressed="${!!settings.privacy}">${settings.privacy?ICONS.eyeOff:ICONS.eye}</button>`;
const lockBtn=()=>coreMode||lockCfg?`<button type="button" class="icon-btn header-lock" data-act="lock" aria-label="Nu vergrendelen" title="Nu vergrendelen">${ICONS.lock}</button>`:'';
// Knoppen rechtsboven (laptop en iPad). Op de laptop staat + Transactie in de zijbalk (D47); op de telefoon staan ze in .m-top.
const deskActHTML=()=>`<div class="tb-act">${syncBadge()}${eyeBtn()}${lockBtn()}<button type="button" class="btn-add" data-act="add">${ICONS.plus} Transactie</button></div>`;
function headerSyncHTML(){
  if(!locked&&transactionIntegrityError())return '';
  let state='off',label='Synchronisatie uitgeschakeld';
  if(coreMode){const s=coreSyncStatus();state=s.state;label=s.label}
  else if(syncState.s==='busy'){state='busy';label='Synchroniseren…'}
  else if(syncState.s==='err'){state='err';label='Synchronisatie mislukt'}
  else if(settings.gh?.token&&settings.gh?.repo&&settings.gh?.pass&&settings.lastGh){state='ok';label='Gesynchroniseerd'}
  else if(settings.gh?.token&&settings.gh?.repo&&settings.gh?.pass){state='off';label='Nog niet gesynchroniseerd'}
  const market=coinIds().length?(cgState.s==='busy'?'Koersen ophalen…':cgState.s==='err'?'Koersen ophalen mislukt':lastCgTs()?('Koersen bijgewerkt '+fmtTs(lastCgTs())):'Koersen nog niet opgehaald'):'';
  const title=[label,market].filter(Boolean).join(' · ');
  const ds={ok:'ok',busy:'syncing',err:'error'}[state]||'off';
  return `<button type="button" class="icon-btn sync-btn header-sync" data-act="syncinfo" data-state="${ds}" aria-label="${esc(label)}" title="${esc(title)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 18h10a4 4 0 0 0 .6-7.96A6 6 0 0 0 6.1 9.1 4.5 4.5 0 0 0 7 18Z"/></svg><span class="sync-dot"></span></button>`;
}
function topbarHTML(c,pageTitle,settingsPage=false){
  const eye=eyeBtn(),lockB=lockBtn();
  const screen=c?`${esc(c.meta.name)} · ${esc((c.meta.symbol||'').toUpperCase())}`:(pageTitle||'Overzicht');
  const version=appVerHTML();
  const add=settingsPage?'':`<button type="button" class="btn-add header-add" data-act="add">${ICONS.plus} Transactie</button>`;
  return `<div class="app-header-inner">
    <div class="app-brand"><img src="icon-192.png" alt="" class="app-brand-icon" width="36" height="36"><span class="app-brand-text"><span class="app-title">Crypto Portfolio</span><span class="app-brand-version">${version}</span></span></div>
    <h1 class="app-screen-title">${screen}</h1>
    <div class="header-actions">${headerSyncHTML()}${lockB}${eye}${add}</div>
  </div>`;
}
/* ---------- transactie-overzicht ---------- */
let txf={q:'',type:'all',coin:'all',year:'all',acct:'all'};
function renderTxs(){
  $('#topbar').innerHTML=topbarHTML(null,'Transacties');
  if(!TX().length){$('#view').innerHTML=`<div class="empty"><b>Nog geen transacties</b>Tik op + om je eerste aankoop toe te voegen.</div>`;return}
  const coins=coinIds().map(computeCoin).sort((a,b)=>(a.meta.name||'').localeCompare(b.meta.name||''));
  const years=[...new Set(TX().map(t=>t.date.slice(0,4)))].sort().reverse();
  if(txf.coin!=='all'&&!coins.some(c=>c.coinId===txf.coin))txf.coin='all';
  if(txf.year!=='all'&&!years.includes(txf.year))txf.year='all';
  const accts=accounts();if(txf.acct!=='all'&&!accts.includes(txf.acct))txf.acct='all';
  $('#view').innerHTML=`${btcHistoryNotice()}<div class="txp${txOpen?' open':''}"><div class="tx-actions"><button type="button" class="link" data-act="csvfiltered">Exporteren (CSV)</button></div><div class="filters">
    <label class="sr-only" for="tf_q">Zoek op munt of notitie</label><input id="tf_q" type="search" enterkeyhint="search" placeholder="Zoek op munt of notitie" value="${esc(txf.q)}" autocomplete="off">
    <button type="button" class="filt-btn" data-act="txfilt" aria-expanded="${txOpen}" aria-controls="txMore">Filter<span class="filt-n" id="filtN"></span></button><button type="button" class="link tx-reset" data-act="txreset" id="txReset" hidden>Filters wissen</button>
    <div class="tx-more" id="txMore"><fieldset class="seg"><legend class="sr-only">Soort transactie</legend>${[['all','Alle'],['buy','Koop'],['sell','Verkoop'],...(TX().some(t=>isCash(t.type))?[['cash','Cash']]:[]),...(data.txs.some(t=>isOther(t.type))?[['other','Overig']]:[])].map(([v,l])=>`<button type="button" data-tf="${v}" class="${v} ${txf.type===v?'on':''}">${l}</button>`).join('')}</fieldset>
    <label class="sr-only" for="tf_coin">Munt</label><select id="tf_coin"><option value="all">Alle munten</option>${coins.map(c=>`<option value="${esc(c.coinId)}"${txf.coin===c.coinId?' selected':''}>${esc(c.meta.name)}</option>`).join('')}</select>
    <label class="sr-only" for="tf_year">Jaar</label><select id="tf_year"><option value="all">Alle jaren</option>${years.map(y=>`<option${txf.year===y?' selected':''}>${y}</option>`).join('')}</select>
    ${accts.length?`<label class="sr-only" for="tf_acct">Broker of wallet</label><select id="tf_acct"><option value="all">Alle brokers/wallets</option>${accts.map(a=>`<option${txf.acct===a?' selected':''}>${esc(a)}</option>`).join('')}</select>`:''}</div>
  </div><div id="txOut"></div></div>`;
  if($('#tf_acct'))$('#tf_acct').onchange=e=>{txf.acct=e.target.value;txLimit=100;fillTxs()};
  $('#tf_q').oninput=e=>{txf.q=e.target.value;txLimit=100;fillTxs()};
  $('#tf_coin').onchange=e=>{txf.coin=e.target.value;txLimit=100;fillTxs()};
  $('#tf_year').onchange=e=>{txf.year=e.target.value;txLimit=100;fillTxs()};
  fillTxs();
}
function txWhat(t,sym){   // korte omschrijving: aantal @ koers / ontvangen / van → naar
  const q=`<span class="m">${qtyf(t.qty)}</span> ${sym}`;
  if(t.type==='receive')return `${q} <span class="sym">ontvangen</span>`;
  if(t.type==='transfer')return `${q} <span class="sym">${esc(t.acct||'?')} → ${esc(t.to||'?')}</span>`;
  return `${q} <span class="sym">@ ${priceH(atT(t.price,t))}</span>`;
}
const feeTxt=(t,sym)=>t.type==='transfer'?(t.feeQty?`${qtyf(t.feeQty)}${sym?' '+sym:''}`:'–'):(t.fee?money(atT(t.fee,t),2):'–');
function txOutcome(t,c){
  if(txTime(t)>Date.now()||!c)return{};
  if(isIn(t)){const l=c.lotMap[t.id];
    if(!l)return{};
    if(l.remaining<=1e-12)return{sold:true};
    if(c.price==null)return{rem:l.remaining};
    return{rem:l.remaining,val:l.remaining*c.price,pl:l.remaining*(c.price-l.unit),pp:l.unit>0?(c.price/l.unit-1)*100:null,partial:l.remaining<t.qty-1e-12}}
  const s=c.sellInfo[t.id]||{};
  if(t.type==='transfer')return{transfer:true,pl:s.pl??null,pp:null};
  return{realized:true,pl:s.pl,pp:s.pct};
}
let txOpen=false;   // telefoon: filters en totalen uitgeklapt
let txLimit=100;   // transacties per keer tonen (sneller bij een lange lijst)
function fillTxs(){inUnit(fillTxsInner)}
function fillTxsInner(){
  const out=$('#txOut');if(!out)return;
  document.querySelectorAll('[data-tf]').forEach(b=>{const active=b.dataset.tf===txf.type;b.classList.toggle('on',active);b.setAttribute('aria-pressed',String(active))});
  const cm={};coinIds().forEach(id=>cm[id]=computeCoin(id));
  const q=txf.q.trim().toLowerCase();
  let list=TX().filter(t=>(txf.type==='all'||t.type===txf.type||(txf.type==='cash'&&isCash(t.type))||(txf.type==='other'&&isOther(t.type)))&&(txf.acct==='all'||t.acct===txf.acct||t.to===txf.acct)&&(txf.coin==='all'||t.coinId===txf.coin)&&(txf.year==='all'||t.date.startsWith(txf.year))
      &&(!q||[t.name,t.symbol,t.note,t.acct,t.to,TYPE_L[t.type],isCash(t.type)?'cash':''].some(x=>(x||'').toLowerCase().includes(q))))
    .sort((a,b)=>b.date.localeCompare(a.date)||(b.created||0)-(a.created||0));
  let bought=0,sold=0,fees=0,real=0,dep=0;const showDep=TX().some(t=>isCash(t.type));
  for(const t of list){if(txTime(t)>Date.now())continue;fees+=atT(t.fee||0,t);if(isCash(t.type)){dep+=atT(t.type==='deposit'?t.amount:-t.amount,t);continue}const tot=atT(txTotal(t),t);if(t.type==='buy')bought+=tot;else if(t.type==='sell')sold+=tot;if(t.type==='sell'||t.type==='transfer'){const o=txOutcome(t,cm[t.coinId]);if(o.pl!=null)real+=o.pl}}
  let sum=`<div class="tx-sum${showDep?'':' odd'}">
    <div class="stat"><div class="label">Transacties</div><div class="val">${list.length}</div></div>
    <div class="stat"><div class="label">Gekocht</div><div class="val m">${money(bought,2)}</div></div>
    <div class="stat"><div class="label">Verkocht</div><div class="val m">${money(sold,2)}</div></div>
    <div class="stat"><div class="label">Betaalde kosten</div><div class="val m">${money(fees,2)}</div></div>
    <div class="stat"><div class="label">Gerealiseerd</div><div class="val m ${cls(real)}">${Math.abs(real)>0.005?signed(real):'–'}</div></div>${showDep?`<div class="stat"><div class="label">Netto gestort</div><div class="val m">${money(dep,2)}</div></div>`:''}</div>`;
  const nf=['type','coin','year','acct'].filter(k=>txf[k]!=='all').length,fn=$('#filtN');if(fn)fn.textContent=nf?` (${nf})`:'';const reset=$('#txReset');if(reset)reset.hidden=!(nf||q);
  // telefoon: één regel met het belangrijkste; de zes totalen staan onder Filter
  const brief=`<p class="tx-brief"><span>${list.length} ${list.length===1?'transactie':'transacties'}</span>${Math.abs(real)>0.005?` · gerealiseerd <span class="m ${cls(real)}">${signed(real)}</span>`:''}</p>`;
  sum=brief+sum;
  if(!list.length){out.innerHTML=sum+'<div class="empty-card card">Geen transacties gevonden</div>';return}
  const all=list.length;list=list.slice(0,txLimit);
  let mob='',cur='',items='';
  const flush=()=>{if(items)mob+=`<div class="month-h">${cur}</div><ul class="list">${items}</ul>`;items=''};
  for(const t of list){
    const o=txOutcome(t,cm[t.coinId]),sym=esc((t.symbol||'').toUpperCase()),d=new Date(t.date);
    const mk=isNaN(d)?'':d.toLocaleDateString('nl-NL',{month:'long',year:'numeric'});
    if(mk!==cur){flush();cur=mk}
    if(isCash(t.type)){const sg=t.type==='deposit'?1:-1;
      items+=`<li class="row" data-tx="${esc(t.id)}"><div class="coin-ph cash-ic">€</div>
      <div class="grow"><div class="name"><button type="button" class="rowlink">Cash<span class="sr-only"> – transactie bewerken</span></button> <span class="tx-type ${esc(t.type)}">${TYPE_L[t.type]}</span>${txTime(t)>Date.now()?'<span class="note-xs label"> · Toekomstig</span>':''}</div>
      <div class="meta">${isNaN(d)?esc(t.date):tm(d,d.toLocaleDateString('nl-NL',{day:'numeric',month:'short'}))}${t.acct?' · '+esc(t.acct):''}${t.note?' · '+esc(t.note):''}</div></div>
      <div class="right"><div class="v m ${sg>0?'up':''}">${sg>0?'+':'−'}${money(atT(t.amount,t),2)}</div>${t.fee?`<div class="note-xs label">kosten <span class="m">${money(atT(t.fee,t),2)}</span></div>`:''}</div></li>`;continue}
    const right=o.sold?'<div class="note-sm label">volledig verkocht</div>':o.pl==null?'':`<div class="chg ${cls(o.pl)}"><span class="m">${signed(o.pl)}</span>${o.pp==null?'':' '+pct(o.pp)}</div>${o.realized?'<div class="note-xs label">gerealiseerd</div>':o.transfer?'<div class="note-xs label">netwerkkosten</div>':''}`;
    items+=`<li class="row" data-tx="${esc(t.id)}">${coinIcon({coinId:t.coinId,symbol:t.symbol,image:t.image})}
      <div class="grow"><div class="name nt"><button type="button" class="rowlink nm">${esc(t.name)}<span class="sr-only"> – transactie bewerken</span></button><span class="tx-type ${esc(t.type)}">${TYPE_L[t.type]}</span>${txTime(t)>Date.now()?'<span class="note-xs label"> · Toekomstig</span>':''}</div>
      <div class="meta">${isNaN(d)?esc(t.date):tm(d,d.toLocaleDateString('nl-NL',{day:'numeric',month:'short'}))}${t.acct&&t.type!=='transfer'?' · '+esc(t.acct):''} · ${txWhat(t,sym)}</div></div>
      <div class="right"><div class="v m">${totalF(t)}</div>${right}</div></li>`;
  }
  flush();
  const tbl=`<div class="tbl-wrap only-d"><table class="tbl"><caption class="sr-only">Transacties</caption><thead><tr><th scope="col" class="l">Datum</th><th scope="col" class="l">Munt</th><th scope="col" class="l">Type</th>${TXH}</tr></thead><tbody>${list.map(t=>{
    if(isCash(t.type))return `<tr data-tx="${esc(t.id)}"><td class="l"><button type="button" class="rowlink">${tm(t.date,new Date(t.date).toLocaleDateString('nl-NL',{day:'numeric',month:'short',year:'numeric'}))}<span class="sr-only"> – transactie bewerken</span></button></td><td class="l"><div class="coin-cell"><div class="ph-sm coin-ph cash-ic">€</div><span>Cash</span></div></td><td class="l"><span class="tx-type ${esc(t.type)}">${TYPE_L[t.type]}</span>${txTime(t)>Date.now()?'<span class="note-xs label"> · Toekomstig</span>':''}</td><td>–</td><td>–</td><td class="m ${t.type==='deposit'?'up':''}">${t.type==='deposit'?'+':'−'}${money(atT(t.amount,t),2)}</td><td class="m">${t.fee?money(atT(t.fee,t),2):'–'}</td><td class="l note-cell">${esc([t.acct,t.note].filter(Boolean).join(' · '))}</td><td>–</td><td>–</td><td>–</td></tr>`;
    const o=txOutcome(t,cm[t.coinId]),sym=esc((t.symbol||'').toUpperCase());
    const val=o.sold?'<span class="label">verkocht</span>':o.realized?'<span class="label">gerealiseerd</span>':o.transfer?'<span class="label">overboeking</span>':o.val!=null?money(o.val,2)+(o.partial?`<div class="note-xs label">nog ${qtyf(o.rem)}</div>`:''):'–';
    return `<tr data-tx="${esc(t.id)}"><td class="l"><button type="button" class="rowlink">${tm(t.date,new Date(t.date).toLocaleDateString('nl-NL',{day:'numeric',month:'short',year:'numeric'}))}<span class="sr-only"> – transactie bewerken</span></button></td><td class="l"><div class="coin-cell" title="${esc(t.name)}">${coinIcon({coinId:t.coinId,symbol:t.symbol,image:t.image},28)}<span>${sym||esc(t.name)}<span class="sr-only"> ${esc(t.name)}</span></span></div></td><td class="l"><span class="tx-type ${esc(t.type)}">${TYPE_L[t.type]}</span>${txTime(t)>Date.now()?'<span class="note-xs label"> · Toekomstig</span>':''}</td><td class="m">${qtyf(t.qty)}</td><td>${isOther(t.type)?'–':priceH(atT(t.price,t))}</td><td class="m">${totalF(t)}</td><td class="m">${feeTxt(t,'')}</td>${noteCell(t)}<td class="m">${val}</td><td class="m ${cls(o.pl)}"><b>${o.pl==null?'–':signed(o.pl)}</b></td><td class="${cls(o.pp)}"><b>${pct(o.pp)}</b></td></tr>`}).join('')}</tbody></table></div>`;
  out.innerHTML=sum+`<div class="only-m">${mob}</div>`+tbl+(all>list.length?`<button type="button" class="mt-14 btn sec" data-act="txmore">Toon meer (${list.length} van ${all})</button>`:'');
}
// Kolomkoppen van de transactietabellen. data-p: past de tabel niet op het scherm, dan verdwijnen eerst de kolommen
// met het hoogste getal (zie fitTables). Zonder data-p blijft een kolom altijd staan.
const TXH='<th scope="col" data-p="3">Aantal</th><th scope="col" data-p="5">Koers</th><th scope="col">Totaal</th><th scope="col" data-p="6">Kosten</th><th scope="col" class="l" data-p="7">Broker · notitie</th><th scope="col" data-p="4">Waarde nu</th><th scope="col">Winst/verlies</th><th scope="col" data-p="2">%</th>';
// Kolommen van de tabel Bezittingen (laptop). Munt staat altijd vooraan; de rest kun je verplaatsen en verbergen.
// De keuze staat in data.cfg.hcols = {order:[…], hide:[…]} en synchroniseert dus mee naar je andere apparaten.
const HCOLS=[
  {k:'qty',p:5,n:'Aantal',td:c=>`<td class="m">${qtyf(c.qty)}</td>`},
  {k:'avg',p:8,n:'Gemiddelde aankoopprijs',h:'<abbr title="Gemiddelde aankoopprijs">Gem. prijs</abbr>',td:c=>`<td class="m">${money(c.avg)}</td>`},
  {k:'price',ws:1,p:4,n:'Koers',td:c=>`<td>${money(c.price)}</td>`},
  {k:'ch1h',ws:1,p:9,n:'1 uur',td:c=>`<td class="${cls(c.ch1h)}">${pct(c.ch1h)}</td>`},
  {k:'ch4h',ws:1,p:11,n:'4 uur',off:true,td:c=>{const v=ch4h(c.coinId);return `<td class="${cls(v)}">${pct(v)}</td>`}},
  {k:'ch24',ws:1,p:3,n:'24 uur',td:c=>`<td class="${cls(c.ch24)}">${pct(c.ch24)}</td>`},
  {k:'ch7',ws:1,p:7,n:'7 dagen',td:c=>`<td class="${cls(c.ch7)}">${pct(c.ch7)}</td>`},
  {k:'ch30',ws:1,p:10,n:'30 dagen',td:c=>`<td class="${cls(c.ch30)}">${pct(c.ch30)}</td>`},
  {k:'ch1y',ws:1,p:12,n:'1 jaar',off:true,td:c=>`<td class="${cls(c.ch1y)}">${pct(c.ch1y)}</td>`},
  {k:'value',n:'Waarde',s:'value',td:c=>`<td class="m"><b>${money(c.value,2)}</b></td>`},
  {k:'cost',p:6,n:'Geïnvesteerd',td:c=>`<td class="m">${money(c.cost,2)}</td>`},
  {k:'plabs',n:'Winst/verlies',s:'plabs',td:c=>`<td class="m ${cls(c.unreal)}"><b>${signed(c.unreal)}</b></td>`},
  {k:'pl',p:2,n:'Winst/verlies %',h:'%',s:'pl',td:c=>`<td class="${cls(c.unreal)}"><b>${pct(c.unrealPct)}</b></td>`},
  {k:'be',p:13,n:'Stijging nodig tot break-even',h:'<abbr title="Stijging nodig tot break-even">Tot break-even</abbr>',off:true,td:c=>{const v=beNeed(c);return `<td>${v==null?'–':pct(v)}</td>`}}];
// Afstand tot break-even (wens W45): hoeveel procent de koers nog moet stijgen tot je quitte speelt; alleen bij verlies.
// Na −50% is dat +100%: waarde × (1 + x) = geïnvesteerd → x = geïnvesteerd / waarde − 1.
function beNeed(c){return c&&c.cost>0&&c.value>0&&c.value<c.cost-1e-9?(c.cost/c.value-1)*100:null}
// alle kolommen in de gekozen volgorde (nieuwe kolommen uit een latere versie komen achteraan), met hide=true/false
// Kolommen met off:true staan standaard uit; 'show' onthoudt welke daarvan je aanzette. Een nieuwe kolom komt op zijn standaardplek (na zijn voorganger).
function holdCols(){const h=data.cfg?.hcols||{},by=Object.fromEntries(HCOLS.map(x=>[x.k,x])),hide=new Set(h.hide||[]),show=new Set(h.show||[]);
  const keys=(h.order||[]).filter(k=>by[k]);
  HCOLS.forEach((x,i)=>{if(keys.includes(x.k))return;let j=-1;for(let p=i-1;p>=0&&j<0;p--)j=keys.indexOf(HCOLS[p].k);keys.splice(j+1,0,x.k)});
  return keys.map(k=>({...by[k],hide:by[k].off?!show.has(k):hide.has(k)}))}
function setHoldCols(cols){const order=cols.map(x=>x.k),hide=cols.filter(x=>x.hide&&!x.off).map(x=>x.k),show=cols.filter(x=>!x.hide&&x.off).map(x=>x.k);
  const def=!hide.length&&!show.length&&order.join()===HCOLS.map(x=>x.k).join();
  data.cfg=updateConfigField(data.cfg,'hcols',def?undefined:{order,hide,...(show.length?{show}:{})});saveData()}
// 4 uur: CoinGecko geeft die niet; we rekenen hem uit de koersgrafiek van 24 uur (die de portfoliografiek ook gebruikt)
function ch4h(id){const pts=chartCache[id+'|1']?.pts,P=prices[id];if(!pts?.length||!(P?.price>0))return null;
  const t=Date.now()-4*3600e3;let best=null;for(const p of pts)if(!best||Math.abs(p[0]-t)<Math.abs(best[0]-t))best=p;
  if(!best||Math.abs(best[0]-t)>45*6e4||!(best[1]>0))return null;
  const ch=(P.price/best[1]-1)*100;return unitNow()==='BTC'?chP(ch,4/24):ch}
// haal de 24-uursgrafieken op die nodig zijn voor de kolom 4 uur (alleen als die kolom aan staat; op de achtergrond)
let need4hBusy=false;const tried4h={};   // tried4h: niet steeds opnieuw proberen als het ophalen mislukt
function need4h(){if(need4hBusy||locked||holdCols().find(x=>x.k==='ch4h')?.hide)return;
  const now=performance.now(),ids=[...new Set([...openCoins().map(c=>c.coinId),...watchOnly().map(w=>w.id)])].filter(id=>{const c=chartCache[id+'|1'];
    return (!c||Date.now()-c.ts>=chartTtl('1'))&&!(now-(tried4h[id]??-1e9)<chartTtl('1'))});
  if(!ids.length)return;need4hBusy=true;ids.forEach(id=>tried4h[id]=now);
  Promise.allSettled(ids.map(id=>fetchChart(id,'1',true))).then(()=>{need4hBusy=false;
    if(!/^#(coin\/|transacties|analyse|rapporten|instellingen)/.test(location.hash))render()})}
function holdingsTable(list,watch){
  const th=(l,k,cl='')=>`<th scope="col" class="${cl} ${settings.sort===k?'on':''}"${settings.sort===k?' aria-sort="descending"':''}><button type="button" class="rowlink" data-sort="${k}">${l}${settings.sort===k?' <span aria-hidden="true">↓</span>':''}</button></th>`;
  // Volglijst: eigen sortering (settings.wsort); eerste klik hoog → laag (naam: A → Z), nog een klik draait om
  const ws=settings.wsort||{},wth=(l,k,cl='')=>{const on=ws.k===k,up=on&&ws.d==='asc';
    return `<th scope="col" class="${cl} ${on?'on':''}"${on?` aria-sort="${up?'ascending':'descending'}"`:''}><button type="button" class="rowlink" data-wsort="${k}">${l}${on?` <span aria-hidden="true">${up?'↑':'↓'}</span>`:''}</button></th>`};
  const cols=holdCols().filter(x=>!x.hide),head=x=>(watch?(x.ws?wth(x.h||x.n,x.k):`<th scope="col">${x.h||x.n}</th>`):x.s?th(x.h||x.n,x.s):`<th scope="col">${x.h||x.n}</th>`).replace('<th ',`<th data-n="${esc(x.n)}"${x.p?` data-p="${x.p}"`:''} `);
  return `<div class="tbl-wrap only-d"><table class="tbl hold-tbl"><caption class="sr-only">${watch?'Volglijst':'Bezittingen'}</caption><thead><tr>${watch?wth('Munt','name','l'):th('Munt','name','l')}${cols.map(head).join('')}</tr></thead><tbody>${list.map(c=>`<tr data-coin="${esc(c.coinId)}">
    <td class="l"><div class="coin-cell" title="${esc(c.meta.name)}">${coinIcon(c.meta)}<div class="name"><a class="rowlink" href="#coin/${encodeURIComponent(c.coinId)}">${esc((c.meta.symbol||'').toUpperCase()||c.meta.name)}<span class="sr-only"> ${esc(c.meta.name)}</span></a>${c.alerts?`<div class="note-xs label">${c.alerts} alert${c.alerts>1?'s':''}</div>`:''}${watch?watchPerformanceHTML(live(data.watch).find(w=>w.id===c.coinId)):''}</div></div></td>
    ${cols.map(x=>x.td(c)).join('')}</tr>`).join('')}</tbody></table></div>`;
}
// Tabellen passend maken op de schermbreedte (laptop). Bezittingen en Volglijst vormen één groep: dezelfde kolommen,
// precies onder elkaar. Past een tabel niet, dan verdwijnen kolommen met data-p (hoogste eerst) tot hij past;
// onder de tabel staat dan welke kolommen niet passen. Alleen als het daarna nog niet past, schuift de tabel opzij.
function fitTables(){
  const all=[...document.querySelectorAll('table.tbl')].filter(x=>x.getClientRects().length);
  const hold=all.filter(x=>x.classList.contains('hold-tbl')),groups=[...(hold.length?[hold]:[]),...all.filter(x=>!hold.includes(x)).map(x=>[x])];
  for(const t of groups){
    t.forEach(x=>{x.style.tableLayout='';x.style.width='max-content';x.querySelectorAll('.c-off').forEach(c=>c.classList.remove('c-off'));x.querySelectorAll('thead th').forEach(th=>th.style.width='')});
    const ths=t.map(x=>[...x.querySelectorAll('thead th')]);if(ths.some(a=>a.length!==ths[0].length)){t.forEach(x=>x.style.width='');continue}
    // meet de breedte die de inhoud echt nodig heeft, niet de uitgerekte breedte
    const w=ths[0].map((_,i)=>Math.max(...ths.map(a=>a[i].getBoundingClientRect().width)));
    const room=Math.min(...t.map(x=>x.parentElement.clientWidth)),off=new Set();let sum=w.reduce((a,b)=>a+b,0);
    while(sum>room+0.5){let k=-1;ths[0].forEach((th,i)=>{const p=+th.dataset.p||0;if(p&&!off.has(i)&&(k<0||p>(+ths[0][k].dataset.p)))k=i});if(k<0)break;off.add(k);sum-=w[k]}
    t.forEach(x=>{[...x.rows].forEach(r=>off.forEach(i=>r.cells[i]?.classList.add('c-off')));x.style.width=''});
    const fit=sum<=room+0.5;
    t.forEach(x=>x.parentElement.classList.toggle('scroll',!fit));   // alleen als het echt niet past mag de tabel opzij schuiven (anders blijven de kolomkoppen staan bij scrollen)
    if(t.length>1){const vis=w.filter((_,i)=>!off.has(i)),s2=vis.reduce((a,b)=>a+b,0);
      t.forEach((x,n)=>{ths[n].forEach((th,i)=>{if(!off.has(i))th.style.width=fit?(w[i]/s2*100).toFixed(3)+'%':Math.ceil(w[i])+'px'});if(!fit)x.style.width=Math.ceil(s2)+'px';x.style.tableLayout='fixed'})}
    // melding onder de (laatste) tabel van de groep
    const wrap=t[t.length-1].parentElement;let note=wrap.nextElementSibling?.classList.contains('fit-note')?wrap.nextElementSibling:null;
    if(off.size){const names=[...off].sort((a,b)=>a-b).map(i=>ths[0][i].dataset.n||ths[0][i].textContent.trim()).join(', ');
      if(!note){note=document.createElement('p');note.className='hint fit-note only-d';wrap.after(note)}
      note.textContent=`Niet alles past op dit scherm, daarom zijn verborgen: ${names}. Maak het venster breder${hold.includes(t[0])?' of kies minder kolommen via Kolommen aanpassen':', of open een transactie voor alle gegevens'}.`}
    else note?.remove();
  }
}
// blad "Kolommen aanpassen": ↑ ↓ verplaatsen, vinkje = tonen; elke wijziging is meteen zichtbaar en wordt bewaard
function openHoldCols(focus){
  const cols=holdCols(),n=cols.length;
  openSheet(`<h2 class="h3">Kolommen aanpassen</h2><p class="mt-0 hint">Kies welke kolommen de tabellen Bezittingen en Volglijst laten zien, en in welke volgorde. Munt staat altijd vooraan. Je keuze geldt op al je apparaten.</p>
  <ol class="col-list">${cols.map((x,i)=>`<li><label class="chk"><input type="checkbox" data-hcol="${x.k}"${x.hide?'':' checked'}><span>${esc(x.n)}</span></label>
    <span class="col-mv"><button type="button" class="icon-btn" data-act="hcolmv" data-k="${x.k}" data-d="-1" aria-label="${esc(x.n)} naar links"${i?'':' disabled'}><span aria-hidden="true">↑</span></button><button type="button" class="icon-btn" data-act="hcolmv" data-k="${x.k}" data-d="1" aria-label="${esc(x.n)} naar rechts"${i<n-1?'':' disabled'}><span aria-hidden="true">↓</span></button></span></li>`).join('')}</ol>
  <p class="hint">Bovenaan in deze lijst = links in de tabel.</p>
  <div class="two"><button type="button" class="btn sec" data-act="hcolreset">Standaard herstellen</button><button type="button" class="btn" data-act="closesheet">Klaar</button></div>`);
  if(focus){const el=$('#sheetCard').querySelector(focus);(el&&!el.disabled?el:$('#sheetCard').querySelector(`[data-k="${focus.match(/data-k="([^"]+)"/)?.[1]}"]:not([disabled])`))?.focus()}
}
function moveHoldCol(k,d){const cols=holdCols(),i=cols.findIndex(x=>x.k===k),j=i+d;if(i<0||j<0||j>=cols.length)return;
  [cols[i],cols[j]]=[cols[j],cols[i]];setHoldCols(cols);render();openHoldCols(`[data-act="hcolmv"][data-k="${k}"][data-d="${d}"]`)}
function txTable(txs,c){
  const sym=esc((c.meta.symbol||'').toUpperCase());
  return `<div class="tbl-wrap only-d"><table class="tbl"><caption class="sr-only">Transacties ${esc(c.meta.name||'')}</caption><thead><tr><th scope="col" class="l">Type</th><th scope="col" class="l">Datum</th>${TXH}</tr></thead><tbody>${txs.map(t=>{
    let val='–',pl=null,pp=null;
    if(isIn(t)){const l=c.lotMap[t.id];
      if(l&&l.remaining<=1e-12)val='<span class="label">verkocht</span>';
      else if(l&&c.price!=null){val=money(l.remaining*c.price,2)+(l.remaining<t.qty-1e-12?`<div class="note-xs label">nog ${qtyf(l.remaining)}</div>`:'');pl=l.remaining*(c.price-l.unit);pp=l.unit>0?(c.price/l.unit-1)*100:null}}
    else if(t.type==='transfer'){const s=c.sellInfo[t.id]||{};pl=s.pl??null;val='<span class="label">overboeking</span>'}
    else{const s=c.sellInfo[t.id]||{};pl=s.pl;pp=s.pct;val='<span class="label">gerealiseerd</span>'}
    return `<tr data-tx="${esc(t.id)}"><td class="l"><span class="tx-type ${esc(t.type)}">${TYPE_L[t.type]}</span>${txTime(t)>Date.now()?'<span class="note-xs label"> · Toekomstig</span>':''}</td><td class="l"><button type="button" class="rowlink">${tm(t.date,fmtDate(t.date),t.date.length>10)}<span class="sr-only"> – transactie bewerken</span></button></td><td class="m">${qtyf(t.qty)}</td><td>${isOther(t.type)?'–':priceH(atT(t.price,t))}</td><td class="m">${totalF(t)}</td><td class="m">${feeTxt(t,'')}</td>${noteCell(t)}<td class="m">${val}</td><td class="m ${cls(pl)}"><b>${pl==null?'–':signed(pl)}</b></td><td class="${cls(pp)}"><b>${pp==null?(t.type==='receive'?'<span class="w-normal label">gratis</span>':'–'):pct(pp)}</b></td></tr>`}).join('')}</tbody></table></div>`;
}
// kolom Broker · notitie: te lange tekst wordt afgekapt (…), de volledige tekst staat in de tooltip
function noteCell(t){const x=esc([t.type==='transfer'?`${t.acct||'?'} → ${t.to||'?'}`:t.acct,t.note].filter(Boolean).join(' · '));return `<td class="l note-cell"${x?` title="${x}"`:''}>${x}</td>`}
// <time datetime="…"> voor datums in de HTML (machineleesbaar; de tekst blijft Nederlands)
const isoD=v=>{const d=new Date(v);if(isNaN(d))return '';const z=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${z(d.getMonth()+1)}-${z(d.getDate())}`};
const isoDT=v=>{const d=new Date(v);if(isNaN(d))return '';const z=n=>String(n).padStart(2,'0');return `${isoD(d)}T${z(d.getHours())}:${z(d.getMinutes())}`};
function tm(v,text,withTime){const iso=withTime?isoDT(v):isoD(v);return iso?`<time datetime="${iso}">${text}</time>`:text}
function pTime(u,ts,long){const d=new Date(ts),z=n=>String(n).padStart(2,'0');
  const iso=u==='year'?String(d.getFullYear()):u==='month'?`${d.getFullYear()}-${z(d.getMonth()+1)}`:u==='week'?`${d.getFullYear()}-W${z(isoWeek(d))}`:isoD(d);
  return `<time datetime="${iso}">${pLabel(u,ts,long)}</time>`}
function administrativeTimestamp(d){return (d.txs||[]).reduce((n,t)=>Math.max(n,Number(t.mod)||0),Math.max(0,Number(d.adminUpdated)||0))}
function syncTimestamp(ts){return Number.isFinite(ts)&&ts>0?esc(new Date(ts).toLocaleString('nl-NL',{day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'})):'Onbekend'}
function syncDetailsHTML(){const info=coreMode?coreRuntime?.getSyncInfo?.():null;const status=coreMode?coreSyncStatus().label:syncState.s==='busy'?'Synchroniseren…':syncState.s==='err'?'Synchronisatie mislukt':settings.lastGh?'Gesynchroniseerd':'Nog niet gesynchroniseerd';const conflicts=cashFundingDiagnostics(data.txs,Date.now(),{includeImplicit:true}).reduce((n,x)=>n+x.conflicts.length,0);return `<p class="hint">Status: <b>${esc(status)}</b>${syncState.s==='err'?'<br>'+esc(syncState.msg):''}</p><div class="kv"><div><span>Laatste geslaagde synchronisatie</span><b>${syncTimestamp(coreMode?info?.lastSyncAt:settings.lastGh)}</b></div><div><span>Laatste bekende administratieve wijziging</span><b>${syncTimestamp(administrativeTimestamp(data))}</b></div><div><span>Laatste gegevenswijziging (incl. koersarchief)</span><b>${syncTimestamp(data.updated)}</b></div><div><span>Transacties (alle portefeuilles)</span><b>${data.txs.length}</b></div><div><span>Kasconflicten (alle portefeuilles)</span><b>${conflicts}</b></div></div><p class="hint">De tijdstippen beschrijven de lokale gegevens. Oudere verwijderingen hebben mogelijk geen afzonderlijk administratief tijdstip.</p>`}
function openSyncDetails(){openSheet(`<h2 class="h3">Synchronisatie</h2><div id="syncDetails">${syncDetailsHTML()}</div><button type="button" class="btn" data-act="syncmanual">Nu synchroniseren</button>`)}
function fmtTs(ts){const d=new Date(ts);return d.toLocaleDateString('nl-NL',{day:'numeric',month:'short'})+', '+d.toLocaleTimeString('nl-NL',{hour:'2-digit',minute:'2-digit'})}
const lastCgTs=()=>Math.max(0,...Object.values(prices).map(x=>x?.ts||0));
function syncBadge(){
  const g=settings.gh,ghOn=g.token&&g.repo&&g.pass,cgT=lastCgTs();
  const line=(lbl,st,txt)=>`<span class="sl"><span class="dot ${st}"></span>${lbl} <b>${txt}</b></span>`;
  const ghTxt=settings.lastGh?fmtTs(settings.lastGh):syncState.s==='busy'?'bezig…':syncState.s==='err'?'mislukt':'nog niet';
  const cgTxt=cgT?fmtTs(cgT):cgState.s==='busy'?'bezig…':cgState.s==='err'?'mislukt':'–';
  const cgSt=cgState.s==='off'&&cgT?'ok':cgState.s;
  const tip=[ghOn?'GitHub: '+(syncState.msg||ghTxt):'',coinIds().length?'Koersen: '+(cgState.msg||cgTxt):''].filter(Boolean).join(' · ');
  if(!navigator.onLine)return `<button type="button" class="sync" data-act="syncinfo" title="Geen internet. Je ziet de laatst bekende koersen${cgT?' ('+fmtTs(cgT)+')':''}; wijzigingen worden gesynchroniseerd zodra je weer online bent.">${line('Offline','err',cgT?'koersen '+tm(cgT,fmtTs(cgT),true):'')}</button>`;
  return `<button type="button" class="sync" data-act="syncinfo" title="${esc(tip)}"><span class="sr-only">Nu synchroniseren. </span>${ghOn?line('GitHub',syncState.s,settings.lastGh?tm(settings.lastGh,ghTxt,true):ghTxt):''}${coinIds().length?line('Koersen',cgSt,cgT?tm(cgT,cgTxt,true):cgTxt):''}</button>`;
}
function updBadges(){const details=$('#syncDetails');if(details)details.innerHTML=syncDetailsHTML();const si=$('#setSync');if(si){si.outerHTML=syncInfoHTML();updSetNav()}document.querySelectorAll('.sync').forEach((el,i)=>{const f=el===document.activeElement;el.outerHTML=syncBadge();if(f)document.querySelectorAll('.sync')[i]?.focus()});document.querySelectorAll('.header-sync').forEach(el=>{const f=el===document.activeElement;el.outerHTML=headerSyncHTML();if(f)document.querySelector('.header-sync')?.focus()})}   // status en focus in de hoofdbalk en instellingen bijwerken
window.addEventListener('offline',()=>{updBadges();if(!locked)toast('Geen internet: je ziet de laatst bekende koersen')});
window.addEventListener('online',()=>{updBadges();if(locked)return;toast('Weer online');refreshPrices();refreshFng();refreshGlobalMarket();syncNow(true)});
/* ---------- Overzicht zelf indelen (wens W34) ---------- */
// Blokken aan/uit en in een andere volgorde, per apparaat (settings.home = {order, hide}). De grafiek staat altijd bovenaan.
// 'side' = bij de grafiek (laptop ernaast, telefoon eronder), 'main' = de lijsten eronder. Marktsentiment volgt settings.fng (D41).
const HOME_BLOCKS=[{k:'alloc',n:'Verdeling',g:'side'},{k:'cash',n:'Cash',g:'side'},{k:'goals',n:'Doelen',g:'side'},{k:'fng',n:'Marktsentiment',g:'side'},{k:'global',n:'Totale cryptomarkt',g:'side'},
  {k:'kv',n:'Cijfers (tablet en laptop)',g:'side'},{k:'hold',n:'Bezittingen',g:'main'},{k:'closed',n:'Gesloten posities',g:'main'},{k:'watch',n:'Volglijst',g:'main'}];
function homeBlocks(){const h=settings.home||{},by=Object.fromEntries(HOME_BLOCKS.map(x=>[x.k,x])),hide=new Set(h.hide||[]);
  const keys=(h.order||[]).filter(k=>by[k]);
  HOME_BLOCKS.forEach((x,i)=>{if(keys.includes(x.k))return;let j=-1;for(let p=i-1;p>=0&&j<0;p--)j=keys.indexOf(HOME_BLOCKS[p].k);keys.splice(j+1,0,x.k)});
  return keys.map(k=>({...by[k],hide:k==='fng'?!fngOn():hide.has(k)}))}
function setHomeBlocks(bl){const order=bl.map(x=>x.k),hide=bl.filter(x=>x.hide&&x.k!=='fng').map(x=>x.k);
  if(!hide.length&&order.join()===HOME_BLOCKS.map(x=>x.k).join())delete settings.home;else settings.home={order,hide};saveSettings()}
// de blokken in de gekozen volgorde; H = {sleutel: html of functie die html geeft}
function homeBlocksHTML(H){const out={side:'',main:''};for(const b of homeBlocks())if(!b.hide)out[b.g]+=(typeof H[b.k]==='function'?H[b.k]():H[b.k])||'';return out}
function openHomeBlocks(focus){
  const bl=homeBlocks(),grp=g=>{const l=bl.filter(x=>x.g===g);return `<ol class="col-list">${l.map((x,i)=>`<li><label class="chk"><input type="checkbox" data-hblk="${x.k}"${x.hide?'':' checked'}><span>${esc(x.n)}</span></label>
    <span class="col-mv"><button type="button" class="icon-btn" data-act="hblkmv" data-k="${x.k}" data-d="-1" aria-label="${esc(x.n)} omhoog"${i?'':' disabled'}><span aria-hidden="true">↑</span></button><button type="button" class="icon-btn" data-act="hblkmv" data-k="${x.k}" data-d="1" aria-label="${esc(x.n)} omlaag"${i<l.length-1?'':' disabled'}><span aria-hidden="true">↓</span></button></span></li>`).join('')}</ol>`};
  openSheet(`<h2 class="h3">Overzicht indelen</h2><p class="mt-0 hint">Kies welke blokken het Overzicht laat zien, en in welke volgorde. De grafiek staat altijd bovenaan. Je keuze geldt alleen voor dit apparaat.</p>
  <h3 class="section-t">Bij de grafiek</h3><p class="mt-0 hint">Op de laptop ernaast, op de telefoon eronder.</p>${grp('side')}
  <h3 class="section-t">Lijsten</h3>${grp('main')}
  <div class="two"><button type="button" class="btn sec" data-act="hblkreset">Standaard herstellen</button><button type="button" class="btn" data-act="closesheet">Klaar</button></div>`);
  if(focus){const el=$('#sheetCard').querySelector(focus);(el&&!el.disabled?el:$('#sheetCard').querySelector(`[data-k="${focus.match(/data-k="([^"]+)"/)?.[1]}"]:not([disabled])`))?.focus()}
}
function moveHomeBlock(k,d){const bl=homeBlocks(),x=bl.find(b=>b.k===k);if(!x)return;const grp=bl.filter(b=>b.g===x.g),y=grp[grp.indexOf(x)+d];if(!y)return;
  const a=bl.indexOf(x),b=bl.indexOf(y);[bl[a],bl[b]]=[bl[b],bl[a]];setHomeBlocks(bl);render();openHomeBlocks(`[data-act="hblkmv"][data-k="${k}"][data-d="${d}"]`)}
let homeDetailsOpen=true;
let homeMarketOverride=null;
function homeMarketExpanded(){return homeMarketOverride??(settings.density==='full'||(settings.density!=='calm'&&!calmHomeMedia.matches))}
function updateHomeMarket(){const b=$('#homeMarketToggle'),list=$('#homeHoldList');if(!b||!list)return;const expanded=homeMarketExpanded();b.setAttribute('aria-expanded',String(expanded));b.textContent=expanded?'Koersdetails verbergen':'Koersdetails tonen';list.classList.toggle('market-expanded',expanded)}
function renderHome(){
  const previous=$('#homeSecondary');if(previous)homeDetailsOpen=previous.open;
  $('#topbar').innerHTML=topbarHTML(null);
  const p=portfolio();
  if(!TX().length){
    $('#view').innerHTML=`<div class="empty"><b>Nog geen investeringen</b>Tik op + om je eerste aankoop toe te voegen.<br>Koersen worden automatisch opgehaald.${coreMode||settings.gh.token?'':'<br><button type="button" class="link-lg link" data-act="pairopen">Al in gebruik op een ander apparaat? Koppelcode invoeren</button>'}</div>${globalMarketOn()?globalMarketCard():''}${watchSection()}<p class="home-edit"><button type="button" class="link" data-act="homeblocks">Overzicht indelen</button></p>`;return;
  }
  const mode=settings.plMode;
  const plV=mode==='24h'?p.ch24:p.unreal,plP=mode==='24h'?p.ch24Pct:p.unrealPct;
  const palette=PAL;
  const sorted=[...p.open].sort(sorter());
  const byVal=[...p.open].filter(c=>c.value).sort((a,b)=>b.value-a.value);
  let segs=byVal.slice(0,6).map((c,i)=>({n:(c.meta.symbol||'').toUpperCase(),v:c.value,col:palette[i]}));
  const rest=byVal.slice(6).reduce((s,c)=>s+c.value,0);if(rest>0)segs.push({n:'Overig',v:rest,col:palette[6]});
  if(p.hasCash&&p.cash>0.005)segs.push({n:'Cash',v:p.cash,col:'#c9ced8'});
  const cashCard=p.hasCash?`<div class="card kv">
    <div class="kv-h"><b>Cash</b><button type="button" class="link" data-act="addcash">+ Storting / opname</button></div>
    <div><span class="label">Beschikbaar</span><b class="m">${money(p.cash,2)}</b></div>
    <div><span class="label">Netto gestort</span><b class="m">${money(p.dep,2)}</b></div>
    <div><span class="label">Totaal rendement</span><b class="${cls(p.ret)}"><span class="m">${signed(p.ret)}</span> <small>${pct(p.retPct)}</small></b></div>
    ${p.cash<-0.005?'<p class="warn">Je cash staat negatief: er zijn aankopen zonder bijbehorende storting. Voeg je eerdere stortingen toe.</p>':''}</div>`
    :`<div class="cash-hint card"><span class="label">Houd ook je cash bij de broker bij</span><button type="button" class="link" data-act="addcash">+ Storting</button></div>`;
  const tot=segs.reduce((s,x)=>s+x.v,0);
  const kv=`<div class="card not-phone kv">${p.hasCash?`
    <div><span class="label">Waarde crypto</span><b class="m">${money(p.value,2)}</b></div>`:''}
    <div><span class="label">Geïnvesteerd</span><b class="m">${money(p.cost,2)}</b></div>
    <div><span class="label">Ongerealiseerd</span><b class="${cls(p.unreal)}"><span class="m">${signed(p.unreal)}</span> <small>${pct(p.unrealPct)}</small></b></div>
    <div><span class="label">Laatste 24 uur</span><b class="${cls(p.ch24)}"><span class="m">${signed(p.ch24)}</span> <small>${pct(p.ch24Pct)}</small></b></div>
    <div><span class="label">Gerealiseerd</span><b class="m ${cls(p.realized)}">${signed(p.realized)}</b></div>
    <div><span class="label">Open posities</span><b>${p.open.length}</b></div></div>`;
  const BL=homeBlocksHTML({alloc:()=>settings.privacy?'<div class="card cpt-allocation"><h2 class="h3">Portefeuilleverdeling</h2><p class="hint">Persoonlijke verdeling verborgen in privacymodus.</p></div>':p.missing||p.incomplete?'<div class="card hint">Verdeling onbekend: niet alle koersen beschikbaar.</div>':tot>0?`<div class="card cpt-allocation"><h2 class="h3">Portefeuilleverdeling</h2><div class="alloc-bar" aria-hidden="true">${segs.map(s=>`<div style="flex:${s.v};background:${s.col}"></div>`).join('')}</div><ul class="legend cpt-allocation-legend">${segs.map(s=>`<li><i aria-hidden="true" style="background:${s.col}"></i><span>${esc(s.n)}</span><b>${(s.v/tot*100).toFixed(1).replace('.',',')}%</b></li>`).join('')}</ul></div>`:'',cash:cashCard,goals:()=>inEUR(()=>goalsCard(true)),fng:fngCard,global:globalMarketCard,kv,
    hold:()=>`<div class="list-head"><h2>Bezittingen</h2>
    ${sorted.length?'<button type="button" class="link only-d" data-act="hcols">Kolommen aanpassen</button>':''}
    <label class="sr-only" for="sortSel">Sorteer bezittingen op</label><select id="sortSel" data-act="sort" class="only-m"><option value="value"${settings.sort==='value'?' selected':''}>Waarde</option><option value="pl"${settings.sort==='pl'?' selected':''}>Winst/verlies %</option><option value="plabs"${settings.sort==='plabs'?' selected':''}>Winst/verlies €</option><option value="name"${settings.sort==='name'?' selected':''}>Naam</option></select></div>
  ${sorted.length?`<div class="hold-market-control only-m"><button type="button" class="link" id="homeMarketToggle" data-act="homemarket" aria-controls="homeHoldList" aria-expanded="false">Koersdetails tonen</button></div><ul id="homeHoldList" class="list only-m">${sorted.map(c=>{
    const v=mode==='24h'?c.ch24:c.unrealPct;
    return `<li class="row" data-coin="${esc(c.coinId)}">${coinIcon(c.meta)}
      <div class="grow"><div class="name"><a class="rowlink" href="#coin/${encodeURIComponent(c.coinId)}">${esc(c.meta.name)}</a></div><div class="meta"><span class="m">${qtyf(c.qty)}</span> ${esc((c.meta.symbol||'').toUpperCase())}<span class="hold-avg"> · gem. <span class="m">${money(c.avg)}</span></span></div></div>
      <div class="right"><div class="v m">${money(c.value,2)}${c.quote.status==='stale'?'<span class="note-xs label"> · oud</span>':''}</div><div class="chg ${cls(mode==='24h'?c.ch24:c.unreal)}"><span class="sr-only">${mode==='24h'?'Koersverandering 24 uur: ':'Ongerealiseerd resultaat: '}</span><span class="m">${mode==='24h'?'':signed(c.unreal)+' '}</span>${pct(v)}</div></div>
      <div class="mkt-chg"><span class="sr-only">Koersverandering: </span>${[['1u','1 uur',c.ch1h],['24u','24 uur',c.ch24],['7d','7 dagen',c.ch7],['30d','30 dagen',c.ch30]].map(([l,L,v])=>`<span><abbr class="label" title="${L}">${l}</abbr> <span class="${cls(v)}">${pct1(v)}</span></span>`).join('')}</div></li>`}).join('')}</ul>${holdingsTable(sorted)}`:'<div class="empty-card card">Geen open posities</div>'}`,
    closed:()=>`${p.closed.length?`<details class="closed"><summary>Gesloten posities (${p.closed.length})</summary><ul class="list">${p.closed.map(c=>`<li class="row" data-coin="${esc(c.coinId)}">${coinIcon(c.meta)}<div class="grow"><div class="name"><a class="rowlink" href="#coin/${encodeURIComponent(c.coinId)}">${esc(c.meta.name)}</a></div><div class="meta">${c.txs.length} transacties</div></div><div class="right"><div class="label">Gerealiseerd</div><div class="semibold ${cls(c.realized)} m">${signed(c.realized)}</div></div></li>`).join('')}</ul></details>`:''}`,
    watch:watchSection});
  $('#view').innerHTML=`${issuesBanner()}${btcHistoryNotice()}${sinceCard()}${inEUR(planDueCard)}<div class="home-grid home-primary${BL.side?'':' no-side'}"><div class="panel">
  <section class="hero">
    <div class="label">${p.incomplete?'Administratieve waarde (onvolledig)':p.missing?'Bekende waarde (onvolledig)':p.stale.length?'Laatst bekende waarde':p.hasCash?'Totale waarde':'Portfoliowaarde'}</div>
    <div class="big" id="heroVal">${heroValHTML(p.hasCash?p.total:p.value)}</div>${unitMenuHTML()}
    <div id="heroPl"><button type="button" class="pl-toggle${settings.privacy?'':' '+cls(plV)}" data-act="plmode">${settings.privacy?'':`<span class="m">${signed(plV)}</span> <span>(${pct(plP)})</span> `}<small>${mode==='24h'?'24 uur':'Totaal ongerealiseerd'} ⇄</small></button></div>
    <div class="sub${p.missing||settings.privacy?'':' rest'}" id="heroSub">${settings.privacy?'Persoonlijke gegevens verborgen':heroSub(p.hasCash,p.value,p.cash,p.cost,p.realized)}${p.incomplete?' · transactieadministratie onvolledig; rendement onbekend':''}${p.missing?' · koers ontbreekt; totaalrendement onbekend':''}${p.stale.length?' · '+p.stale.length+' verouderde koers(en)':''}</div>
  </section>
  <div class="pc-tools">${pviewSeg()}<button type="button" class="link zoom-hint pz-open" data-act="pzoom">Vergroten <span aria-hidden="true">⤢</span></button></div>
  <div class="chart-wrap" id="pchart"><div class="chart-msg">Grafiek laden…</div></div><div id="plegend"></div><div class="cpt-chart-options">${pfMarkersButton()}</div>
  <fieldset class="ranges"><legend class="sr-only">Periode van de grafiek</legend>${PRANGES.map(([d,l])=>`<button type="button" data-prange="${d}" class="${settings.pRange===d?'on':''}">${l}</button>`).join('')}</fieldset>
  <div class="period" id="pperiod"></div></div>
  <div class="side-col home-secondary-wide">${BL.side}</div></div>
  ${BL.main}${portfolioAlertsCard()}<p class="home-edit"><button type="button" class="link" data-act="homeblocks">Overzicht indelen</button></p>`;
  arrangeHomeSecondary();updateHomeMarket();drawPortfolioChart();placeUnitMenu();need4h();
}
// Secondary cards remain a single DOM instance; moving them preserves their IDs and actions.
const calmHomeMedia=matchMedia('(max-width:699px), (max-width:999px) and (max-height:699px)');
function arrangeHomeSecondary(){
  const view=$('#view'),grid=view?.querySelector('.home-primary'),side=view?.querySelector('.home-secondary-wide');
  if(!grid||!side)return;
  const calm=settings.density==='calm'||(settings.density!=='full'&&calmHomeMedia.matches);
  const old=view.querySelector('#homeSecondary');
  if(calm&&side.childElementCount){
    if(old)return;
    const details=document.createElement('details');details.id='homeSecondary';details.className='home-secondary card';
    const summary=document.createElement('summary');summary.textContent='Meer portefeuille-informatie';
    details.append(summary,side);details.open=homeDetailsOpen;view.querySelector('.home-edit')?.before(details);
    grid.classList.add('no-side');
  }else if(old){
    homeDetailsOpen=old.open;grid.append(side);old.remove();grid.classList.toggle('no-side',!side.childElementCount);
  }
}
calmHomeMedia.addEventListener?.('change',()=>{arrangeHomeSecondary();updateHomeMarket();fitTables()});
/* ---------- analyse (voorheen Rapporten) ---------- */
// Analyse in vijf tabbladen; '#analyse' zonder tabblad opent het laatst bekeken tabblad.
// Oude adressen (#rapporten/…, en het tabblad 'analyse' dat nu 'vergelijken' heet) blijven werken via fixOldHash().
const REP_TABS=[['rendement','Rendement'],['vergelijken','Vergelijken'],['risico','Risico'],['plannen','Plannen'],['administratie','Administratie']];
function fixOldHash(){const m=location.hash.match(/^#rapporten(?:\/(\w+))?$/);if(m)history.replaceState(null,'','#analyse'+(m[1]?'/'+(m[1]==='analyse'?'vergelijken':m[1]):''))}
function repTab(){const m=location.hash.match(/^#analyse\/(\w+)/),t0=m?m[1]:settings.repTab,t=t0==='analyse'?'vergelijken':t0;return REP_TABS.some(([k])=>k===t)?t:'rendement'}
function repTabsHTML(cur){return `<nav class="rep-tabs" aria-label="Onderdelen van Analyse">${REP_TABS.map(([k,l])=>`<a href="#analyse/${k}" class="${k===cur?'on':''}"${k===cur?' aria-current="page"':''}>${l}</a>`).join('')}</nav>`}
// Koers op een moment: uit het eigen koersarchief (dagkoersen) of de bewaarde grafieken; 'nu' = actuele koers.
function priceAt(id,ts){
  if(Date.now()-ts<15*6e4)return prices[id]?.price??null;
  let best=null,bd=Infinity;const h=data.hist?.[id];
  if(h){const d=Math.floor(ts/DAY);for(let k=d-2;k<=d+2;k++){const e=h[k];if(e&&Math.abs(e[0]-ts)<bd){bd=Math.abs(e[0]-ts);best=e[1]}}}
  for(const k in chartCache){if(!k.startsWith(id+'|'))continue;const pts=chartCache[k].pts;if(!pts.length)continue;
    const i=Math.max(0,lastAtOrBefore(pts,ts));for(const j of [i,i+1])if(pts[j]&&Math.abs(pts[j][0]-ts)<bd){bd=Math.abs(pts[j][0]-ts);best=pts[j][1]}}
  return bd<=1.5*DAY?best:null;
}
// Geen koers in het archief (bijv. ouder dan CoinGecko's 365 dagen)? Schat hem uit de dichtstbijzijnde bekende
// koersen ervoor en erna: je eigen aankoop-/verkoopkoersen, het koersarchief en bewaarde grafieken (lineair ertussen).
// Is er helemaal niets, dan blijft de waardering onbekend.
function knownPts(id){
  if(estCacheRevision!==estRevision){estPts={};estCacheRevision=estRevision}
  if(estPts[id])return estPts[id];
  const a=[];for(const t of data.txs)if(txTime(t)<=Date.now()&&t.coinId===id&&(t.type==='buy'||t.type==='sell')&&t.price>0)a.push([txTime(t),+t.price]);
  const h=data.hist?.[id];if(h)for(const k in h)if(h[k]&&h[k][1]>0)a.push([h[k][0],h[k][1]]);
  for(const k in chartCache)if(k.startsWith(id+'|'))for(const q of chartCache[k].pts)if(q[1]>0)a.push(q);
  a.sort((x,y)=>x[0]-y[0]);return estPts[id]=a;
}
function priceEst(id,ts){const a=knownPts(id);if(!a.length)return null;const i=lastAtOrBefore(a,ts),b=a[i],n=a[i+1];
  if(b&&n&&n[0]>b[0])return b[1]+(n[1]-b[1])*(ts-b[0])/(n[0]-b[0]);return (b||n)[1]}
function snapshot(ts,S,now=Date.now()){   // stand van je portfolio op tijdstip ts
  const o={coins:[],crypto:0,inv:0,real:0,cash:0,dep:0,missing:[],unknown:[]};
  for(const id in S){const st=S[id],i=lastAtOrBefore(st,ts);if(i<0)continue;const [,q,cost,r,incomplete]=st[i];o.inv+=cost;o.real+=r;if(incomplete){o.unknown.push(id);continue}if(q<=1e-12)continue;
    const c=TX().find(t=>t.coinId===id)||{},quote=chartValuation(id,ts,now),pr=quote.price,v=pr==null?null:q*pr,sym=(c.symbol||id).toUpperCase();
    if(quote.status==='unknown')o.unknown.push(sym);else if(quote.status!=='observed')o.missing.push(sym);
    if(v!=null)o.crypto+=v;
    o.coins.push({id,name:c.name,symbol:c.symbol,qty:q,price:pr,value:v,est:quote.status!=='observed'&&quote.status!=='unknown',status:quote.status})}
  const balances=globalThis.CptFinancialCash.cashAt(TX(),{at:ts,txTime,effect:fixedCashEffect(now)});o.cash=balances.cash;o.dep=balances.dep;
  o.total=o.unknown.length?NaN:o.crypto+o.cash;if(o.unknown.length)o.crypto=NaN;o.coins.sort((a,b)=>(b.value??0)-(a.value??0));return o;
}
// bedragen in de staafdiagrammen: € 1.000 (heel bedrag) of € 43,50 (altijd 2 decimalen)
function cmp(v,sign){const a=Math.round(Math.abs(v)*100)/100,whole=Math.abs(a-Math.round(a))<0.005;
  return (v<0?'−':sign&&v>0?'+':'')+'€ '+new Intl.NumberFormat('nl-NL',{minimumFractionDigits:whole?0:2,maximumFractionDigits:whole?0:2}).format(a)}
// zet bedragen verticaal als ze niet naast elkaar passen
// Vakken die opzij scrollen (grafiek in het vergrote scherm, brede tabellen op smalle schermen) moeten
// met het toetsenbord te scrollen zijn: zonder eigen knoppen/links erin krijgen ze tabindex=0 en een naam.
function markScrollers(){document.querySelectorAll('.cc-scroll,.tbl-wrap,.tbl-scroll,.rep-grid .card,.zoom .card').forEach(el=>{
  const scrolls=el.scrollWidth>el.clientWidth+1,hasFocus=!!el.querySelector('a[href],button,input,select,textarea,[tabindex]:not([tabindex="-1"])');
  if(scrolls&&!hasFocus){if(el.tabIndex!==0){el.tabIndex=0;el.setAttribute('role','region');
      const h=(el.closest('.card')?.querySelector('h2,h3')||el.closest('dialog')?.querySelector('h2'))?.textContent?.trim();el.setAttribute('aria-label',(el.classList.contains('cc-scroll')?'Grafiek':'Tabel')+(h?' '+h.toLowerCase():'')+', scroll opzij met de pijltjestoetsen')}}
  else if(el.getAttribute('role')==='region'){el.removeAttribute('tabindex');el.removeAttribute('role');el.removeAttribute('aria-label')}})}
function fitBars(){setTimeout(markScrollers,0);document.querySelectorAll('.bars,.cc').forEach(b=>{b.classList.remove('vt');const bar=b.querySelector('.bar,.cb');if(!bar)return;const w=bar.clientWidth;
  if([...b.querySelectorAll('em')].some(e=>e.scrollWidth>w+3))b.classList.add('vt')})}
window.addEventListener('resize',()=>{clearTimeout(window._fb);window._fb=setTimeout(()=>{fitBars();fitTables()},150)});
function bars(items,neutral){
  if(settings.privacy)return '<p class="hint">Persoonlijke inleg verborgen in privacymodus.</p>';
  if(items.some(i=>!Number.isFinite(i.v)))return '<p class="hint">Grafiek niet beschikbaar: gegevens onvolledig.</p>';
  const mx=Math.max(1e-9,...items.map(i=>Math.abs(i.v||0))),neg=items.some(i=>i.v<0),vt=items.length>6;   // veel staven: ruimte houden voor verticale bedragen
  const lab=(v,c)=>Math.abs(v)<0.005?'':`<em class="m ${c}">${cmp(v,!neutral)}</em>`,H=v=>Math.max(1,Math.abs(v)/mx*(vt?50:78));
  return `${neutral&&items.some(i=>i.title)?`<p class="sr-only">${esc(seriesAlt(items,'Staafdiagram inleg',true))}</p>`:''}<div class="bars${neg?' neg':''}" aria-hidden="true">${items.map(i=>`<div class="bar" title="${esc(i.title||'')}">
    <div class="bp">${i.v>0?`${lab(i.v,neutral?'':'up')}<i class="${neutral?'n':'u'}" style="height:${H(i.v)}%"></i>`:''}</div>
    ${neg?`<div class="bn">${i.v<0?`<i class="d" style="height:${H(i.v)}%"></i>${lab(i.v,'down')}`:''}</div>`:''}<span>${i.label}</span></div>`).join('')}</div>`;
}
const monthStart=(y,m)=>new Date(y,m,1).getTime();
// Periodes voor rapporten: dag, week (ma–zo), maand, jaar — in lokale tijd
const PU={day:['Dag','dag',30],week:['Week','week',12],month:['Maand','maand',12],year:['Jaar','jaar',99]};
function pStart(u,ts){const d=new Date(ts);let s=new Date(d.getFullYear(),d.getMonth(),d.getDate());
  if(u==='week')s.setDate(s.getDate()-((s.getDay()+6)%7));else if(u==='month')s=new Date(d.getFullYear(),d.getMonth(),1);else if(u==='year')s=new Date(d.getFullYear(),0,1);return s.getTime()}
function pNext(u,ts){const s=new Date(ts);if(u==='day')s.setDate(s.getDate()+1);else if(u==='week')s.setDate(s.getDate()+7);else if(u==='month')s.setMonth(s.getMonth()+1);else s.setFullYear(s.getFullYear()+1);return s.getTime()}
function pList(u,from,to){const out=[];for(let s=pStart(u,from);s<=to;s=pNext(u,s))out.push(s);return out}
function isoWeek(d){const t=new Date(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate()));const w=t.getUTCDay()||7;t.setUTCDate(t.getUTCDate()+4-w);return Math.ceil(((t-Date.UTC(t.getUTCFullYear(),0,1))/864e5+1)/7)}
function pLabel(u,ts,long){const d=new Date(ts);
  if(u==='day')return long?d.toLocaleDateString('nl-NL',{weekday:'short',day:'numeric',month:'short',year:'numeric'}):String(d.getDate());
  if(u==='week')return long?`Week ${isoWeek(d)} · ${d.toLocaleDateString('nl-NL',{day:'numeric',month:'short',year:'numeric'})}`:String(isoWeek(d));
  if(u==='month')return long?monthLbl(ts,{month:'long',year:'numeric'}):monthLbl(ts);
  return String(d.getFullYear())}
// rendementsreeks per periode (los van het rapportscherm, ook gebruikt door het vergrote scherm)
function returnPeriodRows(u,starts,now=Date.now()){
  const basis=reportingBasis(now);
  return starts.filter(a=>a<=now).map(a=>{
    const r=reportingPeriod(a,pNext(u,a),now,basis,false),q=r.summary;
    const {o1,o2}=r,cryptoKnown=[o1,o2].every(o=>!o.unknown.length&&[o.crypto,o.inv,o.real].every(Number.isFinite));
    const crypto=cryptoKnown?(o2.crypto-o2.inv+o2.real)-(o1.crypto-o1.inv+o1.real):NaN;
    return {ts:a,v:q.result===null?NaN:q.result,end:q.closing===null?NaN:q.closing,miss:q.quality==='estimated',crypto,cryptoEstimated:!!(o1.missing.length||o2.missing.length),cashUnknown:basis.invalidAt<q.end,unknownCoins:[...new Set([...o1.unknown,...o2.unknown])],estimatedCoins:[...new Set([...o1.missing,...o2.missing])]};
  });
}
function retSeries(u,n){const now=Date.now(),first=Math.min(now,...TX().map(txTime).filter(t=>t<=now));return returnPeriodRows(u,pList(u,first,now).slice(-n),now)}
// Separate crypto-only accounting result; never substitute for total portfolio return.
function returnHistoryTargets(res,u,now=Date.now()){
  const targets=new Set(),cache=indexChartCache(chartCache),S={};
  coinIds().forEach(id=>S[id]=coinStates(id));
  for(const r of res){
    for(const ts of [r.ts-1,Math.min(pNext(u,r.ts)-1,now)]){
      if(ts<now-365*DAY||ts>=now)continue;
      for(const id in S){const st=S[id],i=lastAtOrBefore(st,ts);if(i<0||st[i][1]<=1e-12||st[i][4])continue;
        if(chartValuation(id,ts,now,[],cache[id]||{}).status!=='observed')targets.add(id);
      }
    }
  }
  return [...targets].sort();
}
let returnHistoryBusy=false;
async function recoverReturnHistory(){
  if(locked||settings.privacy||returnHistoryBusy||!navigator.onLine||transactionIntegrityError())return;
  const u=PU[settings.repRet]?settings.repRet:'month',targets=returnHistoryTargets(retSeries(u,ZN[u]),u),originalData=data;
  if(!targets.length){toast('Geen aanvulbare historische koerspunten gevonden.');return}
  returnHistoryBusy=true;render();let completed=0;
  try{
    for(const id of targets){if(locked||settings.privacy||data!==originalData||!navigator.onLine)break;
      try{await fetchChart(id,'365',true);if(!locked&&data===originalData)completed++}catch(e){}
    }
  }finally{returnHistoryBusy=false;if(!locked){render();if(data===originalData&&!settings.privacy)toast('Koershistorie gecontroleerd: '+completed+' van '+targets.length+' aanvragen beschikbaar. Controleer resterende ontbrekende perioden.');}}
}
function returnRecoveryHTML(res,u){
  if(settings.privacy)return '';
  const cashCount=res.filter(r=>r.cashUnknown).length,unknown=res.filter(r=>r.unknownCoins.length),estimated=res.filter(r=>r.estimatedCoins.length);
  const examples=rows=>rows.slice(-3).map(r=>esc(pLabel(u,r.ts,true))+': '+esc((r.unknownCoins.length?r.unknownCoins:r.estimatedCoins).join(', '))).join(' · ');
  const known=res.filter(r=>Number.isFinite(r.v)).length;
  const diagnostic=known===res.length&&!estimated.length?'':`<div class="hint"><p>${known} van ${res.length} perioden met berekenbaar totaalresultaat. ${cashCount?cashCount+' perioden: kasbasis onvolledig. ':''}${unknown.length?unknown.length+' perioden: koers of bezit onbekend. '+examples(unknown)+'. ':''}${estimated.length?estimated.length+' perioden bevatten geschatte koersen. ':''}</p></div>`;
  const history=(unknown.length||estimated.length)?`<p class="hint">Historische koersgegevens zijn niet hetzelfde als actuele koersen. Aanvullen gebruikt het bestaande koersarchief en CoinGecko (maximaal 365 dagen per aanvraag); oudere ontbrekende gegevens kunnen onbekend blijven.</p><button type="button" class="btn sec" data-act="returnhistory"${returnHistoryBusy?' disabled':''}>${returnHistoryBusy?'Koershistorie controleren…':'Historische koersen aanvullen'}</button>`:'';
  if(!cashCount||!res.some(r=>Number.isFinite(r.crypto)))return diagnostic+history;
  const items=res.map(r=>({v:r.crypto,label:pLabel(u,r.ts),title:pLabel(u,r.ts,true)+': '+(r.cryptoEstimated?'≈ ':'')+signed(r.crypto)}));
  return diagnostic+history+`<section class="return-recovery"><h3>Resultaat op crypto (exclusief cash)</h3><p class="hint">Afzonderlijke FIFO-berekening: gerealiseerd plus ongerealiseerd resultaat; geen portefeuillerendement, XIRR of TWR. Kosten van kasboekingen zijn niet inbegrepen. ${res.some(r=>r.cryptoEstimated)?'Bevat geschatte koersen.':''}</p>${retChart(items,{h:180,line:false,alt:'Resultaat op crypto per periode'})}<table class="rt"><caption class="sr-only">Resultaat op crypto per periode</caption><tr><th>Periode</th><th>Cryptoresultaat</th></tr>${[...res].reverse().map(r=>`<tr><th scope="row">${pLabel(u,r.ts,true)}</th><td class="m ${cls(r.crypto)}">${Number.isFinite(r.crypto)&&r.cryptoEstimated?'≈ ':''}${signed(r.crypto)}</td></tr>`).join('')}</table></section>`;
}
const ZN={day:90,week:52,month:36,year:99};
function renderRetZoom(){
  const u=PU[settings.repRet]?settings.repRet:'month',[L,l]=PU[u],res=retSeries(u,ZN[u]),hc=hasCashTx();
  const complete=res.every(r=>Number.isFinite(r.v)),known=res.filter(r=>Number.isFinite(r.v)),tot=complete?res.reduce((s,r)=>s+r.v,0):NaN,best=known.reduce((a,r)=>!a||r.v>a.v?r:a,null),worst=known.reduce((a,r)=>!a||r.v<a.v?r:a,null),pos=known.filter(r=>r.v>0.005).length;
  const many=u==='day'?'dagen':u==='week'?'weken':u==='month'?'maanden':'jaar';
  let cum=0;const rows=res.map(r=>({...r,cum:complete?(cum+=r.v):NaN})).reverse();
  let z=$('#zoom'),fresh=!z;if(!z){z=document.createElement('dialog');z.id='zoom';z.className='zoom';z.setAttribute('aria-labelledby','zoomTitle');z.addEventListener('cancel',e=>{e.preventDefault();closeZoom()});document.body.appendChild(z);document.body.style.overflow='hidden';zoomReturn=rememberFocus()}
  z.innerHTML=`<div class="zoom-in"><div class="zoom-top"><h2>Rendement per ${l}</h2><button type="button" class="icon-btn" data-act="zoomclose" aria-label="Sluiten"><svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
  ${pSeg('repRet',u)}
  <div class="zstats">
    <div class="stat"><div class="label">Totaal (${res.length} ${many})</div><div class="val m ${cls(tot)}">${signed(tot)}</div></div>
    <div class="stat"><div class="label">Gemiddeld per ${l}</div><div class="val m ${cls(tot)}">${signed(tot/res.length)}</div></div>
    <div class="stat"><div class="label">Beste bekende ${l}</div><div class="val m up">${signed(best?.v)}</div><div class="note-sm label">${best?pLabel(u,best.ts,true):'Onbekend'}</div></div>
    <div class="stat"><div class="label">Slechtste bekende ${l}</div><div class="val m ${cls(worst?.v)}">${signed(worst?.v)}</div><div class="note-sm label">${worst?pLabel(u,worst.ts,true):'Onbekend'}</div></div>
    <div class="stat"><div class="label">In de plus</div><div class="val">${pos} van ${known.length} bekende</div><div class="note-sm label">${known.length?Math.round(pos/known.length*100)+'% van bekende '+many:'Onbekend'}</div></div>
  </div>
  <div class="card">${retChart(res.map((r,i)=>({v:r.v,label:(res.length-1-i)%(u==='day'?7:u==='week'?4:1)?'':pLabel(u,r.ts),title:`${pLabel(u,r.ts,true)}: ${signed(r.v)}`})),{h:360,id:'zchart',minW:res.length*(u==='day'?9:u==='week'?16:16)})}
  <div class="zlegend"><span><i></i>Resultaat per ${l}</span>${complete?'<span><i class="ln"></i>Cumulatief resultaat</span>':''}</div>${returnRecoveryHTML(res,u)}
  <p class="mt-8 hint">Koerswinst/-verlies plus gerealiseerde winst, min kosten. ${hc?'Stortingen':'Aankopen'} tellen niet als winst. Past niet alles op het scherm (veel dagen op een telefoon), veeg of scroll de grafiek dan opzij voor eerdere periodes; op de laptop toont de muis op een staaf de details.</p></div>
  <div class="mt-14 card"><table class="rt"><caption class="sr-only">Rendement per ${l}</caption><tr><th scope="col">${L}</th><th scope="col">Resultaat</th><th scope="col">Cumulatief</th><th scope="col">${hc?'Totale waarde':'Waarde crypto'} aan eind</th></tr>
  ${rows.map((r,i)=>`<tr><th scope="row">${pTime(u,r.ts,innerWidth>=500)}${i===0?' (tot nu)':''}</th><td class="m ${cls(r.v)}">${r.miss?'≈ ':''}${signed(r.v)}</td><td class="m ${cls(r.cum)}">${signed(r.cum)}</td><td class="m">${money(r.end,2)}</td></tr>`).join('')}</table>${rows.some(r=>r.miss)?'<p class="note-after hint">≈ = geen dagkoers bewaard; waarde geschat uit de dichtstbijzijnde bekende koersen (bijv. je eigen aankoopkoers).</p>':''}</div></div>`;
  titleDialog(z,'zoomTitle');if(fresh&&!z.open){try{z.showModal()}catch(e){z.setAttribute('open','')}}
  fitBars();const zc=$('#zchart');if(zc)zc.scrollLeft=zc.scrollWidth;   // nieuwste periode in beeld
}
// Rendementsgrafiek met één y-as voor staven (resultaat per periode) én lijn (cumulatief)
function niceStep(raw){const p=10**Math.floor(Math.log10(raw)),r=raw/p;return (r<1.5?1:r<3?2:r<7?5:10)*p}
function retChart(items,o={}){
  const n=items.length;if(!n)return '';
  if(settings.privacy)return '<p class="hint">Persoonlijk rendement verborgen in privacymodus.</p>';
  const known=items.filter(i=>Number.isFinite(i.v)),gaps=n-known.length;
  if(!known.length)return '<p class="hint">Geen berekenbare perioden. Controleer koershistorie en openingskas bij Analyse → Administratie → Controle.</p>';
  const H=o.h||200;let c=0;const cum=gaps||o.line===false?[]:items.map(i=>c+=i.v);
  let lo=Math.min(0,...known.map(i=>i.v),...cum),hi=Math.max(0,...known.map(i=>i.v),...cum);if(hi-lo<1e-9)hi=lo+1;
  const pad=(hi-lo)*(n>6?0.28:0.14);if(hi>0)hi+=pad;if(lo<0)lo-=pad;   // ruimte voor de bedragen bij de staven
  const step=niceStep((hi-lo)/4),ticks=[];for(let t=Math.ceil(lo/step)*step;t<=hi+1e-9;t+=step)ticks.push(Math.abs(t)<step/1e6?0:t);
  lo=Math.min(lo,ticks[0]);hi=Math.max(hi,ticks[ticks.length-1]);
  const Y=v=>(hi-v)/(hi-lo)*100,y0=Y(0),w=100/n;
  const fmtT=v=>(v<0?'−':'')+'€ '+new Intl.NumberFormat('nl-NL',{maximumFractionDigits:step<1?2:0,minimumFractionDigits:step<1?2:0}).format(Math.abs(v));
  const bars=items.map((it,i)=>{const v=it.v;if(!Number.isFinite(v))return `<div class="cb" style="left:${(i*w).toFixed(4)}%;width:${w.toFixed(4)}%" title="${esc(it.title||'Onbekend')}"><span class="hint" style="position:absolute;top:45%;left:0;right:0;text-align:center">?</span></div>`;const a=Math.min(Y(v),y0),h=Math.abs(Y(v)-y0),lab=Math.abs(v)<0.005?'':cmp(v,true);
    return `<div class="cb" style="left:${(i*w).toFixed(4)}%;width:${w.toFixed(4)}%" title="${esc(it.title||'')}"><i class="${v>=0?'u':'d'}" style="top:${a.toFixed(3)}%;height:${Math.max(h,0.4).toFixed(3)}%"></i>
      ${lab?`<em class="m ${v>=0?'up':'down'}" style="${v>=0?`bottom:calc(${(100-a).toFixed(3)}% + 2px)`:`top:calc(${(a+h).toFixed(3)}% + 2px)`}">${lab}</em>`:''}</div>`}).join('');
  const pts=cum.map((v,i)=>`${((i+0.5)*w*10).toFixed(2)},${Y(v).toFixed(3)}`).join(' ');
  const line=o.line===false||gaps?'':`<svg aria-hidden="true" focusable="false" class="cc-line" viewBox="0 0 1000 100" preserveAspectRatio="none"><polyline class="cpt-chart-primary" points="${pts}" fill="none" stroke="var(--cpt-chart-primary)" stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>
    <span class="cc-last m" style="top:${Y(cum[n-1]).toFixed(3)}%">${signed(cum[n-1])}</span>`;
  return `${gaps?`<p class="hint">${known.length} van ${n} perioden berekenbaar. ? = onbekend; cumulatief resultaat niet beschikbaar.</p>`:''}<p class="sr-only">${esc(gaps?`${known.length} van ${n} perioden berekenbaar. Onbekende perioden zijn gemarkeerd; zie tabel.`:seriesAlt(items,o.alt||'Staafdiagram rendement met cumulatieve lijn'))}</p><div class="cc" style="--h:${H}px"><div class="cc-axis" aria-hidden="true">${ticks.map(t=>`<span class="m" style="top:${Y(t).toFixed(3)}%">${fmtT(t)}</span>`).join('')}</div>
  <div class="cc-scroll"${o.id?` id="${o.id}"`:''}><div style="min-width:${o.minW||0}px"><div class="cc-plot" aria-hidden="true">${ticks.map(t=>`<div class="cc-grid${t===0?' z':''}" style="top:${Y(t).toFixed(3)}%"></div>`).join('')}${bars}${line}</div>
  <div class="cc-x" aria-hidden="true">${items.map((it,i)=>it.label?`<span style="left:${((i+0.5)*w).toFixed(3)}%">${it.label}</span>`:'').join('')}</div></div></div></div>`;
}
// lijn met het opgetelde resultaat over de staven heen (eigen schaal, zodat hij altijd goed zichtbaar is)
function cumLine(res){
  if(settings.privacy||res.length<2||res.some(r=>!Number.isFinite(r.v)))return '';
  let c=0;const cum=res.map(r=>c+=r.v),lo=Math.min(0,...cum),hi=Math.max(0,...cum),sp=hi-lo||1,n=res.length;
  const Y=v=>8+(1-(v-lo)/sp)*84,X=i=>(i+0.5)/n*1000;
  const pts=cum.map((v,i)=>`${X(i).toFixed(1)},${Y(v).toFixed(2)}`).join(' ');
  return `<svg aria-hidden="true" focusable="false" class="zc-line" viewBox="0 0 1000 100" preserveAspectRatio="none"><polyline class="cpt-chart-primary" points="${pts}" fill="none" stroke="var(--cpt-chart-primary)" stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>
  <div class="zc-line"><span class="zc-last m" style="top:${Y(cum[n-1]).toFixed(2)}%">${signed(cum[n-1])}</span></div>`;
}
let zoomReturn=null;
function closeZoom(){const z=$('#zoom');if(z){if(z.open)z.close();z.remove();document.body.style.overflow='';const r=zoomReturn;zoomReturn=null;restoreFocus(r)}}
const pSeg=(key,u)=>`<fieldset class="seg mini"><legend class="sr-only">Periode ${/Ret/.test(key)?'rendement':key==='calU'?'rendementskalender':'inleg'}</legend>${Object.entries(PU).map(([k,v])=>`<button type="button" data-rp="${key}:${k}" class="${u===k?'on':''}">${v[0]}</button>`).join('')}</fieldset>`;
const monthLbl=(ts,o={month:'short'})=>new Date(ts).toLocaleDateString('nl-NL',o).replace('.','');
function repJanCard(){
  const S={};coinIds().forEach(id=>S[id]=coinStates(id));
  const hasCash=hasCashTx(),now=Date.now(),first=Math.min(now,...TX().map(txTime).filter(t=>t<=now)),fd=new Date(first),nd=new Date(now);
  // 1. waarde op 1 januari
  const years=[];for(let y=fd.getFullYear()+1;y<=nd.getFullYear();y++)years.push(y);
  const jan=years.reverse().map(y=>({y,o:snapshot(new Date(y,0,1).getTime(),S)}));
  const janCard=`<div class="card"><h2 class="h3">Waarde op 1 januari</h2><p class="hint">De peildatum voor box 3 in je belastingaangifte. Controleer altijd de actuele regels en waarderingen bij de Belastingdienst.</p>
  ${jan.length?jan.map(({y,o})=>`<details><summary class="yr"><span>1 januari ${y}</span><b class="m">${o.missing.length?'≈ ':''}${money(o.total,2)}</b></summary><div class="yr-d">
    ${o.coins.map(c=>`<div><span>${esc(c.name||c.id)} · <span class="m">${qtyf(c.qty)}</span> ${esc((c.symbol||'').toUpperCase())}${c.price!=null?` à ${c.est?'≈ ':''}${money(c.price)}`:c.status==='unknown'?' · koers onbekend':''}</span><span class="m">${c.est?'≈ ':''}${money(c.value,2)}</span></div>`).join('')}
    ${hasCash?`<div><span>Cash</span><span class="m">${money(o.cash,2)}</span></div>`:''}
    ${o.missing.length?`<p class="note-after hint">≈ Geen dagkoers bewaard voor ${o.missing.join(', ')}; geschat uit de dichtstbijzijnde bekende koersen.</p>`:''}${o.unknown.length?`<p class="hint">Waarde onbekend: ${o.unknown.map(esc).join(', ')}.</p>`:''}</div></details>`).join('')
  :`<p class="hint">Je eerste peildatum is 1 januari ${nd.getFullYear()+1}.</p>`}</div>`;

  return janCard;
}
function repAccCard(){
  const hasCash=hasCashTx();
  // 5. per broker / wallet
  const acc=acctSummary(),named=acc.some(a=>a.name);
  const accCard=`<div class="card"><h2 class="h3">Per broker / wallet</h2>
  ${named?`<table class="rt"><caption class="sr-only">Waarde per broker of wallet</caption><tr><th scope="col">Broker / wallet</th><th scope="col">Crypto</th>${hasCash?'<th scope="col">Cash</th>':''}<th scope="col">Totaal</th></tr>${acc.map(a=>`<tr><th scope="row">${esc(a.name||'Niet ingevuld')}</th><td class="m">${a.miss?'≈ ':''}${money(a.crypto,2)}</td>${hasCash?`<td class="m">${money(a.cash,2)}</td>`:''}<td class="m"><b>${money(a.total,2)}</b></td></tr>`).join('')}</table>
  ${acc.map(a=>a.coins.length?`<details><summary class="yr"><span class="label">${esc(a.name||'Niet ingevuld')}: ${a.coins.length} munt${a.coins.length>1?'en':''}</span><span class="label">▾</span></summary><div class="yr-d">${a.coins.map(c=>`<div><span title="${esc(c.name||c.id)}"><span class="m">${qtyf(c.qty)}</span> ${esc((c.symbol||'').toUpperCase()||c.name||c.id)}</span><span class="m">${money(c.value,2)}</span></div>`).join('')}</div></details>`:'').join('')}
  ${acc.some(a=>a.coins.some(c=>c.qty<0)||a.cash<-0.005)?'<p class="warn">Een broker of wallet staat negatief: controleer of alle overboekingen en stortingen erin staan.</p>':''}`
  :'<p class="hint">Vul bij je transacties in bij welke broker of wallet ze horen; dan zie je hier per plek je bezit en cash.</p>'}</div>`;

  return accCard;
}
/* ---------- analyse: wat als (wens W1) en risico (wens W9) ---------- */
let wif={coin:'__all',pct:0};
const symOf=c=>(c.meta.symbol||'').toUpperCase()||c.meta.name||c.coinId;
const pct1=v=>v==null||!isFinite(v)?'–':(v<-0.05?'−':v>0.05?'+':'')+Math.abs(v).toFixed(1).replace('.',',')+'%';
const pct0=v=>v==null||!isFinite(v)?'–':Math.round(v)+'%';
function openCoins(){return coinIds().map(computeCoin).filter(c=>c.qty>1e-12&&c.price!=null&&c.cost>=0).sort((a,b)=>b.value-a.value)}
function whatIfCard(){
  if(settings.privacy)return '<div class="card"><h2 class="h3">Wat als…</h2><p class="hint">Verborgen in privacymodus.</p></div>';
  if(portfolio().missing||portfolio().incomplete||portfolio().stale.length)return '<div class="card"><h2 class="h3">Wat als…</h2><p class="hint">Niet beschikbaar: koersinformatie onvolledig.</p></div>';
  const cs=openCoins();if(!cs.length)return '';
  if(wif.coin!=='__all'&&!cs.some(c=>c.coinId===wif.coin))wif.coin='__all';
  const one=cs.find(c=>c.coinId===wif.coin);
  return `<div class="card what-if"><h2 class="h3">Wat als…</h2><p class="hint">Verschuif de koers en zie wat je portfolio dan waard is en wanneer je quitte speelt. Er wordt niets opgeslagen.</p>
  <div class="field"><label for="wi_coin">Munt</label><select id="wi_coin"><option value="__all">Alle munten tegelijk (zelfde %)</option>${cs.map(c=>`<option value="${esc(c.coinId)}"${c.coinId===wif.coin?' selected':''}>${esc(c.meta.name||c.coinId)}</option>`).join('')}</select></div>
  <div class="field"><label for="wi_range">Koersverandering</label><input type="range" id="wi_range" min="-90" max="300" step="1" value="${Math.max(-90,Math.min(300,Math.round(wif.pct)))}"></div>
  <div class="two"><div class="field"><label for="wi_pct">Verandering (%)</label><input type="text" id="wi_pct" inputmode="decimal" value="${plainNum(+wif.pct.toFixed(2))}"></div>
  ${one?`<div class="field"><label for="wi_price">Koers ${esc(symOf(one))} (€)</label><input type="text" id="wi_price" inputmode="decimal" value="${plainNum(+(one.price*(1+wif.pct/100)).toPrecision(8))}"></div>`:''}</div>
  <output id="wi_out" class="ac-out" for="wi_coin wi_range wi_pct${one?' wi_price':''}" aria-live="polite"></output>
  <p class="hint mb-0">Onder elke munt staat de waarde dan. <b>Resultaat</b>: waarde min wat je voor je huidige bezit betaalde. <b>Break-even</b>: de koers waarbij je na verkoopkosten quitte speelt, met eronder hoeveel de koers daarvoor nog moet bewegen. Als verkoopkosten neemt de app je gemiddelde kostenpercentage bij aankopen, of 0,25% als dat onbekend is.</p></div>`}
function initWhatIf(){
  const card=$('.what-if');if(!card)return;
  const cs=openCoins(),p=portfolio(),one=cs.find(c=>c.coinId===wif.coin),out=$('#wi_out'),R=$('#wi_range'),P=$('#wi_pct'),X=$('#wi_price');
  const now=p.hasCash?p.total:p.value;
  const calc=()=>inEUR(()=>{const k=1+wif.pct/100;R.setAttribute('aria-valuetext',pct1(wif.pct));
    if(!(k>0)){out.innerHTML='<span class="warn-mark">Kies een verandering groter dan −100%.</span>';return}
    let dv=0;const rows=(one?[one]:cs).map(c=>{const pr=c.price*k,v=c.qty*pr,f=coinFeePct(c)/100,be=c.cost/(c.qty*(1-f));dv+=v-c.value;
      return{c,pr,v,res:v-c.cost,rp:c.cost>0?(v/c.cost-1)*100:null,be,beP:c.price>0?(be/c.price-1)*100:null}});
    let h=`<div class="kv"><div><span class="label">Portfoliowaarde nu</span><span class="m">${money(now,2)}</span></div>
      <div><span class="label">Portfoliowaarde dan</span><b class="m">${money(now+dv,2)} <span class="${cls(dv)}">(${signed(dv)})</span></b></div></div>
      <div class="tbl-scroll"><table class="rt mt-10"><caption class="sr-only">Per munt bij deze koers</caption><tr><th scope="col">Munt</th><th scope="col">Koers dan</th><th scope="col">Resultaat</th><th scope="col">Break-even</th></tr>
      ${rows.map(r=>`<tr><th scope="row">${esc(symOf(r.c))}<div class="note-xs label m"><span class="sr-only">waarde dan </span>${money(r.v,2)}</div></th><td class="m">${money(r.pr)}</td><td class="m ${cls(r.res)}">${signed(r.res)}<div class="note-xs">${pct(r.rp)}</div></td><td class="m">${money(r.be)}<div class="note-xs label">${r.beP==null?'':pct1(r.beP)+'<span class="sr-only"> vanaf nu</span>'}</div></td></tr>`).join('')}</table></div>`;
    if(one){const pr=one.price*k,lots=one.txs.filter(t=>isIn(t)&&one.lotMap[t.id]?.remaining>1e-12),buys=lots.filter(t=>t.type==='buy'),rec=lots.filter(t=>t.type!=='buy');
      const recQ=rec.reduce((s,t)=>s+one.lotMap[t.id].remaining,0);
      const lr=(when,q,unit,extra)=>{const r=q*(pr-unit);return `<tr><th scope="row">${when}${extra||''}</th><td class="m">${qtyf(+q.toPrecision(6))}</td><td class="m">${money(unit)}</td><td class="m ${cls(r)}">${signed(r)}<div class="note-xs">${unit>0?pct((pr/unit-1)*100):''}</div></td></tr>`};
      if(lots.length)h+=`<details class="mt-10 wi-lots"${wif.lotsOpen?' open':''}><summary>Per aankoop die je nog hebt (${buys.length}${rec.length?' + ontvangen':''})</summary><div class="tbl-scroll"><table class="rt"><caption class="sr-only">Resultaat per aankoop bij deze koers, volgens FIFO</caption><tr><th scope="col">Datum</th><th scope="col">Nog in bezit</th><th scope="col">Aankoop­koers</th><th scope="col">Resultaat dan</th></tr>
        ${buys.map(t=>lr(tm(t.date,new Date(t.date).toLocaleDateString('nl-NL',{day:'numeric',month:'short',year:'2-digit'})),one.lotMap[t.id].remaining,one.lotMap[t.id].unit)).join('')}${rec.length?lr('Ontvangen',recQ,0,`<div class="note-xs label">${rec.length}×</div>`):''}</table></div></details>`;}
    out.innerHTML=h;setTimeout(markScrollers,0)});
  const sync=src=>{if(src!==R)R.value=Math.max(-90,Math.min(300,Math.round(wif.pct)));if(src!==P)P.value=plainNum(+wif.pct.toFixed(2));if(X&&src!==X)X.value=plainNum(+(one.price*(1+wif.pct/100)).toPrecision(8));calc()};
  R.oninput=()=>{wif.pct=+R.value;sync(R)};
  P.oninput=()=>{const v=num(P.value);if(isFinite(v)&&P.value.trim()!==''){wif.pct=v;sync(P)}};
  if(X)X.oninput=()=>{const v=num(X.value);if(v>0){wif.pct=(v/one.price-1)*100;sync(X)}};
  card.addEventListener('toggle',e=>{if(e.target.matches?.('.wi-lots'))wif.lotsOpen=e.target.open},true);
  $('#wi_coin').onchange=e=>{wif.coin=e.target.value;render()};
  calc()}

// Dagkoersen van het afgelopen jaar uit het koersarchief, met de koers van nu als laatste punt
function dailySeries(id,days=365){const h=data.hist?.[id],now=Date.now(),d1=Math.floor(now/DAY),a=[];if(h)for(let d=d1-days;d<d1;d++)if(Number.isFinite(h[d]?.[1])&&h[d][1]>0)a.push([d,h[d][1]]);
  const q=quoteQuality(prices[id],now);if(q.status==='observed'&&q.price>0)a.push([d1,q.price]);return a}
function riskOf(a){
  const api=globalThis.CptFinancialRisk,points=api.observations(a),r=[...api.returns(points).values()].map(x=>Math.log1p(x)),n=r.length,{sd}=api.moments(r);
  let peak=0,mdd=0;for(const [,v] of points){peak=Math.max(peak,v);mdd=Math.min(mdd,v/peak-1)}
  const last=points.at(-1),today=Math.floor(Date.now()/DAY);
  return{n,vol:Number.isFinite(sd)?sd*Math.sqrt(365)*100:null,mdd:points.length>=30?mdd*100:null,fromHi:points.length>=30&&last?.[0]===today?(last[1]/peak-1)*100:null}}
function pfRiskSeries(W){const api=globalThis.CptFinancialRisk;return api.indexFromReturns(api.weightedReturns(W.map(x=>({weight:x.w,points:dailySeries(x.c.coinId)}))))}
let riskFetch={},riskQ=null;
function riskLoad(ids){
  const need=[...new Set(ids)].filter(id=>!riskFetch[id]&&dailySeries(id).length<300);if(!need.length||riskQ)return !!riskQ;
  need.forEach(id=>riskFetch[id]=1);
  riskQ=(async()=>{for(const id of need){try{await fetchChart(id,'365',true)}catch(e){}}riskQ=null;if(/^#analyse/.test(location.hash)&&repTab()==='risico')render()})();return true}
function riskCard(){
  if(settings.privacy)return '<div class="card risk"><h2 class="h3">Risico</h2><p class="hint">Verborgen in privacymodus.</p></div>';
  if(portfolio().missing||portfolio().incomplete||portfolio().stale.length)return '<div class="card"><h2 class="h3">Risico</h2><p class="hint">Niet beschikbaar: koersinformatie onvolledig.</p></div>';
  const cs=openCoins(),tot=cs.reduce((s,c)=>s+c.value,0);if(!cs.length||!(tot>0))return '';
  const loading=riskLoad(['bitcoin',...cs.map(c=>c.coinId)]);
  const W=cs.map(c=>({c,w:c.value/tot,r:riskOf(dailySeries(c.coinId))}));
  const top=W[0],con=globalThis.CptFinancialRisk.concentration(cs.map(c=>c.value)),top3=con.top3*100,eff=con.effective,P=riskOf(pfRiskSeries(W));
  const p=portfolio(),cashPct=p.hasCash&&p.total>0&&p.cash>0?p.cash/p.total*100:null,miss=W.some(x=>x.r.vol==null);
  const row=(name,share,r,b)=>`<tr><th scope="row">${b?`<b>${name}</b>`:name}</th><td class="m">${share}</td><td>${pct0(r.vol)}</td><td class="${r.mdd<0?'down':''}">${pct1(r.mdd)}</td><td>${pct1(r.fromHi)}</td></tr>`;
  return `<div class="card risk"><h2 class="h3">Risico</h2>
  ${financeHelp('Beweeglijkheid en grootste daling','Beweeglijkheid beschrijft de spreiding van dagelijkse koersveranderingen, omgerekend naar een jaar. Grootste daling is het grootste verlies van een eerdere top naar een later dal in de bekeken periode.')}
  <p class="risk-lead"><b>${pct0(top.w*100)}</b> van je crypto zit in ${esc(top.c.meta.name||symOf(top.c))}.${W.length>3?` Je grootste drie munten zijn samen <b>${pct0(top3)}</b>.`:''}${cashPct!=null?` Daarnaast is ${pct0(cashPct)} van je totale waarde cash.`:''}</p>
  <p class="hint">Gespreid over effectief <b>${eff.toFixed(1).replace('.',',')}</b> ${eff>=1.95?'munten':'munt'}: zoveel munten in gelijke delen geven dezelfde spreiding als jouw verdeling.</p>
  ${loading?'<p class="hint">Koersen van het afgelopen jaar ophalen…</p>':''}
  <p class="hint">Je crypto samen: beweeglijkheid ${pct0(P.vol)}, grootste daling ${pct1(P.mdd)}, nu onder top ${pct1(P.fromHi)}.</p>
  ${repDetails('risk-table','Risico per munt',`<div class="tbl-scroll"><table class="rt"><caption class="sr-only">Risico per munt over het afgelopen jaar</caption><tr><th scope="col">Munt</th><th scope="col">Aandeel</th><th scope="col">Beweeglijk­heid</th><th scope="col">Grootste daling</th><th scope="col">Nu onder top</th></tr>
  ${row('Je crypto samen','100%',P,true)}${W.map(x=>row(esc(symOf(x.c)),pct0(x.w*100),x.r)).join('')}</table></div>`)}
  <p class="hint mb-0">Over het afgelopen jaar. <b>Beweeglijkheid</b>: hoe sterk de koers van dag tot dag schommelt, omgerekend naar een jaar (standaarddeviatie); hoger is onrustiger. <b>Grootste daling</b>: het grootste verlies van een top naar een later dal. <b>Nu onder top</b>: hoe ver de koers nu onder de hoogste koers van het jaar staat. "Je crypto samen" gebruikt je huidige verdeling, uitsluitend de laatste aaneengesloten reeks waarin alle munten koersen hebben. Geen ontbrekende dagen ingevuld.${miss?' – = onvoldoende waarnemingen.':''}</p></div>`}
/* ---------- meebewegen met bitcoin (wens W44) ---------- */
// Per munt en voor je crypto samen: hoeveel procent beweegt het gemiddeld als bitcoin 10% beweegt (bèta), en hoe vast
// hangt dat samen (correlatie). Over de dagkoersen van het afgelopen jaar, dezelfde reeksen als het blok Risico.
function btcBeta(a,B){return globalThis.CptFinancialRisk.correlation(a,[...B])}
const corrTxt=c=>c==null?'–':c<=-.8?'sterk tegengesteld':c<=-.5?'matig tegengesteld':c<=-.2?'zwak tegengesteld':c>=.8?'sterk':c>=.5?'matig':c>=.2?'zwak':'bijna geen';
function betaCard(){
  if(settings.privacy)return '<div class="card risk beta"><h2 class="h3">Meebewegen met bitcoin</h2><p class="hint">Verborgen in privacymodus.</p></div>';
  if(portfolio().missing||portfolio().incomplete||portfolio().stale.length)return '<div class="card"><h2 class="h3">Meebewegen met bitcoin</h2><p class="hint">Niet beschikbaar: koersinformatie onvolledig.</p></div>';
  const cs=openCoins(),tot=cs.reduce((s,c)=>s+c.value,0);if(!cs.length||!(tot>0))return '';
  const loading=riskLoad(['bitcoin',...cs.map(c=>c.coinId)]),B=new Map(dailySeries('bitcoin'));
  const W=cs.map(c=>({c,w:c.value/tot,b:btcBeta(dailySeries(c.coinId),B)})),P=btcBeta(pfRiskSeries(W),B);
  const at10=x=>x.beta==null?'–':pct1(-x.beta*10),onlyBtc=cs.length===1&&cs[0].coinId==='bitcoin';
  const row=(name,r,b)=>`<tr><th scope="row">${b?`<b>${name}</b>`:name}</th><td class="${r.beta>0?'down':r.beta<0?'up':''}">${at10(r)}</td><td>${corrTxt(r.corr)}</td></tr>`;
  const lead=P.beta==null?'':onlyBtc?'<p class="risk-lead">Je hebt alleen bitcoin, dus je crypto beweegt precies mee.</p>'
    :`<p class="risk-lead">Als bitcoin 10% daalt, ${P.beta<0?'stijgt':'daalt'} je crypto gemiddeld <b>${pct1(Math.abs(P.beta)*10).replace(/^[+−]/,'')}</b>. ${P.corr>=0.8?'Je munten gaan vrijwel steeds samen met bitcoin op en neer: weinig spreiding.':P.corr>=0.5?'Je munten volgen bitcoin grotendeels, maar niet altijd.':'Je munten volgen bitcoin maar beperkt: dat geeft spreiding.'}</p>`;
  return `<div class="card risk beta"><h2 class="h3">Meebewegen met bitcoin</h2>${lead}
  ${financeHelp('Correlatie en bèta','Correlatie meet hoe sterk dagelijkse koersbewegingen samenhangen. Bèta meet hoe gevoelig de koers gemiddeld is voor bewegingen van bitcoin. Beide zijn historische maatstaven, geen voorspellingen.')}
  ${loading?'<p class="hint">Koersen van het afgelopen jaar ophalen…</p>':''}
  ${repDetails('beta-table','Samenhang per munt',`<div class="tbl-scroll"><table class="rt"><caption class="sr-only">Hoe sterk je munten meebewegen met bitcoin, over het afgelopen jaar</caption><tr><th scope="col">Munt</th><th scope="col">Als bitcoin −10%</th><th scope="col">Samenhang</th></tr>
  ${row('Je crypto samen',P,true)}${W.map(x=>row(esc(symOf(x.c))+(x.c.coinId==='bitcoin'?' <span class="label">(zelf)</span>':''),x.b)).join('')}</table></div>`)}
  <p class="hint mb-0">Over de dagkoersen van het afgelopen jaar. <b>Als bitcoin −10%</b>: hoeveel de munt gemiddeld meebeweegt op een dag dat bitcoin 10% daalt; bij een stijging werkt het andersom. <b>Samenhang</b>: hoe vast dat verband is. Bij <i>sterk</i> beweegt de munt bijna altijd mee; bij <i>zwak</i> gaat hij vaak zijn eigen gang en geeft hij meer spreiding. Dit is een gemiddelde uit het verleden, geen voorspelling.${W.some(x=>x.b.beta==null)?' – = minder dan 30 dagen koersen bekend.':''}</p></div>`}
function riskExtraCard(){
  const head='<div class="card risk-extra"><h2 class="h3">Samenhang en rendement tegenover risico</h2>';
  if(settings.privacy)return head+'<p class="hint">Verborgen in privacymodus.</p></div>';
  const p=portfolio();if(p.missing||p.incomplete||p.stale.length)return head+'<p class="hint">Niet beschikbaar: koersinformatie onvolledig of verouderd.</p></div>';
  const cs=openCoins();if(!cs.length)return '';
  const api=globalThis.CptFinancialRisk,end=Math.floor(Date.now()/DAY),series=cs.map(c=>({c,points:dailySeries(c.coinId)}));
  const rows=series.map(x=>({...x,r:api.returnRisk(x.points,end)}));
  const fmt=v=>Number.isFinite(v)?v.toFixed(2).replace('.',','):'–';
  const pairs=[];const shown=series.slice(0,20);for(let i=0;i<shown.length;i++)for(let j=i+1;j<shown.length;j++){const x=shown[i],y=shown[j];pairs.push({x,y,r:api.correlation(x.points,y.points)})}
  const riskTable='<div class="tbl-scroll"><table class="rt"><caption class="sr-only">Koersrendement tegenover beweeglijkheid</caption><tr><th scope="col">Munt</th><th scope="col">Koersrendement</th><th scope="col">Risico</th><th scope="col">Verhouding</th></tr>'+rows.map(x=>`<tr><th scope="row">${esc(symOf(x.c))}<div class="hint">${x.r.n}/365 dagen</div></th><td>${pct1(x.r.rate==null?null:x.r.rate*100)}</td><td>${pct0(x.r.vol==null?null:x.r.vol*100)}</td><td>${fmt(x.r.ratio)}</td></tr>`).join('')+'</table></div>';
  const pairTable=pairs.length?'<div class="tbl-scroll"><table class="rt"><caption class="sr-only">Onderlinge correlaties</caption><tr><th scope="col">Munten</th><th scope="col">Correlatie</th><th scope="col">Dagen</th></tr>'+pairs.map(x=>`<tr><th scope="row">${esc(symOf(x.x.c))} / ${esc(symOf(x.y.c))}</th><td>${fmt(x.r.corr)}</td><td>${x.r.n}</td></tr>`).join('')+'</table></div>':'<p class="hint">Minimaal twee munten nodig.</p>';
  return head+'<p class="hint">Koersrendement en jaarlijkse beweeglijkheid over dezelfde 365 dagen. Verhouding = koersrendement gedeeld door beweeglijkheid, geen Sharpe-ratio of persoonlijk rendement. Minimaal 80% dagdekking en bekende begin- en eindkoers; bij nulrisico geen verhouding.</p>'+repDetails('risk-return','Rendement tegenover risico',riskTable)+ '<p class="hint">Correlatie: −1 tegengesteld, 0 geen lineaire samenhang, +1 gelijkgericht. Minimaal 30 gemeenschappelijke dagrendementen.</p>'+repDetails('risk-pairs','Onderlinge correlaties',(series.length>20?'<p class="hint">De 20 grootste posities; overige munten niet in deze correlatietabel.</p>':'')+pairTable)+'</div>';
}
function stressCard(){
  const head='<div class="card stress-card"><h2 class="h3">Stressscenario’s</h2>';
  if(settings.privacy)return head+'<p class="hint">Verborgen in privacymodus.</p></div>';
  const p=portfolio();if(p.missing||p.incomplete||p.stale.length||p.cash<0)return head+'<p class="hint">Niet beschikbaar: waardering of kasbasis onvolledig.</p></div>';
  const cs=openCoins();if(!cs.length)return '';
  const api=globalThis.CptFinancialRisk,values=cs.map(c=>c.value),cash=p.hasCash?p.cash:0;
  const cases=[['Alle munten −20%',cs.map(()=>-.2)],['Alle munten −50%',cs.map(()=>-.5)],['Grootste positie −50%',cs.map((_,i)=>i===0?-.5:0)]];
  return head+'<p class="hint">Hypothetische directe koersschokken. Cash blijft gelijk; geen transacties, kosten of voorspellingen.</p><div class="tbl-scroll"><table class="rt"><caption class="sr-only">Stressscenario’s</caption><tr><th scope="col">Scenario</th><th scope="col">Waarde daarna</th><th scope="col">Verandering</th></tr>'+cases.map(([label,shocks])=>{const r=api.stress(values,cash,shocks);return `<tr><th scope="row">${label}</th><td class="m">${r?money(r.after,2):'–'}</td><td class="m ${cls(r?.change)}">${r?signed(r.change):'–'}<div class="hint">${pct1(r?.rate==null?null:r.rate*100)}</div></td></tr>`}).join('')+'</table></div></div>';
}
/* ---------- doelverdeling en herbalanceren (wens W3) ---------- */
// Eén doelverdeling per portefeuille: {id:'alloc-<pf>', items:{coinId|'__cash': procent}}
const allocOf=pf=>live(data.allocs).find(a=>a.id==='alloc-'+pf);
let rebMode='full',rebIn='';
const fmtPP=v=>(v<-0.05?'−':v>0.05?'+':'')+Math.abs(v).toFixed(1).replace('.',',')+'%-pt';
const pctTxt=v=>(Math.round(v*10)/10).toString().replace('.',',')+'%';
function allocKeyInfo(k){if(k==='__cash')return{name:'Cash',sym:'Cash'};const t=data.txs.find(x=>x.coinId===k)||{};return{name:t.name||k,sym:(t.symbol||'').toUpperCase()||t.name||k}}
function allocNow(){
  const p=portfolio(),hc=p.hasCash;
  const cur=[...openCoins().map(c=>({k:c.coinId,name:c.meta.name||c.coinId,sym:symOf(c),v:c.value})),...(hc?[{k:'__cash',name:'Cash',sym:'Cash',v:Math.max(0,p.cash)}]:[])];
  return{cur,total:cur.reduce((s,x)=>s+x.v,0),hc}}
function allocCard(){
  const head=a=>`<div class="row-between kv-h"><h2 class="h-inline h3">Doelverdeling</h2>${curPf()==='__all'?'':`<button type="button" class="link" data-act="editalloc">${a?'Wijzig':'+ Instellen'}</button>`}</div>`;
  if(settings.privacy)return '<div class="card"><h2 class="h3">Doelverdeling</h2><p class="hint">Verborgen in privacymodus.</p></div>';
  if(curPf()==='__all')return `<div class="card">${head()}<p class="hint mb-0">Kies bovenaan één portefeuille om een doelverdeling in te stellen of te bekijken.</p></div>`;
  const a=allocOf(curPf()),{total}=allocNow();
  if(portfolio().missing||portfolio().incomplete||portfolio().stale.length||portfolio().cash<0)return `<div class="card">${head(a)}<p class="hint">Herbalanceren niet beschikbaar: koersinformatie onvolledig.</p></div>`;
  if(!a)return `<div class="card">${head()}<p class="hint mb-0">Leg vast hoe je je geld wilt verdelen, bijvoorbeeld 50% BTC, 30% ETH en 20% cash. Je ziet dan hoeveel je ervan afwijkt en hoeveel je per munt moet bij- of verkopen om weer in balans te komen.</p></div>`;
  if(!(total>0))return `<div class="card">${head(a)}<p class="hint mb-0">Je hebt nu nog geen bezit om te verdelen.</p></div>`;
  return `<div class="card alloc">${head(a)}
  <fieldset class="seg mini"><legend class="sr-only">Manier van herbalanceren</legend><button type="button" data-rebmode="full" class="${rebMode==='full'?'on':''}" aria-pressed="${rebMode==='full'}">Kopen en verkopen</button><button type="button" data-rebmode="buy" class="${rebMode==='buy'?'on':''}" aria-pressed="${rebMode==='buy'}">Alleen bijkopen</button></fieldset>
  <div class="field" id="rebInField"${rebMode==='buy'?'':' hidden'}><label for="reb_in">Bedrag dat je wilt inleggen (€)</label><input type="text" id="reb_in" inputmode="decimal" value="${esc(rebIn)}" placeholder="bijv. 200"></div>
  <output id="rebOut" class="ac-out" for="reb_in" aria-live="polite"></output>
  <p class="hint mb-0">Afwijking: verschil tussen nu en je doel, in procentpunten. Bedragen zonder transactiekosten. Alleen bijkopen verdeelt nieuwe inleg volgens je eigen doel; cash is het deel dat je niet belegt. "Koop" en "Verkoop" openen het transactieformulier, al ingevuld; er wordt pas iets opgeslagen als jij op Opslaan tikt.</p></div>`}
function fillReb(){
  const out=$('#rebOut'),a=allocOf(curPf());if(!out||!a)return;
  inEUR(()=>{
  const {cur,total}=allocNow(),keys=[...new Set([...cur.map(x=>x.k),...Object.keys(a.items)])];
  const targets=Object.values(a.items),sum=targets.reduce((s,v)=>s+v,0);
  if(targets.some(v=>!Number.isFinite(v)||v<0||v>100)||Math.abs(sum-100)>=.05){out.innerHTML='<p class="hint">Doelverdeling ongeldig; stel deze opnieuw in.</p>';return}
  const rows=keys.map(k=>{const c=cur.find(x=>x.k===k),inf=c||allocKeyInfo(k),v=c?.v||0,t=(a.items[k]||0)/sum;return{k,name:inf.name,sym:inf.sym,v,t,now:v/total*100,tgt:t*100}}).filter(r=>r.t>0||r.v>0);
  let A=0;
  if(rebMode==='buy'){
    const entered=/^\s*\d+(?:[,.]\d{1,2})?\s*$/.test(rebIn)?num(rebIn):NaN;
    if(rebIn.trim()===''){out.innerHTML=allocTable(rows,null)+'<p class="hint">Vul het bedrag in dat je wilt inleggen.</p>';return}
    const result=globalThis.CptFinancialRisk.allocateContribution(rows.map(r=>({value:r.v,target:r.t})),entered);
    if(!result){out.innerHTML=allocTable(rows,null)+'<p class="hint">Vul een geldig positief bedrag van minimaal één cent in.</p>';return}
    A=result.amount;rows.forEach((r,i)=>{r.d=result.rows[i].amount;r.after=result.rows[i].after*100});
    const before=Math.max(...rows.map(r=>Math.abs(r.now-r.tgt))),after=Math.max(...rows.map(r=>Math.abs(r.after-r.tgt)));
    out.innerHTML=`<p class="alloc-sum">Nieuwe inleg <b class="m">${money(A,2)}</b> · waarde daarna <b class="m">${money(result.total,2)}</b>. Grootste afwijking: ${pctTxt(before).replace('%','')} → ${pctTxt(after).replace('%','')} procentpunt.</p>${allocTable(rows,true,true)}<p class="hint">Verdeling naar verhouding van de tekorten ten opzichte van het doel na inleg; afgerond op centen. Geen verkoop, kosten of automatische transactie. Koop opent alleen een formulier. Geen garantie dat alle doelen met dit bedrag bereikbaar zijn.</p>`;return;
  }
  rows.forEach(r=>r.d=r.t*total-r.v);
  const buy=rows.filter(r=>r.k!=='__cash'&&r.d>=1).reduce((s,r)=>s+r.d,0),sell=rows.filter(r=>r.k!=='__cash'&&r.d<=-1).reduce((s,r)=>s-r.d,0);
  const worst=rows.reduce((m,r)=>Math.abs(r.now-r.tgt)>Math.abs(m.now-m.tgt)?r:m,rows[0]);
  out.innerHTML=`<p class="alloc-sum">${Math.abs(worst.now-worst.tgt)<1?'<span class="up">✓</span> Je zit overal binnen 1%-punt van je doel.':`Grootste afwijking: <b>${esc(worst.sym)}</b> ${fmtPP(worst.now-worst.tgt)}.`}${rebMode==='buy'?` Je legt <b class="m">${money(A,2)}</b> in.`:buy||sell?` Om in balans te komen: <b class="m">${money(buy,2)}</b> kopen${sell?` en <b class="m">${money(sell,2)}</b> verkopen`:''}.`:''}</p>${allocTable(rows,true)}`});
}
function allocTable(rows,act,contribution=false){
  return `<div class="tbl-scroll"><table class="rt"><caption class="sr-only">Huidige verdeling tegenover je doel${act?', met wat je moet kopen of verkopen':''}</caption><tr><th scope="col">Munt</th><th scope="col">Nu</th><th scope="col">Doel</th>${contribution?'<th scope="col">Na inleg</th>':'<th scope="col">Afwijking<span class="sr-only"> in procentpunten</span></th>'}${act?`<th scope="col">${contribution?'Nieuwe inleg':'Actie'}</th>`:''}</tr>
  ${rows.map(r=>{const dev=r.now-r.tgt;let ac='';
    if(act&&contribution){ac=r.d<=0?'–':r.k==='__cash'?`<span class="m">${money(r.d,2)}</span>`:`<button type="button" class="link" data-act="rebtx" data-rtype="buy" data-coin-id="${esc(r.k)}" data-total="${r.d}">Koop ${money(r.d,2)}</button>`}
    else if(act){if(r.k==='__cash')ac=Math.abs(r.d)<1?'–':`<span class="m">${r.d>0?'+':'−'}${money(Math.abs(r.d),2)}</span>`;
      else if(r.d>=1)ac=`<button type="button" class="link" data-act="rebtx" data-rtype="buy" data-coin-id="${esc(r.k)}" data-total="${(Math.round(r.d*100)/100)}">Koop ${money(r.d,2)}</button>`;
      else if(r.d<=-1)ac=`<button type="button" class="link sell-link" data-act="rebtx" data-rtype="sell" data-coin-id="${esc(r.k)}" data-total="${(Math.round(-r.d*100)/100)}">Verkoop ${money(-r.d,2)}</button>`;
      else ac='–'}
    return `<tr><th scope="row">${esc(r.sym)}${r.t===0?'<div class="note-xs label">geen doel</div>':''}</th><td class="m">${pctTxt(r.now)}<div class="note-xs label m">${money(r.v,2)}</div></td><td>${pctTxt(r.tgt)}</td>${contribution?`<td class="m">${pctTxt(r.after)}</td>`:`<td class="${Math.abs(dev)<1?'':'warn-mark'}">${fmtPP(dev).replace('%-pt','')}</td>`}${act?`<td>${ac}</td>`:''}</tr>`}).join('')}</table></div>`}
function initAlloc(){
  const card=$('.alloc');if(!card)return;
  card.querySelectorAll('[data-rebmode]').forEach(b=>b.onclick=()=>{rebMode=b.dataset.rebmode;card.querySelectorAll('[data-rebmode]').forEach(x=>{x.classList.toggle('on',x===b);x.setAttribute('aria-pressed',x===b)});
    $('#rebInField').hidden=rebMode!=='buy';fillReb();if(rebMode==='buy')$('#reb_in').focus()});
  const i=$('#reb_in');if(i)i.oninput=()=>{rebIn=i.value;fillReb()};
  fillReb()}
function openAlloc(){
  const a=allocOf(curPf()),{cur,total}=allocNow(),keys=cur.map(x=>x.k);if(a)for(const k in a.items)if(!keys.includes(k))keys.push(k);
  if(!keys.length){toast('Voeg eerst munten toe aan je portefeuille');return}
  const info=k=>cur.find(x=>x.k===k)||{...allocKeyInfo(k),v:0};
  openSheet(`<h2 class="h3">Doelverdeling${multiPf()?' – '+esc(pfName(curPf())):''}</h2><p class="mt-0 hint">Vul per munt het percentage in dat je wilt aanhouden. Samen moet het 100% zijn. Laat een munt op 0 als je hem helemaal wilt afbouwen.</p>
  <form class="js-form" novalidate>
  <div class="two"><button type="button" class="btn sec" data-allocfill="now">Huidige verdeling</button><button type="button" class="btn sec" data-allocfill="equal">Gelijk verdelen</button></div>
  ${keys.map((k,i)=>{const x=info(k);return `<div class="field alloc-f"><label for="al_${i}">${esc(x.name)}${x.sym&&x.sym!==x.name?` <span class="label">${esc(x.sym)}</span>`:''}<span class="label note-sm"> · nu ${total>0?pctTxt(x.v/total*100):'0%'}</span></label><input type="text" id="al_${i}" data-k="${esc(k)}" data-now="${total>0?(x.v/total*100).toFixed(1):0}" inputmode="decimal" value="${a?.items[k]!=null?plainNum(a.items[k]):''}" placeholder="0"></div>`}).join('')}
  <p class="alloc-total">Totaal: <output id="al_sum">0%</output></p>
  <button type="submit" class="btn" data-act="savealloc">Opslaan</button></form>
  ${a?'<button type="button" class="btn danger" data-act="delalloc">Doelverdeling verwijderen</button>':''}`);
  const ins=[...document.querySelectorAll('[id^="al_"][data-k]')],sum=()=>{const s=ins.reduce((t,i)=>t+(num(i.value)||0),0);$('#al_sum').textContent=pctTxt(s);$('#al_sum').className=Math.abs(s-100)<0.05?'up':'warn-mark'};
  ins.forEach(i=>i.oninput=sum);
  document.querySelectorAll('[data-allocfill]').forEach(b=>b.onclick=()=>{
    if(b.dataset.allocfill==='now')ins.forEach(i=>i.value=String(+i.dataset.now).replace('.',','));
    else{const n=ins.length,base=Math.floor(1000/n)/10;ins.forEach((i,j)=>i.value=String(j===0?Math.round((100-base*(n-1))*10)/10:base).replace('.',','))}
    // afronden kan net naast 100 uitkomen: verschil bij de grootste
    const s=ins.reduce((t,i)=>t+(num(i.value)||0),0);if(Math.abs(s-100)>=0.05&&ins.length){const big=ins.reduce((m,i)=>(num(i.value)||0)>(num(m.value)||0)?i:m);big.value=String(Math.round(((num(big.value)||0)+100-s)*10)/10).replace('.',',')}
    sum()});
  sum();ins[0]?.focus();
}
function saveAlloc(){
  const ins=[...document.querySelectorAll('[id^="al_"][data-k]')],items={};let s=0;
  for(const i of ins){const v=i.value.trim()===''?0:num(i.value);if(!(v>=0&&v<=100))return fieldErr(i.id,'Vul een percentage tussen 0 en 100 in');if(v>0)items[i.dataset.k]=v;s+=v}
  if(Math.abs(s-100)>=0.05)return fieldErr(ins[ins.length-1].id,`Samen is het nu ${pctTxt(s)}; dat moet 100% zijn`);
  const pf=curPf(),id='alloc-'+pf,L=data.allocs||(data.allocs=[]),e=L.find(x=>x.id===id),now=Date.now();
  if(e){e.items=items;e.mod=now;delete e.del}else L.push({id,items,mod:now,...(pf!=='main'?{pf}:{})});
  saveData();closeSheet();render();toast('Doelverdeling opgeslagen')}
const repDetailOpen=new Map();
// W37: native disclosure, no hover dependency or new financial calculation.
const financeHelpOpen=new Map();
// Native toggle is asynchronous; capture the live DOM synchronously before replacing it.
function rememberFinanceHelp(){document.querySelectorAll('#view .finance-help').forEach(el=>financeHelpOpen.set(el.dataset.financeHelp,el.open))}
function financeHelp(label,description){return `<details class="finance-help" data-finance-help="${esc(label)}"${financeHelpOpen.get(label)?' open':''}><summary>ⓘ ${esc(label)}</summary><p class="hint">${esc(description)}</p></details>`}
document.addEventListener('toggle',e=>{if(e.target.isConnected&&e.target.matches?.('.finance-help'))financeHelpOpen.set(e.target.dataset.financeHelp,e.target.open);if(e.target.isConnected&&e.target.matches?.('.rep-details')){if(e.target.dataset.calm==='yes')repDetailOpen.set(e.target.dataset.repDetail,e.target.open);if(e.target.open)markScrollers()}},true);
function repDetails(id,label,html){
  const calm=settings.density==='calm'||(settings.density!=='full'&&calmHomeMedia.matches);
  return `<details class="rep-details" data-rep-detail="${id}" data-calm="${calm?'yes':'no'}"${!calm||repDetailOpen.get(id)?' open':''}><summary>${label}</summary>${html}</details>`;
}
// Performance uses the existing FIFO and cash basis; never rewrites source records.
// Zero opening cash per portfolio. Explicit cash administration is checked
// independently of the current selection. Legacy crypto-only portfolios retain
// their historical implicit external-flow calculation, but expose conflicts too.
function cashFundingDiagnostics(txs,now=Date.now(),{includeImplicit=false}={}){
  const active=txs.filter(t=>txTime(t)<=now),cashPf=new Set(active.filter(t=>isCash(t.type)).map(pfOf)),balances=new Map(),issues=new Map();
  const effect=t=>globalThis.CptFinancialCash.cashEffect(t,{noCashPf:()=>false,txTotal,isOther});
  for(const t of active.slice().sort((a,b)=>txTime(a)-txTime(b)||(a.created||0)-(b.created||0)||String(a.id).localeCompare(String(b.id)))){
    const pf=pfOf(t);if(!includeImplicit&&!cashPf.has(pf))continue;
    const before=balances.get(pf)??0,delta=effect(t)[0],c=before+delta;balances.set(pf,c);
    if(!Number.isFinite(c)||c<-.005){
      let issue=issues.get(pf);if(!issue){issue={pf,tx:t,minimum:Number.isFinite(c)?c:null,implicit:!cashPf.has(pf),conflicts:[]};issues.set(pf,issue)}
      if(Number.isFinite(c)&&issue.minimum!==null)issue.minimum=Math.min(issue.minimum,c);
      if(!Number.isFinite(c)||delta<0||!issue.conflicts.length)issue.conflicts.push({tx:t,before,delta,after:c});
      issue.recoveredAt=null;
    }else if(issues.has(pf)&&issues.get(pf).recoveredAt==null){issues.get(pf).recoveredAt=txTime(t)}
  }
  return [...issues.values()];
}
function performanceBasis(p,now){
  const api=globalThis.CptFinancialPerformance,txs=TX().filter(t=>txTime(t)<=now);
  const flows=api.externalFlows(txs,{now,txTime,pfOf,isCash,txTotal});
  const bad=reason=>({reason,flows});
  if(!flows||!flows.length)return bad('insufficient');
  if(p.incomplete||p.missing||p.stale.length)return bad('unknown');
  const hc=p.hasCash,effect=fixedCashEffect(now);
  // Check cash separately per portfolio: aggregate cash can conceal an unfunded account.
  if(cashFundingDiagnostics(txs,now).length)return bad('opening-cash');
  const terminal=hc?p.total:p.value;
  return {flows,txs,hc,effect,terminal,reason:null};
}
// A separately labelled partial index starts from a measured positive
// portfolio value, after every explicit cash portfolio has recovered.
// This baseline is a computational normalization, never a stored cash flow.
function partialPerformanceAfterConflict(S,now){
  const api=globalThis.CptFinancialPerformance,txs=TX().filter(t=>txTime(t)<=now),issues=cashFundingDiagnostics(txs,now);
  if(!issues.length||issues.some(i=>!Number.isFinite(i.recoveredAt)))return null;
  const recovered=Math.max(...issues.map(i=>i.recoveredAt)),first=(Math.floor(recovered/DAY)+1)*DAY;
  if(first>=now||now-first>5000*DAY)return null;
  const flows=api.externalFlows(txs,{now,txTime,pfOf,isCash,txTotal});if(!flows)return null;
  const effect=fixedCashEffect(now),cash=globalThis.CptFinancialCash.cashTimeline(txs,{at:now,txTime,effect}),flowMap=new Map(),cache=indexChartCache(chartCache);
  for(const f of flows)if(f.ts>first)flowMap.set(f.ts,(flowMap.get(f.ts)||0)+f.amount);
  const grid=new Set([first,now,...txs.map(txTime).filter(t=>t>first)]);
  for(let t=first+DAY;t<now;t+=DAY)grid.add(t);
  const points=[...grid].sort((a,b)=>a-b).map(ts=>{
    let value=cash(ts).cash,unknown=false,estimated=false;
    for(const id in S){const st=S[id],i=lastAtOrBefore(st,ts);if(i<0)continue;const [,qty,,,incomplete]=st[i];if(incomplete){unknown=true;continue}if(qty<=1e-12)continue;
      const q=chartValuation(id,ts,now,[],cache[id]||{});if(q.status==='unknown'){unknown=true;continue}
      value+=qty*q.price;estimated=estimated||q.status!=='observed';
    }
    return {ts,value,flow:flowMap.get(ts)||0,unknown,estimated};
  });
  const opening=points[0];if(opening.unknown||opening.estimated||!Number.isFinite(opening.value)||opening.value<=0)return null;
  // Normalize at the actual opening valuation; all subsequent flows remain unchanged.
  const twr=api.linkedReturn([{...opening,flow:opening.value},...points.slice(1)]);
  if(twr.rate===null)return null;
  return {first,recovered,twr,draw:api.drawdown(twr.index)};
}
function performanceReport(S,p,now){
  const api=globalThis.CptFinancialPerformance,b=performanceBasis(p,now),{flows,txs,hc,effect,terminal}=b;
  if(b.reason){
    let xirr={rate:null,reason:b.reason};
    if(b.reason==='opening-cash'){
      const active=TX().filter(t=>txTime(t)<=now),issues=cashFundingDiagnostics(active,now),cashPf=new Set(active.filter(t=>isCash(t.type)).map(pfOf)),balances=new Map();
      for(const t of active){if(!cashPf.has(pfOf(t)))continue;const delta=globalThis.CptFinancialCash.cashEffect(t,{noCashPf:()=>false,txTotal,isOther})[0];balances.set(pfOf(t),(balances.get(pfOf(t))||0)+delta)}
      // Do not assume missing funding, do not hide a currently unfunded portfolio.
      if(issues.length&&p.hasCash&&[...balances.values()].every(v=>Number.isFinite(v)&&v>=-.005)&&Number.isFinite(p.total)&&p.total>=0){
        const provisional=api.xirr(flows,p.total,now);
        if(provisional.rate!==null)xirr={...provisional,provisional:true};
      }
    }
    return {xirr,twr:{rate:null,index:[],reason:b.reason},draw:null,flows,cashConflict:b.reason==='opening-cash',partial:b.reason==='opening-cash'?partialPerformanceAfterConflict(S,now):null};
  }
  const xirr=api.xirr(flows,terminal,now);
  const first=Math.min(...txs.map(txTime)),flowMap=new Map();
  for(const f of flows)flowMap.set(f.ts,(flowMap.get(f.ts)||0)+f.amount);
  // Daily observations plus all transaction timestamps; no invented intraday market prices.
  // Bound the synchronous work; XIRR remains available even if the historical chain is too long.
  if(now-first>5000*DAY)return {xirr,twr:{rate:null,index:[],reason:'history-limit'},draw:null,flows};
  const grid=new Set([first,now,...txs.map(txTime)]);
  for(let t=(Math.floor(first/DAY)+1)*DAY;t<now;t+=DAY)grid.add(t);
  const cash=hc?globalThis.CptFinancialCash.cashTimeline(txs,{at:now,txTime,effect}):null;
  const points=[...grid].sort((a,b)=>a-b).map(ts=>{
    let value=cash?cash(ts).cash:0,unknown=false,estimated=false;
    for(const id in S){const st=S[id],i=lastAtOrBefore(st,ts);if(i<0)continue;const [,qty,,,incomplete]=st[i];if(incomplete){unknown=true;continue}if(qty<=1e-12)continue;
      const q=chartValuation(id,ts,now);if(q.status==='unknown'){unknown=true;continue}
      value+=qty*q.price;estimated=estimated||q.status!=='observed';
    }
    return {ts,value,flow:flowMap.get(ts)||0,unknown,estimated};
  });
  const twr=api.linkedReturn(points);
  return {xirr,twr,draw:api.drawdown(twr.index),flows,first};
}
function cashRecoveryHTML(now){
  if(settings.privacy)return '';
  const issues=cashFundingDiagnostics(TX(),now,{includeImplicit:true});
  if(!issues.length)return '';
  const fmt=t=>esc(fmtDate(new Date(txTime(t)).toISOString()));
  return `<section class="cash-recovery"><h3>Kasconflicten</h3><p class="hint">Beginsaldo per portefeuille: € 0,00. Hieronder staan transacties die een negatieve kasstand veroorzaken of vergroten. Controleer datum, tijd, bedrag en kosten tegen het echte afschrift. De laagste stand is geen voorgesteld stortingsbedrag.</p>${issues.map(x=>`<p class="hint"><b>${esc(pfName(x.pf))}</b> · laagste geregistreerde stand <span class="m down">${money(x.minimum,2)}</span>.${x.implicit?' Geen kasboekingen aanwezig; bestaande crypto-only berekening gebruikt aankopen/verkopen als externe kasstromen.':''}</p><div class="tbl-scroll"><table class="rt cash-conflicts"><caption class="sr-only">Kasconflicten ${esc(pfName(x.pf))}</caption><tr><th>Transactie</th><th>Vóór</th><th>Mutatie</th><th>Na</th></tr>${x.conflicts.map(c=>`<tr><th scope="row"><button type="button" class="link" data-tx="${esc(c.tx.id)}">${fmt(c.tx)} · ${esc(TYPE_L[c.tx.type]||c.tx.type)}</button></th><td class="m ${cls(c.before)}">${money(c.before,2)}</td><td class="m ${cls(c.delta)}">${signed(c.delta)}</td><td class="m down">${money(c.after,2)}</td></tr>`).join('')}</table></div><button type="button" class="link" data-act="cashrecover" data-id="${esc(x.tx.id)}">Ontbrekende storting invoeren</button>`).join('')}<p class="hint">Het formulier begint leeg; datum en bedrag moeten overeenkomen met het werkelijke afschrift. Geen automatische boeking.</p></section>`;
}
function performanceCard(S,p,now){
  const heading='<div class="card rep-performance"><h2 class="h3">Rendementsmethoden</h2>';
  if(settings.privacy)return heading+'<p class="hint">Persoonlijk rendement verborgen in privacymodus.</p></div>';
  const r=performanceReport(S,p,now),reason=k=>({'insufficient':'Onvoldoende kasstromen of historie.','ambiguous':'Meerdere tekenwisselingen in kasstromen; geen unieke XIRR gegarandeerd.','unknown':'Koersinformatie of financiële stand onvolledig.','opening-cash':'Kasconflict: een geregistreerde transactie leidt tot een negatieve kasstand. Zie de betrokken transacties hieronder.','history-limit':'Historie te lang voor deze dagberekening.','no-opening-capital':'Geen vastgestelde openingsinleg.','negative-capital':'Negatieve kapitaalbasis.','restart-after-total-loss':'Nieuwe inleg na volledig verlies; geen doorlopende rendementsreeks.','out-of-range':'Geen oplossing binnen het rekenbereik.'}[k]||'Geen betrouwbaar resultaat.');
  const row=(label,v,why,approx=false)=>`<div><span class="label">${label}</span><b class="${cls(v)}">${v==null?'–':(approx?'≈ ':'')+pct(v*100)}</b></div>${v==null?`<p class="hint">${reason(why)}</p>`:''}`;
  return heading+`<p class="hint">Sinds de eerste geregistreerde transactie, in euro.</p><div class="kv">
  ${row(r.xirr.provisional?'XIRR · per jaar (voorlopig)':'XIRR · per jaar',r.xirr.rate,r.xirr.reason,!!r.xirr.provisional)}
  ${r.xirr.provisional?'<p class="hint">Voorlopige XIRR op basis van uitsluitend geregistreerde externe kasstromen en actuele eindwaarde. Historische kasconflicten zijn niet opgelost; ontbrekende boekingen kunnen dit resultaat wijzigen.</p>':''}
  ${row('TWR · cumulatief',r.twr.rate,r.twr.reason,true)}
  ${row('Onder hoogste rendementsindex',r.draw?.current,r.twr.reason,true)}
  ${row('Grootste daling',r.draw?.max,r.twr.reason,true)}
  </div>${r.cashConflict?`<p class="hint">Een geregistreerd kassaldo wordt onderweg negatief. Het beginsaldo is € 0,00. Controleer de betrokken transacties in Analyse → Administratie → Controle. Koersen verversen of synchroniseren vult geen ontbrekende kasboekingen aan.</p>`:''}${r.draw?`<p class="hint">Laatste top: ${fmtDate(new Date(r.draw.peakAt).toISOString())}.</p>`:''}
  ${r.partial?`<section class="partial-performance"><h3>Rendement na kasconflict (voorlopig)</h3><p class="hint">Vanaf ${esc(fmtDate(new Date(r.partial.first).toISOString()))}, na herstel van de geregistreerde kasstanden. De eerdere historie blijft in conflict; dit is geen rendement sinds de eerste transactie. Geen kasboeking toegevoegd. ${r.partial.twr.estimated?'De deelperiode bevat geschatte koersen.':''}</p><div class="kv">${row('TWR · deelperiode',r.partial.twr.rate,null,true)}${row('Onder hoogste index · deelperiode',r.partial.draw?.current,null,true)}${row('Grootste daling · deelperiode',r.partial.draw?.max,null,true)}</div></section>`:''}
  ${cashRecoveryHTML(now)}
  ${financeHelp('XIRR en TWR','XIRR is het jaarlijkse geldgewogen rendement. TWR koppelt deelperioden na correctie voor externe inleg. De TWR en drawdown hier zijn benaderingen op basis van dagkoersen en beschikbare koersen bij transacties. De bestaande % Totaal-grafiek blijft ongerealiseerd resultaat, geen TWR.')}
  <p class="hint">TWR en drawdown zijn benaderingen; geen intradaywaardering. ${r.twr.estimated?'De reeks bevat geschatte of verouderde koersen.':''}</p></div>`;
}
function rateBenchmarkCard(){
  const heading='<div class="card rate-benchmark"><h2 class="h3">Sparen en inflatie</h2>';
  if(settings.privacy)return heading+'<p class="hint">Persoonlijke vergelijking verborgen in privacymodus.</p></div>';
  const field=(id,label,v)=>`<div class="field"><label for="${id}">${label} (% per jaar)</label><input id="${id}" type="number" inputmode="decimal" min="-99.99" max="100" step="0.01" value="${Number.isFinite(v)&&v>-100&&v<=100?v:''}" placeholder="Vul zelf in"></div>`;
  return heading+`<p class="hint">Simulatie sinds de eerste externe kasstroom, met dezelfde inleg en opnames. Vul zelf een constante effectieve jaarrente en inflatie in.</p>${field('rb_savings','Spaarrente',settings.benchSavings)}${field('rb_inflation','Inflatie',settings.benchInflation)}<button type="button" class="btn" id="rb_apply">Berekenen en bewaren</button><div id="rb_result" class="mt-10" aria-live="polite"></div>${financeHelp('Sparen en koopkracht','Het inflatiebedrag is de nominale waarde die nodig zou zijn voor koopkrachtbehoud bij het gekozen constante percentage. Geen historische inflatiecijfers, belastingen of spaarkosten. Een ongedekte opname maakt de simulatie onmogelijk.')}</div>`;
}
function initRateBenchmark(){
  const out=$('#rb_result'),button=$('#rb_apply');if(!out||!button)return;
  const calc=()=>inEUR(()=>{
    if(settings.privacy){out.textContent='Persoonlijke vergelijking verborgen in privacymodus.';return}
    const now=Date.now(),b=performanceBasis(portfolio(),now);
    if(b.reason){out.innerHTML='<p class="hint">Vergelijking niet beschikbaar: onvolledige kasbasis, waardering of kasstromen.</p>';return}
    const api=globalThis.CptFinancialPerformance;
    const row=(label,rate)=>{if(!Number.isFinite(rate)||rate<=-100||rate>100)return `<div><span class="label">${label}</span><b>Niet ingesteld</b></div>`;const r=api.benchmark(b.flows,rate/100,now);return `<div><span class="label">${label} (${pct(rate)})</span><b class="m">${r.value==null?'–':money(r.value,2)}</b></div>${r.value==null?'<p class="hint">Simulatie niet mogelijk; controleer of alle opnames gedekt zijn.</p>':`<div><span class="label">Verschil portefeuille</span><b class="m ${cls(b.terminal-r.value)}">${signed(b.terminal-r.value)}</b></div>`}`};
    out.innerHTML=`<div class="kv"><div><span class="label">Portefeuille nu</span><b class="m">${money(b.terminal,2)}</b></div>${row('Sparen',settings.benchSavings)}${row('Koopkrachtbehoud',settings.benchInflation)}</div>`;
  });
  button.onclick=()=>{const vals=[];for(const id of ['rb_savings','rb_inflation']){const el=$('#'+id);if(el.validity.badInput||!el.checkValidity())return fieldErr(id,'Vul een percentage van −99,99 tot 100 in.');vals.push(el.value===''?null:el.valueAsNumber)}[settings.benchSavings,settings.benchInflation]=vals;saveSettings();calc()};
  calc();
}
function coinDrawdownCard(now){
  const heading='<div class="card coin-drawdown"><h2 class="h3">Daling vanaf de top per munt</h2>';
  if(settings.privacy)return heading+'<p class="hint">Verborgen in privacymodus.</p></div>';
  const api=globalThis.CptFinancialPerformance,rows=coinIds().map(id=>{const c=computeCoin(id),q=quoteQuality(prices[id],now),map=new Map();for(const p of Object.values(data.hist?.[id]||{})){if(Number.isFinite(p[0])&&p[0]<now&&Number.isFinite(p[1])&&p[1]>0)map.set(p[0],p[1])}if(q.status==='observed'&&q.price>0)map.set(now,q.price);const pts=[...map].sort((a,b)=>a[0]-b[0]);return {c,from:pts[0]?.[0],r:q.status==='observed'?api.priceDrawdown(pts):null}});
  const date=ts=>ts==null?'–':new Date(ts).toLocaleDateString('nl-NL');
  return heading+'<p class="hint">Op basis van alle beschikbare archiefkoersen en een actuele koers; niet noodzakelijk de hoogste koers ooit. Ontbrekende dagen kunnen toppen en dalen missen.</p>'+repDetails('coin-drawdown','Daling per munt',`<div class="tbl-scroll"><table class="rt"><caption class="sr-only">Koersdaling per munt</caption><tr><th scope="col">Munt</th><th scope="col">Nu onder top</th><th scope="col">Grootste daling</th><th scope="col">Topdatum</th></tr>${rows.map(x=>`<tr><th scope="row">${esc(symOf(x.c))}<div class="hint">Vanaf ${date(x.from)}</div></th><td>${x.r?pct(x.r.current*100):'–'}</td><td>${x.r?pct(x.r.max*100):'–'}</td><td>${date(x.r?.peakAt)}</td></tr>`).join('')}</table></div>` )+'</div>';
}
function costsCard(now){
  const heading='<div class="card rep-costs"><h2 class="h3">Kostenoverzicht</h2>';if(settings.privacy)return heading+'<p class="hint">Verborgen in privacymodus.</p></div>';
  const rows=TX().filter(t=>txTime(t)<=now).map(t=>({year:new Date(txTime(t)).getFullYear(),account:t.acct||'Niet ingevuld',type:t.type,fee:t.fee??0,feeQty:t.feeQty,gross:t.type==='buy'?t.qty*t.price:0}));
  const r=globalThis.CptFinancialPerformance.feeSummary(rows);if(!r)return heading+'<p class="hint">Kosten niet betrouwbaar door ongeldige invoer.</p></div>';
  return heading+`<div class="kv"><div><span class="label">Geregistreerde eurokosten</span><b class="m">${money(r.total,2)}</b></div><div><span class="label">Aankoopkosten / bruto aankopen</span><b>${r.bought>0?pct(r.buyFees/r.bought*100):'–'}</b></div></div><p class="hint">Netwerkkosten in munten niet omgerekend of meegeteld (${r.networkCount} overboekingen). Geen schatting van spread.</p>`+repDetails('fee-groups','Per jaar en broker',`<div class="tbl-scroll"><table class="rt"><caption class="sr-only">Kosten per jaar en broker</caption><tr><th scope="col">Jaar</th><th scope="col">Broker / wallet</th><th scope="col">Kosten</th><th scope="col">Koopkosten %</th></tr>${r.groups.sort((a,b)=>b.year-a.year||a.account.localeCompare(b.account)).map(g=>`<tr><td>${g.year}</td><th scope="row">${esc(g.account)}</th><td class="m">${money(g.total,2)}</td><td>${g.bought>0?pct(g.buyFees/g.bought*100):'–'}</td></tr>`).join('')}</table></div>` )+'</div>';
}
function salesCard(now){
  const heading='<div class="card rep-sales"><h2 class="h3">Verkoopanalyse</h2>';if(settings.privacy)return heading+'<p class="hint">Verborgen in privacymodus.</p></div>';
  const rows=[];for(const id of coinIds()){const c=computeCoin(id);for(const t of c.txs)if(t.type==='sell'&&txTime(t)<=now)rows.push({name:t.name||id,ts:txTime(t),pl:c.sellInfo[t.id]?.pl})}
  const r=globalThis.CptFinancialPerformance.saleSummary(rows),known=r.wins+r.losses+r.flat;
  if(!rows.length)return heading+'<p class="hint">Nog geen verkopen.</p></div>';
  const extreme=(label,x)=>`<div><span class="label">${label}</span><b>${x?esc(x.name)+' · '+signed(x.pl):'–'}</b></div>`;
  return heading+`<p class="hint">Gerealiseerd FIFO-resultaat per verkoop na kosten; overboekingen tellen niet mee. Resultaten binnen een halve cent gelden als neutraal.</p><div class="kv"><div><span class="label">Winstgevende verkopen</span><b>${r.wins} van ${known}${known?' ('+pct0(100*r.wins/known)+')':''}</b></div><div><span class="label">Verlies / neutraal</span><b>${r.losses} / ${r.flat}</b></div><div><span class="label">Gemiddelde winst</span><b class="m ${cls(r.avgWin)}">${signed(r.avgWin)}</b></div><div><span class="label">Gemiddeld verlies</span><b class="m ${cls(r.avgLoss)}">${signed(r.avgLoss)}</b></div>${extreme('Beste verkoop',r.best)}${extreme('Slechtste verkoop',r.worst)}</div>${r.unknown?'<p class="hint">'+r.unknown+' verkopen zonder betrouwbaar FIFO-resultaat uitgesloten.</p>':''}</div>`;
}
// W23: evaluate each portfolio independently using the phase-4 cash-flow convention.
function portfolioComparisonRows(now=Date.now()){
  const api=globalThis.CptFinancialPerformance;
  return pfList().map(pf=>withPf(pf.id,()=>{
    const txs=TX().filter(t=>txTime(t)<=now);
    if(!txs.length)return {id:pf.id,name:pf.name,value:0,net:0,result:null,annual:null,status:'Geen transacties'};
    const p=portfolio(),b=performanceBasis(p,now);
    const flows=b.flows,net=Array.isArray(flows)?flows.reduce((s,f)=>s+f.amount,0):null;
    const known=!p.missing&&!p.incomplete&&!p.stale.length&&b.reason!=='opening-cash'&&(!p.hasCash||(!b.reason&&p.cash>=0));
    const value=known?(p.hasCash?p.total:p.value):null;
    const valid=!b.reason&&Number.isFinite(net)&&Number.isFinite(value);
    const irr=valid?api.xirr(flows,value,now):{rate:null,reason:b.reason};
    const status=b.reason==='opening-cash'?'Historisch kasconflict':p.missing||p.incomplete?'Waardering onvolledig':p.stale.length?'Koers verouderd':b.reason==='insufficient'?'Geen externe kasstromen':!valid?'Onvolledige kasbasis':irr.rate==null?'Jaarrendement niet beschikbaar':'';
    return {id:pf.id,name:pf.name,value,net:Number.isFinite(net)&&b.reason!=='opening-cash'?net:null,result:valid?value-net:null,annual:irr.rate,status};
  }));
}
function portfolioComparisonCard(){
  const head='<div class="card pf-comparison"><h2 class="h3">Portefeuilles naast elkaar</h2>';
  if(settings.privacy)return head+'<p class="hint">Verborgen in privacymodus.</p></div>';
  if(!multiPf())return head+'<p class="hint">Maak een tweede portefeuille aan in Instellingen om te vergelijken.</p></div>';
  const rows=portfolioComparisonRows(),fmt=v=>Number.isFinite(v)?money(v,2):'–';
  return head+'<p class="hint">Alle afzonderlijke portefeuilles, ongeacht de selectie hierboven. Netto-inleg = externe stortingen min opnames, of netto aankopen min verkopen zonder kasregistratie. Resultaat = waarde min netto-inleg. Jaarrendement is XIRR en houdt rekening met de timing van kasstromen.</p><div class="tbl-scroll"><table class="rt"><caption class="sr-only">Financiële vergelijking per portefeuille</caption><tr><th scope="col">Portefeuille</th><th scope="col">Netto-inleg</th><th scope="col">Waarde</th><th scope="col">Resultaat</th><th scope="col">XIRR/jaar</th></tr>'+rows.map(r=>`<tr><th scope="row">${esc(r.name)}${r.status?'<div class="hint">'+esc(r.status)+'</div>':''}</th><td class="m">${fmt(r.net)}</td><td class="m">${fmt(r.value)}</td><td class="m ${cls(r.result)}">${Number.isFinite(r.result)?signed(r.result):'–'}</td><td>${pct1(r.annual==null?null:r.annual*100)}</td></tr>`).join('')+'</table></div><p class="hint">Geen rangschikking of beleggingsadvies. Ontbrekende of verouderde koersen en onvolledige openingskas blokkeren resultaat en rendement; netto-inleg kan wel bekend zijn. Een streepje betekent niet beschikbaar.</p></div>';
}
function reportingBasis(now){
  const txs=TX().filter(t=>txTime(t)<=now),S={};
  coinIds().forEach(id=>S[id]=coinStates(id));
  const hc=txs.some(t=>isCash(t.type)),flows=globalThis.CptFinancialPerformance.externalFlows(txs,{now,txTime,pfOf,isCash,txTotal});
  let invalidAt=Infinity;
  for(const issue of cashFundingDiagnostics(txs,now))invalidAt=Math.min(invalidAt,txTime(issue.tx));
  return {S,hc,flows,invalidAt,rows:txs.map(t=>({ts:txTime(t),fee:t.fee??0,type:t.type,feeQty:t.feeQty}))};
}
function reportingPeriod(start,limit,now=Date.now(),basis=reportingBasis(now),includeContributions=true){
  const end=Math.min(limit,now+1);
  if(end<=start)return null;
  const {S,hc,flows,rows,invalidAt}=basis,o1=snapshot(start-1,S,now),o2=snapshot(end-1,S,now);
  const quality=o=>o.unknown.length?'unknown':o.missing.length?'estimated':'observed';
  const summary=globalThis.CptFinancialReporting.periodSummary({start,end,opening:{value:hc?o1.total:o1.crypto,status:quality(o1)},closing:{value:hc?o2.total:o2.crypto,status:quality(o2)},flows,rows,cashBasisKnown:invalidAt>=end});
  return {summary,o1,o2,hc,now,provisional:end<limit,contributions:includeContributions?coinContrib(start-1,end-1,now):[]};
}

function monthlyClosingCard(){
  if(settings.privacy)return '';
  const now=Date.now(),end=pStart('month',now),start=pStart('month',end-1),pf=curPf(),key=JSON.stringify([pf,end]);
  if(Array.isArray(settings.closingSeen)&&settings.closingSeen.includes(key))return '';
  if(!TX().some(t=>txTime(t)<end))return '';
  const r=reportingPeriod(start,end,now);if(!r)return '';
  const v=r.summary,fmt=(n,sign=false)=>n===null?'Onbekend':(sign?signed(n):money(n,2)),known=r.contributions.every(x=>x.v!==null&&!x.est);
  const best=known?r.contributions.find(x=>x.v>0):null,worst=known?[...r.contributions].reverse().find(x=>x.v<0):null;
  const goals=goalsHTML(true);
  return `<section class="card monthly-closing"><div class="row-between"><h2 class="h3">Maandafsluiting · ${esc(pLabel('month',start,true))}</h2><button type="button" class="link" data-act="closingdismiss">Sluiten</button></div>
  <p class="hint">${v.quality==='unknown'?'Onvolledige gegevens':v.quality==='estimated'?'Geschatte waardering':'Waargenomen koersen'}</p>
  <table class="rt"><caption class="sr-only">Samenvatting afgelopen maand</caption><tr><th scope="row">Resultaat</th><td class="m">${v.quality==='estimated'?'≈ ':''}${fmt(v.result,true)}</td></tr><tr><th scope="row">Netto-inleg</th><td class="m">${fmt(v.net,true)}</td></tr><tr><th scope="row">Kosten in euro</th><td class="m">${fmt(v.fees)}</td></tr></table>
  ${v.networkFees?'<p class="hint">Netwerkkosten in munten niet inbegrepen.</p>':''}${best?`<p class="hint">Beste bijdrage: ${esc(best.sym)} ${signed(best.v)}</p>`:''}${worst?`<p class="hint">Slechtste bijdrage: ${esc(worst.sym)} ${signed(worst.v)}</p>`:''}
  ${goals?'<h3>Doelen – huidige stand</h3>'+goals:''}<button type="button" class="btn sec" data-act="closingdetails">Volledige afsluiting</button></section>`;
}
function reportPeriodSelection(now=Date.now()){
  const unit=settings.closingUnit==='year'?'year':'month',current=pStart(unit,now);
  const previous=pStart(unit,current-1),first=Math.min(now,...TX().map(txTime).filter(t=>t<=now));
  const min=Math.min(previous,pStart(unit,first));
  const at=Math.max(min,Math.min(current,Number.isFinite(+settings.closingAt)&&+settings.closingAt>0?pStart(unit,+settings.closingAt):previous));
  return {unit,at,min,current,end:pNext(unit,at)};
}

function closingCard(){
  if(settings.privacy)return '<div class="card"><h2 class="h3">Periodeafsluiting</h2><p class="hint">Verborgen in privacymodus.</p></div>';
  const now=Date.now(),sel=reportPeriodSelection(now),r=reportingPeriod(sel.at,sel.end,now);
  if(!r)return '';
  const s=r.summary,fmt=(v,sign=false)=>v===null?'Onbekend':(s.quality==='estimated'?'≈ ':'')+(sign?signed(v):money(v,2));
  const known=r.contributions.every(x=>x.v!==null&&!x.est),best=known?r.contributions.find(x=>x.v>0):null,worst=known?[...r.contributions].reverse().find(x=>x.v<0):null;
  return `<div class="card period-closing"><h2 class="h3">Periodeafsluiting</h2>
  <fieldset class="seg mini"><legend class="sr-only">Periode afsluiting</legend>${[['month','Maand'],['year','Jaar']].map(([k,label])=>`<button type="button" data-act="closingunit" data-u="${k}" aria-pressed="${sel.unit===k}" class="${sel.unit===k?'on':''}">${label}</button>`).join('')}</fieldset>
  <div class="cal-nav"><button type="button" data-act="closingnav" data-d="-1" ${sel.at<=sel.min?'disabled':''} aria-label="Vorige periode">‹</button><b>${esc(pLabel(sel.unit,sel.at,true))}${r.provisional?' (voorlopig)':''}</b><button type="button" data-act="closingnav" data-d="1" ${sel.at>=sel.current?'disabled':''} aria-label="Volgende periode">›</button></div>
  <p class="hint">Portefeuille: ${esc(pfName(curPf()))} · ${s.count} transacties · ${s.quality==='unknown'?'Onvolledige gegevens':s.quality==='estimated'?'Geschatte waardering':'Waargenomen koersen'}</p>
  <table class="rt"><caption class="sr-only">Financiële afsluiting</caption>${[['Beginwaarde',fmt(s.opening)],['Eindwaarde',fmt(s.closing)],['Netto-inleg',s.net===null?'Onbekend':signed(s.net)],['Resultaat',fmt(s.result,true)],['Kosten in euro',s.fees===null?'Onbekend':money(s.fees,2)]].map(([label,v])=>`<tr><th scope="row">${label}</th><td class="m">${v}</td></tr>`).join('')}</table>
  ${s.networkFees?`<p class="hint">${s.networkFees} overboekingen met netwerkkosten in munten; niet inbegrepen in eurokosten.</p>`:''}
  ${best||worst?`<p class="hint">${best?'Beste bijdrage: '+esc(best.sym)+' '+signed(best.v)+'. ':''}${worst?'Slechtste bijdrage: '+esc(worst.sym)+' '+signed(worst.v)+'.':''}</p>`:''}
  <p class="hint">Resultaat = eindwaarde − beginwaarde − netto-inleg. Kosten worden niet opnieuw afgetrokken. Historische afsluiting is een reconstructie, geen vastgezette boeking.</p>
  <button type="button" class="btn sec" data-act="closingcsv">Afsluiting (CSV)</button></div>`;
}

function exportClosing(){
  if(settings.privacy)return;
  const sel=reportPeriodSelection(),r=reportingPeriod(sel.at,sel.end);if(!r)return;
  const s=r.summary,dec=v=>v===null?'':String(+v.toPrecision(15)).replace('.',',');
  const date=t=>new Date(t).toLocaleDateString('nl-NL');
  const quote=v=>{let x=String(v??'');if(/^[\s]*[=+@-]/.test(x)&&!/^[-+]?\d+(?:,\d+)?(?:e[-+]?\d+)?$/i.test(x))x="'"+x;return '"'+x.replace(/"/g,'""')+'"'};
  const rows=[['Portefeuille','Begin inclusief','Einde exclusief','Voorlopig','Beginwaarde EUR','Eindwaarde EUR','Netto-inleg EUR','Resultaat EUR','Kosten EUR','Overboekingen met netwerkkosten','Transacties','Gegevenskwaliteit'],[pfName(curPf()),date(s.start),r.provisional?new Date(s.end).toISOString():date(s.end),r.provisional?'Ja':'Nee',dec(s.opening),dec(s.closing),dec(s.net),dec(s.result),dec(s.fees),s.networkFees,s.count,s.quality]];
  download('crypto-afsluiting-'+sel.unit+'-'+sel.at+'.csv','\ufeff'+rows.map(row=>row.map(quote).join(';')).join('\r\n'),'text/csv;charset=utf-8');
}
function receiveClassification(note){const m=/^\[(staking|airdrop|other)\](?:\s|$)/.exec(note||'');return m?m[1]:''}
function receiveNote(kind,note){const clean=(note||'').replace(/^\[(staking|airdrop|other)\](?:\s+|$)/,'').trim();return ['staking','airdrop','other'].includes(kind)?'['+kind+']'+(clean?' '+clean:''):clean}
function stakingCard(){
  if(settings.privacy)return '<div class="card"><h2 class="h3">Staking-overzicht</h2><p class="hint">Verborgen in privacymodus.</p></div>';
  const now=Date.now(),received=TX().filter(t=>t.type==='receive'&&txTime(t)<=now),unclassified=received.filter(t=>!receiveClassification(t.note)),rows=received.map(t=>{
    const ts=txTime(t),q=chartValuation(t.coinId,ts,now);
    return {type:t.type,classification:receiveClassification(t.note),coinId:t.coinId,year:new Date(ts).getFullYear(),qty:t.qty,price:q.price,status:q.status};
  });
  const result=globalThis.CptFinancialReporting.stakingSummary(rows);
  const label=id=>{const t=received.find(t=>t.coinId===id);return (t?.symbol||id).toUpperCase()};
  return `<div class="card staking-report"><h2 class="h3">Staking-overzicht</h2><p class="hint">Alleen expliciet als staking aangeduide ontvangsten. Eurowaarde op ontvangstdatum; geen wijziging van de FIFO-kostprijs.</p>
  ${result?.length?`<div class="tbl-scroll"><table class="rt"><caption class="sr-only">Stakingbeloningen per munt en jaar</caption><tr><th scope="col">Jaar</th><th scope="col">Munt</th><th scope="col">Aantal</th><th scope="col">Waarde bij ontvangst</th></tr>${result.sort((a,b)=>b.year-a.year||a.coinId.localeCompare(b.coinId)).map(r=>`<tr><td>${r.year}</td><th scope="row">${esc(label(r.coinId))}</th><td class="m">${qtyf(r.qty)}</td><td class="m">${r.value===null?'Onbekend':(r.quality==='estimated'?'≈ ':'')+money(r.value,2)}</td></tr>`).join('')}</table></div>`:'<p class="hint">Nog geen expliciet geregistreerde stakingbeloningen.</p>'}
  ${unclassified.length?`<details><summary>${unclassified.length} niet-ingedeelde ontvangsten</summary><p class="hint">Controleer de soort ontvangst. Bestaande notities worden niet automatisch geclassificeerd.</p>${unclassified.map(t=>`<p><button type="button" class="link" data-act="classifyreceive" data-id="${esc(t.id)}">${esc(label(t.coinId))} · ${esc(fmtDate(t.date))} · ${qtyf(t.qty)}</button> ${esc(t.note||'')}</p>`).join('')}</details>`:''}
  <p class="hint">Stakingrendement onbekend: de administratie bevat geen afzonderlijke historie van het daadwerkelijk gestakete aantal.</p></div>`;
}
function holdingAgeCard(){
  if(settings.privacy)return '<div class="card"><h2 class="h3">Houdtijd</h2><p class="hint">Verborgen in privacymodus.</p></div>';
  const now=Date.now(),api=globalThis.CptFinancialReporting;
  const anniversary=ts=>{const d=new Date(ts),month=d.getMonth();d.setFullYear(d.getFullYear()+1);if(d.getMonth()!==month)d.setDate(0);return d.getTime()};
  const rows=coinIds().map(id=>{
    const c=computeCoin(id);
    return {id,sym:symOf(c),qty:c.qty,incomplete:c.incomplete,value:c.value,status:c.quote.status,age:api.holdingAge(Object.values(c.lotMap),{now,txTime,anniversary,incomplete:c.incomplete})};
  }).filter(r=>r.qty>1e-12||r.incomplete).sort((a,b)=>a.sym.localeCompare(b.sym));
  const total=api.portfolioAge(rows),days=x=>x==null?'Onbekend':new Intl.NumberFormat('nl-NL',{maximumFractionDigits:0}).format(x)+' dagen',share=x=>x==null?'Onbekend':pctTxt(x*100);
  return `<div class="card holding-age"><h2 class="h3">Houdtijd</h2><p class="hint">Leeftijd van je resterende FIFO-posities. Verkochte munten tellen niet mee; interne overboekingen behouden de oorspronkelijke leeftijd.</p>
  ${rows.length?`<div class="tbl-scroll"><table class="rt"><caption class="sr-only">Gemiddelde houdtijd en aandeel minimaal één jaar</caption><tr><th scope="col">Munt</th><th scope="col">Gemiddeld</th><th scope="col">Minimaal 1 jaar</th></tr>${rows.map(r=>`<tr><th scope="row">${esc(r.sym)}</th><td>${days(r.age?.days)}</td><td>${share(r.age?.oldShare)}</td></tr>`).join('')}<tr><th scope="row">Samen</th><td>${days(total?.days)}</td><td>${share(total?.oldShare)}</td></tr></table></div>`:'<p class="hint">Geen open posities.</p>'}
  <p class="hint">Per munt gewogen naar aantal; samen gewogen naar actuele eurowaarde, exclusief cash. Bij ontbrekende of verouderde koersen of onvolledige FIFO blijft het gezamenlijke resultaat onbekend. Geen fiscaal overzicht.</p></div>`;
}
function renderReports(){
  rememberFinanceHelp();
  document.querySelectorAll('#view .rep-details[data-calm=yes]').forEach(el=>repDetailOpen.set(el.dataset.repDetail,el.open));
  $('#topbar').innerHTML=topbarHTML(null,'Analyse');
  const tab=repTab();if(settings.repTab!==tab){settings.repTab=tab;saveSettings()}
  const note=settings.unit&&settings.unit!=='EUR'?'<p class="hint rep-note">Analyse staat altijd in euro, ook als je bedragen elders in '+(settings.unit==='USD'?'dollar':'bitcoin')+' bekijkt.</p>':'';
  const intro={rendement:['Rendement','Bekijk je resultaat, inleg en bijdrage per munt.'],vergelijken:['Vergelijken','Vergelijk je portefeuille met een benchmark, vaste inleg, andere munten en je overige portefeuilles.'],risico:['Risico','Bekijk concentratie, beweeglijkheid, samenhang met bitcoin en koersscenario’s.'],plannen:['Plannen','Beheer je doelen, geplande inleg en doelverdeling.'],administratie:['Administratie','Controleer je administratie en maak overzichten of exports.']}[tab];
  const heading=`<header class="rep-intro"><h2 id="rep-section-title">${intro[0]}</h2><p class="hint">${intro[1]}</p></header>`;
  const cols=(a,b)=>`${repTabsHTML(tab)}${heading}${note}<div class="rep-grid" role="region" aria-labelledby="rep-section-title"><div class="rep-col">${a}</div><div class="rep-col">${b}</div></div>`;
  const ord0=(h,n)=>h.replace('<div class="card','<div style="order:'+n+'" class="card');
  if(tab==='plannen'){$('#view').innerHTML=cols(ord0(goalsCard(false),1)+ord0(allocCard(),3),ord0(plansCard(),2));initAlloc();return}
  if(tab==='vergelijken'&&!TX().some(t=>txTime(t)<=Date.now())){$('#view').innerHTML=cols(ord0(portfolioComparisonCard(),1),'');return}
  if(!TX().some(t=>txTime(t)<=Date.now())){$('#view').innerHTML=`${repTabsHTML(tab)}${heading}${note}<div class="empty"><b>Nog geen gegevens</b>Voeg transacties toe om je analyse te zien.</div>`;return}
  if(tab==='vergelijken'){const previous=$('.rate-benchmark'),active=document.activeElement,keep=previous&&!settings.privacy&&previous.querySelector('#rb_apply');const next=document.createElement('div');next.innerHTML=cols(ord0(benchCard(),1)+ord0(cmpCard(),4),ord0(rateBenchmarkCard(),2)+ord0(dcaCard(),3)+ord0(portfolioComparisonCard(),5));if(keep){const placeholder=next.querySelector('.rate-benchmark');if(placeholder)placeholder.replaceWith(previous)}$('#view').replaceChildren(...next.childNodes);initRateBenchmark();if(keep&&previous.contains(active))active.focus({preventScroll:true});fitBars();return}
  if(tab==='risico'){const risk=riskCard(),beta=betaCard(),scenario=whatIfCard(),extra=riskExtraCard(),stress=stressCard();$('#view').innerHTML=risk||beta||scenario||extra||stress?cols(ord0(risk,1)+ord0(beta,3)+ord0(extra,5),ord0(scenario,2)+ord0(stress,4)):`${repTabsHTML(tab)}${heading}${note}<div class="empty"><b>Geen open posities</b>Risicoanalyse is beschikbaar wanneer je crypto bezit.</div>`;initWhatIf();fitBars();return}
  if(tab==='administratie'){$('#view').innerHTML=cols(ord0(closingCard(),1)+ord0(repAccCard(),3)+ord0(holdingAgeCard(),5)+ord0(checkCard(),7),ord0(repJanCard(),2)+ord0(stakingCard(),4)+ord0(exportCard(),6));return}
  const S={};coinIds().forEach(id=>S[id]=coinStates(id));
  const p=portfolio(),hasCash=p.hasCash,now=Date.now(),first=Math.min(now,...TX().map(txTime).filter(t=>t<=now)),fd=new Date(first),nd=new Date(now);
  const metric=o=>hasCash?o.total-o.dep:o.crypto-o.inv+o.real;   // resultaat tot dan toe (stortingen/aankopen tellen niet als winst)

  // 2. rendement per dag/week/maand/jaar
  const ru=PU[settings.repRet]?settings.repRet:'month',[RL,rl,RN]=PU[ru];
  const resFor=(u,n)=>retSeries(u,n);
  const res=resFor(ru,RN),yrs=ru==='year'?null:resFor('year',99);
  const lblEvery=ru==='day'?5:1;
  const retCard=`<div class="card rep-return"><button type="button" class="zoom-hint" data-act="zoomret">Vergroten <span aria-hidden="true">⤢</span></button><h2 class="h3">Rendement per ${rl}</h2>${pSeg('repRet',ru)}<p class="hint">Koerswinst/-verlies plus gerealiseerde winst, min kosten. ${hasCash?'Stortingen':'Aankopen'} tellen niet als winst.${ru==='day'?' Per dag rekent de app met de dagkoers uit het archief.':''}</p>
  ${retChart(res.map((r,i)=>({v:r.v,label:(res.length-1-i)%lblEvery?'':pLabel(ru,r.ts),title:`${pLabel(ru,r.ts,true)}: ${signed(r.v)}`})),{h:210})}
  ${returnRecoveryHTML(res,ru)}
  ${financeHelp('Gerealiseerd en ongerealiseerd','Gerealiseerd resultaat ontstaat bij verkoop. Ongerealiseerd resultaat is het verschil tussen de actuele waarde van het resterende bezit en de bijbehorende aankoopkosten.')}
  <div class="legend-tight zlegend"><span><i></i>Resultaat per ${rl}</span>${res.every(r=>Number.isFinite(r.v))?'<span><i class="ln"></i>Cumulatief</span>':''}</div>
  <p class="rep-total">Totaal getoonde perioden: <b class="m ${cls(res.reduce((s,r)=>s+r.v,0))}">${res.some(r=>r.miss)?'≈ ':''}${signed(res.reduce((s,r)=>s+r.v,0))}</b></p>
  ${repDetails('return-periods','Resultaten per periode',`<table class="rt"><caption class="sr-only">Rendement per ${rl}</caption><tr><th scope="col">${RL}</th><th scope="col">Resultaat</th></tr>${[...res].reverse().map((r,i)=>`<tr><th scope="row">${pTime(ru,r.ts,true)}${i===0?' (tot nu)':''}</th><td class="m ${cls(r.v)}">${r.miss?'≈ ':''}${signed(r.v)}</td></tr>`).join('')}
  <tr><th scope="row"><b>Totaal deze ${res.length} ${ru==='day'?'dagen':ru==='week'?'weken':ru==='month'?'maanden':'jaar'}</b></th><td class="m ${cls(res.reduce((s,r)=>s+r.v,0))}"><b>${signed(res.reduce((s,r)=>s+r.v,0))}</b></td></tr></table>`)}${res.some(r=>r.miss)?'<p class="note-after hint">≈ = geen dagkoers bewaard; waarde geschat uit de dichtstbijzijnde bekende koersen (bijv. je eigen aankoopkoers).</p>':''}
  ${yrs?repDetails('return-years','Resultaten per jaar',`<table class="mt-10 rt"><caption class="sr-only">Rendement per jaar</caption><tr><th scope="col">Jaar</th><th scope="col">Resultaat</th></tr>${[...yrs].reverse().map((r,i)=>`<tr><th scope="row">${pTime('year',r.ts)}${i===0?' (tot nu)':''}</th><td class="m ${cls(r.v)}"><b>${signed(r.v)}</b></td></tr>`).join('')}</table>`):''}</div>`;

  // 3. beste en slechtste munt
  const perf=coinIds().map(computeCoin).map(c=>{const r=(c.qty>1e-12&&c.unreal==null?NaN:(c.unreal||0)+c.realized);return{c,r,pc:c.totalBought>0?r/c.totalBought*100:null}}).sort((a,b)=>b.r-a.r);
  const perfCard=`<div class="card"><h2 class="h3">Beste en slechtste munt</h2>${financeHelp('FIFO','Bij verkoop worden de oudste nog aanwezige aankopen binnen de portefeuille eerst afgeboekt. Dit bepaalt de kostprijs van de verkochte munten.') }<p class="hint">Totaal resultaat per munt: ongerealiseerd + gerealiseerd, afgezet tegen alles wat je erin hebt gestoken.</p>
  <table class="rt"><caption class="sr-only">Beste en slechtste munt: resultaat in euro en procent</caption>${perf.map((x,i)=>`<tr class="clickable" data-coin="${esc(x.c.coinId)}"><td>${i===0&&perf.length>1?'🏆 ':i===perf.length-1&&perf.length>1?'↓ ':''}<a class="rowlink" href="#coin/${encodeURIComponent(x.c.coinId)}">${esc(x.c.meta.name)}</a></td><td class="m ${cls(x.r)}">${signed(x.r)}</td><td class="${cls(x.r)}">${pct(x.pc)}</td></tr>`).join('')}</table></div>`;

  // 4. inleg per dag/week/maand/jaar
  const iu=PU[settings.repIn]?settings.repIn:'month',[IL,il,IN]=PU[iu];
  const flowFor=(u,n)=>pList(u,first,now).slice(-n).map(a=>{const b=pNext(u,a);let v=0;for(const t of TX()){const tt=txTime(t);if(tt<a||tt>=b||tt>now)continue;
    if(hasCash){if(t.type==='deposit')v+=t.amount;else if(t.type==='withdraw')v-=t.amount}else if(t.type==='buy')v+=txTotal(t);else if(t.type==='sell')v-=txTotal(t)}return{ts:a,v}});
  const avgOf=fl=>{const f=fl.findIndex(x=>Math.abs(x.v)>0.005),n=f<0?fl.length:fl.length-f;return{n,avg:fl.slice(-n).reduce((s,x)=>s+x.v,0)/n}};
  const inflow=flowFor(iu,IN),A=avgOf(inflow),M=avgOf(flowFor('month',12));   // vooruitblik altijd op basis van het maandgemiddelde
  const totalIn=hasCash?p.dep:p.cost,curVal=hasCash?p.total:p.value;
  const inCard=`<div class="card kv"><h2 class="h3">Inleg</h2>${pSeg('repIn',iu)}<p class="hint">${hasCash?'Netto gestort (stortingen − opnames)':'Netto gekocht (aankopen − verkopen)'} per ${il}.</p>
  ${financeHelp('Netto inleg','Bij kasregistratie zijn dit stortingen min opnames; zonder kasregistratie aankopen min verkopen. Inleg is geen rendement.')}
  ${bars(inflow.map((x,i)=>({v:x.v,label:(inflow.length-1-i)%(iu==='day'?5:1)?'':pLabel(iu,x.ts),title:`${pLabel(iu,x.ts,true)}: ${money(x.v,2)}`})),true)}
  <div><span class="label">Gemiddeld per ${il} (laatste ${A.n} ${iu==='day'?(A.n>1?'dagen':'dag'):iu==='week'?(A.n>1?'weken':'week'):iu==='month'?'mnd':'jaar'})</span><b class="m">${money(A.avg,2)}</b></div>
  <div><span class="label">Totaal ingelegd</span><b class="m">${money(totalIn,2)}</b></div>
  <div><span class="label">Inleg over 12 maanden bij huidig maandtempo</span><b class="m">${money(totalIn+M.avg*12,2)}</b></div>
  <div><span class="label">Waarde over 12 maanden bij gelijkblijvende koersen</span><b class="m">${money(p.missing||p.incomplete||p.stale.length?null:curVal+M.avg*12,2)}</b></div></div>`;

    // Rendement: laptop links rendement en beste/slechtste munt, rechts inleg en kalender
  const ord=ord0;
  $('#view').innerHTML=cols(ord(performanceCard(S,p,now),1)+ord(retCard,2)+ord(perfCard,5)+ord(salesCard(now),8),ord(inCard,3)+ord(calCard(),4)+ord(ctbCard(),6)+ord(coinDrawdownCard(now),7)+ord(costsCard(now),9));
  fitBars();
}
/* ---------- sinds je vorige bezoek ---------- */
// Bij het openen (of na ruim een uur weg) vergelijkt de app met de stand van je vorige bezoek.
let prevVisit=null,sinceDismissed=false;
function visitNow(){const p=portfolio(),P={};coinIds().forEach(id=>{const pr=prices[id]?.price;if(pr!=null)P[id]=pr});
  return{ts:Date.now(),total:p.hasCash?p.total:p.value,metric:p.hasCash?p.ret:p.value-p.cost+p.realized,prices:P,missing:p.missing||p.incomplete||p.stale.length>0}}
function devId(){if(!settings.dev){settings.dev=uid();saveSettings()}return settings.dev}   // herkent transacties die op dít apparaat zijn gemaakt
function getVisit(pf){const v=settings.visit;if(!v)return null;if(v.ts)return pf==='main'?v:null;return v[pf]||null}   // oud formaat: één bezoek
function setVisit(pf,val){let v=settings.visit;if(!v||v.ts)v=v?.ts?{main:v}:{};v[pf]=val;settings.visit=v}
function saveVisit(){if(locked||transactionIntegrityError()||!TX().length)return;const v=visitNow();if(v.missing)return;delete v.missing;setVisit(curPf(),v);saveSettings()}
function sinceCard(){
  const v=prevVisit;if(!v||sinceDismissed||Date.now()-v.ts<3600e3)return '';
  // Resultaat = waardeverandering min wat je er sindsdien in stopte (stortingen, of zonder cash: aankopen − verkopen).
  // In bitcoin telt alles tegen de bitcoinkoers van het moment zelf (K).
  if(portfolio().missing||portfolio().incomplete||portfolio().stale.length||v.missing||btcHistoryMissing()||!Number.isFinite(K(v.ts)))return '';
  const n=visitNow(),k0=K(v.ts),hc=hasCashTx(),flow=TX().filter(t=>txTime(t)>v.ts&&txTime(t)<=Date.now()).reduce((a,t)=>a+K(txTime(t))*(hc?cashEffect(t)[1]:t.type==='buy'?txTotal(t):t.type==='sell'?-txTotal(t):0),0);
  const vt=v.total*k0,dv=n.total-vt,dm=dv-flow;
  const mv=coinIds().map(computeCoin).filter(c=>c.qty>1e-12&&v.prices[c.coinId]&&c.price!=null).map(c=>{const b=v.prices[c.coinId]*k0;return {c,ch:(c.price/b-1)*100,eur:c.qty*(c.price-b)}}).sort((a,b)=>b.ch-a.ch);
  const hits=settings.privacy?[]:live(data.alerts).filter(a=>a.hit&&a.hit>v.ts&&(!a.pf||a.pf===curPf())),newTx=TX().filter(t=>(t.created||0)>v.ts&&t.dev!==devId()).length;
  const d=new Date(v.ts),dd=Math.round((pStart('day',Date.now())-pStart('day',v.ts))/864e5);
  const when=(dd===0?'vandaag':dd===1?'gisteren':dd<7?d.toLocaleDateString('nl-NL',{weekday:'long'}):d.toLocaleDateString('nl-NL',{day:'numeric',month:'short'}))+' '+d.toLocaleTimeString('nl-NL',{hour:'2-digit',minute:'2-digit'});
  const mvTxt=x=>`${esc((x.c.meta.symbol||'').toUpperCase())} <span class="${cls(x.ch)}">${pct(x.ch)}</span><span class="mv-eur label m ${cls(x.eur)}">${signed(x.eur)}</span>`;
  return `<div class="card since"><button type="button" class="x" data-act="sinceclose" aria-label="Sluiten">×</button><b>Sinds je vorige bezoek</b> <span class="label">(${when})</span>
  <div class="since-g">
    <div><span class="label">Waarde</span><b class="m">${money(n.total,2)}</b><span class="note-sm label m">was ${money(vt,2)}</span></div>
    <div><span class="label">Resultaat</span><b class="m ${cls(dm)}">${signed(dm)}</b><span class="note-sm label">${Math.abs(dv-dm)>0.005?`zonder ${hasCashTx()?'stortingen':'aankopen'}`:'koersverandering'}</span></div>
    <div><span class="label">Grootste stijger</span><b>${mv.length&&mv[0].ch>0.005?mvTxt(mv[0]):'–'}</b></div>
    <div><span class="label">Grootste daler</span><b>${mv.length&&mv[mv.length-1].ch<-0.005?mvTxt(mv[mv.length-1]):'–'}</b></div>
  </div>
  ${hits.length||newTx?`<p class="since-note hint">${hits.length?`🔔 ${hits.map(a=>esc(alertDescription(a))).join(', ')}. `:''}${newTx?`${newTx} nieuwe transactie${newTx>1?'s':''} (bijv. van een ander apparaat).`:''}</p>`:''}</div>`;
}

/* ---------- rendementskalender ---------- */
function retRange(u,from,to,now=Date.now()){return returnPeriodRows(u,pList(u,from,to),now)}
function calCard(){
  if(settings.privacy)return '<div class="card"><h2 class="h3">Rendementskalender</h2><p class="hint">Persoonlijk rendement verborgen in privacymodus.</p></div>';
  // Rendementskalender per dag (maand bladeren), week of maand (jaar bladeren) of jaar (alles)
  const u=PU[settings.calU]?settings.calU:'day',now=Date.now(),first=Math.min(now,...TX().map(txTime).filter(t=>t<=now));
  const yearNav=u==='week'||u==='month',navU=u==='day'?'month':'year';
  const cur=pStart(navU,now),minN=pStart(navU,first);
  let m=u==='year'?0:+(u==='day'?settings.calMonth:settings.calYear)||cur;if(u!=='year'){if(m>cur)m=cur;if(m<minN)m=minN}
  // periodes in beeld: dagen van de maand, weken van het jaar (ISO: de donderdag valt in dat jaar), maanden van het jaar, of alle jaren
  let from,to;
  if(u==='day'){from=m;to=pNext('month',m)-1}
  else if(u==='month'){from=m;to=pNext('year',m)-1}
  else if(u==='week'){const y=new Date(m).getFullYear(),w1=pStart('week',new Date(y,0,4).getTime());from=w1;to=pStart('week',new Date(y,11,28).getTime())}
  else{from=pStart('year',first);to=now}
  const slots=pList(u,from,to),all=retRange(u,from,to,now).filter(r=>r.ts>=pStart(u,first)),cryptoOnly=all.some(r=>r.cashUnknown),res=all.map(r=>({...r,v:cryptoOnly?r.crypto:r.v,miss:cryptoOnly?r.cryptoEstimated:r.miss})),by={};res.forEach(r=>by[r.ts]=r);
  const mx=Math.max(1e-9,...res.filter(r=>Number.isFinite(r.v)).map(r=>Math.abs(r.v))),tot=res.reduce((s,r)=>s+r.v,0),pos=res.filter(r=>r.v>0.005).length,neg=res.filter(r=>r.v<-0.005).length;
  const curP=pStart(u,now),firstP=pStart(u,first),base=hexRgb(getComputedStyle(document.body).getPropertyValue('--card').trim()||'#151922');
  const nf=v=>{const a=Math.abs(v);return a>=1e4?new Intl.NumberFormat('nl-NL',{maximumFractionDigits:1}).format(a/1e3)+'k':new Intl.NumberFormat('nl-NL',{minimumFractionDigits:a>=(u==='day'?100:10)?0:2,maximumFractionDigits:a>=(u==='day'?100:10)?0:2}).format(a)};   // per week/maand/jaar hele euro's vanaf 10, zodat het in een vakje past
  const num=ts=>{const d=new Date(ts);return u==='day'?d.getDate():u==='week'?'wk '+isoWeek(d):u==='month'?monthLbl(ts):d.getFullYear()};
  const cell=ts=>{const r=by[ts];
    if(ts>now||ts<firstP)return `<div class="cd f"><span class="n">${num(ts)}</span></div>`;
    if(r&&!Number.isFinite(r.v))return `<div class="cd" title="Rendement onbekend: waardering of administratie onvolledig"><span class="n">${num(ts)}</span><span class="v">–</span></div>`;
    const v=r?r.v:0,a=0.12+0.68*Math.min(1,Math.abs(v)/mx),rgb=v>0?[31,209,122]:[255,90,95];
    let bg='';if(Math.abs(v)>=0.005){const mix=rgb.map((c,i)=>Math.round(a*c+(1-a)*base[i]));bg=`background:rgb(${mix});color:${bestText(mix)}`}
    return `<div class="cd${ts===curP?' today':''}${bg?' c':''}" style="${bg}" title="${pLabel(u,ts,true)}: ${r?.miss?'≈ ':''}${signed(v)}"><span class="n">${num(ts)}</span><span class="v m">${Math.abs(v)<0.005?'':(r?.miss?'≈':'')+(v>0?'+':'−')+nf(v)}</span></div>`};
  const [,il]=PU[u],plural={day:'Dagen',week:'Weken',month:'Maanden',year:'Jaren'}[u];
  const title=u==='day'?monthLbl(m,{month:'long',year:'numeric'}):new Date(m).getFullYear();
  const nav=u==='year'?'':`<div class="cal-nav"><button type="button" data-cal="-1" ${m<=minN?'disabled':''} aria-label="${yearNav?'Vorig jaar':'Vorige maand'}">‹</button><b>${title}</b><button type="button" data-cal="1" ${m>=cur?'disabled':''} aria-label="${yearNav?'Volgend jaar':'Volgende maand'}">›</button></div>`;
  const lead=u==='day'?(new Date(m).getDay()+6)%7:0;
  const totL=u==='day'?monthLbl(m,{month:'long'}):u==='year'?'alle jaren':u==='week'?'weken van '+title:title;   // week 1 kan in december beginnen
  return `<div class="card"><h2 class="h3">Rendementskalender</h2>${pSeg('calU',u)}<p class="hint">${cryptoOnly?'Cryptoresultaat exclusief cash (FIFO); totaalresultaat niet beschikbaar wegens kasconflicten.':'Totaalresultaat'} per ${il} in euro's: groen is winst, rood is verlies. Hoe feller, hoe groter. ${res.some(r=>r.miss)?'≈ = geschatte koers. ':''}${res.some(r=>!Number.isFinite(r.v))?'– = onbekend; totaal niet berekenbaar.':''}</p>
  ${nav}<div class="cal${u==='month'||u==='year'?' cal-4':''}${u==='year'?' mt-10':''}">${u==='day'?['ma','di','wo','do','vr','za','zo'].map(d=>`<div class="h">${d}</div>`).join(''):''}${'<div class="cd e"></div>'.repeat(lead)}${slots.map(cell).join('')}</div>
  <div class="mt-10 kv"><div><span class="label">Totaal ${totL}</span><b class="m ${cls(tot)}">${signed(tot)}</b></div>
  <div><span class="label">${plural} in de plus / min</span><b><span class="up">${pos}</span> / <span class="down">${neg}</span></b></div></div></div>`;
}

/* ---------- bijdrage per munt (wens W17) ---------- */
// Per munt: wat leverde hij op in een maand, kwartaal of jaar? Bijdrage = (waarde − kostprijs + gerealiseerd) aan het eind
// min hetzelfde aan het begin. Samen is dat je resultaat in crypto over die periode (stortingen en aankopen tellen niet als winst).
const CTB_U={month:'Maand',quarter:'Kwartaal',year:'Jaar',all:'Alles'};
function ctbStart(u,ts){const d=new Date(ts);return u==='quarter'?new Date(d.getFullYear(),Math.floor(d.getMonth()/3)*3,1).getTime():pStart(u,ts)}
function ctbNext(u,ts){if(u!=='quarter')return pNext(u,ts);const d=new Date(ts);d.setMonth(d.getMonth()+3);return d.getTime()}
function coinContrib(from,to,now=Date.now()){
  const out=[];
  for(const id of coinIds()){const st=coinStates(id),c=TX().find(t=>t.coinId===id)||{};let est=false;
    const m=ts=>{const i=lastAtOrBefore(st,ts);if(i<0)return 0;const [,q,cost,r,incomplete]=st[i];
      if(incomplete||![q,cost,r].every(Number.isFinite))return null;
      if(q<=1e-12)return r-cost;
      const val=chartValuation(id,ts,now);
      if(val.status==='unknown'||!Number.isFinite(val.price))return null;
      if(val.status==='estimated'||val.status==='stale')est=true;
      return q*val.price-cost+r};
    const end=m(to),start=m(from),v=end===null||start===null?null:end-start;
    if(v===null||Math.abs(v)>=0.005)out.push({id,name:c.name||id,sym:(c.symbol||id).toUpperCase(),v,est})}
  return out.sort((a,b)=>a.v===null?(b.v===null?0:1):b.v===null?-1:b.v-a.v)}
function ctbCard(){
  const u=CTB_U[settings.ctbU]?settings.ctbU:'month',now=Date.now(),first=Math.min(now,...TX().map(txTime).filter(t=>t<=now));
  const cur=u==='all'?0:ctbStart(u,now),min=u==='all'?0:ctbStart(u,first);
  let a=u==='all'?first-1:Math.min(cur,Math.max(min,+settings.ctbAt>0?ctbStart(u,+settings.ctbAt):cur));
  const b=u==='all'?now:Math.min(ctbNext(u,a),now),rows=coinContrib(a,b,now),unknown=rows.some(x=>x.v===null),estimated=rows.some(x=>x.est),tot=unknown?null:rows.reduce((s,x)=>s+x.v,0),mx=Math.max(1e-9,...rows.filter(x=>x.v!==null).map(x=>Math.abs(x.v)));
  const d=new Date(a),title=u==='month'?monthLbl(a,{month:'long',year:'numeric'}):u==='quarter'?`Kwartaal ${Math.floor(d.getMonth()/3)+1} ${d.getFullYear()}`:u==='year'?d.getFullYear():'';
  const lw={month:['Vorige maand','Volgende maand'],quarter:['Vorig kwartaal','Volgend kwartaal'],year:['Vorig jaar','Volgend jaar']}[u];
  const nav=u==='all'?'':`<div class="cal-nav"><button type="button" data-act="ctbnav" data-d="-1" ${a<=min?'disabled':''} aria-label="${lw[0]}">‹</button><b>${title}${a===cur?' <span class="label">(tot nu)</span>':''}</b><button type="button" data-act="ctbnav" data-d="1" ${a>=cur?'disabled':''} aria-label="${lw[1]}">›</button></div>`;
  const seg=`<fieldset class="seg mini"><legend class="sr-only">Periode bijdrage per munt</legend>${Object.entries(CTB_U).map(([k,l])=>`<button type="button" data-rp="ctbU:${k}" class="${u===k?'on':''}">${l}</button>`).join('')}</fieldset>`;
  const best=rows[0],worst=rows[rows.length-1];
  const lead=!unknown&&!estimated&&rows.length>1&&best.v>0&&worst.v<0?`<p class="ctb-lead">Je ${tot>=0?'winst':'verlies'} kwam vooral ${tot>=0?'uit':'door'} <b>${esc(tot>=0?best.sym:worst.sym)}</b>, terwijl ${esc(tot>=0?worst.sym:best.sym)} je <b class="m ${tot>=0?'down':'up'}">${signed(tot>=0?worst.v:best.v)}</b> ${tot>=0?'kostte':'opleverde'}.</p>`:'';
  return `<div class="card ctb"><h2 class="h3">Bijdrage per munt</h2>${seg}<p class="hint">Wat elke munt opleverde in deze periode: koerswinst of -verlies plus de winst of het verlies op verkopen, min kosten. Aankopen tellen niet als winst.</p>
  ${nav}${unknown?'<p class="hint">Bijdrage onvolledig: een of meer koersen of financiële gegevens ontbreken. Het gezamenlijke resultaat is onbekend.</p>':''}${rows.length?`${lead}<table class="rt ctb-t"><caption class="sr-only">Bijdrage per munt aan je resultaat${title?' in '+esc(String(title).toLowerCase()):''}, van grootste winnaar tot grootste verliezer</caption>
  ${rows.map(x=>`<tr><th scope="row"><a class="rowlink" href="#coin/${encodeURIComponent(x.id)}"><abbr title="${esc(x.name)}">${esc(x.sym)}</abbr></a></th><td class="ctb-b" aria-hidden="true">${x.v===null?'':`<i class="${x.v>=0?'pos':'neg'}" style="width:${(Math.abs(x.v)/mx*100).toFixed(1)}%"></i>`}</td><td class="m ${cls(x.v)}">${x.v===null?'Onbekend':(x.est?'≈ ':'')+signed(x.v)}</td></tr>`).join('')}
  <tr><th scope="row"><b>Samen</b></th><td aria-hidden="true"></td><td class="m ${cls(tot)}"><b>${unknown?'Onbekend':(estimated?'≈ ':'')+signed(tot)}</b></td></tr></table>${estimated?'<p class="note-after hint">≈ = geschatte of verouderde koers.</p>':''}`
  :'<p class="hint mb-0">Geen munten met winst of verlies in deze periode.</p>'}</div>`;
}

/* ---------- exporteren ---------- */
// Bestand bewaren. Op een telefoon of tablet via het deelmenu (Bewaar in Bestanden, AirDrop), want een app op het
// beginscherm gaat slecht om met gewone downloads. Kan dat niet, of op de laptop: gewone download.
async function download(name,text,mime){const b=text instanceof Blob?text:new Blob([text],{type:mime});
  if(matchMedia('(pointer:coarse)').matches&&navigator.canShare){
    try{const f=new File([b],name,{type:b.type||mime});if(navigator.canShare({files:[f]})){await navigator.share({files:[f],title:name});return}}
    catch(e){if(e?.name==='AbortError')return}}   // zelf geannuleerd: niets doen
  const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}
// CSV voor Nederlandse Excel: puntkomma als scheidingsteken, komma als decimaalteken, UTF-8 met BOM
function exportCSV(list,name){
  const n=v=>v==null||v===''?'':String(+(+v).toPrecision(15)).replace('.',','),q=v=>{v=String(v??'');const trimmed=v.trim();if(/^[\t\r\n ]*[=+\-@]/.test(v)&&! /^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:[eE][+-]?\d+)?$/.test(trimmed))v="'"+v;return /[;"\n\r\t]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
  const rows=[['Datum','Tijd','Type','Munt','Symbool','Aantal','Koers (EUR)','Totaal (EUR)','Kosten (EUR)','Netwerkkosten (munt)','Broker/wallet','Naar','Notitie','ID']];
  for(const t of [...list].sort((a,b)=>a.date.localeCompare(b.date))){
    const cash=isCash(t.type);
    rows.push([t.date.slice(0,10),t.date.slice(11,19),TYPE_L[t.type],cash?'Cash':t.name,cash?'EUR':(t.symbol||'').toUpperCase(),cash?'':n(t.qty),cash||isOther(t.type)?'':n(t.price),
      cash?n(t.amount):isOther(t.type)?'':n(Math.round(txTotal(t)*100)/100),n(t.fee||''),t.feeQty?n(t.feeQty):'',t.acct||'',t.to||'',t.note||'',t.id]);
  }
  download(name||`crypto-transacties-${new Date().toISOString().slice(0,10)}.csv`,'﻿'+rows.map(r=>r.map(q).join(';')).join('\r\n'),'text/csv;charset=utf-8');
}
// Jaaroverzicht: opgemaakt om af te drukken of als PDF op te slaan (via het printvenster)
function printYear(Y){
  const a=new Date(Y,0,1).getTime(),bEnd=new Date(Y+1,0,1).getTime(),now=Date.now(),isCur=bEnd>now;
  const report=reportingPeriod(a,bEnd,now);if(!report)return;const {o1,o2,hc,summary}=report;
  const inY=TX().filter(t=>{const tt=txTime(t);return tt>=a&&tt<bEnd&&tt<=now}).sort((x,y)=>x.date.localeCompare(y.date));
  let real=0,fees=0,dep=0,wd=0,buy=0,sell=0;
  for(const id of coinIds()){const c=computeCoin(id);for(const t of c.txs){const tt=txTime(t);if(tt<a||tt>=bEnd||tt>now)continue;const si=c.sellInfo[t.id];if(si?.pl!=null)real+=si.pl}}
  for(const t of inY){fees+=t.fee||0;if(t.type==='deposit')dep+=t.amount;else if(t.type==='withdraw')wd+=t.amount;else if(t.type==='buy')buy+=txTotal(t);else if(t.type==='sell')sell+=txTotal(t)}
  const dl=ts=>new Date(ts).toLocaleDateString('nl-NL',{day:'numeric',month:'long',year:'numeric'});
  const snapT=(o,label)=>`<h2>${label}</h2><table><caption class="sr-only">${label}</caption><tr><th scope="col">Munt</th><th scope="col">Aantal</th><th scope="col">Koers</th><th scope="col">Waarde</th></tr>
    ${o.coins.map(c=>`<tr><td>${esc(c.name||c.id)} (${esc((c.symbol||'').toUpperCase())})</td><td>${qtyf(c.qty)}</td><td>${c.price!=null?(c.est?'≈ ':'')+money(c.price):'onbekend'}</td><td>${c.est?'≈ ':''}${money(c.value,2)}</td></tr>`).join('')}
    ${hc?`<tr><td>Cash</td><td></td><td></td><td>${money(o.cash,2)}</td></tr>`:''}
    <tr class="tot"><td>Totaal</td><td></td><td></td><td>${money(hc?o.total:o.crypto,2)}</td></tr></table>${o.missing.length?`<p class="sm">≈ Geen dagkoers bewaard voor ${o.missing.join(', ')}; geschat uit de dichtstbijzijnde bekende koersen.</p>`:''}${o.unknown.length?`<p class="sm">Waarde onbekend: ${o.unknown.map(esc).join(', ')}.</p>`:''}`;
  let el=$('#print');if(!el){el=document.createElement('div');el.id='print';document.body.appendChild(el)}
  el.innerHTML=`<h1>Crypto Portfolio · Jaaroverzicht ${Y}</h1><div class="sm">Gemaakt op ${dl(now)}${isCur?' · lopend jaar, eindstand is vandaag':''}</div>
  ${snapT(o1,`Beginstand direct vóór 1 januari ${Y}`)}
  ${snapT(o2,isCur?`Stand vandaag (${dl(now)})`:`Eindstand direct vóór 1 januari ${Y+1}`)}
  <h2>Samenvatting ${Y}</h2><table><caption class="sr-only">Samenvatting ${Y}</caption>
    ${hc?`<tr><td>Gestort</td><td>${money(dep,2)}</td></tr><tr><td>Opgenomen</td><td>${money(wd,2)}</td></tr>`:''}
    <tr><td>Gekocht (incl. kosten)</td><td>${money(buy,2)}</td></tr><tr><td>Verkocht (na kosten)</td><td>${money(sell,2)}</td></tr>
    <tr><td>Netto-inleg</td><td>${summary.net===null?'Onbekend':signed(summary.net)}</td></tr>
    <tr><td>Betaalde transactiekosten in euro</td><td>${summary.fees===null?'Onbekend':money(summary.fees,2)}</td></tr>
    <tr><td>Overboekingen met netwerkkosten</td><td>${summary.networkFees}</td></tr>
    <tr><td>Gegevenskwaliteit</td><td>${summary.quality==='unknown'?'Onvolledig':summary.quality==='estimated'?'Geschat':'Waargenomen'}</td></tr>
    <tr><td>Gerealiseerde winst/verlies (FIFO)</td><td>${signed(real)}</td></tr>
    <tr class="tot"><td>Rendement ${Y}${isCur?' (tot nu)':''}</td><td>${summary.result===null?'Onbekend':(summary.quality==='estimated'?'≈ ':'')+signed(summary.result)}</td></tr></table>
  <h2>Transacties ${Y} (${inY.length})</h2><table><caption class="sr-only">Alle transacties in ${Y}</caption><tr><th scope="col">Datum</th><th scope="col">Type</th><th scope="col">Munt</th><th scope="col">Aantal</th><th scope="col">Koers</th><th scope="col">Totaal</th><th scope="col">Kosten</th><th scope="col">Broker/wallet</th></tr>
    ${inY.map(t=>`<tr><td>${new Date(t.date).toLocaleDateString('nl-NL')}</td><td>${TYPE_L[t.type]}</td><td>${isCash(t.type)?'Cash':esc((t.symbol||'').toUpperCase())}</td><td>${isCash(t.type)?'':qtyf(t.qty)}</td><td>${isCash(t.type)||isOther(t.type)?'':priceH(t.price)}</td><td>${isCash(t.type)?money(t.amount,2):isOther(t.type)?'':money(txTotal(t),2)}</td><td>${t.type==='transfer'?(t.feeQty?qtyf(t.feeQty)+' '+esc((t.symbol||'').toUpperCase()):''):t.fee?money(t.fee,2):''}</td><td>${esc(t.type==='transfer'?`${t.acct||''} → ${t.to||''}`:t.acct||'')}</td></tr>`).join('')}</table>
  <p class="print-foot sm">Waarden op basis van dagkoersen (CoinGecko) uit het koersarchief van de app. Dit overzicht is een hulpmiddel, geen fiscaal advies; controleer de regels van de Belastingdienst.</p>`;
  document.body.classList.add('printing');
  const done=()=>{document.body.classList.remove('printing');window.removeEventListener('afterprint',done)};
  window.addEventListener('afterprint',done);setTimeout(()=>window.print(),50);
}
function exportCard(){
  const ys=[...new Set(TX().map(t=>+t.date.slice(0,4)))].sort((a,b)=>b-a);
  return `<div class="card"><h2 class="h3">Exporteren</h2><p class="hint">Je transacties voor Excel, of een jaaroverzicht om te bewaren of af te drukken (kies "Opslaan als PDF" in het printvenster). CSV- en PDF-bestanden zijn onversleuteld; bewaar ze veilig.</p>
  <div class="export-row"><label class="sr-only" for="py">Jaar voor het jaaroverzicht</label><select class="bench-sel" id="py">${ys.map(y=>`<option>${y}</option>`).join('')}</select>
  <button type="button" class="btn-inline btn sec" data-act="printyear">Jaaroverzicht (PDF)</button>
  <button type="button" class="btn-inline btn sec" data-act="csvall">Transacties (CSV)</button></div></div>`;
}

/* ---------- controle van je gegevens ---------- */
// Een latere eerste kasboeking kan eerdere trades retrospectief herclassificeren.
// Behoud de bestaande uniforme rekenbasis, maar maak ontbrekende openingskas zichtbaar.
function cashOpeningIssues(txs,now=Date.now()){
  const firstCash=new Map(),firstTrade=new Map();
  for(const t of txs){
    const ts=txTime(t);if(!Number.isFinite(ts)||ts>now)continue;
    const map=isCash(t.type)?firstCash:(t.type==='buy'||t.type==='sell')?firstTrade:null;
    if(!map)continue;
    const pf=pfOf(t),prev=map.get(pf);
    if(!prev||ts<txTime(prev))map.set(pf,t);
  }
  return [...firstTrade].filter(([pf,t])=>firstCash.has(pf)&&txTime(t)<txTime(firstCash.get(pf))).map(([pf,t])=>({pf,trade:t,cash:firstCash.get(pf)}));
}
function dataIssues(){
  const out=[],txs=TX(),invalid=txs.map(t=>({t,err:backupTransactionError(t)})).filter(x=>x.err),d=ts=>new Date(ts).toLocaleDateString('nl-NL',{day:'numeric',month:'short',year:'numeric'}),S=t=>esc((t.symbol||'').toUpperCase());
  for(const {t,err} of invalid)out.push({lvl:'warn',t:'Ongeldige transactie ('+esc(err)+'). Controleer de invoer; financiële uitkomsten kunnen onbetrouwbaar zijn.',tx:typeof t?.id==='string'?t.id:undefined});
  // Beschadigde records kunnen de bestaande berekeningen laten vastlopen.
  // Meld ze eerst; de controle zelf wijzigt of verwijdert geen gegevens.
  if(invalid.length)return out;
  const p=portfolio();
  if(p.incomplete)out.push({lvl:'warn',t:'Financiële stand onvolledig: onvoldoende geregistreerd bezit of ongeldige kosten. Rendement is niet betrouwbaar.'});
  if(p.missing)out.push({lvl:'warn',t:'Actuele waardering onvolledig: een of meer koersen ontbreken. Rendement kan niet volledig worden berekend.'});
  if(btcHistoryMissing())out.push({lvl:'warn',t:'Historische Bitcoin-koersen ontbreken. Afhankelijke bedragen in BTC zijn onbekend.'});
  for(const issue of cashFundingDiagnostics(txs,Date.now(),{includeImplicit:true}))for(const c of issue.conflicts)out.push({lvl:'warn',t:esc(pfName(issue.pf))+': kasconflict op '+esc(fmtDate(new Date(txTime(c.tx)).toISOString()))+' · '+esc(TYPE_L[c.tx.type]||c.tx.type)+' · vóór '+money(c.before,2)+' · mutatie '+signed(c.delta)+' · na '+money(c.after,2)+'. Beginsaldo € 0,00.'+(issue.implicit?' Geen kasboekingen geregistreerd.':''),tx:c.tx.id});
  const knownPf=new Set(pfList().map(p=>p.id));
  for(const t of txs)if(!knownPf.has(pfOf(t)))out.push({lvl:'warn',t:'Transactie verwijst naar een onbekende portefeuille.',tx:t.id});
  if(p.hasCash&&p.cash<-0.005)out.push({lvl:'warn',t:`Je cash staat negatief (${money(p.cash,2)}). Er ontbreekt een storting, of een aankoop of de kosten zijn te hoog ingevoerd.`,act:'cashtx'});
  for(const a of acctSummary()){
    if(a.hasCash&&a.cash<-0.005&&Math.abs(a.cash-p.cash)>0.005)out.push({lvl:'warn',t:`${esc(a.name||'Zonder broker/wallet')}: cash staat negatief (${money(a.cash,2)}).`,act:'cashtx'});
    for(const c of a.coins)if(c.qty<-1e-9)out.push({lvl:'warn',t:`${esc(a.name||'Zonder broker/wallet')}: ${qtyf(c.qty)} ${esc((c.symbol||'').toUpperCase())}, dat kan niet. Controleer de overboekingen van en naar deze plek.`});
  }
  for(const issue of walletHistoryIssues(TX())){
    const t=issue.tx;
    if(issue.kind==='invalidTransfer')out.push({lvl:'warn',t:`Overboeking ${S(t)} op ${d(txTime(t))}: ongeldige netwerkkosten of bron/bestemming.`,tx:t.id});
    else out.push({lvl:'warn',t:`${esc(pfName(pfOf(t)))} · ${esc(issue.acct||'Zonder broker/wallet')}: historisch negatief bezit (${qtyf(issue.qty)} ${S(t)}) op ${d(txTime(t))}. Controleer deze transactie en eerdere boekingen.`,tx:t.id});
  }
  if(accounts().length){const noA=TX().filter(t=>!t.acct);if(noA.length)out.push({lvl:'info',t:`${noA.length} transactie${noA.length>1?'s hebben':' heeft'} geen broker/wallet. Die tellen apart mee als "Niet ingevuld" in het overzicht per broker; vul de broker in voor een kloppende stand per plek.`,tx:noA.length===1?noA[0].id:undefined})}
  for(const id of coinIds()){const c=computeCoin(id);
    for(const t of c.txs)if(c.sellInfo[t.id]?.oversold)out.push({lvl:'warn',t:`${t.type==='transfer'?'Overboeking':'Verkoop'} ${S(t)} op ${d(txTime(t))}: onvoldoende geregistreerd bezit in deze portefeuille.`,tx:t.id});
    if(c.qty>1e-12&&c.quote.status==='stale')out.push({lvl:'info',t:esc(c.meta.name||id)+': '+esc(quoteNotice(c.quote))});
    if(c.qty>1e-12&&c.price==null)out.push({lvl:'info',t:`Nog geen actuele koers voor ${esc(c.meta.name)}. Klopt de munt-koppeling?`});
  }
  for(const t of TX())if(!validSaleFee(t))out.push({lvl:'warn',t:`Verkoop ${S(t)} op ${d(txTime(t))}: ongeldige verkoopkosten; controleer de bruto-opbrengst en kosten.`,tx:t.id});
  const off=TX().filter(t=>(t.type==='buy'||t.type==='sell')&&Math.abs(txTotal(t)*100-Math.round(txTotal(t)*100))>1e-6);
  off.slice(0,5).forEach(t=>out.push({lvl:'warn',t:`${esc(t.name)} op ${d(txTime(t))}: totaal ${plainNum(txTotal(t))} is geen heel bedrag in centen. Neem het betaalde bedrag over van je afschrift.`,tx:t.id}));
  if(off.length>5)out.push({lvl:'warn',t:`En nog ${off.length-5} transactie${off.length-5>1?'s':''} met een totaal dat niet op hele centen uitkomt (zie ≈ bij Transacties).`});
  TX().filter(t=>txTime(t)>Date.now()).forEach(t=>out.push({lvl:'warn',t:`${TYPE_L[t.type]} ${isCash(t.type)?money(t.amount,2):esc(t.name)} heeft een datum in de toekomst (${d(txTime(t))}); telt nog niet mee in de financiële stand.`,tx:t.id}));
  const seen={};for(const t of TX()){const k=JSON.stringify([pfOf(t),t.type,t.coinId,t.qty??t.amount,t.price??null,t.fee??0,t.feeQty??0,t.acct||'',t.to||'',Math.floor(txTime(t)/60000)]);if(seen[k])out.push({lvl:'info',t:`Mogelijk dubbel ingevoerd: ${TYPE_L[t.type]} ${isCash(t.type)?money(t.amount,2):qtyf(t.qty)+' '+S(t)} op ${d(txTime(t))}.`,tx:t.id});seen[k]=1}
  TX().filter(t=>t.type==='receive'&&/externe wallet/i.test(t.note||'')).slice(0,3).forEach(t=>out.push({lvl:'info',t:`${qtyf(t.qty)} ${S(t)} van een externe wallet (${d(txTime(t))}) staat op aankoopprijs € 0. Was dit een aankoop elders, voer die dan in als Koop.`,tx:t.id}));
  if(syncState.s==='err')out.push({lvl:'info',t:`GitHub-synchronisatie mislukt: ${esc(syncState.msg)}.`,act:'settings'});
  const coreSync=coreMode?coreRuntime?.getSyncInfo?.():null;
  const syncConfirmed=coreMode?Boolean(coreSync?.enabled&&coreSync?.configured&&Number.isFinite(coreSync.lastSyncAt)&&coreSync.lastSyncAt>0):Boolean(settings.gh.token&&settings.gh.repo&&settings.gh.pass&&settings.lastGh>0);
  if(data.txs.length&&!syncConfirmed&&Date.now()-(settings.lastExport||0)>60*864e5)out.push({lvl:'info',t:'Geen bevestigde synchronisatie of recente back-up. Maak een back-up of controleer GitHub-synchronisatie.',act:'export'});
  return out.sort((a,b)=>(a.lvl==='warn'?0:1)-(b.lvl==='warn'?0:1));
}
function issuesList(list){return list.map(i=>{const el=i.tx||i.act?'button':'div';return `<${el}${el==='button'?' type="button"':''} class="iss ${i.lvl}"${i.tx?` data-tx="${esc(i.tx)}"`:i.act?` data-act="${i.act}"`:''}><b aria-hidden="true">${i.lvl==='warn'?'⚠':'ℹ'}</b><span>${i.lvl==='warn'?'<span class="sr-only">Waarschuwing: </span>':''}${i.t}</span>${i.tx||i.act?'<span class="go" aria-hidden="true">›</span>':''}</${el}>`}).join('')}
function issuesBanner(){const w=dataIssues().filter(i=>i.lvl==='warn');return w.length?`<button type="button" class="banner" data-act="issues"><b>⚠</b><span>${w.length} aandachtspunt${w.length>1?'en':''} in je gegevens</span><span>Bekijken</span></button>`:''}
function checkCard(){const l=dataIssues();return `<div class="card"><h2 class="h3">Controle</h2>${l.length?`<p class="hint">De app controleert je gegevens op dingen die niet kloppen. Tik op een punt om het te bekijken.</p>${issuesList(l)}`:'<p class="mb-0 hint"><span class="up">✓ Geen aandachtspunten gevonden.</span> Dit is een automatische controle, geen bevestiging van volledigheid of juistheid van je administratie.</p>'}</div>`}
function openIssues(){openSheet(`<h2 class="h3">Controle</h2>${issuesList(dataIssues())||'<p class="hint">Geen aandachtspunten gevonden. Dit is geen volledige financiële audit.</p>'}`)}

/* ---------- doelen ---------- */
// Doel: streefbedrag op een datum. Voortgang = je huidige waarde (crypto + cash als je cash bijhoudt).
function monthlyInflow(){   // gemiddelde netto inleg per maand over de laatste 12 maanden
  const hc=hasCashTx(),now=Date.now(),a=pStart('month',now),from=new Date(a);from.setMonth(from.getMonth()-11);let v=0,firstT=Infinity;
  for(const t of TX()){const tt=txTime(t);if(tt>now)continue;if(hc?isCash(t.type)||((t.type==='buy'||t.type==='sell')&&noCashPf(t)):(t.type==='buy'||t.type==='sell')){firstT=Math.min(firstT,tt);if(tt>=from.getTime())v+=hc?cashEffect(t)[1]:(t.type==='buy'?txTotal(t):-txTotal(t))}}
  if(!isFinite(firstT))return 0;
  const months=Math.min(12,Math.max(1,(new Date(now).getFullYear()-new Date(Math.max(firstT,from.getTime())).getFullYear())*12+new Date(now).getMonth()-new Date(Math.max(firstT,from.getTime())).getMonth()+1));
  return v/months;
}
function goalsHTML(compact){
  const gl=live(data.goals).filter(pfMatch).sort((a,b)=>a.date.localeCompare(b.date));if(!gl.length)return '';
  if(settings.privacy)return '<p class="hint">Persoonlijke doelen verborgen in privacymodus.</p>';
  const p=portfolio(),cur=p.hasCash?p.total:p.value,avg=monthlyInflow(),nd=new Date();
  if(p.missing||p.incomplete||p.stale.length)return '<p class="hint">Voortgang onbekend: niet alle koersen beschikbaar.</p>';
  return gl.map(g=>{
    const [y,m]=g.date.split('-').map(Number),left=Math.max(0,(y-nd.getFullYear())*12+(m-1-nd.getMonth())),pc=Math.max(0,Math.min(100,cur/g.target*100)),done=cur>=g.target;
    const need=done?0:(g.target-cur)/Math.max(1,left);
    const when=new Date(y,m-1,1).toLocaleDateString('nl-NL',{month:'long',year:'numeric'});
    const status=done?'<span class="up">Behaald 🎉</span>':left===0?'<span class="down">Deadline is deze maand</span>':avg>=need?`<span class="up">Op schema</span> bij je huidige inleg van <span class="m">${money(avg,2)}</span>/mnd`:`Nodig: <span class="m">${money(need,2)}</span>/mnd · je legt nu <span class="m">${money(avg,2)}</span>/mnd in`;
    return `<div class="goal" data-goal="${esc(g.id)}"><div class="goal-top"><button type="button" class="rowlink"><b>${esc(g.name||'Doel')}</b><span class="sr-only"> – doel bewerken</span></button><span class="label">${when}</span></div>
      <div class="gbar" role="progressbar" aria-label="${esc(g.name||'Doel')}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pc.toFixed(1)}" aria-valuetext="${esc(pc.toFixed(0)+'% voltooid'+(done?', behaald':''))}"><i aria-hidden="true" class="${done?'done':''}" style="width:${pc.toFixed(1)}%"></i></div>
      <div class="goal-top"><span class="label"><span class="m">${money(cur,2)}</span> van <span class="m">${money(g.target,0)}</span> · ${pc.toFixed(0)}%</span></div>
      ${compact?'':`<div class="goal-status label">${status}${!done&&left>0?` · nog ${left} maand${left>1?'en':''}`:''}</div>`}</div>`}).join('');
}
function goalsCard(compact){
  const h=goalsHTML(compact);
  if(compact&&!h)return '';
  return `<div class="card"><div class="row-between kv-h"><h2 class="h-inline h3">Doelen</h2><button type="button" class="link" data-act="addgoal">+ Doel</button></div>
  ${h||'<p class="note-after hint">Stel een doel in, bijvoorbeeld € 5.000 in december 2027. Je ziet dan je voortgang en wat je per maand moet inleggen (bij gelijkblijvende koersen).</p>'}
  ${h&&!compact?'<p class="note-after hint">"Nodig per maand" gaat uit van gelijkblijvende koersen.</p>':''}</div>`;
}
function openGoal(id){
  const g=id?(data.goals||[]).find(x=>x.id===id):null,d=new Date();d.setFullYear(d.getFullYear()+1);
  openSheet(`<h2 class="h3">${g?'Doel bewerken':'Nieuw doel'}</h2><form class="js-form" novalidate>
  <div class="field"><label for="g_name">Naam</label><input type="text" id="g_name" value="${esc(g?.name||'')}" placeholder="bijv. Eerste € 5.000"></div>
  <div class="two"><div class="field"><label for="g_target">Streefbedrag (€)</label><input type="text" id="g_target" inputmode="decimal" value="${g?plainNum(g.target):''}" placeholder="5000"></div>
  <div class="field"><label for="g_date">Te halen in</label><input id="g_date" type="month" value="${esc(g?.date||d.toISOString().slice(0,7))}"></div></div>
  <button type="submit" class="btn" data-act="savegoal" data-id="${esc(g?.id||'')}">Opslaan</button></form>
  ${g?`<button type="button" class="btn danger" data-act="delgoal" data-id="${esc(g.id)}">Doel verwijderen</button>`:''}`);
}
function saveGoal(id){
  const target=num($('#g_target').value),date=$('#g_date').value;
  if(!(target>0))return fieldErr('g_target','Vul een streefbedrag in');if(!/^\d{4}-\d{2}$/.test(date))return fieldErr('g_date','Kies een maand');
  const now=Date.now(),name=$('#g_name').value.trim(),e=id&&(data.goals||[]).find(x=>x.id===id);
  if(e)Object.assign(e,{name,target,date,mod:now});else(data.goals||(data.goals=[])).push({id:uid(),name,target,date,mod:now,...(pfNew()!=='main'?{pf:pfNew()}:{})});
  saveData();closeSheet();render();toast('Doel opgeslagen');
}

/* ---------- vaste maandelijkse inleg (DCA) ---------- */
// Een plan = "elke maand € X in munt Y". Per maand wordt bijgehouden of de aankoop is ingevoerd of overgeslagen.
const ymOf=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
const ymLabel=ym=>{const [y,m]=ym.split('-').map(Number);return new Date(y,m-1,1).toLocaleDateString('nl-NL',{month:'long',year:'numeric'})};
function planMonths(pl){   // maanden vanaf de start t/m nu waarin de plandag al geweest is
  const out=[],now=new Date(),[sy,sm]=pl.start.split('-').map(Number);
  for(let d=new Date(sy,sm-1,1);d<=now;d.setMonth(d.getMonth()+1)){const ym=ymOf(d);if(ym===ymOf(now)&&now.getDate()<pl.day)break;out.push(ym)}
  return out}
const planOpen=pl=>planMonths(pl).filter(ym=>!pl.done?.[ym]);
const coinChoices=()=>{const m=new Map();coinIds().forEach(id=>{const c=computeCoin(id);m.set(id,{id,name:c.meta.name,symbol:c.meta.symbol,image:c.meta.image})});
  live(data.watch).forEach(w=>{if(!m.has(w.id))m.set(w.id,{id:w.id,name:w.name,symbol:w.symbol,image:w.image})});return [...m.values()].sort((a,b)=>(a.name||'').localeCompare(b.name||''))};
function planDueCard(){   // herinnering op het overzicht
  const due=live(data.plans).filter(pfMatch).map(pl=>({pl,open:planOpen(pl)})).filter(x=>x.open.length);if(!due.length)return '';
  return `<div class="card plan-due"><h2 class="h3">Vaste inleg</h2>${due.map(({pl,open})=>`<div class="row-between plan-row">
    <span><b class="m">${money(pl.amount,2)}</b> ${esc(pl.name)} <span class="label">voor ${ymLabel(open[0])}${open.length>1?` (nog ${open.length-1} maand${open.length>2?'en':''} open)`:''}</span></span>
    <span class="plan-btns"><button type="button" class="btn-inline btn sec" data-act="planskip" data-id="${esc(pl.id)}" data-ym="${open[0]}">Overslaan</button><button type="button" class="btn-inline btn" data-act="plando" data-id="${esc(pl.id)}" data-ym="${open[0]}">Invoeren</button></span></div>`).join('')}
    <p class="note-after hint">"Invoeren" opent het formulier, vooraf ingevuld met het bedrag, de plandag en de koers van die dag. Neem bij voorkeur de exacte bedragen van je afschrift over.</p></div>`}
function plansCard(){   // beheer in Rapporten
  const pls=live(data.plans).filter(pfMatch);
  return `<div class="card"><div class="row-between kv-h"><h2 class="h-inline h3">Vaste inleg</h2><button type="button" class="link" data-act="addplan">+ Plan</button></div>
  ${pls.length?pls.map(pl=>{const ms=planMonths(pl),n=ms.filter(ym=>pl.done?.[ym]&&pl.done[ym]!=='skip').length,o=ms.filter(ym=>!pl.done?.[ym]).length;
    return `<div class="goal" data-plan="${esc(pl.id)}"><div class="goal-top"><button type="button" class="rowlink" data-act="editplan" data-id="${esc(pl.id)}"><b class="m">${money(pl.amount,2)}</b> <b>${esc(pl.name)}</b><span class="sr-only"> – plan bewerken</span></button><span class="label">elke ${pl.day}e</span></div>
      <div class="goal-status label">Sinds ${ymLabel(pl.start)} · ${n} van ${ms.length} maand${ms.length===1?'':'en'} ingevoerd${o?` · <span class="warn-mark">${o} open</span>`:''}${pl.acct?' · '+esc(pl.acct):''}</div></div>`}).join('')
  :'<p class="note-after hint">Leg vast dat je elke maand een vast bedrag in een munt steekt, bijvoorbeeld € 100 in Bitcoin op de 5e. Op de plandag herinnert het overzicht je eraan, en met één tik open je het ingevulde formulier.</p>'}</div>`}
function openPlan(id){
  const pl=id?(data.plans||[]).find(x=>x.id===id):null,cs=coinChoices();
  if(!pl&&!cs.length)return toast('Voeg eerst een munt toe (aankoop of volglijst)');
  openSheet(`<h2 class="h3">${pl?'Plan bewerken':'Nieuw plan voor vaste inleg'}</h2><form class="js-form" novalidate>
  <div class="field"><label for="pl_coin">Munt</label><select id="pl_coin">${cs.map(c=>`<option value="${esc(c.id)}"${pl?.coinId===c.id?' selected':''}>${esc(c.name)} (${esc((c.symbol||'').toUpperCase())})</option>`).join('')}</select></div>
  <div class="two"><div class="field"><label for="pl_amount">Bedrag per maand (€, incl. kosten)</label><input type="text" id="pl_amount" inputmode="decimal" value="${pl?plainNum(pl.amount):''}" placeholder="100"></div>
  <div class="field"><label for="pl_day">Dag van de maand</label><select id="pl_day">${Array.from({length:28},(_,i)=>i+1).map(d=>`<option${(pl?.day||Math.min(28,new Date().getDate()))===d?' selected':''}>${d}</option>`).join('')}</select></div></div>
  <div class="two"><div class="field"><label for="pl_start">Vanaf</label><input id="pl_start" type="month" value="${esc(pl?.start||ymOf(new Date()))}"></div>
  <div class="field"><label for="pl_acct">Broker / wallet</label><input type="text" id="pl_acct" list="plAcct" value="${esc(pl?pl.acct||'':settings.lastAcct||topAcct())}" autocomplete="off"><datalist id="plAcct">${accounts().map(a=>`<option value="${esc(a)}">`).join('')}</datalist></div></div>
  <button type="submit" class="btn" data-act="saveplan" data-id="${esc(pl?.id||'')}">Opslaan</button></form>
  ${pl?`<button type="button" class="btn danger" data-act="delplan" data-id="${esc(pl.id)}">Plan verwijderen</button>`:''}`);
}
function savePlan(id){
  const amount=num($('#pl_amount').value),day=+$('#pl_day').value,start=$('#pl_start').value,cid=$('#pl_coin').value;
  if(!(amount>0))return fieldErr('pl_amount','Vul een bedrag in');if(!/^\d{4}-\d{2}$/.test(start))return fieldErr('pl_start','Kies een maand');
  const c=coinChoices().find(x=>x.id===cid);if(!c)return fieldErr('pl_coin','Kies een munt');
  const now=Date.now(),e=id&&(data.plans||[]).find(x=>x.id===id),v={coinId:c.id,name:c.name,symbol:c.symbol,image:c.image,amount,day,start,acct:$('#pl_acct').value.trim(),mod:now};
  if(e)Object.assign(e,v);else(data.plans||(data.plans=[])).push({id:uid(),done:{},...v,...(pfNew()!=='main'?{pf:pfNew()}:{})});
  saveData();closeSheet();render();toast('Plan opgeslagen');
}
function planDo(id,ym){   // formulier openen, vooraf ingevuld
  const pl=(data.plans||[]).find(x=>x.id===id);if(!pl)return;
  const [y,m]=ym.split('-').map(Number),cur=ym===ymOf(new Date()),d=cur?null:new Date(y,m-1,pl.day,12,0);
  const hp=d?(priceAt(pl.coinId,d.getTime())??priceEst(pl.coinId,d.getTime())):null;   // eerdere maand: koers van die dag
  openTx({coinId:pl.coinId,type:'buy',total:pl.amount,price:hp,acct:pl.acct,pf:pfOf(pl),date:d?new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,16):null,plan:{id,ym}});
}
function planMark(id,ym,val){const pl=(data.plans||[]).find(x=>x.id===id);if(!pl)return;pl.done={...(pl.done||{}),[ym]:val};pl.mod=Date.now()}

// "Had je elke maand een vast bedrag gekocht": zelfde totale inleg per munt, gelijk verdeeld over de maanden
// vanaf je eerste aankoop, op dezelfde dag van de maand. Verkopen tellen niet mee (vergelijking van de aankopen zelf).
function dcaRows(){
  const now=Date.now(),rows=[];
  for(const id of coinIds()){const c=computeCoin(id),buys=c.txs.filter(t=>t.type==='buy');if(!buys.length||c.price==null)continue;
    const T=buys.reduce((a,t)=>a+txTotal(t),0),Q=buys.reduce((a,t)=>a+ +t.qty,0),F=buys.reduce((a,t)=>a+(+t.fee||0),0);if(!(T>0&&Q>0))continue;
    const f0=new Date(Math.min(...buys.map(txTime))),dates=[];
    for(let d=new Date(f0);d.getTime()<=now;d.setMonth(d.getMonth()+1))dates.push(d.getTime());
    if(dates.length<2)continue;
    const per=T/dates.length,r=F/T;let q=0,est=false;
    for(const ts of dates){let p=priceAt(id,ts);if(p==null){p=priceEst(id,ts);est=true}if(!(p>0)){q=NaN;break}q+=per*(1-r)/p}
    if(!(q>0))continue;
    rows.push({c,T,n:dates.length,per,avgYou:T/Q,avgDca:T/q,valYou:Q*c.price,valDca:q*c.price,est,from:f0})}
  return rows}
function dcaCard(){
  const rows=dcaRows();if(!rows.length)return '';
  const tY=rows.reduce((a,r)=>a+r.valYou,0),tD=rows.reduce((a,r)=>a+r.valDca,0),est=rows.some(r=>r.est);
  return `<div class="card rep-dca"><h2 class="h3">Vaste inleg vergeleken</h2>
  <p class="mt-0 hint">Stel dat je per munt hetzelfde totaalbedrag had ingelegd, maar gelijk verdeeld over elke maand sinds je eerste aankoop. "Jij" en "Vast" zijn de gemiddelde aankoopprijzen: lager is beter. "Verschil" is wat jouw aankopen nu meer (+) of minder (−) waard zijn. Verkopen tellen niet mee.</p>
  ${repDetails('dca-table','Vergelijking per munt',`<table class="rt"><caption class="sr-only">Jouw aankopen vergeleken met een vaste maandelijkse inleg</caption><tr><th scope="col">Munt</th><th scope="col">Jij</th><th scope="col">Vast</th><th scope="col">Verschil</th></tr>
  ${rows.map(r=>{const dv=r.valYou-r.valDca;return `<tr><th scope="row"><span title="${esc(r.c.meta.name)}">${esc(symOf(r.c))}</span><span class="sr-only"> ${esc(r.c.meta.name)}</span><div class="label note-xs">${r.n}× ${money(r.per,2)}</div></th><td class="m">${money(r.avgYou)}</td><td class="m">${r.est?'≈ ':''}${money(r.avgDca)}</td><td class="m ${cls(dv)}">${r.est?'≈ ':''}${signed(dv)}</td></tr>`}).join('')}
  <tr><th scope="row"><b>Totaal</b></th><td></td><td></td><td class="m ${cls(tY-tD)}"><b>${est?'≈ ':''}${signed(tY-tD)}</b></td></tr></table>`)}
  <p class="note-after hint">${tY>=tD?`Jouw timing leverde <b class="up">${money(tY-tD,2)}</b> meer op dan een vaste maandelijkse inleg.`:`Met een vaste maandelijkse inleg had je <b class="down">${money(tD-tY,2)}</b> meer gehad.`} Waarde gemeten tegen de huidige koersen.${est?' ≈ = voor sommige maanden geschat uit de dichtstbijzijnde bekende koersen.':''}</p></div>`}

/* ---------- vergelijking met één munt (benchmark) ---------- */
// Elke storting (of, zonder cash: elke aankoop) gaat in gedachten direct naar de gekozen munt; opnames/verkopen halen er weer uit.
let benchFetch={};
function benchData(bid){
  const hc=hasCashTx(),now=Date.now();
  const flows=TX().filter(t=>txTime(t)<=now).filter(t=>hc?isCash(t.type)||(t.type==='buy'||t.type==='sell')&&noCashPf(t):(t.type==='buy'||t.type==='sell')).map(t=>({t:txTime(t),v:hc?cashEffect(t)[isCash(t.type)?0:1]:(t.type==='buy'?txTotal(t):-txTotal(t))})).sort((a,b)=>a.t-b.t);
  if(!flows.length)return null;
  const h=data.hist?.[bid];let firstKnown=Infinity;if(h)for(const d in h)firstKnown=Math.min(firstKnown,h[d][0]);
  const px=t=>priceAt(bid,Math.max(t,firstKnown))??priceAt(bid,t);
  const S={};coinIds().forEach(id=>S[id]=coinStates(id));
  let units=0,early=false;const ev=[];
  for(const f of flows){const pr=px(f.t);if(pr==null)return{pending:true};if(f.t<firstKnown-1.5*DAY)early=true;units+=f.v/pr;ev.push([f.t,units])}
  const t0=flows[0].t,span=now-t0,step=span>400*DAY?7*DAY:span>3*DAY?DAY:36e5;
  const pts=[];let k=0,u=0;
  for(let t=t0;t<now+step;t+=step){const tt=Math.min(t,now);while(k<ev.length&&ev[k][0]<=tt){u=ev[k][1];k++}
    const o=snapshot(tt,S,now),pr=tt>=now-15*6e4?prices[bid]?.price:px(tt);if(pr==null||o.unknown.length)return {pts:[],incomplete:true};pts.push([tt,hc?o.total:o.crypto,u*pr]);if(tt===now)break}
  const last=pts[pts.length-1];
  return{pts,you:last?.[1],bench:last?.[2],early,firstKnown,hc};
}
function benchCard(){
  const opts=[...new Set(['bitcoin','ethereum',...coinIds(),...live(data.watch).map(w=>w.id)])];
  const nameOf=id=>(data.txs.find(t=>t.coinId===id)||live(data.watch).find(w=>w.id===id)||{}).name||({bitcoin:'Bitcoin',ethereum:'Ethereum'}[id])||id;
  const bid=opts.includes(settings.bench)?settings.bench:'bitcoin',nm=nameOf(bid);
  // koersen van de vergelijkingsmunt nog niet in het archief? eenmalig ophalen
  if(!prices[bid]||!data.hist?.[bid]){if(!benchFetch[bid]){benchFetch[bid]=1;Promise.all([prices[bid]?null:fetchPrice(bid),data.hist?.[bid]?null:fetchChart(bid,'365').catch(()=>{})]).then(()=>{if(/^#analyse/.test(location.hash)&&repTab()==='vergelijken')inEUR(renderReports)})}}
  const B=benchData(bid);
  const sel=`<select class="bench-sel" data-act="bench">${opts.map(id=>`<option value="${esc(id)}"${id===bid?' selected':''}>${esc(nameOf(id))}</option>`).join('')}</select>`;
  let body;
  if(!B)body='<p class="hint">Nog geen stortingen of aankopen om te vergelijken.</p>';
  else if(B.incomplete)body='<p class="hint">Vergelijking niet beschikbaar: koersinformatie onvolledig.</p>';
  else if(B.pending||!B.pts.length)body='<p class="hint">Koersgeschiedenis wordt opgehaald…</p>';
  else if(settings.privacy)body='<p class="hint">Persoonlijke vergelijking verborgen in privacymodus.</p>';
  else{
    const d=B.you-B.bench,dp=B.bench>0?d/B.bench*100:null,pts=B.pts,t0=pts[0][0],t1=pts[pts.length-1][0];
    let lo=Infinity,hi=-Infinity;pts.forEach(p=>{lo=Math.min(lo,p[1],p[2]);hi=Math.max(hi,p[1],p[2])});if(hi-lo<1e-9){hi+=1;lo-=1}
    const X=t=>(t-t0)/(t1-t0||1)*1000,Y=v=>6+(1-(v-lo)/(hi-lo))*88,L=i=>pts.map((p,j)=>(j?'L':'M')+X(p[0]).toFixed(1)+' '+Y(p[i]).toFixed(2)).join('');
    const ticks=axisTicks(lo,hi,4).t.filter(v=>Y(v)>=0&&Y(v)<=100);
    const labs=ticks.map(v=>money(v,0)),aw=Math.max(4,...labs.map(l=>l.length))*0.65+0.8;
    const grid=ticks.map(v=>`<line class="pc-grid" x1="0" x2="1000" y1="${Y(v).toFixed(2)}" y2="${Y(v).toFixed(2)}" vector-effect="non-scaling-stroke"/>`).join('');
    body=`<div class="mt-6 kv">
      <div><span class="label">Jouw portfolio</span><b class="m">${money(B.you,2)}</b></div>
      <div><span class="label">Alles in ${esc(nm)}</span><b class="m">${money(B.bench,2)}</b></div>
      <div><span class="label">Verschil</span><b class="${cls(d)}"><span class="m">${signed(d)}</span> <small>${pct(dp)}</small></b></div></div>
      <div class="pc bench-chart" role="img" aria-label="${esc('Portefeuillevergelijking: eigen portefeuille '+money(B.you,2)+', alles in '+nm+' '+money(B.bench,2)+', verschil '+signed(d))}"><div class="pc-plot"><svg aria-hidden="true" focusable="false" viewBox="0 0 1000 100" preserveAspectRatio="none">${grid}<path class="cpt-chart-reference" d="${L(2)}" fill="none" stroke="var(--cpt-chart-reference)" stroke-width="2" stroke-dasharray="5 4" vector-effect="non-scaling-stroke"/><path class="cpt-chart-primary" d="${L(1)}" fill="none" stroke="var(--cpt-chart-primary)" stroke-width="2.4" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg></div><div class="pc-axis" aria-hidden="true" style="width:${aw.toFixed(1)}em"><div class="pc-axis-in">${ticks.map((v,i)=>`<span style="top:${Y(v).toFixed(2)}%">${labs[i]}</span>`).join('')}</div></div></div>
      ${xAxisRow(t0,t1,aw.toFixed(1))}<ul class="pa-legend cpt-pf-legend"><li><i class="cpt-key-primary" aria-hidden="true"></i>Jouw portfolio</li><li><i class="cpt-key-reference" aria-hidden="true"></i>Alles in ${esc(nm)}</li></ul>
      <p class="note-after hint">${d>=0?`Je doet het <b class="up">beter</b> dan alles in ${esc(nm)}.`:`Met alles in ${esc(nm)} had je <b class="down">meer</b> gehad.`} De vergelijking rekent zonder transactiekosten voor ${esc(nm)}.${B.early?` Voor stortingen vóór ${new Date(B.firstKnown).toLocaleDateString('nl-NL',{day:'numeric',month:'short',year:'numeric'})} is de oudst bekende koers gebruikt.`:''}</p>`;
  }
  return `<div class="card bench-card"><h2 class="h3">Vergelijking</h2>${financeHelp('Benchmark','Een referentie waarmee je het resultaat van je portefeuille vergelijkt. Hier simuleert de app dezelfde inleg en opnames in de gekozen munt.')}<p class="hint">Wat als je elke ${hasCashTx()?'storting':'aankoop'} direct in één munt had gestoken?</p>
  <label class="bench-label label">Vergelijk met ${sel}</label>${body}</div>`;
}
/* ---------- munten vergelijken in één grafiek (wens W27) ---------- */
// Twee of drie munten in procenten vanaf het begin van de periode, ook munten die je niet hebt (volglijst).
// Keuze per apparaat: settings.cmpIds (3 plekken, '' = leeg) en settings.cmpR ('30', '90' of '365').
const CMP_R=[['30','1M'],['90','3M'],['365','1J']],CMP_DASH=['','6 4','2 3'];
let cmpErr={},cmpTried={};   // cmpTried: niet steeds opnieuw ophalen als het mislukt (bijv. CoinGecko druk)
function cmpOpts(){return [...new Set(['bitcoin','ethereum',...coinIds(),...live(data.watch).map(w=>w.id)])]}
function coinNameOf(id){return (data.txs.find(t=>t.coinId===id)||live(data.watch).find(w=>w.id===id)||{}).name||({bitcoin:'Bitcoin',ethereum:'Ethereum'}[id])||id}
function cmpCard(){
  const opts=cmpOpts(),r=CMP_R.some(([d])=>d===settings.cmpR)?settings.cmpR:'90';
  let ids=Array.isArray(settings.cmpIds)?settings.cmpIds.slice(0,3):[];
  if(!ids.length){const own=openCoins().map(c=>c.coinId);ids=[...new Set([own[0]||'bitcoin',own[1]||'ethereum',...opts])].slice(0,2)}
  while(ids.length<3)ids.push('');ids=ids.map(id=>opts.includes(id)?id:'');
  const sel=(i)=>`<div class="field cmp-f"><label for="cmp_${i}">Munt ${i+1}${i===2?' (mag leeg)':''}</label><select id="cmp_${i}" class="cmp-sel" data-act="cmpsel" data-i="${i}">${i===2||!ids[i]?'<option value="">–</option>':''}${opts.map(id=>`<option value="${esc(id)}"${id===ids[i]?' selected':''}>${esc(coinNameOf(id))}</option>`).join('')}</select></div>`;
  const chosen=[...new Set(ids.filter(Boolean))],ser=[];let pending=false,failed=[];
  chosen.forEach((id,i)=>{const key=id+'|'+r,c=chartCache[key];
    if(!c&&!cmpErr[key])pending=true;
    if(!c||Date.now()-c.ts>=chartTtl(r)){if(!cmpErr[key]&&!(performance.now()-(cmpTried[key]??-1e9)<6e4)){cmpTried[key]=performance.now();fetchChart(id,r).then(()=>{if(/^#analyse/.test(location.hash)&&repTab()==='vergelijken')keepFocus(()=>inEUR(renderReports))}).catch(()=>{cmpErr[key]=1;if(/^#analyse/.test(location.hash)&&repTab()==='vergelijken')keepFocus(()=>inEUR(renderReports))})}}
    if(c?.pts?.length>1)ser.push({id,i:ids.indexOf(id),pts:c.pts});else if(cmpErr[key])failed.push(coinNameOf(id))});
  let body='';
  if(chosen.length<2)body='<p class="hint">Kies minstens twee verschillende munten.</p>';
  else if(pending||ser.length<2)body=`<p class="hint">${pending||!failed.length?'Koersen ophalen…':'Koersen niet beschikbaar voor '+esc(failed.join(', '))+'.'}</p>`;
  else{
    const t0=Math.max(...ser.map(x=>x.pts[0][0])),t1=Math.min(...ser.map(x=>x.pts[x.pts.length-1][0]));
    const common=ser.map(x=>x.pts.filter(q=>q[0]>=t0&&q[0]<=t1&&Number.isFinite(q[0])&&Number.isFinite(q[1])&&q[1]>0));
    if(common.some(p=>p.length<2))body='<p class="hint">Onvoldoende overlappende koersgegevens om te vergelijken.</p>';
    else{
    ser.forEach((x,i)=>{const p=common[i],b=p[0][1];x.l=p.map(q=>[q[0],(q[1]/b-1)*100]);x.end=x.l[x.l.length-1][1]});
    let lo=Math.min(0,...ser.flatMap(x=>x.l.map(q=>q[1]))),hi=Math.max(0,...ser.flatMap(x=>x.l.map(q=>q[1])));if(hi-lo<1e-9){hi+=1;lo-=1}
    const X=t=>(t-t0)/(t1-t0||1)*1000,Y=v=>4+(1-(v-lo)/(hi-lo))*92;
    const ticks=axisTicks(lo,hi,4).t.filter(v=>Y(v)>=0&&Y(v)<=100);
    const grid=ticks.map(v=>`<line class="pc-grid${Math.abs(v)<1e-9?' z':''}" x1="0" x2="1000" y1="${Y(v).toFixed(2)}" y2="${Y(v).toFixed(2)}" vector-effect="non-scaling-stroke"/>`).join('');
    const best=[...ser].sort((a,b)=>b.end-a.end)[0],days=Math.round((t1-t0)/DAY);
    body=`<div class="bchart cmp-chart" role="img" aria-label="${esc('Koersvergelijking: '+ser.map(x=>coinNameOf(x.id)+' '+pct1(x.end)).join('; '))}"><svg aria-hidden="true" focusable="false" viewBox="0 0 1000 100" preserveAspectRatio="none">${grid}${ser.map(x=>`<path d="${x.l.map((q,j)=>(j?'L':'M')+X(q[0]).toFixed(1)+' '+Y(q[1]).toFixed(2)).join('')}" fill="none" stroke="${PAL[x.i]}" stroke-width="2.2" stroke-dasharray="${CMP_DASH[x.i]}" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>`).join('')}</svg>
      ${ticks.map(v=>`<span class="cmp-y label" aria-hidden="true" style="top:${Y(v).toFixed(2)}%">${pct1(v)}</span>`).join('')}</div>${xAxisRow(t0,t1)}
      <ul class="cmp-legend">${ser.map(x=>`<li><svg class="cmp-key" aria-hidden="true" focusable="false" viewBox="0 0 24 6"><path d="M0 3H24" stroke="${PAL[x.i]}" stroke-width="3" stroke-dasharray="${CMP_DASH[x.i]}"/></svg>${esc(coinNameOf(x.id))} <b class="${cls(x.end)}">${pct1(x.end)}</b></li>`).join('')}</ul>
      <p class="note-after hint"><b>${esc(coinNameOf(best.id))}</b> liep het beste in de afgelopen ${days} dagen. Alle lijnen beginnen op 0%, zodat je ziet welke munt het meest steeg of daalde, los van de koers.</p>`}}
  return `<div class="card cmp"><h2 class="h3">Munten vergelijken</h2>
  <fieldset class="seg mini"><legend class="sr-only">Periode munten vergelijken</legend>${CMP_R.map(([d,l])=>`<button type="button" data-rp="cmpR:${d}" class="${r===d?'on':''}">${l}</button>`).join('')}</fieldset>
  <div class="cmp-sels">${[0,1,2].map(sel).join('')}</div>${body}
  <p class="hint mb-0">Andere munt erbij? Zet hem op je volglijst; dan staat hij hier ook in de lijst.</p></div>`;
}
/* ---------- volglijst ---------- */
function watchReference(w,now=Date.now()){
  if(!w||w.del||!Number.isFinite(w.followedAt)||w.followedAt<=0||w.followedAt>now||!Number.isFinite(w.followPrice)||w.followPrice<=0||!Number.isFinite(w.followQuoteAt)||w.followQuoteAt<=0||w.followQuoteAt>now||!Number.isFinite(w.followMeasuredAt)||w.followMeasuredAt<w.followedAt||w.followMeasuredAt>now||w.followQuoteAt>w.followMeasuredAt||w.followMeasuredAt-w.followQuoteAt>=15*6e4||w.followMeasuredAt>(w.mod??0))return null;
  return {price:w.followPrice,ts:w.followMeasuredAt,quoteAt:w.followQuoteAt};
}
function captureWatchReference(w,now=Date.now()){
  if(!w||w.del||w.followPending!==true||watchReference(w,now)||!Number.isFinite(w.followedAt)||w.followedAt<=0||w.followedAt>now)return false;
  const q=quoteQuality(prices[w.id],now);
  if(q.status!=='observed')return false;
  Object.assign(w,{followPrice:q.price,followQuoteAt:q.ts,followMeasuredAt:now,mod:Math.max(now,(w.mod||0)+1)});
  return true;
}
function capturePendingWatchReferences(now=Date.now(),ids=null){
  let changed=false;
  for(const w of live(data.watch))if((!ids||ids.has(w.id))&&w.followPending===true&&captureWatchReference(w,now)){delete w.followPending;changed=true}
  if(changed)saveData();
}
function watchPerformance(w,now=Date.now()){
  const ref=watchReference(w,now),q=quoteQuality(prices[w?.id],now);
  const rate=ref&&q.status==='observed'&&q.ts>=ref.quoteAt?(q.price/ref.price-1)*100:null;
  return {ref,rate:Number.isFinite(rate)?rate:null,status:q.status};
}
function watchPerformanceHTML(w){
  if(!w||w.del||settings.privacy)return '';
  const p=watchPerformance(w);
  if(!p.ref)return '<div class="note-xs label watch-performance">Sinds volgen: – '+(w.followPending===true?'(wacht op actuele koers)':'(geen referentie)')+'</div>';
  const when=fmtTs(p.ref.ts);
  return `<div class="note-xs watch-performance"><span class="m ${cls(p.rate)}">${pct(p.rate)}</span> <span class="label">sinds ${esc(when)} (EUR)${p.rate===null?' · actuele koers ontbreekt':''}</span></div>`;
}
function watchReferenceCard(id){
  const w=live(data.watch).find(x=>x.id===id);if(!w||settings.privacy)return '';
  const p=watchPerformance(w);
  return `<section class="card watch-reference"><h2 class="h3">Sinds volgen</h2>${watchPerformanceHTML(w)}${p.ref?`<p class="hint">Referentie: ${inEUR(()=>money(p.ref.price))} · koersmoment ${esc(fmtTs(p.ref.quoteAt))}. Koersverandering in EUR, geen persoonlijk beleggingsresultaat.</p>`:`<p class="hint">${w.followPending===true?'De eerste beschikbare actuele koers wordt het meetpunt.':'Voor deze bestaande volglijstpositie is geen betrouwbare oorspronkelijke referentie beschikbaar. Start desgewenst een nieuwe meting.'}</p>${w.followPending===true?'':'<button type="button" class="btn sec" data-act="watchbaseline">Meting vanaf nu starten</button>'}`}</section>`;
}
function startWatchReference(id){
  if(locked||settings.privacy||transactionIntegrityError())return;
  const w=live(data.watch).find(x=>x.id===id);if(!w||watchReference(w)||w.followPending===true)return;
  const now=Date.now();Object.assign(w,{followedAt:now,followPending:true,mod:Math.max(now,(w.mod||0)+1)});
  if(captureWatchReference(w,now))delete w.followPending;
  saveData();render();if(w.followPending===true)refreshPrices();
}
function watchSection(){
  const w=watchSorted();
  return `<div class="list-head"><h2>Volglijst</h2><button type="button" class="link" data-act="addwatch">+ Toevoegen</button></div>
  ${w.length?`<ul class="list only-m">${w.map(x=>{const P=prices[x.id]||{},n=live(data.alerts).filter(a=>a.coinId===x.id&&!a.hit).length;
    return `<li class="row" data-coin="${esc(x.id)}">${coinIcon({coinId:x.id,symbol:x.symbol,image:x.image})}<div class="grow"><div class="name"><a class="rowlink" href="#coin/${encodeURIComponent(x.id)}">${esc(x.name)}</a></div><div class="meta">${esc((x.symbol||'').toUpperCase())}${n?` · ${n} alert${n>1?'s':''}`:''}</div></div>
    <div class="right"><div class="v">${money(P.price)}</div><div class="chg ${cls(chU(P.ch24))}">${pct(chU(P.ch24))}</div>${watchPerformanceHTML(x)}</div></li>`}).join('')}</ul>${holdingsTable(w.map(watchRow),true)}`
  :'<div class="empty-card empty-sm card">Volg munten die je (nog) niet hebt: koers, grafiek en prijsalerts.</div>'}`;
}
// volglijst in de gekozen volgorde (settings.wsort = {k, d:'desc'|'asc'}); munten zonder waarde staan altijd onderaan
function watchSorted(){const w=watchOnly(),ws=settings.wsort;if(!ws?.k)return w;const f=ws.d==='asc'?1:-1;
  if(ws.k==='name')return [...w].sort((a,b)=>f*(a.name||'').localeCompare(b.name||'','nl'));
  const val=x=>{const v=ws.k==='ch4h'?ch4h(x.id):watchRow(x)[ws.k];return Number.isFinite(v)?v:null};
  return w.map(x=>[x,val(x)]).sort((a,b)=>a[1]==null?(b[1]==null?0:1):b[1]==null?-1:f*(a[1]-b[1])).map(a=>a[0])}
// een munt van de volglijst als rij in dezelfde tabel als Bezittingen: je hebt er niets van, dus aantal, waarde, geïnvesteerd en resultaat zijn 0
function watchRow(x){const P=prices[x.id]||{};
  return{coinId:x.id,meta:{coinId:x.id,symbol:x.symbol,name:x.name,image:x.image},qty:0,avg:null,price:P.price,ch1h:chP(P.m?.ch1h,1/24),ch24:chU(P.ch24),ch7:chP(P.m?.ch7,7),ch30:chP(P.m?.ch30,30),ch1y:chP(P.m?.ch1y,365),
    value:0,cost:0,unreal:0,unrealPct:0,alerts:live(data.alerts).filter(a=>a.coinId===x.id&&!a.hit).length}}
function openWatchAdd(){
  openSheet(`<h2 class="h3">Munt volgen</h2><div class="field"><label for="w_search">Munt zoeken</label><input type="text" id="w_search" enterkeyhint="search" placeholder="bijv. Solana, XRP" autocomplete="off"></div><ul class="results" id="f_results"></ul>`);
  const s=$('#w_search');s.focus();s.oninput=()=>{clearTimeout(s._t);s._t=setTimeout(()=>searchCoins(s.value,'wpick'),300)};
}
function setWatch(c,on){
  if(locked||transactionIntegrityError())return;
  const now=Date.now(),e=(data.watch||(data.watch=[])).find(w=>w.id===c.id),fresh=on&&(!e||e.del);
  if(e){e.del=!on;e.mod=Math.max(now,(e.mod||0)+1);Object.assign(e,{name:c.name||e.name,symbol:c.symbol||e.symbol,image:c.image||e.image})}
  else if(on)data.watch.push({id:c.id,name:c.name,symbol:c.symbol,image:c.image,mod:now});
  const w=e||data.watch.find(x=>x.id===c.id);
  if(fresh&&w){delete w.followPrice;delete w.followQuoteAt;delete w.followMeasuredAt;w.followedAt=now;w.followPending=true;if(captureWatchReference(w,now))delete w.followPending}
  if(!on&&w)delete w.followPending;
  saveData();if(on&&!prices[c.id])fetchPrice(c.id).then(()=>{if(!locked)render()});else if(on&&w?.followPending===true)refreshPrices();
}
/* ---------- prijsalerts ---------- */
let alertForm=null;
// grote bedragen leesbaar: € 1,23 bln · € 45,6 mld · € 789 mln
function bigEur(v){if(v==null||!isFinite(v))return '–';const un=unitNow();if(un==='USD')v=v*fx.btcUsd/fx.btcEur;if(un==='BTC'&&Math.abs(v)<1e9*fx.btcEur)return money(v,2);if(un==='BTC')v=v/fx.btcEur;
  const a=Math.abs(v),f=(x,u)=>(un==='BTC'?'₿ ':un==='USD'?'$ ':'€ ')+x.toLocaleString('nl-NL',{maximumFractionDigits:x<10?2:x<100?1:0})+' '+u;
  return a>=1e12?f(a/1e12,'bln'):a>=1e9?f(a/1e9,'mld'):a>=1e6?f(a/1e6,'mln'):un==='EUR'?money(v,0):inEUR(()=>new Intl.NumberFormat('nl-NL',{style:'currency',currency:un==='USD'?'USD':'EUR',currencyDisplay:'narrowSymbol',maximumFractionDigits:0}).format(v))}
function bigNum(v){if(v==null||!isFinite(v))return '–';const a=Math.abs(v),f=(x,u)=>x.toLocaleString('nl-NL',{maximumFractionDigits:x<10?2:x<100?1:0})+' '+u;
  return a>=1e9?f(a/1e9,'mld'):a>=1e6?f(a/1e6,'mln'):Math.round(a).toLocaleString('nl-NL')}
/* ---------- gemiddelde-prijs-calculator (wens W12) ---------- */
// Wat wordt je gemiddelde aankoopprijs als je bijkoopt, of hoeveel moet je bijkopen voor een bepaald gemiddelde?
// Rekent met je huidige positie (FIFO, kosten inbegrepen) en een kostenpercentage over het aankoopbedrag.
let avgMode='amount',avgIn={coin:null};   // invoer blijft bewaard als de pagina ververst (koersupdate)
function coinFeePct(c){const b=c.txs.filter(t=>t.type==='buy'),T=b.reduce((a,t)=>a+txTotal(t),0),F=b.reduce((a,t)=>a+(+t.fee||0),0);return T>0&&F>0?F/T*100:0.25}
function avgCalcCard(c){
  if(!(c.qty>1e-12)||c.price==null||!c.avg)return '';
  const sym=esc((c.meta.symbol||'').toUpperCase());if(avgIn.coin!==c.coinId)avgIn={coin:c.coinId};const v=k=>esc(avgIn[k]??'');
  return `<div class="card avg-calc"><h2 class="h3">Gemiddelde aankoopprijs berekenen</h2>
  <p class="mt-0 hint">Nu: <b class="m">${qtyf(c.qty)} ${sym}</b> met een gemiddelde van <b class="m">${money(c.avg)}</b>.</p>
  <fieldset class="seg"><legend class="sr-only">Wat wil je berekenen</legend><button type="button" data-avgmode="amount" class="all ${avgMode==='amount'?'on':''}">Bijkopen voor bedrag</button><button type="button" data-avgmode="target" class="all ${avgMode==='target'?'on':''}">Naar doelgemiddelde</button></fieldset>
  <div class="field"${avgMode==='amount'?'':' hidden'}><label for="ac_amount">Bedrag (€, incl. kosten)</label><input type="text" id="ac_amount" inputmode="decimal" enterkeyhint="done" placeholder="bijv. 200" value="${v('amount')}"></div>
  <div class="field"${avgMode==='target'?'':' hidden'}><label for="ac_target">Gewenst gemiddelde (€)</label><input type="text" id="ac_target" inputmode="decimal" enterkeyhint="done" placeholder="${plainNum(+(c.avg*0.95).toPrecision(4))}" value="${v('target')}"></div>
  <div class="two"><div class="field"><label for="ac_price">Koers bij aankoop (€)</label><input type="text" id="ac_price" inputmode="decimal" value="${avgIn.price??plainNum(+c.price.toPrecision(8))}"></div>
  <div class="field"><label for="ac_fee">Kosten (%)</label><input type="text" id="ac_fee" inputmode="decimal" value="${avgIn.fee??plainNum(+coinFeePct(c).toFixed(3))}"></div></div>
  <output id="ac_out" for="ac_amount ac_target ac_price ac_fee" class="ac-out" aria-live="polite"></output>
  <button type="button" class="btn sec" data-act="avgbuy" hidden>Als aankoop invoeren</button></div>`}
/* ---------- verkoopsimulator (wens W2) ---------- */
// Wat gebeurt er als je (een deel) verkoopt: welke aankopen via FIFO worden afgeboekt, je gerealiseerde resultaat na kosten
// en wat je overhoudt. Er wordt niets opgeslagen; met de knop open je het verkoopformulier al ingevuld.
let simMode='pct',simIn={coin:null},simSell=null;
function sellSimCard(c){
  if(!(c.qty>1e-12)||c.price==null)return '';
  const sym=esc((c.meta.symbol||'').toUpperCase());if(simIn.coin!==c.coinId)simIn={coin:c.coinId};const v=k=>esc(simIn[k]??'');
  const lbl={qty:`Aantal (${sym})`,amount:'Bedrag dat je wilt ontvangen (€, na kosten)',pct:'Deel van je positie (%)'};
  return `<div class="card sell-sim"><h2 class="h3">Verkoop simuleren</h2>
  <p class="mt-0 hint">Zie wat een verkoop oplevert en welke aankopen worden afgeboekt (FIFO: oudste eerst). Er wordt niets opgeslagen.</p>
  <fieldset class="seg"><legend class="sr-only">Hoe wil je de verkoop opgeven</legend>${[['pct','Percentage'],['qty','Aantal'],['amount','Bedrag']].map(([k,l])=>`<button type="button" data-simmode="${k}" class="all ${simMode===k?'on':''}" aria-pressed="${simMode===k}">${l}</button>`).join('')}</fieldset>
  <div class="field"><label for="ss_val" id="ss_lbl">${lbl[simMode]}</label><input type="text" id="ss_val" inputmode="decimal" enterkeyhint="done" placeholder="${simMode==='pct'?'bijv. 25':simMode==='qty'?plainNum(+(c.qty/2).toPrecision(4)):'bijv. 200'}" value="${v('val')}"></div>
  <div class="sim-quick">${[25,50,100].map(p=>`<button type="button" class="link" data-simpct="${p}">${p===100?'Alles':p+'%'}</button>`).join('')}</div>
  <div class="two"><div class="field"><label for="ss_price">Verkoopkoers (€)</label><input type="text" id="ss_price" inputmode="decimal" value="${simIn.price??plainNum(+c.price.toPrecision(8))}"></div>
  <div class="field"><label for="ss_fee">Kosten (%)</label><input type="text" id="ss_fee" inputmode="decimal" value="${simIn.fee??plainNum(+coinFeePct(c).toFixed(3))}"></div></div>
  <output id="ss_out" for="ss_val ss_price ss_fee" class="ac-out" aria-live="polite"></output>
  <button type="button" class="btn sec" data-act="simsell" hidden>Als verkoop invoeren</button></div>`}
function initSellSim(c){
  const card=$('.sell-sim');if(!card)return;
  const sym=esc((c.meta.symbol||'').toUpperCase()),out=$('#ss_out'),btn=card.querySelector('[data-act=simsell]');
  const lots=c.txs.filter(t=>isIn(t)&&c.lotMap[t.id]?.remaining>1e-12).map(t=>({t,q:c.lotMap[t.id].remaining,unit:c.lotMap[t.id].unit}));
  const lbl={qty:`Aantal (${sym})`,amount:'Bedrag dat je wilt ontvangen (€, na kosten)',pct:'Deel van je positie (%)'};
  const calc=()=>inEUR(()=>{simSell=null;btn.hidden=true;
    const P=num($('#ss_price').value),f=(num($('#ss_fee').value)||0)/100,V=num($('#ss_val').value),Q=c.qty;
    if(!(P>0)||!(f>=0&&f<1)){out.innerHTML='<span class="hint">Vul een geldige koers en kosten in.</span>';return}
    if(!(V>0)){out.innerHTML='';return}
    let q=simMode==='pct'?Q*V/100:simMode==='qty'?V:V/(P*(1-f));
    if(q>Q*(1+1e-9)){out.innerHTML=`<span class="warn-mark">Je hebt maar ${qtyf(+Q.toPrecision(10))} ${sym}${simMode==='amount'?`; dat levert na kosten hooguit ${money(Q*P*(1-f),2)} op`:''}.</span>`;return}
    q=Math.min(q,Q);
    const gross=q*P,fee=gross*f,net=gross-fee;let left=q,cost=0;const used=[];
    for(const l of lots){if(left<=1e-12)break;const take=Math.min(l.q,left);used.push({...l,take});cost+=take*l.unit;left-=take}
    const res=net-cost,rest=Q-q,restCost=c.cost-cost,p=portfolio();
    out.innerHTML=`<div class="kv">
      <div><span class="label">Je verkoopt</span><b class="m">${qtyf(+q.toPrecision(8))} ${sym}</b></div>
      <div><span class="label">Opbrengst</span><span class="m">${money(gross,2)} <span class="label">− kosten ${money(fee,2)}</span></span></div>
      <div><span class="label">Je ontvangt</span><b class="m">${money(net,2)}</b></div>
      <div><span class="label">Gerealiseerd resultaat</span><b class="m ${cls(res)}">${signed(res)} <span>(${pct(cost>0?res/cost*100:null)})</span></b></div>
      <div><span class="label">Daarna in bezit</span><span class="m">${rest>1e-12?`${qtyf(+rest.toPrecision(10))} ${sym} · ${money(rest*P,2)}`:'niets meer'}</span></div>
      ${rest>1e-12?`<div><span class="label">Gemiddelde aankoopprijs daarna</span><span class="m">${money(restCost/rest)} <span class="label">(nu ${money(c.avg)})</span></span></div>`:''}
      ${p.hasCash?`<div><span class="label">Cash daarna</span><span class="m">${money(p.cash+net,2)}</span></div>`:''}</div>
      <details class="mt-10 sim-lots"><summary>Afgeboekte aankopen (${used.length})</summary><div class="tbl-scroll"><table class="rt"><caption class="sr-only">Aankopen die bij deze verkoop worden afgeboekt, oudste eerst</caption>
      <tr><th scope="col">Aankoop</th><th scope="col">Afgeboekt</th><th scope="col">Aankoopkoers</th><th scope="col">Resultaat</th></tr>
      ${used.map(u=>{const r=u.take*(P*(1-f)-u.unit);return `<tr><th scope="row">${tm(u.t.date,new Date(u.t.date).toLocaleDateString('nl-NL',{day:'numeric',month:'short',year:'2-digit'}))}${u.t.type==='receive'?'<div class="note-xs label">ontvangen</div>':''}</th><td class="m">${qtyf(+u.take.toPrecision(8))}${u.take<u.q-1e-12?`<div class="note-xs label">van ${qtyf(+u.q.toPrecision(8))}</div>`:''}</td><td class="m">${money(u.unit)}</td><td class="m ${cls(r)}">${signed(r)}</td></tr>`}).join('')}</table></div></details>`;
    simSell={coinId:c.coinId,total:Math.round(net*100)/100,price:P,fee:Math.round(fee*100)/100};btn.hidden=false;setTimeout(markScrollers,0)});
  const val=$('#ss_val');
  card.querySelectorAll('input').forEach(i=>i.oninput=()=>{simIn[i.id.slice(3)]=i.value;calc()});
  card.querySelectorAll('[data-simmode]').forEach(b=>b.onclick=()=>{
    // omrekenen naar de nieuwe invoer zodat je dezelfde verkoop houdt
    const P=num($('#ss_price').value),f=(num($('#ss_fee').value)||0)/100,V=num(val.value),Q=c.qty;let q=null;
    if(V>0&&P>0)q=simMode==='pct'?Q*V/100:simMode==='qty'?V:V/(P*(1-f));
    simMode=b.dataset.simmode;card.querySelectorAll('[data-simmode]').forEach(x=>{x.classList.toggle('on',x===b);x.setAttribute('aria-pressed',x===b)});
    $('#ss_lbl').textContent=lbl[simMode];
    if(q!=null){val.value=String(simMode==='pct'?+(q/Q*100).toFixed(2):simMode==='qty'?+q.toPrecision(8):+(q*P*(1-f)).toFixed(2)).replace('.',',');simIn.val=val.value}
    val.placeholder=simMode==='pct'?'bijv. 25':simMode==='qty'?plainNum(+(Q/2).toPrecision(4)):'bijv. 200';calc();val.focus()});
  card.querySelectorAll('[data-simpct]').forEach(b=>b.onclick=()=>{simMode='pct';card.querySelectorAll('[data-simmode]').forEach(x=>{const on=x.dataset.simmode==='pct';x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)});
    $('#ss_lbl').textContent=lbl.pct;val.value=b.dataset.simpct;simIn.val=val.value;calc()});
  calc()}
let avgBuy=null;
function initAvgCalc(c){
  const card=$('.avg-calc');if(!card)return;
  const sym=esc((c.meta.symbol||'').toUpperCase()),out=$('#ac_out'),btn=card.querySelector('[data-act=avgbuy]');
  const calc=()=>{const P=num($('#ac_price').value),f=(num($('#ac_fee').value)||0)/100,Q=c.qty,C=c.cost,avg=C/Q;avgBuy=null;btn.hidden=true;
    if(!(P>0)||!(f>=0&&f<1)){out.innerHTML='<span class="hint">Vul een geldige koers en kosten in.</span>';return}
    let A;
    if(avgMode==='amount'){A=num($('#ac_amount').value);if(!(A>0)){out.innerHTML='';return}}
    else{const X=num($('#ac_target').value);if(!(X>0)){out.innerHTML='';return}
      const lim=P/(1-f);   // grens: lager (of hoger) dan de bijkoopprijs incl. kosten kan je gemiddelde nooit komen
      if(Math.abs(X-avg)/avg<1e-6){out.innerHTML='<span class="hint">Dat is al je huidige gemiddelde.</span>';return}
      A=(X*Q-C)/(1-X*(1-f)/P);
      if(!(A>0)||!isFinite(A)){const why=X<avg
          ?(lim>=avg?`Je gemiddelde verlagen kan nu niet: de koers met kosten (${money(lim)}) ligt boven je gemiddelde (${money(avg)}), dus bijkopen verhoogt het. Vul hierboven een lagere koers in om te zien wat er nodig is als de koers daalt.`
                    :`Lager dan ${money(lim)} kan niet: bijkopen tegen ${money(P)} (met kosten ${money(lim)}) brengt je gemiddelde nooit verder omlaag dan dat.`)
          :(lim<=avg?`Je gemiddelde verhogen kan alleen door duurder bij te kopen dan je huidige gemiddelde (${money(avg)}). Vul hierboven een hogere koers in.`
                    :`Hoger dan ${money(lim)} kan niet: bijkopen tegen ${money(P)} (met kosten ${money(lim)}) brengt je gemiddelde nooit verder omhoog dan dat.`);
        out.innerHTML=`<span class="warn-mark">${why}</span>`;return}}
    const nq=A*(1-f)/P,fee=A*f,na=(C+A)/(Q+nq),ch=(na/avg-1)*100;
    out.innerHTML=`<div class="kv"><div><span class="label">${avgMode==='amount'?'Je koopt':'Nodig'}</span><b class="m">${money(A,2)}</b></div>
      <div><span class="label">Dat is</span><b class="m">${qtyf(+nq.toPrecision(8))} ${sym}</b></div>
      <div><span class="label">Kosten</span><span class="m">${money(fee,2)}</span></div>
      <div><span class="label">Nieuw gemiddelde</span><b class="m">${money(na)} <span class="${cls(-ch)}">(${pct(ch)})</span></b></div>
      <div><span class="label">Daarna in bezit</span><span class="m">${qtyf(+(Q+nq).toPrecision(10))} ${sym}</span></div></div>`;
    avgBuy={coinId:c.coinId,total:Math.round(A*100)/100,price:P,fee:fee};btn.hidden=false};
  card.querySelectorAll('input').forEach(i=>i.oninput=()=>{avgIn[i.id.slice(3)]=i.value;calc()});
  card.querySelectorAll('[data-avgmode]').forEach(b=>b.onclick=()=>{avgMode=b.dataset.avgmode;card.querySelectorAll('[data-avgmode]').forEach(x=>x.classList.toggle('on',x===b));
    $('#ac_amount').closest('.field').hidden=avgMode!=='amount';$('#ac_target').closest('.field').hidden=avgMode!=='target';calc();(avgMode==='amount'?$('#ac_amount'):$('#ac_target')).focus()});
  calc()}

function marketCard(c){
  const P=prices[c.coinId]||{},m=P.m;if(!m)return '';
  const sym=esc((c.meta.symbol||'').toUpperCase()),dd=s=>s?new Date(s).toLocaleDateString('nl-NL',{day:'numeric',month:'short',year:'numeric'}):'';
  const range=m.lo!=null&&m.hi!=null&&m.hi>m.lo&&P.price!=null?Math.max(0,Math.min(100,(P.price-m.lo)/(m.hi-m.lo)*100)):null;
  return `<div class="mt-10 card kv"><div class="kv-h"><b>Marktinformatie${settings.unit&&settings.unit!=='EUR'?' <span class="label w-normal">(in euro)</span>':''}</b>${m.rank?`<span class="label">#${m.rank} op marktwaarde</span>`:''}</div>
  <div class="chg-grid">${[['24 uur',P.ch24],['7 dagen',m.ch7],['30 dagen',m.ch30]].map(([l,v])=>`<div class="chg-cell"><div class="note-sm label">${l}</div><b class="${cls(v)}">${pct(v)}</b></div>`).join('')}</div>
  ${range!=null?`<div class="block"><div class="spread-row"><span class="label">Dagbereik</span><span class="label">${money(m.lo)} – ${money(m.hi)}</span></div>
    <div class="range-bar gbar"><i class="range-fill" style="width:${range.toFixed(1)}%"></i></div></div>`:''}
  ${m.ath?`<div><span class="label">All-time high${m.athDate?` (${dd(m.athDate)})`:''}</span><b>${money(m.ath)} <small class="${cls(m.athPct)}">${pct(m.athPct)}</small></b></div>`:''}
  ${m.atl?`<div><span class="label">All-time low${m.atlDate?` (${dd(m.atlDate)})`:''}</span><b>${money(m.atl)}</b></div>`:''}
  <div><span class="label">Marktwaarde</span><b>${bigEur(m.cap)}</b></div>
  <div><span class="label">Handelsvolume 24 uur</span><b>${bigEur(m.vol)}</b></div>
  ${m.circ?`<div><span class="label">In omloop${m.max?' / maximaal':''}</span><b>${bigNum(m.circ)}${m.max?` / ${bigNum(m.max)}`:''} ${sym}</b></div>`:''}
  </div>`;
}
const ALERT_KIND_LABEL={position:'Positieresultaat',movement:'Koersbeweging 24 uur','portfolio-value':'Portefeuillewaarde','portfolio-change':'Portefeuillebeweging 24 uur'};
function alertThresholdText(a){return inEUR(()=>a.kind&&a.kind!=='price'?(a.kind==='portfolio-value'?money(a.threshold,2):pct(a.threshold)):priceH(a.price))}
function alertRow(a){
  const label=ALERT_KIND_LABEL[a.kind]||'Koers',scope=a.pf?' · '+esc(pfName(a.pf)):'';
  return `<div><span class="label${a.hit?'':' alert-active'}">${label}${scope} · ${a.dir==='above'?'Boven':'Onder'} ${alertThresholdText(a)}${a.hit?' · bereikt '+fmtTs(a.hit):''}</span><button type="button" class="danger link" data-act="delalert" data-id="${esc(a.id)}">Verwijder</button></div>`;
}
function portfolioAlertsCard(){
  if(settings.privacy||!extendedAlertsEnabled())return '';
  const list=live(data.alerts).filter(a=>['portfolio-value','portfolio-change'].includes(a.kind)&&a.pf===curPf());
  return `<section class="card kv portfolio-alerts"><div class="kv-h"><b>Portefeuillealerts</b><button type="button" class="link" data-act="addpfalert">+ Alert</button></div>${list.map(alertRow).join('')||'<p class="hint">Melding bij een waardegrens of koersbeweging van deze portefeuille.</p>'}</section>`;
}
function alertsCard(c){
  const list=live(data.alerts).filter(a=>a.coinId===c.coinId&&(!a.kind||a.kind==='price'||(!settings.privacy&&(a.kind==='movement'||a.pf===curPf())))).sort((a,b)=>(a.hit?1:0)-(b.hit?1:0));
  return `<div class="mt-10 card kv"><div class="kv-h"><b>${extendedAlertsEnabled()&&!settings.privacy?'Alerts':'Prijsalerts'}</b><button type="button" class="link" data-act="addalert">+ Alert</button>${extendedAlertsEnabled()&&!settings.privacy?'<button type="button" class="link" data-act="addextalert">+ Uitgebreid</button>':''}</div>
  ${list.length?list.map(alertRow).join('')
  :'<div><span class="label">Krijg een melding als de koers een grens bereikt.</span></div>'}</div>`;
}
function openExtendedAlert(c=null){
  if(locked||settings.privacy||!extendedAlertsEnabled()||transactionIntegrityError())return;
  const kinds=c?['position','movement']:['portfolio-value','portfolio-change'],pf=curPf(),owner=data;
  alertForm={extended:true,c,pf,owner,dir:'above'};
  openSheet(`<h2 class="h3">Uitgebreide alert ${esc(c?.meta.name||pfName(pf))}</h2><form class="js-form" novalidate>
  <div class="field"><label for="a_kind">Soort alert</label><select id="a_kind">${kinds.map(k=>`<option value="${k}">${ALERT_KIND_LABEL[k]}</option>`).join('')}</select></div>
  <fieldset class="seg"><legend class="sr-only">Richting</legend><button type="button" data-adir="above" class="buy on">Boven of gelijk</button><button type="button" data-adir="below" class="sell">Onder of gelijk</button></fieldset>
  <div class="field"><label for="a_threshold" id="a_threshold_label">Grens</label><input id="a_threshold" type="number" step="any" inputmode="decimal" required></div>
  <p class="hint" id="a_explain"></p><p class="hint">Eenmalige melding terwijl de app geopend en ontgrendeld is. Geen melding bij ontbrekende gegevens. Berekening in euro.</p>
  <button type="submit" class="btn" data-act="saveextalert">Alert opslaan</button></form>`);
  const update=()=>{const k=$('#a_kind').value;$('#a_threshold_label').textContent=k==='portfolio-value'?'Grens (€)':'Grens (%)';$('#a_threshold').value='';$('#a_explain').textContent=k==='position'?'Ongerealiseerd resultaat tegenover resterende FIFO-kostprijs in '+pfName(pf)+'.':k==='movement'?'Koersverandering van de munt in 24 uur.':k==='portfolio-value'?'Totale waarde van '+pfName(pf)+', inclusief geregistreerde cash.':'Geschat uit actuele EUR-koersen en hun 24-uursverandering; alleen zonder transacties in die periode.';};
  $('#a_kind').onchange=update;update();
}
function saveExtendedAlert(){
  if(locked||settings.privacy||!extendedAlertsEnabled()||!alertForm?.extended||alertForm.owner!==data||transactionIntegrityError())return;
  const f=alertForm,kind=$('#a_kind')?.value,threshold=$('#a_threshold')?.valueAsNumber,now=Date.now(),a={id:uid(),kind,threshold,dir:f.dir,created:now,mod:now};
  if(f.c){if(!['position','movement'].includes(kind))return;a.coinId=f.c.coinId;a.name=f.c.meta.name||f.c.coinId;}else if(!['portfolio-value','portfolio-change'].includes(kind))return;
  if(kind!=='movement'){a.pf=f.pf;if(!alertScopeExists(a.pf))return fieldErr('a_threshold','Portefeuille niet beschikbaar')}
  if(!globalThis.CptFinancialValidation.validAlert(a))return fieldErr('a_threshold','Vul een geldige grens in');
  (data.alerts||(data.alerts=[])).push(a);saveData();closeSheet();render();toast('Alert opgeslagen');
}
function openAlert(c){
  const cur=c.price;alertForm={c,dir:'above'};
  const N='Notification' in window?Notification.permission:'none';
  openSheet(`<h2 class="h3">Prijsalert ${esc(c.meta.name||'')}</h2><form class="js-form" novalidate>
  <fieldset class="seg"><legend class="sr-only">Richting van de alert</legend><button type="button" data-adir="above" class="buy on">Koers stijgt boven</button><button type="button" data-adir="below" class="sell">Koers daalt onder</button></fieldset>
  <div class="field"><label for="a_price">Grens (€)</label><input type="text" id="a_price" inputmode="decimal" value="${cur?plainNum(cur):''}"></div>
  <p class="hint">Huidige koers: ${money(cur)}. De app controleert elke minuut zolang hij open staat; met de app dicht krijg je geen melding.</p>
  ${N==='default'?'<button type="button" class="btn sec" data-act="notifperm">Meldingen op dit apparaat toestaan</button>':N==='denied'?'<p class="warn">Meldingen zijn geblokkeerd in je browser: je ziet alerts alleen in de app.</p>':''}
  <button type="submit" class="btn" data-act="savealert">Alert opslaan</button></form>`);
  $('#a_price').oninput=e=>{const v=num(e.target.value);if(cur&&v>0)setAlertDir(v<cur?'below':'above')};
}
function setAlertDir(d){alertForm.dir=d;document.querySelectorAll('[data-adir]').forEach(b=>b.classList.toggle('on',b.dataset.adir===d))}
function saveAlert(){
  const v=num($('#a_price').value);if(!(v>0))return fieldErr('a_price','Vul een geldige koers in');
  const c=alertForm.c,now=Date.now();
  (data.alerts||(data.alerts=[])).push({id:uid(),coinId:c.coinId,name:c.meta.name,symbol:c.meta.symbol,image:c.meta.image,dir:alertForm.dir,price:v,created:now,mod:now});
  saveData();closeSheet();render();toast('Alert opgeslagen');
}
function notify(title,body){
  toast(title);
  try{if('Notification' in window&&Notification.permission==='granted'){
    const o={body,icon:'icon-192.png',tag:title};
    if(navigator.serviceWorker?.controller)navigator.serviceWorker.ready.then(r=>r.showNotification(title,o));else new Notification(title,o);
  }}catch(e){}
}
// Typed alert evaluation is side-effect free; callers must explicitly opt in to persistence.
function activateExtendedAlerts(){
  if(locked||settings.privacy||isTooNew(data)||extendedAlertsEnabled()||transactionIntegrityError())return;
  if(!confirm('Heb je ALLE apparaten en browser-/PWA-installaties bijgewerkt naar de nieuwe versie? Activering verhoogt de gegevensversie naar 2. Oudere versies kunnen daarna niet meer veilig synchroniseren. Dit is niet automatisch gecontroleerd. Doorgaan?'))return;
  data.v=2;saveData();render();toast('Uitgebreide alerts geactiveerd');
}
function alertScopeExists(pf){return pf==='__all'?multiPf():pfList().some(p=>p.id===pf)}
function extendedAlertValue(a,now=Date.now()){
  const A=globalThis.CptFinancialAlerts,V=globalThis.CptFinancialValidation;
  if(locked||settings.privacy||!V.validAlert(a)||a.del||a.hit||transactionIntegrityError())return null;
  if(a.kind==='movement'){
    const q=quoteQuality(prices[a.coinId],now);
    return A.movementPct({change:prices[a.coinId]?.ch24,quoteStatus:q.status});
  }
  if(!['position','portfolio-value','portfolio-change'].includes(a.kind)||!alertScopeExists(a.pf))return null;
  return withPf(a.pf,()=>inEUR(()=>{
    if(a.kind==='position'){
      const c=computeCoin(a.coinId);
      return A.positionPct({qty:c.qty,cost:c.cost,value:c.value,quoteStatus:quoteQuality(prices[a.coinId],now).status,incomplete:c.incomplete});
    }
    const p=portfolio(),txs=TX().filter(t=>txTime(t)<=now);
    if(!txs.length)return null;
    const cashKnown=!cashFundingDiagnostics(txs,now).length;
    const closing=A.portfolioValue({value:p.hasCash?p.total:p.value,missing:p.missing,incomplete:p.incomplete,stale:p.stale.length>0,cashKnown});
    if(a.kind==='portfolio-value'||closing===null)return closing;
    const from=now-DAY;
    // Do not mistake external funding, trades, transfers or fees for market performance.
    if(txs.some(t=>txTime(t)>from))return null;
    // CoinGecko's EUR rolling 24h percentage and current quote share one market response.
    // Reconstruct opening market value at unchanged holdings, not from stale daily archive.
    let opening=p.hasCash?p.cash:0,complete=true;
    for(const c of p.open){
      const q=quoteQuality(prices[c.coinId],now),change=prices[c.coinId]?.ch24;
      if(q.status!=='observed'||!Number.isFinite(change)||change<=-100||!Number.isFinite(c.value)){complete=false;break}
      const prior=c.value/(1+change/100);if(!Number.isFinite(prior)||prior<0){complete=false;break}opening+=prior;
    }
    return A.portfolioChange({opening,closing,complete,unchanged:true});
  }));
}
function alertDescription(a){
  const typed=a.kind&&a.kind!=='price',name=a.coinId?(a.name||a.coinId):pfName(a.pf);
  return `${name}: ${typed?ALERT_KIND_LABEL[a.kind]:'koers'} ${a.dir==='above'?'boven of gelijk aan':'onder of gelijk aan'} ${alertThresholdText(a)}`;
}
function checkAlerts(){
  if(locked||transactionIntegrityError()||isTooNew(data))return;
  let ch=false;const now=Date.now(),A=globalThis.CptFinancialAlerts;
  for(const a of live(data.alerts)){
    if(a.hit)continue;
    const typed=a.kind&&a.kind!=='price';
    if(typed&&(!extendedAlertsEnabled()||settings.privacy))continue;
    const q=typed?null:quoteQuality(prices[a.coinId],now);
    const value=typed?extendedAlertValue(a,now):q.status==='observed'?q.price:null;
    if(!A.reached(value,typed?a.threshold:a.price,a.dir))continue;
    a.hit=a.mod=now;ch=true;
    if(settings.privacy)notify('Prijsalert bereikt','Open Cryptotracker voor details.');
    else if(typed)notify('Uitgebreide alert bereikt','Open Cryptotracker voor details.');
    else notify(alertDescription(a),inEUR(()=>`Huidige koers: ${money(value)}`));
  }
  if(ch)saveData();
}
function heroSub(hasCash,value,cash,cost,realized){
  return `${hasCash?`Crypto <span class="m">${money(value,2)}</span> · Cash <span class="m ${cash<-0.005?'down':''}">${money(cash,2)}</span> · `:''}Geïnvesteerd <span class="m">${money(cost,2)}</span>${Math.abs(realized)>0.005?` · Gerealiseerd <span class="m ${cls(realized)}">${signed(realized)}</span>`:''}`;
}
function sorter(){
  const s=settings.sort;
  if(s==='name')return(a,b)=>(a.meta.name||'').localeCompare(b.meta.name||'');
  if(s==='pl')return(a,b)=>(b.unrealPct??-1e9)-(a.unrealPct??-1e9);
  if(s==='plabs')return(a,b)=>(b.unreal??-1e18)-(a.unreal??-1e18);
  return(a,b)=>(b.value??0)-(a.value??0);
}

/* ---------- portfoliografiek ---------- */
// Per tijdstip: wat je toen in bezit had × de koers van dat moment, plus je geïnvesteerde bedrag (FIFO).
const txTime=t=>new Date(t.date).getTime();
function coinStates(id){
  return globalThis.CptFinancialFifo.reduceFifo(TX().filter(t=>t.coinId===id),{now:Date.now(),txTime,pfOf,isIn,K,validSaleFee,history:true}).states;
}
function lastAtOrBefore(arr,t){let lo=0,hi=arr.length-1,r=-1;while(lo<=hi){const m=(lo+hi)>>1;if(arr[m][0]<=t){r=m;lo=m+1}else hi=m-1}return r}
// Historische waardering: nooit een actuele koers terugprojecteren of ontbrekende koers als nul boeken.
// W67: index the cache once per synchronous valuation grid, never retain an index across updates.
function indexChartCache(cache){
  const indexed=Object.create(null);
  for(const key of Object.keys(cache)){
    const i=key.lastIndexOf('|');if(i<0)continue;
    const id=key.slice(0,i);(indexed[id]||(indexed[id]=Object.create(null)))[key]=cache[key];
  }
  return indexed;
}
function chartValuation(id,t,now=Date.now(),series=[],cache=chartCache){return globalThis.CptFinancialValuation.chartValuation(id,t,now,series,{prices,hist:data.hist,chartCache:cache,priceEst,DAY,lastAtOrBefore})}
async function portfolioSeries(range,unit){
  const ids=coinIds(),now=Date.now();
  const first=Math.min(now,...TX().map(txTime).filter(t=>Number.isFinite(t)&&t<=now));
  const hrs=range==='1h'?1:range==='4h'?4:0;
  const days=hrs?'1':range==='max'?String(Math.min(365,Math.max(1,Math.ceil((now-first)/864e5)+1))):range;
  // Munten die je in de hele periode niet had (al eerder verkocht), hebben geen koers nodig: niet ophalen (3.23.3)
  const from=range==='max'?-Infinity:now-(hrs?1:+range)*DAY,need=ids.filter(id=>{const st=coinStates(id),i=lastAtOrBefore(st,from);
    return i<0||st[i][1]>1e-12||st.slice(i+1).some(x=>x[0]<=now)});
  const charts={},queue=[...need];let err=null;
  await Promise.all([0,1].map(async()=>{while(queue.length){const id=queue.shift();try{charts[id]=await fetchChart(id,days)}catch(e){err=e}}}));
  if(err&&!Object.keys(charts).length)throw err;
  const U0=UNIT_ON;UNIT_ON=!!unit;try{   // na het wachten: rekenen in de gekozen eenheid
  const states={};ids.forEach(id=>states[id]=coinStates(id));
  let grid,t0,earliest=Infinity;
  if(range==='max'){
    for(const id of ids){charts[id]=withHist(id,charts[id]||[]);if(charts[id].length)earliest=Math.min(earliest,charts[id][0][0])}
    t0=isFinite(earliest)?Math.max(first,earliest):first;
    const times=new Set();for(const id in charts)for(const p of charts[id])if(p[0]>t0&&p[0]<now-60000)times.add(p[0]);
    grid=[t0,...[...times].sort((a,b)=>a-b),now];
  }else{
    let base=[];for(const id in charts)if(charts[id].length>base.length)base=charts[id];
    t0=hrs?Math.max(first,now-hrs*3600e3):base.length?Math.max(first,base[0][0]):Math.max(first,from);
    grid=[t0,...base.map(p=>p[0]).filter(t=>t>t0&&t<now-60000),now];
  }
  {const tt=TX().map(txTime).filter(t=>t>t0&&t<now-60000);if(tt.length)grid=[...new Set([...grid,...tt])].sort((a,b)=>a-b)}
  // Met cash: totale waarde (crypto + cash) afgezet tegen netto gestort; anders crypto tegen geïnvesteerd.
  const withCash=hasCashTx(),cashTimeline=withCash?globalThis.CptFinancialCash.cashTimeline(TX(),{at:now,txTime,effect:fixedCashEffect(now),convert:K}):null;
  const indexedCache=indexChartCache(chartCache),emptyCache=Object.create(null);
  const pts=grid.map(t=>{
    let value=0,inv=0,real=0;const coins={},pxs={},costs={},estimated=[],unknown=[];
    for(const id of ids){
      const valuation=chartValuation(id,t,now,charts[id],indexedCache[id]||emptyCache),px=valuation.price;
      if(px>0)pxs[id]=px;   // koers, ook als je de munt (nog) niet had: voor de weergave '% per munt'
      const st=states[id],i=lastAtOrBefore(st,t);if(i<0)continue;
      const [,q,cost,r,incomplete]=st[i];inv+=cost;real+=r;if(incomplete){unknown.push(id);continue}if(q<=1e-12)continue;
      costs[id]=cost;
      if(valuation.status==='unknown'){unknown.push(id);continue}
      if(valuation.status==='estimated'||valuation.status==='stale')estimated.push(id);
      value+=q*px;coins[id]=q*px;
    }
    const k=K(t);for(const id in coins)coins[id]*=k;for(const id in pxs)pxs[id]*=k;
    if(withCash){const {cash:cumC,dep:cumD}=cashTimeline(t);return[t,unknown.length?null:(value+cumC)*k,cumD,0,{estimated,unknown,v:unknown.length?null:value*k,cash:cumC*k,inv,real,coins,pxs,costs}]}
    return[t,unknown.length?null:value*k,inv,real,{estimated,unknown,v:unknown.length?null:value*k,cash:0,inv,real,coins,pxs,costs}];
  });
  return{pts,btcUnknown:pts.some(p=>!Number.isFinite(p[1])&&p[1]!==null||!Number.isFinite(p[2])||!Number.isFinite(p[3])||!Number.isFinite(p[4].inv)||!Number.isFinite(p[4].real)),partial:!!err,estimated:pts.some(p=>p[4].estimated.length),unknown:pts.some(p=>p[4].unknown.length),from:range==='max'&&first<t0-2*DAY?t0:null};
  }finally{UNIT_ON=U0}
}
let pChartTok=0;
// Tekstalternatief voor grafieken (schermlezers): korte samenvatting in plaats van de tekening
const RANGE_L={'1h':'afgelopen uur','4h':'afgelopen 4 uur','1':'afgelopen 24 uur','7':'afgelopen week','30':'afgelopen maand','90':'afgelopen 3 maanden','365':'afgelopen jaar','max':'volledige periode'};
function chartAlt(el,txt){if(!el)return;if(txt){el.setAttribute('role','img');el.setAttribute('aria-label',txt)}else{el.removeAttribute('role');el.removeAttribute('aria-label')}}
function seriesAlt(items,what,neutral){   // items: {v,title} — titel is bijv. "oktober 2026: +€ 12,30"
  if(!items.length)return '';const sum=items.reduce((a,i)=>a+i.v,0),best=items.reduce((a,i)=>i.v>a.v?i:a),worst=items.reduce((a,i)=>i.v<a.v?i:a),per=t=>(t||'').split(':')[0];
  return `${what}, ${items.length} perioden van ${per(items[0].title)} tot ${per(items[items.length-1].title)}. Totaal ${neutral?money(sum,2):signed(sum)}. Hoogste: ${best.title}. Laagste: ${worst.title}. De bedragen staan ook in de tabel.`}
// Portfoliografiek: ook voor het afgelopen uur en 4 uur (uit de 5-minutenkoersen van de 24-uursgrafiek), met y-as en vergroot venster
const PRANGES=[['1h','1U'],['4h','4U'],['1','24U'],['7','1W'],['30','1M'],['90','3M'],['365','1J'],['max','Max']];
const PLBL={'1h':'afgelopen uur','4h':'afgelopen 4 uur','1':'24 uur','7':'deze week','30':'deze maand','90':'3 maanden','365':'dit jaar','max':'sinds start'};
const shortRange=r=>['1h','4h','1','7'].includes(r);
function unitF(){const u=unitNow();return u==='BTC'?1/fx.btcEur:u==='USD'?fx.btcUsd/fx.btcEur:1}
function axisTicks(lo,hi,n){const step=niceStep((hi-lo)/n),t=[];for(let v=Math.ceil(lo/step)*step;v<=hi+step*1e-9;v+=step)t.push(Math.abs(v)<step/1e6?0:v);return{step,t}}
function tickLbl(v,step){const u=unitNow(),e=Math.max(0,Math.ceil(-Math.log10(step)-1e-9)),d=u==='BTC'?e:step>=1?0:Math.max(2,e);   // kleine koersen (bijv. € 0,0001) krijgen genoeg decimalen
  return (v<0?'−':'')+(u==='BTC'?'₿':u==='USD'?'$':'€')+' '+new Intl.NumberFormat('nl-NL',{minimumFractionDigits:d,maximumFractionDigits:d}).format(Math.abs(v))}
function xLbl(t,range){const d=new Date(t);
  return ['1h','4h','1'].includes(range)?d.toLocaleTimeString('nl-NL',{hour:'2-digit',minute:'2-digit'})
    :['7','30','90'].includes(range)?d.toLocaleDateString('nl-NL',{day:'numeric',month:'short'}):d.toLocaleDateString('nl-NL',{month:'short',year:'2-digit'})}
// x-as onder een grafiek: 5 tijdstippen, het formaat hangt af van de lengte van de periode.
// aw = breedte van de y-as (em), zodat de x-as precies onder het grafiekvlak staat.
function xFmt(t,span){const d=new Date(t);
  return span<=2*864e5?d.toLocaleTimeString('nl-NL',{hour:'2-digit',minute:'2-digit'})
    :span<=120*864e5?d.toLocaleDateString('nl-NL',{day:'numeric',month:'short'}).replace('.',''):d.toLocaleDateString('nl-NL',{month:'short',year:'2-digit'}).replace('.','')}
function xAxisRow(t0,t1,aw){const k=[0,.25,.5,.75,1];
  return `<div class="pc-xr" aria-hidden="true"${aw?` style="margin-right:${aw}em"`:''}>${k.map(f=>`<span style="left:${f*100}%">${xFmt(t0+f*(t1-t0),t1-t0)}</span>`).join('')}</div>`}
// Tekent de grafiek in wrap; geeft terug wat nodig is voor de muis/vinger
// Match the existing stepped reference: each interval uses its left-hand invested amount.
function pfResultPaths(pts,X,Y){
  const paths={positive:[],negative:[],neutral:[]};
  const add=(a,b,d)=>{paths[d>0?'positive':d<0?'negative':'neutral'].push('M'+a[0].toFixed(3)+' '+a[1].toFixed(3)+'L'+b[0].toFixed(3)+' '+b[1].toFixed(3))};
  for(let i=1;i<pts.length;i++){
    const a=pts[i-1],b=pts[i],d0=a[1]-a[2],d1=b[1]-a[2],p=[X(a[0]),Y(a[1])],q=[X(b[0]),Y(b[1])];
    if(![d0,d1,...p,...q].every(Number.isFinite))continue;
    if(d0*d1<0){const f=d0/(d0-d1),c=[p[0]+f*(q[0]-p[0]),p[1]+f*(q[1]-p[1])];add(p,c,d0);add(c,q,d1)}
    else add(p,q,d0||d1);
  }
  return Object.entries(paths).filter(([,p])=>p.length).map(([k,p])=>'<path class="cpt-pf-result '+k+'" d="'+p.join('')+'" fill="none" stroke="var(--cpt-chart-'+(k==='neutral'?'primary':k)+')" stroke-width="2.4" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>').join('');
}
function paintPf(wrap,res,o){
  const pts=res.pts,big=!!o.big;
  if(pts.length<2){wrap.innerHTML='<div class="chart-msg">Nog te weinig gegevens</div>';return null}
  const W=360,H=170,pt=10,pb=10,t0=pts[0][0],t1=pts[pts.length-1][0];
  // 1U, 4U en 24U: schaal op de waarde zelf, anders is de beweging naast de geïnvesteerd-lijn niet te zien
  const tight=['1h','4h','1'].includes(settings.pRange);
  let lo=Infinity,hi=-Infinity,li=Infinity,hj=-Infinity;pts.forEach(p=>{lo=Math.min(lo,p[1]);hi=Math.max(hi,p[1]);li=Math.min(li,p[2]);hj=Math.max(hj,p[2])});
  // Geïnvesteerd telt mee in de schaal, behalve bij 1U/4U/24U als de as daardoor meer dan 3× zo hoog zou worden (D49)
  {const fl=Math.min(lo,li),fh=Math.max(hi,hj);if(!tight||fh-fl<=3*(hi-lo)){lo=fl;hi=fh}}
  if(tight&&hi-lo<Math.abs(hi)*2e-4){const m=(hi+lo)/2,h=Math.max(Math.abs(hi)*1e-4,0.5);lo=m-h;hi=m+h}
  if(hi-lo<1e-9*Math.max(1,Math.abs(hi))){hi+=Math.max(1,Math.abs(hi)*0.01);lo-=Math.max(1,Math.abs(lo)*0.01)}
  const pad=(hi-lo)*.06;lo-=pad;hi+=pad;
  const X=t=>(t-t0)/(t1-t0||1)*W,Y=v=>pt+(1-(v-lo)/(hi-lo))*(H-pt-pb);
  const tr=p=>p[1]-p[2]+p[3],dPL=tr(pts[pts.length-1])-tr(pts[0]);
  const vp=pts.map(p=>[X(p[0]),Y(p[1])]),ip=[];
  pts.forEach((p,i)=>{if(i)ip.push([X(p[0]),Y(pts[i-1][2])]);ip.push([X(p[0]),Y(p[2])])});
  const P=a=>a.map((q,i)=>(i?'L':'M')+q[0].toFixed(1)+' '+q[1].toFixed(1)).join('');
  const dv=P(vp),di=P(ip);
  // y-as: ronde bedragen in de gekozen eenheid
  const f=unitF(),A=axisTicks(lo*f,hi*f,4),ticks=A.t.map(v=>v/f).filter(v=>Y(v)>=2&&Y(v)<=H-2);
  const labs=ticks.map(v=>tickLbl(v*f,A.step)),aw=Math.max(...labs.map(l=>l.length),4);
  const grid=ticks.map(v=>`<line class="pc-grid" x1="0" x2="${W}" y1="${Y(v).toFixed(2)}" y2="${Y(v).toFixed(2)}" vector-effect="non-scaling-stroke"/>`).join('');
  const xs=big?[0,.25,.5,.75,1].map(k=>t0+k*(t1-t0)):[];
  wrap.innerHTML=`<div class="pc"><div class="pc-plot"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true" focusable="false">
    ${grid}
    <path d="${di}" fill="none" stroke="var(--cpt-chart-reference)" stroke-width="1.5" stroke-dasharray="4 4" vector-effect="non-scaling-stroke"/>
    ${settings.privacy?`<path class="cpt-chart-primary" d="${dv}" fill="none" stroke="var(--cpt-chart-primary)" stroke-width="2.4" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>`:pfResultPaths(pts,X,Y)}
    <line class="cur" x1="0" x2="0" y1="0" y2="${H}" stroke="var(--cpt-chart-reference)" vector-effect="non-scaling-stroke" style="display:none"/>
  </svg>${big?`<div class="pc-x" aria-hidden="true">${xs.map((t,i)=>`<span style="left:${(i*25)}%">${xFmt(t,t1-t0)}</span>`).join('')}</div>`:''}</div>
  <div class="pc-axis m" aria-hidden="true" style="width:${(aw*0.6+0.7).toFixed(1)}em"><div class="pc-axis-in">${ticks.map((v,i)=>`<span style="top:${(Y(v)/H*100).toFixed(2)}%">${labs[i]}</span>`).join('')}</div></div></div>${big?'':xAxisRow(t0,t1,(aw*0.6+0.7).toFixed(1))}`;
  return{pts,X,Y,W,H,t0,t1,dPL,plot:wrap.querySelector('.pc-plot'),line:wrap.querySelector('.cur')}
}
// Muis/vinger over de grafiek, en met het toetsenbord: de grafiek is een schuifregelaar door de tijd
// (pijltjes: één punt, Shift+pijltje of PageUp/PageDown: grotere stap, Home/End: begin/eind, Esc: terug naar nu).
function pfHover(g,onPoint,onReset){
  const el=g.plot,n=g.pts.length;let ki=null;
  const showAt=i=>{const p=g.pts[i];g.line.setAttribute('x1',g.X(p[0]));g.line.setAttribute('x2',g.X(p[0]));g.line.style.display='';inUnit(()=>onPoint(p))};
  const move=e=>{const r=el.getBoundingClientRect();if(!r.width)return;const x=((e.touches?e.touches[0].clientX:e.clientX)-r.left)/r.width;
    const t=g.t0+Math.max(0,Math.min(1,x))*(g.t1-g.t0);let i=Math.max(0,lastAtOrBefore(g.pts,t));if(i<n-1&&t-g.pts[i][0]>g.pts[i+1][0]-t)i++;showAt(i);el.setAttribute('aria-valuenow',String(i));el.setAttribute('aria-valuetext',vtext(i))};
  const reset=()=>{g.line.style.display='none';inUnit(onReset);el.setAttribute('aria-valuenow',String(n-1));el.setAttribute('aria-valuetext',vtext(n-1))};
  el.onmousemove=move;el.ontouchmove=move;el.ontouchstart=move;el.onmouseleave=()=>{if(ki==null)reset()};const finishTouch=()=>{ki=null;el._hideTip?.();reset()};el.addEventListener('touchend',finishTouch);el.addEventListener('touchcancel',finishTouch);
  const vtext=i=>inUnit(()=>{const p=g.pts[i],d0=new Date(p[0]);let t=d0.toLocaleDateString('nl-NL',{day:'numeric',month:'long',year:'numeric'})+' '+d0.toLocaleTimeString('nl-NL',{hour:'2-digit',minute:'2-digit'});if(settings.privacy)return t+': bedragen verborgen';if(g.profit)return t+': winst/verlies '+signed(absoluteProfit(p));t+=': totaal '+money(p[1],2)+(p[4]?.estimated?.length?' (geschatte of verouderde koersen)':'');if(!g.S)t+='; '+(p[1]>p[2]?'boven inleg':p[1]<p[2]?'onder inleg':'gelijk aan inleg')+'; verschil '+signed(p[1]-p[2]);
    if(g.S)t+='. '+g.S.map(s=>s.name+' '+(s.v[i]==null?'geen':g.pct?pct1(s.v[i]):money(s.v[i],2))).join(', ');
    const d=el.querySelector(`.pdot[data-i="${i}"]`);if(d)t+='. '+(d.classList.contains('sell')?'Verkoop':'Aankoop')+' op dit moment';return t});
  el.tabIndex=0;el.setAttribute('role','slider');el.setAttribute('aria-label',(settings.privacy?'Grafiek, bedragen verborgen':g.alt||'Grafiek')+' Gebruik de pijltjestoetsen om door de tijd te gaan.');
  el.setAttribute('aria-valuemin','0');el.setAttribute('aria-valuemax',String(n-1));el.setAttribute('aria-valuenow',String(n-1));el.setAttribute('aria-valuetext',vtext(n-1));
  const setI=i=>{ki=Math.max(0,Math.min(n-1,i));showAt(ki);el.setAttribute('aria-valuenow',String(ki));el.setAttribute('aria-valuetext',vtext(ki));
    const d=el.querySelector(`.pdot[data-i="${ki}"]`);if(d)el._showTip?.(d);else el._hideTip?.()};
  el.onkeydown=e=>{let i=ki??n-1;const big=Math.max(1,Math.ceil(n/10));
    switch(e.key){case 'ArrowLeft':case 'ArrowDown':i-=e.shiftKey?big:1;break;case 'ArrowRight':case 'ArrowUp':i+=e.shiftKey?big:1;break;
      case 'PageUp':i-=big;break;case 'PageDown':i+=big;break;case 'Home':i=0;break;case 'End':i=n-1;break;
      case 'Escape':if(ki==null)return;ki=null;el._hideTip?.();reset();e.preventDefault();e.stopPropagation();return;default:return}
    e.preventDefault();setI(i)};
  el.onfocus=()=>{if(el.matches(':focus-visible'))setI(ki??n-1)};
  el.onblur=()=>{if(ki!=null){ki=null;el._hideTip?.();reset()}}}
const pfWhen=p=>{const d=new Date(p[0]),s=shortRange(settings.pRange);return d.toLocaleDateString('nl-NL',{day:'numeric',month:'short',year:s?undefined:'numeric'})+(s?' '+d.toLocaleTimeString('nl-NL',{hour:'2-digit',minute:'2-digit'}):'')};
function pfAlt(res){const a=res.pts[0],z=res.pts[res.pts.length-1],ch=a[1]?(z[1]/a[1]-1)*100:null;
  return `Grafiek portfoliowaarde, ${RANGE_L[settings.pRange]||''}: van ${money(a[1],2)} naar ${money(z[1],2)}${ch!=null?' ('+pct(ch)+')':''}. Geïnvesteerd aan het eind: ${money(z[2],2)}.`}
// Grafiekweergave "Per munt": een lijn per munt (de 6 grootste, de rest samen als Overig) en voor cash
const PAL=['#4f8cff','#1fd17a','#f5b942','#b56cff','#ff7a59','#34c6d3','#8b93a5'];
// '% Totaal': op elk moment je ongerealiseerde resultaat ten opzichte van wat je op dat moment had geïnvesteerd
// (waarde crypto − geïnvesteerd) / geïnvesteerd; het laatste punt is gelijk aan het percentage bij 'Totaal ongerealiseerd'.
function absoluteProfit(p){return p[1]==null||![p[1],p[2],p[3]].every(Number.isFinite)?null:p[1]-p[2]+p[3]}
function absoluteProfitSeries(res){return [{id:'__profit',name:'Winst/verlies',col:'var(--cpt-chart-primary)',v:res.pts.map(absoluteProfit)}]}
function unrealizedReturnSeries(res){const v=res.pts.map(p=>{const x=p[4];return x&&x.inv>0.005?(x.v-x.inv)/x.inv*100:null});return[{id:'__tot',name:'Portfolio',col:'var(--cpt-chart-primary)',v}]}
function assetSeries(res,pct){
  const pts=res.pts,last=pts[pts.length-1][4]?.coins||{},ids=new Set();pts.forEach(p=>Object.keys(p[4]?.coins||{}).forEach(id=>ids.add(id)));
  const order=[...ids].filter(id=>pts.some(p=>(p[4].coins[id]||0)>0.005)).sort((a,b)=>(last[b]||0)-(last[a]||0)||(Math.max(...pts.map(p=>p[4].coins[b]||0))-Math.max(...pts.map(p=>p[4].coins[a]||0))));
  const top=order.slice(0,6),rest=order.slice(6);
  // % per munt: op elk moment je ongerealiseerde resultaat op die munt, (waarde − wat je nog in bezit hebt gekost) / kosten,
  // net als het percentage in de tabel Bezittingen; bijkopen en verkopen tellen dus mee. Zolang je de munt niet had: geen lijn.
  if(pct)return top.map((id,i)=>{const v=pts.map(p=>{const c=p[4].costs?.[id],w=p[4].coins?.[id];return c>0.005&&w>0?(w/c-1)*100:null});return v.some(x=>x!=null)?{id,name:allocKeyInfo(id).sym,col:PAL[i],v}:null}).filter(Boolean);
  const S=top.map((id,i)=>({id,name:allocKeyInfo(id).sym,col:PAL[i],v:pts.map(p=>p[4].coins[id]||0)}));
  if(rest.length)S.push({id:'__rest',name:'Overig',col:PAL[6],v:pts.map(p=>rest.reduce((s,id)=>s+(p[4].coins[id]||0),0))});
  if(hasCashTx()&&pts.some(p=>Math.abs(p[4].cash)>0.005))S.push({id:'__cash',name:'Cash',col:'var(--muted)',v:pts.map(p=>p[4].cash)});
  return S}
function paintAssets(wrap,res,o){
  const pts=res.pts,big=!!o.big;
  if(pts.length<2){wrap.innerHTML='<div class="chart-msg">Nog te weinig gegevens</div>';return null}
  const pc=!!o.pct,S=o.profit?absoluteProfitSeries(res):o.tot?unrealizedReturnSeries(res):assetSeries(res,pc);if(!S.length){wrap.innerHTML='<div class="chart-msg">Nog geen bezit in deze periode</div>';return null}
  const W=360,H=170,pt=10,pb=10,t0=pts[0][0],t1=pts[pts.length-1][0],all=S.flatMap(s=>s.v).filter(Number.isFinite);
  if(!all.length){wrap.innerHTML='<div class="chart-msg">Geen rendement beschikbaar in deze periode</div>';return null}
  // '% Totaal' bij 1U, 4U en 24U: schaal op de lijn zelf (zoals bij € Totaal), anders zie je de beweging niet naast de 0%-lijn
  const tight=o.tot&&['1h','4h','1'].includes(settings.pRange);
  let lo=tight?Math.min(...all):Math.min(0,...all),hi=tight?Math.max(...all):Math.max(0,...all);if(hi-lo<(tight?0.02:1e-9)){const m=(hi+lo)/2;lo=m-0.01;hi=m+0.01}const pd=(hi-lo)*.06;hi+=pd;if(o.profit||(pc&&lo<0)||tight)lo-=pd;
  const X=t=>(t-t0)/(t1-t0||1)*W,Y=v=>pt+(1-(v-lo)/(hi-lo))*(H-pt-pb);
  const f=pc?1:unitF(),A=axisTicks(lo*f,hi*f,big?6:4),ticks=A.t.map(v=>v/f).filter(v=>Y(v)>=2&&Y(v)<=H-2);
  const pLbl=v=>(v>0?'+':v<0?'−':'')+(d=>new Intl.NumberFormat('nl-NL',{minimumFractionDigits:d,maximumFractionDigits:d}))(A.step<1?Math.max(1,Math.ceil(-Math.log10(A.step)-1e-9)):0).format(Math.abs(v))+'%';
  const labs=ticks.map(v=>pc?pLbl(v):tickLbl(v*f,A.step)),aw=Math.max(...labs.map(l=>l.length),4);
  const grid=ticks.map(v=>`<line class="pc-grid${(pc||o.profit)&&Math.abs(v)<1e-9?' z':''}" x1="0" x2="${W}" y1="${Y(v).toFixed(2)}" y2="${Y(v).toFixed(2)}" vector-effect="non-scaling-stroke"/>`).join('');
  const lines=o.profit&&!settings.privacy?pfResultPaths(pts.map((p,i)=>[p[0],S[0].v[i]??NaN,0]),X,Y):S.map(s=>`<path${o.tot||o.profit?' class="cpt-chart-primary"':''} d="${s.v.map((v,i)=>v==null?'':(i&&s.v[i-1]!=null?'L':'M')+X(pts[i][0]).toFixed(1)+' '+Y(v).toFixed(1)).join('')}" fill="none" style="stroke:${s.col}" stroke-width="${o.tot||o.profit?2.4:2}" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>`).join('');
  const xs=big?[0,.25,.5,.75,1].map(k=>t0+k*(t1-t0)):[];
  wrap.innerHTML=`<div class="pc"><div class="pc-plot"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true" focusable="false">${grid}${lines}
    <line class="cur" x1="0" x2="0" y1="0" y2="${H}" stroke="#8b93a5" vector-effect="non-scaling-stroke" style="display:none"/></svg>${big?`<div class="pc-x" aria-hidden="true">${xs.map((t,i)=>`<span style="left:${(i*25)}%">${xFmt(t,t1-t0)}</span>`).join('')}</div>`:''}</div>
  <div class="pc-axis m" aria-hidden="true" style="width:${(aw*0.6+0.7).toFixed(1)}em"><div class="pc-axis-in">${ticks.map((v,i)=>`<span style="top:${(Y(v)/H*100).toFixed(2)}%">${labs[i]}</span>`).join('')}</div></div></div>${big?'':xAxisRow(t0,t1,(aw*0.6+0.7).toFixed(1))}`;
  const tr=p=>p[1]-p[2]+p[3];
  return{pts,X,Y,W,H,t0,t1,S,pct:pc,tot:!!o.tot,profit:!!o.profit,dPL:tr(pts[pts.length-1])-tr(pts[0]),plot:wrap.querySelector('.pc-plot'),line:wrap.querySelector('.cur')}
}
function pfLegend(){return `<ul class="pa-legend cpt-pf-legend">${settings.privacy?`<li><i class="cpt-key-primary" aria-hidden="true"></i>${hasCashTx()?'Totale waarde':'Portefeuillewaarde'}</li>`:'<li><i class="cpt-key-positive" aria-hidden="true"></i>Boven inleg</li><li><i class="cpt-key-negative" aria-hidden="true"></i>Onder inleg</li>'}<li><i class="cpt-key-reference" aria-hidden="true"></i>${hasCashTx()?'Netto-inleg':'Geïnvesteerd'}</li></ul>`}
// Legenda met de waarde per munt op het gekozen moment (standaard: nu)
function assetLegend(g,i){if(g.profit){const v=g.S[0].v[i];return `<ul class="pa-legend"><li>${settings.privacy?'Winst/verlies':`<b class="m ${cls(v)}">Winst/verlies ${signed(v)}</b>`}</li></ul>`}return `<ul class="pa-legend">${g.S.map(s=>`<li><svg class="cmp-key" aria-hidden="true" focusable="false" viewBox="0 0 24 6"><path d="M0 3H24" stroke="${s.col}" stroke-width="2.5"/></svg>${esc(s.name)} ${settings.privacy?'':`<b class="${g.pct?cls(s.v[i]):'m'}">${g.pct?pct1(s.v[i]):money(s.v[i],2)}</b>`}</li>`).join('')}</ul>`}
function assetAlt(g){const n=g.pts.length-1;if(g.profit)return `Grafiek winst/verlies, ${RANGE_L[settings.pRange]||''}: van ${signed(g.S[0].v[0])} naar ${signed(g.S[0].v[n])}.`;if(g.tot)return `Grafiek resultaat ten opzichte van geïnvesteerd, ${RANGE_L[settings.pRange]||''}: van ${pct1(g.S[0].v.find(x=>x!=null))} naar ${pct1(g.S[0].v[n])}.`;return g.pct?`Grafiek resultaat per munt in procenten, ${RANGE_L[settings.pRange]||''}: ${g.S.map(s=>`${s.name} ${pct1(s.v[n])}`).join('; ')}.`
  :`Grafiek waarde per munt, ${RANGE_L[settings.pRange]||''}: ${g.S.map(s=>`${s.name} van ${money(s.v[0],2)} naar ${money(s.v[n],2)}`).join('; ')}.`}
const pviewSeg=()=>`<span class="seg mini pview" role="group" aria-label="Grafiekweergave">${[['total','€ Totaal'],['ptotal','% Totaal'],['profit','Winst/verlies'],['assets','€ per munt'],['pct','% per munt']].map(([v,l])=>`<button type="button" data-act="pview" data-v="${v}" class="${(settings.pView||'total')===v?'on':''}" aria-pressed="${(settings.pView||'total')===v}">${l}</button>`).join('')}</span>`;
// Apparaatvoorkeur; standaard rustige grafiek zonder transactiemarkeringen.
function pfMarkersButton(){if(settings.privacy)return '';return `<button type="button" class="link cpt-marker-toggle" data-act="pfmarkers" aria-pressed="${!!settings.pMarkers}">Transactiemarkeringen</button>`}
// Aan- en verkoopmomenten als stip op de lijn (aankoop: open stip, verkoop: dichte stip), met een venstertje met de gegevens
function txDots(g,mode){
  if(!settings.pMarkers||settings.privacy)return;
  const plot=g?.plot;if(!plot)return;const pts=g.pts;
  const buys=TX().filter(t=>(t.type==='buy'||t.type==='sell')&&t.coinId&&txTime(t)>=g.t0&&txTime(t)<=g.t1);if(!buys.length)return;
  const at=t=>{let i=Math.max(0,lastAtOrBefore(pts,t));if(pts[i][0]<t&&i<pts.length-1)i++;return i};   // eerste punt ná de aankoop
  const groups=new Map();
  for(const t of buys){const i=at(txTime(t)),kind=t.type;let key=kind+'|'+i,val,col;
    if(mode==='total')val=pts[i][1];
    else if(mode==='ptotal'||mode==='profit')val=g.S[0].v[i];
    else{const s=g.S.find(x=>x.id===t.coinId)||(mode==='assets'?g.S.find(x=>x.id==='__rest'):null);if(!s)continue;val=s.v[i];key=kind+'|'+s.id+'|'+i;col=s.col}
    if(val==null||!isFinite(val))continue;
    // bij een verkoop telt het punt vóór de verkoop (daarna kan de lijn van die munt ophouden)
    if(kind==='sell'&&mode!=='total'&&mode!=='ptotal'&&mode!=='profit'&&(val==null||!isFinite(val))&&i>0){const s=g.S.find(x=>x.id===t.coinId);val=s?.v[i-1]}
    if(val==null||!isFinite(val))continue;
    const gr=groups.get(key)||{i,val,col,kind,txs:[]};gr.txs.push(t);groups.set(key,gr)}
  const G=[...groups.values()];if(!G.length)return;
  // laag die precies over de grafiek ligt (in het vergrote venster staat de tijdas eronder)
  plot.insertAdjacentHTML('beforeend','<div class="pdot-layer"></div>');const layer=plot.querySelector('.pdot-layer');
  layer.insertAdjacentHTML('beforeend',G.map((gr,n)=>`<span class="pdot${gr.kind==='sell'?' sell':''}" aria-hidden="true" data-n="${n}" data-i="${gr.i}" style="left:${(g.X(pts[gr.i][0])/g.W*100).toFixed(3)}%;top:${(g.Y(gr.val)/g.H*100).toFixed(3)}%${gr.col?';border-color:'+gr.col+(gr.kind==='sell'?';background:'+gr.col:''):''}"></span>`).join('')+'<div class="pdot-tip" role="tooltip" hidden></div>');
  const tip=plot.querySelector('.pdot-tip');
  const tipHTML=gr=>inUnit(()=>{const sell=gr.kind==='sell',si={};if(sell)for(const id of new Set(gr.txs.map(t=>t.coinId)))Object.assign(si,computeCoin(id).sellInfo);
    return `<b>${sell?(gr.txs.length>1?'Verkopen':'Verkoop'):(gr.txs.length>1?'Aankopen':'Aankoop')} · ${esc(fmtDate(gr.txs[0].date))}</b>`+gr.txs.map(t=>{const sym=esc((t.symbol||'').toUpperCase()||t.name||''),pl=si[t.id]?.pl;
    return `<div><span class="m">${qtyf(+(+t.qty).toPrecision(8))}</span> ${sym} à <span class="m">${money(atT(t.price,t))}</span> = <b class="m">${money(atT(txTotal(t),t),2)}</b>${t.fee?` <span class="label">(kosten <span class="m">${money(atT(t.fee,t),2)}</span>)</span>`:''}${t.acct?` <span class="label">· ${esc(t.acct)}</span>`:''}${sell&&pl!=null?`<div>Resultaat <b class="m ${cls(pl)}">${signed(pl)}</b>${si[t.id]?.pct!=null?` <span class="${cls(pl)}">${pct(si[t.id].pct)}</span>`:''}</div>`:''}</div>`}).join('')});
  const show=d=>{const gr=G[+d.dataset.n];tip.innerHTML=tipHTML(gr);tip.hidden=false;tip.style.left=d.style.left;tip.style.top=d.style.top;
    tip.classList.remove('below');tip.style.marginLeft='0';const r=tip.getBoundingClientRect(),pr=plot.getBoundingClientRect();
    if(r.top<8)tip.classList.add('below');   // te dicht bij de bovenkant: venster onder de stip
    const box=(plot.closest('.panel,.card')||document.documentElement).getBoundingClientRect(),over=r.right-Math.min(innerWidth-8,box.right-8),under=Math.max(8,box.left+8)-r.left;tip.style.marginLeft=over>0?(-over)+'px':under>0?under+'px':'0';};
  const hide=()=>{tip.hidden=true};
  plot._showTip=show;plot._hideTip=hide;
  plot.addEventListener('pointerover',e=>{const d=e.target.closest?.('.pdot');if(d)show(d)});
  plot.addEventListener('pointerout',e=>{if(e.target.closest?.('.pdot')&&e.pointerType==='mouse')hide()});
  plot.addEventListener('pointerdown',e=>{const d=e.target.closest?.('.pdot');if(d)show(d);else hide()});
}
async function drawPortfolioChart(){
  const my=++pChartTok;if(!$('#pchart'))return;chartAlt($('#pchart'),'');
  let res;
  try{res=await portfolioSeries(settings.pRange,true)}catch(e){if(my===pChartTok&&$('#pchart'))$('#pchart').innerHTML=`<div class="chart-msg">${esc(e.message||'Grafiek niet beschikbaar')}</div>`;return}
  const wrap=$('#pchart');if(my!==pChartTok||!wrap)return;
  if(res.unknown||res.btcUnknown){wrap.innerHTML='<div class="chart-msg">Grafiek niet beschikbaar: koersinformatie onvolledig.</div>';$('#plegend').innerHTML='';$('#pperiod').innerHTML='';return}
  return inUnit(()=>{   // tekenen in de gekozen weergave-eenheid
  const pv=settings.pView,as=['assets','pct','ptotal','profit'].includes(pv),g=as?paintAssets(wrap,res,{pct:pv==='pct'||pv==='ptotal',tot:pv==='ptotal',profit:pv==='profit'}):paintPf(wrap,res,{my}),leg=$('#plegend');
  if(leg)leg.innerHTML=g?(as?assetLegend(g,g.pts.length-1):pfLegend()):'';
  if(!g){$('#pperiod').innerHTML='';return}
  txDots(g,pv==='ptotal'?'ptotal':as?pv:'total');
  chartAlt(wrap,'');g.alt=as?assetAlt(g):pfAlt(res);
  $('#pperiod').innerHTML=`${settings.privacy?'':`<span>Rendement ${PLBL[settings.pRange]||''}: <b class="m ${cls(g.dPL)}">${res.estimated?'≈ ':''}${signed(g.dPL)}</b></span>`}${res.estimated?'<span class="warn-mark">bevat geschatte of verouderde koersen</span>':''}${res.partial?'<span class="warn-mark">niet alle koersen geladen</span>':''}${res.from?`<span>koersen beschikbaar vanaf ${new Date(res.from).toLocaleDateString('nl-NL',{day:'numeric',month:'short',year:'numeric'})}</span>`:''}`;
  const hv=$('#heroVal'),hp=$('#heroPl'),hs=$('#heroSub'),oV=hv.innerHTML,oP=hp.innerHTML,oS=hs?hs.innerHTML:'',wc=hasCashTx();
  // De afgeschermde samenvatting blijft stabiel tijdens focus/blur.
  // Het gekozen tijdstip blijft beschikbaar via de grafiek (ARIA en cursor).
  pfHover(g,p=>{if(settings.privacy)return;const pl=p[1]-p[2];hv.innerHTML=heroValHTML(p[1]);if(hs&&p[4]){hs.innerHTML=heroSub(wc,p[4].v,p[4].cash,p[4].inv,p[4].real)+(p[4].estimated?.length?' · geschatte of verouderde koers':'');hs.classList.remove('rest')}
      hp.innerHTML=`<span class="static pl-toggle ${cls(pl)}"><span class="m">${signed(pl)}</span> <span>(${pct(p[2]>0?pl/p[2]*100:null)})</span> <small>${pfWhen(p)}</small></span>`;
      if(as&&leg)leg.innerHTML=assetLegend(g,g.pts.indexOf(p))},
    ()=>{if(settings.privacy)return;hv.innerHTML=oV;hp.innerHTML=oP;if(hs){hs.innerHTML=oS;hs.classList.toggle('rest',!/ontbreekt/.test(oS))}if(as&&leg)leg.innerHTML=assetLegend(g,g.pts.length-1)});
  })}
// Vergroot venster met de portfoliografiek
function renderPfZoom(){
  let z=$('#zoom'),fresh=!z;if(!z){z=document.createElement('dialog');z.id='zoom';z.className='zoom';z.setAttribute('aria-labelledby','zoomTitle');z.addEventListener('cancel',e=>{e.preventDefault();closeZoom()});document.body.appendChild(z);document.body.style.overflow='hidden';zoomReturn=rememberFocus()}
  const hc=hasCashTx();
  z.innerHTML=`<div class="zoom-in pz-wide"><div class="zoom-top"><h2>${hc?'Totale waarde':'Portfoliowaarde'}</h2><button type="button" class="icon-btn" data-act="zoomclose" aria-label="Sluiten"><svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
  <fieldset class="ranges"><legend class="sr-only">Periode van de grafiek</legend>${PRANGES.map(([d,l])=>`<button type="button" data-prange="${d}" class="${settings.pRange===d?'on':''}">${l}</button>`).join('')}</fieldset>
  <div class="pz-view">${pviewSeg()}</div><div class="cpt-chart-options">${pfMarkersButton()}</div>
  <div class="card"><div class="pz-info" id="pzInfo"></div><div class="chart-wrap pz" id="pzchart"><div class="chart-msg">Grafiek laden…</div></div>
  <p class="mt-8 hint mb-0" id="pzHint"></p></div></div>`;
  titleDialog(z,'zoomTitle');if(fresh&&!z.open){try{z.showModal()}catch(e){z.setAttribute('open','')}}
  drawPfZoom();
}
let pzTok=0;
async function drawPfZoom(){
  const my=++pzTok;let res;const el=()=>$('#pzchart');if(!el())return;
  try{res=await portfolioSeries(settings.pRange,true)}catch(e){if(my===pzTok&&el())el().innerHTML=`<div class="chart-msg">${esc(e.message||'Grafiek niet beschikbaar')}</div>`;return}
  const wrap=el();if(my!==pzTok||!wrap)return;
  if(res.unknown||res.btcUnknown){wrap.innerHTML='<div class="chart-msg">Grafiek niet beschikbaar: koersinformatie onvolledig.</div>';$('#pzInfo').innerHTML='';$('#pzHint').textContent='';return}
  inUnit(()=>{const pv=settings.pView,as=['assets','pct','ptotal','profit'].includes(pv),g=as?paintAssets(wrap,res,{big:true,pct:pv==='pct'||pv==='ptotal',tot:pv==='ptotal',profit:pv==='profit'}):paintPf(wrap,res,{my:'z'+my,big:true});if(!g){$('#pzInfo').innerHTML='';return}txDots(g,pv==='ptotal'?'ptotal':as?pv:'total');chartAlt(wrap,'');g.alt=as?assetAlt(g):pfAlt(res);
    const info=$('#pzInfo'),line=p=>{const pl=g.profit?absoluteProfit(p):p[1]-p[2];if(g.profit)return `<span class="label">${p===g.pts[g.pts.length-1]?'Nu':pfWhen(p)}</span>${settings.privacy?'<span>Bedragen verborgen</span>':`<b class="m ${cls(pl)}">${signed(pl)}</b>`}`;return `<span class="label">${p===g.pts[g.pts.length-1]?'Nu':pfWhen(p)}</span>${settings.privacy?'<span>Bedragen verborgen</span>':`<b class="m">${p[4]?.estimated?.length?'≈ ':''}${money(p[1],2)}</b><span class="m ${cls(pl)}">${signed(pl)} (${pct(p[2]>0?pl/p[2]*100:null)})</span>`}`};
    const def=()=>`${line(g.pts[g.pts.length-1])}${settings.privacy?'':`<span class="label">Rendement ${PLBL[settings.pRange]||''}: <b class="m ${cls(g.dPL)}">${res.estimated?'≈ ':''}${signed(g.dPL)}</b></span>`}${res.estimated?'<span class="warn-mark">bevat geschatte of verouderde koersen</span>':''}`;
    const L=p=>as?assetLegend(g,g.pts.indexOf(p)):pfLegend(),hc=hasCashTx();
    $('#pzHint').textContent='Beweeg de muis of je vinger over de grafiek voor de waarde op elk moment. Gebruik Transactiemarkeringen om aankopen en verkopen te tonen. Een open stip is een aankoop, een dichte stip een verkoop. '+(as
      ?(g.profit?'De lijn toont het totale gerealiseerde en ongerealiseerde resultaat. Stortingen en opnames veranderen dit resultaat op zichzelf niet. De nullijn scheidt winst en verlies.':g.tot?'De lijn is op elk moment hoeveel je crypto waard was ten opzichte van wat je er op dat moment in had geïnvesteerd, in procenten. Boven 0% sta je in de plus. Het laatste punt is gelijk aan het percentage bij Totaal ongerealiseerd.':g.pct?'Elke lijn is op elk moment je resultaat op die munt: de waarde ten opzichte van wat je ervoor betaalde (gemiddelde aankoopprijs, met kosten). Bijkopen en verkopen tellen mee, en het laatste punt is gelijk aan het percentage in de tabel Bezittingen. Zolang je een munt niet had, staat er geen lijn. Alleen je zes grootste munten staan erin.'
        :`Elke lijn is de waarde van wat je op dat moment van die munt had; aan- en verkopen zie je als sprong.${hc?' Cash is de stippellijn.':''} De zes grootste munten krijgen een eigen lijn, de rest staat samen onder Overig.`)
      :`De stippellijn is wat je ${hc?'netto hebt gestort':'hebt geïnvesteerd'}; de doorgetrokken lijn is de waarde; boven de stippellijn is de waarde hoger dan de inleg, eronder lager. Bij 1U, 4U en 24U loopt de schaal alleen over de waarde zelf, zodat je kleine bewegingen ziet; de stippellijn valt dan meestal buiten beeld.`);
    info.innerHTML=def()+L(g.pts[g.pts.length-1]);pfHover(g,p=>{info.innerHTML=line(p)+L(p)},()=>{info.innerHTML=def()+L(g.pts[g.pts.length-1])})});
}

let chartToken=0;
let coinDetailState={id:null,market:false,tools:false};
function renderCoin(id){
  rememberFinanceHelp();
  if(coinDetailState.id!==id)coinDetailState={id,market:false,tools:false};
  else for(const key of ['market','tools']){const d=$('#coin-'+key+'-details');if(d)coinDetailState[key]=d.open}
  const calm=settings.density==='calm'||(settings.density!=='full'&&calmHomeMedia.matches);
  const group=(key,title,body)=>{const label=key==='market'?'coinMarketTitle':'coinToolsTitle';return calm?`<details id="coin-${key}-details" class="coin-${key}-details" ${coinDetailState[key]?'open':''}><summary id="${label}">${title}</summary><div class="coin-${key}-content">${body}</div></details>`:`<h2 class="h3 coin-section-title" id="${label}">${title}</h2>${body}`};
  const c=computeCoin(id),sym=(c.meta.symbol||'').toUpperCase();
  $('#topbar').innerHTML=topbarHTML(c);
  const ranges=[['1','24U'],['7','1W'],['30','1M'],['90','3M'],['365','1J'],['max','Max']];
  const txs=[...c.txs].reverse();
  $('#view').innerHTML=`<div class="coin-page">${btcHistoryNotice()}<div class="coin-grid"><div class="panel coin-position" aria-labelledby="coinPositionTitle"><h2 class="h3 coin-section-title" id="coinPositionTitle">Positie</h2>
  <div class="coin-head">${coinIcon(c.meta,44)}
    <div><div class="price-big" id="pxMain">${money(c.price)}</div>${c.quote.status==='stale'?'<div class="hint">'+esc(quoteNotice(c.quote))+'</div>':''}<div id="pxSub" class="px-sub ${cls(c.ch24)}">${pct(c.ch24)} <span class="sym">24 uur</span></div></div>
    <button type="button" class="watch-btn link" data-act="watch">${isWatched(id)?'★ Volg je':'☆ Volgen'}</button></div>${watchReferenceCard(id)}
  <div class="chart-wrap" id="chart"><div class="chart-msg">Grafiek laden…</div></div>
  ${!settings.privacy&&c.txs.some(t=>['buy','sell'].includes(t.type))?pfMarkersButton():''}
  <fieldset class="ranges"><legend class="sr-only">Periode van de grafiek</legend>${ranges.map(([d,l])=>`<button type="button" data-range="${d}" class="${settings.range===d?'on':''}">${l}</button>`).join('')}</fieldset></div>
  <div class="coin-side">${!c.txs.length?`<div class="card"><b>Je hebt nog geen ${esc(sym)}</b><p class="watch-hint hint">Deze munt staat op je volglijst.</p><button type="button" class="btn" data-act="addbuy">Aankoop toevoegen</button></div>`:c.qty>1e-12?`
  <div class="pl-card stat wide card">
    <div class="label">Ongerealiseerde winst/verlies</div>
    ${financeHelp('Ongerealiseerd resultaat','Het verschil tussen de actuele waarde van je resterende bezit en de aankoopkosten die daaraan zijn toegerekend. Het is nog niet gerealiseerd door verkoop.')}
    <div class="pl-big ${cls(c.unreal)}"><span class="m">${signed(c.unreal)}</span> <span class="pl-pct">${pct(c.unrealPct)}</span></div>
    ${beNeed(c)!=null?`<p class="be-note hint">Tot break-even: de koers moet nog <b>${pct(beNeed(c))}</b> stijgen, tot <b class="m">${money(c.cost/c.qty)}</b>. Na een daling is de stijging die je nodig hebt altijd groter: na −50% is dat +100%.</p>`:''}
  </div>
  <div class="stats">
    <div class="stat"><div class="label">Waarde</div><div class="val m">${money(c.value,2)}</div></div>
    <div class="stat"><div class="label">In bezit</div><div class="val m">${qtyf(c.qty)} ${esc(sym)}</div></div>
    <div class="stat"><div class="label">Gem. aankoopprijs</div><div class="val m">${money(c.avg)}</div></div>
    <div class="stat"><div class="label">Geïnvesteerd</div><div class="val m">${money(c.cost,2)}</div></div>
    <div class="stat"><div class="label">Koers t.o.v. gemiddelde</div><div class="val ${cls(c.price-c.avg)}">${c.price!=null&&c.avg?pct((c.price/c.avg-1)*100):'–'}</div></div>
    <div class="stat"><div class="label">Gerealiseerd</div><div class="val m ${cls(c.realized)}">${Math.abs(c.realized)>0.005?signed(c.realized):'–'}</div></div>
  </div>`:`<div class="stats"><div class="stat wide"><div class="label">Positie gesloten · gerealiseerde winst/verlies</div><div class="val-lg val m ${cls(c.realized)}">${signed(c.realized)}</div></div></div>`}<section class="coin-market" aria-labelledby="coinMarketTitle">${group('market','Markt',inEUR(()=>marketCard(c))+inEUR(()=>alertsCard(c)))}</section></div>
  <div class="coin-tools" role="region" aria-labelledby="coinToolsTitle">${group('tools','Tools',inEUR(()=>avgCalcCard(computeCoin(c.coinId)))+inEUR(()=>sellSimCard(computeCoin(c.coinId))))}</div></div>
  ${c.txs.length?`<div class="coin-txs" role="region" aria-labelledby="coinTxTitle"><div class="list-head"><h2 id="coinTxTitle">Transacties</h2><span class="label">${c.txs.length}</span></div>
  <ul class="list only-m">${txs.map(t=>txRow(t,c)).join('')}</ul>${txTable(txs,c)}
  <div class="note">Winst per transactie wordt berekend met FIFO: verkopen worden afgeboekt op je oudste aankopen eerst. Transactiekosten tellen mee in de aankoopprijs.</div></div>`:''}</div>`;
  drawChart(c);initAvgCalc(inEUR(()=>computeCoin(c.coinId)));initSellSim(inEUR(()=>computeCoin(c.coinId)));
}
function txRow(t,c){
  const sym=(c.meta.symbol||'').toUpperCase();
  let right='';
  if(isIn(t)){
    const l=c.lotMap[t.id],unit=l?l.unit:t.price;
    if(!l||l.remaining<=1e-12)right=`<div class="label">Volledig verkocht</div>`;
    else if(c.price==null)right=`<div class="label">Geen koers</div>`;
    else{const val=l.remaining*c.price,pl=l.remaining*(c.price-unit),pp=unit>0?(c.price/unit-1)*100:null;
      right=`<div class="v m">${money(val,2)}</div><div class="chg ${cls(pl)}"><span class="m">${signed(pl)}</span>${pp==null?'':' '+pct(pp)}</div>${l.remaining<t.qty-1e-12?`<div class="note-xs label">nog <span class="m">${qtyf(l.remaining)}</span> over</div>`:''}`}
  }else if(t.type==='transfer'){const s=c.sellInfo[t.id]||{};
    right=s.pl?`<div class="note-xs label">Netwerkkosten</div><div class="chg down m">${signed(s.pl)}</div>`:'';
  }else{
    const s=c.sellInfo[t.id]||{};
    right=`<div class="note-xs label">Gerealiseerd</div><div class="chg ${cls(s.pl)}"><span class="m">${signed(s.pl)}</span> ${pct(s.pct)}</div>${s.oversold?'<div class="oversold label">meer verkocht dan gekocht</div>':''}`;
  }
  return `<li class="row" data-tx="${esc(t.id)}"><div class="grow">
    <div class="tx-head"><span class="tx-type ${esc(t.type)}">${TYPE_L[t.type]}</span>${txTime(t)>Date.now()?'<span class="note-xs label"> · Toekomstig</span>':''}<button type="button" class="rowlink meta">${tm(t.date,fmtDate(t.date),t.date.length>10)}<span class="sr-only"> – transactie bewerken</span></button></div>
    <div class="tx-what">${txWhat(t,esc(sym))}</div>
    <div class="meta">${[isOther(t.type)?'':`Totaal <span class="m">${totalF(t)}</span>`,(t.type==='transfer'?t.feeQty:t.fee)?`kosten <span class="m">${feeTxt(t,esc(sym))}</span>`:'',t.acct&&t.type!=='transfer'?esc(t.acct):'',t.note?esc(t.note):''].filter(Boolean).join(' · ')}</div>
  </div><div class="right">${right}</div></li>`;
}

// W6: refine only a recent, short observed history; do not infer a listing date.
function youngChartDays(range,pts,now){
  if(!['365','max'].includes(range)||pts.length<2)return null;
  const first=pts[0][0],last=pts[pts.length-1][0],days=Math.ceil((now-first)/DAY)+1;
  if(now-last>2*DAY||days<2||days>90||last-first<DAY)return null;
  return String(days);
}
async function refineYoungChart(id,range,pts,now){
  const valid=p=>Number.isFinite(p[0])&&Number.isFinite(p[1])&&p[1]>0&&p[0]<=now;
  const base=pts.filter(valid).sort((a,b)=>a[0]-b[0]),days=youngChartDays(range,base,now);
  if(!days)return {pts:base,from:null};
  try{
    const fine=(await fetchChart(id,days)).filter(valid).sort((a,b)=>a[0]-b[0]);
    if(fine.length>base.length&&fine[0][0]<=base[0][0]+3600e3&&fine.at(-1)[0]>=base.at(-1)[0]){
      const merged=new Map(base.map(p=>[p[0],p]));for(const p of fine)merged.set(p[0],p);
      const result=[...merged.values()].sort((a,b)=>a[0]-b[0]);
      return {pts:result,from:result[0][0]};
    }
  }catch(e){}
  return {pts:base,from:base[0][0]};
}
async function drawChart(c){
  const my=++chartToken,el=$('#chart');if(!el)return;chartAlt(el,'');
  let pts,from=null;const range=settings.range,key=c.coinId+'|'+range;
  const cached=chartCache[key],needsRefresh=cached?.pts?.length&&Date.now()-cached.ts>=chartTtl(range);
  const current=()=>!locked&&my===chartToken&&$('#chart')===el&&settings.range===range;
  if(needsRefresh&&current()){
    const raw=range==='max'?withHist(c.coinId,cached.pts):cached.pts;
    const valid=raw.filter(p=>Number.isFinite(p[0])&&Number.isFinite(p[1])&&p[1]>0&&p[0]<=Date.now()).sort((a,b)=>a[0]-b[0]);
    if(valid.length)paintCoinChart(c,valid,youngChartDays(range,valid,Date.now())?valid[0][0]:null,true);
    if(!navigator.onLine&&valid.length)return;
  }
  try{pts=await fetchChart(c.coinId,range);if(range==='max')pts=withHist(c.coinId,pts);
    if(!current())return;
    if(['365','max'].includes(range)){const refined=await refineYoungChart(c.coinId,range,pts,Date.now());pts=refined.pts;from=refined.from}
  }catch(e){if(current()&&!el.querySelector('.pc-plot'))el.innerHTML=`<div class="chart-msg">${esc(e.message)}</div>`;return}
  if(!current())return;
  pts=pts.filter(p=>Number.isFinite(p[0])&&Number.isFinite(p[1])&&p[1]>0&&p[0]<=Date.now()).sort((a,b)=>a[0]-b[0]);
  if(!pts.length){$('#chart').innerHTML='<div class="chart-msg">Geen koersdata</div>';return}
  return paintCoinChart(c,pts,from,Date.now()-(chartCache[key]?.ts||0)>=chartTtl(range));
}
function paintCoinChart(c,pts,from,cachedOnly=false){
  return inUnit(()=>{   // tekenen in de gekozen weergave-eenheid (koers in bitcoin: koers ÷ bitcoinkoers van dat moment)
  c=computeCoin(c.coinId);
  if(c.price!=null&&c.quote.status==='observed'&&c.quote.ts>pts[pts.length-1][0])pts=[...pts,[c.quote.ts,c.price]];
  if(unitNow()==='BTC'){pts=pts.map(p=>[p[0],p[1]*K(p[0])]);if(pts.some(p=>!Number.isFinite(p[1]))){$('#chart').innerHTML='<div class="chart-msg">Grafiek niet beschikbaar: historische Bitcoin-koersen ontbreken.</div>';return}}
  // Historische punten blijven waarnemingen; geen extrapolatie naar nu.
  const stale=Date.now()-pts[pts.length-1][0]>=15*6e4;
  const format=v=>{if(!Number.isFinite(v))return '–';const n=v*unitF();return (unitNow()==='BTC'?'₿':unitNow()==='USD'?'$':'€')+' '+(Math.abs(n)>0&&Math.abs(n)<1e-12?n.toExponential(3):new Intl.NumberFormat('nl-NL',{minimumFractionDigits:2,maximumFractionDigits:Math.max(2,decFor(n))}).format(n))};
  const W=360,H=190,pt=14,pb=14;
  const t0=pts[0][0],t1=pts[pts.length-1][0];
  let lo=Math.min(...pts.map(p=>p[1])),hi=Math.max(...pts.map(p=>p[1]));
  const avg=!settings.privacy&&c.qty>1e-12?c.avg:null;
  // Stip = prijs incl. kosten (betaald ÷ aantal), net als de gemiddelde aankoopprijs
  const buys=settings.pMarkers&&!settings.privacy?c.txs.filter(t=>['buy','sell'].includes(t.type)&&t.qty>0).map(t=>({kind:t.type,t:txTime(t),p:atT(t.type==='buy'?txTotal(t)/t.qty:t.price,t),k:atT(t.price,t)})).filter(b=>b.t>=t0&&b.t<=t1&&Number.isFinite(b.p)&&b.p>0):[];
  const showAvg=avg&&avg>lo*0.6&&avg<hi*1.4;
  if(showAvg){lo=Math.min(lo,avg);hi=Math.max(hi,avg)}
  buys.forEach(b=>{lo=Math.min(lo,b.p);hi=Math.max(hi,b.p)});
  if(hi===lo){hi*=1.01;lo*=0.99}
  const pad=(hi-lo)*.06;lo=Math.max(0,lo-pad);hi+=pad;
  const X=t=>(t-t0)/(t1-t0||1)*W,Y=v=>pt+(1-(v-lo)/(hi-lo))*(H-pt-pb);
  const col='var(--cpt-chart-primary)';
  const gaps=pts.slice(1).map((p,i)=>p[0]-pts[i][0]).filter(v=>v>0).sort((a,b)=>a-b);
  const cadence=gaps[Math.floor((gaps.length-1)/2)]||864e5,limit=Math.max(3*cadence,settings.range==='max'?3*864e5:0);
  const broken=pts.some((p,i)=>i>0&&p[0]-pts[i-1][0]>limit);
  const d=pts.map((p,i)=>(i&&p[0]-pts[i-1][0]<=limit?'L':'M')+X(p[0]).toFixed(1)+' '+Y(p[1]).toFixed(1)).join('');
  // y-as: ronde koersen in de gekozen eenheid, met hulplijnen (zoals de portfoliografiek)
  const f=unitF(),A=axisTicks(lo*f,hi*f,4),ticks=A.t.map(v=>v/f).filter(v=>Y(v)>=2&&Y(v)<=H-2);
  const labs=ticks.map(v=>A.step<1e-12?((unitNow()==='BTC'?'₿':unitNow()==='USD'?'$':'€')+' '+(v*f).toExponential(6)):tickLbl(v*f,A.step)),aw=Math.max(...labs.map(l=>l.length),4);
  const grid=ticks.map(v=>`<line class="pc-grid" x1="0" x2="${W}" y1="${Y(v).toFixed(2)}" y2="${Y(v).toFixed(2)}" vector-effect="non-scaling-stroke"/>`).join('');
  $('#chart').innerHTML=`<div class="pc"><div class="pc-plot"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true" focusable="false">
    ${grid}
    <path class="cpt-chart-primary" d="${d}" fill="none" stroke="${col}" stroke-width="2.4" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>
    ${showAvg?`<line x1="0" x2="${W}" y1="${Y(avg)}" y2="${Y(avg)}" stroke="var(--cpt-chart-reference)" stroke-dasharray="4 4" vector-effect="non-scaling-stroke"/>`:''}
    <line id="cur" x1="0" x2="0" y1="0" y2="${H}" stroke="var(--cpt-chart-reference)" vector-effect="non-scaling-stroke" style="display:none"/>
  </svg>
  ${buys.map(b=>`<span title="${b.kind==='sell'?'Verkoop':'Aankoop'} ${fmtDate(new Date(b.t).toISOString().slice(0,10))}: ${format(b.p)} ${b.kind==='sell'?'(bruto koers)':'incl. kosten'}" class="buy-dot${b.kind==='sell'?' sell':''}" style="left:calc(${X(b.t)/W*100}% - 5px);top:calc(${(Y(b.p)/H*100).toFixed(2)}% - 5px)"></span>`).join('')}
  ${showAvg?`<span class="avg-lbl m" style="top:calc(${(Y(avg)/H*100).toFixed(2)}% - 18px)">gem. ${money(avg)}</span>`:''}</div>
  <div class="pc-axis" aria-hidden="true" style="width:${(aw*0.6+0.7).toFixed(1)}em"><div class="pc-axis-in">${ticks.map((v,i)=>`<span style="top:${(Y(v)/H*100).toFixed(2)}%">${labs[i]}</span>`).join('')}</div></div></div>${xAxisRow(t0,t1,(aw*0.6+0.7).toFixed(1))}<ul class="pa-legend cpt-pf-legend"><li><i class="cpt-key-primary" aria-hidden="true"></i>Marktkoers</li>${showAvg?'<li><i class="cpt-key-reference" aria-hidden="true"></i>Gemiddelde aankoopprijs</li>':''}${buys.length?'<li>Open stip: aankoop incl. kosten · gevulde stip: verkoopkoers</li>':''}</ul>${cachedOnly?'<p class="hint warn-mark">Opgeslagen grafiek; nog niet ververst.</p>':''}${from!=null?`<p class="hint" style="text-align:right">Koersen bekend vanaf ${esc(fmtDate(new Date(from).toISOString()))}</p>`:''}${broken?'<p class="hint">Onderbrekingen: koerswaarnemingen ontbreken.</p>':''}${stale?`<p class="hint">Laatste grafiekwaarneming: ${esc(fmtDate(new Date(t1).toISOString()))}.</p>`:''}`;
  // scrubben (alleen over het grafiekvlak, niet over de y-as)
  const wrap=$('#chart').querySelector('.pc-plot'),line=wrap.querySelector('#cur');
  const when=p=>new Date(p[0]).toLocaleString('nl-NL',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
  const reset=()=>{line.style.display='none';$('#pxMain').textContent=format(c.price);$('#pxSub').className=cls(c.ch24);$('#pxSub').innerHTML=`${pct(c.ch24)} <span class="sym">24 uur</span>`};
  const point=p=>{$('#pxMain').textContent=format(p[1]);const ch=(p[1]/pts[0][1]-1)*100;$('#pxSub').className=cls(ch);$('#pxSub').innerHTML=`${pct(ch)} <span class="sym">${esc(when(p))}</span>`};
  const n=pts.length;let keyboard=false,index=n-1;
  const aria=i=>inUnit(()=>{wrap.setAttribute('aria-valuenow',String(i));wrap.setAttribute('aria-valuetext',when(pts[i])+': '+format(pts[i][1])+(i===n-1&&stale?' (laatst bekende grafiekwaarneming)':''))});
  const select=i=>{index=Math.max(0,Math.min(n-1,i));const p=pts[index];line.setAttribute('x1',X(p[0]));line.setAttribute('x2',X(p[0]));line.style.display='';inUnit(()=>point(p));aria(index)};
  const clear=()=>{keyboard=false;index=n-1;inUnit(reset);aria(index)};
  wrap.tabIndex=0;wrap.setAttribute('role','slider');wrap.setAttribute('aria-label','Marktkoers '+(c.meta.name||'')+'. Gebruik de pijltjestoetsen om door de tijd te gaan.');
  wrap.setAttribute('aria-valuemin','0');wrap.setAttribute('aria-valuemax',String(n-1));aria(index);
  const move=e=>{const r=wrap.getBoundingClientRect();if(!r.width)return;const x=((e.touches?e.touches[0].clientX:e.clientX)-r.left)/r.width;
    const t=t0+Math.max(0,Math.min(1,x))*(t1-t0);let i=Math.max(0,lastAtOrBefore(pts,t));if(i<n-1&&t-pts[i][0]>pts[i+1][0]-t)i++;select(i)};
  wrap.onmousemove=move;wrap.ontouchstart=move;wrap.ontouchmove=move;wrap.onmouseleave=()=>{if(!keyboard)clear()};wrap.ontouchend=clear;wrap.ontouchcancel=clear;
  wrap.onkeydown=e=>{let i=index,step=e.shiftKey?Math.max(1,Math.ceil(n/10)):1;switch(e.key){case 'ArrowLeft':case 'ArrowDown':i-=step;break;case 'ArrowRight':case 'ArrowUp':i+=step;break;case 'Home':i=0;break;case 'End':i=n-1;break;case 'PageUp':i-=Math.max(1,Math.ceil(n/10));break;case 'PageDown':i+=Math.max(1,Math.ceil(n/10));break;case 'Escape':clear();e.preventDefault();return;default:return}keyboard=true;select(i);e.preventDefault()};
  wrap.onfocus=()=>{if(wrap.matches(':focus-visible')){keyboard=true;select(index)}};wrap.onblur=clear;
  })}

/* ---------- bladen (sheets) ---------- */
// Bladen zijn een <dialog> (showModal): de achtergrond is dan niet bereikbaar met Tab, Esc sluit,
// en na sluiten gaat de focus terug naar de knop waarmee je het blad opende.
let sheetReturn=null;
function rememberFocus(){const e=document.activeElement;return e&&e!==document.body?{el:e,key:focusKey(e)}:null}
function restoreFocus(r){if(!r)return;let el=r.el?.isConnected&&r.el.getClientRects().length?r.el:null;
  if(!el&&r.key)el=[...document.querySelectorAll(r.key)].find(x=>x.getClientRects().length);if(el)el.focus({preventScroll:true})}
function titleDialog(d,id){const h=d.querySelector('h1,h2,h3');d.querySelectorAll('#'+id).forEach(x=>x!==h&&x.removeAttribute('id'));if(h)h.id=id}
// Enter-toets op het schermtoetsenbord: "Gereed" in formulieren; in een zoekveld kiest Enter het eerste resultaat
function enterHints(root){root.querySelectorAll('form.js-form input:not([enterkeyhint]):not([type=hidden])').forEach(i=>i.setAttribute('enterkeyhint','done'))}
document.addEventListener('keydown',e=>{if(e.key!=='Enter'||!e.target.matches?.('#f_search,#w_search'))return;e.preventDefault();
  const first=$('#f_results [data-pick] .rowlink,#f_results [data-wpick] .rowlink');if(first)first.click()});
// Elk blad heeft een sluitknop rechtsboven die bij scrollen in beeld blijft (op de iPhone was buiten het blad tikken soms niet mogelijk)
const SHEET_X='<div class="sheet-x-wrap"><button type="button" class="icon-btn sheet-x" data-act="closesheet" aria-label="Sluiten"><svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>';
function openSheet(html){const d=$('#sheet');$('#sheetCard').innerHTML='<div class="grab" aria-hidden="true"></div>'+SHEET_X+html;enterHints($('#sheetCard'));titleDialog(d,'sheetTitle');
  if(!d.open){sheetReturn=rememberFocus();d.classList.remove('hidden');try{d.showModal()}catch(e){d.setAttribute('open','')}}
  document.body.style.overflow='hidden'}
function closeSheet(){
  for(const id of ['legacy-archive-password','legacy-remove-password']){
    const field=document.getElementById(id);
    if(field)field.value='';
  }
  const d=$('#sheet');if(!d.open&&d.classList.contains('hidden'))return;d.classList.add('hidden');if(d.open)d.close();
  document.body.style.overflow=$('#zoom')?'hidden':'';const r=sheetReturn;sheetReturn=null;restoreFocus(r)}
$('#sheet').addEventListener('cancel',e=>{e.preventDefault();closeSheet()});
$('#sheetBg').onclick=closeSheet;

let form=null;
// meest gebruikte broker/wallet (voor een nieuw formulier als je nog niets handmatig hebt ingevoerd, bijv. na een import)
function topAcct(){const n={};for(const t of TX())if(t.acct)n[t.acct]=(n[t.acct]||0)+1;return Object.keys(n).sort((a,b)=>n[b]-n[a])[0]||''}
function openTx(opts={}){
  const t=(opts.txId||opts.repeatId)?data.txs.find(x=>x.id===(opts.txId||opts.repeatId)):null;
  let coin=null;
  if(t&&t.coinId)coin={id:t.coinId,name:t.name,symbol:t.symbol,image:t.image};
  else if(opts.coinId){const c=computeCoin(opts.coinId);coin={id:opts.coinId,name:c.meta.name,symbol:c.meta.symbol,image:c.meta.image}}
  form={id:t?.id,coin,type:t?.type||opts.type||'buy',amount:t?.amount!=null?plainNum(t.amount):'',qty:t?.qty!=null?plainNum(t.qty):'',price:t&&!isOther(t.type)&&t.price!=null?plainNum(t.price):'',
    total:t&&t.qty&&!isOther(t.type)?plainNum(Math.round(txTotal(t)*100)/100):'',fee:t?.fee?plainNum(t.fee):opts.fee>0?plainNum(Math.round(opts.fee*100)/100):'',feeQty:t?.feeQty?plainNum(t.feeQty):'',
    acct:t?(t.acct||''):(opts.acct||settings.lastAcct||topAcct()),to:t?.to||'',date:t?.date||opts.date||nowLocal(),plan:opts.plan||null,note:t?.type==='receive'?receiveNote('',t.note):t?.note||'',receiveKind:t?.type==='receive'?receiveClassification(t.note):'',pf:t?pfOf(t):(opts.pf||pfNew()),edits:t?['qty','price']:[]};
  if(coin&&!t&&prices[coin.id]?.price){form.price=plainNum(prices[coin.id].price);form.edits=['price']}
  if(opts.price>0){form.price=plainNum(+(+opts.price).toPrecision(10));form.edits=['price']}
  if(opts.total){form.total=(Math.round(opts.total*100)/100).toFixed(2).replace('.',',');form.edits=['total',...form.edits]}
  if(opts.repeatId&&t){
    delete form.id;form.date=nowLocal();form.note='';form.plan=null;
    if(['buy','sell'].includes(t.type)){
      form.qty='';form.price='';form.edits=['total'];
      const q=quoteQuality(prices[t.coinId],Date.now());
      if(q.status==='observed'&&q.price>0){form.price=plainNum(q.price);form.edits.push('price')}
    }
  }
  renderTxSheet();if(opts.total)recalc('total');
  if(coin&&!t&&!prices[coin.id]?.price)fetchPrice(coin.id).then(p=>{const el=$('#f_price');if(p&&form&&el&&!el.value&&form.edits.length<2){form.price=el.value=plainNum(p);recalc('price')}});
}
// W33: start a new draft; never copy identity, plan linkage or external reference.
function repeatTx(id){
  const t=TX().find(x=>x.id===id);
  if(!t||settings.privacy||!['buy','sell','deposit','withdraw','receive','transfer'].includes(t.type))return;
  openTx({repeatId:id});
}
function renderTxSheet(){
  const f=form,cash=isCash(f.type),sym=esc(((f.coin||{}).symbol||'').toUpperCase());
  const seg=`<fieldset class="seg seg4"><legend class="sr-only">Soort transactie</legend>${['buy','sell','deposit','withdraw','receive','transfer'].map(k=>`<button type="button" data-type="${k}" class="${k} ${f.type===k?'on':''}">${TYPE_L[k]}</button>`).join('')}</fieldset>`;
  const accts=accounts();
  const dl=`<datalist id="acctList">${[...new Set([...accts,'eToro','Ledger','Eigen wallet'])].map(a=>`<option value="${esc(a)}">`).join('')}</datalist>`;
  const acctF=(id,label,val)=>`<div class="field"><label for="${id}">${label}</label><input type="text" id="${id}" list="acctList" value="${esc(val)}" placeholder="bijv. Bitvavo" autocomplete="off"></div>`;
  const coinPick=f.coin?`<div class="chosen">${coinIcon({coinId:f.coin.id,symbol:f.coin.symbol,image:f.coin.image},28)}<div><b>${esc(f.coin.name)}</b> <span class="muted">${sym}</span></div>${f.id?'':'<button type="button" data-act="changecoin">Wijzig</button>'}</div>`
    :`<div class="field"><label for="f_search">Munt zoeken</label><input type="text" id="f_search" enterkeyhint="search" placeholder="bijv. Bitcoin, ETH, Solana" autocomplete="off"></div><ul class="results" id="f_results"></ul>`;
  const dateF=`<div class="field"><label for="f_date">Datum en tijd</label><input id="f_date" type="datetime-local" step="60" value="${esc((f.date||'').slice(0,16))}"></div>`;
  const feeF=`<div class="field"><label for="f_fee">Kosten (€, optioneel)</label><input type="text" id="f_fee" inputmode="decimal" value="${esc(f.fee)}" placeholder="0"></div>`;
  let body;
  if(cash)body=`<div class="field"><label for="f_amount">${f.type==='deposit'?'Gestort bedrag':'Opgenomen bedrag'} (€)</label><input type="text" id="f_amount" inputmode="decimal" value="${esc(f.amount)}" placeholder="0,00"></div>
    <p class="hint">${f.type==='deposit'?'Geld dat je naar je broker hebt overgemaakt.':'Geld dat je van je broker terug naar je bank hebt gehaald.'} Eventuele kosten gaan van je cash af.</p>
    <div class="two">${dateF}${feeF}</div>${acctF('f_acct','Broker / wallet',f.acct)}`;
  else if(f.type==='receive')body=`${coinPick}<div class="field"><label for="f_qty">Aantal ontvangen</label><input type="text" id="f_qty" inputmode="decimal" value="${esc(f.qty)}" placeholder="0"></div>
    <div class="field"><label for="f_receive_kind">Soort ontvangst</label><select id="f_receive_kind">${[['','Niet ingedeeld'],['staking','Stakingbeloning'],['airdrop','Airdrop'],['other','Andere ontvangst']].map(([k,label])=>`<option value="${k}"${f.receiveKind===k?' selected':''}>${label}</option>`).join('')}</select></div><p class="hint">Ontvangen munten behouden een aankoopprijs van € 0. De soort ontvangst wordt als herkenbare code in de notitie bewaard.</p>
    ${dateF}${acctF('f_acct','Broker / wallet',f.acct)}`;
  else if(f.type==='transfer')body=`${coinPick}<div class="two"><div class="field"><label for="f_qty">Aantal verstuurd</label><input type="text" id="f_qty" inputmode="decimal" value="${esc(f.qty)}" placeholder="0"></div>
    <div class="field"><label for="f_feeq">Netwerkkosten (${sym||'munt'})</label><input type="text" id="f_feeq" inputmode="decimal" value="${esc(f.feeQty)}" placeholder="0"></div></div>
    <div class="two">${acctF('f_acct','Van',f.acct)}${acctF('f_to','Naar',f.to)}</div>
    <p class="hint">Munten verplaatsen tussen je eigen brokers en wallets. Er komt aan: aantal − netwerkkosten. Je aankoopprijs blijft gelijk; alleen de netwerkkosten tellen als verlies.</p>${dateF}`;
  else body=`${coinPick}
  <div class="field" id="w_total"><label for="f_total">${f.type==='sell'?'Opbrengst na kosten (€)':'Totaalbedrag incl. kosten (€)'}</label><input type="text" id="f_total" inputmode="decimal" value="${esc(f.total)}" placeholder="0,00"></div>
  <div class="two">
    <div class="field" id="w_price"><label for="f_price">Koers per munt (€)</label><input type="text" id="f_price" inputmode="decimal" value="${esc(f.price)}" placeholder="0,00"></div>
    <div class="field" id="w_qty"><label for="f_qty">Aantal</label><input type="text" id="f_qty" inputmode="decimal" value="${esc(f.qty)}" placeholder="0"></div>
  </div>
  <p class="hint">${f.type==='sell'?'Opbrengst = aantal × koers − kosten.':'Totaal = aantal × koers + kosten.'} Vul twee van de drie velden in; het derde wordt berekend.<br><b>Tip:</b> neem het aantal en het ${f.type==='sell'?'ontvangen':'betaalde'} bedrag en de kosten precies over van je afschrift. De app berekent dan de exacte koers, zodat je cash op de cent klopt.</p>
  <div class="two">${dateF}${feeF}</div>${acctF('f_acct','Broker / wallet',f.acct)}`;
  openSheet(`<h2 class="h3">${f.id?'Transactie bewerken':'Transactie toevoegen'}</h2><form class="js-form" novalidate>${seg}${body}${dl}
  ${multiPf()?`<div class="field"><label for="f_pf">Portefeuille</label><select id="f_pf">${pfList().map(p=>`<option value="${esc(p.id)}"${(f.pf||pfNew())===p.id?' selected':''}>${esc(p.name)}</option>`).join('')}</select></div>`:''}
  <div class="field"><label for="f_note">Notitie (optioneel)</label><input type="text" id="f_note" value="${esc(f.note)}" placeholder="${f.type==='receive'?'bijv. Staking, airdrop':'optioneel'}"></div>
  <button type="submit" class="btn" data-act="savetx">${f.id?'Opslaan':'Toevoegen'}</button></form>
  ${f.id&&!settings.privacy&&['buy','sell','deposit','withdraw','receive','transfer'].includes(f.type)?'<button type="button" class="btn" data-act="repeattx">Transactie herhalen</button>':''}
  ${f.id?'<button type="button" class="btn danger" data-act="deltx">Transactie verwijderen</button>':''}`);
  if(cash){$('#f_amount').focus();return}
  const s=$('#f_search');if(s){s.focus();s.oninput=()=>{clearTimeout(s._t);s._t=setTimeout(()=>searchCoins(s.value),300)}}
  if(!$('#f_total'))return;
  $('#f_total').oninput=()=>recalc('total');$('#f_qty').oninput=()=>recalc('qty');$('#f_price').oninput=()=>recalc('price');$('#f_fee').oninput=()=>recalc('fee');
  recalc('fee');   // derde veld bijwerken (ook na wisselen tussen koop/verkoop)
}
// Totaal = aantal × koers + kosten (verkoop: − kosten). De twee laatst ingevulde velden van
// totaal/koers/aantal zijn leidend; het derde wordt berekend.
function recalc(src){
  if(!$('#f_total'))return;
  if(['total','qty','price'].includes(src))form.edits=[src,...form.edits.filter(x=>x!==src)];
  const e=form.edits.slice(0,2);
  const d=e.length<2?null:['total','qty','price'].find(x=>!e.includes(x));
  ['total','qty','price'].forEach(x=>$('#w_'+x).classList.toggle('calc',x===d));
  if(!d)return;
  const T=num($('#f_total').value),Q=num($('#f_qty').value),P=num($('#f_price').value),K=num($('#f_fee').value)||0,sg=form.type==='sell'?-1:1;
  if(d==='total'&&isFinite(Q)&&isFinite(P))$('#f_total').value=(Q*P+sg*K).toFixed(2).replace('.',',');
  else if(d==='qty'&&isFinite(T)&&P>0)$('#f_qty').value=plainNum(+Math.max(0,(T-sg*K)/P).toFixed(8));   // 8 decimalen, zoals brokers aantallen tonen
  else if(d==='price'&&isFinite(T)&&Q>0)$('#f_price').value=plainNum(+((T-sg*K)/Q).toPrecision(8));
}
async function searchCoins(q,attr='pick'){
  const ul=$('#f_results');if(!ul)return;q=q.trim();
  if(q.length<2){ul.innerHTML='';return}
  ul.innerHTML='<li class="muted">Zoeken…</li>';
  try{const r=await cg(`/search?query=${encodeURIComponent(q)}`);const j=await r.json();
    const list=(j.coins||[]).slice(0,8);
    if(!$('#f_results'))return;
    ul.innerHTML=list.length?list.map(c=>`<li data-${attr}='${esc(JSON.stringify({id:c.id,name:c.name,symbol:c.symbol,image:c.large||c.thumb}))}'><img src="${esc(c.thumb)}" alt="" width="26" height="26" loading="lazy" decoding="async"><div class="grow"><button type="button" class="rowlink"><b>${esc(c.name)}</b></button> <span class="muted">${esc(c.symbol)}</span></div>${c.market_cap_rank?`<span class="label">#${c.market_cap_rank}</span>`:''}</li>`).join(''):'<li class="muted">Niets gevonden</li>';
  }catch(e){ul.innerHTML='<li class="muted">Zoeken mislukt (offline?)</li>'}
}
function readForm(){
  const v=(id,k)=>{const el=$('#'+id);if(el)form[k]=el.value};v('f_pf','pf');
  v('f_qty','qty');v('f_price','price');v('f_total','total');v('f_amount','amount');v('f_fee','fee');v('f_feeq','feeQty');v('f_acct','acct');v('f_to','to');v('f_date','date');v('f_note','note');v('f_receive_kind','receiveKind');
}
function saveTx(){
  readForm();const f=form;
  const fee=f.fee&&!isOther(f.type)?num(f.fee):0;
  if(!Number.isFinite(fee)||fee<0)return fieldErr('f_fee','Kosten zijn ongeldig');
  if(!f.date)return fieldErr('f_date','Vul een datum en tijd in');
  const prevD=f.id?data.txs.find(t=>t.id===f.id)?.date:null;if(prevD&&f.date.slice(0,16)===prevD.slice(0,16))f.date=prevD;   // seconden van een import bewaren als de tijd niet is aangepast
  const now=Date.now(),created=f.id?(data.txs.find(t=>t.id===f.id)?.created||now):now,acct=(f.acct||'').trim();
  const prev=f.id?data.txs.find(t=>t.id===f.id):null,tpf=f.pf||pfNew(),base={...(tpf!=='main'?{pf:tpf}:{}),id:f.id||uid(),type:f.type,date:f.date,note:(f.note||'').trim(),acct,created,mod:now,dev:prev?prev.dev:devId(),...(prev?.ext?{ext:prev.ext}:{})};
  let tx;
  if(isCash(f.type)){
    const amount=num(f.amount);if(!(amount>0))return fieldErr('f_amount','Vul een bedrag in');
    tx={...base,amount,fee};
  }else{
    if(!f.coin)return fieldErr('f_search','Kies eerst een munt');
    const coin={coinId:f.coin.id,name:f.coin.name,symbol:f.coin.symbol,image:f.coin.image},qty=num(f.qty);
    if(!(qty>0))return fieldErr('f_qty','Vul een aantal in');
    if(f.type==='receive')tx={...base,...coin,qty,price:0,fee:0,note:receiveNote(f.receiveKind,f.note)};
    else if(f.type==='transfer'){
      const feeQty=f.feeQty?num(f.feeQty):0,to=(f.to||'').trim();
      if(!(feeQty>=0)||feeQty>=qty)return fieldErr('f_feeq','Netwerkkosten zijn ongeldig');
      if(!acct||!to||acct===to)return fieldErr(!acct?'f_acct':'f_to','Vul twee verschillende brokers/wallets in');
      tx={...base,...coin,qty,feeQty,to,price:0,fee:0};
    }else{
      let price=num(f.price);if(!(price>0))return fieldErr('f_price','Vul een geldige koers in');
      // Totaal ingevuld (van het afschrift)? Dan is dat leidend: de koers niet afgerond bewaren, zodat
      // aantal × koers ± kosten weer precies het ingevulde totaal geeft (en cash op de cent klopt).
      const T=num(f.total),sg=f.type==='sell'?-1:1;
      if(f.edits.slice(0,2).includes('total')&&isFinite(T)&&(T-sg*fee)>0)price=(T-sg*fee)/qty;
      tx={...base,...coin,qty,price,fee};
      if(!validSaleFee(tx))return fieldErr('f_fee','Verkoopkosten mogen niet hoger zijn dan de bruto-verkoopopbrengst');
    }
  }
  if(f.plan&&!f.id)planMark(f.plan.id,f.plan.ym,tx.id);   // plan: deze maand is ingevoerd
  if(acct)settings.lastAcct=acct;
  const i=data.txs.findIndex(t=>t.id===tx.id);if(i>=0)data.txs[i]=tx;else data.txs.push(tx);
  saveData();closeSheet();
  if(tx.coinId){if(!prices[tx.coinId])refreshPrices();if(location.hash!=='#transacties')location.hash='#coin/'+encodeURIComponent(tx.coinId)}
  render();
  toast(f.id?'Transactie bijgewerkt':isCash(tx.type)?TYPE_L[tx.type]+' toegevoegd':'Transactie toegevoegd');
}
function deleteTx(){
  if(!confirm('Deze transactie verwijderen?'))return;
  data.txs=data.txs.filter(t=>t.id!==form.id);data.deleted.push(form.id);saveData();closeSheet();render();toast('Verwijderd');
}

// Instellingen in onderdelen (D46): op de laptop en iPad links de lijst, rechts de blokken van het gekozen onderdeel.
// Op alle schermen is één categorie zichtbaar; formulieren blijven gemonteerd. Het gekozen onderdeel staat in settings.setSec (per apparaat).
const SETSECS=[['sync','Synchronisatie','Koppeling met GitHub, andere apparaten en eerdere versies'],['view','Weergave','Thema en valuta'],['pf','Portefeuilles','Aparte portefeuilles toevoegen en wijzigen'],['sec','Beveiliging','App-vergrendeling met Face ID of passkey'],['cg','Koersdata en markt','CoinGecko-sleutel, koersarchief en marktsentiment'],['data','Gegevens','Back-up en wissen'],['about','Over de app','Versie, wijzigingen en installeren']];
const curSetSec=()=>SETSECS.some(x=>x[0]===settings.setSec)?settings.setSec:'sync';
function coreSyncStatus(){
  const info=coreRuntime?.getSyncInfo?.()||{};
  if(syncState.s==='busy')return {state:'busy',label:'Synchroniseren…'};
  if(syncState.s==='err')return {state:'err',label:'Synchronisatie mislukt'};
  if(info.enabled!==true)return {state:'off',label:'Uitgeschakeld'};
  if(info.configured!==true)return {state:'err',label:'Instellingen onvolledig'};
  if(syncState.s==='pending'||info.dirty===true)return {state:'off',label:'Lokale wijzigingen nog niet gesynchroniseerd'};
  if(syncState.s==='ok'||info.lastSyncAt)return {state:'ok',label:'Gesynchroniseerd'};
  return {state:'off',label:'Nog niet gesynchroniseerd'};
}
function setSecStatus(k){
  const g=settings.gh,ghOn=g.token&&g.repo&&g.pass;
  const dot=(st,t)=>`<span class="si-st"><span class="dot ${st}" aria-hidden="true"></span>${t}</span>`;
  if(k==='sync'){
    if(coreMode){const status=coreSyncStatus();return dot(status.state,status.label)}
    return ghOn?dot(syncState.s==='err'?'err':'ok',syncState.s==='err'?'Laatste poging mislukt':'Gekoppeld'):dot('off','Niet gekoppeld');
  }
  if(k==='view'){const t=settings.theme||'auto';return dot('off',`${t==='auto'?'Automatisch':(THEMES.find(x=>x[0]===t)||[,'Donker'])[1]} · ${({EUR:'Euro',USD:'Dollar',BTC:'Bitcoin'})[settings.unit||'EUR']}`)}
  if(k==='pf'){const n=pfList().length;return dot('off',n===1?'1 portefeuille':n+' portefeuilles')}
  if(k==='sec')return lockCfg?dot('ok','Vergrendeling aan'):dot('off','Vergrendeling uit');
  if(k==='cg')return dot(cgState.s==='err'?'err':'off',data.cfg?.cgKey?'Eigen sleutel':'Zonder sleutel');
  if(k==='data')return dot('off',data.txs.length===1?'1 transactie':data.txs.length+' transacties');
  return dot('off','v'+APP_VERSION.split(' ')[0]);
}
function setNavHTML(){const cur=curSetSec();
  return SETSECS.map(([k,t,d])=>`<li><button type="button" class="set-item" data-setsec="${k}" aria-controls="set-pane-${k}"${k===cur?' aria-current="true"':''}><span class="si-t">${t}</span>${setSecStatus(k)}<span class="si-d">${d}</span>${ICONS.back}</button></li>`).join('')}
function updSetNav(){const n=$('#setNav');if(n)keepFocus(()=>{n.innerHTML=setNavHTML()})}
function showSetSec(k){settings.setSec=k;saveSettings();
  document.querySelectorAll('.set-pane').forEach(el=>el.classList.toggle('on',el.dataset.pane===k));
  document.querySelectorAll('[data-setsec]').forEach(b=>{if(b.dataset.setsec===k)b.setAttribute('aria-current','true');else b.removeAttribute('aria-current')});
  if(!matchMedia('(min-width:1000px), (min-width:700px) and (min-height:700px)').matches){
    const pane=[...document.querySelectorAll('.set-pane')].find(el=>el.dataset.pane===k);
    pane?.scrollIntoView({block:'start'});
  }
}
function renderSettings(){
  const g=settings.gh;
  const pks=lockCfg?.pks||[];
  const cur=curSetSec(),pane=(k,html)=>`<div class="set-pane${k===cur?' on':''}" data-pane="${k}" id="set-pane-${k}">${html}</div>`;
  $('#topbar').innerHTML=setTopbarHTML();
  $('#view').innerHTML=`<div class="set-wrap" id="setView"><nav class="set-nav" aria-label="Onderdelen van Instellingen"><ul id="setNav">${setNavHTML()}</ul></nav><div class="set-panes">
  ${pane('sync',`<section class="card" aria-labelledby="st_sync"><h2 class="h3" id="st_sync">Synchronisatie via GitHub</h2>
  <p class="mt-0 hint">Je portfolio wordt versleuteld (AES-256) opgeslagen in een privé-repository, zodat je het op al je apparaten ziet. Zonder wachtwoord kan niemand het lezen, ook GitHub niet.</p>
  <form class="js-form" novalidate><div class="field"><label for="s_repo">Repository (gebruiker/naam)</label><input type="text" id="s_repo" value="${esc(g.repo)}" placeholder="geert/mijn-data" autocapitalize="off" autocorrect="off"></div>
  <div class="field"><label for="s_token">Personal access token</label><input id="s_token" name="github-token" type="password" value="${esc(g.token)}" placeholder="github_pat_…" autocomplete="current-password" spellcheck="false"></div>
  <div class="two"><div class="field"><label for="s_path">Bestand</label><input type="text" id="s_path" value="${esc(g.path)}"></div><div class="field"><label for="s_branch">Branch</label><input type="text" id="s_branch" value="${esc(g.branch)}"></div></div>
  ${pwField('s_pass','Versleutelwachtwoord',`name="sync-password" value="${esc(g.pass)}" autocomplete="${g.pass?'current-password':'new-password'}" placeholder="Zelfde op elk apparaat"`,g.pass?false:`Nieuw wachtwoord: minimaal ${PW_MIN} tekens. Koppel je een apparaat aan een bestaand bestand, dan geldt het wachtwoord dat je al hebt.`)}
  ${syncInfoHTML()}
  <button type="submit" class="btn" data-act="savesync">Opslaan en synchroniseren</button></form>
  </section>
  <section class="card" aria-labelledby="st_dev"><h2 class="h3" id="st_dev">Apparaten en versies</h2>
  ${(coreMode?settings.gh.token&&settings.gh.repo:settings.gh.token&&settings.gh.repo&&settings.gh.pass)?'<p class="mt-0 hint">Koppel een ander apparaat met '+(coreMode?'een QR-code of geheime koppelcode':'een koppelcode')+', of zet je gegevens terug naar een eerdere Core-versie.</p><button type="button" class="btn sec" data-act="pairout">Ander apparaat koppelen</button><button type="button" class="btn sec" data-act="versions">Eerdere versie terugzetten</button>':coreMode?'<p class="mt-0 hint">Activeer synchronisatie om een ander apparaat te koppelen. Een bestaande lokale kluis wordt niet vervangen door een koppelcode.</p>':'<p class="mt-0 hint">Heb je de synchronisatie al op een ander apparaat ingesteld? Maak daar een koppelcode en vul die hier in.</p><button type="button" class="btn sec" data-act="pairopen">Koppelcode invoeren</button>'}
  </section><section class="card" aria-labelledby="st_alertupgrade"><h2 class="h3" id="st_alertupgrade">Uitgebreide alerts</h2>${extendedAlertsEnabled()?'<p class="hint">Geactiveerd voor deze administratie (gegevensversie 2).</p>':'<p class="hint">Werk eerst alle apparaten en browser-/PWA-installaties bij. De gewone app-update verandert de gegevensversie niet. Na activering kunnen oudere versies niet meer synchroniseren. De app kan niet automatisch vaststellen of elk apparaat is bijgewerkt.</p><button type="button" class="btn sec" data-act="activatealerts">Uitgebreide alerts activeren</button>'}</section>`)}
  ${pane('view',`<section class="card" aria-labelledby="st_view"><h2 class="h3" id="st_view">Thema</h2>
  <fieldset class="seg theme-seg"><legend class="sr-only">Thema</legend>${[['auto','Automatisch','linear-gradient(135deg,#f4f6f9 50%,#101722 50%)'],...THEMES.map(([v,l,bg,ac])=>[v,l,`linear-gradient(135deg,${bg} 55%,${ac} 55%)`])].map(([v,l,sw])=>`<button type="button" data-theme="${v}" class="${(settings.theme||'auto')===v?'on all':'all'}"><span class="theme-sw" style="background:${sw}" aria-hidden="true"></span>${l}</button>`).join('')}</fieldset>
  <div id="themeAuto" class="two"${(settings.theme||'auto')==='auto'?'':' hidden'}>
    <div class="field"><label for="s_themeD">Als je apparaat donker staat</label><select id="s_themeD">${THEMES.filter(x=>!x[4]).map(([v,l])=>`<option value="${v}"${(settings.themeD||'dark')===v?' selected':''}>${l}</option>`).join('')}</select></div>
    <div class="field"><label for="s_themeL">Als je apparaat licht staat</label><select id="s_themeL">${THEMES.filter(x=>x[4]).map(([v,l])=>`<option value="${v}"${(settings.themeL||'light')===v?' selected':''}>${l}</option>`).join('')}</select></div>
  </div>
  <p class="mt-0 hint">Het thema geldt alleen voor dit apparaat.</p>
  </section>
  <section class="card" aria-labelledby="st_unit"><h2 class="h3" id="st_unit">Bedragen tonen in</h2>
  <fieldset class="seg"><legend class="sr-only">Bedragen tonen in</legend>${[['EUR','Euro €'],['USD','Dollar $'],['BTC','Bitcoin ₿']].map(([v,l])=>`<button type="button" data-unit="${v}" class="${(settings.unit||'EUR')===v?'on all':'all'}">${l}</button>`).join('')}</fieldset>
  <p class="mt-0 hint">Geldt voor Overzicht, munten en Transacties. Dollar: omgerekend tegen de koers van nu. Bitcoin: aankopen, verkopen en stortingen tegen de bitcoinkoers van dat moment, dus je winst in bitcoin laat zien of je beter deed dan bitcoin aanhouden. Formulieren, Analyse en het jaaroverzicht blijven in euro.${settings.unit&&settings.unit!=='EUR'&&fx.ts?` Koers bijgewerkt ${fmtTs(fx.ts)}.`:''}</p>
  </section>
  <section class="card" aria-labelledby="st_density"><h2 class="h3" id="st_density">Weergavedichtheid</h2>
  <div class="field"><label for="s_density">Hoeveel informatie tegelijk tonen</label><select id="s_density">${[['auto','Automatisch'],['calm','Rustig'],['full','Uitgebreid']].map(([v,l])=>`<option value="${v}"${(settings.density||'auto')===v?' selected':''}>${l}</option>`).join('')}</select></div>
  <p class="hint">Automatisch: rustig op een smal scherm, uitgebreid op een breed scherm. Rustig geeft meer ruimte aan de belangrijkste informatie. Geldt alleen voor dit apparaat.</p>
  </section>
  <section class="card" aria-labelledby="st_home"><h2 class="h3" id="st_home">Overzicht</h2>
  <p class="mt-0 hint">Zet blokken op het Overzicht aan of uit en kies de volgorde. Geldt alleen voor dit apparaat.</p>
  <button type="button" class="btn sec" data-act="homeblocks">Overzicht indelen</button>
  </section>`)}
  ${pane('pf',pfSettingsHTML())}
  ${pane('sec',`<section class="card" aria-labelledby="st_sec"><h2 class="h3" id="st_sec">Beveiliging</h2>
  ${coreMode?`<p class="mt-0 hint">De PWA-Core-kluis is altijd versleuteld. Beheer hier de toegang tot deze kluis op dit apparaat.</p>
  ${pkSupported()?'<button type="button" class="btn sec" data-act="corepasskey">Bestaande passkey koppelen</button><button type="button" class="btn sec" data-act="corepasskeynew">Nieuwe passkey maken</button>':'<p class="hint">Passkeys met PRF worden niet door deze browser ondersteund.</p>'}
  <p class="hint">Een bestaande passkey kan opnieuw worden gekoppeld na herinstallatie. Een nieuwe passkey maakt een aparte credential voor deze app.</p>
  <button type="button" class="btn sec" data-act="corechpw">Core-wachtwoord wijzigen</button>
  ${coreRuntime?.isLegacyMigrationVerified?.()?'<p class="hint">De oude, onversleutelde gegevens blijven als herstelkopie op dit apparaat staan. Na controle kun je deze afzonderlijk opruimen.</p><button type="button" class="btn danger" data-act="corecleanup">Oude lokale opslag opruimen</button>':''}
    ${coreRuntime?.isLegacyMigrationVerified?.()?`
  <h3 class="h3">Opslagbeheer</h3>
  <p class="hint">Archiveer de oude versleutelde kluis en grafiekcache op GitHub om deze later veilig lokaal te kunnen verwijderen.</p>
  <button type="button" class="btn sec" data-act="corearchive">Opslagbeheer openen</button>`:''}
  <button type="button" class="btn danger" data-act="corelock">Kluis nu vergrendelen</button>`
  :lockCfg?`
  ${pks.length?`<div class="pk-list">${pks.map(k=>`<div class="pk-row">${ICONS.key}<div><b>${esc(k.name)}</b><div class="note-sm label">toegevoegd ${new Date(k.created).toLocaleDateString('nl-NL',{day:'numeric',month:'short',year:'numeric'})}</div></div><button type="button" data-act="rmpk" data-id="${esc(k.id)}">Verwijder</button></div>`).join('')}</div>`:'<p class="mt-0 hint">Nog geen passkey op dit apparaat; ontgrendelen gaat nu alleen met je herstelwachtwoord.</p>'}
  ${pkSupported()?'<button type="button" class="btn sec" data-act="usepk">Bestaande passkey gebruiken</button><button type="button" class="btn sec" data-act="addpk">Nieuwe passkey maken</button><p class="hint">Heb je de app opnieuw geïnstalleerd? Kies dan Bestaande passkey: je passkey staat nog in je wachtwoordbeheer.</p>':'<p class="hint">Passkeys werken alleen als de app via https draait (GitHub Pages).</p>'}
  <div class="mt-12 field"><label for="s_auto">Automatisch vergrendelen na</label><select id="s_auto">${[[0,'Direct bij verlaten'],[1,'1 minuut'],[5,'5 minuten'],[15,'15 minuten'],[60,'1 uur'],[-1,'Nooit (alleen bij herstarten)']].map(([v,l])=>`<option value="${v}"${(lockCfg.autoLock??5)===v?' selected':''}>${l}</option>`).join('')}</select></div>
  <div class="two"><button type="button" class="btn sec" data-act="chpw">Wachtwoord wijzigen</button><button type="button" class="btn sec" data-act="lockoff">Uitschakelen</button></div>`
  :`<p class="mt-0 hint">Vergrendel de app met een passkey (Face ID, Touch ID of Windows Hello). Je gegevens op dit apparaat worden dan versleuteld opgeslagen.</p><button type="button" class="btn sec" data-act="lockon">App-vergrendeling instellen</button>`}
  </section>`)}
  ${pane('cg',`<section class="card" aria-labelledby="st_cg"><h2 class="h3" id="st_cg">Koersdata</h2>
  <p class="mt-0 hint">Koersen laatst bijgewerkt: <b>${lastCgTs()?fmtTs(lastCgTs()):'nog niet'}</b>${cgState.s==='err'?` (laatste poging mislukt: ${esc(cgState.msg)})`:''}</p>
  <p class="mt-0 hint">Zonder sleutel deel je de limiet van CoinGecko met iedereen die geen sleutel heeft. Met een gratis <i>Demo</i>-sleutel krijg je een eigen, hogere limiet. Wordt via GitHub-sync naar je andere apparaten gekopieerd. Aanvragen via <a href="https://www.coingecko.com/en/api/pricing" target="_blank" rel="noopener noreferrer">coingecko.com/en/api</a> → Demo (gratis account).</p>
  <p class="hint">Eigen koersarchief: ${(()=>{let n=0,mn=Infinity;for(const id in data.hist||{})for(const d in data.hist[id]){n++;mn=Math.min(mn,data.hist[id][d][0])}return n?`${n} dagkoersen, vanaf ${new Date(mn).toLocaleDateString('nl-NL',{day:'numeric',month:'short',year:'numeric'})}`:'wordt opgebouwd'})()}. Dagkoersen worden voorgoed bewaard, zodat 'Max' na verloop van tijd verder dan een jaar terug reikt.</p>
  <form class="js-form" novalidate><div class="field"><label for="s_cg">CoinGecko Demo API-sleutel (optioneel)</label><input id="s_cg" name="coingecko-key" type="password" value="${esc(data.cfg?.cgKey||'')}" placeholder="CG-…" autocomplete="current-password" spellcheck="false"></div>
  <button type="submit" class="btn sec" data-act="savecg">Sleutel opslaan en testen</button></form>
  <button type="button" class="btn sec" data-act="refresh">Koersen nu verversen</button>
  </section>
  <section class="card" aria-labelledby="st_fng"><h2 class="h3" id="st_fng">Marktsentiment</h2>
  <label class="chk"><input type="checkbox" id="s_fng"${fngOn()?' checked':''}><span>Marktsentiment tonen op het Overzicht</span></label>
  <p class="mt-0 hint">De angst- en hebzuchtmeter komt van alternative.me. Staat dit uit, dan maakt de app geen verbinding met die dienst. Geldt alleen voor dit apparaat.</p>
  </section>`)}
  ${pane('data',`<section class="card" aria-labelledby="st_bak"><h2 class="h3" id="st_bak">Back-up</h2>
  <p class="mt-0 hint">Een back-up is een bestand met al je gegevens (niet versleuteld). Bewaar het op een veilige plek.${settings.lastExport?` Laatste back-up: <b>${fmtTs(settings.lastExport)}</b>.`:''}</p>
  <p class="hint">Let op: de JSON-back-up is onversleuteld en bevat persoonlijke financiële gegevens. Bewaar deze veilig.</p><div class="two"><button type="button" class="btn sec" data-act="export">Exporteren</button><button type="button" class="btn sec" data-act="import">Importeren</button></div>
  <input type="file" id="s_file" accept="application/json,.json" hidden>
  </section>
  <section class="card" aria-labelledby="st_danger"><h2 class="h3" id="st_danger">Gevarenzone</h2>
  <button type="button" class="btn danger" data-act="wipe">Alle transacties wissen</button></section>`)}
  ${pane('about',`<section class="card" aria-labelledby="st_about"><h2 class="h3" id="st_about">Over de app</h2>
  <dl class="kv about-kv"><div><dt>Versie</dt><dd>${esc(APP_VERSION)}</dd></div>${coreMode?(()=>{const info=coreRuntime?.getInfo?.()||{};const version=info.coreVersion||'onbekend';const commit=info.coreCommit||'';return `<div><dt>PWA-Core</dt><dd><a href="https://github.com/Gertjun/PWA-Core/releases/tag/v${encodeURIComponent(version)}" target="_blank" rel="noopener noreferrer">v${esc(version)}</a>${commit?` · ${esc(commit.slice(0,7))}`:''}</dd></div>`})():''}<div><dt>Transacties</dt><dd>${data.txs.length}</dd></div><div><dt>Koersdata</dt><dd>CoinGecko</dd></div><div><dt>Marktsentiment</dt><dd>alternative.me</dd></div></dl>
  <p class="hint">Wat er per versie veranderd is, staat in de <a href="https://github.com/Gertjun/Cryptotracker/blob/main/CHANGELOG.md" target="_blank" rel="noopener noreferrer">lijst met wijzigingen</a>.</p>
  </section>
  <section class="card" aria-labelledby="st_inst"><h2 class="h3" id="st_inst">Installeren</h2>
  <p class="mt-0 hint"><b>iPhone en iPad:</b> open de app in Safari, tik op het deelmenu en kies <i>Zet op beginscherm</i>.</p>
  <p class="hint"><b>Laptop:</b> klik in Chrome of Edge op het installeericoon rechts in de adresbalk.</p>
  <p class="hint">Elk apparaat heeft zijn eigen opslag. Gebruik Synchronisatie of een koppelcode om je gegevens op een nieuw apparaat te krijgen.</p>
  </section>`)}
  </div></div>`;
  $('#s_file').onchange=importFile;
  $('#s_density').onchange=()=>{settings.density=$('#s_density').value;homeMarketOverride=null;applyDensity();saveSettings()};
  for(const k of ['themeD','themeL']){const el=$('#s_'+k);if(el)el.onchange=()=>{settings[k]=el.value;saveSettings();applyTheme()}}
  const sf=$('#s_fng');if(sf)sf.onchange=()=>{settings.fng=sf.checked;saveSettings();if(sf.checked)refreshFng()};
  const sa=$('#s_auto');if(sa)sa.onchange=()=>{lockCfg.autoLock=+sa.value;saveLock()};
  if(coreMode){
    const path=$('#s_path');if(path){path.value='crypto-portfolio.pwa-core-v1.json';path.readOnly=true;path.closest('.field').hidden=true}
    const oldPass=$('#s_pass');if(oldPass)oldPass.closest('.field').hidden=true;
    // De Core-specifieke beveiligings- en versiebediening staat al in de pane-rendering hierboven.
    // Laat die inhoud intact: een tweede innerHTML-render zou wachtwoordbeheer en nieuwe passkeys verwijderen.
  }
}
function syncInfoHTML(){if(coreMode){const info=coreRuntime?.getSyncInfo?.()||{},status=coreSyncStatus();return `<p class="hint" id="setSync">Status: <b>${esc(status.label)}</b><br>Core-bestand: <b>crypto-portfolio.pwa-core-v1.json</b>. Je GitHub-token en apparaatinstellingen staan versleuteld in de lokale Core-kluis. Het oude synchronisatiebestand blijft apart en wordt niet gewijzigd.${info.lastSyncAt?`<br>Laatste geslaagde synchronisatie: <b>${esc(fmtTs(info.lastSyncAt))}</b>`:''}${syncState.s==='err'?'<br><span class="danger">Laatste fout: '+esc(syncState.msg)+'</span>':''}</p>`;} return `<p class="hint" id="setSync">Laatste synchronisatie: <b>${settings.lastGh?fmtTs(settings.lastGh):'nog niet'}</b>${syncState.s==='err'?' (laatste poging mislukt)':''}<br>Token: fine-grained, alleen deze repo, recht <i>Contents: Read and write</i>. ${syncState.s==='err'? `<br><span class="danger">Laatste fout: ${esc(syncState.msg)}</span>`:''}<br>${lockCfg?'Je GitHub-token en versleutelwachtwoord staan lokaal versleuteld opgeslagen.':'Zonder app-vergrendeling staan je GitHub-token en versleutelwachtwoord onversleuteld in de browseropslag. Zet app-vergrendeling aan om ze lokaal te versleutelen.'}</p>`}
// Instellingen is een eigen scherm (#instellingen). openSettings() opent of ververst het; formulieren zijn gewoon in beeld.
let setFrom='';
function openSettings(){
  closeSheet();lastView=null;
  if(location.hash!=='#instellingen'){setFrom=location.hash;history.pushState(null,'','#instellingen');closeZoom();render();window.scrollTo(0,0)}
  else render();
}
function setTopbarHTML(){return topbarHTML(null,'Instellingen',true)}
// Exports are intentionally plaintext. Confirm at the user action boundary.
function confirmPlainExport(format){
  return confirm(format+' bevat persoonlijke financiële gegevens en is buiten de app niet door de versleutelde PWA-Core-kluis beschermd. Bewaar het bestand op een veilige plek en deel het alleen met wie je vertrouwt. Doorgaan met exporteren?');
}
function exportData(){
  settings.lastExport=Date.now();saveSettings();
  const blob=new Blob([JSON.stringify({app:'crypto-portfolio',exported:new Date().toISOString(),...data},null,2)],{type:'application/json'});
  download('crypto-portfolio-'+new Date().toISOString().slice(0,10)+'.json',blob,'application/json');
}
// Gebruik een expliciete import-allowlist; TYPE_L is presentatiedata en mag
// nooit de beveiligingsgrens voor geïmporteerde transacties bepalen.
function isValidBackupDate(value){return globalThis.CptFinancialValidation.isValidBackupDate(value)}
function backupTransactionError(value){return globalThis.CptFinancialValidation.backupTransactionError(value)}
function isValidBackupTransaction(value){return globalThis.CptFinancialValidation.isValidBackupTransaction(value)}
function validConfigClocks(value){return globalThis.CptFinancialValidation.validConfigClocks(value)}
function backupValidationError(value){return globalThis.CptFinancialValidation.backupValidationError(value)}
async function importFile(e){
  const file=e.target.files[0];if(!file)return;
  try{const j=JSON.parse(await file.text()),err=backupValidationError(j);if(err){toast(err==='bestand'?'Ongeldig back-upbestand':'Ongeldig back-upbestand: '+err);return}
    if(isTooNew(j)){toast('Deze back-up is gemaakt met een nieuwere versie van de app. Vernieuw de app eerst.');return}
    if(j.v===2&&!extendedAlertsEnabled()&&!confirm('Deze back-up gebruikt gegevensversie 2. Werk alle apparaten eerst bij. Doorgaan met importeren en activeren?'))return;
    data=merge(data,{v:j.v||1,txs:j.txs,deleted:j.deleted||[],cfg:j.cfg,hist:j.hist,watch:j.watch,alerts:j.alerts,goals:j.goals,plans:j.plans,portfolios:j.portfolios,allocs:j.allocs});saveData();closeSheet();refreshPrices();render();toast(j.txs.length+' transacties geïmporteerd');
  }catch(err){toast('Ongeldig back-upbestand')}
}

/* ---------- versleuteling + GitHub-sync ---------- */
const enc=new TextEncoder(),dec=new TextDecoder();
const bufToB64=b=>{let s='';new Uint8Array(b).forEach(x=>s+=String.fromCharCode(x));return btoa(s)};
const b64ToBuf=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
/* ---------- gedeelde PWA-Core apparaatkoppeling ---------- */
const PAIR_CONTEXT='cpt', PAIR_USED_KEY='cpt:pairing:used', CORE_SYNC_PATH='crypto-portfolio.pwa-core-v1.json';
async function makePairCode(pin){
  const pair=await import('./js/core/pair.js'),g=settings.gh,parts=String(g.repo||'').split('/').filter(Boolean);
  if(parts.length!==2)throw new Error('De GitHub-repository moet als eigenaar/repository zijn ingevuld.');
  const syncConfig={owner:parts[0],repo:parts[1],branch:g.branch||'main',path:coreMode?CORE_SYNC_PATH:(g.path||'crypto-portfolio.enc.json'),token:g.token};
  return (await pair.createPairingCode({syncConfig,pin,context:PAIR_CONTEXT,transport:'text'})).payload;
}
async function readPairCode(code,pin,now=Date.now()){
  const pair=await import('./js/core/pair.js');
  return pair.openPairingCode({payload:code,pin,context:PAIR_CONTEXT,now,transport:'text'});
}
async function openPairOut(){
  if(coreMode)return coreRuntime.openPairOut();
  const pair=await import('./js/core/pair.js'),pin=pair.newPin();
  openSheet('<h2 class="h3">Ander apparaat koppelen</h2><p class="mt-0 hint">Koppelcode maken…</p>');
  const code=await makePairCode(pin);
  openSheet('<h2 class="h3">Ander apparaat koppelen</h2>'+
  '<ol class="pair-steps hint"><li>Kopieer de koppelcode en stuur deze naar je andere apparaat.</li>'+
  '<li>Open daar de app en kies <b>Instellingen › Synchronisatie › Koppelcode invoeren</b>.</li>'+
  '<li>Toon daarna de pincode en deel deze via een ander kanaal.</li></ol>'+
  '<div id="pair-code-panel"><div class="field"><label for="pair_out">Koppelcode</label><textarea id="pair_out" rows="4" readonly spellcheck="false" class="pair-code">'+esc(code)+'</textarea></div>'+
  '<button type="button" class="btn sec" data-act="paircopy">Koppelcode kopiëren</button>'+
  '<button type="button" class="btn" data-act="pairpin">Pincode tonen (koppelcode verbergen)</button></div>'+
  '<div id="pair-pin-panel" hidden><p class="pair-pin-l label">Pincode</p><p class="pair-pin m" aria-label="Pincode '+pin.split('').join(' ')+'">'+pin+'</p>'+
  '<p class="hint">De koppelcode is verborgen. Deel deze pincode via een ander kanaal dan de koppelcode.</p>'+
  '<button type="button" class="btn sec" data-act="pairpincopy">Pincode kopiëren</button>'+
  '<button type="button" class="btn" data-act="paircode">Terug naar koppelcode</button></div>'+
  '<p class="hint">De code bevat uitsluitend je GitHub Sync-instellingen en verloopt na drie minuten. Je kluiswachtwoord en CoinGecko-sleutel worden niet overgedragen. Vul het kluiswachtwoord op het nieuwe apparaat zelf in; de gegevens worden daarna via GitHub opgehaald.</p>'+
  '<button type="button" class="btn" data-act="settings">Klaar</button>');
}
function openPairIn(){
  if(coreMode){toast('Op dit apparaat bestaat al een kluis. Koppelen kan vanaf het startscherm van een nieuw apparaat.');return}
  openSheet(`<h2 class="h3">Koppelcode invoeren</h2><p class="mt-0 hint">Op je andere apparaat vind je de code bij <b>Instellingen › Synchronisatie › Ander apparaat koppelen</b>.</p>
  <form class="js-form" novalidate><div class="field"><label for="pair_in">Koppelcode</label><textarea id="pair_in" rows="4" spellcheck="false" autocapitalize="off" autocorrect="off" class="pair-code" placeholder="PWA-CORE-PAIR-2:…"></textarea></div>
  <div class="field"><label for="pair_pin">Pincode</label><input type="text" id="pair_pin" autocapitalize="characters" autocomplete="one-time-code" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX" maxlength="19"></div>
  ${coreMode?'': '<div class="field"><label for="pair_pass">Wachtwoord van je kluis</label><input type="password" id="pair_pass" autocomplete="current-password" required></div>'}
  <button type="submit" class="btn" data-act="pairin">Koppelen en synchroniseren</button></form>`);
  $('#pair_in').focus();
}
async function doPairIn(btn){
  const code=$('#pair_in').value,pin=$('#pair_pin').value,pass=coreMode?'':($('#pair_pass')?.value||'');
  if(!code.trim())return fieldErr('pair_in','Plak de koppelcode');
  if(!coreMode&&!pass)return fieldErr('pair_pass','Vul het wachtwoord van je kluis in.');
  btn.disabled=true;
  try{
    const pair=await import('./js/core/pair.js'),opened=await readPairCode(code,pin),g=opened.syncConfig;
    if(coreMode&&g.path!==CORE_SYNC_PATH)throw new Error('Deze koppelcode verwijst niet naar het PWA-Core-synchronisatiebestand van Cryptotracker.');
    if(coreMode)await coreRuntime.updateGitHub({owner:g.owner,repo:g.repo,token:g.token,branch:g.branch});
    settings.gh={...settings.gh,repo:g.owner+'/'+g.repo,token:g.token,path:g.path,branch:g.branch,pass};saveSettings();
    closeSheet();render();toast('Koppeling gecontroleerd, gegevens ophalen…');
    if(!coreMode)await syncNow(false);
    pair.markPairingUsed(localStorage,opened.pairingId,{storageKey:PAIR_USED_KEY});refreshPrices();
    if(!lockCfg&&pkSupported())openSheet(`<h2 class="h3">Ook Face ID gebruiken?</h2><p class="mt-0 hint">Dit apparaat is gekoppeld. Wil je de app op dit apparaat vergrendelen met Face ID, Touch ID of Windows Hello? Je gegevens op dit apparaat worden dan versleuteld opgeslagen. Je kunt dit ook later doen in Instellingen › Beveiliging.</p><button type="button" class="btn" data-act="lockon">App-vergrendeling instellen</button><button type="button" class="btn sec" data-act="closesheet">Later</button>`);
  }catch(e){btn.disabled=false;fieldErr(/pincode/i.test(e.message)?'pair_pin':'pair_in',e.message)}
}
// PBKDF2-rondes (D56): nieuw versleuteld 600.000, zoals in de andere apps. Het aantal staat als 'it' in het versleutelde object;
// zonder 'it' is het van vóór 4.0.0 en dus 250.000. Zo blijven oude bestanden, back-ups, koppelcodes en de vergrendeling werken.
const KDF_IT=600000,KDF_IT_OLD=250000;
const KDF_ALLOWED=new Set([KDF_IT_OLD,KDF_IT]);
function kdfRounds(it){const n=it??KDF_IT_OLD;if(!Number.isSafeInteger(n)||!KDF_ALLOWED.has(n))throw new Error('Dit versleutelde bestand gebruikt onbekende sleutelinstellingen. Werk de app bij of controleer het bestand.');return n}
async function deriveKey(pass,salt,it=KDF_IT_OLD){const rounds=kdfRounds(it),base=await crypto.subtle.importKey('raw',enc.encode(pass),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:rounds,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function encryptObj(obj,pass){const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));const key=await deriveKey(pass,salt,KDF_IT);const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,enc.encode(JSON.stringify(obj)));return{v:1,alg:'AES-GCM/PBKDF2-SHA256',it:KDF_IT,salt:bufToB64(salt),iv:bufToB64(iv),ct:bufToB64(ct)}}
async function decryptObj(o,pass){const rounds=kdfRounds(o?.it??KDF_IT_OLD),key=await deriveKey(pass,b64ToBuf(o.salt),rounds);try{const pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:b64ToBuf(o.iv)},key,b64ToBuf(o.ct));return JSON.parse(dec.decode(pt))}catch(e){throw new Error('Versleutelwachtwoord klopt niet')}}
const utf8ToB64=s=>bufToB64(enc.encode(s));
const b64ToUtf8=s=>dec.decode(b64ToBuf(s.replace(/\s/g,'')));
function merge(a,b){
  invalidateEstPts();
  const deleted=[...new Set([...(a.deleted||[]),...(b.deleted||[])])],del=new Set(deleted),m=new Map();
  for(const t of [...(a.txs||[]),...(b.txs||[])]){if(del.has(t.id))continue;const e=m.get(t.id);m.set(t.id,e?preferMergeRecord(t,e):t)}
  const cfg=mergeConfig(a.cfg||{mod:0},b.cfg||{mod:0});
  const hist={};   // koersarchief: alle dagen van beide kanten samenvoegen
  for(const src of [a.hist,b.hist])if(src)for(const id in src){const h=hist[id]||(hist[id]={});
    for(const d in src[id]){const p=preferHistoryPoint(src[id][d],h[d]);if(p)h[d]=p}}
  return{...a,...b,v:Math.max(a.v||0,b.v||0),txs:[...m.values()],deleted,updated:Math.max(a.updated||0,b.updated||0),adminUpdated:Math.max(administrativeTimestamp(a),administrativeTimestamp(b)),...(cfg.mod?{cfg}:{}),hist,watch:mergeList(a.watch,b.watch),alerts:mergeList(a.alerts,b.alerts),goals:mergeList(a.goals,b.goals),plans:mergeList(a.plans,b.plans),portfolios:mergeList(a.portfolios,b.portfolios),allocs:mergeList(a.allocs,b.allocs)};
}
const sig=d=>JSON.stringify([[...d.txs].sort((x,y)=>x.id<y.id?-1:1).map(t=>[t.id,t.mod]),[...(d.deleted||[])].sort(),canonicalValue(d.cfg||{}),[...(d.watch||[]),...(d.alerts||[]),...(d.goals||[]),...(d.plans||[]),...(d.portfolios||[]),...(d.allocs||[])].map(x=>x.id+':'+x.mod).sort().join(),Object.keys(d.hist||{}).sort().map(id=>[id,Object.keys(d.hist[id]||{}).sort().map(day=>[day,d.hist[id][day]])])] );
// 20 s wachten, zodat meerdere wijzigingen samen één versie op GitHub worden; bij het verlaten van de app direct (flushSync).
// Een kort versleutelwachtwoord mag alleen als er op GitHub al een bestand is (dan is het het bestaande wachtwoord).
async function saveSyncForm(btn){
  const g={...settings.gh,repo:$('#s_repo').value.trim(),token:$('#s_token').value.trim(),path:$('#s_path').value.trim()||'crypto-portfolio.enc.json',branch:$('#s_branch').value.trim()||'main',pass:$('#s_pass').value};
  if(coreMode){
    const parts=g.repo.split('/').filter(Boolean);
    if(parts.length!==2)return fieldErr('s_repo','Vul eigenaar/repository in, bijvoorbeeld Gertjun/SyncData.');
    if(!g.token)return fieldErr('s_token','Vul een GitHub-token in.');
    try{await coreRuntime.updateGitHub({owner:parts[0],repo:parts[1],token:g.token,branch:g.branch});settings.gh={...g,path:'crypto-portfolio.pwa-core-v1.json',pass:''};saveSettings();openSettings()}
    catch(e){fieldErr('s_token',e.message||'Core-instellingen opslaan mislukt')}
    return;
  }
  if(g.pass&&g.pass!==settings.gh.pass&&g.pass.length<PW_MIN&&g.repo&&g.token){
    btn.disabled=true;let exists=null;
    try{const r=await fetchT(`https://api.github.com/repos/${g.repo}/contents/${g.path.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(g.branch)}`,{headers:{Authorization:'Bearer '+g.token,Accept:'application/vnd.github.object'},cache:'no-store'});
      exists=r.ok?true:r.status===404?false:null}catch(e){}
    btn.disabled=false;
    if(exists===false)return fieldErr('s_pass',`Kies een wachtwoord van minimaal ${PW_MIN} tekens, bijvoorbeeld een zin van een paar woorden. Het bestand op GitHub is alleen zo veilig als dit wachtwoord.`);
    if(exists===null)return fieldErr('s_pass','Kon niet controleren of er al een bestand op GitHub staat. Controleer repository, token en internet, of kies een wachtwoord van minimaal '+PW_MIN+' tekens.')}
  settings.gh=g;saveSettings();openSettings();
  if(g.repo&&g.token&&g.pass)syncNow(false);else toast('Sync uitgeschakeld')}
function scheduleSync(){clearTimeout(syncTimer);syncTimer=setTimeout(()=>{syncTimer=null;syncNow(true)},20000)}
function flushSync(){if(!syncTimer)return;clearTimeout(syncTimer);syncTimer=null;syncNow(true)}
function setSync(s,msg=''){syncState={s,msg};updBadges()}
let syncing=false,syncAgain=false;
/* ---------- eerdere versie terugzetten (GitHub-geschiedenis) ---------- */
// Elke synchronisatie maakt een commit. Die versies kun je bekijken en terugzetten.
function ghCtx(){const g=settings.gh;return {g,api:`https://api.github.com/repos/${g.repo.trim()}`,path:g.path.split('/').map(encodeURIComponent).join('/'),
  h:{Authorization:'Bearer '+g.token.trim(),Accept:'application/vnd.github.object'}}}
async function ghFileAt(ref){   // versleuteld bestand zoals het was in commit/branch 'ref'
  const {api,path,h}=ghCtx(),url=`${api}/contents/${path}?ref=${encodeURIComponent(ref)}`;
  const r=await fetchT(url,{headers:h,cache:'no-store'});if(!r.ok)throw new Error('GitHub gaf fout '+r.status);
  const j=await r.json();if(j.content&&j.encoding==='base64')return b64ToUtf8(j.content);
  const rr=await fetchT(url,{headers:{...h,Accept:'application/vnd.github.raw'},cache:'no-store'});if(!rr.ok)throw new Error('GitHub gaf fout '+rr.status);return rr.text()}
let verList=null,verPick=null;
async function openVersions(){
  if(coreMode){
    verList=null;verPick=null;openSheet(`<h2 class="h3">Core-versiegeschiedenis</h2><p class="mt-0 hint" id="verMsg">Versies ophalen…</p><div id="verOut"></div>`);
    try{verList=await coreRuntime.listVersions();renderVersions()}
    catch(e){if($('#verMsg'))$('#verMsg').textContent=e.message||'Versies ophalen mislukt'}
    return;
  }
  const g=settings.gh;if(!g.token||!g.repo||!g.pass)return toast('Zet eerst GitHub-synchronisatie aan');
  verList=null;verPick=null;openSheet(`<h2 class="h3">Eerdere versie terugzetten</h2><p class="mt-0 hint" id="verMsg">Versies ophalen…</p><div id="verOut"></div>`);
  try{if(!navigator.onLine)throw new Error('Geen internetverbinding');
    await syncNow(true);   // eerst de huidige stand opslaan, zodat ook die een versie is (en je terug kunt)
    const {api,path,h}=ghCtx(),r=await fetchT(`${api}/commits?path=${path}&sha=${encodeURIComponent(g.branch)}&per_page=40`,{headers:{...h,Accept:'application/vnd.github+json'},cache:'no-store'});
    if(!r.ok)throw new Error(r.status===401?'Token ongeldig of verlopen':'GitHub gaf fout '+r.status);
    verList=(await r.json()).map(c=>({sha:c.sha,ts:Date.parse(c.commit?.committer?.date||c.commit?.author?.date)})).filter(v=>v.sha&&isFinite(v.ts));
    renderVersions()}
  catch(e){if($('#verMsg'))$('#verMsg').textContent=e.message||'Versies ophalen mislukt'}}
function renderVersions(){
  const out=$('#verOut');if(!out||!verList)return;
  $('#verMsg').innerHTML=verList.length?`Elke synchronisatie bewaart een versie op GitHub. Kies er een om te bekijken. De bovenste is de huidige stand. <span class="label">(laatste ${verList.length})</span>`:'Nog geen eerdere versies gevonden.';
  out.innerHTML=`<ul class="list ver-list">${verList.map((v,i)=>`<li class="row"><button type="button" class="rowlink grow" data-act="verpick" data-sha="${esc(v.sha)}">${tm(v.ts,new Date(v.ts).toLocaleString('nl-NL',{weekday:'short',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}),true)}${i===0?' <span class="label">· huidige stand</span>':''}</button><span class="label" aria-hidden="true">›</span></li>`).join('')}</ul>`}
async function pickCoreVersion(sha){
  const v=verList?.find(x=>x.sha===sha);if(!v)return;
  openSheet(`<h2 class="h3">Core-versie van ${new Date(v.ts).toLocaleString('nl-NL',{day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'})}</h2><p class="mt-0 hint" id="verMsg">Versie ophalen en ontsleutelen…</p><div id="verOut"></div>`);
  try{
    const snap=await coreRuntime.previewVersion(sha);verPick={sha,ts:v.ts,snap};
    const oldTx=(snap.txs||[]).filter(t=>!(snap.deleted||[]).includes(t.id));
    const currentTx=(data.txs||[]).filter(t=>!(data.deleted||[]).includes(t.id));
    const oldLast=oldTx.map(t=>t.date).sort().pop();
    const newIds=new Set(currentTx.map(t=>t.id)),oldIds=new Set(oldTx.map(t=>t.id));
    const added=currentTx.filter(t=>!oldIds.has(t.id)).length,gone=oldTx.filter(t=>!newIds.has(t.id)).length;
    $('#verMsg').textContent='';
    $('#verOut').innerHTML=`<div class="kv card-alt card">
      <div><span class="label">Transacties in deze versie</span><b class="m">${oldTx.length}</b></div>
      <div><span class="label">Nu</span><b class="m">${currentTx.length}</b></div>
      <div><span class="label">Sindsdien toegevoegd</span><b class="m">${added}</b></div>
      <div><span class="label">Sindsdien verwijderd</span><b class="m">${gone}</b></div>
      <div><span class="label">Laatste transactie in deze versie</span><b>${oldLast?esc(fmtDate(oldLast)):'–'}</b></div></div>
      <p class="hint">Terugzetten vervangt de Core-kluisinhoud door deze versie en synchroniseert de teruggezette stand naar GitHub. De Core-kluis bewaart de verwijdergeschiedenis waar mogelijk. Vul het wachtwoord in waarmee deze versie is versleuteld. Als de datasleutel afwijkt, moet je de passkey op dit apparaat opnieuw koppelen.</p>
      <div class="field"><label for="core-ver-password">Wachtwoord van deze versie</label><input id="core-ver-password" type="password" autocomplete="current-password"></div>
      <button type="button" class="btn danger" data-act="verrestore">Deze Core-versie terugzetten</button>
      <button type="button" class="btn sec" data-act="versions">Terug naar de lijst</button>`;
  }catch(e){$('#verMsg').textContent=e.message||'Versie ophalen mislukt'}
}
const verSummary=d=>{const tx=(d.txs||[]).filter(t=>!(d.deleted||[]).includes(t.id)),last=tx.map(t=>t.date).sort().pop();return {n:tx.length,last}};
async function pickVersion(sha){
  if(coreMode)return pickCoreVersion(sha);
  const v=verList?.find(x=>x.sha===sha);if(!v)return;
  openSheet(`<h2 class="h3">Versie van ${new Date(v.ts).toLocaleString('nl-NL',{day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'})}</h2><p class="mt-0 hint" id="verMsg">Versie ophalen en ontsleutelen…</p><div id="verOut"></div>`);
  try{const snap=await decryptObj(JSON.parse(await ghFileAt(sha)),settings.gh.pass);verPick={sha,ts:v.ts,snap};
    const a=verSummary(snap),b=verSummary(data),ids=new Set(snap.txs.map(t=>t.id)),cur=new Set(data.txs.map(t=>t.id));
    const added=data.txs.filter(t=>!ids.has(t.id)).length,gone=snap.txs.filter(t=>!cur.has(t.id)).length;
    $('#verMsg').textContent='';
    $('#verOut').innerHTML=`<div class="kv card-alt card">
      <div><span class="label">Transacties in deze versie</span><b class="m">${a.n}</b></div>
      <div><span class="label">Nu</span><b class="m">${b.n}</b></div>
      <div><span class="label">Sindsdien toegevoegd</span><b class="m">${added}</b></div>
      <div><span class="label">Sindsdien verwijderd</span><b class="m">${gone}</b></div>
      <div><span class="label">Laatste transactie in deze versie</span><b>${a.last?tm(a.last,fmtDate(a.last),a.last.length>10):'–'}</b></div></div>
      <p class="hint">Terugzetten maakt je gegevens weer precies zoals in deze versie: transacties, volglijst, alerts, doelen en vaste-inlegplannen. Je instellingen en het koersarchief blijven zoals ze nu zijn. Je andere apparaten nemen de teruggezette stand over bij hun volgende synchronisatie.<br>Spijt? De huidige stand blijft ook als versie bewaard, dus je kunt hem later weer terugzetten.</p>
      <button type="button" class="btn danger" data-act="verrestore">Deze versie terugzetten</button><button type="button" class="btn sec" data-act="versions">Terug naar de lijst</button>`}
  catch(e){$('#verMsg').textContent=(e.message||'Ophalen mislukt')+(/wachtwoord/i.test(e.message||'')?' Deze versie is waarschijnlijk met een ander versleutelwachtwoord gemaakt.':'')}}
// Zet 'snap' terug. Verwijderen blijft definitief bij het samenvoegen, dus: wat er sindsdien bij kwam wordt verwijderd,
// en wat sindsdien verwijderd is komt terug onder een nieuwe id. Alles krijgt een nieuw tijdstempel, zodat het overal wint.
function restoreSnapshot(snap){
  const now=Date.now(),del=new Set(data.deleted||[]),snapDel=new Set(snap.deleted||[]),keep=snap.txs.filter(t=>!snapDel.has(t.id)),keepIds=new Set(keep.map(t=>t.id));
  for(const t of data.txs)if(!keepIds.has(t.id))del.add(t.id);
  const txs=keep.map((t,i)=>del.has(t.id)?{...t,id:t.id+'-r'+now.toString(36)+i,mod:now,created:t.created||now}:{...t,mod:now});
  const lists={};for(const k of ['watch','alerts','goals','plans','portfolios','allocs']){const sv=new Map((snap[k]||[]).map(x=>[x.id,x]));
    lists[k]=[...(snap[k]||[]).map(x=>({...x,mod:now})),...(data[k]||[]).filter(x=>!sv.has(x.id)).map(x=>({...x,del:true,mod:now}))]}
  data={...data,v:Math.max(data.v||1,snap.v||1),txs,deleted:[...del],...lists,updated:now};
}
async function syncNow(silent){
  if(coreGateActive&&!coreMode)return;
  if(!locked&&transactionIntegrityError())return;
  if(coreMode){if(!coreRuntime)return;try{return await coreRuntime.syncNow(silent)}catch(e){setSync('err',e.message||'Core-synchronisatie mislukt');return}}
  const g=settings.gh;if(locked||tooNew||!g.token||!g.repo||!g.pass)return;
  if(syncing){syncAgain=true;return}
  syncing=true;setSync('busy');
  try{
    const url=`https://api.github.com/repos/${g.repo.trim()}/contents/${g.path.split('/').map(encodeURIComponent).join('/')}`;
    const h={Authorization:'Bearer '+g.token.trim(),Accept:'application/vnd.github.object'};
    if(!navigator.onLine)throw new Error('Geen internetverbinding');
    const r=await fetchT(url+'?ref='+encodeURIComponent(g.branch)+'&_='+Date.now(),{headers:h,cache:'no-store'});
    let sha=null,remote=null;
    if(r.status===200){const j=await r.json();sha=j.sha;let txt;
      if(j.content&&j.encoding==='base64')txt=b64ToUtf8(j.content);
      else{   // bestand groter dan 1 MB: GitHub stuurt de inhoud dan niet mee, dus apart ophalen als 'raw' (kan tot 100 MB)
        const rr=await fetchT(url+'?ref='+encodeURIComponent(g.branch)+'&_='+Date.now(),{headers:{...h,Accept:'application/vnd.github.raw'},cache:'no-store'});
        if(!rr.ok)throw new Error('GitHub gaf fout '+rr.status+' bij ophalen');txt=await rr.text()}
      remote=await decryptObj(JSON.parse(txt),g.pass);
      if(isTooNew(remote)){showTooNew();throw new Error('Je gegevens op GitHub zijn gemaakt met een nieuwere versie van de app. Vernieuw de app eerst.')}}
    else if(r.status===401)throw new Error('Token ongeldig of verlopen');
    else if(r.status!==404)throw new Error('GitHub gaf fout '+r.status);
    const before=sig(data);
    const merged=remote?merge(data,remote):data;
    if(locked)return;
    data=merged;persist();
    let conflict=false;
    if(!remote||sig(remote)!==sig(merged)){
      const body={message:'Portfolio bijgewerkt '+new Date().toISOString(),content:utf8ToB64(JSON.stringify(await encryptObj(merged,g.pass))),branch:g.branch};
      if(sha)body.sha=sha;
      const p=await fetchT(url,{method:'PUT',headers:{...h,'Content-Type':'application/json'},body:JSON.stringify(body)},30000);
      if(p.status===409||p.status===422){syncAgain=true;conflict=true}
      else if(p.status===404)throw new Error('Repository niet gevonden of geen schrijfrechten');
      else if(!p.ok)throw new Error('Opslaan op GitHub mislukt ('+p.status+')');
    }
    if(conflict){setSync('busy')}
    else{settings.lastGh=Date.now();saveSettings();setSync('ok');if(!silent)toast('Gesynchroniseerd')}
    if(before!==sig(data)){refreshPrices();render()}
  }catch(e){setSync('err',e.message||'Geen verbinding');if(!silent)toast(e.message||'Sync mislukt')}
  finally{syncing=false;if(syncAgain){syncAgain=false;setTimeout(()=>syncNow(true),800)}}
}

/* ---------- app-vergrendeling (passkey + herstelwachtwoord) ---------- */
// Een willekeurige datasleutel (DEK) versleutelt de lokale gegevens. Die sleutel wordt zelf
// versleuteld bewaard: met je herstelwachtwoord, en per passkey met een geheim dat alleen
// de passkey kan maken (WebAuthn PRF-extensie). Zonder één van beide is de data onleesbaar.
const NO_PRF='Deze passkey of dit apparaat ondersteunt geen versleuteling (PRF). Gebruik een iPhone/iPad met iOS 18+, of Chrome/Safari met een passkey uit iCloud-sleutelhanger of Google Wachtwoordmanager.';
const pkSupported=()=>!!(window.PublicKeyCredential&&navigator.credentials&&window.isSecureContext);
const b64url=b=>bufToB64(b).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const fromB64url=s=>b64ToBuf(s.replace(/-/g,'+').replace(/_/g,'/')+'==='.slice((s.length+3)%4));
const rnd=n=>crypto.getRandomValues(new Uint8Array(n));
async function aesEnc(key,bytes){const iv=rnd(12);const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,bytes);return{iv:bufToB64(iv),ct:bufToB64(ct)}}
async function aesDec(key,o){return new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:b64ToBuf(o.iv)},key,b64ToBuf(o.ct)))}
const importAes=raw=>crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']);
async function prfKey(out){const base=await crypto.subtle.importKey('raw',out,'HKDF',false,['deriveKey']);return crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:new Uint8Array(32),info:enc.encode('cpt-passkey-wrap-v1')},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
function saveLock(){localStorage.setItem(LS_LOCK,JSON.stringify(lockCfg))}
function deviceName(){const u=navigator.userAgent;return /iPhone/.test(u)?'iPhone':/iPad/.test(u)||(/Macintosh/.test(u)&&navigator.maxTouchPoints>1)?'iPad':/Mac/.test(u)?'Mac':/Windows/.test(u)?'Windows-pc':/Android/.test(u)?'Android':'Passkey'}

async function openVault(raw){
  const key=await importAes(raw);
    const storedVault=localStorage.getItem(LS_VAULT);
  if(!storedVault){
    throw new Error(
      'De oude versleutelde kluis ontbreekt. Herstel is vereist.'
    );
  }
  const v=JSON.parse(storedVault);
  const obj=JSON.parse(dec.decode(await aesDec(key,v)));
  if(!obj||typeof obj!=='object'||Array.isArray(obj)){
    throw new Error('De oude versleutelde kluis is ongeldig.');
  }
  dekRaw=raw;DEK=key;
  data=Object.assign({txs:[],deleted:[],updated:0},obj.data);
  settings.gh=Object.assign({token:'',repo:'',path:'crypto-portfolio.enc.json',branch:'main',pass:''},obj.gh);
  prices=obj.prices||{};if(obj.visit)settings.visit=obj.visit;
  try{const vc=JSON.parse(localStorage.getItem(LS_VCHARTS)||'null');chartCache=vc?JSON.parse(dec.decode(await aesDec(key,vc))):{}}catch(e){chartCache={}}
  locked=false;start();window.dispatchEvent(new Event('cpt-legacy-unlocked'));
}
async function unlockPw(pw){
  const c=lockCfg.pw,rounds=kdfRounds(c.it??KDF_IT_OLD);let raw;
  try{raw=await aesDec(await deriveKey(pw,b64ToBuf(c.salt),rounds),c)}catch(e){throw new Error('Wachtwoord klopt niet')}
  await openVault(raw);
}
async function unlockPasskey(){
  const pks=lockCfg.pks||[];if(!pks.length)throw new Error('Geen passkey ingesteld');
  const ev={};pks.forEach(p=>ev[p.id]={first:b64ToBuf(p.salt)});
  const cred=await navigator.credentials.get({publicKey:{challenge:rnd(32),allowCredentials:pks.map(p=>({type:'public-key',id:fromB64url(p.id)})),userVerification:'required',timeout:120000,extensions:{prf:{evalByCredential:ev}}}});
  const pk=pks.find(p=>p.id===b64url(cred.rawId));if(!pk)throw new Error('Onbekende passkey');
  const out=cred.getClientExtensionResults().prf?.results?.first;if(!out)throw new Error(NO_PRF);
  let raw;try{raw=await aesDec(await prfKey(out),pk)}catch(e){throw new Error('Ontgrendelen met deze passkey mislukt')}
  await openVault(raw);
}
// Vast PRF-invoergeheim: zo kan elke "Crypto Portfolio"-passkey uit je wachtwoordbeheer opnieuw gebruikt worden,
// ook na het opnieuw installeren van de app (dan is cpt.lock gewist). Het geheim dat de passkey teruggeeft, blijft
// uniek per passkey en alleen te krijgen met Face ID/Touch ID; oudere passkeys met een eigen salt blijven werken.
const PK_SALT=enc.encode('cpt-passkey-prf-v2');
function storePasskey(rawId,salt,w){lockCfg.pks=(lockCfg.pks||[]).concat({id:b64url(rawId),name:deviceName(),salt:bufToB64(salt),...w,created:Date.now()});saveLock()}
async function reusePasskey(){
  const cred=await navigator.credentials.get({publicKey:{challenge:rnd(32),userVerification:'required',timeout:120000,extensions:{prf:{eval:{first:PK_SALT}}}}});
  if((lockCfg.pks||[]).some(p=>p.id===b64url(cred.rawId)))throw new Error('Deze passkey is al toegevoegd');
  const out=cred.getClientExtensionResults().prf?.results?.first;if(!out)throw new Error(NO_PRF);
  storePasskey(cred.rawId,PK_SALT,await aesEnc(await prfKey(out),dekRaw));
}
async function addPasskey(){
  const salt=PK_SALT;
  const cred=await navigator.credentials.create({publicKey:{rp:{name:'Crypto Portfolio'},user:{id:rnd(16),name:'Crypto Portfolio',displayName:'Crypto Portfolio'},challenge:rnd(32),
    pubKeyCredParams:[{type:'public-key',alg:-7},{type:'public-key',alg:-257}],authenticatorSelection:{residentKey:'required',requireResidentKey:true,userVerification:'required'},timeout:120000,extensions:{prf:{eval:{first:salt}}}}});
  const ext=cred.getClientExtensionResults().prf||{};let out=ext.results?.first;
  if(!out){
    if(ext.enabled===false)throw new Error(NO_PRF+' Verwijder de zojuist gemaakte passkey uit je wachtwoordbeheer.');
    // sommige apparaten geven het PRF-geheim pas bij een tweede bevestiging
    const a=await navigator.credentials.get({publicKey:{challenge:rnd(32),allowCredentials:[{type:'public-key',id:cred.rawId}],userVerification:'required',timeout:120000,extensions:{prf:{eval:{first:salt}}}}});
    out=a.getClientExtensionResults().prf?.results?.first;if(!out)throw new Error(NO_PRF);
  }
  storePasskey(cred.rawId,salt,await aesEnc(await prfKey(out),dekRaw));
}
function pkSheet(){
  openSheet(`<h2 class="h3">Passkey koppelen</h2><p class="mt-0 hint">Heb je al een passkey "Crypto Portfolio" in je wachtwoordbeheer (bijvoorbeeld van een eerdere installatie of een ander apparaat)? Gebruik die dan. Anders maak je een nieuwe.</p>
  <button type="button" class="btn" data-act="usepk">Bestaande passkey gebruiken</button><button type="button" class="btn sec" data-act="addpk">Nieuwe passkey maken</button><button type="button" class="btn sec" data-act="settings">Later</button>`);
}
async function wrapPw(pw){const salt=rnd(16);return{salt:bufToB64(salt),it:KDF_IT,...await aesEnc(await deriveKey(pw,salt,KDF_IT),dekRaw)}}
async function enableLock(pw){
  dekRaw=rnd(32);DEK=await importAes(dekRaw);
  lockCfg={pw:null,pks:[],autoLock:5};lockCfg.pw=await wrapPw(pw);saveLock();
  persist();await vaultQ;
  localStorage.removeItem(LS_DATA);localStorage.removeItem(LS_PRICES);localStorage.removeItem(LS_CHARTS);saveCharts();
}
function disableLock(){lockCfg=null;DEK=null;dekRaw=null;localStorage.removeItem(LS_LOCK);localStorage.removeItem(LS_VAULT);localStorage.removeItem(LS_VCHARTS);persist();saveCharts()}
function lockNow(){
  if(coreMode){void coreRuntime?.lock();return}
  if(!lockCfg)return;closeZoom();
  DEK=null;dekRaw=null;locked=true;clearTimeout(syncTimer);
  data={txs:[],deleted:[],updated:0};prices={};chartCache={};settings.gh={...settings.gh,token:'',repo:'',pass:'',cgKey:''};
  closeSheet();if(location.hash)history.replaceState(null,'',location.pathname+location.search);renderLock();
}
function pkErr(e){return e?.name==='NotAllowedError'?'Geannuleerd of verlopen':e?.name==='InvalidStateError'?'Deze passkey bestaat al op dit apparaat':e?.message||'Mislukt'}
function renderLock(){
  document.body.classList.add('locked');document.body.classList.remove('private');
  $('#topbar').innerHTML='';
  const hasPk=(lockCfg.pks||[]).length>0&&pkSupported();
  $('#view').innerHTML=`<div class="lock"><div class="lock-ic">${ICONS.lock}</div><h2>Crypto Portfolio</h2><p class="label">Vergrendeld</p>
    ${hasPk?`<button type="button" class="btn" data-act="unlockpk">${ICONS.key} Ontgrendel met passkey</button><div class="or">of</div>`:''}
    <form id="pwForm"><input type="text" name="username" autocomplete="username" value="Crypto Portfolio" hidden>${pwField('l_pw','Herstelwachtwoord','enterkeyhint="go" name="password" placeholder="Herstelwachtwoord" autocomplete="current-password"',false,'sr-only')}<button class="btn${hasPk?' sec':''}" type="submit">Ontgrendel met wachtwoord</button></form>
    <p class="err" id="l_err"></p></div>`;
  $('#pwForm').onsubmit=async e=>{e.preventDefault();const b=e.target.querySelector('button');b.disabled=true;$('#l_err').textContent='';
    try{await unlockPw($('#l_pw').value)}catch(err){$('#l_err').textContent=err.message;b.disabled=false}};
}
async function tryPasskey(auto){
  try{await unlockPasskey()}catch(e){if(!auto&&$('#l_err'))$('#l_err').textContent=pkErr(e)}
}
function pwSheet(title,intro,act){
  openSheet(`<h2 class="h3">${title}</h2><p class="mt-0 hint">${intro}</p><form class="js-form" novalidate>
  <input type="text" name="username" autocomplete="username" value="Crypto Portfolio" hidden>${pwField('p_1',`Wachtwoord (minimaal ${PW_MIN} tekens)`,'name="new-password" autocomplete="new-password"',true)}
  ${pwField('p_2','Herhaal wachtwoord','autocomplete="new-password"')}
  <button type="submit" class="btn" data-act="${act}">Opslaan</button><button type="button" class="btn sec" data-act="settings">Annuleren</button></form>`);
  $('#p_1').focus();
}
// Nieuwe wachtwoorden: minimaal PW_MIN tekens, met een sterkte-indicator en een oogje om het wachtwoord te tonen.
const PW_MIN=12;
function pwStrength(s){if(!s)return '';if(s.length<PW_MIN)return `Te kort: nog ${PW_MIN-s.length} ${PW_MIN-s.length===1?'teken':'tekens'}`;
  const kinds=[/[a-z]/,/[A-Z]/,/\d/,/[^A-Za-z0-9]/].filter(r=>r.test(s)).length,words=s.trim().split(/\s+/).length;
  return s.length>=20||words>=4||(s.length>=14&&kinds>=3)?'Sterk':kinds>=2||words>=3?'Redelijk':'Zwak: maak hem langer of meng letters, cijfers en tekens'}
function pwField(id,label,attrs,meter,lblCls){
  return `<div class="field"><label for="${id}"${lblCls?` class="${lblCls}"`:''}>${label}</label><div class="pw-wrap"><input id="${id}" type="password" ${attrs}${meter?` data-pwmeter="${id}_str" aria-describedby="${id}_str"`:''}><button type="button" class="pw-eye" data-act="pweye" data-for="${id}" aria-label="Wachtwoord tonen" aria-pressed="false">${ICONS.eye}</button></div>${meter?`<p class="pw-str hint" id="${id}_str" aria-live="polite">${esc(meter===true?'':meter)}</p>`:''}</div>`}
function pwEye(b){const i=$('#'+b.dataset.for);if(!i)return;const show=i.type==='password';i.type=show?'text':'password';
  b.setAttribute('aria-pressed',String(show));b.setAttribute('aria-label',show?'Wachtwoord verbergen':'Wachtwoord tonen');b.innerHTML=show?ICONS.eyeOff:ICONS.eye}
document.addEventListener('input',e=>{const m=e.target.dataset?.pwmeter;if(m&&$('#'+m))$('#'+m).textContent=pwStrength(e.target.value)});
function readPw(){const a=$('#p_1').value,b=$('#p_2').value;if(a.length<PW_MIN){fieldErr('p_1',`Kies minimaal ${PW_MIN} tekens, bijvoorbeeld een zin van een paar woorden`);return null}if(a!==b){fieldErr('p_2','Wachtwoorden zijn niet gelijk');return null}return a}
async function securityAction(act,el){
  try{
    if(coreMode){
      if(act==='corepasskey'){el.disabled=true;try{await coreRuntime.enrollExistingPasskey()}finally{el.disabled=false}return}
      if(act==='corepasskeynew'){el.disabled=true;try{await coreRuntime.enrollNewPasskey()}finally{el.disabled=false}return}
      if(act==='corechpw'){
        openSheet(`<h2 class="h3">Core-wachtwoord wijzigen</h2><p class="hint">Het nieuwe wachtwoord wordt onderdeel van de versleutelde Core-kluis en moet op andere apparaten bij de volgende ontgrendeling worden gebruikt.</p>
          <div class="field"><label for="core-current-password">Huidig Core-wachtwoord</label><input id="core-current-password" type="password" autocomplete="current-password"></div>
          <div class="field"><label for="core-new-password">Nieuw Core-wachtwoord (minimaal 12 tekens)</label><input id="core-new-password" type="password" autocomplete="new-password"></div>
          <div class="field"><label for="core-confirm-password">Herhaal nieuw Core-wachtwoord</label><input id="core-confirm-password" type="password" autocomplete="new-password"></div>
          <button type="button" class="btn" data-act="corechpw-save">Wachtwoord wijzigen en synchroniseren</button>`);
        return;
      }
      if(act==='corechpw-save'){
        const current=$('#core-current-password')?.value||'',next=$('#core-new-password')?.value||'',confirmPw=$('#core-confirm-password')?.value||'';
        if(next.length<12)return toast('Kies een wachtwoord van minimaal 12 tekens.');
        if(next!==confirmPw)return toast('De nieuwe wachtwoorden zijn niet gelijk.');
        el.disabled=true;try{await coreRuntime.changePassword(current,next);closeSheet();toast('Core-wachtwoord gewijzigd en gesynchroniseerd')}finally{el.disabled=false}return;
      }
            if(act==='corearchive'){
        el.disabled=true;
        try{
          const info=await window.CryptoPortfolioLegacy.inspectLegacyArchive();
          if(!coreMode||!coreRuntime.isActive())return;
          const reference=coreRuntime.archiveReference();
          const partial=info.entries.filter(e=>e.key!=='cpt.lock'&&e.present).length===1;
          const size=(info.removableBytes/1000000).toLocaleString('nl-NL',{
            minimumFractionDigits:2,
            maximumFractionDigits:2
          });

          openSheet(`
            <h2 class="h3">Opslagbeheer</h2>
            ${partial?'<p role="alert">Oude opslag onvolledig. Mogelijk is de verwijdering onderbroken. Bewaar het archief en de actieve kluis. Herstel alleen in een leeg apart browserprofiel.</p>':''}
            ${reference?`<p>Bewaar deze gegevens vóór verwijdering. Houd de repository privé en wijzig of verwijder het archief niet.</p>
              <p>Repository ${esc(reference.owner)}/${esc(reference.repo)} • branch ${esc(reference.branch)}</p>
              <p>Download <code>${esc(reference.path)}</code> en bewaar de Git-blob-SHA <code>${esc(reference.sha)}</code>.</p>`:''}
            <p class="hint">Potentieel vrij te maken opslagruimte:</p>
            <h3>${size} MB</h3>
            <p>De actieve Core-kluis blijft ongewijzigd.</p>
            <p class="hint">Oude versleutelde kluis: ${
              info.entries.find(e=>e.key==='cpt.vault')?.present
                ?'Aanwezig':'Niet aanwezig'
            }</p>
            <p class="hint">Oude versleutelde grafiekcache: ${
              info.entries.find(e=>e.key==='cpt.vcharts')?.present
                ?'Aanwezig':'Niet aanwezig'
            }</p>
                        ${info.complete && coreRuntime.hasVerifiedLegacyArchive()?`
              <p role="status">
                Het versleutelde GitHub-archief is gecontroleerd.
              </p>
              <h3 class="h3">Lokale opslag vrijmaken</h3>
              <p>Sluit eerst alle andere Cryptotracker-vensters. Controleer de appversie en open oude installaties pas na het onderhoud en na verversen.
              Het archief wordt opnieuw gecontroleerd voordat
              lokale gegevens worden verwijderd.</p>
              <div class="field">
                <label for="legacy-remove-password">
                  Oud herstelwachtwoord
                </label>
                <input id="legacy-remove-password"
                  type="password"
                  autocomplete="off"
                  spellcheck="false">
              </div>
              <button type="button" class="btn danger"
                data-act="corearchive-remove">
                Oude lokale opslag verwijderen
              </button>
            `:info.complete?`
              <p>De oude versleutelde opslag wordt bewaard
              in de map Archive/Cryptotracker van je
              bestaande private synchronisatierepository.</p>
              <div class="field">
                <label for="legacy-archive-password">
                  Oud herstelwachtwoord
                </label>
                <input id="legacy-archive-password"
                  type="password"
                  autocomplete="off"
                  spellcheck="false">
              </div>
              <button type="button" class="btn"
                data-act="corearchive-save">
                Archiveren op GitHub
              </button>
            `:'<p class="hint">De oude opslag is onvolledig. Archivering is niet beschikbaar.</p>'}
            <p class="hint">Archivering verwijdert nog geen
            lokale gegevens.</p>
          `);
        }finally{
          el.disabled=false;
        }
        return;
      }

            if(act==='corearchive-remove'){
        const field=$('#legacy-remove-password');
        const password=field?.value||'';

        if(field)field.value='';

        if(!password){
          return toast('Voer het oude herstelwachtwoord in.');
        }

        if(!coreRuntime.hasVerifiedLegacyArchive()){
          return toast('Het archiefbewijs is niet meer geldig.');
        }

        if(!confirm(
          'Wil je de oude versleutelde kluis en grafiekcache '+
          'van dit apparaat verwijderen? Het GitHub-archief, '+
          'de sleutelgegevens en de actieve Core-kluis blijven behouden.'
        ))return;

        el.disabled=true;

        try{
          const result=await coreRuntime.removeLegacyArchive(password);

          if(!result?.removed){
            throw new Error('Verwijdering niet bevestigd.');
          }

          if(!coreMode||!coreRuntime.isActive())return;

          const size=(result.removedBytes/1000000)
            .toLocaleString('nl-NL',{
              minimumFractionDigits:2,
              maximumFractionDigits:2
            });

          if(el.isConnected&&$('#sheet').open){
            closeSheet();
          }

          toast('Oude lokale opslag verwijderd: '+size+' MB.');
        }finally{
          el.disabled=false;
        }

        return;
      }
      if(act==='corearchive-save'){
        const field=$('#legacy-archive-password');
        const password=field?.value||'';
        if(field)field.value='';
        if(!password)return toast('Voer het oude herstelwachtwoord in.');

        if(!confirm('De oude versleutelde opslag archiveren in je private GitHub-repository? Er worden nog geen lokale gegevens verwijderd.'))return;

        el.disabled=true;

        try{
          const result=await coreRuntime.archiveLegacyStorage(password);
          if(!coreMode||!coreRuntime.isActive())return;
          if(!result?.verified)throw new Error('Archiefcontrole mislukt.');

                    if(el.isConnected&&$('#sheet').open){
            closeSheet();
          }

          toast('Archief opgeslagen en gecontroleerd. '+
            'Open Opslagbeheer opnieuw om lokale opslag vrij te maken.');
          return;
        }finally{
          el.disabled=false;
        }
      }
      if(act==='corecleanup'){
        if(!confirm('Oude lokale gegevens en instellingen opruimen? Dit verwijdert alleen cpt.data, cpt.settings, cpt.prices en cpt.charts. De Core-kluis, Core-grafiekcache (cpt:charts), oude versleutelde back-up (cpt.vault), herstel-/passkeygegevens (cpt.lock) en versleutelde grafiekcache (cpt.vcharts) blijven behouden. Dit kan niet ongedaan worden gemaakt.'))return;
        el.disabled=true;
        const result=await coreRuntime.cleanupLegacyStorage();
        toast(result.removed+' oude opslagonderdelen opgeruimd');
        return openSettings();
      }
      if(act==='corelock'){await coreRuntime.lock();return}
      if(['lockon','lockon2','addpk','usepk','rmpk','chpw','chpw2','lockoff'].includes(act))return toast('Gebruik de Core-beveiligingsinstellingen.');
    }
    if(act==='lockon')return pwSheet('App-vergrendeling instellen','Kies eerst een <b>herstelwachtwoord</b>. Daarmee open je de app als de passkey niet beschikbaar is. Raak je dit kwijt én werkt de passkey niet meer, dan is de data op dit apparaat niet meer te openen (wel via GitHub-sync of een back-up).','lockon2');
    if(act==='lockon2'){const pw=readPw();if(!pw)return;el.disabled=true;await enableLock(pw);render();
      toast('Vergrendeling aan');openSettings();if(pkSupported())pkSheet();return}
    if(act==='addpk'){el.disabled=true;try{await addPasskey();toast('Passkey toegevoegd')}catch(e){toast(pkErr(e))}closeSheet();return openSettings()}
    if(act==='usepk'){el.disabled=true;try{await reusePasskey();toast('Passkey toegevoegd')}catch(e){toast(pkErr(e))}closeSheet();return openSettings()}
    if(act==='rmpk'){if(!confirm('Deze passkey niet meer gebruiken voor deze app? Verwijder hem daarna ook uit je wachtwoordbeheer.'))return;lockCfg.pks=lockCfg.pks.filter(p=>p.id!==el.dataset.id);saveLock();return openSettings()}
    if(act==='chpw')return pwSheet('Herstelwachtwoord wijzigen','Je passkeys blijven gewoon werken.','chpw2');
    if(act==='chpw2'){const pw=readPw();if(!pw)return;lockCfg.pw=await wrapPw(pw);saveLock();toast('Wachtwoord gewijzigd');return openSettings()}
    if(act==='lockoff'){if(!confirm('Vergrendeling uitschakelen? Je gegevens worden dan weer onversleuteld op dit apparaat bewaard.'))return;disableLock();toast('Vergrendeling uit');render();return openSettings()}
  }catch(e){toast(e.message||'Mislukt');if(el)el.disabled=false}
}

/* ---------- events ---------- */
// Formulieren in bladen: Enter in een veld 'klikt' op de opslaan-knop (die via data-act wordt afgehandeld);
// het formulier zelf wordt nooit echt verzonden.
document.addEventListener('submit',e=>{if(e.target.matches('form.js-form'))e.preventDefault()},true);
// Foutmelding bij het veld zelf (in plaats van alleen een melding onderin), gekoppeld via aria-describedby
function fieldErr(id,msg){document.querySelectorAll('[type=submit]').forEach(b=>{b._busy=false});const el=$('#'+id);if(!el){toast(msg);return}
  const box=el.closest('.field')||el.parentNode;let p=$('#'+id+'_err');
  if(!p){p=document.createElement('p');p.className='field-err';p.id=id+'_err';p.setAttribute('role','alert');box.appendChild(p)}
  p.textContent=msg;el.setAttribute('aria-invalid','true');
  const d=new Set((el.getAttribute('aria-describedby')||'').split(' ').filter(Boolean));d.add(p.id);el.setAttribute('aria-describedby',[...d].join(' '));
  el.focus();el.addEventListener('input',()=>clearErr(el),{once:true})}
function clearErr(el){el.removeAttribute('aria-invalid');$('#'+el.id+'_err')?.remove();
  const d=(el.getAttribute('aria-describedby')||'').split(' ').filter(x=>x&&x!==el.id+'_err');if(d.length)el.setAttribute('aria-describedby',d.join(' '));else el.removeAttribute('aria-describedby')}
// Knoppen in een groep (periode, soort, thema …) gedragen zich als keuzeknoppen: de gekozen knop krijgt aria-pressed="true"
function syncPressed(){document.querySelectorAll('.seg button,.ranges button').forEach(b=>{const v=b.classList.contains('on')?'true':'false';if(b.getAttribute('aria-pressed')!==v)b.setAttribute('aria-pressed',v)})}
let pressT=0;new MutationObserver(()=>{if(!pressT)pressT=requestAnimationFrame(()=>{pressT=0;syncPressed()})}).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});
// Skip link: springt naar de hoofdinhoud zonder de #-route (die de app voor schermen gebruikt) te wijzigen
document.querySelector('.skip-link')?.addEventListener('click',e=>{e.preventDefault();const m=$('#view');m.focus();m.scrollIntoView({block:'start'})});
document.addEventListener('click',e=>{
  const a=e.target.closest('[data-act],[data-coin],[data-tx],[data-range],[data-prange],[data-sort],[data-wsort],[data-tf],[data-type],[data-pick],[data-wpick],[data-adir],[data-rp],[data-goal],[data-theme],[data-cal],[data-unit],[data-setsec]');if(!a)return;
  if(!locked&&transactionIntegrityError()){if(a.dataset.act==='integrityexport')exportIntegrityCopy();else if(a.dataset.act==='reload')location.reload();else if(a.dataset.act==='lock')lockNow();return}
  if(a.dataset.setsec){showSetSec(a.dataset.setsec);return}
  if(a.dataset.unit){setUnit(a.dataset.unit,a);return}
  if(a.dataset.cal){const now=Date.now(),yr=settings.calU==='week'||settings.calU==='month',k=yr?'calYear':'calMonth';let m=+settings[k]||pStart(yr?'year':'month',now);const d=new Date(m);if(yr)d.setFullYear(d.getFullYear()+(+a.dataset.cal));else d.setMonth(d.getMonth()+(+a.dataset.cal));settings[k]=d.getTime();saveSettings();keepFocus(renderReports);return}
  if(a.dataset.act==='ctbnav'){const u=settings.ctbU||'month',d=new Date(ctbStart(u,+settings.ctbAt||Date.now()));d.setMonth(d.getMonth()+(+a.dataset.d)*(u==='year'?12:u==='quarter'?3:1));settings.ctbAt=d.getTime();saveSettings();keepFocus(renderReports);return}
  if(a.dataset.goal){openGoal(a.dataset.goal);return}
  if(a.dataset.theme){settings.theme=a.dataset.theme;saveSettings();applyTheme();document.querySelectorAll('[data-theme]').forEach(b=>b.classList.toggle('on',b===a));const ta=$('#themeAuto');if(ta)ta.hidden=a.dataset.theme!=='auto';updSetNav();return}
  if(a.dataset.wpick){const c=JSON.parse(a.dataset.wpick);setWatch(c,true);closeSheet();location.hash='#coin/'+encodeURIComponent(c.id);render();toast(c.name+' staat op je volglijst');return}
  if(a.dataset.adir){setAlertDir(a.dataset.adir);return}
  if(a.dataset.rp){const [k,u]=a.dataset.rp.split(':');settings[k]=u;saveSettings();keepFocus(()=>{renderReports();if($('#zoom'))renderRetZoom()});return}
  if(a.dataset.tf){txf.type=a.dataset.tf;txLimit=100;keepFocus(fillTxs);return}
  if(a.dataset.sort){settings.sort=a.dataset.sort;saveSettings();render();return}
  if(a.dataset.wsort){const k=a.dataset.wsort,ws=settings.wsort||{},first=k==='name'?'asc':'desc';
    settings.wsort={k,d:ws.k===k?(ws.d==='asc'?'desc':'asc'):first};saveSettings();render();return}
  if(a.dataset.prange){settings.pRange=a.dataset.prange;saveSettings();document.querySelectorAll('[data-prange]').forEach(b=>b.classList.toggle('on',b.dataset.prange===a.dataset.prange));drawPortfolioChart();if($('#pzchart'))drawPfZoom();return}
  if(a.dataset.coin){location.hash='#coin/'+encodeURIComponent(a.dataset.coin);return}
  if(a.dataset.tx){openTx({txId:a.dataset.tx});return}
  if(a.dataset.range){settings.range=a.dataset.range;saveSettings();document.querySelectorAll('.ranges button').forEach(b=>b.classList.toggle('on',b===a));const m=location.hash.match(/^#coin\/(.+)$/);if(m)drawChart(computeCoin(decodeURIComponent(m[1])));return}
  if(a.dataset.type){readForm();form.type=a.dataset.type;renderTxSheet();return}
  if(a.dataset.pick){readForm();const c=JSON.parse(a.dataset.pick);form.coin=c;const cached=prices[c.id]?.price;if(cached&&form.edits.length<2){form.price=plainNum(cached);if(!form.edits.includes('price'))form.edits.unshift('price')}renderTxSheet();
    fetchPrice(c.id).then(p=>{const el=$('#f_price');if(p&&form&&form.coin?.id===c.id&&el&&form.edits.length<2){form.price=el.value=plainNum(p);recalc('price')}});return}
  if(a.type==='submit'){if(a._busy)return;a._busy=true;setTimeout(()=>{a._busy=false},1000)}   // dubbel tikken telt niet dubbel
  switch(a.dataset.act){
    case 'activatealerts':activateExtendedAlerts();break;
    case 'lock':lockNow();break;
    case 'sinceclose':sinceDismissed=true;render();break;
    case 'issues':openIssues();break;
    case 'csvall':if(confirmPlainExport('Het CSV-bestand'))exportCSV(TX());break;
    case 'csvfiltered':{if(!confirmPlainExport('Het CSV-bestand'))break;const ids=new Set([...document.querySelectorAll('#txOut .only-m [data-tx]')].map(e=>e.dataset.tx));exportCSV(data.txs.filter(t=>ids.has(t.id)));break}
    case 'printyear':if(!settings.privacy&&confirmPlainExport('Het jaaroverzicht (PDF)'))inEUR(()=>printYear(+($('#py')?.value||new Date().getFullYear())));break;
    case 'closingunit':settings.closingUnit=a.dataset.u==='year'?'year':'month';delete settings.closingAt;saveSettings();render();break;
    case 'closingnav':{const q=reportPeriodSelection();settings.closingAt=+a.dataset.d<0?Math.max(q.min,pStart(q.unit,q.at-1)):Math.min(q.current,pNext(q.unit,q.at));saveSettings();render();break}
    case 'closingcsv':if(!settings.privacy&&confirmPlainExport('De periodeafsluiting (CSV)'))inEUR(exportClosing);break;
    case 'closingdismiss':{const k=JSON.stringify([curPf(),pStart('month',Date.now())]);settings.closingSeen=[...(Array.isArray(settings.closingSeen)?settings.closingSeen.filter(x=>typeof x==='string'&&x!==k):[]),k].slice(-100);saveSettings();render();break}
    case 'closingdetails':settings.closingUnit='month';settings.closingAt=pStart('month',pStart('month',Date.now())-1);saveSettings();location.hash='#analyse/administratie';break;
    case 'reload':location.reload();break;
    case 'addgoal':openGoal();break;
    case 'savegoal':saveGoal(a.dataset.id);break;
    case 'versions':openVersions();break;
    case 'verpick':pickVersion(a.dataset.sha);break;
    case 'verrestore':
      if(coreMode&&verPick){
        if(extendedAlertsEnabled()&&verPick.snap?.v!==2){toast('Deze oudere Core-versie gebruikt gegevensversie 1. Herstel is geblokkeerd om de versiegrens te behouden.');break}
        if(!extendedAlertsEnabled()&&verPick.snap?.v===2&&!confirm('Deze versie activeert gegevensversie 2. Zijn alle apparaten bijgewerkt?'))break;
        const password=$('#core-ver-password')?.value||'';
        if(!password){toast('Vul het wachtwoord van deze versie in.');break}
        if(confirm('De Core-kluis terugzetten naar de versie van '+new Date(verPick.ts).toLocaleString('nl-NL',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'})+'?')){
          a.disabled=true;coreRuntime.restoreVersion(verPick.sha,password).then(()=>{closeSheet();render();refreshPrices();toast('Core-versie teruggezet en gesynchroniseerd')}).catch(err=>toast(err.message||'Terugzetten mislukt')).finally(()=>{a.disabled=false});
        }
      }else if(verPick&&confirm('Je gegevens terugzetten naar de versie van '+new Date(verPick.ts).toLocaleString('nl-NL',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'})+'?')){restoreSnapshot(verPick.snap);saveData();closeSheet();render();refreshPrices();toast('Versie teruggezet')}
      break;
    case 'simsell':if(simSell)openTx({coinId:simSell.coinId,type:'sell',total:simSell.total,price:simSell.price,fee:simSell.fee});break;
    case 'avgbuy':if(avgBuy)openTx({coinId:avgBuy.coinId,type:'buy',total:avgBuy.total,price:avgBuy.price,fee:avgBuy.fee});break;
    case 'addplan':openPlan();break;
    case 'editalloc':openAlloc();break;
    case 'savealloc':saveAlloc();break;
    case 'delalloc':{const x=allocOf(curPf());if(x&&confirm('Je doelverdeling verwijderen?')){x.del=true;x.mod=Date.now();saveData();closeSheet();render()}break}
    case 'rebtx':{const t=a.dataset.rtype,cid=a.dataset.coinId,c=computeCoin(cid);openTx({coinId:cid,type:t,total:+a.dataset.total,fee:Math.round(+a.dataset.total*coinFeePct(c))/100,acct:topAcct()});break}
    case 'editplan':openPlan(a.dataset.id);break;
    case 'saveplan':savePlan(a.dataset.id);break;
    case 'delplan':{const pl=(data.plans||[]).find(x=>x.id===a.dataset.id);if(pl&&confirm('Dit plan verwijderen? Ingevoerde transacties blijven bestaan.')){pl.del=true;pl.mod=Date.now();saveData();closeSheet();render()}break}
    case 'plando':planDo(a.dataset.id,a.dataset.ym);break;
    case 'planskip':planMark(a.dataset.id,a.dataset.ym,'skip');saveData();render();toast(ymLabel(a.dataset.ym)+' overgeslagen');break;
    case 'delgoal':{const g=(data.goals||[]).find(x=>x.id===a.dataset.id);if(g&&confirm('Dit doel verwijderen?')){g.del=true;g.mod=Date.now();saveData();closeSheet();render()}break}
    case 'zoomret':renderRetZoom();break;
    case 'zoomclose':closeZoom();break;
    case 'pzoom':renderPfZoom();break;
    case 'closesheet':closeSheet();break;
    case 'hcols':openHoldCols();break;
    case 'hcolmv':moveHoldCol(a.dataset.k,+a.dataset.d);break;
    case 'homeblocks':openHomeBlocks();break;
    case 'hblkmv':moveHomeBlock(a.dataset.k,+a.dataset.d);break;
    case 'hblkreset':delete settings.home;if(!fngOn()){settings.fng=true;refreshFng()}saveSettings();render();openHomeBlocks('[data-act="hblkreset"]');toast('Standaardindeling hersteld');break;
    case 'hcolreset':setHoldCols(HCOLS.map(x=>({k:x.k,off:x.off,hide:!!x.off})));render();openHoldCols('[data-act="hcolreset"]');toast('Standaardkolommen hersteld');break;
    case 'unitmenu':if(!hasPopover){const i=UNITS.findIndex(x=>x[0]===(settings.unit||'EUR'));setUnit(UNITS[(i+1)%3][0],a)}break;
    case 'pfmarkers':{settings.pMarkers=!settings.pMarkers;saveSettings();document.querySelectorAll('[data-act=pfmarkers]').forEach(b=>b.setAttribute('aria-pressed',String(!!settings.pMarkers)));const m=location.hash.match(/^#coin\/(.+)$/);if(m)drawChart(computeCoin(decodeURIComponent(m[1])));else{drawPortfolioChart();if($('#pzchart'))drawPfZoom()}break;}
    case 'pview':settings.pView=a.dataset.v;saveSettings();document.querySelectorAll('[data-act=pview]').forEach(b=>{const on=b.dataset.v===a.dataset.v;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});drawPortfolioChart();if($('#pzchart'))drawPfZoom();break;
    case 'addwatch':openWatchAdd();break;
    case 'watchbaseline':startWatchReference(decodeURIComponent((location.hash.match(/^#coin\/(.+)$/)||[])[1]||''));break;
    case 'watch':{const id=decodeURIComponent((location.hash.match(/^#coin\/(.+)$/)||[])[1]||'');const c=computeCoin(id);const on=!isWatched(id);setWatch({id,name:c.meta.name,symbol:c.meta.symbol,image:c.meta.image},on);if(!on&&!c.txs.length)location.hash='';render();toast(on?'Toegevoegd aan volglijst':'Van volglijst verwijderd');break}
    case 'addbuy':{const id=decodeURIComponent((location.hash.match(/^#coin\/(.+)$/)||[])[1]||'');openTx({coinId:id});break}
    case 'addalert':{const id=decodeURIComponent((location.hash.match(/^#coin\/(.+)$/)||[])[1]||'');openAlert(computeCoin(id));break}
    case 'addextalert':{const id=decodeURIComponent((location.hash.match(/^#coin\/(.+)$/)||[])[1]||'');if(id)openExtendedAlert(computeCoin(id));break}
    case 'addpfalert':openExtendedAlert();break;
    case 'saveextalert':saveExtendedAlert();break;
    case 'savealert':saveAlert();break;
    case 'delalert':{const x=(data.alerts||[]).find(z=>z.id===a.dataset.id);if(x&&!locked&&(!x.kind||x.kind==='price'||(!settings.privacy&&extendedAlertsEnabled()))){x.del=true;x.mod=Date.now();saveData();render()}break}
    case 'notifperm':Notification.requestPermission().then(()=>openAlert(alertForm.c));break;
    case 'addcash':openTx({type:'deposit'});break;
    case 'returnhistory':recoverReturnHistory();break;
    case 'cashrecover':{if(settings.privacy)break;const t=TX().find(x=>x.id===a.dataset.id);if(t)openTx({type:'deposit',pf:pfOf(t),acct:t.acct||''});break}
    case 'cashtx':txf.type='cash';txf.coin='all';if(location.hash==='#transacties'){lastView=null;render()}else location.hash='#transacties';break;
    case 'syncinfo':openSyncDetails();break;
    case 'syncmanual':syncNow(false);break;
    case 'savecg':(async()=>{const nk=$('#s_cg').value.trim();if(nk!==(data.cfg?.cgKey||'')){data.cfg=updateConfigField(data.cfg,'cgKey',nk);saveData()}
      try{const r=await cg('/ping');toast(r.ok?(nk?'Sleutel werkt':'Sleutel verwijderd'):r.status===401||r.status===400?'Sleutel ongeldig':'CoinGecko gaf fout '+r.status)}catch(e){toast(e.message)}
      refreshPrices()})();break;
    case 'add':$('#btnAdd').click();break;
    case 'unlockpk':tryPasskey(false);break;
        case 'corearchive':
    case 'corearchive-save':
          case 'corearchive-remove':
    case 'corepasskey':case 'corepasskeynew':case 'corechpw':case 'corechpw-save':case 'corelock':case 'lockon':case 'lockon2':case 'addpk':case 'usepk':case 'rmpk':case 'chpw':case 'chpw2':case 'lockoff':securityAction(a.dataset.act,a);break;
    case 'privacy':settings.privacy=!settings.privacy;saveSettings();render();break;
    case 'settings':openSettings();break;
    case 'setback':location.hash=setFrom&&setFrom!=='#instellingen'?setFrom:'';break;
    case 'pfpick':openPfPick();break;
    case 'pfset':closeSheet();setPf(a.dataset.id);break;
    case 'pfmanage':openSettings();showSetSec('pf');setTimeout(()=>$('[data-act="pfedit"]')?.scrollIntoView({block:'center'}),50);break;
    case 'pfedit':openPfEdit(a.dataset.id);break;
    case 'pfsave':savePf(a.dataset.id);break;
    case 'pfdel':delPf(a.dataset.id);break;
    case 'home':if(location.hash)location.hash='';else window.scrollTo(0,0);break;
    case 'txs':location.hash='#transacties';break;
    case 'txfilt':{txOpen=!txOpen;a.setAttribute('aria-expanded',txOpen);a.closest('.txp')?.classList.toggle('open',txOpen);break}
    case 'reps':location.hash='#analyse';break;
    case 'homemarket':homeMarketOverride=!homeMarketExpanded();updateHomeMarket();break;
    case 'plmode':settings.plMode=settings.plMode==='24h'?'total':'24h';saveSettings();render();break;
    case 'changecoin':readForm();form.coin=null;renderTxSheet();break;
    case 'savetx':saveTx();break;
    case 'classifyreceive':if(!settings.privacy){const t=TX().find(x=>x.id===a.dataset.id&&x.type==='receive');if(t)openTx({txId:t.id})}break;
    case 'txreset':{txf={q:'',type:'all',coin:'all',year:'all',acct:'all'};txLimit=100;for(const key of ['q','coin','year','acct']){const el=$('#tf_'+key);if(el)el.value=txf[key]}fillTxs();$('#tf_q')?.focus();break}
    case 'txmore':txLimit+=100;fillTxs();break;
    case 'repeattx':if(form?.id)repeatTx(form.id);break;
    case 'deltx':deleteTx();break;
    case 'export':if(confirmPlainExport('De JSON-back-up'))exportData();break;
    case 'import':$('#s_file').click();break;
    case 'refresh':refreshPrices(true).then(()=>toast('Koersen bijgewerkt'));break;
    case 'pairout':openPairOut().catch(e=>toast(e.message));break;
    case 'pairopen':openPairIn();break;
    case 'pweye':pwEye(a);break;
    case 'pairin':doPairIn(a);break;
    case 'paircopy':{const t=$('#pair_out');t.select();(navigator.clipboard?.writeText(t.value)||Promise.reject()).then(()=>toast('Koppelcode gekopieerd'),()=>{document.execCommand?.('copy');toast('Koppelcode geselecteerd: kopieer hem')});break}
    case 'pairpin':$('#pair-code-panel').hidden=true;$('#pair-pin-panel').hidden=false;break;
    case 'paircode':$('#pair-pin-panel').hidden=true;$('#pair-code-panel').hidden=false;break;
    case 'pairpincopy':{const pin=$('#pair-pin-panel .pair-pin').textContent.trim();(navigator.clipboard?.writeText(pin)||Promise.reject()).then(()=>toast('Pincode gekopieerd'),()=>toast('Kopiëren lukte niet. Selecteer de pincode en kopieer hem zelf.'));break}
    case 'savesync':saveSyncForm(a);break;
    case 'wipe':
      if(!confirm('Alle transacties wissen? Dit wordt ook naar je andere apparaten gesynchroniseerd.'))return;
      data.deleted=[...new Set([...data.deleted,...data.txs.map(t=>t.id)])];data.txs=[];saveData();closeSheet();location.hash='';render();toast('Alles gewist');break;
  }
});
document.addEventListener('change',e=>{if(e.target.dataset.hblk){const bl=homeBlocks(),x=bl.find(b=>b.k===e.target.dataset.hblk);if(x){if(x.k==='fng'){settings.fng=e.target.checked;if(e.target.checked)refreshFng()}x.hide=!e.target.checked;setHomeBlocks(bl);render();if(x.k==='global'&&!x.hide)refreshGlobalMarket()}return}if(e.target.dataset.hcol){const cols=holdCols(),x=cols.find(c=>c.k===e.target.dataset.hcol);if(x){x.hide=!e.target.checked;setHoldCols(cols);render();if(x.k==='ch4h'&&!x.hide)need4h()}return}if(e.target.dataset.act==='cmpsel'){const ids=[0,1,2].map(i=>$('#cmp_'+i)?.value||'');settings.cmpIds=ids;saveSettings();keepFocus(()=>inEUR(renderReports));return}if(e.target.dataset.act==='bench'){settings.bench=e.target.value;saveSettings();renderReports();return}if(e.target.dataset.act==='sort'){settings.sort=e.target.value;saveSettings();render()}});
$('#btnAdd').onclick=()=>{const m=location.hash.match(/^#coin\/(.+)$/);openTx(m?{coinId:decodeURIComponent(m[1])}:{})};
window.addEventListener('hashchange',()=>{closeZoom();window.scrollTo(0,0);render()});
// Plusknop opzij bij omlaag scrollen (dekt dan geen knoppen of totalen af), terug bij omhoog scrollen of bovenaan
// en ook opzij zolang er een kleine knop (zoals 'Max') onder ligt.
function fabCovers(){const f=$('#btnAdd');if(!f||getComputedStyle(f).display==='none')return false;const q=f.getBoundingClientRect(),bt=innerHeight-parseFloat(getComputedStyle(f).bottom),r={left:q.left,right:q.right,top:bt-f.offsetHeight,bottom:bt,width:q.width,height:f.offsetHeight};   // rustpositie, los van de animatie
  const cx=r.left+r.width/2,cy=r.top+r.height/2,R=r.width/2-3,k=R*.7;   // punten binnen de ronde knop
  for(const [x,y] of [[cx,cy],[cx,cy-R],[cx-R,cy],[cx+R,cy],[cx,cy+R],[cx-k,cy-k],[cx+k,cy-k],[cx-k,cy+k],[cx+k,cy+k]]){
    const el=document.elementsFromPoint(x,y).find(e=>!f.contains(e));const c=el?.closest('button,a,input,select,[data-prange],[data-act]');
    if(c&&!c.closest('.sheet')){const b=c.getBoundingClientRect();   // zichtbare knop (niet het vergrote tikvlak)
      if(b.width<160&&b.height<70&&x>=b.left&&x<=b.right&&y>=b.top&&y<=b.bottom)return true}}
  return false}
let lastY=0,fabT;window.addEventListener('scroll',()=>{const y=window.scrollY,f=$('#btnAdd');if(!f)return;
  if(y>lastY+6&&y>60)f.classList.add('away');
  if(Math.abs(y-lastY)>6){const up=y<lastY;lastY=y;clearTimeout(fabT);fabT=setTimeout(()=>{if(fabCovers())f.classList.add('away');else if(up||y<60)f.classList.remove('away')},140)}
},{passive:true});
window.addEventListener('hashchange',()=>{lastY=0;$('#btnAdd')?.classList.remove('away')});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.defaultPrevented){if($('#sheet').open)return;if($('#zoom'))closeZoom();else closeSheet()}});   // dialogen sluiten zelf via 'cancel'
/* ---------- meerdere tabbladen ---------- */
// Slaat een ander tabblad (of venster) van de app iets op, dan voegt dit tabblad die gegevens samen met de eigen gegevens.
// Zo overschrijft het ene tabblad nooit de wijzigingen van het andere. Had dit tabblad zelf iets wat het andere nog niet had,
// dan slaat het de samengevoegde stand op; het andere tabblad neemt die dan weer over.
async function otherTab(e){
  try{
    if(coreMode)return;
    if(e.key===LS_LOCK){if(e.newValue!==e.oldValue)location.reload();return}
    let theirs,gh=null;
    if(e.key===LS_DATA&&!lockCfg)theirs=JSON.parse(e.newValue||'null');
    else if(e.key===LS_SET&&!lockCfg){const st=JSON.parse(e.newValue||'null');if(st?.gh)settings.gh={...settings.gh,...st.gh};return}
    else if(e.key===LS_VAULT&&lockCfg&&DEK&&!locked){const o=JSON.parse(dec.decode(await aesDec(DEK,JSON.parse(e.newValue))));theirs=o.data;gh=o.gh}
    if(!theirs?.txs)return;
    if(isTooNew(theirs))return showTooNew();
    if(gh)settings.gh={...settings.gh,...gh};
    const before=sig(data),merged=merge(data,theirs);
    if(sig(merged)===before)return;   // niets nieuws
    data=merged;
    if(sig(merged)!==sig(theirs))persist();
    render();
  }catch(err){}
}
window.addEventListener('storage',otherTab);
let hiddenAt=0;
window.addEventListener('pagehide',()=>{flushSync();if(lockCfg)document.body.classList.add('shield')});
window.addEventListener('pageshow',()=>document.body.classList.remove('shield'));
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){hiddenAt=Date.now();saveVisit();flushSync();if(lockCfg)document.body.classList.add('shield');return}
  document.body.classList.remove('shield');
  if(hiddenAt&&Date.now()-hiddenAt>3600e3&&getVisit(curPf())){prevVisit={...getVisit(curPf())};sinceDismissed=false}
  const al=lockCfg?.autoLock??5;
  if(lockCfg&&!locked&&hiddenAt&&al>=0&&Date.now()-hiddenAt>=al*60000){lockNow();return}
  refreshPrices();refreshFng();refreshGlobalMarket();syncNow(true);
});
setInterval(()=>{if(!document.hidden){refreshPrices();refreshFng();refreshGlobalMarket()}},60000);
setInterval(()=>{if(!document.hidden)syncNow(true)},5*60000);
setInterval(()=>{if(!document.hidden)collectHistory()},6*3600e3);

let histTimer=null;
function start(){if(coreHandoffPending&&!coreMode)return;document.body.classList.remove('locked');if(transactionIntegrityError()){render();return}navigator.storage?.persist?.().catch(()=>{});if(settings.unit&&settings.unit!=='EUR')refreshFx().then(ensureBtcHist).then(()=>render());prevVisit=getVisit(curPf())?{...getVisit(curPf())}:null;sinceDismissed=false;migrateAccounts();clearTimeout(histTimer);histTimer=setTimeout(collectHistory,8000);
  if(settings.gh.cgKey){if(!data.cfg?.cgKey){data.cfg=updateConfigField(data.cfg,'cgKey',settings.gh.cgKey);saveData()}settings.gh.cgKey='';saveSettings()}
  render();refreshPrices();refreshFng();refreshGlobalMarket();syncNow(true)}
window.CryptoPortfolioLegacy=Object.freeze({
  inspectLegacyArchive: async () => {
    const { inspectLegacyArchive } = await import('./js/legacy-archive.js');
    return inspectLegacyArchive(localStorage);
  },
    removeLegacyArchive: async (
    receipt,
    password,
    createArchiveClient,
    assertAuthorized
  ) => {
    const {
      removeVerifiedLegacyArchive,
      assertSingleArchiveWindow,
      prepareArchiveUpdateGuard
    } = await import('./js/legacy-archive.js');

    assertAuthorized();

    const assertCurrent =
      await prepareArchiveUpdateGuard(
        navigator.serviceWorker,
        () => updReady
      );

    const assertSafe = () => {
      assertAuthorized();
      assertCurrent();
    };

    assertSafe();

    return removeVerifiedLegacyArchive(
      localStorage,
      receipt,
      password,
      {
        kdfRounds,
        deriveKey,
        b64ToBuf,
        aesDec,
        importAes
      },
      createArchiveClient,
      assertSafe,
      async () => {
        assertSafe();

        const result =
          await assertSingleArchiveWindow();

        assertSafe();

        return result;
      }
    );
  },
  archiveLegacyStorage: async (
    password,
    createArchiveClient,
    assertAuthorized
  ) => {
    const { uploadLegacyArchive } =
      await import('./js/legacy-archive.js');

    return uploadLegacyArchive(
      localStorage,
      password,
      {
        kdfRounds,
        deriveKey,
        b64ToBuf,
        aesDec,
        importAes
      },
      createArchiveClient,
      assertAuthorized
    );
  },

  restoreLegacyArchive: async (
  archive,
  password,
  assertAuthorized
) => {
  const {
    restoreLegacyArchive,
    assertSingleArchiveWindow,
    prepareArchiveUpdateGuard
  } = await import('./js/legacy-archive.js');

  const assertCurrent = await prepareArchiveUpdateGuard(navigator.serviceWorker, () => updReady);
  return restoreLegacyArchive(
    localStorage,
    archive,
    password,
    {
      kdfRounds,
      deriveKey,
      b64ToBuf,
      aesDec,
      importAes
    },
    () => { assertAuthorized(); assertCurrent(); },
    assertSingleArchiveWindow
  );
},
  verifyLegacyArchive: async (archive, password) => {
    const { verifyLegacyRecovery } =
      await import('./js/legacy-archive.js');

    return verifyLegacyRecovery(archive, password, {
      kdfRounds,
      deriveKey,
      b64ToBuf,
      aesDec,
      importAes
    });
  },

  snapshot:()=>({data:structuredClone(data),settings:structuredClone(settings),prices:structuredClone(prices),visit:settings.visit??null,chartCache:structuredClone(chartCache)}),
  // Eenmalige legacy-import: uitsluitend GET; de oude remote wordt nooit aangepast.
  readLegacyRemote:async()=>{
    const g=settings.gh||{};
    if(!g.repo&&!g.token&&!g.pass)return null;
    if(!g.repo||!g.token||!g.pass)throw new Error('De oude GitHub-synchronisatie is niet volledig ingesteld. Controleer repository, token en versleutelwachtwoord voordat je migreert.');
    const parts=String(g.repo).trim().split('/');
    if(parts.length!==2||!parts[0]||!parts[1])throw new Error('De oude GitHub-repository heeft geen geldig eigenaar/repository-formaat.');
    const path=String(g.path||'crypto-portfolio.enc.json').split('/').map(encodeURIComponent).join('/');
    const url=`https://api.github.com/repos/${parts.map(encodeURIComponent).join('/')}/contents/${path}`;
    const headers={Authorization:'Bearer '+g.token.trim(),Accept:'application/vnd.github.object'};
    if(!navigator.onLine)throw new Error('Geen internetverbinding om de oude GitHub-gegevens te controleren.');
    const response=await fetchT(url+'?ref='+encodeURIComponent(g.branch||'main')+'&_='+Date.now(),{headers,cache:'no-store'},30000);
    if(response.status===404)return null;
    if(response.status===401)throw new Error('Het oude GitHub-token is ongeldig of verlopen.');
    if(!response.ok)throw new Error('Oude GitHub-gegevens konden niet worden opgehaald ('+response.status+').');
    const file=await response.json();
    let text;
    if(file.content&&file.encoding==='base64')text=b64ToUtf8(file.content);
    else{
      const raw=await fetchT(url+'?ref='+encodeURIComponent(g.branch||'main')+'&_='+Date.now(),{headers:{...headers,Accept:'application/vnd.github.raw'},cache:'no-store'},30000);
      if(!raw.ok)throw new Error('Oude GitHub-bestand kon niet als raw-inhoud worden opgehaald ('+raw.status+').');
      text=await raw.text();
    }
    let remote;
    try{remote=await decryptObj(JSON.parse(text),g.pass)}
    catch(error){throw new Error(error?.message||'Het oude GitHub-bestand kon niet worden ontsleuteld.')}
    if(isTooNew(remote))throw new Error('De oude GitHub-gegevens zijn gemaakt met een nieuwere app-versie. Werk de app eerst bij.');
    if(!remote||typeof remote!=='object'||Array.isArray(remote)||!Array.isArray(remote.txs))throw new Error('Het oude GitHub-bestand bevat geen herkenbare Cryptotracker-gegevens.');
    return structuredClone(remote);
  },
  hasLegacyData:()=>!!(localStorage.getItem(LS_DATA)||localStorage.getItem(LS_VAULT)||localStorage.getItem(LS_LOCK)),
  legacyLocked:()=>!!lockCfg&&locked,
    legacyRecoveryRequired:()=>(
    localStorage.getItem(LS_LOCK)!==null &&
    !localStorage.getItem(LS_VAULT)
  ),
  startLegacy:({allowSync=true,coreHandoff=false}={})=>{coreGateActive=!allowSync;coreHandoffPending=!!coreHandoff;if(lockCfg){renderLock();if((lockCfg.pks||[]).length&&pkSupported())tryPasskey(true)}else start()},
  activateCore:(payload,box)=>{$('#core-gate')?.remove();coreMode=true;const app=box?.app||{};chartCache=structuredClone({...load(LS_CORE_CHARTS,{}),...(app.chartCache||{})});locked=false;data=structuredClone(payload||{txs:[],deleted:[],updated:0});settings={...settings,...(app.settings||{})};prices=structuredClone(app.prices||{});if(app.visit)settings.visit=app.visit;const gh=box?.github||{};settings.gh={...settings.gh,repo:gh.owner&&gh.repo?gh.owner+'/'+gh.repo:'',token:gh.token||'',path:'crypto-portfolio.pwa-core-v1.json',branch:gh.branch||'main',pass:''};applyTheme();start();coreRuntime?.saveChartCache(structuredClone(chartCache)).catch(e=>setSync('err',e.message||'Grafiekcache opslaan in Core mislukt'))},
  getCoreChartCache:()=>structuredClone(chartCache),
  applyCoreData:(payload)=>{data=structuredClone(payload||{});invalidateEstPts();render()},
  lockCore:()=>{locked=true;data={txs:[],deleted:[],updated:0};prices={};settings.gh={...settings.gh,token:'',repo:'',pass:''};closeZoom();closeSheet();document.body.classList.add('locked')},
  setRuntime:(runtime)=>{coreRuntime=runtime},
  merge,toast,
  setSyncError:(message)=>setSync('err',message),
  setSyncStatus:(status,message='')=>setSync(status,message)
});
/* De Core-runtime bepaalt de startmodus; geen legacy-sync vóór die keuze. */
// Nieuwe versie online gezet? De service worker haalt hem op; dan verschijnt een melding om te vernieuwen.
if('serviceWorker' in navigator&&location.protocol==='https:'){
  let hadCtrl=!!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(hadCtrl)showUpdate();hadCtrl=true});
  navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(reg=>{
    const chk=()=>reg.update().catch(()=>{});setInterval(chk,30*60e3);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)chk()});
  }).catch(()=>{});
}
// Gegevens van een nieuwere app-versie gezien: niet meer synchroniseren en vragen om te vernieuwen.
function showTooNew(){if(tooNew)return;tooNew=true;clearTimeout(syncTimer);syncTimer=null;
  if($('#toonew'))return;const d=document.createElement('div');d.id='toonew';d.setAttribute('role','alert');
  d.innerHTML='<b>Vernieuw de app.</b> Je gegevens zijn bijgewerkt door een nieuwere versie van de app op een ander apparaat. Synchroniseren staat uit tot je vernieuwt, zodat er niets beschadigd raakt. <button type="button" data-act="reload">Vernieuwen</button>';
  document.body.appendChild(d)}
function showUpdate(){updReady=true;document.querySelectorAll('.app-ver').forEach(e=>e.outerHTML=appVerHTML());
  if([...document.querySelectorAll('.app-ver')].some(e=>e.getClientRects().length))return;   // laptop: de knop naast de naam is genoeg
  if($('#upd'))return;const d=document.createElement('div');d.id='upd';d.innerHTML='Nieuwe versie beschikbaar <button type="button" data-act="reload">Vernieuwen</button>';document.body.appendChild(d)}
