'use strict';
const $=s=>document.querySelector(s);
const form=$('form'), change=$('#change'), submit=$('#submit');
const send=m=>chrome.runtime.sendMessage(m);
let state,mode;
function show(next) {
  mode=next;
  $('#settings').hidden=next==='setup'||next==='reset';
  const timing=state.seconds===-1?'Manual only':state.seconds===0?'Immediately on switch':
    'After '+(state.seconds<60?state.seconds+' sec':state.seconds/60+' min')+' away';
  $('#settings').textContent='Lock settings · '+(state.scope==='manual'?timing:
    (state.scope==='sites'?'Selected websites':state.scope==='selected'?'Selected tabs':'All tabs')+' · '+timing);
  $('#unselect').hidden=next!=='lock'||(!state.selected && state.scope!=='all')||state.exempt;
  const website=state.scope==='sites';
  $('#unselect').textContent=website?'Stop locking this website':'Stop locking this tab on switch';
  const lockHint=website?'Option + L protects this hostname in every tab, even after closing it. Option + U removes website protection.':state.exempt?'Automatic locking is off for this tab. Lock now to turn it back on.':state.scope==='selected'?
    (state.selected?'Chrome tries to match this tab after restart. Option + U (Alt + U) stops automatic locking.':'Press Option + L (Alt + L) or Lock now to mark this tab for automatic locking.'):
    'Press Alt + L (Option + L on Mac) to lock only this tab.';
  form.reset();
  $('#error').textContent='';
  const [title,hint,button,fields]={
    setup:['Set up Affuros Lock','Use at least 12 characters for recovery. Keep this password somewhere safe.','Enable Affuros Lock',['password','again','pin','repeatPin']],
    unlock:['Unlock this tab','Enter your six-digit PIN. Use Option + U (Alt + U) on the lock screen to unlock once and stop locking.','Unlock',['pin']],
    lock:[state.selected?(website?'Website protected':'Marked for locking'):'This tab is open',lockHint,website?'Lock website':'Lock now',[]],
    reset:['Reset your PIN','Enter your recovery password and choose a new PIN for all tabs.','Save new PIN',['password','pin','repeatPin']],
    unavailable:['Page unavailable','Affuros Lock works on ordinary HTTP and HTTPS pages where extensions are allowed. Try reloading the page.',null,[]]
  }[mode];
  $('h1').textContent=title;
  $('#hint').textContent=hint;
  form.hidden=!button;
  submit.textContent=button;
  change.hidden=mode==='setup';
  change.textContent=mode==='reset'?'Back':mode==='unlock'?'Forgot PIN?':'Reset PIN';
  for(const field of form.querySelectorAll('input')){
    field.parentElement.hidden=field.disabled=!fields.includes(field.name);
  }
  form.querySelector('input:enabled')?.focus();
}
async function load(){
  state=await send({action:'status'});
  applyTheme(state.theme);
  show(state.setup?'setup':!state.supported?'unavailable':state.locked?'unlock':'lock');
}
change.onclick=()=>mode==='reset'?load():show('reset');
form.onsubmit=async e=>{
  e.preventDefault();
  const {password,again,pin,repeatPin}=Object.fromEntries(new FormData(form));
  const error=$('#error');
  if(again!==undefined && password!==again) return error.textContent='Recovery passwords differ.';
  if(repeatPin!==undefined && pin!==repeatPin) return error.textContent='PINs differ.';
  submit.disabled=change.disabled=true;
  error.textContent='';
  try {
    const result=await send({action:mode,id:state.id,password,pin});
    if(result.error) {
      error.textContent=result.error;
      if(mode!=='setup') form.reset();
      form.querySelector('input:enabled')?.focus();
      return;
    }
    form.reset();
    form.hidden=change.hidden=true;
    if(mode==='setup') {
      $('#settings').hidden=false;
      $('#settings').textContent='Lock settings · Selected websites';
    }
    $('h1').textContent='Done';
    $('#hint').textContent=mode==='setup'?'Press Option + L (Alt + L) on a website to protect it across tabs and restarts.':result.done;
    if(mode==='unlock'||mode==='lock') window.close();
  } catch {error.textContent='Could not save changes. Reopen Affuros Lock and try again.';}
  finally {submit.disabled=change.disabled=false;}
};
load().catch(()=>{$('h1').textContent='Reopen Affuros Lock';});

function applyTheme(name){
  document.documentElement.style.cssText=globalThis.affurosPalette(name);
  for(const b of document.querySelectorAll('footer button')) b.setAttribute('aria-pressed',String(b.dataset.theme===name));
}
for(const b of document.querySelectorAll('footer button')) b.onclick=async()=>{
  const result=await send({action:'theme',name:b.dataset.theme});
  applyTheme(result.theme);
};

$('#settings').onclick=()=>chrome.runtime.openOptionsPage();

$('#unselect').onclick=async()=>{
  await send({action:'unselect',id:state.id});
  await load();
};
