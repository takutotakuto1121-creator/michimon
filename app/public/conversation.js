'use strict';

window.createMichimonConversation=({results,stopIntro,setMood,setMouth})=>{
  const el=id=>document.getElementById(id);
  const panel=el('talk-panel'), log=el('talk-log'), input=el('talk-text');
  const micStart=el('talk-mic-start'), micStop=el('talk-mic-stop');
  const level=el('talk-input-level'), levelFill=el('talk-level-fill');
  const status=el('talk-status');
  const AudioContextClass=window.AudioContext||window.webkitAudioContext;
  const supported=!!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder && AudioContextClass);
  const hint=supported?'「録音開始」を押して話し、「録音終了」で送信できます。':'マイクが使えないため、文字で話しかけてください。';
  let role,history=[],turn=0,request,recording,clip,reading,mouthTimer;
  let audioContext;
  micStart.hidden=micStop.hidden=!supported;

  function state(message=hint,error=false){
    status.textContent=message;
    status.classList.toggle('error',error);
  }

  function add(who,text){
    const bubble=document.createElement('p');
    bubble.className=who;
    bubble.textContent=text;
    bubble.setAttribute('aria-label',(who==='user'?'あなた':role.name)+'、'+text);
    log.append(bubble);
    log.scrollTop=log.scrollHeight;
    history.push({who,text});
    if(history.length>40){history.shift();log.firstElementChild.remove();}
  }

  function silence(){
    clearInterval(mouthTimer);
    setMouth(0);
    if(clip){clip.onended=clip.onerror=null;clip.pause();clip=null;}
    if(reading){reading=null;window.speechSynthesis.cancel();}
  }

  function interrupt(){
    turn++;
    request?.abort();
    request=null;
    micStart.disabled=false;
    silence();
    return turn;
  }

  function updateLevel(active){
    if(active!==recording || !active.analyser) return;
    const samples=new Uint8Array(active.analyser.fftSize);
    active.analyser.getByteTimeDomainData(samples);
    let sum=0;
    for(const sample of samples){
      const value=(sample-128)/128;
      sum+=value*value;
    }
    const rms=Math.sqrt(sum/samples.length);
    const db=rms>0?20*Math.log10(rms):-60;
    const value=Math.max(0,Math.min(100,Math.round((db+60)/60*100)));
    levelFill.style.width=value+'%';
    level.setAttribute('aria-valuenow',String(value));
    level.setAttribute('aria-valuetext',value?'音量 '+value+'%':'音声入力なし');
    active.levelFrame=requestAnimationFrame(()=>updateLevel(active));
  }

  function stopLevel(active){
    cancelAnimationFrame(active.levelFrame);
    active.source?.disconnect();
    active.analyser?.disconnect();
    active.mute?.disconnect();
    level.hidden=true;
    levelFill.style.width='0%';
    level.setAttribute('aria-valuenow','0');
    level.setAttribute('aria-valuetext','音声入力なし');
  }

  function finishSpeech(){
    silence();
    state();
  }

  function readAloud(answer){
    silence();
    const voice=window.speechSynthesis?.getVoices().find(v=>v.localService && v.lang.startsWith('ja'));
    if(!voice){state('声を再生できないため、文字でお返事します。');return;}
    const utterance=reading=new SpeechSynthesisUtterance(answer.speech||answer.show);
    utterance.lang='ja-JP';utterance.voice=voice;
    utterance.onstart=()=>{
      if(reading!==utterance) return;
      state('端末の音声で読み上げています。');
      let i=0;
      mouthTimer=setInterval(()=>setMouth([1,2,1,0,2,1,0][i++%7]),95);
    };
    utterance.onend=utterance.onerror=()=>{if(reading===utterance) finishSpeech();};
    window.speechSynthesis.speak(utterance);
  }

  function play(data,answer){
    if(!data?.audio){
      if(role.voiceMode==='browser') return readAloud(answer);
      state('音声を生成できなかったため、返事を文字で表示します。');
      return;
    }
    const audio=clip=new Audio(data.audio);
    const fallback=()=>{
      if(clip!==audio) return;
      silence();
      state('音声を再生できなかったため、返事を文字で表示します。');
    };
    audio.onended=()=>{if(clip===audio) finishSpeech();};
    audio.onerror=fallback;
    audio.play().then(()=>{
      if(clip!==audio) return;
      state('話しています。途中でも話しかけられます。');
      const step=data.step||.06;
      mouthTimer=setInterval(()=>setMouth(data.shapes[Math.floor(audio.currentTime/step)]??0),40);
    }).catch(fallback);
  }

  async function ask(message,mine){
    const before=history.slice(-12);
    if(message.text) add('user',message.text);
    state(message.audio?'録音を送信しました。聞き取っています…':'返事を考えています…');
    request=new AbortController();
    let answer,finished=false;
    try{
      const response=await fetch('/api/talk',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({id:role.id,history:before,...message}),signal:request.signal
      });
      for await(const event of results(response)){
        if(mine!==turn) return;
        if(event.error) throw new Error(event.error);
        if(event.heard){
          add('user',event.heard);
          state('返事を考えています…');
        }
        if(event.answer){
          answer=event.answer;
          setMood(answer.mood);
          add('assistant',answer.show);
          state('声を準備しています…');
        }
        if(answer && Object.hasOwn(event,'clip')){
          finished=true;
          play(event.clip,answer);
        }
      }
      if(!finished) throw new Error('返事を受け取れませんでした。');
    }catch(error){
      if(mine!==turn || finished) return;
      if(answer) readAloud(answer);
      else state(error.message+' もう一度お試しください。',true);
    }finally{
      if(mine===turn){
        micStart.disabled=false;
      }
    }
  }

  function endRecording(send){
    const active=recording;
    if(!active) return;
    recording=null;
    clearTimeout(active.timeout);
    active.send=send && active.recorder?.state==='recording' && performance.now()-active.began>=400;
    if(active.recorder?.state==='recording') active.recorder.stop();
    active.stream?.getTracks().forEach(track=>track.stop());
    stopLevel(active);
    micStop.disabled=true;
    micStart.disabled=active.send;
    if(active.send){
      state('録音を送信しています…');
    }else{
      micStart.disabled=false;
    }
    if(!active.send) state(send?'録音が短すぎました。もう一度話してください。':hint);
  }

  async function listen(){
    if(!supported || panel.hidden || recording || micStart.disabled) return;
    const active=recording={mine:interrupt()};
    state('マイクを準備しています…');
    micStart.disabled=true;
    micStop.disabled=true;
    try{
      audioContext=audioContext||new AudioContextClass();
      const resume=audioContext.state==='suspended'?audioContext.resume():Promise.resolve();
      await resume;
      const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});
      if(active!==recording){stream.getTracks().forEach(track=>track.stop());return;}
      active.stream=stream;
      active.analyser=audioContext.createAnalyser();
      active.analyser.fftSize=256;
      active.source=audioContext.createMediaStreamSource(stream);
      active.source.connect(active.analyser);
      active.mute=audioContext.createGain();
      active.mute.gain.value=0;
      active.analyser.connect(active.mute);
      active.mute.connect(audioContext.destination);
      const recorder=active.recorder=new MediaRecorder(stream);
      const parts=[];
      recorder.ondataavailable=event=>{if(event.data.size) parts.push(event.data);};
      recorder.onstop=()=>{
        if(!active.send || active.mine!==turn) return;
        const mime=recorder.mimeType.split(';')[0]||'audio/webm';
        const blob=new Blob(parts,{type:mime});
        if(!blob.size || blob.size>5000000){
          micStart.disabled=false;
          state('音声を送れませんでした。短く話してください。',true);
          return;
        }
        const reader=new FileReader();
        reader.onload=()=>{if(active.mine===turn) ask({audio:reader.result.split(',')[1],mime},active.mine);};
        reader.onerror=()=>{
          if(active.mine!==turn) return;
          micStart.disabled=false;
          state('録音を読み込めませんでした。',true);
        };
        reader.readAsDataURL(blob);
      };
      recorder.onerror=()=>{if(active===recording) endRecording(false);};
      recorder.start();
      active.began=performance.now();
      active.timeout=setTimeout(()=>{
        if(active===recording) endRecording(false);
        state('30秒になったため録音を停止しました。「録音開始」からやり直してください。');
      },30000);
      micStop.disabled=false;
      level.hidden=false;
      updateLevel(active);
      state('録音中です。話し終えたら「録音終了」を押してください（最長30秒）。');
    }catch{
      if(active!==recording) return;
      endRecording(false);
      state('マイクを使えません。文字で話しかけてください。',true);
    }
  }

  function toggleMicrophone(){
    if(recording) endRecording(true);
    else listen();
  }
  micStart.addEventListener('click',listen);
  micStop.addEventListener('click',()=>{if(recording) endRecording(true);});
  document.addEventListener('keydown',event=>{
    if(panel.hidden || event.isComposing) return;
    if(event.code==='Escape'){close();return;}
    if(event.code!=='Space' || !supported || event.target.closest('input,button,summary,a,textarea')) return;
    event.preventDefault();
    if(!event.repeat) toggleMicrophone();
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden) endRecording(false);});
  window.addEventListener('pagehide',()=>{endRecording(false);interrupt();});
  el('talk-form').addEventListener('submit',event=>{
    event.preventDefault();
    const text=input.value.trim();
    if(!text || !role || panel.hidden) return;
    endRecording(false);
    input.value='';
    ask({text},interrupt());
  });

  function show(open){
    el('result-screen').classList.toggle('chatting',open);
    el('talk-heading').hidden=panel.hidden=!open;
    el('screen-viewport').scrollTop=0;
    document.dispatchEvent(new Event('michimon:tour'));
  }
  function close(){
    endRecording(false);
    interrupt();
    show(false);
    setMood('normal');
    el('talk-open').focus({preventScroll:true});
  }
  el('talk-open').addEventListener('click',()=>{
    if(!role) return;
    stopIntro();
    show(true);
    el('talk-name').textContent=role.name+'と話す';
    el('talk-name').focus({preventScroll:true});
    state();
    micStart.disabled=false;
    micStop.disabled=true;
    if(!history.length) add('assistant',el('line').textContent);
    log.scrollTop=log.scrollHeight;
  });
  el('talk-back').addEventListener('click',close);
  return {
    configure(next){
      role=next;
      el('talk-open').hidden=!role;
    },
    reset(){
      endRecording(false);
      interrupt();
      show(false);
      role=null;
      history=[];
      log.replaceChildren();
      input.value='';
      el('talk-open').hidden=true;
    }
  };
};
