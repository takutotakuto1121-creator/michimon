'use strict';

// Lottie shapes are built once and passed to the local player as animationData.
window.MichimonAnimations = (() => {
  const value = v => ({a:0,k:v});
  const animated = frames => ({a:1,k:frames.map(([t,s],i) => i === frames.length - 1
    ? {t,s}
    : {t,s,i:{x:[0.67],y:[1]},o:{x:[0.33],y:[0]}})});
  const ellipse = (x,y,w,h) => ({ty:'el',p:value([x,y]),s:value([w,h]),d:1});
  const path = (v,i,o) => ({ty:'sh',ks:value({v,i,o,c:true})});
  const fill = (color,opacity=100) => ({ty:'fl',c:value(color),o:value(opacity),r:1});
  const group = shapes => ({ty:'gr',it:[...shapes,{ty:'tr',a:value([0,0]),p:value([0,0]),s:value([100,100]),r:value(0),o:value(100),sk:value(0),sa:value(0)}]});
  const layer = (ind,shapes,opts={}) => ({
    ty:4,ind,nm:opts.name || 'Shape',sr:1,ip:0,op:opts.end || 108,st:0,bm:0,
    ks:{p:opts.pos || value([0,0,0]),a:value(opts.anchor || [0,0,0]),
      s:opts.scale || value([100,100,100]),r:opts.rotation || value(0),o:opts.opacity || value(100)},
    shapes:shapes.map(([shape,color,opacity])=>group([shape,fill(color,opacity)]))
  });
  const animation = (w,h,op,layers) => ({v:'5.13.0',fr:30,ip:0,op,w,h,layers,assets:[]});
  const ink=[0.08,0.11,0.105,1], white=[1,0.99,0.94,1], red=[0.85,0.14,0.16,1];

  function eye() {
    const lid = path([[5.5,55],[60,5.5],[114.5,55]], [[0,0],[-28,0],[0,-27]], [[0,-27],[28,0],[0,0]]);
    return animation(120,120,108,[layer(1,[
      [ellipse(72,72,13,13),white], [ellipse(80,90,50,53),ink], [lid,red],
      [ellipse(60,56,109,10),ink], [ellipse(60,60,110,110),white], [ellipse(60,60,120,120),ink]
    ],{pos:value([60,60,0]),anchor:[60,60,0],scale:animated([[0,[100,100,100]],[68,[100,100,100]],
      [72,[100,13,100]],[77,[100,100,100]],[107,[100,100,100]]])})]);
  }

  function mouth() {
    const talk = [[0,[100,24,100]],[5,[100,24,100]],[10,[100,61,100]],[15,[100,100,100]],[20,[100,100,100]]];
    return animation(120,75,21,[layer(1,[
      [ellipse(65,49,48,25),[0.95,0.31,0.34,1]], [ellipse(60,36,98,58),ink]
    ],{pos:value([60,39,0]),anchor:[60,39,0],scale:animated(talk),end:21})]);
  }

  function burst(rank, color) {
    const layers=[];
    const counts={SS:20,S:13,A:9,B:5,C:3,'保留':0};
    const count=counts[rank];
    for(let i=0;i<count;i++){
      const angle=(i/count)*2*Math.PI;
      const x=Math.cos(angle),y=Math.sin(angle);
      const radius=94+i%4*14;
      layers.push(layer(i+1,[[ellipse(0,0,9+i%4*2,21+i%4*4),color]],{
        pos:animated([[0,[200,140,0]],[18,[200+x*radius,140+y*radius,0]],[43,[200+x*radius*1.2,140+y*radius*1.2,0]]]),
        rotation:value(angle*180/Math.PI+90),
        opacity:animated([[0,[0]],[11,[100]],[26,[85]],[43,[0]]]),
        end:46
      }));
    }
    if(rank==='SS'||rank==='S'){
      const ring=group([ellipse(0,0,192,192),{ty:'st',c:value(color),o:value(95),w:value(4),lc:2,lj:2}]);
      const wave=layer(count+1,[],{pos:value([200,140,0]),scale:animated([[0,[24,24,100]],[34,[165,165,100]]]),
        opacity:animated([[0,[0]],[10,[90]],[36,[0]]]),end:46});
      wave.shapes=[ring];
      layers.push(wave);
    }
    return animation(400,280,46,layers);
  }
  return {eye,mouth,burst};
})();
