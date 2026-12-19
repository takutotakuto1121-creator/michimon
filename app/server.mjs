import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { analyze } from './foundry.mjs';
import { normalize, samples } from './assessment.mjs';
import { synthesize } from './speech.mjs';
import { createFace, faceEnabled } from './faces.mjs';
import { createIntro, createRole, handleTalk } from './talk.mjs';
import { openAIEnabled } from './worker.mjs';
import { azureMapsEnabled, loadAzureMap } from './azure-map.mjs';
import { demoEstimates, estimateWithAgent } from './operator-estimates.mjs';
const foundry=process.env.MICHIMON_MODE==='foundry';
const port=Number(process.env.PORT||4173);
const limit=3*1024*1024;
const staticFiles={
  '/':'public/index.html','/index.html':'public/index.html','/demo.html':'public/demo.html','/style.css':'public/style.css',
  '/registration.css':'public/registration.css','/registration.js':'public/registration.js','/guide.js':'public/guide.js',
  '/conversation.js':'public/conversation.js','/conversation.css':'public/conversation.css',
  '/assets/talk-sign.wav':'../ai/face/demo/sign/voice.wav',
  '/assets/talk-road.wav':'../ai/face/demo/road/voice.wav',
  '/map.css':'public/map.css','/map-geometry.mjs':'public/map-geometry.mjs','/discovery-map.mjs':'public/discovery-map.mjs',
  '/discoveries.mjs':'public/discoveries.mjs','/map-display.mjs':'public/map-display.mjs',
  '/operator.html':'public/operator.html','/operator.css':'public/operator.css','/operator.mjs':'public/operator.mjs',
  '/fullscreen.js':'public/fullscreen.js',
  '/animations.js':'public/animations.js','/component-guide.js':'public/component-guide.js',
  '/vendor/lottie_light.min.js':'public/vendor/lottie_light.min.js',
  '/assets/michimon-cover.png':'public/assets/michimon-cover.png','/assets/michimon-logo.webp':'public/assets/michimon-logo.webp',
  '/assets/demo-map.png':'public/assets/demo-map.png',
  '/assets/michimon-genki.json':'public/assets/michimon-genki.json',
  '/assets/stop-sign.jpg':'public/assets/stop-sign.jpg','/assets/road-depression.jpg':'public/assets/road-depression.jpg',
  '/assets/stop-sign.wav':'public/assets/stop-sign.wav','/assets/road-depression.wav':'public/assets/road-depression.wav'
};
const mime={html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',js:'application/javascript; charset=utf-8',mjs:'application/javascript; charset=utf-8',
  png:'image/png',webp:'image/webp',jpg:'image/jpeg',wav:'audio/wav',pdf:'application/pdf',json:'application/json; charset=utf-8'};
