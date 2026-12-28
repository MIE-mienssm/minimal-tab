import {engines,defaults,initial,wallpaper,webURL,destination,clockText,pool,nextWall,rotationKey,geometry} from './core.js';
import {get,storePhoto,resize,remove,toImage} from './media.js';
import {art,brands} from './art.js';
import {particles} from './effects.js';

const $=id=>document.getElementById(id), body=document.body;
const search=$('search'),input=$('query'),menu=$('menu'),panel=$('panel'),drawer=$('settings'),links=$('links'),editor=$('editor');
const stateKey='sky.v1',linksKey='sky.links',clockKey='sky.engine',rotation='sky.rotation';
const setVar=(node,k,v)=>node.style.setProperty('--'+k,v);
function element(tag,cls,label){
  const e=document.createElement(tag);if(cls)e.className=cls;
  if(label!==undefined)e.textContent=label;
  return e;
}
function svg(name){
  const t=element('template');t.innerHTML=art[name];return t.content.firstElementChild;
}
function button(label,fn,cls='',icon){
  const b=element('button',cls,label);b.type='button';b.onclick=fn;if(icon)b.prepend(svg(icon));return b;
}
let noticeTimer;
function notify(s){
  $('notice').textContent=s;$('notice').hidden=false;clearTimeout(noticeTimer);
  noticeTimer=setTimeout(()=>$('notice').hidden=true,3100);
}
function read(key,fallback){
  try{return JSON.parse(localStorage.getItem(key))??fallback}
  catch{return fallback}
}
function write(key,data){
  try{localStorage.setItem(key,JSON.stringify(data));return true}
  catch{notify('保存失败，请检查本地存储空间。');return false}
}
let state=read(stateKey,initial()),sites=read(linksKey,[]);
const prefs=()=>state.prefs;
let current=prefs().chosen,session=0,selectedEngine=prefs().remember?read(clockKey,prefs().engine):prefs().engine;
let page='',snapshot=null,expanded=false,drag=null,cropping=false,editing='',custom='',clockTimer,rotateTimer,idleTimer;
let imageURL='',decoded=null,loading=0,iconVersion=0,activePic='',suspendUntil=0;
let focusBefore=null,selection=[0,0],menuOwner=null;
const queuedDeletes=new Set();
const effects=particles($('fx'));
const wall=()=>state.walls.find(w=>w.id===current)||state.walls[0];
const layout=()=>wall().layout||prefs().layout;
function save(){
  if(write(stateKey,state))return true;
  state=read(stateKey,initial());current=wall().id;refreshAll();
  if(page)showPage(page);
  return false;
}
function updateSites(next){
  if(!write(linksKey,next))return false;
  sites=next;renderLinks();arrange();return true;
}
function updateTitle(){
  clearTimeout(clockTimer);
  const p=prefs(),kind=p.title==='image'&&!p.mark?'clock':p.title;
  $('time').hidden=kind!=='clock';$('word').hidden=kind!=='text';$('mark').hidden=kind!=='image';
  if(kind==='text')$('word').textContent=p.word.trim()||'极简 · Minimal Tab';
  if(kind==='image')$('mark').src=p.mark;
  if(kind!=='clock'||document.hidden)return;
  const now=new Date();
  $('time').textContent=clockText(now,p);
  $('time').classList.toggle('long',p.seconds||!p.hour24);
  const period=p.seconds?1000:60000;clockTimer=setTimeout(updateTitle,period-Date.now()%period+10);
}
function imageStyle(w){
  if(w.kind==='solid')return w.a;
  return 'linear-gradient(167deg,'+w.a+','+w.b+')';
}
function thumb(w,b){
  if(w.kind==='file'){
    get(w.id+'-thumb').then(src=>{if(src)b.style.backgroundImage='url("'+src+'")'}).catch(()=>{});
  }else b.style.background=imageStyle(w);
}
function photoPlacement(){
  const w=wall(),file=w.kind==='file';
  const z=w.fit==='manual'?w.zoom/100:1;
  const im=$('image');
  $('fill').hidden=!file||w.fit!=='contain';
  if(!file){im.style.background=imageStyle(w);im.style.backgroundRepeat='no-repeat'}
  else{
    im.style.backgroundColor='transparent';
    im.style.backgroundSize=w.fit==='contain'?'contain':'cover';
    im.style.backgroundPosition=w.fit==='manual'?w.x+'% '+w.y+'%':'center';
    if(decoded&&w.fit==='manual'){
      const ratio=Math.max(innerWidth/decoded.naturalWidth,innerHeight/decoded.naturalHeight)*z;
      im.style.backgroundSize=decoded.naturalWidth*ratio+'px '+decoded.naturalHeight*ratio+'px';
    }
  }
  $('photo').style.filter='brightness('+w.bright+'%) blur('+w.blur+'px)';
  $('photo').style.transform=w.blur?'scale('+(1+4*w.blur/Math.max(1,Math.min(innerWidth,innerHeight)))+')':'none';
  $('shade').style.background='rgba(0,0,0,'+w.shade/100+')';
  sampleTone();
}
async function showWall(){
  const w=wall(),token=++loading;
  if(w.kind==='file'&&w.id!==activePic){
    try{
      const blob=await get(w.id);
      if(!blob)throw Error('图片缺失');
      const im=await toImage(blob);
      if(token!==loading){URL.revokeObjectURL(im.src);return}
      if(imageURL)URL.revokeObjectURL(imageURL);
      decoded=im;activePic=w.id;imageURL=im.src;
      $('image').style.backgroundImage=$('fill').style.backgroundImage='url("'+imageURL+'")';
    }catch{
      if(token!==loading)return;
      notify('壁纸读取失败，暂时显示晴空。');current='sky';return showWall()
    }
  }
  if(w.kind!=='file'){
    if(imageURL)URL.revokeObjectURL(imageURL);
    imageURL='';activePic='';decoded=null;$('fill').style.backgroundImage='';
  }
  photoPlacement();arrange();
}
// A small local sample at the heading and the input. No frame-by-frame image processing.
function sampleTone(){
  const w=wall(),p=prefs(),l=layout(),width=innerWidth,height=innerHeight;
  const canvas=element('canvas');canvas.width=100;canvas.height=60;
  const g=canvas.getContext('2d',{willReadFrequently:true});
  g.fillStyle='#1c4975';g.fillRect(0,0,100,60);
  if(w.kind==='file'&&decoded){
    function draw(fit){
      const a=fit==='contain'?Math.min:Math.max;
      const scale=a(width/decoded.naturalWidth,height/decoded.naturalHeight)*(fit==='manual'?w.zoom/100:1);
      const dw=decoded.naturalWidth*scale/width*100,dh=decoded.naturalHeight*scale/height*60;
      g.drawImage(decoded,(100-dw)*(fit==='manual'?w.x/100:.5),(60-dh)*(fit==='manual'?w.y/100:.5),dw,dh)
    }
    if(w.fit==='contain')draw('cover');draw(w.fit)
  }else if(w.a){
    const grad=g.createLinearGradient(0,0,10,60);grad.addColorStop(0,w.a);grad.addColorStop(1,w.b||w.a);
    g.fillStyle=grad;g.fillRect(0,0,100,60)
  }
  const data=g.getImageData(0,0,100,60).data;
  const pos=geometry(width,height,l,sites.length,false);
  function sample(y,range){
    const rgb=[0,0,0];let count=0;
    for(let j=0;j<60;j++)for(let i=0;i<100;i++){
      if(Math.abs(i*width/100-pos.left)>range||Math.abs(j*height/60-y)>32)continue;
      for(let k=0;k<3;k++)rgb[k]+=data[(j*100+i)*4+k];
      count++;
    }
    return rgb.map(v=>Math.round(Math.min(255,v/Math.max(1,count)*w.bright/100)*(1-w.shade/100)));
  }
  const lum=([r,g,b])=>.21*r+.72*g+.07*b;
  const clock=lum(sample(pos.top+pos.hero*.4,120)),rgb=sample(pos.top+pos.hero+24,pos.w/2);
  const dark=(v)=>p.tone==='dark'||(p.tone==='auto'&&v>164);
  const darkText=dark(lum(rgb)),night=dark(clock);
  setVar(body,'clock',night?'#102e4d':'white');
  setVar(body,'clockshadow',night?'#ffffff85':'#03193468');
  setVar(body,'dim',Math.min(.55,.26+Math.max(0,lum(rgb)-80)*.0017));
  setVar(body,'tint','rgba('+rgb.map(v=>Math.round(v*.42)).join(',')+',.72)');
  setVar(body,'glass',darkText?'#ffffff45':'#0a1a313b');
  setVar(body,'foreground',darkText?'#102642':'white');
  setVar(body,'focus',darkText?'#f6fbffe8':'#122b48e3');
  setVar(body,'boost','rgba(255,255,255,'+(lum(rgb)<90?.22:.16)+')');
}
async function rotate(newTab=false,force=false){
  clearTimeout(rotateTimer);
  const p=prefs();
  if(p.rotate==='tab'){
    if(newTab||force){
      const last=read(rotation,{}).id||current;
      current=nextWall(pool(state),last);write(rotation,{id:current});
    }
  }else if(p.rotate==='fixed')current=p.chosen;
  else{
    const key=rotationKey(p,Date.now(),session);
    const rec=read(rotation,{});
    if(force||key!==rec.key||!state.walls.some(w=>w.id===rec.id)){
      current=nextWall(pool(state),rec.id||current);write(rotation,{key,id:current})
    }else current=rec.id;
  }
  if(!document.hidden&&['interval','day'].includes(p.rotate)){
    const d=new Date(),ms=p.rotate==='day'?new Date(d.getFullYear(),d.getMonth(),d.getDate()+1)-d:p.minutes*60000-(Date.now()-(p.since||0))%(p.minutes*60000);
    rotateTimer=setTimeout(()=>{if(!page&&!cropping)rotate();},Math.min(2147483000,Math.max(100,ms+60)));
  }
  if(force||newTab||wall().id!==body.dataset.wall){body.dataset.wall=wall().id;await showWall()}
}
function setWall(id){
  current=id;const p=prefs();p.chosen=id;
  const key=rotationKey(p,Date.now(),session);
  if(p.rotate!=='fixed')write(rotation,{key,id});
  if(save()){body.dataset.wall=id;showWall();if(page)showPage(page,true)}
}
function isOpen(){return page==='links'||(!page&&expanded)}
function arrange(){
  const open=isOpen();
  const geo=geometry(innerWidth,innerHeight,layout(),sites.length,open);
  body.classList.toggle('open',open);
  links.inert=!open||!!page;
  for(const k of ['left','top','hero','pad','row','gap'])setVar(body,k,geo[k]+'px');
  setVar(body,'cols',geo.cols);setVar(body,'grid',geo.gridHeight+'px');setVar(body,'width',geo.w+'px');
  links.className=[prefs().tile,prefs().names?'':'compact',prefs().hover?'hint':''].join(' ');
  search.className=prefs().material;
  document.documentElement.dataset.theme=prefs().theme;
  if(!open)links.scrollTop=0;
}
function refreshAll(){
  renderLinks();updateTitle();arrange();effects(prefs().effect);
  body.dataset.wall=wall().id;showWall();rotate();
}
function engineBadge(i){
  const e=element('span','brand');e.innerHTML=brands[i];return e;
}
function showEngine(){
  const b=$('engine');b.replaceChildren(engineBadge(selectedEngine));
  b.title=engines[selectedEngine][0]+' · 单击或滚轮切换';
  b.setAttribute('aria-label',b.title);$('submit').replaceChildren(svg('Search'));
}
function chooseEngine(i,focus=true){
  selectedEngine=i;showEngine();
  if(prefs().remember)write(clockKey,i);
  if(focus){input.focus();input.setSelectionRange(...selection)}
}
function go(to,newTab){
  if(!to)return;
  if(newTab)window.open(to,'_blank','noopener,noreferrer');else location.assign(to);
}
search.onsubmit=e=>{e.preventDefault();go(destination(input.value,selectedEngine),false)};
input.onkeydown=e=>{
  if(e.key==='Enter'&&e.altKey&&!e.isComposing){
    e.preventDefault();go(destination(input.value,selectedEngine),true);
  }
};
input.onblur=()=>selection=[input.selectionStart,input.selectionEnd];
$('engine').onmousedown=e=>{if(e.button===0)e.preventDefault()};
$('engine').onclick=()=>{
  if(menuOwner===$('engine')){hideMenu();return}
  if(document.activeElement===input)selection=[input.selectionStart,input.selectionEnd];
  const r=$('engine').getBoundingClientRect();
  popup(r.left,r.bottom+6,engines.map(([name],i)=>[name,()=>chooseEngine(i),engineBadge(i),i===selectedEngine]),$('engine'));
};
let lastWheel=-Infinity;
$('engine').addEventListener('wheel',e=>{
  if(e.ctrlKey||!e.deltaY)return;e.preventDefault();
  if(performance.now()-lastWheel<150)return;
  lastWheel=performance.now();hideMenu();
  chooseEngine((selectedEngine+Math.sign(e.deltaY)+engines.length)%engines.length,false);
},{passive:false});
function popup(x,y,items,owner){
  hideMenu();menuOwner=owner;menu.hidden=false;
  for(const item of items){
    if(!item){menu.append(element('hr'));continue}
    const [text,fn,ic,active]=item;
    const b=button(text,()=>{hideMenu();fn()});
    if(ic)b.prepend(typeof ic==='string'?svg(ic):ic);
    if(active){const tick=svg('Check');tick.classList.add('chosen');b.append(tick)}
    b.setAttribute('role','menuitem');menu.append(b)
  }
  menu.style.left=Math.max(6,Math.min(x,innerWidth-menu.offsetWidth-8))+'px';
  menu.style.top=Math.max(6,Math.min(y,innerHeight-menu.offsetHeight-8))+'px';
  menu.querySelector('button')?.focus({preventScroll:true})
}
function hideMenu(){menu.hidden=true;menu.replaceChildren();menuOwner=null}
function iconNode(link){
  const letter=()=>element('span','letter',(Array.from(new URL(link.url).hostname.replace(/^www\./,''))[0]||'?').toUpperCase());
  let source=link.icon;
  if(!source&&globalThis.chrome?.runtime?.getURL){
    const u=new URL(chrome.runtime.getURL('/_favicon/'));
    u.searchParams.set('pageUrl',link.url);u.searchParams.set('size','32');source=u.href;
  }
  if(!source)return letter();
  const image=element('img');image.alt='';image.draggable=false;
  image.onerror=()=>image.replaceWith(letter());image.src=source;return image;
}
function renderLinks(){
  links.replaceChildren();
  if(!sites.length){links.append(element('p','empty','右键单击空白处，添加快捷方式'));return}
  for(const entry of sites){
    const a=element('a','site');a.href=entry.url;a.draggable=true;a.dataset.id=entry.id;
    a.rel='noopener noreferrer';a.setAttribute('aria-label',entry.name);
    if(prefs().newTab)a.target='_blank';
    const icon=element('span','tile');icon.append(iconNode(entry));
    a.append(icon,element('span','label',entry.name));links.append(a);
  }
}
function updatePreview(){
  $('editError').textContent='';
  const u=webURL($('url').value);
  $('preview').replaceChildren(u?iconNode({url:u,icon:custom}):svg('Link'));
  $('name').placeholder=u?new URL(u).hostname.replace(/^www\./,''):'默认使用域名'
}
function edit(entry){
  $('more').disabled=$('save').disabled=false;editing=entry?.id||'';custom=entry?.icon||'';iconVersion++;
  editor.querySelector('h2').textContent=entry?'编辑快捷方式':'添加快捷方式';
  $('url').value=entry?.url||'';$('name').value=entry?.name||'';$('editError').textContent='';
  $('more').hidden=!!entry;$('save').textContent=entry?'保存':'保存并关闭';
  updatePreview();if(!editor.open)editor.showModal();$('url').focus();
}
function commitSite(again){
  if($('save').disabled)return;
  const url=webURL($('url').value);
  if(!url){$('editError').textContent='请填写有效的 HTTP 或 HTTPS 网址。';$('url').focus();return}
  const name=$('name').value.trim()||new URL(url).hostname.replace(/^www\./,'');
  const entry={url,name,icon:custom,id:editing||crypto.randomUUID()};
  const fresh=read(linksKey,[]);
  if(editing&&!fresh.some(s=>s.id===editing)){$('editError').textContent='此项已在其他标签页删除。';return}
  const next=editing?fresh.map(s=>s.id===editing?entry:s):[...fresh,entry];
  if(!updateSites(next)){$('editError').textContent='保存失败，请缩小自定义图标或释放空间。';return}
  expanded=true;arrange();
  if(again)edit();else editor.close();
}
$('url').oninput=updatePreview;
$('cancel').onclick=()=>editor.close();$('more').onclick=()=>commitSite(true);
$('editForm').onsubmit=e=>{e.preventDefault();commitSite(false)};
$('chooseIcon').onclick=()=>$('iconfile').click();
$('autoIcon').onclick=()=>{$('more').disabled=$('save').disabled=false;iconVersion++;custom='';updatePreview()};
async function readArt(file,limit){
  if(!file||!/^image\/(png|webp|jpeg|x-icon|vnd.microsoft.icon)$/.test(file.type))throw Error();
  const img=await toImage(file);
  try{return resize(img,limit)}finally{URL.revokeObjectURL(img.src)}
}
$('iconfile').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;e.target.value='';
  const v=++iconVersion;$('more').disabled=$('save').disabled=true;
  try{const result=await readArt(file,80);if(v===iconVersion){custom=result;updatePreview()}}
  catch{$('editError').textContent='图标无法读取，请尝试 PNG 图片。'}
  finally{if(v===iconVersion)$('more').disabled=$('save').disabled=false}
};
function ask(title,desc,confirm,fn){
  const q=$('question');q.querySelector('h2').textContent=title;q.querySelector('p').textContent=desc;
  $('yes').textContent=confirm;$('yes').onclick=()=>{q.close();fn()};$('no').onclick=()=>q.close();q.showModal();$('no').focus();
}
function siteActions(entry){
  return [['打开',()=>go(entry.url,false),'ArrowUpRight'],['在新标签页打开',()=>go(entry.url,true),'ExternalLink'],null,
    ['编辑',()=>edit(entry),'Pencil'],['删除',()=>ask('删除快捷方式？',entry.name,'删除',()=>updateSites(read(linksKey,[]).filter(l=>l.id!==entry.id))),'Trash2']];
}

