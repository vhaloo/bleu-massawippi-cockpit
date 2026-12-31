import assert from 'node:assert/strict';import {parseHTML}from'linkedom';
import {INFRASTRUCTURE_ADMIN_UID,canAccessInfrastructure,infrastructureAlerts,metricWindow,summarizeMetric,catalogueReduction}from'./infrastructure-model.mjs';
import {mountInfrastructure}from'./infrastructure-ui.mjs';
const admin={uid:INFRASTRUCTURE_ADMIN_UID,role:'admin',active:true},now=Date.now();
assert(canAccessInfrastructure(admin));
for(const profile of [null,{uid:'other',role:'admin'},{uid:INFRASTRUCTURE_ADMIN_UID,role:'director'},{...admin,active:false}])assert(!canAccessInfrastructure(profile));
const snapshot={capturedAt:new Date(now).toISOString(),billing:{periodStart:new Date(now).toISOString().slice(0,7)+'-01',periodEnd:new Date(now).toISOString().slice(0,10),totalCad:150,budgetCad:100,charges:[{label:'Transferts',amountCad:140},{label:'Lectures',amountCad:10}]},monitoring:{endTime:new Date(now).toISOString(),series:[{type:'firestore.googleapis.com/document/read_count',kind:'DELTA',points:[{at:new Date(now-8*86400000).toISOString(),value:3},{at:new Date(now-86400000).toISOString(),value:5}]}]},investigation:{capturedAt:new Date(now).toISOString(),scope:'Données de test fictives',dailyCosts:[{at:new Date(now).toISOString(),value:12}],findings:[{status:'verified',title:'<script>constat</script>',detail:'Mesure test'}],safeguards:['Cache léger'],limitations:['Portée limitée']},services:[{label:'<script>unsafe</script>',role:'Source',facts:{Projet:'test'}}],sources:[]};
assert.equal(infrastructureAlerts(snapshot,{},now).length,1);assert.equal(infrastructureAlerts({...snapshot,billing:{...snapshot.billing,periodEnd:'2026-01-01'}},{},now).length,0,'A previous month must not trigger a new month budget alarm');
assert(infrastructureAlerts({...snapshot,capturedAt:new Date(now-3*86400000).toISOString()},{},now).some(row=>row.id.startsWith('cloud-stale-')));
assert(infrastructureAlerts(null,{lastErrorAt:new Date(now).toISOString(),lastErrorCode:'permission-denied'},now).some(row=>row.severity==='critical'));
assert.equal(metricWindow(snapshot,'firestore.googleapis.com/document/read_count',7).points.length,1);
assert.equal(summarizeMetric(metricWindow(snapshot,'firestore.googleapis.com/document/read_count').points),8);
assert.equal(summarizeMetric([], 'DELTA'),null,'Unknown is not a fabricated zero');assert.equal(catalogueReduction(100,2),98);
const {document,window}=parseHTML('<html><head></head><body><div class="cockpit-session-actions"></div></body></html>');
window.localStorage={getItem:()=>null,setItem(){}};
let snapshotCallback,diagnosticsCallback,stops=0,notificationPrompts=0;
window.Notification={permission:'default',requestPermission:async()=>{notificationPrompts++;return'denied';}};
const api=mountInfrastructure({document,window,profile:admin,subscribeSnapshot:fn=>{snapshotCallback=fn;fn(snapshot);return()=>stops++;},refreshSnapshot:async()=>snapshot,subscribeDiagnostics:fn=>{diagnosticsCallback=fn;fn({activeListeners:9,listenerNames:['mediaLinks:change-marker'],networkState:'online'});return()=>stops++;}});
assert(api);const dialog=document.querySelector('#cockpit-administration');dialog.showModal=()=>{dialog.open=true;};dialog.close=()=>{dialog.open=false;dialog.dispatchEvent(new window.Event('close'));};
assert.equal(notificationPrompts,0,'No browser permission request without a deliberate click');assert.equal(document.querySelectorAll('.infra-notice').length,1);snapshotCallback(snapshot);assert.equal(document.querySelectorAll('.infra-notice').length,1,'An unchanged alert is not repeated');
api.open();assert(dialog.open);assert.equal(dialog.querySelectorAll('.infra-kpi').length,4);assert(dialog.querySelector('svg[role="img"]'));assert(dialog.textContent.includes('Coût constaté'));
dialog.querySelector('[data-infra-tab="cloud"]').click();assert.equal(dialog.querySelector('[data-infra-tab="cloud"]').getAttribute('aria-selected'),'true');assert(dialog.textContent.includes('Périodes de 24 h'));
dialog.querySelector('[data-infra-tab="investigation"]').click();assert(dialog.textContent.includes('Constat vérifié'));assert(dialog.textContent.includes('<script>constat</script>'));assert(!dialog.querySelector('script'));
dialog.querySelector('[data-infra-tab="services"]').click();assert(!dialog.querySelector('script'));assert(dialog.textContent.includes('<script>unsafe</script>'),'Source labels remain text');
dialog.querySelector('[data-infra-tab="session"]').click();diagnosticsCallback({activeListeners:11,listenerNames:['one','two'],networkState:'online',mediaCatalogQueries:1,mediaCatalogResponseBytes:466508});assert(dialog.textContent.includes((466508/1024).toLocaleString('fr-CA',{maximumFractionDigits:1})));
api.destroy();assert.equal(stops,2);assert.equal(document.querySelector('#cockpit-administration'),null);assert.equal(document.querySelectorAll('.infra-notice').length,0);
let called=false;assert.equal(mountInfrastructure({document,window,profile:{uid:'Annie',role:'director'},subscribeSnapshot:()=>called=true}),null);assert(!called);
assert(infrastructureAlerts(null,{sdkRecentServerApproxBytes:33*1048576,listenerStartsRecent:61},now).some(row=>row.id.startsWith('traffic-')));
assert(infrastructureAlerts(null,{listenerStartsRecent:61},now).some(row=>row.id.startsWith('listeners-')));
console.log('Administration: exact admin identity, no data access for Annie, dated alerts, no notification prompt, deduplication, metric windows, unknown values, graphs, tabs, escaping and complete teardown verified.');

