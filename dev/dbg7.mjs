import { World } from '../src/physics.js';
let s=7919; const rnd=()=>{ s=(s*1664525+1013904223)>>>0; return s/4294967296; };
const W=900,H=600;
const w=new World(); w.setBounds(0,0,W,H); w.trace=true;
const fy=H-60;
w.addSegment(0,fy,W,fy,2,{rest:0.05,fric:0.7});
w.addSegment(2,0,2,H,0); w.addSegment(W-2,0,W-2,H,0);
for(let i=0;i<800;i++) w.addParticle({x:W/2+(rnd()-0.5)*400,y:H*0.2-rnd()*300,vx:0,vy:20,r:6,m:1,restitution:0.15,friction:0.45,roll:0.7,type:'x'});
for(let f=0;f<140;f++){ if(f>120) console.log('frame',f); w.step(1/60); }