function resetDrag(){
  for(const node of links.children){node.style.transform='';node.style.transition='';node.classList.remove('drag')}
  drag=null;
}
links.ondragstart=e=>{
  const a=e.target.closest('.site');if(!a)return;
  const cells=[...links.children];
  drag={from:cells.indexOf(a),to:cells.indexOf(a),scroll:links.scrollTop,boxes:cells.map(node=>node.getBoundingClientRect())};
  e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',a.dataset.id);
  requestAnimationFrame(()=>{if(drag)a.classList.add('drag')});
};
links.ondragover=e=>{
  if(!drag)return;e.preventDefault();e.dataTransfer.dropEffect='move';
  const {from,boxes,scroll}=drag;
  const distance=r=>Math.hypot(e.clientX-r.x-r.width/2,e.clientY-r.y-r.height/2+links.scrollTop-scroll);
  const to=boxes.reduce((best,r,i)=>distance(r)<distance(boxes[best])?i:best,0);
  if(to===drag.to)return;drag.to=to;
  [...links.children].forEach((node,i)=>{
    if(i===from)return;
    const j=i>from&&i<=to?i-1:i<from&&i>=to?i+1:i;
    node.style.transition='transform .15s ease';
    node.style.transform='translate('+(boxes[j].x-boxes[i].x)+'px,'+(boxes[j].y-boxes[i].y)+'px)';
  });
};
links.ondragleave=e=>{
  if(drag&&!links.contains(e.relatedTarget)){
    drag.to=drag.from;for(const n of links.children)n.style.transform='';
  }
};
links.ondrop=e=>{
  if(!drag)return;e.preventDefault();const {from,to}=drag;resetDrag();
  const next=sites.slice();next.splice(to,0,next.splice(from,1)[0]);const top=links.scrollTop;
  updateSites(next);links.scrollTop=top
};
document.addEventListener('dragend',resetDrag);

