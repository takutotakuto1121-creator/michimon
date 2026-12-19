const EARTH_RADIUS=6378137;
const RAD=Math.PI/180;
export const AREA={
  address:'東京都中央区日本橋小伝馬町16-12',
  center:{lat:35.69250,lon:139.78024},
  halfExtent:125
};
const center=[EARTH_RADIUS*AREA.center.lon*RAD,EARTH_RADIUS*Math.asinh(Math.tan(AREA.center.lat*RAD))];
const scale=Math.cos(AREA.center.lat*RAD);
const extent=AREA.halfExtent/scale;
function project({lat,lon}){
  return [EARTH_RADIUS*lon*RAD,EARTH_RADIUS*Math.asinh(Math.tan(lat*RAD))];
}
function unproject(x,y){
  return {lat:Math.atan(Math.sinh(y/EARTH_RADIUS))/RAD,lon:x/EARTH_RADIUS/RAD};
}
export function viewPosition(point){
  const [x,y]=project(point);
  return {x:.5+(x-center[0])/(2*extent),y:.5-(y-center[1])/(2*extent)};
}
export function mapPoint(x,y){
  return unproject(center[0]+(x-.5)*2*extent,center[1]-(y-.5)*2*extent);
}
export function mapBounds(){
  const sw=mapPoint(0,1),ne=mapPoint(1,0);
  return [sw.lon,sw.lat,ne.lon,ne.lat].map(number=>number.toFixed(8)).join(',');
}
export function visiblePoint({lat,lon}){
  if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>=85||Math.abs(lon)>180) return false;
  const {x,y}=viewPosition({lat,lon});
  return x>=0&&x<=1&&y>=0&&y<=1;
}

