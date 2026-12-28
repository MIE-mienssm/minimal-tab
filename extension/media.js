let db;
function open(){
  return db??=new Promise((resolve,reject)=>{
    const r=indexedDB.open('sky-media',1);
    r.onupgradeneeded=()=>r.result.createObjectStore('files');
    r.onsuccess=()=>resolve(r.result);
    r.onerror=()=>reject(r.error);
  });
}
export async function files(fn,write=false){
  const conn=await open();
  return new Promise((resolve,reject)=>{
    const tx=conn.transaction('files',write?'readwrite':'readonly');
    tx.onabort=()=>reject(tx.error||new Error('写入未完成'));
    const r=fn(tx.objectStore('files'));
    tx.oncomplete=()=>resolve(r?.result);
  });
}
export const get=id=>files(s=>s.get(id));
export const remove=ids=>files(s=>{for(const id of ids){s.delete(id);s.delete(id+'-thumb')}},true);
export async function toImage(blob){
  const img=new Image();
  img.src=URL.createObjectURL(blob);
  try {await img.decode();return img}
  catch (e){URL.revokeObjectURL(img.src);throw e}
}
export function resize(img,limit,type='image/png'){
  const ratio=Math.min(1,limit/Math.max(img.naturalWidth,img.naturalHeight));
  const c=document.createElement('canvas');
  c.width=Math.max(1,Math.round(img.naturalWidth*ratio));
  c.height=Math.max(1,Math.round(img.naturalHeight*ratio));
  const g=c.getContext('2d');g.imageSmoothingQuality='high';
  g.drawImage(img,0,0,c.width,c.height);
  return c.toDataURL(type,.84);
}
export async function storePhoto(id,file){
  if(!/^image\/(png|jpeg|webp|gif|avif)$/.test(file.type)) throw Error('不支持的图片');
  const img=await toImage(file);
  try{
    const thumb=resize(img,196,'image/webp');
    await files(s=>{s.add(file,id);s.add(thumb,id+'-thumb')},true);
  }finally{URL.revokeObjectURL(img.src)}
}
