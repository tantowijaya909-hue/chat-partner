import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults,learnHumor,learnLanguage,instructions,cleanSettings} from '../server/character.js';
import {createApp} from '../server/app.js';
test('humor beradaptasi dan menurun saat tidak nyaman',()=>{
 const p=learnHumor(defaults(),'sarcasm','uncomfortable');
 assert.equal(p.settings.humorLevel,1);assert.match(instructions(p),/Hindari: sarcasm/);
});
test('level dibatasi, input buruk ditolak, memori nonaktif tak dikirim',()=>{
 const p=defaults();for(let i=0;i<30;i++)learnLanguage(p,'strong');
 assert.equal(p.progress.level,1);
 p.settings=cleanSettings(p.settings,{mode:'x',humorLevel:9,memory:false});
 assert.equal(p.settings.mode,'balanced');assert.equal(p.settings.humorLevel,2);
 assert.doesNotMatch(instructions(p,[{content:'RAHASIA'}]),/RAHASIA/);
});
test('API demo: memori CRUD, izin, dan realtime nonaktif',async t=>{
 const server=createApp({}).listen(0);t.after(()=>server.close());
 await new Promise(r=>server.once('listening',r));
 const call=(path,method='GET',body)=>fetch(`http://127.0.0.1:${server.address().port}/api/${path}`,{method,headers:{'Content-Type':'application/json'},body:body&&JSON.stringify(body)});
 const made=await call('memories','POST',{kind:'fact',content:'Suka kopi'});assert.equal(made.status,201);
 const {id}=await made.json();
 assert.equal((await call('memories/'+id,'PUT',{content:'Suka teh'})).status,204);
 assert.equal((await (await call('memories')).json())[0].content,'Suka teh');
 assert.equal((await call('memories/'+id,'DELETE')).status,204);
 await call('profile','PUT',{memory:false});
 assert.equal((await call('memories','POST',{kind:'fact',content:'x'})).status,403);
 assert.equal((await call('realtime','POST')).status,503);
});
test('dengan auth aktif, tanpa token ditolak',async t=>{
 const server=createApp({SUPABASE_URL:'http://x.invalid',SUPABASE_ANON_KEY:'k'}).listen(0);t.after(()=>server.close());
 await new Promise(r=>server.once('listening',r));
 assert.equal((await fetch(`http://127.0.0.1:${server.address().port}/api/memories`)).status,401);
});
test('Groq: chat dengan tool call, validasi riwayat',async t=>{
 const real=globalThis.fetch;let n=0;t.after(()=>{globalThis.fetch=real});
 globalThis.fetch=async(u,o)=>String(u).startsWith('https://api.groq.com')
  ?Response.json({choices:[{message:n++?{content:'Halo juga.'}:{content:null,tool_calls:[{id:'1',type:'function',function:{name:'log_progress',arguments:'{"signal":"strong","phrase":"hi"}'}}]}}]}):real(u,o);
 const server=createApp({GROQ_API_KEY:'k'}).listen(0);t.after(()=>server.close());
 await new Promise(r=>server.once('listening',r));
 const post=history=>fetch(`http://127.0.0.1:${server.address().port}/api/chat`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({history})});
 const d=await (await post([{role:'user',content:'halo'}])).json();
 assert.equal(d.text,'Halo juga.');assert.equal(d.actions[0].name,'log_progress');
 assert.equal((await post([{role:'system',content:'x'}])).status,400);
});
