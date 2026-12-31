import assert from "node:assert/strict";
import fs from "node:fs";
import { changedEventIds, mergeEventWindow, createEventCardUpdater } from "./event-context-window.mjs";

const recent = [{ id: "new", eventId: "open" }, { id: "other", eventId: "other" }];
const full = { eventId: "open", rows: [{ id: "new", eventId: "open" }, { id: "approved-old", eventId: "open" }] };
const before = JSON.stringify({ recent, full });
assert.equal(mergeEventWindow(recent, "eventId").get("open").length, 1);
assert.deepEqual(mergeEventWindow(recent, "eventId", full).get("open").map(r => r.id), ["new", "approved-old"]);
assert.equal(mergeEventWindow(recent, "eventId", full).get("other")[0].id, "other");
assert.equal(mergeEventWindow([], "eventId", full).get("open").length, 2);
assert.deepEqual(mergeEventWindow(recent, "eventId", { eventId: "open", rows: [] }).get("open"), []);
assert.equal(mergeEventWindow(recent, "eventId", null).get("open").length, 1);
assert.equal(JSON.stringify({ recent, full }), before);
const comments = [{ id: "recent", sectionId: "open" }];
assert.equal(mergeEventWindow(comments, "sectionId", { eventId: "open", rows: [...comments, { id: "older", sectionId: "open" }] }).get("open").length, 2);

const ui = fs.readFileSync(new URL("./cockpit-ui.js", import.meta.url), "utf8");
const context = fs.readFileSync(new URL("./event-context-data.js", import.meta.url), "utf8");
assert(ui.includes('mergeEventWindow(rows, "eventId", eventContextController?.snapshot("media"))'));
assert(ui.includes('mergeEventWindow(rows, "sectionId", eventContextController?.snapshot("comments"))'));
assert(context.includes("snapshots.clear()"));
assert.equal((context.match(/generation !== activeGeneration/g) || []).length, 2);

// Execute the real controller with local listeners only: no Firebase/network.
const listeners = { comments: [], media: [] };
let closed = 0;
const subscribe = kind => (eventId, callback, error) => {
  listeners[kind].push({ eventId, callback, error });
  return () => { closed++; };
};
const factory = new Function("subscribeCommentsForSection", "subscribeMediaLinksForEvent",
  context.replace(/^import .*firebase-client.*;\r?\n/m, "")
    .replace("export function createEventContextController", "function createEventContextController")
  + "\nreturn createEventContextController;");
const createController = factory(subscribe("comments"), subscribe("media"));
const deliveries = [];
const controller = createController({ enabled: true, onRows: (...row) => deliveries.push(row) });
controller.activate("open-event");
assert.equal(controller.snapshot("media"), null);
listeners.media[0].callback(full.rows);
assert.deepEqual(controller.snapshot("media"), { eventId: "open-event", rows: full.rows });
listeners.comments[0].callback(comments);
assert.equal(controller.snapshot("comments").rows.length, 1);
controller.activate("open-event");
assert.equal(listeners.media.length, 1);
controller.activate("other-event");
assert.equal(controller.snapshot("media"), null);
listeners.media[0].callback([{ id: "late" }]);
assert.equal(deliveries.length, 2);
controller.activate("open-event");
listeners.media[0].callback([{ id: "late-same-id" }]);
listeners.comments[0].callback([{ id: "late-comment-same-id" }]);
assert.equal(deliveries.length, 2);
assert.equal(controller.snapshot("comments"), null);
listeners.media[2].callback([]);
assert.deepEqual(controller.snapshot("media"), { eventId: "open-event", rows: [] });
controller.stop();
assert.equal(controller.current(), "");
assert.equal(controller.snapshot("media"), null);
listeners.media[2].callback([{ id: "after-stop" }]);
assert.equal(deliveries.length, 3);
assert.equal(closed, 6);
controller.activate("!");
assert.equal(listeners.media.length, 3);
createController({ enabled: false }).activate("valid-event");
assert.equal(listeners.media.length, 3);
console.log("✓ 27 contrôles contexte : média approuvé ancien, fenêtre partielle, commentaires, réponses tardives, retour au même dossier, vide autoritaire et arrêt");

