import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import * as search from '../js/catalog-search.js';
import * as data from '../js/catalog-data.js';
import {createPrintedCatalog,buildBook,spreadFor,swipeIntent,printCaption} from '../js/catalog-print.js';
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
async function grid(hash,authorized=false,single=true) {
 const dom=windowFor(await readFile(new URL('index.html',root),'utf8'),'https://frankhode.github.io/prodigo-site/'+hash);const w=dom.window;const calls=[];
 w.matchMedia=query=>({matches:query.includes('prefers-reduced-motion')?true:single,addEventListener(){}});
 const session={storageKey:'auth',resume:async()=>authorized?{user_id:'one'}:null,get:()=>authorized?{user:{id:'one'}}:null};w.ProdigoSession=session;
 const api={authorize:async()=>session.resume(),searchIndex:async()=>{calls.push('internal');return internalRows;},inventoryPhoto:async()=>{throw Error('No photo');}};
 const source=(await readFile(new URL('js/museum-catalog.js',root),'utf8')).replace(/^import .*;\n/gm,'');
 const deps={...search,createPrintedCatalog,memberClient:()=>api};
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

test('printed chapters paginate every object exactly once and index the correct folios',()=>{
 const rows=Array.from({length:137},(_,i)=>({code:'P'+String(i+1).padStart(6,'0'),category:'Clase '+(i%19)}));
 const book=buildBook(rows);assert.equal(book.pages.filter(p=>p.kind==='index').length,2);
 const counts=book.pages.filter(p=>p.kind==='index').map(p=>p.entries.length);assert.ok(Math.max(...counts)-Math.min(...counts)<=1);
 assert.deepEqual(book.pages.filter(p=>p.kind==='pieces').flatMap(p=>p.items).map(i=>i.code).sort(),rows.map(i=>i.code).sort());
 for(const chapter of book.chapters)assert.equal(book.pages[chapter.page].title,chapter.title);
 for(const single of [true,false])for(let page=0;page<book.pages.length;page++)assert.ok(spreadFor(page,book.pages.length,single).includes(page));
 assert.deepEqual(spreadFor(-7,10,false),[0]);assert.deepEqual(spreadFor(1000,10,false),[9]);
});
test('printed catalogue opens from its URL, navigates through its index, preserves filters and opens a separate dossier',async()=>{
 const {dom,w,doc}=await grid('#colecciones?vista=impreso');
 assert.equal(doc.getElementById('catalog-print').hidden,false);assert.ok(doc.querySelector('.print-cover'));assert.equal(doc.querySelectorAll('#listing a').length,0);
 async function click(node){const changed=new Promise(resolve=>w.addEventListener('hashchange',resolve,{once:true}));node.click();await changed;await tick();await tick();}
 await click(doc.querySelector('.print-cover button'));assert.ok(doc.querySelector('.print-index-link'));
 await click(doc.querySelector('.print-index-link'));const link=doc.querySelector('.print-piece-link');assert.equal(link.target,'_blank');assert.equal(link.rel,'noopener');assert.match(link.href,/codigo=P000015/);
 const filter=doc.querySelector('#catalog-filters select');filter.value='Máquina de escribir';const changed=new Promise(resolve=>w.addEventListener('hashchange',resolve,{once:true}));filter.dispatchEvent(new w.Event('change'));await changed;await tick();
 assert.match(w.location.hash,/vista=impreso/);assert.match(w.location.hash,/pagina=0/);assert.ok(doc.querySelector('.print-cover'));
 await click(doc.getElementById('catalog-grid-view'));assert.equal(doc.getElementById('catalog-print').hidden,true);assert.equal(doc.querySelectorAll('#listing a').length,2);dom.window.close();
});
test('printed internal results are removed when the member signs out',async()=>{
 const {dom,w,doc}=await grid('#colecciones?color=Negro&vista=impreso&pagina=2',true);
 assert.ok(doc.querySelector('.print-piece-link'));w.dispatchEvent(new w.StorageEvent('storage',{key:'auth',newValue:null}));
 assert.equal(doc.querySelector('.print-piece-link'),null);assert.equal(doc.querySelector('.print-cover-photo'),null);assert.match(doc.getElementById('catalog-status').textContent,/Ingresá/);dom.window.close();
});

test('desktop printed spreads show two pages and index links encode their destination',async()=>{
 const {dom,doc}=await grid('#colecciones?vista=impreso&pagina=2',false,false);
 assert.equal(doc.querySelectorAll('.print-leaf').length,2);assert.ok(doc.querySelector('.print-index-link').href.includes('pagina=2'));
 assert.equal(doc.querySelector('.print-page-count').textContent,'1–2 / 2');dom.window.close();
});

test('swipes distinguish horizontal turns, vertical scrolling, short drags and quick deliberate flicks',()=>{
 assert.equal(swipeIntent(-130,5,360,450),1);assert.equal(swipeIntent(130,5,360,450),-1);
 assert.equal(swipeIntent(-80,150,360,200),0);assert.equal(swipeIntent(-25,0,360,20),0);
 assert.equal(swipeIntent(-40,0,360,55),1);assert.equal(swipeIntent(-40,0,360,500),0);
 assert.deepEqual(printCaption({category:'Postal',type:'Retrato',manufacture_date:'1910'}),{heading:'Retrato',details:['1910']});
});
function pointer(w,target,type,x,y=100,id=1){
 const event=new w.Event(type,{bubbles:true,cancelable:true});
 Object.assign(event,{clientX:x,clientY:y,pointerId:id,pointerType:'touch',isPrimary:true,button:0});target.dispatchEvent(event);return event;
}
test('finger swipes navigate both ways, keep normal taps, suppress a swipe click, and always offer the index',async()=>{
 const {dom,w,doc}=await grid('#colecciones?vista=impreso&pagina=2');const stage=doc.querySelector('.print-stage');
 stage.getBoundingClientRect=()=>({width:360});doc.querySelector('.print-spread').getBoundingClientRect=()=>({width:360});
 const link=doc.querySelector('.print-piece-link');const normalTap=new w.MouseEvent('click',{bubbles:true,cancelable:true});
 link.addEventListener('click',e=>e.preventDefault(),{once:true});link.dispatchEvent(normalTap);assert.equal(doc.querySelector('.is-turning'),null);
 const changed=new Promise(resolve=>w.addEventListener('hashchange',resolve,{once:true}));
 pointer(w,link,'pointerdown',60);pointer(w,stage,'pointermove',210);pointer(w,stage,'pointerup',210);await changed;await tick();
 assert.match(w.location.hash,/pagina=1/);assert.ok(doc.querySelector('.print-index-home'));
 const accidental=new w.MouseEvent('click',{bubbles:true,cancelable:true});stage.dispatchEvent(accidental);assert.equal(accidental.defaultPrevented,true);
 const forward=new Promise(resolve=>w.addEventListener('hashchange',resolve,{once:true}));
 pointer(w,stage,'pointerdown',270);pointer(w,stage,'pointermove',80);pointer(w,stage,'pointerup',80);await forward;await tick();assert.match(w.location.hash,/pagina=2/);
 const before=w.location.hash;pointer(w,stage,'pointerdown',230,100);pointer(w,stage,'pointermove',220,220);pointer(w,stage,'pointerup',210,270);await tick();assert.equal(w.location.hash,before);
 pointer(w,stage,'pointerdown',240);pointer(w,stage,'pointermove',70);pointer(w,stage,'pointercancel',70);await tick();assert.equal(w.location.hash,before);
 pointer(w,stage,'pointerdown',260);pointer(w,stage,'pointermove',50);pointer(w,stage,'pointerup',50);await tick();assert.equal(w.location.hash,before); // Last page.
 const indexChange=new Promise(resolve=>w.addEventListener('hashchange',resolve,{once:true}));doc.querySelector('.print-index-home').click();await indexChange;await tick();assert.match(w.location.hash,/pagina=1/);dom.window.close();
});
test('an animated sheet follows a drag, settles back on cancellation and is removed immediately on logout',async()=>{
 const dom=windowFor('<div id="book"></div>','https://frankhode.github.io/prodigo-site/');const w=dom.window;
 w.matchMedia=query=>({matches:query.includes('max-width'),addEventListener(){}});
 const host=w.document.getElementById('book'),navigated=[];
 const printed=createPrintedCatalog({host,showPhoto:(container,item)=>{container.textContent=item.code;},navigate:(page)=>navigated.push(page)});
 printed.update(internalRows,{page:1,ink:'trama'});
 const stage=host.querySelector('.print-stage'),spread=host.querySelector('.print-spread');spread.getBoundingClientRect=()=>({width:360,height:650});
 pointer(w,stage,'pointerdown',300);pointer(w,stage,'pointermove',170);
 assert.ok(host.querySelector('.print-turn-sheet'));assert.match(host.querySelector('.print-turn-sheet').style.transform,/rotateY/);
 assert.equal(host.querySelector('.print-turn-sheet').getAttribute('aria-hidden'),'true');
 pointer(w,stage,'pointercancel',170);printed.clear();
 assert.equal(host.querySelector('.print-turn-sheet'),null);assert.equal(host.querySelector('.print-turn-underlay'),null);assert.equal(host.querySelector('.print-spread').textContent,'');assert.deepEqual(navigated,[]);
 printed.update(internalRows,{page:1,ink:'trama'});pointer(w,stage,'pointerdown',300);pointer(w,stage,'pointermove',120);pointer(w,stage,'pointerup',120);
 await new Promise(resolve=>w.setTimeout(resolve,300));assert.deepEqual(navigated,[2]);assert.equal(host.querySelector('.print-turn-sheet'),null);dom.window.close();
});
