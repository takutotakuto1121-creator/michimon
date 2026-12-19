import { viewPosition } from './map-geometry.mjs';

const icons={sign:'🛑',road:'🛣️',rock:'🪨',tree:'🌳',rail:'🚧',animal:'🐾',cover:'🕳️',other:'📍'};
export const percent=value=>value*100+'%';

export function loadBaseMap(background,source,credit){
  const localMap=document.createElement('img');
  localMap.alt='';localMap.draggable=false;localMap.className='map-static';
  localMap.addEventListener('error',()=>{source.textContent='デモ用地図を表示できません';},{once:true});
  localMap.src='/assets/demo-map.png';
  background.replaceChildren(localMap);
  source.textContent='デモ用に保存した地理院地図';
  const link=document.createElement('a');
  link.href='https://maps.gsi.go.jp/development/ichiran.html';link.target='_blank';link.rel='noopener';
  link.textContent='地理院タイル';
  credit.replaceChildren(link,document.createTextNode('に範囲と発見ピンを追記'));

  fetch('/api/config').then(async response=>{
    if(!response.ok) throw new Error('settings unavailable');
    if(!(await response.json()).azureMapsEnabled) return;
    const mapResponse=await fetch('/api/map/base');
    if(!mapResponse.ok) throw new Error('Azure Maps unavailable');
    const image=document.createElement('img');
    image.alt='';image.draggable=false;image.className='map-static';
    const url=URL.createObjectURL(await mapResponse.blob());
    image.addEventListener('load',()=>{
      URL.revokeObjectURL(url);
      background.replaceChildren(image);
      source.textContent='Azure Maps';
      credit.textContent='地図データ © Microsoft Azure Maps';
    },{once:true});
    image.addEventListener('error',()=>{
      URL.revokeObjectURL(url);
      source.textContent='Azure Mapsを取得できないため同梱地図を表示';
    },{once:true});
    image.src=url;
  }).catch(error=>{
    console.error('Azure Maps map upgrade failed:',error);
    source.textContent='Azure Mapsを確認できないため同梱地図を表示';
  });
}

export function place(node,point){
  const position=viewPosition(point);
  node.style.left=percent(position.x);
  node.style.top=percent(position.y);
  return position;
}

export function createPin(point,onSelect,label=point.title){
  const {id,title,category}=point;
  const pin=document.createElement('button');
  pin.type='button';pin.className='map-pin';pin.dataset.discovery=id;
  const position=place(pin,point);
  pin.dataset.side=position.x<.23?'left':position.x>.77?'right':'center';
  pin.dataset.top=String(position.y<.12);
  pin.setAttribute('aria-label',label);
  const icon=document.createElement('span'),name=document.createElement('span');
  icon.className='map-pin-icon';icon.setAttribute('aria-hidden','true');
  icon.textContent=icons[category]||icons.other;
  name.className='map-pin-name';name.textContent=title;
  pin.append(icon,name);
  pin.addEventListener('click',()=>onSelect(id));
  return pin;
}
