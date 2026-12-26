import {randomUUID} from 'node:crypto';
import {defaults} from './character.js';
export function localStore(){
 let profile=defaults(),mem=[];
 return {
  getProfile:async()=>structuredClone(profile),
  saveProfile:async p=>{profile=p},
  list:async()=>[...mem],
  add:async(kind,content)=>{const m={id:randomUUID(),kind,content};mem.unshift(m);return m},
  update:async(id,content)=>{const m=mem.find(x=>x.id===id);if(m)m.content=content},
  remove:async id=>{mem=id?mem.filter(x=>x.id!==id):[]}
 };
}
// PostgREST dengan token pengguna, sehingga RLS selalu berlaku.
export function supabaseStore(url,key,token,userId){
 const call=async(path,method='GET',body,prefer)=>{
  const r=await fetch(`${url}/rest/v1/${path}`,{method,body:body&&JSON.stringify(body),
   headers:{apikey:key,Authorization:`Bearer ${token}`,'Content-Type':'application/json',...(prefer&&{Prefer:prefer})}});
  if(!r.ok)throw new Error(`Database ${r.status}`);
  const t=await r.text();return t?JSON.parse(t):null;
 };
 const mine=`user_id=eq.${userId}`;
 return {
  getProfile:async()=>(await call(`profiles?${mine}&select=data`))[0]?.data??defaults(),
  saveProfile:p=>call('profiles','POST',{user_id:userId,data:p},'resolution=merge-duplicates'),
  list:()=>call(`memories?${mine}&select=id,kind,content&order=created_at.desc`),
  add:async(kind,content)=>(await call('memories','POST',{kind,content},'return=representation'))[0],
  update:(id,content)=>call(`memories?${mine}&id=eq.${id}`,'PATCH',{content}),
  remove:id=>call(`memories?${mine}${id?`&id=eq.${id}`:''}`,'DELETE')
 };
}
