import {createClient} from './supabase.js';
const URL='https://atoevnjunrggwmntokrj.supabase.co';
const KEY='sb_publishable_h0Ud_p-cGswNQaavJO9NPg_6bwEGsLa';
export const canonical=s=>JSON.stringify({...s,active:'Łukasz'});
const fingerprint=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical(s))))).map(n=>n.toString(16).padStart(2,'0')).join('');
const hasBudget=s=>Object.values(s?.profiles||{}).some(p=>p.cycles.length||p.rules.length||p.goals.length);
export function setupCloud({l,esc,dialog,toast,read,saveMeta,applyRemote,restoreBackup,refresh,canApply}){
 const client=createClient(URL,KEY,{auth:{storageKey:'payday-account-v1',autoRefreshToken:true,persistSession:true,detectSessionInUrl:true}});
 let session=null,running=false,again=false,status='local',conflict=null,errorText='',started=false;
 const button=(action,label,cls='')=>'<button type="button" class="'+cls+'" data-act="cloud-'+action+'">'+label+'</button>';
 const notify=()=>{refresh()};
 const statusText=()=>({local:l('Zapis na tym urządzeniu','Saved on this device'),syncing:l('Synchronizuję…','Syncing…'),synced:l('Zsynchronizowano · PC i iPhone','Synced · PC and iPhone'),offline:l('Offline · zmiany czekają na wysłanie','Offline · changes waiting to upload'),pending:l('Zmiany zapisane lokalnie · czekają na synchronizację','Changes saved locally · waiting to sync'),conflict:l('Dwie wersje budżetu · wybierz, którą zachować','Two budget versions · choose which to keep'),error:l('Synchronizacja wymaga uwagi','Sync needs attention')}[status]||status);
 function panel(){return '<article id="cloud-account"><p class="eyebrow">'+l('TWÓJ BUDŻET, WSZĘDZIE','YOUR BUDGET, EVERYWHERE')+'</p><h2>'+l('Konto i synchronizacja','Account and sync')+'</h2><p>'+l('Zaloguj się na to samo konto na PC i iPhonie. Oba profile będą aktualizowane razem.','Sign in to the same account on PC and iPhone. Both profiles update together.')+'</p>'+(session?'<p>'+esc(session.user.email||'')+'</p>':'')+'<div class="sync-status '+(['error','conflict'].includes(status)?'warning':'')+'" role="status">'+esc(statusText())+(errorText?'<br><small>'+esc(errorText)+'</small>':'')+'</div><div class="cloud-actions">'+(session?button('sync',l('Synchronizuj teraz','Sync now'))+' '+button('logout',l('Wyloguj','Sign out')):button('login',l('Zaloguj się','Sign in'),'primary')+' '+button('signup',l('Utwórz konto','Create account')))+' '+(conflict?button('resolve',l('Porównaj wersje','Compare versions'),'primary'):'')+' '+button('recover',l('Przywróć kopię sprzed synchronizacji','Restore pre-sync backup'))+'</div><p class="dashboard-note">'+l('PIN chroni kopię lokalną. Konto chroni budżet w chmurze; nie jest to szyfrowanie end-to-end. Wylogowanie nie usuwa danych z tego urządzenia.','Your PIN protects the local copy. Your account protects the cloud budget; this is not end-to-end encryption. Signing out does not remove data from this device.')+'</p></article>'}
 function kick(){if(!started)return;status=session?(navigator.onLine?'pending':'offline'):'local';if(running){again=true;return}setTimeout(()=>sync(),250)}
 async function sync(){
  if(running){again=true;return}const local=read();if(!session||!local.state||!canApply())return;
  if(!navigator.onLine){status='offline';notify();return}
  running=true;status='syncing';errorText='';notify();const uid=session.user.id;
  try{
   const {data:remote,error}=await client.from('payday_budgets').select('version,payload,updated_at').eq('user_id',uid).maybeSingle().abortSignal(AbortSignal.timeout(15000));if(error)throw error;
   if(session?.user.id!==uid)return;
   const now=read();if(!now.state||!canApply()){status='pending';return}
   const meta=now.meta||{},sameOwner=meta.owner===uid,deviceData=canonical(now.state),remoteData=remote&&canonical(remote.payload);
   if(remote&&deviceData===remoteData){const saved=await saveMeta({...meta,owner:uid,version:remote.version,dirty:false,ack:await fingerprint(now.state)},deviceData);if(saved){conflict=null;status='synced'}else{status='pending';again=true}return}
   if(!sameOwner){
    if(hasBudget(now.state)&&(remote||meta.owner)){conflict={remote,uid};status='conflict';return}
    if(remote){if(await applyRemote(remote.payload,{owner:uid,version:remote.version,dirty:false,ack:await fingerprint(remote.payload)},deviceData)){status='synced';conflict=null}else status='pending';return}
   }
   if(sameOwner&&remote&&remote.version!==meta.version){
    if(meta.dirty&&await fingerprint(now.state)!==meta.ack){conflict={remote,uid};status='conflict';return}
    if(await applyRemote(remote.payload,{owner:uid,version:remote.version,dirty:false,ack:await fingerprint(remote.payload)},deviceData)){status='synced';conflict=null}else status='pending';return;
   }
   if(sameOwner&&!remote&&meta.version){conflict={remote:null,uid};status='conflict';return}
   if(conflict){status='conflict';return}
   await push(now.state,remote?.version||0,uid);
  }catch(e){status=navigator.onLine?'error':'offline';errorText=e.message||l('Nie udało się połączyć. Dane lokalne są bezpieczne.','Could not connect. Your local data is safe.');}
  finally{running=false;notify();if(again){again=false;setTimeout(()=>sync(),500)}}
 }
 async function push(state,version,uid){
  const payload=JSON.parse(canonical(state)),signature=canonical(state);
  const {data,error}=await client.rpc('payday_save_budget',{expected_version:version,new_payload:payload}).abortSignal(AbortSignal.timeout(15000));
  if(error)throw error;if(session?.user.id!==uid)return;
  const ack=await fingerprint(state);const now=read();if(!now.state){status='pending';return}
  const unchanged=canonical(now.state)===signature;
  const saved=await saveMeta({...now.meta,owner:uid,version:data.version,dirty:!unchanged,ack});if(!saved){status='pending';again=true;return}
  conflict=null;status=unchanged?'synced':'pending';if(!unchanged)again=true;
 }
 function authForm(signup=false){
  const fields='<label>Email<input type="email" name="email" required autocomplete="email"></label><label>'+l('Hasło','Password')+'<input type="password" name="password" required minlength="'+(signup?'10':'1')+'" autocomplete="'+(signup?'new-password':'current-password')+'"></label>'+(signup?'<p>'+l('Minimum 10 znaków. Zapis budżetu w Supabase uruchomi się po potwierdzeniu adresu i zalogowaniu.','At least 10 characters. Supabase budget sync starts after email confirmation and sign-in.')+'</p>':button('otp',l('Zaloguj kodem z emaila','Sign in with an email code')));
  dialog(signup?l('Utwórz konto Payday','Create a Payday account'):l('Zaloguj się','Sign in'),fields,async v=>{
   const email=v.email.trim();
   if(signup){const {data,error}=await client.auth.signUp({email,password:v.password,options:{emailRedirectTo:'https://eldotka.github.io/payday-budget/'}});if(error)throw Error(authError(error));if(!data.session){setTimeout(()=>codeForm(email,'signup'),0);return true}}
   else{const {error}=await client.auth.signInWithPassword({email,password:v.password});if(error)throw Error(authError(error))}
   toast(l('Zalogowano. Sprawdzam zapisany budżet.','Signed in. Checking your saved budget.'));kick();
  },signup?l('Utwórz konto','Create account'):l('Zaloguj','Sign in'));
 }
 function authError(e){if(/rate|limit/i.test(e.message))return l('Limit wysyłania emaili. Odczekaj i spróbuj ponownie.','Email rate limit. Wait and try again.');if(/email.*not.*confirm/i.test(e.message))return l('Potwierdź najpierw adres email.','Confirm your email address first.');if(/invalid login/i.test(e.message))return l('Sprawdź adres email i hasło.','Check your email and password.');if(/email.*not.*authorized|email.*not.*allowed/i.test(e.message))return l('Usługa pocztowa nie pozwala wysłać wiadomości na ten adres. Wymaga konfiguracji SMTP.','The email service cannot send to this address. SMTP configuration is required.');return e.message}
 function codeForm(email,type='email'){
  dialog(l('Sprawdź skrzynkę email','Check your email'),'<p>'+esc(email)+'</p><p>'+l('Wpisz kod z wiadomości. Jeśli otrzymasz link, potwierdź nim adres, a następnie wróć do aplikacji i zaloguj się hasłem.','Enter the code from the message. If you receive a link, confirm your address with it, then return to the app and sign in with your password.')+'</p><label>'+l('Kod','Code')+'<input name="token" inputmode="numeric" autocomplete="one-time-code" required pattern="[0-9]{6,10}"></label>',async v=>{const {error}=await client.auth.verifyOtp({email,token:v.token.trim(),type});if(error)throw Error(authError(error));kick()},l('Potwierdź','Confirm'));
 }
 function summary(s){const q=Object.values(s?.profiles||{});return l('Cykle: ','Pay cycles: ')+q.reduce((n,p)=>n+p.cycles.length,0)+l(' · Wpisy: ',' · Entries: ')+q.reduce((n,p)=>n+p.cycles.reduce((a,c)=>a+c.expenses.length+c.bills.length,0),0)}
 async function action(act){
  if(act==='cloud-login')return authForm();if(act==='cloud-signup')return authForm(true);
  if(act==='cloud-otp')return dialog(l('Kod logowania','Sign-in code'),'<label>Email<input name="email" type="email" autocomplete="email" required></label>',async v=>{const email=v.email.trim();const {error}=await client.auth.signInWithOtp({email,options:{shouldCreateUser:false}});if(error)throw Error(authError(error));setTimeout(()=>codeForm(email),0)},l('Wyślij kod','Send code'));
  if(act==='cloud-sync')return sync();
  if(act==='cloud-logout'){if(running)throw Error(l('Poczekaj na zakończenie synchronizacji.','Wait for sync to finish.'));return dialog(l('Wylogować z tego urządzenia?','Sign out on this device?'),'<p>'+l('Dane lokalne pozostaną. Nie będą się synchronizować do ponownego zalogowania.','Local data remains. Sync stops until you sign in again.')+'</p>',async()=>{const {error}=await client.auth.signOut({scope:'local'});if(error)throw error;session=null;conflict=null;status='local';notify()})}
  if(act==='cloud-recover')return dialog(l('Przywrócić kopię lokalną?','Restore local backup?'),'<p>'+l('Przywróci budżet zapisany na tym urządzeniu tuż przed ostatnim pobraniem z chmury. Aktualny zapis zostanie zachowany jako kopia.','Restores the budget saved on this device just before the last cloud download. The current version will be kept as a backup.')+'</p><label>'+l('PIN kopii, jeśli była zaszyfrowana','Backup PIN, if it was encrypted')+'<input type="password" name="pin" inputmode="numeric" autocomplete="off"></label>',async v=>{await restoreBackup(v.pin);conflict=null;kick()});
  if(act==='cloud-resolve'&&conflict){const local=read().state,remote=conflict.remote;return dialog(l('Wybierz wersję budżetu','Choose a budget version'),'<p><b>'+l('To urządzenie','This device')+'</b><br>'+esc(summary(local))+'</p><p><b>'+l('Chmura','Cloud')+'</b><br>'+esc(remote?summary(remote.payload):l('Brak zapisu','No saved budget'))+'</p><p>'+l('Nie łączymy wpisów automatycznie, żeby nie podwoić wydatków. Kopia lokalna zostanie zachowana.','We do not merge entries automatically, to avoid duplicate expenses. A local backup will be kept.')+'</p><label>'+l('Zachowaj','Keep')+'<select name="choice"><option value="remote">'+l('Wersję z chmury','Cloud version')+'</option><option value="local">'+l('Wersję z tego urządzenia','This device’s version')+'</option></select></label>',async v=>{
    const uid=session?.user.id;if(!uid||uid!==conflict.uid)throw Error('Session changed');
    if(v.choice==='local'){await push(read().state,remote?.version||0,uid)}
    else{if(!remote)throw Error(l('W chmurze nie ma budżetu. Zachowaj wersję z urządzenia.','There is no cloud budget. Keep this device’s version.'));const ok=await applyRemote(remote.payload,{owner:uid,version:remote.version,dirty:false,ack:await fingerprint(remote.payload)},canonical(read().state),true);if(!ok)throw Error(l('Dane zmieniły się. Spróbuj ponownie.','Data changed. Please try again.'));conflict=null;status='synced'}
    notify();
   },l('Zachowaj wybraną wersję','Keep selected version'))}
 }
 async function start(){if(started)return;started=true;const {data,error}=await client.auth.getSession();session=data?.session||null;if(error){status='error';errorText=error.message}client.auth.onAuthStateChange((_event,s)=>{session=s;if(!s){status='local';conflict=null}setTimeout(()=>{notify();sync()},0)});sync();setInterval(()=>{if(!document.hidden)sync()},20000);window.addEventListener('online',()=>sync());document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()})}
 return {panel,action,start,kick};
}
