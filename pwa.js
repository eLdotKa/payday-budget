const API='https://atoevnjunrggwmntokrj.supabase.co/functions/v1/payday-push';
const storageKey='payday-push-device-v1';
export function setupPWA({l,toast,getState,onChange}){
 let registration,installPrompt,updateReady=false,offlineReady=false,syncError=false,syncing=Promise.resolve(),lastSchedule='';
 let device;try{device=JSON.parse(localStorage.getItem(storageKey)||'null')}catch{}
 const installed=()=>navigator.standalone||matchMedia('(display-mode: standalone)').matches;
 const supported=()=>isSecureContext&&'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
 const save=()=>localStorage.setItem(storageKey,JSON.stringify(device));
 const refresh=()=>onChange();
 const ready='serviceWorker' in navigator&&isSecureContext?navigator.serviceWorker.register('./sw.js').then(async r=>{
  registration=r;await navigator.serviceWorker.ready;offlineReady=true;updateReady=!!r.waiting;refresh();
  r.addEventListener('updatefound',()=>{const w=r.installing;w?.addEventListener('statechange',()=>{if(w.state==='installed'&&navigator.serviceWorker.controller){updateReady=true;refresh()}})});
  return r;
 }).catch(()=>{toast(l('Nie udało się przygotować trybu offline.','Could not prepare offline mode.'));return null}):Promise.resolve(null);
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;refresh()});
 window.addEventListener('appinstalled',()=>{installPrompt=null;refresh()});
 window.addEventListener('online',()=>{sync().catch(()=>{});refresh()});window.addEventListener('offline',refresh);
 async function request(action,data={}){
  const r=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,token:device?.token,...data}),signal:AbortSignal.timeout(15000)});
  const b=await r.json();if(!r.ok)throw Error(b.error||l('Nie udało się zapisać przypomnienia.','Could not save the reminder.'));return b;
 }
 function schedule(){const s=getState();return s?Object.values(s.profiles).map(p=>p.cycles.at(-1)?.end).filter(Boolean).filter((d,i,a)=>a.indexOf(d)===i).sort():null}
 async function syncNow(force=false){
  if(!device?.enabled||!getState())return;
  const dates=schedule(),body={dates,language:l('pl','en'),timezone:Intl.DateTimeFormat().resolvedOptions().timeZone||'Europe/London'};
  const signature=JSON.stringify(body);if(!force&&signature===lastSchedule&&!syncError)return;
  try{await request('schedule',body);lastSchedule=signature;syncError=false;device.updated=new Date().toISOString();save();refresh()}
  catch(e){syncError=true;refresh();throw e}
 }
 function sync(force=false){syncing=syncing.catch(()=>{}).then(()=>syncNow(force));return syncing}
 function settings(){
  const mode=installed()?l('Zainstalowana','Installed'):l('W przeglądarce','In browser');
  return '<article><h2>'+l('Aplikacja i powiadomienia','App and notifications')+'</h2><p>'+mode+' · '+(navigator.onLine?'Online':'Offline')+' · '+(offlineReady?l('Tryb offline gotowy','Offline mode ready'):l('Przygotowywanie trybu offline','Preparing offline mode'))+'</p>'+(!installed()?'<p>'+l('iPhone/iPad: otwórz w Safari → Udostępnij → Dodaj do ekranu początkowego. Następnie uruchom ikonę Payday. Na komputerze użyj opcji instalacji w przeglądarce.','iPhone/iPad: open in Safari → Share → Add to Home Screen. Then launch the Payday icon. On desktop use your browser’s install option.')+'</p>':'')+(installPrompt?button('install',l('Zainstaluj aplikację','Install app')):'')+button('update',updateReady?l('Zainstaluj aktualizację','Install update'):l('Sprawdź aktualizacje','Check updates'))+'<h3 style="margin-top:20px">'+l('Przypomnienie o wypłacie','Payday reminder')+'</h3><p>'+l('O 09:00 w dniu następnej wypłaty (strefa czasowa urządzenia). Po zapisaniu nowego cyklu termin aktualizuje się automatycznie. Dotyczy obu profili, bez kwot i nazw na ekranie blokady.','At 09:00 on your next payday (device time zone). Saving a new cycle updates the date automatically. Covers both profiles, with no amounts or names on the lock screen.')+'</p><p>'+l('Po włączeniu wysyłamy do Supabase terminy wypłat, strefę czasową, język i adres powiadomień urządzenia. Synchronizację kwot włączasz osobno przez konto Payday. Wymagany internet i zgoda na powiadomienia.','When enabled, we send payday dates, time zone, language and the device push address to Supabase. Budget amount sync is enabled separately through your Payday account. Internet and notification permission are required.')+'</p><p role="status">'+(device?.enabled?(syncError?l('Termin nie został zsynchronizowany. Połącz się z internetem i ponów zapis.','Schedule not synced. Connect to the internet and retry.'):l('Przypomnienia włączone na tym urządzeniu.','Reminders enabled on this device.')):l('Przypomnienia wyłączone.','Reminders off.'))+'</p>'+(!supported()?'<p>'+l('Na iPhonie dodaj aplikację do ekranu początkowego i otwórz ją z ikony (iOS 16.4 lub nowszy).','On iPhone, add the app to the Home Screen and open its icon (iOS 16.4 or later).')+'</p>':'')+(device?.enabled?button('test',l('Wyślij test','Send test'))+' '+button('disable',l('Wyłącz przypomnienia','Turn reminders off'))+' '+button('sync',l('Zapisz termin ponownie','Sync schedule again')):button('enable',l('Włącz przypomnienia','Enable reminders')) )+'</article>';
 }
 const button=(act,label)=>'<button type="button" data-act="pwa-'+act+'">'+label+'</button>';
 async function action(act){try{
  if(act==='pwa-install'){if(installPrompt){await installPrompt.prompt();installPrompt=null;refresh()}return}
  if(act==='pwa-update'){
   const r=await ready;if(!r)throw Error(l('Tryb offline niedostępny.','Offline mode unavailable.'));
   await r.update();if(r.waiting){if(document.querySelector('dialog[open]'))throw Error(l('Najpierw zamknij formularz.','Close the form first.'));navigator.serviceWorker.addEventListener('controllerchange',()=>location.reload(),{once:true});r.waiting.postMessage({type:'ACTIVATE'})}else toast(l('Sprawdzono. Jeśli pojawi się aktualizacja, przycisk zmieni nazwę.','Checked. The button will change when an update is ready.'));return;
  }
  if(act==='pwa-enable'){
   if(!supported())throw Error(l('Otwórz zainstalowaną aplikację na obsługiwanym urządzeniu.','Open the installed app on a supported device.'));
   if(!schedule()?.length)throw Error(l('Najpierw wpisz wypłatę i datę kolejnej.','Enter your pay and next payday first.'));
   const permission=await Notification.requestPermission();if(permission!=='granted')throw Error(l('Zezwól na powiadomienia w ustawieniach urządzenia.','Allow notifications in device settings.'));
   const r=await ready;if(!r)throw Error('Offline setup unavailable');
   const configResponse=await fetch(API);if(!configResponse.ok)throw Error('Notification service unavailable');const cfg=await configResponse.json();
   if(!device){device={token:Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join(''),enabled:false};save()}
   const raw=atob(cfg.publicKey.replace(/-/g,'+').replace(/_/g,'/'));const publicKey=Uint8Array.from(raw,c=>c.charCodeAt(0));
   const sub=await r.pushManager.getSubscription()||await r.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:publicKey});
   await request('subscribe',{subscription:sub.toJSON()});device.enabled=true;save();await sync(true);toast(l('Przypomnienia włączone. Możesz wysłać test.','Reminders enabled. You can send a test.'));return;
  }
  if(act==='pwa-disable'){await request('disable');device.enabled=false;save();lastSchedule='';const r=await ready;await (await r?.pushManager.getSubscription())?.unsubscribe();refresh();toast(l('Przypomnienia wyłączone.','Reminders turned off.'));return}
  if(act==='pwa-sync'){await sync(true);toast(l('Termin zapisany.','Schedule saved.'));return}
  if(act==='pwa-test'){await request('test');toast(l('Wysłano test. Sprawdź powiadomienia urządzenia.','Test sent. Check your device notifications.'));return}
 }catch(e){toast(e.message)}}
 ready.then(()=>sync().catch(()=>{}));
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync().catch(()=>{})});
 return {settings,action,sync};
}
