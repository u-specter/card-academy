/* Салют при победе — лёгкий canvas, без библиотек. */
export function fireConfetti(){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  if(document.getElementById('confetti'))return;
  const c=document.createElement('canvas');
  c.id='confetti';
  document.body.appendChild(c);
  const x=c.getContext('2d');
  c.width=innerWidth;c.height=innerHeight;
  const colors=['#F59E0B','#FBBF24','#34D399','#38BDF8','#F87171','#A78BFA','#FFD97A'];
  const P=Array.from({length:130},()=>({
    x:Math.random()*c.width,
    y:-30-Math.random()*c.height*0.6,
    vx:(Math.random()-.5)*2.6,
    vy:2.6+Math.random()*3.6,
    s:5+Math.random()*7,
    r:Math.random()*Math.PI,
    vr:(Math.random()-.5)*.32,
    col:colors[(Math.random()*colors.length)|0],
  }));
  const t0=performance.now();
  (function frame(t){
    x.clearRect(0,0,c.width,c.height);
    for(const p of P){
      p.x+=p.vx;p.y+=p.vy;p.r+=p.vr;
      x.save();x.translate(p.x,p.y);x.rotate(p.r);
      x.fillStyle=p.col;x.fillRect(-p.s/2,-p.s/2,p.s,p.s*0.62);
      x.restore();
    }
    if(t-t0<2600)requestAnimationFrame(frame);
    else c.remove();
  })(t0);
}
