import { World } from '../src/physics.js';
function trial(n, iters, corr) {
  let s=7919; const rnd=()=>{ s=(s*1664525+1013904223)>>>0; return s/4294967296; };
  const W=900,H=600; const w=new World(); w.setBounds(0,0,W,H);
  const fy=H-60;
  w.addSegment(0,fy,W,fy,2,{rest:0.05,fric:0.7});
  w.addSegment(2,0,2,H,0); w.addSegment(W-2,0,W-2,H,0);
  for(let i=0;i<n;i++) w.addParticle({x:W/2+(rnd()-0.5)*Math.min(400,n*3),y:H*0.2-rnd()*Math.max(50,n*0.6),vx:0,vy:20,r:6,m:1,restitution:0.15,friction:0.45,roll:0.7,type:'x'});
  const origPairs = w._solvePairs.bind(w), origSeg = w._solveSegments.bind(w);
  w._solvePairs = (imp, rel) => origPairs(imp, rel * corr);
  const t0 = performance.now();
  for(let f=0;f<900;f++){
    // override iterations by monkeypatching step? simpler: call manually
    w.stepExperimental ? 0 : 0;
    w._iterationsOverride = iters;
    w.step(1/60);
  }
  const ms=(performance.now()-t0)/900;
  const sp=w.particles.map(p=>Math.hypot(p.vx,p.vy));
  return {n, iters, corr, ms:+ms.toFixed(2), sleep:w.particles.filter(p=>p.sleep).length, max:Math.max(...sp)|0, avg:+(sp.reduce((a,b)=>a+b,0)/n).toFixed(1), avgY:+(w.particles.reduce((a,p)=>a+p.y,0)/n).toFixed(1)};
}
console.log(trial(800, 3, 1));
console.log(trial(800, 6, 1));
console.log(trial(800, 8, 1));
