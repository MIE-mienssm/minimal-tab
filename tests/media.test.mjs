// Simulate IDB request completion, transaction abort, and image decode without a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import {storePhoto,remove,get} from '../extension/media.js';
let data=new Map(),fail=false,revoked=0,drawn;
const db={
 createObjectStore(name){assert.equal(name,'files')},
 transaction(name,mode){
  assert.equal(name,'files');
  const copy=new Map(data);
  const store={
   get:key=>({result:copy.get(key)}),
   delete:key=>copy.delete(key),
   add:(val,key)=>{assert(!copy.has(key));copy.set(key,val)},
   put:(val,key)=>copy.set(key,val)
  };
  const tx={objectStore:()=>store};
  queueMicrotask(()=>{
   if(mode==='readwrite'){
    if(fail){tx.error=Error('quota');tx.onabort();return}
    data=copy
   }
   tx.oncomplete()
  });return tx
 }
};
globalThis.indexedDB={open(name,version){
 assert.equal(name,'sky-media');assert.equal(version,1);
 const req={result:db};queueMicrotask(()=>{req.onupgradeneeded();req.onsuccess()});return req;
}};
globalThis.Image=class{naturalWidth=1920;naturalHeight=1080;async decode(){if(this.src==='broken')throw Error('decode')}};
globalThis.document={createElement:()=>({
 getContext(){return {drawImage:(...args)=>drawn=args.slice(-2)}},
 toDataURL:type=>'data:'+type+';base64,thumb'
})};
URL.createObjectURL=blob=>blob.name;
URL.revokeObjectURL=()=>revoked++;
test('原图与缩略图成对写入和清理',async()=>{
 const file={name:'sample',type:'image/png'};
 await storePhoto('a',file);
 assert.deepEqual(drawn,[196,110]);assert.equal(await get('a'),file);assert.match(await get('a-thumb'),/^data:image\/webp/);
 await remove(['a']);assert.equal(data.size,0);assert.equal(revoked,1)
});
test('配额不足、格式错误与图片损坏不影响旧图',async()=>{
 data.set('old',1);fail=true;
 await assert.rejects(storePhoto('b',{name:'ok',type:'image/png'}),/quota/);fail=false;
 await assert.rejects(storePhoto('c',{name:'broken',type:'image/png'}),/decode/);
 await assert.rejects(storePhoto('d',{name:'vector',type:'image/svg+xml'}),/不支持/);
 assert.deepEqual([...data],[['old',1]]);assert.equal(revoked,3)
});
test('启动事件只更新会话并通知打开的新标签页',async()=>{
 let start;const calls=[];
 globalThis.chrome={runtime:{onStartup:{addListener:fn=>start=fn}}};
 globalThis.BroadcastChannel=class{constructor(name){calls.push(name)}postMessage(msg){calls.push(msg)}close(){calls.push('close')}};
 await import('../extension/startup.js');
 assert(!data.has('session'));const now=Date.now();await start();
 assert(data.get('session')>=now);assert.equal(data.get('old'),1);
 assert.deepEqual(calls,['sky-start','start','close']);
});
