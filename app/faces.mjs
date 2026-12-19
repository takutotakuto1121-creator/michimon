import { readFileSync } from 'node:fs';
import { runWorker, openAIEnabled } from './worker.mjs';

const design=new URL('../ai/face/',import.meta.url);
export const faceEnabled=openAIEnabled;

// 顔のデモから表示用の絵と座標だけを取り出す。判定と音声は本体のものを使う。
let saved;
function sampleFace(id){
  if(!saved){
    const read=name=>readFileSync(new URL('demo/'+name,design),'utf8');
    const drawings=JSON.parse(read('lottie.js').replace(/^window\.MichimonLottie\s*=\s*/, '').replace(/;\s*$/, ''));
    saved=Object.fromEntries(JSON.parse(read('demo.json')).map(({name,normal})=>[
      name,{source:'saved',layout:normal.layout,...drawings[name].normal,happy:drawings[name].happy}
    ]));
  }
  return saved[id];
}

async function draw(photo,{category,rank,region},signal,sample,preview){
  const args=[JSON.stringify([category,rank||'保留',region,sample])];
  if(preview && !sample) args.push('--preview');
  let finalFace;
  await runWorker({
    python:process.env.MICHIMON_FACE_PYTHON,script:'./workers/generate_face.py',args,input:photo,signal,
    onMessage(data){
      if(data.preview) preview?.(data.preview);
      else finalFace=data;
    }
  });
  if(!finalFace) throw new Error('No face received');
  return finalFace;
}

export async function createFace(photo,result,signal,sample,preview){
  let fallback=null;
  if(sample){
    try{fallback=sampleFace(sample);}
    catch{console.warn('Saved face unavailable:',sample);}
  }
  if(photo && faceEnabled && !signal.aborted){
    if(fallback) preview?.(fallback);
    try{return await draw(photo,result,signal,sample,preview);}
    catch(error){
      if(signal.aborted) return null;
      console.warn('Face generation unavailable:',error.code||error.name);
    }
  }
  return fallback;
}
