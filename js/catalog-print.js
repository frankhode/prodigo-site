import {itemTitle} from './catalog-data.js?v=2';

const collator = new Intl.Collator('es', {numeric:true, sensitivity:'base'});
export const A4 = Object.freeze({width:840,height:1188});
const indexBudget = 930;
export const piecesPerPage = 6;
export function fitBook(width,height,leaves=1,adaptive=false) {
  const availableWidth=Math.max(1,width),availableHeight=Math.max(1,height);
  if(adaptive && leaves===1 && availableHeight>=availableWidth){
    const scale=availableWidth/A4.width;
    return {scale,width:availableWidth,height:availableHeight,pageHeight:availableHeight/scale,adaptive:true};
  }
  const scale=Math.max(.01,Math.min(availableWidth/(A4.width*leaves),availableHeight/A4.height));
  return {scale,width:A4.width*leaves*scale,height:A4.height*scale,pageHeight:A4.height,adaptive:false};
}
export function gridDimensions(count) {
  const columns=count===1?1:2;
  return {columns,rows:Math.ceil(Math.max(1,count)/columns),font:31};
}
const normalize = value => String(value || '').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es').replace(/\s+/g,' ');
const materialNames = {
  'maquina de escribir':['maquinas','Máquinas de escribir'], 'maquinas de escribir':['maquinas','Máquinas de escribir'],
  'calculadora':['calculadoras','Calculadoras'], 'calculadora o sumadora':['calculadoras','Calculadoras'],
  'fotografia':['fotografias','Fotografías'], 'fotografias':['fotografias','Fotografías'],
  'libro':['libros','Libros'], 'mimeografo':['mimeografos','Mimeógrafos'],
  'objeto de contextualizacion historica':['contexto','Objetos de contextualización histórica'],
  'objetos de oficina y afines':['oficina','Objetos de oficina y afines'],
  'otro material de fotografia o arte':['otros','Otros materiales de fotografía o arte'],
  'postal':['postales','Postales'], 'publicidad':['publicidades','Publicidades'],
  'revista o publicacion periodica':['publicaciones','Revistas y publicaciones periódicas']
};
export function dateGroup(value) {
  const text=String(value || '').trim();
  if(!text)return '';
  const circa=text.match(/^(?:c(?:a)?\.?|circa)\s*(\d{4})$/i);
  if(circa)return 'ca. '+circa[1];
  if(/^\d{4}-\d{2}-\d{2}$/.test(text))return text.slice(0,4);
  const calendar=text.match(/^\d{1,2}[/.\-]\d{1,2}[/.\-](\d{4})$/);
  if(calendar)return calendar[1];
  return text;
}
function groupRows(rows, read, missing) {
  const groups=new Map();
  for(const row of rows){const label=String(read(row)||'').trim();const key=normalize(label||missing);
    if(!groups.has(key))groups.set(key,{key,title:label,rows:[]});groups.get(key).rows.push(row);
  }
  return [...groups.values()].sort((a,b)=>Number(!a.title)-Number(!b.title)||collator.compare(a.title,b.title));
}
// These are the dates of the catalogued specimens, not a model's production dates.
export function dateRange(rows) {
  const labels=[...new Set(rows.map(row=>dateGroup(row.manufacture_date)).filter(Boolean))];
  const years=labels.flatMap(label=>{
    const full=[...label.matchAll(/\b(\d{4})\b/g)].map(match=>Number(match[1]));
    const short=label.match(/\b(\d{4})\s*[–-]\s*(\d{2})\b/);
    if(short){const start=Number(short[1]);let end=Math.floor(start/100)*100+Number(short[2]);if(end<start)end+=100;full.push(end);}
    return full;
  });
  if(!years.length)return labels.join(' · ');
  if(labels.length===1)return labels[0];
  const first=Math.min(...years),last=Math.max(...years);
  const approximate=labels.some(label=>/^(?:ca?\.?|circa)\s*\d/i.test(label));
  return (approximate?'ca. ':'')+(first===last?String(first):`${first}–${last}`)+(labels.some(label=>label.includes('?'))?' ?':'');
}
function inventoryHeading(rows){
  const codes=rows.map(row=>row.code).filter(Boolean).sort(collator.compare);
  return codes.length>1?`${codes[0]}–${codes.at(-1)}`:codes[0]||'';
}
function modelHeading(brand,model,rows){
  const name=[brand,model].map(value=>String(value||'').trim()).filter(Boolean).join(' ');
  return [name,dateRange(rows)].filter(Boolean).join(', ')||inventoryHeading(rows);
}
export function buildBook(items) {
  const materials=new Map();
  for(const item of items){const category=String(item.category||'').trim();
    const [key,title]=materialNames[normalize(category)] || [normalize(category),category];
    if(!materials.has(key))materials.set(key,{key,title,rows:[]});materials.get(key).rows.push(item);
  }
  const chapters=[...materials.values()].map(group=>({...group,title:group.title||inventoryHeading(group.rows)})).sort((a,b)=>collator.compare(a.title,b.title));
  const machines=materials.get('maquinas')?.rows || [];
  const pages=[{kind:'cover',trail:[]}];
  const general={title:'Índice general',label:'Índice general',page:1,path:{}};
  // Reserve every index and image page first; references below point into this same sequence.
  function addIndex(title,subtitle,entries,trail){
    const chunks=[];let chunk=[],height=0;
    const budget=indexBudget-Math.max(0,Math.ceil(title.length/34)-1)*45;
    for(const entry of entries){
      const cost=Math.max(62,Math.ceil((entry.title.length+12)/40)*37+18);
      if(chunk.length&&height+cost>budget){chunks.push(chunk);chunk=[];height=0;}
      entry.rowHeight=cost;chunk.push(entry);height+=cost+2;
    }
    if(chunk.length||!chunks.length)chunks.push(chunk);
    const first=pages.length;
    chunks.forEach((entries,i)=>pages.push({kind:'index',title,subtitle,entries,part:i+1,parts:chunks.length,trail}));
    return first;
  }
  const materialEntries=chapters.map(group=>({...group,path:{},disabled:group.key!=='maquinas'}));
  addIndex('Índice general','Tipos de material',materialEntries,[general]);
  const brands=groupRows(machines,item=>item.brand,'Sin marca registrada');
  const machineIndex={title:'Máquinas de escribir',label:'Marcas',page:pages.length,path:{}};
  const brandEntries=brands.map(group=>({...group,title:group.title||inventoryHeading(group.rows),path:{}}));
  if(machines.length)addIndex('Máquinas de escribir','Índice de marcas',brandEntries,[general,machineIndex]);
  const targets=new Map();
  targets.set('maquinas',machineIndex.page);
  for(const [brandNumber,brand] of brands.entries()){
    const models=groupRows(brand.rows,item=>item.model,'Sin modelo registrado');
    for(const model of models){
      model.rows.sort((a,b)=>{
        const year=row=>Number(String(row.manufacture_date||'').match(/\b\d{4}\b/)?.[0])||Infinity;
        return year(a)-year(b)||collator.compare(a.code,b.code);
      });
    }
    const modelEntries=models.map(model=>({...model,title:modelHeading(brand.title,model.title,model.rows),path:{}}));
    const brandTitle=brand.title||inventoryHeading(brand.rows);
    const brandIndex={title:brandTitle,label:'Modelos',page:pages.length,path:{}};
    const trail=[general,machineIndex,brandIndex];
    const brandPage=addIndex(brandTitle,'Modelos y fechas de los ejemplares',modelEntries,trail);
    const sorted=models.flatMap(model=>model.rows);
    const objectPages=new Map();
    for(let offset=0;offset<sorted.length;){
      const candidates=sorted.slice(offset,offset+piecesPerPage);
      const capacity=candidates.some(row=>{const caption=printCaption(row);return caption.heading.length>52||caption.details.join(' · ').length>50;})?4:piecesPerPage;
      const rows=sorted.slice(offset,offset+capacity),number=pages.length;offset+=rows.length;
      for(const row of rows)objectPages.set(row.code,number);
      const sameModel=rows.every(row=>normalize(row.model)===normalize(rows[0].model));
      const title=(sameModel?[brand.title,String(rows[0].model||'').trim()].filter(Boolean).join(' '):brand.title)||inventoryHeading(rows);
      pages.push({kind:'pieces',title,subtitle:[dateRange(rows),'Máquinas de escribir'].filter(Boolean).join(' · '),items:rows,trail,brand:brand.key});
    }
    brandEntries[brandNumber].page=brandPage;brandEntries[brandNumber].endPage=pages.length-1;
    targets.set(`maquinas/${brand.key}`,brandPage);
    models.forEach((model,i)=>{
      modelEntries[i].page=Math.min(...model.rows.map(row=>objectPages.get(row.code)));
      modelEntries[i].endPage=Math.max(...model.rows.map(row=>objectPages.get(row.code)));
      targets.set(`maquinas/${brand.key}/${model.key}`,modelEntries[i].page);
    });
  }
  const machineEntry=materialEntries.find(entry=>entry.key==='maquinas');
  if(machineEntry){machineEntry.page=machineIndex.page;machineEntry.endPage=pages.length-1;}
  function resolvePage(requested={}){
    if(requested.material!=='maquinas'||!machines.length)return 0;
    const keys=['maquinas'];if(requested.brand)keys.push(requested.brand);if(requested.model)keys.push(requested.model);
    while(keys.length){const page=targets.get(keys.join('/'));if(page!==undefined)return page;keys.pop();}
    return 0;
  }
  return {pages,chapters,total:items.length,path:{},root:true,pieceTotal:machines.length,resolvePage};
}
export function spreadFor(page, total, single, cover=true) {
  const safe = Math.max(0, Math.min(total-1, Math.trunc(Number(page)) || 0));
  const first = single || cover&&safe===0 ? safe : cover ? (safe%2===0 ? safe-1 : safe) : safe-safe%2;
  return cover&&first===0 || single || first+1>=total ? [first] : [first,first+1];
}
// Arc-length preserving cylindrical bend: adjacent strips share the same edge.
// Both end states are flat, while intermediate strips have different tangents.
export function pageCurve(progress,width,segments=20) {
  const p=Math.max(0,Math.min(1,progress)),base=Math.PI*p,bend=.9*Math.sin(Math.PI*p),start=base-bend;
  const position=s=>bend>1e-6?
    {x:width*(Math.sin(start+2*bend*s)-Math.sin(start))/(2*bend),z:width*(Math.cos(start)-Math.cos(start+2*bend*s))/(2*bend)}:
    {x:width*s*Math.cos(base),z:width*s*Math.sin(base)};
  return Array.from({length:segments},(_,i)=>({...position(i/segments),angle:(start+2*bend*(i+.5)/segments)*180/Math.PI}));
}
export function swipeIntent(dx, dy, width, milliseconds) {
  const distance = Math.abs(dx);
  if (distance < 32 || distance < Math.abs(dy) * 1.3) return 0;
  const threshold = Math.max(42, Math.min(width * .18, 120));
  return distance >= threshold || distance / Math.max(milliseconds, 1) > .45 ? (dx < 0 ? 1 : -1) : 0;
}
export function printCaption(item) {
  const title = itemTitle(item);
  const heading = title === item.category && item.type ? item.type : title;
  const details = [item.manufacture_date, item.type, item.brand, item.model]
    .filter(value => typeof value === 'string' && value.trim() && !heading.toLocaleLowerCase('es').includes(value.toLocaleLowerCase('es')));
  return {heading, details:[...new Set(details)]};
}
export function createPrintedCatalog({host, showPhoto, navigate, returnHash=()=>host.ownerDocument.defaultView.location.hash, pageHref, exit}) {
  const document=host.ownerDocument;
  const element = (tag, className, text) => {
    const node=document.createElement(tag); if(className) node.className=className;
    if(text!==undefined) node.textContent=text; return node;
  };
  let book=buildBook([]), page=0, ink='color', stamp='', active=false;
  const view = document.defaultView;
  const media = view.matchMedia?.('(max-width: 900px)');
  const reducedMotion = view.matchMedia?.('(prefers-reduced-motion: reduce)');
  let gesture = null, turn = null, turnTimer = null, turnFrame = null, suppressClickUntil = 0;
  let bookScale=1, pageHeight=A4.height, resizeJob=null, restoreFocus=null;
  let preparation=null, dragFrame=null, dragProgress=0;
  const prepared=new Map();
  const inertSiblings=new Map();
  const single = () => (media?.matches ?? true) || view.innerWidth/view.innerHeight<1.25;
  const shownPages = () => spreadFor(page,book.pages.length,single(),book.root);
  const destination = direction => {
    const shown = shownPages();
    const number = direction > 0 ? shown.at(-1)+1 : shown[0]-1;
    return number >= 0 && number < book.pages.length ? number : null;
  };
  const controls = element('div','print-controls'); controls.setAttribute('aria-label','Controles del catálogo impreso');
  const button = (text, action) => { const b=element('button','',text); b.type='button'; b.onclick=action; return b; };
  const inkLabel=element('label','print-ink','Fotografías'); const inkSelect=element('select');
  for (const [value,label] of [['color','Color original'],['gris','Blanco y negro']]) { const option=element('option','',label); option.value=value; inkSelect.append(option); }
  inkLabel.append(inkSelect); inkSelect.onchange=()=>navigate(page,inkSelect.value,book.path);
  const brand=element('span','print-reader-brand','pródigo');const formatLabel=element('small','','Catálogo');brand.append(formatLabel);
  const fullscreen=button('⛶',async()=>{try{if(document.fullscreenElement===host)await document.exitFullscreen();else await host.requestFullscreen();}catch{}});
  fullscreen.className='print-fullscreen';fullscreen.setAttribute('aria-label','Usar toda la pantalla');fullscreen.title='Usar toda la pantalla';fullscreen.hidden=!host.requestFullscreen;
  const close=button('Cerrar',()=>leave());close.className='print-close';close.setAttribute('aria-label','Cerrar catálogo impreso');
  controls.append(brand,inkLabel,fullscreen,close);
  const stage=element('div','print-stage'); stage.tabIndex=0; stage.setAttribute('aria-label','Catálogo. Arrastrá la hoja hacia la izquierda para avanzar o hacia la derecha para retroceder. También podés usar las flechas del teclado.'); const spread=element('div','print-spread');
  const surface=element('div','print-book-surface'),frame=element('div','print-fit-frame');surface.append(spread);frame.append(surface);stage.append(frame);
  const status=element('span','print-page-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  stage.addEventListener('keydown',event=>{
    if(event.target.closest('button,input,select'))return;
    if(event.key==='ArrowRight'){event.preventDefault();step(1);}
    if(event.key==='ArrowLeft'){event.preventDefault();step(-1);}
  });
  const tabs=element('nav','print-tabs');tabs.setAttribute('aria-label','Solapas de los índices recorridos');
  const workspace=element('div','print-workspace');workspace.append(tabs,stage);
  host.replaceChildren(controls,workspace,status);
  function leave(){if(exit)exit();else clear();}
  function openReader(){
    if(active)return;
    restoreFocus=document.activeElement;host.hidden=false;host.setAttribute('role','dialog');host.setAttribute('aria-modal','true');
    document.documentElement.classList.add('catalog-reader-open');
    for(let current=host;current?.parentElement;current=current.parentElement){
      for(const sibling of current.parentElement.children)if(sibling!==current&&!inertSiblings.has(sibling)){inertSiblings.set(sibling,!!sibling.inert);sibling.inert=true;}
      if(current.parentElement===document.body)break;
    }
    active=true;view.requestAnimationFrame?.(()=>{if(active)close.focus({preventScroll:true});});
  }
  function clear(){
    cancelTurn();clearPrepared();active=false;stamp='';book=buildBook([]);spread.replaceChildren();tabs.replaceChildren();status.textContent='';
    if(resizeJob!==null)view.cancelAnimationFrame?.(resizeJob);resizeJob=null;
    document.documentElement.classList.remove('catalog-reader-open');host.hidden=true;host.removeAttribute('role');host.removeAttribute('aria-modal');
    for(const [sibling,inert] of inertSiblings)sibling.inert=inert;inertSiblings.clear();
    if(document.fullscreenElement===host)document.exitFullscreen?.().catch(()=>{});
    if(restoreFocus?.isConnected)restoreFocus.focus?.({preventScroll:true});restoreFocus=null;
  }
  function fit(){
    if(!active)return;
    const leaves=shownPages().length;
    const availableWidth=stage.clientWidth||view.innerWidth-16,availableHeight=stage.clientHeight||view.innerHeight-100;
    const size=fitBook(availableWidth-8,availableHeight-8,leaves,media?.matches??true);
    if(Math.abs(pageHeight-size.pageHeight)>.01||Math.abs(bookScale-size.scale)>.0001){clearPrepared();if(turn)cancelTurn();}
    bookScale=size.scale;pageHeight=size.pageHeight;
    host.dataset.format=size.adaptive?'movil':'a4';formatLabel.textContent=size.adaptive?'Catálogo':'Catálogo · A4';
    surface.style.setProperty('--page-height',size.pageHeight+'px');
    for(const grid of surface.querySelectorAll('.print-machine-grid'))applyGridLayout(grid,Number(grid.dataset.count));
    frame.style.width=size.width+'px';frame.style.height=size.height+'px';
    surface.style.width=A4.width*leaves+'px';surface.style.height=size.pageHeight+'px';surface.style.transform=`scale(${size.scale})`;
    spread.style.width=A4.width*leaves+'px';spread.style.height=size.pageHeight+'px';
  }
  function applyGridLayout(grid,count){
    const layout=gridDimensions(count,pageHeight);
    grid.style.setProperty('--grid-columns',String(layout.columns));grid.style.setProperty('--grid-rows',String(layout.rows));grid.style.setProperty('--caption-size',layout.font+'px');
  }
  function scheduleFit(){if(!active)return;if(resizeJob!==null)view.cancelAnimationFrame?.(resizeJob);resizeJob=view.requestAnimationFrame?.(()=>{resizeJob=null;fit();schedulePreparation();})??null;}
  function drawTabs(){
    const list=[{title:'Tapa',label:'Tapa',page:0,path:{}},...book.pages[page].trail];
    tabs.replaceChildren(...list.map((entry,i)=>{
      const label=entry.label;
      const tab=button(label,()=>go(entry.page,entry.path));tab.title=entry.title;tab.className='print-bookmark';
      tab.setAttribute('aria-label',i===0?'Volver a la tapa':`Volver a ${label.toLocaleLowerCase('es')}: ${entry.title}`);
      const current=page===entry.page;
      tab.disabled=current;if(current)tab.setAttribute('aria-current','page');return tab;
    }));
  }
  document.addEventListener('keydown',event=>{
    if(!active)return;if(event.key==='Escape'){event.preventDefault();leave();return;}
    if(event.key!=='Tab')return;
    const focusable=[...host.querySelectorAll('button:not(:disabled),select,input,a[href],[tabindex="0"]')].filter(node=>!node.hidden&&node.getClientRects().length);
    if(!focusable.length)return;
    if(event.shiftKey&&document.activeElement===focusable[0]){event.preventDefault();focusable.at(-1).focus();}
    else if(!event.shiftKey&&document.activeElement===focusable.at(-1)){event.preventDefault();focusable[0].focus();}
  });
  view.addEventListener('resize',()=>{if(active){cancelTurn();draw();}});
  view.visualViewport?.addEventListener('resize',scheduleFit);
  if(view.ResizeObserver)new view.ResizeObserver(scheduleFit).observe(stage);
  function go(number,path=book.path) {
    cancelTurn();
    navigate(Math.max(0,number),ink,{});
  }
  function step(direction) {
    const target=destination(direction);
    if (target===null || turnTimer!==null) return;
    if (reducedMotion?.matches) { go(target); return; }
    beginTurn(direction,target);
    settleTurn(true);
  }
  function cancelTurn() {
    if (turnTimer!==null) view.clearTimeout(turnTimer);
    turnTimer=null;
    if(turnFrame!==null)view.cancelAnimationFrame?.(turnFrame);turnFrame=null;
    if(dragFrame!==null)view.cancelAnimationFrame?.(dragFrame);dragFrame=null;
    const current=gesture;gesture=null;
    if (current?.captured && stage.hasPointerCapture?.(current.id)) stage.releasePointerCapture(current.id);
    if(turn)removeScene(turn);turn=null;
    stage.classList.remove('is-turning');
  }
  function removeScene(scene){
    scene.observers.forEach(observer=>observer.disconnect());
    scene.sheet.remove();scene.under.remove();scene.shadow.remove();
  }
  function clearPrepared(){
    if(preparation!==null){
      if(view.requestIdleCallback)view.cancelIdleCallback(preparation);else view.clearTimeout(preparation);
      preparation=null;
    }
    for(const scene of prepared.values())removeScene(scene);prepared.clear();
  }
  function schedulePreparation(){
    if(!active||reducedMotion?.matches||preparation!==null||turn||gesture)return;
    const direction=[1,-1].find(direction=>destination(direction)!==null&&!prepared.has(direction));
    if(direction===undefined)return;
    const prepare=()=>{
      preparation=null;if(!active||turn||gesture)return;
      const target=destination(direction);
      if(target!==null&&!prepared.has(direction))prepared.set(direction,createScene(direction,target));
      schedulePreparation();
    };
    preparation=view.requestIdleCallback?view.requestIdleCallback(prepare,{timeout:350}):view.setTimeout(prepare,32);
  }
  function beginTurn(direction,target) {
    if(turn||reducedMotion?.matches)return;
    turn=prepared.get(direction)||createScene(direction,target);prepared.delete(direction);
    turn.sheet.classList.remove('print-turn-prepared');turn.under.classList.remove('print-turn-prepared');
    stage.classList.add('is-turning');paintTurn(0);
  }
  function createScene(direction,target) {
    const current=shownPages();
    const measured=spread.getBoundingClientRect();
    const rect={width:spread.offsetWidth||measured.width,height:spread.offsetHeight||measured.height};
    const under=element('div','print-spread print-turn-underlay');
    const nextPages=spreadFor(target,book.pages.length,single(),book.root);
    under.classList.toggle('is-single',nextPages.length===1);
    under.append(...nextPages.map(leaf));
    under.setAttribute('aria-hidden','true'); under.inert=true;
    const sheet=element('div','print-turn-sheet');
    sheet.setAttribute('aria-hidden','true'); sheet.inert=true;
    sheet.dataset.direction=String(direction);
    const full=current.length===1;
    const width=full ? rect.width : rect.width/2;
    Object.assign(under.style,{left:spread.offsetLeft+'px',top:spread.offsetTop+'px',width:rect.width+'px',height:rect.height+'px'});
    Object.assign(sheet.style,{left:(spread.offsetLeft+(direction>0&&!full?width:0))+'px',top:spread.offsetTop+'px',width:width+'px',height:rect.height+'px'});
    const frontPage=spread.children[direction>0?current.length-1:0];
    const backPage=under.children[direction>0?0:nextPages.length-1];
    if(current.length===2 && nextPages.length===2){
      const fixed=direction>0?0:1;
      under.replaceChild(spread.children[fixed].cloneNode(true),under.children[fixed]);
      if(!under.contains(backPage)){const source=element('div');source.hidden=true;source.append(backPage);under.append(source);}
    }
    // Narrow clipped strips follow one continuous arc; front and reverse share each tangent.
    const strips=[],frontCopies=[],backCopies=[],segments=20,stripWidth=width/segments;
    for(let i=0;i<segments;i++){
      const strip=element('div','print-curl-strip');
      strip.style.width=(stripWidth+.7)+'px';strip.style.transformOrigin=direction>0?'left center':'right center';
      const front=element('div','print-turn-face print-turn-front'),back=element('div','print-turn-face print-turn-back');
      const source=direction>0?i*stripWidth:width-(i+1)*stripWidth;
      const frontCopy=frontPage.cloneNode(true),backCopy=backPage.cloneNode(true);
      frontCopy.style.left=-source+'px';backCopy.style.left=-(width-source-stripWidth)+'px';
      const frontShade=element('div','print-curl-shade'),backShade=element('div','print-curl-shade');
      front.append(frontCopy,frontShade);back.append(backCopy,backShade);strip.append(front,back);sheet.append(strip);
      strips.push({node:strip,frontShade,backShade});frontCopies.push(frontCopy);backCopies.push(backCopy);
    }
    const shadow=element('div','print-turn-shadow');shadow.setAttribute('aria-hidden','true');
    Object.assign(shadow.style,{left:'0px',top:spread.offsetTop+'px',height:rect.height+'px',width:width*.22+'px'});
    sheet.classList.add('print-turn-prepared');under.classList.add('print-turn-prepared');
    surface.append(under,shadow,sheet);
    // Private photo URLs can arrive asynchronously. Keep prepared surfaces in sync without
    // rebuilding them when the pointer moves; disconnect everything on navigation/logout.
    const observers=[];
    if(view.MutationObserver)for(const [source,copies]of [[frontPage,frontCopies],[backPage,backCopies]]){
      const sync=()=>{const photos=[...source.querySelectorAll('.print-photo')];for(const copy of copies){
        [...copy.querySelectorAll('.print-photo')].forEach((photo,i)=>{if(photos[i])photo.replaceChildren(...[...photos[i].childNodes].map(node=>node.cloneNode(true)));});
      }};
      const observer=new view.MutationObserver(sync);observer.observe(source,{subtree:true,childList:true,attributes:true,attributeFilter:['src']});observers.push(observer);
    }
    return {sheet,under,shadow,strips,observers,direction,target,width:width*bookScale,logicalWidth:width,stripWidth,progress:0};
  }
  function paintTurn(progress) {
    if(!turn)return;
    turn.progress=progress;turn.sheet.dataset.progress=progress.toFixed(3);
    const curve=pageCurve(progress,turn.logicalWidth,turn.strips.length);
    for(const [i,point] of curve.entries()){
      const x=turn.direction>0?point.x:turn.logicalWidth-point.x-turn.stripWidth;
      turn.strips[i].node.style.transform=`translate3d(${x}px,0,${point.z}px) rotateY(${-turn.direction*point.angle}deg)`;
      const shade=Math.sin(progress*Math.PI)*(.04+.44*(1-Math.abs(Math.cos(point.angle*Math.PI/180))));
      turn.strips[i].frontShade.style.opacity=String(shade);turn.strips[i].backShade.style.opacity=String(shade*.45);
    }
    const fold=Math.max(...curve.map(point=>point.x)),shadowWidth=turn.logicalWidth*.22;
    const x=turn.direction>0?fold:turn.logicalWidth-fold;
    turn.shadow.style.transform=`translateX(${Number.parseFloat(turn.sheet.style.left)+x-shadowWidth/2}px)`;
    turn.shadow.style.opacity=String(Math.sin(progress*Math.PI)*.3);
  }
  function progressTurn(distance) {
    if(!turn)return;
    dragProgress=Math.min(.94,Math.max(0,distance/turn.width));
    if(dragFrame===null)dragFrame=view.requestAnimationFrame(()=>{dragFrame=null;if(turn)paintTurn(dragProgress);});
  }
  function settleTurn(commit) {
    if(!turn)return;
    if(dragFrame!==null){view.cancelAnimationFrame(dragFrame);dragFrame=null;paintTurn(dragProgress);}
    const current=turn,from=turn.progress,to=commit?1:0,start=view.performance.now(),duration=Math.max(60,Math.round(150*Math.abs(to-from)));
    const finish=()=>{if(turn!==current)return;const target=turn.target;cancelTurn();if(commit)navigate(target,ink,book.path);else schedulePreparation();};
    const animate=now=>{
      if(turn!==current)return;
      const t=Math.min(1,Math.max(0,(now-start)/duration)),eased=1-Math.pow(1-t,3);
      paintTurn(from+(to-from)*eased);
      if(t<1)turnFrame=view.requestAnimationFrame(animate);else finish();
    };
    turnTimer=view.setTimeout(finish,duration+30);
    turnFrame=view.requestAnimationFrame(animate);
  }
  stage.addEventListener('dragstart',event=>event.preventDefault());
  stage.addEventListener('pointerdown',event=>{
    if(gesture && event.pointerId!==gesture.id){cancelTurn();return;}
    if(turnTimer!==null || event.isPrimary===false || event.pointerType==='mouse'&&event.button!==0 || event.target.closest('button,input,select'))return;
    gesture={id:event.pointerId,x:event.clientX,y:event.clientY,started:Date.now(),locked:false,captured:false};
  });
  stage.addEventListener('pointermove',event=>{
    if(!gesture || gesture.id!==event.pointerId)return;
    const dx=event.clientX-gesture.x,dy=event.clientY-gesture.y;
    if(!gesture.locked){
      if(Math.abs(dy)>12&&Math.abs(dy)>Math.abs(dx)){gesture=null;schedulePreparation();return;}
      if(Math.abs(dx)<4||Math.abs(dx)<Math.abs(dy)*1.3)return;
      gesture.locked=true;
      stage.setPointerCapture?.(event.pointerId);gesture.captured=true;
    }
    event.preventDefault();
    const direction=dx<0?1:-1;
    const target=destination(direction);
    if(turn&&turn.direction!==direction){
      if(dragFrame!==null)view.cancelAnimationFrame(dragFrame);dragFrame=null;
      removeScene(turn);turn=null;stage.classList.remove('is-turning');
    }
    if(target!==null){beginTurn(direction,target);progressTurn(Math.abs(dx));}
  });
  function finishGesture(event,cancelled=false){
    if(!gesture||event.pointerId!==gesture.id)return;
    const current=gesture;gesture=null;
    if(current.captured&&stage.hasPointerCapture?.(event.pointerId))stage.releasePointerCapture(event.pointerId);
    if(!current.locked){schedulePreparation();return;}
    suppressClickUntil=Date.now()+500;
    const intent=cancelled?0:swipeIntent(event.clientX-current.x,event.clientY-current.y,spread.getBoundingClientRect().width,Date.now()-current.started);
    if(turn)settleTurn(intent===turn.direction);
    else if(intent&&!cancelled&&destination(intent)!==null)go(destination(intent));
    else cancelTurn();
    if(!turn)schedulePreparation();
  }
  stage.addEventListener('pointerup',event=>finishGesture(event));
  stage.addEventListener('pointercancel',event=>finishGesture(event,true));
  stage.addEventListener('lostpointercapture',event=>{if(event.target===stage&&gesture?.id===event.pointerId)finishGesture(event,true);});
  stage.addEventListener('click',event=>{if(Date.now()<suppressClickUntil){event.preventDefault();event.stopImmediatePropagation();}},true);
  function leaf(number) {
    const model=book.pages[number]; const article=element('section','print-leaf'+(model.kind==='cover'?' print-cover':''));
    article.setAttribute('aria-label',model.kind==='cover'?'Tapa del catálogo':`Página ${number+(book.root?0:1)}: ${model.title||'Índice general'}`);
    if(model.kind==='cover') {
      const border=element('div','print-cover-border');
      border.append(element('p','print-kicker','Museo & colección'),element('p','print-brand','pródigo'),element('h2','print-cover-title','Catálogo general'));
      const machines=book.chapters.find(c=>c.key==='maquinas')?.rows || [];
      const hero=machines.find(i=>/underwood/i.test(i.brand||'') && /^(5|model 5|nº 5)$/i.test(i.model||'') && i.photo_count!==0) || machines.find(i=>i.photo_count!==0) || book.chapters.flatMap(c=>c.rows).find(i=>i.photo_count!==0);
      if(hero) {const image=element('div','print-photo print-cover-photo');showPhoto(image,hero);border.append(image);}
      border.append(element('p','print-cover-topics',book.chapters.map(c=>c.title).slice(0,5).join(' · ')),element('p','print-edition',`${book.total} piezas · ${book.pages.length-1} páginas`),button('Abrir catálogo',()=>go(1,{})));
      article.append(border);return article;
    }
    const header=element('header','print-running-head');header.append(element('span','','Pródigo'),element('span','','Catálogo general'));article.append(header);
    if(model.kind==='index') {
      article.append(element('p','print-index-eyebrow',model.subtitle),element('h2','print-section-title',model.title));
      if(model.parts>1)article.append(element('p','print-index-part',`${model.part} / ${model.parts}`));
      const list=element('ol','print-index');list.style.setProperty('--index-count',String(model.entries.length));
      for(const entry of model.entries) {
        const row=element('li');const link=element(entry.disabled?'div':'a','print-index-link');
        if(entry.disabled){link.classList.add('is-pending');link.setAttribute('aria-disabled','true');}
        else {link.href=pageHref ? pageHref(entry.page,ink,entry.path) : returnHash();link.onclick=e=>{if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;e.preventDefault();go(entry.page,entry.path);};}
        row.style.minHeight=entry.rowHeight+'px';const title=element('span','print-index-title',entry.title);title.append(element('small','',` ${entry.rows.length} ${entry.rows.length===1?'pieza':'piezas'}`));
        const leader=element('span','print-index-leader');leader.setAttribute('aria-hidden','true');link.append(title,leader,element('span','print-index-number',entry.disabled?'En preparación':entry.endPage>entry.page?`${entry.page}–${entry.endPage}`:String(entry.page)));row.append(link);list.append(row);
      }
      if(!model.entries.length) article.append(element('p','print-empty','No hay piezas para esta selección.'));
      article.append(list);
    } else {
      article.append(element('p','print-index-eyebrow',model.subtitle),element('h2','print-section-title',model.title));
      const grid=element('div','print-pieces print-machine-grid');grid.dataset.count=String(model.items.length);grid.dataset.dense=String(model.items.length>24);grid.dataset.compact=String(model.items.length>9);
      applyGridLayout(grid,model.items.length);
      for(const item of model.items) {
        const card=element('article','print-piece');const link=element('a','print-piece-link');
        link.href='colecciones/objeto.html?codigo='+encodeURIComponent(item.code)+'&volver='+encodeURIComponent(returnHash());link.target='_blank';link.rel='noopener';
        link.setAttribute('aria-label',`${itemTitle(item)} · ${item.code}. Abrir ficha en otra pestaña`);
        const caption=printCaption(item);
        const photo=element('div','print-photo');showPhoto(photo,item,false);
        const copy=element('div','print-piece-copy');
        const heading=element('h3','print-piece-title',caption.heading);heading.title=caption.heading;copy.append(heading);
        if(caption.details.length) copy.append(element('p','print-piece-detail',caption.details.join(' · ')));
        const code=element('span','print-piece-code',item.code);
        const open=element('span','print-piece-open','Ver ficha');
        const foot=element('div','print-piece-foot');foot.append(code,open);
        link.append(photo,copy,foot);card.append(link);grid.append(card);
      }
      article.append(grid);
    }
    const foot=element('footer','print-folio');
    foot.append(element('span','','Pródigo'),element('span','',`${number} / ${book.pages.length-1}`));article.append(foot);return article;
  }
  function draw() {
    cancelTurn();clearPrepared();
    const shown=shownPages();fit();
    host.dataset.ink=ink;spread.classList.toggle('is-cover',book.root&&shown[0]===0);spread.classList.toggle('is-single',shown.length===1);
    spread.replaceChildren(...shown.map(leaf));
    status.textContent=book.root&&shown[0]===0?'Tapa':`${shown.map(number=>number+(book.root?0:1)).join('–')} / ${book.pages.length-(book.root?1:0)}`;
    drawTabs();fit();scheduleFit();inkSelect.value=ink;
  }
  media?.addEventListener('change',()=>{if(active)draw();});
  return {
    update(items,options) {openReader();const nextStamp=JSON.stringify(items);page=options.page;ink=options.ink==='gris'?'gris':'color';
      if(stamp!==nextStamp){stamp=nextStamp;book=buildBook(items);}if(!Number(page)&&options.path?.material)page=book.resolvePage(options.path);page=Math.max(0,Math.min(book.pages.length-1,Math.trunc(Number(page))||0));draw();},
    clear,
  };
}
