import { World } from '../src/physics.js';
const W=900,H=600;
const w=new World(); w.setBounds(0,0,W,H);
const fy=H-60;
w.addSegment(0,fy,W,fy,2,{rest:0.05,fric:0.7});
w.addSegment(2,0,2,H,0); w.addSegment(W-2,0,W-2,H,0);
const n=800;
for(let i=0;i<n;i++) w.addParticle({x:W/2+(Math.random()-0.5)*400,y:H*0.2-Math.random()*300,vx:0,vy:20,r:6,m:1,restitution:0.15,friction:0.45,roll:0.7,type:'x'});
let prevMax=0;
for(let f=0;f<600;f++){
  w.step(1/60);
  let mx=0, worst=null;
  for(const p of w.particles){ const a=Math.abs(p.y)+Math.abs(p.x); if(!isFinite(a)){console.log('NONFINITE at frame',f,p.x,p.y,p.vx,p.vy); process.exit(1);} if(Math.abs(p.y)>mx){mx=Math.abs(p.y);worst=p;} }
  if(mx>1000 && prevMax<=1000){
    console.log('first blowup frame',f,'p',worst.x,worst.y,worst.vx,worst.vy,'sleep',worst.sleep,'px',worst.px,'py',worst.py);
    // step once more with prints
    break;
  }
  prevMax=mx;
}
