import { World } from '../src/physics.js';
function run(seed){
  let s=seed; const rnd=()=>{ s=(s*1664525+1013904223)>>>0; return s/4294967296; };
  const W=900,H=600;
  const w=new World(); w.setBounds(0,0,W,H);
  const fy=H-60;
  w.addSegment(0,fy,W,fy,2,{rest:0.05,fric:0.7});
  w.addSegment(2,0,2,H,0); w.addSegment(W-2,0,W-2,H,0);
  for(let i=0;i<800;i++) w.addParticle({x:W/2+(rnd()-0.5)*400,y:H*0.2-rnd()*300,vx:0,vy:20,r:6,m:1,restitution:0.15,friction:0.45,roll:0.7,type:'x'});
  let bad=null;
  for(let f=0;f<900;f++){
    w.step(1/60);
    for(const p of w.particles){ if(!isFinite(p.y)||Math.abs(p.y)>5000||Math.abs(p.x)>5000){ bad={f,x:p.x,y:p.y,vx:p.vx,vy:p.vy,px:p.px,py:p.py,m:p.m,r:p.r,sleep:p.sleep}; break; } }
    if(bad) break;
  }
  const sp=w.particles.map(p=>Math.hypot(p.vx,p.vy));
  return {seed, bad, maxSp: Math.max(...sp).toFixed(0), sleep: w.particles.filter(p=>p.sleep).length};
}
for(let s=1;s<=6;s++) console.log(JSON.stringify(run(s*7919)));
