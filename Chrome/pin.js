'use strict';
const form=document.querySelector('form');
const field=document.querySelector('input');
const feedback=document.querySelector('[role=alert]');
const button=document.querySelector('button');
const focusPin=()=>{if(!document.hidden && !form.hidden) field.focus({preventScroll:true});};
let stop=false,website=false;

function intent(permanent) {
  stop=permanent;
  button.textContent=stop?'Unlock and stop locking':'Unlock';
  document.querySelector('label').textContent=stop?(website?'Enter PIN to stop locking this website':'Enter PIN once to stop locking this tab'):'Enter your six-digit PIN';
  focusPin();
}
chrome.runtime.onMessage.addListener(m=>{if(m.intent && m.forTab===tabId) intent(m.intent==='stop');});
let tabId;
async function showPin(){
  const state=await chrome.runtime.sendMessage({action:'checkPinFrame'});
  if(!state) return;
  website=state.website;
  tabId=state.id;
  document.documentElement.style.cssText=globalThis.affurosPalette(state.theme);
  form.hidden=false;
  focusPin();
}
document.addEventListener('visibilitychange',()=>{
  intent(false);
  field.value='';
  feedback.textContent='';
  focusPin();
});
window.addEventListener('focus',focusPin);
window.addEventListener('keydown',e=>{
  if(e.altKey && !e.shiftKey && !e.metaKey && !e.ctrlKey && ['KeyL','KeyU'].includes(e.code)){
    e.preventDefault();
    intent(e.code==='KeyU');
    field.select();
  }
});
field.oninput=()=>{field.value=field.value.replace(/[^0-9]/g,'');feedback.textContent='';};
form.onsubmit=async e=>{
  e.preventDefault();
  if(button.disabled) return;
  button.disabled=true;
  const pin=field.value;
  field.value='';
  try{
    const result=await chrome.runtime.sendMessage({action:'unlock',pin,stop});
    feedback.textContent=result?.error || '';
  }catch{feedback.textContent='Use the toolbar to unlock.';}
  finally{button.disabled=false;focusPin();}
};
chrome.storage.onChanged.addListener(changes=>{
  if(changes.theme) document.documentElement.style.cssText=globalThis.affurosPalette(changes.theme.newValue);
});
showPin().catch(()=>{});
