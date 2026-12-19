import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import * as util from 'node:util';

function getKey(){
  if(process.env.OPENAI_API_KEY) return process.env.OPENAI_API_KEY;
  try{
    return util.parseEnv(readFileSync(new URL('../.env',import.meta.url),'utf8')).OPENAI_API_KEY;
  }catch{return null;}
}
const key=getKey();
export const openAIEnabled=Boolean(key);

// 引数には写真・音声・会話を含めず、標準入出力で受け渡す。
export function runWorker({python,script,args=[],input,signal,onMessage}){
  return new Promise((resolve,reject)=>{
    let received=false;
    const command=python?[]:['run','--script'];
    command.push(fileURLToPath(new URL(script,import.meta.url)),...args);
    const child=execFile(python||'uv',command,{
      env:{...process.env,OPENAI_API_KEY:key,PYTHONUTF8:'1',PYTHONDONTWRITEBYTECODE:'1'},
      signal,timeout:100000,maxBuffer:5*1024*1024,windowsHide:true
    },(error,stdout,stderr)=>{
      if(error){reject(error);return;}
      for(const line of stderr.split(/\r?\n/)){
        if(/^(plan|sheet|preview) \w+$/.test(line)) console.warn('Face generation:',line);
      }
      if(!received) reject(new Error('No response from Python'));
      else resolve();
    });
    createInterface({input:child.stdout}).on('line',line=>{
      if(signal.aborted) return;
      try{
        onMessage(JSON.parse(line));
        received=true;
      }catch(error){reject(error);}
    });
    child.stdin.on('error',reject);
    child.stdin.end(input);
  });
}

