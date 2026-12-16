// Frame-local edit history never contains typed values.
(() => {
 const scope = globalThis as any;
 if (scope.__tabUnloader) return;
 scope.__tabUnloader = true;
 type Field = HTMLInputElement | HTMLTextAreaElement;
 const sawInitialLoad = document.readyState==="loading";
 const edited = new Set<Element>();
 const nonce = crypto.getRandomValues(new Uint32Array(4)).join("-");
 let revision = 0;
 let uncertain = false;
 // Classify site-managed controls by behavior, regardless of the hostname.
 const userEdited=new WeakSet<Field>();
 const challenge=(el:Field)=>["g-recaptcha-response","h-captcha-response","cf-turnstile-response"].includes(el.name);
 function backgroundField(el:Element) {
   if(!(el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement))return false;
   if(el instanceof HTMLInputElement && !["hidden","text","search","url","email","tel"].includes(el.type))return false;
   if(!el.value && !el.defaultValue)return true;
   if(userEdited.has(el))return false;
   return challenge(el) || el.hidden || el.readOnly || el.matches(":disabled") || !el.getClientRects().length;
 }
 // Late injection sees preferences already applied without an observed edit.
 const isAppearance=(el:HTMLInputElement)=>el.type==="radio" && (
   (el.name.startsWith("skin-client-pref-") && /(^|\.)wikipedia\.org$/.test(location.hostname)) ||
   (el.name==="site-theme-preference" && ["developers.openai.com","learn.chatgpt.com"].includes(location.hostname))
 );
 const note = (event: Event) => {
   const el = event.composedPath()[0];
   if(event.isTrusted && (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement))userEdited.add(el);
   if(!event.isTrusted && el instanceof Element && backgroundField(el))return;
   const preference=el instanceof HTMLInputElement && isAppearance(el);
   // Sites dispatch synthetic changes to initialize appearance and player controls.
   if(!event.isTrusted && el instanceof HTMLInputElement && (sawInitialLoad || preference) &&
      ["radio","checkbox","range","color"].includes(el.type))return;
   if (!(el instanceof Element)) { uncertain = true; return; }
   if(edited.size>=32 && !edited.has(el)){uncertain=true;return;}
   edited.add(el);
   revision++;
 };
 for (const name of ["input","change"]) document.addEventListener(name,note,true);
 document.addEventListener("reset", () => { if (edited.size) uncertain = true; },true);
 const fields = () => Array.from(document.querySelectorAll<Field>("input,textarea"));
 function eligible(el:Field) {
   if (challenge(el)) return false;
   if (!(el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement && el.type==="text")) return false;
   if (el.hidden || !el.getClientRects().length || el.disabled || el.readOnly || el.matches(":disabled") || !el.isConnected) return false;
   if (el.closest('[autocomplete="off" i]') || el.autocomplete && el.autocomplete!=="on") return false;
   const label = [el.id, el.name, el.placeholder,el.getAttribute("aria-label"),
     ...Array.from(el.labels||[],l=>l.textContent)].join(" ");
   return !/pass|secret|token|otp|code|credit|card|cvc|cvv|iban|bank|account|routing|ssn|social.security|pin\b|auth|key\b/i.test(label);
 }
 function key(el: Field) {
   return JSON.stringify([el.tagName,el.type,el.id,el.name,el.form?.id,el.form?.getAttribute("action")]);
 }
 function inspect() {
   const position=scope.__tabPosition?.() ?? null;
   const base = {nonce,revision,url:location.href,position};
   const block=(why:string)=>({...base,blocked:true,why});
   if (uncertain)return block("Unverified form edits");
   if (document.readyState!=="complete")return block("Page still loading");
   if (document.pictureInPictureElement)return block("Picture-in-picture");
   const playing=[...document.querySelectorAll<HTMLMediaElement>("video,audio")]
     .find(m=>!m.paused&&!m.ended&&m.readyState>=1);
   if(playing)return block(playing.tagName==="VIDEO"?"Video playing":"Audio playing");
   if(typeof position==="string")return block(position);
   const all = fields();
   const changes = new Set(edited);
   for (const el of all) {
     if(backgroundField(el)){
       changes.delete(el);
       continue;
     }
     if (el instanceof HTMLInputElement && ["hidden","submit","reset","image","button","range","color"].includes(el.type)) continue;
     if (el instanceof HTMLInputElement && ["checkbox","radio"].includes(el.type)) {
       // During late injection preserve potential edits made before our listeners.
       if (!sawInitialLoad && !isAppearance(el) && el.checked!==el.defaultChecked) changes.add(el);
     } else if (el.value!==el.defaultValue) changes.add(el);
   }
   if (!changes.size) return base;
   if (window!==top || changes.size>32 || document.querySelector('input[type=password],input[autocomplete^="cc-"]'))
     return block(window!==top?"Edited embedded form":"Protected form");
   const draft = [];
   let size=0;
   for (const item of changes) {
     const el = item as Field;
     if(!item.isConnected)return block("Edited field removed");
     if(item instanceof HTMLElement && item.isContentEditable)return block("Rich text edit");
     if(!all.includes(el))return block("Custom control edit");
     if(!eligible(el)){
       if(el instanceof HTMLInputElement)return block("Unsupported "+el.type+" input");
       if(el.hidden || !el.getClientRects().length)return block("Hidden textarea changed");
       if(el.readOnly || el.matches(":disabled"))return block("Read-only textarea changed");
       return block(userEdited.has(el)?"Unsaved textarea edit":"Textarea value changed");
     }
     if(el.defaultValue!=="")return block("Pre-filled field edit");
     if(!(el.name || el.id) || all.filter(f=>key(f)===key(el)).length!==1)return block("Unidentified field edit");
     size+=el.value.length;
     if(size>32768 || /(?:\d[ -]?){13,19}|\b\d{3}-\d{2}-\d{4}\b/.test(el.value)) return block("Sensitive or large draft");
     if(el.value) draft.push({key:key(el),value:el.value});
   }
   return draft.length ? {...base,draft} : base;
 }
 async function restore(msg:any) {
   if (msg.automatic && (revision!==0 || uncertain || document.hidden || document.querySelector('input[type=password],input[autocomplete^="cc-"]'))) return false;
   if (location.href!==msg.url || window!==top || !document.hasFocus() && document.hidden) return false;
   const all=fields();
   const targets=msg.draft.map((entry:any)=>{
     const matches=all.filter(el=>key(el)===entry.key);
     return matches.length===1 ? matches[0] : null;
   });
   if(targets.some((el:Field|null,i:number)=>!el || !eligible(el) || el.value && el.value!==msg.draft[i].value)) return false;
   for (const [i,el] of targets.entries()) {
     if(!el.isConnected || el.value && el.value!==msg.draft[i].value) return false;
     el.value=msg.draft[i].value;
     if(el.value!==msg.draft[i].value)return false;
     el.dispatchEvent(new Event("input",{bubbles:true}));
   }
   await new Promise(resolve=>setTimeout(resolve,150));
   return targets.every((el:Field,i:number)=>el.isConnected && el.value===msg.draft[i].value);
 }
 browser.runtime.onMessage.addListener((msg:any,sender:any)=>{
   if(sender.id!==browser.runtime.id) return;
   if(msg.kind==="ready") return Promise.resolve(nonce);
   if(msg.kind==="inspect") return Promise.resolve(inspect());
   if(msg.kind==="restore") return Promise.resolve(restore(msg));
 });
})();

