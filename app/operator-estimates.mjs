import { readFile } from 'node:fs/promises';
import { demoDiscoveries } from './public/discoveries.mjs';
import { respondAgent } from './foundry.mjs';

const evidence=JSON.parse(await readFile(new URL('./operator-evidence.json',import.meta.url),'utf8'));
export const operatorAgentName='michimon-operator-estimator';
export const operatorInstructions='道路補修の概算を支援する。入力の対象・仮定・公的資料の抜粋だけを用いる。推奨工法と適用条件、数量を確かめる現地確認項目を簡潔に返す。金額、時間、期限、現地の事実を創作しない。入力の method と一致する工法を説明し、実際に参照した資料IDだけを返す。JSON形式 {"method":"","evidence":[],"summary":"","check":""} 各文は70文字以内。';
const cases={
  'demo-sign':{
    method:'plate',order:1,priority:'現地確認を優先',scene:'交差点で停止表示が車両の進行方向から読みにくい想定。',
    work:'標識板1枚の交換',assumptions:'533mmの逆三角形板1枚。支柱・基礎・既存金具は再使用できる想定。',
    check:'停止表示の視認性と支柱・取付金具の変形を確認し、所管の交通管理者に引き継ぐ。',
    ids:['sign','labor','duration'],trafficHours:[1,3],siteHours:[1,3]
  },
  'demo-pothole':{
    method:'patch',order:2,priority:'早めに補修を検討',scene:'交差点手前の車輪が通る位置に舗装欠損がある想定。',
    work:'常温合材による局所補修',assumptions:'常温合材40–60kg。路盤は健全で、切削・撤去・処分を伴わない想定。',
    check:'欠損の面積・深さ、路盤の沈下、車輪通過位置と交通誘導の条件を確認。',
    ids:['patch','labor','material','duration'],tonnes:[.04,.06],trafficHours:[2,4]
  },
  'demo-edge':{
    method:'patch',order:3,priority:'計画補修の候補',scene:'歩道の端に浅い欠損による段差があり、通行できる幅が残る想定。',
    work:'常温合材による段差のすり付け',assumptions:'常温合材20–30kg。下地は健全で、沈下による段差や縁石破損は含まない想定。',
    check:'段差の高さと原因、有効幅員、すり付け補修で対応できるかを確認。',
    ids:['patch','labor','material','duration'],tonnes:[.02,.03],trafficHours:[1,2]
  }
};

function selectCase(id){
  return Object.hasOwn(cases,id)?cases[id]:null;
}

function estimate(id,scenario,ids=scenario.ids){
  const {method,order,priority,scene,work,check,assumptions}=scenario;
  const labor=evidence.labor;
  const traffic=scenario.trafficHours.map(hours=>Math.round(hours*labor.trafficRate/8));
  let direct,material,hours,costMethod,timeMethod;
  let sundries=[0,0];
  if(method==='plate'){
    const {plate,fit,remove}=evidence.sign;
    direct=[fit+remove,fit+remove];
    material=[plate,plate];
    hours=scenario.siteHours;
    costMethod='岐阜県警の標識板・取付・撤去単価と、東京の交通誘導労務（1名の時間按分）を合算。';
    timeMethod='支柱を再使用する板交換に、現場内の設置準備・片付けも含めたデモ設定。';
  }else{
    const {laborDaysPerTonne:days,dailyTonnesExclusive:limit,sundriesRate}=evidence.patch;
    if(scenario.tonnes.some(quantity=>quantity<=0||quantity>=limit)) throw new RangeError('小規模補修の適用範囲外');
    direct=scenario.tonnes.map(quantity=>Math.round(quantity*days.reduce((sum,day,i)=>sum+day*labor.rates[i],0)));
    sundries=direct.map(amount=>Math.floor(amount*sundriesRate));
    const {bagKg,bagYen}=evidence.material;
    material=scenario.tonnes.map(quantity=>Math.ceil(quantity*1000/bagKg)*bagYen);
    const crew=[1,1,2];
    const hoursPerTonne=Math.max(...days.map((day,i)=>day/crew[i]))*8;
    hours=scenario.tonnes.map((quantity,i)=>Math.ceil((quantity*hoursPerTonne+[.5,1][i])*2)/2);
    costMethod='林野庁の歩掛と東京の単価で施工労務を算定。工具等諸雑費は労務費の1％、材料は静岡市の20kg袋の落札単価を使用。交通誘導は1名の時間按分。';
    timeMethod='歩掛と想定班（世話役1・特殊1・普通2名）から現場時間を換算し、段取りに0.5〜1時間を加算。';
  }
  const breakdown=[{label:'施工労務',amount:direct},{label:'材料',amount:material},{label:'交通誘導',amount:traffic}];
  if(method==='patch') breakdown.push({label:'工具等諸雑費',amount:sundries});
  return {id,method,order,priority,scene,work,check,assumptions,hours,costMethod,timeMethod,
    cost:direct.map((amount,i)=>amount+material[i]+traffic[i]+sundries[i]),breakdown,
    sources:ids.map(id=>({id,...Object.fromEntries(['title','pages','url'].map(key=>[key,evidence[id][key]]))}))};
}

export const demoEstimates=demoDiscoveries.map(({id})=>estimate(id,selectCase(id)));

export async function estimateWithAgent(id){
  const scenario=selectCase(id);
  if(!scenario) throw new Error('試算対象がありません。');
  const passages=scenario.ids.map(id=>id+' '+evidence[id].facts).join('\n');
  const template=JSON.stringify({method:scenario.method,evidence:scenario.ids,summary:'工法の適用条件',check:'現地で確認する項目'});
  const answer=await respondAgent(operatorAgentName,
    '工法 '+scenario.work+'。状況 '+scenario.scene+' 前提 '+scenario.assumptions+'\n'+passages+
    '\nこのJSONのsummaryとcheckだけを日本語各1文に書き換える。methodとevidenceはそのまま写す。JSONのみ出力。\n'+template);
  const json=JSON.parse(answer.trim().replace(/^`{3}(?:json)?\s*|\s*`{3}$/gi,''));
  if(json.method!==scenario.method || !Array.isArray(json.evidence) ||
    !scenario.ids.every(id=>json.evidence.includes(id)) || json.evidence.some(id=>!scenario.ids.includes(id)) ||
    ![json.summary,json.check].every(value=>typeof value==='string'&&value.trim()&&value.length<=150)){
    throw new Error('資料に基づく回答の形式を確認できませんでした。');
  }
  return {...estimate(id,scenario,json.evidence.filter((id,i,ids)=>ids.indexOf(id)===i)),
    agent:{summary:json.summary,check:json.check}};
}
