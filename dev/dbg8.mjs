import { World } from '../src/physics.js';
let s=7919; const rnd=()=>{ s=(s*1664525+1013904223)>>>0; return s/4294967296; };
const W=900,H=600; const w=new World(); w.setBounds(0,0,W,H);
const fy=H-60;
w.addSegment(0,fy,W,fy,2,{rest:0.05,fric:0.7});
w.addSegment(2,0,2,H,0); w.addSegment(W-2,0,W-2,H,0);
for(let i=0;i<800;i++) w.addParticle({x:W/2+(rnd()-0.5)*400,y:H*0.2-rnd()*300,vx:0,vy:20,r:6,m:1,restitution:0.15,friction:0.45,roll:0.7,type:'x'});
for(let f=0;f<900;f++) w.step(1/60);
const sp=w.particles.map(p=>Math.hypot(p.vx,p.vy));
const bins=[0,0,0,0,0,0];
for(const v of sp){ if(v<2)bins[0]++; else if(v<10)bins[1]++; else if(v<30)bins[2]++; else if(v<80)bins[3]++; else if(v<200)bins[4]++; else bins[5]++; }
console.log('speed bins <2,<10,<30,<80,<200,200+', bins);
const fast=w.particles.filter(p=>Math.hypot(p.vx,p.vy)>80).slice(0,6).map(p=>({x:p.x|0,y:p.y|0,vx:p.vx|0,vy:p.vy|0,sl:p.sleep,st:+p.sleepT.toFixed(2)}));
console.log(fast);
console.log('avgY', (w.particles.reduce((a,p)=>a+p.y,0)/800).toFixed(1), 'floor contact expected', fy-8);
