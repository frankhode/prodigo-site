export const config = Object.freeze({
  url:'https://wgtircsltokentekqgdq.supabase.co',
  key:'sb_publishable_IiOilYnrWkqTHhvZSLeU_w_F2WS54gi',
  loginFunction:'super-responder'
});
const sessionKey = 'prodigo-editorial-session-v1';
let session = null, refreshing = null;
try { session = JSON.parse(sessionStorage.getItem(sessionKey)); } catch { /* Storage may be disabled. */ }
function remember(value) {
  session = value;
  try { if(value)sessionStorage.setItem(sessionKey,JSON.stringify(value));else sessionStorage.removeItem(sessionKey); } catch { /* In-memory session remains usable. */ }
}
async function raw(path,{method='GET',body,token,headers={},...options}={}) {
  let response;
  try { response = await fetch(config.url+path,{method,cache:'no-store',signal:AbortSignal.timeout(25000),headers:{apikey:config.key,...(token?{Authorization:`Bearer ${token}`} : {}),...(body && !(body instanceof Blob)?{'Content-Type':'application/json'}:{}),...headers},...(body?{body:body instanceof Blob?body:JSON.stringify(body)}:{}),...options}); }
  catch { throw Error('No se pudo conectar. Revisá tu conexión y volvé a intentar; tus cambios siguen en pantalla.'); }
  const result = await response.json().catch(()=>null);
  if (!response.ok) {
    let message = result?.message || result?.msg || result?.error_description || 'No se pudo completar la operación.';
    if (['PGRST205','PGRST202','42P01','42883'].includes(result?.code)) message = 'Falta activar las tablas del estudio editorial en Supabase. Ejecutá la migración editorial del repositorio.';
    if (result?.code==='23505') message = 'Ese nombre de enlace ya pertenece a otra publicación.';
    const error = Error(message); error.status=response.status; error.code=result?.code; throw error;
  }
  return result;
}
async function refresh() {
  if (!session?.refresh_token) throw Error('Ingresá para guardar la publicación.');
  if (!refreshing) refreshing = raw('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:session.refresh_token}}).then(value=>{remember({...value,expires_at:Math.floor(Date.now()/1000)+value.expires_in});return session;}).catch(error=>{if(error.status===400||error.status===401)remember(null);throw error;}).finally(()=>refreshing=null);
  return refreshing;
}
async function authorized(path,options={}) {
  if (!session) throw Error('Ingresá para continuar.');
  if (!session.expires_at || session.expires_at<Date.now()/1000+60)await refresh();
  try { return await raw(path,{...options,token:session.access_token}); }
  catch(error) { if(error.status!==401)throw error;await refresh();return raw(path,{...options,token:session.access_token}); }
}
export const api = {
  get signedIn(){return !!session},
  async login(username,password) {
    let value;
    if(username.includes('@'))value=await raw('/auth/v1/token?grant_type=password',{method:'POST',body:{email:username.trim(),password}});
    else value=await raw(`/functions/v1/${config.loginFunction}`,{method:'POST',body:{username:username.trim(),password}});
    remember(value);
    try { if(!value.expires_at)await refresh();return await this.member(); } catch(error){remember(null);throw error;}
  },
  async member(){
    const member = await authorized('/rest/v1/inventory_members?select=user_id,display_name&limit=1');
    if (!member?.length)throw Error('Tu cuenta no tiene acceso al estudio de Pródigo.');
    return member[0];
  },
  async logout(){try{await authorized('/auth/v1/logout?scope=local',{method:'POST'});}finally{remember(null);}},
  async list(){
    const all=[];let offset=0;
    do { const rows=await authorized(`/rest/v1/editorial_posts?select=*&order=updated_at.desc,id.asc&limit=200&offset=${offset}`);all.push(...rows);if(rows.length<200)break;offset+=rows.length; }while(true);
    return all;
  },
  async get(id){const rows=await authorized(`/rest/v1/editorial_posts?id=eq.${encodeURIComponent(id)}&select=*`);if(!rows.length)throw Error('La publicación fue borrada.');return rows[0];},
  async save(row,document,action='save') {return authorized('/rest/v1/rpc/save_editorial_post',{method:'POST',body:{p_id:row.id,p_revision:row.revision,p_document:document,p_action:action}});},
  async upload(blob) {
    const path = `${session.user.id}/${crypto.randomUUID()}.webp`;
    await authorized(`/storage/v1/object/editorial-media/${path}`,{method:'POST',body:blob,headers:{'Content-Type':'image/webp','Cache-Control':'31536000'}});
    return `${config.url}/storage/v1/object/public/editorial-media/${path}`;
  }
};
export async function listPublications({limit=0}={}) {
  const all=[];let offset=0;
  do {const size=limit?Math.min(limit-all.length,200):200;const rows=await raw(`/rest/v1/editorial_publications?select=*&order=published_at.desc,id.asc&limit=${size}&offset=${offset}`);all.push(...rows);if(rows.length<size||(limit&&all.length>=limit))break;offset+=rows.length;}while(true);
  return all;
}
export async function getPublication(slug) {
  const rows=await raw(`/rest/v1/editorial_publications?slug=eq.${encodeURIComponent(slug)}&select=*&limit=1`);return rows[0]||null;
}
