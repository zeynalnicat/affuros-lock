'use strict';
const active = new Map(), locked = new Set();
const pending = new Map();
const delays = [-1,0,10,30,60,120,300,600,900,1800,3600];
let seconds = -1, scope='manual';
const selected=new Set(), exempt=new Set(), pinFrames=new Map();
const sessionKey='affuros-mode';
const changed=new Set(), writes=new Map();
let generation=0;
let theme="vesper", config, failures = 0, until = 0, busy = false;

const sites=new Set(), documents=new Map();
let siteSalt;
async function initSites(data){
  siteSalt=data.siteSalt||crypto.randomUUID();
  if(!data.siteSalt)await browser.storage.local.set({siteSalt});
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
  if(sender.tab.id<0||scope!=='sites'||sender.frameId||!token)return;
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
  const tab=await browser.tabs.get(id);
  const hash=await siteKey(tab.url);
  if(!hash||scope!=='sites'||!tab.active||documents.get(id)?.hash!==hash)
    throw new Error('Reload this page to change website protection.');
  if(enabled)sites.add(hash);
  else sites.delete(hash);
  await browser.storage.local.set({sites:[...sites]});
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
const ready = browser.storage.local.get(['siteSalt','sites','generation','scope','seconds','theme','config','failures','until']).then(data => {
  generation=data.generation||0;
  theme = data.theme || theme;
  config = data.config;
  // Preserve the protection configured before timer settings were available.
  seconds = delays.includes(data.seconds) ? data.seconds : (config ? 0 : -1);
  scope=seconds===-1?'manual':['sites','selected'].includes(data.scope)?data.scope:'all';
  failures = data.failures || 0;
  until = data.until || 0;
  return initSites(data);
});
// Session markers belong to the restored tab, never to a URL or domain.
async function restore(id) {
  await ready;
  if(!config || id<0 || scope==='sites' || changed.has(id) || selected.has(id) || exempt.has(id)) return;
  const marker=await browser.sessions.getTabValue(id,sessionKey).catch(()=>null);
  if(!marker || marker.generation!==generation || marker.scope!==scope ||
     changed.has(id) || selected.has(id) || exempt.has(id)) return;
  changed.add(id);
  if(scope==='selected' && marker.selected!==false)selected.add(id);
  if(marker.locked || selected.has(id)) {
    cancelTimer(id);
    locked.add(id);
    paint(id);
  } else if(scope==='all' && marker.exempt!==false) {
    exempt.add(id);
    cancelTimer(id);
    locked.delete(id);
    paint(id);
  }
}
function persist(id) {
  if(id<0 || scope==='sites')return;
  changed.add(id);
  const marker=selected.has(id)||exempt.has(id)||locked.has(id)?
    {scope,generation,selected:selected.has(id),exempt:exempt.has(id),locked:locked.has(id)}:null;
  const saveMarker=async()=>{
    try {
      if(marker) await browser.sessions.setTabValue(id,sessionKey,marker);
      else await browser.sessions.removeTabValue(id,sessionKey);
      return true;
    } catch {
      browser.browserAction.setBadgeText({tabId:id,text:'!'}).catch(()=>{});
      return false;
    }
  };
  const pendingWrite=(writes.get(id)||Promise.resolve()).then(saveMarker);
  writes.set(id,pendingWrite);
  pendingWrite.then(()=>{if(writes.get(id)===pendingWrite) writes.delete(id);});
  return pendingWrite;
}
browser.tabs.onCreated.addListener(t=>restore(t.id));
browser.runtime.onConnect.addListener(port=>{
  const sender=port.sender;
  if(port.name!=='pin-frame'||sender.url!==browser.runtime.getURL('pin.html')||!sender.tab||!sender.frameId) return;
  const id=sender.tab.id;
  pinFrames.set(id,port);
  port.onDisconnect.addListener(()=>{if(pinFrames.get(id)===port) pinFrames.delete(id);});
});
function stopLocking(id) {
  if(locked.has(id)) {
    pinFrames.get(id)?.postMessage({stop:true});
    paint(id);
    return;
  }
  if(scope==='sites')return changeSite(id,false);
  cancelTimer(id);selected.delete(id);
  if(scope==='all') exempt.add(id);
  paint(id);
  return persist(id);
}
function paint(id) {
  const lock = locked.has(id);
  browser.tabs.sendMessage(id,{lock,theme}).catch(()=>{});
  browser.browserAction.setBadgeText({tabId:id,text:lock?'PIN':selected.has(id)?'ON':exempt.has(id)?'OFF':''}).catch(()=>{});
}
function cancelTimer(id) {
  const task=pending.get(id);
  if(task) clearTimeout(task.timer);
  pending.delete(id);
}
function lockOne(id) {
  cancelTimer(id);
  locked.add(id);
  paint(id);
  return persist(id);
}
function manualLock(id) {
  if(scope==='sites')return changeSite(id,true);
  if(scope==='selected') selected.add(id);
  exempt.delete(id);
  return lockOne(id);
}
function returnTo(id) {
  const task=pending.get(id);
  if(!task) return;
  if(Date.now()>=task.deadline) lockOne(id);
  else cancelTimer(id);
}
function leave(id) {
  if(!config || exempt.has(id) || ((scope==='sites'||scope==='selected') && !selected.has(id)) || seconds<0 || locked.has(id) || pending.has(id)) return;
  if(seconds===0) return lockOne(id);
  const task={deadline:Date.now()+seconds*1000};
  task.timer=setTimeout(()=>{
    if(pending.get(id)===task) lockOne(id);
  },seconds*1000);
  pending.set(id,task);
}
function activate(tab) {
  const old = tab.previousTabId ?? active.get(tab.windowId);
  active.set(tab.windowId,tab.tabId);
  ready.then(()=>{
    returnTo(tab.tabId);
    if(old!=null && old!==tab.tabId) leave(old);
  });
}
browser.tabs.onActivated.addListener(activate);
browser.tabs.onRemoved.addListener(id=>{
  cancelTimer(id);
  selected.delete(id);
  exempt.delete(id);
  documents.delete(id);
  changed.delete(id);
  pinFrames.delete(id);
  locked.delete(id);
  for(const [win,current] of active) if(current===id) active.delete(win);
});
browser.tabs.onDetached.addListener((id,info)=>{
  if(active.get(info.oldWindowId)===id) active.delete(info.oldWindowId);
});
browser.tabs.onAttached.addListener(id=>browser.tabs.get(id).then(t=>{
  if(t.active) activate({tabId:id,windowId:t.windowId});
}).catch(()=>{}));
async function initialize() {
  for(const t of await browser.tabs.query({})) {
    if(t.id<0)continue;
    await restore(t.id);
    if(t.active && !active.has(t.windowId)) active.set(t.windowId,t.id);
    browser.tabs.executeScript(t.id,{file:'themes.js',runAt:'document_start'}).then(()=>
      browser.tabs.executeScript(t.id,{file:'cover.js',runAt:'document_start'})).catch(()=>{});
  }
}
initialize();
browser.runtime.onInstalled.addListener(async ()=>{
  await ready;
  if(!config) await browser.tabs.create({url:browser.runtime.getURL('panel.html')});
});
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
  await browser.storage.local.set({config:next,failures:count,until:time});
  config=next; failures=count; until=time;
}
const valid = pin=>typeof pin==='string' && /^[0-9]{6}$/.test(pin);
async function handle(m,sender) {
  await ready;
  if(sender.tab) await restore(sender.tab.id);
  if(['option-lock','option-stop'].includes(m.action) && sender.tab && !sender.frameId && config) {
    const stop=m.action==='option-stop';
    const command=(await browser.commands.getAll()).find(c=>c.name===(stop?'stop-locking':'lock-tab'));
    if(command?.shortcut===(stop?'Alt+U':'Alt+L') && (await browser.tabs.get(sender.tab.id)).active) {
      return stop?stopLocking(sender.tab.id):manualLock(sender.tab.id);
    }
    return;
  }
  if(m.action==='check' && sender.tab)await checkSite(sender,m.token);
  if(m.action==='check' && sender.tab) return {theme,lock:locked.has(sender.tab.id)};
  const settings=sender.url===browser.runtime.getURL('settings.html');
  if(settings && !['status','saveDelay'].includes(m.action)) return;
  const inline=sender.url===browser.runtime.getURL('pin.html');
  if(inline) {
    if(!sender.tab || !sender.frameId || !locked.has(sender.tab.id)) return;
    if(m.action==='checkPinFrame') return {website:scope==='sites',theme};
    if(m.action!=='unlock') return;
    m.id=sender.tab.id;
  } else if(!settings && sender.url!==browser.runtime.getURL('panel.html')) return;
  const [tab]=await browser.tabs.query({active:true,currentWindow:true});
  const id=tab?.id;
  if(inline && id!==m.id) return {error:'Select the locked tab first.'};
  if(m.action==='status') {
    if(id!=null) await restore(id);
    let supported=false;
    try {supported=await browser.tabs.sendMessage(id,{probe:true});} catch {}
    return {scope,exempt:exempt.has(id),selected:selected.has(id),seconds,theme,setup:!config,id,supported,locked:locked.has(id)};
  }
  if(m.action==='theme' && ['vesper','rose','ivory'].includes(m.name)) {
    await browser.storage.local.set({theme:m.name});
    theme=m.name;
    for(const tabId of locked) paint(tabId);
    return {theme};
  }
  if(busy) return {error:'Please wait for the previous attempt.'};
  busy=true;
  try {
    if(m.action==='setup' && !config) {
      if(!valid(m.pin)||typeof m.password!=='string'||m.password.trim().length<12) return {error:'Use six digits and a recovery password of at least 12 characters.'};
      await browser.storage.local.set({seconds,scope});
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
      const nextGeneration=generation+Number(scope!==m.scope);
      await browser.storage.local.set({seconds:m.seconds,scope:m.scope,generation:nextGeneration,...(scope===m.scope?{}:{sites:[]})});
      generation=nextGeneration;
      if(scope!==m.scope) {
        sites.clear();documents.clear();
        scope=m.scope;
        if(scope==='sites')for(const t of await browser.tabs.query({}))browser.tabs.sendMessage(t.id,{recheck:true}).catch(()=>{});
        for(const tabId of new Set([...selected,...exempt,...locked])) {
          exempt.delete(tabId);
          selected.delete(tabId);
          await persist(tabId);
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
    if(id!==m.id || !(await browser.tabs.get(id)).active) return {error:'Tab changed. Reopen Affuros Lock.'};
    locked.delete(id);
    if(m.stop===true) await stopLocking(id);
    else {paint(id);await persist(id);}
    return {done:'Tab unlocked.'};
  } finally {busy=false;}
}
browser.runtime.onMessage.addListener(handle);

browser.commands.onCommand.addListener(async (command,tab)=>{
  if(!['lock-tab','stop-locking'].includes(command)) return;
  const current=tab || (await browser.tabs.query({active:true,currentWindow:true}))[0];
  await ready;
  if(!config) return browser.tabs.create({url:browser.runtime.getURL('panel.html')});
  if(current && await browser.tabs.sendMessage(current.id,{probe:true}).catch(()=>false)) {
    await restore(current.id);
    if((await browser.tabs.get(current.id)).active)
      return command==='stop-locking'?stopLocking(current.id):manualLock(current.id);
  }
});
