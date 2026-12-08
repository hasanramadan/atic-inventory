
(function(){
"use strict";
/* ---------- helpers ---------- */
const $=(s,r=document)=>r.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=p=>(p||'x')+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const pad=n=>String(n).padStart(2,'0');
function dubaiToday(){const d=new Date(Date.now()+4*3600e3);return d.toISOString().slice(0,10)}
function addDays(s,n){const d=new Date(s+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)}
function niceDate(s){if(!s)return'';const d=new Date(s+'T00:00:00Z');return d.getUTCDate()+' '+['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getUTCMonth()]+' '+d.getUTCFullYear()}
function hhmm(t){if(!t)return'';const d=new Date(t);return pad(d.getHours())+':'+pad(d.getMinutes())}
function ago(t){const s=Math.round((Date.now()-t)/1000);if(s<60)return s+'s ago';if(s<3600)return Math.round(s/60)+' min ago';return hhmm(t)}
function lsGet(k){try{return localStorage.getItem(k)}catch(e){return null}}
function lsSet(k,v){try{v==null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch(e){}}
function toast(msg){const t=document.createElement('div');t.className='toast';t.textContent=msg;document.body.appendChild(t);setTimeout(()=>t.remove(),2600)}
function fmt(v,dp){if(v==null||v===''||isNaN(v))return'–';const n=Number(v);return String(Math.round(n*1e6)/1e6)}

/* ---------- formulas ---------- */
const SAFE=/^[A-Za-z0-9_+\-*/().,\s^]*$/;
const fnCache={};
function evalFormula(expr,vars){
  if(!expr)return null; if(!SAFE.test(expr))return NaN;
  const keys=Object.keys(vars).sort();
  const sig=expr+'|'+keys.join(',');
  let f=fnCache[sig];
  if(!f){try{f=fnCache[sig]=new Function(...keys,'"use strict";const {sqrt,log,log10,exp,abs,round,min,max,pow}=Math;return ('+expr.replace(/\^/g,'**')+');')}catch(e){return NaN}}
  try{const v=f(...keys.map(k=>vars[k]));return typeof v==='number'&&isFinite(v)?v:NaN}catch(e){return NaN}
}
/* returns [{key,label,unit,value,state}] for a test given inputs */
function locked(s){const ss=s&&S.sessions[s.sessionId];return !!(ss&&ss.validated&&!isDoctor())}
function isFri(d){return new Date(d+'T00:00:00Z').getUTCDay()===5}
function offFri(d){return isFri(d)?addDays(d,1):d}
function microStart(s,t){return (s.microStart&&s.microStart[t.id])||s.microDate||s.date}
function readDay(s,t){return offFri(addDays(microStart(s,t),Number(t.incubDays)||0))}
function needsPE(p){const c=catOfP(p);return c==='product'||c==='raw'}
function logAct(txt){if(!S.me)return;const id=uid('a');const v={at:Date.now(),by:S.me.id,txt};S.acts=S.acts||{};S.acts[id]=v;S.db.doc('activity/'+id).set(v).catch(()=>{})}
function freezeUsing(solId){Object.values(S.samples).forEach(m=>{const p=product(m.productId);let ch=false;(p&&p.tests||[]).forEach(t=>{if(!(t.consts||[]).some(c=>c.sol===solId))return;const r=(m.results||{})[t.id];if(!r||r.kf||!r.in||!Object.values(r.in).some(v=>v!==''&&v!=null))return;const k=constSnap(t);if(k)r.k=k;r.kf=true;ch=true});if(ch)saveSample(m)})}
function freezeSample(x){const p=product(x.productId);(p&&p.tests||[]).forEach(t=>{const r=(x.results||{})[t.id];if(!r||r.kf)return;const k=constSnap(t);if(k){r.k=k}r.kf=true})}
/* batches sent to the lab win over the number typed when the record was started (newest change wins) */
function syncBatches(){if(!S.me||!S.daybatch)return;Object.values(S.sessions).forEach(x=>{if(x.heat&&x.heat.length)return;const o=S.daybatch[x.date];if(!o||!o.items)return;const p=product(x.productId);const k=p&&(p.code+'|'+x.section);if(!k||o.items[k]==null)return;const n=Number(o.items[k]);
  if(n!==Number(x.batches)&&(o.at||0)>(x.batchesAt||x.createdAt||0)){x.batches=n;x.batchesAt=o.at||Date.now();saveSession(x)}})}
function lotOf(d){try{return (window.ATIC_PARENT&&window.ATIC_PARENT.lot)?String(window.ATIC_PARENT.lot(d)):''}catch(e){return''}}
function lockedT(s,t){if(isDoctor())return false;const ss=s&&S.sessions[s.sessionId];if(!ss)return false;if(ss.finalVal)return true;if(t.kind==='micro')return !!(ss.microVal&&ss.microVal[t.id]);return !!ss.validated}
function solOf(id){return (S.sol||[]).find(x=>x.id===id)}
function constVal(c,snap){if(snap&&snap[c.key]!=null)return Number(snap[c.key]);if(c.sol){const x=solOf(c.sol);if(x&&x.conc!==''&&x.conc!=null)return Number(x.conc)}return Number(c.value)}
function constSnap(t){const k={};(t.consts||[]).forEach(c=>{if(c.sol)k[c.key]=constVal(c)});return Object.keys(k).length?k:null}
function computeTest(test,inputs,snap){
  const vars={};
  (test.consts||[]).forEach(c=>vars[c.key]=constVal(c,snap));
  const miss=new Set();
  (test.inputs||[]).forEach(i=>{const v=inputs&&inputs[i.key];if(v===''||v==null||isNaN(Number(v))){miss.add(i.key);vars[i.key]=NaN}else vars[i.key]=Number(v)});
  return (test.outputs||[]).map(o=>{
    let v=null;const fx=o.formula||(test.inputs[0]&&test.inputs[0].key)||'';const ids=fx.match(/[A-Za-z_]\w*/g)||[];
    if(!ids.some(x=>miss.has(x))){v=evalFormula(fx,vars)} if(o.key){vars[o.key]=v==null?NaN:v;if(v==null)miss.add(o.key)}
    return {key:o.key,label:o.label,unit:o.unit,dp:o.dp,value:v,state:limitState(v,o)};
  });
}
function resOuts(t,r){r=r||{};const all=computeTest(t,r.in,r.kf?r.k:null);if(!t.pick||(t.outputs||[]).length<2)return all;return r.pick?all.filter((o,i)=>{const d=t.outputs[i];return (d.grp||d.key)===r.pick}):[]}
function pickGroups(t){const g=[];(t.outputs||[]).forEach(o=>{const k=o.grp||o.key;if(!g.find(x=>x.k===k))g.push({k,label:o.grpLabel||o.label})});return g}
function usedInputs(t,r){if(!t.pick||!r.pick)return t.inputs||[];const outs=(t.outputs||[]).filter(o=>(o.grp||o.key)===r.pick);const need=new Set();const add=fx=>(String(fx||'').match(/[A-Za-z_]\w*/g)||[]).forEach(x=>{if(need.has(x))return;need.add(x);const o=(t.outputs||[]).find(y=>y.key===x);if(o)add(o.formula)});outs.forEach(o=>add(o.formula));return (t.inputs||[]).filter(i=>need.has(i.key))}
function limitState(v,o){
  if(v==null||isNaN(v))return'';
  const mn=o.min===''||o.min==null?null:Number(o.min), mx=o.max===''||o.max==null?null:Number(o.max);
  if(mn==null&&mx==null)return'';
  if((mn!=null&&v<mn)||(mx!=null&&v>mx))return'bad';
  return'ok';
}
function limitText(o){const mn=o.min!==''&&o.min!=null,mx=o.max!==''&&o.max!=null;if(mn&&mx)return o.min+'–'+o.max;if(mn)return'≥ '+o.min;if(mx)return'≤ '+o.max;return''}

/* ---------- state ---------- */
const S={db:null,assets:null,downloads:null,ready:false,cfg:null,people:{},sessions:{},samples:{},tasks:{},daynotes:{},plans:{},
  sol:null,me:null,view:'today',sessionId:null,sampleId:null,setupProduct:null,dirty:false,error:null,cfgDraft:null};
const today=()=>dubaiToday();
const viewDay=()=>S.day&&S.day<=dubaiToday()?S.day:dubaiToday();
function person(id){return S.people[id]||{name:'Unknown'}}
function product(id){return (S.cfg&&S.cfg.products||[]).find(p=>p.id===id)}
function role(){return S.me&&S.me.role}
const isDoctor=()=>role()==='doctor'||role()==='admin';
const isAdmin=()=>role()==='admin';
const isStation=()=>role()==='station';
const canValidateHere=()=>isDoctor()||isStation()||(S.me&&S.me.canValidate);
const canBuild=()=>isStation()||isDoctor();

/* ---------- per-doc write queue (one write at a time per doc) ---------- */
const Q={};
function queueWrite(path,data,mode){
  const q=Q[path]||(Q[path]={busy:false,next:null});
  q.next={data,mode:mode||'set'};
  if(!q.busy)flush(path);
}
async function flush(path){
  const q=Q[path]; if(!q||!q.next)return; q.busy=true;
  const job=q.next; q.next=null;
  try{const ref=S.db.doc(path); if(job.mode==='delete')await ref.delete(); else if(job.mode==='update')await ref.update(job.data); else await ref.set(job.data)}
  catch(e){console.error(e);toast('Could not save: '+(e.message||e.code||'error'))}
  q.busy=false; if(q.next)flush(path);
}
const localTouch={};
function saveSample(s){S.samples[s.id]=s;localTouch[s.id]=Date.now();queueWrite('samples/'+s.id,strip(s))}
function saveSession(s){S.sessions[s.id]=s;queueWrite('sessions/'+s.id,strip(s))}
function strip(o){const c=Object.assign({},o);delete c.id;return JSON.parse(JSON.stringify(c))}

/* debounced live typing */
const typingTimers={};
function flushTyping(){Object.keys(typingTimers).forEach(id=>{if(typingTimers[id]){clearTimeout(typingTimers[id]);typingTimers[id]=null;const x=S.samples[id];if(x)saveSample(x)}})}
function liveSave(s,ms){localTouch[s.id]=Date.now();clearTimeout(typingTimers[s.id]);typingTimers[s.id]=setTimeout(()=>{typingTimers[s.id]=null;saveSample(s)},ms==null?700:ms)}

/* ---------- boot ---------- */
async function boot(){
  const timer=setTimeout(()=>{if(!S.ready){S.error='The lab records did not answer. Check you are signed in to Claude, then reopen the page.';render()}},10000);
  try{
    S.db=await window.claude.use('db');
    S.assets=await window.claude.use('assets');
    S.downloads=await window.claude.use('downloads');
  }catch(e){}
  if(!S.db){clearTimeout(timer);S.error='This page needs you to be signed in to Claude to reach the lab records.';render();return}
  let got=0;const need=3;
  const done=()=>{got++;if(got>=need&&!S.ready){S.ready=true;clearTimeout(timer);restoreLogin();render()}};
  const err=e=>{clearTimeout(timer);S.error='Could not read the lab records ('+(e.code||e.message)+').';render()};
  S.db.doc('config/main').onSnapshot(snap=>{S.cfg=snap.exists?snap.data():{products:[],sections:['SEC-1','SEC-2']};done.c1||(done.c1=1,done());if(snap.exists&&S.sol)migrateWaterWeekly();changed('cfg')},err);
  S.db.collection('people').onSnapshot(snap=>{S.people={};snap.docs.forEach(d=>S.people[d.id]=Object.assign({id:d.id},d.data()));done.c2||(done.c2=1,done());if(S.me&&S.people[S.me.id])S.me=S.people[S.me.id];changed('people')},err);
  S.db.collection('sessions').orderBy('date','desc').limit(300).onSnapshot(snap=>{S.sessions={};snap.docs.forEach(d=>{const x=d.data();if(x.replaced)return;S.sessions[d.id]=Object.assign({id:d.id},x)});done.c3||(done.c3=1,done());syncBatches();changed('sessions')},err);
  S.db.collection('samples').orderBy('date','desc').limit(1000).onSnapshot(snap=>{
    snap.docs.forEach(d=>{const local=S.samples[d.id];const q=Q['samples/'+d.id];
      if(local&&((q&&(q.busy||q.next))||typingTimers[d.id]||(localTouch[d.id]&&Date.now()-localTouch[d.id]<30000)))return; if(d.data().replaced){delete S.samples[d.id];return} S.samples[d.id]=Object.assign({id:d.id},d.data())});
    const ids=new Set(snap.docs.map(d=>d.id));Object.keys(S.samples).forEach(k=>{if(!ids.has(k)&&!(Q['samples/'+k]&&(Q['samples/'+k].busy||Q['samples/'+k].next))&&!(localTouch[k]&&Date.now()-localTouch[k]<30000))delete S.samples[k]});
    changed('samples')},err);
  S.db.doc('config/solutions').onSnapshot(snap=>{const d=snap.exists?snap.data():null;S.sol=d&&d.list||null;if(!S.sol)seedSolutions();else migrateWaterWeekly();changed('sol')},()=>{});
  S.db.doc('config/lab').onSnapshot(snap=>{S.labPin=snap.exists?String(snap.data().pin||''):'';changed('lab')},()=>{});
  S.db.collection('tasks').orderBy('at','desc').limit(300).onSnapshot(snap=>{S.tasks={};snap.docs.forEach(d=>S.tasks[d.id]=Object.assign({id:d.id},d.data()));changed('tasks')},()=>{});
  S.db.collection('daynotes').onSnapshot(snap=>{S.daynotes={};snap.docs.forEach(d=>S.daynotes[d.id]=d.data());changed('daynotes')},()=>{});
  S.db.collection('presence').onSnapshot(snap=>{S.pres={};snap.docs.forEach(d=>S.pres[d.id]=d.data());if(S.view==='overview')changed('pres')},()=>{});
  S.db.collection('activity').onSnapshot(snap=>{S.acts={};snap.docs.forEach(d=>S.acts[d.id]=d.data());if(S.view==='overview')changed('acts')},()=>{});
  S.db.collection('daybatch').onSnapshot(snap=>{S.daybatch={};snap.docs.forEach(d=>S.daybatch[d.id]=d.data());syncBatches();changed('daybatch')},()=>{});
  S.db.collection('plan').onSnapshot(snap=>{S.plans={};snap.docs.forEach(d=>S.plans[d.id]=d.data());changed('plan')},()=>{});
}
const SOL_SEED=[
  {id:'naoh01',name:'NaOH 0.1 N',chem:'Sodium hydroxide',nominal:0.1,conc:'0.107209',unit:'N'},
  {id:'naoh05',name:'NaOH 0.5 N',chem:'Sodium hydroxide',nominal:0.5,conc:'0.484624',unit:'N'},
  {id:'agno301',name:'AgNO3 0.1 N',chem:'Silver nitrate (salinity)',nominal:0.1,conc:'0.095472',unit:'N'},
  {id:'koh001',name:'KOH 0.01 N',chem:'Potassium hydroxide',nominal:0.01,conc:'0.01',unit:'N'}];
const SOL_LINKS={'t03|C':'naoh01','t05|C':'agno301','t15|C':'naoh05','t20|C':'koh001','t28|C':'koh001'};
let seeding=false;
let migW=false;
let migA=false;
async function migratePair(){if(!S.cfg||!S.cfg.mAcid1||S.cfg.mPair1||!(window.LAB_ME||{}).id)return;const c=JSON.parse(JSON.stringify(S.cfg));const g=(c.products||[]).find(x=>x.id==='GM');if(g)g.microPair=true;c.mPair1=1;S.cfg.mPair1=1;try{await S.db.doc('config/main').set(c)}catch(e){S.cfg.mPair1=0}}
/* 6 Dec 2026: GM is now made with citric acid monohydrate (210.14 g/mol) instead of anhydrous (192.12).
   Acidity is shown both ways: as monohydrate (= anhydrous x 1.094) and as anhydrous. The monohydrate limit is the
   anhydrous limit x 1.094, so pass / fail is the same for every record, old or new. */
let migMo=false;async function migrateMono(){if(migMo||!S.cfg||S.cfg.mMono1||!(window.LAB_ME||{}).id)return;migMo=true;const c=JSON.parse(JSON.stringify(S.cfg));
  const p=(c.products||[]).find(x=>x.id==='GM');const t=p&&(p.tests||[]).find(x=>x.id==='t03');
  if(t&&!(t.outputs||[]).some(o=>o.key==='acidm')){const an=(t.outputs||[]).find(o=>o.key==='acid');const fx=an&&an.formula?an.formula.replace('192.12','210.14'):'C*V/30*210.14';const sc=v=>v===''||v==null?'':Math.round(Number(v)*210.14/192.12*100)/100;
    if(an)an.label='Acidity (as anhydrous)';t.outputs.unshift({key:'acidm',label:'Acidity (as monohydrate)',formula:fx,unit:'%',min:an?sc(an.min):'',max:an?sc(an.max):'',dp:2});}
  c.mMono1=1;try{await S.db.doc('config/main').set(c)}catch(e){migMo=false}}
async function migrateAcid(){migratePair();migrateMono();if(migA||!S.cfg||S.cfg.mAcid1||!(window.LAB_ME||{}).id)return;migA=true;const c=JSON.parse(JSON.stringify(S.cfg));
  [['GM','t03',5],['GCN','t53','']].forEach(([pid,tid,mn])=>{const p=(c.products||[]).find(x=>x.id===pid);const t=p&&(p.tests||[]).find(x=>x.id===tid);if(!t)return;delete t.pick;
    t.outputs=[{key:'acid',label:'Acidity',formula:'C*V/30*192.12',unit:'%',min:mn,max:'',dp:2}]});
  c.mAcid1=1;try{await S.db.doc('config/main').set(c)}catch(e){migA=false}}
let migY=false;async function migrateNoYM(){if(migY||!S.cfg||S.cfg.mNoYMwv||!(window.LAB_ME||{}).id)return;migY=true;const c=JSON.parse(JSON.stringify(S.cfg));
  (c.products||[]).filter(p=>/vinegar/i.test(p.name||'')||p.code==='WV').forEach(p=>{p.tests=(p.tests||[]).filter(t=>!(t.kind==='micro'&&/yeast|mou?ld/i.test(t.name||'')))});c.mNoYMwv=1;
  try{await S.db.doc('config/main').set(c)}catch(e){migY=false}}
let migN=false;async function migrateNov11(){if(migN||!S.cfg||S.cfg.mNov11||!(window.LAB_ME||{}).id)return;migN=true;const c=JSON.parse(JSON.stringify(S.cfg));
  (c.products||[]).forEach(p=>{(p.tests||[]).forEach(t=>{
    if(p.code==='LS'&&/acid/i.test(t.name||'')){const outs=t.outputs||[];const lim=outs.find(o=>!/correct/i.test(o.label||'')&&o.max!==''&&o.max!=null);outs.forEach(o=>{if(/correct/i.test(o.label||'')){if((o.max===''||o.max==null)&&(o.min===''||o.min==null)&&lim){o.max=lim.max;o.min=lim.min||''}}else{o.min='';o.max=''}})}
    if((p.category==='water')&&t.kind==='micro'){t.weekday=2;t.everyDays=7}})});
  c.mNov11=1;try{await S.db.doc('config/main').set(c)}catch(e){migN=false}}
async function migrateWaterWeekly(){migrateAcid();migrateNoYM();migrateNov11();if(migW||!S.cfg||S.cfg.mWaterWeekly||!(window.LAB_ME||{}).id)return;migW=true;
  const c=JSON.parse(JSON.stringify(S.cfg));(c.products||[]).filter(p=>p.category==='water').forEach(p=>(p.tests||[]).forEach(t=>{if(t.kind==='micro'&&!t.everyDays)t.everyDays=7}));c.mWaterWeekly=1;
  try{await S.db.doc('config/main').set(c)}catch(e){migW=false}}
async function seedSolutions(){if(seeding||!S.cfg||!(window.LAB_ME||{}).id)return;seeding=true;
  try{await S.db.doc('config/solutions').set({list:SOL_SEED.map(x=>Object.assign({},x,{at:Date.now(),history:[]}))});
    const c=JSON.parse(JSON.stringify(S.cfg));let n=0;(c.products||[]).forEach(p=>(p.tests||[]).forEach(t=>(t.consts||[]).forEach(k=>{const id=SOL_LINKS[t.id+'|'+k.key];if(id&&!k.sol){k.sol=id;n++}})));
    if(n)await S.db.doc('config/main').set(c)}catch(e){seeding=false}}
function restoreLogin(){
  const me=window.LAB_ME||{}; const site=me.is_owner||me.role==='admin';
  let p=Object.values(S.people).find(x=>x.uid===me.id&&x.active!==false);
  if(!p&&site){ /* website creator / admins are lab admins */
    p=Object.values(S.people).find(x=>!x.uid&&x.role==='admin'&&x.name===(me.full_name||me.username));
    p=p?Object.assign(p,{uid:me.id}):{id:uid('u'),uid:me.id,name:me.full_name||me.username||'Admin',role:'admin',canTest:true,canValidate:true,pin:'',active:true};
    S.people[p.id]=p;queueWrite('people/'+p.id,strip(p));
  }
  if(!p&&String(me.username||'').toLowerCase()==='lab'){p={id:uid('u'),uid:me.id,name:'Lab',role:'station',canTest:false,canValidate:false,pin:'',active:true};S.people[p.id]=p;queueWrite('people/'+p.id,strip(p))}
  if(p){S.me=p;S.view=(p.role==='lab'||p.role==='station')?'today':'overview'}
  else S.error='You are not in the lab team yet. Ask the lab admin to add you in Lab → People (link your website account '+(me.full_name||me.username||'')+').';
}
function patchWatch(){if(S.view!=='overview')return;const box=$('#watchBox');if(!box)return;const t=document.createElement('div');t.innerHTML=overviewView();const n=t.querySelector('#watchBox');if(n){box.innerHTML=n.innerHTML;bindCommon()}}
function changed(){ if(!S.ready)return; const a=document.activeElement; if(a&&a.closest&&a.closest('#main')&&/INPUT|TEXTAREA|SELECT/.test(a.tagName)){S.dirty=true;patchWatch();return} if($('.modal-bg')){S.dirty=true;return} S._soft=true;render()}
document.addEventListener('focusout',()=>setTimeout(()=>{if(S.dirty&&!(document.activeElement&&/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName))&&!$('.modal-bg')){S.dirty=false;S._soft=true;render()}},50));
setInterval(()=>{if(S.ready&&S.view==='overview'&&!S.dirty)changed()},15000);

/* ---------- derived ---------- */
/* Blossom and Rose water: a sample is a HEATED batch. The day is the heating (testing) day; each batch keeps the day it was prepared. */
function isHeat(p){return !!(p&&/^(BW|RW)$/i.test(p.code||''))}
function heatList(ss){return (ss.heat||[]).filter(x=>x&&x.prep&&Number(x.n)>0)}
function heatPrepOf(ss,n){let k=0;for(const x of heatList(ss)){k+=Number(x.n);if(n<=k)return x.prep}return ''}
function heatText(ss){const L=heatList(ss);return L.length?L.map(x=>x.n+' from '+niceDate(x.prep)).join(' + '):''}
function sessionSamples(sid){return Object.values(S.samples).filter(s=>s.sessionId===sid).sort((a,b)=>a.n-b.n)}
function testsOf(p,kind){return (p&&p.tests||[]).filter(t=>!kind||t.kind===kind)}
function resultOf(s,t){return (s.results||{})[t.id]||{}}
function testDone(s,t){const r=resultOf(s,t);if(t.kind==='org')return !!r.value;const outs=resOuts(t,r);return outs.length>0&&outs.every(o=>o.value!=null&&!isNaN(o.value))}
function sampleFlags(s,p){let bad=0;testsOf(p).forEach(t=>{const r=resultOf(s,t);if(t.kind==='org'){if(r.value==='Not acceptable')bad++;return}resOuts(t,r).forEach(o=>{if(o.state==='bad')bad++})});return bad}
function optFor(s,t){return !!t.optional||!!(t.requiredFrom&&s&&s.date&&s.date<t.requiredFrom)}
function sampleChemDone(s,p){const ts=testsOf(p).filter(t=>t.kind!=='micro'&&!optFor(s,t)&&testActive(s,t));const mt=!s.pairOf&&Object.values(S.samples).find(x=>x.pairOf===s.id);const mg=mt?testsOf(p).filter(t=>groupTest(t)&&!optFor(mt,t)&&testActive(mt,t)):[];return ts.length>0&&ts.every(t=>testDone(s,t))&&mg.every(t=>testDone(mt,t))}
/* tests done every N days (water micro: weekly): only due when N days passed since the last time it was done */
function lastDoneBefore(pid,tid,date){let L='';Object.values(S.samples).forEach(x=>{if(x.productId!==pid||x.date>=date)return;const p=product(pid);const t=p&&p.tests.find(y=>y.id===tid);if(t&&testDone(x,t)&&x.date>L)L=x.date});return L}
function nextDue(s,t){if(t.weekday!=null&&t.weekday!==''){let d=s.date;for(let i=0;i<7&&wday(d)!==Number(t.weekday);i++)d=addDays(d,1);if(d===s.date&&!testActive(s,t))d=addDays(d,7);return d}if(!t.everyDays)return s.date;const L=lastDoneBefore(s.productId,t.id,s.date);return L?addDays(L,Number(t.everyDays)):s.date}
/* "Done for": per pair (default), every batch, or every batch on one section only. Brix stays every batch unless set to per pair. */
let CURSEC=null;
function perBatch(t,s){if(!t)return false;const f=t.perBatch;const sec=(s&&s.sessionId&&S.sessions[s.sessionId]&&S.sessions[s.sessionId].section)||CURSEC||(S.sessions[S.sessionId]||{}).section;
  if(f===true||f==='all')return true;if(f==='SEC-1'||f==='SEC-2')return sec===f;if(f==='pair')return false;return /brix/i.test(t.name||'')}
function groupTest(t){return !!(t&&t.kind==='chem'&&(t.grouped||/salin/i.test(t.name||'')))}
function grpKey(x,m){if(m&&m[x.id])return 'g:'+m[x.id];if(x.pairOf){const h=S.samples[x.pairOf];if(h)return m&&m[h.id]?'g:'+m[h.id]:'self:'+h.id}return 'self:'+x.id}
function grpMembers(s,t){const ss=S.sessions[s.sessionId];if(!ss)return [s];const m=(ss.groups||{})[t.id]||{};const k=grpKey(s,m);return sessionSamples(ss.id).filter(x=>grpKey(x,m)===k).sort((a,b)=>(a.n||0)-(b.n||0))}
function batchLbl(x){const p=product(x.productId||(S.sessions[x.sessionId]||{}).productId);return (p?p.code:'')+x.n}
function headOf(x){return x.pairOf?S.samples[x.pairOf]||x:x}
function grpLead(s,t){return grpMembers(s,t)[0]}
function grpName(s,t){return grpMembers(s,t).map(batchLbl).join(' + ')}
const WDN=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
function wday(d){return new Date(d+'T00:00:00Z').getUTCDay()}
function isMate(s){return !!(s&&s.pairOf)}
function pairSkip(s){if(s&&s.pairOf)return true;const p=product(s.productId);return !!(p&&p.microPair&&s.n%2===0)}
function pairMate(s){return Object.values(S.samples).find(x=>x.sessionId===s.sessionId&&x.n===s.n+1)}
function microCode(s){if(String(s.code).includes('+'))return s.code;const p=product(s.productId);if(p&&p.microPair&&s.n%2===1){const ss=S.sessions[s.sessionId]||{};const m=pairMate(s);return (m||(Number(ss.batches)||0)>=s.n+1)?s.code+'+'+(s.n+1):s.code}return s.code}
function testActive(s,t){if(groupTest(t))return grpLead(s,t).id===s.id;if(isMate(s)&&!perBatch(t,s))return false;if(t.weekday!=null&&t.weekday!==''){if(s.on&&s.on[t.id])return true;if(s.off&&s.off[t.id])return false;if(testDone(s,t))return true;return wday(s.date)===Number(t.weekday)}if(t.kind==='micro'&&pairSkip(s))return false;if(!t.everyDays)return true;if(s.on&&s.on[t.id])return true;if(s.off&&s.off[t.id])return false;if(testDone(s,t))return true;return nextDue(s,t)<=s.date}
function sampleMicroPending(s,p){return testsOf(p,'micro').filter(t=>testActive(s,t)&&!testDone(s,t))}
/* a pair's second batch is tested together with the first: it counts as done when the pair is done and its own per-batch tests (Brix…) are filled */
function sampleDoneP(s,p){if(!s.pairOf)return sampleChemDone(s,p);const h=S.samples[s.pairOf];const own=testsOf(p).filter(t=>t.kind!=='micro'&&!optFor(s,t)&&testActive(s,t)&&!groupTest(t));return (!h||sampleChemDone(h,p))&&own.every(t=>testDone(s,t))}
function sessionProgress(ss){const p=product(ss.productId);const smp=sessionSamples(ss.id);const target=Math.max(Number(ss.batches)||0,smp.length);let done=smp.filter(s=>sampleDoneP(s,p)).length;let rt=0,rd=0;smp.forEach(x=>testsOf(p).filter(t=>t.kind!=='micro'&&!optFor(x,t)&&testActive(x,t)&&!groupTest(t)).forEach(t=>{rt++;if(testDone(x,t))rd++}));/* validated = every sample counted as tested: tests with nothing to test (e.g. no hardness) are not missing */if(ss.finalVal||ss.validated){done=target;rd=rt}return{target,added:smp.length,done,rt,rd,bad:smp.reduce((a,s)=>a+sampleFlags(s,p),0),micro:smp.reduce((a,s)=>a+sampleMicroPending(s,p).length,0)}}
function myTasks(){return Object.values(S.tasks).filter(t=>!t.done&&(!t.to||t.to===S.me.id))}
function factoryFor(date){const m=S.plans[date.slice(0,7)];return (m&&m.days&&m.days[date])||{}}
function planFor(date){const o=(S.daybatch||{})[date];return o&&o.items?o.items:factoryFor(date)}

/* ---------- render ---------- */
function render(){
  const root=$('#root');
  if(S.error){root.innerHTML='<div class="login"><h1>ATIC Lab</h1><div class="card">'+esc(S.error)+'</div></div>';return}
  if(!S.ready)return;
  if(!S.me){root.innerHTML=loginView();bindLogin();return}
  if(isStation())return renderStation();
  const tabs=isAdmin()?[['today','Batches',''],['history','Records',''],['micro','Micro pending',microPendingCount()||''],['tasks','Tasks','']]:[['today','Today',myTasks().length||''],['history','Records',''],['micro','Micro pending',microPendingCount()||''],['tasks','Tasks',myTasks().length||'']];
  if(isDoctor()||isAdmin())tabs.unshift(['find','Find & view','']);
  if(isDoctor())tabs.unshift(['overview','Live overview','']);
  tabs.push(['labinv','Lab Inventory · soon','']);
  if(isDoctor())tabs.push(['chem','Solutions & formulas','']);
  if(isDoctor())tabs.push(['setup','Tests & limits','']);
  if(isAdmin())tabs.push(['people','People','']);
  if(S.view==='session'&&!S.sessions[S.sessionId])S.view='today';
  const cur=S.view==='session'?(S.back||'today'):S.view;
  const __html='<div class="app"><nav class="rail" aria-label="Sections"><div class="brand"><div class="flask3d" aria-hidden="true"><i></i><b></b><b></b><b></b></div>ATIC Lab<small>Quality control · '+niceDate(today())+'</small></div>'+
    ((isDoctor()||isAdmin())?'<form id="railFind" style="margin:0 0 8px"><input id="railFindQ" type="search" placeholder="🔎 Find lot, sample, test…" aria-label="Find anything in the lab" value="'+esc(S.view==='find'?(S.fq||''):'')+'" style="width:100%;box-sizing:border-box;padding:9px 10px;border-radius:10px;border:1px solid rgba(15,110,140,.25)"></form>':'')+
    tabs.map(t=>'<button class="tab'+(cur===t[0]?' on':'')+'" data-tab="'+t[0]+'"><span>'+t[1]+'</span>'+(t[2]?'<span class="badge">'+t[2]+'</span>':'')+'</button>').join('')+
    '<div class="me"><div><div class="label">Signed in</div><b>'+esc(S.me.name)+'</b> <span class="muted small">'+esc(roleName(S.me.role))+'</span></div></div></nav><main id="main">'+viewHTML()+'</main></div>';
  /* live updates: skip if nothing on screen changed; otherwise keep scroll, open sections and expanded rows */
  const soft=S._soft;S._soft=false;
  if(soft&&__html===S._lastHTML&&root.querySelector('.app'))return;
  let keep=null;if(soft&&root.querySelector('.app')){keep={y:window.scrollY,sc:[],det:[]};root.querySelectorAll('*').forEach((el,i)=>{if(el.scrollTop||el.scrollLeft)keep.sc.push([el.tagName+'.'+el.className,el.scrollTop,el.scrollLeft])});root.querySelectorAll('details').forEach((d,i)=>keep.det.push(d.open))}
  S._lastHTML=__html;root.innerHTML=__html;
  if(keep){const seen={};keep.sc.forEach(k=>{const els=[...root.querySelectorAll(k[0].split('.')[0])].filter(el=>(el.tagName+'.'+el.className)===k[0]);const n=seen[k[0]]=(seen[k[0]]||0);const el=els[n];seen[k[0]]++;if(el){el.scrollTop=k[1];el.scrollLeft=k[2]}});root.querySelectorAll('details').forEach((d,i)=>{if(keep.det[i]!=null)d.open=keep.det[i]});window.scrollTo(0,keep.y)}
  root.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{S.view=b.dataset.tab;render()});
  const rf=$('#railFind');rf&&(rf.onsubmit=e=>{e.preventDefault();S.fq=$('#railFindQ').value.trim();S.view='find';render();const n=$('#fq');n&&n.focus()});
  bindView();presence();
  root.querySelectorAll('[data-cat]').forEach(b=>b.onclick=()=>{S.cat=b.dataset.cat;lsSet('lab.cat',S.cat);histFilter.product='';render()});
  root.querySelectorAll('[data-kind]').forEach(b=>b.onclick=()=>{S.kind=b.dataset.kind;lsSet('lab.kind',S.kind);render()});
}
let presT=0,presLast='';
function presence(force){if(!S.me||isAdmin()||!S.db)return;const ss=S.view==='session'&&S.sessions[S.sessionId];const smp=ss&&S.samples[S.sampleId];
  const v={name:S.me.name,role:S.me.role,view:S.view,cat:S.cat||'',sessionId:ss?ss.id:'',sampleId:smp?smp.id:'',testId:smp&&smp.live&&smp.live.by===S.me.id?smp.live.testId:'',at:Date.now()};
  const sig=JSON.stringify(Object.assign({},v,{at:0}));if(!force&&sig===presLast&&Date.now()-presT<45000)return;presLast=sig;presT=Date.now();S.db.doc('presence/'+S.me.id).set(v).catch(()=>{})}
setInterval(()=>presence(true),60000);
setInterval(()=>{if(S.view==='overview'&&isDoctor())patchWatch()},15000);
function where(v){const ss=v.sessionId&&S.sessions[v.sessionId];const p=ss&&product(ss.productId);const smp=v.sampleId&&S.samples[v.sampleId];const t=smp&&p&&(p.tests||[]).find(x=>x.id===v.testId);
  const names={find:'Find & view',today:'Today',history:'Records',micro:'Micro pending',tasks:'Tasks',chem:'Solutions & formulas',setup:'Tests & limits',people:'People',overview:'Live overview',labinv:'Lab Inventory'};
  if(ss)return '<b>'+esc(p?p.name:'Record')+'</b> · '+esc(ss.section||'')+(ss.lot?' · lot '+esc(ss.lot):'')+(smp?' · sample <b class="mono">'+esc(smp.code)+'</b>':'')+(t?' · typing <b>'+esc(t.name)+'</b>':'');
  return esc(names[v.view]||v.view)+(v.cat&&v.view==='today'?' · '+esc(catLabel(v.cat)):'')}
function roleName(r){return r==='admin'?'Admin':r==='doctor'?'Lab manager':r==='station'?'Lab account':'Lab technician'}
function renderStation(){
  const root=$('#root');
  if(!['today','session','micro','history','chem','labinv'].includes(S.view))S.view='today';
  const cur=S.view==='session'?(S.back||'today'):S.view;const mp=microPendingCount();
  const tabs=[['today','Testing',Object.values(S.tasks).filter(t=>!t.done).length||''],['micro','Micro to read',mp||''],['history','Records',''],['chem','Solutions & formulas',''],['labinv','Lab Inventory · soon','']];
  root.innerHTML='<div class="station"><header class="stbar"><div class="stbrand"><div class="flask3d" aria-hidden="true"><i></i><b></b><b></b><b></b></div><div><b>ATIC Lab</b><small>'+niceDate(today())+'</small></div></div><nav class="sttabs" aria-label="Sections">'+
    tabs.map(t=>'<button class="sttab'+(cur===t[0]?' on':'')+'" data-tab="'+t[0]+'">'+t[1]+(t[2]?'<span class="badge">'+t[2]+'</span>':'')+'</button>').join('')+'</nav></header><main id="main">'+viewHTML()+'</main></div>';
  root.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{S.view=b.dataset.tab;render()});
  bindView();presence();
  root.querySelectorAll('[data-cat]').forEach(b=>b.onclick=()=>{S.cat=b.dataset.cat;lsSet('lab.cat',S.cat);histFilter.product='';render()});
  root.querySelectorAll('[data-kind]').forEach(b=>b.onclick=()=>{S.kind=b.dataset.kind;lsSet('lab.kind',S.kind);render()});
}
function labInvView(){return '<h1>Lab Inventory</h1><div class="card" style="text-align:center;padding:48px 24px"><div style="font-size:52px;line-height:1">🧪</div><h2 style="margin:14px 0 6px">Coming soon</h2><p class="muted" style="max-width:460px;margin:0 auto">Here the lab will keep its stock: chemicals, reagents, media, glassware and consumables, with quantities, expiry dates and what needs ordering.</p></div>'}
function viewHTML(){
  switch(S.view){
    case 'overview':return overviewView();
    case 'session':return sessionView();
    case 'history':return historyView();
    case 'micro':return microView();
    case 'tasks':return tasksView();
    case 'setup':return setupView();
    case 'chem':return chemView();
    case 'people':return peopleView();
    case 'find':return findView();
    case 'labinv':return labInvView();
    default:return todayView();
  }
}
function bindView(){({overview:bindOverview,session:bindSession,history:bindHistory,micro:bindMicro,tasks:bindTasks,setup:bindSetup,chem:bindChem,people:bindPeople,find:bindFind}[S.view]||bindToday)()}

/* ---------- login ---------- */
let pick=null;
function loginView(){
  const ps=Object.values(S.people).filter(p=>p.active!==false).sort((a,b)=>a.name.localeCompare(b.name));
  if(!ps.length)return '<div class="login"><h1>ATIC Lab</h1><div class="card stack"><p>No people are set up yet. Ask Claude or the admin to add the lab team.</p></div></div>';
  return '<div class="login"><div><h1>ATIC Lab</h1><p class="muted">Pick your name and enter your PIN.</p></div><div class="people-pick">'+
    ps.map(p=>'<button data-pick="'+p.id+'" class="'+(pick===p.id?'on':'')+'">'+esc(p.name)+'</button>').join('')+'</div>'+
    '<form id="loginf" class="row"><input id="pin" type="password" inputmode="numeric" placeholder="PIN" autocomplete="off" style="flex:1"><button class="primary" type="submit">Sign in</button></form><p id="lerr" class="small" style="color:var(--bad)"></p></div>';
}
function bindLogin(){
  document.querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>{pick=b.dataset.pick;render();setTimeout(()=>$('#pin')&&$('#pin').focus(),0)});
  const f=$('#loginf');if(!f)return;
  f.onsubmit=e=>{e.preventDefault();const p=S.people[pick];if(!p){$('#lerr').textContent='Pick your name first.';return}
    if(String(p.pin||'')!==$('#pin').value.trim()){$('#lerr').textContent='That PIN does not match '+p.name+'.';return}
    S.me=p;lsSet('atic-lab-me',p.id);S.view=p.role==='lab'?'today':'overview';pick=null;render()};
}

/* ---------- modal ---------- */
function modal(html,onMount){const bg=document.createElement('div');bg.className='modal-bg';bg.innerHTML='<div class="modal" role="dialog" aria-modal="true">'+html+'</div>';document.body.appendChild(bg);
  const close=()=>{bg.remove();if(S.dirty){S.dirty=false;render()}};bg.addEventListener('click',e=>{if(e.target===bg)close()});bg.querySelectorAll('[data-close]').forEach(b=>b.onclick=close);onMount&&onMount(bg,close);const f=bg.querySelector('input,textarea,select');f&&f.focus();return close}
function pinCheck(personId,pin){return !!S.people[personId];const p=S.people[personId];if(!p)return false;const v=String(pin||'').trim();if(!v)return false;const own=String(p.pin||'');return own?own===v:!!(S.labPin&&S.labPin===v)}

/* ---------- uploads ---------- */
async function uploadFiles(files){
  const out=[];
  if(!files||!files.length)return out;
  if(!S.assets){toast('File uploads are not available on this device.');return out}
  for(const f of files){try{const r=await S.assets.upload(f);out.push({id:r.id,url:r.url,name:f.name,type:r.contentType})}catch(e){toast('Could not upload '+f.name+': '+(e.code||e.message))}}
  return out;
}
function filesHTML(fs){if(!fs||!fs.length)return'';return '<div class="thumbs">'+fs.map(f=>/^image\//.test(f.type||'')?'<a href="'+esc(f.url)+'" target="_blank" rel="noopener"><img src="'+esc(f.url)+'" alt="'+esc(f.name)+'"></a>':'<a href="'+esc(f.url)+'" target="_blank" rel="noopener">'+esc(f.name)+'</a>').join('')+'</div>'}

/* ---------- TODAY ---------- */
function todayView(){
  const d=viewDay();const note=S.daynotes[d];
  const plan=planFor(d);
  const sess=Object.values(S.sessions).filter(s=>s.date===d&&inCat(s)).sort((a,b)=>(a.createdAt||0)-(b.createdAt||0));
  const started=new Set(sess.map(s=>s.productId+'|'+s.section));
  const planned=Object.keys(plan).map(k=>{const[pc,sec]=k.split('|');const p=(S.cfg.products||[]).find(x=>x.code===pc);return{key:k,p,sec,batches:plan[k]}}).filter(x=>x.p&&(catSel()==='all'||catOfP(x.p)===catSel()));
  const tasks=isStation()?Object.values(S.tasks).filter(t=>!t.done).sort((a,b)=>b.at-a.at):myTasks();
  const assigned=isStation()?[]:Object.values(S.samples).filter(s=>inCat(s)&&s.assignedTo===S.me.id&&!sampleChemDone(s,product(s.productId)));
  const isPast=d<today();
  let h='<div class="stack">'+catBar()+'<div class="daynav"><button type="button" data-dnav="-1" aria-label="Day before">◀</button><b>'+(isPast?niceDate(d):'Today · '+niceDate(d))+'</b><button type="button" data-dnav="1" aria-label="Next day"'+(isPast?'':' disabled')+'>▶</button>'+(isPast?'<button type="button" class="ghost" data-dnav="0">Back to today</button>':'')+'<input type="date" id="dpick" max="'+today()+'" value="'+d+'" aria-label="Pick a day"></div>'+
    (isPast?'<div class="note-banner">You are on <b>'+niceDate(d)+'</b>. Results typed for this day now are marked <b>Filled late</b>.</div>':'')+
    '<div class="row between"><h1>'+esc(catLabel(catSel()))+' · '+niceDate(d)+'</h1>'+(isAdmin()?'<span class="pill acc">Admin view · you see and correct, the lab tests</span>':'<button class="primary" id="newSess">Start testing</button>')+'</div>';
  if(note&&note.text)h+='<div class="note-banner"><div class="label">Note from '+esc(person(note.by).name)+' · '+hhmm(note.at)+'</div>'+esc(note.text).replace(/\n/g,'<br>')+'</div>';
  if(tasks.length||assigned.length){h+='<div class="card stack forlab"><h3>'+(isStation()?'Lab tasks':'For you')+'</h3>'+tasks.map(t=>'<div class="row between"><span>'+(isStation()&&t.to?'<b>'+esc(person(t.to).name.split(' ')[0])+':</b> ':'')+esc(t.text)+'<br><span class="small muted">by <b>'+esc(person(t.from).name)+'</b> · '+hhmm(t.at)+'</span>'+(t.sessionId&&S.sessions[t.sessionId]?' <span class="muted small">· '+esc(sessLabel(S.sessions[t.sessionId]))+'</span>':'')+'</span><button class="ghost" data-taskdone="'+t.id+'">Mark done</button></div>').join('')+
    assigned.map(s=>'<div class="row between"><span>Sample <b class="mono">'+esc(s.code)+'</b> assigned to you</span><button class="ghost" data-open-sample="'+s.id+'">Open</button></div>').join('')+'</div>'}
  const todo=planned.filter(x=>!started.has(x.p.id+'|'+x.sec));
  if(isFri(d))h+='<div class="note-banner">Friday · the factory is off. Micro plates that are due today are read on Saturday.</div>';
  const ov=(S.daybatch||{})[d];
  if(isDoctor())h+=batchEditor(d);
  else if(todo.length)h+='<div class="card stack"><div class="row between"><h3>Production plan for today</h3><span class="muted small">'+(ov?'Sent by '+esc(person(ov.by).name):'From the factory plan')+'</span></div>'+todo.map(x=>'<div class="row between"><span><b>'+esc(x.p.name)+'</b> · '+esc(x.sec)+' · <span class="num">'+x.batches+'</span> batches</span><button data-start="'+x.key+'">Start</button></div>').join('')+'</div>';
  if(catSel()!=='product'&&!isAdmin()){const ps=(S.cfg.products||[]).filter(p=>catSel()==='all'?catOfP(p)!=='product':catOfP(p)===catSel());if(ps.length)h+='<div class="card stack"><h3>Start a test</h3><div class="quick">'+ps.map(p=>'<button class="qbtn" data-startp="'+p.id+'"><b>'+esc(p.name)+'</b><span class="small muted">'+testsOf(p).filter(t=>t.kind!=='micro').length+' chemical · '+testsOf(p,'micro').length+' micro</span></button>').join('')+'</div></div>'}
  h+='<h2>'+(isAdmin()?'Records today':'Open today')+'</h2>';
  if(!sess.length)h+='<div class="card muted">Nothing started yet. Press <b>Start testing</b> or start one of the planned products above.</div>';
  else h+='<div class="grid">'+sess.map(sessCard).join('')+'</div>';
  return h+'</div>';
}
function batchEditor(d){const items=planFor(d);const ov=(S.daybatch||{})[d];const prods=(S.cfg.products||[]).filter(p=>catOfP(p)==='product');
  const started=new Set(Object.values(S.sessions).filter(s=>s.date===d).map(s=>s.productId+'|'+s.section));
  return '<div class="card stack batched"><div class="row between"><h3>'+(d<today()?'Batches · '+niceDate(d):'Batches today')+'</h3><span class="small muted">'+(ov?'Sent by '+esc(person(ov.by).name)+' · '+hhmm(ov.at):'From the factory plan · change and press Send')+'</span></div>'+
  Object.keys(items).map(k=>{const[pc,sec]=k.split('|');const p=(S.cfg.products||[]).find(x=>x.code===pc);const st=p&&started.has(p.id+'|'+sec);return '<div class="row brow"><b style="flex:1">'+esc(p?p.name:pc)+'</b><span>'+esc(sec)+'</span><input class="num" type="number" min="0" data-bk="'+esc(k)+'" value="'+esc(items[k])+'" style="width:90px"> batches'+(st?'<span class="pill ok">Started</span>':isAdmin()?'<span class="pill">Not started</span>':'<button data-start="'+esc(k)+'">Start</button>')+'<button class="ghost danger" data-bdel="'+esc(k)+'" title="Remove">×</button></div>'}).join('')+
  '<div class="row brow"><select id="ba-p">'+prods.map(p=>'<option value="'+esc(p.code)+'">'+esc(p.name)+'</option>').join('')+'</select><select id="ba-s">'+(S.cfg.sections||['SEC-1','SEC-2']).map(x=>'<option>'+esc(x)+'</option>').join('')+'</select><input id="ba-n" class="num" type="number" min="0" placeholder="batches" style="width:90px"><button id="ba-add">+ Add</button></div>'+
  '<div class="row" style="justify-content:flex-end">'+(ov?'<button class="ghost" id="ba-reset">Use the factory plan again</button>':'')+'<button class="primary" id="ba-send">Send to the lab</button></div></div>'}
function bindBatch(){const d=viewDay();const box=$('.batched');if(!box)return;const cur=()=>{const o={};box.querySelectorAll('[data-bk]').forEach(i=>{o[i.dataset.bk]=Number(i.value)||0});return o};
  const syncRecs=items=>Object.values(S.sessions).filter(x=>x.date===d).forEach(x=>{const p=product(x.productId);const k=p&&(p.code+'|'+x.section);if(k&&items[k]!=null&&Number(items[k])!==Number(x.batches)){x.batches=Number(items[k]);x.batchesAt=Date.now();saveSession(x)}});
  const save=items=>(syncRecs(items),S.db.doc('daybatch/'+d)).set({items,by:S.me.id,at:Date.now()}).then(()=>{S.daybatch=S.daybatch||{};S.daybatch[d]={items,by:S.me.id,at:Date.now()};S.dirty=false;render();toast('Batches sent to the lab')},e=>toast('Could not save: '+(e.code||e.message)));
  $('#ba-send').onclick=()=>save(cur());
  $('#ba-add').onclick=()=>{const n=Number($('#ba-n').value)||0;if(!n){toast('Type the number of batches');return}const o=cur();o[$('#ba-p').value+'|'+$('#ba-s').value]=n;save(o)};
  box.querySelectorAll('[data-bdel]').forEach(b=>b.onclick=()=>{const o=cur();delete o[b.dataset.bdel];save(o)});
  const r=$('#ba-reset');r&&(r.onclick=()=>S.db.doc('daybatch/'+d).delete().then(()=>{delete S.daybatch[d];render();toast('Back to the factory plan')}));}
function sessLabel(s){const p=product(s.productId);return (p?p.name:'?')+' · '+s.section+' · Lot '+(s.lot||'–')}
function canDelOut(s){return (isStation()||isDoctor())&&(isDoctor()||!(s.validated||s.finalVal))}
function delRecord(ss){return Promise.all(sessionSamples(ss.id).map(x=>S.db.doc('samples/'+x.id).delete().then(()=>delete S.samples[x.id]))).then(()=>S.db.doc('sessions/'+ss.id).delete()).then(()=>{delete S.sessions[ss.id];render();logAct('deleted the record <b>'+esc((product(ss.productId)||{}).name||'')+'</b> '+esc(ss.section||'')+(ss.lot?' lot '+esc(ss.lot):''));toast('Record deleted')},e=>toast('Could not delete: '+(e.code||e.message)))}
function sessCard(s){return canDelOut(s)?'<div class="stack" style="gap:4px">'+sessCard0(s)+'<div class="row" style="justify-content:flex-end;gap:6px"><button class="ghost small" data-redo="'+s.id+'">Delete and redo</button><button class="ghost danger small" data-deloutside="'+s.id+'">Delete</button></div></div>':sessCard0(s)}
function sessCard0(s){const p=product(s.productId);const pr=sessionProgress(s);const pct=pr.target?Math.round(100*pr.done/pr.target):0;
  return '<button class="card stack" style="text-align:left;cursor:pointer" data-open-session="'+s.id+'"><div class="row between"><h3>'+esc(p?p.name:'?')+'</h3>'+statusPill(s)+'</div>'+(heatText(s)?'<div class="small" style="color:#8a5a00">🔥 heated: '+esc(heatText(s))+'</div>':'')+
  '<div class="row small muted"><span>'+esc(s.section)+'</span><span>Lot <span class="num">'+esc(s.lot||'–')+'</span></span><span>'+niceDate(s.date)+'</span></div>'+
  '<div class="bar"><i style="width:'+pct+'%"></i></div><div class="row small"><span class="num">'+pr.done+' / '+pr.target+'</span> samples tested'+(!(s.finalVal||s.validated)&&pr.rt&&pr.rd<pr.rt?'<span class="muted">· '+pr.rd+' / '+pr.rt+' results in</span>':'')+(pr.bad?'<span class="pill bad">'+pr.bad+' out of limit</span>':'')+(pr.micro?'<span class="pill warn">'+pr.micro+' micro pending</span>':'')+'</div></button>'}
function statusPill(s){const mg=microGroups(s);const mv=mg.filter(g=>(s.microVal||{})[g.day]).length;if(s.finalVal)return'<span class="pill ok">Fully validated</span>';if(s.validated)return'<span class="pill ok">Chemical validated</span>'+(mg.length?' <span class="pill '+(mv===mg.length?'ok':'warn')+'">Micro '+mv+'/'+mg.length+'</span>':'');if(s.tested&&s.tested.length)return'<span class="pill acc">Tested</span>';return'<span class="pill">In progress</span>'}
function bindToday(){
  document.querySelectorAll('[data-dnav]').forEach(b=>b.onclick=()=>{const n=Number(b.dataset.dnav);S.day=n===0?'':addDays(viewDay(),n);if(S.day>=today())S.day='';render()});
  const dp=$('#dpick');dp&&(dp.onchange=()=>{S.day=dp.value&&dp.value<today()?dp.value:'';render()});
  const n=$('#newSess');n&&(n.onclick=()=>{const p=(S.cfg.products||[]).find(p=>catSel()==='all'||catOfP(p)===catSel());newSessionModal(p?{productId:p.id,section:catSel()==='product'||catSel()==='all'?'':'Lab'}:{})});
  document.querySelectorAll('[data-startp]').forEach(b=>b.onclick=()=>newSessionModal({productId:b.dataset.startp,section:'Lab'}));
  bindBatch();
  document.querySelectorAll('[data-start]').forEach(b=>b.onclick=()=>{const[pc,sec]=b.dataset.start.split('|');const p=S.cfg.products.find(x=>x.code===pc);newSessionModal({productId:p.id,section:sec,batches:planFor(viewDay())[b.dataset.start]})});
  bindCommon();
}
function bindCommon(){
  document.querySelectorAll('[data-frep]').forEach(b=>b.onclick=()=>{const[sid,k,day,fm]=b.dataset.frep.split('|');const ss=S.sessions[sid];if(ss)report(ss,k,day,fm)});
  document.querySelectorAll('[data-deloutside]').forEach(b=>b.onclick=function(){const ss=S.sessions[b.dataset.deloutside];if(!ss)return;if(!this.dataset.armed){this.dataset.armed=1;const n=sessionSamples(ss.id).length;this.textContent='Press again to delete'+(n?' it and its '+n+' sample'+(n>1?'s':''):'');return}this.disabled=true;delRecord(ss)});
  document.querySelectorAll('[data-redo]').forEach(b=>b.onclick=function(){const ss=S.sessions[b.dataset.redo];if(!ss)return;if(!this.dataset.armed){this.dataset.armed=1;const n=sessionSamples(ss.id).length;this.textContent='Press again: delete'+(n?' its '+n+' sample'+(n>1?'s':''):'')+' and start again';return}
    this.disabled=true;const pre={productId:ss.productId,section:ss.section,lot:ss.lot,date:ss.date,batches:ss.batches};delRecord(ss).then(()=>{if(!S.sessions[ss.id])newSessionModal(pre)})});
  document.querySelectorAll('[data-open-session]').forEach(b=>b.onclick=()=>{S.sessionId=b.dataset.openSession;S.sampleId=null;S.back=S.view==='session'?S.back:S.view;S.view='session';render()});
  document.querySelectorAll('[data-open-sample]').forEach(b=>b.onclick=()=>{const s=S.samples[b.dataset.openSample];if(!s)return;S.sessionId=s.sessionId;S.sampleId=s.id;S.back=S.view==='session'?S.back:S.view;S.view='session';render()});
  document.querySelectorAll('[data-taskdone]').forEach(b=>b.onclick=()=>{const t=S.tasks[b.dataset.taskdone];t.done=true;t.doneBy=S.me.id;t.doneAt=Date.now();queueWrite('tasks/'+t.id,strip(t));render()});
}
function lastLot(pid){const s=Object.values(S.sessions).filter(x=>x.productId===pid&&x.lot).sort((a,b)=>(b.createdAt||0)-(a.createdAt||0))[0];return s?s.lot:''}
function newSessionModal(pre){
  pre=pre||{};
  const prods=(S.cfg.products||[]);
  const cats={product:'Products',water:'Water',swab:'Swabs',raw:'Raw materials'};
  const opts=Object.keys(cats).map(c=>{const ps=prods.filter(p=>(p.category||'product')===c);return ps.length?'<optgroup label="'+cats[c]+'">'+ps.map(p=>'<option value="'+p.id+'"'+(pre.productId===p.id?' selected':'')+'>'+esc(p.name)+'</option>').join('')+'</optgroup>':''}).join('');
  modal('<h2>Start testing</h2><form id="nsf" class="stack">'+
    '<label class="field"><span>What are you testing?</span><select id="ns-p">'+opts+'</select></label>'+
    '<div class="row"><label class="field" style="flex:1"><span>Filling date (sample taken)</span><input id="ns-d" type="date" max="'+today()+'" value="'+(pre.date||viewDay())+'"></label>'+
    '<label class="field" style="flex:1"><span>Section</span><select id="ns-s">'+(S.cfg.sections||['SEC-1','SEC-2']).concat(['Lab','Other']).map(x=>'<option'+(pre.section===x?' selected':'')+'>'+x+'</option>').join('')+'</select></label></div>'+
    '<div class="row"><label class="field" style="flex:1"><span>Lot number</span><input id="ns-l" class="num" value="'+esc(pre.lot||lotOf(viewDay()))+'"></label>'+
    '<label class="field" style="flex:1"><span>Batches / samples expected</span><input id="ns-b" type="number" min="0" class="num" value="'+(pre.batches||'')+'"></label></div>'+
    '<div class="row" id="ns-pe"><label class="field" style="flex:1"><span>Production date</span><input id="ns-pd" type="date" value="'+today()+'"></label><label class="field" style="flex:1"><span>Expiry date</span><input id="ns-ed" type="date" required></label></div>'+
    '<label class="field"><span>Tank number (optional, used for every sample unless changed)</span><input id="ns-t" placeholder="e.g. 4"></label>'+
    '<p class="small muted" id="ns-hint"></p>'+
    '<div class="row" style="justify-content:flex-end"><button type="button" data-close>Cancel</button><button class="primary" type="submit">Start</button></div></form>',(bg,close)=>{
      const hint=()=>{const ll=lastLot(bg.querySelector('#ns-p').value);bg.querySelector('#ns-hint').textContent=ll?'Last lot used for this product: '+ll:''};hint();
      const peBox=bg.querySelector('#ns-pe'),ed=bg.querySelector('#ns-ed');const pe=()=>{const on=needsPE(product(bg.querySelector('#ns-p').value));peBox.style.display=on?'':'none';ed.required=on};pe();
      bg.querySelector('#ns-p').onchange=()=>{hint();pe()};
      const ld=bg.querySelector('#ns-l');let lotTouched=false;ld.oninput=()=>lotTouched=true;bg.querySelector('#ns-d').onchange=e=>{if(!lotTouched)ld.value=lotOf(e.target.value)};
      bg.querySelector('#nsf').onsubmit=e=>{e.preventDefault();
        const s={id:uid('s'),productId:bg.querySelector('#ns-p').value,date:bg.querySelector('#ns-d').value||viewDay(),section:bg.querySelector('#ns-s').value,lot:bg.querySelector('#ns-l').value.trim(),batches:Number(bg.querySelector('#ns-b').value)||0,tank:bg.querySelector('#ns-t').value.trim(),prod:needsPE(product(bg.querySelector('#ns-p').value))?bg.querySelector('#ns-pd').value:'',exp:needsPE(product(bg.querySelector('#ns-p').value))?bg.querySelector('#ns-ed').value:'',createdBy:S.me.id,createdAt:Date.now(),tested:[],validated:null};
        saveSession(s);close();S.sessionId=s.id;S.sampleId=null;S.back=S.view==='session'?S.back:S.view;S.view='session';render()}})
}

/* ---------- SESSION (testing) ---------- */
function sessionView(){
  const ss=S.sessions[S.sessionId];const p=product(ss.productId);
  const smp=sessionSamples(ss.id);const pr=sessionProgress(ss);
  if(!S.sampleId||!S.samples[S.sampleId]||S.samples[S.sampleId].sessionId!==ss.id)S.sampleId=smp[0]?smp[0].id:null;
  const left=Math.max(0,(Number(ss.batches)||0)-smp.length);
  let h='<div class="stack"><div class="row between"><button class="ghost" data-tab-back>← Back</button><div class="row">'+statusPill(ss)+'<button id="stickers">Print sample stickers</button></div></div>'+(isAdmin()?'<div class="note-banner small">Admin view: you can correct any value here. Testing is done by the lab.</div>':'');
  h+='<div class="session-head"><div><div class="label">'+esc(catName(p))+'</div><h1>'+esc(p?p.name:'?')+'</h1></div>'+
    kv(isHeat(p)?'Heated and tested on':'Filling date',niceDate(ss.date))+(ss.prod||ss.exp?kv('Production',ss.prod?niceDate(ss.prod):'–')+kv('Expiry',ss.exp?niceDate(ss.exp):'–'):'')+kv('Section',ss.section)+kv('Lot',ss.lot||'–','lot')+kv('Batches',ss.batches||'–','batches')+kv('Tank',ss.tank||'–','tank')+
    (ss.validated&&!isDoctor()?'':'<button class="ghost" id="editSess">Edit details</button>')+'</div>';
  if(ss.note)h+='<div class="note-banner small" style="margin:6px 0">📝 '+esc(ss.note)+'</div>';
  if(isHeat(p)){const L=heatList(ss),ed=!ss.validated||isDoctor();
    h+='<div class="card" style="border-left:4px solid #d4a017;background:#fffaf0"><div class="row between"><div><b>🔥 Heated batches tested today</b><div class="small muted">Blossom and Rose water: whatever is used the next day is heated, and every heated batch is one sample. Say how many batches were heated and the day they were prepared.</div></div><b class="num" style="font-size:18px">'+(L.reduce((t,x)=>t+Number(x.n),0)||0)+' batches</b></div>'+
      '<div class="row" style="flex-wrap:wrap;gap:6px;margin-top:8px">'+(L.length?L.map((x,i)=>'<span class="pill" style="background:#fff;border:1px solid #e7c98a;font-size:13px"><b>'+x.n+'</b> prepared '+esc(niceDate(x.prep))+(ed?' <a href="#" data-heatdel="'+i+'" style="color:#b42318;text-decoration:none">✕</a>':'')+'</span>').join(''):'<span class="small muted">None yet.</span>')+'</div>'+
      (ed?'<div class="row" style="gap:6px;margin-top:8px;flex-wrap:wrap"><label class="row small">Prepared on <input type="date" id="heatPrep" style="padding:5px"></label><label class="row small">Batches <input type="number" id="heatN" min="1" step="1" style="width:70px;padding:5px"></label><button id="heatAdd">Add heated batches</button></div>':'')+'</div>'}
  const pairP=p&&p.microPair;const vis=pairP?smp.filter(x=>!x.pairOf).length:smp.length,tot=pairP?Math.ceil((ss.batches||smp.length)/2):(ss.batches||smp.length);
  h+='<div class="card row between"><div class="row"><b class="num" style="font-size:18px">'+vis+' of '+tot+'</b><span>samples added'+(pairP?' (2 batches each)':'')+'</span>'+(left?'<span class="pill warn">'+left+' left to add</span>':'<span class="pill ok">All batches sampled</span>')+'<span class="muted">·</span><span class="num">'+pr.done+'</span> fully tested'+(pr.bad?'<span class="pill bad">'+pr.bad+' out of limit</span>':'')+'</div><button class="primary" id="addSample">'+(left?'Add sample '+(p?p.code:'')+(smp.length+1)+(p&&p.microPair&&(Number(ss.batches)||0)>=smp.length+2?'+'+(smp.length+2):''):'Add extra sample')+'</button></div>';
  if(!smp.length){h+='<div class="card muted">No samples yet. Press <b>Add sample</b> for each batch you take a sample from.</div>'+signoffHTML(ss,smp)+'</div>';return h}
  const cur=S.samples[S.sampleId];
  h+=groupEditor(ss,p);
  h+='<div class="work"><div class="samples" role="list">'+smp.filter(x=>!x.pairOf).map(s=>{const mt=Object.values(S.samples).find(x=>x.pairOf===s.id);const f=sampleFlags(s,p)+(mt?sampleFlags(mt,p):0);const d=sampleChemDone(s,p)&&(!mt||sampleChemDone(mt,p));const live=s.live&&Date.now()-s.live.at<90000&&s.live.by!==S.me.id;
      return '<button class="sbtn'+(s.id===S.sampleId?' on':'')+'" data-sample="'+s.id+'"><span><b>'+esc(s.code)+'</b>'+(s.extra?' <span class="pill warn">extra</span>':'')+'<br><span class="small muted">'+(s.prepDate?'Prepared '+esc(niceDate(s.prepDate)):s.tank?'Tank '+esc(s.tank):'Batch '+esc(s.batch||s.n))+(live?' · <span class="live-dot"></span> '+esc(person(s.live.by).name.split(' ')[0]):'')+'</span></span>'+
      (f?'<span class="pill bad">'+f+'</span>':d?'<span class="pill ok">Done</span>':'<span class="pill">Open</span>')+'</button>'}).join('')+'</div>';
  h+='<div class="card" id="sampleForm">'+sampleForm(cur,p,ss)+'<div class="savebar"><button class="primary" id="saveRes">Save results</button><span class="small muted" id="savedAt">'+(cur.savedAt?'Saved at '+hhmm(cur.savedAt):'Results also save by themselves as you type')+'</span></div>'+((isDoctor()||!ss.validated)?'<div class="row" style="justify-content:flex-end;margin-top:10px"><button class="ghost danger small" id="delSample">Delete sample '+esc(cur.code)+'</button></div>':'')+'</div>';
  h+='<div class="side">'+notesPanel(cur)+'</div></div>';
  h+=signoffHTML(ss,smp);
  return h+'</div>';
}
function groupEditor(ss,p){const all=grpBatches(ss);const gts=testsOf(p).filter(groupTest);if(!gts.length||all.length<2)return '';const can=!ss.validated||isDoctor();
  return gts.map(t=>{const seen=new Set(),txt=[];all.forEach(x=>{const g=grpMembers(x,t);if(seen.has(g[0].id))return;seen.add(g[0].id);txt.push(g.map(batchLbl).join('+'))});
    return '<details class="card grped" '+(S.grpOpen===t.id?'open':'')+' data-grp="'+t.id+'"><summary><b>'+esc(t.name)+': which batches are done together?</b> <span class="small muted">'+esc(txt.join(' · '))+'</span></summary>'+
      (can?'<div class="row small" style="margin:8px 0;flex-wrap:wrap">Quick: <button type="button" class="ghost small" data-gq="pair">Like the pairs</button><button type="button" class="ghost small" data-gq="1">Each batch alone</button><button type="button" class="ghost small" data-gq="2">Every 2</button><button type="button" class="ghost small" data-gq="3">Every 3</button><button type="button" class="ghost small" data-gq="4">Every 4</button><button type="button" class="ghost small" data-gq="all">All together</button></div>':'')+
      '<div class="row" style="flex-wrap:wrap;gap:8px">'+all.map(x=>{const m=(ss.groups||{})[t.id]||{};return '<label class="row small" style="gap:4px;border:1px solid rgba(15,110,140,.2);border-radius:8px;padding:4px 8px"><b class="mono">'+esc(batchLbl(x))+'</b><select data-gs="'+x.id+'"'+(can?'':' disabled')+'><option value="">'+(x.pairOf?'with its pair':'alone / its pair')+'</option>'+'ABCDEFGHIJKL'.split('').map(g=>'<option value="'+g+'"'+(m[x.id]===g?' selected':'')+'>Group '+g+'</option>').join('')+'</select></label>'}).join('')+'</div>'+
      '<p class="small muted" style="margin:6px 0 0">Batches in the same group get one '+esc(t.name)+' result, typed in the first batch of the group. Example: GM1+GM2+GM3 in Group A, GM4+GM5+GM6 in Group B.</p></details>'}).join('')}
function bindGroupJoin(ss){document.querySelectorAll('[data-gjoin]').forEach(b=>b.onclick=()=>{const tid=b.dataset.gt,me=S.samples[b.dataset.gself],x=S.samples[b.dataset.gjoin];if(!me||!x)return;const t0={id:tid,kind:'chem',grouped:true};
    const all=grpBatches(ss);const cur=(ss.groups||{})[tid]||{};const m={};all.forEach(y=>{const k=grpKey(y,cur);m[y.id]=k});// explicit group per batch
    const letters='ABCDEFGHIJKLMNOPQRSTUVWXYZ';const map={};let i=0;const out={};all.forEach(y=>{const k=m[y.id];if(!(k in map))map[k]=letters[i++];out[y.id]=map[k]});
    const mine=out[me.id];if(out[x.id]===mine){const used=new Set(Object.values(out));out[x.id]=letters.split('').find(c=>!used.has(c))}else out[x.id]=mine;
    ss.groups=Object.assign({},ss.groups,{[tid]:out});saveSession(ss);render();toast('Salinity: '+grpName(me,t0))})}
function bindGroups(ss){bindGroupJoin(ss);document.querySelectorAll('[data-grp]').forEach(box=>{const tid=box.dataset.grp;box.addEventListener('toggle',()=>{if(box.open)S.grpOpen=tid});
  const all=grpBatches(ss);const put=m=>{ss.groups=Object.assign({},ss.groups,{[tid]:m});S.grpOpen=tid;saveSession(ss);render();toast('Groups saved')};
  box.querySelectorAll('[data-gs]').forEach(sel=>sel.onchange=()=>{const m=Object.assign({},(ss.groups||{})[tid]);if(sel.value)m[sel.dataset.gs]=sel.value;else delete m[sel.dataset.gs];put(m)});
  box.querySelectorAll('[data-gq]').forEach(b=>b.onclick=()=>{const q=b.dataset.gq;const m={};const L='ABCDEFGHIJKLMNOPQRSTUVWXYZ';if(q==='pair'){}else if(q==='all')all.forEach(x=>m[x.id]='A');else{const k=Number(q);all.forEach((x,i)=>m[x.id]=L[Math.floor(i/k)])}put(m)})})}
function catName(p){return ({product:'Product',water:'Water',swab:'Swab',raw:'Raw material'})[(p&&p.category)||'product']}
const CATS=[['product','Products from the line'],['water','Water'],['swab','Swabs'],['raw','Raw materials']];
function catSel(){return S.cat||(S.cat=lsGet('lab.cat')||'product')}
function kindSel(){return S.kind||(S.kind=lsGet('lab.kind')||'all')}
function catOfP(p){return (p&&p.category)||'product'}
function catOfS(x){return catOfP(product(x.productId))}
function inCat(x){const c=catSel();return c==='all'||catOfS(x)===c}
function catLabel(c){return c==='all'?'All':(CATS.find(x=>x[0]===c)||[,''])[1]}
function kindOk(t){const k=kindSel();return !t||k==='all'||(k==='micro'?t.kind==='micro':t.kind!=='micro')}
function catBar(){const d=today();const cnt=c=>Object.values(S.sessions).filter(x=>x.date===d&&(c==='all'||catOfS(x)===c)).length;
  return '<div class="catbar" role="tablist" aria-label="Category">'+CATS.concat([['all','All']]).map(([k,n])=>'<button class="cat'+(catSel()===k?' on':'')+'" data-cat="'+k+'" role="tab" aria-selected="'+(catSel()===k)+'"><span class="ci ci-'+k+'" aria-hidden="true"></span>'+n+(cnt(k)?'<span class="badge">'+cnt(k)+'</span>':'')+'</button>').join('')+'</div>'}
function kindBar(){return '<div class="kindbar" role="tablist" aria-label="Test type">'+[['all','Chemical + Micro'],['chem','Chemical'],['micro','Microbiology']].map(([k,n])=>'<button class="kind'+(kindSel()===k?' on':'')+'" data-kind="'+k+'">'+n+'</button>').join('')+'</div>'}
function everyText(n){n=Number(n);return n===7?'week':n===14?'2 weeks':n===30||n===31?'month':n+' days'}
function kv(k,v,cls){return '<div class="kv"><span class="label">'+k+'</span><b>'+esc(v)+'</b></div>'}
function sampleForm(s,p,ss){
  let h='<div class="row between"><div><span class="label">Sample</span>'+(catOfP(p)==='water'&&!locked(s)?'<input id="sm-code" class="mono" value="'+esc(s.code)+'" aria-label="Sample name" style="font-size:20px;font-weight:700;width:220px" title="Type a new name for this water sample">':'<h2 class="mono">'+esc(s.code)+'</h2>')+'</div><div class="row small">'+
    '<label class="row">Taken by <select id="sm-taken"><option value="">–</option>'+Object.values(S.people).filter(x=>x.active!==false&&x.canTest).map(x=>'<option value="'+x.id+'"'+(s.takenBy===x.id?' selected':'')+'>'+esc(x.name)+'</option>').join('')+'</select></label><label class="row">Tank <input id="sm-tank" value="'+esc(s.tank||'')+'" style="width:70px"></label><label class="row">Batch <input id="sm-batch" value="'+esc(s.batch||'')+'" style="width:70px"></label>'+
    (isDoctor()?'<label class="row">Assign <select id="sm-assign"><option value="">Anyone</option>'+Object.values(S.people).filter(x=>x.active!==false&&x.canTest).map(x=>'<option value="'+x.id+'"'+(s.assignedTo===x.id?' selected':'')+'>'+esc(x.name)+'</option>').join('')+'</select></label>':(s.assignedTo?'<span class="pill acc">Assigned to '+esc(person(s.assignedTo).name)+'</span>':''))+
    '</div></div>';
  if(s.extra)h+='<p class="small"><span class="pill warn">Extra sample</span> '+esc(s.reason||'')+'</p>';
  const pe=needsPE(p);
  if(pe){const own=s.peOwn||{},ep=s.prod||ss.prod||'',ee=s.exp||ss.exp||'';const tag=k=>own[k]?' <span class="pill warn">changed for this sample</span> <button type="button" class="ghost small" data-pe-reset="'+k+'">Use start date</button>':(ss[k]?' <span class="muted">(same as start)</span>':'');
    h+='<div class="row small pe"><label class="row">Production <input type="date" data-pe="prod" value="'+esc(ep)+'"></label>'+tag('prod')+'<label class="row">Expiry <input type="date" data-pe="exp" value="'+esc(ee)+'"></label>'+tag('exp')+(!ep||!ee?'<span class="pill warn">Enter both dates</span>':'')+'</div>'}
  if(s.testedBy)h+='<div class="finished row"><span><span class="pill ok">Finished</span> by <b>'+esc(person(s.testedBy).name)+'</b>'+(s.testedAt?' · '+hhmm(s.testedAt):'')+'</span><button class="ghost small" data-srep="pdf">Sample report · PDF</button><button class="ghost small" data-srep="doc">Word</button></div>';
  else if(Object.keys(s.results||{}).length)h+='<div class="row small" style="justify-content:flex-end"><button class="ghost small" data-srep="pdf">Results so far · PDF</button><button class="ghost small" data-srep="doc">Word</button></div>';
  const groups=[['chem','Chemical'],['org','Organoleptic'],['micro','Microbiology']];
  if(testsOf(p,'micro').length&&testsOf(p).some(t=>t.kind!=='micro'))h+=kindBar();
  groups.forEach(([k,name])=>{const ts=testsOf(p,k);if(!ts.length||!kindOk({kind:k}))return;
    h+='<div class="group-h"><h3>'+name+'</h3>'+(k==='micro'?(microCode(s)!==s.code?'<span class="pill acc">For '+esc(microCode(s))+'</span> ':'')+'<label class="row small">All micro started on <input type="date" id="sm-mdate" value="'+esc(s.microDate||s.date)+'"'+(lockedT(s,{kind:'chem'})&&!isDoctor()?' disabled':'')+'></label>':'')+'</div>';
    ts.forEach(t=>{const mt=Object.values(S.samples).find(x=>x.pairOf===s.id);
      if(mt&&groupTest(t)){const lh=grpLead(s,t),lm=grpLead(mt,t);
        if(lh.id===lm.id){h+=lh.id===mt.id?'<div data-sid="'+mt.id+'">'+testRow(mt,t)+'</div>':testRow(s,t)}
        else{h+=testRow(s,t).replace('<b>'+esc(t.name)+'</b>','<b>'+esc(t.name)+' · '+esc(batchLbl(s))+'</b>');h+='<div data-sid="'+mt.id+'">'+testRow(mt,t).replace('<b>'+esc(t.name)+'</b>','<b>'+esc(t.name)+' · '+esc(batchLbl(mt))+'</b>')+'</div>'}}
      else if(mt&&perBatch(t,mt)){h+=testRow(s,t).replace('<b>'+esc(t.name)+'</b>','<b>'+esc(t.name)+' · '+esc(p.code+s.n)+'</b>');h+='<div data-sid="'+mt.id+'">'+testRow(mt,t).replace('<b>'+esc(t.name)+'</b>','<b>'+esc(t.name)+' · '+esc(mt.code)+'</b>')+'</div>'}
      else h+=testRow(s,t)})});
  if(!testsOf(p).length)h+='<p class="muted">No tests are set up for this product yet. A lab manager can add them under Tests &amp; limits.</p>';
  if(!s.testedBy&&!isAdmin()&&sampleChemDone(s,p))h+='<div class="finishbar"><span>All tests of <b>'+esc(s.code)+'</b> are filled in.</span><button class="primary" id="finishS">Finish sample</button></div>';
  const rts=(s.retests||[]);
  if(rts.length)h+='<div class="group-h"><h3>Retests</h3></div>'+rts.map(r=>'<div class="note"><b>'+esc(r.testName)+'</b> · '+esc(person(r.by).name)+' · '+niceDate(r.date)+' '+hhmm(r.at)+'<br>Why: '+esc(r.reason)+'<br><span class="small muted">First result: '+esc(r.oldText||'–')+'</span>'+filesHTML(r.files)+'</div>').join('');
  return h;
}
function testRow(s,t){
  if(groupTest(t)&&grpLead(s,t).id===s.id){let h1=testRow1(s,t);const lb=grpMembers(s,t).length>1?'for '+grpName(s,t):'for '+batchLbl(s)+' only';h1=h1.replace('<b>'+esc(t.name)+'</b>','<b>'+esc(t.name)+'</b> <span class="pill acc">'+esc(lb)+'</span>');return h1+grpJoin(s,t)}
  return testRow1(s,t)}
function grpBatches(ss){return sessionSamples(ss.id).slice().sort((a,b)=>(a.n||0)-(b.n||0))}
function grpJoin(s,t){const ss=S.sessions[s.sessionId];if(!ss)return '';const all=grpBatches(ss);if(all.length<2)return '';const can=!ss.validated||isDoctor();const mine=new Set(grpMembers(s,t).map(x=>x.id));
  return '<div class="small" style="margin:-4px 0 10px;padding:8px 10px;border:1px dashed rgba(15,110,140,.35);border-radius:10px"><b>'+esc(t.name)+' done together with:</b> <span class="muted">tap every batch you mixed with '+esc(batchLbl(s))+'</span><div class="row" style="flex-wrap:wrap;gap:6px;margin-top:6px">'+
    all.filter(x=>x.id!==s.id).map(x=>{const on=mine.has(x.id);const L=grpLead(x,t);const other=!on&&grpMembers(x,t).length>1?L:null;
      return '<button type="button" class="kind'+(on?' on':'')+'" data-gjoin="'+x.id+'" data-gt="'+t.id+'" data-gself="'+s.id+'"'+(can?'':' disabled')+'>'+(on?'✓ ':'')+esc(batchLbl(x))+(other?' <span class="muted">(in '+esc(grpName(x,t))+')</span>':'')+'</button>'}).join('')+'</div></div>'}
function testRow1(s,t){
  const r=resultOf(s,t);
  if(r.late&&t.kind!=='micro'){const h0=testRow0(s,t);return h0.replace('<b>'+esc(t.name)+'</b>','<b>'+esc(t.name)+'</b> <span class="pill late">Filled late · '+(r.at?niceDate(new Date(r.at+4*3600e3).toISOString().slice(0,10)):'')+'</span>')}
  return testRow0(s,t)}
function testRow0(s,t){
  const r=resultOf(s,t);
  if(t.kind==='micro'&&pairSkip(s)){const o=Object.values(S.samples).find(x=>x.sessionId===s.sessionId&&x.n===s.n-1);return '<div class="test off" data-test="'+t.id+'"><div><b>'+esc(t.name)+'</b><div class="small muted">Done together with '+esc(o?o.code:'the sample before')+' ('+esc(o?microCode(o):'')+')</div></div><div></div><div class="row">'+(o?'<button class="ghost" data-sample="'+o.id+'">Open '+esc(o.code)+'</button>':'')+'</div></div>'}
  if(groupTest(t)&&grpLead(s,t).id!==s.id){const L=grpLead(s,t);const o=resOuts(t,resultOf(L,t))[0];return '<div class="test off" data-test="'+t.id+'"><div><b>'+esc(t.name)+'</b> <span class="pill acc">combined</span><div class="small muted">Done once for '+esc(grpName(s,t))+' · typed in '+esc(batchLbl(L))+(o&&o.value!=null?' · result <b>'+fmt(o.value)+'</b>':'')+'</div></div><div></div><div class="row"><button class="ghost" data-sample="'+headOf(L).id+'">Open '+esc(headOf(L).code)+'</button></div></div>'}
  if((t.everyDays||(t.weekday!=null&&t.weekday!==''))&&!testActive(s,t))return '<div class="test off" data-test="'+t.id+'"><div><b>'+esc(t.name)+'</b> <span class="pill">'+(t.weekday!=null&&t.weekday!==''?'every '+WDN[t.weekday]:'every '+esc(everyText(t.everyDays)))+'</span><div class="small muted">Not due today · next on '+niceDate(nextDue(s,t))+'</div></div><div></div><div class="row"><button class="ghost" data-mon="'+t.id+'">Do it today</button></div></div>';
  let h='<div class="test" data-test="'+t.id+'"><div><b>'+esc(t.name)+'</b>'+(t.optional?' <span class="pill">'+esc(t.freq||'optional')+'</span>':'')+
    '<div class="small muted">'+esc([t.method,t.solution].filter(Boolean).join(' · '))+'</div>'+
    ((t.consts||[]).length?'<div class="small muted mono">'+t.consts.map(c=>{const x=c.sol&&solOf(c.sol);return x?'<span class="solchip">'+esc(x.name)+' '+esc(String(constVal(c,resultOf(s,t).kf?resultOf(s,t).k:null)))+' '+esc(x.unit||'N')+'</span>':esc(c.label||c.key)+' '+esc(c.value)}).join(' · ')+'</div>':'')+
    (t.kind==='micro'&&t.incubDays?'<div class="small muted"><label class="row" style="display:inline-flex;gap:6px">Started <input type="date" class="mstart" data-mst="'+t.id+'" value="'+esc(microStart(s,t))+'"'+(lockedT(s,t)?' disabled':'')+'></label> <label class="row" style="display:inline-flex;gap:6px">by <select class="mstart" data-mby="'+t.id+'"'+(lockedT(s,t)?' disabled':'')+'><option value="">–</option>'+Object.values(S.people).filter(x=>x.active!==false&&x.canTest).map(x=>'<option value="'+x.id+'"'+(((s.microBy||{})[t.id]||'')===x.id?' selected':'')+'>'+esc(x.name)+'</option>').join('')+'</select></label> · read on '+niceDate(readDay(s,t))+'</div>':'')+'</div><div>';
  if(t.kind==='org'){
    h+='<div class="ins"><label>Result<select data-org="'+t.id+'"><option value="">–</option>'+['Acceptable','Not acceptable'].map(o=>'<option'+(r.value===o?' selected':'')+'>'+o+'</option>').join('')+'</select></label><label style="flex:1">Comment<input data-orgc="'+t.id+'" value="'+esc(r.comment||'')+'" style="width:100%"></label></div>';
    if(r.value==='Not acceptable')h+='<div class="outs"><span class="out bad">Not acceptable</span></div>';
  }else{
    const outs=t.pick&&!r.pick?[]:resOuts(t,r);
    const single=t.inputs.length===1&&t.outputs.length===1&&(!t.outputs[0].formula||t.outputs[0].formula===t.inputs[0].key);
    if(t.pick&&(t.outputs||[]).length>1)h+='<div class="pickrow"><span>Which one?</span>'+pickGroups(t).map(o=>'<button type="button" class="pickb'+(r.pick===o.k?' on':'')+'" data-pick="'+t.id+'" data-v="'+esc(o.k)+'"'+(lockedT(s,t)?' disabled':'')+'>'+esc(o.label)+'</button>').join('')+'</div>';
    h+='<div class="ins">'+(t.pick&&!r.pick?[]:usedInputs(t,r)).map(i=>{const st=single?outs[0].state:'';return '<label>'+esc(i.label)+(i.unit?' ('+esc(i.unit)+')':'')+'<input class="num'+(st==='bad'?' bad':'')+'" inputmode="decimal" data-in="'+t.id+'" data-key="'+esc(i.key)+'"'+(lockedT(s,t)?' disabled':'')+' value="'+esc(r.in&&r.in[i.key]!=null?r.in[i.key]:'')+'"></label>'}).join('')+'</div>';
    h+='<div class="outs">'+outs.map(o=>{if(single&&o.value==null)return'<span class="out muted small">Limit '+(limitText(t.outputs[0])||'none')+'</span>';const lt=limitText(t.outputs.find(x=>x.key===o.key)||{});return '<span class="out '+o.state+'" title="'+(lt?'Limit '+esc(lt):'No limit set')+'">'+esc(o.label)+': '+(o.value==null?'–':isNaN(o.value)?'check formula':fmt(o.value,o.dp))+(o.unit?' '+esc(o.unit):'')+(lt?' <span class="muted">('+esc(lt)+')</span>':'')+'</span>'}).join('')+'</div>';
  }
  h+='</div><div class="row">'+(r.by?'<span class="small muted">'+esc(person(r.by).name.split(' ')[0])+' '+hhmm(r.at)+'</span>':'')+'<button class="ghost" data-retest="'+t.id+'" title="Retest">Retest</button>'+(t.everyDays&&!testDone(s,t)?'<button class="ghost" data-moff="'+t.id+'">Not today</button>':'')+'</div></div>';
  return h;
}
function notesPanel(s){
  const notes=s.notes||[];
  return '<div class="card stack"><h3>Notes &amp; files</h3><textarea id="nt-text" placeholder="What did you see? Anything unusual about this sample…"></textarea>'+
    '<div class="row between"><label class="btn small" for="nt-files">Add photo or file</label><input id="nt-files" type="file" multiple accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx,.csv,.txt" hidden><button class="primary" id="nt-add">Save note</button></div><div id="nt-chosen" class="small muted"></div>'+
    '<div class="notes-list">'+(notes.length?notes.slice().reverse().map(n=>'<div class="note"><div class="small muted">'+esc(person(n.by).name)+' · '+hhmm(n.at)+'</div>'+esc(n.text).replace(/\n/g,'<br>')+filesHTML(n.files)+'</div>').join(''):'<p class="small muted">No notes on this sample.</p>')+'</div></div>';
}
function microGroups(ss){const p=product(ss.productId);const smp=sessionSamples(ss.id);const g={};
  smp.forEach(x=>testsOf(p,'micro').forEach(t=>{if(!testActive(x,t))return;const k=t.id;(g[k]=g[k]||{day:k,name:t.name,days:new Set(),need:0,done:0}).days.add(readDay(x,t));g[k].need++;if(testDone(x,t))g[k].done++}));
  return Object.values(g).map(x=>Object.assign(x,{first:[...x.days].sort()[0]})).sort((a,b)=>a.first.localeCompare(b.first)||a.name.localeCompare(b.name))}
function microName(ss,key){const t=(product(ss.productId)||{tests:[]}).tests.find(x=>x.id===key);return t?t.name:key}
function allValidated(ss){const mg=microGroups(ss);return !!ss.validated&&mg.every(g=>(ss.microVal||{})[g.day])}
function chemState(ss){const p=product(ss.productId);const smp=sessionSamples(ss.id);let need=0,done=0;smp.forEach(x=>testsOf(p).filter(t=>t.kind!=='micro'&&!optFor(x,t)).forEach(t=>{need++;if(testDone(x,t))done++}));return{need,done}}
function valLine(v){return '<span class="pill ok">Validated</span> by <b>'+esc(person(v.by).name)+'</b> <span class="muted small">'+niceDate(new Date(v.at+4*3600e3).toISOString().slice(0,10))+' '+hhmm(v.at)+(v.comment?' · '+esc(v.comment):'')+'</span>'}
function signoffHTML(ss,smp){
  if(!smp.length)return '';
  const can=canValidateHere();const cs=chemState(ss);const mg=microGroups(ss);
  let h='<div class="signoff"><div class="sgrp"><h3>Chemical</h3><div class="small muted">'+cs.done+' of '+cs.need+' results entered</div>';
  const repBtns='<div class="row"><button data-rep="chem" data-fmt="pdf">Report · PDF</button><button data-rep="chem" data-fmt="doc">Report · Word</button></div>';
  if(ss.validated)h+='<div class="row">'+valLine(ss.validated)+(can?'<button class="ghost" id="unvalidate">Unvalidate</button>':'')+'</div>'+repBtns;
  else{if(can)h+='<button class="primary" data-val="chem"'+(cs.need&&cs.done<cs.need?' title="Some results are missing"':'')+'>Validate chemical</button>';if(cs.done)h+=repBtns+'<span class="small muted">Report of the results so far. It says "Not validated yet" until it is validated.</span>'}
  h+='</div>';
  if(mg.length){h+='<div class="sgrp"><h3>Microbiology</h3>';
    mg.forEach(g=>{const v=(ss.microVal||{})[g.day];h+='<div class="mrow"><div><b>'+esc(g.name)+'</b><div class="small muted">Read on '+[...g.days].sort().map(niceDate).join(', ')+' · '+g.done+' of '+g.need+' entered</div></div><div class="row">'+
      (v?valLine(v)+'<button data-rep="micro" data-day="'+g.day+'" data-fmt="pdf">PDF</button><button data-rep="micro" data-day="'+g.day+'" data-fmt="doc">Word</button>'+(can?'<button class="ghost" data-unmv="'+g.day+'">Unvalidate</button>':''):((g.done?'<button data-rep="micro" data-day="'+g.day+'" data-fmt="pdf">PDF</button><button data-rep="micro" data-day="'+g.day+'" data-fmt="doc">Word</button>':'')+(can?'<button class="primary"'+(g.done<g.need?' disabled title="Enter all results first"':'')+' data-val="micro" data-day="'+g.day+'">Validate</button>':'<span class="pill">Waiting</span>')))+'</div></div>'});
    h+='</div>'}
  {const ready=allValidated(ss);const fb='<div class="row"><button data-rep="all" data-fmt="pdf">Full report · PDF</button><button data-rep="all" data-fmt="doc">Full report · Word</button></div>';
   h+='<div class="sgrp final"><h3>Final validation</h3>';
   if(ss.finalVal)h+='<div class="row">'+valLine(ss.finalVal)+(can?'<button class="ghost" id="unfinal">Unvalidate</button>':'')+'</div>'+fb;
   else if(ready)h+='<div class="small muted">Chemical and every microbiology test are validated. Check everything once more and close the record.</div>'+(can?'<button class="primary" data-val="final">Final validation</button>':'')+fb;
   else h+='<div class="small muted">After chemical and every microbiology test are validated, the whole record is validated one last time here.</div>';
   h+='</div>'}
  if(isDoctor()||(!ss.validated&&!isAdmin()))h+='<div class="sgrp"><button class="ghost danger" id="delSess">Delete this record</button></div>';
  return h+'</div>';
}
function bindSession(){
  const ss=S.sessions[S.sessionId];const p=product(ss.productId);
  bindGroups(ss);
  $('[data-tab-back]').onclick=()=>{S.view=S.back||'today';render()};
  if(isAdmin()){const a0=$('#addSample');a0&&a0.remove()}
  const ad=$('#addSample');ad&&(ad.onclick=()=>{if(isHeat(p)&&!heatList(ss).length){toast('First add the heated batches: how many, and the day they were prepared.');return}addSample(ss,p)});
  const ha=$('#heatAdd');ha&&(ha.onclick=()=>{const d=$('#heatPrep').value,n=Math.round(Number($('#heatN').value)||0);if(!d||!(n>0)){toast('Pick the preparation day and the number of batches.');return}
    ss.heat=heatList(ss).concat([{prep:d,n}]);ss.batches=ss.heat.reduce((t,x)=>t+Number(x.n),0);ss.batchesAt=Date.now();saveSession(ss);render();toast(n+' heated batch'+(n>1?'es':'')+' prepared '+niceDate(d)+' added')});
  document.querySelectorAll('[data-heatdel]').forEach(b=>b.onclick=e=>{e.preventDefault();const L=heatList(ss);L.splice(+b.dataset.heatdel,1);ss.heat=L;ss.batches=L.reduce((t,x)=>t+Number(x.n),0);ss.batchesAt=Date.now();saveSession(ss);render()});
  const es=$('#editSess');es&&(es.onclick=()=>editSessionModal(ss));
  $('#stickers').onclick=()=>stickersModal(ss);
  document.querySelectorAll('[data-sample]').forEach(b=>b.onclick=()=>{flushTyping();S.sampleId=b.dataset.sample;render()});
  const svb=$('#saveRes');svb&&(svb.onclick=()=>{flushTyping();const cur=S.samples[S.sampleId];if(cur){cur.savedAt=Date.now();saveSample(cur);const mt=Object.values(S.samples).find(x=>x.pairOf===cur.id);if(mt)saveSample(mt)}toast('Results saved');const t=$('#savedAt');t&&(t.textContent='Saved at '+hhmm(Date.now()))});
  
  document.querySelectorAll('[data-val]').forEach(b=>b.onclick=()=>validateModal(ss,b.dataset.val,b.dataset.day));
  document.querySelectorAll('[data-rep]').forEach(b=>b.onclick=()=>report(ss,b.dataset.rep,b.dataset.day,b.dataset.fmt));
  document.querySelectorAll('[data-unmv]').forEach(b=>b.onclick=()=>{const m=Object.assign({},ss.microVal);delete m[b.dataset.unmv];ss.microVal=m;ss.finalVal=null;saveSession(ss);logAct('unvalidated <b>'+esc(microName(ss,b.dataset.unmv))+'</b> of <b>'+esc((product(ss.productId)||{}).name||'')+' '+esc(ss.section||'')+(ss.lot?' lot '+esc(ss.lot):'')+'</b>');render()});
  const dss=$('#delSess');dss&&(dss.onclick=function(){if(!this.dataset.armed){this.dataset.armed=1;this.textContent='Press again: delete this record and its '+sessionSamples(ss.id).length+' samples';return}
    Promise.all(sessionSamples(ss.id).map(x=>S.db.doc('samples/'+x.id).delete().then(()=>delete S.samples[x.id]))).then(()=>S.db.doc('sessions/'+ss.id).delete()).then(()=>{delete S.sessions[ss.id];S.view='today';render();logAct('deleted the record <b>'+esc((product(ss.productId)||{}).name||'')+'</b> '+esc(ss.section||'')+(ss.lot?' lot '+esc(ss.lot):''));toast('Record deleted')},e=>toast('Could not delete: '+(e.code||e.message)))});
  const uv=$('#unvalidate');uv&&(uv.onclick=()=>{ss.validated=null;ss.finalVal=null;saveSession(ss);logAct('unvalidated chemical of <b>'+esc((product(ss.productId)||{}).name||'')+' '+esc(ss.section||'')+(ss.lot?' lot '+esc(ss.lot):'')+'</b>');render()});
  const uf=$('#unfinal');uf&&(uf.onclick=()=>{ss.finalVal=null;saveSession(ss);logAct('unvalidated the final validation of <b>'+esc((product(ss.productId)||{}).name||'')+' '+esc(ss.section||'')+(ss.lot?' lot '+esc(ss.lot):'')+'</b>');render()});
  const s=S.samples[S.sampleId]; if(!s)return;
  const live=(testId,key)=>{s.live={by:S.me.id,testId,key,at:Date.now()};presence()};
  document.querySelectorAll('[data-in]').forEach(inp=>{
    inp.addEventListener('input',()=>{const t=p.tests.find(x=>x.id===inp.dataset.in);const sb=inp.closest('[data-sid]');const s=(sb&&S.samples[sb.dataset.sid])||S.samples[S.sampleId];s.results=s.results||{};const r=s.results[t.id]=s.results[t.id]||{};r.in=r.in||{};
      r.in[inp.dataset.key]=inp.value.trim().replace(',','.');r.by=S.me.id;r.at=Date.now();if(t.kind!=='micro'&&s.date<today())r.late=true;live(t.id,inp.dataset.key);
      const row=inp.closest('.test');const tmp=document.createElement('div');tmp.innerHTML=testRow(s,t);
      row.querySelector('.outs').replaceWith(tmp.querySelector('.outs'));
      const outs=resOuts(t,r);if(t.inputs.length===1&&t.outputs.length===1)inp.classList.toggle('bad',outs[0].state==='bad');
      /* a value that is not one number (e.g. 1.161.09, two values typed together) is not counted as tested: show it in red (3 Dec 2026) */
      const v=r.in[inp.dataset.key],nan=v!==''&&!/^-?(\d+\.?\d*|\.\d+)$/.test(v);if(nan)inp.classList.add('bad');inp.title=nan?'Not one number: check the value':'';
      if(nan&&!inp._warned){inp._warned=1;toast('"'+v+'" is not one number. Check it: the sample will not count as tested.')}if(!nan)inp._warned=0;
      liveSave(s)});
    inp.addEventListener('focus',()=>{live(inp.dataset.in,inp.dataset.key);const sb=inp.closest('[data-sid]');liveSave((sb&&S.samples[sb.dataset.sid])||s,300)});
    inp.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();const all=[...document.querySelectorAll('[data-in]')];const i=all.indexOf(inp);if(all[i+1])all[i+1].focus();else inp.blur()}});
  });
  /* a test row of the paired sample (GM2 inside GM1's screen) sits in [data-sid]: save to THAT sample */
  const sOf=el=>{const b=el&&el.closest('[data-sid]');return (b&&S.samples[b.dataset.sid])||s};
  document.querySelectorAll('[data-org]').forEach(sel=>sel.onchange=()=>{const x=sOf(sel);x.results=x.results||{};const r=x.results[sel.dataset.org]=x.results[sel.dataset.org]||{};r.value=sel.value;r.by=S.me.id;if(x.date<today())r.late=true;r.at=Date.now();live(sel.dataset.org,'result');saveSample(x);S.dirty=true});
  document.querySelectorAll('[data-orgc]').forEach(inp=>inp.addEventListener('input',()=>{const x=sOf(inp);x.results=x.results||{};const r=x.results[inp.dataset.orgc]=x.results[inp.dataset.orgc]||{};r.comment=inp.value;live(inp.dataset.orgc,'comment');liveSave(x)}));
  const sc=$('#sm-code');sc&&sc.addEventListener('change',()=>{const v=sc.value.trim();if(!v){sc.value=s.code;return}s.code=v;saveSample(s);render();toast('Sample renamed')});
  const tk=$('#sm-tank');tk.addEventListener('input',()=>{s.tank=tk.value.trim();liveSave(s)});
  document.querySelectorAll('[data-mby]').forEach(i=>i.onchange=()=>{const x=sOf(i);x.microBy=Object.assign({},x.microBy,{[i.dataset.mby]:i.value});saveSample(x);toast('Saved')});
  document.querySelectorAll('[data-mst]').forEach(i=>i.onchange=()=>{const x=sOf(i);x.microStart=Object.assign({},x.microStart,{[i.dataset.mst]:i.value});saveSample(x);render();toast('Start date saved · read date updated')});
  const md=$('#sm-mdate');md&&(md.onchange=()=>{s.microDate=md.value&&md.value!==s.date?md.value:'';s.microStart={};saveSample(s);render();toast('Micro read dates updated')});
  const peSet=(k,v,own)=>{[s].concat(Object.values(S.samples).filter(x=>x.pairOf===s.id)).forEach(x=>{x[k]=v;x.peOwn=Object.assign({},x.peOwn,{[k]:own});saveSample(x)})};
  document.querySelectorAll('[data-pe]').forEach(i=>i.onchange=()=>{const k=i.dataset.pe,own=!!i.value&&i.value!==(ss[k]||'');peSet(k,i.value||ss[k]||'',own);render();toast(own?'Changed for this sample only':'Same as start date')});
  document.querySelectorAll('[data-pe-reset]').forEach(b=>b.onclick=()=>{const k=b.dataset.peReset;peSet(k,ss[k]||'',false);render();toast('Back to the start date')});
  const tb=$('#sm-taken');tb&&(tb.onchange=()=>{s.takenBy=tb.value;saveSample(s)});
  const bt=$('#sm-batch');bt.addEventListener('input',()=>{s.batch=bt.value.trim();liveSave(s)});
  const as=$('#sm-assign');as&&(as.onchange=()=>{s.assignedTo=as.value;saveSample(s);toast(as.value?'Assigned to '+person(as.value).name:'Assignment cleared')});
  const fs=$('#finishS');fs&&(fs.onclick=()=>{const testers=Object.values(S.people).filter(x=>x.active!==false&&x.canTest);
    modal('<h2>Finish '+esc(s.code)+'</h2><form id="fsf" class="stack"><label class="field"><span>Who tested it?</span><select id="fs-p">'+testers.map(x=>'<option value="'+x.id+'"'+((s.takenBy||S.me.id)===x.id?' selected':'')+'>'+esc(x.name)+'</option>').join('')+'</select></label><p id="fs-err" class="small" style="color:var(--bad)"></p><div class="row" style="justify-content:flex-end"><button type="button" data-close>Cancel</button><button class="primary">Finish</button></div></form>',(bg,close)=>{
      bg.querySelector('#fsf').onsubmit=e=>{e.preventDefault();const pid=bg.querySelector('#fs-p').value;if(!pinCheck(pid,'')){bg.querySelector('#fs-err').textContent='PIN does not match.';return}
        freezeSample(s);s.testedBy=pid;s.testedAt=Date.now();saveSample(s);ss.tested=(ss.tested||[]).concat([{by:pid,samples:[s.id],at:Date.now()}]);saveSession(ss);close();
        const next=sessionSamples(ss.id).find(x=>!x.testedBy&&x.id!==s.id);if(next)S.sampleId=next.id;render();toast(s.code+' finished')}})});
  document.querySelectorAll('[data-srep]').forEach(b=>b.onclick=()=>report(ss,'sample',s.id,b.dataset.srep));
  document.querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>{const x=sOf(b);x.results=x.results||{};const r=x.results[b.dataset.pick]=x.results[b.dataset.pick]||{};r.pick=b.dataset.v;r.by=S.me.id;r.at=Date.now();saveSample(x);render()});
  const dsm=$('#delSample');dsm&&(dsm.onclick=function(){if(!this.dataset.armed){this.dataset.armed=1;this.textContent='Press again to delete '+s.code;return}S.db.doc('samples/'+s.id).delete().then(()=>{delete S.samples[s.id];S.sampleId=null;render();logAct('deleted sample <b class="mono">'+esc(s.code)+'</b> of <b>'+esc((product(s.productId)||{}).name||'')+'</b>');toast('Sample deleted')},e=>toast('Could not delete: '+(e.code||e.message)))});
  document.querySelectorAll('[data-mon]').forEach(b=>b.onclick=()=>{const x=sOf(b);x.on=Object.assign({},x.on,{[b.dataset.mon]:true});if(x.off)delete x.off[b.dataset.mon];saveSample(x);render()});
  document.querySelectorAll('[data-moff]').forEach(b=>b.onclick=()=>{const x=sOf(b);x.off=Object.assign({},x.off,{[b.dataset.moff]:true});if(x.on)delete x.on[b.dataset.moff];saveSample(x);render()});
  document.querySelectorAll('[data-retest]').forEach(b=>b.onclick=()=>retestModal(sOf(b),p.tests.find(x=>x.id===b.dataset.retest)));
  /* notes */
  let chosen=[];const fi=$('#nt-files');fi.onchange=()=>{chosen=[...fi.files];$('#nt-chosen').textContent=chosen.map(f=>f.name).join(', ')};
  $('#nt-add').onclick=async()=>{const text=$('#nt-text').value.trim();if(!text&&!chosen.length){toast('Write a note or choose a file first.');return}
    $('#nt-add').disabled=true;const files=await uploadFiles(chosen);s.notes=(s.notes||[]).concat([{text,files,by:S.me.id,at:Date.now()}]);saveSample(s);S.dirty=false;render();toast('Note saved')};
}
function nextCode(p,smp){return (p?p.code:'S')+(smp.length+1)}
function addSample(ss,p){
  const smp=sessionSamples(ss.id);const left=(Number(ss.batches)||0)-smp.length;
  if(p&&p.microPair&&left>0){const n=smp.length+1,two=left>=2,last=smp[smp.length-1];
    // more batches came after the last sample was added alone (e.g. GM7): the next batch joins it as GM7+8
    if(last&&!last.pairOf&&!last.extra&&!last.testedBy&&!/\+/.test(last.code||'')&&!Object.values(S.samples).some(x=>x.pairOf===last.id)){
      last.code=p.code+last.n+'+'+n;last.batch=last.n+' + '+n;saveSample(last);
      saveSample({id:uid('m'),sessionId:ss.id,date:ss.date,productId:ss.productId,tank:ss.tank||'',extra:false,reason:'',results:{},notes:[],retests:[],createdBy:S.me.id,createdAt:Date.now(),prod:last.prod||ss.prod||'',exp:last.exp||ss.exp||'',n,code:p.code+n,batch:String(n),pairOf:last.id});
      S.sampleId=last.id;render();toast(last.code+' is now a pair'+(left-1>0?' · '+Math.ceil((left-1)/2)+' left':''));return}
    const base={sessionId:ss.id,date:ss.date,productId:ss.productId,tank:ss.tank||'',extra:false,reason:'',results:{},notes:[],retests:[],createdBy:S.me.id,createdAt:Date.now(),prod:ss.prod||'',exp:ss.exp||''};
    const a=Object.assign({},base,{id:uid('m'),n,code:p.code+n+(two?'+'+(n+1):''),batch:two?n+' + '+(n+1):String(n)});saveSample(a);
    if(two){const b=Object.assign({},base,{id:uid('m'),n:n+1,code:p.code+(n+1),batch:String(n+1),pairOf:a.id,results:{}});saveSample(b)}
    S.sampleId=a.id;render();toast('Sample '+a.code+' added'+(left-(two?2:1)>0?' · '+Math.ceil((left-(two?2:1))/2)+' left':''));return}
  const make=(extra,reason)=>{const n=smp.length+1;const s={id:uid('m'),sessionId:ss.id,date:ss.date,productId:ss.productId,n,code:(p?p.code:'S')+n,tank:ss.tank||'',batch:extra?'':String(n),extra:!!extra,reason:reason||'',results:{},notes:[],retests:[],createdBy:S.me.id,createdAt:Date.now()};
    s.prod=ss.prod||'';s.exp=ss.exp||'';
    if(isHeat(p)&&!extra){s.prepDate=heatPrepOf(ss,n);if(s.prepDate)s.batch='prep '+niceDate(s.prepDate)}
    saveSample(s);S.sampleId=s.id;render();toast('Sample '+s.code+' added'+(left-1>0?' · '+(left-1)+' left':''))};
  if(left>0)return make(false);
  if(p&&p.microPair){modal('<h2>Add an extra sample</h2><p class="muted">All '+(ss.batches||0)+' batches already have a sample.</p><form id="exf" class="stack"><label class="field"><span>Reason</span><textarea id="ex-r" required placeholder="e.g. Tank 3 topped up, second check after mixing"></textarea></label><div class="field"><span>How many samples?</span><label class="row"><input type="radio" name="exn" value="2" checked> Two together (a pair, Brix for each)</label><label class="row"><input type="radio" name="exn" value="1"> Just one</label></div><div class="row" style="justify-content:flex-end"><button type="button" data-close>Cancel</button><button class="primary">Add</button></div></form>',(bg,close)=>{
    bg.querySelector('#exf').onsubmit=e=>{e.preventDefault();const r=bg.querySelector('#ex-r').value.trim();if(!r)return;const two=bg.querySelector('[name=exn]:checked').value==='2';close();
      const n=smp.length+1,last=smp[smp.length-1],base={sessionId:ss.id,date:ss.date,productId:ss.productId,tank:ss.tank||'',extra:true,reason:r,results:{},notes:[],retests:[],createdBy:S.me.id,createdAt:Date.now(),prod:ss.prod||'',exp:ss.exp||''};
      const a=Object.assign({},base,{id:uid('m'),n,code:p.code+n+(two?'+'+(n+1):''),batch:''});saveSample(a);
      if(two)saveSample(Object.assign({},base,{id:uid('m'),n:n+1,code:p.code+(n+1),batch:'',pairOf:a.id,results:{}}));
      S.sampleId=a.id;render();toast('Extra sample '+a.code+' added')}});return}
  modal('<h2>Add an extra sample</h2><p class="muted">All '+(ss.batches||0)+' batches already have a sample. Say why you are taking another.</p><form id="exf" class="stack"><label class="field"><span>Reason</span><textarea id="ex-r" required placeholder="e.g. Tank 3 topped up, second check after mixing"></textarea></label><div class="row" style="justify-content:flex-end"><button type="button" data-close>Cancel</button><button class="primary">Add extra sample</button></div></form>',(bg,close)=>{
    bg.querySelector('#exf').onsubmit=e=>{e.preventDefault();const r=bg.querySelector('#ex-r').value.trim();if(!r)return;close();make(true,r)}});
}
function editSessionModal(ss){
  modal('<h2>Edit details</h2><form id="esf" class="stack"><div class="row"><label class="field" style="flex:1"><span>Lot number</span><input id="es-l" value="'+esc(ss.lot||'')+'"></label><label class="field" style="flex:1"><span>Batches expected</span><input id="es-b" type="number" value="'+esc(ss.batches||'')+'"></label></div><div class="row"><label class="field" style="flex:1"><span>Tank</span><input id="es-t" value="'+esc(ss.tank||'')+'"></label><label class="field" style="flex:1"><span>Date</span><input id="es-d" type="date" value="'+esc(ss.date)+'"></label></div>'+(needsPE(product(ss.productId))?'<div class="row"><label class="field" style="flex:1"><span>Production date</span><input id="es-pd" type="date" value="'+esc(ss.prod||'')+'"></label><label class="field" style="flex:1"><span>Expiry date</span><input id="es-ed" type="date" value="'+esc(ss.exp||'')+'"></label></div><p class="small muted">New dates are copied to every sample, except samples where you changed the date on its own.</p>':'')+
   '<div class="row between">'+(isDoctor()?'<button type="button" class="danger" id="es-del">Delete this test record</button>':'<span></span>')+'<div class="row"><button type="button" data-close>Cancel</button><button class="primary">Save</button></div></div><p id="es-confirm" class="small"></p></form>',(bg,close)=>{
    bg.querySelector('#esf').onsubmit=e=>{e.preventDefault();ss.lot=bg.querySelector('#es-l').value.trim();ss.batches=Number(bg.querySelector('#es-b').value)||0;ss.batchesAt=Date.now();ss.tank=bg.querySelector('#es-t').value.trim();ss.date=bg.querySelector('#es-d').value||ss.date;const pd=bg.querySelector('#es-pd'),ed=bg.querySelector('#es-ed');if(pd){ss.prod=pd.value;ss.exp=ed.value}saveSession(ss);sessionSamples(ss.id).forEach(s=>{let ch=false;if(s.date!==ss.date){s.date=ss.date;ch=true}if(pd)['prod','exp'].forEach(k=>{if(!(s.peOwn||{})[k]&&s[k]!==(ss[k]||'')){s[k]=ss[k]||'';ch=true}});if(ch)saveSample(s)});close();render()};
    const del=bg.querySelector('#es-del');let armed=false;del&&(del.onclick=()=>{if(!armed){armed=true;del.textContent='Press again to delete it and all its samples';return}
      sessionSamples(ss.id).forEach(s=>{delete S.samples[s.id];queueWrite('samples/'+s.id,null,'delete')});delete S.sessions[ss.id];queueWrite('sessions/'+ss.id,null,'delete');close();S.view='today';render()})});
}
function resultText(s,t){const r=resultOf(s,t);if(t.kind==='org')return (r.value||'–')+(r.comment?' ('+r.comment+')':'');const outs=resOuts(t,r);return outs.map(o=>o.label+' '+fmt(o.value,o.dp)).join(', ')+' · inputs '+Object.entries(r.in||{}).map(([k,v])=>k+'='+v).join(' ')}
function retestModal(s,t){
  modal('<h2>Retest '+esc(t.name)+' · '+esc(s.code)+'</h2><p class="small muted">The first result is kept in the record. The test fields are cleared so you can enter the new reading.</p><p class="small">First result: <span class="mono">'+esc(resultText(s,t))+'</span></p><form id="rtf" class="stack"><label class="field"><span>Why are you retesting?</span><textarea id="rt-r" required placeholder="e.g. Endpoint overshot, burette air bubble"></textarea></label><label class="field"><span>Photo (optional)</span><input id="rt-f" type="file" accept="image/*,application/pdf" multiple></label><div class="row" style="justify-content:flex-end"><button type="button" data-close>Cancel</button><button class="primary">Start retest</button></div></form>',(bg,close)=>{
    bg.querySelector('#rtf').onsubmit=async e=>{e.preventDefault();const reason=bg.querySelector('#rt-r').value.trim();if(!reason)return;e.submitter&&(e.submitter.disabled=true);
      const files=await uploadFiles([...bg.querySelector('#rt-f').files]);
      s.retests=(s.retests||[]).concat([{testId:t.id,testName:t.name,old:JSON.parse(JSON.stringify(resultOf(s,t))),oldText:resultText(s,t),reason,files,by:S.me.id,at:Date.now(),date:today()}]);
      s.results=s.results||{};delete s.results[t.id];saveSample(s);close();render();toast('Retest started for '+t.name)}});
}
function testedModal(ss){
  const smp=sessionSamples(ss.id);const already=new Set((ss.tested||[]).flatMap(t=>t.samples));
  const testers=Object.values(S.people).filter(p=>p.active!==false&&p.canTest);
  modal('<h2>Tested by</h2><form id="tbf" class="stack"><label class="field"><span>Who tested?</span><select id="tb-p">'+testers.map(p=>'<option value="'+p.id+'"'+(p.id===S.me.id?' selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select></label>'+
    '<div class="field"><span>Which samples?</span><div class="row">'+smp.map(s=>'<label class="row small"><input type="checkbox" value="'+s.id+'"'+(already.has(s.id)?'':' checked')+'> <span class="mono">'+esc(s.code)+'</span></label>').join('')+'</div></div>'+
    '<p id="tb-err" class="small" style="color:var(--bad)"></p>'+
    '<div class="row" style="justify-content:flex-end"><button type="button" data-close>Cancel</button><button class="primary">Sign as tested</button></div></form>',(bg,close)=>{
    bg.querySelector('#tbf').onsubmit=e=>{e.preventDefault();const pid=bg.querySelector('#tb-p').value;if(!pinCheck(pid,'')){bg.querySelector('#tb-err').textContent='PIN does not match.';return}
      const ids=[...bg.querySelectorAll('input[type=checkbox]:checked')].map(x=>x.value);if(!ids.length){bg.querySelector('#tb-err').textContent='Tick at least one sample.';return}
      ss.tested=(ss.tested||[]).concat([{by:pid,samples:ids,at:Date.now()}]);ids.forEach(id=>{const s=S.samples[id];s.testedBy=pid;saveSample(s)});saveSession(ss);close();render();toast('Signed as tested')}});
}
function validateModal(ss,kind,day){
  const vals=Object.values(S.people).filter(p=>p.active!==false&&p.canValidate);
  const cs=chemState(ss);const title=kind==='micro'?'Validate '+microName(ss,day):kind==='final'?'Final validation · whole record':'Validate chemical';
  modal('<h2>'+title+'</h2>'+(kind!=='micro'&&cs.done<cs.need?'<p class="note-banner">'+(cs.need-cs.done)+' chemical result(s) are still empty.</p>':'')+
    '<form id="vf" class="stack"><label class="field"><span>Validated by</span><select id="v-p">'+vals.map(p=>'<option value="'+p.id+'"'+(p.id===S.me.id?' selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select></label><label class="field"><span>Comment (optional)</span><input id="v-c"></label><p id="v-err" class="small" style="color:var(--bad)"></p>'+
    '<div class="row" style="justify-content:flex-end"><button type="button" data-close>Cancel</button><button class="primary">Validate</button></div></form>',(bg,close)=>{
    if(!vals.length)bg.querySelector('#v-err').textContent='Nobody is set up to validate yet. The admin can tick "Can validate" under People.';
    bg.querySelector('#vf').onsubmit=e=>{e.preventDefault();const pid=bg.querySelector('#v-p').value;if(!pinCheck(pid,'')){bg.querySelector('#v-err').textContent='PIN does not match.';return}
      const v={by:pid,at:Date.now(),comment:bg.querySelector('#v-c').value.trim()};
      if(kind==='chem')sessionSamples(ss.id).forEach(x=>{freezeSample(x);saveSample(x)});
      if(kind==='micro'){ss.microVal=Object.assign({},ss.microVal,{[day]:v})}else if(kind==='final')ss.finalVal=v;else ss.validated=v;
      saveSession(ss);close();render();toast('Validated · the report is ready')}});
}
/* ---------- printing: PDF (print → Save as PDF) and Word ---------- */
const DOCCSS='body{font-family:Arial,Helvetica,sans-serif;color:#111;margin:18mm 14mm;font-size:11pt}h1{font-size:18pt;margin:0 0 4px}h2{font-size:13pt;margin:16px 0 6px}table{border-collapse:collapse;width:100%;margin:6px 0}th,td{border:1px solid #999;padding:4px 6px;text-align:left;font-size:10pt;vertical-align:top}th{background:#e8f1f4}.bad{color:#b00000;font-weight:bold}.meta td{border:0;padding:2px 8px 2px 0}.sign{margin-top:22px}.muted{color:#666}.charts{display:flex;flex-wrap:wrap;gap:10px}.chart{border:1px solid #ddd;border-radius:6px;padding:4px;page-break-inside:avoid}';
function openPrint(title,body,css){const w=window.open('','_blank');if(!w){toast('Allow pop-ups for this site to print');return}
  w.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>'+esc(title)+'</title><style>'+(css||DOCCSS)+'</style></head><body>'+body+'<script>window.onload=function(){setTimeout(function(){window.print()},300)}<\/script></body></html>');w.document.close()}
function saveWord(name,title,body,css){const html='<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>'+esc(title)+'</title><style>'+(css||DOCCSS)+'</style></head><body>'+body+'</body></html>';
  const blob=new Blob(['﻿'+html],{type:'application/msword'});S.downloads.save({filename:name+'.doc',data:blob});toast('Saved '+name+'.doc')}
function reportBody(ss,kind,day){CURSEC=ss&&ss.section;const p=product(ss.productId)||{};const smp=sessionSamples(ss.id);const only=kind==='sample'?day:null;
  const tests=kind==='sample'?testsOf(p).filter(t=>t.kind!=='micro'||smp.some(x=>x.id===only&&testActive(x,t))):kind==='micro'?testsOf(p,'micro').filter(t=>t.id===day):kind==='all'?testsOf(p).filter(t=>t.kind!=='micro'||smp.some(x=>testActive(x,t))):testsOf(p).filter(t=>t.kind!=='micro');
  const v=kind==='micro'?(ss.microVal||{})[day]:kind==='all'?ss.finalVal:kind==='sample'?null:ss.validated;
  const cols=[];tests.forEach(t=>{if(t.kind==='org')cols.push({t,o:null,label:t.name});else (t.outputs||[]).forEach(o=>cols.push({t,o,label:o.label+(o.unit?' ('+o.unit+')':'')}))});
  let h='<h1>ATIC Oman · Laboratory report</h1><div class="muted">'+(kind==='sample'?'Sample '+esc((S.samples[only]||{}).code||'')+' · results so far':kind==='micro'?'Microbiology · '+esc(microName(ss,day)):kind==='all'?'Full report · chemical and microbiology':'Chemical analysis')+'</div>';
  h+='<table class="meta"><tr><td><b>Product</b></td><td>'+esc(p.name||'')+(p.standard?' · '+esc(p.standard):'')+'</td><td><b>Filling date</b></td><td>'+niceDate(ss.date)+'</td></tr><tr><td><b>Lot</b></td><td>'+esc(ss.lot||'–')+'</td><td><b>Section</b></td><td>'+esc(ss.section||'')+'</td></tr><tr><td><b>Production</b></td><td>'+(ss.prod?niceDate(ss.prod):'–')+'</td><td><b>Expiry</b></td><td>'+(ss.exp?niceDate(ss.exp):'–')+'</td></tr></table>';
  h+='<table><tr><th>Sample</th><th>Tank</th><th>Batch</th><th>Production</th><th>Expiry</th><th>Taken by</th>'+(kind==='micro'?'<th>Micro started</th><th>Started by</th>':'')+cols.map(c=>'<th>'+esc(c.label)+'</th>').join('')+'<th>Tested by</th></tr>';
  const ncol=kind==='micro'?8:6;const stat={};const add=(c,v)=>{if(v==null||isNaN(v))return;const k=c.t.id+'|'+(c.o?c.o.key:'');(stat[k]=stat[k]||{c,v:[],lab:[]});return k};
  const cell=(x,c,mode,mate)=>{const r=resultOf(x,c.t);
    if(mode==='batch'&&!perBatch(c.t)&&!groupTest(c.t))return '<td class="muted">·</td>';
    if(!c.o)return '<td'+(r.value==='Not acceptable'?' class="bad"':'')+'>'+esc(r.value||'–')+(r.comment?' · '+esc(r.comment):'')+'</td>';
    if(c.t.kind==='micro'&&!testActive(x,c.t))return '<td class="muted">not due</td>';
    if(groupTest(c.t)){const val=y=>{const o=resOuts(c.t,resultOf(y,c.t)).find(z=>z.key===c.o.key);return o&&o.value!=null?o:null};
      if(mode==='pair'&&mate&&grpLead(x,c.t).id!==grpLead(mate,c.t).id)return '<td class="muted small">per batch</td>';
      const L=grpLead(x,c.t),o=val(L),g=grpMembers(x,c.t);if(!o)return '<td class="muted">–</td>';
      if(L.id!==x.id&&mode!=='pair')return '<td class="muted">'+fmt(o.value)+' <span class="small">with '+esc(batchLbl(L))+'</span></td>';
      return '<td'+(o.state==='bad'?' class="bad"':'')+'><b>'+fmt(o.value)+'</b>'+(g.length>1?' <span class="muted small">'+esc(grpName(x,c.t))+'</span>':'')+'</td>'}
    if(mode==='pair'&&perBatch(c.t)){const a=resOuts(c.t,r).find(y=>y.key===c.o.key),b=resOuts(c.t,resultOf(mate,c.t)).find(y=>y.key===c.o.key);const vs=[a,b].filter(y=>y&&y.value!=null&&!isNaN(y.value)).map(y=>Number(y.value));if(!vs.length)return '<td class="muted">–</td>';const m=vs.reduce((s,v)=>s+v,0)/vs.length;const st=limitState(m,c.o);return '<td'+(st==='bad'?' class="bad"':'')+'><b>'+fmt(m)+'</b> <span class="muted">avg</span></td>'}
    const o=resOuts(c.t,r).find(y=>y.key===c.o.key);if(!o||o.value==null)return '<td class="muted">–</td>';return '<td'+(o.state==='bad'?' class="bad"':'')+'>'+fmt(o.value,o.dp)+(r.late&&c.t.kind!=='micro'?' <span class="muted">(late)</span>':'')+'</td>'};
  const collect=(x,label,mode)=>cols.forEach(c=>{if(!c.o)return;if(groupTest(c.t)){if(mode==='pair'||grpLead(x,c.t).id!==x.id)return}else{if(mode==='pair'&&perBatch(c.t))return;if(mode==='batch'&&!perBatch(c.t))return}if(c.t.kind==='micro'&&!testActive(x,c.t))return;if(groupTest(c.t)&&grpLead(x,c.t).id!==x.id)return;const o=resOuts(c.t,resultOf(x,c.t)).find(y=>y.key===c.o.key);if(!o||o.value==null||isNaN(o.value))return;const k=add(c,Number(o.value));stat[k].v.push(Number(o.value));stat[k].lab.push(label)});
  const row=(x,label,mode,mate)=>{collect(x,label,mode);return '<tr'+(mode==='pair'?' style="background:#f4f8fa"':'')+'><td><b>'+esc(label)+'</b></td><td>'+esc(x.tank||'')+'</td><td>'+esc(mode==='batch'?String(x.n):(x.batch||''))+'</td><td>'+((x.prod||ss.prod)?niceDate(x.prod||ss.prod):'')+'</td><td>'+((x.exp||ss.exp)?niceDate(x.exp||ss.exp):'')+'</td><td>'+esc(x.takenBy?person(x.takenBy).name:'')+'</td>'+(kind==='micro'?'<td>'+niceDate(microStart(x,tests[0]))+'</td><td>'+esc((x.microBy||{})[day]?person(x.microBy[day]).name:'')+'</td>':'')+cols.map(c=>cell(x,c,mode,mate)).join('')+'<td>'+(mode==='batch'?'':esc(x.testedBy?person(x.testedBy).name:''))+'</td></tr>'};
  const hasPB=cols.some(c=>perBatch(c.t)||groupTest(c.t));
  const list=only?smp.filter(x=>x.id===only):kind==='micro'?smp.filter(x=>!pairSkip(x)):smp.filter(x=>!x.pairOf);
  list.forEach(x=>{const mate=kind!=='micro'&&Object.values(S.samples).find(y=>y.pairOf===x.id);
    if(mate&&hasPB){h+=row(x,(p.code||'')+x.n,'batch')+row(mate,mate.code,'batch')+row(x,x.code,'pair',mate)}
    else h+=row(x,kind==='micro'?microCode(x):x.code,'normal')});
  h+='<tr><td colspan="'+(kind==='micro'?8:6)+'"><b>Limit</b></td>'+cols.map(c=>'<td>'+esc(c.o?limitText(c.o)||'–':'Acceptable')+'</td>').join('')+'<td></td></tr></table>';
  {const gl=[];tests.filter(groupTest).forEach(t=>{const seen=new Set();smp.forEach(x=>{const g=grpMembers(x,t);if(g.length>1&&!seen.has(g[0].id)){seen.add(g[0].id);gl.push(esc(t.name)+': '+esc(g.map(batchLbl).join(' + '))+' done together')}})});if(gl.length)h+='<p class="small muted">'+gl.join(' · ')+'</p>'}
  if(kind!=='sample')h+=statsHTML(stat);
  if(kind==='all'){const line=(lab,x)=>'<tr><td>'+lab+'</td><td>'+(x?esc(person(x.by).name)+' · '+niceDate(new Date(x.at+4*3600e3).toISOString().slice(0,10))+' '+hhmm(x.at)+(x.comment?' · '+esc(x.comment):''):'<b>not validated</b>')+'</td></tr>';
    h+='<h2>Validation</h2><table>'+line('Chemical',ss.validated)+microGroups(ss).map(g=>line('Microbiology · '+esc(g.name),(ss.microVal||{})[g.day])).join('')+'</table>'}
  h+='<div class="sign">'+(kind==='sample'?((S.samples[only]||{}).testedBy?'Finished by <b>'+esc(person(S.samples[only].testedBy).name)+'</b>':'<b>Sample not finished yet</b>'):(kind==='all'?'Final validation: ':'')+(v?'Validated by <b>'+esc(person(v.by).name)+'</b> on '+niceDate(new Date(v.at+4*3600e3).toISOString().slice(0,10))+' at '+hhmm(v.at)+(v.comment?'<br>Comment: '+esc(v.comment):''):'<b>Not validated yet · '+smp.length+' sample(s) so far</b>'))+'</div>';
  return h}
function statsHTML(stat){const L=Object.values(stat).filter(s=>s.v.length>=2);if(!L.length)return'';
  const q=v=>{const a=v.slice().sort((x,y)=>x-y),n=a.length,m=a.reduce((s,x)=>s+x,0)/n,md=n%2?a[(n-1)/2]:(a[n/2-1]+a[n/2])/2,sd=Math.sqrt(a.reduce((s,x)=>s+(x-m)*(x-m),0)/(n-1));return{n,m,md,sd,cv:m?sd/Math.abs(m)*100:null,mn:a[0],mx:a[n-1]}};
  let h='<h2>Descriptive statistics</h2><p class="muted">Every result in this report. Brix and other per-batch tests use each batch on its own (not the 1+2 average). SD is the sample standard deviation; CV = SD ÷ mean.</p><table><tr><th>Test</th><th>n</th><th>Mean</th><th>Median</th><th>SD</th><th>CV %</th><th>Min</th><th>Max</th><th>Limit</th><th>Out of limit</th></tr>';
  L.forEach(s=>{const z=q(s.v),bad=s.v.filter(v=>limitState(v,s.c.o)==='bad').length;s.z=z;h+='<tr><td><b>'+esc(s.c.label)+'</b></td><td>'+z.n+'</td><td>'+fmt(z.m)+'</td><td>'+fmt(z.md)+'</td><td>'+fmt(z.sd)+'</td><td'+(z.cv!=null&&z.cv>5?' class="bad"':'')+'>'+(z.cv==null?'–':fmt(Math.round(z.cv*100)/100))+'</td><td>'+fmt(z.mn)+'</td><td>'+fmt(z.mx)+'</td><td>'+esc(limitText(s.c.o)||'–')+'</td><td'+(bad?' class="bad"':'')+'>'+bad+'</td></tr>'});
  h+='</table><p class="muted">CV above 5 % is shown in red: the results of that test vary a lot between samples.</p><div class="charts">';
  L.forEach(s=>{const v=s.v,z=s.z,W=330,H=150,pl=44,pr=10,pt=22,pb=30,mn0=s.c.o&&s.c.o.min!==''&&s.c.o.min!=null?Number(s.c.o.min):null,mx0=s.c.o&&s.c.o.max!==''&&s.c.o.max!=null?Number(s.c.o.max):null;
    let lo=Math.min(z.mn,mn0!=null?mn0:z.mn),hi=Math.max(z.mx,mx0!=null?mx0:z.mx);if(hi===lo){hi+=Math.abs(hi)*0.05||1;lo-=Math.abs(lo)*0.05||1}const pad=(hi-lo)*0.12;lo-=pad;hi+=pad;
    const X=i=>pl+(v.length===1?(W-pl-pr)/2:i*(W-pl-pr)/(v.length-1)),Y=y=>pt+(hi-y)*(H-pt-pb)/(hi-lo);
    let g='<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" style="font-family:Arial;font-size:9px"><text x="'+pl+'" y="12" font-size="11" font-weight="bold">'+esc(s.c.label)+'</text>';
    if(mn0!=null||mx0!=null){const a=Y(mx0!=null?Math.min(mx0,hi):hi),b=Y(mn0!=null?Math.max(mn0,lo):lo);g+='<rect x="'+pl+'" y="'+a+'" width="'+(W-pl-pr)+'" height="'+Math.max(0,b-a)+'" fill="#e3f3e8"/>'}
    [lo+pad,(lo+hi)/2,hi-pad].forEach(y=>{g+='<line x1="'+pl+'" x2="'+(W-pr)+'" y1="'+Y(y)+'" y2="'+Y(y)+'" stroke="#ddd"/><text x="'+(pl-4)+'" y="'+(Y(y)+3)+'" text-anchor="end" fill="#666">'+fmt(Math.round(y*1000)/1000)+'</text>'});
    g+='<line x1="'+pl+'" x2="'+(W-pr)+'" y1="'+Y(z.m)+'" y2="'+Y(z.m)+'" stroke="#0b6e8a" stroke-dasharray="4 3"/><text x="'+(W-pr)+'" y="'+(Y(z.m)-3)+'" text-anchor="end" fill="#0b6e8a">mean '+fmt(Math.round(z.m*1000)/1000)+'</text>';
    g+='<polyline fill="none" stroke="#888" stroke-width="1" points="'+v.map((y,i)=>X(i)+','+Y(y)).join(' ')+'"/>';
    v.forEach((y,i)=>{const bad=limitState(y,s.c.o)==='bad';g+='<circle cx="'+X(i)+'" cy="'+Y(y)+'" r="3.5" fill="'+(bad?'#b00000':'#0b6e8a')+'"/>';if(v.length<=16)g+='<text x="'+X(i)+'" y="'+(H-pb+12)+'" text-anchor="middle" fill="#444">'+esc(s.lab[i])+'</text>'});
    g+='</svg>';h+='<div class="chart">'+g+'</div>'});
  return h+'</div><p class="muted">Green band = limit. Dashed line = mean. Red dots = out of limit.</p>'}
function report(ss,kind,day,fmtx){const p=product(ss.productId)||{};const name='ATIC-'+(p.code||'')+'-'+ss.date+(ss.lot?'-lot'+ss.lot:'')+'-'+(kind==='sample'?'sample-'+((S.samples[day]||{}).code||''):kind==='micro'?'micro-'+microName(ss,day).replace(/\W+/g,'-'):kind==='all'?'full-report':'chemical');
  const body=reportBody(ss,kind,day);if(fmtx==='doc')saveWord(name,name,body);else openPrint(name,body)}

/* ---------- STICKERS (A4, 3 x 8 labels of 70 x 37 mm) ---------- */
function stickersModal(ss){
  const p=product(ss.productId);const smp=sessionSamples(ss.id);
  modal('<h2>Sample stickers</h2><p class="small muted">A4 sheet, 3 × 8 labels (70 × 37 mm), the common 24-label sticker paper. Samples you have not added yet can be included.</p>'+
    '<form id="stf" class="stack"><div class="row"><label class="field" style="flex:1"><span>Chemical stickers per sample</span><input id="st-c" type="number" min="0" max="24" value="1"></label><label class="field" style="flex:1"><span>Microbiology stickers</span><select id="st-m"><option value="pair"'+(p&&p.code==='GM'?' selected':'')+'>One for every 2 samples (1+2, 3+4…)</option><option value="one"'+(p&&p.code!=='GM'&&testsOf(p,'micro').length?' selected':'')+'>One per sample</option><option value="none"'+(!testsOf(p,'micro').length?' selected':'')+'>None</option></select></label><label class="field" style="flex:1"><span>Number of samples</span><input id="st-n" type="number" min="1" value="'+Math.max(smp.length,Number(ss.batches)||0,1)+'"></label><label class="field" style="flex:1"><span>Skip first labels</span><input id="st-skip" type="number" min="0" max="23" value="0" title="For a sheet that is partly used"></label></div><div id="st-prev" class="sheet"></div><div class="row" style="justify-content:flex-end"><button type="button" data-close>Close</button><button class="primary">Download PDF to print</button></div><p class="small muted" id="st-msg"></p></form>',(bg,close)=>{
    const labels=()=>{const n=Number(bg.querySelector('#st-n').value)||1,c=Number(bg.querySelector('#st-c').value)||1,skip=Number(bg.querySelector('#st-skip').value)||0;const out=[];for(let i=0;i<skip;i++)out.push(null);
      const L1=i=>{const s=smp[i-1];return{code:s?s.code:(p.code+i),name:p.name,date:ss.date,lot:ss.lot,section:ss.section,prod:(s&&s.prod)||ss.prod||'',exp:(s&&s.exp)||ss.exp||''}};
      if(p&&p.microPair){for(let i=1;i<=n;i+=2)for(let k=0;k<c;k++){const a=Object.assign(L1(i),{kind:'Chemical'});a.code=i+1<=n?p.code+i+'+'+(i+1):p.code+i;out.push(a)}}else for(let i=1;i<=n;i++)for(let k=0;k<c;k++)out.push(Object.assign(L1(i),{kind:'Chemical'}));
      const m=bg.querySelector('#st-m').value;
      if(m==='one')for(let i=1;i<=n;i++)out.push(Object.assign(L1(i),{kind:'Microbiology'}));
      if(m==='pair')for(let i=1;i<=n;i+=2){const a=L1(i);a.code=i+1<=n?p.code+i+'+'+(i+1):a.code;a.kind='Microbiology';out.push(a)}
      return out};
    const prev=()=>{const L=labels().slice(0,24);bg.querySelector('#st-prev').innerHTML=L.map(l=>l?'<div class="sticker"><div><b>'+esc(l.code)+'</b> '+esc(l.kind)+'</div><div>'+esc(l.name)+'</div><div>'+niceDate(l.date)+' · Lot '+esc(l.lot||'–')+'</div>'+(l.prod||l.exp?'<div>P '+(l.prod?niceDate(l.prod):'–')+' · E '+(l.exp?niceDate(l.exp):'–')+'</div>':'')+'</div>':'<div class="sticker" style="opacity:.3"></div>').join('')+(labels().length>24?'<p class="small muted" style="grid-column:1/-1">+ '+(labels().length-24)+' more on the next sheet</p>':'')};
    prev();bg.querySelectorAll('input').forEach(i=>i.oninput=prev);bg.querySelector('#st-m').onchange=prev;
    const body=()=>{const L=labels();let h='';for(let i=0;i<L.length;i+=24){h+='<table class="sheet">';for(let r=0;r<8;r++){h+='<tr>';for(let c=0;c<3;c++){const l=L[i+r*3+c];h+='<td>'+(l?'<div class="code">'+esc(l.code)+'<span>'+esc(l.kind)+'</span></div><div>'+esc(l.name)+'</div><div>Filled '+niceDate(l.date)+' · Lot '+esc(l.lot||'-')+'</div>'+(l.prod||l.exp?'<div>Prod '+(l.prod?niceDate(l.prod):'-')+' · Exp '+(l.exp?niceDate(l.exp):'-')+'</div>':''):'')+'</td>'}h+='</tr>'}h+='</table>'}return h};
    const css='@page{size:A4;margin:0}body{margin:0;font-family:Arial,sans-serif}table.sheet{border-collapse:collapse;width:210mm;table-layout:fixed;page-break-after:always}table.sheet td{width:70mm;height:37.1mm;padding:3mm 5mm;vertical-align:top;font-size:10pt;overflow:hidden;box-sizing:border-box}.code{font-size:20pt;font-weight:bold}.code span{float:right;font-size:9pt;font-weight:normal}';
    const fname='stickers-'+(p.code||'')+'-'+ss.date+(ss.lot?'-lot'+ss.lot:'');
    bg.querySelector('.primary').textContent='Print / save as PDF';
    const wb=document.createElement('button');wb.type='button';wb.textContent='Word file';bg.querySelector('.primary').before(wb);
    wb.onclick=()=>saveWord(fname,fname,body(),css);
    bg.querySelector('#stf').onsubmit=e=>{e.preventDefault();openPrint(fname,body(),css);bg.querySelector('#st-msg').textContent='In the print window choose your printer, or "Save as PDF". Scale 100%, margins none.'}});
}

/* ---------- OVERVIEW (doctor) ---------- */
function overviewView(){
  const d=today();const note=S.daynotes[d]||{};
  const sessAll=Object.values(S.sessions).filter(s=>s.date===d);const sess=sessAll.filter(inCat);
  const all=sess.map(s=>({s,pr:sessionProgress(s)}));
  const tgt=all.reduce((a,x)=>a+x.pr.target,0),done=all.reduce((a,x)=>a+x.pr.done,0),bad=all.reduce((a,x)=>a+x.pr.bad,0);
  const live=Object.values(S.samples).filter(s=>inCat(s)&&s.live&&Date.now()-s.live.at<120000).sort((a,b)=>b.live.at-a.live.at);
  const recent=Object.values(S.samples).filter(s=>s.date===d&&inCat(s)).flatMap(s=>{const p=product(s.productId);return Object.entries(s.results||{}).map(([tid,r])=>({s,p,t:(p&&p.tests||[]).find(x=>x.id===tid),r}))}).filter(x=>x.t&&x.r.at&&kindOk(x.t)).sort((a,b)=>b.r.at-a.r.at).slice(0,14);
  const tiles=CATS.map(([k,n])=>{const ss=sessAll.filter(x=>catOfS(x)===k);const pr=ss.map(sessionProgress);const t=pr.reduce((a,x)=>a+x.target,0),dn=pr.reduce((a,x)=>a+x.done,0),b=pr.reduce((a,x)=>a+x.bad,0),m=pr.reduce((a,x)=>a+x.micro,0);
    return '<button class="ctile ct-'+k+(catSel()===k?' on':'')+'" data-cat="'+k+'"><span class="ci ci-'+k+'" aria-hidden="true"></span><b>'+n+'</b><span class="num big">'+dn+' / '+t+'</span><span class="small">'+(ss.length?ss.length+' running':'Nothing today')+'</span><span class="row small">'+(b?'<span class="pill bad">'+b+' out of limit</span>':'')+(m?'<span class="pill warn">'+m+' micro pending</span>':'')+'</span></button>'}).join('');
  const now=Date.now();const pres=Object.entries(S.pres||{}).map(([id,v])=>Object.assign({id},v)).filter(v=>now-v.at<5*60000).sort((a,b)=>b.at-a.at);
  const acts=[];Object.values(S.sessions).filter(x=>x.date===d||[x.validated,x.finalVal].concat(Object.values(x.microVal||{})).some(v=>v&&v.at>now-86400000)).forEach(x=>{const p=product(x.productId);if(x.createdAt&&x.date===d)acts.push({at:x.createdAt,by:x.createdBy,txt:'started <b>'+esc(p?p.name:'')+'</b> '+esc(x.section||''),sid:x.id});if(x.validated)acts.push({at:x.validated.at,by:x.validated.by,txt:'validated chemical of <b>'+esc(p?p.name:'')+'</b>',sid:x.id,rep:'chem'});Object.entries(x.microVal||{}).forEach(([day,v])=>acts.push({at:v.at,by:v.by,txt:'validated <b>'+esc(microName(x,day))+'</b> of <b>'+esc(p?p.name:'')+'</b>',sid:x.id,rep:'micro',day}));if(x.finalVal)acts.push({at:x.finalVal.at,by:x.finalVal.by,txt:'<span class="pill ok">Final</span> validated the whole record of <b>'+esc(p?p.name:'')+'</b>'+(x.lot?' lot '+esc(x.lot):''),sid:x.id,rep:'all'})});
  Object.values(S.samples).filter(x=>x.date===d||(x.testedAt&&x.testedAt>now-86400000)).forEach(x=>{const p=product(x.productId);if(x.testedAt)acts.push({at:x.testedAt,by:x.testedBy,txt:'finished sample <b class="mono">'+esc(x.code)+'</b>',mid:x.id});Object.entries(x.results||{}).forEach(([tid,r])=>{const t=p&&(p.tests||[]).find(y=>y.id===tid);if(t&&r.at&&r.at>now-86400000)acts.push({at:r.at,by:r.by,txt:'entered <b>'+esc(t.name)+'</b> on <b class="mono">'+esc(x.code)+'</b>',mid:x.id})})});
  Object.values(S.acts||{}).filter(a=>a.at>now-86400000).forEach(a=>acts.push({at:a.at,by:a.by,txt:'<span class="pill bad">Deleted</span> '+a.txt.replace(/^deleted /,'')}));
  acts.sort((a,b)=>b.at-a.at);
  const watch=isDoctor()?'<div class="watch" id="watchBox"><div class="card stack"><div class="row between"><h3>In the lab now</h3><span class="small muted">What each person has open</span></div>'+(pres.length?pres.map(v=>'<div class="who"><span class="av">'+esc((v.name||'?').split(' ').map(x=>x[0]).join('').slice(0,2))+'</span><div style="flex:1"><b>'+esc(v.name)+'</b> <span class="small muted">'+esc(roleName(v.role))+'</span><div class="small">'+where(v)+'</div></div><span class="small muted">'+(now-v.at<90000?'<span class="live-dot"></span> now':ago(v.at))+'</span>'+(v.sampleId&&S.samples[v.sampleId]?'<button class="ghost" data-open-sample="'+v.sampleId+'">Look</button>':v.sessionId&&S.sessions[v.sessionId]?'<button class="ghost" data-open-session="'+v.sessionId+'">Look</button>':'')+'</div>').join(''):'<p class="muted small">Nobody has the lab open right now.</p>')+'</div>'+
    '<div class="card stack"><div class="row between"><h3>What happened today</h3><span class="small muted">Newest first</span></div><div class="feed">'+(acts.length?acts.slice(0,40).map(a=>'<div class="ev"><span class="num small muted">'+hhmm(a.at)+'</span><span><b>'+esc(person(a.by).name)+'</b> '+a.txt+'</span>'+(a.rep&&S.sessions[a.sid]?'<button class="ghost small" data-frep="'+a.sid+'|'+a.rep+'|'+(a.day||'')+'|pdf">PDF</button><button class="ghost small" data-frep="'+a.sid+'|'+a.rep+'|'+(a.day||'')+'|doc">Word</button>':'')+(a.mid&&S.samples[a.mid]?'<button class="ghost small" data-open-sample="'+a.mid+'">Open</button>':a.sid&&S.sessions[a.sid]?'<button class="ghost small" data-open-session="'+a.sid+'">Open</button>':'')+'</div>').join(''):'<p class="muted small">Nothing yet today.</p>')+'</div></div></div>':'';
  let h='<div class="stack"><h1>Live overview · '+niceDate(d)+'</h1>'+watch+'<div class="ctiles">'+tiles+'</div>'+catBar()+kindBar()+'<h2>'+esc(catLabel(catSel()))+'</h2>';
  h+='<div class="card row between"><div class="row"><b class="num" style="font-size:22px">'+done+' / '+tgt+'</b><span>samples tested today</span>'+(bad?'<span class="pill bad">'+bad+' out of limit</span>':'<span class="pill ok">No results out of limit</span>')+'</div><div class="bar" style="flex:1;min-width:120px;max-width:360px"><i style="width:'+(tgt?Math.round(100*done/tgt):0)+'%"></i></div></div>';
  h+='<div class="card stack"><h3>Note for the lab today</h3><textarea id="dn" placeholder="Shown at the top of the lab’s Today page">'+esc(note.text||'')+'</textarea><div class="row between"><span class="small muted">'+(note.at?'Last saved '+hhmm(note.at):'')+'</span><button class="primary" id="dnSave">Save note</button></div></div>';
  h+='<div class="card stack"><div class="row between"><h3>Working right now</h3><span class="small muted">Updates as they type</span></div>'+(live.length?'<table><tr><th>Who</th><th>Sample</th><th>Test</th><th>Entry</th><th>When</th></tr>'+live.map(s=>{const p=product(s.productId);const t=(p&&p.tests||[]).find(x=>x.id===s.live.testId);const r=resultOf(s,t||{});const val=t&&t.kind==='org'?(r.value||''):(r.in?Object.entries(r.in).map(([k,v])=>k+'='+v).join(' '):'');
      return '<tr><td><span class="live-dot"></span> '+esc(person(s.live.by).name)+'</td><td><button class="ghost" data-open-sample="'+s.id+'"><b class="mono">'+esc(s.code)+'</b></button> <span class="small muted">'+esc(p?p.name:'')+'</span></td><td>'+esc(t?t.name:'')+'</td><td class="mono small">'+esc(val)+'</td><td class="small muted">'+ago(s.live.at)+'</td></tr>'}).join('')+'</table>':'<p class="muted small">Nobody is typing at the moment.</p>')+'</div>';
  h+='<h2>Today’s testing</h2>'+(all.length?'<div class="grid">'+sess.map(sessCard).join('')+'</div>':'<div class="card muted">The lab has not started anything today.</div>');
  h+='<div class="card stack"><h3>Latest entries</h3>'+(recent.length?'<div class="tablewrap"><table><tr><th>Time</th><th>Sample</th><th>Test</th><th>Result</th><th>By</th></tr>'+recent.map(x=>{const st=x.t.kind==='org'?(x.r.value==='Not acceptable'?'bad':''):resOuts(x.t,x.r).some(o=>o.state==='bad')?'bad':'';
      return '<tr><td class="num small">'+hhmm(x.r.at)+'</td><td><button class="ghost" data-open-sample="'+x.s.id+'"><b class="mono">'+esc(x.s.code)+'</b></button></td><td>'+esc(x.t.name)+'</td><td class="mono small"><span class="out '+st+'">'+esc(x.t.kind==='org'?(x.r.value||''):resOuts(x.t,x.r).map(o=>o.label+' '+fmt(o.value,o.dp)).join(' · '))+'</span></td><td class="small">'+esc(person(x.r.by).name)+'</td></tr>'}).join('')+'</table></div>':'<p class="muted small">No results entered today.</p>')+'</div>';
  return h+'</div>';
}
function bindOverview(){
  $('#dnSave').onclick=()=>{const d=today();const v={text:$('#dn').value.trim(),by:S.me.id,at:Date.now()};S.daynotes[d]=v;queueWrite('daynotes/'+d,v);S.dirty=false;toast('Note saved for the lab')};
  bindCommon();
}

/* ---------- RECORDS ---------- */
let histFilter={q:'',product:'',from:addDays(dubaiToday(),-29),to:'',prod:'',exp:'',status:''};
let microF={q:'',from:'',to:'',prod:'',exp:'',product:'',test:'',ready:false};
function historyView(){
  const F=histFilter;const ss=Object.values(S.sessions).filter(s=>inCat(s)&&(!F.product||s.productId===F.product)&&(!F.from||s.date>=F.from)&&(!F.to||s.date<=F.to)&&qMatch(F,s)&&peMatch(F,s)&&(!F.status||(F.status==='val'?!!s.validated:!s.validated))).sort((a,b)=>b.date.localeCompare(a.date)||(b.createdAt||0)-(a.createdAt||0));
  let h='<div class="stack">'+catBar()+'<h1>Records · '+esc(catLabel(catSel()))+' <span class="small muted">'+ss.length+'</span></h1>'+fBar(histFilter,'hfBar',{quick:'<div class="kindbar">'+[['','Any status'],['open','Not validated'],['val','Validated']].map(x=>'<button type="button" class="kind'+((histFilter.status||'')===x[0]?' on':'')+'" data-fst="'+x[0]+'">'+x[1]+'</button>').join('')+'</div>'});
  h+='<div class="kindbar"><button type="button" class="kind'+(S.recMode!=='table'?' on':'')+'" data-recm="list">Records</button><button type="button" class="kind'+(S.recMode==='table'?' on':'')+'" data-recm="table">Chemical results table</button></div>';
  if(!ss.length)return h+'<div class="card muted">No records in this period.</div></div>';
  h+='<div class="row"><button id="perRep" class="primary">Report for these '+ss.length+' records (PDF)</button><button id="perRepW" class="ghost">Word</button><span class="small muted">Uses the filters above: pick Today, Last 7 days, Last 30 days or your own dates.</span></div>';
  S._perList=ss.map(x=>x.id);
  if(S.recMode==='table')return h+resultsTable(ss)+'</div>';
  if(isDoctor())h+='<div class="row delbar"><label class="row small"><input type="checkbox" id="hs-all"> Select all</label><button class="ghost danger" id="hs-del" disabled>Delete selected</button></div>';
  h+='<div class="card tablewrap"><table><tr>'+(isDoctor()?'<th></th>':'')+'<th>Date</th><th>Product</th><th>Section</th><th>Lot</th><th>Samples</th><th>Out of limit</th><th>Micro</th><th>Status</th></tr>'+ss.map(s=>{const p=product(s.productId);const pr=sessionProgress(s);
    return '<tr>'+(isDoctor()?'<td><input type="checkbox" class="hs" value="'+s.id+'" aria-label="Select"></td>':'')+'<td class="num">'+esc(s.date)+'</td><td><button class="ghost" data-open-session="'+s.id+'">'+esc(p?p.name:'?')+'</button>'+(heatText(s)?'<div class="small" style="color:#8a5a00">🔥 heated: '+esc(heatText(s))+'</div>':'')+'</td><td>'+esc(s.section)+'</td><td class="num">'+esc(s.lot||'–')+'</td><td class="num">'+pr.done+'/'+pr.target+'</td><td>'+(pr.bad?'<span class="pill bad">'+pr.bad+'</span>':'<span class="muted">0</span>')+'</td><td>'+(pr.micro?'<span class="pill warn">'+pr.micro+' pending</span>':'<span class="muted">–</span>')+'</td><td>'+statusPill(s)+'</td></tr>'}).join('')+'</table></div>';
  return h+'</div>';
}
function resultsTable(ss){
  const pids=[...new Set(ss.map(x=>x.productId))];let pid=histFilter.product&&pids.includes(histFilter.product)?histFilter.product:null;
  if(!pid){const last=ss.slice().sort((a,b)=>(b.date+(b.createdAt||0)).localeCompare(a.date+(a.createdAt||0)))[0];pid=last&&last.productId}
  const p=product(pid);if(!p)return '';
  const tests=(p.tests||[]).filter(t=>t.kind!=='micro');const cols=[];tests.forEach(t=>{if(t.kind==='org')cols.push({t,o:null,label:t.name});else (t.outputs||[]).forEach(o=>cols.push({t,o,label:o.label+(o.unit?' ('+o.unit+')':'')}))});
  const rows=[];ss.filter(x=>x.productId===pid).sort((a,b)=>b.date.localeCompare(a.date)).forEach(x=>sessionSamples(x.id).forEach(m=>rows.push({ss:x,m})));
  let h='<div class="row"><span class="small muted">Product</span>'+pids.map(id=>'<button type="button" class="kind'+(id===pid?' on':'')+'" data-rtp="'+id+'">'+esc((product(id)||{}).name||id)+'</button>').join('')+'<button type="button" class="ghost small" id="rtCsv" style="margin-left:auto">Download Excel (CSV)</button></div>';
  h+='<div class="card tablewrap"><table class="rtab"><tr><th>Date</th><th>Lot</th><th>Sample</th><th>Taken by</th>'+cols.map(c=>'<th>'+esc(c.label)+'</th>').join('')+'<th>Status</th></tr>';
  h+='<tr class="lim"><td colspan="4">Limit</td>'+cols.map(c=>'<td>'+esc(c.o?limitText(c.o)||'–':'Acceptable')+'</td>').join('')+'<td></td></tr>';
  const csv=[['Date','Lot','Sample','Taken by'].concat(cols.map(c=>c.label)).concat(['Status'])];
  rows.forEach(({ss:x,m})=>{const line=[x.date,x.lot||'',m.code,m.takenBy?person(m.takenBy).name:''];
    h+='<tr><td class="num">'+esc(x.date)+'</td><td class="num">'+esc(x.lot||'–')+'</td><td><button class="ghost" data-open-sample="'+m.id+'"><b class="mono">'+esc(m.code)+'</b></button></td><td>'+esc(m.takenBy?person(m.takenBy).name:'')+'</td>'+cols.map(c=>{const r=resultOf(m,c.t);
      if(!c.o){line.push(r.value||'');return '<td'+(r.value==='Not acceptable'?' class="bad"':'')+'>'+esc(r.value||'–')+'</td>'}
      const o=resOuts(c.t,r).find(y=>y.key===c.o.key);if(!o||o.value==null){line.push('');return '<td class="muted">–</td>'}line.push(fmt(o.value,o.dp)+(r.late?' (late)':''));
      return '<td class="num'+(o.state==='bad'?' bad':'')+'">'+fmt(o.value,o.dp)+(r.late?' <span class="pill late">late</span>':'')+'</td>'}).join('')+'<td>'+(x.finalVal?'<span class="pill ok">Fully validated</span>':x.validated?'<span class="pill ok">Validated</span>':m.testedBy?'<span class="pill">Finished</span>':'<span class="pill warn">Open</span>')+'</td></tr>';
    line.push(x.finalVal?'Fully validated':x.validated?'Validated':m.testedBy?'Finished':'Open');csv.push(line)});
  S._rtCsv={name:'ATIC-chemical-'+(p.code||'')+'.csv',rows:csv};
  return h+'</table></div>'}
function periodReport(fmtx){const L=(S._perList||[]).map(id=>S.sessions[id]).filter(Boolean).sort((a,b)=>a.date.localeCompare(b.date));if(!L.length)return toast('No records in this period');
  const F=histFilter,from=F.from||L[0].date,to=F.to||L[L.length-1].date;const per=from===to?niceDate(from):niceDate(from)+' – '+niceDate(to);
  let h='<h1>ATIC Oman · Laboratory report · '+esc(per)+'</h1><div class="muted">'+L.length+' record'+(L.length>1?'s':'')+' · '+esc(catLabel(catSel()))+(F.product?' · '+esc((product(F.product)||{}).name||''):'')+' · made '+niceDate(today())+'</div>';
  h+='<h2>Summary</h2><table><tr><th>Date</th><th>Product</th><th>Section</th><th>Lot</th><th>Samples</th><th>Out of limit</th><th>Micro waiting</th><th>Status</th></tr>'+L.map(s=>{const p=product(s.productId)||{};const pr=sessionProgress(s);return '<tr><td>'+niceDate(s.date)+'</td><td>'+esc(p.name||'')+'</td><td>'+esc(s.section||'')+'</td><td>'+esc(s.lot||'–')+'</td><td>'+pr.done+'/'+pr.target+'</td><td'+(pr.bad?' class="bad"':'')+'>'+pr.bad+'</td><td>'+pr.micro+'</td><td>'+(s.finalVal?'Fully validated':s.validated?'Chemical validated':'Not validated')+'</td></tr>'}).join('')+'</table>';
  [...new Set(L.map(s=>s.productId))].forEach(pid=>{const p=product(pid);if(!p)return;const stat={};const ts=testsOf(p).filter(t=>t.kind!=='org');
    L.filter(s=>s.productId===pid).forEach(ss=>sessionSamples(ss.id).forEach(x=>ts.forEach(t=>{if(groupTest(t)){if(grpLead(x,t).id!==x.id)return}else{if(isMate(x)&&!perBatch(t,x))return;if(t.kind==='micro'&&(pairSkip(x)||!testActive(x,t)))return}
      resOuts(t,resultOf(x,t)).forEach(o=>{const oc=(t.outputs||[]).find(y=>y.key===o.key);if(!oc||o.value==null||isNaN(o.value))return;const k=t.id+'|'+o.key;(stat[k]=stat[k]||{c:{t,o:oc,label:oc.label+(oc.unit?' ('+oc.unit+')':'')},v:[],lab:[]});stat[k].v.push(Number(o.value));stat[k].lab.push(x.code)})})));
    const sh=statsHTML(stat);if(sh)h+='<h2 style="margin-top:18px">'+esc(p.name)+'</h2>'+sh.replace('<h2>Descriptive statistics</h2>','<h3>Descriptive statistics · all '+esc(p.name)+' results in this period</h3>')});
  h+='<h2 style="margin-top:18px">Details of every record</h2>'+L.map(s=>'<div style="page-break-before:always;margin-top:16px">'+reportBody(s,'all')+'</div>').join('');
  const name='ATIC-lab-report-'+from+(to!==from?'-to-'+to:'');if(fmtx==='doc')saveWord(name,name,h);else openPrint(name,h)}
function bindHistory(){
  const pr0=$('#perRep');pr0&&(pr0.onclick=()=>periodReport());const pw=$('#perRepW');pw&&(pw.onclick=()=>periodReport('doc'));
  document.querySelectorAll('[data-recm]').forEach(b=>b.onclick=()=>{S.recMode=b.dataset.recm;render()});
  document.querySelectorAll('[data-rtp]').forEach(b=>b.onclick=()=>{histFilter.product=b.dataset.rtp;render()});
  const rc=$('#rtCsv');rc&&(rc.onclick=()=>{const c=S._rtCsv;if(!c)return;const txt=c.rows.map(r=>r.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(',')).join('\r\n');S.downloads.save({filename:c.name,data:new Blob(['\ufeff'+txt],{type:'text/csv'})});toast('Saved '+c.name)});
  const del=$('#hs-del');if(del){const boxes=[...document.querySelectorAll('.hs')];const upd=()=>{const n=boxes.filter(b=>b.checked).length;del.disabled=!n;del.textContent=n?'Delete '+n+' record'+(n>1?'s':''):'Delete selected';delete del.dataset.armed};
    boxes.forEach(b=>b.onchange=upd);$('#hs-all').onchange=e=>{boxes.forEach(b=>b.checked=e.target.checked);upd()};
    del.onclick=async function(){const ids=boxes.filter(b=>b.checked).map(b=>b.value);if(!ids.length)return;if(!this.dataset.armed){this.dataset.armed=1;this.textContent='Press again: delete '+ids.length+' record(s) and their samples';return}
      this.disabled=true;try{for(const id of ids){for(const x of sessionSamples(id)){await S.db.doc('samples/'+x.id).delete();delete S.samples[x.id]}await S.db.doc('sessions/'+id).delete();delete S.sessions[id]}logAct('deleted '+ids.length+' record(s) from Records');toast('Deleted')}catch(e){toast('Could not delete: '+(e.code||e.message))}render()}}
fBind(histFilter,'hfBar');document.querySelectorAll('[data-fst]').forEach(b=>b.onclick=()=>{histFilter.status=b.dataset.fst;render()});bindCommon()}


/* ---------- FIND & VIEW (lab manager / admin) ---------- */
function fNorm(s){return String(s==null?'':s).toLowerCase()}
function fDates(q){const out=[];(q.match(/\b\d{1,2}[\/.-]\d{1,2}(?:[\/.-]\d{2,4})?\b/g)||[]).forEach(m=>{const a=m.split(/[\/.-]/);const y=a[2]?(a[2].length===2?'20'+a[2]:a[2]):'';out.push((y?y+'-':'')+a[1].padStart(2,'0')+'-'+a[0].padStart(2,'0'))});return out}
function sessHay(ss){const p=product(ss.productId)||{};const smp=sessionSamples(ss.id);const ppl=new Set();smp.forEach(x=>{if(x.takenBy)ppl.add(person(x.takenBy).name);if(x.testedBy)ppl.add(person(x.testedBy).name)});[ss.validated,ss.finalVal].concat(Object.values(ss.microVal||{})).forEach(v=>{if(v&&v.by)ppl.add(person(v.by).name)});
  return fNorm([p.name,p.code,catLabel(catOfP(p)),ss.lot,ss.section,ss.date,niceDate(ss.date),ss.prod,ss.exp,niceDate(ss.prod),niceDate(ss.exp)].concat(smp.map(x=>x.code+' '+(x.tank||'')+' '+(x.batch||''))).concat([...ppl]).join(' '))}
function sampHay(x){const ss=S.sessions[x.sessionId]||{};const p=product(ss.productId)||{};return fNorm([x.code,x.tank,x.batch,p.name,p.code,ss.lot,ss.date,niceDate(ss.date),x.takenBy?person(x.takenBy).name:'',x.testedBy?person(x.testedBy).name:''].join(' '))}
const DRX=/^\d{1,2}[\/.-]\d{1,2}([\/.-]\d{2,4})?$/;
function fWords(q,hay,dates){const ws=fNorm(q).split(/\s+/).filter(w=>w&&!DRX.test(w));return ws.every(w=>hay.includes(w))&&dates.every(d=>hay.includes(d))}
function sessLate(ss){const p=product(ss.productId);return sessionSamples(ss.id).some(x=>testsOf(p).some(t=>resultOf(x,t).late))}
const FCHIPS=[['','Everything'],['today','Today'],['week','Last 7 days'],['open','Not validated'],['bad','Out of limit'],['micro','Micro waiting'],['late','Filled late'],['val','Fully validated']];
function fChip(ss,c){const d=today();if(!c)return true;if(c==='today')return ss.date===d;if(c==='week')return ss.date>=addDays(d,-6);if(c==='open')return !ss.validated;if(c==='val')return !!ss.finalVal||allValidated(ss);const pr=sessionProgress(ss);if(c==='bad')return pr.bad>0;if(c==='micro')return pr.micro>0;if(c==='late')return sessLate(ss);return true}
function findView(){const q=S.fq||'',c=S.fchip||'',dates=fDates(q);const hasQ=!!q.trim();const MAX=S.fmore?400:40;
  const all=Object.values(S.sessions).sort((a,b)=>b.date.localeCompare(a.date)||(b.createdAt||0)-(a.createdAt||0));
  const recs=all.filter(ss=>fChip(ss,c)&&(!hasQ||fWords(q,sessHay(ss),dates)));
  let h='<div class="stack"><h1>Find & view</h1><p class="muted small" style="margin:-6px 0 0">Type anything: a product, lot, sample (GM3), person, test (Brix), or a date (10/11). Or tap a quick view.</p>'+
    '<input id="fq" class="fsearch" type="search" value="'+esc(q)+'" placeholder="e.g. 26314 · GM1+2 · Brix · Tahani · 10/11 · water" style="font-size:17px;padding:12px 14px">'+
    '<div class="kindbar">'+FCHIPS.map(x=>{const n=all.filter(ss=>fChip(ss,x[0])).length;return '<button type="button" class="kind'+(c===x[0]?' on':'')+'" data-fchip="'+x[0]+'">'+x[1]+' <span class="muted small">'+n+'</span></button>'}).join('')+'</div>';
  if(!hasQ&&!c){const prods=(S.cfg.products||[]).map(p=>{const L=all.filter(s=>s.productId===p.id);return{p,n:L.length,last:L[0]&&L[0].date,open:L.filter(s=>!s.validated).length}}).filter(x=>x.n);
    h+='<h2>Go straight to a product</h2><div class="ctiles">'+prods.map(x=>'<button class="ctile" data-fprod="'+x.p.id+'"><b>'+esc(x.p.name)+'</b><span class="small muted">'+esc(catLabel(catOfP(x.p)))+' · '+x.n+' record'+(x.n>1?'s':'')+'</span><span class="small">Last: '+niceDate(x.last)+(x.open?' · <span class="pill warn">'+x.open+' not validated</span>':'')+'</span></button>').join('')+'</div><h2>Latest records</h2>'}
  else h+='<h2>Records <span class="small muted">'+recs.length+'</span></h2>';
  h+=recs.length?'<div class="card tablewrap"><table><tr><th>Date</th><th>Product</th><th>Section</th><th>Lot</th><th>Samples</th><th>Out of limit</th><th>Micro</th><th>Status</th><th>Reports</th></tr>'+recs.slice(0,MAX).map(s=>{const p=product(s.productId)||{};const pr=sessionProgress(s);
    return '<tr><td class="num">'+niceDate(s.date)+'</td><td><button class="ghost" data-open-session="'+s.id+'"><b>'+esc(p.name||'?')+'</b></button></td><td>'+esc(s.section||'')+'</td><td class="num">'+esc(s.lot||'–')+'</td><td class="num">'+pr.done+'/'+pr.target+'</td><td>'+(pr.bad?'<span class="pill bad">'+pr.bad+'</span>':'<span class="muted">0</span>')+'</td><td>'+(pr.micro?'<span class="pill warn">'+pr.micro+'</span>':'<span class="muted">–</span>')+'</td><td>'+statusPill(s)+'</td><td style="white-space:nowrap"><button class="ghost small" data-frep="'+s.id+'|chem">Chemical</button> <button class="ghost small" data-frep="'+s.id+'|all">Full</button></td></tr>'}).join('')+'</table></div>'+(recs.length>MAX?'<button class="ghost" id="fmore">Show all '+recs.length+'</button>':''):'<div class="card muted">No records found. Try fewer words.</div>';
  if(hasQ){
    const smp=Object.values(S.samples).filter(x=>S.sessions[x.sessionId]&&fChip(S.sessions[x.sessionId],c)&&fWords(q,sampHay(x),dates)).sort((a,b)=>S.sessions[b.sessionId].date.localeCompare(S.sessions[a.sessionId].date)||(a.n||0)-(b.n||0));
    if(smp.length)h+='<h2>Samples <span class="small muted">'+smp.length+'</span></h2><div class="card tablewrap"><table><tr><th>Sample</th><th>Product</th><th>Date</th><th>Lot</th><th>Taken by</th><th>Tested by</th><th>Out of limit</th></tr>'+smp.slice(0,MAX).map(x=>{const ss=S.sessions[x.sessionId];const p=product(ss.productId)||{};const bad=sampleFlags(x,p);return '<tr><td><button class="ghost" data-open-sample="'+x.id+'"><b class="mono">'+esc(x.code)+'</b></button></td><td>'+esc(p.name||'')+'</td><td class="num">'+niceDate(ss.date)+'</td><td class="num">'+esc(ss.lot||'–')+'</td><td>'+esc(x.takenBy?person(x.takenBy).name:'')+'</td><td>'+esc(x.testedBy?person(x.testedBy).name:'')+'</td><td>'+(bad?'<span class="pill bad">'+bad+'</span>':'<span class="muted">0</span>')+'</td></tr>'}).join('')+'</table></div>';
    const words=fNorm(q).split(/\s+/).filter(w=>w.length>=2&&!/^\d/.test(w));const rows=[];
    if(words.length)Object.values(S.samples).forEach(x=>{const ss=S.sessions[x.sessionId];if(!ss||!fChip(ss,c))return;const p=product(ss.productId)||{};const sh=sessHay(ss);if(!dates.every(d=>sh.includes(d)))return;
      testsOf(p).forEach(tt=>(tt.outputs||[]).forEach(o=>{const nm=fNorm(tt.name+' '+o.label);const rest=words.filter(w=>!nm.includes(w));if(rest.length===words.length)return;if(!rest.every(w=>sh.includes(w)||sampHay(x).includes(w)))return;
        const r=resultOf(x,tt);const v=resOuts(tt,r).find(y=>y.key===o.key);if(!v||v.value==null||isNaN(v.value))return;rows.push({x,ss,p,o,label:o.label+(o.unit?' ('+o.unit+')':''),v,late:r.late})}))});
    if(rows.length){rows.sort((a,b)=>b.ss.date.localeCompare(a.ss.date)||(a.x.n||0)-(b.x.n||0));const vals=rows.map(r=>Number(r.v.value));const m=vals.reduce((s,v)=>s+v,0)/vals.length;const sd=vals.length>1?Math.sqrt(vals.reduce((s,v)=>s+(v-m)*(v-m),0)/(vals.length-1)):0;const bad=rows.filter(r=>r.v.state==='bad').length;const one=new Set(rows.map(r=>r.label)).size===1;
      h+='<h2>Results <span class="small muted">'+rows.length+'</span></h2>'+(one?'<div class="row small"><span class="pill">Mean '+fmt(m)+'</span><span class="pill">SD '+fmt(sd)+'</span><span class="pill">CV '+(m?fmt(Math.round(sd/Math.abs(m)*1e4)/100)+' %':'–')+'</span><span class="pill">Min '+fmt(Math.min(...vals))+'</span><span class="pill">Max '+fmt(Math.max(...vals))+'</span>'+(bad?'<span class="pill bad">'+bad+' out of limit</span>':'<span class="pill ok">All within limit</span>')+'</div>':'')+
        '<div class="card tablewrap"><table><tr><th>Date</th><th>Product</th><th>Lot</th><th>Sample</th><th>Test</th><th>Result</th><th>Limit</th></tr>'+rows.slice(0,MAX).map(r=>'<tr><td class="num">'+niceDate(r.ss.date)+'</td><td>'+esc(r.p.name||'')+'</td><td class="num">'+esc(r.ss.lot||'–')+'</td><td><button class="ghost" data-open-sample="'+r.x.id+'"><b class="mono">'+esc(r.x.code)+'</b></button></td><td>'+esc(r.label)+'</td><td class="num'+(r.v.state==='bad'?' bad':'')+'">'+fmt(r.v.value)+(r.late?' <span class="pill late">late</span>':'')+'</td><td>'+esc(limitText(r.o)||'–')+'</td></tr>').join('')+'</table></div>'+(rows.length>MAX?'<button class="ghost" id="fmore">Show all '+rows.length+'</button>':'')}
    const ppl=Object.values(S.people).filter(pp=>pp.name&&fNorm(pp.name).includes(fNorm(q.trim())));
    if(ppl.length)h+='<h2>People</h2><div class="ctiles">'+ppl.map(pp=>{const taken=Object.values(S.samples).filter(x=>x.takenBy===pp.id).length,tested=Object.values(S.samples).filter(x=>x.testedBy===pp.id).length;return '<div class="card stack" style="gap:4px"><b>'+esc(pp.name)+'</b><span class="small muted">Took '+taken+' sample'+(taken===1?'':'s')+' · finished '+tested+'</span></div>'}).join('')+'</div>'}
  return h+'</div>'}
function bindFind(){const i=$('#fq');if(i){let tm;i.oninput=()=>{clearTimeout(tm);tm=setTimeout(()=>{S.fq=i.value;S.fmore=false;const pos=i.selectionStart;render();const n=$('#fq');if(n){n.focus();n.setSelectionRange(pos,pos)}},300)}}
  document.querySelectorAll('[data-fchip]').forEach(b=>b.onclick=()=>{S.fchip=b.dataset.fchip;S.fmore=false;render()});
  document.querySelectorAll('[data-fprod]').forEach(b=>b.onclick=()=>{const p=product(b.dataset.fprod);S.cat=catOfP(p);lsSet('lab.cat',S.cat);Object.keys(histFilter).forEach(k=>histFilter[k]=typeof histFilter[k]==='boolean'?false:'');histFilter.product=p.id;S.view='history';render()});
  document.querySelectorAll('[data-frep]').forEach(b=>b.onclick=()=>{const[a,k]=b.dataset.frep.split('|');const ss=S.sessions[a];ss&&report(ss,k)});
  const m=$('#fmore');m&&(m.onclick=()=>{S.fmore=true;render()});bindCommon()}

/* ---------- filters (Records, Micro pending) ---------- */
function fBar(F,id,extra){const d=today();const q=[['today','Today',d,d],['7','Last 7 days',addDays(d,-6),''],['30','Last 30 days',addDays(d,-29),''],['all','All','','']];
  const cur=q.find(x=>(F.from||'')===x[2]&&(F.to||'')===x[3]);const more=!!(F.prod||F.exp||F.product||F.test||(!cur&&(F.from||F.to)));
  return '<div class="filters" id="'+id+'"><input class="fsearch" data-f="q" value="'+esc(F.q||'')+'" placeholder="Search lot, product or sample (e.g. 26309, GM3)…">'+
    '<div class="kindbar">'+q.map(x=>'<button type="button" class="kind'+(cur&&cur[0]===x[0]?' on':'')+'" data-fq="'+x[2]+'|'+x[3]+'">'+x[1]+'</button>').join('')+'</div>'+
    (extra&&extra.quick||'')+
    '<details'+(more?' open':'')+'><summary class="small">More filters</summary><div class="row" style="margin-top:8px;gap:10px;flex-wrap:wrap">'+
    '<label class="fl"><span>'+(extra&&extra.dateLabel||'Filling date')+' from</span><input data-f="from" type="date" value="'+esc(F.from||'')+'"></label><label class="fl"><span>to</span><input data-f="to" type="date" value="'+esc(F.to||'')+'"></label>'+
    '<label class="fl"><span>Production date</span><input data-f="prod" type="date" value="'+esc(F.prod||'')+'"></label><label class="fl"><span>Expiry date</span><input data-f="exp" type="date" value="'+esc(F.exp||'')+'"></label>'+
    '<label class="fl"><span>Product</span><select data-f="product"><option value="">All</option>'+(S.cfg.products||[]).filter(p=>catSel()==='all'||catOfP(p)===catSel()).map(p=>'<option value="'+p.id+'"'+(F.product===p.id?' selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select></label>'+
    (extra&&extra.more||'')+'<button type="button" class="ghost small" data-fclear>Clear all</button></div></details></div>'}
function fBind(F,id){const box=$('#'+id);if(!box)return;
  box.querySelectorAll('[data-f]').forEach(i=>{if(i.dataset.f==='q'){let tm;i.oninput=()=>{clearTimeout(tm);tm=setTimeout(()=>{F.q=i.value.trim();const pos=i.selectionStart;render();const n=document.querySelector('#'+id+' .fsearch');if(n){n.focus();n.setSelectionRange(pos,pos)}},350)};return}i.onchange=()=>{F[i.dataset.f]=i.type==='checkbox'?i.checked:i.value.trim();render()}});
  box.querySelectorAll('[data-fq]').forEach(b=>b.onclick=()=>{const[a,c]=b.dataset.fq.split('|');F.from=a;F.to=c;render()});
  const c=box.querySelector('[data-fclear]');c&&(c.onclick=()=>{Object.keys(F).forEach(k=>F[k]=typeof F[k]==='boolean'?false:'');render()})}
function qMatch(F,ss,extra){if(!F.q)return true;const p=product(ss.productId)||{};const hay=[p.name,p.code,ss.lot,ss.section].concat(sessionSamples(ss.id).map(x=>x.code)).concat(extra||[]).join(' ').toLowerCase();return F.q.toLowerCase().split(/\s+/).every(w=>hay.includes(w))}
function peMatch(F,ss){const smp=sessionSamples(ss.id);const has=(k,v)=>!v||ss[k]===v||smp.some(x=>x[k]===v);return has('prod',F.prod)&&has('exp',F.exp)}
/* ---------- MICRO PENDING ---------- */
function microList(){return Object.values(S.samples).flatMap(s=>{const p=product(s.productId);return sampleMicroPending(s,p).map(t=>({s,p,t,ready:readDay(s,t)}))}).sort((a,b)=>a.ready.localeCompare(b.ready))}
function microPendingCount(){const d=today();return microList().filter(x=>x.ready<=d).length}
function microView(){
  const F=microF;const d=today();const all=microList().filter(x=>catSel()==='all'||catOfP(x.p)===catSel());
  const L=all.filter(x=>{const ss=S.sessions[x.s.sessionId]||{};return (!F.from||x.ready>=F.from)&&(!F.to||x.ready<=F.to)&&(!F.q||qMatch(F,ss,[x.t.name]))&&(!F.prod||(x.s.prod||ss.prod)===F.prod)&&(!F.exp||(x.s.exp||ss.exp)===F.exp)&&(!F.product||x.s.productId===F.product)&&(!F.test||x.t.name===F.test)&&(!F.ready||x.ready<=d)});
  const tests=[...new Set(all.map(x=>x.t.name))].sort();
  let h='<div class="stack">'+catBar()+'<div><h1>Microbiology pending · '+esc(catLabel(catSel()))+'</h1><p class="muted">Plates waiting to be read. A line disappears as soon as its result is entered.</p></div>'+fBar(microF,'mfBar',{dateLabel:'Read on',quick:'<div class="kindbar"><button type="button" class="kind'+(!microF.ready?' on':'')+'" data-fr="0">All waiting</button><button type="button" class="kind'+(microF.ready?' on':'')+'" data-fr="1">Ready to read now</button></div>',more:'<label class="fl"><span>Test</span><select data-f="test"><option value="">All</option>'+tests.map(t=>'<option'+(microF.test===t?' selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label>'});
  if(!L.length)return h+'<div class="card muted">'+(all.length?'Nothing matches these filters.':'No microbiology results are waiting.')+'</div></div>';
  h+='<div class="card tablewrap"><table><tr><th>Read on</th><th>Sample</th><th>Product</th><th>Lot</th><th>Production</th><th>Expiry</th><th>Test</th><th></th></tr>'+L.map(x=>{const ss=S.sessions[x.s.sessionId]||{};
    return '<tr><td class="num">'+(x.ready<=d?'<span class="pill warn">'+niceDate(x.ready)+'</span>':niceDate(x.ready))+'</td><td class="mono"><b>'+esc(microCode(x.s))+'</b> <span class="small muted">'+esc(x.s.date)+'</span></td><td>'+esc(x.p?x.p.name:'')+'</td><td class="num">'+esc(ss.lot||'–')+'</td><td class="num small">'+((x.s.prod||ss.prod)?niceDate(x.s.prod||ss.prod):'–')+'</td><td class="num small">'+((x.s.exp||ss.exp)?niceDate(x.s.exp||ss.exp):'–')+'</td><td>'+esc(x.t.name)+'</td><td><button class="ghost" data-open-sample="'+x.s.id+'">Enter result</button></td></tr>'}).join('')+'</table></div>';
  return h+'</div>';
}
function bindMicro(){fBind(microF,'mfBar');document.querySelectorAll('[data-fr]').forEach(b=>b.onclick=()=>{microF.ready=b.dataset.fr==='1';render()});bindCommon()}

/* ---------- TASKS ---------- */
function tasksView(){
  const ts=Object.values(S.tasks).sort((a,b)=>b.at-a.at);
  const mine=isDoctor()?ts:ts.filter(t=>!t.to||t.to===S.me.id);
  const open=mine.filter(t=>!t.done),done=mine.filter(t=>t.done).slice(0,20);
  const techs=Object.values(S.people).filter(p=>p.active!==false&&p.role==='lab');
  let h='<div class="stack" style="max-width:760px"><h1>Tasks</h1>';
  if(isDoctor())h+='<form id="tf" class="taskadd"><input id="tf-t" required placeholder="Write a task for the lab…" autocomplete="off">'+(techs.length?'<select id="tf-to" aria-label="For"><option value="">Everyone</option>'+techs.map(p=>'<option value="'+p.id+'">'+esc(p.name)+'</option>').join('')+'</select>':'')+'<button class="primary">Send</button></form>';
  h+=open.length?'<div class="tasklist">'+open.map(t=>'<div class="task"><button class="tick" data-taskdone="'+t.id+'" aria-label="Mark done"></button><span class="tt">'+esc(t.text)+'</span><span class="small muted">by '+esc(person(t.from).name.split(' ')[0])+(t.to?' → '+esc(person(t.to).name.split(' ')[0]):'')+' · '+hhmm(t.at)+'</span>'+(isDoctor()?'<button class="ghost danger" data-taskdel="'+t.id+'" title="Delete">×</button>':'')+'</div>').join('')+'</div>':'<div class="card muted">Nothing to do.</div>';
  if(done.length)h+='<details><summary class="small muted">Done ('+done.length+')</summary><div class="tasklist">'+done.map(t=>'<div class="task done"><span class="tick on" aria-hidden="true"></span><span class="tt">'+esc(t.text)+'</span><span class="small muted">'+esc(person(t.doneBy).name.split(' ')[0])+'</span></div>').join('')+'</div></details>';
  return h+'</div>';
}
function bindTasks(){document.querySelectorAll('[data-taskdel]').forEach(b=>b.onclick=()=>{const id=b.dataset.taskdel;S.db.doc('tasks/'+id).delete().then(()=>{delete S.tasks[id];render()},e=>toast('Could not delete: '+(e.code||e.message)))});const f=$('#tf');f&&(f.onsubmit=e=>{e.preventDefault();const text=$('#tf-t').value.trim();if(!text)return;const to=$('#tf-to');const t={id:uid('t'),text,to:to?to.value:'',sessionId:'',from:S.me.id,at:Date.now(),done:false};S.tasks[t.id]=t;queueWrite('tasks/'+t.id,strip(t));S.dirty=false;render();toast('Task sent')});bindCommon()}

/* ---------- SETUP: products, tests, formulas, limits ---------- */
function draft(){if(!S.cfgDraft)S.cfgDraft=JSON.parse(JSON.stringify(S.cfg));return S.cfgDraft}
function setupView(){
  const c=draft();const prods=c.products||[];
  if(!S.setupProduct||!prods.find(p=>p.id===S.setupProduct))S.setupProduct=prods[0]&&prods[0].id;
  const p=prods.find(x=>x.id===S.setupProduct);
  const changedCfg=JSON.stringify(c)!==JSON.stringify(S.cfg);
  let h='<div class="stack" style="max-width:980px"><div class="row between"><h1>Tests &amp; limits</h1><div class="row">'+(changedCfg?'<button id="cfgReset">Undo</button>':'')+'<button class="primary" id="cfgSave"'+(changedCfg?'':' disabled')+'>Save</button></div></div>';
  h+='<div class="row"><select id="su-p" style="font-size:16px;padding:10px">'+CATS.map(([k,n])=>{const ps=prods.filter(x=>catOfP(x)===k);return ps.length?'<optgroup label="'+n+'">'+ps.map(x=>'<option value="'+x.id+'"'+(x.id===S.setupProduct?' selected':'')+'>'+esc(x.name)+'</option>').join('')+'</optgroup>':''}).join('')+'</select><button class="ghost" id="su-addp">+ New product or sample</button></div>';
  if(!p)return h+'</div>';
  const row=(t,ti)=>{const o=(t.outputs||[])[0]||{};const kind=t.kind==='micro'?'Micro':t.kind==='org'?'Taste / smell':'Chemical';
    return '<div class="trow" data-ti="'+ti+'"><span class="tkind k-'+t.kind+'">'+kind+'</span><input class="tname" data-tn value="'+esc(t.name)+'" aria-label="Test name">'+
    (t.kind==='org'?'<span class="muted small">Acceptable / not acceptable</span>':
      '<label class="small">Min <input class="num" data-tl="min" value="'+esc(o.min==null?'':o.min)+'"></label><label class="small">Max <input class="num" data-tl="max" value="'+esc(o.max==null?'':o.max)+'"></label>')+
    (t.kind==='micro'?'<label class="small">Read after <input class="num" data-tm="incubDays" type="number" value="'+esc(t.incubDays||'')+'" style="width:52px"> days</label><select data-tm="everyDays" class="small">'+[['','Every sample'],['7','Once a week'],['14','Every 2 weeks'],['30','Once a month']].map(x=>'<option value="'+x[0]+'"'+(String(t.everyDays||'')===x[0]?' selected':'')+'>'+x[1]+'</option>').join('')+'</select>':'')+
    (p.microPair&&t.kind!=='micro'&&!groupTest(t)?'<label class="small">Done for <select data-tpb class="small">'+[['','Each pair (1+2)'+(/brix/i.test(t.name||'')?' · Brix default: every batch':'')],['pair','Each pair (1+2)'],['all','Every batch'],['SEC-1','Every batch on Section 1 only'],['SEC-2','Every batch on Section 2 only']].filter((x,i)=>!(i===1&&!/brix/i.test(t.name||''))).map(x=>'<option value="'+x[0]+'"'+(String(t.perBatch===true?'all':(t.perBatch||''))===x[0]?' selected':'')+'>'+x[1]+'</option>').join('')+'</select></label>':'')+
    (p.microPair&&groupTest(t)?'<span class="small muted">Combined (1+2) as now</span>':'')+
    (t.kind!=='org'?'<button class="ghost" data-rule="'+t.id+'">Edit rule</button>':'')+'<button class="ghost danger" data-tdel title="Remove test">×</button></div>'};
  h+='<div class="card stack" style="gap:8px">'+((p.tests||[]).length?(p.tests||[]).map(row).join(''):'<p class="muted">No tests yet.</p>')+'</div>';
  h+='<div class="row"><button data-addtest="chem">+ Chemical test</button><button data-addtest="micro">+ Micro test</button><button data-addtest="org">+ Taste / smell check</button></div>';
  h+='<details class="small"><summary>Product details</summary><div class="row" style="margin-top:8px"><label class="field"><span>Name</span><input data-pf="name" value="'+esc(p.name)+'"></label><label class="field"><span>Sticker code</span><input data-pf="code" value="'+esc(p.code)+'" style="width:90px"></label><label class="field"><span>Type</span><select data-pf="category">'+CATS.map(o=>'<option value="'+o[0]+'"'+(catOfP(p)===o[0]?' selected':'')+'>'+o[1]+'</option>').join('')+'</select></label><label class="field"><span>Standard</span><input data-pf="standard" value="'+esc(p.standard||'')+'"></label></div><label class="row small" style="margin-top:8px"><input type="checkbox" id="su-pair"'+(p.microPair?' checked':'')+'> Microbiology: one result for every 2 samples (1+2, 3+4…)</label><button class="ghost danger" id="su-delp" style="margin-top:8px">Delete '+esc(p.name)+'</button></details>';
  return h+'</div>';
}
function bindSetup(){
  const c=draft();const p=(c.products||[]).find(x=>x.id===S.setupProduct);
  const rerender=()=>{const y=window.scrollY;render();window.scrollTo(0,y)};
  $('#su-p').onchange=e=>{S.setupProduct=e.target.value;render()};
  $('#cfgSave').onclick=async()=>{const clean=JSON.parse(JSON.stringify(c));try{await S.db.doc('config/main').set(clean);S.cfg=clean;S.cfgDraft=null;toast('Saved');render()}catch(e){toast('Could not save: '+(e.code||e.message))}};
  const rs=$('#cfgReset');rs&&(rs.onclick=()=>{S.cfgDraft=null;render()});
  $('#su-addp').onclick=()=>modal('<h2>New product or sample</h2><form id="apf" class="stack"><label class="field"><span>Name</span><input id="ap-n" required></label><div class="row"><label class="field" style="flex:1"><span>Sticker code</span><input id="ap-c" required placeholder="e.g. HU"></label><label class="field" style="flex:1"><span>Type</span><select id="ap-t">'+CATS.map(o=>'<option value="'+o[0]+'">'+o[1]+'</option>').join('')+'</select></label></div><div class="row" style="justify-content:flex-end"><button type="button" data-close>Cancel</button><button class="primary">Add</button></div></form>',(bg,close)=>{bg.querySelector('#apf').onsubmit=e=>{e.preventDefault();const np={id:uid('p'),name:bg.querySelector('#ap-n').value.trim(),code:bg.querySelector('#ap-c').value.trim().toUpperCase(),category:bg.querySelector('#ap-t').value,tests:[]};c.products.push(np);S.setupProduct=np.id;close();render()}});
  if(!p)return;
  const sp=$('#su-pair');sp&&(sp.onchange=()=>{p.microPair=sp.checked;rerender()});
  const dp=$('#su-delp');dp&&(dp.onclick=function(){if(!this.dataset.armed){this.dataset.armed=1;this.textContent='Press again, then Save, to delete '+p.name;return}c.products=c.products.filter(x=>x.id!==p.id);S.setupProduct=null;rerender()});
  document.querySelectorAll('[data-pf]').forEach(i=>i.addEventListener('change',()=>{p[i.dataset.pf]=i.dataset.pf==='code'?i.value.trim().toUpperCase():i.value;rerender()}));
  document.querySelectorAll('[data-addtest]').forEach(b=>b.onclick=()=>{const k=b.dataset.addtest;p.tests=p.tests||[];
    if(k==='chem'){if(JSON.stringify(c)!==JSON.stringify(S.cfg)){toast('Press Save first');return}S.fb={pid:p.id,tid:'',t:newTest()};S.fb.tid=S.fb.t.id;S.chemTab='fb';S.view='chem';render();return}
    p.tests.push(k==='org'?{id:uid('t'),kind:'org',name:'Taste, smell, appearance'}:{id:uid('t'),kind:'micro',name:'New micro test',incubDays:2,inputs:[{key:'cfu',label:'Count',unit:'CFU/mL'}],consts:[],outputs:[{key:'count',label:'Count',formula:'cfu',unit:'CFU/mL',min:'',max:'',dp:0}]});rerender()});
  document.querySelectorAll('.trow').forEach(r=>{const t=p.tests[Number(r.dataset.ti)];
    r.querySelector('[data-tn]').addEventListener('change',e=>{const old=t.name;t.name=e.target.value.trim()||old;(t.outputs||[]).forEach(o=>{if(o.label===old||t.kind==='micro')o.label=t.name});rerender()});
    r.querySelectorAll('[data-tl]').forEach(i=>i.addEventListener('change',()=>{const o=(t.outputs||[])[0];if(o)o[i.dataset.tl]=i.value.trim().replace(',','.');rerender()}));
    r.querySelectorAll('[data-tm]').forEach(i=>i.addEventListener('change',()=>{t[i.dataset.tm]=Number(i.value)||0;rerender()}));
    const pb=r.querySelector('[data-tpb]');pb&&pb.addEventListener('change',()=>{if(pb.value)t.perBatch=pb.value;else delete t.perBatch;rerender()});
    const er=r.querySelector('[data-rule]');er&&(er.onclick=()=>{if(JSON.stringify(c)!==JSON.stringify(S.cfg)){toast('Press Save first');return}S.fb={pid:p.id,tid:t.id,kind:t.kind};S.chemTab='fb';S.view='chem';render()});
    r.querySelector('[data-tdel]').onclick=function(){if(this.dataset.armed){p.tests.splice(Number(r.dataset.ti),1);rerender()}else{this.dataset.armed=1;this.textContent='Remove?'}};
  });
}
/* ---------- SOLUTIONS & FORMULAS (lab account, lab manager, admin) ---------- */
function solUsedIn(id){const L=[];(S.cfg.products||[]).forEach(p=>(p.tests||[]).forEach(t=>{if((t.consts||[]).some(c=>c.sol===id))L.push(p.code+' '+t.name)}));return L}
function keyOf(label,taken){let k=String(label||'v').replace(/[^A-Za-z0-9]/g,'').slice(0,6)||'v';if(/^\d/.test(k))k='v'+k;let n=k,i=2;while(taken.includes(n))n=k+i++;return n}
function fbKeys(t){return [].concat((t.inputs||[]).map(x=>x.key),(t.consts||[]).map(x=>x.key),(t.outputs||[]).map(x=>x.key)).filter(Boolean)}
function chemView(){
  const sol=S.sol||[];const ed=canBuild();
  if(!S.chemTab)S.chemTab='sol';
  let h='<div class="stack"><h1>Solutions &amp; formulas</h1><div class="kindbar"><button class="kind'+(S.chemTab==='sol'?' on':'')+'" data-ctab="sol">Solutions</button>'+(ed?'<button class="kind'+(S.chemTab==='fb'?' on':'')+'" data-ctab="fb">Make or change a test</button>':'')+'</div>';
  if(S.chemTab==='sol'||!ed){
    h+='<div class="card sollist">'+sol.map(x=>'<div class="solline" data-sol="'+x.id+'"><span class="flaskmini" aria-hidden="true"></span><b>'+esc(x.name)+'</b><input class="num big" data-solf="conc" value="'+esc(x.conc)+'" inputmode="decimal"'+(ed?'':' disabled')+' aria-label="Concentration of '+esc(x.name)+'"><span class="muted">'+esc(x.unit||'N')+'</span>'+(ed?'<button class="ghost danger" data-soldel="'+x.id+'" title="Delete">×</button>':'')+'</div>').join('')+'</div>';
    h+='<p class="small muted">After you standardise a solution, type the new concentration. Tests use it from now on; old results stay as they were.</p>';
    if(ed)h+='<form id="solAdd" class="row"><input id="sa-n" placeholder="New solution, e.g. HCl 0.1 N" required style="flex:1;max-width:280px"><input id="sa-v" class="num" placeholder="Concentration" required inputmode="decimal" style="width:130px"><button>Add</button></form>';
  } else h+=builderHTML();
  return h+'</div>';
}
/* ---------- simple rule builder: boxes the lab types + solutions + numbers + × ÷ + − ---------- */
const OPV={'*':'×','/':'÷','+':'+','-':'−','(':'(',')':')'};
function ruleOf(t,o,k){if(o.rule)return o.rule;const ins=(t.inputs||[]).map(x=>x.key),cs=t.consts||[],prev=(t.outputs||[]).slice(0,k).map(x=>x.key);
  return (String(o.formula||'').match(/[A-Za-z_]\w*|\d*\.?\d+|[+\-*/()^]/g)||[]).map(x=>{
    if(ins.includes(x))return{k:'in',key:x};const c=cs.find(y=>y.key===x);if(c)return c.sol?{k:'sol',id:c.sol,key:c.key}:{k:'num',v:String(c.value),label:c.label||''};
    if(prev.includes(x))return{k:'res',key:x};if(/^[\d.]+$/.test(x))return{k:'num',v:x};if(OPV[x])return{k:'op',v:x};return{k:'raw',v:x}})}
function tokHTML(t,x,i){const lab=x.k==='in'?((t.inputs||[]).find(y=>y.key===x.key)||{}).label||x.key:x.k==='sol'?(solOf(x.id)||{}).name||'solution':x.k==='res'?((t.outputs||[]).find(y=>y.key===x.key)||{}).label||x.key:x.k==='op'?OPV[x.v]:x.k==='num'?(x.label?x.label+' ':'')+x.v:x.v;
  return '<button type="button" class="tok tk-'+x.k+(t._selK!=null&&S.fb.sel&&S.fb.sel.k===t._selK&&S.fb.sel.i===i?' sel':'')+'" data-toksel="'+i+'" title="Tap to change">'+esc(lab)+'</button>'}
function editBar(t,o,k){const sel=S.fb.sel;if(!sel||sel.k!==k||!o.rule[sel.i])return'<div class="small muted">Tap any part of the rule to change it, move it or remove it.</div>';const x=o.rule[sel.i];
  let h='<div class="editbar"><b>Change:</b>';
  if(x.k==='num')h+='<input class="num" id="eb-v" value="'+esc(x.v)+'" style="width:110px" inputmode="decimal"><input id="eb-l" value="'+esc(x.label||'')+'" placeholder="name (optional)" style="width:150px"><button id="eb-ok">OK</button>';
  if(x.k==='sol')h+='<select id="eb-s">'+(S.sol||[]).map(y=>'<option value="'+y.id+'"'+(y.id===x.id?' selected':'')+'>'+esc(y.name)+'</option>').join('')+'</select>';
  if(x.k==='in')h+='<select id="eb-i">'+(t.inputs||[]).map(y=>'<option value="'+esc(y.key)+'"'+(y.key===x.key?' selected':'')+'>'+esc(y.label)+'</option>').join('')+'</select>';
  if(x.k==='op')h+=['*','/','+','-','(',')'].map(v=>'<button type="button" class="tok tk-op'+(v===x.v?' sel':'')+'" data-ebop="'+v+'">'+OPV[v]+'</button>').join('');
  h+='<span class="sep"></span><button type="button" id="eb-l1" title="Move left">◀</button><button type="button" id="eb-r1" title="Move right">▶</button><button type="button" class="ghost danger" id="eb-del">Remove</button><button type="button" class="ghost" id="eb-done">Done</button><span class="small muted">New buttons go after this part.</span></div>';
  return h}
function compile(t){const used={};(t.outputs||[]).forEach(o=>(o.rule||[]).forEach(x=>{if(x.k==='sol'){x.key=x.key||('S_'+x.id).replace(/\W/g,'_');used[x.key]=x.id}}));
  t.consts=Object.keys(used).map(k=>{const x=solOf(used[k])||{};return{key:k,label:x.name||'',sol:used[k],value:x.conc||'',unit:x.unit||''}});
  (t.outputs||[]).forEach(o=>{if(o.rule)o.formula=o.rule.map(x=>x.k==='in'||x.k==='res'||x.k==='sol'?x.key:x.k==='num'?(Number(x.v)<0?'('+x.v+')':x.v):x.v).join('')});
  const sols=Object.values(used).map(id=>(solOf(id)||{}).name).filter(Boolean);t.solution=sols.join(', ')}
function builderHTML(){
  const prods=S.cfg.products||[];
  if(!S.fb||!prods.find(p=>p.id===S.fb.pid)){const p=prods[0];S.fb={pid:p&&p.id,tid:''}}
  const p=prods.find(x=>x.id===S.fb.pid);if(!p)return'';
  const fk=S.fb.kind||'chem';const chem=(p.tests||[]).filter(t=>t.kind===fk);
  if(S.fb.tid===''&&chem[0])S.fb.tid=chem[0].id;
  if(!S.fb.t||S.fb.t.id!==S.fb.tid){const src=(p.tests||[]).find(t=>t.id===S.fb.tid);S.fb.t=src?JSON.parse(JSON.stringify(src)):newTest(fk);S.fb.tid=S.fb.t.id}
  const t=S.fb.t;const lim=isDoctor();
  (t.outputs||[]).forEach((o,k)=>{if(!o.rule)o.rule=ruleOf(t,o,k)});
  const opts=CATS.map(([c,n])=>{const ps=prods.filter(x=>catOfP(x)===c);return ps.length?'<optgroup label="'+n+'">'+ps.map(x=>'<option value="'+x.id+'"'+(x.id===p.id?' selected':'')+'>'+esc(x.name)+'</option>').join('')+'</optgroup>':''}).join('');
  let h='<h2>Make or change a test</h2><div class="kindbar">'+[['chem','Chemical'],['micro','Microbiology']].map(x=>'<button type="button" class="kind'+(fk===x[0]?' on':'')+'" data-fbk="'+x[0]+'">'+x[1]+'</button>').join('')+'</div><div class="card stack fb">';
  h+='<div class="row"><label class="field"><span>Product</span><select id="fb-p">'+opts+'</select></label><label class="field"><span>Test</span><select id="fb-t">'+chem.map(x=>'<option value="'+x.id+'"'+(x.id===t.id?' selected':'')+'>'+esc(x.name)+'</option>').join('')+(t._new?'<option value="'+t.id+'" selected>'+esc(t.name)+' (new)</option>':'')+'<option value="__new">+ New test</option></select></label>'+
    '<label class="field" style="flex:1"><span>Test name</span><input data-fbt="name" value="'+esc(t.name)+'"></label></div>';
  if(t.kind==='micro')h+='<div class="row small"><label class="row">Read after <input class="num" data-fbm="incubDays" type="number" value="'+esc(t.incubDays||'')+'" style="width:60px"> days</label><label class="row">How often <select id="fbOften">'+[['','Every sample'],['7','Once a week (7 days after the last one)'],['14','Every 2 weeks'],['30','Once a month']].concat(WDN.map((d,i)=>['w'+i,'Every '+d])).map(x=>'<option value="'+x[0]+'"'+((t.weekday!=null&&t.weekday!==''?'w'+t.weekday:String(t.everyDays||''))===x[0]?' selected':'')+'>'+x[1]+'</option>').join('')+'</select></label></div>';
  h+='<div class="step"><span class="stepn">1</span><div class="stack" style="flex:1"><b>What does the lab type?</b><div class="boxes">'+(t.inputs||[]).map((x,k)=>'<span class="boxed"><input data-inl="'+k+'" value="'+esc(x.label)+'"><button class="ghost danger" data-indel="'+k+'" title="Remove">×</button></span>').join('')+
    '<form id="fb-newin" class="row"><input id="fb-inname" placeholder="e.g. Volume, Sample weight" style="width:200px"><button>+ Add box</button></form></div></div></div>';
  (t.outputs||[]).forEach((o,k)=>{
    h+='<div class="step"><span class="stepn">'+(k+2)+'</span><div class="stack" style="flex:1"><div class="row"><b>Rule for</b><input data-ol="'+k+'" value="'+esc(o.label)+'" style="width:200px">'+((t.outputs||[]).length>1?'<button class="ghost danger" data-odel="'+k+'">Remove this result</button>':'')+'</div>'+
      '<label class="small row">Unit <span class="muted">(optional)</span><input data-ou="'+k+'" value="'+esc(o.unit||'')+'" placeholder="e.g. %, g/mL" style="width:110px"></label><div class="rule" data-rule="'+k+'"><span class="eq">=</span>'+(t._selK=k,o.rule.length?o.rule.map((x,i)=>tokHTML(t,x,i)).join(''):'<span class="muted">Tap the buttons below</span>')+'</div>'+editBar(t,o,k)+
      '<label class="small row">Start from another rule <select data-copy="'+k+'"><option value="">Choose…</option>'+(S.cfg.products||[]).flatMap(pp=>(pp.tests||[]).filter(tt=>tt.kind===t.kind).flatMap(tt=>(tt.outputs||[]).map((oo,oi)=>'<option value="'+esc(pp.id+'|'+tt.id+'|'+oi)+'">'+esc(pp.name+' · '+(tt.outputs.length>1?oo.label:tt.name))+'</option>'))).join('')+'</select></label>'+
      '<div class="pad"><div class="padg"><span class="small muted">What the lab types</span>'+(t.inputs||[]).map(x=>'<button type="button" class="tok tk-in" data-add="'+k+'" data-t="in" data-v="'+esc(x.key)+'">'+esc(x.label)+'</button>').join('')+'</div>'+
      '<div class="padg"><span class="small muted">Solutions</span>'+(S.sol||[]).map(x=>'<button type="button" class="tok tk-sol" data-add="'+k+'" data-t="sol" data-v="'+x.id+'">'+esc(x.name)+'</button>').join('')+'</div>'+
      ((t.outputs||[]).slice(0,k).length?'<div class="padg"><span class="small muted">Results above</span>'+t.outputs.slice(0,k).map(x=>'<button type="button" class="tok tk-res" data-add="'+k+'" data-t="res" data-v="'+esc(x.key)+'">'+esc(x.label)+'</button>').join('')+'</div>':'')+
      '<div class="padg">'+['*','/','+','-','(',')'].map(x=>'<button type="button" class="tok tk-op big" data-add="'+k+'" data-t="op" data-v="'+x+'">'+OPV[x]+'</button>').join('')+'<span class="row"><input class="num" data-numin="'+k+'" placeholder="number" style="width:100px" inputmode="decimal"><button type="button" data-numadd="'+k+'">Add number</button></span><button type="button" class="ghost" data-back="'+k+'">⌫ Undo</button></div></div>'+
      '<details class="small"><summary>Limit and decimals</summary><div class="row">'+(lim?'Limit: min <input data-om="min" data-k="'+k+'" class="num" value="'+esc(o.min==null?'':o.min)+'" style="width:70px"> max <input data-om="max" data-k="'+k+'" class="num" value="'+esc(o.max==null?'':o.max)+'" style="width:70px">':'Limit: '+(esc(limitText(o))||'none'))+' · decimals <input data-om="dp" data-k="'+k+'" type="number" class="num" value="'+esc(o.dp==null?2:o.dp)+'" style="width:56px"></div></details></div></div>'});
  h+='<div class="row"><button class="ghost small" id="fb-addout">+ Another result</button>'+((t.outputs||[]).length>1?'<label class="row pickopt"><input type="checkbox" id="fb-pick"'+(t.pick?' checked':'')+'> The lab chooses <b>one</b> of these results each time (e.g. anhydrous or monohydrate)</label>':'')+'</div>';
  const ex=S.fb.ex||{};
  h+='<div class="fbcheck"><b>Try it</b>'+(t.inputs||[]).map(x=>'<label class="row small">'+esc(x.label)+' <input class="num" data-fex="'+esc(x.key)+'" value="'+esc(ex[x.key]||'')+'" style="width:90px" inputmode="decimal"></label>').join('')+'<span id="fb-out">'+fbOuts(computeTest(t,ex))+'</span></div>';
  h+='<div class="row between"><span class="small" id="fb-msg" style="color:var(--bad)"></span><div class="row">'+(t._new?'':'<button class="ghost danger" id="fb-del">Delete this test</button>')+'<button id="fb-reset">Undo changes</button><button class="primary" id="fb-save">Save test</button></div></div></div>';
  return h;
}
function newTest(k){if(k==='micro')return{id:uid('t'),kind:'micro',name:'New micro test',incubDays:2,inputs:[{key:'cfu',label:'Count'}],consts:[],outputs:[{key:'count',label:'New micro test',rule:[{k:'in',key:'cfu'}],formula:'cfu',unit:'CFU/mL',min:'',max:'',dp:0}],_new:1};return{id:uid('t'),kind:'chem',name:'New test',method:'',inputs:[{key:'V',label:'Volume'}],consts:[],outputs:[{key:'r',label:'Result',rule:[],formula:'',unit:'',min:'',max:'',dp:2}],_new:1}}
function fbOuts(outs){return outs.map(o=>'<span class="out '+o.state+'">'+esc(o.label)+': '+(o.value==null?'type numbers':isNaN(o.value)?'rule not finished':fmt(o.value,o.dp))+'</span>').join('')}
function insTok(k,tok){const o=S.fb.t.outputs[k];const sel=S.fb.sel;if(sel&&sel.k===k&&sel.i<o.rule.length){o.rule.splice(sel.i+1,0,tok);sel.i++}else{o.rule.push(tok)}}
function bindChem(){
  const keep=()=>{const y=window.scrollY;render();window.scrollTo(0,y)};
  const saveSol=async()=>{try{await S.db.doc('config/solutions').set({list:S.sol});toast('Saved')}catch(e){toast('Could not save: '+(e.code||e.message))}};
  document.querySelectorAll('[data-sol]').forEach(card=>{const x=S.sol.find(o=>o.id===card.dataset.sol);
    card.querySelectorAll('[data-solf]').forEach(i=>i.addEventListener('change',()=>{const k=i.dataset.solf;let v=i.value.trim();if(k==='conc'){v=v.replace(',','.');if(v===''||isNaN(Number(v))){toast('Type a number');i.value=x.conc;return}if(v===String(x.conc))return;freezeUsing(x.id);x.history=(x.history||[]).concat([{conc:x.conc,by:S.me.id,at:Date.now()}]).slice(-30)}if(k==='nominal')v=v===''?null:Number(v.replace(',','.'));x[k]=v;x.at=Date.now();x.by=S.me.id;saveSol();keep()}))});
  document.querySelectorAll('[data-soldel]').forEach(b=>b.onclick=function(){const id=b.dataset.soldel;const u=solUsedIn(id);if(u.length){toast('Used in '+u.join(', ')+'. Take it out of those rules first.');return}if(!this.dataset.armed){this.dataset.armed=1;this.textContent='Delete?';return}S.sol=S.sol.filter(x=>x.id!==id);saveSol();keep()});
  document.querySelectorAll('[data-ctab]').forEach(b=>b.onclick=()=>{S.chemTab=b.dataset.ctab;keep()});
  const sa=$('#solAdd');sa&&(sa.onsubmit=e=>{e.preventDefault();const v=$('#sa-v').value.trim().replace(',','.');if(isNaN(Number(v))){toast('Concentration must be a number');return}S.sol=(S.sol||[]).concat([{id:uid('sol'),name:$('#sa-n').value.trim(),chem:'',nominal:null,conc:v,unit:'N',at:Date.now(),by:S.me.id,history:[]}]);S.dirty=false;saveSol();keep()});
  const fb=S.fb;if(!fb||!fb.t)return;const t=fb.t;
  const upd=()=>{compile(t);keep()};
  $('#fb-p').onchange=e=>{S.fb={pid:e.target.value,tid:'',kind:S.fb.kind};keep()};
  document.querySelectorAll('[data-fbk]').forEach(b=>b.onclick=()=>{S.fb={pid:S.fb.pid,tid:'',kind:b.dataset.fbk};keep()});
  document.querySelectorAll('[data-fbm]').forEach(i=>i.addEventListener('change',()=>{t[i.dataset.fbm]=Number(i.value)||0;keep()}));
  const fo=$('#fbOften');fo&&fo.addEventListener('change',()=>{const v=fo.value;if(v[0]==='w'){t.weekday=Number(v.slice(1));t.everyDays=7}else{delete t.weekday;t.everyDays=Number(v)||0}keep()});
  const fd=$('#fb-del');fd&&(fd.onclick=async function(){if(!this.dataset.armed){this.dataset.armed=1;this.textContent='Press again to delete '+t.name;return}
    const c=JSON.parse(JSON.stringify(S.cfg));const pp=(c.products||[]).find(x=>x.id===S.fb.pid);if(!pp)return;pp.tests=(pp.tests||[]).filter(x=>x.id!==t.id);
    try{await S.db.doc('config/main').set(c);S.cfg=c;S.cfgDraft=null;S.fb={pid:pp.id,tid:'',kind:t.kind};toast('Deleted '+t.name+' from '+pp.name);keep()}catch(e){toast('Could not delete: '+(e.code||e.message))}});
  $('#fb-t').onchange=e=>{if(e.target.value==='__new'){S.fb.t=newTest(S.fb.kind);S.fb.tid=S.fb.t.id}else{S.fb.tid=e.target.value;S.fb.t=null}S.fb.ex={};keep()};
  document.querySelectorAll('[data-fbt]').forEach(i=>i.addEventListener('change',()=>{const old=t.name;t.name=i.value.trim()||old;if(t.outputs.length===1&&(t.outputs[0].label===old||t.outputs[0].label==='Result'))t.outputs[0].label=t.name;keep()}));
  document.querySelectorAll('[data-inl]').forEach(i=>i.addEventListener('change',()=>{t.inputs[Number(i.dataset.inl)].label=i.value.trim()||'Box';keep()}));
  document.querySelectorAll('[data-indel]').forEach(b=>b.onclick=()=>{const k=t.inputs[Number(b.dataset.indel)].key;t.inputs.splice(Number(b.dataset.indel),1);t.outputs.forEach(o=>o.rule=o.rule.filter(x=>!(x.k==='in'&&x.key===k)));upd()});
  $('#fb-newin').onsubmit=e=>{e.preventDefault();const n=$('#fb-inname').value.trim();if(!n)return;t.inputs.push({key:keyOf(n,fbKeys(t)),label:n});S.dirty=false;keep()};
  document.querySelectorAll('[data-ol]').forEach(i=>i.addEventListener('change',()=>{t.outputs[Number(i.dataset.ol)].label=i.value.trim()||'Result';keep()}));
  document.querySelectorAll('[data-odel]').forEach(b=>b.onclick=()=>{t.outputs.splice(Number(b.dataset.odel),1);upd()});
  document.querySelectorAll('[data-add]').forEach(b=>b.onclick=()=>{const o=t.outputs[Number(b.dataset.add)];const ty=b.dataset.t,v=b.dataset.v;insTok(Number(b.dataset.add),ty==='in'||ty==='res'?{k:ty,key:v}:ty==='sol'?{k:'sol',id:v}:{k:'op',v});upd()});
  document.querySelectorAll('[data-numadd]').forEach(b=>b.onclick=()=>{const k=b.dataset.numadd;const i=document.querySelector('[data-numin="'+k+'"]');const v=i.value.trim().replace(',','.');if(v===''||isNaN(Number(v))){toast('Type a number first');return}insTok(Number(k),{k:'num',v});S.dirty=false;upd()});
  document.querySelectorAll('[data-numin]').forEach(i=>i.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();document.querySelector('[data-numadd="'+i.dataset.numin+'"]').click()}}));
  document.querySelectorAll('[data-back]').forEach(b=>b.onclick=()=>{t.outputs[Number(b.dataset.back)].rule.pop();S.fb.sel=null;upd()});
  document.querySelectorAll('[data-rule]').forEach(r=>r.querySelectorAll('[data-toksel]').forEach(b=>b.onclick=()=>{const k=Number(r.dataset.rule),i=Number(b.dataset.toksel);S.fb.sel=S.fb.sel&&S.fb.sel.k===k&&S.fb.sel.i===i?null:{k,i};keep()}));
  const sel=S.fb.sel;if(sel&&t.outputs[sel.k]&&t.outputs[sel.k].rule[sel.i]){const R=t.outputs[sel.k].rule;const x=R[sel.i];
    const ok=$('#eb-ok');ok&&(ok.onclick=()=>{const v=$('#eb-v').value.trim().replace(',','.');if(v===''||isNaN(Number(v))){toast('Type a number');return}x.v=v;x.label=$('#eb-l').value.trim();upd()});
    const ev=$('#eb-v');ev&&ev.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('#eb-ok').click()}});
    const es=$('#eb-s');es&&(es.onchange=()=>{x.id=es.value;delete x.key;upd()});
    const ei=$('#eb-i');ei&&(ei.onchange=()=>{x.key=ei.value;upd()});
    document.querySelectorAll('[data-ebop]').forEach(b=>b.onclick=()=>{x.v=b.dataset.ebop;upd()});
    $('#eb-l1').onclick=()=>{if(sel.i>0){R.splice(sel.i,1);R.splice(sel.i-1,0,x);sel.i--;upd()}};
    $('#eb-r1').onclick=()=>{if(sel.i<R.length-1){R.splice(sel.i,1);R.splice(sel.i+1,0,x);sel.i++;upd()}};
    $('#eb-del').onclick=()=>{R.splice(sel.i,1);S.fb.sel=R.length?{k:sel.k,i:Math.max(0,sel.i-1)}:null;if(!R.length)S.fb.sel=null;upd()};
    $('#eb-done').onclick=()=>{S.fb.sel=null;keep()}}
  document.querySelectorAll('[data-copy]').forEach(se=>se.onchange=()=>{if(!se.value)return;const[pid,tid,oi]=se.value.split('|');const pp=(S.cfg.products||[]).find(x=>x.id===pid);const st=pp&&pp.tests.find(x=>x.id===tid);if(!st)return;
    const so=st.outputs[Number(oi)];const toks=JSON.parse(JSON.stringify(ruleOf(st,so,Number(oi))));const o=t.outputs[Number(se.dataset.copy)];
    o.rule=toks.filter(x=>x.k!=='res'&&x.k!=='raw').map(x=>{if(x.k!=='in')return x;const lab=((st.inputs||[]).find(y=>y.key===x.key)||{}).label||x.key;let mine=t.inputs.find(y=>y.label===lab);if(!mine){mine={key:keyOf(lab,fbKeys(t)),label:lab};t.inputs.push(mine)}return{k:'in',key:mine.key}});
    if(!o.unit)o.unit=so.unit||'';S.fb.sel=null;upd();toast('Rule copied, now change what you need')});
  document.querySelectorAll('[data-om]').forEach(i=>i.addEventListener('change',()=>{const o=t.outputs[Number(i.dataset.k)];const k=i.dataset.om;o[k]=k==='dp'?Number(i.value)||0:i.value.trim().replace(',','.');keep()}));
  document.querySelectorAll('[data-ou]').forEach(i=>i.addEventListener('change',()=>{t.outputs[Number(i.dataset.ou)].unit=i.value.trim();keep()}));
  const pk=$('#fb-pick');pk&&(pk.onchange=()=>{t.pick=pk.checked;keep()});
  $('#fb-addout').onclick=()=>{t.outputs.push({key:keyOf('r',fbKeys(t)),label:'Result '+(t.outputs.length+1),rule:[],formula:'',unit:'',min:'',max:'',dp:2});keep()};
  document.querySelectorAll('[data-fex]').forEach(i=>i.addEventListener('input',()=>{S.fb.ex=S.fb.ex||{};S.fb.ex[i.dataset.fex]=i.value.trim().replace(',','.');$('#fb-out').innerHTML=fbOuts(computeTest(t,S.fb.ex))}));
  $('#fb-reset').onclick=()=>{S.fb.t=null;if(t._new)S.fb.tid='';keep()};
  $('#fb-save').onclick=async()=>{compile(t);if(!t.inputs.length){$('#fb-msg').textContent='Add at least one box the lab types.';return}
    const vals=Object.fromEntries(fbKeys(t).map((k,j)=>[k,1.3+j*0.37]));const bad=t.outputs.find(o=>!o.formula||isNaN(evalFormula(o.formula,vals)));
    if(bad){$('#fb-msg').textContent='The rule for '+bad.label+' is not finished (check the signs and brackets).';return}
    const c=JSON.parse(JSON.stringify(S.cfg));const p=(c.products||[]).find(x=>x.id===S.fb.pid);const clean=JSON.parse(JSON.stringify(t));delete clean._new;delete clean._selK;
    p.tests=p.tests||[];const i=p.tests.findIndex(x=>x.id===clean.id);if(i>=0)p.tests[i]=clean;else p.tests.push(clean);
    try{await S.db.doc('config/main').set(c);S.cfg=c;S.cfgDraft=null;S.fb.t=null;toast('Saved: '+clean.name+' for '+p.name);keep()}catch(e){$('#fb-msg').textContent='Could not save: '+(e.code||e.message)}};
}

/* ---------- PEOPLE (admin) ---------- */
function peopleView(){
  const ps=Object.values(S.people).sort((a,b)=>(a.active===false)-(b.active===false)||a.name.localeCompare(b.name));
  return '<div class="stack"><div><h1>People</h1><p class="muted">Who can sign in, who appears in "Tested by" and who can validate.</p></div>'+
  '<div class="card stack" style="gap:6px"><b>Who sees what</b><span class="small muted"><b>Lab technician</b>: Today, Records, Micro pending and their tasks. <b>Lab manager (doctor)</b>: everything above plus the <b>Live overview</b> of all testing as it happens, assigning tasks, Tests &amp; limits. <b>Lab account (shared, username lab)</b>: opens straight into the lab with its own simple screen: Testing, Micro to read, Records, Solutions &amp; formulas. No tasks, no live overview, no people. Each sample and validation is signed with the person’s name. <b>Admin</b>: everything, plus this page. Only people whose website account has the <b>Lab</b> area (Admin page of the website) can open the lab at all.</span></div>'+
  '<form id="lpf" class="card row" hidden><b>Shared lab PIN</b><span class="small muted" style="flex:1">Used to sign "Tested by" and "Validate" for anyone who has no PIN of their own (the shared lab account).</span><input id="lp-pin" type="password" inputmode="numeric" autocomplete="new-password" placeholder="'+(S.labPin?'PIN is set · type to change':'Set a PIN')+'" style="width:190px"><button class="primary">Save PIN</button></form>'+
  '<div class="card tablewrap"><table><tr><th>Name</th><th>Website account</th><th>Role</th><th>Can test</th><th>Can validate</th><th>PIN</th><th>Active</th></tr>'+ps.map(p=>'<tr data-pid="'+p.id+'"><td><input data-pp="name" value="'+esc(p.name)+'"></td><td><select data-pp="uid"><option value="">— not linked —</option>'+(window.LAB_ACCOUNTS||[]).map(a=>'<option value="'+a.id+'"'+(p.uid===a.id?' selected':'')+'>'+esc(a.full_name||a.username)+((a.areas||[]).indexOf('lab')<0&&!a.is_owner?' (no Lab area)':'')+'</option>').join('')+'</select></td><td><select data-pp="role">'+[['lab','Lab technician'],['station','Lab account (shared)'],['doctor','Lab manager'],['admin','Admin']].map(o=>'<option value="'+o[0]+'"'+(p.role===o[0]?' selected':'')+'>'+o[1]+'</option>').join('')+'</select></td><td><input type="checkbox" data-pp="canTest"'+(p.canTest?' checked':'')+'></td><td><input type="checkbox" data-pp="canValidate"'+(p.canValidate?' checked':'')+'></td><td><input data-pp="pin" value="'+esc(p.pin||'')+'" style="width:90px" inputmode="numeric"></td><td><input type="checkbox" data-pp="active"'+(p.active!==false?' checked':'')+'></td></tr>').join('')+'</table></div>'+
  '<form id="npf" class="card row"><input id="np-n" placeholder="Full name" required style="flex:1"><select id="np-r"><option value="lab">Lab technician</option><option value="doctor">Lab manager</option><option value="admin">Admin</option></select><input id="np-pin" placeholder="Own PIN (optional)" inputmode="numeric" style="width:150px"><button class="primary">Add person</button></form></div>';
}
function bindPeople(){
  document.querySelectorAll('[data-pid]').forEach(tr=>{const p=S.people[tr.dataset.pid];tr.querySelectorAll('[data-pp]').forEach(i=>i.addEventListener('change',()=>{const k=i.dataset.pp;p[k]=i.type==='checkbox'?i.checked:i.value.trim();queueWrite('people/'+p.id,strip(p));toast('Saved')}))});
  $('#lpf').onsubmit=e=>{e.preventDefault();const v=$('#lp-pin').value.trim();if(v.length<4){toast('At least 4 digits');return}S.db.doc('config/lab').set({pin:v}).then(()=>{S.labPin=v;S.dirty=false;render();toast('Lab PIN saved')},er=>toast('Could not save: '+(er.code||er.message)))};
  $('#npf').onsubmit=e=>{e.preventDefault();const r=$('#np-r').value;const p={id:uid('u'),name:$('#np-n').value.trim(),role:r,canTest:r==='lab',canValidate:r!=='lab',pin:$('#np-pin').value.trim(),active:true};if(!p.name)return;S.people[p.id]=p;queueWrite('people/'+p.id,strip(p));S.dirty=false;render();toast(p.name+' added')};
}

boot();
})();
