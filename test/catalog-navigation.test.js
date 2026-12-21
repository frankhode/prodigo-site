import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import * as search from '../js/catalog-search.js';
import * as data from '../js/catalog-data.js';
import {canPreviewCatalog} from '../js/catalog-preview.js';
import * as collectionsLogic from '../js/catalog-collections.js';
import * as collectionsView from '../js/collections-view.js';
import {createPrintedCatalog,buildBook,spreadFor,swipeIntent,printCaption,dateGroup,fitBook,gridDimensions,dateRange,piecesPerPage,pageCurve,A4} from '../js/catalog-print.js';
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
const realConfig=JSON.parse(await readFile(new URL('data/colecciones.json',root),'utf8'));
async function grid(hash,authorized=false,single=true,{rows=publicRows,config=realConfig,internal=internalRows,catalogStatus=0,configHold=null}={}) {
 const dom=windowFor(await readFile(new URL('index.html',root),'utf8'),'https://frankhode.github.io/prodigo-site/'+hash);const w=dom.window;const calls=[];
 w.matchMedia=query=>({matches:query.includes('prefers-reduced-motion')?true:single,addEventListener(){}});
 const account=authorized==='fran'?'17870e18-1350-4a2f-977d-eefb9f483261':'one';
 const session={storageKey:'auth',resume:async()=>authorized?{user_id:account,display_name:'Fran'}:null,get:()=>authorized?{user:{id:account}}:null};w.ProdigoSession=session;
 const api={authorize:async()=>session.resume(),searchIndex:async()=>{calls.push('internal');return internal;},inventoryPhoto:async()=>{throw Error('No photo');}};
 const source=(await readFile(new URL('js/museum-catalog.js',root),'utf8')).replace(/^import .*;\n/gm,'');
 const deps={...search,...collectionsLogic,...collectionsView,canPreviewCatalog,loadPrintedCatalog:async()=>{calls.push('print-module');return {createPrintedCatalog};},memberClient:()=>api};
 new Function(...Object.keys(deps),'document','window','globalThis','location','Option','fetch',source)(...Object.values(deps),w.document,w,w,w.location,w.Option,async url=>String(url).includes('colecciones.json')?(await configHold,config?Response.json(config):new Response('',{status:500})):catalogStatus?new Response('',{status:catalogStatus}):Response.json({items:rows,next:null}));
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


async function clickRoute(w,node) {
 const changed=new Promise(resolve=>w.addEventListener('hashchange',resolve,{once:true}));node.click();await changed;await tick();await tick();
}
function linkWith(doc,text){return [...doc.querySelectorAll('a.print-index-link')].find(link=>link.textContent.includes(text));}
test('printed access belongs only to the validated Fran account, including direct links',async()=>{
 assert.equal(canPreviewCatalog({user_id:'one',display_name:'Fran',username:'franProdigo'}),false);
 for(const account of [false,true]){
  const {dom,doc,calls}=await grid('#colecciones?vista=impreso&material=maquinas',account);assert.equal(calls.includes('print-module'),false);
  assert.equal(doc.getElementById('catalog-view-toggle').hidden,true);assert.equal(doc.getElementById('catalog-print').hidden,true);
  assert.equal(doc.querySelector('.print-cover'),null);assert.equal(doc.querySelectorAll('#listing a').length,2);dom.window.close();
 }
 const {dom,doc}=await grid('#colecciones?ver=todo','fran');assert.equal(doc.getElementById('catalog-view-toggle').hidden,false);dom.window.close();
});
test('material names are plural, calculators are combined, and only machines are available',()=>{
 const book=buildBook([...publicRows,{code:'P000100',category:'Fotografía'},{code:'P000101',category:'Calculadora'},{code:'P000102',category:'Calculadora o sumadora'}]);
 assert.equal(book.pages[0].kind,'cover');const entries=book.pages.filter(p=>p.kind==='index').flatMap(p=>p.entries);
 assert.equal(entries.find(e=>e.title==='Calculadoras').rows.length,2);assert.equal(entries.find(e=>e.title==='Fotografías').disabled,true);
 assert.ok(entries.find(e=>e.title==='Máquinas de escribir').page>1);
 assert.deepEqual(book.pages.filter(p=>p.kind==='pieces').flatMap(p=>p.items.map(row=>row.code)).sort(),publicRows.map(row=>row.code).sort());
});
test('the entire collection has one deterministic page sequence and correct absolute index references',()=>{
 const rows=Array.from({length:583},(_,i)=>({code:'P'+String(i+1).padStart(6,'0'),category:'Máquina de escribir',brand:i%37?'Marca '+(i%37):'',model:i%3?'Modelo '+(i%3):'',manufacture_date:i%4?'19'+String(30+i%10):''}));
 const book=buildBook(rows),pieces=book.pages.filter(p=>p.kind==='pieces');
 assert.deepEqual(pieces.flatMap(p=>p.items.map(i=>i.code)).sort(),rows.map(i=>i.code).sort());
 assert.ok(pieces.every(p=>p.items.length<=piecesPerPage));
 for(const [number,page]of book.pages.entries()){
  if(page.kind==='index')for(const entry of page.entries){
   assert.ok(entry.page>number||page.title==='Índice general');assert.ok(entry.endPage>=entry.page);
   const target=book.pages[entry.page];assert.ok(target);
   const found=book.pages.slice(entry.page,entry.endPage+1).flatMap(p=>p.items||[]).map(row=>row.code);
   assert.ok(entry.rows.every(row=>found.includes(row.code)));
  }
 }
 assert.deepEqual(buildBook(rows,{material:'maquinas',brand:'inventada'}).pages,book.pages);
 assert.equal(book.pages.some(p=>p.subtitle==='Índice de años'),false);
});
test('model entries combine all specimen dates and keep unknown, approximate and uncertain dates',()=>{
 const dates=['1963','1980','ca. 1970',''];const rows=dates.map((manufacture_date,i)=>({...publicRows[1],model:'Lettera 32',manufacture_date,code:'P'+i}));
 const book=buildBook(rows),entry=book.pages.flatMap(p=>p.entries||[]).find(e=>e.key==='lettera 32');
 assert.equal(entry.title,'Olivetti Lettera 32, ca. 1963–1980');assert.equal(entry.rows.length,4);
 assert.equal(book.resolvePage({material:'maquinas',brand:'olivetti',model:'lettera 32',year:'1963'}),entry.page);
 assert.equal(dateRange([{manufacture_date:'1938-39'},{manufacture_date:'1942?'}]),'1938–1942 ?');
 assert.equal(dateRange([{}]),'');assert.equal(dateRange([{manufacture_date:'ca. 1930'}]),'ca. 1930');
 assert.equal(dateGroup('17/12/1935'),'1935');assert.equal(dateGroup('1935?'),'1935?');
});
test('Fran follows numbered indices to model and date ranges, then turns through the same complete book',async()=>{
 const {dom,w,doc}=await grid('#colecciones?vista=impreso&tinta=trama','fran');
 assert.ok(doc.querySelector('.print-cover'));assert.equal(doc.getElementById('catalog-print').dataset.ink,'color');
 assert.equal(doc.querySelector('.print-ink option[value="trama"]'),null);
 const total=buildBook(internalRows).pages.length-1;
 await clickRoute(w,doc.querySelector('.print-cover button'));await clickRoute(w,linkWith(doc,'Máquinas de escribir'));
 assert.match(doc.querySelector('.print-index-eyebrow').textContent,/marcas/);await clickRoute(w,linkWith(doc,'Olivetti'));
 assert.match(doc.querySelector('.print-index-eyebrow').textContent,/Modelos y fechas/);
 const model=linkWith(doc,'Olivetti Lettera, 1960'),target=Number(new URL(model.href).hash.split('pagina=')[1].split('&')[0]);
 assert.equal(model.querySelector('.print-index-number').textContent,String(target));await clickRoute(w,model);
 const link=doc.querySelector('.print-machine-grid .print-piece-link');assert.equal(link.target,'_blank');assert.match(link.href,/P000015/);
 assert.match(doc.querySelector('.print-page-status').textContent,new RegExp(`${target} / ${total}`));
 const nextPage=new Promise(resolve=>w.addEventListener('hashchange',resolve,{once:true}));
 doc.querySelector('.print-stage').dispatchEvent(new w.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));await nextPage;await tick();
 assert.match(doc.querySelector('.print-page-status').textContent,new RegExp(`${target+1} / ${total}`));
 await clickRoute(w,doc.querySelector('.print-bookmark[title="Índice general"]'));assert.ok(linkWith(doc,'Máquinas de escribir'));
 await clickRoute(w,doc.getElementById('catalog-grid-view'));assert.equal(doc.getElementById('catalog-print').hidden,true);assert.equal(doc.querySelectorAll('#listing a').length,2);dom.window.close();
});
test('deep machine links reopen their branch, and logout removes the prototype and private results',async()=>{
 const {dom,w,doc}=await grid('#colecciones?vista=impreso&material=maquinas&marca=underwood&modelo=5&anio=1916','fran');
 assert.ok(doc.querySelector('.print-piece-link'));assert.match(doc.querySelector('.print-section-title').textContent,/Underwood/);
 w.dispatchEvent(new w.StorageEvent('storage',{key:'auth',newValue:null}));
 assert.equal(doc.querySelector('.print-piece-link'),null);assert.equal(doc.getElementById('catalog-print').hidden,true);assert.equal(doc.getElementById('catalog-view-toggle').hidden,true);assert.equal(doc.querySelectorAll('#listing a').length,2);dom.window.close();
});
test('printed spreads support a cover and continuous recto-verso page numbering',()=>{
 assert.deepEqual(spreadFor(0,10,false),[0]);assert.deepEqual(spreadFor(2,10,false),[1,2]);
 assert.deepEqual(spreadFor(0,10,false,false),[0,1]);assert.deepEqual(spreadFor(3,10,false,false),[2,3]);
 assert.deepEqual(spreadFor(1000,10,false),[9]);assert.deepEqual(spreadFor(-10,10,false),[0]);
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
test('finger swipes turn root pages without interfering with vertical scrolling or cancellation',async()=>{
 const {dom,w,doc}=await grid('#colecciones?vista=impreso&pagina=1','fran');const stage=doc.querySelector('.print-stage');
 doc.querySelector('.print-spread').getBoundingClientRect=()=>({width:360});
 const changed=new Promise(resolve=>w.addEventListener('hashchange',resolve,{once:true}));
 pointer(w,stage,'pointerdown',60);pointer(w,stage,'pointermove',210);pointer(w,stage,'pointerup',210);await changed;await tick();assert.match(w.location.hash,/pagina=0/);
 const accidental=new w.MouseEvent('click',{bubbles:true,cancelable:true});stage.dispatchEvent(accidental);assert.equal(accidental.defaultPrevented,true);
 const forward=new Promise(resolve=>w.addEventListener('hashchange',resolve,{once:true}));
 pointer(w,stage,'pointerdown',270);pointer(w,stage,'pointermove',80);pointer(w,stage,'pointerup',80);await forward;await tick();assert.match(w.location.hash,/pagina=1/);
 const before=w.location.hash;pointer(w,stage,'pointerdown',230,100);pointer(w,stage,'pointermove',220,220);pointer(w,stage,'pointerup',210,270);await tick();assert.equal(w.location.hash,before);
 pointer(w,stage,'pointerdown',60);pointer(w,stage,'pointermove',240);pointer(w,stage,'pointercancel',240);await tick();assert.equal(w.location.hash,before);dom.window.close();
});
test('animated sheets survive implicit touch capture transfer and cancel when the private view is cleared',async()=>{
 const dom=windowFor('<div id="book"></div>','https://frankhode.github.io/prodigo-site/');const w=dom.window;
 w.matchMedia=query=>({matches:query.includes('max-width'),addEventListener(){}});
 const host=w.document.getElementById('book'),navigated=[];
 const printed=createPrintedCatalog({host,showPhoto:(container,item)=>{container.textContent=item.code;},navigate:(page)=>navigated.push(page)});
 printed.update(internalRows,{page:0,ink:'color'});
 const stage=host.querySelector('.print-stage'),spread=host.querySelector('.print-spread');spread.getBoundingClientRect=()=>({width:360,height:650});
 pointer(w,stage,'pointerdown',300);pointer(w,stage,'pointermove',170);
 await new Promise(resolve=>w.requestAnimationFrame(resolve));
 assert.ok(host.querySelector('.print-turn-sheet:not(.print-turn-prepared)'));
 const strips=[...host.querySelectorAll('.print-turn-sheet:not(.print-turn-prepared) .print-curl-strip')];assert.equal(strips.length,20);
 assert.ok(new Set(strips.map(strip=>strip.style.transform.match(/rotateY\((.*?)deg/)[1])).size>1);
 assert.equal(host.querySelector('.print-turn-sheet').style.transform,'');
 assert.equal(host.querySelector('.print-turn-sheet').getAttribute('aria-hidden'),'true');pointer(w,stage,'pointercancel',170);printed.clear();
 assert.equal(host.querySelector('.print-turn-sheet'),null);assert.equal(host.querySelector('.print-turn-underlay'),null);assert.equal(host.querySelector('.print-turn-shadow'),null);assert.equal(host.querySelector('.print-spread').textContent,'');assert.deepEqual(navigated,[]);
 printed.update(internalRows,{page:0,ink:'color'});
 const photo=host.querySelector('.print-cover-photo');
 // Touch pointers implicitly belong to the element pressed. Its capture-loss event bubbles
 // when the sheet takes over the horizontal drag; that is not a cancelled gesture.
 stage.setPointerCapture=()=>pointer(w,photo,'lostpointercapture',170);
 stage.hasPointerCapture=()=>true;
 stage.releasePointerCapture=()=>pointer(w,stage,'lostpointercapture',120);
 pointer(w,photo,'pointerdown',300);pointer(w,stage,'pointermove',120);pointer(w,stage,'pointerup',120);
 await new Promise(resolve=>w.setTimeout(resolve,300));assert.deepEqual(navigated,[1]);dom.window.close();
});

test('A4 sheets fit portrait and landscape viewports without cropping or changing their ratio',()=>{
 for(const [width,height] of [[240,540],[260,260],[1040,690],[1700,920]])for(const leaves of [1,2]){
  const fit=fitBook(width,height,leaves);assert.ok(fit.width<=width+.001);assert.ok(fit.height<=height+.001);
  assert.ok(Math.abs(fit.width/leaves/fit.height-210/297)<1e-10);
 }
 assert.equal(A4.width/A4.height,210/297);
});
test('large model groups use compact six-object sheets and index their full page range',()=>{
 for(const count of [1,4,12,39,100]){
  const rows=Array.from({length:count},(_,i)=>({...publicRows[0],code:'P'+String(i+1).padStart(6,'0')}));
  const book=buildBook(rows),sheets=book.pages.filter(page=>page.kind==='pieces');
  assert.equal(sheets.length,Math.ceil(count/piecesPerPage));assert.equal(sheets.flatMap(p=>p.items).length,count);
  const entry=book.pages.flatMap(p=>p.entries||[]).find(e=>e.key==='5');
  assert.equal(entry.endPage-entry.page+1,sheets.length);
  for(const sheet of sheets){const layout=gridDimensions(sheet.items.length);assert.ok(layout.columns*layout.rows>=sheet.items.length);assert.equal(layout.font,31);}
 }
});
test('the fullscreen reader adds ancestor tabs and restores the website on close and on logout',async()=>{
 const {dom,w,doc}=await grid('#colecciones?vista=impreso&material=maquinas&marca=underwood&modelo=5&anio=1916','fran');
 assert.equal(doc.documentElement.classList.contains('catalog-reader-open'),true);
 assert.equal(doc.getElementById('catalog-print').getAttribute('role'),'dialog');
 assert.equal(doc.querySelector('.site-header').inert,true);
 assert.deepEqual([...doc.querySelectorAll('.print-bookmark')].map(b=>b.textContent),['Tapa','Índice general','Marcas','Modelos']);
 await clickRoute(w,doc.querySelector('.print-bookmark[title="Underwood"]'));
 assert.match(doc.querySelector('.print-index-eyebrow').textContent,/Modelos/);
 await clickRoute(w,doc.querySelector('.print-close'));
 assert.equal(doc.documentElement.classList.contains('catalog-reader-open'),false);assert.equal(doc.querySelector('.site-header').inert,false);
 assert.equal(doc.getElementById('catalog-print').hidden,true);assert.equal(doc.querySelectorAll('#listing a').length,2);
 dom.window.close();
});

test('portrait mobile sheets fill the reading area with uniform text scaling; desktop spreads retain A4',()=>{
 for(const [width,height] of [[336,548],[370,690],[390,800]]){
  const fit=fitBook(width,height,1,true);assert.equal(fit.adaptive,true);assert.equal(fit.width,width);assert.equal(fit.height,height);
  assert.ok(Math.abs(A4.width*fit.scale-width)<1e-8);assert.ok(Math.abs(fit.pageHeight*fit.scale-height)<1e-8);
  assert.ok(fit.pageHeight>A4.height);
 }
 const landscape=fitBook(680,220,1,true);assert.equal(landscape.adaptive,false);assert.equal(landscape.pageHeight,A4.height);
 const spread=fitBook(1100,720,2,true);assert.equal(spread.adaptive,false);assert.equal(spread.pageHeight,A4.height);
});
test('ancestor tabs and folios replace the lower page navigation without consuming a row',async()=>{
 const {dom,doc}=await grid('#colecciones?vista=impreso&material=maquinas','fran');
 assert.equal(doc.querySelector('.print-workspace').firstElementChild.className,'print-tabs');
 assert.equal(doc.querySelector('.print-workspace').lastElementChild.className,'print-stage');
 assert.equal(doc.querySelector('.print-pager'),null);assert.equal(doc.querySelector('[aria-label="Ir a la página"]'),null);
 assert.ok(doc.querySelector('.print-bookmark[title="Índice general"]'));
 assert.equal(doc.querySelector('.print-folio a'),null);assert.match(doc.querySelector('.print-folio').textContent,/\d+ \/ \d+/);dom.window.close();
});

test('the paper curve preserves a flat start and finish and arches through the middle',()=>{
 for(const width of [360,840]){
  const start=pageCurve(0,width),end=pageCurve(1,width),middle=pageCurve(.5,width);
  assert.ok(start.every((point,i)=>Math.abs(point.x-width*i/20)<1e-8&&Math.abs(point.z)<1e-8&&point.angle===0));
  assert.ok(end.every((point,i)=>Math.abs(point.x+width*i/20)<1e-8&&Math.abs(point.z)<1e-8&&Math.abs(point.angle-180)<1e-8));
  assert.ok(middle[10].z>width*.3);assert.ok(middle[0].angle<90&&middle[19].angle>90);
  for(const p of [.1,.4,.8]){
   const curve=pageCurve(p,width);
   for(let i=1;i<curve.length;i++){
    const edge=Math.hypot(curve[i].x-curve[i-1].x,curve[i].z-curve[i-1].z);
    assert.ok(Math.abs(edge-width/20)<width*.0001);
   }
  }
 }
});
test('compact index pagination fits more entries while preserving every destination and long labels',()=>{
 const rows=Array.from({length:30},(_,i)=>({...publicRows[0],code:'P'+i,brand:'Marca '+i}));
 const book=buildBook(rows),pages=book.pages.filter(p=>p.subtitle==='Índice de marcas');
 assert.ok(pages[0].entries.length>=12);assert.equal(pages.flatMap(p=>p.entries).length,30);
 assert.ok(pages.every(p=>p.entries.reduce((sum,e)=>sum+e.rowHeight+2,0)<=930));
 const long=buildBook([{...publicRows[0],brand:'Marca '+('nombre largo '.repeat(8))}]);
 assert.ok(long.pages.filter(p=>p.kind==='index').flatMap(p=>p.entries).some(e=>e.rowHeight>62));
});

test('prepared turns follow small live finger movements without cloning pages and clear all idle work on exit',()=>{
 const dom=windowFor('<div id="book"></div>','https://frankhode.github.io/prodigo-site/'),w=dom.window;
 w.matchMedia=query=>({matches:query.includes('max-width'),addEventListener(){}});
 let id=0,clones=0;const frames=new Map(),idle=new Map(),delays=[];
 const timeout=w.setTimeout.bind(w);w.setTimeout=(callback,delay)=>{delays.push(delay);return timeout(callback,delay);};
 w.requestAnimationFrame=callback=>{frames.set(++id,callback);return id;};w.cancelAnimationFrame=id=>frames.delete(id);
 w.requestIdleCallback=callback=>{idle.set(++id,callback);return id;};w.cancelIdleCallback=id=>idle.delete(id);
 const flushFrames=()=>{const callbacks=[...frames.values()];frames.clear();for(const callback of callbacks)callback(w.performance.now());};
 const clone=w.Node.prototype.cloneNode;w.Node.prototype.cloneNode=function(deep){clones++;return clone.call(this,deep);};
 const host=w.document.getElementById('book'),navigated=[];
 const printed=createPrintedCatalog({host,showPhoto:(node,item)=>{node.textContent=item.code;},navigate:page=>navigated.push(page)});
 printed.update(internalRows,{page:1,ink:'color'});
 host.querySelector('.print-spread').getBoundingClientRect=()=>({width:360,height:650});flushFrames();
 while(idle.size){const [key,callback]=idle.entries().next().value;idle.delete(key);callback();}
 assert.equal(host.querySelectorAll('.print-turn-sheet.print-turn-prepared').length,2);
 const before=clones,stage=host.querySelector('.print-stage'),link=host.querySelector('.print-index-link');
 pointer(w,link,'pointerdown',300);pointer(w,stage,'pointermove',294);flushFrames();
 const sheet=host.querySelector('.print-turn-sheet:not(.print-turn-prepared)');assert.ok(sheet);
 const first=Number(sheet.dataset.progress);assert.ok(first>0);assert.deepEqual(navigated,[]);
 pointer(w,stage,'pointermove',240);pointer(w,stage,'pointermove',200);flushFrames();
 assert.ok(Number(sheet.dataset.progress)>first);assert.equal(clones,before);
 assert.ok([...sheet.querySelectorAll('.print-curl-shade')].some(shade=>Number(shade.style.opacity)>0));
 assert.ok([...sheet.querySelectorAll('.print-curl-strip')].every(strip=>strip.style.getPropertyValue('--curl-shade')===''));
 pointer(w,stage,'pointerup',200);assert.ok(delays.at(-1)<=180);assert.deepEqual(navigated,[]);
 printed.clear();assert.equal(host.querySelector('.print-turn-sheet'),null);assert.equal(host.querySelector('.print-turn-underlay'),null);
 assert.equal(idle.size,0);assert.equal(frames.size,0);assert.deepEqual(navigated,[]);dom.window.close();
});

test('photos arriving after preparation update the curved copies, and exit disconnects those updates',async()=>{
 const dom=windowFor('<div id="book"></div>','https://frankhode.github.io/prodigo-site/'),w=dom.window,queue=[];
 w.matchMedia=query=>({matches:query.includes('max-width'),addEventListener(){}});
 w.requestIdleCallback=callback=>{queue.push(callback);return queue.length;};w.cancelIdleCallback=()=>{};
 const host=w.document.getElementById('book');
 const printed=createPrintedCatalog({host,showPhoto:node=>node.append(w.document.createElement('img')),navigate:()=>{}});
 printed.update(internalRows,{page:0,ink:'color'});await new Promise(resolve=>w.requestAnimationFrame(resolve));
 while(queue.length)queue.shift()();
 const image=host.querySelector('.print-spread:not(.print-turn-underlay) .print-photo img');
 image.src='https://example.org/ready.jpg';await tick();
 const copies=[...host.querySelectorAll('.print-turn-prepared .print-turn-front .print-photo img')];
 assert.equal(copies.length,20);assert.ok(copies.every(image=>image.src==='https://example.org/ready.jpg'));
 printed.clear();image.src='https://example.org/after-exit.jpg';await tick();
 assert.equal(host.querySelectorAll('img').length,0);assert.ok(copies.every(image=>image.src==='https://example.org/ready.jpg'));dom.window.close();
});

test('missing metadata is omitted from printed labels without dropping objects or inventing separators',()=>{
 const rows=[
  {code:'P000101',category:'Máquina de escribir',brand:'Adler',manufacture_date:'ca. 1938'},
  {code:'P000102',category:'Máquina de escribir',brand:'Adler',model:'Tippa'},
  {code:'P000103',category:'Máquina de escribir',model:'Lettera 32'},
  {code:'P000104',category:'Máquina de escribir'},
 ];
 const book=buildBook(rows),labels=book.pages.flatMap(page=>[page.title,page.subtitle,...(page.entries||[]).map(entry=>entry.title)]).filter(Boolean);
 assert.ok(labels.includes('Adler, ca. 1938'));assert.ok(labels.includes('Adler Tippa'));assert.ok(labels.includes('Lettera 32'));
 assert.ok(labels.every(label=>!/(Sin (?:marca|modelo|fecha)|,\s*$|^ · )/i.test(label)));
 assert.deepEqual(book.pages.flatMap(page=>page.items||[]).map(row=>row.code).sort(),rows.map(row=>row.code).sort());
 assert.equal(dateGroup(null),'');assert.equal(dateRange([{manufacture_date:'  '}]),'');
 assert.ok(book.pages.flatMap(page=>page.entries||[]).some(entry=>entry.title==='P000104'));
});
const optionsOf=(doc,name)=>[...doc.querySelectorAll('#catalog-filters label')].find(l=>l.firstChild.textContent===name).querySelector('select').options;
const labelOf=(doc,field)=>[...doc.querySelectorAll('#catalog-filters label')][['category','brand','model','manufacture_date','type','color','country'].indexOf(field)];
test('bare #colecciones shows the landing, not the grid',async()=>{const {dom,doc}=await grid('#colecciones');assert.equal(doc.getElementById('collections-landing').hidden,false);assert.equal(doc.getElementById('catalog-browser').hidden,true);assert.equal(doc.querySelectorAll('a.collection-card').length,3);assert.match(doc.querySelector('a.collection-card').textContent,/2 piezas/);dom.window.close();});
test('a collection shows its header and only its pieces',async()=>{const {dom,doc}=await grid('#colecciones?coleccion=maquinas',false,true,{rows:[...publicRows,{code:'F1',category:'Fotografía',brand:'Florencio Bixio',manufacture_date:'1914'}]});assert.equal(doc.getElementById('collection-header').hidden,false);assert.equal(doc.querySelector('#collection-header h1').textContent,'Máquinas de escribir');assert.equal(doc.querySelectorAll('#listing a').length,2);assert.equal(doc.getElementById('catalog-status').textContent,'2 piezas');dom.window.close();});
test('the category filter only offers the collection classes',async()=>{const {dom,doc}=await grid('#colecciones?coleccion=documentos',false,true,{rows:[...publicRows,{code:'D1',category:'Libro',manufacture_date:'1920'},{code:'D2',category:'Graficas',manufacture_date:'1930'}]});assert.deepEqual([...optionsOf(doc,'Clase de objeto')].map(o=>o.textContent),['Cualquiera','Graficas (1)','Libro (1)']);dom.window.close();});
test('Fotografía calls the brand field "Autor"',async()=>{const {dom,doc}=await grid('#colecciones?coleccion=fotografia&brand=Florencio+Bixio',false,true,{rows:[...publicRows,{code:'F1',category:'Fotografía',brand:'Florencio Bixio',manufacture_date:'1914'}]});assert.match(labelOf(doc,'brand').textContent,/^Autor/);assert.match(doc.getElementById('catalog-active-filters').textContent,/Autor: Florencio Bixio/);dom.window.close();});
test('clearing filters inside a collection stays in the collection',async()=>{const {dom,w,doc}=await grid('#colecciones?coleccion=maquinas&brand=Underwood');doc.getElementById('catalog-clear').click();assert.equal(w.location.hash,'#colecciones?coleccion=maquinas');dom.window.close();});
test('clearing filters in the full grid stays in the full grid',async()=>{const {dom,w,doc}=await grid('#colecciones?brand=Underwood');doc.getElementById('catalog-clear').click();assert.equal(w.location.hash,'#colecciones?ver=todo');dom.window.close();});
test('a piece opened from a collection comes back to it',async()=>{const {dom,doc}=await grid('#colecciones?coleccion=maquinas');const href=new URL(doc.querySelector('#listing a').href);const back=href.searchParams.get('volver');assert.equal(back,'#colecciones?coleccion=maquinas');assert.match(back,/^#colecciones(?:\?.*)?$/);dom.window.close();});
test('old ?tipo=Máquinas+de+escribir links open the machines collection',async()=>{const {dom,doc}=await grid('#colecciones?tipo=M%C3%A1quinas+de+escribir');assert.equal(doc.querySelector('#collection-header h1').textContent,'Máquinas de escribir');dom.window.close();});
test('if the collections file fails, #colecciones shows the full grid as before',async()=>{const {dom,doc}=await grid('#colecciones',false,true,{config:null});assert.equal(doc.getElementById('collections-landing').hidden,true);assert.equal(doc.getElementById('catalog-browser').hidden,false);assert.equal(doc.querySelectorAll('#listing a').length,2);dom.window.close();});
const memberMachines=[...internalRows,{code:'P000002',category:'Máquina de escribir',brand:'Remington',model:'2',manufacture_date:'1878',internal:true}];
test('members get counts, quick links and featured pieces from internal data',async()=>{
 const landing=await grid('#colecciones',true,true,{internal:memberMachines});assert.equal(landing.calls.length,1);assert.match(landing.doc.querySelector('a.collection-card').textContent,/3 piezas/);landing.dom.window.close();
 const {dom,doc}=await grid('#colecciones?coleccion=maquinas',true,true,{internal:memberMachines});
 assert.equal(doc.querySelector('#collection-header .eyebrow').textContent,'3 piezas');assert.equal(doc.getElementById('catalog-status').textContent,'3 piezas');
 const featured=[...doc.querySelectorAll('#collection-header .collection-featured-row > *')];assert.deepEqual(featured.map(a=>new URL(a.href).searchParams.get('codigo')),['P000014','P000002']);
 assert.deepEqual([...doc.querySelectorAll('#collection-header .collection-quick a')].map(a=>a.firstChild.textContent.trim()),['Olivetti','Remington','Underwood']);
 dom.window.close();
});
test('when the catalog fails, leaving the landing shows the grid error and Reintentar',async()=>{
 for(const target of ['#colecciones?ver=todo','#colecciones?coleccion=maquinas']) {
  const {dom,w,doc}=await grid('#colecciones',false,true,{catalogStatus:503});
  assert.equal(doc.getElementById('collections-landing').hidden,false);assert.equal(doc.getElementById('catalog-browser').hidden,true);assert.doesNotMatch(doc.querySelector('a.collection-card').textContent,/pieza/);
  const navigated=new Promise(resolve=>w.addEventListener('hashchange',resolve,{once:true}));w.location.hash=target;await navigated;for(let i=0;i<10;i++)await tick();
  assert.equal(doc.getElementById('catalog-browser').hidden,false,target);assert.equal(doc.getElementById('collections-landing').hidden,true,target);
  assert.equal(doc.getElementById('catalog-retry').hidden,false,target);assert.match(doc.getElementById('catalog-status').textContent,/no está disponible/,target);
  dom.window.close();
 }
});
test('the old photography page sends visitors to the Fotografía collection',async()=>{const html=await readFile(new URL('colecciones/fotografia.html',root),'utf8');const dom=windowFor(html,'https://frankhode.github.io/prodigo-site/colecciones/fotografia.html');const doc=dom.window.document;assert.match(doc.querySelector('meta[http-equiv="refresh"]').content,/^0;\s*url=\.\.\/#colecciones\?coleccion=fotografia$/);assert.equal(doc.querySelector('a').getAttribute('href'),'../#colecciones?coleccion=fotografia');assert.doesNotMatch(html,/Sin registros fotográficos/);dom.window.close();});
test('featured pieces show their date',async()=>{const {dom,doc}=await grid('#colecciones?coleccion=maquinas');const first=doc.querySelector('#collection-header .collection-featured-row > *');assert.match(new URL(first.href).searchParams.get('codigo'),/P000014/);assert.match(first.textContent,/1916/);assert.equal(first.querySelector('.collection-featured-date').textContent,'1916');assert.equal(doc.querySelector('#listing a .collection-featured-date'),null);dom.window.close();});
test('while the collections file is pending, bare #colecciones shows neither the landing nor the grid',async()=>{
 let release;const configHold=new Promise(resolve=>{release=resolve;});
 const {dom,doc}=await grid('#colecciones',false,true,{configHold});
 assert.equal(doc.getElementById('collections-landing').hidden,true);assert.equal(doc.getElementById('catalog-browser').hidden,true);
 release();for(let i=0;i<10;i++)await tick();
 assert.equal(doc.getElementById('collections-landing').hidden,false);assert.equal(doc.getElementById('catalog-browser').hidden,true);assert.equal(doc.querySelectorAll('a.collection-card').length,3);
 dom.window.close();
});
test('re-rendering the same collection keeps the header nodes (and keyboard focus)',async()=>{
 const {dom,doc}=await grid('#colecciones?coleccion=maquinas');const back=doc.querySelector('#collection-header a.collection-back');assert.ok(back);
 doc.getElementById('catalog-order').click();assert.equal(back.isConnected,true);
 doc.getElementById('catalog-more').click();assert.equal(back.isConnected,true);
 dom.window.close();
});
