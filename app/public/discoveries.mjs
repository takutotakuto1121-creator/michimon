import { mapPoint, visiblePoint } from './map-geometry.mjs';

export const discoveryKey='michimon.discoveries.v1';
export const demoDiscoveries=Object.freeze([
  {id:'demo-sign',title:'止まれ標識の曲がり',category:'sign',rank:'S',example:true,...mapPoint(.70,.44)},
  {id:'demo-pothole',title:'交差点手前の舗装欠損',category:'road',rank:'A',example:true,...mapPoint(.36,.34)},
  {id:'demo-edge',title:'歩道端の舗装段差',category:'road',rank:'B',example:true,...mapPoint(.44,.72)}
]);

export function savedDiscoveries(){
  try{
    const items=JSON.parse(localStorage.getItem(discoveryKey)||'[]');
    return Array.isArray(items)?items.filter(item=>item&&typeof item.id==='string'&&
      typeof item.title==='string'&&!demoDiscoveries.some(demo=>demo.id===item.id)&&visiblePoint(item)):[];
  }catch{return [];}
}
