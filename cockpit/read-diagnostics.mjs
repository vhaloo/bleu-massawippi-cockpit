// Local, bounded counters only. No document values, identifiers or credentials
// are retained. Decoded SDK JSON sizes are estimates, never billed wire bytes.
export function createReadDiagnostics({now=()=>Date.now()}={}) {
  const sources=new Map(),events=[],starts=[];
  const encoder=new TextEncoder();
  let serverBytes=0,cacheBytes=0,recentBytes=0;
  const sourceKey=name=>name==='mediaLinks:change-marker' ? 'mediaMarker'
    : String(name||'lecture').split(':')[0].replace(/^scheduleItems-page-\d+$/,'scheduleItems').slice(0,60);
  function rowFor(name) {
    const source=sourceKey(name);
    if(!sources.has(source))sources.set(source,{source,serverApproxBytes:0,cacheApproxBytes:0,documentDeliveries:0,
      recentServerApproxBytes:0,recentStarts:0});
    return sources.get(source);
  }
  function trim() {
    const time=now();
    while(events.length && (events[0].at<=time-600000 || events.length>2048)) {
      const {row,bytes}=events.shift();
      recentBytes-=bytes;
      row.recentServerApproxBytes-=bytes;
    }
    while(starts.length && (starts[0].at<=time-300000 || starts.length>256))starts.shift().row.recentStarts--;
  }
  function listenerStarted(name){
    const row=rowFor(name);
    row.recentStarts++;
    starts.push({at:now(),row});
    trim();
  }
  function record(name,snapshot) {
    const cache=snapshot?.metadata?.fromCache===true;
    let documents=[];
    try {
      // Metadata-only acknowledgements do not redeliver the whole query.
      if(typeof snapshot?.docChanges==='function')documents=snapshot.docChanges({includeMetadataChanges:false}).filter(change=>change.type!=='removed').map(change=>change.doc);
      else if(Array.isArray(snapshot?.docs))documents=snapshot.docs;
      else if(snapshot?.exists?.())documents=[snapshot];
    } catch {return 0;}
    let bytes=0;
    for(const document of documents)try{bytes+=encoder.encode(JSON.stringify(document.data())).byteLength;}catch{}
    if(!bytes)return documents.length;
    const row=rowFor(name);
    row[cache?'cacheApproxBytes':'serverApproxBytes']+=bytes;
    row.documentDeliveries+=documents.length;
    if(cache)cacheBytes+=bytes;
    else {
      serverBytes+=bytes;
      recentBytes+=bytes;
      row.recentServerApproxBytes+=bytes;
      events.push({at:now(),bytes,row});
    }
    trim();
    return documents.length;
  }
  function snapshot(){
    trim();
    const expiry=Math.min(events.length ? events[0].at+600000 : Infinity, starts.length ? starts[0].at+300000 : Infinity);
    return {
      sdkServerApproxBytes:serverBytes, sdkCacheApproxBytes:cacheBytes,
      sdkRecentServerApproxBytes:recentBytes, listenerStartsRecent:starts.length,
      nextReadExpiryAt:Number.isFinite(expiry) ? expiry : null,
      readSources:[...sources.values()].map(row=>({...row})).sort((a,b)=>
        b.recentServerApproxBytes-a.recentServerApproxBytes || b.serverApproxBytes-a.serverApproxBytes)
    };
  }
  return {record,listenerStarted,snapshot};
}
