import {loadSourceLabel,canAccessInfrastructure,infrastructureAlerts,metricWindow,summarizeMetric,catalogueReduction,dailyActivity} from './infrastructure-model.mjs?v=20261230-b122';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number=(value,digits=0)=>typeof value==='number'&&Number.isFinite(value)?value.toLocaleString('fr-CA',{maximumFractionDigits:digits}):'—';
const date=value=>value&&!Number.isNaN(Date.parse(value))?new Date(value).toLocaleString('fr-CA',{timeZone:'America/Toronto',dateStyle:'medium',timeStyle:'short'}):'Non relevé';
const day=value=>value?new Date(value).toLocaleDateString('fr-CA',{timeZone:'America/Toronto',dateStyle:'medium'}):'Non relevé';
const money=value=>Number.isFinite(value)
  ? value.toLocaleString('fr-CA',{minimumFractionDigits:2,maximumFractionDigits:2})+' $ CA' : '—';
const axisNumber=value=>value.toLocaleString('fr-CA',{notation:'compact',maximumFractionDigits:1});
const whenUtc=value=>new Date(value).toLocaleDateString('fr-CA',{timeZone:'UTC',day:'numeric',month:'short'});
function transferSummary(snapshot) {
  const row=snapshot?.summaryComparison;
  if (!row?.beforeBytes || !Number.isFinite(row.afterBytes) || !row.documents) return '';
  const reduction=catalogueReduction(row.beforeBytes,row.afterBytes);
  return `<section class="infra-chart">
    <h3>Synchronisation du suivi</h3>
    <p>Simulation du ${esc(row.from)} au ${esc(row.through)} sur ${number(row.documents)} documents.</p>
    <strong class="infra-big">${number(reduction,1)} %</strong>
    <p>de données en moins pour produire les mêmes résumés.</p>
    <dl><dt>Documents complets</dt><dd>${number(row.beforeBytes/1e6,2)} Mo</dd>
    <dt>Champs utiles</dt><dd>${number(row.afterBytes/1e6,2)} Mo</dd></dl>
    <p>Comparaison locale du contenu JSON. Le nombre de lectures reste le même. Le montant des économies reste à mesurer.</p>
  </section>`;
}
const link=(url,label)=>/^https:\/\//.test(url||'')?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>`:esc(label);
const metric=(label,value,note='')=>`<article class="infra-kpi"><span>${esc(label)}</span><strong>${esc(value)}</strong><small>${esc(note)}</small></article>`;
const read='firestore.googleapis.com/document/read_count',write='firestore.googleapis.com/document/write_count';
function chart(points,{title,unit='',kind='DELTA',color='#167278',description='',activity=null}={}) {
  if(!points.length)return `<section class="infra-chart"><h3>${esc(title)}</h3><p>Aucune mesure dans ce relevé.</p></section>`;
  const maximum=Math.max(1,...points.map(p=>p.value)),w=455,h=184,left=64,bottom=150,top=18,plot=w-left-26,step=plot/(activity?.slots.length || points.length);
  const displayed = activity && kind === 'GAUGE' ? activity.peak.value : summarizeMetric(points, kind);
  if (activity) {
    const peak = new Date(activity.peak.start).toLocaleDateString('fr-CA', { timeZone:'UTC', day:'numeric', month:'long' });
    const coverage = activity.complete ? '' : ' ' + activity.count + ' jours mesurés sur ' + activity.slots.length + '. Les jours sans mesure sont laissés vides.';
    const trend = kind === 'DELTA' && activity.change !== null
      ? ' Évolution sur sept jours par rapport aux sept précédents, ' + (activity.change > 0 ? '+' : '') + number(activity.change, 1) + ' %.' : '';
    description = [description, 'Pic du ' + peak + ' (UTC), ' + number(activity.peak.value) + ' ' + unit + '.' + coverage + trend].filter(Boolean).join(' ');
    points = activity.slots.filter(Boolean);
  }
  const shortAt=point=>activity ? whenUtc(point.start) : new Date(point.at).toLocaleTimeString('fr-CA',{hour:'2-digit',minute:'2-digit',second:'2-digit'});
  const labelEvery = Math.max(1, Math.ceil((activity?.slots.length || points.length) / 4));
  let lastLabel = -Infinity;
  const showLabel = (point,i) => {
    const slot = point.slot ?? i;
    if (slot - lastLabel < labelEvery) return false;
    lastLabel = slot;
    return true;
  };
  return `<section class="infra-chart"><header><h3>${esc(title)}</h3><b>${esc(number(displayed,1))} ${esc(unit)}</b></header>${description?`<p>${esc(description)}</p>`:''}<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title)}"><title>${esc(title)}</title>${[0,.5,1].map(r=>`<line x1="${left}" y1="${bottom-r*(bottom-top)}" x2="${w-18}" y2="${bottom-r*(bottom-top)}" stroke="currentColor" opacity=".13"/><text x="${left-8}" y="${bottom-r*(bottom-top)+4}" text-anchor="end">${esc(axisNumber(maximum*r))}</text>`).join('')}${points.map((point,i)=>{const height=point.value/maximum*(bottom-top),x=left+(point.slot ?? i)*step+step*.16;return `<g><title>${esc((activity ? point.start.slice(0,10)+' UTC' : date(point.at))+' · '+number(point.value,2)+' '+unit)}</title><rect x="${x}" y="${bottom-height}" width="${step*.68}" height="${height}" rx="2" fill="${color}"/>${showLabel(point,i)?`<text x="${x+step*.34}" y="${bottom+23}" text-anchor="middle">${esc(shortAt(point))}</text>`:''}</g>`;}).join('')}</svg><details><summary>Voir les valeurs et les périodes</summary><div class="infra-table-scroll"><table><thead><tr><th>Période</th><th>Valeur ${esc(unit)}</th></tr></thead><tbody>${points.map(point=>`<tr><td>${esc(activity ? point.start.slice(0,10)+' UTC' : date(point.at))}</td><td>${esc(number(point.value,2))}</td></tr>`).join('')}</tbody></table></div></details></section>`;
}
export function mountInfrastructure({document:doc=document,window:win=window,profile,subscribeSnapshot,refreshSnapshot,subscribeDiagnostics,getDiagnostics}={}) {
  if(!canAccessInfrastructure(profile)||doc.querySelector('#cockpit-administration-launch'))return null;
  const style=doc.createElement('link');style.rel='stylesheet';style.href=new URL('./infrastructure.css?v=20261230-b122',import.meta.url).href;doc.head.append(style);
  const button=doc.createElement('button');button.type='button';button.id='cockpit-administration-launch';button.setAttribute('role','menuitem');button.innerHTML='<span aria-hidden="true">▤</span><span>Administration</span><b data-infra-badge hidden></b>';
  const dialog=doc.createElement('dialog');dialog.id='cockpit-administration';dialog.setAttribute('aria-labelledby','infra-title');
  dialog.innerHTML='<header class="infra-heading"><div><h2 id="infra-title">Administration</h2><p>Infrastructure et maîtrise des coûts</p></div><button type="button" data-infra-close aria-label="Fermer Administration">×</button></header><nav class="infra-tabs" role="tablist" aria-label="Administration">'+[['overview','Vue d’ensemble'],['cloud','Activité Cloud'],['session','Cette session'],['investigation','Diagnostic des coûts'],['services','Services et sauvegardes']].map(([id,label],i)=>`<button type="button" role="tab" aria-selected="${i===0}" tabindex="${i===0?0:-1}" data-infra-tab="${id}">${label}</button>`).join('')+'</nav><div class="infra-toolbar"><span data-infra-freshness></span><label>Période Cloud <select data-infra-days><option value="7">7 jours</option><option value="14" selected>14 jours</option></select></label><button type="button" data-infra-refresh>Relire le relevé</button><button type="button" data-infra-export>Exporter les données</button></div><div class="infra-alerts" data-infra-alerts aria-live="polite"></div><main data-infra-body role="tabpanel" tabindex="0"></main><footer class="infra-footer"><span data-infra-status></span><button type="button" data-infra-notifications>Notifications du navigateur</button></footer>';
  (doc.querySelector('.cockpit-session-actions')||doc.body).append(button);doc.body.append(dialog);
  let snapshot=null,diagnostics=getDiagnostics?.()||{},tab='overview',days=14,destroyed=false,error='',lastSample=0;
  const history=[],noticeKey=`bleu-infrastructure-notices:${profile.uid}`;let seen=new Set(),renderedMarkup='',renderedTab='';try{seen=new Set(JSON.parse(win.localStorage.getItem(noticeKey)||'[]'));}catch{}
  const listeners=[];const on=(node,type,fn)=>{node.addEventListener(type,fn);listeners.push(()=>node.removeEventListener(type,fn));};
  let alertSignature = '', frame = null, expiryTimer = null, due = 0;
  const notices = new Map();
  function refreshCounters(){
    if(destroyed)return;
    diagnostics=getDiagnostics?.()||diagnostics;
    render();
  }
  // A single local timer expires a rolling window even when there are no
  // subsequent network events. It never opens a subscription or a Cloud read.
  function scheduleExpiry(rows) {
    const now=Date.now();
    const showWindow=rows.some(row=>row.group) || (dialog.open && tab==='session');
    const candidates=[
      showWindow && getDiagnostics && diagnostics.nextReadExpiryAt,
      diagnostics.lastErrorAt && Date.parse(diagnostics.lastErrorAt)+900000,
      snapshot?.capturedAt && Date.parse(snapshot.capturedAt)+48*3600000+1
    ].filter(at=>Number.isFinite(at) && at>now);
    const next=candidates.length?Math.min(...candidates):0;
    if(due===next)return;
    if(expiryTimer!==null)win.clearTimeout(expiryTimer);
    expiryTimer=null;
    due=next;
    if(next) {
      expiryTimer=win.setTimeout(()=>{
        expiryTimer=null;due=0;
        refreshCounters();
      },Math.max(1,next-now));
      expiryTimer?.unref?.();
    }
  }
  function removeNotice(item) {
    item.node.remove();
    try { item.native?.close?.(); } catch {}
  }
  function queueDiagnostics() {
    if (frame !== null || destroyed) return;
    if (typeof win.requestAnimationFrame !== 'function' || doc.hidden) {
      if (doc.hidden) updateAlerts();
      else render();
      return;
    }
    frame = win.requestAnimationFrame(() => {
      frame = null;
      if (destroyed) return;
      if (tab === 'session' || tab === 'overview') render();
      else updateAlerts();
    });
  }
  function alerts(){return infrastructureAlerts(snapshot,diagnostics);}
  function updateAlerts(){
    if(destroyed)return;
    if(diagnostics.nextReadExpiryAt!=null && diagnostics.nextReadExpiryAt<=Date.now() && getDiagnostics) {
      diagnostics=getDiagnostics();
    }
    const rows=alerts(), signature=JSON.stringify(rows);
    scheduleExpiry(rows);
    if (signature === alertSignature) return;
    alertSignature = signature;
    const badge=button.querySelector('[data-infra-badge]');badge.hidden=!rows.length;badge.textContent=String(rows.length);button.dataset.alert=rows.some(a=>a.severity==='critical')?'critical':rows.length?'warning':'';button.setAttribute('aria-label',`Administration${rows.length?` — ${rows.length} alerte${rows.length>1?'s':''}`:''}`);
    dialog.querySelector('[data-infra-alerts]').innerHTML=rows.map(row=>`<article data-severity="${row.severity}"><b>${esc(row.title)}</b><p>${esc(row.detail)}</p></article>`).join('');
    // The same incident may cross a clock bucket. Keep one banner until
    // recovery and remove stale banners even if the dialog was never opened.
    const live=new Set(rows.map(row=>row.group || row.id));
    for(const [key,item] of notices)if(!live.has(key)){
      removeNotice(item);
      notices.delete(key);
    }
    for(const row of rows){
      const key=row.group||row.id;
      if(notices.has(key)){
        notices.get(key).node.querySelector('span').textContent=row.detail;
        continue;
      }
      if(seen.has(row.id))continue;
      seen.add(row.id);try{win.localStorage.setItem(noticeKey,JSON.stringify([...seen].slice(-50)));}catch{}
      const notification=doc.createElement('aside');notification.className='infra-notice';notification.setAttribute('role','alert');notification.innerHTML=`<strong>${esc(row.title)}</strong><span>${esc(row.detail)}</span><button type="button">Voir Administration</button><button type="button" aria-label="Fermer cette notification">×</button>`;
      const item={node:notification};
      notices.set(key,item);
      const [inspect,close]=notification.querySelectorAll('button');
      inspect.onclick=()=>{
        open();
        if(row.group)dialog.querySelector('[data-infra-tab="session"]').click();
        removeNotice(item);
      };
      close.onclick=()=>removeNotice(item);
      let container=doc.querySelector('.infra-notices');
      if(!container){
        container=doc.createElement('div');
        container.className='infra-notices';
        doc.body.append(container);
      }
      container.append(notification);
      if(win.Notification?.permission==='granted')try{
        item.native=new win.Notification(row.title,{body:row.detail,tag:`bleu-infrastructure-${key}`});
      }catch{}
    }
  }
  function sessionSources(){
    const columns=[
      ['Serveur · 10 min',r=>number((r.recentServerApproxBytes||0)/1024,1)+' Kio'],
      ['Démarrages · 5 min',r=>number(r.recentStarts||0)],
      ['Serveur · session',r=>number(r.serverApproxBytes/1024,1)+' Kio'],
      ['Cache · session',r=>number(r.cacheApproxBytes/1024,1)+' Kio']
    ];
    const rows=(diagnostics.readSources||[]).map(row=>
      '<tr><th scope="row">'+esc(loadSourceLabel(row.source))+'</th>'+
      columns.map(([title,format])=>'<td><span aria-hidden="true">'+title+'</span><b>'+format(row)+'</b></td>').join('')+'</tr>');
    const table=rows.length ? '<div class="infra-table-scroll"><table aria-label="Chargement par source"><thead><tr><th scope="col">Source</th>'+
      columns.map(([title])=>'<th scope="col">'+title+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>' : '';
    return `<section class="infra-chart infra-load"><h3>Sources de chargement de cet onglet</h3>
      <dl><dt>Serveur sur 10 min</dt><dd>${number((diagnostics.sdkRecentServerApproxBytes||0)/1048576,2)} Mio</dd>
      <dt>Démarrages sur 5 min</dt><dd>${number(diagnostics.listenerStartsRecent||0)}</dd></dl>
      <p>Une alerte apparaît au-delà de 32 Mio ou de 60 démarrages d’abonnements. Les volumes sont estimés après décodage. Le catalogue et le contenu principal sont mesurés séparément.</p>
      ${table}</section>`;
  }
  function metricChart(type,title,unit='',kind='DELTA',description='') {
    const data=metricWindow(snapshot,type,days);
    if(!data.points.length && /Enterprise Edition/i.test(data.source?.description||''))return `<section class="infra-chart"><h3>${esc(title)}</h3><p>Cette mesure est réservée à l’édition Enterprise. Elle n’est pas applicable à la base Standard du Cockpit; aucune valeur n’est inventée.</p></section>`;
    const activity = dailyActivity(data.points, snapshot?.monitoring?.endTime, days);
    return chart(data.points,{title,unit,kind,description,activity});
  }
  function body(){
    const billing=snapshot?.billing,backup=snapshot?.backup,opt=snapshot?.optimization;
    const budgetUnavailable = snapshot?.collectionErrors?.some(entry=>entry.key==='budgets');
    const budgetNote = billing ? 'Au '+billing.periodEnd+(budgetUnavailable?' · seuil actuel non vérifié':' · seuil d’alerte, sans blocage') : 'Budget à relever';
    const overview=()=>`<div class="infra-kpis">${metric('Coût constaté au dernier relevé',billing?money(billing.totalCad):'—',billing?`${billing.periodStart} au ${billing.periodEnd} · hors taxes`:'Facturation à relever')}${metric('Budget mensuel relevé',billing?money(billing.budgetCad):'—',budgetNote)}${metric('Catalogue de cette session',`${number((diagnostics.mediaCatalogResponseBytes||0)/1024,1)} Kio`,`${number(diagnostics.mediaCatalogQueries||0)} requête(s) projetée(s)`)}${metric('Dernière sauvegarde vérifiée',backup?.verified?day(backup.completedAt):'À vérifier',backup?`${number(backup.documents)} documents · ${number(backup.files)} fichiers`:'Copie locale indépendante')}</div><div class="infra-grid"><section class="infra-chart"><h3>Détail du dernier relevé de coûts</h3>${billing?`<p>Du ${esc(billing.periodStart)} au ${esc(billing.periodEnd)}. Les mesures d’utilisation ne mettent pas à jour ce montant.</p>${billing.charges.map(charge=>`<div class="infra-cost-row"><span>${esc(charge.label)}</span><b>${esc(money(charge.amountCad))}</b><meter min="0" max="${billing.totalCad||1}" value="${charge.amountCad}">${esc(money(charge.amountCad))}</meter><small>${esc(charge.quantityLabel || '')}</small></div>`).join('')}`:'<p>Aucun montant vérifié dans le relevé chargé.</p>'}</section><section class="infra-chart"><h3>Économies de transfert</h3>${opt?`<p>Catalogue des médias · mesure du ${esc(day(opt.verifiedAt))}</p><strong class="infra-big">${number(catalogueReduction(opt.beforeCatalogueBytes,opt.afterCatalogueBytes),1)} %</strong><p>de moins pour les données de catalogue comparées, avant les aperçus consultés.</p><dl><dt>Ancien catalogue complet</dt><dd>${number(opt.beforeCatalogueBytes/1048576,2)} Mio</dd><dt>Catalogue projeté réel</dt><dd>${number(opt.afterCatalogueBytes/1024,1)} Kio</dd><dt>Rechargement sans changement</dt><dd>Cache réutilisé · aucune nouvelle requête de catalogue</dd></dl><p>Le calcul compare une copie locale complète à la réponse du serveur. Les aperçus et le suivi en temps réel sont comptés séparément.</p>`:'<p>Mesure comparative à publier.</p>'}</section></div><div class="infra-grid">${metricChart(read,'Lectures Firestore — tous les clients','lectures','DELTA','Le total inclut les sauvegardes et les outils internes.')}${transferSummary(snapshot)}</div>`;
    if(tab==='overview')return overview();
    if(tab==='cloud')return `<p class="infra-context">Mesures Google Cloud collectées le ${esc(date(snapshot?.capturedAt))}. Périodes de 24 h en UTC. La journée en cours est exclue.</p><div class="infra-grid">${metricChart(read,'Lectures','lectures')}${metricChart(write,'Écritures','écritures')}${metricChart('firestore.googleapis.com/document/delete_count','Suppressions','documents')}${metricChart('firestore.googleapis.com/network/active_connections','Connexions actives — maximum par jour','connexions','GAUGE')}${metricChart('firestore.googleapis.com/network/snapshot_listeners','Abonnements temps réel — maximum par jour','abonnements','GAUGE')}${metricChart('firestore.googleapis.com/storage/data_and_index_storage_bytes','Données et index — maximum par jour','octets','GAUGE')}${metricChart('firestore.googleapis.com/api/billable_read_units','Unités de lecture de l’API','unités')}${metricChart('firestore.googleapis.com/api/request_count','Requêtes de l’API','requêtes','DELTA','Une seule représentation des ressources Firestore est additionnée, pour éviter le double comptage des anciens et nouveaux noms de ressource.')}</div>`;
    if(tab==='investigation') {
      const report=snapshot?.investigation;
      if(!report)return '<section class="infra-chart"><h3>Diagnostic des coûts</h3><p>Aucun diagnostic daté n’est présent dans ce relevé.</p></section>';
      return `<p class="infra-context">Analyse du ${esc(date(report.capturedAt))}. ${esc(report.scope||'')} Les constats et les limites sont séparés.</p>${chart(report.dailyCosts||[],{title:'Frais journaliers visibles dans le relevé',unit:'$ CA',description:'Dates du rapport de facturation, distinctes des périodes UTC des graphiques Cloud. Les jours absents ne signifient pas une absence de consommation.'})}<div class="infra-grid">${(report.findings||[]).map(row=>`<section class="infra-chart"><p class="infra-evidence" data-level="${['verified','inference','unknown'].includes(row.status)?row.status:'unknown'}">${esc({verified:'Constat vérifié',inference:'Interprétation prudente',unknown:'Attribution non démontrée'}[row.status]||'À vérifier')}</p><h3>${esc(row.title)}</h3><p>${esc(row.detail)}</p>${row.source?`<small>${esc(row.source)}</small>`:''}</section>`).join('')}</div><section class="infra-chart"><h3>Protections en place</h3><ul>${(report.safeguards||[]).map(value=>`<li>${esc(value)}</li>`).join('')}</ul><h3>Portée du contrôle</h3><ul>${(report.limitations||[]).map(value=>`<li>${esc(value)}</li>`).join('')}</ul></section>`;
    }
    if(tab==='session')return `<p class="infra-context">En direct pour cet onglet. Ces compteurs ne représentent pas toute l’infrastructure ni une facture.</p><div class="infra-kpis">${metric('Abonnements actifs',number(diagnostics.activeListeners))}${metric('Catalogue téléchargé',`${number((diagnostics.mediaCatalogResponseBytes||0)/1024,1)} Kio`)}${metric('Aperçus demandés au serveur',number(diagnostics.mediaPreviewNetworkRequests||0),'Nombre de demandes de lecture')}${metric('Aperçus repris du cache',number(diagnostics.mediaPreviewCacheHits||0))}${metric('Contenu principal transféré',`${number((diagnostics.contentResponseBytes||0)/1024,1)} Kio`,'Réponses REST, hors transport et facturation')}${metric('Réutilisations de contenu',number(diagnostics.contentCacheHits||0),`${number(diagnostics.contentVersionChecks||0)} vérification(s) de version · ${number(diagnostics.contentDownloads||0)} téléchargement(s)`)}</div>${chart(history.map(point=>({at:point.at,value:point.listeners})),{title:'Abonnements de cette session',unit:'abonnements',kind:'GAUGE'})}${sessionSources()}<div class="infra-grid"><section class="infra-chart"><h3>Connexion et cache</h3><dl><dt>Réseau</dt><dd>${esc(diagnostics.networkState)}</dd><dt>Cache</dt><dd>${esc(diagnostics.persistenceState)}</dd><dt>Synchronisation serveur</dt><dd>${esc(date(diagnostics.lastServerSyncAt))}</dd><dt>Écritures confirmées dans cet onglet</dt><dd>${number(diagnostics.confirmedWrites)}</dd></dl><p>Les documents cumulés des instantanés sont des compteurs de diagnostic et ne sont pas assimilés à des lectures facturées.</p></section><section class="infra-chart"><h3>Abonnements suivis</h3><ul>${(diagnostics.listenerNames||[]).map(name=>`<li>${esc(name)}</li>`).join('')}</ul></section></div>`;
    return `<div class="infra-grid">${(snapshot?.services||[]).map(service=>`<section class="infra-chart"><h3>${esc(service.label)}</h3><p>${esc(service.role)}</p><dl>${Object.entries(service.facts||{}).map(([key,value])=>`<dt>${esc(key)}</dt><dd>${esc(value)}</dd>`).join('')}</dl>${link(service.url,'Ouvrir le service')}</section>`).join('')}<section class="infra-chart"><h3>Sauvegardes et restauration</h3><dl><dt>Dernier contrôle</dt><dd>${esc(date(backup?.completedAt))}</dd><dt>Base</dt><dd>${number(backup?.documents)} documents · ${number(backup?.collections)} collections</dd><dt>Fichiers vérifiés</dt><dd>${number(backup?.files)}</dd><dt>Volume local</dt><dd>${backup?`${number(backup.bytes/1073741824,2)} Gio`:'—'}</dd><dt>Copie complète</dt><dd>${backup?.verified?'Vérifiée et indépendante':'À vérifier'}</dd></dl><p>Les sauvegardes locales et les outils de restauration nécessitent l’accès au PC. Les documents et médias de travail restent sur SharePoint.</p></section><section class="infra-chart"><h3>Sources et actualisation</h3><ul>${(snapshot?.sources||[]).map(source=>`<li>${link(source.url,source.label)}${source.asOf?` · ${esc(date(source.asOf))}`:''}</li>`).join('')}</ul><p>« Relire le relevé » récupère la dernière collecte enregistrée. Les compteurs de cet onglet se mettent à jour en direct. Les relevés Cloud sont actualisés par l’outil de collecte sécurisé; aucun identifiant d’administration n’est embarqué dans le navigateur.</p>${snapshot?.collectionErrors?.length?`<p>Limites du dernier contrôle : ${snapshot.collectionErrors.map(row=>row.key==='budgets'&&row.reason==='SERVICE_DISABLED'?'API de lecture des budgets non activée; seuil repris du contrôle de la console':esc(`${row.key} · ${row.status || row.reason || "lecture à vérifier"}`)).join("; ")}.</p>`:""}<p>Le budget Google possède son propre circuit de notification, dont ce panneau ne change pas la configuration. Les notifications de ce panneau sont émises lorsque la session reçoit un nouveau relevé ou détecte un incident.</p></section></div>`;
  }
  function render(){if(destroyed)return;updateAlerts();if(!dialog.open)return;dialog.querySelector('[data-infra-freshness]').textContent=`Relevé Cloud : ${date(snapshot?.capturedAt)}`;const host=dialog.querySelector('[data-infra-body]'),markup=body();if(markup!==renderedMarkup){const opened=renderedTab===tab?[...host.querySelectorAll('details')].map(node=>node.open):[];host.innerHTML=markup;host.querySelectorAll('details').forEach((node,i)=>{if(opened[i])node.open=true;});renderedMarkup=markup;renderedTab=tab;}dialog.querySelector('[data-infra-status]').textContent=error||'Accès réservé à Valentin · mesures datées et compteurs de session distincts';}
  function open(){if(destroyed)return;if(!dialog.open)dialog.showModal();refreshCounters();dialog.querySelector('[data-infra-close]').focus();}
  on(button,'click',open);on(dialog.querySelector('[data-infra-close]'),'click',()=>dialog.close());on(dialog,'close',()=>{if(!destroyed)scheduleExpiry(alerts());const target=button.getClientRects?.().length?button:doc.querySelector('#cockpit-account-trigger')||button;if(target.isConnected)target.focus({preventScroll:true});});
  for(const node of dialog.querySelectorAll('[data-infra-tab]'))on(node,'click',()=>{tab=node.dataset.infraTab;dialog.querySelectorAll('[data-infra-tab]').forEach(other=>{other.setAttribute('aria-selected',String(other===node));other.tabIndex=other===node?0:-1;});refreshCounters();});
  on(dialog.querySelector('[role="tablist"]'),'keydown',event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const tabs=[...dialog.querySelectorAll('[data-infra-tab]')],index=tabs.indexOf(doc.activeElement),target=tabs[event.key==='Home'?0:event.key==='End'?tabs.length-1:(index+(event.key==='ArrowRight'?1:tabs.length-1))%tabs.length];target.click();target.focus();});
  on(dialog.querySelector('[data-infra-days]'),'change',event=>{days=Number(event.target.value)===7?7:14;render();});
  let refreshGeneration = 0;
  const refreshButton = dialog.querySelector('[data-infra-refresh]');
  on(refreshButton,'click',async()=>{
    if(refreshButton.disabled)return;
    const current=++refreshGeneration;
    refreshButton.disabled=true;
    try {
      const value=await refreshSnapshot();
      if (destroyed || current!==refreshGeneration) return;
      snapshot=value;error='';
    } catch {
      if (destroyed || current!==refreshGeneration) return;
      error='Le relevé ne peut pas être relu pour le moment.';
    } finally {
      refreshButton.disabled=false;
    }
    render();
  });
  on(dialog.querySelector('[data-infra-export]'),'click',()=>{diagnostics=getDiagnostics?.()||diagnostics;const blob=new win.Blob([JSON.stringify({snapshot,session:diagnostics,exportedAt:new Date().toISOString()},null,2)],{type:'application/json'}),url=win.URL.createObjectURL(blob),a=doc.createElement('a');a.href=url;a.download='Cockpit-infrastructure.json';a.click();win.URL.revokeObjectURL(url);});
  on(dialog.querySelector('[data-infra-notifications]'),'click',async()=>{if(!win.Notification){error='Les notifications du navigateur ne sont pas prises en charge ici.';}else{const permission=await win.Notification.requestPermission();error=permission==='granted'?'Notifications du navigateur activées. Les alertes restent aussi visibles ici.':'Les alertes restent visibles dans le Cockpit.';}render();});
  const stopSnapshot=subscribeSnapshot(value=>{
    if(destroyed)return;
    refreshGeneration++;
    snapshot=value;error='';render();
  },()=>{
    if(destroyed)return;
    refreshGeneration++;
    error='Le relevé d’infrastructure ne peut pas être chargé.';render();
  });
  on(doc, 'visibilitychange', () => { if (!doc.hidden) refreshCounters(); });
  const stopDiagnostics=subscribeDiagnostics(value=>{if(destroyed)return;diagnostics=value;const now=Date.now();if(now-lastSample>=1000){lastSample=now;history.push({at:new Date(now).toISOString(),listeners:value.activeListeners||0});if(history.length>120)history.shift();}queueDiagnostics();});
  return {element:button,open,destroy(){destroyed=true;if(expiryTimer!==null)win.clearTimeout(expiryTimer);notices.forEach(removeNotice);notices.clear();if(frame!==null)win.cancelAnimationFrame?.(frame);stopSnapshot?.();stopDiagnostics?.();listeners.forEach(remove=>remove());if(dialog.open)dialog.close();dialog.remove();button.remove();style.remove();doc.querySelector('.infra-notices')?.remove();}};
}
