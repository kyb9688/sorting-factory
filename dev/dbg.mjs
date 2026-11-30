import { World } from '../src/physics.js';
const w = new World();
const W=1280,H=720; w.setBounds(0,0,W,H);
const floorY=H-150;
w.addSegment(0,floorY,W*0.34,floorY,0,{rest:0.05,fric:0.6});
w.addSegment(W*0.66,floorY,W,floorY,0,{rest:0.05,fric:0.6});
w.addSegment(W*0.34,floorY,W*0.34,H,0,{rest:0.1,fric:0.3});
w.addSegment(W*0.66,floorY,W*0.66,H,0,{rest:0.1,fric:0.3});
w.addSegment(0,H-8,W,H-8,0,{rest:0.05,fric:0.7});
w.addSegment(2,0,2,H,0,{rest:0.1,fric:0.4});
w.addSegment(W-2,0,W-2,H,0,{rest:0.1,fric:0.4});
for (let i=0;i<800;i++){
  w.addParticle({x:640+(Math.random()-0.5)*40,y:70+Math.random()*30,vx:0,vy:0,r:5+i%4,m:1,restitution:0.15,friction:0.45,roll:0.7,type:'x'});
}
for (let f=0;f<240;f++) w.step(1/60);
const buckets={};
let sample=[];
for(const p of w.particles){
  const k = `x${Math.round(p.x/160)}_y${Math.round(p.y/120)}`;
  buckets[k]=(buckets[k]||0)+1;
  if(p.x<0||p.x>W||p.y>H) sample.push([p.x|0,p.y|0,p.vx|0,p.vy|0]);
}
console.log(buckets);
console.log('sample out', sample.slice(0,8));
console.log('minmax x', Math.min(...w.particles.map(p=>p.x))|0, Math.max(...w.particles.map(p=>p.x))|0);
console.log('minmax y', Math.min(...w.particles.map(p=>p.y))|0, Math.max(...w.particles.map(p=>p.y))|0);
