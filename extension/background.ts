type Clock={since:number,waiting:boolean,limit:number,why?:string};
type Clocks=Record<number,Clock>;
type Policy={can_time:(complete:number,active:number)=>number,next_wait:(age:number,limit:number,waiting:number,wake:number)=>number,resume_at:(seconds:number,finished:number)=>number,timeout:(minutes:number,site:number,pin:number,protect:number)=>number,delay:(age:number,limit:number)=>number,decide:(remaining:number,blocked:number,edited:number,safe:number)=>number};
const api=browser,store=api.storage.session,alarm="tab-unloader";
let policy:Promise<Policy>;
const age=(c:Clock)=>Math.min(2147483647,Math.max(0,Date.now()-c.since));
const read=async(key:string)=>(await store.get(key))[key];
class InspectionBlocked extends Error {}
async function inspect(id:number) {
 const frames=await api.webNavigation.getAllFrames({tabId:id});
 if(!frames?.some((f:any)=>f.frameId===0))throw new InspectionBlocked("Page unavailable");
 const results=await Promise.all(frames.map(async(f:any)=>{
   const target={frameId:f.frameId};
   const request=()=>api.tabs.sendMessage(id,{kind:"inspect"},target).catch(()=>null);
   let response=await request();
   // Empty child documents may not exist at document_start in Firefox.
   if(!response?.nonce && f.frameId && /^about:(blank|srcdoc)/.test(f.url)){
     await api.scripting.executeScript({target:{tabId:id,frameIds:[f.frameId]},files:["timestamp.js","activity.js"]}).catch(()=>{});
     response=await request();
   }
   return {frame:f.frameId,...response};
 }));
 results.sort((a,b)=>a.frame-b.frame);
 for(const item of results){
   if(!item.nonce)throw new InspectionBlocked(item.frame?"Embedded frame unavailable":"Page script unavailable");
   if(item.blocked)throw new InspectionBlocked(item.why||"Protected page");
 }
 return results;
}

// A switch change invalidates ongoing inspections even if quickly switched back on.
let switchRevision=0;
async function attempt(id:number,c:Clock,p:Policy,config:Settings,revision:number){
 const key="draft:"+id;
 const tab=await api.tabs.get(id);
 const skip=reason(tab,config);
 if(skip)return skip;
 if(await read(key))return "Draft needs review";
 const pages=await inspect(id);
 const top=pages.find(f=>f.frame===0);
 if(top.url!==tab.url)return "Page changed";
 const decision=p.decide(p.delay(age(c),c.limit),0,Number(!!top.draft),Number(!!top.draft?.length));
 if(!decision)return "Protected";
 const before=await sample(config.measure);
 let staged=false,confirmed=false;
 try{
   if(decision===2){
     const copy={url:top.url,draft:top.draft,nonce:top.nonce,pending:false};
     await store.set({[key]:copy});
     staged=true;
     if(JSON.stringify(await read(key))!==JSON.stringify(copy))return "Storage unavailable";
   }
   if(JSON.stringify(pages)!==JSON.stringify(await inspect(id)))return "Page changed";
   const latest=await api.tabs.get(id);
   if(reason(latest,await settings())||latest.url!==tab.url||activated.has(id)||navigating.has(id))return "Activity detected";
   if(top.position){
     await store.set({["position:"+id]:top.position});
     if(activated.has(id)||navigating.has(id))return "Activity detected";
   }
   if(revision!==switchRevision)return "Settings changed";
   await api.tabs.discard(id);
   confirmed=(await api.tabs.get(id)).discarded;
   if(!confirmed)return "Unload declined";
   if(staged){
     await store.set({[key]:{...await read(key),pending:true}});
     await badge(id,true);
   }
   if(before!==null)await new Promise(resolve=>setTimeout(resolve,1000));
   const after=before===null?null:await sample(true);
   const events=await read("events")||[];
   events.unshift({id,host:hostname(tab.url),time:Date.now(),before,after});
   const total=await read("total")||{count:0,measured:0,bytes:0};
   total.count++;
   if(before!==null&&after!==null){total.bytes+=before-after;total.measured++}
   await store.set({events:events.slice(0,100),total});
   return "Unloaded";
 }finally{
   if(top.position&&!confirmed && !(await api.tabs.get(id).catch(()=>null))?.discarded)await store.remove("position:"+id);
   // Retain the backup if the tab was unloaded or its state is uncertain.
   if(staged&&!confirmed){
     const t=await api.tabs.get(id).catch(()=>null);
     if(t&&!t.discarded&&t.url===tab.url&&await api.tabs.sendMessage(id,{kind:"ready"},{frameId:0}).catch(()=>null)===top.nonce)
       await store.remove(key);
   }
 }
}
const activated=new Set<number>();
// Invalidate even a same-URL reload while an older inspection is awaiting Firefox.
const navigating=new Set<number>();
let work=Promise.resolve();
function enqueue(fn:()=>Promise<void>){
 work=work.then(fn).catch(()=>console.warn("Tab Unloader skipped an operation safely."));
}
async function reconcile(reset:number[]=[],due=false,wake?:number){
 const revision=switchRevision;
 const p=await policy,config=await settings();
 if(!config.enabled){
   await api.alarms.clear(alarm);
   await store.remove("clocks");
   return;
 }
 const clocks:Clocks=await read("clocks")||{};
 for(const id of reset)delete clocks[id];
 const next:Clocks={};
 let deadline=Infinity;
 for(const t of await api.tabs.query({})){
   if(revision!==switchRevision)return;
   const id=t.id,host=hostname(t.url);
   if(!host||t.discarded||t.incognito||navigating.has(id)||!p.can_time(+(t.status==="complete"),+t.active))continue;
   const limit=p.timeout(config.minutes,rule(config,host),+t.pinned,+config.protect);
   if(limit<0)continue;
   const c=clocks[id]||{since:Date.now(),waiting:false,limit};
   if(c.limit!==limit){c.limit=limit;c.waiting=false;c.why=""}
   const wait=p.next_wait(age(c),limit,Number(!!c.waiting),Number(id===wake));
   if(id===wake)c.waiting=false;
   next[id]=c;
   if((due||id===wake)&&wait===0){
     try{c.why=await attempt(id,c,p,config,revision)}catch(error){c.why=error instanceof InspectionBlocked?error.message:"Unload check failed"}
     c.waiting=true;
   }
   if(wait>=0&&!c.waiting)deadline=Math.min(deadline,c.since+limit);
 }
 await store.set({clocks:next});
 if(Number.isFinite(deadline))api.alarms.create(alarm,{when:Math.max(deadline,Date.now()+100)});
 else await api.alarms.clear(alarm);
}
api.tabs.onActivated.addListener(({tabId,previousTabId}:any)=>{
 activated.add(tabId);
 enqueue(async()=>{
   try{await reconcile([tabId,previousTabId]);await recover(tabId)}
   finally{activated.delete(tabId)}
 });
});
api.tabs.onRemoved.addListener((id:number)=>enqueue(async()=>{
 activated.delete(id);navigating.delete(id);await store.remove(["draft:"+id,"position:"+id]);await reconcile([id]);
}));
api.tabs.onCreated.addListener((t:any)=>enqueue(()=>reconcile([t.id])));
function signal(id:number){
 enqueue(async()=>{
   const c=(await read("clocks"))?.[id];
   if(c?.waiting)await reconcile([],false,id);
 });
}
api.runtime.onMessage.addListener((msg:any,sender:any)=>{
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
   pos?.video===msg.video ? {...pos,seconds:(await policy).resume_at(pos.seconds,Number(pos.finished))}:undefined);
 if(msg.kind==="timestampChanged")enqueue(async()=>{
   const pos=await read(key),draftKey="draft:"+id,draft=await read(draftKey);
   if(!draft||draft.url!==msg.before||!draft.pending||pos?.video!==msg.video)return;
   const seconds=(await policy).resume_at(pos.seconds,+pos.finished);
   if(watchTimestamp(msg.before,msg.video,seconds)!==msg.after)return;
   if((await api.tabs.get(id)).url!==msg.after)return;
   await store.set({[draftKey]:{...draft,url:msg.after}});
   await recover(id);
 });
 if(msg.kind==="positionApplied")enqueue(async()=>{
   if((await read(key))?.video===msg.video)await store.remove(key);
 });
});

