(()=>{
  if(globalThis.tabLockInstalled) return;
  globalThis.tabLockInstalled=true;
  // Disabling the extension invalidates the old PIN frame but can leave its host.
  const hostTag='affuros-lock-cover-7cf48e31';
  document.documentElement?.querySelectorAll(':scope > '+hostTag).forEach(node=>node.remove());
  let host,dialog,frame,wanted=false,version=0;
  let pageToken=crypto.getRandomValues(new Uint32Array(4)).join('-');
  let veil;
  function conceal(){
    if(!document.documentElement||veil)return;
    veil=document.createElement('style');
    veil.textContent='html{opacity:0!important}';
    document.documentElement.append(veil);
  }
  conceal();
  const watcher=new MutationObserver(conceal);
  if(!veil)watcher.observe(document,{childList:true});
  function reveal(){watcher.disconnect();veil?.remove();veil=null;}
  setTimeout(reveal,3000);
  let theme='vesper';
  function render(lock,name=theme) {
    theme=name;
    if(dialog) dialog.style.cssText=globalThis.affurosPalette(theme);
    wanted=lock;
    if(!lock) {
      dialog?.close(); host?.remove(); host=dialog=frame=null;
      return;
    }
    if(dialog?.open) {
      if(!document.hidden) frame?.contentWindow?.focus();
      return;
    }
    if(!document.documentElement) return;
    host=document.createElement(hostTag);
    host.style.cssText='all:initial!important;display:block!important';
    const root=host.attachShadow({mode:'closed'});
    const style=document.createElement('style');
    style.textContent=`
      dialog::backdrop{background:#100e19}
      dialog{box-sizing:border-box;position:fixed;inset:0;margin:0;max-width:none;max-height:none;width:100%;height:100%;border:0;display:grid;place-content:center;justify-items:center;text-align:center;padding:24px;background:radial-gradient(ellipse at center,var(--af-surface),var(--af-bg) 72%);color:var(--af-ink);font:16px/1.6 system-ui}
      i{display:grid;place-items:center;position:relative;width:86px;height:86px;border:1px solid currentColor;border-radius:100% 0 50% 50%;transform:rotate(-45deg);color:var(--af-accent);margin:34px auto 26px;box-shadow:0 0 0 7px var(--af-surface),0 0 0 8px currentColor}
      i:before{content:'✧';font:54px Georgia,serif;transform:rotate(45deg)}
      small{letter-spacing:4px;font:600 12px Georgia,serif;letter-spacing:4px;color:var(--af-accent)}
      strong{font:clamp(38px,6vw,72px)/1.15 Georgia,serif;letter-spacing:-.035em;margin:12px auto 18px}
      iframe{border:0;width:min(310px,82vw);height:158px}
      span{color:var(--af-muted);max-width:360px;font-size:13px}
      @media(max-height:550px){i{display:none}strong{font-size:32px;margin:6px auto}dialog{padding:8px;place-content:safe center}}
      @media(prefers-reduced-motion:no-preference){strong,span,small{animation:appear .32s ease-out} @keyframes appear{from{opacity:0;transform:translateY(7px)}}}
    `;
    dialog=document.createElement('dialog');
    const heading=document.createElement('strong'), hint=document.createElement('span');
    heading.textContent='Tab locked';
    hint.textContent='Forgot your PIN? Open Affuros Lock in the toolbar.';
    dialog.style.cssText=globalThis.affurosPalette(theme);
    const brand=document.createElement('small');
    brand.textContent='AFFUROS LOCK';
    frame=document.createElement('iframe');
    frame.title='Affuros Lock PIN';
    frame.src=chrome.runtime.getURL('pin.html');
    frame.addEventListener('load',()=>{
      if(!document.hidden) frame?.contentWindow?.focus();
    });
    dialog.append(document.createElement('i'),brand,heading,frame,hint);
    dialog.addEventListener('cancel',e=>e.preventDefault());
    root.append(style,dialog);
    document.documentElement.append(host);
    dialog.showModal();
  }
  async function refresh(){
    const token=++version;
    try {
      const result=await chrome.runtime.sendMessage({action:'check',token:pageToken});
      if(token===version) render(result.lock,result.theme);
    } catch {} finally {if(token===version)reveal();}
  }
  chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
    if(msg.recheck){refresh();return;}
    if(msg.probe) {reply(true); return;}
    if(typeof msg.lock==='boolean') {version++;render(msg.lock,msg.theme);reveal();}
  });
  document.addEventListener('DOMContentLoaded',()=>render(wanted),{once:true});
  window.addEventListener('keydown',event=>{
    if(event.isTrusted && !event.repeat && event.altKey && !event.shiftKey && !event.ctrlKey &&
       !event.metaKey && ['KeyL','KeyU'].includes(event.code)) {
      chrome.runtime.sendMessage({action:event.code==='KeyU'?'option-stop':'option-lock'}).catch(()=>{});
    }
  },true);
  window.addEventListener('pageshow',e=>{
    if(e.persisted)pageToken=crypto.getRandomValues(new Uint32Array(4)).join('-');
    refresh();
  });
  document.addEventListener('visibilitychange',refresh);
  refresh();
})();
