import {connect} from './voice.js';
import {startTurns,speak} from './turns.js';
let history=[];
const $=id=>document.getElementById(id),STYLES=['deadpan','teasing','sarcasm','absurd','wordplay','situational'];
let cfg,profile,session,busy=false,lastStyle,turn=0;
let token=sessionStorage.getItem('token');
const headers=()=>token?{Authorization:`Bearer ${token}`}:{};
async function api(path,method='GET',body){
 const r=await fetch('/api/'+path,{method,headers:{...headers(),'Content-Type':'application/json'},body:body&&JSON.stringify(body)});
 const d=r.status===204?null:await r.json();
 if(!r.ok){if(r.status===401){$('login').hidden=false}throw new Error(d.error)}
 return d;
}
const say=t=>$('status').textContent=t;
const el=(tag,text,onclick)=>Object.assign(document.createElement(tag),{textContent:text,onclick});
function line(who,text){if(profile.settings.transcript&&text)$('log').append(el('li',`${who}: ${text}`))}
function propose(kind,content){
 if(!profile.settings.memory)return;
 const box=el('p',`Boleh kuingat: “${content}”? `);
 box.append(el('button','Ingat',async()=>{await api('memories','POST',{kind,content});box.remove()}),el('button','Jangan',()=>box.remove()));
 $('consent').append(box);
}
async function onEvent(e,send){
 if(e.type==='conversation.item.input_audio_transcription.completed')line('Kamu',e.transcript);
 if(e.type==='response.output_audio_transcript.done')line('LINGUORA',e.transcript);
 if(e.type==='error')say('Ada gangguan: '+e.error.message);
 // Balas semua panggilan fungsi setelah respons selesai.
 if(e.type!=='response.done')return;
 const calls=(e.response.output||[]).filter(o=>o.type==='function_call');
 for(const c of calls){
  let output='ok';
  try{
   const a=JSON.parse(c.arguments);
   if(c.name==='propose_memory'){propose(a.kind,a.content);output='menunggu persetujuan pengguna'}
   if(c.name==='log_progress')profile=await api('progress','POST',a);
   if(c.name==='humor_signal'){lastStyle=a.style;$('react').hidden=false;profile=await api('feedback','POST',a)}
  }catch{output='gagal'}
  send({type:'conversation.item.create',item:{type:'function_call_output',call_id:c.call_id,output}});
 }
 if(calls.length&&!e.response.output.some(o=>o.type==='message'))send({type:'response.create'});
}
const DEMO=[['deadpan','Halo. Aku LINGUORA. Aku sangat bersemangat. Ini wajah semangatku. Panggilanmu siapa?'],
 ['wordplay','Salam kenal. Hari ini gimana? Kasih satu kata in English, biar aku yang lebay.'],
 ['teasing','Nice. Satu kata saja sudah bangga, ya? I like that. What did you eat today?'],
 ['absurd','Interesting. Di teori pribadiku, nasi goreng itu diplomat. Do you agree?']];