const {dailyActivity}=await import('./infrastructure-model.mjs');
const midnight=i=>new Date(Date.UTC(2026,11,i)).toISOString();
const fortnight=Array.from({length:14},(_,i)=>({at:midnight(i+16),value:i<7?100:50}));
const full=dailyActivity(fortnight,midnight(29),14);
assert.equal(full.change,-50);
assert.equal(full.peak.start,midnight(15));
const sparse=dailyActivity(fortnight.slice(1),midnight(29),14);
assert.equal(sparse.change,null);
assert.equal(sparse.slots[0],null);
assert.equal(sparse.slots[1].slot,1);
assert.equal(dailyActivity([...fortnight,fortnight[0]],midnight(29),14),null);
assert.equal(dailyActivity([{at:midnight(17),value:1,start:midnight(15)}],midnight(29),14),null);

// A rapid burst of diagnostics repaints the current session once. A slow
// refresh must not replace a newer value delivered by the live listener.
{
  const dom=parseHTML('<html><head></head><body></body></html>');
  const win=dom.window, doc=dom.document;
  const queue=[];
  win.requestAnimationFrame=fn=>queue.push(fn);
  win.cancelAnimationFrame=id=>{queue[id-1]=null;};
  let resolveOld, receive, meter;
  const panel=mountInfrastructure({
    document:doc,window:win,profile:admin,
    subscribeSnapshot(fn){receive=fn;fn(snapshot);},
    subscribeDiagnostics(fn){meter=fn;},
    refreshSnapshot:()=>new Promise(resolve=>{resolveOld=resolve;})
  });
  const box=doc.querySelector('dialog');
  box.showModal=()=>{box.open=true;};box.close=()=>{box.open=false;};
  panel.open();
  for(let i=1;i<=50;i++)meter({mediaCatalogQueries:i});
  assert.equal(queue.length,1);
  queue[0]();
  assert(box.textContent.includes('50 requête'));
  box.querySelector('[data-infra-refresh]').click();
  receive({...snapshot,billing:{...snapshot.billing,totalCad:123.45}});
  resolveOld(snapshot);
  await new Promise(resolve=>setTimeout(resolve,0));
  assert.match(box.textContent,/123,45/);
  meter({mediaCatalogQueries:51});
  panel.destroy();
  assert.equal(queue.at(-1),null);
}

