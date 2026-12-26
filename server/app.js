import express from 'express';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {cleanSettings,learnHumor,learnLanguage,instructions,tools} from './character.js';
import {chat,transcribe} from './groq.js';
import {localStore,supabaseStore} from './store.js';
export function createApp(env=process.env){
 const app=express(),local=localStore(),hits=new Map();
 const {OPENAI_API_KEY:ai,SUPABASE_URL:url,SUPABASE_ANON_KEY:anon,GROQ_API_KEY:groq}=env;
 const auth=Boolean(url&&anon),prod=env.NODE_ENV==='production';
 if(prod){app.set('trust proxy',1);if(!auth&&(ai||groq))throw new Error('Produksi dengan API AI wajib memakai Supabase auth');}
 app.disable('x-powered-by');
 app.use((req,res,next)=>{res.set({'Content-Security-Policy':"default-src 'self'; media-src 'self' blob:; frame-ancestors 'none'",'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});next()});
 app.use(express.static(fileURLToPath(new URL('../public',import.meta.url))));
 const limit=(max,tag)=>(req,res,next)=>{
  const k=tag+req.ip,now=Date.now();let h=hits.get(k);
  if(!h||now>h.until)hits.set(k,h={n:0,until:now+60000});
  if(hits.size>10000)hits.clear();
  ++h.n>max?res.status(429).json({error:'Terlalu banyak permintaan. Coba lagi sebentar.'}):next();
 };
 app.use('/api',limit(120,'api'),express.json({limit:'16kb'}),express.text({type:'application/sdp',limit:'64kb'}),express.raw({type:'audio/*',limit:'4mb'}));
 const bad=(res,msg,code=400)=>res.status(code).json({error:msg});
 app.get('/api/config',(req,res)=>res.json({demo:!ai&&!groq,provider:groq?'groq':ai?'openai':'demo',auth}));
 app.post('/api/auth/:action',limit(10,'auth'),async(req,res)=>{
  const path={signup:'signup',login:'token?grant_type=password'}[req.params.action];
  const {email,password}=req.body??{};
  if(!auth||!path||typeof email!=='string'||typeof password!=='string'||password.length<8)return bad(res,'Email dan kata sandi (min. 8 karakter) diperlukan');
  const r=await fetch(`${url}/auth/v1/${path}`,{method:'POST',headers:{apikey:anon,'Content-Type':'application/json'},body:JSON.stringify({email,password})});
  const d=await r.json();
  r.ok?res.json({token:d.access_token??null}):bad(res,d.msg||d.error_description||'Gagal masuk',r.status);
 });
 app.use('/api',async(req,res,next)=>{
  if(!auth){req.store=local;req.uid='local';return next()}
  const token=req.get('authorization')?.replace(/^Bearer /,'');
  const r=token&&await fetch(`${url}/auth/v1/user`,{headers:{apikey:anon,Authorization:`Bearer ${token}`}});
  if(!r?.ok)return bad(res,'Silakan masuk',401);
  req.uid=(await r.json()).id;req.store=supabaseStore(url,anon,token,req.uid);next();
 });
 app.get('/api/profile',async(req,res)=>res.json(await req.store.getProfile()));
 app.put('/api/profile',async(req,res)=>{
  const p=await req.store.getProfile();p.settings=cleanSettings(p.settings,req.body);
  if(req.body?.resetHumor===true)p.humor={};
  await req.store.saveProfile(p);res.json(p);
 });
 const learn=apply=>async(req,res)=>{
  const p=await req.store.getProfile();
  if(p.settings.memory){apply(p,req.body??{});await req.store.saveProfile(p)}
  res.json(p);
 };
 app.post('/api/feedback',learn((p,b)=>learnHumor(p,b.style,b.reaction)));
 app.post('/api/progress',learn((p,b)=>learnLanguage(p,b.signal,b.phrase)));
 const text=v=>typeof v==='string'&&v.trim()&&v.length<=500?v.trim():null;
 const uuid=/^[0-9a-f-]{36}$/i;
 app.get('/api/memories',async(req,res)=>res.json(await req.store.list()));
 app.post('/api/memories',async(req,res)=>{
  if(!(await req.store.getProfile()).settings.memory)return bad(res,'Memori nonaktif',403);
  const c=text(req.body?.content);if(!c||!['fact','summary'].includes(req.body.kind))return bad(res,'Data tidak valid');
  res.status(201).json(await req.store.add(req.body.kind,c));
 });
 app.put('/api/memories/:id',async(req,res)=>{
  const c=text(req.body?.content);if(!c||!uuid.test(req.params.id))return bad(res,'Data tidak valid');
  await req.store.update(req.params.id,c);res.status(204).end();
 });
 app.delete('/api/memories{/:id}',async(req,res)=>{
  if(req.params.id&&!uuid.test(req.params.id))return bad(res,'ID tidak valid');
  await req.store.remove(req.params.id);res.status(204).end();
 });
 app.post('/api/transcribe',limit(20,'stt'),async(req,res)=>{
  if(!groq)return bad(res,'GROQ_API_KEY belum diatur',503);
  if(!Buffer.isBuffer(req.body)||!req.body.length)return bad(res,'Audio tidak valid');
  res.json({text:await transcribe(env,req.body,req.get('content-type'))});
 });
 app.post('/api/chat',limit(20,'chat'),async(req,res)=>{
  if(!groq)return bad(res,'GROQ_API_KEY belum diatur',503);
  const h=req.body?.history;
  const ok=Array.isArray(h)&&h.length>0&&h.length<=12&&h.every(m=>['user','assistant'].includes(m?.role)&&typeof m.content==='string'&&m.content.length<=1000);
  if(!ok)return bad(res,'Percakapan tidak valid');
  const p=await req.store.getProfile();
  res.json(await chat(env,p,p.settings.memory?await req.store.list():[],h.map(({role,content})=>({role,content}))));
 });
 // OpenAI Realtime "unified interface": server meneruskan SDP, key tetap di server.
 app.post('/api/realtime',limit(6,'rt'),async(req,res)=>{
  if(!ai)return bad(res,'Demo mode: OPENAI_API_KEY belum diatur',503);
  if(typeof req.body!=='string'||!req.body.startsWith('v='))return bad(res,'SDP tidak valid');
  const p=await req.store.getProfile(),form=new FormData();
  form.set('sdp',req.body);
  form.set('session',JSON.stringify({type:'realtime',model:env.OPENAI_REALTIME_MODEL||'gpt-realtime-2.1',
   instructions:instructions(p,p.settings.memory?await req.store.list():[]),tools,
   audio:{input:{turn_detection:{type:'semantic_vad',interrupt_response:true},transcription:{model:env.OPENAI_TRANSCRIBE_MODEL||'gpt-4o-mini-transcribe'}},
    output:{voice:env.OPENAI_VOICE||'marin'}}}));
  const r=await fetch('https://api.openai.com/v1/realtime/calls',{method:'POST',body:form,signal:AbortSignal.timeout(20000),
   headers:{Authorization:`Bearer ${ai}`,'OpenAI-Safety-Identifier':createHash('sha256').update(req.uid).digest('hex')}});
  if(!r.ok){console.error('OpenAI',r.status);return bad(res,'Penyedia suara menolak koneksi',502)}
  res.type('application/sdp').send(await r.text());
 });
 app.use((err,req,res,next)=>{console.error(err.message);bad(res,err.status===429?'Batas gratis tercapai. Tunggu sebentar.':'Permintaan gagal diproses.',err.status||500)});
 return app;
}
