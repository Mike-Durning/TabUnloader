// For the disposable localhost fixture profile only. No page text is reported.
browser.runtime.onInstalled.addListener(async()=>{
 const tabs=await browser.tabs.query({});
 if(tabs.length!==4||tabs.some(t=>!t.url.startsWith("http://127.0.0.1:18362/")))return;
 await browser.storage.local.set({minutes:5,protect:false});
 await browser.tabs.update(tabs.find(t=>t.url.endsWith("/plain")).id,{pinned:true});
 await openDashboard();
 const hold=tabs.find(t=>t.url.endsWith("/active"));
 await store.set({["draft:"+hold.id]:{draft:[],pending:false}});
 browser.alarms.create("releaseFixture",{when:Date.now()+66000});
 browser.alarms.create("fixture",{when:Date.now()+72000});
});
browser.alarms.onAlarm.addListener(async alarm=>{
 if(alarm.name==="releaseFixture"){
   const t=(await browser.tabs.query({})).find(t=>t.url==="http://127.0.0.1:18362/active");
   if(!t)return;
   const clock=(await read("clocks"))?.[t.id];
   await store.set({parked:clock?.waiting===true && !await browser.alarms.get("tab-unloader")});
   await store.remove("draft:"+t.id);
   signal(t.id);
   return;
 }
 if(alarm.name!=="fixture")return;
 const tabs=await browser.tabs.query({});
 const result:string[]=[await read("dashboardTest")||"missing","parked="+await read("parked")];
 for(const name of ["draft","protected","plain","active"]){
   const t=tabs.find(t=>t.url==="http://127.0.0.1:18362/"+name);
   if(!t)continue;
   const clock=(await read("clocks"))?.[t.id];
   const saved=!!await read("draft:"+t.id);
   result.push(name+"="+(t.discarded?"unloaded":clock?.why||"awake")+(saved?"-saved":""));
 }
 await browser.tabs.create({url:"http://127.0.0.1:18362/result?"+encodeURIComponent(result.join(","))});
});
