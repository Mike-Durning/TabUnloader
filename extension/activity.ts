// Frame-local edit history never contains typed values.
(() => {
 const scope = globalThis as any;
 if (scope.__tabUnloader) return;
 scope.__tabUnloader = true;
 type Field = HTMLInputElement | HTMLTextAreaElement;
 const edited = new Set<Element>();
 const nonce = crypto.getRandomValues(new Uint32Array(4)).join("-");
 let revision = 0;
 let uncertain = false;
 const note = (event: Event) => {
   const el = event.composedPath()[0];
   if (!(el instanceof Element)) { uncertain = true; return; }
   if(edited.size>=32 && !edited.has(el)){uncertain=true;return;}
   edited.add(el);
   revision++;
 };
 for (const name of ["input","change"]) document.addEventListener(name,note,true);
 document.addEventListener("reset", () => { if (edited.size) uncertain = true; },true);
 const fields = () => Array.from(document.querySelectorAll<Field>("input,textarea"));
 function eligible(el:Field) {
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
   if(position===false)return {...base,blocked:true};
   if (uncertain || document.readyState!=="complete" || document.pictureInPictureElement ||
       [...document.querySelectorAll<HTMLMediaElement>("video,audio")].some(m=>!m.paused&&!m.ended))
     return {...base,blocked:true};
   const all = fields();
   const changes = new Set(edited);
   for (const el of all) {
     if (el instanceof HTMLInputElement && ["hidden","submit","reset","image","button"].includes(el.type)) continue;
     if (el instanceof HTMLInputElement && ["checkbox","radio"].includes(el.type)) {
       if (el.checked!==el.defaultChecked) changes.add(el);
     } else if (el.value!==el.defaultValue) changes.add(el);
   }
   if (!changes.size) return base;
   if (window!==top || changes.size>32 || document.querySelector('input[type=password],input[autocomplete^="cc-"]'))
     return {...base,blocked:true};
   const draft = [];
   let size=0;
   for (const item of changes) {
     const el = item as Field;
     if (!eligible(el) || !(el.name || el.id) || !all.includes(el) || el.defaultValue!=="" ||
         all.filter(f=>key(f)===key(el)).length!==1) return {...base,blocked:true};
     size+=el.value.length;
     if(size>32768 || /(?:\d[ -]?){13,19}|\b\d{3}-\d{2}-\d{4}\b/.test(el.value)) return {...base,blocked:true};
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
   if(!v || ad() || live() || v.seeking || v.readyState<1 || !Number.isFinite(v.currentTime) || !Number.isFinite(v.duration))return false;
   if(!v.paused && !v.ended)return false;
   return {video,seconds:v.currentTime,finished:v.ended};
 };
 let saved:{video:string,seconds:number}|undefined;
 function resume(){
   const v=main();
   if(!saved || !v || ad() || live() || saved.video!==id() ||
      v.readyState<1 || !Number.isFinite(v.duration) || saved.seconds>=v.duration)return;
   // Never restart playback or unpause the player here.
   const target=saved;
   saved=undefined;
   v.currentTime=target.seconds;
   void send("positionApplied",{video:target.video});
 }
 for(const event of ["loadedmetadata","canplay","playing","yt-navigate-finish"])
   document.addEventListener(event,resume,true);
 const video=id();
 if(video)void send("positionRequest",{video}).then(position=>{
   if(!position || position.video!==id())return;
   saved=position;
   resume();
 });
})();
