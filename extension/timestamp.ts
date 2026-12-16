// Preserve the raw encoding and order of playlist, tracking and other page parameters.
function watchTimestamp(href:string,video:string,seconds:number):string {
 const url=new URL(href);
 if(!["youtube.com","www.youtube.com","m.youtube.com"].includes(url.hostname)||
    url.pathname!=="/watch"||!video||url.searchParams.get("v")!==video||
    !Number.isFinite(seconds)||seconds<0)return href;
 const unrelated=(part:string)=>part.split("&").filter(item=>{
   const key=new URLSearchParams(item).keys().next().value;
   return item && !["t","start","time_continue"].includes(key);
 });
 const params=unrelated(url.search.slice(1));
 const whole=Math.floor(seconds);
 if(whole>0)params.push("t="+whole+"s");
 url.search=params.join("&");
 if(url.hash)url.hash=unrelated(url.hash.slice(1)).join("&");
 return url.href;
}
