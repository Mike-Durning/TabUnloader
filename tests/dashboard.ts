// Exercise our dashboard in the dedicated fixture build.
void (async()=>{
 const pause=()=>new Promise(resolve=>setTimeout(resolve,450));
 await pause();
 const tabs=await browser.tabs.query({});
 if(tabs.filter(t=>t.url?.startsWith("http://127.0.0.1:18362/")).length!==4)return;
 const status=[];
 status.push("rows="+by("tabs").childElementCount);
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
