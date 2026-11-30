// Read-only client for the public museum site. Editing lives in prodigo-dashboard.
const config=Object.freeze({url:'https://wgtircsltokentekqgdq.supabase.co',key:'sb_publishable_IiOilYnrWkqTHhvZSLeU_w_F2WS54gi'});
async function readPublic(path){
 let response;
 try{response=await fetch(config.url+path,{method:'GET',cache:'no-store',signal:AbortSignal.timeout(25000),headers:{apikey:config.key}});}
 catch{throw Error('No se pudieron cargar las publicaciones.');}
 if(!response.ok)throw Error('Las publicaciones no están disponibles en este momento.');
 return response.json();
}
export async function listPublications({limit=0}={}){
 const all=[];let offset=0;
 do{const size=limit?Math.min(limit-all.length,200):200;const rows=await readPublic('/rest/v1/editorial_publications?select=*&order=published_at.desc,id.asc&limit='+size+'&offset='+offset);all.push(...rows);if(rows.length<size||(limit&&all.length>=limit))break;offset+=rows.length;}while(true);
 return all;
}
export async function getPublication(slug){
 const rows=await readPublic('/rest/v1/editorial_publications?slug=eq.'+encodeURIComponent(slug)+'&select=*&limit=1');return rows[0]||null;
}
