import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as read,existsSync} from 'node:fs';
import {engines,webURL,destination,geometry,clockText,rotationKey,initial,defaults,nextWall,pool} from '../extension/core.js';

test('仅接管新标签页，资源均为本地文件',()=>{
  const m=JSON.parse(read('extension/manifest.json'));
  assert.equal(m.manifest_version,3);
  assert.deepEqual(m.permissions,['favicon']);
  assert.deepEqual(m.chrome_url_overrides,{newtab:'index.html'});
  for(const k of ['host_permissions','content_scripts','externally_connectable','web_accessible_resources'])assert(!m[k]);
  const html=read('extension/index.html','utf8'),js=read('extension/app.js','utf8');
  for(const f of [m.background.service_worker,...Object.values(m.icons),...Array.from(html.matchAll(/(?:src|href)="([^"]+)"/g),m=>m[1])])assert(existsSync('extension/'+f),f);
  for(const [,id] of js.matchAll(/\$\('([\w-]+)'\)/g))assert(html.includes('id="'+id+'"'),id);
  for (const f of ['app','core','effects','media','startup'])assert(!/eval\(|XMLHttpRequest|fetch\(|sendBeacon\(/.test(read('extension/'+f+'.js','utf8')));
});
test('五个引擎分别编码关键词',()=>{
 assert.equal(engines.length,5);
 const q='测试 + /?x=3&y=9 # C++';
 for(const [i,[,prefix]] of engines.entries())assert.equal(destination(q,i),prefix+encodeURIComponent(q));
 assert.equal(destination('   ',0),'');
});
test('常用网址和本地开发地址',()=>{
 for(const [raw,want] of [[' www.github.com ','https://www.github.com/'],['http://localhost:8080/a','http://localhost:8080/a'],['127.0.0.1:9000','https://127.0.0.1:9000/'],['https://example.net/x?a=1#X','https://example.net/x?a=1#X'],['[::1]:3333','https://[::1]:3333/'],['example.cn/课程','https://example.cn/%E8%AF%BE%E7%A8%8B']])assert.equal(webURL(raw),want)
});
test('非网页协议不会成为可点击链接',()=>{
 for(const raw of ['javascript:alert(1)','data:text/html,test','file:///tmp/a','chrome://settings','https://u:p@example.net','vbscript:1','a b.com','bad\\path.com','hello world','12345','ftp://example.com','https://','a.com:65536'])assert.equal(webURL(raw),'',raw)
});
test('24/12 小时和秒数',()=>{
 const p=defaults(),d=new Date(2026,0,2,0,1,5);assert.equal(clockText(d,p),'00:01');p.hour24=false;p.seconds=true;assert.equal(clockText(d,p),'12:01:05 AM');d.setHours(12);assert.equal(clockText(d,p),'12:01:05 PM');
});
test('定稿画布的坐标和间距',()=>{
 const {layout}=defaults();
 const a=geometry(1660,720,layout,12,true),b=geometry(1660,720,layout,12,false);
 assert.equal(a.cols,6);assert.equal(a.pad,32);assert.equal(a.row,106);assert.equal(a.left,830);
 assert.equal(a.w,746);assert(Math.abs(a.top+a.hero+24-177.08)<1e-6);assert.equal(b.top+b.hero+24,238);
});
test('半屏、窄屏、宽屏与 20 个站点布局边界',()=>{
 for(let w=240;w<=2600;w+=13)for(let h of [286,360,481,720,1380])for(let x of [0,1,2])for(let y of [5,25,90])for(let open of [false,true]){
 const a=geometry(w,h,{x,y},20,open);
 assert(a.left-a.w/2>=8 && a.left+a.w/2<=w-8);
 assert(a.top>0 && a.top+a.hero+48+(open?a.gap+a.gridHeight:0)<=h+1);
 assert(a.cols>=1&&a.cols<=6);assert(a.cols*90+(a.cols-1)*a.pad<=a.w+.01)
 }
});
test('随机轮换不连续重复，单张可用',()=>{
 let {walls}=initial();assert.equal(nextWall(walls,'sky'),'solid');assert.equal(nextWall(walls.slice(0,1),'sky'),'sky')
});
test('每天、浏览器启动与自定义分钟数的边界',()=>{
 let p=defaults(),t=new Date(2026,2,9,23,59).getTime();p.rotate='day';assert.notEqual(rotationKey(p,t,0),rotationKey(p,t+60000,0));
 p.rotate='start';assert.equal(rotationKey(p,t,10),rotationKey(p,t+60000,10));assert.notEqual(rotationKey(p,t,10),rotationKey(p,t,11));
 p.rotate='interval';p.since=t;p.minutes=5;assert.equal(rotationKey(p,t,0),rotationKey(p,t+299999,0));assert.notEqual(rotationKey(p,t,0),rotationKey(p,t+300000,0))
});
test('导入照片后默认仅轮换照片，可重新纳入其他背景',()=>{
 const state=initial();
 assert.equal(pool(state).length,2);
 state.walls.push({id:'a',kind:'file'},{id:'b',kind:'file'});
 assert.deepEqual(pool(state).map(w=>w.id),['a','b']);
 state.prefs.backgrounds=true;assert.equal(pool(state).length,4)
});
