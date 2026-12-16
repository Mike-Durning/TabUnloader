const by=(id:string)=>document.getElementById(id)!;
const minutes=by("minutes") as HTMLInputElement;
const protect=by("protect") as HTMLInputElement;
let clearNotice:number;
const notice=(text:string)=>{by("notice").textContent=text;clearTimeout(clearNotice);clearNotice=window.setTimeout(()=>by("notice").textContent="",3500)};
async function sync(){
 const c=await settings();
 if(document.activeElement!==minutes)minutes.value=String(c.minutes);
 protect.checked=c.protect;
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
