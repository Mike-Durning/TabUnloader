(async()=>{
 const [tab]=await browser.tabs.query({active:true,currentWindow:true});
 const id=tab.id;
 const host=hostname(tab.url);
 const site=by("site") as HTMLButtonElement;
 site.textContent=host?"Rules for "+host:"Site unavailable";
 site.disabled=!host;
 site.onclick=()=>openDashboard(host);
 by("dashboard").onclick=()=>openDashboard();
 const key="draft:"+id;
 const data=(await browser.storage.session.get(key))[key];
 const state=document.querySelector("#state")!;
 const update=()=>state.textContent=!enabled.checked?"Automatic unloading is off in all windows.":tab.pinned&&protect.checked?"Pinned tab protected.":"Selected tabs stay loaded.";
 if(!data){update();enabled.addEventListener("synced",update)}
 if(!data)return;
 state.textContent="A saved draft is available. Restore it only on the original page.";
 document.querySelector<HTMLElement>("#actions")!.hidden=false;
 document.querySelector("textarea")!.value=data.draft.map((d:any)=>d.value).join("\n\n");
 const clear=async()=>{
   await browser.storage.session.remove(key);
   await browser.runtime.sendMessage({kind:"draftForgotten",id}).catch(()=>undefined);
   await browser.action.setBadgeText({tabId:id,text:""});
   await browser.action.setTitle({tabId:id,title:"Tab Unloader"});
   window.close();
 };
 document.querySelector("#forget")!.addEventListener("click",clear);
 document.querySelector("#restore")!.addEventListener("click",async()=>{
   const current=await browser.tabs.get(id);
   if(current.active && current.url===data.url && await browser.tabs.sendMessage(id,{...data,kind:"restore"},{frameId:0}).catch(()=>false)) {
     state.textContent="Draft restored. Check the fields, then forget the saved copy.";
   } else state.textContent="Could not safely restore. Open the original page or copy the saved text below.";
 });
})();