function activity(){
  clearTimeout(idleTimer);
  if(!prefs().idle||document.hidden||body.classList.contains('viewing'))return;
  idleTimer=setTimeout(()=>{
    if(page||!menu.hidden||editor.open||$('question').open||drag||document.activeElement===input||input.value)activity();
    else admire(false);
  },prefs().idle*1000)
}
function admire(manual){
  clearTimeout(idleTimer);hideMenu();document.activeElement?.blur();
  $('main').inert=true;body.classList.add('viewing');
  suspendUntil=performance.now()+(manual?460:0);
}
function wake(){
  body.classList.remove('viewing');$('main').inert=false;activity()
}
document.addEventListener('pointermove',()=>{
  if(body.classList.contains('viewing')&&performance.now()>suspendUntil)wake();
  else activity()
},{passive:true});
document.addEventListener('click',e=>{
  if(e.target.type==='file')return;
  activity();const path=e.composedPath();
  if(body.classList.contains('viewing')){wake();e.preventDefault();return}
  if(path.includes(menu)||path.includes(editor)||path.includes($('question')))return;
  if(!menu.hidden){hideMenu();e.preventDefault();e.stopPropagation?.();return}
  if(page){
    if(!path.includes(drawer)&&!cropping)closeSettings();
    if(!path.includes(drawer))e.preventDefault();return;
  }
  if(path.includes(search)||e.target.closest('.site'))return;
  expanded=!expanded;input.blur();arrange()
},true);
document.addEventListener('contextmenu',e=>{
  if(e.shiftKey||e.target.closest('input,form,dialog,aside,select'))return;
  e.preventDefault();activity();
  if(body.classList.contains('viewing')){wake();return}
  if(page)return;
  const a=e.target.closest('.site'),entry=sites.find(s=>s.id===a?.dataset.id);
  const actions=entry?siteActions(entry):[
    ['添加快捷方式',()=>edit(),'Plus'],
    ['切换壁纸',()=>{
      const items=pool(state);
      setWall(nextWall(items.length>1?items:state.walls,current))
    },'Shuffle'],
    ['欣赏图片',()=>admire(true),'Eye'],null,
    ['自定义',()=>openSettings(),'SlidersHorizontal']
  ];
  popup(e.clientX,e.clientY,actions,a||body);
});
document.addEventListener('keydown',e=>{
  activity();
  if(body.classList.contains('viewing')){wake();e.preventDefault();return}
  if(editor.open||$('question').open)return;
  if(!menu.hidden){
    if(e.key==='Escape'){const prev=menuOwner;hideMenu();prev?.focus();e.preventDefault();return}
    if(['ArrowDown','ArrowUp','Tab'].includes(e.key)){
      e.preventDefault();const items=[...menu.querySelectorAll('button')],i=items.indexOf(document.activeElement);
      items[(i+(e.key==='ArrowUp'||e.shiftKey?-1:1)+items.length)%items.length].focus()
    }return
  }
  if(e.key==='Escape'){
    if(cropping){stopCrop();return}
    if(page){closeSettings();return}
    input.blur();expanded=false;arrange()
  }
  if(e.altKey&&e.code==='KeyS'&&!page){e.preventDefault();openSettings()}
});
document.addEventListener('wheel',activity,{passive:true});
function openSettings(){
  if(page)return;
  snapshot={data:structuredClone(state),wall:current,engine:selectedEngine,last:read(clockKey,0),rotation:read(rotation,{})};
  focusBefore=document.activeElement;drawer.inert=false;$('main').inert=true;
  clearTimeout(rotateTimer);showPage('home');$('close').focus({preventScroll:true})
}
function stopCrop(){
  cropping=false;body.classList.remove('crop');if(page)showPage('wall',true)
}
function closeSettings(){
  page='';snapshot=null;drawer.inert=true;$('main').inert=false;
  cropping=false;body.classList.remove('crop');arrange();rotate();activity();
  if(queuedDeletes.size){
    const orphan=[...queuedDeletes].filter(id=>!state.walls.some(w=>w.id===id));
    queuedDeletes.clear();if(orphan.length)remove(orphan).catch(()=>notify('旧壁纸缓存清理失败'));
  }
  if(focusBefore?.isConnected)focusBefore.focus({preventScroll:true});
}
function undo(){
  if(!snapshot)return;
  const previous=state;state=structuredClone(snapshot.data);
  current=snapshot.wall;selectedEngine=snapshot.engine;
  if(!save())return;
  write(rotation,snapshot.rotation);write(clockKey,snapshot.last);
  for(const w of previous.walls)if(w.kind==='file'&&!state.walls.some(b=>b.id===w.id))queuedDeletes.add(w.id);
  showEngine();refreshAll();clearTimeout(rotateTimer);showPage('home');notify('已撤销本次设置修改')
}
$('back').onclick=()=>{if(cropping)stopCrop();else showPage('home')};
$('close').onclick=closeSettings;$('undo').onclick=undo;
for(const [id,ic] of [['undo','Undo2'],['back','ArrowLeft'],['close','X']])$(id).replaceChildren(svg(ic));
function section(text,extra){
  const h=element('h3','',text);if(extra)h.append(extra);panel.append(h);
}
function note(text){panel.append(element('p','note',text))}
function rule(){panel.append(element('hr'))}
function action(t,fn,ic,danger=false){panel.append(button(t,fn,'wide'+(danger?' danger':''),ic))}
function row(name,label,icon,next){
  const e=button('',()=>showPage(next),'row',icon);
  e.append(element('span','',name),element('small','',label),svg('ChevronRight'));panel.append(e)
}
function choices(label,options,value,change){
  const group=element('div','seg');group.setAttribute('role','group');group.setAttribute('aria-label',label);
  for(const [key,text] of options){
    const b=button(text,()=>{
      for(const item of group.children)item.setAttribute('aria-pressed',item===b);
      change(key);
    });b.setAttribute('aria-pressed',key===value);group.append(b)
  }
  panel.append(group);
}
function line(text,control){
  const container=element('label','line');container.append(element('span','',text),control);panel.append(container)
}
function toggle(name,value,fn){
  const check=element('input');check.type='checkbox';check.checked=!!value;
  check.onchange=()=>fn(check.checked);line(name,check);
}
function select(name,options,chosen,fn){
  const ctrl=element('select');
  options.forEach(([val,label])=>ctrl.add(new Option(label,val,false,val===chosen)));
  ctrl.onchange=()=>fn(options[ctrl.selectedIndex][0]);line(name,ctrl)
}
function range(name,obj,key,min,max,unit,changed){
  const out=element('output'),inp=element('input');inp.type='range';inp.min=min;inp.max=max;inp.value=obj[key];
  inp.setAttribute('aria-label',name);
  const sync=()=>{out.textContent=inp.value+unit;setVar(inp,'progress',100*(Number(inp.value)-min)/(max-min)+'%')};
  sync();section(name,out);panel.append(inp);
  inp.oninput=()=>{sync();obj[key]=Number(inp.value);changed()};
  inp.onchange=save;
}
function number(name,value,min,max,fn){
  const n=element('input');n.type='number';n.min=min;n.max=max;n.value=value;
  n.onchange=()=>{n.value=Math.min(max,Math.max(min,Math.round(Number(n.value)||min)));fn(+n.value)};
  line(name,n)
}
function pref(key,value,rerender=false){
  prefs()[key]=value;
  if(!save())return;
  arrange();sampleTone();
  if(['title','hour24','seconds','word','mark'].includes(key))updateTitle();
  if(key==='effect')effects(value);
  if(key==='newTab')renderLinks();
  if(rerender)showPage(page,true)
}
function gallery(full){
  const el=element('div','wallset'+(full?'':' mini'));
  const subset=full?state.walls:[wall(),...state.walls.filter(w=>w!==wall())].slice(0,3);
  for(const w of subset){
    const b=button('',()=>setWall(w.id));b.title=w.name;b.setAttribute('aria-label',w.name);
    b.setAttribute('aria-pressed',w.id===current);thumb(w,b);
    if(w.id===current){const t=element('span','tick');t.append(svg('Check'));b.append(t)}
    el.append(b)
  }
  const add=button('',()=>$('files').click(),'','Plus');add.title='导入本地壁纸';add.setAttribute('aria-label',add.title);
  el.append(add);panel.append(el)
}
function positionSection(){
  const scope=wall().layout;
  section('主体位置',button(scope?'仅此壁纸':'全局',()=>{
    if(scope)delete wall().layout;
    else wall().layout={...prefs().layout};
    save();arrange();sampleTone();showPage(page,true)
  },'small','ArrowLeftRight'));
  const l=layout();
  if(scope)panel.append(element('p','compactnote','当前壁纸使用独立位置。点右上方的「仅此壁纸」可恢复全局。'));
  choices('水平位置',[[0,'左'],[1,'中'],[2,'右']],l.x,x=>{l.x=x;save();arrange();sampleTone()});
  range('垂直位置',l,'y',5,90,'%',()=>{arrange();sampleTone()})
}
function homePanel(){
  const manage=button('管理',()=>showPage('wall'),'small');manage.append(svg('ChevronRight'));
  section('壁纸',manage);gallery(false);
  section('搜索框');choices('搜索框材质',[['milk','磨砂'],['tint','取色'],['clear','透明']],prefs().material,k=>pref('material',k));
  positionSection();rule();
  row('顶部内容',{clock:'时间',text:'文字',image:'图片'}[prefs().title],'Clock3','title');
  row('搜索引擎',engines[prefs().engine][0],'Search','engine');
  row('快捷方式',sites.length+' 个','LayoutGrid','links');
  row('更多设置','','SlidersHorizontal','more')
}
function titlePanel(){
  section('显示内容');
  choices('顶部内容',[['clock','时间'],['text','文字'],['image','图片']],prefs().title,k=>pref('title',k,true));
  rule();
  if(prefs().title==='clock'){
    toggle('24 小时制',prefs().hour24,v=>pref('hour24',v));
    toggle('显示秒数',prefs().seconds,v=>pref('seconds',v))
  }else if(prefs().title==='text'){
    const t=element('input');t.id='wordInput';t.type='text';t.maxLength=42;t.value=prefs().word;
    t.placeholder='极简 · Minimal Tab';t.setAttribute('aria-label','自定义文字');t.oninput=()=>pref('word',t.value);panel.append(t)
  }else{
    action(prefs().mark?'替换 PNG 图片':'上传 PNG 图片',()=>$('markfile').click(),'Upload');
    if(prefs().mark)action('移除图片',()=>pref('mark','',true),'Trash2');
    else note('未选择图片时显示时间。透明背景的 PNG 效果更好。')
  }
}
function shortcutPanel(){
  section('图标底板');
  choices('图标底板',[['frost','雾白'],['clear','清透']],prefs().tile,k=>pref('tile',k));
  note('雾白适合复杂背景，清透保留更多壁纸色彩。');rule();
  toggle('显示名称',prefs().names,v=>pref('names',v));
  toggle('悬停显示名称',prefs().hover,v=>pref('hover',v));
  toggle('在新标签页打开',prefs().newTab,v=>pref('newTab',v));
  rule();note('单击壁纸展开快捷方式，右键添加或编辑，拖动即可排序。');
}
function enginesPanel(){
  section('默认搜索引擎');
  engines.forEach(([name],i)=>{
    const b=button('',()=>{chooseEngine(i,false);pref('engine',i,true)},'row');
    b.append(engineBadge(i),element('span','',name));if(prefs().engine===i)b.append(svg('Check'));
    panel.append(b)
  });rule();toggle('记住上次使用的引擎',prefs().remember,v=>{if(v)write(clockKey,selectedEngine);pref('remember',v)});
  note('单击搜索框左侧图标，或将鼠标放在图标上滚动切换。')
}
function morePanel(){
  section('设置面板');choices('面板主题',[['light','浅色'],['dark','深色']],prefs().theme,k=>pref('theme',k));
  section('壁纸上的文字');choices('文字明暗',[['auto','自动'],['light','白字'],['dark','深字']],prefs().tone,k=>pref('tone',k));
  note('作用于顶部内容和高透明搜索框。');rule();
  toggle('闲置时欣赏图片',prefs().idle,v=>pref('idle',v?60:0,true));
  if(prefs().idle)number('等待秒数',prefs().idle,5,3600,v=>pref('idle',v));
  select('粒子效果',[['none','关闭'],['snow','飘雪'],['petals','樱花'],['leaves','落叶'],['rain','雨滴']],prefs().effect,v=>pref('effect',v));
  rule();
  action('恢复默认设置',()=>ask('恢复默认设置？','重置界面、搜索和轮换偏好。保留快捷方式、个人图片和每张壁纸的裁剪记录。','恢复',()=>{
    const mark=prefs().mark;state.prefs=defaults();if(mark)prefs().mark=mark;
    state.walls.forEach(w=>delete w.layout);
    if(!save())return;
    current='sky';selectedEngine=0;showEngine();refreshAll();showPage('home')
  }),'RotateCcw');
  note('极简 · Minimal Tab 0.1.1　·　仅在本机保存。按住 Shift 右键可打开浏览器菜单。')
}

