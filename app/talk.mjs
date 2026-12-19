import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { runWorker, openAIEnabled } from './worker.mjs';

// ブラウザからは役のIDだけを受け取る。写真、音声、会話履歴はここに保持しない。
const roles=new Map();
const maxBytes=7*1024*1024;
const audioTypes=new Set(['audio/webm','audio/mp4','audio/ogg','audio/wav','audio/mpeg']);
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};

let greetings;
function greeting(sample){
  if(!sample) return null;
  try{
    greetings??=JSON.parse(readFileSync(new URL('../ai/face/demo/demo.json',import.meta.url),'utf8'));
    const {normal,step}=greetings.find(item=>item.name===sample);
    return {line:normal.line,speech:normal.speech,audio:'/assets/talk-'+sample+'.wav',shapes:normal.shapes,step};
  }catch{return null;}
}

export function createRole(result,sample,face){
  if(!openAIEnabled) return null;
  const rank=result.rank||(result.status==='no_damage'?'なし':'保留');
  const character=face?.character;
  const name=sample==='sign'?'止まれ標識':sample==='road'?'道路のへこみ':
    character?.name||(result.category==='other'?'この場所':result.title);
  const profile=sample?{sample,rank}:{
    name,rank,emotion:character?.emotion||'心配性',
    persona:character?.persona||'通る人のことを気にかける、やさしい見守り役。',
    seen:result.observed||'場所の詳しい状態は分かりません。傷みや安全性を推測しません。'
  };
  const id=randomUUID();
  if(roles.size>=100) roles.delete(roles.keys().next().value);
  roles.set(id,{profile,voiceMode:"browser"});
  return {id,name,voiceMode:"browser",greeting:greeting(sample)};
}

export async function createIntro(role,line,signal){
  const entry=roles.get(role?.id);
  if(!entry) return null;
  if(role.greeting){
    entry.voiceMode=role.voiceMode='character';
    return role.greeting;
  }
  let clip;
  try{
    await runWorker({
      python:process.env.MICHIMON_TALK_PYTHON,script:'./workers/talk_worker.py',signal,
      onMessage:event=>{if(event.clip?.audio) clip=event.clip;},
      input:JSON.stringify({profile:entry.profile,intro:line})
    });
  }catch{
    return null;
  }
  if(!clip) return null;
  entry.voiceMode=role.voiceMode='character';
  return clip;
}

export async function handleTalk(req,res,signal){
  if(!openAIEnabled) fail(503,'会話用のAPIキーが未設定です。');
  if(req.headers['content-type']!=='application/json') fail(415,'会話の形式を確認してください。');
  const chunks=[];
  let size=0;
  for await(const chunk of req){
    size+=chunk.length;
    if(size>maxBytes) fail(413,'音声が長すぎます。');
    chunks.push(chunk);
  }
  let data;
  try{data=JSON.parse(Buffer.concat(chunks).toString('utf8'));}
  catch{fail(400,'会話の形式を確認してください。');}
  const role=roles.get(data?.id);
  if(!role) fail(404,'もう一度写真を選んでください。');
  const {text='',audio='',mime='',history=[]}=data;
  if(typeof text!=='string'||typeof audio!=='string'||text.length>300||
     Boolean(text.trim())===Boolean(audio)||!Array.isArray(history)||history.length>12||
     !history.every(t=>['user','assistant'].includes(t?.who)&&typeof t.text==='string'&&t.text.length<=300)){
    fail(400,'短い言葉で話しかけてください。');
  }
  if(audio){
    if(!audioTypes.has(mime)) fail(415,'この録音形式には対応していません。');
    if(Buffer.byteLength(audio,'base64')>5000000) fail(413,'音声が長すぎます。');
  }
  res.writeHead(200,{'Content-Type':'application/x-ndjson; charset=utf-8','Cache-Control':'no-store'});
  const send=value=>{if(!signal.aborted) res.write(JSON.stringify(value)+'\n');};
  try{
    await runWorker({
      python:process.env.MICHIMON_TALK_PYTHON,script:'./workers/talk_worker.py',signal,onMessage:send,
      input:JSON.stringify({profile:role.profile,text:text.trim(),audio,mime,history,voice_output:role.voiceMode==='character'})
    });
  }catch{
    send({error:'会話サービスに接続できませんでした。もう一度お試しください。'});
  }
  res.end();
}
