// Listen once per frame. Send only state transitions, never timeupdate events.
(() => {
 const scope = globalThis as any;
 const lifetime=scope.__tabUnloader as AbortController;
 if(!lifetime||scope.__tabMedia===lifetime)return;
 scope.__tabMedia=lifetime;
 const {signal}=lifetime;
 signal.addEventListener("abort",()=>{delete scope.__tabMedia},{once:true});
 const send=(kind:string,extra={})=>browser.runtime.sendMessage({kind,...extra}).catch(()=>undefined);
 const wake=()=>{if(document.hidden)void send("protectionChanged");};
 if(window!==top)window.addEventListener("load",wake,{once:true,signal});
 for(const event of ["pause","ended","emptied","leavepictureinpicture","seeked","loadedmetadata","reset","submit","change"])
   document.addEventListener(event,wake,{capture:true,signal});
 if(window!==top || !["www.youtube.com","youtube.com","m.youtube.com"].includes(location.hostname)) return;
 const id=()=>location.pathname==="/watch" ? new URL(location.href).searchParams.get("v") : null;
 const player=()=>document.querySelector("#movie_player");
 const main=()=>player()?.querySelector<HTMLVideoElement>("video.html5-main-video");
 const ad=()=>player()?.matches(".ad-showing,.ad-interrupting");
 const live=()=>player()?.classList.contains("ytp-live") || player()?.querySelector(".ytp-live-badge-is-live");
 scope.__tabPosition=()=>{
   const video=id(), v=main();
   if(!video)return null;
   if(ad())return "YouTube ad";
   if(live())return "YouTube live stream";
   // A missing player or unknown duration is not playback. Keep a known seek target.
   if(!v || !Number.isFinite(v.currentTime) || (v.readyState===0 && v.currentTime===0))return null;
   if(!v.paused && !v.ended && v.readyState>=1)return "Video playing";
   return {video,seconds:v.currentTime,finished:v.ended};
 };
 const video=id();
 if(!video)return;
 const recovery=new AbortController();
 const stop=()=>recovery.abort();
 signal.addEventListener("abort",stop,{once:true});
 const options={capture:true,signal:recovery.signal};
 for(const name of ["pointerdown","keydown","wheel","touchstart","pagehide"])
   window.addEventListener(name,stop,options);
 let target:number|undefined;
 let seeking:HTMLVideoElement|undefined;
 function resume(){
   if(recovery.signal.aborted)return;
   if(id()!==video){stop();return}
   const v=main();
   if(target===undefined||!v||ad()||live()||document.readyState!=="complete"||
      v.readyState<1||!Number.isFinite(v.duration)||v.seeking)return;
   if(target>=v.duration||seeking&&seeking!==v){stop();return}
   if(Math.abs(v.currentTime-target)>0.25){
     if(seeking){stop();return}
     seeking=v;
     v.currentTime=target;
     return;
   }
   stop();
   const before=location.href;
   const after=watchTimestamp(before,video!,target);
   if(before!==after){
     try{
       history.replaceState(history.state,"",after);
       if(location.href===after)void send("timestampChanged",{video,before,after});
     }catch{console.warn("Tab Unloader could not update the video URL.")}
   }
   void send("positionApplied",{video});
 }
 window.addEventListener("load",resume,options);
 for(const name of ["loadedmetadata","durationchange","canplay","playing","seeked","yt-navigate-finish"])
   document.addEventListener(name,resume,options);
 void send("positionRequest",{video}).then(position=>{
   if(!position||position.video!==video||!Number.isFinite(position.seconds)){stop();return}
   target=position.seconds;
   resume();
 });
})();
