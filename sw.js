const CACHE='payday-shell-v9';
const SHELL=['./','./index.html','./pwa.js','./cloud.js','./shared.js','./supabase.js','./theme.css','./favicon.ico','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL))));
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith('payday-shell-')&&key!==CACHE)await caches.delete(key);await self.clients.claim()})()));
self.addEventListener('message',event=>{if(event.data?.type==='ACTIVATE')self.skipWaiting()});
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url),base=new URL(self.registration.scope);
 if(event.request.method!=='GET'||url.origin!==base.origin||!url.pathname.startsWith(base.pathname))return;
 const known=SHELL.some(p=>new URL(p,base).pathname===url.pathname);
 if(!known&&event.request.mode!=='navigate')return;
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE);
  // A consistent cached shell prevents mixing old markup with new modules.
  const saved=await cache.match(event.request,{ignoreSearch:true});if(saved)return saved;
  if(event.request.mode==='navigate')return (await cache.match('./index.html'))||fetch(event.request);
  return fetch(event.request);
 })());
});
self.addEventListener('push',event=>event.waitUntil((async()=>{
 let data={};try{data=event.data?.json()||{}}catch{}
 const en=data.language==='en';
 await self.registration.showNotification(data.test?'Payday — test':'Payday',{body:data.test?(en?'Notifications are working.':'Powiadomienia działają.'):(en?'Has your pay arrived? Open Payday and enter the new amount.':'Wypłata już wpłynęła? Otwórz Payday i wpisz nową kwotę.'),icon:'./icon-192.png',badge:'./icon-192.png',tag:data.test?'payday-test':'payday-reminder',data:{url:self.registration.scope}});
})()));
self.addEventListener('notificationclick',event=>{event.notification.close();event.waitUntil((async()=>{const url=self.registration.scope;for(const client of await self.clients.matchAll({type:'window',includeUncontrolled:true})){if(client.url.startsWith(url)){await client.focus();return}}await self.clients.openWindow(url)})())});
