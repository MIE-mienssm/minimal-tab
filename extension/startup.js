import {files} from './media.js';
// This worker wakes once per browser profile startup. Page timers run only in visible tabs.
chrome.runtime.onStartup.addListener(async()=>{
  await files(s=>s.put(Date.now(),'session'),true);
  const updates=new BroadcastChannel('sky-start');
  updates.postMessage('start');updates.close();
});