const errors=[];
const isolate=createController({enabled:true,onError:err=>errors.push(err)});
isolate.activate('old-event');
const obsolete=listeners.comments.at(-1);
isolate.activate('new-event');
obsolete.error('stale');
listeners.media.at(-1).error('current');
isolate.stop();
listeners.media.at(-1).error('stopped');
assert.deepEqual(errors,['current']);

const previous = new Map(Array.from({length:208},(_,i)=>[String(i),[{id:String(i),time:new Date(1),tags:['x','y']}]]));
const next=structuredClone(previous);
assert.equal(changedEventIds(previous,next).size,0);
next.get('55')[0].tags.reverse();
assert.deepEqual([...changedEventIds(previous,next)],['55']);
next.delete('60');next.set('new',[]);
assert.deepEqual([...changedEventIds(previous,next)].sort(),['55','60','new']);
const cards=[...previous.keys()].map(id=>({dataset:{itemId:id}}));
const eventState={commentsByEvent:previous,mediaDecisions:new Map(),workflows:new Map(),decisions:new Map()};
const calls=[];
const collect=kind=>card=>calls.push([kind,card.dataset.itemId]);
const runUpdate=createEventCardUpdater({
  state:eventState, document:{querySelectorAll:()=>cards},
  renderMediaForCard:collect('media'),renderWorkflow:collect('workflow'),
  renderCommentThread:collect('thread'),renderEditorialDecision:collect('decision')
});
runUpdate('commentsByEvent',structuredClone(previous));
assert.deepEqual(calls,[]);
runUpdate('commentsByEvent',next);
assert.deepEqual(calls.filter(call=>call[0]==='thread'),[['thread','55'],['thread','60']]);
calls.length=0;
runUpdate('mediaDecisions',new Map([['7',{approved:true}]]));
assert.deepEqual(calls,[['media','7'],['workflow','7']]);
calls.length=0;
runUpdate('decisions',new Map([['9',{decision:'chosen'}]]));
assert.deepEqual(calls,[['decision','9']]);

// Exercise terminal errors and late deliveries without opening a connection.
const clientSource=fs.readFileSync(new URL('./firebase-client.js',import.meta.url),'utf8');
const track=clientSource.slice(clientSource.indexOf('function trackedOnSnapshot('),
  clientSource.indexOf('\n}',clientSource.indexOf('function trackedOnSnapshot('))+2);
const active=new Map(), metrics={ deliveredDocuments:0,deliveredFromCache:0 };
let deliver, fail, unsubscribed=0, delivered=0, failed=0;
const tracked=new Function('activeListenerNames','diagnostics','onSnapshot',
  'const readDiagnostics={listenerStarted(){},record(s,x){return x.changedCount;}}; let listenerSequence=0; function emitDiagnostics(){} function recordClientError(){} '+track+'; return trackedOnSnapshot;')(
  active,metrics,(ref,opts,next,error)=>{
    if(ref==='bad')throw new Error('refused');
    deliver=next;fail=error;
    return ()=>{unsubscribed++;};
  });
assert.throws(()=>tracked('event','bad'),/refused/);
assert.equal(active.size,0);
const close=tracked('event','current',()=>delivered++,()=>failed++);
deliver({size:90,changedCount:1});fail(new Error());fail(new Error());deliver({size:1});
assert.equal(metrics.deliveredDocuments,1,'One change does not count the entire query result');
close();
assert.deepEqual([active.size,metrics.activeListeners,failed,delivered],[0,0,1,1]);
const stopLive=tracked('event','another',()=>delivered++,()=>failed++);
stopLive();stopLive();deliver({size:1});fail(new Error());
assert.deepEqual([active.size,unsubscribed,failed,delivered],[0,1,1,1]);
