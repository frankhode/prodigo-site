import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import * as search from '../js/catalog-search.js';
import * as data from '../js/catalog-data.js';
import {canPreviewCatalog} from '../js/catalog-preview.js';
import {createPrintedCatalog,buildBook,spreadFor,swipeIntent,printCaption,dateGroup,fitBook,gridDimensions,A4} from '../js/catalog-print.js';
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
 const account=authorized==='fran'?'17870e18-1350-4a2f-977d-eefb9f483261':'one';
 const session={storageKey:'auth',resume:async()=>authorized?{user_id:account,display_name:'Fran'}:null,get:()=>authorized?{user:{id:account}}:null};w.ProdigoSession=session;
 const api={authorize:async()=>session.resume(),searchIndex:async()=>{calls.push('internal');return internalRows;},inventoryPhoto:async()=>{throw Error('No photo');}};
 const source=(await readFile(new URL('js/museum-catalog.js',root),'utf8')).replace(/^import .*;\n/gm,'');
 const deps={...search,canPreviewCatalog,loadPrintedCatalog:async()=>{calls.push('print-module');return {createPrintedCatalog};},memberClient:()=>api};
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
 const {dom,doc}=await grid('#colecciones','fran');assert.equal(doc.getElementById('catalog-view-toggle').hidden,false);dom.window.close();
});
test('material names are plural, calculators are combined, and only machines are available',()=>{
 const book=buildBook([...publicRows,{code:'P000100',category:'Fotografía'},{code:'P000101',category:'Calculadora'},{code:'P000102',category:'Calculadora o sumadora'}]);
 assert.equal(book.pages[0].kind,'cover');const entries=book.pages.filter(p=>p.kind==='index').flatMap(p=>p.entries);
 assert.equal(entries.find(e=>e.title==='Calculadoras').rows.length,2);assert.equal(entries.find(e=>e.title==='Fotografías').disabled,true);
 assert.deepEqual(entries.find(e=>e.title==='Máquinas de escribir').path,{material:'maquinas'});
 assert.equal(book.pages.some(p=>p.kind==='pieces'),false);
});
test('all machine records appear exactly once through brands, models, years and single-sheet grids',()=>{
 const rows=Array.from({length:137},(_,i)=>({code:'P'+String(i+1).padStart(6,'0'),category:'Máquina de escribir',brand:i%37?'Marca '+(i%37):'',model:i%3?'Modelo '+(i%3):'',manufacture_date:i%4?'19'+String(30+i%10):''}));
 const brandBook=buildBook(rows,{material:'maquinas'});const indexPages=brandBook.pages.filter(p=>p.kind==='index');
 assert.ok(indexPages.length>1);const counts=indexPages.map(p=>p.entries.length);assert.ok(Math.max(...counts)-Math.min(...counts)<=1);
 const codes=[];
 for(const brand of indexPages.flatMap(p=>p.entries)){
  const models=buildBook(rows,brand.path).pages.flatMap(p=>p.entries||[]);
  for(const model of models){
   const years=buildBook(rows,model.path).pages.flatMap(p=>p.entries||[]);
   for(const year of years){const book=buildBook(rows,year.path);assert.equal(book.pages.every(p=>p.kind==='pieces'),true);
    assert.equal(book.trail.at(-2).path.model,model.path.model);codes.push(...book.pages.flatMap(p=>p.items.map(i=>i.code)));
   }
  }
 }
 assert.deepEqual(codes.sort(),rows.map(i=>i.code).sort());
 const invalid=buildBook(rows,{material:'maquinas',brand:'inventada',model:'x',year:'2026'});assert.deepEqual(invalid.path,{material:'maquinas'});
 assert.equal(dateGroup('ca. 1930'),'ca. 1930');assert.equal(dateGroup('1930-1940'),'1930-1940');assert.equal(dateGroup('1938-39'),'1938-39');assert.equal(dateGroup('1935?'),'1935?');assert.equal(dateGroup('17/12/1935'),'1935');assert.equal(dateGroup(''),'Sin fecha registrada');
});
test('Fran follows cover, materials, brands, models and years to a clear image grid, then returns to the general index',async()=>{
 const {dom,w,doc}=await grid('#colecciones?vista=impreso&tinta=trama','fran');
 assert.ok(doc.querySelector('.print-cover'));assert.equal(doc.getElementById('catalog-print').dataset.ink,'color');
 assert.equal(doc.querySelector('.print-ink option[value="trama"]'),null);
 await clickRoute(w,doc.querySelector('.print-cover button'));await clickRoute(w,linkWith(doc,'Máquinas de escribir'));
 assert.match(doc.querySelector('.print-index-eyebrow').textContent,/marcas/);await clickRoute(w,linkWith(doc,'Olivetti'));
 assert.match(doc.querySelector('.print-index-eyebrow').textContent,/modelos/);await clickRoute(w,linkWith(doc,'Lettera'));
 assert.match(doc.querySelector('.print-index-eyebrow').textContent,/años/);await clickRoute(w,linkWith(doc,'1960'));
 const link=doc.querySelector('.print-machine-grid .print-piece-link');assert.equal(link.target,'_blank');assert.match(link.href,/P000015/);
 assert.match(w.location.hash,/material=maquinas/);assert.match(w.location.hash,/marca=olivetti/);assert.match(w.location.hash,/modelo=lettera/);assert.match(w.location.hash,/anio=1960/);
 await clickRoute(w,doc.querySelector('.print-up'));assert.match(doc.querySelector('.print-index-eyebrow').textContent,/años/);
 await clickRoute(w,doc.querySelector('.print-index-home'));assert.ok(linkWith(doc,'Máquinas de escribir'));assert.equal(new URLSearchParams(w.location.hash.split('?')[1]).has('marca'),false);
 await clickRoute(w,doc.getElementById('catalog-grid-view'));assert.equal(doc.getElementById('catalog-print').hidden,true);assert.equal(doc.querySelectorAll('#listing a').length,2);dom.window.close();
});
test('deep machine links reopen their branch, and logout removes the prototype and private results',async()=>{
 const {dom,w,doc}=await grid('#colecciones?vista=impreso&material=maquinas&marca=underwood&modelo=5&anio=1916','fran');
 assert.ok(doc.querySelector('.print-piece-link'));assert.match(doc.querySelector('.print-section-title').textContent,/Underwood/);
 w.dispatchEvent(new w.StorageEvent('storage',{key:'auth',newValue:null}));
 assert.equal(doc.querySelector('.print-piece-link'),null);assert.equal(doc.getElementById('catalog-print').hidden,true);assert.equal(doc.getElementById('catalog-view-toggle').hidden,true);assert.equal(doc.querySelectorAll('#listing a').length,2);dom.window.close();
});
test('printed spreads support a cover and branch-local page numbering',()=>{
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
test('animated sheets follow the drag and are cancelled immediately when the private view is cleared',async()=>{
 const dom=windowFor('<div id="book"></div>','https://frankhode.github.io/prodigo-site/');const w=dom.window;
 w.matchMedia=query=>({matches:query.includes('max-width'),addEventListener(){}});
 const host=w.document.getElementById('book'),navigated=[];
 const printed=createPrintedCatalog({host,showPhoto:(container,item)=>{container.textContent=item.code;},navigate:(page)=>navigated.push(page)});
 printed.update(internalRows,{page:0,ink:'color'});
 const stage=host.querySelector('.print-stage'),spread=host.querySelector('.print-spread');spread.getBoundingClientRect=()=>({width:360,height:650});
 pointer(w,stage,'pointerdown',300);pointer(w,stage,'pointermove',170);
 assert.ok(host.querySelector('.print-turn-sheet'));assert.match(host.querySelector('.print-turn-sheet').style.transform,/rotateY/);
 assert.equal(host.querySelector('.print-turn-sheet').getAttribute('aria-hidden'),'true');pointer(w,stage,'pointercancel',170);printed.clear();
 assert.equal(host.querySelector('.print-turn-sheet'),null);assert.equal(host.querySelector('.print-turn-underlay'),null);assert.equal(host.querySelector('.print-spread').textContent,'');assert.deepEqual(navigated,[]);
 printed.update(internalRows,{page:0,ink:'color'});pointer(w,stage,'pointerdown',300);pointer(w,stage,'pointermove',120);pointer(w,stage,'pointerup',120);
 await new Promise(resolve=>w.setTimeout(resolve,300));assert.deepEqual(navigated,[1]);dom.window.close();
});

test('A4 sheets fit portrait and landscape viewports without cropping or changing their ratio',()=>{
 for(const [width,height] of [[240,540],[260,260],[1040,690],[1700,920]])for(const leaves of [1,2]){
  const fit=fitBook(width,height,leaves);assert.ok(fit.width<=width+.001);assert.ok(fit.height<=height+.001);
  assert.ok(Math.abs(fit.width/leaves/fit.height-210/297)<1e-10);
 }
 assert.equal(A4.width/A4.height,210/297);
});
test('the entire selected image grid stays on one A4 sheet even when there are many objects',()=>{
 for(const count of [1,4,12,39,100]){
  const rows=Array.from({length:count},(_,i)=>({...publicRows[0],code:'P'+String(i+1).padStart(6,'0')}));
  const book=buildBook(rows,{material:'maquinas',brand:'underwood',model:'5',year:'1916'});
  assert.equal(book.pages.length,1);assert.equal(book.pages[0].items.length,count);
  const layout=gridDimensions(count);assert.ok(layout.columns*layout.rows>=count);assert.ok(layout.font>0);
 }
});
test('the fullscreen reader adds ancestor tabs and restores the website on close and on logout',async()=>{
 const {dom,w,doc}=await grid('#colecciones?vista=impreso&material=maquinas&marca=underwood&modelo=5&anio=1916','fran');
 assert.equal(doc.documentElement.classList.contains('catalog-reader-open'),true);
 assert.equal(doc.getElementById('catalog-print').getAttribute('role'),'dialog');
 assert.equal(doc.querySelector('.site-header').inert,true);
 assert.deepEqual([...doc.querySelectorAll('.print-bookmark')].map(b=>b.textContent),['Tapa','Índice general','Marcas','Modelos','Años','Imágenes']);
 await clickRoute(w,doc.querySelector('.print-bookmark[title="Underwood"]'));
 assert.match(doc.querySelector('.print-index-eyebrow').textContent,/modelos/);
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
test('ancestor tabs are above the sheet and page controls share the lower navigation bar',async()=>{
 const {dom,doc}=await grid('#colecciones?vista=impreso&material=maquinas','fran');
 assert.equal(doc.querySelector('.print-workspace').firstElementChild.className,'print-tabs');
 assert.equal(doc.querySelector('.print-workspace').lastElementChild.className,'print-stage');
 assert.equal(doc.querySelector('.print-pager').firstElementChild.getAttribute('aria-label'),'Página anterior');
 assert.equal(doc.querySelector('.print-pager').lastElementChild.getAttribute('aria-label'),'Página siguiente');dom.window.close();
});
