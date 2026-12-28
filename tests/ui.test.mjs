// Logic tests: real app handlers with minimal DOM and storage doubles, no browser or network.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const memory=new Map(),ids={},docHandlers={},winHandlers={};
let failWrite=false;
const storage={
 getItem:k=>memory.get(k)??null,
 setItem:(k,v)=>{if(failWrite)throw Error('quota');memory.set(k,String(v))}
};
class El {
 constructor(tag){
  this.tag=tag;this.children=[];this.className='';this.dataset={};this.style={setProperty(k,v){this[k]=v}};
  this.value='';this.textContent='';this.hidden=false;this.isConnected=true;
  const update=(k,on)=>{const v=new Set(this.className.split(' ').filter(Boolean));if(on)v.add(k);else v.delete(k);this.className=[...v].join(' ')};
  this.classList={add:k=>update(k,true),remove:k=>update(k,false),toggle:update,contains:k=>this.className.split(' ').includes(k)};
  this.events={};this.scrollTop=0;
  if(tag==='template')this.content={firstElementChild:new El('svg')};
 }
 replaceChildren(...x){this.children=x}
 append(...x){this.children.push(...x)}
 prepend(...x){this.children.unshift(...x)}
 add(x){this.append(x)}
 setAttribute(k,v){this[k]=String(v)}
 focus(){document.activeElement=this}
 blur(){if(document.activeElement===this){document.activeElement=document.body;this.onblur?.()}}
 click(){this.onclick?.({target:this})}
 closest(s){return s==='.site'&&this.className==='site'?this:null}
 addEventListener(k,v){this.events[k]=v}
 querySelector(k){return this.querySelectorAll(k)[0]}
 querySelectorAll(k){return this.children.flatMap(n=>n instanceof El?[...(n.tag===k?[n]:[]),...n.querySelectorAll(k)]:[])}
 getContext(){return {drawImage(){},fillRect(){},createLinearGradient(){return {addColorStop(){}}},getImageData(){return {data:new Uint8Array(24000).fill(80)}}}}
 getBoundingClientRect(){return {left:0,bottom:30,x:0,y:0,width:120,height:30}}
 showModal(){this.open=true}
 close(){this.open=false}
 setSelectionRange(a,b){this.selectionStart=a;this.selectionEnd=b}
}
const html=readFileSync(process.env.SKY_PREVIEW||'extension/index.html','utf8');
for(const [,tag,id,rest] of html.matchAll(/<([a-z]+)[^>]* id="([^"]+)"([^>]*)>/g)){
 const n=ids[id]=new El(tag);n.id=id;n.hidden=rest.includes('hidden');n.inert=rest.includes('inert');
}
ids.settings.append(new El('h1'));ids.editor.append(new El('h2'));ids.question.append(new El('h2'),new El('p'));
const body=new El('body');
globalThis.document={getElementById:id=>ids[id],body,documentElement:new El('html'),activeElement:body,
 createElement:t=>new El(t),addEventListener:(k,h)=>docHandlers[k]=h};
