const field=(id:string)=>by(id) as HTMLInputElement;
const hostBox=field("host"),mode=field("mode"),custom=field("custom"),meter=field("measure");
function edit(host:string,value:number){
 hostBox.value=host;
 mode.value=value>1?"custom":String(value);
 custom.disabled=custom.hidden=value<=1;
 if(value>1)custom.value=String(value);
 hostBox.focus();
}
mode.onchange=()=>{custom.disabled=custom.hidden=mode.value!=="custom"};
by("editor").onsubmit=async event=>{
 event.preventDefault();
 const input=hostBox.value.trim();
 const host=hostname(input.includes("://")?input:"https://"+input);
 if(!host||input.includes("*"))return notice("Enter an exact hostname.");
 await setRule(host,custom.disabled?Number(mode.value):custom.valueAsNumber);
 hostBox.value="";notice("Updated "+host);
};
document.body.classList.toggle("no-memory",!ramAvailable);
meter.disabled=!ramAvailable;
meter.onchange=async()=>{
 if(!ramAvailable)return;
 if(meter.checked){
   const n=await browser.runtime.sendNativeMessage("local.tab_unloader","sample").catch(()=>null);
   if(!Number.isSafeInteger(n)||n<=0){
     meter.checked=false;
     await browser.storage.local.set({measure:false});
     notice("No RAM sample available. Check Windows helper registration.");
     return;
   }
 }
 await browser.storage.local.set({measure:meter.checked});
};
function row(target:string,items:string[]){
 const tr=document.createElement("tr");
 for(const text of items){const cell=tr.insertCell();cell.textContent=cell.title=text}
 by(target).append(tr);
}
function mib(n:number|null|undefined){
 return n==null?"—":(n/1048576).toLocaleString(undefined,{maximumFractionDigits:1})+" MiB";
}
function drop(e:any){return e?.after==null?"—":mib(e.before-e.after)}
let revision=0;
let visibleTabs:Map<number,any>|undefined;
function tabChanged(id:number,_change:any,t:any){
 visibleTabs?.set(id,t);
 refresh();
}
function tabAdded(t:any){tabChanged(t.id,{},t)}
function tabRemoved(id:number){visibleTabs?.delete(id);refresh()}
function selected({tabId,previousTabId}:any){
 for(const id of [previousTabId,tabId]){
   const t=visibleTabs?.get(id);
   if(t)t.active=id===tabId;
 }
 refresh();
}
function watchTabs(on:boolean){
 for(const [event,listener] of [[browser.tabs.onUpdated,tabChanged],[browser.tabs.onCreated,tabAdded],
   [browser.tabs.onRemoved,tabRemoved],[browser.tabs.onActivated,selected]]){
   if(!on)event.removeListener(listener);
   else if(!event.hasListener(listener))event.addListener(listener);
 }
 if(!on)visibleTabs=undefined;
}
async function render(){
 const current=++revision;
 const config=await settings();
 if(current!==revision)return;
 watchTabs(config.enabled&&!document.hidden);
 if(config.enabled&&!document.hidden&&!visibleTabs){
   const initial=await browser.tabs.query({});
   if(current!==revision)return;
   visibleTabs=new Map(initial.map((t:any)=>[t.id,t]));
 }
 const tabs=Array.from(visibleTabs?.values()||[]);
 const data=await browser.storage.session.get(["clocks","total","events"]);
 if(current!==revision)return;
 meter.checked=config.measure;
 by("hostStatus").textContent=config.measure?"Firefox-wide estimate about 1 second after unloading. Missing samples or an unavailable Windows helper appear as —.":"Optional. Requires the local Windows helper.";
 const {events=[],total={count:0,measured:0,bytes:0},clocks={}}=data;
 const all=tabs.filter((t:any)=>!t.incognito);
 by("open").textContent=String(all.length);
 by("asleep").textContent=String(all.filter((t:any)=>t.discarded).length);
 by("count").textContent=String(total.count);
 by("delta").textContent=total.measured?mib(total.bytes):"—";
 by("coverage").textContent=!ramAvailable?"Latest 100 automatic unloads this session.":total.measured+" of "+total.count+" automatic unloads measured. Showing the latest 100 events at most.";
 for(const name of ["tabs","events","rules"])by(name).replaceChildren();
 for(const [host,value] of Object.entries(config.sites)){
   const line=document.createElement("div");line.className="rule";
   const button=document.createElement("button");button.className="link";button.textContent="Edit";
   button.onclick=()=>edit(host,value);
   line.append(host+" · "+ruleName(value),button);by("rules").append(line);
 }
 if(!config.enabled){
   by("open").textContent=by("asleep").textContent="—";
   row("tabs",["Tab monitoring is off.","Paused","—","—","—"]);
 }
 for(const t of all){
   const h=hostname(t.url),title="W"+t.windowId+" · "+(t.pinned?"Pinned · ":"")+(t.title||h||"Untitled");
   if(!(title+" "+h).toLowerCase().includes(field("filter").value.toLowerCase()))continue;
   const c=clocks[t.id],r=rule(config,h);
   const next=config.enabled&&c&&!t.active&&!t.discarded?c.waiting?"Awaiting event":new Date(c.since+c.limit).toLocaleTimeString():"—";
   row("tabs",[title,reason(t,config)||c?.why||"Idle",h?(r?ruleName(r):config.minutes+" min"):"—",next,drop(events.find((e:any)=>e.id===t.id&&e.host===h))]);
 }
 for(const e of events)row("events",[e.host,new Date(e.time).toLocaleTimeString(),mib(e.before),mib(e.after),drop(e)]);
 if(!events.length)row("events",["No automatic unloads yet.","","","",""]);
}
by("refresh").onclick=()=>{visibleTabs=undefined;void render()};
field("filter").oninput=render;
let refreshTimer:number;
function refresh(){
 if(document.hidden)return;
 clearTimeout(refreshTimer);refreshTimer=window.setTimeout(render,120);
}
browser.storage.onChanged.addListener(refresh);
function resetView(){
 clearTimeout(refreshTimer);
 revision++;
 watchTabs(false);
 if(!document.hidden)void render();
}
browser.storage.local.onChanged.addListener((changes:any)=>{if(changes.enabled)resetView()});
document.addEventListener("visibilitychange",resetView);
void render();
if(location.hash)void settings().then(c=>{
 const host=decodeURIComponent(location.hash.slice(1));edit(host,rule(c,host));
});
