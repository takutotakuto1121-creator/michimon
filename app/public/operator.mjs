import { AREA } from './map-geometry.mjs';
import { demoDiscoveries, discoveryKey, savedDiscoveries } from './discoveries.mjs';
import { createPin, loadBaseMap } from './map-display.mjs';

const el=id=>document.getElementById('operator-'+id);
const money=new Intl.NumberFormat('ja-JP');
const demoIds=new Set(demoDiscoveries.map(point=>point.id));
const estimates=new Map(), replies=new Map();
let points=[], selected=demoDiscoveries[0].id, agentEnabled=false, loadError=false;
let pending=null;
const range=([low,high],unit,format=String)=>low===high?format(low)+unit:format(low)+'〜'+format(high)+unit;
const yen=amount=>range(amount,'円',value=>money.format(value));

function terms(target,entries){
  target.replaceChildren(...entries.flatMap(([name,value])=>{
    const label=document.createElement('dt'), text=document.createElement('dd');
    label.textContent=name;text.textContent=value;
    return [label,text];
  }));
}

function showDetail(){
  const point=points.find(item=>item.id===selected);
  if(!point) return;
  const result=estimates.get(selected), reply=replies.get(selected), seeded=demoIds.has(selected);
  el('title').textContent=point.title;
  el('scene').textContent=result?.scene||(seeded?'デモ地点':point.example?'ユーザー画面で登録されたサンプル地点':'ユーザー画面で登録された地点');
  el('cost').textContent=result?yen(result.cost):'試算待ち';
  el('hours').textContent=result?range(result.hours,'時間'):'試算待ち';
  terms(el('plan'),result?[
    ['補修案',result.work],['デモ条件',result.assumptions],['現地確認',result.check]
  ]:[['現地確認',seeded?'概算データを取得すると表示されます。':'損傷の範囲・寸法・交通への影響を確認してから、補修の優先度と工法を判断します。']]);
  el('scope').textContent=result?'小規模補修の直接費の概算です。出動・運搬、諸経費、処分、調達や交通規制の調整日数は別途。':'';
  el('evidence').hidden=!result;
  if(result){
    terms(el('breakdown'),result.breakdown.map(item=>[item.label,yen(item.amount)]));
    el('methods').textContent=result.costMethod+' '+result.timeMethod;
    el('links').replaceChildren(...result.sources.map(source=>{
      const item=document.createElement('li'), copy=document.createElement('a');
      copy.href=source.url;
      copy.textContent=source.title+'（'+source.pages+'）';
      copy.target='_blank';copy.rel='noopener';
      item.append(copy);
      return item;
    }));
  }
  el('ask').hidden=!result||!agentEnabled;
  el('ask').disabled=Boolean(pending);
  el('status').textContent=loadError?'概算データを取得できませんでした。':pending?.id===selected?'AIが公開資料の根拠を確認しています。':
    reply?.error||(result&&!agentEnabled?'公開資料による概算を表示中。AIでの確認はAzure Foundry接続時に利用できます。':'');
  el('reply').hidden=!reply?.agent;
  if(reply?.agent){
    const summary=document.createElement('p'), check=document.createElement('p');
    summary.textContent=reply.agent.summary;check.textContent=reply.agent.check;
    el('reply').replaceChildren(summary,check);
  }
}

function select(id){
  if(selected!==id) el('evidence').open=false;
  selected=id;
  for(const button of document.querySelectorAll('[data-discovery]')){
    button.setAttribute('aria-pressed',String(button.dataset.discovery===id));
  }
  showDetail();
}

function render(){
  points=[...demoDiscoveries,...savedDiscoveries()].sort((a,b)=>
    (estimates.get(a.id)?.order??Infinity)-(estimates.get(b.id)?.order??Infinity));
  el('count').textContent=points.length+'件';
  el('pins').replaceChildren(...points.map(point=>createPin(point,select)));
  el('queue').replaceChildren(...points.map(point=>{
    const item=document.createElement('li'), button=document.createElement('button'), tag=document.createElement('small');
    button.type='button';button.dataset.discovery=point.id;
    button.textContent=point.title;
    tag.textContent=estimates.get(point.id)?.priority||(demoIds.has(point.id)?'デモ':'優先度の確認待ち');
    button.append(tag);
    button.addEventListener('click',()=>select(point.id));
    item.append(button);
    return item;
  }));
  select(points.some(point=>point.id===selected)?selected:points[0].id);
}

el('ask').addEventListener('click',async()=>{
  if(pending||!estimates.has(selected)) return;
  const id=selected;
  const controller=new AbortController();
  pending={id,controller};
  replies.delete(id);showDetail();
  try{
    const response=await fetch('/api/operator/estimate/'+encodeURIComponent(id),{method:'POST',signal:controller.signal});
    const data=await response.json();
    if(!response.ok) throw new Error(data.error);
    estimates.set(id,data);replies.set(id,data);
  }catch(error){
    if(!controller.signal.aborted) replies.set(id,{error:error.message||'AIで根拠を確認できませんでした。'});
  }finally{
    if(pending?.controller===controller){pending=null;showDetail();}
  }
});

el('address').textContent=AREA.address;
loadBaseMap(el('background'),el('source'),el('credit'));
render();
window.addEventListener('storage',event=>{if(event.key===discoveryKey||event.key===null) render();});
window.addEventListener('pageshow',render);
window.addEventListener('pagehide',()=>pending?.controller.abort());

try{
  const response=await fetch('/api/operator/estimates');
  if(!response.ok) throw new Error('estimate data unavailable');
  const data=await response.json();
  data.estimates.forEach(result=>estimates.set(result.id,result));
  agentEnabled=data.agentEnabled;
}catch{loadError=true;}
render();
