export const engines = [
  ['Google','https://www.google.com/search?q='],
  ['Bing','https://www.bing.com/search?q='],
  ['百度','https://www.baidu.com/s?wd='],
  ['DuckDuckGo','https://duckduckgo.com/?q='],
  ['GitHub','https://github.com/search?q=']
];
export const defaults = () => ({
  layout:{x:1,y:25}, title:'clock', word:'极简 · Minimal Tab', hour24:true, seconds:false,
  material:'milk', tone:'auto', tile:'clear', names:true, hover:true,
  engine:0, remember:false, newTab:false, theme:'light', idle:0, effect:'none',
  rotate:'fixed', backgrounds:false, minutes:30, chosen:'sky'
});
export const wallpaper=(id,kind,name,props={})=>({
  id,kind,name,fit:'cover',x:50,y:50,zoom:100,bright:100,blur:0,shade:0,...props
});
export const initial=()=>({prefs:defaults(),walls:[
  wallpaper('sky','gradient','晴空',{a:'#073568',b:'#9fdefa'}),
  wallpaper('solid','solid','纯色',{a:'#305879'})
]});
export function webURL(input) {
  const s=input.trim();
  if (!s || /[\u0000-\u001f\u007f\\]/.test(s)) return '';
  const explicit=/^https?:\/\//i.test(s);
  if (!explicit && /\s/.test(s)) return '';
  if (!explicit && !/^(?:localhost|\[[0-9a-f:]+\]|[^\s/:?#@]+\.[^\s/:?#@.]+)(?::\d+)?(?:[/?#]|$)/i.test(s)) return '';
  try {
    const u=new URL(explicit?s:'https://'+s);
    if (!['http:','https:'].includes(u.protocol)||!u.hostname||u.username||u.password) return '';
    return u.href;
  } catch {return ''}
}
export function destination(raw,index){
  const q=raw.trim(); if(!q)return '';
  return webURL(q)||engines[index][1]+encodeURIComponent(q);
}
export function pool({prefs,walls}){
  const photos=walls.filter(w=>w.kind==='file');
  return !prefs.backgrounds && photos.length ? photos : walls;
}
export function nextWall(list,except,random=Math.random){
  const pool=list.filter(w=>w.id!==except);
  return pool.length?pool[Math.floor(random()*pool.length)].id:list[0].id;
}
export function rotationKey(p,now,start){
  const d=new Date(now);
  switch(p.rotate){
    case 'day': return 'd-'+d.getFullYear()+'-'+d.getMonth()+'-'+d.getDate();
    case 'start':return 's-'+start;
    case 'interval':return 'i-'+p.minutes+'-'+Math.floor((now-(p.since||0))/(60000*p.minutes));
    default:return '';
  }
}
export function clockText(d,p){
  const two=v=>String(v).padStart(2,'0');
  const h=d.getHours();
  return two(p.hour24?h:h%12||12)+':'+two(d.getMinutes())+(p.seconds?':'+two(d.getSeconds()):'')+(p.hour24?'':h<12?' AM':' PM');
}
export function geometry(width,height,layout,count,expanded){
  const w=Math.min(width-36,746);
  const pad=Math.min(32,Math.max(0,(w-540)/5));
  const cols=Math.min(6,Math.max(1,Math.floor((w+pad+.00001)/(90+pad))));
  const row=height<470?86:106, rows=Math.ceil(count/cols)||1;
  const full=rows*row-18;
  const hero=height<470?52:expanded?82:116;
  const group=hero+48;
  const left=Math.min(width-w/2-18,Math.max(w/2+18,width*[.33,.5,.67][layout.x]));
  const gap=height<470?12:32;
  const minTop=height<470?6:16;
  const maxGrid=Math.max(60,height-group-gap-minTop-12);
  const visible=expanded?Math.min(maxGrid,full):0;
  const top=Math.max(minTop,Math.min(height-group-12-(expanded?visible+gap:0),height*layout.y/100-group/2-(expanded?Math.min(44,height*.061):0)));
  return {w,cols,row,pad,left,top,hero,gap,gridHeight:visible};
}
