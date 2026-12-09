import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {publicItem,memberClient,relationEntries,photoURL} from '../js/catalog-data.js';
const html = await readFile(new URL('../colecciones/objeto.html',import.meta.url),'utf8');
const source = (await readFile(new URL('../js/catalog-object.js',import.meta.url),'utf8')).replace(/^import .*;\n/gm,'');
const publicRow = {code:'P000014',category:'Máquina de escribir',brand:'Underwood',model:'5',manufacture_date:'1916',type:'Standard',original_number:'136805/2',photo_count:38};
const uuid='00000000-0000-0000-0000-000000000014';
const member = {user_id:'member-1',display_name:'Fran'};
const token = {access_token:'test-token',user:{id:'member-1'}};
const tick = () => new Promise(resolve => setImmediate(resolve));
const fixtures = {
  inventory_items:[{...publicRow,notes:'Notas internas',destination:'museo',photo_path:'one/photo.jpg',extra_photos:Array.from({length:37},(_,i)=>'one/photo-'+i+'.jpg'),guided_details:{fields:{'Tipo':'Escritorio','Color':'Negro'}}},{code:'P001300',category:'Manual',photo_path:'manual/photo.jpg'},{code:'P001301',category:'Fotografía',photo_path:'context/photo.jpg',guided_details:{fields:{'Título':'Estudio del importador'}}}],
  machine_catalog_records:[{inventory_code:'P000014',payload:{manufacturer:'Underwood Typewriter Company',documents:[{targetId:'P001300',relation:'Pertenece al ejemplar',type:'Manual'}]}}],
  research_links:[{id:1,text_id:uuid,object_code:'P000014',relation:'Relacionado con',note:'Nota de vínculo'},{id:2,text_id:uuid,object_code:'P001301',relation:'Ilustra',note:'Objeto del mismo estudio'}],
  research_texts:[{id:uuid,code:'TX000014',title:'Historia de este ejemplar',body:'Texto de investigación\n\n<img src=x onerror=alert(1)>',sources:'Fuente documental',images:[]}]
};
function fakeFetch(calls, authorized = true) {
  return async (input,options) => {
    const url = new URL(input); calls.push({url,options});
    assert.equal(options.method,'GET'); assert.equal(options.body,undefined);
    assert.equal(options.headers.Authorization,'Bearer test-token');
    if (!authorized) return Response.json({}, {status:403});
    const table = url.pathname.split('/').at(-1);
    let rows = fixtures[table] || [];
    if (table==='machine_catalog_records' && url.searchParams.has('payload->documents')) rows=[];
    if (table==='inventory_items' && url.searchParams.has('code')) rows = rows.filter(r => url.searchParams.get('code').includes(r.code));
    if (table==='research_links') { const object = url.searchParams.get('object_code'); if (object?.startsWith('eq.')) rows = rows.filter(r => r.object_code === object.slice(3)); }
    if (table==='research_texts' && !url.searchParams.get('select').includes('body')) rows = rows.map(({id,code,title}) => ({id,code,title}));
    return Response.json(rows);
  };
}
async function interfaceScenario(authenticated=false,publicAvailable=true) {
  const dom=new JSDOM(html,{url:'https://frankhode.github.io/prodigo-site/colecciones/objeto.html?codigo=P000014',pretendToBeVisual:true});
  const w=dom.window; const doc=w.document;
  w.HTMLElement.prototype.scrollIntoView=function(){}; w.HTMLElement.prototype.scrollTo=function(){};
  for(const dialog of doc.querySelectorAll('dialog')) {dialog.showModal=()=>dialog.setAttribute('open','');dialog.close=()=>{dialog.removeAttribute('open');dialog.dispatchEvent(new w.Event('close'));};}
  const calls=[];
  const session={storageKey:'auth-key',get:()=>authenticated?token:null,resume:async()=>authenticated?member:null,session:async()=>authenticated?token:null,logout:async()=>{authenticated=false;},login:async()=>{authenticated=true;}};
  w.ProdigoSession=session;
  const client=memberClient(session,fakeFetch(calls));
  const values={...(await import('../js/catalog-search.js')),publicItem:async()=>publicAvailable?publicRow:null,memberClient:()=>client,itemTitle:i=>[i.brand,i.model].filter(Boolean).join(' ')||i.category||i.code,itemHref:c=>'objeto.html?codigo='+c,photoURL,photoCount:i=>i.photo_count||1,isCode:c=>/^P\d{6}$/.test(c),relationEntries,fieldGroups:(await import('../js/catalog-data.js')).fieldGroups};
  const blobUrls=new Set();const URLMock={createObjectURL:()=>{const s='blob:fake-'+Math.random();blobUrls.add(s);return s;},revokeObjectURL:s=>blobUrls.delete(s)};
  new Function(...Object.keys(values),'document','location','globalThis','window','navigator','URL',source)(...Object.values(values),doc,w.location,w,w,{clipboard:{writeText:async()=>{}}},URLMock);
  for(let i=0;i<10;i++)await tick();
  return {dom,w,doc,calls,session,blobUrls};
}
test('public item pagination stops at the matching code; photo indices preserve the cover',async()=>{
 const calls=[];const item=await publicItem('P000014',async(url,options)=>{calls.push({url,options});return Response.json({items:[publicRow],next:'P000250'});});
 assert.equal(item.code,'P000014');assert.equal(calls.length,1);assert.equal(calls[0].options.method,'GET');assert.equal(calls[0].options.headers,undefined);
 assert.equal(new URL(photoURL('P000014')).searchParams.get('imagen'),null);assert.equal(new URL(photoURL('P000014',38)).searchParams.get('imagen'),'38');
 await assert.rejects(()=>publicItem('../private'),/válido/);
 await assert.rejects(()=>publicItem('P000014',async()=>Response.json({items:[],next:'P000001'})),/Paginación/);
});
test('a visitor gets all 38 photos, gallery navigation and zoom without private requests',async()=>{
 const {dom,doc,calls}=await interfaceScenario();
 assert.equal(doc.querySelector('h1').textContent,'Underwood 5');assert.equal(doc.querySelectorAll('#thumbnails button').length,38);assert.equal(calls.length,0);
 assert.equal(doc.getElementById('member-area').hidden,true);assert.doesNotMatch(doc.body.textContent,/Notas internas|Historia de este ejemplar/);
 doc.getElementById('photo-next').click();assert.equal(doc.getElementById('photo-position').textContent,'Foto 2 de 38');
 doc.querySelectorAll('#thumbnails button')[37].click();assert.equal(doc.getElementById('photo-next').disabled,true);assert.match(doc.querySelector('#main-photo img').src,/imagen=38/);
 doc.getElementById('main-photo').click();assert.equal(doc.getElementById('lightbox').open,true);doc.getElementById('zoom-in').click();assert.equal(doc.getElementById('zoom-reset').textContent,'150%');
 doc.getElementById('lightbox-close').click();assert.equal(doc.getElementById('lightbox').open,false);
 doc.getElementById('gallery-toggle').click();assert.equal(doc.getElementById('gallery-toggle').getAttribute('aria-expanded'),'true');dom.window.close();
});
test('member documentation uses current inventory fields, reads texts safely and clears on logout',async()=>{
 const {dom,doc,calls}=await interfaceScenario(true);
 assert.equal(doc.getElementById('member-area').hidden,false);assert.equal(doc.querySelectorAll('#thumbnails button').length,38);assert.match(doc.getElementById('summary-fields').textContent,/Escritorio/);
 assert.match(doc.getElementById('member-content').textContent,/Underwood Typewriter Company/);assert.match(doc.getElementById('relaciones').textContent,/Pertenece al ejemplar/);
 const textLink=doc.querySelector('.research-link');assert.equal(textLink.tagName,'A');assert.match(textLink.href,/texto.html\?texto=TX000014/);assert.equal(textLink.textContent,'Historia de este ejemplar↗');assert.doesNotMatch(doc.getElementById('investigaciones').textContent,/Texto de investigación|Nota de vínculo/);
 assert.match(doc.getElementById('relaciones').textContent,/Vinculados a los mismos textos/);assert.ok(doc.querySelector('#relaciones a[href="objeto.html?codigo=P001301"]'));
 const color=[...doc.querySelectorAll('#summary-fields a')].find(a=>a.textContent==='Negro');assert.equal(new URL(color.href).hash,'#colecciones?color=Negro');
 doc.getElementById('account').click();await tick();assert.equal(doc.getElementById('member-area').hidden,true);assert.equal(doc.getElementById('member-content').textContent,'');assert.doesNotMatch(doc.getElementById('summary-fields').textContent,/Escritorio/);
 assert.ok(calls.length>=6);dom.window.close();
});
test('private client refuses anonymous, changed-account and permission-denied reads',async()=>{
 let active=null;let sends=0;const session={resume:async()=>member,session:async()=>active};const c=memberClient(session,async()=>{sends++;return Response.json({}, {status:403});});
 await assert.rejects(()=>c.dossier('P000014'),/Ingresá/);assert.equal(sends,0);await c.authorize();
 active={...token,user:{id:'other'}};await assert.rejects(()=>c.dossier('P000014'),/sesión cambió/);assert.equal(sends,0);
 active=token;await assert.rejects(()=>c.dossier('P000014'),/acceso/);assert.ok(sends>0);
 await assert.rejects(()=>c.researchPhoto('../../secret'),/inválida/);
});
test('incoming and outgoing relations retain explicit relationship types without duplicate cards',()=>{
 const documents=[{targetId:'P001300',relation:'Pertenece al ejemplar'}];
 const incoming=[{inventory_code:'P001300',payload:{documents:[{targetId:'P000014',relation:'Pertenece al ejemplar'}]}},{inventory_code:'P001301',payload:{documents:[{targetId:'P000014',relation:'No pertenece al ejemplar'}]}}];
 const result=relationEntries('P000014',{documents},incoming);assert.equal(result.length,2);assert.equal(result[1].code,'P001301');assert.equal(result[1].incoming,true);assert.equal(result[1].relation,'No pertenece al ejemplar');
});

test('a member-only related object removes its title, metadata and images on cross-tab logout',async()=>{
 const {dom,w,doc}=await interfaceScenario(true,false);
 assert.equal(doc.getElementById('object').hidden,false);assert.match(doc.getElementById('summary-fields').textContent,/Escritorio/);
 w.dispatchEvent(new w.StorageEvent('storage',{key:'auth-key',newValue:null}));
 assert.equal(doc.getElementById('object').hidden,true);assert.equal(doc.getElementById('summary-fields').textContent,'');assert.equal(doc.getElementById('object-title').textContent,'');assert.equal(doc.getElementById('thumbnails').children.length,0);assert.equal(doc.getElementById('main-photo').children.length,0);assert.equal(doc.getElementById('member-content').children.length,0);
 dom.window.close();
});
