import { World } from '../src/physics.js';
const W=900,H=600;
const w=new World(); w.setBounds(0,0,W,H);
const fy=H-60;
w.addSegment(0,fy,W,fy,2,{rest:0.05,fric:0.7});
w.addSegment(2,0,2,H,0); w.addSegment(W-2,0,W-2,H,0);
const n=+process.argv[2]||300;
for(let i=0;i<n;i++) w.addParticle({x:W/2+(Math.random()-0.5)*80,y:H*0.3-Math.random()*120,vx:0,vy:20,r:6,m:1,restitution:0.15,friction:0.45,roll:0.7,type:'x'});
let t0=performance.now();
for(let f=0;f<600;f++){
  w.step(1/60);
  if(f%120===0||f===599){
    const sp=w.particles.map(p=>Math.hypot(p.vx,p.vy));
    const mx=Math.max(...sp);
    console.log('f',f,'maxSpeed',mx.toFixed(1),'sleep',w.particles.filter(p=>p.sleep).length,'avgY',(w.particles.reduce((a,p)=>a+p.y,0)/n).toFixed(1));
  }
}
console.log('avg step ms', ((performance.now()-t0)/600).toFixed(2));
