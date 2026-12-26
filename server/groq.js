import {instructions,tools} from './character.js';
const BASE='https://api.groq.com/openai/v1';
async function call(env,path,body){
 const json=!(body instanceof FormData);
 const r=await fetch(BASE+path,{method:'POST',signal:AbortSignal.timeout(30000),
  headers:{Authorization:`Bearer ${env.GROQ_API_KEY}`,...(json&&{'Content-Type':'application/json'})},body:json?JSON.stringify(body):body});
 if(!r.ok){console.error('Groq',r.status);throw Object.assign(new Error('Groq'),{status:r.status===429?429:502})}
 return r.json();
}
export async function transcribe(env,audio,type){
 const form=new FormData(),ext=type.includes('mp4')?'mp4':type.includes('ogg')?'ogg':'webm';
 form.set('file',new Blob([audio],{type}),'turn.'+ext);
 form.set('model',env.GROQ_STT_MODEL||'whisper-large-v3-turbo');
 return (await call(env,'/audio/transcriptions',form)).text?.trim()??'';
}
export async function chat(env,profile,memories,history){
 const model=env.GROQ_MODEL||'openai/gpt-oss-120b';
 const base={model,max_completion_tokens:700,...(model.includes('gpt-oss')&&{reasoning_effort:'low'})};
 const messages=[{role:'system',content:instructions(profile,memories)},...history];
 const first=(await call(env,'/chat/completions',{...base,messages,
  tools:tools.map(({type,...f})=>({type,function:f}))})).choices[0].message;
 const calls=first.tool_calls??[],actions=[];
 for(const c of calls){try{actions.push({name:c.function.name,args:JSON.parse(c.function.arguments)})}catch{}}
 let text=first.content;
 if(!text&&calls.length){
  text=(await call(env,'/chat/completions',{...base,messages:[...messages,
   {role:'assistant',content:null,tool_calls:calls},
   ...calls.map(c=>({role:'tool',tool_call_id:c.id,content:'diterima; memori menunggu persetujuan pengguna'}))]})).choices[0].message.content;
 }
 return {text:text||'Hm. Aku kehilangan kata. Ulangi?',actions};
}
