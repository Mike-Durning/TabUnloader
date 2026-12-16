browser.runtime.onInstalled.addListener((details:any)=>{
 if(details.reason==="install")void openDashboard();
 browser.menus.create({id:"root",contexts:["tab"],title:"Tab Unloader"});
 for(const [id,title] of Object.entries({keep:"Never unload this site",fast:"Unload after 1 minute",default:"Use default timer",custom:"Set site timer…",dashboard:"Open dashboard"}))
   browser.menus.create({id,parentId:"root",contexts:["tab"],title});
});
browser.menus.onClicked.addListener((info:any,t:any)=>{
 const host=hostname(t?.url), action=info.menuItemId;
 if(action==="dashboard"||action==="custom")return openDashboard(action==="custom"?host:"");
 if(host)enqueue(()=>setRule(host,action==="keep"?-1:action==="fast"?1:0));
});
