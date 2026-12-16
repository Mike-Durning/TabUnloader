// The serialized background queue owns the clock cache. Session storage survives event-page suspension.
let clocks:Clocks={};
let scheduled:number|undefined;
async function clearSchedule(){
 clocks={};
 scheduled=undefined;
 await api.alarms.clear(alarm);
 await store.remove("clocks");
}
async function commitSchedule(revision:number){
 if(!current(revision))return;
 let nearest=Infinity;
 for(const c of Object.values(clocks))if(!c.waiting)nearest=Math.min(nearest,c.since+c.limit);
 await store.set({clocks});
 if(!current(revision)||scheduled===nearest)return;
 if(Number.isFinite(nearest))api.alarms.create(alarm,{when:Math.max(nearest,Date.now()+100)});
 else await api.alarms.clear(alarm);
 scheduled=nearest;
}
async function updateClock(t:any,config:Settings,revision:number,reset=false,due=false,wake=false){
 const p=await policy;
 if(!current(revision))return;
 const id=t.id,host=hostname(t.url);
 const limit=p.timeout(config.minutes,rule(config,host),+t.pinned,+config.protect);
 if(limit<0||!host||t.discarded||t.incognito||navigating.has(id)||!p.can_time(+(t.status==="complete"),+t.active)){
   delete clocks[id];
   return;
 }
 const c=(!reset&&clocks[id])||{since:Date.now(),waiting:false,limit};
 if(c.limit!==limit){c.limit=limit;c.waiting=false;c.why=""}
 clocks[id]=c;
 if((due||wake)&&p.next_wait(age(c),limit,+c.waiting,+wake)===0){
   try{c.why=await attempt(id,c,p,config,revision)}
   catch(error){c.why=error instanceof InspectionBlocked?error.message:"Unload check failed"}
   c.waiting=true;
 }
}
async function refreshTabs(ids:number[],revision:number,reset=false,due=false,wake=false){
 if(!ids.length||!current(revision))return;
 let changed=false;
 const config=await settings();
 for(const id of ids){
   if(!config.enabled||!current(revision))return;
   const before=clocks[id];
   const tab=await api.tabs.get(id).catch(()=>null);
   if(tab)await updateClock(tab,config,revision,reset,due,wake);
   else delete clocks[id];
   if(before||clocks[id])changed=true;
 }
 if(changed||due)await commitSchedule(revision);
}
function signal(id:number){
 runActive(async revision=>{
   if(clocks[id]?.waiting)await refreshTabs([id],revision,false,false,true);
 });
}
function onDeadline(a:any){
 if(a.name!==alarm)return;
 runActive(async revision=>{
   scheduled=undefined;
   const due=Object.keys(clocks).map(Number).filter(id=>{
     const c=clocks[id];
     return !c.waiting&&age(c)>=c.limit;
   });
   if(due.length)await refreshTabs(due,revision,false,true);
   else await commitSchedule(revision);
 });
}
function onActivation({tabId,previousTabId}:any){
 activated.add(tabId);
 runActive(async revision=>{
   try{
     await refreshTabs([tabId,previousTabId].filter(Number.isInteger),revision,true);
     if(current(revision))await recover(tabId);
   }finally{activated.delete(tabId)}
 });
}
function onRemoval(id:number){
 runActive(async revision=>{
   activated.delete(id);navigating.delete(id);
   await store.remove(["draft:"+id,"position:"+id]);
   if(clocks[id]){delete clocks[id];await commitSchedule(revision)}
 });
}
function onCreation(t:any){
 runActive(revision=>refreshTabs([t.id],revision,true));
}
function onUpdate(id:number,change:any,t:any){
 if(change.status==="loading")navigating.add(id);
 if(change.status||change.url||"pinned" in change||"discarded" in change){
   runActive(async revision=>{
     try{await refreshTabs([id],revision,change.status!=="complete"||!!change.url)}
     finally{if(change.status==="loading")navigating.delete(id)}
     if(!current(revision))return;
     if(change.url){
       const pos=await read("position:"+id);
       if(pos){
         const url=new URL(change.url);
         if(!["youtube.com","www.youtube.com","m.youtube.com"].includes(url.hostname) ||
           url.pathname!=="/watch" || url.searchParams.get("v")!==pos.video)await store.remove("position:"+id);
       }
     }
     if(change.status==="complete"&&t.active&&current(revision))await recover(id);
   });
 }
 if(change.audible===false||"sharingState" in change)signal(id);
}
