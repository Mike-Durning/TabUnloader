// For the disposable localhost fixture profile only. No page text is reported.
browser.runtime.onInstalled.addListener(async()=>{
 await new Promise(resolve=>setTimeout(resolve,250));
 const tabs=(await browser.tabs.query({})).filter(t=>t.url?.startsWith("http://127.0.0.1:18362/"));
 if(tabs.length!==4 || !["draft","protected","plain","active"].every(name=>tabs.some(t=>t.url==="http://127.0.0.1:18362/"+name)))return;
 await browser.storage.local.remove(["minutes","protect"]);
 await browser.tabs.update(tabs.find(t=>t.url.endsWith("/plain")).id,{pinned:true});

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
 const watch="https://www.youtube.com/watch?v=abc&list=PL%2B1&index=3";
 const checks=[
   watchTimestamp(watch+"&t=2&t=6s#t=45","abc",503.625)===watch+"&t=503s",
   watchTimestamp(watch+"&start=125&t=3s","abc",0)===watch,
   watchTimestamp(watch+"#t=9","other",32)===watch+"#t=9",
   watchTimestamp(watch+"#intro","abc",503)===watch+"&t=503s#intro",
   watchTimestamp(watch+"&t=2s","abc",(await policy).resume_at(503,1))===watch
 ];
 const result:string[]=["timestamps="+checks.every(Boolean),await read("dashboardTest")||"missing","parked="+await read("parked")];
 for(const name of ["draft","protected","plain","active"]){
   const t=tabs.find(t=>t.url==="http://127.0.0.1:18362/"+name);
   if(!t)continue;
   const clock=(await read("clocks"))?.[t.id];
   const saved=!!await read("draft:"+t.id);
   result.push(name+"="+(t.discarded?"unloaded":clock?.why||"awake")+(saved?"-saved":""));
 }
 await browser.tabs.create({url:"http://127.0.0.1:18362/result?"+encodeURIComponent(result.join(","))});
});
