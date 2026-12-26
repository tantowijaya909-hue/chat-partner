// Percakapan bergiliran: rekam sampai hening, transkripsi, jawab, ucapkan, dengarkan lagi.
const meter=v=>document.documentElement.style.setProperty('--v',v);
export function speak(text,done){
 speechSynthesis.cancel();
 const u=new SpeechSynthesisUtterance(text);u.lang='id-ID';
 u.voice=speechSynthesis.getVoices().find(v=>v.lang.startsWith('id'))??null;
 u.onend=u.onerror=()=>done?.();speechSynthesis.speak(u);
}
export async function startTurns({headers,onText,onState}){
 const mic=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});
 const ctx=new AudioContext(),an=ctx.createAnalyser(),buf=new Uint8Array(1024);
 ctx.createMediaStreamSource(mic).connect(an);
 let rec,timer,closed=false;
 function listen(){
  if(closed||rec?.state==='recording')return;
  const chunks=[];let heard=0,started=Date.now();
  rec=new MediaRecorder(mic);
  rec.ondataavailable=e=>chunks.push(e.data);
  rec.onstop=async()=>{
   clearInterval(timer);meter(0);
   if(closed)return;
   if(!heard)return listen();
   onState('Sebentar, aku mikir…');
   try{
    const r=await fetch('/api/transcribe',{method:'POST',headers:{...headers(),'Content-Type':rec.mimeType},body:new Blob(chunks,{type:rec.mimeType})});
    const d=await r.json();if(!r.ok)throw new Error(d.error);
    if(d.text&&!closed)await onText(d.text);else listen();
   }catch(e){onState(e.message+' Ketuk wajahku untuk coba lagi.')}
  };
  rec.start();onState('Aku dengar…');
  timer=setInterval(()=>{
   an.getByteTimeDomainData(buf);const v=(Math.max(...buf)-128)/128,now=Date.now();
   meter(Math.min(1,v*2));
   if(v>0.08)heard=now;
   // Selesai setelah hening 1,3 dtk, maksimal 30 dtk.
   if((heard&&now-heard>1300)||now-started>30000)rec.stop();
  },80);
 }
 listen();
 return {
  listen,
  interrupt(){speechSynthesis.cancel();listen()},
  pause(){if(rec?.state==='recording'){rec.onstop=null;clearInterval(timer);rec.stop()}},
  close(){closed=true;clearInterval(timer);meter(0);speechSynthesis.cancel();if(rec?.state==='recording')rec.stop();mic.getTracks().forEach(t=>t.stop());ctx.close()}
 };
}
