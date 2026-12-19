import { AREA, mapPoint, viewPosition, visiblePoint } from './map-geometry.mjs';
import { demoDiscoveries, discoveryKey, savedDiscoveries } from './discoveries.mjs';
import { createPin, loadBaseMap, percent, place } from './map-display.mjs';

const el=id=>document.getElementById(id);
const map=el('map-square'), background=el('map-background'), selectArea=el('map-select-area');
const markerLayer=el('map-pins'), listed=el('map-list'), candidate=el('map-candidate');
let selected=null,draft=null,coordinate=null,loaded=false;
let selectionCycle=0;

function mark(id){
  selected=id;
  for(const button of [...markerLayer.children,...listed.querySelectorAll('button')]){
    button.setAttribute('aria-pressed',String(button.dataset.discovery===id));
  }
}

function renderPins(){
  const points=[...savedDiscoveries(),...demoDiscoveries];
  const pins=[],entries=[];
  for(const point of points){
    const {id,title,rank,example}=point;
    const pin=createPin(point,mark,title+'?'+rank+(example?'?????':''));
    pins.push(pin);
    const entry=document.createElement('li'), button=document.createElement('button');
    const details=document.createElement('small');
    button.type='button';button.dataset.discovery=id;button.textContent=title;
    details.textContent=(example?'サンプル · ':'')+rank;
    button.append(details);
    button.addEventListener('click',()=>{
      mark(id);
      pin.focus({preventScroll:true});
      map.scrollIntoView({block:'nearest'});
    });
    entry.append(button);entries.push(entry);
  }
  markerLayer.replaceChildren(...pins);listed.replaceChildren(...entries);
  el('map-count').textContent=points.length+'件';
  el('map-empty').hidden=points.length!==0;
  mark(selected);
}

function choose(point,advance=true){
  if(!draft||!visiblePoint(point)) return false;
  coordinate=point;candidate.hidden=false;place(candidate,point);
  el('map-confirm').disabled=false;
  el('map-status').textContent='この位置に「'+draft.title+'」を記録します。';
  if(advance) document.dispatchEvent(new CustomEvent('michimon:map-selection',{detail:{saved:false}}));
  return true;
}

function choosing(report){
  selectionCycle++;
  draft=report;coordinate=null;candidate.hidden=true;
  selectArea.hidden=!draft;
  el('map-actions').hidden=!draft;
  el('map-current').hidden=!draft;
  el('map-confirm').disabled=true;
  el('map-status').textContent=draft?'写真を見つけた場所を地図で選んでください。':'';
}

selectArea.addEventListener('click',event=>{
  if(!draft) return;
  const bounds=map.getBoundingClientRect();
  if(event.detail===0){choose(coordinate||AREA.center);return;}
  choose(mapPoint((event.clientX-bounds.left)/bounds.width,(event.clientY-bounds.top)/bounds.height));
});
selectArea.addEventListener('keydown',event=>{
  const movement={ArrowLeft:[-.025,0],ArrowRight:[.025,0],ArrowUp:[0,-.025],ArrowDown:[0,.025]}[event.key];
  if(!movement) return;
  event.preventDefault();
  const current=coordinate?viewPosition(coordinate):{x:.5,y:.5};
  const limit=n=>Math.max(.01,Math.min(.99,n));
  choose(mapPoint(limit(current.x+movement[0]),limit(current.y+movement[1])),false);
});

el('map-current').addEventListener('click',()=>{
  const cycle=selectionCycle;
  if(!navigator.geolocation){el('map-status').textContent='現在地を取得できません。地図で場所を選んでください。';return;}
  el('map-status').textContent='現在地を確認しています。';
  navigator.geolocation.getCurrentPosition(({coords})=>{
    if(cycle!==selectionCycle) return;
    if(!choose({lat:coords.latitude,lon:coords.longitude})){
      el('map-status').textContent='現在地は表示範囲の外です。地図の範囲内から場所を選んでください。';
    }
  },()=>{
    if(cycle===selectionCycle) el('map-status').textContent='現在地を取得できません。地図で場所を選んでください。';
  },{timeout:7000,maximumAge:30000});
});

el('map-confirm').addEventListener('click',()=>{
  if(!draft||!coordinate) return;
  const point={...draft,...coordinate,id:crypto.randomUUID()};
  const updated=[point,...savedDiscoveries()];
  try{localStorage.setItem(discoveryKey,JSON.stringify(updated));}
  catch{el('map-status').textContent='ブラウザに発見場所を保存できませんでした。';return;}
  selected=point.id;
  choosing(null);renderPins();
  el('map-status').textContent='地図にピンを追加しました。';
  document.dispatchEvent(new CustomEvent('michimon:map-selection',{detail:{saved:true,id:point.id}}));
});
el('map-cancel').addEventListener('click',()=>choosing(null));
document.addEventListener('michimon:screen',event=>{
  if(event.detail.page==='map'){
    if(!loaded){
      loaded=true;
      loadBaseMap(background,el('map-source'),el('map-credit'));
    }
    choosing(event.detail.report||null);renderPins();
  }else if(draft){choosing(null);}
});
el('map-address').textContent=AREA.address;

window.addEventListener('storage',event=>{if(event.key===discoveryKey||event.key===null) renderPins();});
window.addEventListener('pageshow',()=>{if(loaded) renderPins();});
