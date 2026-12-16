type Settings={enabled:boolean,minutes:number,protect:boolean,sites:Record<string,number>,measure:boolean};
function hostname(url:string):string{
 try{const u=new URL(url); return /^https?:$/.test(u.protocol)?u.hostname:""}catch{return ""}
}
// Build-time capability switch. Keep saved preferences intact for later trials.
const ramAvailable=browser.runtime.getManifest().permissions.includes("nativeMessaging");
async function settings():Promise<Settings>{
 const config=await browser.storage.local.get({enabled:true,minutes:1,protect:false,sites:{},measure:null});
 if(!ramAvailable)config.measure=false;
 else if(config.measure===null)config.measure=(await browser.runtime.getPlatformInfo()).os==="win";
 return config;
}
function rule(config:Settings,host:string){
 return Object.hasOwn(config.sites,host)?config.sites[host]:0;
}
async function setRule(host:string,value:number){
 if(!host||!Number.isInteger(value)||value< -1||value>1440)throw Error("Invalid rule");
 const sites=new Map(Object.entries((await settings()).sites));
 if(value===0)sites.delete(host);else sites.set(host,value);
 await browser.storage.local.set({sites:Object.fromEntries(sites)});
}
function ruleName(value:number){
 return value===-1?"Never unload":value===0?"Use default":value===1?"Fast · 1 min":value+" min";
}
function openDashboard(host=""){
 return browser.tabs.create({url:browser.runtime.getURL("dashboard.html")+"#"+encodeURIComponent(host)});
}
function reason(t:any,c:Settings):string{
 if(t.discarded)return "Unloaded";
 if(!c.enabled)return "Disabled";
 if(t.active)return "Selected";
 if(t.incognito||!hostname(t.url))return "Restricted";
 if(t.pinned&&c.protect)return "Pinned";
 if(rule(c,hostname(t.url))===-1)return "Always loaded";
 if(t.audible)return "Playing audio";
 if(t.status!=="complete")return "Loading";
 if(Object.values(t.sharingState||{}).some(Boolean))return "Sharing";
 return "";
}
