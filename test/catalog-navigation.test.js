import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import * as search from '../js/catalog-search.js';
import * as data from '../js/catalog-data.js';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const root=new URL('../',import.meta.url);
const publicRows=[{code:'P000014',category:'Máquina de escribir',brand:'Underwood',model:'5',manufacture_date:'1916'},{code:'P000015',category:'Máquina de escribir',brand:'Olivetti',model:'Lettera',manufacture_date:'1960'}];
const internalRows=publicRows.map((r,i)=>({...r,internal:true,guided_details:{fields:{Color:i?'Verde':'Negro','País':'Estados Unidos'}},catalog:{manufacturer:i?'Olivetti':'Underwood Typewriter Company'}}));
function windowFor(html,url) {
 const dom=new JSDOM(html,{url,pretendToBeVisual:true});const w=dom.window;
 w.HTMLElement.prototype.scrollIntoView=function(){};w.HTMLElement.prototype.scrollTo=function(){};
 for(const d of w.document.querySelectorAll('dialog')) {d.showModal=()=>d.setAttribute('open','');d.close=()=>{d.removeAttribute('open');d.dispatchEvent(new w.Event('close'));};}
 return dom;
}
async function grid(hash,authorized=false) {
 const dom=windowFor(await readFile(new URL('index.html',root),'utf8'),'https://frankhode.github.io/prodigo-site/'+hash);const w=dom.window;const calls=[];
 const session={storageKey:'auth',resume:async()=>authorized?{user_id:'one'}:null,get:()=>authorized?{user:{id:'one'}}:null};w.ProdigoSession=session;
 const api={authorize:async()=>session.resume(),searchIndex:async()=>{calls.push('internal');return internalRows;},inventoryPhoto:async()=>{throw Error('No photo');}};
 const source=(await readFile(new URL('js/museum-catalog.js',root),'utf8')).replace(/^import .*;\n/gm,'');
 const deps={...search,memberClient:()=>api};
 new Function(...Object.keys(deps),'document','window','globalThis','location','Option','fetch',source)(...Object.values(deps),w.document,w,w,w.location,w.Option,async()=>Response.json({items:publicRows,next:null}));
 for(let i=0;i<10;i++)await tick();return {dom,w,doc:w.document,calls};
}
test('facet URLs preserve punctuation and accents, use exact field matches and accept old category links',()=>{
 const value='Bixio & Castiglioni + Cía.';const href=search.searchHref('brand',value);const selection=search.parseSelection(href.slice(href.indexOf('#')));
 assert.deepEqual(selection,{brand:value});assert.equal(search.matchesSelection({brand:' BIXIO & CASTIGLIONI + CIA. '},selection),true);
 assert.equal(search.matchesSelection({brand:'Bixio'},selection),false);assert.deepEqual(search.parseSelection('#colecciones?tipo=Máquinas+de+escribir'),{category:'Máquina de escribir'});
 assert.equal(search.searchHref('catalog.notes','Prosa larga'), '');assert.equal(search.isPrivateField('color'),true);assert.equal(search.isPrivateField('brand'),false);
 assert.equal(search.fieldValue(internalRows[0],'color'),'Negro');assert.equal(search.fieldValue(internalRows[0],'catalog.manufacturer'),'Underwood Typewriter Company');
});
test('a brand link opens a filtered public grid, and removing its chip restores all results',async()=>{
 const {dom,w,doc}=await grid('#colecciones?brand=Underwood');assert.equal(doc.querySelectorAll('#listing a').length,1);assert.match(doc.querySelector('#listing a').href,/codigo=P000014/);assert.match(doc.getElementById('catalog-status').textContent,/1 pieza/);
 const navigated=new Promise(resolve=>w.addEventListener('hashchange',resolve,{once:true}));doc.querySelector('#catalog-active-filters button').click();await navigated;await tick();await tick();assert.equal(doc.querySelectorAll('#listing a').length,2);dom.window.close();
});
test('color searches require membership and filter the private index when authorized',async()=>{
 const guest=await grid('#colecciones?color=Negro');assert.equal(guest.doc.querySelectorAll('#listing a').length,0);assert.match(guest.doc.getElementById('catalog-status').textContent,/Ingresá/);assert.equal(guest.calls.length,0);guest.dom.window.close();
 const member=await grid('#colecciones?color=Negro',true);assert.equal(member.calls.length,1);assert.equal(member.doc.querySelectorAll('#listing a').length,1);assert.match(member.doc.querySelector('#listing a').href,/P000014/);assert.equal(member.doc.getElementById('catalog-scope').textContent,'Consulta interna');
 member.w.dispatchEvent(new member.w.StorageEvent('storage',{key:'auth',newValue:null}));assert.equal(member.doc.querySelectorAll('#listing a').length,0);assert.match(member.doc.getElementById('catalog-status').textContent,/Ingresá/);member.dom.window.close();
});
test('catalogue attributes and arbitrary guided fields use their corresponding values in a search',async()=>{
 const {dom,doc}=await grid('#colecciones?catalog.manufacturer=Underwood+Typewriter+Company',true);assert.equal(doc.querySelectorAll('#listing a').length,1);dom.window.close();
 assert.equal(search.matchesSelection(internalRows[0],{'guided.Color':'Negro'}),true);assert.equal(search.matchesSelection(internalRows[1],{'guided.Color':'Negro'}),false);
});
test('objects sharing a text are contextual relations and never duplicate a direct relationship',()=>{
 const text={id:'txt',code:'TX000001',title:'Estudio'};
 const links=[{text_id:'txt',object_code:'P000014'},{text_id:'txt',object_code:'P000015'},{text_id:'txt',object_code:'P000015'}];
 const entries=data.relationEntries('P000014',{},[],links,[text]);assert.equal(entries.length,1);assert.equal(entries[0].contextual,true);assert.equal(entries[0].via.length,1);
 const direct=data.relationEntries('P000014',{documents:[{targetId:'P000015',relation:'Pertenece al ejemplar'}]},[],links,[text]);assert.equal(direct.length,1);assert.equal(direct[0].contextual,undefined);
});
async function reader(authorized) {
 const dom=windowFor(await readFile(new URL('colecciones/texto.html',root),'utf8'),'https://frankhode.github.io/prodigo-site/colecciones/texto.html?texto=TX000014&objeto=P000014');const w=dom.window;const calls=[];
 const session={storageKey:'auth',get:()=>authorized?{user:{id:'one'}}:null,logout:async()=>{authorized=false;},login:async()=>{authorized=true;}};w.ProdigoSession=session;
 const api={authorize:async()=>authorized?{user_id:'one',display_name:'Fran'}:null,text:async id=>{calls.push(id);return {text:{code:'TX000014',title:'Investigación del ejemplar',body:'Texto completo\n<img src=x onerror=alert(1)>',sources:'https://example.org/fuente',images:[]},related:[publicRows[0]],links:[{object_code:'P000014',relation:'Documenta'}]};}};
 const source=(await readFile(new URL('js/catalog-text.js',root),'utf8')).replace(/^import .*;\n/gm,'');const deps={...data,...search,memberClient:()=>api};
 new Function(...Object.keys(deps),'document','window','globalThis','location','URL',source)(...Object.values(deps),w.document,w,w,w.location,URL);
 for(let i=0;i<8;i++)await tick();return {dom,doc:w.document,w,calls};
}
test('the full text has a stable reading page, linked objects and safely rendered content',async()=>{
 const {dom,doc,calls}=await reader(true);assert.deepEqual(calls,['TX000014']);assert.equal(doc.querySelector('h1').textContent,'Investigación del ejemplar');assert.match(doc.querySelector('.reader-body').textContent,/Texto completo/);assert.equal(doc.querySelector('.reader-body img'),null);assert.ok(doc.querySelector('.reader-sources a[href="https://example.org/fuente"]'));assert.ok(doc.querySelector('#text-objects a[href="objeto.html?codigo=P000014"]'));
 doc.getElementById('account').click();await tick();assert.equal(doc.getElementById('text-content').textContent,'');assert.equal(doc.getElementById('text-objects').textContent,'');assert.match(doc.getElementById('page-status').textContent,/Ingresá/);dom.window.close();
});
test('anonymous readers make no research request and see the login entry point',async()=>{
 const {dom,doc,calls}=await reader(false);assert.equal(calls.length,0);assert.equal(doc.getElementById('text-content').hidden,true);assert.match(doc.getElementById('page-status').textContent,/Ingresá/);assert.equal(doc.getElementById('account').textContent,'Acceso del equipo');dom.window.close();
});
test('dossier requests only text titles; the full body is fetched from its reading page',async()=>{
 const uuid='00000000-0000-0000-0000-000000000014';const calls=[];const session={resume:async()=>({user_id:'one'}),session:async()=>({access_token:'token',user:{id:'one'}})};
 const api=data.memberClient(session,async(input,options)=>{
  const url=new URL(input);calls.push({url,options});assert.equal(options.method,'GET');assert.equal(options.headers.Authorization,'Bearer token');
  const table=url.pathname.split('/').at(-1);
  if(table==='research_links')return Response.json([{id:1,text_id:uuid,object_code:'P000014'},{id:2,text_id:uuid,object_code:'P000015'}]);
  if(table==='research_texts')return Response.json([{id:uuid,code:'TX000014',title:'Texto'}]);
  if(table==='inventory_items')return Response.json(publicRows);
  return Response.json([]);
 });
 await api.authorize();await api.dossier('P000014');
 assert.ok(calls.some(c=>c.url.pathname.endsWith('research_links')&&c.url.searchParams.has('text_id')));
 for(const {url}of calls.filter(c=>c.url.pathname.endsWith('research_texts')))assert.equal(url.searchParams.get('select'),'id,code,title');
 calls.length=0;await api.text('TX000014');assert.ok(calls.some(c=>c.url.pathname.endsWith('research_texts')&&c.url.searchParams.get('select').includes('body')));
 calls.length=0;await api.searchIndex();assert.ok(calls.some(c=>c.url.pathname.endsWith('machine_catalog_records')&&c.url.searchParams.get('select').includes('manufacturer:payload->>manufacturer')));assert.ok(!calls.some(c=>c.url.pathname.endsWith('research_texts')));
});