api.tabs.onUpdated.addListener((id:number,change:any,t:any)=>{
 if(change.status==="complete"&&t.active)enqueue(()=>recover(id));
 if(change.status==="loading"){
   navigating.add(id);
   enqueue(async()=>{try{await reconcile([id]);}finally{navigating.delete(id);}});
 }else if(change.url||"pinned" in change||"discarded" in change)enqueue(()=>reconcile([id]));
 else if(change.status==="complete")enqueue(()=>reconcile());
 if(change.audible===false||"sharingState" in change)signal(id);
 if(change.url)enqueue(async()=>{
   const pos=await read("position:"+id);
   if(pos){
     const url=new URL(change.url);
     if(!["youtube.com","www.youtube.com","m.youtube.com"].includes(url.hostname) ||
       url.pathname!=="/watch" || url.searchParams.get("v")!==pos.video)await store.remove("position:"+id);
   }
 });
});
api.storage.local.onChanged.addListener((changes:any)=>{
 const switched=changes.enabled && changes.enabled.oldValue!==changes.enabled.newValue;
 if(switched)switchRevision++;
 enqueue(async()=>{
   if(switched)await store.remove("clocks");
   await reconcile();
 });
});
api.alarms.onAlarm.addListener((a:any)=>{if(a.name===alarm)enqueue(()=>reconcile([],true));});
api.runtime.onStartup.addListener(()=>enqueue(()=>reconcile()));
api.runtime.onInstalled.addListener(()=>enqueue(async()=>{
 for(const tab of await api.tabs.query({})){
   if(tab.discarded || tab.incognito || !/^https?:/.test(tab.url||""))continue;
   try{await api.scripting.executeScript({target:{tabId:tab.id,allFrames:true},files:["activity.js"]});}catch{}
 }
 await reconcile();
}));
policy=fetch(api.runtime.getURL("tab_policy.wasm")).then(r=>r.arrayBuffer())
 .then(bytes=>WebAssembly.instantiate(bytes)).then(result=>result.instance.exports as unknown as Policy);
enqueue(async()=>{if(!await api.alarms.get(alarm))await reconcile();});
