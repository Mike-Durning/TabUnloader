// Exercise our dashboard in the dedicated fixture build.
void (async()=>{
 const pause=()=>new Promise(resolve=>setTimeout(resolve,450));
 await pause();
 const tabs=await browser.tabs.query({});
 if(tabs.filter(t=>t.url?.startsWith("http://127.0.0.1:18362/")).length!==4)return;
 const status=[];
 const id=browser.runtime.id;
 const item=(v:string)=>({version:v,update_link:"https://github.com/Mike-Durning/TabUnloader/releases/download/v"+v+"/TabUnloader-"+v+".xpi",update_hash:"sha256:"+"a".repeat(64)});
 const feed={addons:{[id]:{updates:[item("0.10.0"),item("0.9.9")]}}};
 let bad=false;
 try{latestRelease({},id)}catch{bad=true}
 status.push("updates="+(bad && latestRelease(feed,id).version==="0.10.0" && compareVersion("0.4.0","0.4.0")===0));
 status.push("rows="+by("tabs").childElementCount);
 enabled.click();
 await pause();
 const off=!(await settings()).enabled && !(await browser.alarms.get("tab-unloader")) &&
   !(await browser.storage.session.get("clocks")).clocks;
 const draft=tabs.find(t=>t.url==="http://127.0.0.1:18362/draft");
 const ready=()=>browser.tabs.sendMessage(draft.id,{kind:"ready"},{frameId:0}).catch(()=>null);
 status.push("detached="+(!await ready() && !(await browser.scripting.getRegisteredContentScripts()).length &&
   by("tabs").textContent.includes("Paused")));
 const restart=Date.now();
 enabled.click();
 await pause();
 const clocks=(await browser.storage.session.get("clocks")).clocks||{};
 status.push("switch="+(off && !!await ready() && (await settings()).enabled && !!await browser.alarms.get("tab-unloader") &&
   Object.values(clocks).length>0 && Object.values(clocks).every((c:any)=>c.since>=restart)));
 if(!protect.checked)protect.click();
 await pause();
 status.push("pin="+(await settings()).protect);
 const name="127.0.0.1";
 for(const value of [-1,1]){
    edit(name,value);
    (by("editor") as HTMLFormElement).requestSubmit();
    await pause();
    status.push("site="+rule(await settings(),name));
 }
 await browser.storage.session.set({dashboardTest:status.join("/")});
})();
