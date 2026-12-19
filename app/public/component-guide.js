'use strict';

(()=>{
  const layer=document.getElementById('part-layer'), toggle=document.getElementById('component-toggle');
  const status=document.getElementById('part-status');
  const query=new URLSearchParams(location.search).get('guide');
  const parts=Array.from(document.querySelectorAll('[data-fid]'));
  let mode=query==='2'?2:query==='1'?1:0, editingPending=false;

  function visibleRect(part){
    const rect=part.getBoundingClientRect();
    const viewport=part.closest('.screen-viewport')?.getBoundingClientRect();
    const top=Math.max(rect.top,viewport?.top ?? 0);
    const bottom=Math.min(rect.bottom,viewport?.bottom ?? innerHeight);
    if(!rect.width || bottom<=top || top>=innerHeight) return null;
    return {top,left:rect.left};
  }

  async function copy(code){
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      const input=document.createElement('textarea');
      input.value=code;
      input.className='sr-only';
      document.body.append(input);
      input.select();
      const copied=document.execCommand('copy');
      input.remove();
      status.textContent=copied?code+' をコピーしました。':code;
      return;
    }
    status.textContent=code+' をコピーしました。';
  }

  function render(){
    editingPending=false;
    layer.replaceChildren();
    layer.hidden=mode===0;
    toggle.textContent=['機能ID','機能ID：区画','機能ID：すべて'][mode];
    toggle.setAttribute('aria-pressed',String(mode!==0));
    const labels=[];
    for(const part of parts){
      const level=part.dataset.level==='1'?1:2;
      const rect=visibleRect(part);
      part.classList.toggle('part-outline',Boolean(rect)&&mode>=level);
      if(!rect||mode<level) continue;
      const label=document.createElement('button');
      label.type='button';
      label.className='part-label';
      label.dataset.level=level;
      label.textContent=part.dataset.fid;
      label.title=part.dataset.fid+' をコピー';
      label.style.left=rect.left+'px';
      label.style.top=Math.max(0,rect.top-(part===toggle?10:0))+'px';
      label.addEventListener('click',()=>copy(part.dataset.fid));
      labels.push(label);
    }
    layer.append(...labels);
  }

  function update(){
    if(editingPending||mode===0) return;
    editingPending=true;
    requestAnimationFrame(render);
  }
  function cycle(){mode=(mode+1)%3;render();}
  toggle.addEventListener('click',cycle);
  document.addEventListener('keydown',event=>{
    if(event.altKey&&event.shiftKey&&event.code==='KeyG'){event.preventDefault();cycle();}
  });
  document.addEventListener('michimon:screen',update);
  document.addEventListener('michimon:tour',update);
  document.addEventListener('scroll',update,true);
  document.addEventListener('toggle',update,true);
  window.addEventListener('resize',update);
  const layout=document.querySelector('.app-frame');
  if(layout) new ResizeObserver(update).observe(layout);
  render();
})();
