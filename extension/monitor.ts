// Register synchronously for Firefox event-page wakeups. Detach all tab hooks on pause.
const frameFiles=["timestamp.js","activity.js","media.js"];
const registration="tab-unloader-frames";
let monitoring=false;
function loadPolicy(){
 return policy??=fetch(api.runtime.getURL("tab_policy.wasm")).then(r=>r.arrayBuffer())
   .then(bytes=>WebAssembly.instantiate(bytes)).then(result=>result.instance.exports as unknown as Policy);
}
const current=(revision:number)=>monitoring&&revision===switchRevision;
function runActive(fn:(revision:number)=>Promise<void>){
 const revision=switchRevision;
 enqueue(async()=>{if(current(revision))await fn(revision)});
}
function listen(on:boolean){
 const pairs=[
   [api.tabs.onCreated,onCreation],[api.tabs.onRemoved,onRemoval],
   [api.tabs.onActivated,onActivation],[api.tabs.onUpdated,onUpdate],
   [api.runtime.onMessage,onFrameMessage],[api.alarms.onAlarm,onDeadline]
 ];
 for(const [event,listener] of pairs){
   if(!on)event.removeListener(listener);
   else if(!event.hasListener(listener))event.addListener(listener);
 }
}
async function registrationState(on:boolean){
 const registered=(await api.scripting.getRegisteredContentScripts({ids:[registration]})).length>0;
 if(!on&&registered)await api.scripting.unregisterContentScripts({ids:[registration]});
 if(on&&!registered)await api.scripting.registerContentScripts([{
   id:registration,matches:["http://*/*","https://*/*"],allFrames:true,
   runAt:"document_start",js:frameFiles,persistAcrossSessions:true
 }]);
 return registered;
}
async function initialize(revision:number,fresh=false,globalRules=false){
 const config=await settings();
 if(revision!==switchRevision)return;
 monitoring=config.enabled;
 listen(monitoring);
 void api.action.setIcon({path:monitoring?"moon.svg":"paused.svg"}).catch(()=>undefined);
 if(!monitoring){
   activated.clear();navigating.clear();
   await clearSchedule();
   await registrationState(false);
   return;
 }
 await loadPolicy();
 if(!current(revision))return;
 const registered=await registrationState(true);
 const prior=fresh?undefined:await read("clocks");
 if(!current(revision))return;
 clocks=prior||{};
 if(registered&&prior&&!globalRules){
   // Restoring a suspended event page needs no browser-wide scan.
   if(!await api.alarms.get(alarm))await commitSchedule(revision);
   return;
 }
 const tabs=await api.tabs.query({});
 const ids=new Set(tabs.map((t:any)=>t.id));
 for(const id of Object.keys(clocks).map(Number))if(!ids.has(id))delete clocks[id];
 if(!globalRules){
   const keys=Object.keys(await store.get(null)).filter(k=>/^(draft|position):/.test(k)&&!ids.has(Number(k.split(":")[1])));
   if(keys.length)await store.remove(keys);
 }
 for(const tab of tabs){
   if(!current(revision))return;
   if(!globalRules&&!tab.discarded&&!tab.incognito&&hostname(tab.url)){
     await api.scripting.executeScript({target:{tabId:tab.id,allFrames:true},injectImmediately:true,files:frameFiles}).catch(()=>{});
     if(current(revision)&&tab.active&&tab.status==="complete")await recover(tab.id);
   }
   await updateClock(tab,config,revision);
 }
 await commitSchedule(revision);
}
let started:Promise<void>;
function onFrameMessage(msg:any,sender:any){
 if(!monitoring){
   if(switchRevision===0)return started.then(()=>monitoring?onFrameMessage(msg,sender):undefined);
   return;
 }
 if(msg.kind==="draftForgotten" && sender.url===api.runtime.getURL("popup.html") && Number.isInteger(msg.id)){
   signal(msg.id);return;
 }
 const id=sender.tab?.id;
 if(sender.id!==api.runtime.id||typeof id!=="number")return;
 if(msg.kind==="protectionChanged"){signal(id);return;}
 if(sender.frameId!==0||!msg.video)return;
 const url=new URL(sender.url);
 if(!["youtube.com","www.youtube.com","m.youtube.com"].includes(url.hostname) ||
   url.pathname!=="/watch" || url.searchParams.get("v")!==msg.video)return;
 const key="position:"+id;
 if(msg.kind==="positionRequest")return read(key).then(async pos=>
   pos?.video===msg.video ? {...pos,seconds:(await loadPolicy()).resume_at(pos.seconds,Number(pos.finished))}:undefined);
 if(msg.kind==="timestampChanged")runActive(async revision=>{
   const pos=await read(key),draftKey="draft:"+id,draft=await read(draftKey);
   if(!draft||draft.url!==msg.before||!draft.pending||pos?.video!==msg.video)return;
   const seconds=(await loadPolicy()).resume_at(pos.seconds,+pos.finished);
   if(watchTimestamp(msg.before,msg.video,seconds)!==msg.after)return;
   if((await api.tabs.get(id)).url!==msg.after)return;
   await store.set({[draftKey]:{...draft,url:msg.after}});
   if(current(revision))await recover(id);
 });
 if(msg.kind==="positionApplied")runActive(async revision=>{
   if((await read(key))?.video===msg.video)await store.remove(key);
 });
}

listen(true);
api.storage.local.onChanged.addListener((changes:any)=>{
 if(changes.enabled&&changes.enabled.oldValue!==changes.enabled.newValue){
   const revision=++switchRevision;
   monitoring=false;
   listen(false);
   activated.clear();navigating.clear();
   enqueue(()=>initialize(revision,true));
 }else if(changes.minutes||changes.sites||changes.protect){
   runActive(revision=>initialize(revision,false,true));
 }
});
// Startup wakes the event page even when no tab activity has occurred.
api.runtime.onStartup.addListener(()=>started);
enqueue(()=>initialize(0));
started=work;