// Listen once per frame. Send only state transitions, never timeupdate events.
(() => {
 const scope = globalThis as any;
 if(scope.__tabMedia) return;
 scope.__tabMedia=true;
 const send=(kind:string,extra={})=>browser.runtime.sendMessage({kind,...extra}).catch(()=>undefined);
 const wake=()=>{if(document.hidden)void send("protectionChanged");};
 if(window!==top)window.addEventListener("load",wake,{once:true});
 for(const event of ["pause","ended","emptied","leavepictureinpicture","seeked","loadedmetadata","reset","submit","change"])
   document.addEventListener(event,wake,true);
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
 let saved:{video:string,seconds:number}|undefined;
 let settle:number|undefined;
 function resume(){
   const v=main();
   if(!saved || !v || ad() || live() || saved.video!==id() ||
      v.readyState<1 || !Number.isFinite(v.duration) || saved.seconds>=v.duration)return;
   if(document.readyState!=="complete" || settle!==undefined)return;
   // YouTube applies its own URL seek after metadata. Let the first seek settle.
   settle=window.setTimeout(applyPosition,400);
 }
 function applyPosition(){
   settle=undefined;
   const v=main();
   if(!saved || !v || ad() || live() || saved.video!==id() || v.readyState<1 ||
      !Number.isFinite(v.duration) || saved.seconds>=v.duration)return;
   // Never restart playback or unpause the player here.
   const target=saved;
   const before=location.href;
   const after=watchTimestamp(before,target.video,target.seconds);
   v.currentTime=target.seconds;
   saved=undefined;
   if(before!==after && location.href===before){
     try{
       history.replaceState(history.state,"",after);
       if(location.href===after)void send("timestampChanged",{video:target.video,before,after});
     }catch{console.warn("Tab Unloader could not update the video URL.")}
   }
   // A delayed initial seek can override the first assignment, particularly at zero.
   // Stop on interaction or playback. Never follow a user into another video.
   const guard=new AbortController();
   const stop=()=>guard.abort();
   for(const event of ["pointerdown","keydown","wheel","touchstart"])
     window.addEventListener(event,stop,{capture:true,signal:guard.signal});
   v.addEventListener("play",stop,{signal:guard.signal});
   const verify=()=>{
     if(guard.signal.aborted||id()!==target.video||main()!==v||ad()||live()||!v.paused)return;
     if(Math.abs(v.currentTime-target.seconds)>0.75)v.currentTime=target.seconds;
     if(location.href===before && after!==before){
       try{history.replaceState(history.state,"",after)}catch{/* keep the player position */}
     }
   };
   window.setTimeout(verify,650);
   window.setTimeout(()=>{verify();stop()},2000);
   void send("positionApplied",{video:target.video});
 }
 window.addEventListener("load",resume,{once:true});
 for(const event of ["loadedmetadata","canplay","playing","seeked","yt-navigate-finish"])
   document.addEventListener(event,resume,true);
 const video=id();
 if(video)void send("positionRequest",{video}).then(position=>{
   if(!position || position.video!==id())return;
   saved=position;
   resume();
 });
})();
