/* Shared session on the GitHub Pages origin, compatible with Supabase JS default storage. */
(function(root){
'use strict';
const base='https://wgtircsltokentekqgdq.supabase.co',key='sb_publishable_IiOilYnrWkqTHhvZSLeU_w_F2WS54gi',storageKey='sb-wgtircsltokentekqgdq-auth-token';
let memory=null,queue=Promise.resolve();
function get(){try{return JSON.parse(root.localStorage.getItem(storageKey))||null}catch{return memory}}
function set(s){memory=s;try{if(s)root.localStorage.setItem(storageKey,JSON.stringify(s));else root.localStorage.removeItem(storageKey)}catch{}return s}
function lock(fn){if(root.navigator?.locks?.request)return root.navigator.locks.request('lock:'+storageKey,fn);const p=queue.then(fn,fn);queue=p.catch(()=>{});return p}
async function request(path,{method='GET',body,token}={}){const r=await root.fetch(base+path,{method,cache:'no-store',headers:{apikey:key,...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});const j=await r.json().catch(()=>null);if(!r.ok){const e=Error(j?.message||j?.msg||j?.error_description||'No se pudo iniciar sesión.');e.status=r.status;throw e}return j}
function normalize(s){if(!s?.access_token||!s?.refresh_token)throw Error('Sesión inválida.');let expiry=0;try{expiry=JSON.parse(atob(s.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).exp||0}catch{}return {...s,token_type:s.token_type||'bearer',expires_at:s.expires_at||expiry||Math.floor(Date.now()/1000)+(s.expires_in||3600)}}
async function member(s){const user=await request('/auth/v1/user',{token:s.access_token});const m=await request('/rest/v1/inventory_members?'+new URLSearchParams({select:'user_id,display_name',user_id:'eq.'+user.id,limit:'1'}),{token:s.access_token});if(!m?.length)throw Error('Tu cuenta no está habilitada en Pródigo.');s.user=user;return m[0]}
async function session(forceToken){return lock(async()=>{const s=get();if(!s)return null;if(s.expires_at>Date.now()/1000+60&&(!forceToken||s.access_token!==forceToken))return s;try{const fresh=normalize(await request('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:s.refresh_token}}));if(!fresh.user)fresh.user=s.user;return set(fresh)}catch(e){if(e.status===400||e.status===401)set(null);throw e}})}
async function login(identity,password){return lock(async()=>{identity=identity.trim();let s=normalize(await request(identity.includes('@')?'/auth/v1/token?grant_type=password':'/functions/v1/super-responder',{method:'POST',body:identity.includes('@')?{email:identity,password}:{username:identity,password}}));const m=await member(s);set(s);return m})}
async function resume(){const s=await session();if(!s)return null;try{return await member(s)}catch(e){if(e.status!==401)throw e;const fresh=await session(s.access_token);return fresh?member(fresh):null}}
async function logout(){return lock(async()=>{const s=get();try{if(s)await request('/auth/v1/logout?scope=local',{method:'POST',token:s.access_token})}finally{set(null)}})}
root.ProdigoSession={storageKey,get,session,login,resume,logout};
})(globalThis);

