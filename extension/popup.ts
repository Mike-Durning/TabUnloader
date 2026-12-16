by("dashboard").onclick=()=>openDashboard();
let version=0;
async function renderPopup(){
 const current=++version;
 const site=by("site") as HTMLButtonElement;
 by("actions").hidden=true;
 document.querySelector("textarea")!.value="";
 site.disabled=true;
 site.textContent="Site unavailable";
 if(!enabled.checked){
   by("state").textContent="Tab monitoring and recovery are paused.";
   return;
 }
 const [tab]=await browser.tabs.query({active:true,currentWindow:true});
 if(current!==version)return;
 const id=tab.id;
 const host=hostname(tab.url);
 site.textContent=host?"Rules for "+host:"Site unavailable";
 site.disabled=!host;
 site.onclick=()=>openDashboard(host);

 const key="draft:"+id;
 const data=(await browser.storage.session.get(key))[key];
 if(current!==version)return;
 const state=document.querySelector("#state")!;
 if(!data){
   state.textContent=tab.pinned&&protect.checked?"Pinned tab protected.":"Selected tabs stay loaded.";
   return;
 }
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
 by("forget").onclick=clear;
 by("restore").onclick=async()=>{
   const current=await browser.tabs.get(id);
   if(current.active && current.url===data.url && await browser.tabs.sendMessage(id,{...data,kind:"restore"},{frameId:0}).catch(()=>false)) {
     state.textContent="Draft restored. Check the fields, then forget the saved copy.";
   } else state.textContent="Could not safely restore. Open the original page or copy the saved text below.";
 };
}
enabled.addEventListener("synced",renderPopup);
if(!enabled.disabled)void renderPopup();
