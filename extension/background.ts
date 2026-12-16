type Clock={since:number,waiting:boolean,limit:number,why?:string};
type Clocks=Record<number,Clock>;
type Policy={can_time:(complete:number,active:number)=>number,next_wait:(age:number,limit:number,waiting:number,wake:number)=>number,resume_at:(seconds:number,finished:number)=>number,timeout:(minutes:number,site:number,pin:number,protect:number)=>number,delay:(age:number,limit:number)=>number,decide:(remaining:number,blocked:number,edited:number,safe:number)=>number};
const api=browser,store=api.storage.session,alarm="tab-unloader";
let policy:Promise<Policy>;
const age=(c:Clock)=>Math.min(2147483647,Math.max(0,Date.now()-c.since));
const read=async(key:string)=>(await store.get(key))[key];
class InspectionBlocked extends Error {}
async function inspect(id:number,revision:number) {
 const frames=await api.webNavigation.getAllFrames({tabId:id});
 if(!frames?.some((f:any)=>f.frameId===0))throw new InspectionBlocked("Page unavailable");
 const results=await Promise.all(frames.map(async(f:any)=>{
   const target={frameId:f.frameId};
   const request=()=>api.tabs.sendMessage(id,{kind:"inspect"},target).catch(()=>null);
   if(!current(revision))throw Error("Paused");
   let response=await request();
   // Empty child documents may not exist at document_start in Firefox.
   if(current(revision)&&!response?.nonce && f.frameId && /^about:(blank|srcdoc)/.test(f.url)){
     await api.scripting.executeScript({target:{tabId:id,frameIds:[f.frameId]},files:frameFiles}).catch(()=>{});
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
 const pages=await inspect(id,revision);
 if(!current(revision))return "Paused";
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
   if(JSON.stringify(pages)!==JSON.stringify(await inspect(id,revision)))return "Page changed";
   const latest=await api.tabs.get(id);
   if(reason(latest,await settings())||latest.url!==tab.url||activated.has(id)||navigating.has(id))return "Activity detected";
   if(top.position){
     await store.set({["position:"+id]:top.position});
     if(activated.has(id)||navigating.has(id))return "Activity detected";
   }
   if(!current(revision))return "Settings changed";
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
