import { mapBounds } from './public/map-geometry.mjs';

export const azureMapsEnabled=process.env.MICHIMON_MAP_MODE==='azure'&&Boolean(process.env.AZURE_MAPS_SUBSCRIPTION_KEY?.trim());
export async function loadAzureMap(){
  const key=process.env.AZURE_MAPS_SUBSCRIPTION_KEY?.trim();
  if(!key) return null;
  const params=new URLSearchParams({
    'api-version':'2024-04-01',tilesetId:'microsoft.base.road',zoom:'17',
    bbox:mapBounds(),language:'ja-JP',view:'Auto','subscription-key':key
  });
  const response=await fetch('https://atlas.microsoft.com/map/static?'+params,{
    redirect:'error',signal:AbortSignal.timeout(9000)
  });
  const type=response.headers.get('content-type')?.split(';')[0];
  if(!response.ok || !['image/png','image/jpeg'].includes(type)){
    throw new Error('Azure Maps response '+response.status);
  }
  return {type,body:Buffer.from(await response.arrayBuffer())};
}