function reply(){
 const [style,text]=DEMO[turn++%DEMO.length];
 const quiet=profile.settings.humorLevel===0||profile.settings.blocked.includes(style);
 const out=quiet?'Aku dengar. Cerita lagi, boleh in English sedikit.':text;
 lastStyle=style;$('react').hidden=quiet;say(out);line('LINGUORA',out);
 speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(out);u.lang='id-ID';speechSynthesis.speak(u);
}
async function act({name,args}){
 if(name==='propose_memory')propose(args.kind,args.content);
 if(name==='log_progress')profile=await api('progress','POST',args);
 if(name==='humor_signal'){lastStyle=args.style;$('react').hidden=false;profile=await api('feedback','POST',args)}
}
async function groqTurn(t){
 line('Kamu',t);session?.pause();speechSynthesis.cancel();
 const mine=++turn,active=session;
 history=[...history,{role:'user',content:t.slice(0,1000)}].slice(-11);
 try{
  const d=await api('chat','POST',{history});
  if(mine!==turn||active!==session)return;
  history.push({role:'assistant',content:d.text.slice(0,1000)});
  for(const a of d.actions)await act(a).catch(()=>{});
  say(d.text);line('LINGUORA',d.text);speak(d.text,()=>{if(mine===turn)session?.listen()});
 }catch(e){say(e.message+' Ketuk wajahku untuk coba lagi.')}
}
function userSaid(t){if(cfg.provider==='groq')return groqTurn(t);line('Kamu',t);const m=t.match(/(?:aku suka|i like) (.+)/i);if(m)propose('fact','Suka '+m[1].slice(0,200));reply()}
function end(){session?.close();session=null;busy=false;speechSynthesis.cancel();$('stop').hidden=$('type').hidden=true;$('mic').hidden=false;say('Sampai nanti.')}
$('face').onclick=()=>session?.interrupt?.();
$('mic').onclick=async()=>{
 if(cfg.provider==='groq'){
  if(busy)return;busy=true;$('mic').hidden=true;$('stop').hidden=$('type').hidden=false;
  speechSynthesis.cancel();
  try{session=await startTurns({headers,onText:groqTurn,onState:say})}catch(e){end();say('Mikrofon tidak bisa dipakai: '+e.message)}
  return;
 }
 if(cfg.demo){
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  $('type').hidden=$('stop').hidden=false;speechSynthesis.cancel();
  if(!turn)return reply();
  if(!SR)return say('Browser ini belum mendukung pengenalan suara. Ketik saja.');
  const r=new SR();r.lang='id-ID';r.onresult=e=>userSaid(e.results[0][0].transcript);r.onerror=()=>say('Suaramu tidak tertangkap. Coba lagi atau ketik.');
  session={close:()=>r.abort()};r.start();return;
 }
 if(busy)return;busy=true;$('mic').hidden=true;say('Menyambungkan…');
 try{
  session=await connect({headers,onEvent,onState:s=>{if(s==='connected')say('Tersambung. Ngomong saja, potong aku juga boleh.');if(['failed','disconnected'].includes(s)){end();say('Koneksi terputus. Mulai lagi untuk menyambung.')}}});
  $('stop').hidden=false;
 }catch(e){end();say('Tidak bisa tersambung: '+e.message)}
};
$('stop').onclick=end;
$('type').onsubmit=e=>{e.preventDefault();const t=e.target.text.value.trim();if(t)userSaid(t);e.target.reset()};
$('react').onclick=async e=>{const reaction=e.target.dataset.r;if(!reaction)return;profile=await api('feedback','POST',{style:lastStyle,reaction});$('react').hidden=true;render()};
function render(){
 const {settings:s,progress:p}=profile;
 for(const k of['name','target','mode','humorLevel'])$(k).value=s[k];
 for(const k of['memory','transcript'])$(k).checked=s[k];
 $('log').hidden=!s.transcript;
 $('blocked').replaceChildren(...STYLES.map(t=>{const l=el('label',' '+t),c=el('input');c.type='checkbox';c.checked=s.blocked.includes(t);c.onchange=()=>save({blocked:c.checked?[...s.blocked,t]:s.blocked.filter(x=>x!==t)});l.prepend(c);return l}));
 $('level').textContent=`Perkiraan kenyamanan berbahasa: ${Math.round(p.level*100)}% dari ${p.turns} catatan. Ini perkiraan, bukan nilai ujian.`;
 $('meter').value=p.level;
 $('phrases').replaceChildren(...(p.phrases.length?p.phrases:['Belum ada. Ngobrol dulu.']).map(x=>el('li',x)));
}
async function save(change){const active=session&&cfg.provider==='openai';profile=await api('profile','PUT',change);render();if(active){end();say('Pengaturan tersimpan. Mulai lagi agar berlaku.')}}
async function memories(){
 const list=await api('memories');
 $('memories').replaceChildren(...list.map(m=>{const li=el('li',m.content+' ');li.append(
  el('button','Ubah',async()=>{const c=prompt('Ubah ingatan',m.content);if(c){await api('memories/'+m.id,'PUT',{content:c});memories()}}),
  el('button','Hapus',async()=>{await api('memories/'+m.id,'DELETE');memories()}));return li}));
}
for(const k of['name','target','mode','humorLevel','memory','transcript'])$(k).onchange=e=>save({[k]:e.target.type==='checkbox'?e.target.checked:k==='humorLevel'?Number(e.target.value):e.target.value});
$('resetHumor').onclick=()=>save({resetHumor:true});
$('wipe').onclick=async()=>{if(confirm('Hapus semua memori?')){await api('memories','DELETE');memories()}};
document.querySelector('nav').onclick=async e=>{const tab=e.target.dataset.tab;if(!tab)return;for(const s of document.querySelectorAll('section'))s.hidden=s.id!==tab;profile=await api('profile');render();if(tab==='settings')memories()};
$('login').onsubmit=async e=>{e.preventDefault();try{const d=await api('auth/'+e.submitter.value,'POST',Object.fromEntries(new FormData(e.target)));
 if(!d.token)return say('Cek email untuk konfirmasi, lalu masuk.');token=d.token;sessionStorage.setItem('token',token);start()}catch(err){say(err.message)}};
async function start(){
 cfg=await api('config');$('badge').hidden=!cfg.demo;
 if(cfg.auth&&!token){$('login').hidden=false;return}
 profile=await api('profile');$('login').hidden=true;render();
}
start().catch(e=>say(e.message));