const send=(res,status,value)=>{
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(value));
};
// 画面には判定・仮の顔・完成した顔を順に送る。通常のAPI呼び出しは従来通りJSONを1件返す。
async function sendResult(req,res,result,photo,signal,sample){
  const stream=photo && req.headers.accept==='application/x-ndjson';
  const preview=face=>{
    if(signal.aborted) return;
    res.write(JSON.stringify({...result,face,pending:true})+'\n');
  };
  if(stream){
    res.writeHead(200,{'Content-Type':'application/x-ndjson; charset=utf-8','Cache-Control':'no-store'});
    if(!sample) preview(null);
  }
  const [face,audio]=await Promise.all([
    createFace(photo,result,signal,sample,stream?preview:null),
    !openAIEnabled && result.provider==='foundry'?synthesize(result.line).catch(()=>null):null
  ]);
  if(signal.aborted) return;
  const talk=createRole(result,sample,face);
  const line=talk?.greeting?.line||(talk?(result.line.match(/^.{1,60}?(?:[。！？]|$)/u)?.[0]||result.line.slice(0,60)):result.line);
  const intro=talk?await createIntro(talk,line,signal):null;
  if(signal.aborted) return;
  const data={...result,line,face,talk,...(intro?{intro}:audio?{audio}:{})};
  if(stream) res.end(JSON.stringify(data)+'\n');
  else send(res,200,data);
}
function readImage(req){
  return new Promise((resolve,reject)=>{
    const chunks=[];
    let size=0;
    req.on('data',part=>{
      size+=part.length;
      if(size>limit){reject(Object.assign(new Error('写真は3 MBまでです。'),{status:413}));return;}
      chunks.push(part);
    });
    req.on('error',reject);
    req.on('end',()=>{
      const photo=Buffer.concat(chunks);
      if(photo.length<5||photo[0]!==255||photo[1]!==216||photo[2]!==255){
        reject(Object.assign(new Error('JPEG形式の写真を登録してください。'),{status:415}));
        return;
      }
      resolve(photo);
    });
  });
}
const server=createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  try{
    const path=new URL(req.url,'http://localhost').pathname;
    if(req.method==='GET'&&path==='/api/operator/estimates'){
      send(res,200,{estimates:demoEstimates,agentEnabled:foundry});return;
    }
    if(req.method==='GET'&&path==='/api/config'){send(res,200,{foundry,faceEnabled,azureMapsEnabled,maxImageSize:process.env.MICHIMON_COMPACT==='1'?224:1440});return;}
    if(req.method==='GET'&&path==='/api/map/base'){
      if(!azureMapsEnabled){send(res,503,{error:'Azure Mapsの認証が未設定です。'});return;}
      try{
        const map=await loadAzureMap();
        res.writeHead(200,{'Content-Type':map.type,'Cache-Control':'no-store'});
        res.end(map.body);
      }catch(error){
        console.error('Azure Maps image load:',error.message.startsWith('Azure Maps response ')?error.message:error.name);
        send(res,502,{error:'Azure Mapsから地図を取得できません。'});
      }
      return;
    }
    if(req.method==='POST'&&req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin'){
      send(res,403,{error:'同じ画面から登録してください。'});return;
    }
    if(req.method==='POST'&&path.startsWith('/api/operator/estimate/')){
      const id=path.split('/').at(-1);
      req.resume();
      if(!demoEstimates.some(item=>item.id===id)){send(res,404,{error:'試算対象がありません。'});return;}
      if(!foundry){send(res,503,{error:'Azure Foundryが未接続です。公開資料による概算を表示しています。'});return;}
      try{send(res,200,await estimateWithAgent(id));}
      catch(error){
        console.error('Foundry operator estimate failed:',error.status??(error instanceof SyntaxError?'invalid JSON':error.message));
        send(res,502,{error:'AIで根拠を確認できませんでした。時間をおいて試してください。'});
      }
      return;
    }
    const generate=faceEnabled && req.method==='POST' && req.headers['x-michimon-face']==='generate';
    const controller=new AbortController();
    res.once('close',()=>{if(!res.writableEnded) controller.abort();});
    if(req.method==='POST'&&path==='/api/talk'){
      await handleTalk(req,res,controller.signal);
      return;
    }
    if((req.method==='GET'||req.method==='POST')&&path.startsWith('/api/sample/')){
      const id=path.split('/').at(-1);
      if(!Object.hasOwn(samples,id)){send(res,404,{error:'写真が見つかりません。'});return;}
      const result=normalize(samples[id],'sample');
      const filename=id==='sign'?'stop-sign':'road-depression';
      const photo=generate?await readFile(new URL('./public/assets/'+filename+'.jpg',import.meta.url)):null;
      await sendResult(req,res,result,photo,controller.signal,id);
      return;
    }
    if(req.method==='POST'&&path==='/api/assessment'){
      if(req.headers['content-type']!=='image/jpeg'){send(res,415,{error:'JPEG形式の写真を登録してください。'});return;}
      if(Number(req.headers['content-length'])>limit){send(res,413,{error:'写真は3 MBまでです。'});return;}
      const photo=await readImage(req);
      try {
        const result=foundry?await analyze(photo):normalize({
          status:'unclear',line:'写真を受け取ったよ。今は画像の判定ができないから、結果は保留だよ。',
          unknown:'Azure Foundryに未接続のため、この写真の内容は判定していません。'
        },'local');
        await sendResult(req,res,result,generate?photo:null,controller.signal);
      }
      catch(error){
        console.error('Foundry assessment failed:',error.status??error.name,error.retryAfter?'retry-after '+error.retryAfter+'s':'');
        if(res.headersSent){res.end();return;}
        send(res,502,{error:'画像判定サービスに接続できませんでした。時間をおいて試してください。'});
      }
      return;
    }
    if(req.method==='GET'&&Object.hasOwn(staticFiles,path)){
      const name=staticFiles[path];
      const bytes=await readFile(new URL('./'+name,import.meta.url));
      res.writeHead(200,{'Content-Type':mime[name.split('.').at(-1)],'Cache-Control':'no-cache'});
      res.end(bytes);return;
    }
    send(res,404,{error:'ページが見つかりません。'});
  }catch(error){
    if(res.headersSent){res.end();return;}
    send(res,error.status||500,{error:error.status?error.message:'処理できませんでした。'});
  }
});
server.requestTimeout=75000;
server.listen(port,'127.0.0.1',()=>console.log('みちもん http://127.0.0.1:'+port+' （'+(foundry?'Foundry':'ローカル')+'）'));
