// Build a local demonstration from the extension, without a worker or extension APIs.
import {readFileSync as read,writeFileSync, mkdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const dir=fileURLToPath(new URL('../extension/',import.meta.url));
const src=name=>read(resolve(dir,name),'utf8');
const inline=(name,mime)=>'data:'+mime+';base64,'+read(resolve(dir,name)).toString('base64');
const mod=(name,keys)=>{
  const code=src(name+'.js').replace(/^export /gm,'');
  return 'const {'+keys+'}=(()=>{\n'+code+'\nreturn {'+keys+'};\n})();';
};
const app=src('app.js');
const modules=Array.from(app.matchAll(/^import \{(.*?)\} from '\.\/(\w+)\.js';$/gm),([,keys,name])=>mod(name,keys));
const script=modules.join('\n')+'\n'+app.replace(/^import .*;$/gm,'');
const css=src('style.css').replace('assets/Inter.ttf',inline('assets/Inter.ttf','font/ttf'));
const licenses=['assets/Inter-OFL.txt','assets/Lucide-LICENSE.txt'].map(src).join('\n\n');
const html=src('index.html')
 .replace('<title>新建标签页</title>','<title>极简 · Minimal Tab</title>')
 .replace('assets/32.png',inline('assets/32.png','image/png'))
 .replace(/<link rel="preload".*?>/,'')
 .replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+css+'</style>')
 .replace('<script type="module" src="app.js"></script>',()=>'<script type="module">'+script+'</script>')
 .replace('</body>',()=>'<script type="text/plain" id="licenses">'+licenses+'</script>\n</body>');
if(modules.length!==4||/<\/script/i.test(script+licenses))throw Error('Unexpected module structure');
const out=resolve(process.argv[2]||'dist/Minimal-Tab-Preview.html');
mkdirSync(dirname(out),{recursive:true});writeFileSync(out,html);console.log(out);
