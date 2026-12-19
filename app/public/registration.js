'use strict';
(()=>{
  const el=id=>document.getElementById(id);
  const viewport=el('screen-viewport'), input=el('photo-file'), photo=el('photo'), stage=el('stage'), face=el('face');
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const pages={register:el('register-screen'),pending:el('pending-screen'),result:el('result-screen'),map:el('map-screen')};
  const sampleMedia={sign:'stop-sign',road:'road-depression'};
  const generateFace=el('generate-face');
  let controller, operation=0, previewUrl, result, currentSample, timer, mouthTimer, speaker, audioContext;
  let voiceHeard=false;
  const animations={};
  let happy=false;
  let pendingLocationReport=null;
  const conversation=window.createMichimonConversation({results,stopIntro,setMood,setMouth});
  let backend=false, maxImageSize=1440;

  async function loadConfig(){
    if(location.protocol==='file:'){
      el('mode-note').textContent='写真登録には、みちもんのローカルサーバーを起動してください。';
      return;
    }
    try{
      const response=await fetch('/api/config');
      if(!response.ok) return;
      const config=await response.json();
      const {foundry,faceEnabled}=config;
      if(config.maxImageSize===224) maxImageSize=224;
      backend=true;
      el('face-option').hidden=!faceEnabled;
      generateFace.checked=!!faceEnabled;
      const updateNote=()=>{
        const assessment=foundry?'判定のため、位置情報を除いた登録写真を Azure Foundry に送信します。':
          '登録写真の判定は保留です。サンプルは判定例を表示します。';
        const drawing=generateFace.checked?'顔の生成には、位置情報を除いた写真（サンプルを含む）を OpenAI に送信します。':
          faceEnabled?'顔の生成はオフです。':'顔の生成はオフです（APIキー未設定）。';
        el('mode-note').textContent=assessment+drawing;
      };
      generateFace.addEventListener('change',updateNote);
      updateNote();
    }catch{}
  }

  function display(page,report=null){
    for(const [name,node] of Object.entries(pages)) if(node) node.hidden=name!==page;
    viewport.scrollTop=0;
    document.dispatchEvent(new CustomEvent('michimon:screen',{detail:{page,report}}));
    if(page==='result') el('result-title').focus({preventScroll:true});
    if(page==='register') el('photo-title').focus({preventScroll:true});
    if(page==='map'){
      el('map-tab').setAttribute('aria-current','page');
      el('photo-tab').removeAttribute('aria-current');
      el('map-title').focus({preventScroll:true});
    }else{
      el('photo-tab').setAttribute('aria-current','page');
      el('map-tab')?.removeAttribute('aria-current');
    }
  }

  function stopIntro(){
    voiceHeard=true;
    clearInterval(mouthTimer);
    if(speaker instanceof HTMLAudioElement){speaker.onended=null;speaker.pause();}
    else if(speaker) window.speechSynthesis?.cancel();
    speaker=null;
    animations.mouth?.goToAndStop(0,true);
  }

  function stop(){
    clearTimeout(timer);
    el('reveal').hidden=true;
    stopIntro();
    conversation.reset();
    happy=false;
    stage.classList.remove('talk-happy');
    clearFace();
    face.hidden=true;
  }

  function clearFace(){
    for(const key of Object.keys(animations)){
      animations[key].destroy();
      delete animations[key];
    }
  }

  function clearPhoto(){
    photo.removeAttribute('src');
    el('preview').removeAttribute('src');
    if(previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl=null;
    result=null;
  }

  function reset(){
    operation++;
    controller?.abort();
    stop();
    clearPhoto();
    input.value='';
    el('register-error').hidden=true;
    el('evidence').open=true;
    display('register');
  }

  function openMap(report=null){
    operation++;
    controller?.abort();
    stop();
    clearPhoto();
    input.value='';
    display('map',report);
  }

  function unlockSound(){
    try{
      const Context=window.AudioContext||window.webkitAudioContext;
      if(Context){audioContext ||= new Context();audioContext.resume().catch(()=>{});}
    }catch{}
  }

  function chime(rank){
    if(audioContext?.state!=='running'||!rank) return;
    const notes={SS:[523,659,784,1047,1319],S:[523,659,784,1047],A:[523,659,784],B:[523,659],C:[523]};
    notes[rank]?.forEach((frequency,index)=>{
      const start=audioContext.currentTime+index*.075;
      const oscillator=audioContext.createOscillator(), gain=audioContext.createGain();
      oscillator.frequency.value=frequency;
      gain.gain.setValueAtTime(.04,start);
      gain.gain.exponentialRampToValueAtTime(.001,start+.21);
      oscillator.connect(gain).connect(audioContext.destination);
      oscillator.start(start);oscillator.stop(start+.22);
    });
  }

  function setMouth(shape){
    if(!motion.matches) animations.mouth?.goToAndStop([5,10,15][shape]||0,true);
  }

  function animateMouth(){
    if(motion.matches) return;
    clearInterval(mouthTimer);
    const frames=[5,10,15,10,5,15,10,5];
    let i=0;
    mouthTimer=setInterval(()=>animations.mouth?.goToAndStop(frames[i++%frames.length],true),95);
  }

  function guideBusy(kind,active){
    document.dispatchEvent(new CustomEvent('michimon:guide-busy',{detail:{kind,active}}));
  }

  function speak(id){
    if(id!==operation||voiceHeard) return;
    voiceHeard=true;
    guideBusy('speech',true);
    const ended=()=>{
      if(id!==operation) return;
      clearInterval(mouthTimer);
      if(result.intro) setMouth(0);
      else animations.mouth?.goToAndStop(0,true);
      speaker=null;
      guideBusy('speech',false);
    };
    const browserSpeak=()=>{
      if(id!==operation||!window.speechSynthesis){guideBusy('speech',false);return;}
      const voice=window.speechSynthesis.getVoices().find(item=>item.localService&&item.lang.startsWith('ja'));
      if(!voice){guideBusy('speech',false);return;}
      const speech=new SpeechSynthesisUtterance(result.line);
      speech.voice=voice;speech.lang='ja-JP';speech.onstart=()=>{if(id===operation && speaker===speech) animateMouth();};speech.onend=ended;speech.onerror=ended;
      speaker=speech;window.speechSynthesis.speak(speech);
    };
    const audio=result.intro?.audio || (!result.talk && currentSample?'assets/'+sampleMedia[currentSample]+'.wav':result.audio);
    if(audio){
      const clip=new Audio(audio);
      speaker=clip;clip.onended=ended;
      clip.play().then(()=>{
        if(id!==operation || speaker!==clip) return;
        if(result.intro) mouthTimer=setInterval(()=>{
          const index=Math.floor(clip.currentTime/(result.intro.step||.06));
          setMouth(result.intro.shapes?.[index]??0);
        },40);
        else animateMouth();
      }).catch(()=>{if(speaker===clip && !result.intro) browserSpeak();});
    }else browserSpeak();
  }

  function reveal(id){
    const rank=result.rank|| (result.status==='no_damage'?'なし':'保留');
    const node=el('reveal');
    node.dataset.rank=rank;
    node.classList.toggle('quick',!!result.pending);
    el('reveal-rank').textContent=result.rank?rank+'!!':rank;
    node.hidden=false;
    guideBusy('reveal',true);
    chime(result.rank);
    speak(id);
    timer=setTimeout(()=>{
      node.hidden=true;
      face.hidden=false;
      guideBusy('reveal',false);
      conversation.configure(result.talk);
      document.dispatchEvent(new Event('michimon:reveal-end'));
    },motion.matches?850:result.pending?1000:1750);
  }

  function updateFace(id,requested){
    el('provider').textContent={sample:'サンプルの判定例',foundry:'AIによる確認の目安',local:'登録済み・判定保留'}[result.provider]||'確認結果';
    el('provider').classList.toggle('drawing',!!result.pending);
    if(result.pending){
      el('provider').textContent+=result.face?' · 仮の顔です。目と口を生成中':' · 顔の位置と表情を決めています';
    }else if(result.face?.source==='generated'){
      el('provider').textContent+=result.face.placement==='default'?' · 顔を生成（仮の位置）':' · この写真から顔を生成';
    }else if(requested){
      const fallback={reference:'お手本の顔',saved:'保存済みの顔'}[result.face?.source]||'標準の顔';
      el('provider').textContent+=' · 生成できなかったため'+fallback+'を表示';
    }
    clearFace();
    if(result.face || !result.pending) loadFace();
    placeFace();
    if(el('reveal').hidden && !result.pending) conversation.configure(result.talk);
  }

  function render(id,requested){
    const rank=result.rank|| (result.status==='no_damage'?'なし':'保留');
    el('rank').textContent=rank;
    el('rank').parentElement.dataset.rank=rank;
    el('category-label').textContent=result.title;
    el('score').textContent=result.rank?'起こりやすさ '+result.likelihood+' × 被害 '+result.impact+' ＝ '+result.score+'点':
      result.status==='no_damage'?'明瞭な異状は見当たりませんでした。':'現時点の写真では判定できません。';
    el('line').textContent=result.line;
    el('reason').textContent=[result.observed,result.reason].filter(Boolean).join(' ');
    el('unknown').textContent=result.unknown;
    el('sources').replaceChildren(...result.sources.flatMap(item=>{
      let url;
      try{url=new URL(item.url);}catch{return [];}
      if(url.protocol!=='https:'&&url.protocol!=='http:') return [];
      if(item.page) url.hash='page='+item.page;
      const li=document.createElement('li'), link=document.createElement('a');
      link.href=url.href;link.target='_blank';link.rel='noopener';
      link.textContent=item.name+(item.page?' p.'+item.page:'');
      li.append(link);return [li];
    }));
    display('result');
    updateFace(id,requested);
    if(!result.pending) reveal(id);
  }

  function setMood(mood){
    if(happy===(mood==='happy')) return;
    happy=mood==='happy';
    stage.classList.toggle('talk-happy',happy);
    if(result?.face?.happy){
      clearFace();
      loadFace();
      placeFace();
    }
  }

  function loadFace(){
    if(!window.lottie) return;
    const drawing=happy && result.face?.happy ? result.face.happy : result.face;
    face.classList.toggle('custom',!!drawing);
    function load(id,data){
      const part=el(id);
      part.style.aspectRatio=data.w+' / '+data.h;
      animations[id]=lottie.loadAnimation({container:part,renderer:'svg',loop:id!=='mouth',
        autoplay:id!=='mouth'&&!motion.matches,animationData:data});
    }
    if(drawing){
      load('paired-eyes',drawing.eyes);
      load('mouth',drawing.mouth);
    }else{
      load('left-eye',MichimonAnimations.eye());
      load('right-eye',MichimonAnimations.eye());
      load('mouth',MichimonAnimations.mouth());
    }
  }

  function placeFace(){
    if(!photo.naturalWidth||pages.result.hidden||!result) return;
    const ratio=photo.naturalWidth/photo.naturalHeight;
    const width=Math.min(stage.clientWidth,stage.clientHeight*ratio), height=width/ratio;
    const left=(stage.clientWidth-width)/2, top=(stage.clientHeight-height)/2;
    const position=(id,x,y,scale,tilt)=>{
      const part=el(id);
      part.style.left=left+width*x+'px';
      part.style.top=top+height*y+'px';
      part.style.width=width*scale+'px';
      part.style.transform='translate(-50%, -50%) rotate('+tilt+'deg)';
    };
    const at=result.face?.layout;
    if(at){
      position('paired-eyes',at.eye_x,at.eye_y,at.eye_w,at.tilt);
      // ai/face/lottie_face.py の口のキャンバスには左右の余白がある。
      position('mouth',at.mouth_x,at.mouth_y,at.mouth_w[2]*1.6,at.tilt);
      return;
    }
    const sign=result.category==='sign';
    const region=result.region||{x:.29,y:.35,w:.42,h:.34};
    const relative=(id,x,y,w,tilt)=>position(id,region.x+region.w*x,region.y+region.h*y,region.w*w,tilt);
    relative('left-eye',.26,sign?.03:.2,sign?.42:.32,4);
    relative('right-eye',.74,sign?.03:.2,sign?.42:.32,-8);
    relative('mouth',.5,sign?.60:.73,sign?.49:.36,0);
  }

  async function jpeg(file,maxSize=1440){
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)) throw new Error('JPEG・PNG・WebPの写真を選んでください。');
    if(file.size>20*1024*1024) throw new Error('20 MB以下の写真を選んでください。');
    let image;
    try{image=await createImageBitmap(file);}catch{throw new Error('写真を開けませんでした。別の画像で試してください。');}
    try{
      const scale=Math.min(1,maxSize/Math.max(image.width,image.height));
      const canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(image.width*scale));
      canvas.height=Math.max(1,Math.round(image.height*scale));
      const ctx=canvas.getContext('2d',{alpha:false});
      ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(image,0,0,canvas.width,canvas.height);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.85));
      if(!blob) throw new Error('写真の処理に失敗しました。');
      return blob;
    }finally{image.close();}
  }

  async function* results(response){
    if(!response.headers.get('content-type')?.startsWith('application/x-ndjson')){
      const data=await response.json();
      if(!response.ok) throw new Error(data.error||'写真を確認できませんでした。');
      yield data;
      return;
    }
    const reader=response.body.getReader(), decoder=new TextDecoder();
    let buffer='';
    while(true){
      const {done,value}=await reader.read();
      if(done) break;
      buffer+=decoder.decode(value,{stream:true});
      const lines=buffer.split('\n');
      buffer=lines.pop();
      for(const line of lines) if(line) yield JSON.parse(line);
    }
    buffer+=decoder.decode();
    if(buffer) yield JSON.parse(buffer);
  }

  async function register({file,sample}){
    if(!backend){
      el('register-error').textContent='ローカルサーバーを起動してから写真登録を開いてください。';
      el('register-error').hidden=false;
      return;
    }
    unlockSound();stop();clearPhoto();
    const id=++operation;
    controller?.abort();controller=new AbortController();
    currentSample=sample;
    el('register-error').hidden=true;
    const requested=generateFace.checked;
    el('pending-message').textContent=requested?'この子はどんな表情かな？ 写真に合わせて目と口を描いています。':'判定とキャラクターを準備しています。';
    display('pending');
    // 画面を切り替えると stop() が動くので、その後で「まだ声を流していない」に戻す
    voiceHeard=false;
    try{
      const preview=file?await jpeg(file):null;
      const image=preview&&maxImageSize<1440?await jpeg(file,maxImageSize):preview;
      if(id!==operation) return;
      previewUrl=preview?URL.createObjectURL(preview):null;
      const src=previewUrl||'assets/'+sampleMedia[sample]+'.jpg';
      el('preview').src=src;
      const headers={};
      if(image) headers['Content-Type']='image/jpeg';
      if(requested){
        headers['X-Michimon-Face']='generate';
        if(window.TextDecoderStream) headers.Accept='application/x-ndjson';
      }
      const response=await fetch(sample?'/api/sample/'+sample:'/api/assessment',{
        method:sample&&!requested?'GET':'POST',headers,body:image,signal:controller.signal
      });
      for await(const data of results(response)){
        if(id!==operation) return;
        const wasPending=result?.pending;
        result=data;
        if(pages.result.hidden){
          photo.src=src;
          render(id,requested);
        }else {
          el('line').textContent=result.line;
          updateFace(id,requested);
          if(wasPending && !result.pending) reveal(id);
        }
      }
      if(id===operation && (!result||result.pending)) throw new Error('生成中に通信が切れました。');
    }catch(error){
      if(id!==operation) return;
      if(result?.pending){
        result.pending=false;
        updateFace(id,requested);
        reveal(id);
        return;
      }
      stop();clearPhoto();
      el('register-error').textContent=error.message;
      el('register-error').hidden=false;
      input.value='';
      display('register');
    }
  }

  input.addEventListener('change',()=>{if(input.files[0]) register({file:input.files[0]});});
  for(const button of el('photos').querySelectorAll('button')) button.addEventListener('click',()=>register({sample:button.value}));
  for(const id of ['photo-tab','cancel-assessment','another-photo']) el(id).addEventListener('click',reset);
  el('map-tab')?.addEventListener('click',()=>openMap());
  document.addEventListener('michimon:screen',event=>{
    if(event.detail.page && event.detail.page !== 'result') stop();
  });
  window.addEventListener('pagehide',()=>{stopIntro();conversation.reset();});
  el('record-place')?.addEventListener('click',()=>{
    if(!result) return;
    pendingLocationReport={
      title:result.title,category:result.category,
      rank:result.rank||(result.status==='no_damage'?'ランクなし':'判定保留'),
      example:result.provider==='sample'
    };
    el('record-location-form').querySelector('[value="demo"]').checked=true;
    el('record-location-name').textContent=pendingLocationReport.title;
    el('record-location-dialog').showModal();
  });
  const closeLocationDialog=()=>el('record-location-dialog').close();
  el('record-location-close').addEventListener('click',closeLocationDialog);
  el('record-location-cancel').addEventListener('click',closeLocationDialog);
  el('record-location-dialog').addEventListener('click',event=>{
    if(event.target===el('record-location-dialog')) closeLocationDialog();
  });
  el('record-location-form').addEventListener('submit',event=>{
    event.preventDefault();
    if(!pendingLocationReport) return;
    const point={
      ...pendingLocationReport,
      id:crypto.randomUUID?.()||String(Date.now()),
      lat:35.69250,
      lon:139.78024
    };
    try{
      const saved=JSON.parse(localStorage.getItem('michimon.discoveries.v1')||'[]');
      const points=Array.isArray(saved)?saved:[];
      localStorage.setItem('michimon.discoveries.v1',JSON.stringify([point,...points]));
      el('record-status').textContent='デモのサンプル地点に記録しました。';
      el('record-place').textContent='地図に記録済み';
      closeLocationDialog();
      document.dispatchEvent(new CustomEvent('michimon:map-selection',{detail:{saved:true,id:point.id}}));
    }catch{
      el('record-status').textContent='ブラウザに発見場所を保存できませんでした。';
    }
  });
  photo.addEventListener('load',placeFace);
  new ResizeObserver(placeFace).observe(stage);
  window.speechSynthesis?.getVoices();
  loadConfig();
})();
