// Frame-local edit history never contains typed values.
(() => {
 const scope = globalThis as any;
 if (scope.__tabUnloader) return;
 const lifetime=new AbortController();
 const {signal}=lifetime;
 scope.__tabUnloader=lifetime;
 const stop=()=>{
   lifetime.abort();
   edited.clear();
   browser.runtime.onMessage.removeListener(onMessage);
   browser.storage.onChanged.removeListener(onSettings);
   delete scope.__tabUnloader;
   delete scope.__tabPosition;
 };
 const onSettings=(changes:any,area:string)=>{
   if(area==="local"&&changes.enabled?.newValue===false)stop();
 };
 browser.storage.onChanged.addListener(onSettings);
 // Cover a registration racing with pause, including a restored page from history.
 const checkEnabled=()=>browser.storage.local.get({enabled:true}).then(({enabled}:any)=>{
   if(!enabled&&!signal.aborted)stop();
 });
 void checkEnabled();
 window.addEventListener("pageshow",e=>{if(e.persisted)void checkEnabled()},{signal});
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
 for (const name of ["input","change"]) document.addEventListener(name,note,{capture:true,signal});
 document.addEventListener("reset", () => { if (edited.size) uncertain = true; },{capture:true,signal});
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
   // Let page input handlers finish their queued DOM updates before acknowledging.
   await Promise.resolve();
   if(signal.aborted)return false;
   return targets.every((el:Field,i:number)=>el.isConnected && el.value===msg.draft[i].value);
 }
 function onMessage(msg:any,sender:any){
   if(sender.id!==browser.runtime.id) return;
   if(msg.kind==="ready") return Promise.resolve(nonce);
   if(msg.kind==="inspect") return Promise.resolve(inspect());
   if(msg.kind==="restore") return Promise.resolve(restore(msg));
 }
 browser.runtime.onMessage.addListener(onMessage);
})();
