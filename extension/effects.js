// One shared canvas. No timers for a disabled or hidden scene.
export function particles(canvas){
  const g=canvas.getContext('2d');
  let frame=0,kind='none',items=[],previous=0;
  function create(start=false) {
    const r=Math.random();
    return {x:Math.random()*(canvas.width+140),y:start?Math.random()*canvas.height:-24,
      size:1+r*2.3,speed:17+r*39,phase:Math.random()*6,angle:r*4};
  }
  function paint(t){
    frame=requestAnimationFrame(paint);
    if(t-previous<31)return;
    const dt=Math.min(.05,(t-previous)/1000);previous=t;
    g.clearRect(0,0,canvas.width,canvas.height);
    for(const p of items){
      const rain=kind==='rain';
      p.y+=dt*p.speed*(rain?11:1);
      p.x+=dt*(rain?-70:Math.sin(t/1100+p.phase)*17+5);
      if(p.y>canvas.height+25||p.x< -30)Object.assign(p,create());
      g.save();g.translate(p.x,p.y);g.globalAlpha=.28+p.size*.14;
      if(kind==='snow'){
        g.fillStyle='white';g.beginPath();g.arc(0,0,p.size*.8,0,7);g.fill();
      }else if(rain){
        g.strokeStyle='#cceaffaa';g.lineWidth=.9;g.beginPath();g.moveTo(0,0);g.lineTo(-2,p.size*5);g.stroke();
      }else{
        g.rotate(t*.001+p.angle);g.scale(1,.4+.6*Math.abs(Math.sin(t*.001+p.phase)));
        g.fillStyle=kind==='leaves'?'#e29236':'#ffcadc';g.beginPath();
        g.ellipse(0,0,p.size*2,p.size,0,0,7);g.fill();
      }
      g.restore();
    }
  }
  return (type)=>{
    cancelAnimationFrame(frame);frame=0;
    canvas.hidden=type==='none'||document.hidden;
    if(canvas.hidden){canvas.width=canvas.height=1;return}
    kind=type;canvas.width=innerWidth;canvas.height=innerHeight;
    items=Array.from({length:Math.min(125,Math.ceil(innerWidth/15))},()=>create(true));
    frame=requestAnimationFrame(paint);
  };
}
