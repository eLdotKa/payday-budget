import webpush from 'npm:web-push@3.6.7';
const origin='https://eldotka.github.io';
const dbUrl=Deno.env.get('SUPABASE_URL')!+'/rest/v1/';
const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const headers={apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'};
async function db(path:string,method='GET',data?:unknown,prefer='return=representation'){
 const r=await fetch(dbUrl+path,{method,headers:{...headers,Prefer:prefer},body:data===undefined?undefined:JSON.stringify(data)});
 if(!r.ok)throw Error('Database request failed');return r.status===204?null:r.json();
}
const hash=async (s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,'0')).join('');
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'content-type','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Vary':'Origin','Cache-Control':'no-store'}});
function validateSubscription(s:any){
 if(!s||typeof s.endpoint!=='string'||s.endpoint.length>2048)throw Error('Invalid subscription');
 const u=new URL(s.endpoint);
 const allowed=u.hostname==='fcm.googleapis.com'||u.hostname==='updates.push.services.mozilla.com'||u.hostname.endsWith('.push.services.mozilla.com')||u.hostname==='web.push.apple.com'||u.hostname.endsWith('.notify.windows.com');
 if(u.protocol!=='https:'||u.port||u.username||u.password||!allowed)throw Error('Unsupported push provider');
 if(!s.keys||!/^[A-Za-z0-9_-]{87,88}={0,2}$/.test(s.keys.p256dh)||!/^[A-Za-z0-9_-]{22}={0,2}$/.test(s.keys.auth))throw Error('Invalid push keys');
 return {endpoint:s.endpoint,keys:{p256dh:s.keys.p256dh,auth:s.keys.auth}};
}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return json({ok:true});
 try{
 const configs=await db('payday_push_config?id=eq.true');const config=configs[0];if(!config)return json({error:'Service not configured'},503);
 if(req.method==='GET')return json({publicKey:config.public_key});
 if(req.method!=='POST')return json({error:'Method not allowed'},405);
 const raw=await req.text();if(raw.length>8192)return json({error:'Request too large'},413);
 const body=JSON.parse(raw);
 const send=async (d:any,test=false)=>webpush.sendNotification(d.subscription,JSON.stringify({language:d.language,test}),{vapidDetails:{subject:'https://eldotka.github.io/payday-budget/',publicKey:config.public_key,privateKey:config.private_key},TTL:3600,timeout:10000});
 if(body.action==='dispatch'){
  if(typeof body.token!=='string'||await hash(body.token)!==await hash(config.cron_token))return json({error:'Unauthorized'},401);
  const due=await db('rpc/payday_claim_due','POST',{});let sent=0,failed=0;
  for(const d of due){
   try{await send(d);const localDay=new Intl.DateTimeFormat('en-CA',{timeZone:d.timezone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    await db('payday_push_devices?token_hash=eq.'+d.token_hash,'PATCH',{sent_dates:[...new Set([...d.sent_dates,localDay])].slice(-12),lease_until:null});sent++;
   }catch(e){failed++;if(e.statusCode===404||e.statusCode===410)await db('payday_push_devices?token_hash=eq.'+d.token_hash,'DELETE');}
  }return json({sent,failed});
 }
 // Device-specific, 256-bit capability. The database stores only its hash.
 if(typeof body.token!=='string'||!/^[a-f0-9]{64}$/.test(body.token))return json({error:'Unauthorized'},401);
 const token_hash=await hash(body.token),path='payday_push_devices?token_hash=eq.'+token_hash;
 const rows=await db(path);const current=rows[0];
 if(body.action==='subscribe'){
  const subscription=validateSubscription(body.subscription);
  if(current){await db(path,'PATCH',{subscription,endpoint:subscription.endpoint,enabled:true,updated_at:new Date().toISOString()})}
  else{
   const all=await db('payday_push_devices?select=token_hash&limit=100');if(all.length>=100)return json({error:'Device limit reached'},429);
   await db('payday_push_devices','POST',{token_hash,subscription,endpoint:subscription.endpoint});
  }return json({ok:true});
 }
 if(!current)return json({error:'Device not registered'},404);
 if(body.action==='disable'){await db(path,'DELETE');return json({ok:true})}
 if(body.action==='schedule'){
  if(!Array.isArray(body.dates)||body.dates.length>2||body.dates.some((d:any)=>typeof d!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d))return json({error:'Invalid dates'},400);
  if(!['pl','en'].includes(body.language)||typeof body.timezone!=='string'||body.timezone.length>80)return json({error:'Invalid preferences'},400);
  try{new Intl.DateTimeFormat('en',{timeZone:body.timezone}).format()}catch{return json({error:'Invalid time zone'},400)}
  await db(path,'PATCH',{dates:body.dates,timezone:body.timezone,language:body.language,enabled:true,updated_at:new Date().toISOString()});return json({ok:true});
 }
 if(body.action==='test'){
  // Atomic cooldown prevents simultaneous requests from bypassing the rate limit.
  const cutoff=new Date(Date.now()-60000).toISOString();
  const claimed=await db(path+'&or=(last_test.is.null,last_test.lt.'+cutoff+')','PATCH',{last_test:new Date().toISOString()});
  if(!claimed.length)return json({error:'Wait one minute before another test'},429);
  await send(current,true);return json({ok:true});
 }
 return json({error:'Unknown action'},400);
 }catch(e){return json({error:e.message==='Invalid subscription'||e.message==='Invalid push keys'||e.message==='Unsupported push provider'?e.message:'Notification request failed. Please retry.'},400)}
});