// Run the actual subscription adapter with an in-memory pointer and deferred
// reads. Cached versions must still recheck the admin and the online pointer.
{
  const fs=await import('node:fs');
  const client=fs.readFileSync(new URL('./firebase-client.js',import.meta.url),'utf8');
  const adapter=client.slice(client.indexOf('async function loadInfrastructureVersion'),
    client.indexOf('export async function writeAuditLog')).replaceAll('export ','');
  const load=new Function('trackedOnSnapshot','infrastructureReference','readInfrastructureDocument',
    'const INFRASTRUCTURE_DOCUMENT="pointer",infrastructureSnapshotCache=new Map();'+adapter+
    ';return [subscribeAdminInfrastructure,refreshAdminInfrastructure];');
  let allowed=true, receive, stopped=0, pointer='A';
  const values=[],reads=[],waiting=new Map(),errors=[];
  const [subscribe,refresh]=load((name,ref,onNext)=>{receive=onNext;return ()=>{stopped++;};},
    ()=>{if(!allowed)throw Error("refus");return 'pointer';},
    async id=>{
      if(!allowed)throw Error('refus');
      reads.push(id);
      if(id==='pointer')return {versionId:pointer};
      return new Promise(resolve=>waiting.set(id,()=>resolve({snapshot:{id}})));
    });
  const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
  const emit=(id,cache=false)=>receive({data:()=>({versionId:id}),metadata:{fromCache:cache}});
  const stop=subscribe(v=>values.push(v?.id??null),err=>errors.push(err));
  emit('A',true);assert.equal(reads.length,0);
  emit('A');emit('A');waiting.get('A')();await tick();
  assert.deepEqual(values,['A']);
  assert.deepEqual(await refresh(),{id:'A'});
  assert.deepEqual(reads,['A','pointer']);
  allowed=false;
  await assert.rejects(refresh(),/refus/);
  allowed=true;
  emit('B');emit('');waiting.get('B')();await tick();
  assert.deepEqual(values,['A',null]);
  emit('C');emit('D');waiting.get('D')();waiting.get('C')();await tick();
  assert.deepEqual(values,['A',null,'D']);
  emit('E');stop();waiting.get('E')();await tick();
  assert.deepEqual(values,['A',null,'D']);
  assert.equal(errors.length,0);assert.equal(stopped,1);
}

{
 const doc=parseHTML('<html><head></head><body></body></html>').document;
 let time=599900, notify, pushed=0, closed=0, reads=0;
 const pending=new Map(), original=Date.now;
 const win={
   setTimeout(fn,ms){pending.set(fn,time+ms);return fn;},
   clearTimeout(fn){pending.delete(fn);},
   Notification:class {static permission='granted';constructor(){pushed++;}close(){closed++;}},
   localStorage:{getItem(){return null;},setItem(){}}
 };
 const metrics=()=>{
   const volume=time<1199900?33*1048576:0,starts=time<899900?61:0;
   return {listenerStartsRecent:starts,sdkRecentServerApproxBytes:volume,sdkServerApproxBytes:33*1048576,
     nextReadExpiryAt:starts?899900:volume?1199900:null,
     readSources:[{source:'mediaLinks',recentStarts:starts,recentServerApproxBytes:volume,
       cacheApproxBytes:0,serverApproxBytes:33*1048576}]};
 };
 const advance=to=>{
   assert.equal(pending.size,1);
   const [fn,expiry]=[...pending][0];assert.equal(expiry,to);
   time=to;pending.delete(fn);fn();
 };
 try{
   Date.now=()=>time;
   assert.deepEqual(infrastructureAlerts(null,{listenerStartsRecent:60,sdkRecentServerApproxBytes:32*1048576}),[]);
   const panel=mountInfrastructure({document:doc,window:win,profile:admin,getDiagnostics:metrics,
     subscribeSnapshot(fn){reads++;fn(null);},subscribeDiagnostics(fn){notify=fn;fn(metrics());}});
   const notices=()=>doc.querySelectorAll('.infra-notice');
   const modal=doc.querySelector('dialog');
   modal.showModal=()=>{modal.open=true;};modal.close=()=>{modal.open=false;};
   assert.equal(notices().length,2);
   assert.match(notices()[0].textContent,/Médias des fiches/);
   time=600001;notify(metrics());
   assert.equal(pushed,2,'An ongoing incident crossing a clock boundary does not notify twice');
   assert.equal(notices().length,2);
   panel.open();modal.querySelector('[data-infra-tab="session"]').click();
   assert.match([...modal.querySelectorAll('tbody')].map(table=>table.textContent).join(''),/Médias des fiches/);
   advance(899900);assert.equal(notices().length,1);assert.equal(closed,1);
   advance(1199900);assert.equal(notices().length,0);assert.equal(closed,2);
   assert(doc.querySelector('[data-infra-badge]').hidden);
   assert.equal(modal.querySelector('[data-infra-alerts]').textContent,'');
   assert.equal(pending.size,0);assert.equal(reads,1,'No new subscription to clear the alert');
   panel.destroy();
 }finally{Date.now=original;}
}
console.log('Idle recovery without Cloud polling and deduplication across rolling windows verified.');
