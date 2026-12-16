// Firefox installs background updates. This button only reads release metadata.
type Release = {version:string,update_link:string,update_hash:string,applications?:{gecko?:{strict_min_version?:string}}};
function compareVersion(a:string,b:string){
 const parts=(value:string)=>{
   if(!/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(value))throw Error("Invalid version");
   return value.split(".").map(Number);
 };
 const x=parts(a),y=parts(b);
 return x[0]-y[0]||x[1]-y[1]||x[2]-y[2];
}
function latestRelease(feed:any,id:string):Release{
 const rows:Release[]=feed?.addons?.[id]?.updates;
 if(!Array.isArray(rows)||!rows.length)throw Error("No releases");
 for(const r of rows){
   const v=r.version;
   compareVersion(v,v);
   if(r.update_link!=="https://github.com/Mike-Durning/TabUnloader/releases/download/v"+v+"/TabUnloader-"+v+".xpi"||
     !/^sha256:[0-9a-f]{64}$/.test(r.update_hash))throw Error("Invalid release metadata");
 }
 return rows.reduce((best,r)=>compareVersion(r.version,best.version)>0?r:best);
}
(()=>{
 const manifest=browser.runtime.getManifest();
 const installed=manifest.version;
 const button=document.getElementById("check-update") as HTMLButtonElement;
 const status=document.getElementById("update-status")!;
 const link=document.getElementById("latest-release") as HTMLAnchorElement;
 document.getElementById("installed-version")!.textContent="v"+installed;
 button.onclick=async()=>{
   button.disabled=true;
   link.hidden=true;
   status.textContent="Checking GitHub…";
   try{
     const response=await fetch(manifest.browser_specific_settings.gecko.update_url,{
       cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(15000)
     });
     if(!response.ok)throw Error("Release unavailable");
     const latest=latestRelease(await response.json(),browser.runtime.id);
     const delta=compareVersion(latest.version,installed);
     if(delta>0){
       const minimum=latest.applications?.gecko?.strict_min_version;
       status.textContent="Version "+latest.version+" available. "+
         (minimum?"Requires Firefox "+minimum+" or newer. ":"")+
         "Firefox handles installation when automatic updates are enabled.";
       link.href="https://github.com/Mike-Durning/TabUnloader/releases/tag/v"+latest.version;
       link.hidden=false;
     }else{
       status.textContent=delta===0?"Up to date · v"+installed:"Installed version is newer than the published release.";
     }
   }catch{
     status.textContent="Couldn’t verify the latest GitHub release. Try again later.";
   }finally{button.disabled=false}
 };
})();
