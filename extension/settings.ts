const by=(id:string)=>document.getElementById(id)!;
const enabled=by("enabled") as HTMLInputElement;
enabled.onchange=async()=>{
 const value=enabled.checked;
 enabled.disabled=true;
 try{
   await browser.storage.local.set({enabled:value});
   notice(value?"Automatic unloading enabled. Timers restarted.":"Tab monitoring and recovery paused.");
 }catch{
   notice("Could not save automatic unloading.");
 }finally{await sync()}
};
const minutes=by("minutes") as HTMLInputElement;
const protect=by("protect") as HTMLInputElement;
let clearNotice:number;
const notice=(text:string)=>{by("notice").textContent=text;clearTimeout(clearNotice);clearNotice=window.setTimeout(()=>by("notice").textContent="",3500)};
async function sync(){
 const c=await settings();
 if(document.activeElement!==minutes)minutes.value=String(c.minutes);
 protect.checked=c.protect;
 const favicon=document.querySelector<HTMLLinkElement>('link[rel="icon"]');
 if(favicon)favicon.href=c.enabled?"moon.svg":"paused.svg";
 enabled.checked=c.enabled;
 enabled.disabled=false;
 enabled.dispatchEvent(new Event("synced"));
}
void sync();
browser.storage.local.onChanged.addListener(sync);
minutes.onchange=async()=>{
 if(!minutes.reportValidity())return;
 await browser.storage.local.set({minutes:minutes.valueAsNumber});
 notice("Default timer saved.");
};
protect.onchange=async()=>{
 await browser.storage.local.set({protect:protect.checked});
 notice(protect.checked?"Pinned tabs protected.":"Pinned tabs use normal timers.");
};