function wallPanel(){
  const w=wall(),p=prefs();
  if(cropping){
    note('在壁纸上拖动取景，或使用滑块微调。');
    range('缩放',w,'zoom',100,300,'%',photoPlacement);
    range('水平取景',w,'x',0,100,'%',photoPlacement);
    range('垂直取景',w,'y',0,100,'%',photoPlacement);
    rule();action('完成取景',stopCrop,'Check');return
  }
  section('本地壁纸');gallery(true);
  note('可多选导入图片。图片保存在当前浏览器配置中。');
  section('当前壁纸');
  if(w.kind==='file'){
    select('适配方式',[['cover','居中铺满'],['contain','完整显示'],['manual','手动取景']],w.fit,v=>{
      w.fit=v;save();photoPlacement();showPage('wall',true)
    });
    if(w.fit==='manual')action('拖动调整取景',()=>{
      cropping=true;body.classList.add('crop');showPage('wall')
    },'Move');
    action('移除当前壁纸',()=>ask('移除壁纸？','本地原文件不受影响。关闭设置前可撤销。','移除',()=>{
      queuedDeletes.add(w.id);state.walls=state.walls.filter(t=>t!==w);
      setWall('sky')
    }),'Trash2',true)
  }else{
    for(const key of w.kind==='gradient'?['a','b']:['a']){
      const ctrl=element('input');ctrl.type='color';ctrl.value=w[key];
      ctrl.oninput=()=>{w[key]=ctrl.value;photoPlacement()};ctrl.onchange=()=>{save();showPage('wall',true)};
      line(w.kind==='solid'?'背景色':key==='a'?'起始色':'结束色',ctrl)
    }
  }
  range('亮度',w,'bright',20,160,'%',photoPlacement);
  range('模糊',w,'blur',0,32,' px',photoPlacement);
  range('黑色遮罩',w,'shade',0,85,'%',photoPlacement);
  action('重置当前壁纸外观',()=>{
    const def=initial().walls.find(t=>t.id===w.id)||wallpaper(w.id,w.kind,w.name);
    Object.assign(w,def);save();photoPlacement();showPage('wall',true)
  },'RotateCcw');rule();
  select('轮换',[['fixed','固定当前'],['tab','每次新建标签'],['start','每次启动浏览器'],['day','每天'],['interval','自定义间隔']],p.rotate,v=>{
    p.rotate=v;p.chosen=current;p.since=Date.now();
    setWall(v!=='fixed'&&!pool(state).includes(w)?nextWall(pool(state),w.id):current)
  });
  if(p.rotate==='interval')number('间隔分钟',p.minutes,1,10080,v=>{p.minutes=v;p.since=Date.now();setWall(current)});
  if(p.rotate!=='fixed'&&state.walls.some(t=>t.kind==='file')){
    toggle('轮换包含纯色和渐变',p.backgrounds,v=>{
      p.backgrounds=v;
      if(!v&&w.kind!=='file')setWall(nextWall(pool(state),w.id));
      else save()
    });
  }
}
function showPage(key,keep=false){
  const scroll=keep?panel.scrollTop:0;
  page=key;panel.replaceChildren();clearTimeout(rotateTimer);
  $('back').hidden=key==='home';$('undo').hidden=cropping;
  drawer.querySelector('h1').textContent=({home:'自定义',title:'顶部内容',engine:'搜索引擎',more:'更多设置',wall:cropping?'调整取景':'壁纸管理',links:'快捷方式'})[key];
  ({home:homePanel,title:titlePanel,engine:enginesPanel,more:morePanel,wall:wallPanel,links:shortcutPanel})[key]();
  panel.scrollTop=scroll;arrange();
}
let cropDrag;
$('scene').onpointerdown=e=>{
  if(!cropping||!decoded||e.button!==0)return;
  const w=wall(),scale=Math.max(innerWidth/decoded.naturalWidth,innerHeight/decoded.naturalHeight)*w.zoom/100;
  cropDrag={px:e.clientX,py:e.clientY,x:w.x,y:w.y,dx:decoded.naturalWidth*scale-innerWidth,dy:decoded.naturalHeight*scale-innerHeight};
  $('scene').setPointerCapture(e.pointerId)
};
$('scene').onpointermove=e=>{
  const c=cropDrag;if(!c||!cropping)return;
  const limit=n=>Math.round(Math.min(100,Math.max(0,n)));
  if(c.dx>1)wall().x=limit(c.x-100*(e.clientX-c.px)/c.dx);
  if(c.dy>1)wall().y=limit(c.y-100*(e.clientY-c.py)/c.dy);
  photoPlacement();showPage('wall',true)
};
$('scene').onlostpointercapture=()=>{if(cropDrag){cropDrag=null;save()}};
$('markfile').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';if(!file)return;
  if(file.type!=='image/png'){notify('请使用 PNG 文件');return}
  try{pref('mark',await readArt(file,480),page==='title')}catch{notify('图片无法读取')}
};
$('files').onchange=async e=>{
  const selected=Array.from(e.target.files);e.target.value='';if(!selected.length)return;
  const added=[];let count=0;
  for(const f of selected){
    const w=wallpaper(crypto.randomUUID(),'file',f.name);
    try{await storePhoto(w.id,f);added.push(w)}catch{count++}
  }
  if(added.length){
    state.walls.push(...added);
    if(save())setWall(added[0].id);
    else {await remove(added.map(w=>w.id)).catch(()=>{});return}
  }
  if(count)notify(count+' 张图片未导入，请检查格式和存储空间。')
};
let resizeTask;
window.addEventListener('resize',()=>{
  hideMenu();arrange();
  clearTimeout(resizeTask);resizeTask=setTimeout(()=>{photoPlacement();effects(prefs().effect)},90);
});
window.addEventListener('storage',e=>{
  if(e.key===linksKey){
    resetDrag();sites=read(linksKey,[]);renderLinks();arrange();
    if(page==='home')showPage('home',true)
  }
  if(e.key===stateKey){
    if(page){closeSettings();notify('其他标签页更新了设置，已同步。')}
    const orig=prefs();state=read(stateKey,initial());
    if(orig.engine!==prefs().engine){selectedEngine=prefs().engine;showEngine()}
    current=wall().id;refreshAll()
  }
});
document.addEventListener('visibilitychange',()=>{
  updateTitle();effects(prefs().effect);activity();
  if(document.hidden){hideMenu();clearTimeout(rotateTimer)}
  else if(!page)rotate()
});
async function syncSession(){
  session=await get('session').catch(()=>0)||0;
  if(prefs().rotate==='start') {
    if(page)write(rotation,{key:rotationKey(prefs(),Date.now(),session),id:current});
    else rotate();
  }
}
let channel;
try{channel=new BroadcastChannel('sky-start');channel.onmessage=syncSession}catch{/* 本地预览可能禁用跨页通信。 */}
async function init(){
  showEngine();updateTitle();renderLinks();arrange();activity();
  if(prefs().rotate==='start')session=await get('session').catch(()=>0)||0;
  else if(globalThis.indexedDB)syncSession();
  await rotate(true);effects(prefs().effect);body.classList.add('ready')
}
init().catch(err=>{console.error(err);body.classList.add('ready');notify('部分设置读取失败，请刷新后重试。')});