globalThis.window={addEventListener:(k,h)=>winHandlers[k]=h};
globalThis.Option=class{constructor(label,val){this.label=label;this.value=val}};
globalThis.localStorage=storage;
globalThis.BroadcastChannel=class{};
globalThis.innerWidth=1660;globalThis.innerHeight=720;globalThis.cancelAnimationFrame=()=>{};
globalThis.setTimeout=()=>1;
const event=(target=body,extra={})=>({target,composedPath:()=>[target],preventDefault(){},...extra});
const find=(n,t)=>n.querySelectorAll('button').find(b=>b.textContent===t||b.children.some(x=>x.textContent===t));
const click=(n,t)=>{const el=find(n,t);assert(el,'Missing '+t);el.click()};
const blank=()=>docHandlers.click(event());
const menu=(text,target)=>{docHandlers.contextmenu(event(target));click(ids.menu,text)};
const config=()=>JSON.parse(memory.get('sky.v1'));
const entries=()=>JSON.parse(memory.get('sky.links'));
if(process.env.SKY_PREVIEW){
 const js=html.match(/<script type="module">([\s\S]+?)<\/script>/)[1];
 await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
}else await import('../extension/app.js');
await Promise.resolve();
test('初始首页只显示顶部内容与搜索框',()=>{
 assert(body.classList.contains('ready'));assert(!body.classList.contains('open'));assert(ids.links.inert);
 assert(ids.engine.title.includes('Google'));assert.equal(ids.time.textContent.length,5);
});
test('引擎菜单及滚轮保留输入，空白点击只翻转一次',()=>{
 ids.query.value='中文关键词';ids.query.focus();ids.engine.click();click(ids.menu,'GitHub');assert(ids.engine.title.includes('GitHub'));assert.equal(ids.query.value,'中文关键词');
 ids.engine.events.wheel(event(body,{deltaY:1}));assert(ids.engine.title.includes('Google'));
 blank();assert(!ids.links.inert);assert.equal(ids.query.value,'中文关键词');blank();assert(ids.links.inert)
});
test('关闭菜单不穿透，连续添加后取消第三项',()=>{
 docHandlers.contextmenu(event());blank();assert(ids.menu.hidden);assert(ids.links.inert);
 menu('添加快捷方式');
 assert(ids.editor.open);ids.url.value='javascript:alert(1)';ids.more.click();assert(ids.editError.textContent);
 for(const url of ['example.org','example.com']){ids.url.value=url;ids.more.click();assert.equal(ids.url.value,'');assert.equal(document.activeElement,ids.url)}
 ids.url.value='example.net';ids.cancel.click();assert.equal(entries().length,2);assert.equal(ids.links.children.length,2);
 assert(!ids.links.inert)
});
test('拖动排序让位后保留顺序，再拖回原位',()=>{
 globalThis.requestAnimationFrame=fn=>fn();
 for(let i=0;i<2;i++){
   const [a,b]=ids.links.children;
   b.getBoundingClientRect=()=>({x:122,y:0,width:120,height:30});
   const dataTransfer={setData(){}};
   ids.links.ondragstart(event(a,{dataTransfer}));
   ids.links.ondragover(event(b,{dataTransfer,clientX:180,clientY:15}));
   assert(b.style.transform.includes('-122px'));
   ids.links.ondrop(event(b));assert.equal(entries()[0].name,i?'example.org':'example.com');
 }
});
test('编辑、空间不足以及删除确认',()=>{
 menu('编辑',ids.links.children[0]);ids.name.value='<b>test</b>';failWrite=true;ids.editForm.onsubmit(event());assert(ids.editor.open);assert.equal(entries()[0].name,'example.org');
 failWrite=false;ids.editForm.onsubmit(event());assert.equal(ids.links.children[0].children[1].textContent,'<b>test</b>');
 menu('删除',ids.links.children[1]);ids.no.click();assert.equal(entries().length,2);menu('删除',ids.links.children[1]);ids.yes.click();assert.equal(entries().length,1)
});
test('在详情页预览图标样式，退出恢复，搜索框独立',()=>{
 blank();assert(ids.links.inert);
 menu('自定义');click(ids.panel,'快捷方式');assert(body.classList.contains('open'));click(ids.panel,'雾白');ids.back.click();
 for(const name of ['取色','透明','磨砂']){click(ids.panel,name);assert.equal(config().prefs.tile,'frost')}
 ids.close.click();assert(!body.classList.contains('open'));assert.equal(ids.search.className,'milk');
});
test('壁纸独立位置、全局偏好与撤销',()=>{
 menu('自定义');click(ids.panel,'全局');click(ids.panel,'左');assert.equal(config().walls[0].layout.x,0);assert.equal(config().prefs.layout.x,1);
 click(ids.panel,'仅此壁纸');assert(!config().walls[0].layout);click(ids.panel,'更多设置');click(ids.panel,'深色');assert.equal(config().prefs.theme,'dark');
 ids.undo.click();assert.equal(config().prefs.theme,'light');assert.equal(config().prefs.tile,'frost');ids.close.click()
});
test('修改时间和自定义文字，测试引擎、壁纸菜单',()=>{
 menu('自定义');click(ids.panel,'顶部内容');click(ids.panel,'文字');
 const text=ids.panel.querySelector('input');text.value='晴朗';text.oninput();assert.equal(ids.word.textContent,'晴朗');
 click(ids.panel,'时间');ids.back.click();click(ids.panel,'搜索引擎');click(ids.panel,'GitHub');assert.equal(config().prefs.engine,4);ids.back.click();
 click(ids.panel,'管理');assert(ids.panel.querySelector('select'));ids.close.click();menu('切换壁纸');assert.equal(config().prefs.chosen,'solid');
});
test('欣赏模式与唤醒不会误开快捷方式',()=>{
 menu('欣赏图片');assert(body.classList.contains('viewing'));blank();assert(!body.classList.contains('viewing'));assert(!body.classList.contains('open'));
});
test('收到另一个标签页的配置和站点更新',()=>{
 const d=config();d.prefs.tile='clear';d.prefs.theme='dark';storage.setItem('sky.v1',JSON.stringify(d));winHandlers.storage({key:'sky.v1'});assert(ids.links.classList.contains('clear'));assert.equal(document.documentElement.dataset.theme,'dark');
 storage.setItem('sky.links','[]');winHandlers.storage({key:'sky.links'});assert.equal(ids.links.children[0].className,'empty')
});
test('点击隐藏的上传控件不会关闭抽屉或展开网格',()=>{
 menu('自定义');ids.files.type='file';docHandlers.click(event(ids.files));
 assert(!ids.settings.inert);ids.close.click();assert(ids.links.inert);
 ids.iconfile.type='file';docHandlers.click(event(ids.iconfile));assert(ids.links.inert);
});
test('搜索提交与 Alt+Enter 使用正确目的地址',()=>{
 const nav=[];globalThis.location={assign:t=>nav.push([t,false])};window.open=(t,d)=>nav.push([t,d]);
 ids.query.value='example.org';ids.search.onsubmit(event());
 ids.query.value='中文 & js';ids.query.onkeydown(event(ids.query,{key:'Enter',altKey:true}));
 ids.query.value='  ';ids.search.onsubmit(event());
 assert.deepEqual(nav,[['https://example.org/',false],['https://github.com/search?q='+encodeURIComponent('中文 & js'),'_blank']]);
});
