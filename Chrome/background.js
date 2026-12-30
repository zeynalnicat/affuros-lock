'use strict';
const {tabs,storage,action,alarms,runtime}=chrome;
const delays=[-1,0,10,30,60,120,300,600,900,1800,3600];
let scope='manual', seconds=-1, theme='vesper', config, failures=0, until=0, busy=false;
let salt, startupUntil=0, unmatched=[];
const selected=new Set(),exempt=new Set(),locked=new Set(),active=new Map(),pending=new Map(),markers=new Map();

const sites=new Set(), documents=new Map();
let siteSalt;
async function initSites(data){
  siteSalt=data.siteSalt||crypto.randomUUID();
  if(!data.siteSalt)await chrome.storage.local.set({siteSalt});
  if(!config){scope='sites';seconds=0;}
  if(scope==='sites')for(const hash of data.sites||[])sites.add(hash);
}
async function siteKey(url){
  if(!/^https?:\/\//i.test(url||''))return null;
  const host=new URL(url).hostname.toLowerCase().replace(/\.+$/,'');
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(siteSalt+'|'+host));
  return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
}
// A PIN releases only this document. Reloads and restored pages get new tokens.
async function checkSite(sender,token){
  if(scope!=='sites'||sender.frameId||!token)return;
  const id=sender.tab.id, hash=await siteKey(sender.url);
  if(!hash||scope!=='sites')return;
  const previous=documents.get(id);
  if(previous?.token===token && previous.hash===hash)return;
  const keepLock=!previous && locked.has(id);
  documents.set(id,{token,hash});
  cancelTimer(id);
  if(sites.has(hash)){
    selected.add(id);
    locked.add(id);
  }else{
    selected.delete(id);
    if(!keepLock)locked.delete(id);
  }
  paint(id);
}
async function changeSite(id,enabled){
  const tab=await chrome.tabs.get(id);
  const hash=await siteKey(tab.url);
  if(!hash||scope!=='sites'||!tab.active||documents.get(id)?.hash!==hash)
    throw new Error('Reload this page to change website protection.');
  if(enabled)sites.add(hash);
  else sites.delete(hash);
  await chrome.storage.local.set({sites:[...sites]});
  for(const [other,doc] of documents){
    if(doc.hash!==hash)continue;
    if(enabled){
      selected.add(other);
      lockOne(other);
    }else{
      cancelTimer(other);
      selected.delete(other);
      locked.delete(other);
      paint(other);
    }
  }
}
const ready=init();
let tail=ready;
function enqueue(fn) {
  const operation=tail.then(async()=>{
    const before=snapshot();
    const previousLocks=new Set(locked);
    const result=await fn();
    if(scope!=='sites'){
      for(const id of new Set([...previousLocks,...locked])){
        if(previousLocks.has(id)!==locked.has(id) && (locked.has(id)||markers.has(id)))
          await remember(id);
      }
    }
    const after=snapshot();
    if(before!==after) await storage.session.set({state:JSON.parse(after)});
    return result;
  });
  tail=operation.catch(e=>console.error('Affuros Lock:',e.message));
  return operation;
}
function snapshot(){
  return JSON.stringify({selected:[...selected],exempt:[...exempt],locked:[...locked],active:[...active],
    documents:[...documents],pending:[...pending],markers:[...markers],startupUntil,unmatched});
}
function paint(id){
  const lock=locked.has(id);
  tabs.sendMessage(id,{lock,theme},{frameId:0}).catch(()=>{});
  action.setBadgeText({tabId:id,text:lock?'PIN':selected.has(id)?'ON':exempt.has(id)?'OFF':''}).catch(()=>{});
}
// Chrome assigns new IDs on restart. Only marked tabs and exceptions have a
// local record. Never persist a readable address or a private browsing entry.
async function fingerprint(tab){
  const url=tab.pendingUrl||tab.url;
  if(tab.incognito || !/^https?:\/\//.test(url||''))return null;
  const bytes=new TextEncoder().encode(salt+'|'+url);
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
}
async function saveMarkers(){
  if(Date.now()>startupUntil) unmatched=[];
  await storage.local.set({marks:[...markers.values(),...unmatched]});
}
async function remember(id){
  if(scope==='sites')return;
  if(!locked.has(id)&&!selected.has(id)&&!exempt.has(id)){
    if(markers.delete(id)) await saveMarkers();
    return;
  }
  const tab=await tabs.get(id).catch(()=>null);
  if(!tab)return;
  const hash=await fingerprint(tab);
  if(hash)markers.set(id,{hash,index:tab.index,pinned:tab.pinned,locked:locked.has(id),selected:selected.has(id),exempt:exempt.has(id)});
  else markers.delete(id);
  await saveMarkers();
}
async function restore(tab,candidates){
  if(!config||scope==='sites'||!unmatched.length||markers.has(tab.id)||Date.now()>startupUntil)return;
  const hash=await fingerprint(tab);
  if(!hash)return;
  const matches=unmatched.filter(m=>m.hash===hash);
  if(!matches.length)return;
  const same=candidates.filter(t=>!t.incognito&&(t.pendingUrl||t.url)===(tab.pendingUrl||tab.url));
  const marker=matches.find(m=>m.index===tab.index && m.pinned===tab.pinned)||
    (same.length===1 && matches.length===1?matches[0]:null);
  if(!marker || (scope==='all' && !marker.locked && (same.length>1 || matches.length>1 || tab.index!==marker.index)))return;
  unmatched.splice(unmatched.indexOf(marker),1);
  markers.set(tab.id,marker);
  if(scope==='selected' && marker.selected!==false)selected.add(tab.id);
  if(marker.locked||selected.has(tab.id))locked.add(tab.id);
  else if(scope==='all' && marker.exempt!==false)exempt.add(tab.id);
  paint(tab.id);
}
async function init(){
  await storage.local.setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'});
  const [data,{state},open]=await Promise.all([storage.local.get(null),storage.session.get('state'),tabs.query({})]);
  ({scope='manual',seconds=-1,theme='vesper',config,failures=0,until=0}=data);
  await initSites(data);
  salt=data.salt||crypto.randomUUID();
  if(!data.salt)await storage.local.set({salt});
  if(state){
    for(const [id,doc] of state.documents||[])documents.set(id,doc);
    for(const set of ['selected','exempt','locked']) for(const id of state[set]) ({selected,exempt,locked})[set].add(id);
    for(const map of ['pending','active','markers']) for(const [k,v] of state[map]) ({pending,active,markers})[map].set(k,v);
    ({unmatched,startupUntil}=state);
    for(const [id,end] of pending)if(end<=Date.now())lockOne(id);
  }else{
    // After re-enabling, existing documents may have no live content script.
    for(const tab of open){
      if(tab.discarded||!/^https?:\/\//i.test(tab.url||''))continue;
      chrome.scripting.executeScript({target:{tabId:tab.id},files:['themes.js','cover.js'],injectImmediately:true}).catch(()=>{});
    }
    startupUntil=Date.now()+15000;
    unmatched=data.marks||[];
    for(const tab of open)await restore(tab,open);
    for(const tab of open)if(tab.active)active.set(tab.windowId,tab.id);
    if(data.marks?.length)await alarms.create('cleanup',{when:Date.now()+30000});
  }
  await storage.session.set({state:JSON.parse(snapshot())});
}
function cancelTimer(id){
  if(pending.delete(id))alarms.clear('tab:'+id).catch(()=>{});
}
function lockOne(id){cancelTimer(id);locked.add(id);paint(id);}
function expire(id){
  if(pending.has(id)&&pending.get(id)<=Date.now())lockOne(id);
}
function leave(id){
  if(!config||!id||seconds<0||locked.has(id)||pending.has(id)||exempt.has(id)||
    ((scope==='sites'||scope==='selected') && !selected.has(id)))return;
  if(!seconds)return lockOne(id);
  const end=Date.now()+seconds*1000;
  pending.set(id,end);
  alarms.create('tab:'+id,{when:Math.max(Date.now()+30000,end)});
  if(seconds<30)setTimeout(()=>enqueue(()=>expire(id)),seconds*1000+10);
}
async function manualLock(id) {
  if(scope==='sites')return changeSite(id,true);
  if(scope==='selected')selected.add(id);
  exempt.delete(id);
  lockOne(id);
  await remember(id);
}
async function stopLocking(id){
  if(locked.has(id)){
    runtime.sendMessage({intent:'stop',forTab:id}).catch(()=>{});
    paint(id);return;
  }
  if(scope==='sites')return changeSite(id,false);
  cancelTimer(id);selected.delete(id);
  if(scope==='all')exempt.add(id);
  paint(id);await remember(id);
}
function activate({windowId,tabId}){
  const old=active.get(windowId);
  active.set(windowId,tabId);
  expire(tabId);cancelTimer(tabId);
  if(old!==tabId)leave(old);
}
tabs.onActivated.addListener(info=>enqueue(()=>activate(info)));
tabs.onCreated.addListener(tab=>enqueue(async()=>{
  if(unmatched.length&&Date.now()<=startupUntil)await restore(tab,await tabs.query({}));
}));
tabs.onUpdated.addListener((id,change,tab)=>{
  if(change.url||change.pinned!==undefined||change.status==='complete')enqueue(async()=>{
    if(locked.has(id)||selected.has(id)||exempt.has(id))await remember(id);
    else if(unmatched.length&&Date.now()<=startupUntil)await restore(tab,await tabs.query({}));
  });
});
tabs.onRemoved.addListener((id,info)=>enqueue(async()=>{
  documents.delete(id);
  cancelTimer(id);selected.delete(id);exempt.delete(id);locked.delete(id);
  if(active.get(info.windowId)===id)active.delete(info.windowId);
  if(markers.delete(id)&&!info.isWindowClosing)await saveMarkers();
}));
tabs.onMoved.addListener((id,info)=>enqueue(async()=>{
  for(const t of await tabs.query({windowId:info.windowId}))if(markers.has(t.id))await remember(t.id);
}));
tabs.onDetached.addListener((id,info)=>enqueue(()=>{if(active.get(info.oldWindowId)===id)active.delete(info.oldWindowId);}));
tabs.onAttached.addListener(id=>enqueue(async()=>{
  const t=await tabs.get(id);
  if(t.active)activate({windowId:t.windowId,tabId:id});
  await remember(id);
}));
tabs.onReplaced.addListener((id,old)=>enqueue(async()=>{
  documents.delete(old);
  for(const group of [selected,exempt,locked])if(group.delete(old))group.add(id);
  for(const [win,tid] of active)if(tid===old)active.set(win,id);
  cancelTimer(old);markers.delete(old);await remember(id);paint(id);
}));
alarms.onAlarm.addListener(({name})=>enqueue(async()=>{
  if(name==='cleanup'){unmatched=[];await saveMarkers();}
  if(name.startsWith('tab:'))expire(Number(name.slice(4)));
}));
runtime.onStartup.addListener(()=>enqueue(()=>{}));
runtime.onInstalled.addListener(()=>enqueue(async()=>{
  if(!config)await tabs.create({url:runtime.getURL('panel.html')});
}));
async function derive(value,salt=crypto.getRandomValues(new Uint8Array(16))) {
  const key = await crypto.subtle.importKey('raw',new TextEncoder().encode(value),'PBKDF2',false,['deriveBits']);
  const bits = await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt:new Uint8Array(salt)},key,256);
  return {salt:Array.from(salt),hash:Array.from(new Uint8Array(bits))};
}
async function matches(value,record) {
  const result = await derive(value,record.salt);
  return result.hash.reduce((diff,b,i)=>diff|(b^record.hash[i]),0)===0;
}
async function save(next,count=0,time=0) {
  await chrome.storage.local.set({config:next,failures:count,until:time});
  config=next; failures=count; until=time;
}
const valid = pin=>typeof pin==='string' && /^[0-9]{6}$/.test(pin);
async function handle(m,sender) {
  await ready;
  if(sender.tab) {
    expire(sender.tab.id);
    if(m.action==='check' && unmatched.length && Date.now()<=startupUntil)
      await restore(sender.tab,await tabs.query({}));
  }
  if(['option-lock','option-stop'].includes(m.action) && sender.tab && !sender.frameId && config) {
    const stop=m.action==='option-stop';
    const command=(await chrome.commands.getAll()).find(c=>c.name===(stop?'stop-locking':'lock-tab'));
    if(command?.shortcut.replace('⌥','Alt+')===(stop?'Alt+U':'Alt+L') && (await chrome.tabs.get(sender.tab.id)).active) {
      return stop?stopLocking(sender.tab.id):manualLock(sender.tab.id);
    }
    return;
  }
  if(m.action==='check' && sender.tab)await checkSite(sender,m.token);
  if(m.action==='check' && sender.tab) return {theme,lock:locked.has(sender.tab.id)};
  const settings=sender.url===chrome.runtime.getURL('settings.html');
  if(settings && !['status','saveDelay'].includes(m.action)) return;
  const inline=sender.url===chrome.runtime.getURL('pin.html');
  if(inline) {
    if(!sender.tab || !sender.frameId || !locked.has(sender.tab.id)) return;
    if(m.action==='checkPinFrame') return {website:scope==='sites',theme,id:sender.tab.id};
    if(m.action!=='unlock') return;
    m.id=sender.tab.id;
  } else if(!settings && sender.url!==chrome.runtime.getURL('panel.html')) return;
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  const id=tab?.id;
  if(inline && id!==m.id) return {error:'Select the locked tab first.'};
  if(m.action==='status') {
    expire(id);
    let supported=false;
    try {supported=await chrome.tabs.sendMessage(id,{probe:true});} catch {}
    return {scope,exempt:exempt.has(id),selected:selected.has(id),seconds,theme,setup:!config,id,supported,locked:locked.has(id)};
  }
  if(m.action==='theme' && ['vesper','rose','ivory'].includes(m.name)) {
    await chrome.storage.local.set({theme:m.name});
    theme=m.name;
    for(const tabId of locked) paint(tabId);
    return {theme};
  }
  if(busy) return {error:'Please wait for the previous attempt.'};
  busy=true;
  try {
    if(m.action==='setup' && !config) {
      if(!valid(m.pin)||typeof m.password!=='string'||m.password.trim().length<12) return {error:'Use six digits and a recovery password of at least 12 characters.'};
      await chrome.storage.local.set({seconds,scope});
      await save({pin:await derive(m.pin),recovery:await derive(m.password)});
      return {done:'Affuros Lock is on. You can close this page.'};
    }
    if(!config) return {error:'Set up Affuros Lock first.'};
    if(m.action==='lock' && id===m.id) {
      await manualLock(id);
      return {done:'Tab locked.'};
    }
    if(m.action==='unselect' && scope!=='manual' && id===m.id && !locked.has(id)) {
      await stopLocking(id);
      return {done:'Automatic locking stopped for this tab.'};
    }
    const changing=m.action==='saveDelay';
    if(changing && (!['sites','selected','all','manual'].includes(m.scope) ||
      (m.scope==='manual')!==(m.seconds===-1) || !delays.includes(m.seconds))) return {error:'Choose a valid delay.'};
    const reset=m.action==='reset';
    if(!reset && !changing && m.action!=='unlock') return {error:'Reopen Affuros Lock.'};
    if(!valid(m.pin)) return {error:'Enter exactly six digits.'};
    if(Date.now()<until) return {error:'Try again in '+Math.ceil((until-Date.now())/1000)+' seconds.'};
    if(!await matches(reset?m.password:m.pin,reset?config.recovery:config.pin)) {
      const n=failures+1;
      const delay=n<5?0:Math.min(300,15*2**(n-5));
      await save(config,n,Date.now()+delay*1000);
      return {error:(reset?'Incorrect recovery password.':'Incorrect PIN.')+(delay?' Wait '+delay+' seconds.':'')};
    }
    await save(reset?{...config,pin:await derive(m.pin)}:config);
    if(changing) {
  
      await storage.local.set({seconds:m.seconds,scope:m.scope,...(scope===m.scope?{}:{marks:[],sites:[]})});
      if(scope!==m.scope) {
        sites.clear();documents.clear();
        scope=m.scope;
        if(scope==='sites')for(const t of await chrome.tabs.query({}))chrome.tabs.sendMessage(t.id,{recheck:true}).catch(()=>{});
        markers.clear();unmatched=[];
        for(const tabId of new Set([...selected,...exempt,...locked])) {
          exempt.delete(tabId);
          selected.delete(tabId);
          await remember(tabId);
          paint(tabId);
        }
      }
      seconds=m.seconds;
      for(const tabId of [...pending.keys()]) {
        cancelTimer(tabId);
        leave(tabId);
      }
      return {done:'Saved. Existing locks stay in place.',seconds};
    }
    if(reset) return {done:'PIN updated. Reopen Affuros Lock to unlock with your new PIN.'};
    if(id!==m.id || !(await chrome.tabs.get(id)).active) return {error:'Tab changed. Reopen Affuros Lock.'};
    locked.delete(id);
    if(m.stop===true) await stopLocking(id);
    else paint(id);
    return {done:'Tab unlocked.'};
  } finally {busy=false;}
}
runtime.onMessage.addListener((msg,sender,reply)=>{
  if(sender.id!==runtime.id)return;
  enqueue(()=>handle(msg,sender)).then(reply,()=>reply({error:'Please reopen Affuros Lock.'}));
  return true;
});

chrome.commands.onCommand.addListener((command,tab)=>enqueue(async()=>{
  if(!['lock-tab','stop-locking'].includes(command)) return;
  const current=tab || (await chrome.tabs.query({active:true,currentWindow:true}))[0];
  await ready;
  if(!config) return chrome.tabs.create({url:chrome.runtime.getURL('panel.html')});
  if(current && await chrome.tabs.sendMessage(current.id,{probe:true}).catch(()=>false)) {

    if((await chrome.tabs.get(current.id)).active)
      return command==='stop-locking'?stopLocking(current.id):manualLock(current.id);
  }
}));
