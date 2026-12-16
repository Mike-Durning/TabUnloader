async function sample(enabled:boolean):Promise<number|null>{
 if(!ramAvailable||!enabled)return null;
 try{
   const n=await browser.runtime.sendNativeMessage("local.tab_unloader","sample");
   return Number.isSafeInteger(n)&&n>0?n:null;
 }catch{return null}
}
async function badge(id:number,saved:boolean){
 await browser.action.setBadgeText({tabId:id,text:saved?"EDIT":""});
 await browser.action.setTitle({tabId:id,title:saved?"Tab Unloader — review saved draft":"Tab Unloader"});
}
async function recover(id:number){
 const revision=switchRevision;
 if(!current(revision))return;
 const key="draft:"+id;
 const d=await read(key);
 if(!d||!current(revision))return;
 await badge(id,true);
 const t=await api.tabs.get(id);
 if(!d.pending||!t.active||t.discarded||t.status!=="complete"||t.url!==d.url)return;
 // Only a new document on the original URL may receive one automatic attempt.
 const frame=await api.tabs.sendMessage(id,{kind:"ready"},{frameId:0}).catch(()=>null);
 if(!current(revision)||!frame||frame===d.nonce)return;
 await store.set({[key]:{...d,pending:false}});
 if(!current(revision)){await store.set({[key]:d});return}
 const restored=await api.tabs.sendMessage(id,{...d,kind:"restore",automatic:true},{frameId:0}).catch(()=>false);
 if(restored){
   await store.remove(key);
   await badge(id,false);
 }
}
