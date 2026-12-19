import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { agentInstructions, modelInput, normalize } from './assessment.mjs';
const exec=promisify(execFile);
const scope='https://ai.azure.com/.default';
let cachedToken, pendingToken;

function settings(){
  const source=process.env.FOUNDRY_PROJECT_ENDPOINT?.replace(/\/+$/,'')||'';
  if(!/^https:\/\/[a-z0-9-]+\.services\.ai\.azure\.com\/api\/projects\/[A-Za-z0-9_-]+$/i.test(source)){
    throw new Error('FOUNDRY_PROJECT_ENDPOINT に Foundry プロジェクトのエンドポイントを設定してください。');
  }
  const name=process.env.MICHIMON_AGENT_NAME||'michimon-road-assessor';
  if(!/^[A-Za-z0-9][A-Za-z0-9_-]{0,62}$/.test(name)) throw new Error('MICHIMON_AGENT_NAME の形式が正しくありません。');
  return {source,name};
}
async function cliToken(){
  try{
    const args=['account','get-access-token','--scope',scope,'--output','json','--only-show-errors'];
    const subscription=process.env.MICHIMON_AZURE_SUBSCRIPTION;
    if(subscription){
      if(!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(subscription)){
        throw new Error('MICHIMON_AZURE_SUBSCRIPTION must be a subscription ID.');
      }
      args.push('--subscription',subscription);
    }
    const {stdout}=process.platform==='win32'
      ?await exec('cmd.exe',['/d','/c','az',...args],{windowsHide:true,timeout:20000})
      :await exec('az',args,{timeout:20000});
    const token=JSON.parse(stdout);
    if(!token.accessToken) throw new Error('missing token');
    cachedToken={value:token.accessToken,validUntil:Date.now()+180000};
    return cachedToken.value;
  } catch {
    throw new Error('対象サブスクリプションの Azure 認証を更新してください。PowerShell: az login --tenant <対象テナントID> --use-device-code');
  }
}
async function token(){
  if(process.env.AZURE_AI_AUTH_TOKEN) return process.env.AZURE_AI_AUTH_TOKEN;
  if(cachedToken?.validUntil>Date.now()) return cachedToken.value;
  pendingToken ||= cliToken().finally(()=>{pendingToken=null;});
  return pendingToken;
}

async function request(path,body){
  const {source}=settings();
  const response=await fetch(source+path,{method:body?'POST':'GET',redirect:'error',
    headers:{Authorization:'Bearer '+await token(),'Content-Type':'application/json'},
    body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(60000)});
  if(!response.ok){
    if(response.status===401) cachedToken=null;
    const error=new Error('Foundry が HTTP '+response.status+' を返しました。認証・権限・エージェント設定を確認してください。');
    error.status=response.status;
    error.retryAfter=response.headers.get('retry-after');
    throw error;
  }
  return response.json();
}
export async function createAgent({name=settings().name,instructions=agentInstructions}={}){
  try{
    await request('/agents/'+encodeURIComponent(name)+'?api-version=v1');
    return {name,created:false};
  } catch(error){
    if(error.status!==404) throw error;
  }
  const model=process.env.FOUNDRY_MODEL_DEPLOYMENT;
  if(!model) throw new Error('FOUNDRY_MODEL_DEPLOYMENT に、画像入力に対応するデプロイ名を設定してください。');
  const agent=await request('/agents?api-version=v1',{name,definition:{kind:'prompt',model,instructions}});
  return {name,created:true,version:agent.version};
}
export async function respondAgent(name,input){
  const result=await request('/agents/'+encodeURIComponent(name)+'/endpoint/protocols/openai/responses?api-version=v1',{
    store:false,max_output_tokens:320,input:[{role:'user',content:[{type:'input_text',text:input}]}]
  });
  const text=result.output?.flatMap(item=>item.content||[]).filter(item=>item.type==='output_text').map(item=>item.text).join('');
  if(!text||result.status==='incomplete') throw new Error('Foundry応答未完了: '+(result.incomplete_details?.reason||result.status||'empty'));
  return text;
}
export async function analyze(image){
  const {name}=settings();
  const compact=process.env.MICHIMON_COMPACT==='1';
  const compactInput='先に発表用2種のみ評価。sign-06: 標識の変形と視認性。road-08: 穴・段差の位置と通行影響。1〜4で採点。寸法推測禁止。見えない場合保留。文字項目は各短文。';
  const result=await request('/agents/'+encodeURIComponent(name)+'/endpoint/protocols/openai/responses?api-version=v1',{
    store:false,max_output_tokens:compact?330:1000,input:[{role:'user',content:[
      {type:'input_text',text:compact?compactInput:modelInput()},
      {type:'input_image',image_url:'data:image/jpeg;base64,'+image.toString('base64'),detail:compact?'low':'auto'}
    ]}]
  });
  const text=result.output?.flatMap(item=>item.content||[]).filter(item=>item.type==='output_text').map(item=>item.text).join('')||'';
  if(!text) throw new Error('Foundry から判定が返りませんでした。');
  const assessment=normalize(JSON.parse(text.trim().replace(/^\x60{3}(?:json)?\s*|\s*\x60{3}$/gi,'')),'foundry');
  const usage=result.usage;
  if(!usage) return assessment;
  return {...assessment,model:result.model,usage:{
    inputTokens:usage.input_tokens,
    cachedInputTokens:usage.input_tokens_details?.cached_tokens||0,
    outputTokens:usage.output_tokens
  }};
}
