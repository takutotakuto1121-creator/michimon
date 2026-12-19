'use strict';
(()=>{
  const get=id=>document.getElementById(id);
  const layer=get('guide-layer'), card=get('guide-card'), ring=layer.querySelector('.guide-ring');
  const panes=[...layer.querySelectorAll('.guide-pane')], phone=get('handset'), viewport=get('screen-viewport');
  const mascot=get('guide-mascot'), avatar=get('guide-avatar'), next=get('guide-next'), reselect=get('guide-reselect');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const focusable='button:not(:disabled),input:not(:disabled),summary,a[href],[tabindex="0"]';
  const steps={
    photo:[1,'upload-zone','写真をえらぼう','気になる場所の写真を選んでね。サンプルでも試せるよ。','サンプルを使う'],
    pending:[1,'cancel-assessment','写真を確認中','判定とキャラを準備しているよ。'],
    evidence:[2,'evidence','判定の理由を見よう','ここを開くと、採点の理由と写真だけでは分からないことが見られるよ。','次へ'],
    chat:[3,'talk-open','キャラと話そう','「チャットする」を押すと、声や文字で質問できるよ。','地図の案内へ'],
    conversation:[3,'talk-panel','声や文字で質問しよう','マイクで話したり、文字を送ったりできるよ。やりとりはチャットに表示するね。','判定へ戻る'],
    record:[4,'record-place','見つけた場所を記録しよう','このボタンから、発見した場所を地図で選べるよ。','地図を開く'],
    locate:[5,'map-select-area','地図で場所を選ぼう','見つけた場所をタップしてね。キーボードなら矢印キーで位置を調整し、Enterで決められるよ。'],
    save:[6,'map-confirm','ピンを立てよう','位置を確認して「ここにピンを立てる」を押してね。','ピンを立てる'],
    done:[7,null,'地図に記録できたよ','ピンを押すと、見つけたものを確認できるよ。','ツアーを終える']
  };
  let active=false, step, target, savedId, restoreFocus, frame, request, animation, speech, loaded=false;
  const busy=new Set();
  let revealHold;

  function setBusy(kind,value){
    if(value) busy.add(kind);
    else busy.delete(kind);
    mascot.classList.toggle('is-busy',busy.size>0);
    if(busy.size>0) animation?.pause();
    else syncAnimation();
  }

  document.addEventListener('michimon:guide-busy',({detail})=>{
    setBusy(detail?.kind||'result',!!detail?.active);
  });

  function play(){
    if(!animation&&window.lottie){
      animation=window.lottie.loadAnimation({container:avatar,renderer:'svg',loop:true,autoplay:false,
        path:'/assets/michimon-genki.json',rendererSettings:{progressiveLoad:false}});
      animation.addEventListener('DOMLoaded',()=>{
        loaded=true;
        mascot.classList.add('is-loaded');
        syncAnimation();
      });
    }
    syncAnimation();
  }
  function syncAnimation(){
    if(!loaded) return;
    if(reduced.matches) animation.goToAndStop(0,true);
    else if(layer.hidden||document.hidden) animation.pause();
    else animation.play();
  }
  function box(node,left,top,width,height){
    Object.assign(node.style,{left:left+'px',top:top+'px',width:Math.max(0,width)+'px',height:Math.max(0,height)+'px'});
  }
  const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
  function draw(){
    if(layer.hidden) return;
    const bounds=phone.getBoundingClientRect(), scroller=viewport.getBoundingClientRect();
    const rect=target?.getBoundingClientRect();
    const visible=rect?.width>0&&rect.bottom>scroller.top&&rect.top<scroller.bottom;
    const left=visible?Math.max(bounds.left,rect.left-3):bounds.left;
    const right=visible?Math.min(bounds.right,rect.right+3):bounds.left;
    const top=visible?Math.max(scroller.top,rect.top-3):bounds.top;
    const bottom=visible?Math.min(scroller.bottom,rect.bottom+3):bounds.top;
    box(panes[0],bounds.left,bounds.top,bounds.width,top-bounds.top);
    box(panes[1],bounds.left,top,left-bounds.left,bottom-top);
    box(panes[2],right,top,bounds.right-right,bottom-top);
    box(panes[3],bounds.left,bottom,bounds.width,bounds.bottom-bottom);
    ring.hidden=!visible;
    box(ring,left,top,right-left,bottom-top);

    const footer=card.offsetHeight, size=mascot.offsetWidth, gap=8;
    const cardTop=bounds.bottom-footer-gap;
    card.style.left=bounds.left+gap+'px';
    card.style.top=cardTop+'px';
    const x=clamp((left+right-size)/2,bounds.left+gap,bounds.right-size-gap);
    const y=clamp((top+bottom-size)/2,scroller.top,cardTop-size-gap);
    const nearby=[[right+gap,y],[left-size-gap,y],[x,bottom+gap],[x,top-size-gap]];
    const position=visible&&nearby.find(([a,b])=>a>=bounds.left+gap&&a+size<=bounds.right-gap&&
      b>=scroller.top&&b+size<=cardTop-gap);
    const [petX,petY]=position||[bounds.left+gap+3,cardTop+(footer-size)/2];
    mascot.style.transform='translate('+petX+'px,'+petY+'px)';
  }
  function schedule(){cancelAnimationFrame(frame);frame=requestAnimationFrame(draw);}

  function controls(root){
    if(!root) return [];
    return [root,...root.querySelectorAll(focusable)].filter(node=>node.matches(focusable)&&node.getClientRects().length);
  }

  function show(name){
    if(!active) return;
    cancelAnimationFrame(request);
    request=requestAnimationFrame(()=>{
      step=name;
      if(!name){
        layer.hidden=true;
        viewport.style.removeProperty('--guide-space');
        syncAnimation();
        return;
      }
      const [number,id,title,copy,action]=steps[name];
      const wasVisible=!layer.hidden;
      target=id?get(id):[...get('map-pins').children].find(pin=>pin.dataset.discovery===savedId);
      layer.hidden=false;
      phone.classList.toggle('guide-map-select',name==='locate');
      get('guide-progress').textContent=number+' / 7';
      get('guide-title').textContent=title;
      get('guide-copy').textContent=copy;
      next.hidden=!action;
      next.textContent=action||'';
      reselect.hidden=name!=='save';
      fitFooter();
      target?.scrollIntoView({block:name==='conversation'?'start':'center',inline:'nearest'});
      (controls(target)[0]||controls(card)[0])?.focus({preventScroll:true});
      draw();
      play();
      speech?.cancel();
      if(wasVisible&&!reduced.matches){
        speech=get('guide-copy').animate([{opacity:0},{opacity:1}],{delay:245,duration:120,fill:'backwards'});
      }
    });
  }
  function fitFooter(){
    card.style.width=Math.max(0,phone.getBoundingClientRect().width-16)+'px';
    viewport.style.setProperty('--guide-space',(card.offsetHeight+17)+'px');
  }
  function close(){
    if(!active) return;
    active=false;
    clearTimeout(revealHold);
    cancelAnimationFrame(request);
    speech?.cancel();
    layer.hidden=true;
    viewport.style.removeProperty('--guide-space');
    phone.classList.remove('guide-map-select');
    syncAnimation();
    restoreFocus?.focus({preventScroll:true});
  }

  get('start-guide').addEventListener('click',()=>{
    if(active){close();return;}
    restoreFocus=document.activeElement;
    active=true;step=null;target=null;savedId=null;
    play();
    if(get('register-screen').hidden) get('photo-tab').click();
    else show('photo');
  });
  get('end-guide').addEventListener('click',close);
  reselect.addEventListener('click',()=>show('locate'));
  next.addEventListener('click',()=>{
    switch(step){
      case 'photo':get('photos').querySelector('button[value="road"]').click();break;
      case 'evidence':show(get('talk-open').hidden?'record':'chat');break;
      case 'chat':show('record');break;
      case 'conversation':get('talk-back').click();break;
      case 'record':get('record-place').click();break;
      case 'save':get('map-confirm').click();break;
      case 'done':close();break;
    }
  });
  document.addEventListener('michimon:screen',({detail})=>{
    if(detail.page==='register') show('photo');
    if(detail.page==='pending') show('pending');
    if(detail.page==='result') show(null);
    if(detail.page==='map') detail.report?show('locate'):close();
  });
  document.addEventListener('michimon:reveal-end',()=>{
    clearTimeout(revealHold);
    revealHold=setTimeout(()=>show('evidence'),3000);
  });
  document.addEventListener('michimon:tour',()=>{
    if(step==='chat'&&!get('talk-panel').hidden) show('conversation');
    else if(step==='conversation'&&get('talk-panel').hidden) show('record');
  });
  document.addEventListener('michimon:map-selection',({detail})=>{
    if(detail.saved){savedId=detail.id;show('done');}
    else show('save');
  });
  phone.addEventListener('click',event=>{
    if(event.isTrusted&&!layer.hidden&&!target?.contains(event.target)){
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  },true);
  document.addEventListener('keydown',event=>{
    if(!active) return;
    if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();close();return;}
    if(event.key!=='Tab'||layer.hidden) return;
    const items=[...controls(target),...controls(card)];
    const current=items.indexOf(document.activeElement), offset=event.shiftKey?-1:1;
    const nextIndex=current<0?(event.shiftKey?items.length-1:0):(current+offset+items.length)%items.length;
    event.preventDefault();
    items[nextIndex]?.focus();
  },true);
  get('evidence').addEventListener('toggle',schedule);
  viewport.addEventListener('scroll',schedule);
  window.addEventListener('resize',()=>{
    if(layer.hidden) return;
    fitFooter();
    schedule();
  });
  document.addEventListener('visibilitychange',syncAnimation);
  reduced.addEventListener('change',syncAnimation);
  play();
})();
