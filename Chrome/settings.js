'use strict';
const form=document.querySelector('form');
const delay=document.querySelector('#delay');
const pin=document.querySelector('#pin');
const notice=document.querySelector('#status');
const button=document.querySelector('button');
const scope=document.querySelector('#scope');
scope.onchange=delay.onchange=()=>{
  notice.textContent='';
  document.querySelector('#when').hidden=scope.value==='manual';
  const info={
    sites:'Option + L (Alt + L) protects this exact hostname in every tab. New visits and reloads always require your PIN. The delay applies only when switching tabs. Option + U removes protection for the website. Changing modes clears saved websites.',
    manual:'Switch freely. Unlock once to keep the tab open.',
    selected:'Use Option + L (Alt + L) or Lock now to mark a tab. After you unlock it, only marked tabs lock again on switch. Chrome matches restored tabs by address and position. Option + U (Alt + U) removes a mark. Changing modes clears marks.',
    all:'Option + U (Alt + U) excludes a tab from locking, including matching restored tabs. Option + L adds it back. Changing modes clears exceptions.'
  };
  document.querySelector('#help').textContent=info[scope.value]+
    (scope.value!=='manual' && delay.value!=='0'?' Return before the timer expires to cancel it.':'');
};
chrome.runtime.sendMessage({action:'status'}).then(state=>{
  document.documentElement.style.cssText=globalThis.affurosPalette(state.theme);
  if(state.setup) {
    notice.textContent='Set up your PIN from the Affuros Lock toolbar button, then reload this page.';
    return;
  }
  form.hidden=false;
  scope.value=state.scope;
  delay.value=String(Math.max(0,state.seconds));
  delay.onchange();
});
form.onsubmit=async e=>{
  e.preventDefault();
  button.disabled=scope.disabled=delay.disabled=true;
  notice.textContent='';
  try {
    const result=await chrome.runtime.sendMessage({action:'saveDelay',scope:scope.value,seconds:scope.value==='manual'?-1:Number(delay.value),pin:pin.value});
    notice.textContent=result.done||result.error;
    if(result.error) pin.focus();
  }catch{notice.textContent='Could not save. Please try again.';}
  finally{pin.value='';button.disabled=scope.disabled=delay.disabled=false;}
};
